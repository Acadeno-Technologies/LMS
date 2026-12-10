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

        # Pending student must NOT appear in attendance roster until Admin accepts
        att_res = self.client.get('/api/trainer/attendance/')
        self.assertEqual(att_res.status_code, status.HTTP_200_OK)
        roster_ids = [r['student_id'] for r in att_res.data['records']]
        self.assertNotIn(new_stu.id, roster_ids)

        # Admin approves -> student becomes active and appears in attendance roster
        self.client.force_authenticate(user=self.admin)
        verify_res = self.client.post(f'/api/students/{new_stu.id}/verify/', {'action': 'approve'}, format='json')
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.trainer_user)
        att_res_after = self.client.get('/api/trainer/attendance/')
        roster_ids_after = [r['student_id'] for r in att_res_after.data['records']]
        self.assertIn(new_stu.id, roster_ids_after)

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

    def test_create_student_with_resume_upload_linkedin_and_github(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_authenticate(user=self.admin)
        resume = SimpleUploadedFile('test_cv.pdf', b'%PDF-1.4 dummy content', content_type='application/pdf')
        response = self.client.post(
            '/api/students/',
            data={
                'name': 'Arjun Upload Test',
                'username': 'arjun_upload',
                'email': 'arjun@test.com',
                'linkedin_url': 'https://linkedin.com/in/arjun',
                'github_url': 'https://github.com/arjun',
                'resume_file': resume,
            },
            format='multipart',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        stu = Student.objects.filter(name='Arjun Upload Test').first()
        self.assertIsNotNone(stu)
        self.assertEqual(stu.linkedin_url, 'https://linkedin.com/in/arjun')
        self.assertEqual(stu.github_url, 'https://github.com/arjun')
        self.assertTrue(bool(stu.resume_file))
        if stu.resume_file:
            stu.resume_file.delete(save=False)

    def test_blacklist_and_remove_student(self):
        # Admin blacklists student
        self.client.force_authenticate(user=self.admin)
        bl_res = self.client.post(f'/api/students/{self.stu2.id}/status/', {'status': 'blacklisted'}, format='json')
        self.assertEqual(bl_res.status_code, status.HTTP_200_OK)
        self.stu2.refresh_from_db()
        self.assertEqual(self.stu2.status, 'blacklisted')

        # Blacklisted student excluded from attendance roster
        att_res = self.client.get('/api/trainer/attendance/')
        self.assertNotIn(self.stu2.id, [r['student_id'] for r in att_res.data['records']])

        # Trainer cannot permanently remove student
        self.client.force_authenticate(user=self.trainer_user)
        forbid_res = self.client.delete(f'/api/students/{self.stu1.id}/')
        self.assertEqual(forbid_res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin removes student
        self.client.force_authenticate(user=self.admin)
        del_res = self.client.delete(f'/api/students/{self.stu2.id}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Student.objects.filter(id=self.stu2.id).exists())

    def test_trainer_evaluation_mock_placement_and_soft_skills(self):
        # 1. Trainer records mock interview for their student (stu1)
        self.client.force_authenticate(user=self.trainer_user)
        mock_res = self.client.post(f'/api/students/{self.stu1.id}/mock-interviews/', {
            'round': 'technical',
            'score': 8.5,
            'feedback': 'Strong Django & REST concepts',
        }, format='json')
        self.assertEqual(mock_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(mock_res.data['score'], 8.5)

        # 2. Trainer cannot evaluate an unassigned student (stu2)
        forbid_mock = self.client.post(f'/api/students/{self.stu2.id}/mock-interviews/', {
            'round': 'hr',
            'score': 7.0,
        }, format='json')
        self.assertEqual(forbid_mock.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Trainer rates and clears soft skills
        s1 = self.client.post(f'/api/students/{self.stu1.id}/skills/', {
            'skill_name': 'Communication',
            'rating': 4,
        }, format='json')
        self.assertEqual(s1.status_code, status.HTTP_200_OK)
        self.assertEqual(s1.data['soft_skills']['ratings']['Communication'], 4)
        self.assertEqual(s1.data['soft_skills']['average'], 4.0)

        s2 = self.client.post(f'/api/students/{self.stu1.id}/skills/', {
            'skill_name': 'Teamwork',
            'rating': 5,
        }, format='json')
        self.assertEqual(s2.status_code, status.HTTP_200_OK)
        self.assertEqual(s2.data['soft_skills']['average'], 4.5)

        # Clear Communication rating (rating=0)
        s_clear = self.client.post(f'/api/students/{self.stu1.id}/skills/', {
            'skill_name': 'Communication',
            'rating': 0,
        }, format='json')
        self.assertEqual(s_clear.status_code, status.HTTP_200_OK)
        self.assertEqual(s_clear.data['soft_skills']['ratings']['Communication'], 0)
        self.assertEqual(s_clear.data['soft_skills']['average'], 5.0)

        # 4. Trainer updates placement status
        pl_res = self.client.patch(f'/api/students/{self.stu1.id}/', {
            'placement_status': 'placement_ready',
        }, format='json')
        self.assertEqual(pl_res.status_code, status.HTTP_200_OK)

        # 5. Admin views student detail (read-only) and cannot mutate trainer evaluation
        self.client.force_authenticate(user=self.admin)
        detail_res = self.client.get(f'/api/students/{self.stu1.id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data['placement_status'], 'placement_ready')
        self.assertEqual(len(detail_res.data['mock_interviews']), 1)
        self.assertEqual(detail_res.data['soft_skills']['ratings']['Teamwork'], 5)

        admin_mock = self.client.post(f'/api/students/{self.stu1.id}/mock-interviews/', {
            'round': 'hr',
            'score': 9.0,
        }, format='json')
        self.assertEqual(admin_mock.status_code, status.HTTP_403_FORBIDDEN)

        admin_skill = self.client.post(f'/api/students/{self.stu1.id}/skills/', {
            'skill_name': 'Communication',
            'rating': 5,
        }, format='json')
        self.assertEqual(admin_skill.status_code, status.HTTP_403_FORBIDDEN)
