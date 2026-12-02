from django.urls import path
from . import views

urlpatterns = [
    path('notifications/', views.NotificationListAPIView.as_view(), name='api_notifications'),
    path('notifications/<int:pk>/read/', views.NotificationMarkReadAPIView.as_view(), name='api_notification_read'),
    path('notifications/read-all/', views.NotificationMarkAllReadAPIView.as_view(), name='api_notifications_read_all'),
]
