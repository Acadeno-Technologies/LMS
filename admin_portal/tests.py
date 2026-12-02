from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User, Trainer, Course, CourseDuration, Batch, Student, Enrollment, Attendance


class AdminPortalAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.course = Course.objects.create(name='DevOps & Cloud')
        self.duration = CourseDuration.objects.create(course=self.course, months=6)

        self.admin = User.objects.create_user(
            username='portal_admin',
            email='portal_admin@test.com',
            password='password123',
            role='ADMIN',
            is_staff=True,
            is_superuser=True,
        )

        self.trainer_user = User.objects.create_user(
            username='portal_trainer',
            email='portal_tr@test.com',
            password='password123',
            role='TRAINER',
        )
        self.trainer = Trainer.objects.create(
            user=self.trainer_user,
            name='Cloud Trainer',
            course=self.course,
            phone='9123456789',
        )

        self.batch = Batch.objects.create(
            name='DO-2026-B1',
            course=self.course,
            trainer=self.trainer,
            start_date=timezone.localdate(),
        )

        self.stu_user = User.objects.create_user(
            username='portal_stu',
            email='portal_stu@test.com',
            password='password123',
            role='STUDENT',
        )
        self.student = Student.objects.create(
            user=self.stu_user,
            name='Cloud Student',
            course=self.course,
        )
        Enrollment.objects.create(
            student=self.student,
            batch=self.batch,
            course=self.course,
            course_duration=self.duration,
        )

        Attendance.objects.create(
            student=self.student,
            attendance_date=timezone.localdate(),
            status='present',
        )

    def test_admin_dashboard_metrics(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/admin/dashboard/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('students_count', response.data)
        self.assertIn('trainers_count', response.data)
        self.assertIn('domains_count', response.data)
        self.assertIn('students_daily_attendance', response.data)

    def test_admin_courses_list_and_create(self):
        self.client.force_authenticate(user=self.admin)
        # List
        res_list = self.client.get('/api/admin/courses/')
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)

        # Create
        res_create = self.client.post('/api/admin/courses/', {
            'name': 'Artificial Intelligence',
            'category': 'Technology',
        }, format='json')
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_create.data['name'], 'Artificial Intelligence')

    def test_admin_trainers_list(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/admin/trainers/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(response.data), 1)

    def test_admin_students_list(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/admin/students/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(response.data), 1)

    def test_admin_task_list_and_create(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/admin/tasks/', {
            'trainer': self.trainer.id,
            'title': 'Prepare Docker & Kubernetes Lab Guide',
            'desc': 'Ensure minikube is installed on all machines',
            'deadline': str(timezone.localdate()),
            'status': 'in_progress',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['title'], 'Prepare Docker & Kubernetes Lab Guide')

    def test_admin_attendance_report(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/admin/attendance/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('records', response.data)
