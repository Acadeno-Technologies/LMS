# Acadeno LMS — Features & Optimization Techniques

Concise reference of all core features and the performance/optimization techniques implemented in the codebase.

---

## 1. Core Features

| Feature | How It Works |
|---|---|
| **Role-Based Portals (JWT)** | Single login (`/api/token/`) issues JWT access/refresh tokens and resolves role (`ADMIN`, `MENTOR`, `STUDENT`) to route users to their respective dashboards. |
| **Admin Command Center** | Aggregates institute KPIs, 10-session attendance chart, trainer roster, today's trainer leave requests, live student daily attendance, and system alerts. |
| **Trainer & Student Management** | Full CRUD for trainers and students, trainer-submitted student enrollment queue with Admin verification (`/verify/`), and course status tracking. |
| **Course Studio & Custom Syllabus** | Master courses/modules/topics cloned per student (`assign-syllabus/`), allowing independent student-level module reordering, custom topics, and completion toggles. |
| **Attendance & Analytics** | Daily attendance marking (Trainer & Admin), single-student upsert, 4-status donut breakdown (`Present`, `Late`, `Half Day`, `Leave/Absent`), and searchable attendance logs. |
| **Day-to-Day Expected Tasks** | Admin-assigned and trainer self-planned daily tasks with `student_topics` JSON checklists, settlement/reopen workflow, and modal inspection. |
| **Evaluations & Soft Skills** | Mock interview scoring (0–10 with round/feedback) and 1–5 soft-skill rating matrix per student. |
| **Leave Requests & Calendar** | Trainer leave submission + Admin approve/reject review flow; unified calendar merging task deadlines, approved leaves, and special days. |
| **Real-Time Notifications** | Per-user notification feed (`/api/notifications/`) with live WebSocket push (`ws/notifications/`) on task assignments, leave reviews, and evaluations. |

---

## 2. Optimization Techniques

### Backend & Caching
1. **Redis Per-User API Cache (`LMS/cache_middleware.py`)**
   - `APIRedisCacheMiddleware` caches authenticated `GET` responses for 13 read-heavy endpoints (dashboards, tasks, students, courses, trainers, attendance, calendar) in Redis (`REDIS_CACHE_URL`) with a **30s TTL**.
   - Keys are scoped by cache version + JWT `user_id` + full URL (`lms:api:v{ver}:u{user_id}:{path}`).
   - **O(1) Invalidation**: Any successful `POST`/`PUT`/`PATCH`/`DELETE` under `/api/` atomically increments `lms:api_cache_version` (`cache.incr`), invalidating stale reads instantly without scanning or deleting keys.
2. **GZip Response Compression (`LMS/settings.py`)**
   - `django.middleware.gzip.GZipMiddleware` compresses JSON/HTML payloads over the wire.
3. **ORM Query Optimization (`select_related` / `prefetch_related`)**
   - Views and serializers join related `trainer__user`, `student__course`, `assigned_by`, and `marked_by` in single SQL queries to prevent N+1 query bottlenecks.
4. **Configurable DB Connection Reuse**
   - `CONN_MAX_AGE` controlled via `DB_CONN_MAX_AGE` env var for persistent PostgreSQL/Supabase connections when enabled.
5. **Real-Time Push Over Polling (`notifications/routing.py`)**
   - Django Channels (`CHANNEL_LAYERS`) + `NotificationConsumer` push updates over WebSocket (`ws/notifications/`) instead of periodic HTTP polling.
6. **Async Task Broker (`LMS/settings.py`)**
   - `CELERY_BROKER_URL` and `CELERY_RESULT_BACKEND` configured on Redis for background job offloading.

### Frontend
7. **In-Memory GET Cache & Instant Hydration (`frontend/src/api.js`)**
   - `_getCache` (`Map`) caches successful `GET` responses in memory; pages call `getCachedData(endpoint)` to render cached data immediately on navigation while refreshing in the background.
   - Automatic `clearApiCache()` on any mutating request or logout.
8. **Silent JWT Refresh & GET Retry (`frontend/src/api.js`)**
   - `fetchWithAuth` automatically refreshes expired access tokens on `401` and retries transient network errors once after `400ms` for `GET` requests.
9. **Vite Route/Chunk Code Splitting**
   - Production `vite build` splits pages (`AdminDashboard`, `Students`, `Attendance`, `DailyTasks`, etc.) and Lucide icons into separate lazy chunks for fast initial load.
