from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User, Trainer, Course, CourseDuration, Batch, Student, Enrollment


class AccountsAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.course = Course.objects.create(name='Python Full Stack')
        self.duration = CourseDuration.objects.create(course=self.course, months=6)
        
        # Admin User
        self.admin_user = User.objects.create_user(
            username='admin_test',
            email='admin@test.com',
            password='password123',
            role='ADMIN',
            is_staff=True,
        )

        # Trainer User & Profile
        self.trainer_user = User.objects.create_user(
            username='trainer_test',
            email='trainer@test.com',
            password='password123',
            role='TRAINER',
        )
        self.trainer = Trainer.objects.create(
            user=self.trainer_user,
            name='Test Trainer',
            course=self.course,
            phone='9876543210',
        )

        # Student User & Profile
        self.student_user = User.objects.create_user(
            username='student_test',
            email='student@test.com',
            password='password123',
            role='STUDENT',
        )
        self.student = Student.objects.create(
            user=self.student_user,
            name='Test Student',
            course=self.course,
        )

        # Batch & Enrollment
        self.batch = Batch.objects.create(
            name='TEST-BATCH-1',
            course=self.course,
            trainer=self.trainer,
            start_date=timezone.localdate(),
        )
        Enrollment.objects.create(
            student=self.student,
            batch=self.batch,
            course=self.course,
            course_duration=self.duration,
        )

    def test_token_obtain_pair_success(self):
        response = self.client.post('/api/token/', {
            'username': 'admin@test.com',
            'password': 'password123',
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        self.assertEqual(response.data['user']['role'].upper(), 'ADMIN')

    def test_token_obtain_pair_invalid_credentials(self):
        response = self.client.post('/api/token/', {
            'username': 'admin@test.com',
            'password': 'wrongpassword',
        })
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_token_refresh(self):
        token = RefreshToken.for_user(self.admin_user)
        response = self.client.post('/api/token/refresh/', {
            'refresh': str(token),
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)

    def test_current_user_me(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get('/api/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'admin_test')
        self.assertEqual(response.data['role'].upper(), 'ADMIN')

    def test_mentor_dashboard_admin_access(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get('/api/dashboard/mentor/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('batches', response.data)
        self.assertIn('metrics', response.data)
        self.assertGreaterEqual(len(response.data['batches']), 1)

    def test_mentor_dashboard_trainer_access(self):
        self.client.force_authenticate(user=self.trainer_user)
        response = self.client.get('/api/dashboard/mentor/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['trainer']['id'], self.trainer.id)
        self.assertEqual(len(response.data['batches']), 1)

    def test_student_dashboard_access(self):
        self.client.force_authenticate(user=self.student_user)
        response = self.client.get('/api/dashboard/student/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['student_name'], 'Test Student')

    def test_calendar_events_admin_and_trainer(self):
        from accounts.models import TrainerTask
        from django.utils import timezone
        today = timezone.localdate()
        TrainerTask.objects.create(
            trainer=self.trainer,
            title='Calendar Sync Test Task',
            deadline=today,
            assigned_by=self.admin_user,
        )
        self.client.force_authenticate(user=self.admin_user)
        res_admin = self.client.get(f'/api/calendar/?start={today}&end={today}')
        self.assertEqual(res_admin.status_code, status.HTTP_200_OK)
        self.assertTrue(any(ev['title'] == 'Calendar Sync Test Task' for ev in res_admin.data['events']))

        self.client.force_authenticate(user=self.trainer_user)
        res_trainer = self.client.get(f'/api/calendar/?start={today}&end={today}')
        self.assertEqual(res_trainer.status_code, status.HTTP_200_OK)
        self.assertTrue(any(ev['title'] == 'Calendar Sync Test Task' for ev in res_trainer.data['events']))

    def test_calendar_task_appears_in_admin_tasks_page(self):
        # Trainer adds task on calendar via /api/trainer/tasks/
        self.client.force_authenticate(user=self.trainer_user)
        create_res = self.client.post('/api/trainer/tasks/', {
            'title': 'Trainer Calendar Task',
            'topic': 'Django Views',
            'deadline': '2026-12-15',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)

        # Admin checks /api/admin/tasks/ (Day-to-Day Tasks page) and /api/calendar/
        self.client.force_authenticate(user=self.admin_user)
        admin_tasks_res = self.client.get('/api/admin/tasks/')
        self.assertEqual(admin_tasks_res.status_code, status.HTTP_200_OK)
        self.assertTrue(any(t['title'] == 'Trainer Calendar Task' and t['deadline'] == '2026-12-15' for t in admin_tasks_res.data))

        admin_cal_res = self.client.get('/api/calendar/?start=2026-12-01&end=2026-12-31')
        self.assertEqual(admin_cal_res.status_code, status.HTTP_200_OK)
        self.assertTrue(any(ev['title'] == 'Trainer Calendar Task' and ev['date'] == '2026-12-15' for ev in admin_cal_res.data['events']))

    def test_admin_special_day_crud_and_trainer_visibility(self):
        # Trainer cannot create a special day
        self.client.force_authenticate(user=self.trainer_user)
        forbidden_create = self.client.post('/api/calendar/special-days/', {
            'date': '2026-12-25',
            'title': 'Christmas Day',
            'category': 'holiday',
        }, format='json')
        self.assertEqual(forbidden_create.status_code, status.HTTP_403_FORBIDDEN)

        # Admin creates Christmas Day on 2026-12-25
        self.client.force_authenticate(user=self.admin_user)
        create_res = self.client.post('/api/calendar/special-days/', {
            'date': '2026-12-25',
            'title': 'Christmas Day',
            'category': 'holiday',
            'description': 'Institute closed for Christmas',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        special_day_id = create_res.data['special_day_id']

        # Trainer sees Christmas Day in /api/calendar/ and cannot delete it
        self.client.force_authenticate(user=self.trainer_user)
        cal_res = self.client.get('/api/calendar/?start=2026-12-01&end=2026-12-31')
        self.assertEqual(cal_res.status_code, status.HTTP_200_OK)
        self.assertTrue(any(
            ev['type'] == 'special' and ev['title'] == 'Christmas Day' and ev['date'] == '2026-12-25'
            for ev in cal_res.data['events']
        ))
        forbidden_delete = self.client.delete(f'/api/calendar/special-days/{special_day_id}/')
        self.assertEqual(forbidden_delete.status_code, status.HTTP_403_FORBIDDEN)

        # Admin deletes the special day and it is removed from calendar
        self.client.force_authenticate(user=self.admin_user)
        del_res = self.client.delete(f'/api/calendar/special-days/{special_day_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        cal_after = self.client.get('/api/calendar/?start=2026-12-01&end=2026-12-31')
        self.assertFalse(any(ev['type'] == 'special' and ev['title'] == 'Christmas Day' for ev in cal_after.data['events']))

    def test_trainer_cannot_submit_duplicate_overlapping_leave(self):
        self.client.force_authenticate(user=self.trainer_user)
        first = self.client.post('/api/trainer/leave/', {
            'leave_type': 'casual',
            'from_date': '2026-12-20',
            'to_date': '2026-12-21',
            'reason': 'Family event',
        }, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        duplicate = self.client.post('/api/trainer/leave/', {
            'leave_type': 'sick',
            'from_date': '2026-12-21',
            'to_date': '2026-12-22',
            'reason': 'Second overlapping request',
        }, format='json')
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)
