from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User, Trainer, Course, CourseDuration, Batch, Student, Enrollment, Attendance


class StudentAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.course1 = Course.objects.create(name='React JS')
        self.course2 = Course.objects.create(name='Data Analytics')
        self.duration1 = CourseDuration.objects.create(course=self.course1, months=6)
        self.duration2 = CourseDuration.objects.create(course=self.course2, months=6)

        self.admin = User.objects.create_user(
            username='admin_stu_test',
            email='admin_stu@test.com',
            password='password123',
            role='ADMIN',
            is_staff=True,
        )

        self.trainer_user = User.objects.create_user(
            username='trainer_react',
            email='trainer_react@test.com',
            password='password123',
            role='TRAINER',
        )
        self.trainer = Trainer.objects.create(
            user=self.trainer_user,
            name='Arathy Mentor',
            course=self.course1,
        )

        self.batch = Batch.objects.create(
            name='REACT-2026-B1',
            course=self.course1,
            trainer=self.trainer,
            start_date=timezone.localdate(),
        )

        # Student 1 (React)
        self.stu1_user = User.objects.create_user(
            username='aswin_stu',
            email='aswin@test.com',
            password='password123',
            role='STUDENT',
        )
        self.stu1 = Student.objects.create(
            user=self.stu1_user,
            name='Aswin Kumar',
            course=self.course1,
            status='active',
        )
        Enrollment.objects.create(student=self.stu1, batch=self.batch, course=self.course1, course_duration=self.duration1)

        # Student 2 (Data Analytics)
        self.stu2_user = User.objects.create_user(
            username='alna_stu',
            email='alna@test.com',
            password='password123',
            role='STUDENT',
        )
        self.stu2 = Student.objects.create(
            user=self.stu2_user,
            name='Alna Shaji',
            course=self.course2,
            status='active',
        )

        # Attendance for Student 1
        Attendance.objects.create(
            student=self.stu1,
            attendance_date=timezone.localdate(),
            status='present',
        )

    def test_student_list_success(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/students/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(response.data), 2)

    def test_student_list_fields_and_performance(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/students/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        item = next((s for s in response.data if s['id'] == self.stu1.id), None)
        self.assertIsNotNone(item)
        self.assertEqual(item['full_name'], 'Aswin Kumar')
        self.assertEqual(item['intern_id'], f"STU-{self.stu1.id:04d}")
        self.assertEqual(item['course_name'], 'React JS')
        self.assertEqual(item['batch_name'], 'REACT-2026-B1')
        self.assertEqual(item['trainer_name'], 'Arathy Mentor')
        self.assertIn('attendance', item)
        self.assertEqual(item['attendance']['today_status'], 'present')
        self.assertEqual(item['attendance']['present_count'], 1)

    def test_filter_students_by_trainer(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get(f'/api/students/?trainer_id={self.trainer.id}')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [s['id'] for s in response.data]
        self.assertIn(self.stu1.id, ids)
        self.assertNotIn(self.stu2.id, ids)

    def test_filter_students_by_course(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get(f'/api/students/?course_id={self.course2.id}')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [s['id'] for s in response.data]
        self.assertIn(self.stu2.id, ids)
        self.assertNotIn(self.stu1.id, ids)

    def test_filter_students_by_search(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/students/?search=Aswin')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [s['id'] for s in response.data]
        self.assertIn(self.stu1.id, ids)
        self.assertNotIn(self.stu2.id, ids)

    def test_student_detail_view(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get(f'/api/students/{self.stu1.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['id'], self.stu1.id)
        self.assertIn('all_attendances', response.data)
        self.assertEqual(len(response.data['all_attendances']), 1)

    def test_student_course_status_update(self):
        self.client.force_authenticate(user=self.trainer_user)
        response = self.client.post(
            f'/api/students/{self.stu1.id}/status/',
            data={'status': 'completed'},
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.stu1.refresh_from_db()
        self.assertEqual(self.stu1.status, 'completed')

    def test_trainer_creates_student_pending_verification(self):
        self.client.force_authenticate(user=self.trainer_user)
        payload = {
            'name': 'Rahul Trainer Added',
            'username': 'rahul_trainer',
            'email': 'rahul@test.com',
            'phone': '9988776655',
            'course_id': self.course1.id,
            'batch_id': self.batch.id,
            'track': 'MERN Stack',
        }
        response = self.client.post('/api/students/', data=payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        new_stu = Student.objects.filter(name='Rahul Trainer Added').first()
        self.assertIsNotNone(new_stu)
        self.assertEqual(new_stu.status, 'pending_verification')

    def test_admin_creates_student_immediately_active(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            'name': 'Pooja Admin Added',
            'username': 'pooja_admin',
            'email': 'pooja@test.com',
            'phone': '9988776644',
            'course_id': self.course1.id,
            'batch_id': self.batch.id,
            'track': 'React Track',
        }
        response = self.client.post('/api/students/', data=payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        new_stu = Student.objects.filter(name='Pooja Admin Added').first()
        self.assertIsNotNone(new_stu)
        self.assertEqual(new_stu.status, 'active')

    def test_admin_verifies_student(self):
        # Create student with pending_verification
        pending_user = User.objects.create_user(username='pending_stu', email='p@test.com', password='pw')
        pending_stu = Student.objects.create(
            user=pending_user,
            name='Pending Student',
            course=self.course1,
            status='pending_verification'
        )
        Enrollment.objects.create(student=pending_stu, batch=self.batch, course=self.course1, course_duration=self.duration1, status='pending')

        self.client.force_authenticate(user=self.admin)
        response = self.client.post(f'/api/students/{pending_stu.id}/verify/', data={'action': 'approve'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        pending_stu.refresh_from_db()
        self.assertEqual(pending_stu.status, 'active')
        enr = pending_stu.enrollments.first()
        self.assertEqual(enr.status, 'active')

    def test_trainer_cannot_verify_student(self):
        pending_user = User.objects.create_user(username='pending_stu2', email='p2@test.com', password='pw')
        pending_stu = Student.objects.create(
            user=pending_user,
            name='Pending Student 2',
            course=self.course1,
            status='pending_verification'
        )
        self.client.force_authenticate(user=self.trainer_user)
        response = self.client.post(f'/api/students/{pending_stu.id}/verify/', data={'action': 'approve'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_filter_pending_verification(self):
        pending_user = User.objects.create_user(username='pending_stu3', email='p3@test.com', password='pw')
        pending_stu = Student.objects.create(
            user=pending_user,
            name='Pending Student 3',
            course=self.course1,
            status='pending_verification'
        )
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/students/?status=pending_verification')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [s['id'] for s in response.data]
        self.assertIn(pending_stu.id, ids)
        self.assertNotIn(self.stu1.id, ids)
