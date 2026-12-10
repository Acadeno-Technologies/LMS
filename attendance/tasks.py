from celery import shared_task
from django.db.models import Q
from django.utils import timezone

from accounts.models import Attendance, Batch, LeaveRequest, SpecialDay, Trainer
from notifications.models import Notification, NotificationCategory
from notifications.utils import notify_user


@shared_task(name='attendance.tasks.send_missing_attendance_reminders')
def send_missing_attendance_reminders():
    """
    Daily 9:30 AM Celery Beat task:
    Notify active trainers who have active batches/students if they have not yet
    marked attendance for today (skipping institute holidays/festivals and
    trainers on approved leave, and deduplicating per day).
    """
    today = timezone.localdate()

    # Skip institute-wide holidays/festivals
    if SpecialDay.objects.filter(date=today, category__in=['holiday', 'festival']).exists():
        return {'date': str(today), 'skipped': 'holiday', 'notified': 0}

    notified_count = 0
    trainers = Trainer.objects.select_related('user').filter(user__is_active=True)

    for trainer in trainers:
        # Skip if trainer is on approved leave today
        if LeaveRequest.objects.filter(
            trainer=trainer,
            status='approved',
            from_date__lte=today,
            to_date__gte=today,
        ).exists():
            continue

        active_batches = list(
            Batch.objects.filter(
                trainer=trainer,
                enrollments__status='active',
                enrollments__student__user__is_active=True,
            ).distinct()
        )
        if not active_batches:
            continue

        # If the trainer already marked attendance today, or every active batch has attendance today, skip
        if Attendance.objects.filter(attendance_date=today, marked_by=trainer).exists():
            continue

        unmarked_batches = [
            batch
            for batch in active_batches
            if not Attendance.objects.filter(attendance_date=today)
            .filter(
                Q(enrollment__batch=batch)
                | Q(student__enrollments__batch=batch, student__enrollments__status='active')
            )
            .exists()
        ]
        if not unmarked_batches:
            continue

        # Deduplicate so re-runs on the same day do not spam the trainer
        already_sent = Notification.objects.filter(
            recipient=trainer.user,
            category=NotificationCategory.ATTENDANCE,
            title='Attendance Reminder',
            created_at__date=today,
        ).exists()
        if already_sent:
            continue

        batch_names = ', '.join(b.name for b in unmarked_batches)
        notify_user(
            recipient=trainer.user,
            title='Attendance Reminder',
            message=f"Good morning! Please mark today's attendance for {batch_names}.",
            category=NotificationCategory.ATTENDANCE,
            link='/attendance',
        )
        notified_count += 1

    return {'date': str(today), 'notified': notified_count}
