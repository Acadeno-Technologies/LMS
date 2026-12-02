from django.urls import path
from . import views

urlpatterns = [
    # Trainer Current & Dashboards
    path('trainer/', views.TrainerCurrentOrListView.as_view(), name='api_trainer_current'),
    path('trainer/profile/', views.TrainerCurrentOrListView.as_view(), name='api_trainer_profile'),
    path('trainer/dashboard/', views.MentorDashboardAPIView.as_view(), name='api_trainer_dashboard'),
    path('trainer/students/', views.StudentListAPIView.as_view(), name='api_trainer_students'),

    # Trainer Operations
    path('trainer/session/', views.TrainerSessionLogAPIView.as_view(), name='api_trainer_session'),
    path('trainer/tasks/', views.TrainerTaskCreateListAPIView.as_view(), name='api_trainer_tasks'),
    path('trainer/tasks/<int:pk>/status/', views.TrainerTaskStatusAPIView.as_view(), name='api_trainer_task_status'),
    path('trainer/leave/', views.TrainerLeaveRequestAPIView.as_view(), name='api_trainer_leave'),
    path('trainer/complaints/', views.TrainerComplaintAPIView.as_view(), name='api_trainer_complaint'),
    path('trainer/assignments/', views.TrainerAssignmentCreateAPIView.as_view(), name='api_trainer_assignment'),

    # Trainers API
    path('trainers/', views.TrainerListAPIView.as_view(), name='api_trainers'),
    path('trainers/<int:pk>/', views.TrainerDetailAPIView.as_view(), name='api_trainer_detail'),
]
