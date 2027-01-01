import threading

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


def _send_ws_payload(user_id: int, payload: dict, unread_count: int):
    try:
        channel_layer = get_channel_layer()
        if not channel_layer:
            return
        async_to_sync(channel_layer.group_send)(
            f"user_{user_id}",
            {
                'type': 'notify_message',
                'notification': payload,
                'unread_count': unread_count,
            },
        )
    except Exception:
        # Never break business API requests if channel layer is unavailable
        pass


def _push_to_ws(user_id: int, notif: Notification):
    """Push a saved notification over Django Channels WebSocket without blocking on remote layers."""
    try:
        channel_layer = get_channel_layer()
        if not channel_layer:
            return
        payload = _serialize_notification(notif)
        unread_count = Notification.objects.filter(recipient_id=user_id, is_read=False).count()
        # InMemoryChannelLayer is instantaneous and tied to the active test loop;
        # dispatch remote layers (e.g., Redis) on a daemon thread so HTTP requests stay fast.
        if channel_layer.__class__.__name__ == 'InMemoryChannelLayer':
            async_to_sync(channel_layer.group_send)(
                f"user_{user_id}",
                {
                    'type': 'notify_message',
                    'notification': payload,
                    'unread_count': unread_count,
                },
            )
        else:
            threading.Thread(
                target=_send_ws_payload,
                args=(user_id, payload, unread_count),
                daemon=True,
            ).start()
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
