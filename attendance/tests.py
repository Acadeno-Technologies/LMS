from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User, Trainer, Course, CourseDuration, Batch, Student, Enrollment, Attendance


class AttendanceAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.course = Course.objects.create(name='MERN Stack')
        self.duration = CourseDuration.objects.create(course=self.course, months=6)

        self.admin = User.objects.create_user(
            username='admin_att_test',
            email='admin_att@test.com',
            password='password123',
            role='ADMIN',
            is_staff=True,
        )

        self.trainer_user = User.objects.create_user(
            username='misna_tr',
            email='misna@test.com',
            password='password123',
            role='TRAINER',
        )
        self.trainer = Trainer.objects.create(
            user=self.trainer_user,
            name='Misna Mentor',
            course=self.course,
        )

        self.batch = Batch.objects.create(
            name='MERN-2026-B1',
            course=self.course,
            trainer=self.trainer,
            start_date=timezone.localdate(),
        )

        # 2 Students
        self.stu1_user = User.objects.create_user(username='stu1_att', email='stu1@test.com', password='123', role='STUDENT')
        self.stu1 = Student.objects.create(user=self.stu1_user, name='Pavana', course=self.course)
        Enrollment.objects.create(student=self.stu1, batch=self.batch, course=self.course, course_duration=self.duration)

        self.stu2_user = User.objects.create_user(username='stu2_att', email='stu2@test.com', password='123', role='STUDENT')
        self.stu2 = Student.objects.create(user=self.stu2_user, name='Flint', course=self.course)
        Enrollment.objects.create(student=self.stu2, batch=self.batch, course=self.course, course_duration=self.duration)

        self.today = timezone.localdate()

    def test_get_daily_attendance_roster(self):
        self.client.force_authenticate(user=self.trainer_user)
        # Mark stu1 present first
        Attendance.objects.create(student=self.stu1, attendance_date=self.today, status='present')

        response = self.client.get(f'/api/trainer/attendance/?date={str(self.today)}')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('records', response.data)
        self.assertEqual(response.data['present_count'], 1)
        self.assertEqual(response.data['unmarked_count'], 1)

    def test_mark_single_student_attendance(self):
        self.client.force_authenticate(user=self.trainer_user)
        response = self.client.post('/api/trainer/attendance/', {
            'date': str(self.today),
            'student_id': self.stu1.id,
            'status': 'present',
            'note': 'Regular class session',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        att = Attendance.objects.filter(student=self.stu1, attendance_date=self.today).first()
        self.assertIsNotNone(att)
        self.assertEqual(att.status, 'present')

    def test_mark_batch_students_attendance(self):
        self.client.force_authenticate(user=self.trainer_user)
        response = self.client.post('/api/trainer/attendance/', {
            'date': str(self.today),
            'records': [
                {'student_id': self.stu1.id, 'status': 'present'},
                {'student_id': self.stu2.id, 'status': 'late'},
            ],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        att1 = Attendance.objects.filter(student=self.stu1, attendance_date=self.today).first()
        att2 = Attendance.objects.filter(student=self.stu2, attendance_date=self.today).first()
        self.assertEqual(att1.status, 'present')
        self.assertEqual(att2.status, 'late')

    def test_student_attendance_create_or_update(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.post(f'/api/students/{self.stu1.id}/attendance/', {
            'date': str(self.today),
            'status': 'halfday',
            'note': 'Attended morning only',
        }, format='json')
        self.assertIn(response.status_code, [status.HTTP_200_OK, status.HTTP_201_CREATED])

        att = Attendance.objects.filter(student=self.stu1, attendance_date=self.today).first()
        self.assertIsNotNone(att)
        self.assertEqual(att.status, 'halfday')

    def test_attendance_detail_view_and_patch(self):
        self.client.force_authenticate(user=self.admin)
        att = Attendance.objects.create(
            student=self.stu1,
            attendance_date=self.today,
            status='present',
        )
        # PATCH to leave
        res_patch = self.client.patch(f'/api/attendance/{att.id}/', {
            'status': 'leave',
        }, format='json')
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        att.refresh_from_db()
        self.assertEqual(att.status, 'leave')

        # DELETE record
        res_del = self.client.delete(f'/api/attendance/{att.id}/')
        self.assertEqual(res_del.status_code, status.HTTP_200_OK)
        self.assertFalse(Attendance.objects.filter(id=att.id).exists())


class AttendanceReminderTaskTests(TestCase):
    def setUp(self):
        self.course = Course.objects.create(name='Python Full Stack')
        self.duration = CourseDuration.objects.create(course=self.course, months=6)
        self.trainer_user = User.objects.create_user(
            username='rem_trainer',
            email='rem_trainer@test.com',
            password='password123',
            role='TRAINER',
        )
        self.trainer = Trainer.objects.create(
            user=self.trainer_user,
            name='Reminder Trainer',
            course=self.course,
        )
        self.batch = Batch.objects.create(
            name='PFS-MORNING-B1',
            course=self.course,
            trainer=self.trainer,
            start_date=timezone.localdate(),
        )
        self.stu_user = User.objects.create_user(
            username='rem_stu',
            email='rem_stu@test.com',
            password='password123',
            role='STUDENT',
        )
        self.stu = Student.objects.create(
            user=self.stu_user,
            name='Reminder Student',
            course=self.course,
        )
        Enrollment.objects.create(
            student=self.stu,
            batch=self.batch,
            course=self.course,
            course_duration=self.duration,
        )
        self.today = timezone.localdate()

    def test_sends_reminder_when_attendance_unmarked_and_deduplicates(self):
        from attendance.tasks import send_missing_attendance_reminders
        from notifications.models import Notification

        res1 = send_missing_attendance_reminders()
        self.assertEqual(res1['notified'], 1)
        self.assertEqual(
            Notification.objects.filter(recipient=self.trainer_user, title='Attendance Reminder').count(),
            1,
        )

        # Running again on the same day should not create a duplicate notification
        res2 = send_missing_attendance_reminders()
        self.assertEqual(res2['notified'], 0)
        self.assertEqual(
            Notification.objects.filter(recipient=self.trainer_user, title='Attendance Reminder').count(),
            1,
        )

    def test_skips_reminder_when_attendance_already_marked(self):
        from attendance.tasks import send_missing_attendance_reminders
        from notifications.models import Notification

        Attendance.objects.create(
            student=self.stu,
            attendance_date=self.today,
            status='present',
            marked_by=self.trainer,
        )
        res = send_missing_attendance_reminders()
        self.assertEqual(res['notified'], 0)
        self.assertEqual(
            Notification.objects.filter(recipient=self.trainer_user, title='Attendance Reminder').count(),
            0,
        )

    def test_skips_reminder_on_holiday_or_approved_leave(self):
        from accounts.models import LeaveRequest, SpecialDay
        from attendance.tasks import send_missing_attendance_reminders
        from notifications.models import Notification

        leave = LeaveRequest.objects.create(
            trainer=self.trainer,
            leave_type='casual',
            from_date=self.today,
            to_date=self.today,
            reason='Personal work',
            status='approved',
        )
        res_leave = send_missing_attendance_reminders()
        self.assertEqual(res_leave['notified'], 0)
        leave.delete()

        SpecialDay.objects.create(
            date=self.today,
            title='Christmas Day',
            category='holiday',
        )
        res_holiday = send_missing_attendance_reminders()
        self.assertEqual(res_holiday['skipped'], 'holiday')
        self.assertEqual(
            Notification.objects.filter(recipient=self.trainer_user, title='Attendance Reminder').count(),
            0,
        )
