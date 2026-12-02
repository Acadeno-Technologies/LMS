from django.urls import path
from . import views

urlpatterns = [
    # Attendance Endpoints
    path('trainer/attendance/', views.TrainerAttendanceMarkAPIView.as_view(), name='api_trainer_attendance'),
    path('attendance/<int:pk>/', views.AttendanceDetailProxyView.as_view(), name='api_attendance_detail'),
    path('students/<int:student_id>/attendance/', views.StudentAttendanceCreateOrUpdateProxyView.as_view(), name='api_student_attendance_create_update'),
]
