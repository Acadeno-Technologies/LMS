from django.urls import path
from . import views

urlpatterns = [
    # Dashboard Analytics
    path('dashboard/', views.AdminDashboardView.as_view(), name='admin_dashboard'),

    # Trainers Management
    path('trainers/', views.AdminTrainerListCreateView.as_view(), name='admin_trainers_list_create'),
    path('trainers/<int:pk>/', views.AdminTrainerDetailView.as_view(), name='admin_trainer_detail'),
    path('trainers/<int:pk>/experience/', views.AdminTrainerExperienceView.as_view(), name='admin_trainer_experience'),
    path('trainers/<int:pk>/pin/', views.AdminTrainerPinView.as_view(), name='admin_trainer_pin'),
    path('trainers/<int:pk>/password/', views.AdminTrainerPasswordResetView.as_view(), name='admin_trainer_password_reset'),

    # Students Management
    path('students/', views.AdminStudentListCreateView.as_view(), name='admin_students_list_create'),
    path('students/<int:pk>/', views.AdminStudentDetailView.as_view(), name='admin_student_detail'),
    path('students/<int:student_id>/modules/', views.StudentCustomModuleListView.as_view(), name='admin_student_modules'),
    path('students/<int:student_id>/modules/<int:pk>/', views.StudentCustomModuleDetailView.as_view(), name='admin_student_module_detail'),
    path('students/<int:student_id>/modules/<int:module_id>/topics/', views.StudentCustomTopicManageView.as_view(), name='admin_student_topic_manage'),
    path('students/<int:student_id>/modules/<int:module_id>/topics/<int:topic_id>/', views.StudentCustomTopicManageView.as_view(), name='admin_student_topic_detail_manage'),
    path('students/<int:student_id>/modules/<int:module_id>/topics/<int:topic_id>/toggle/', views.StudentCustomTopicToggleView.as_view(), name='admin_student_topic_toggle'),
    path('students/<int:student_id>/modules/reorder/', views.StudentCustomModuleReorderView.as_view(), name='admin_student_modules_reorder'),

    path('students/<int:student_id>/assign-syllabus/', views.StudentAssignSyllabusView.as_view(), name='admin_student_assign_syllabus'),
    path('students/<int:student_id>/status/', views.StudentCourseStatusUpdateView.as_view(), name='admin_student_status_update'),



    # Courses / Domains Management
    path('courses/', views.AdminCourseListCreateView.as_view(), name='admin_courses_list_create'),
    path('courses/<int:pk>/', views.AdminCourseDetailView.as_view(), name='admin_course_detail'),
    path('courses/<int:pk>/durations/', views.AdminCourseDurationCreateView.as_view(), name='admin_course_duration_create'),

    # Syllabus Management
    path('syllabus/', views.AdminSyllabusListCreateView.as_view(), name='admin_syllabus_list_create'),
    path('syllabus/<int:pk>/', views.AdminSyllabusDetailView.as_view(), name='admin_syllabus_detail'),
    path('syllabus/<int:pk>/toggle/', views.AdminSyllabusToggleDoneView.as_view(), name='admin_syllabus_toggle'),

    # Attendance Management
    path('attendance/', views.AdminAttendanceReportView.as_view(), name='admin_attendance_report'),
    path('attendance/mark/', views.AdminAttendanceMarkView.as_view(), name='admin_attendance_mark'),
    path('attendance/<int:pk>/', views.AttendanceDetailView.as_view(), name='admin_attendance_detail'),
    path('students/<int:student_id>/attendance/', views.StudentAttendanceCreateOrUpdateView.as_view(), name='admin_student_attendance_create_update'),

    # Task Operations
    path('tasks/', views.AdminTaskListCreateView.as_view(), name='admin_tasks_list_create'),
    path('tasks/<int:pk>/', views.AdminTaskDetailView.as_view(), name='admin_task_detail'),
    path('tasks/<int:pk>/status/', views.AdminTaskStatusView.as_view(), name='admin_task_status'),

    # Trainer Leave Requests
    path('leaves/', views.AdminLeaveRequestListView.as_view(), name='admin_leaves_list'),
    path('leaves/<int:pk>/review/', views.AdminLeaveRequestReviewView.as_view(), name='admin_leave_review'),

    # Password Management Operations
    path('change-password/', views.ChangePasswordView.as_view(), name='admin_change_password'),
    path('users/<int:pk>/password/', views.AdminUserPasswordResetView.as_view(), name='admin_user_password_reset'),
]

