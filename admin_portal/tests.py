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

    def test_create_trainer_without_name_field_and_dashboard_survives(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/admin/trainers/', {
            'username': 'alfas_ui',
            'first_name': 'Alfas',
            'last_name': '',
            'email': 'alfas_test@acadeno.example',
            'password': 'StrongPassword123',
            'phone': '9876543210',
            'designation': 'UI UX',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        trainer = Trainer.objects.get(id=res.data['id'])
        self.assertEqual(trainer.name, 'Alfas')
        self.assertEqual(trainer.company_email, 'alfas_test@acadeno.example')

        dash_res = self.client.get('/api/admin/dashboard/')
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        names = [t['name'] for t in dash_res.data['trainers_list']]
        self.assertIn('Alfas', names)

    def test_create_and_update_trainer_syncs_name_and_email(self):
        self.client.force_authenticate(user=self.admin)
        create_res = self.client.post('/api/admin/trainers/', {
            'name': 'Maya Nair',
            'username': 'maya_trainer',
            'first_name': 'Maya',
            'last_name': 'Nair',
            'email': 'maya@acadeno.example',
            'password': 'StrongPassword123',
            'designation': 'Lead Mentor',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        tid = create_res.data['id']

        patch_res = self.client.patch(f'/api/admin/trainers/{tid}/', {
            'first_name': 'Maya',
            'last_name': 'Menon',
            'email': 'maya.menon@acadeno.example',
            'department_name': 'Software Engineering',
            'joined': '2026-01-15',
            'experience': '4.5',
            'domain_id': self.course.id,
        }, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)

        trainer = Trainer.objects.get(id=tid)
        self.assertEqual(trainer.name, 'Maya Menon')
        self.assertEqual(trainer.company_email, 'maya.menon@acadeno.example')
        self.assertEqual(trainer.department.name, 'Software Engineering')
        self.assertEqual(str(trainer.joined_on), '2026-01-15')
        self.assertEqual(trainer.experience, 4.5)
        self.assertEqual(trainer.course_id, self.course.id)

        # Trainer sees Admin-managed fields on their own profile page
        self.client.force_authenticate(user=trainer.user)
        profile_res = self.client.get('/api/trainer/profile/')
        self.assertEqual(profile_res.status_code, status.HTTP_200_OK)
        self.assertEqual(profile_res.data['department_name'], 'Software Engineering')
        self.assertEqual(str(profile_res.data['joined']), '2026-01-15')
        self.assertEqual(profile_res.data['experience'], 4.5)
        self.assertEqual(profile_res.data['domain_name'], self.course.name)

    def test_dashboard_survives_empty_trainer_and_student_names(self):
        from accounts.models import TrainerTask, LeaveRequest

        empty_tr_user = User.objects.create_user(
            username='empty_tr_user',
            email='empty_tr@test.com',
            first_name='BlankName',
            password='password123',
            role='TRAINER',
        )
        empty_tr = Trainer.objects.create(user=empty_tr_user, name='')

        empty_st_user = User.objects.create_user(
            username='empty_st_user',
            email='empty_st@test.com',
            first_name='BlankStu',
            password='password123',
            role='STUDENT',
        )
        empty_st = Student.objects.create(user=empty_st_user, name='')

        Attendance.objects.create(
            student=empty_st,
            attendance_date=timezone.localdate(),
            status='present',
            marked_by=empty_tr,
        )
        TrainerTask.objects.create(
            trainer=empty_tr,
            student=empty_st,
            assigned_by=self.admin,
            title='Empty name regression task',
            deadline=timezone.localdate(),
            status='pending',
        )
        LeaveRequest.objects.create(
            trainer=empty_tr,
            leave_type='casual',
            from_date=timezone.localdate(),
            to_date=timezone.localdate(),
            reason='Testing empty name fallback',
        )

        self.client.force_authenticate(user=self.admin)
        dash_res = self.client.get('/api/admin/dashboard/')
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertTrue(all(bool(t['name']) and bool(t['initials']) for t in dash_res.data['trainers_list']))
        self.assertTrue(all(bool(s['name']) for s in dash_res.data['students_daily_attendance']))
        self.assertTrue(all(bool(t['trainer_name']) for t in dash_res.data['trainer_daily_tasks']))
        self.assertTrue(all(bool(lr['trainer_name']) for lr in dash_res.data['leave_requests']))

    def test_admin_create_and_update_student_no_intern_id_crash(self):
        self.client.force_authenticate(user=self.admin)
        create_res = self.client.post('/api/admin/students/', {
            'username': 'new_admin_stu',
            'first_name': 'Riya',
            'last_name': 'Joseph',
            'email': 'riya@student.test',
            'password': 'StrongPassword123',
            'phone': '9001122334',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        sid = create_res.data['id']
        self.assertTrue(create_res.data['intern_id'].startswith('STU-'))

        student = Student.objects.get(id=sid)
        self.assertEqual(student.name, 'Riya Joseph')
        self.assertEqual(student.email, 'riya@student.test')

        patch_res = self.client.patch(f'/api/admin/students/{sid}/', {
            'first_name': 'Riya',
            'last_name': 'K',
        }, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        student.refresh_from_db()
        self.assertEqual(student.name, 'Riya K')

        dash_res = self.client.get('/api/admin/dashboard/')
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)

    def test_rbac_blocks_unauthorized_and_non_admin_users(self):
        admin_only_urls = [
            '/api/admin/dashboard/',
            '/api/admin/trainers/',
            '/api/admin/courses/',
            '/api/admin/students/',
        ]
        # Unauthenticated -> 401
        self.client.force_authenticate(user=None)
        for url in admin_only_urls:
            self.assertEqual(self.client.get(url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Student -> 403
        self.client.force_authenticate(user=self.stu_user)
        for url in admin_only_urls:
            self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)

        # Trainer -> 403 on admin-only management endpoints
        self.client.force_authenticate(user=self.trainer_user)
        for url in ['/api/admin/dashboard/', '/api/admin/trainers/']:
            self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)

    def test_syllabus_module_create_toggle_and_delete(self):
        self.client.force_authenticate(user=self.admin)
        create_res = self.client.post('/api/admin/syllabus/', {
            'course': self.course.id,
            'course_duration': self.duration.id,
            'title': 'CI/CD Pipelines',
            'weeks': 2,
            'order': 1,
        }, format='json')
        self.assertIn(create_res.status_code, (status.HTTP_200_OK, status.HTTP_201_CREATED))
        mid = create_res.data['id']

        toggle_res = self.client.post(f'/api/admin/syllabus/{mid}/toggle/')
        self.assertEqual(toggle_res.status_code, status.HTTP_200_OK)

        list_res = self.client.get(f'/api/admin/syllabus/?course={self.course.id}&duration=6')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)

        del_res = self.client.delete(f'/api/admin/syllabus/{mid}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_notifications_endpoint_for_admin_and_trainer(self):
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(self.client.get('/api/notifications/').status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=self.trainer_user)
        self.assertEqual(self.client.get('/api/notifications/').status_code, status.HTTP_200_OK)

    def test_trainer_can_view_and_update_own_profile_safely(self):
        # Trainer updates allowed self-service fields
        self.client.force_authenticate(user=self.trainer_user)
        get_res = self.client.get('/api/trainer/profile/')
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)

        patch_res = self.client.patch('/api/trainer/profile/', {
            'name': 'Senior Cloud Trainer',
            'email': 'cloud.updated@test.com',
            'phone': '9988776655',
            'designation': 'Lead DevOps Mentor',
            'experience': '5.5',
            'photo_url': 'https://example.com/trainer.png',
            # Protected fields must be ignored:
            'role': 'ADMIN',
            'is_staff': True,
            'pin': '9999',
        }, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['full_name'], 'Senior Cloud Trainer')
        self.assertEqual(patch_res.data['email'], 'cloud.updated@test.com')
        self.assertEqual(patch_res.data['phone'], '9988776655')
        self.assertEqual(patch_res.data['designation'], 'Lead DevOps Mentor')
        self.assertEqual(patch_res.data['experience'], 5.5)
        self.assertEqual(patch_res.data['photo'], 'https://example.com/trainer.png')

        # Ensure 0 years is preserved as 0 (not turned into None)
        zero_res = self.client.patch('/api/trainer/profile/', {'experience': 0}, format='json')
        self.assertEqual(zero_res.status_code, status.HTTP_200_OK)
        self.assertEqual(zero_res.data['experience'], 0)

        self.trainer.refresh_from_db()
        self.trainer_user.refresh_from_db()
        self.assertEqual(self.trainer.name, 'Senior Cloud Trainer')
        self.assertEqual(self.trainer.company_email, 'cloud.updated@test.com')
        self.assertEqual(self.trainer_user.first_name, 'Senior')
        self.assertEqual(self.trainer_user.last_name, 'Cloud Trainer')
        self.assertEqual(self.trainer_user.role, 'TRAINER')
        self.assertFalse(self.trainer_user.is_staff)
        self.assertNotEqual(self.trainer.pin, '9999')

        # Validation guards
        self.assertEqual(
            self.client.patch('/api/trainer/profile/', {'name': '   '}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch('/api/trainer/profile/', {'email': 'not-an-email'}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch('/api/trainer/profile/', {'email': self.admin.email}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch('/api/trainer/profile/', {'experience': 99}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch('/api/trainer/profile/', {'photo_url': 'javascript:alert(1)'}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Multipart image upload support
        from django.core.files.uploadedfile import SimpleUploadedFile
        tiny_png = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc`\x00\x00'
            b'\x00\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        img_file = SimpleUploadedFile('avatar.png', tiny_png, content_type='image/png')
        upload_res = self.client.patch(
            '/api/trainer/profile/',
            {'photo': img_file},
            format='multipart',
        )
        self.assertEqual(upload_res.status_code, status.HTTP_200_OK)
        self.assertIn('/media/trainer_photos/', upload_res.data['photo'])

        bad_file = SimpleUploadedFile('note.txt', b'not an image', content_type='text/plain')
        bad_upload_res = self.client.patch(
            '/api/trainer/profile/',
            {'photo': bad_file},
            format='multipart',
        )
        self.assertEqual(bad_upload_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Password change via existing authenticated endpoint
        pw_res = self.client.post('/api/admin/change-password/', {
            'old_password': 'password123',
            'new_password': 'newpassword456',
        }, format='json')
        self.assertEqual(pw_res.status_code, status.HTTP_200_OK)

        # Student cannot update trainer profile
        self.client.force_authenticate(user=self.stu_user)
        self.assertEqual(
            self.client.patch('/api/trainer/profile/', {'name': 'Hacked'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_custom_month_duration_empty_fee_and_assign_safety(self):
        # 1. Admin creates a custom 4-month track without specifying fee -> fee_amount is None
        self.client.force_authenticate(user=self.admin)
        dur_res = self.client.post(f'/api/admin/courses/{self.course.id}/durations/', {
            'months': 4,
        }, format='json')
        self.assertEqual(dur_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(dur_res.data['months'], 4)
        self.assertIsNone(dur_res.data['fee_amount'])

        # Validation: out-of-range months rejected
        bad_dur = self.client.post(f'/api/admin/courses/{self.course.id}/durations/', {
            'months': 0,
        }, format='json')
        self.assertEqual(bad_dur.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Course serializer lists the new custom duration with fee_amount=None
        crs_res = self.client.get(f'/api/admin/courses/{self.course.id}/')
        self.assertEqual(crs_res.status_code, status.HTTP_200_OK)
        custom_d = next(d for d in crs_res.data['durations'] if d['months'] == 4)
        self.assertIsNone(custom_d['fee_amount'])

        # 3. Trainer cannot wipe student modules by assigning an empty custom track
        self.client.force_authenticate(user=self.trainer_user)
        empty_assign = self.client.post(f'/api/students/{self.student.id}/assign-syllabus/', {
            'duration': 4,
            'course_id': self.course.id,
        }, format='json')
        self.assertEqual(empty_assign.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Adding a module to a custom 9-month track creates CourseDuration with empty fee
        self.client.force_authenticate(user=self.admin)
        mod_res = self.client.post('/api/admin/syllabus/', {
            'course_id': self.course.id,
            'duration_months': 9,
            'title': 'Advanced Cloud 6 Labs',  # "6" in title must NOT override explicit 9 months
            'weeks': 3,
            'order': 1,
        }, format='json')
        self.assertIn(mod_res.status_code, (status.HTTP_200_OK, status.HTTP_201_CREATED))
        cd9 = CourseDuration.objects.get(course=self.course, months=9)
        self.assertIsNone(cd9.fee_amount)

        # 5. Now trainer can assign the populated 9-month track to the student
        self.client.force_authenticate(user=self.trainer_user)
        ok_assign = self.client.post(f'/api/students/{self.student.id}/assign-syllabus/', {
            'duration': 9,
            'course_id': self.course.id,
        }, format='json')
        self.assertEqual(ok_assign.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_assign.data['duration'], 9)

    def test_supabase_storage_upload_url_delete_and_safety(self):
        from unittest.mock import MagicMock, patch
        from django.core.files.base import ContentFile
        from LMS.storage import SupabaseStorage

        storage = SupabaseStorage(
            supabase_url='https://demo.supabase.co/',
            service_key='test-service-key',
            bucket='lms-media',
        )

        # Path traversal blocked
        with self.assertRaises(ValueError):
            storage._normalize_name('../secrets.txt')

        # Unique sanitized filename
        available = storage.get_available_name('resumes/Pavana Sanath Resume (2).pdf')
        self.assertTrue(available.startswith('resumes/Pavana_Sanath_Resume__2_'))
        self.assertTrue(available.endswith('.pdf'))

        # Upload sends POST with auth headers & Content-Type
        mock_resp = MagicMock()
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False

        captured = {}

        def fake_urlopen(req, timeout=None):
            captured['url'] = req.full_url
            captured['method'] = req.get_method()
            captured['headers'] = dict(req.header_items())
            captured['data'] = req.data
            return mock_resp

        with patch('LMS.storage.urllib.request.urlopen', side_effect=fake_urlopen):
            saved = storage.save('resumes/test_resume.pdf', ContentFile(b'%PDF-1.4 demo'))

        self.assertEqual(captured['method'], 'POST')
        self.assertTrue(captured['url'].startswith('https://demo.supabase.co/storage/v1/object/lms-media/resumes/test_resume_'))
        self.assertEqual(captured['headers']['Authorization'], 'Bearer test-service-key')
        self.assertEqual(captured['headers']['Apikey'], 'test-service-key')
        self.assertEqual(captured['headers']['Content-type'], 'application/pdf')
        self.assertEqual(captured['data'], b'%PDF-1.4 demo')
        self.assertEqual(
            storage.url(saved),
            f'https://demo.supabase.co/storage/v1/object/public/lms-media/{saved}',
        )

        # Delete calls Supabase DELETE endpoint
        with patch('LMS.storage.urllib.request.urlopen', side_effect=fake_urlopen):
            storage.delete(saved)
        self.assertEqual(captured['method'], 'DELETE')
        self.assertEqual(captured['url'], 'https://demo.supabase.co/storage/v1/object/lms-media')
