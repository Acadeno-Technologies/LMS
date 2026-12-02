from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification
from .serializers import NotificationSerializer


class NotificationListAPIView(APIView):
    """
    GET /api/notifications/
    Returns notifications strictly scoped to the authenticated user.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user).order_by('-created_at', '-id')
        unread_count = qs.filter(is_read=False).count()
        serializer = NotificationSerializer(qs[:40], many=True)
        return Response({
            'unread_count': unread_count,
            'results': serializer.data,
        })


class NotificationMarkReadAPIView(APIView):
    """
    POST /api/notifications/<pk>/read/
    Marks a single notification as read (only if owned by request.user).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notif = Notification.objects.filter(pk=pk, recipient=request.user).first()
        if not notif:
            return Response({'error': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)
        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=['is_read'])
        unread_count = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({'success': True, 'unread_count': unread_count})


class NotificationMarkAllReadAPIView(APIView):
    """
    POST /api/notifications/read-all/
    Marks all unread notifications for request.user as read.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({'success': True, 'unread_count': 0})
