from django.db import models
from django.conf import settings


class NotificationCategory(models.TextChoices):
    STUDENT_VERIFICATION = 'student_verification', 'Student Verification'
    TASK = 'task', 'Task'
    ATTENDANCE = 'attendance', 'Attendance'
    LEAVE = 'leave', 'Leave'
    ASSIGNMENT = 'assignment', 'Assignment'
    GENERAL = 'general', 'General'


class Notification(models.Model):
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    title = models.CharField(max_length=150)
    message = models.TextField()
    category = models.CharField(
        max_length=30,
        choices=NotificationCategory.choices,
        default=NotificationCategory.GENERAL,
    )
    link = models.CharField(max_length=255, blank=True, default='')
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
        ]

    def __str__(self):
        return f"[{self.category}] {self.recipient_id}: {self.title}"
