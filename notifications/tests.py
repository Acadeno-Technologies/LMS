from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User
from LMS.asgi import application
from .models import Notification
from .utils import notify_user


class NotificationSecurityAndWSTests(TransactionTestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username='notif_admin',
            email='notif_admin@test.com',
            password='password123',
            role='ADMIN',
            is_staff=True,
        )
        self.trainer = User.objects.create_user(
            username='notif_trainer',
            email='notif_trainer@test.com',
            password='password123',
            role='TRAINER',
        )

    def test_rest_api_requires_auth_and_prevents_idor(self):
        # Unauthenticated rejected
        res_unauth = self.client.get('/api/notifications/')
        self.assertEqual(res_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # Create notification for admin
        admin_notif = Notification.objects.create(
            recipient=self.admin,
            title='Admin Only',
            message='Secret admin alert',
        )

        # Trainer cannot mark admin's notification as read (IDOR protection)
        self.client.force_authenticate(user=self.trainer)
        res_idor = self.client.post(f'/api/notifications/{admin_notif.id}/read/')
        self.assertEqual(res_idor.status_code, status.HTTP_404_NOT_FOUND)
        admin_notif.refresh_from_db()
        self.assertFalse(admin_notif.is_read)

        # Admin can list and mark their own notification as read
        self.client.force_authenticate(user=self.admin)
        res_list = self.client.get('/api/notifications/')
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertEqual(res_list.data['unread_count'], 1)

        res_read = self.client.post(f'/api/notifications/{admin_notif.id}/read/')
        self.assertEqual(res_read.status_code, status.HTTP_200_OK)
        self.assertEqual(res_read.data['unread_count'], 0)

    async def test_websocket_rejects_missing_or_invalid_jwt(self):
        # Missing token
        comm_no_token = WebsocketCommunicator(application, '/ws/notifications/')
        connected, code = await comm_no_token.connect()
        self.assertFalse(connected)

        # Invalid token
        comm_bad_token = WebsocketCommunicator(application, '/ws/notifications/?token=invalid.jwt.token')
        connected_bad, _ = await comm_bad_token.connect()
        self.assertFalse(connected_bad)

        # Invalid subprotocol token
        comm_bad_sub = WebsocketCommunicator(
            application,
            '/ws/notifications/',
            subprotocols=['acadeno-jwt', 'invalid.jwt.token'],
        )
        connected_bad_sub, _ = await comm_bad_sub.connect()
        self.assertFalse(connected_bad_sub)

    async def test_websocket_accepts_jwt_via_subprotocol_header(self):
        token = str(AccessToken.for_user(self.admin))
        comm = WebsocketCommunicator(
            application,
            '/ws/notifications/',
            subprotocols=['acadeno-jwt', token],
        )
        connected, subprotocol = await comm.connect()
        self.assertTrue(connected)
        self.assertEqual(subprotocol, 'acadeno-jwt')

        init_msg = await comm.receive_json_from()
        self.assertEqual(init_msg['type'], 'connection_established')
        await comm.disconnect()

    async def test_websocket_accepts_valid_jwt_and_receives_realtime_push(self):
        token = str(AccessToken.for_user(self.admin))
        comm = WebsocketCommunicator(application, f'/ws/notifications/?token={token}')
        connected, _ = await comm.connect()
        self.assertTrue(connected)

        # Initial connection frame
        init_msg = await comm.receive_json_from()
        self.assertEqual(init_msg['type'], 'connection_established')
        self.assertEqual(init_msg['unread_count'], 0)

        # Trigger real-time notification from Django backend
        await sync_to_async(notify_user)(
            self.admin,
            'Live Alert',
            'Student submitted for verification',
            category='student_verification',
            link='/students',
        )

        push_msg = await comm.receive_json_from()
        self.assertEqual(push_msg['type'], 'notification')
        self.assertEqual(push_msg['notification']['title'], 'Live Alert')
        self.assertEqual(push_msg['unread_count'], 1)

        await comm.disconnect()

    async def test_end_to_end_student_and_task_triggers_push_to_websocket(self):
        from accounts.models import Trainer, Course

        course = await sync_to_async(Course.objects.create)(name='Python Full Stack')
        trainer_profile = await sync_to_async(Trainer.objects.create)(
            user=self.trainer,
            name='Trainer Live',
            course=course,
        )

        # 1. Admin connects via WebSocket
        admin_token = str(AccessToken.for_user(self.admin))
        admin_comm = WebsocketCommunicator(application, f'/ws/notifications/?token={admin_token}')
        connected, _ = await admin_comm.connect()
        self.assertTrue(connected)
        await admin_comm.receive_json_from()  # connection_established

        # 2. Trainer creates a student (pending verification) via REST API
        def trainer_create_student():
            c = APIClient()
            c.force_authenticate(user=self.trainer)
            return c.post('/api/students/', {
                'name': 'Live Test Student',
                'username': 'live_test_stu',
                'email': 'live@test.com',
            }, format='json')

        res_stu = await sync_to_async(trainer_create_student)()
        self.assertEqual(res_stu.status_code, status.HTTP_201_CREATED)

        # Admin WebSocket receives notification immediately
        admin_push = await admin_comm.receive_json_from()
        self.assertEqual(admin_push['type'], 'notification')
        self.assertEqual(admin_push['notification']['category'], 'student_verification')
        self.assertIn('Live Test Student', admin_push['notification']['message'])
        await admin_comm.disconnect()

        # 3. Trainer connects via WebSocket and Admin assigns a task
        trainer_token = str(AccessToken.for_user(self.trainer))
        trainer_comm = WebsocketCommunicator(application, f'/ws/notifications/?token={trainer_token}')
        t_conn, _ = await trainer_comm.connect()
        self.assertTrue(t_conn)
        await trainer_comm.receive_json_from()  # connection_established

        def admin_assign_task():
            c = APIClient()
            c.force_authenticate(user=self.admin)
            return c.post('/api/admin/tasks/', {
                'trainer': trainer_profile.id,
                'title': 'Live Assigned Task',
                'deadline': '2026-12-20',
            }, format='json')

        res_task = await sync_to_async(admin_assign_task)()
        self.assertEqual(res_task.status_code, status.HTTP_201_CREATED)

        trainer_push = await trainer_comm.receive_json_from()
        self.assertEqual(trainer_push['type'], 'notification')
        self.assertEqual(trainer_push['notification']['category'], 'task')
        self.assertIn('Live Assigned Task', trainer_push['notification']['message'])
        await trainer_comm.disconnect()
