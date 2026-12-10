from django.urls import path
from . import views

urlpatterns = [
    # Students API
    path('students/', views.StudentListAPIView.as_view(), name='api_students'),
    path('students/<int:pk>/', views.StudentDetailAPIView.as_view(), name='api_student_detail'),
    path('students/<int:pk>/verify/', views.StudentVerifyAPIView.as_view(), name='api_student_verify'),
    path('students/<int:pk>/mock-interviews/', views.StudentMockInterviewAPIView.as_view(), name='api_student_mock_interviews'),
    path('students/<int:pk>/mock-interviews/<int:mock_id>/', views.StudentMockInterviewAPIView.as_view(), name='api_student_mock_interview_detail'),
    path('students/<int:pk>/skills/', views.StudentSoftSkillAPIView.as_view(), name='api_student_soft_skills'),
    path('students/<int:student_id>/modules/', views.StudentCustomModuleProxyView.as_view(), name='api_student_modules'),
    path('students/<int:student_id>/modules/<int:pk>/', views.StudentCustomModuleDetailProxyView.as_view(), name='api_student_module_detail'),
    path('students/<int:student_id>/modules/<int:module_id>/topics/', views.StudentCustomTopicManageProxyView.as_view(), name='api_student_topic_manage'),
    path('students/<int:student_id>/modules/<int:module_id>/topics/<int:topic_id>/', views.StudentCustomTopicManageProxyView.as_view(), name='api_student_topic_detail_manage'),
    path('students/<int:student_id>/modules/<int:module_id>/topics/<int:topic_id>/toggle/', views.StudentCustomTopicToggleProxyView.as_view(), name='api_student_topic_toggle'),
    path('students/<int:student_id>/modules/reorder/', views.StudentCustomModuleReorderProxyView.as_view(), name='api_student_modules_reorder'),
    path('students/<int:student_id>/assign-syllabus/', views.StudentAssignSyllabusProxyView.as_view(), name='api_student_assign_syllabus'),
    path('students/<int:student_id>/status/', views.StudentCourseStatusUpdateProxyView.as_view(), name='api_student_status_update'),
]
