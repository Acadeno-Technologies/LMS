import datetime
from django.utils import timezone
from django.db import models, transaction
from rest_framework import generics, permissions, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import (
    User,
    Trainer,
    Student,
    Course,
    Attendance,
    AttendanceStatus,
    TrainerTask,
    TrainerCourse,
    TaskStatus,
    Batch,
    Enrollment,
    ClassSession,
    SessionTopic,
    Assignment,
    AssignmentSubmission,
    SpecialDay,
    Complaint,
    ComplaintCategory,
    LeaveRequest,
    LeaveType,
    MockInterview,
    Module,
    ModuleProgress,
    MentorProfile,
    InternProfile,
    Domain,
    SyllabusModule,
)
from .serializers import CustomTokenObtainPairSerializer, TrainerSerializer, StudentSerializer


# ==========================================
# REST API (JWT) Views
# ==========================================

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class CurrentUserView(APIView):
    """
    Returns the authenticated user details along with profile info.
    Requires Bearer <JWT_ACCESS_TOKEN> in Authorization header.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.is_staff or user.is_superuser or user.role in ['admin', 'ADMIN']:
            effective_role = 'ADMIN'
        elif user.role in ['trainer', 'TRAINER', 'mentor', 'MENTOR']:
            effective_role = 'MENTOR'
        elif user.role in ['student', 'STUDENT', 'intern', 'INTERN']:
            effective_role = 'INTERN'
        else:
            effective_role = user.role

        data = {
            'id': user.id,
            'username': user.username,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'role': effective_role,
            'is_staff': user.is_staff,
        }

        if hasattr(user, 'trainer_profile'):
            profile = user.trainer_profile
            data['trainer_profile'] = {
                'id': profile.id,
                'name': profile.name,
                'designation': profile.designation,
                'domain': profile.course.name if profile.course else None,
                'phone': profile.phone,
            }
        elif hasattr(user, 'student_profile'):
            profile = user.student_profile
            data['student_profile'] = {
                'id': profile.id,
                'name': profile.name,
                'domain': profile.course.name if profile.course else None,
                'track': profile.track,
            }

        return Response(data)


# ============================================================
# COMPREHENSIVE TRAINER DASHBOARD & OPERATIONS
# ============================================================

class MentorDashboardAPIView(APIView):
    """
    GET /api/dashboard/mentor/
    Complete Trainer Workspace returning all trainer-related fields:
    Profile, Batches, Today's Session, Attendance, Tasks, Students, Assignments, Leave, Complaints
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        today = timezone.localdate()
        is_admin = getattr(request.user, 'role', '').upper() == 'ADMIN' or request.user.is_superuser or request.user.is_staff

        if not trainer:
            trainer_id = request.query_params.get('trainer_id')
            if trainer_id:
                trainer = Trainer.objects.filter(id=trainer_id).first()
            if not trainer:
                trainer = Trainer.objects.first()
            if not trainer and not is_admin:
                return Response({'error': 'Trainer profile not found for this user.'}, status=status.HTTP_404_NOT_FOUND)

        # 1. Batches (bulk-annotated to avoid per-batch N+1 queries)
        if is_admin:
            trainer_id = request.query_params.get('trainer_id')
            if trainer_id:
                batches_qs = Batch.objects.filter(trainer_id=trainer_id)
            else:
                batches_qs = Batch.objects.all()
        else:
            batches_qs = (
                Batch.objects.filter(models.Q(trainer=trainer) | models.Q(course=trainer.course)).distinct()
                if trainer
                else Batch.objects.all()
            )
        batches = list(
            batches_qs.select_related('course', 'trainer').annotate(
                enrolled_count=models.Count('enrollments', distinct=True)
            )
        )
        course_ids = {b.course_id for b in batches if b.course_id}
        batch_ids = [b.id for b in batches]

        module_count_map = dict(
            Module.objects.filter(course_duration__course_id__in=course_ids)
            .values('course_duration__course_id')
            .annotate(c=models.Count('id'))
            .values_list('course_duration__course_id', 'c')
        ) if course_ids else {}

        done_module_map = dict(
            ModuleProgress.objects.filter(enrollment__batch_id__in=batch_ids, is_done=True)
            .values('enrollment__batch_id')
            .annotate(c=models.Count('module_id', distinct=True))
            .values_list('enrollment__batch_id', 'c')
        ) if batch_ids else {}

        course_student_count_map = dict(
            Student.objects.filter(course_id__in=course_ids)
            .values('course_id')
            .annotate(c=models.Count('id'))
            .values_list('course_id', 'c')
        ) if course_ids else {}

        batches_data = []
        for b in batches:
            total_m = module_count_map.get(b.course_id, 0) if b.course_id else 0
            done_m = done_module_map.get(b.id, 0) if b.course_id else 0
            prog = round((done_m / total_m) * 100) if total_m > 0 else 65

            st_count = b.enrolled_count
            if st_count == 0 and b.course_id:
                st_count = course_student_count_map.get(b.course_id, 0)

            batches_data.append({
                'id': b.id,
                'name': b.name,
                'course_name': b.course.name if b.course else '—',
                'course_id': b.course.id if b.course else None,
                'timing': b.timing or 'Standard Hours',
                'schedule': b.timing or 'Active Schedule',
                'start_date': str(b.start_date) if b.start_date else '—',
                'end_date': str(b.end_date) if b.end_date else '—',
                'students_count': st_count,
                'progress': prog,
            })

        # 2. Students Handled (only enrolled/verified students, excluding pending_verification & blacklisted)
        base_students_qs = (
            Student.objects.exclude(status__in=['pending_verification', 'blacklisted'])
            .select_related('user', 'course', 'trainer')
            .prefetch_related('enrollments__batch')
        )
        if is_admin and not request.query_params.get('trainer_id'):
            students = list(base_students_qs.order_by('name'))
        else:
            students = list(
                base_students_qs.filter(
                    models.Q(trainer=trainer) |
                    models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
                ).distinct().order_by('name')
            )

        # 3. Today's Class Session
        session = ClassSession.objects.filter(trainer=trainer, session_date=today).first()
        session_data = {
            'id': session.id,
            'batch_id': session.batch.id if session.batch else None,
            'batch_name': session.batch.name if session.batch else '—',
            'summary': session.summary or '',
            'homework': session.homework or '',
            'start_time': str(session.start_time) if session.start_time else '',
            'end_time': str(session.end_time) if session.end_time else '',
        } if session else None

        # 4. Tasks Assigned to Trainer
        tasks = TrainerTask.objects.filter(trainer=trainer).select_related('student', 'assigned_by').order_by('-deadline', '-id')
        tasks_data = [
            {
                'id': t.id,
                'title': t.title,
                'topic': t.topic or '',
                'student_id': t.student_id,
                'student_name': t.student.name if t.student else 'All Students',
                'student_reg_no': getattr(t.student, 'reg_no', f"STU-{t.student.id:04d}") if t.student else '',
                'student_topics': t.student_topics or [],
                'description': t.description,
                'desc': t.desc,
                'deadline': str(t.deadline) if t.deadline else str(today),
                'status': t.status,
                'remarks': t.remarks or '',
                'created_on': str(t.created_on) if t.created_on else '',
                'completed_on': str(t.completed_on) if t.completed_on else '',
                'is_self_planned': (t.assigned_by_id == request.user.id),
                'assigned_by': 'You (Self-planned)' if t.assigned_by_id == request.user.id else (t.assigned_by.get_full_name() or t.assigned_by.username if t.assigned_by else 'Admin'),
            }
            for t in tasks
        ]
        open_tasks = [t for t in tasks if t.status != 'completed']

        # 5. Today's Attendance Overview (evaluated once in memory)
        student_ids = [s.id for s in students]
        today_att = list(Attendance.objects.filter(attendance_date=today, student_id__in=student_ids)) if student_ids else []
        present_count = sum(1 for a in today_att if a.status in ['present', 'late', 'P', 'L'])
        absent_count = sum(1 for a in today_att if a.status in ['absent', 'A'])
        total_att = len(today_att)
        att_rate = round((present_count / total_att) * 100) if total_att > 0 else 0

        # Student Roster
        att_map = {a.student_id: a.status for a in today_att}
        students_data = []
        for s in students:
            enrs = list(s.enrollments.all())
            batch_name = enrs[0].batch.name if enrs and enrs[0].batch else 'Batch B1'
            students_data.append({
                'id': s.id,
                'name': s.name,
                'email': s.email or (s.user.email if s.user else ''),
                'phone': s.phone or 'Not provided',
                'track': s.track or (s.course.name if s.course else 'General'),
                'course_name': s.course.name if s.course else 'General',
                'batch': batch_name,
                'placement_status': s.get_placement_status_display(),
                'status': s.get_status_display(),
                'attendance_today': att_map.get(s.id, 'unmarked'),
            })

        # 6. Assignments
        assignments = (
            Assignment.objects.filter(trainer=trainer)
            .select_related('batch')
            .annotate(submissions_count=models.Count('submissions'))
            .order_by('-assigned_on', 'id')
        )
        assignments_data = [
            {
                'id': a.id,
                'title': a.title,
                'batch_name': a.batch.name if a.batch else '—',
                'description': a.description,
                'assigned_on': str(a.assigned_on) if a.assigned_on else '',
                'due_date': str(a.due_date) if a.due_date else 'No due date',
                'max_score': a.max_score,
                'submissions_count': a.submissions_count,
            }
            for a in assignments
        ]

        # 7. Leave Requests
        leaves = LeaveRequest.objects.filter(trainer=trainer).order_by('-applied_at')
        leaves_data = [
            {
                'id': lr.id,
                'leave_type': lr.get_leave_type_display(),
                'from_date': str(lr.from_date),
                'to_date': str(lr.to_date),
                'reason': lr.reason,
                'status': lr.status,
                'review_note': lr.review_note or '',
                'applied_at': lr.applied_at.strftime('%Y-%m-%d') if lr.applied_at else '',
            }
            for lr in leaves
        ]

        # 8. Complaints
        complaints = Complaint.objects.filter(trainer=trainer).order_by('-created_at')
        complaints_data = [
            {
                'id': c.id,
                'category': c.get_category_display(),
                'subject': c.subject,
                'description': c.description,
                'status': c.status,
                'admin_response': c.admin_response or '',
                'created_at': c.created_at.strftime('%Y-%m-%d') if c.created_at else '',
            }
            for c in complaints
        ]

        return Response({
            'trainer': {
                'id': trainer.id if trainer else 0,
                'name': trainer.name if trainer else (request.user.get_full_name() or request.user.username),
                'designation': (trainer.designation if trainer else 'Senior Trainer') or 'Senior Trainer',
                'email': (trainer.company_email if trainer else None) or request.user.email,
                'phone': (trainer.phone if trainer else None) or 'Not provided',
                'experience': float(trainer.experience_years) if trainer and trainer.experience_years else 0,
                'joined': str(trainer.joined_on) if trainer and trainer.joined_on else '—',
                'course_name': trainer.course.name if trainer and trainer.course else 'General',
                'pin': trainer.pin if trainer else None,
            },
            'metrics': {
                'students_count': len(students),
                'batches_count': len(batches_data),
                'present_today': present_count,
                'absent_today': absent_count,
                'attendance_rate': att_rate,
                'open_tasks_count': len(open_tasks),
                'assignments_count': len(assignments_data),
            },
            'batches': batches_data,
            'today_session': session_data,
            'students': students_data,
            'tasks': tasks_data,
            'assignments': assignments_data,
            'leave_requests': leaves_data,
            'complaints': complaints_data,
        })


class TrainerSessionLogAPIView(APIView):
    """
    POST /api/trainer/session/
    Save what was taught today, homework, and session timings.
    Body: {"batch_id": 1, "summary": "...", "homework": "...", "start_time": "10:00", "end_time": "13:00"}
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        if not trainer:
            return Response({'error': 'Trainer profile not found.'}, status=status.HTTP_403_FORBIDDEN)

        today = timezone.localdate()
        batch_id = request.data.get('batch_id')
        batch = Batch.objects.filter(pk=batch_id, trainer=trainer).first() if batch_id else Batch.objects.filter(trainer=trainer).first()

        if not batch:
            return Response({'error': 'Valid batch not found for this trainer.'}, status=status.HTTP_400_BAD_REQUEST)

        summary = request.data.get('summary', '')
        homework = request.data.get('homework', '')
        start_time = request.data.get('start_time') or None
        end_time = request.data.get('end_time') or None

        session, created = ClassSession.objects.update_or_create(
            batch=batch,
            session_date=today,
            defaults={
                'trainer': trainer,
                'summary': summary,
                'homework': homework,
                'start_time': start_time,
                'end_time': end_time,
            }
        )
        return Response({
            'success': True,
            'message': 'Class session logged successfully.',
            'session_id': session.id,
            'batch_name': batch.name,
            'summary': session.summary,
            'homework': session.homework,
        })


class TrainerAttendanceMarkAPIView(APIView):
    """
    GET  /api/trainer/attendance/?date=YYYY-MM-DD
    Returns day-to-day attendance records for all students under this trainer for a given date.

    POST /api/trainer/attendance/
    Trainer marks or updates attendance for their students on any given date.
    Body: 
      Single: {"student_id": 1, "status": "present", "date": "2026-11-30", "note": ""}
      Batch:  {"date": "2026-11-30", "records": [{"student_id": 1, "status": "present"}, ...]}
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        is_admin = getattr(request.user, 'role', '').upper() == 'ADMIN' or request.user.is_superuser or request.user.is_staff
        if not trainer and not is_admin:
            return Response({'error': 'Trainer or Admin profile not found.'}, status=status.HTTP_403_FORBIDDEN)

        date_param = request.query_params.get('date')
        if date_param:
            try:
                target_date = datetime.date.fromisoformat(str(date_param).strip())
            except ValueError:
                target_date = timezone.localdate()
        else:
            target_date = timezone.localdate()

        if is_admin:
            students = Student.objects.exclude(status__in=['pending_verification', 'blacklisted']).select_related('course').all().order_by('name')
        else:
            students = Student.objects.exclude(status__in=['pending_verification', 'blacklisted']).filter(
                models.Q(trainer=trainer) |
                models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
            ).distinct().order_by('name')

        att_records = {
            att.student_id: {
                'status': att.status,
                'note': att.note,
                'id': att.id,
                'marked_by': att.marked_by.name if att.marked_by else '',
                'marked_time': timezone.localtime(att.marked_at).strftime('%I:%M %p') if att.marked_at else '',
                'marked_at': att.marked_at.isoformat() if att.marked_at else '',
            }
            for att in Attendance.objects.filter(attendance_date=target_date, student__in=students).select_related('marked_by')
        }

        records = [
            {
                'student_id': s.id,
                'name': s.name,
                'reg_no': getattr(s, 'reg_no', f"STU-{s.id:04d}"),
                'track': s.track or (s.course.name if s.course else 'General'),
                'course_name': s.course.name if s.course else 'General',
                'photo_url': s.photo_url or '',
                'status': att_records.get(s.id, {}).get('status', None),
                'note': att_records.get(s.id, {}).get('note', ''),
                'marked_by': att_records.get(s.id, {}).get('marked_by', ''),
                'marked_time': att_records.get(s.id, {}).get('marked_time', ''),
                'marked_at': att_records.get(s.id, {}).get('marked_at', ''),
                'attendance_id': att_records.get(s.id, {}).get('id', None),
            }
            for s in students
        ]

        present_count = sum(1 for r in records if r['status'] in ['present', 'P'])
        late_count = sum(1 for r in records if r['status'] in ['late', 'L'])
        absent_count = sum(1 for r in records if r['status'] in ['absent', 'A'])
        halfday_count = sum(1 for r in records if r['status'] in ['halfday', 'HD', 'half_day'])
        unmarked_count = sum(1 for r in records if not r['status'])

        return Response({
            'date': str(target_date),
            'records': records,
            'present_count': present_count,
            'late_count': late_count,
            'absent_count': absent_count,
            'halfday_count': halfday_count,
            'unmarked_count': unmarked_count,
            'total_students': len(records),
        })

    def post(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        is_admin = getattr(request.user, 'role', '').upper() == 'ADMIN' or request.user.is_superuser or request.user.is_staff
        if not trainer and not is_admin:
            return Response({'error': 'Trainer or Admin profile not found.'}, status=status.HTTP_403_FORBIDDEN)

        date_param = request.data.get('date')
        if date_param:
            try:
                target_date = datetime.date.fromisoformat(str(date_param).strip())
            except ValueError:
                target_date = timezone.localdate()
        else:
            target_date = timezone.localdate()

        records_data = request.data.get('records', [])
        single_student_id = request.data.get('student_id')
        if single_student_id:
            records_data = [{
                'student_id': single_student_id,
                'status': request.data.get('status', 'present'),
                'note': request.data.get('note', ''),
            }]

        updated = 0
        for item in records_data:
            s_id = item.get('student_id')
            st_val = item.get('status', 'present')
            note = item.get('note', '')
            if s_id and st_val:
                try:
                    student_qs = Student.objects.filter(id=s_id)
                    if not is_admin and trainer:
                        student_qs = student_qs.filter(
                            models.Q(trainer=trainer) |
                            models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
                        ).distinct()
                    student = student_qs.first()
                    if not student:
                        continue
                    enrollment = student.enrollments.first()
                    marked_by_val = trainer
                    if not marked_by_val and student.course and student.course.primary_trainers.first():
                        marked_by_val = student.course.primary_trainers.first()

                    Attendance.objects.update_or_create(
                        student=student,
                        attendance_date=target_date,
                        defaults={
                            'status': st_val,
                            'marked_by': marked_by_val,
                            'note': note,
                            'enrollment': enrollment,
                        }
                    )
                    updated += 1
                except Student.DoesNotExist:
                    continue

        return Response({'success': True, 'updated_count': updated, 'date': str(target_date)})


class TrainerTaskCreateListAPIView(APIView):
    """
    GET  /api/trainer/tasks/ -> List tasks for the authenticated trainer
    POST /api/trainer/tasks/ -> Trainer adds day-to-day expected task completion
    Body: {
        "title": "Complete Chapter 4 with Batch A",
        "description": "Cover ORM relations and queries",
        "deadline": "2026-11-27",  // expected completion date (defaults to today)
        "status": "pending" | "in_progress" | "completed",
        "remarks": "..."
    }
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        if not trainer:
            return Response({'error': 'Trainer profile not found.'}, status=status.HTTP_404_NOT_FOUND)
        
        tasks = TrainerTask.objects.filter(trainer=trainer).select_related('student', 'assigned_by').order_by('-deadline', '-id')
        data = [
            {
                'id': t.id,
                'title': t.title,
                'topic': t.topic or '',
                'student_id': t.student_id,
                'student_name': t.student.name if t.student else 'All Students',
                'student_reg_no': getattr(t.student, 'reg_no', f"STU-{t.student.id:04d}") if t.student else '',
                'student_topics': t.student_topics or [],
                'description': t.description,
                'deadline': str(t.deadline) if t.deadline else '',
                'status': t.status,
                'remarks': t.remarks or '',
                'created_on': str(t.created_on) if t.created_on else '',
                'completed_on': str(t.completed_on) if t.completed_on else '',
                'is_self_planned': (t.assigned_by_id == request.user.id),
                'assigned_by': 'You (Self-planned)' if t.assigned_by_id == request.user.id else (t.assigned_by.get_full_name() or t.assigned_by.username if t.assigned_by else 'Admin'),
            }
            for t in tasks
        ]
        return Response(data)

    def post(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        if not trainer:
            return Response({'error': 'Trainer profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        base_title = request.data.get('title', '').strip()
        description = request.data.get('description', '') or request.data.get('desc', '')
        deadline = request.data.get('deadline') or str(timezone.localdate())
        task_status = request.data.get('status', TaskStatus.PENDING)

        # Normalize status
        if task_status in ['todo']:
            task_status = TaskStatus.PENDING
        elif task_status in ['progress']:
            task_status = TaskStatus.IN_PROGRESS
        elif task_status in ['done']:
            task_status = TaskStatus.COMPLETED
        elif task_status not in [c[0] for c in TaskStatus.choices]:
            task_status = TaskStatus.PENDING

        remarks = request.data.get('remarks', '').strip()
        items = request.data.get('items')

        # Multi-student + topic checklist inside ONE single Day Task
        if isinstance(items, list) and len(items) > 0:
            student_topics = []
            for idx, item in enumerate(items, start=1):
                if not isinstance(item, dict):
                    continue
                item_topic = (item.get('topic') or '').strip()
                sid = item.get('student_id')
                stu = None
                if sid:
                    try:
                        stu = Student.objects.filter(id=sid).first()
                    except Exception:
                        stu = None
                if not item_topic and not stu:
                    continue
                student_topics.append({
                    'id': idx,
                    'student_id': stu.id if stu else None,
                    'student_name': stu.name if stu else 'All Students',
                    'student_reg_no': getattr(stu, 'reg_no', f"STU-{stu.id:04d}") if stu else '',
                    'topic': item_topic or base_title or 'Daily Topic',
                    'completed': (task_status == TaskStatus.COMPLETED),
                })

            if not student_topics and not base_title:
                return Response({'error': 'At least one student topic or task title is required.'}, status=status.HTTP_400_BAD_REQUEST)

            unique_topics = list(dict.fromkeys([st['topic'] for st in student_topics if st.get('topic')]))
            summary_topic = ', '.join(unique_topics)[:200]
            final_title = base_title or (
                f"Day Task ({len(student_topics)} student{'s' if len(student_topics) != 1 else ''})"
                if student_topics else 'Day Task'
            )
            single_stu = None
            if len(student_topics) == 1 and student_topics[0].get('student_id'):
                single_stu = Student.objects.filter(id=student_topics[0]['student_id']).first()

            task = TrainerTask.objects.create(
                trainer=trainer,
                title=final_title,
                topic=summary_topic,
                student=single_stu,
                student_topics=student_topics,
                description=description,
                deadline=deadline,
                status=task_status,
                assigned_by=request.user,
                remarks=remarks,
                created_on=timezone.localdate(),
                completed_on=timezone.localdate() if task_status == TaskStatus.COMPLETED else None,
            )

            from notifications.utils import notify_admins
            notify_admins(
                title='New Trainer Day Task Logged',
                message=f"{trainer.name} added day task '{task.title}' covering {len(student_topics)} student(s) (Due {task.deadline}).",
                category='task',
                link='/daily-tasks',
                exclude_user_id=request.user.id,
            )

            return Response({
                'success': True,
                'id': task.id,
                'title': task.title,
                'topic': task.topic,
                'student_id': task.student_id,
                'student_name': task.student.name if task.student else 'All Students',
                'student_reg_no': getattr(task.student, 'reg_no', f"STU-{task.student.id:04d}") if task.student else '',
                'student_topics': task.student_topics or [],
                'description': task.description,
                'deadline': str(task.deadline),
                'status': task.status,
                'remarks': task.remarks,
                'created_on': str(task.created_on),
                'completed_on': str(task.completed_on) if task.completed_on else None,
                'is_self_planned': True,
                'assigned_by': 'You (Self-planned)',
                'message': 'Expected day task added and synced with Admin.',
            }, status=status.HTTP_201_CREATED)

        title = base_title
        if not title:
            return Response({'error': 'Task title is required.'}, status=status.HTTP_400_BAD_REQUEST)

        topic = request.data.get('topic', '').strip()
        student_id = request.data.get('student_id')
        student = None
        if student_id:
            try:
                student = Student.objects.filter(id=student_id).first()
            except Exception:
                student = None

        task = TrainerTask.objects.create(
            trainer=trainer,
            title=title,
            topic=topic,
            student=student,
            description=description,
            deadline=deadline,
            status=task_status,
            assigned_by=request.user,
            remarks=remarks,
            created_on=timezone.localdate(),
            completed_on=timezone.localdate() if task_status == TaskStatus.COMPLETED else None,
        )

        from notifications.utils import notify_admins
        notify_admins(
            title='New Trainer Task Logged',
            message=f"{trainer.name} added task: {task.title} (Due {task.deadline}).",
            category='task',
            link='/daily-tasks',
            exclude_user_id=request.user.id,
        )

        return Response({
            'success': True,
            'id': task.id,
            'title': task.title,
            'topic': task.topic,
            'student_id': task.student_id,
            'student_name': task.student.name if task.student else 'All Students',
            'student_reg_no': getattr(task.student, 'reg_no', f"STU-{task.student.id:04d}") if task.student else '',
            'description': task.description,
            'deadline': str(task.deadline),
            'status': task.status,
            'remarks': task.remarks,
            'created_on': str(task.created_on),
            'completed_on': str(task.completed_on) if task.completed_on else None,
            'is_self_planned': True,
            'assigned_by': 'You (Self-planned)',
            'message': 'Expected daily task added successfully and settled with Admin.',
        }, status=status.HTTP_201_CREATED)


class TrainerTaskStatusAPIView(APIView):
    """
    POST /api/trainer/tasks/<pk>/status/
    Trainer updates status and remarks on their assigned task.
    Body: {"status": "pending" | "in_progress" | "completed", "remarks": "..."}
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        try:
            task = TrainerTask.objects.get(pk=pk, trainer=trainer)
            item_id = request.data.get('item_id')
            new_status = request.data.get('status')
            remarks = request.data.get('remarks')

            if item_id is not None and isinstance(task.student_topics, list) and len(task.student_topics) > 0:
                updated_topics = []
                for entry in task.student_topics:
                    e = dict(entry)
                    if str(e.get('id')) == str(item_id):
                        if 'completed' in request.data:
                            e['completed'] = bool(request.data.get('completed'))
                        else:
                            e['completed'] = not bool(e.get('completed'))
                    updated_topics.append(e)
                task.student_topics = updated_topics
                done_cnt = sum(1 for e in updated_topics if e.get('completed'))
                if done_cnt == len(updated_topics):
                    task.status = 'completed'
                    task.completed_on = timezone.localdate()
                elif done_cnt > 0:
                    task.status = 'in_progress'
                    task.completed_on = None
                else:
                    task.status = 'pending'
                    task.completed_on = None
            elif new_status:
                if new_status in ['todo']:
                    new_status = 'pending'
                elif new_status in ['progress']:
                    new_status = 'in_progress'
                elif new_status in ['done']:
                    new_status = 'completed'

                task.status = new_status
                if new_status == 'completed':
                    task.completed_on = timezone.localdate()
                else:
                    task.completed_on = None

                if isinstance(task.student_topics, list) and len(task.student_topics) > 0:
                    task.student_topics = [
                        {**dict(e), 'completed': (new_status == 'completed')}
                        for e in task.student_topics
                    ]

            if remarks is not None:
                task.remarks = remarks

            task.save()
            return Response({
                'success': True,
                'id': task.id,
                'status': task.status,
                'student_topics': task.student_topics or [],
                'remarks': task.remarks,
                'completed_on': str(task.completed_on) if task.completed_on else None,
                'message': 'Task status updated and synchronized with Admin.',
            })
        except TrainerTask.DoesNotExist:
            return Response({'error': 'Task not found.'}, status=status.HTTP_404_NOT_FOUND)

    def patch(self, request, pk):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        try:
            task = TrainerTask.objects.get(pk=pk, trainer=trainer)
        except TrainerTask.DoesNotExist:
            return Response({'error': 'Task not found.'}, status=status.HTTP_404_NOT_FOUND)

        base_title = (request.data.get('title') or '').strip()
        if 'deadline' in request.data and request.data.get('deadline'):
            task.deadline = request.data.get('deadline')
        if 'description' in request.data:
            task.description = request.data.get('description') or ''
        if 'remarks' in request.data:
            task.remarks = (request.data.get('remarks') or '').strip()

        new_status = request.data.get('status')
        if new_status in ['todo']:
            new_status = 'pending'
        elif new_status in ['progress']:
            new_status = 'in_progress'
        elif new_status in ['done']:
            new_status = 'completed'

        items = request.data.get('items')
        if isinstance(items, list) and len(items) > 0:
            existing_done = {
                str(e.get('id')): bool(e.get('completed'))
                for e in (task.student_topics or [])
                if isinstance(e, dict)
            }
            student_topics = []
            for idx, item in enumerate(items, start=1):
                if not isinstance(item, dict):
                    continue
                item_topic = (item.get('topic') or '').strip()
                sid = item.get('student_id')
                stu = Student.objects.filter(id=sid).first() if sid else None
                if not item_topic and not stu:
                    continue
                item_id = item.get('id') or idx
                is_item_done = bool(item.get('completed')) if 'completed' in item else existing_done.get(str(item_id), False)
                student_topics.append({
                    'id': item_id,
                    'student_id': stu.id if stu else None,
                    'student_name': stu.name if stu else 'All Students',
                    'student_reg_no': getattr(stu, 'reg_no', f"STU-{stu.id:04d}") if stu else '',
                    'topic': item_topic or base_title or 'Daily Topic',
                    'completed': is_item_done,
                })

            task.student_topics = student_topics
            unique_topics = list(dict.fromkeys([st['topic'] for st in student_topics if st.get('topic')]))
            task.topic = ', '.join(unique_topics)[:200]
            task.title = base_title or (
                f"Day Task ({len(student_topics)} student{'s' if len(student_topics) != 1 else ''})"
                if student_topics else task.title
            )
            task.student = Student.objects.filter(id=student_topics[0]['student_id']).first() if len(student_topics) == 1 and student_topics[0].get('student_id') else None
        elif base_title:
            task.title = base_title

        if new_status in [c[0] for c in TaskStatus.choices]:
            task.status = new_status
            task.completed_on = timezone.localdate() if new_status == 'completed' else None

        task.save()
        return Response({
            'success': True,
            'id': task.id,
            'title': task.title,
            'topic': task.topic,
            'student_topics': task.student_topics or [],
            'status': task.status,
            'deadline': str(task.deadline),
            'description': task.description,
            'remarks': task.remarks,
            'completed_on': str(task.completed_on) if task.completed_on else None,
            'message': 'Day task updated and synchronized with Admin.',
        })

    def put(self, request, pk):
        return self.patch(request, pk)

    def delete(self, request, pk):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        try:
            task = TrainerTask.objects.get(pk=pk, trainer=trainer)
            task.delete()
            return Response({'success': True, 'message': 'Task deleted successfully.'})
        except TrainerTask.DoesNotExist:
            return Response({'error': 'Task not found.'}, status=status.HTTP_404_NOT_FOUND)


class TrainerLeaveRequestAPIView(APIView):
    """
    POST /api/trainer/leave/
    Trainer applies for leave.
    Body: {"leave_type": "casual"|"sick"|"emergency"|"other", "from_date": "...", "to_date": "...", "reason": "..."}
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        if not trainer:
            return Response({'error': 'Trainer profile not found.'}, status=status.HTTP_403_FORBIDDEN)

        l_type = request.data.get('leave_type', 'casual')
        from_d = request.data.get('from_date')
        to_d = request.data.get('to_date')
        reason = request.data.get('reason', '')

        if not from_d or not to_d or not str(reason).strip():
            return Response({'error': 'from_date, to_date, and reason are required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            from_date_obj = datetime.date.fromisoformat(str(from_d))
            to_date_obj = datetime.date.fromisoformat(str(to_d))
        except ValueError:
            return Response({'error': 'Invalid date format. Use YYYY-MM-DD.'}, status=status.HTTP_400_BAD_REQUEST)

        if to_date_obj < from_date_obj:
            return Response({'error': 'to_date cannot be earlier than from_date.'}, status=status.HTTP_400_BAD_REQUEST)

        if LeaveRequest.objects.filter(
            trainer=trainer,
            status__in=['pending', 'approved'],
            from_date__lte=to_date_obj,
            to_date__gte=from_date_obj,
        ).exists():
            return Response(
                {'error': 'You already have a pending or approved leave request for these dates.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        leave = LeaveRequest.objects.create(
            trainer=trainer,
            leave_type=l_type,
            from_date=from_date_obj,
            to_date=to_date_obj,
            reason=str(reason).strip(),
            status='pending',
        )

        from notifications.utils import notify_admins
        notify_admins(
            title='Trainer Leave Request',
            message=f"{trainer.name} requested {l_type} leave ({from_d} to {to_d}).",
            category='leave',
            link='/admin-dashboard',
        )

        return Response({
            'success': True,
            'message': 'Leave application submitted to admin.',
            'id': leave.id,
            'status': leave.status,
        }, status=status.HTTP_201_CREATED)


class TrainerComplaintAPIView(APIView):
    """
    POST /api/trainer/complaints/
    Trainer submits a concern/complaint.
    Body: {"category": "student_issue"|"infrastructure"|"schedule"|"admin_support", "subject": "...", "description": "..."}
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        if not trainer:
            return Response({'error': 'Trainer profile not found.'}, status=status.HTTP_403_FORBIDDEN)

        cat = request.data.get('category', 'infrastructure')
        subj = request.data.get('subject', '')
        desc = request.data.get('description', '')

        if not subj or not desc:
            return Response({'error': 'subject and description are required.'}, status=status.HTTP_400_BAD_REQUEST)

        comp = Complaint.objects.create(
            trainer=trainer,
            category=cat,
            subject=subj,
            description=desc,
            status='open',
        )
        return Response({
            'success': True,
            'message': 'Complaint submitted to institute administration.',
            'id': comp.id,
            'status': comp.status,
        }, status=status.HTTP_201_CREATED)


class TrainerAssignmentCreateAPIView(APIView):
    """
    POST /api/trainer/assignments/
    Trainer creates a new batch assignment.
    Body: {"batch_id": 1, "title": "...", "description": "...", "due_date": "YYYY-MM-DD", "max_score": 10}
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        trainer = getattr(request.user, 'trainer_profile', None) or getattr(request.user, 'mentor_profile', None)
        if not trainer:
            return Response({'error': 'Trainer profile not found.'}, status=status.HTTP_403_FORBIDDEN)

        batch_id = request.data.get('batch_id')
        batch = Batch.objects.filter(pk=batch_id, trainer=trainer).first() if batch_id else Batch.objects.filter(trainer=trainer).first()

        if not batch:
            return Response({'error': 'Valid batch not found for this trainer.'}, status=status.HTTP_400_BAD_REQUEST)

        title = request.data.get('title')
        desc = request.data.get('description', '')
        due_d = request.data.get('due_date') or (timezone.localdate() + timezone.timedelta(days=7))
        max_s = int(request.data.get('max_score', 10))

        if not title:
            return Response({'error': 'title is required.'}, status=status.HTTP_400_BAD_REQUEST)

        assignment = Assignment.objects.create(
            batch=batch,
            trainer=trainer,
            title=title,
            description=desc,
            due_date=due_d,
            max_score=max_s,
        )
        return Response({
            'success': True,
            'id': assignment.id,
            'title': assignment.title,
            'batch_name': batch.name,
            'due_date': str(assignment.due_date),
            'message': 'Assignment published to batch.',
        }, status=status.HTTP_201_CREATED)


# ============================================================
# STUDENT DASHBOARD & LEGACY COMPATIBILITY
# ============================================================

class StudentDashboardAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        student_profile = getattr(request.user, 'student_profile', None) or getattr(request.user, 'intern_profile', None)
        if not student_profile:
            return Response({'error': 'Student profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        attendances = Attendance.objects.filter(student=student_profile)
        total_days = len(attendances)
        present_days = sum(1 for a in attendances if a.status in ['present', 'late', 'P', 'L'])
        attendance_pct = round((present_days / total_days * 100), 1) if total_days > 0 else 0

        enrollment = student_profile.enrollments.first()
        fee_structure = getattr(enrollment, 'fee', None) if enrollment else None
        placement = student_profile.placements.first()

        mocks = [
            {
                'id': m.id,
                'date': str(m.interview_date),
                'round_type': m.get_round_display(),
                'score': float(m.score) if m.score else None,
                'feedback': m.feedback,
            }
            for m in student_profile.mock_interviews.all()[:5]
        ]

        return Response({
            'student_name': student_profile.name,
            'domain_name': student_profile.course.name if student_profile.course else 'General',
            'track': student_profile.track or 'General Track',
            'batch': enrollment.batch.name if enrollment and enrollment.batch else 'Regular',
            'intern_id': f"STU-{student_profile.id:04d}",
            'attendance_pct': attendance_pct,
            'total_days': total_days,
            'present_days': present_days,
            'placement_status': student_profile.get_placement_status_display(),
            'net_fee': float(fee_structure.net_amount) if fee_structure else 0,
            'mocks': mocks,
        })


class TrainerCurrentOrListView(APIView):
    """
    GET /api/trainer/ and /api/trainer/profile/
    Returns the current trainer's profile when authenticated,
    or allows filtering by ?id=<id>, ?trainer_id=<id>, ?username=<username>.
    If unauthenticated and no query param, returns all trainers.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        trainer = None

        t_id = request.query_params.get('id') or request.query_params.get('trainer_id')
        if t_id:
            try:
                trainer = Trainer.objects.select_related('user', 'department', 'course').filter(id=t_id).first()
            except (ValueError, TypeError):
                pass
        elif request.query_params.get('username'):
            trainer = Trainer.objects.select_related('user', 'department', 'course').filter(user__username=request.query_params.get('username')).first()

        if not trainer and user and user.is_authenticated:
            if hasattr(user, 'trainer_profile'):
                trainer = user.trainer_profile
            elif user.role in ['trainer', 'TRAINER', 'mentor', 'MENTOR']:
                trainer = Trainer.objects.select_related('user', 'department', 'course').filter(user=user).first()

        if trainer:
            serializer = TrainerSerializer(trainer)
            return Response(serializer.data)

        trainers = (
            Trainer.objects.select_related('user', 'department', 'course')
            .annotate(
                annotated_students_count=models.Count('students', distinct=True),
                annotated_open_tasks_count=models.Count(
                    'tasks', filter=~models.Q(tasks__status='completed'), distinct=True
                ),
            )
            .all()
        )
        serializer = TrainerSerializer(trainers, many=True)
        return Response(serializer.data)

    def _update_self_profile(self, request):
        user = request.user
        role = (getattr(user, 'role', '') or '').upper()
        if role not in ['TRAINER', 'MENTOR'] and not hasattr(user, 'trainer_profile'):
            return Response(
                {'detail': 'Only trainers can update a trainer profile here.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        trainer = (
            Trainer.objects.select_related('user', 'department', 'course')
            .filter(user=user)
            .first()
        )
        if not trainer:
            return Response(
                {'detail': 'Trainer profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        data = request.data or {}
        user_fields_to_save = []
        trainer_fields_to_save = []

        # Name / first_name / last_name (kept in sync on both User and Trainer)
        raw_name = data.get('name') if 'name' in data else data.get('full_name')
        if raw_name is not None:
            cleaned_name = str(raw_name).strip()
            if not cleaned_name:
                return Response({'detail': 'Full name cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
            if len(cleaned_name) > 100:
                return Response({'detail': 'Full name must be 100 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)
            trainer.name = cleaned_name
            trainer_fields_to_save.append('name')
            parts = cleaned_name.split(' ', 1)
            user.first_name = parts[0]
            user.last_name = parts[1] if len(parts) > 1 else ''
            user_fields_to_save.extend(['first_name', 'last_name'])
        else:
            updated_user_name = False
            if 'first_name' in data:
                user.first_name = str(data.get('first_name') or '').strip()
                user_fields_to_save.append('first_name')
                updated_user_name = True
            if 'last_name' in data:
                user.last_name = str(data.get('last_name') or '').strip()
                user_fields_to_save.append('last_name')
                updated_user_name = True
            if updated_user_name:
                full = f"{user.first_name} {user.last_name}".strip()
                if full:
                    trainer.name = full[:100]
                    trainer_fields_to_save.append('name')

        # Email (kept in sync on User.email and Trainer.company_email)
        if 'email' in data:
            new_email = str(data.get('email') or '').strip()
            if new_email:
                from django.core.validators import validate_email
                from django.core.exceptions import ValidationError as DjangoValidationError
                try:
                    validate_email(new_email)
                except DjangoValidationError:
                    return Response({'detail': 'Please enter a valid email address.'}, status=status.HTTP_400_BAD_REQUEST)
                if User.objects.exclude(pk=user.pk).filter(email__iexact=new_email).exists():
                    return Response({'detail': 'This email address is already in use.'}, status=status.HTTP_400_BAD_REQUEST)
                user.email = new_email
                user_fields_to_save.append('email')
                trainer.company_email = new_email
                trainer_fields_to_save.append('company_email')

        # Phone
        if 'phone' in data:
            phone = str(data.get('phone') or '').strip()
            if len(phone) > 20:
                return Response({'detail': 'Phone number must be 20 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)
            trainer.phone = phone
            trainer_fields_to_save.append('phone')

        # Designation
        if 'designation' in data:
            designation = str(data.get('designation') or '').strip()
            if len(designation) > 100:
                return Response({'detail': 'Designation must be 100 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)
            trainer.designation = designation
            trainer_fields_to_save.append('designation')

        # Experience (years)
        exp_key = 'experience_years' if 'experience_years' in data else ('experience' if 'experience' in data else None)
        if exp_key is not None:
            raw_exp = data.get(exp_key)
            if raw_exp in (None, ''):
                trainer.experience_years = None
                trainer_fields_to_save.append('experience_years')
            else:
                try:
                    from decimal import Decimal, InvalidOperation
                    exp_val = Decimal(str(raw_exp))
                    if exp_val < 0 or exp_val > 60:
                        return Response({'detail': 'Experience must be between 0 and 60 years.'}, status=status.HTTP_400_BAD_REQUEST)
                    trainer.experience_years = exp_val
                    trainer_fields_to_save.append('experience_years')
                except (InvalidOperation, ValueError, TypeError):
                    return Response({'detail': 'Experience must be a valid number.'}, status=status.HTTP_400_BAD_REQUEST)

        # Photo upload (multipart file) or Photo URL string
        uploaded_photo = request.FILES.get('photo') or request.FILES.get('photo_file') or request.FILES.get('image')
        if uploaded_photo is not None:
            import os
            import uuid
            from django.conf import settings as django_settings
            from django.core.files.storage import default_storage

            allowed_exts = {'.jpg', '.jpeg', '.png', '.webp', '.gif'}
            ext = os.path.splitext(uploaded_photo.name or '')[1].lower()
            content_type = (getattr(uploaded_photo, 'content_type', '') or '').lower()
            if ext not in allowed_exts or (content_type and not content_type.startswith('image/')):
                return Response(
                    {'detail': 'Please upload a valid image file (JPG, PNG, WEBP, or GIF).'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            max_bytes = 2 * 1024 * 1024  # 2 MB
            if uploaded_photo.size > max_bytes:
                return Response(
                    {'detail': 'Image size must be 2 MB or smaller.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            filename = f"trainer_photos/trainer_{trainer.id}_{uuid.uuid4().hex[:12]}{ext}"
            saved_path = default_storage.save(filename, uploaded_photo)
            storage_url = default_storage.url(saved_path)
            if storage_url.startswith('http://') or storage_url.startswith('https://'):
                photo_final_url = storage_url
            else:
                abs_url = request.build_absolute_uri(storage_url)
                forwarded_proto = (request.META.get('HTTP_X_FORWARDED_PROTO') or '').split(',')[0].strip().lower()
                if forwarded_proto == 'https' and abs_url.startswith('http://'):
                    abs_url = 'https://' + abs_url[len('http://'):]
                photo_final_url = abs_url if len(abs_url) <= 255 else storage_url
            trainer.photo_url = photo_final_url
            trainer_fields_to_save.append('photo_url')
        else:
            photo_key = 'photo_url' if 'photo_url' in data else ('photo' if 'photo' in data else None)
            if photo_key is not None:
                photo_url = str(data.get(photo_key) or '').strip()
                if photo_url and not (photo_url.startswith('https://') or photo_url.startswith('http://') or photo_url.startswith('/')):
                    return Response({'detail': 'Photo URL must start with http://, https://, or /.'}, status=status.HTTP_400_BAD_REQUEST)
                if len(photo_url) > 255:
                    return Response({'detail': 'Photo URL must be 255 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)
                trainer.photo_url = photo_url
                trainer_fields_to_save.append('photo_url')

        with transaction.atomic():
            if user_fields_to_save:
                user.save(update_fields=list(dict.fromkeys(user_fields_to_save)))
            if trainer_fields_to_save:
                # Keep trainer.user pointing to the updated user instance so Trainer.save()
                # syncs company_email with the new user.email instead of a stale cached object.
                trainer.user = user
                trainer.save(update_fields=list(dict.fromkeys(trainer_fields_to_save)))

        trainer.refresh_from_db()
        return Response(TrainerSerializer(trainer).data, status=status.HTTP_200_OK)

    def patch(self, request):
        return self._update_self_profile(request)

    def put(self, request):
        return self._update_self_profile(request)


class TrainerListAPIView(generics.ListCreateAPIView):
    serializer_class = TrainerSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = (
            Trainer.objects.select_related('user', 'department', 'course')
            .annotate(
                annotated_students_count=models.Count('students', distinct=True),
                annotated_open_tasks_count=models.Count(
                    'tasks', filter=~models.Q(tasks__status='completed'), distinct=True
                ),
            )
            .all()
        )
        user = self.request.user
        is_admin = user and user.is_authenticated and (
            user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        )
        if not is_admin and user and user.is_authenticated:
            qs = qs.filter(user=user)
        return qs

    def create(self, request, *args, **kwargs):
        user = request.user
        is_admin = user and user.is_authenticated and (
            user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        )
        if not is_admin:
            return Response({'error': 'Only institute administrators can create trainers.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)


class TrainerDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TrainerSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = (
            Trainer.objects.select_related('user', 'department', 'course')
            .annotate(
                annotated_students_count=models.Count('students', distinct=True),
                annotated_open_tasks_count=models.Count(
                    'tasks', filter=~models.Q(tasks__status='completed'), distinct=True
                ),
            )
            .all()
        )
        user = self.request.user
        is_admin = user and user.is_authenticated and (
            user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        )
        if not is_admin and user and user.is_authenticated:
            qs = qs.filter(user=user)
        return qs

    def update(self, request, *args, **kwargs):
        user = request.user
        is_admin = user and user.is_authenticated and (
            user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        )
        if not is_admin:
            return Response({'error': 'Only institute administrators can update trainers.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        user = request.user
        is_admin = user and user.is_authenticated and (
            user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        )
        if not is_admin:
            return Response({'error': 'Only institute administrators can delete trainers.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)


class StudentListAPIView(generics.ListCreateAPIView):
    serializer_class = StudentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = Student.objects.select_related('user', 'course').prefetch_related('enrollments__batch__trainer').all().order_by('id')
        user = self.request.user

        # 1. If requesting user is a Trainer, restrict strictly to their assigned students
        trainer = None
        if user and user.is_authenticated:
            if hasattr(user, 'trainer_profile'):
                trainer = user.trainer_profile
            elif user.role in ['trainer', 'TRAINER', 'mentor', 'MENTOR']:
                trainer = Trainer.objects.filter(user=user).first()

        # 2. Allow admin or client to filter by trainer (?trainer_id=<id> or ?trainer=<id>)
        param_trainer_id = self.request.query_params.get('trainer_id') or self.request.query_params.get('trainer')
        if param_trainer_id:
            try:
                t = Trainer.objects.filter(id=param_trainer_id).first()
                if t:
                    trainer = t
            except (ValueError, TypeError):
                pass

        if trainer:
            queryset = queryset.filter(
                models.Q(trainer=trainer) |
                models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
            ).distinct()
        elif user and user.is_authenticated and not (user.is_staff or user.is_superuser or user.role in ['admin', 'ADMIN']):
            if hasattr(user, 'student_profile'):
                queryset = queryset.filter(id=user.student_profile.id)
            elif user.role in ['student', 'STUDENT', 'intern', 'INTERN']:
                queryset = queryset.filter(user=user)

        # Optional batch filter: ?batch_id=<id> or ?batch=<id>
        batch_id = self.request.query_params.get('batch_id') or self.request.query_params.get('batch')
        if batch_id:
            queryset = queryset.filter(enrollments__batch_id=batch_id).distinct()

        # Optional course filter: ?course_id=<id> or ?domain_id=<id> or ?domain=<id>
        course_id = self.request.query_params.get('course_id') or self.request.query_params.get('domain_id') or self.request.query_params.get('domain')
        if course_id:
            queryset = queryset.filter(course_id=course_id).distinct()

        # Optional search filter
        search = self.request.query_params.get('search')
        if search:
            queryset = queryset.filter(
                models.Q(name__icontains=search) |
                models.Q(user__username__icontains=search) |
                models.Q(user__email__icontains=search)
            ).distinct()

        return queryset


class StudentDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = StudentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = Student.objects.select_related('user', 'course').prefetch_related('enrollments__batch__trainer').all()
        user = self.request.user
        trainer = None
        if user and user.is_authenticated:
            if hasattr(user, 'trainer_profile'):
                trainer = user.trainer_profile
            elif user.role in ['trainer', 'TRAINER', 'mentor', 'MENTOR']:
                trainer = Trainer.objects.filter(user=user).first()

        if trainer and not (user.is_staff or user.is_superuser or user.role in ['admin', 'ADMIN']):
            queryset = queryset.filter(
                models.Q(trainer=trainer) |
                models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
            ).distinct()

        return queryset


# ============================================================
# STUDENT CUSTOM MODULE PROXY VIEWS
# ============================================================

from admin_portal.views import (
    StudentCustomModuleListView as StudentCustomModuleProxyView,
    StudentCustomModuleDetailView as StudentCustomModuleDetailProxyView,
    StudentCustomModuleReorderView as StudentCustomModuleReorderProxyView,
    StudentAssignSyllabusView as StudentAssignSyllabusProxyView,
    StudentCourseStatusUpdateView as StudentCourseStatusUpdateProxyView,
    StudentCustomTopicToggleView as StudentCustomTopicToggleProxyView,
    StudentCustomTopicManageView as StudentCustomTopicManageProxyView,
    AttendanceDetailView as AttendanceDetailProxyView,
    StudentAttendanceCreateOrUpdateView as StudentAttendanceCreateOrUpdateProxyView,
)


class CalendarEventsAPIView(APIView):
    """
    GET /api/calendar/?start=YYYY-MM-DD&end=YYYY-MM-DD
    Unified calendar feed for Admin and Trainer dashboards.
    Aggregates ClassSessions, TrainerTasks, Assignments, MockInterviews, and LeaveRequests.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        start_str = request.query_params.get('start')
        end_str = request.query_params.get('end')

        try:
            start_date = datetime.date.fromisoformat(start_str) if start_str else (today.replace(day=1) - datetime.timedelta(days=7))
        except ValueError:
            start_date = today.replace(day=1) - datetime.timedelta(days=7)

        try:
            end_date = datetime.date.fromisoformat(end_str) if end_str else (today.replace(day=1) + datetime.timedelta(days=42))
        except ValueError:
            end_date = today.replace(day=1) + datetime.timedelta(days=42)

        user = request.user
        is_admin = user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'

        trainer = None
        if not is_admin:
            trainer = getattr(user, 'trainer_profile', None) or Trainer.objects.filter(user=user).first()
        else:
            param_trainer = request.query_params.get('trainer_id')
            if param_trainer and param_trainer != 'ALL':
                trainer = Trainer.objects.filter(id=param_trainer).first()

        events = []

        # 0. Admin Special Days / Holidays / Festivals (visible to all)
        special_qs = SpecialDay.objects.filter(date__gte=start_date, date__lte=end_date)
        for sd in special_qs:
            events.append({
                'id': f'special-{sd.id}',
                'special_day_id': sd.id,
                'type': 'special',
                'date': str(sd.date),
                'title': sd.title,
                'subtitle': f"{sd.get_category_display()}{' · ' + sd.description if sd.description else ''}",
                'status': sd.category,
                'color': '#db2777',
                'bg': '#fce7f3',
            })

        # 1. Class Sessions
        sessions_qs = ClassSession.objects.select_related('batch', 'trainer').filter(
            session_date__gte=start_date, session_date__lte=end_date
        )
        if trainer:
            sessions_qs = sessions_qs.filter(trainer=trainer)
        for s in sessions_qs:
            events.append({
                'id': f'session-{s.id}',
                'type': 'session',
                'date': str(s.session_date),
                'title': s.summary[:60] if s.summary else f"{s.batch.name} Session",
                'subtitle': f"Batch: {s.batch.name}" if s.batch else 'Class Session',
                'status': 'completed' if s.session_date <= today else 'scheduled',
                'trainer_name': s.trainer.name if s.trainer else '',
                'batch_name': s.batch.name if s.batch else '',
                'time': f"{s.start_time.strftime('%H:%M') if s.start_time else ''}" + (f" - {s.end_time.strftime('%H:%M')}" if s.end_time else ''),
                'color': '#2563eb',
                'bg': '#dbeafe',
            })

        # 2. Trainer Tasks (by deadline)
        tasks_qs = TrainerTask.objects.select_related('trainer', 'student').filter(
            deadline__gte=start_date, deadline__lte=end_date
        )
        if trainer:
            tasks_qs = tasks_qs.filter(trainer=trainer)
        for t in tasks_qs:
            events.append({
                'id': f'task-{t.id}',
                'type': 'task',
                'date': str(t.deadline),
                'title': t.title,
                'subtitle': t.topic or (f"Student: {t.student.name}" if t.student else 'Batch Task'),
                'status': t.status,
                'trainer_name': t.trainer.name if t.trainer else '',
                'student_name': t.student.name if t.student else '',
                'color': '#7c3aed' if t.status != 'completed' else '#16a34a',
                'bg': '#ede9fe' if t.status != 'completed' else '#dcfce7',
            })

        # 3. Assignments (by due_date)
        assign_qs = Assignment.objects.select_related('batch', 'trainer', 'module').filter(
            due_date__gte=start_date, due_date__lte=end_date
        )
        if trainer:
            assign_qs = assign_qs.filter(trainer=trainer)
        for a in assign_qs:
            events.append({
                'id': f'assignment-{a.id}',
                'type': 'assignment',
                'date': str(a.due_date),
                'title': f"Due: {a.title}",
                'subtitle': f"Batch: {a.batch.name}" if a.batch else 'Assignment',
                'status': 'due',
                'trainer_name': a.trainer.name if a.trainer else '',
                'batch_name': a.batch.name if a.batch else '',
                'color': '#ea580c',
                'bg': '#ffedd5',
            })

        # 4. Mock Interviews
        mocks_qs = MockInterview.objects.select_related('student', 'student__course').filter(
            interview_date__gte=start_date, interview_date__lte=end_date
        )
        if trainer:
            mocks_qs = mocks_qs.filter(
                models.Q(student__enrollments__batch__trainer=trainer) |
                models.Q(student__course=trainer.course)
            ).distinct()
        for m in mocks_qs:
            events.append({
                'id': f'mock-{m.id}',
                'type': 'mock',
                'date': str(m.interview_date),
                'title': f"Mock ({m.get_round_display()}): {m.student.name}",
                'subtitle': f"Interviewer: {m.interviewer or 'Assigned Panel'}",
                'status': m.status,
                'student_name': m.student.name,
                'color': '#0d9488',
                'bg': '#ccfbf1',
            })

        # 5. Trainer Leave Requests (expanded across date range)
        leaves_qs = LeaveRequest.objects.select_related('trainer').filter(
            from_date__lte=end_date, to_date__gte=start_date
        )
        if trainer:
            leaves_qs = leaves_qs.filter(trainer=trainer)
        for lr in leaves_qs:
            cur = max(lr.from_date, start_date)
            last = min(lr.to_date, end_date)
            if lr.status == 'approved':
                l_color, l_bg = '#16a34a', '#dcfce7'
            elif lr.status == 'pending':
                l_color, l_bg = '#d97706', '#fffbeb'
            else:
                l_color, l_bg = '#dc2626', '#fee2e2'
            while cur <= last:
                events.append({
                    'id': f'leave-{lr.id}-{cur}',
                    'type': 'leave',
                    'date': str(cur),
                    'title': f"Leave: {lr.trainer.name} ({lr.get_leave_type_display()})",
                    'subtitle': lr.reason[:80] if lr.reason else lr.status,
                    'status': lr.status,
                    'trainer_name': lr.trainer.name,
                    'color': l_color,
                    'bg': l_bg,
                })
                cur += datetime.timedelta(days=1)

        return Response({
            'start': str(start_date),
            'end': str(end_date),
            'count': len(events),
            'events': events,
        })


class CalendarSpecialDayAPIView(APIView):
    """
    POST   /api/calendar/special-days/       - Admin assigns a Special Day / Holiday (e.g. Christmas Day)
    DELETE /api/calendar/special-days/<pk>/  - Admin removes a Special Day
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        is_admin = user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        if not is_admin:
            return Response(
                {'error': 'Only institute administrators can assign special days.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        title = (request.data.get('title') or '').strip()
        date_str = (request.data.get('date') or '').strip()
        category = (request.data.get('category') or 'holiday').strip().lower()
        description = (request.data.get('description') or '').strip()

        if not title or not date_str:
            return Response({'error': 'Title and date are required.'}, status=status.HTTP_400_BAD_REQUEST)

        valid_cats = [c[0] for c in SpecialDay.CATEGORY_CHOICES]
        if category not in valid_cats:
            category = 'holiday'

        try:
            parsed_date = datetime.date.fromisoformat(date_str)
        except ValueError:
            return Response({'error': 'Invalid date format (use YYYY-MM-DD).'}, status=status.HTTP_400_BAD_REQUEST)

        sd = SpecialDay.objects.create(
            date=parsed_date,
            title=title,
            category=category,
            description=description,
            created_by=user,
        )

        from notifications.utils import notify_user
        for tr in Trainer.objects.select_related('user').all():
            if tr.user and tr.user_id != user.id:
                notify_user(
                    tr.user,
                    title=f"Special Day: {sd.title}",
                    message=f"Admin marked {sd.date} as {sd.title} ({sd.get_category_display()}).",
                    category='calendar',
                    link='/calendar',
                )

        return Response({
            'id': f'special-{sd.id}',
            'special_day_id': sd.id,
            'type': 'special',
            'date': str(sd.date),
            'title': sd.title,
            'subtitle': f"{sd.get_category_display()}{' · ' + sd.description if sd.description else ''}",
            'status': sd.category,
            'color': '#db2777',
            'bg': '#fce7f3',
        }, status=status.HTTP_201_CREATED)

    def delete(self, request, pk=None):
        user = request.user
        is_admin = user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
        if not is_admin:
            return Response(
                {'error': 'Only institute administrators can remove special days.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        sd = SpecialDay.objects.filter(pk=pk).first()
        if not sd:
            return Response({'error': 'Special day not found.'}, status=status.HTTP_404_NOT_FOUND)
        sd.delete()
        return Response({'success': True}, status=status.HTTP_200_OK)






