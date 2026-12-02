from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User, Trainer, Course, Batch, Student, TrainerTask, ClassSession, LeaveRequest, Complaint


class TrainerAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.course = Course.objects.create(name='Cyber Security')

        self.admin = User.objects.create_user(
            username='admin_trainer_test',
            email='admin_tr@test.com',
            password='password123',
            role='ADMIN',
            is_staff=True,
        )

        self.trainer_user = User.objects.create_user(
            username='abhinand_tr',
            email='abhinand@test.com',
            password='password123',
            role='TRAINER',
        )
        self.trainer = Trainer.objects.create(
            user=self.trainer_user,
            name='Abhinand',
            course=self.course,
            phone='9898989898',
            designation='Lead Trainer',
        )

        self.batch = Batch.objects.create(
            name='CS-2026-B1',
            course=self.course,
            trainer=self.trainer,
            start_date=timezone.localdate(),
        )

    def test_trainers_list(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/trainers/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(response.data), 1)

    def test_trainer_detail(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get(f'/api/trainers/{self.trainer.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['full_name'], 'Abhinand')
        self.assertEqual(response.data['designation'], 'Lead Trainer')

    def test_trainer_current_profile(self):
        self.client.force_authenticate(user=self.trainer_user)
        response = self.client.get('/api/trainer/profile/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['id'], self.trainer.id)
        self.assertEqual(response.data['full_name'], 'Abhinand')

    def test_trainer_tasks_create_and_update_status(self):
        self.client.force_authenticate(user=self.trainer_user)
        # Create Task
        res = self.client.post('/api/trainer/tasks/', {
            'title': 'Explain Network Scanning Tools',
            'topic': 'Nmap and Wireshark',
            'deadline': str(timezone.localdate()),
            'status': 'in_progress',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        task_id = res.data['id']

        # Update Task Status
        res_update = self.client.post(f'/api/trainer/tasks/{task_id}/status/', {
            'status': 'completed',
            'remarks': 'Practical demo delivered successfully',
        }, format='json')
        self.assertEqual(res_update.status_code, status.HTTP_200_OK)
        self.assertEqual(res_update.data['status'], 'completed')

    def test_trainer_session_log(self):
        self.client.force_authenticate(user=self.trainer_user)
        res = self.client.post('/api/trainer/session/', {
            'batch_id': self.batch.id,
            'summary': 'Introduction to Cryptography and Hash Functions',
            'homework': 'Practice SHA-256 hash generation with Python',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['success'])
        self.assertEqual(res.data['batch_name'], 'CS-2026-B1')

    def test_trainer_leave_request(self):
        self.client.force_authenticate(user=self.trainer_user)
        res = self.client.post('/api/trainer/leave/', {
            'leave_type': 'casual',
            'from_date': str(timezone.localdate()),
            'to_date': str(timezone.localdate()),
            'reason': 'Personal engagement',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'pending')

    def test_trainer_complaint(self):
        self.client.force_authenticate(user=self.trainer_user)
        res = self.client.post('/api/trainer/complaints/', {
            'category': 'infrastructure',
            'subject': 'Projector HDMI port issue in Lab 2',
            'description': 'HDMI cable disconnects intermittently during sessions.',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['success'])
