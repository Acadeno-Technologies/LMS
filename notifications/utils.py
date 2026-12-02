from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.db import models

from .models import Notification, NotificationCategory

User = get_user_model()


def _serialize_notification(notif: Notification) -> dict:
    return {
        'id': notif.id,
        'title': notif.title,
        'message': notif.message,
        'category': notif.category,
        'link': notif.link,
        'is_read': notif.is_read,
        'created_at': notif.created_at.isoformat() if notif.created_at else '',
    }


def _push_to_ws(user_id: int, notif: Notification):
    """Push a saved notification over Django Channels WebSocket to `user_<id>`."""
    try:
        channel_layer = get_channel_layer()
        if not channel_layer:
            return
        unread_count = Notification.objects.filter(recipient_id=user_id, is_read=False).count()
        async_to_sync(channel_layer.group_send)(
            f"user_{user_id}",
            {
                'type': 'notify_message',
                'notification': _serialize_notification(notif),
                'unread_count': unread_count,
            },
        )
    except Exception:
        # Never break business API requests if channel layer is unavailable
        pass


def notify_user(recipient, title: str, message: str, category: str = NotificationCategory.GENERAL, link: str = ''):
    """Create a Notification for a single user and push it over WebSocket."""
    if not recipient or not getattr(recipient, 'id', None):
        return None
    notif = Notification.objects.create(
        recipient=recipient,
        title=title[:150],
        message=message,
        category=category,
        link=link,
    )
    _push_to_ws(recipient.id, notif)
    return notif


def notify_admins(title: str, message: str, category: str = NotificationCategory.GENERAL, link: str = '', exclude_user_id=None):
    """Notify all active Institute Admins (is_staff / is_superuser / role='ADMIN')."""
    admins = User.objects.filter(is_active=True).filter(
        models.Q(is_staff=True) | models.Q(is_superuser=True) | models.Q(role__iexact='ADMIN')
    ).distinct()
    if exclude_user_id:
        admins = admins.exclude(id=exclude_user_id)

    created = []
    for admin_user in admins:
        notif = notify_user(admin_user, title, message, category=category, link=link)
        if notif:
            created.append(notif)
    return created
