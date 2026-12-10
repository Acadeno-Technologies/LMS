# Acadeno LMS — API Endpoint & Feature Documentation

Complete reference of all REST API and WebSocket endpoints in the Acadeno LMS backend, organized by feature area with a focus on **what each endpoint does** and **how it resolves the underlying product feature**.

---

## Architecture & Routing Overview

Root URL configuration in `LMS/urls.py`:
- `/api/admin/` → `admin_portal/urls.py` (Institute Admin operations & shared student-syllabus endpoints)
- `/api/` → `accounts/urls.py`, `trainers/urls.py`, `students/urls.py`, `attendance/urls.py`, `notifications/urls.py`
- `ws/notifications/` → `notifications/routing.py` (Django Channels WebSocket consumer)
- OpenAPI / Interactive Docs:
  - `GET /api/schema/` — OpenAPI 3 schema (`SpectacularAPIView`)
  - `GET /api/docs/` and `GET /swagger/` — Swagger UI (`SpectacularSwaggerView`)
  - `GET /api/redoc/` — ReDoc UI (`SpectacularRedocView`)

### Authentication Model
All protected endpoints use **JWT Bearer Authentication** (`Authorization: Bearer <access_token>`). Role checks distinguish:
- **Admin**: `user.role == 'ADMIN'` or `user.is_staff` or `user.is_superuser`
- **Trainer / Mentor**: `user.role == 'MENTOR'` (or linked `Trainer` profile)
- **Student**: `user.role == 'STUDENT'` (or linked `Student` profile)

---

## 1. Authentication & Current User (`accounts`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `POST` | `/api/token/` | Public | **Login (JWT Issue)** — `CustomTokenObtainPairView`. Authenticates by username or email and returns `access` + `refresh` JWT tokens along with user role metadata so the frontend routes to Admin, Mentor, or Student dashboard. |
| `POST` | `/api/token/refresh/` | Public (Refresh Token) | **Session Renewal** — `TokenRefreshView`. Exchanges a valid refresh token for a new short-lived access token without forcing re-login. |
| `POST` | `/api/token/verify/` | Public | **Token Validation** — `TokenVerifyView`. Checks whether an existing JWT is still valid. |
| `GET` | `/api/me/` | Authenticated | **Session Bootstrap** — `CurrentUserView`. Returns the logged-in user's identity, resolved role (`ADMIN` / `MENTOR` / `STUDENT`), and profile details (`Trainer` or `Student` context) on app load/refresh. |

---

## 2. Role Dashboards (`admin_portal`, `accounts`, `trainers`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET` | `/api/admin/dashboard/` | Admin | **Admin Command Center** — `AdminDashboardView`. Aggregates institute-wide KPIs (`students_count`, `trainers_count`, `domains_count`, `present_today`), 10-session attendance chart, trainer directory summary, recent `TrainerTask` items, live student daily attendance roster, trainer `LeaveRequest` items, and actionable system alerts (`Needs attention`). |
| `GET` | `/api/dashboard/mentor/`<br>`GET` `/api/trainer/dashboard/` | Trainer / Admin | **Trainer / Mentor Dashboard** — `MentorDashboardAPIView`. Resolves the logged-in trainer's assigned students, today's attendance status, syllabus completion metrics, pending/completed `TrainerTask` items, class sessions, and trainer-specific notifications. |
| `GET` | `/api/dashboard/student/` | Student | **Student Portal Dashboard** — `StudentDashboardAPIView`. Returns the student's profile, assigned trainer/course/track, attendance percentage & history, custom syllabus module/topic progress, mock interview scores, and soft-skill ratings. |

---

## 3. Trainers Management (`admin_portal`, `trainers`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET`, `POST` | `/api/admin/trainers/` | Admin | **Trainer Directory & Onboarding** — `AdminTrainerListCreateView`. Lists all trainers with domain/student counts, or creates a new `User` (`MENTOR`) + `Trainer` profile in one request. |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/admin/trainers/<pk>/` | Admin | **Trainer Profile Management** — `AdminTrainerDetailView`. Views, updates (domain, designation, contact, status), or deletes a specific trainer record. |
| `POST` | `/api/admin/trainers/<pk>/experience/` | Admin | **Experience Adjustment** — `AdminTrainerExperienceView`. Updates a trainer's recorded years of experience directly from the Trainers management UI. |
| `POST` | `/api/admin/trainers/<pk>/pin/` | Admin | **Priority / Pin Toggle** — `AdminTrainerPinView`. Pins or unpins a trainer in the directory/dashboard ordering. |
| `POST` | `/api/admin/trainers/<pk>/password/` | Admin | **Trainer Password Reset** — `AdminTrainerPasswordResetView`. Lets an admin reset a trainer's login password without knowing the old password. |
| `GET` | `/api/trainer/`<br>`GET` `/api/trainer/profile/` | Trainer / Admin | **Current Trainer Context** — `TrainerCurrentOrListView`. Resolves the authenticated trainer's own profile (or list for admin). |
| `GET`, `POST` | `/api/trainers/` | Authenticated | **Shared Trainers Feed** — `TrainerListAPIView`. Provides trainer dropdown options (e.g., task assignment, student enrollment, filters). |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/trainers/<pk>/` | Authenticated (Admin for write) | **Trainer Detail** — `TrainerDetailAPIView`. Retrieves or updates trainer details. |
| `GET` | `/api/trainer/students/` | Trainer / Admin | **Trainer's Student Roster** — `StudentListAPIView`. Returns students scoped to the authenticated trainer (or all students for admin). |

---

## 4. Students Management & Evaluations (`students`, `admin_portal`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET`, `POST` | `/api/students/`<br>`GET`, `POST` `/api/admin/students/` | Authenticated (Role-scoped) | **Student Directory & Enrollment** — `StudentListAPIView` / `AdminStudentListCreateView`. Lists students (all for Admin; assigned cohort for Trainer). On `POST`, creates `User` + `Student` + optional resume upload + enrollment. If submitted by a Trainer, queues the student for Admin verification; if created by Admin, activates immediately. |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/students/<pk>/`<br>`GET`, `PUT`, `PATCH`, `DELETE` `/api/admin/students/<pk>/` | Authenticated (Role-scoped) | **Student 360° Detail & Editing** — `StudentDetailAPIView` / `AdminStudentDetailView`. Fetches full student profile (attendance summary, custom syllabus modules, mock interviews, soft skills, assignments, resume/links) or updates/deletes the student. |
| `POST` | `/api/students/<pk>/verify/` | Admin | **Trainer-Submitted Student Approval** — `StudentVerifyAPIView`. Resolves the two-step enrollment workflow: `approve` transitions `Student.status` to `active`, optionally assigns a `trainer`, and activates pending enrollments; `reject` marks status as `dropped`. |
| `POST` | `/api/students/<pk>/status/`<br>`POST` `/api/admin/students/<student_id>/status/` | Admin / Trainer | **Course / Track Status Transition** — `StudentCourseStatusUpdateView` (and proxy). Updates a student's academic/course status (e.g. `active`, `completed`, `dropped`, `paused`) cleanly without overwriting unrelated fields. |
| `POST` | `/api/students/<pk>/mock-interviews/`<br>`DELETE` `/api/students/<pk>/mock-interviews/<mock_id>/` | Trainer / Admin | **Mock Interview Evaluation** — `StudentMockInterviewAPIView`. Records a mock interview (`round`, `interview_date`, `interviewer`, `score` 0–10, `feedback`) or deletes an entry. When recorded by a trainer, triggers `notify_admins()` so admins see evaluation updates immediately. |
| `POST` | `/api/students/<pk>/skills/` | Trainer / Admin | **Soft-Skill Rating Matrix** — `StudentSoftSkillAPIView`. Upserts (`update_or_create`) a 1–5 rating on `StudentSkillRating` for a named `Skill` (creating the `Skill` if needed), or deletes the rating when `rating` is `0`/empty. |

---

## 5. Courses & Master Syllabus (`admin_portal`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET`, `POST` | `/api/admin/courses/` | Authenticated (`GET`) / Admin (`POST`) | **Course Studio Catalog** — `AdminCourseListCreateView`. Lists all institute courses/domains with duration and progress stats, or creates a new course. |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/admin/courses/<pk>/` | Admin | **Course Detail Management** — `AdminCourseDetailView`. Edits or removes a course/domain. |
| `GET`, `POST` | `/api/admin/syllabus/` | Authenticated (`GET`) / Admin (`POST`) | **Master Syllabus Templates** — `AdminSyllabusListCreateView`. Lists syllabus modules filtered by `domain` / `duration`, or adds new master syllabus modules/topics for a course. |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/admin/syllabus/<pk>/` | Admin | **Master Module Editing** — `AdminSyllabusDetailView`. Updates module title, topics, or ordering, or deletes a template module. |
| `POST` | `/api/admin/syllabus/<pk>/toggle/` | Admin / Trainer | **Master Module Completion Toggle** — `AdminSyllabusToggleDoneView`. Toggles `is_done` and stamps/clears `completed_on` on a master syllabus module. |

---

## 6. Student-Specific Custom Syllabus (`students`, `admin_portal`)

These endpoints exist under both `/api/students/<student_id>/...` (proxy views for Trainers/Admins) and `/api/admin/students/<student_id>/...`:

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `POST` | `/api/students/<student_id>/assign-syllabus/`<br>`/api/admin/students/<student_id>/assign-syllabus/` | Admin / Trainer | **Clone Master Syllabus to Student** — `StudentAssignSyllabusView`. Copies a course's master syllabus modules and topics into per-student `StudentCustomModule` / `StudentCustomTopic` records so each student's progress can diverge independently. |
| `GET`, `POST` | `/api/students/<student_id>/modules/`<br>`/api/admin/students/<student_id>/modules/` | Authenticated | **Student Syllabus Modules** — `StudentCustomModuleListView`. Lists a student's custom modules with nested topics, or creates a new custom module for that student. |
| `PATCH`, `DELETE` | `/api/students/<student_id>/modules/<pk>/`<br>`/api/admin/students/<student_id>/modules/<pk>/` | Admin / Trainer | **Custom Module Update / Delete** — `StudentCustomModuleDetailView`. Renames/edits a student's module or deletes it. |
| `POST` | `/api/students/<student_id>/modules/reorder/`<br>`/api/admin/students/<student_id>/modules/reorder/` | Admin / Trainer | **Module Ordering** — `StudentCustomModuleReorderView`. Persists drag-and-drop / manual module ordering for a student's curriculum. |
| `POST` | `/api/students/<student_id>/modules/<module_id>/topics/`<br>`/api/admin/students/<student_id>/modules/<module_id>/topics/` | Admin / Trainer | **Add Custom Topic** — `StudentCustomTopicManageView`. Appends a new topic inside a student's custom module. |
| `DELETE` | `/api/students/<student_id>/modules/<module_id>/topics/<topic_id>/`<br>`/api/admin/students/<student_id>/modules/<module_id>/topics/<topic_id>/` | Admin / Trainer | **Remove Custom Topic** — `StudentCustomTopicManageView`. Deletes a specific topic from a student's module. |
| `POST` | `/api/students/<student_id>/modules/<module_id>/topics/<topic_id>/toggle/`<br>`/api/admin/students/<student_id>/modules/<module_id>/topics/<topic_id>/toggle/` | Admin / Trainer | **Topic Progress Tracking** — `StudentCustomTopicToggleView`. Toggles a student's topic `is_done` state and recalculates module/student syllabus completion percentage. |

---

## 7. Attendance Tracking (`attendance`, `admin_portal`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET` | `/api/admin/attendance/` | Admin | **Attendance Analytics & Live Roster** — `AdminAttendanceReportView`. Supports `?date=YYYY-MM-DD` (daily roster status across all students) and `?timeframe=week&scope=all` (aggregated trend/report). |
| `POST` | `/api/admin/attendance/mark/` | Admin | **Bulk / Admin Attendance Marking** — `AdminAttendanceMarkView`. Records or updates attendance records (`present`, `absent`, `late`, `half_day`) for a date/cohort. |
| `GET`, `POST` | `/api/trainer/attendance/` | Trainer / Admin | **Trainer Daily Attendance Sheet** — `TrainerAttendanceMarkAPIView`. `GET` fetches the trainer's student roster and existing marks for a date; `POST` submits/updates daily attendance marks for the trainer's students. |
| `POST` | `/api/students/<student_id>/attendance/`<br>`/api/admin/students/<student_id>/attendance/` | Admin / Trainer | **Single-Student Attendance Upsert** — `StudentAttendanceCreateOrUpdateView` (and proxy). Creates or updates a single student's attendance record for a specific date (used from Student Detail & Admin daily roster). |
| `PATCH`, `DELETE` | `/api/attendance/<pk>/`<br>`/api/admin/attendance/<pk>/` | Admin / Trainer | **Attendance Correction** — `AttendanceDetailView` (and proxy). Edits status/note on an existing attendance record or deletes an erroneous entry. |

---

## 8. Day-to-Day Expected Tasks & Operations (`admin_portal`, `trainers`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET`, `POST` | `/api/admin/tasks/` | Admin | **Institute-Wide Task Oversight** — `AdminTaskListCreateView`. Lists all `TrainerTask` items across every trainer (filterable by date/trainer), or assigns a new expected day task to a trainer (`student_topics` JSON checklist, `deadline`, `topic`) and notifies the trainer. |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/admin/tasks/<pk>/` | Admin | **Admin Task Edit / Delete** — `AdminTaskDetailView`. Updates task details, student-topic checklist items, or removes a task. |
| `POST` | `/api/admin/tasks/<pk>/status/` | Admin | **Admin Task Settlement & Checklist Toggle** — `AdminTaskStatusView`. Settles (`completed`) or reopens (`in_progress`) a task (setting/clearing `completed_on`), or toggles individual `student_topics` checklist items. |
| `GET`, `POST` | `/api/trainer/tasks/` | Trainer / Admin | **Trainer Daily Task Planner** — `TrainerTaskCreateListAPIView`. Lists tasks belonging to the authenticated trainer, or lets a trainer log a self-planned daily task (`is_self_planned = True`) with student/topic breakdown. |
| `POST`, `PATCH`, `PUT`, `DELETE` | `/api/trainer/tasks/<pk>/status/` | Trainer / Admin | **Trainer Task Updates** — `TrainerTaskStatusAPIView`. `POST`/`PATCH` toggles task completion or individual `student_topics` items; `PUT` edits task fields; `DELETE` removes a trainer's task. |
| `POST` | `/api/trainer/session/` | Trainer | **Class Session Log** — `TrainerSessionLogAPIView`. Logs a completed class session (`topic`, `duration`, `notes`) for tracking teaching delivery. |
| `POST` | `/api/trainer/assignments/` | Trainer / Admin | **Student Assignment Creation** — `TrainerAssignmentCreateAPIView`. Creates an assignment/homework item for a student or cohort. |

---

## 9. Leave Requests & Complaints (`trainers`, `admin_portal`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `POST` | `/api/trainer/leave/` | Trainer | **Submit Leave Request** — `TrainerLeaveRequestAPIView`. Creates a `LeaveRequest` (`leave_type`, `from_date`, `to_date`, `reason`) in `pending` state and notifies institute admins. |
| `GET` | `/api/admin/leaves/` | Admin | **Leave Requests Queue** — `AdminLeaveRequestListView`. Lists all trainer leave requests for admin review. |
| `POST` | `/api/admin/leaves/<pk>/review/` | Admin | **Approve / Reject Leave** — `AdminLeaveRequestReviewView`. Transitions a `LeaveRequest` to `approved`, `rejected`, or `pending` with an optional `review_note`, and notifies the requesting trainer. |
| `POST` | `/api/trainer/complaints/` | Trainer | **Submit Complaint / Escalation** — `TrainerComplaintAPIView`. Logs an issue/complaint from a trainer for administrative follow-up. |

---

## 10. Unified Calendar & Special Days (`accounts`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET` | `/api/calendar/` | Authenticated | **Unified Academic Calendar** — `CalendarEventsAPIView`. Merges tasks (`TrainerTask` deadlines), approved trainer leaves (`LeaveRequest`), special days (`CalendarSpecialDay`), and session/attendance events into a single month/range feed. |
| `POST` | `/api/calendar/special-days/` | Admin | **Create Special Day / Holiday** — `CalendarSpecialDayAPIView`. Adds an institute holiday, exam day, or special event to the shared calendar. |
| `DELETE` | `/api/calendar/special-days/<pk>/` | Admin | **Remove Special Day** — `CalendarSpecialDayAPIView`. Deletes a special day entry from the calendar. |

---

## 11. Real-Time Notifications (`notifications`)

| Method / Protocol | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `GET` | `/api/notifications/` | Authenticated | **Notification Feed** — `NotificationListAPIView`. Returns `unread_count` and the latest 40 `Notification` records scoped strictly to `request.user`. |
| `POST` | `/api/notifications/<pk>/read/` | Authenticated | **Mark Single Read** — `NotificationMarkReadAPIView`. Marks one notification (owned by `request.user`) as read and returns the updated `unread_count`. |
| `POST` | `/api/notifications/read-all/` | Authenticated | **Mark All Read** — `NotificationMarkAllReadAPIView`. Marks all unread notifications for `request.user` as read (`unread_count: 0`). |
| `WebSocket` | `ws/notifications/?token=<jwt>` | Authenticated (JWT query param) | **Live Push Notifications** — `NotificationConsumer` (`notifications/routing.py`). Streams newly created notifications (leave requests, task assignments, mock interviews, student verifications) to connected users in real time without polling. |

---

## 12. Password Management (`admin_portal`)

| Method | Endpoint | Access | Purpose & How It Resolves the Feature |
|---|---|---|---|
| `POST` | `/api/admin/change-password/` | Authenticated | **Self-Service Password Change** — `ChangePasswordView`. Verifies the current password and sets a new password for the authenticated user. |
| `POST` | `/api/admin/users/<pk>/password/` | Admin | **Admin User Password Reset** — `AdminUserPasswordResetView`. Allows an admin to reset any user's password directly by user ID. |
