import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer


class NotificationConsumer(AsyncWebsocketConsumer):
    """
    Per-user real-time notification WebSocket consumer.
    Enforces strict JWT authentication & user-scoped authorization:
    - Rejects unauthenticated connections immediately (close code 4001).
    - Subscribes only to the authenticated user's own group (`user_<id>`).
    """

    async def connect(self):
        user = self.scope.get('user')
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        self.user = user
        self.group_name = f"user_{user.id}"

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        chosen_subprotocol = self.scope.get('ws_subprotocol')
        if chosen_subprotocol:
            await self.accept(subprotocol=chosen_subprotocol)
        else:
            await self.accept()

        try:
            unread_count = await self._get_unread_count(user.id)
        except Exception:
            unread_count = 0
        await self.send(text_data=json.dumps({
            'type': 'connection_established',
            'unread_count': unread_count,
        }))

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name') and self.channel_layer:
            try:
                await self.channel_layer.group_discard(self.group_name, self.channel_name)
            except Exception:
                pass

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            payload = json.loads(text_data)
        except json.JSONDecodeError:
            return

        action = payload.get('type')
        if action == 'ping':
            await self.send(text_data=json.dumps({'type': 'pong'}))
        elif action == 'mark_read' and payload.get('id'):
            unread = await self._mark_read(self.user.id, payload.get('id'))
            await self.send(text_data=json.dumps({
                'type': 'unread_count',
                'unread_count': unread,
            }))

    async def notify_message(self, event):
        """Handler for `channel_layer.group_send(..., {'type': 'notify_message', ...})`."""
        await self.send(text_data=json.dumps({
            'type': 'notification',
            'notification': event['notification'],
            'unread_count': event.get('unread_count'),
        }))

    @database_sync_to_async
    def _get_unread_count(self, user_id):
        from django.db import close_old_connections
        from .models import Notification
        close_old_connections()
        return Notification.objects.filter(recipient_id=user_id, is_read=False).count()

    @database_sync_to_async
    def _mark_read(self, user_id, notif_id):
        from django.db import close_old_connections
        from .models import Notification
        close_old_connections()
        Notification.objects.filter(id=notif_id, recipient_id=user_id).update(is_read=True)
        return Notification.objects.filter(recipient_id=user_id, is_read=False).count()
