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

    def test_trainer_leave_request_and_admin_acceptance(self):
        # 1. Trainer submits leave request with description
        self.client.force_authenticate(user=self.trainer_user)
        apply_res = self.client.post('/api/trainer/leave/', {
            'leave_type': 'sick',
            'from_date': '2026-12-10',
            'to_date': '2026-12-11',
            'reason': 'High fever and doctor advised rest',
        }, format='json')
        self.assertEqual(apply_res.status_code, status.HTTP_201_CREATED)
        leave_id = apply_res.data['id']

        # 2. Trainer cannot approve their own leave
        forbidden_res = self.client.post(f'/api/admin/leaves/{leave_id}/review/', {
            'action': 'approve',
        }, format='json')
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Admin views leave requests (including description) and accepts
        self.client.force_authenticate(user=self.admin)
        list_res = self.client.get('/api/admin/leaves/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertTrue(any(l['id'] == leave_id and l['reason'] == 'High fever and doctor advised rest' for l in list_res.data))

        review_res = self.client.post(f'/api/admin/leaves/{leave_id}/review/', {
            'action': 'approve',
            'review_note': 'Approved, get well soon.',
        }, format='json')
        self.assertEqual(review_res.status_code, status.HTTP_200_OK)
        self.assertEqual(review_res.data['status'], 'approved')

        # 4. Trainer sees updated status in mentor dashboard
        self.client.force_authenticate(user=self.trainer_user)
        dash_res = self.client.get('/api/dashboard/mentor/')
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertTrue(any(l['id'] == leave_id and l['status'] == 'approved' for l in dash_res.data['leave_requests']))

    def test_trainer_attendance_report_is_scoped_and_shows_late_label(self):
        from datetime import timedelta

        other_course = Course.objects.create(name='Cyber Security')
        other_duration = CourseDuration.objects.create(course=other_course, months=6)
        other_trainer_user = User.objects.create_user(
            username='other_trainer',
            email='other_tr@test.com',
            password='password123',
            role='TRAINER',
        )
        other_trainer = Trainer.objects.create(
            user=other_trainer_user,
            name='Other Trainer',
            course=other_course,
            phone='9999999999',
        )
        other_batch = Batch.objects.create(
            name='CS-2026-B1',
            course=other_course,
            trainer=other_trainer,
            start_date=timezone.localdate(),
        )

        # Student belonging to self.trainer (note: setUp already created self.student with 1 present record today)
        s1_user = User.objects.create_user(username='tr_stu_1', email='s1@test.com', password='password123', role='STUDENT')
        s1 = Student.objects.create(user=s1_user, name='Own Student', course=self.course, phone='9000000001')
        Enrollment.objects.create(student=s1, batch=self.batch, course=self.course, course_duration=self.duration, status='active')

        # Student belonging to other_trainer
        s2_user = User.objects.create_user(username='tr_stu_2', email='s2@test.com', password='password123', role='STUDENT')
        s2 = Student.objects.create(user=s2_user, name='Other Student', course=other_course, phone='9000000002')
        Enrollment.objects.create(student=s2, batch=other_batch, course=other_course, course_duration=other_duration, status='active')

        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        # Pick a weekday in Mon-Sat that is not today so setUp's record doesn't share the same day
        target_day = monday + timedelta(days=1) if today == monday else monday

        Attendance.objects.create(student=s1, attendance_date=target_day, status='late', marked_by=self.trainer)
        Attendance.objects.create(student=s2, attendance_date=target_day, status='present', marked_by=other_trainer)

        self.client.force_authenticate(user=self.trainer_user)
        res = self.client.get('/api/admin/attendance/?timeframe=week')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        # Trainer should only see own trainer records (self.student present + s1 late = 2), not s2's record
        self.assertEqual(res.data['total_sessions'], 2)
        self.assertEqual(res.data['late_count'], 1)
        self.assertEqual(res.data['present_count'], 1)

        day_item = next(w for w in res.data['week_days'] if w['date'] == str(target_day))
        self.assertEqual(day_item['label'], 'Late')
        self.assertEqual(day_item['color'], '#d97706')

    def test_single_day_task_with_multiple_student_topics_checklist(self):
        s2_user = User.objects.create_user(username='task_stu_2', email='ts2@test.com', password='password123', role='STUDENT')
        s2 = Student.objects.create(user=s2_user, name='Second Student', course=self.course, phone='9000000099')

        # 1. Trainer creates ONE day task covering two students & different topics
        self.client.force_authenticate(user=self.trainer_user)
        create_res = self.client.post('/api/trainer/tasks/', {
            'title': 'Day Syllabus Plan',
            'deadline': str(timezone.localdate()),
            'status': 'pending',
            'items': [
                {'student_id': self.student.id, 'topic': 'Docker Basics'},
                {'student_id': s2.id, 'topic': 'Kubernetes Pods'},
            ],
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        task_id = create_res.data['id']
        self.assertEqual(len(create_res.data['student_topics']), 2)
        self.assertEqual(create_res.data['status'], 'pending')

        # 2. Check off first student's topic -> task becomes in_progress
        t1 = self.client.post(f'/api/trainer/tasks/{task_id}/status/', {'item_id': 1}, format='json')
        self.assertEqual(t1.status_code, status.HTTP_200_OK)
        self.assertEqual(t1.data['status'], 'in_progress')
        self.assertTrue(t1.data['student_topics'][0]['completed'])
        self.assertFalse(t1.data['student_topics'][1]['completed'])

        # 3. Check off second student's topic -> task auto-completes
        t2 = self.client.post(f'/api/trainer/tasks/{task_id}/status/', {'item_id': 2}, format='json')
        self.assertEqual(t2.status_code, status.HTTP_200_OK)
        self.assertEqual(t2.data['status'], 'completed')
        self.assertIsNotNone(t2.data['completed_on'])

        # 4. Admin can see the single day task and its student_topics checklist
        self.client.force_authenticate(user=self.admin)
        admin_res = self.client.get('/api/admin/tasks/')
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)
        found = next(item for item in admin_res.data if item['id'] == task_id)
        self.assertEqual(len(found['student_topics']), 2)
        self.assertEqual(found['status'], 'completed')
