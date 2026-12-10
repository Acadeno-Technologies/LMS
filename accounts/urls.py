from django.urls import path
from rest_framework_simplejwt.views import (
    TokenRefreshView,
    TokenVerifyView,
)
from . import views

urlpatterns = [
    # REST API (JWT) Endpoints for React Frontend
    path('token/', views.CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('token/verify/', TokenVerifyView.as_view(), name='token_verify'),
    path('me/', views.CurrentUserView.as_view(), name='current_user'),

    # Role Dashboard APIs
    path('dashboard/mentor/', views.MentorDashboardAPIView.as_view(), name='api_mentor_dashboard'),
    path('dashboard/student/', views.StudentDashboardAPIView.as_view(), name='api_student_dashboard'),

    # Unified Calendar Feed (Admin & Trainer)
    path('calendar/', views.CalendarEventsAPIView.as_view(), name='api_calendar'),
    path('calendar/special-days/', views.CalendarSpecialDayAPIView.as_view(), name='api_calendar_special_days'),
    path('calendar/special-days/<int:pk>/', views.CalendarSpecialDayAPIView.as_view(), name='api_calendar_special_day_detail'),
]
