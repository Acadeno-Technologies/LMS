from decimal import Decimal
from datetime import timedelta
from django.db import models
from django.utils import timezone
from rest_framework import generics, status, permissions
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.views import APIView
from rest_framework.response import Response

from accounts.models import (
    User,
    MentorProfile,
    InternProfile,
    Domain,
    Department,
    SyllabusModule,
    Attendance,
    TrainerTask,
    Trainer,
    Student,
    Course,
    CourseDuration,
    Module,
    Topic,
    LeaveRequest,
    LeaveStatus,
)
from .permissions import IsInstituteAdmin, IsTrainerOrAdmin, IsTrainerOnly
from .serializers import (
    AdminTrainerSerializer,
    AdminStudentSerializer,
    AdminCourseSerializer,
    AdminSyllabusSerializer,
    AdminAttendanceSerializer,
    TrainerTaskSerializer,
    ChangePasswordSerializer,
    AdminResetPasswordSerializer,
    StudentCustomModuleSerializer,
    StudentCustomTopicSerializer,
)



class AdminDashboardView(APIView):
    """
    GET /api/admin/dashboard/
    Complete Institute Management dashboard analytics for Admin.
    """
    permission_classes = [IsInstituteAdmin]

    def get(self, request):
        today = timezone.now().date()
        students_count = InternProfile.objects.exclude(status__in=['pending_verification', 'blacklisted']).count()
        trainers_count = MentorProfile.objects.count()
        domains_count = Domain.objects.count()

        # Today's attendance (evaluated once with select_related for reuse below)
        today_attendance = list(Attendance.objects.filter(attendance_date=today).select_related('marked_by'))
        present_today = sum(1 for a in today_attendance if a.status in ['present', 'late', 'P', 'L'])
        today_total = len(today_attendance)
        today_pct = round(present_today / today_total * 100) if today_total > 0 else 0

        # Course tiles & lowest-progress domain (single prefetched query)
        all_domains = list(
            Domain.objects.prefetch_related(
                'primary_students', 'primary_trainers', 'durations__modules'
            )
        )
        courses_tiles = []
        for d in all_domains[:4]:
            modules = [m for dur in d.durations.all() for m in dur.modules.all()]
            total_mods = len(modules)
            done_mods = sum(1 for m in modules if m.is_done)
            progress = round(done_mods / total_mods * 100) if total_mods > 0 else 0
            trainers = ", ".join([t.name for t in d.primary_trainers.all()]) or "No trainer yet"
            courses_tiles.append({
                'id': d.id,
                'name': d.name,
                'students_count': len(d.primary_students.all()),
                'trainer_name': trainers,
                'progress': progress,
            })

        # Attendance chart (last 10 sessions in 1 aggregated query)
        chart_rows = list(
            Attendance.objects.values('attendance_date')
            .annotate(
                total=models.Count('id'),
                present=models.Count('id', filter=models.Q(status__in=['present', 'late', 'P', 'L'])),
            )
            .order_by('-attendance_date')[:10]
        )
        chart_rows.reverse()
        attendance_chart = [
            {
                'date': str(row['attendance_date']),
                'day': row['attendance_date'].day,
                'month': row['attendance_date'].strftime('%b'),
                'pct': round(row['present'] / row['total'] * 100) if row['total'] > 0 else 0,
            }
            for row in chart_rows
        ]

        # Trainers list
        hues = [262, 285, 310, 336, 215, 172]
        trainers_list = []
        for i, t in enumerate(MentorProfile.objects.select_related('user', 'course')[:4]):
            name = (
                t.name
                or (t.user.get_full_name() if t.user else '')
                or (t.user.username if t.user else '')
                or 'Trainer'
            ).strip()
            parts = name.split()
            initials = (parts[0][0] + (parts[-1][0] if len(parts) > 1 else '')).upper() if parts else 'TR'
            trainers_list.append({
                'id': t.id,
                'name': name,
                'domain': t.course.name if t.course else 'General',
                'initials': initials,
                'hue': hues[i % len(hues)],
            })

        # Live alerts
        alerts = []
        if today_total > 0:
            alerts.append({
                'type': 'ok',
                'text': f"Today's attendance is saved at {today_pct}% present.",
                'link_text': 'Review',
                'link_url': '/attendance',
            })
        else:
            alerts.append({
                'type': 'warn',
                'text': "Trainers have not marked today's attendance yet.",
                'link_text': 'View report',
                'link_url': '/attendance',
            })

        lowest_domain = None
        lowest_pr = 100
        for d in all_domains[:10]:
            mods = [m for dur in d.durations.all() for m in dur.modules.all()]
            if mods:
                pr = round(sum(1 for m in mods if m.is_done) / len(mods) * 100)
                if pr < lowest_pr:
                    lowest_pr = pr
                    lowest_domain = d
        if lowest_domain:
            alerts.append({
                'type': 'accent',
                'text': f"{lowest_domain.name} is the furthest behind, with {lowest_pr}% of its syllabus done.",
                'link_text': 'Open syllabus',
                'link_url': f'/syllabus?domain={lowest_domain.id}',
            })

        # Trainer expected daily tasks and assignments
        recent_tasks = TrainerTask.objects.select_related('trainer__user', 'assigned_by', 'student__user').order_by('-deadline', '-id')[:100]
        trainer_tasks_data = [
            {
                'id': t.id,
                'trainer_id': t.trainer_id,
                'trainer_name': (
                    (t.trainer.name or (t.trainer.user.get_full_name() if t.trainer.user else '') or (t.trainer.user.username if t.trainer.user else '') or 'Trainer').strip()
                    if t.trainer else 'Trainer'
                ),
                'topic': t.topic or '',
                'student_id': t.student_id,
                'student_name': (
                    (t.student.name or (t.student.user.get_full_name() if t.student.user else '') or (t.student.user.username if t.student.user else '') or 'Student').strip()
                    if t.student else 'All Students'
                ),
                'student_reg_no': getattr(t.student, 'reg_no', f"STU-{t.student.id:04d}") if t.student else '',
                'student_topics': t.student_topics or [],
                'title': t.title,
                'description': t.description,
                'deadline': str(t.deadline) if t.deadline else '',
                'status': t.status,
                'remarks': t.remarks or '',
                'created_on': str(t.created_on) if t.created_on else '',
                'completed_on': str(t.completed_on) if t.completed_on else '',
                'is_self_planned': (t.assigned_by_id == (t.trainer.user_id if t.trainer else None)),
                'assigned_by': 'Trainer (Self-planned)' if (t.assigned_by_id == (t.trainer.user_id if t.trainer else None)) else (t.assigned_by.get_full_name() or t.assigned_by.username if t.assigned_by else 'Admin'),
            }
            for t in recent_tasks
        ]

        # Students with today's attendance for admin dashboard
        students_all = Student.objects.select_related('course', 'user').all().order_by('name')
        today_att_map = {
            att.student_id: {
                'status': att.status,
                'marked_by': (
                    (att.marked_by.name or (att.marked_by.user.get_full_name() if att.marked_by.user else '') or (att.marked_by.user.username if att.marked_by.user else '') or 'Admin').strip()
                    if att.marked_by else 'Admin'
                ),
            }
            for att in today_attendance
        }
        students_daily_attendance = [
            {
                'id': s.id,
                'name': (s.name or (s.user.get_full_name() if s.user else '') or (s.user.username if s.user else '') or 'Student').strip(),
                'reg_no': getattr(s, 'reg_no', f"STU-{s.id:04d}"),
                'course_name': s.course.name if s.course else 'General',
                'photo_url': s.photo_url or '',
                'today_status': today_att_map.get(s.id, {}).get('status', 'unmarked'),
                'marked_by': today_att_map.get(s.id, {}).get('marked_by', ''),
            }
            for s in students_all
        ]

        leave_requests_data = [
            {
                'id': lr.id,
                'trainer_id': lr.trainer_id,
                'trainer_name': (
                    (lr.trainer.name or (lr.trainer.user.get_full_name() if lr.trainer.user else '') or (lr.trainer.user.username if lr.trainer.user else '') or 'Trainer').strip()
                    if lr.trainer else 'Trainer'
                ),
                'trainer_course': lr.trainer.course.name if lr.trainer and lr.trainer.course else 'General',
                'leave_type': lr.leave_type,
                'leave_type_display': lr.get_leave_type_display(),
                'from_date': str(lr.from_date),
                'to_date': str(lr.to_date),
                'reason': lr.reason,
                'status': lr.status,
                'review_note': lr.review_note or '',
                'applied_at': lr.applied_at.strftime('%Y-%m-%d') if lr.applied_at else '',
            }
            for lr in LeaveRequest.objects.select_related('trainer', 'trainer__course').order_by('-applied_at')[:20]
        ]

        return Response({
            'banner_date': today.strftime("%B %d, %Y"),
            'students_count': students_count,
            'trainers_count': trainers_count,
            'domains_count': domains_count,
            'present_today': present_today if today_total > 0 else '—',
            'courses_tiles': courses_tiles,
            'attendance_chart': attendance_chart,
            'trainers_list': trainers_list,
            'trainer_daily_tasks': trainer_tasks_data,
            'students_daily_attendance': students_daily_attendance,
            'leave_requests': leave_requests_data,
            'alerts': alerts,
        })


# ============================================================
# TRAINERS OPERATIONS
# ============================================================

class AdminTrainerListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/admin/trainers/ - List all trainers (and print in console)
    POST /api/admin/trainers/ - Create a new trainer
    """
    permission_classes = [IsInstituteAdmin]
    serializer_class = AdminTrainerSerializer
    queryset = (
        Trainer.objects.select_related('user', 'department', 'course')
        .annotate(
            annotated_students_count=models.Count('students', distinct=True),
            annotated_open_tasks_count=models.Count(
                'tasks', filter=~models.Q(tasks__status='completed'), distinct=True
            ),
        )
        .all()
    )

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        trainers = response.data
        print(f"\n[ADMIN OP] === ALL TRAINERS (Count: {len(trainers)}) ===")
        for idx, t in enumerate(trainers, start=1):
            print(f"{idx}. {t.get('full_name')} ({t.get('username')}) - Domain: {t.get('domain_name')} - Students: {t.get('students_count')}")
        print("==================================================\n")
        return response


class AdminTrainerDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET, PUT, PATCH, DELETE /api/admin/trainers/<pk>/
    """
    permission_classes = [IsInstituteAdmin]
    serializer_class = AdminTrainerSerializer
    queryset = (
        Trainer.objects.select_related('user', 'department', 'course')
        .annotate(
            annotated_students_count=models.Count('students', distinct=True),
            annotated_open_tasks_count=models.Count(
                'tasks', filter=~models.Q(tasks__status='completed'), distinct=True
            ),
        )
        .all()
    )


# ============================================================
# STUDENTS OPERATIONS
# ============================================================

class AdminStudentListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/admin/students/ - List all enrolled students
    POST /api/admin/students/ - Enroll a new student
    """
    permission_classes = [IsInstituteAdmin]
    serializer_class = AdminStudentSerializer

    def get_queryset(self):
        qs = Student.objects.select_related('user', 'course').all()
        user = self.request.user

        # If requesting user is a Trainer, restrict strictly to their assigned students
        trainer = None
        if user and user.is_authenticated and not (user.is_staff or user.is_superuser or user.role in ['admin', 'ADMIN']):
            trainer = getattr(user, 'trainer_profile', None) or Trainer.objects.filter(user=user).first()

        trainer_id = self.request.query_params.get('trainer_id') or self.request.query_params.get('trainer')
        if trainer_id:
            try:
                t = Trainer.objects.filter(id=trainer_id).first()
                if t:
                    trainer = t
            except (ValueError, TypeError):
                pass

        if trainer:
            qs = qs.filter(
                models.Q(trainer=trainer) |
                models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
            ).distinct()

        domain_id = self.request.query_params.get('domain') or self.request.query_params.get('course_id')
        if domain_id:
            qs = qs.filter(course_id=domain_id)
        search = self.request.query_params.get('search')
        if search:
            from django.db import models
            qs = qs.filter(
                models.Q(name__icontains=search) |
                models.Q(user__username__icontains=search)
            )
        return qs


class AdminStudentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET, PUT, PATCH, DELETE /api/admin/students/<pk>/
    """
    permission_classes = [IsInstituteAdmin]
    serializer_class = AdminStudentSerializer
    queryset = Student.objects.select_related('user', 'course').all()


# ============================================================
# COURSES / DOMAINS OPERATIONS
# ============================================================

class AdminCourseListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/admin/courses/ - List all courses with progress and metrics
    POST /api/admin/courses/ - Create a new course
    """
    serializer_class = AdminCourseSerializer

    def get_permissions(self):
        if self.request.method in ('GET', 'HEAD', 'OPTIONS'):
            return [IsTrainerOrAdmin()]
        return [IsInstituteAdmin()]

    def get_queryset(self):
        qs = (
            Course.objects.prefetch_related(
                'durations__modules',
                'primary_trainers',
                'course_trainers__trainer',
            )
            .annotate(
                annotated_students_count=models.Count('primary_students', distinct=True),
            )
            .all()
        )
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                models.Q(name__icontains=search) | models.Q(category__icontains=search) | models.Q(description__icontains=search)
            )
        category = self.request.query_params.get('category')
        if category and category != 'all':
            qs = qs.filter(category__iexact=category)
        return qs.order_by('id')


class AdminCourseDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET, PUT, PATCH, DELETE /api/admin/courses/<pk>/
    """
    serializer_class = AdminCourseSerializer
    queryset = Course.objects.prefetch_related('primary_students', 'primary_trainers', 'durations__modules').all()

    def get_permissions(self):
        if self.request.method in ('GET', 'HEAD', 'OPTIONS'):
            return [IsTrainerOrAdmin()]
        return [IsInstituteAdmin()]


# ============================================================
# SYLLABUS OPERATIONS
# ============================================================

class AdminCourseDurationCreateView(APIView):
    """
    POST /api/admin/courses/<pk>/durations/
    Creates (or retrieves) a custom month track (1-36 months) for a course.
    Course fee amount defaults to None (empty) unless explicitly provided.
    """
    permission_classes = [IsTrainerOrAdmin]

    def post(self, request, pk):
        course = Course.objects.filter(pk=pk).first()
        if not course:
            return Response({'error': 'Course not found.'}, status=status.HTTP_404_NOT_FOUND)

        raw_months = request.data.get('months') or request.data.get('duration') or request.data.get('duration_months')
        try:
            months = int(raw_months)
        except (TypeError, ValueError):
            return Response({'error': 'Months must be a valid whole number.'}, status=status.HTTP_400_BAD_REQUEST)

        if months < 1 or months > 36:
            return Response({'error': 'Months must be between 1 and 36.'}, status=status.HTTP_400_BAD_REQUEST)

        raw_fee = request.data.get('fee_amount')
        fee_amount = None
        if raw_fee not in (None, ''):
            try:
                fee_amount = Decimal(str(raw_fee))
                if fee_amount < 0:
                    return Response({'error': 'Fee amount cannot be negative.'}, status=status.HTTP_400_BAD_REQUEST)
            except Exception:
                return Response({'error': 'Invalid fee amount.'}, status=status.HTTP_400_BAD_REQUEST)

        cd, created = CourseDuration.objects.get_or_create(
            course=course,
            months=months,
            defaults={'fee_amount': fee_amount},
        )
        return Response(
            {
                'id': cd.id,
                'course_id': course.id,
                'months': cd.months,
                'fee_amount': float(cd.fee_amount) if cd.fee_amount is not None else None,
                'syllabus_doc_url': cd.syllabus_doc_url or '',
                'created': created,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class AdminSyllabusListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/admin/syllabus/?domain=<id>&duration=<months> - List modules
    POST /api/admin/syllabus/ - Add a module
    """
    permission_classes = [IsTrainerOrAdmin]
    serializer_class = AdminSyllabusSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]



    def get_queryset(self):
        qs = Module.objects.select_related('course_duration__course').prefetch_related('topics').all()
        domain_id = self.request.query_params.get('domain')
        if domain_id:
            qs = qs.filter(course_duration__course_id=domain_id)
        duration = self.request.query_params.get('duration')
        if duration:
            qs = qs.filter(course_duration__months=duration)
        return qs.order_by('course_duration__months', 'sort_order', 'id')

    def perform_create(self, serializer):
        # 1. Direct course_duration ID
        cd_id = (
            self.request.data.get('course_duration')
            or self.request.data.get('course_duration_id')
        )
        if cd_id:
            try:
                cd = CourseDuration.objects.filter(id=int(cd_id)).first()
                if cd:
                    module = serializer.save(course_duration=cd)
                    self._save_topics(module)
                    return
            except (ValueError, TypeError):
                pass

        # 2. Extract domain / course identifier (ID, name, or string)
        raw_domain = (
            self.request.data.get('domain')
            or self.request.data.get('course_id')
            or self.request.data.get('course')
            or self.request.data.get('course_name')
        )

        # 3. Extract duration months (supports any custom month 1-36)
        raw_duration_param = (
            self.request.data.get('duration_months')
            or self.request.data.get('months')
            or self.request.data.get('duration')
        )
        explicit_duration = raw_duration_param not in (None, '')
        try:
            duration_months = int(raw_duration_param or 6)
        except (ValueError, TypeError):
            duration_months = 6
        duration_months = max(1, min(36, duration_months))

        # Find the Course
        crs = None
        if raw_domain is not None:
            # Try integer ID first
            try:
                crs = Course.objects.filter(id=int(raw_domain)).first()
            except (ValueError, TypeError):
                crs = None

            # If not found by ID, try matching course name
            if not crs:
                name_str = str(raw_domain).strip()
                crs = Course.objects.filter(name__iexact=name_str).first()
                if not crs:
                    crs = Course.objects.filter(name__icontains=name_str).first()

        # If course still not found, check if title mentions a course name
        title = self.request.data.get('title', '')
        if not crs and title:
            for existing_crs in Course.objects.all():
                if existing_crs.name.lower() in title.lower():
                    crs = existing_crs
                    if not explicit_duration:
                        if '3' in title:
                            duration_months = 3
                        elif '6' in title:
                            duration_months = 6
                    break

        # Fallback to the first course if none found
        if not crs:
            crs = Course.objects.first()

        # Fallback if no courses exist at all
        if not crs:
            crs = Course.objects.create(name='General Course', category='Development')

        # Get or create CourseDuration (fee amount stays empty unless explicitly set)
        cd = CourseDuration.objects.filter(course=crs, months=duration_months).first()
        if not cd:
            cd = CourseDuration.objects.create(course=crs, months=duration_months, fee_amount=None)

        module = serializer.save(course_duration=cd)
        self._save_topics(module)

    def _save_topics(self, module):
        _sync_module_topics(module, self.request.data.get('topics'), replace=False)


def _sync_module_topics(module, raw_topics, replace=False):
    if raw_topics is None:
        return
    if isinstance(raw_topics, str):
        raw_str = raw_topics.strip()
        if raw_str.startswith('['):
            try:
                import json
                raw_topics = json.loads(raw_str)
            except Exception:
                raw_topics = [t.strip() for t in raw_str.split(',') if t.strip()]
        else:
            raw_topics = [t.strip() for t in raw_str.split(',') if t.strip()]
    if isinstance(raw_topics, list):
        if replace:
            module.topics.all().delete()
        for idx, item in enumerate(raw_topics, start=1):
            t_title = item.get('title') if isinstance(item, dict) else str(item).strip()
            if t_title:
                Topic.objects.get_or_create(
                    module=module,
                    title=t_title,
                    defaults={'sort_order': idx}
                )


class AdminSyllabusDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET, PUT, PATCH, DELETE /api/admin/syllabus/<pk>/
    """
    permission_classes = [IsTrainerOrAdmin]
    serializer_class = AdminSyllabusSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    queryset = Module.objects.all()

    def perform_update(self, serializer):
        module = serializer.save()
        if 'topics' in self.request.data:
            _sync_module_topics(module, self.request.data.get('topics'), replace=True)


class AdminSyllabusToggleDoneView(APIView):
    """
    POST /api/admin/syllabus/<pk>/toggle/
    Toggles completion status of a module.
    """
    permission_classes = [IsTrainerOrAdmin]


    def post(self, request, pk):
        try:
            module = SyllabusModule.objects.get(pk=pk)
            module.is_done = not module.is_done
            module.save()
            return Response({'id': module.id, 'title': module.title, 'is_done': module.is_done})
        except SyllabusModule.DoesNotExist:
            return Response({'error': 'Module not found'}, status=status.HTTP_404_NOT_FOUND)


# ============================================================
# STUDENT CUSTOM SYLLABUS & MODULES (TRAINER MODULE CREATION)
# ============================================================

def _trainer_can_access_student(user, student):
    if not user or not user.is_authenticated or not student:
        return False
    if user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN':
        return True
    trainer = getattr(user, 'trainer_profile', None) or Trainer.objects.filter(user=user).first()
    if not trainer:
        return False
    return Student.objects.filter(pk=student.pk).filter(
        models.Q(trainer=trainer) |
        models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
    ).exists()


class StudentCustomModuleListView(APIView):
    """
    GET /api/admin/students/<student_id>/modules/
    POST /api/admin/students/<student_id>/modules/
    Allows trainers & admins to list student custom modules or create a new custom module.
    """
    permission_classes = [IsTrainerOnly]

    def get(self, request, student_id):
        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        from accounts.models import StudentCustomModule
        modules = StudentCustomModule.objects.filter(student=student).prefetch_related('topics').order_by('sort_order', 'id')
        serializer = StudentCustomModuleSerializer(modules, many=True)
        return Response(serializer.data)

    def post(self, request, student_id):
        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        from accounts.models import StudentCustomModule, StudentCustomTopic
        data = request.data
        title = data.get('title', '').strip()
        if not title:
            return Response({'error': 'Module title is required'}, status=status.HTTP_400_BAD_REQUEST)

        weeks = int(data.get('weeks') or 4)
        sort_order = int(data.get('sort_order') or (StudentCustomModule.objects.filter(student=student).count() + 1))
        source_module_id = data.get('source_module_id') or data.get('source_module')
        notes = data.get('notes', '').strip()

        enrollment = student.enrollments.first()
        module = StudentCustomModule.objects.create(
            student=student,
            enrollment=enrollment,
            source_module_id=source_module_id if source_module_id else None,
            title=title,
            weeks=weeks,
            sort_order=sort_order,
            assigned_by=request.user if request.user.is_authenticated else None,
            notes=notes,
        )

        topics_data = data.get('topics', [])
        if isinstance(topics_data, list):
            for idx, t in enumerate(topics_data, start=1):
                t_title = t.get('title') if isinstance(t, dict) else str(t).strip()
                if t_title:
                    StudentCustomTopic.objects.create(
                        module=module,
                        title=t_title,
                        sort_order=idx,
                    )

        serializer = StudentCustomModuleSerializer(module)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class StudentCustomModuleDetailView(APIView):
    """
    PATCH, DELETE /api/admin/students/<student_id>/modules/<pk>/
    Edit module details (title, weeks, notes, completion status) or delete module.
    """
    permission_classes = [IsTrainerOnly]

    def patch(self, request, student_id, pk):
        from accounts.models import StudentCustomModule
        module = StudentCustomModule.objects.select_related('student').filter(id=pk, student_id=student_id).first()
        if not module:
            return Response({'error': 'Custom module not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, module.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        data = request.data
        if 'title' in data and data['title'].strip():
            module.title = data['title'].strip()
        if 'weeks' in data:
            module.weeks = int(data['weeks'])
        if 'sort_order' in data:
            module.sort_order = int(data['sort_order'])
        if 'notes' in data:
            module.notes = data['notes']
        if 'is_done' in data:
            module.is_done = bool(data['is_done'])
            module.completed_on = timezone.localdate() if module.is_done else None

        module.save()

        # Update topics if list provided
        if 'topics' in data and isinstance(data['topics'], list):
            from accounts.models import StudentCustomTopic
            module.topics.all().delete()
            for s_idx, t_name in enumerate(data['topics']):
                if isinstance(t_name, str) and t_name.strip():
                    StudentCustomTopic.objects.create(
                        module=module,
                        title=t_name.strip(),
                        sort_order=s_idx + 1,
                        is_completed=False,
                    )

        # Update enrollment progress
        self._sync_progress(module.student)

        serializer = StudentCustomModuleSerializer(module)
        return Response(serializer.data)

    def delete(self, request, student_id, pk):
        from accounts.models import StudentCustomModule
        module = StudentCustomModule.objects.select_related('student').filter(id=pk, student_id=student_id).first()
        if not module:
            return Response({'error': 'Custom module not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, module.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        student = module.student
        module.delete()
        self._sync_progress(student)
        return Response({'message': 'Module removed successfully'})

    def _sync_progress(self, student):
        from accounts.models import StudentCustomModule
        all_mods = StudentCustomModule.objects.filter(student=student)
        count = all_mods.count()
        if count > 0:
            done = all_mods.filter(is_done=True).count()
            pct = round((done / count) * 100, 2)
            for enr in student.enrollments.all():
                enr.progress_percent = pct
                enr.save(update_fields=['progress_percent'])


class StudentCustomTopicToggleView(APIView):
    """
    POST /api/admin/students/<student_id>/modules/<module_id>/topics/<topic_id>/toggle/
    Toggles completion status for an individual topic/part within a module.
    """
    permission_classes = [IsTrainerOnly]

    def post(self, request, student_id, module_id, topic_id):
        from accounts.models import StudentCustomTopic
        topic = StudentCustomTopic.objects.select_related('module__student').filter(
            id=topic_id,
            module_id=module_id,
            module__student_id=student_id
        ).first()
        if not topic:
            return Response({'error': 'Topic not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, topic.module.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        topic.is_completed = not topic.is_completed
        topic.save()

        # If all topics in module completed, optionally sync module done status
        module = topic.module
        total_topics = module.topics.count()
        completed_topics = module.topics.filter(is_completed=True).count()
        if total_topics > 0 and completed_topics == total_topics and not module.is_done:
            module.is_done = True
            module.completed_on = timezone.localdate()
            module.save(update_fields=['is_done', 'completed_on'])
            self._sync_progress(module.student)
        elif total_topics > 0 and completed_topics < total_topics and module.is_done:
            module.is_done = False
            module.completed_on = None
            module.save(update_fields=['is_done', 'completed_on'])
            self._sync_progress(module.student)

        return Response({
            'id': topic.id,
            'title': topic.title,
            'is_completed': topic.is_completed,
            'module_is_done': module.is_done,
        })

    def _sync_progress(self, student):
        from accounts.models import StudentCustomModule
        all_mods = StudentCustomModule.objects.filter(student=student)
        count = all_mods.count()
        if count > 0:
            done = all_mods.filter(is_done=True).count()
            pct = round((done / count) * 100, 2)
            for enr in student.enrollments.all():
                enr.progress_percent = pct
                enr.save(update_fields=['progress_percent'])


class StudentCustomTopicManageView(APIView):
    """
    POST /api/admin/students/<student_id>/modules/<module_id>/topics/
    Creates a new syllabus topic/part in a module.

    DELETE /api/admin/students/<student_id>/modules/<module_id>/topics/<topic_id>/
    Deletes an individual syllabus topic/part.
    """
    permission_classes = [IsTrainerOnly]

    def post(self, request, student_id, module_id):
        from accounts.models import StudentCustomModule, StudentCustomTopic
        module = StudentCustomModule.objects.select_related('student').filter(id=module_id, student_id=student_id).first()
        if not module:
            return Response({'error': 'Module not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, module.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        title = request.data.get('title', '').strip()
        if not title:
            return Response({'error': 'Part title is required'}, status=status.HTTP_400_BAD_REQUEST)

        last_topic = module.topics.order_by('-sort_order').first()
        sort_order = (last_topic.sort_order + 1) if last_topic else 1
        topic = StudentCustomTopic.objects.create(
            module=module,
            title=title,
            sort_order=sort_order,
            is_completed=False,
        )
        return Response({
            'id': topic.id,
            'title': topic.title,
            'sort_order': topic.sort_order,
            'is_completed': topic.is_completed,
        }, status=status.HTTP_201_CREATED)

    def delete(self, request, student_id, module_id, topic_id=None):
        from accounts.models import StudentCustomTopic
        target_id = topic_id or request.data.get('topic_id')
        topic = StudentCustomTopic.objects.select_related('module__student').filter(
            id=target_id,
            module_id=module_id,
            module__student_id=student_id
        ).first()
        if not topic:
            return Response({'error': 'Part not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, topic.module.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        module = topic.module
        topic.delete()

        # Resync module if needed
        total = module.topics.count()
        completed = module.topics.filter(is_completed=True).count()
        if total > 0 and completed == total and not module.is_done:
            module.is_done = True
            module.completed_on = timezone.localdate()
            module.save(update_fields=['is_done', 'completed_on'])
        return Response({'message': 'Part removed successfully'})


class StudentCustomModuleReorderView(APIView):

    """
    POST /api/admin/students/<student_id>/modules/reorder/
    Reorders custom syllabus modules via Drag and Drop.
    Body: { "order": [moduleId1, moduleId2, moduleId3, ...] }
    """
    permission_classes = [IsTrainerOnly]

    def post(self, request, student_id):
        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        order_list = request.data.get('order', [])
        if not isinstance(order_list, list):
            return Response({'error': 'Invalid order list'}, status=status.HTTP_400_BAD_REQUEST)

        from accounts.models import StudentCustomModule
        for idx, mod_id in enumerate(order_list, start=1):
            StudentCustomModule.objects.filter(id=mod_id, student=student).update(sort_order=idx)

        modules = StudentCustomModule.objects.filter(student=student).prefetch_related('topics').order_by('sort_order', 'id')
        serializer = StudentCustomModuleSerializer(modules, many=True)
        return Response(serializer.data)


class StudentAssignSyllabusView(APIView):
    """
    POST /api/admin/students/<student_id>/assign-syllabus/
    Defaults or resets syllabus based on a selected 3-month or 6-month track,
    or copies template modules into student custom modules.
    Body: { "duration": 6 or 3, "course_id": <id> (optional) }
    """
    permission_classes = [IsTrainerOnly]

    def post(self, request, student_id):
        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            duration_months = int(request.data.get('duration') or 6)
        except (TypeError, ValueError):
            return Response({'error': 'Duration must be a valid whole number of months.'}, status=status.HTTP_400_BAD_REQUEST)
        if duration_months < 1 or duration_months > 36:
            return Response({'error': 'Duration must be between 1 and 36 months.'}, status=status.HTTP_400_BAD_REQUEST)

        course_id = request.data.get('course_id') or (student.course_id if student.course else None)

        if not course_id:
            return Response({'error': 'Student has no assigned course/track'}, status=status.HTTP_400_BAD_REQUEST)

        course = Course.objects.filter(id=course_id).first()
        if not course:
            return Response({'error': 'Course not found'}, status=status.HTTP_404_NOT_FOUND)

        # Update enrollment duration (fee amount stays empty unless explicitly set)
        cd = CourseDuration.objects.filter(course=course, months=duration_months).first()
        if not cd:
            cd = CourseDuration.objects.create(course=course, months=duration_months, fee_amount=None)

        # Fetch template modules for this duration before replacing existing student modules
        from accounts.models import StudentCustomModule, StudentCustomTopic
        template_modules = Module.objects.filter(course_duration=cd).prefetch_related('topics').order_by('sort_order', 'id')
        if not template_modules.exists():
            return Response(
                {'error': f'No syllabus modules found for the {duration_months}-month track yet. Add modules in Syllabus first.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        enr = student.enrollments.first()
        if enr:
            enr.course_duration = cd
            enr.save(update_fields=['course_duration'])

        # Replace or seed custom modules
        StudentCustomModule.objects.filter(student=student).delete()

        created_custom = []
        for idx, tm in enumerate(template_modules, start=1):
            scm = StudentCustomModule.objects.create(
                student=student,
                enrollment=enr,
                source_module=tm,
                title=tm.title,
                weeks=tm.weeks or 4,
                sort_order=idx,
                is_done=tm.is_done,
                completed_on=timezone.localdate() if tm.is_done else None,
                assigned_by=request.user if request.user.is_authenticated else None,
                notes=f"Default {duration_months}-Month Syllabus Module",
            )
            for tidx, topic in enumerate(tm.topics.all(), start=1):
                StudentCustomTopic.objects.create(
                    module=scm,
                    title=topic.title,
                    sort_order=tidx,
                )
            created_custom.append(scm)

        # Re-sync progress
        done_count = sum(1 for m in created_custom if m.is_done)
        pct = round((done_count / len(created_custom) * 100), 2) if created_custom else 0
        if enr:
            enr.progress_percent = pct
            enr.save(update_fields=['progress_percent'])

        modules = StudentCustomModule.objects.filter(student=student).prefetch_related('topics').order_by('sort_order', 'id')
        serializer = StudentCustomModuleSerializer(modules, many=True)
        return Response({
            'message': f"Assigned {duration_months}-month syllabus with {len(created_custom)} modules.",
            'duration': duration_months,
            'modules': serializer.data,
        })


class StudentCourseStatusUpdateView(APIView):
    """
    POST /api/admin/students/<student_id>/status/
    Allows trainers and admins to update the student course progress status:
    - 'active' / 'in_progress': In Progress / Ongoing
    - 'completed': Completed / Graduated
    - 'pending': Pending / On Hold
    - 'dropped': Dropped Out
    Also allows updating placement_status if provided.
    Body: { "status": "completed", "placement_status": "placement_ready" }
    """
    permission_classes = [IsTrainerOrAdmin]

    def post(self, request, student_id):
        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        new_status = request.data.get('status', '').strip().lower()
        new_placement = request.data.get('placement_status', '').strip().lower()

        # Map common aliases (e.g. 'pending' -> 'active' or keep string representation)
        valid_statuses = {'active', 'completed', 'dropped', 'pending', 'in_progress', 'on_hold', 'blacklisted'}
        if new_status and new_status not in valid_statuses:
            return Response(
                {'error': f"Invalid status '{new_status}'. Allowed values: active, in_progress, completed, pending, dropped"},
                status=status.HTTP_400_BAD_REQUEST
            )

        updated_fields = []
        if new_status:
            student.status = new_status
            updated_fields.append('status')
            # Synchronize enrollments
            student.enrollments.all().update(status=new_status)

        if new_placement:
            student.placement_status = new_placement
            updated_fields.append('placement_status')

        if updated_fields:
            student.save(update_fields=updated_fields)

        return Response({
            'message': f"Course status updated to '{student.status}'.",
            'student_id': student.id,
            'status': student.status,
            'placement_status': student.placement_status,
        })




# ============================================================
# ATTENDANCE OPERATIONS
# ============================================================

class AdminAttendanceReportView(APIView):
    """
    GET /api/admin/attendance/ - Overall attendance matrix & statistics
    Default timeframe is 'week' (1 Week, 6 working days: Mon–Sat).
    Supports timeframe=week|all|date, scope=all, student_id=<id>
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        timeframe = request.query_params.get('timeframe', 'week')
        scope = request.query_params.get('scope', 'all')
        student_id = request.query_params.get('student_id')
        trainer_id = request.query_params.get('trainer_id')

        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        saturday = monday + timedelta(days=5)

        records = Attendance.objects.select_related(
            'student__course', 'enrollment__student', 'enrollment__course', 'marked_by'
        )

        user = request.user
        is_admin = user.is_authenticated and (user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN')
        if user.is_authenticated and not is_admin:
            trainer = getattr(user, 'trainer_profile', None) or Trainer.objects.filter(user=user).first()
            if trainer:
                records = records.filter(
                    models.Q(student__trainer=trainer) |
                    models.Q(student__trainer__isnull=True, student__enrollments__batch__trainer=trainer)
                ).distinct()

        if is_admin and trainer_id and trainer_id != 'ALL':
            try:
                records = records.filter(
                    models.Q(student__trainer_id=trainer_id) |
                    models.Q(student__trainer__isnull=True, student__enrollments__batch__trainer_id=trainer_id)
                ).distinct()
            except (ValueError, TypeError):
                pass

        if student_id:
            try:
                records = records.filter(models.Q(student_id=student_id) | models.Q(enrollment__student_id=student_id))
            except (ValueError, TypeError):
                pass

        if timeframe == 'week':
            records = records.filter(attendance_date__gte=monday, attendance_date__lte=saturday)
            timeframe_label = '1 Week (6 Working Days: Mon – Sat)'
        elif timeframe == 'month':
            month_start = today.replace(day=1)
            records = records.filter(attendance_date__gte=month_start, attendance_date__lte=today)
            timeframe_label = f"1 Month ({today.strftime('%B %Y')})"
        elif timeframe == 'date':
            date_str = request.query_params.get('date', today.isoformat())
            records = records.filter(attendance_date=date_str)
            timeframe_label = f"Date: {date_str}"
        else:
            timeframe_label = 'All Time'

        records_list = list(records.distinct().order_by('-attendance_date', '-id'))

        present = sum(1 for a in records_list if a.status in ('present', 'P'))
        late = sum(1 for a in records_list if a.status in ('late', 'L'))
        halfday = sum(1 for a in records_list if a.status in ('halfday', 'half_day', 'H'))
        leave = sum(1 for a in records_list if a.status in ('leave', 'absent', 'A'))

        recorded_count = present + late + halfday + leave
        if timeframe == 'week' and student_id:
            # Fixed 6-day academic week
            total = max(6, recorded_count)
            divisor = total if total > 0 else 6
        else:
            total = len(records_list)
            divisor = total if total > 0 else 1

        present_pct = round((present / divisor * 100), 1) if total > 0 else 0
        late_pct = round((late / divisor * 100), 1) if total > 0 else 0
        halfday_pct = round((halfday / divisor * 100), 1) if total > 0 else 0
        leave_pct = round((leave / divisor * 100), 1) if total > 0 else 0

        pct = round(((present + (halfday * 0.5) + (late * 0.8)) / divisor * 100), 1) if recorded_count > 0 else 0.0

        by_date = {}
        for a in records_list:
            by_date.setdefault(a.attendance_date, []).append(a)

        days_map = {0: 'Mon', 1: 'Tue', 2: 'Wed', 3: 'Thu', 4: 'Fri', 5: 'Sat'}
        week_days = []
        for i in range(6):
            d = monday + timedelta(days=i)
            day_records = by_date.get(d, [])
            if student_id:
                rec = day_records[0] if day_records else None
                s_val = rec.status if rec else 'unmarked'
                week_days.append({
                    'day': days_map.get(i),
                    'date': str(d),
                    'status': s_val,
                    'label': 'Present' if s_val in ['present', 'P'] else ('Late' if s_val in ['late', 'L'] else ('Half Day' if s_val in ['halfday', 'half_day', 'H'] else ('Leave' if s_val in ['leave', 'absent', 'A'] else 'Unmarked'))),
                    'color': '#16a34a' if s_val in ['present', 'P'] else ('#d97706' if s_val in ['late', 'L'] else ('#ea580c' if s_val in ['halfday', 'half_day', 'H'] else ('#dc2626' if s_val in ['leave', 'absent', 'A'] else '#94a3b8'))),
                })
            else:
                p_cnt = sum(1 for a in day_records if a.status in ('present', 'P'))
                l_cnt = sum(1 for a in day_records if a.status in ('late', 'L'))
                h_cnt = sum(1 for a in day_records if a.status in ('halfday', 'half_day', 'H'))
                a_cnt = sum(1 for a in day_records if a.status in ('leave', 'absent', 'A'))
                t_cnt = len(day_records)

                if t_cnt == 0:
                    day_label = 'No sessions'
                    day_color = '#94a3b8'
                elif t_cnt == 1:
                    if p_cnt == 1:
                        day_label, day_color = 'Present', '#16a34a'
                    elif l_cnt == 1:
                        day_label, day_color = 'Late', '#d97706'
                    elif h_cnt == 1:
                        day_label, day_color = 'Half Day', '#ea580c'
                    elif a_cnt == 1:
                        day_label, day_color = 'Leave', '#dc2626'
                    else:
                        day_label, day_color = 'Unmarked', '#94a3b8'
                else:
                    day_label = f"{p_cnt}/{t_cnt} Present"
                    if l_cnt > 0:
                        day_label = f"{day_label} · {l_cnt} Late"
                    if p_cnt == t_cnt:
                        day_color = '#16a34a'
                    elif p_cnt > 0 or l_cnt > 0 or h_cnt > 0:
                        day_color = '#d97706'
                    elif a_cnt == t_cnt:
                        day_color = '#dc2626'
                    else:
                        day_color = '#94a3b8'

                week_days.append({
                    'day': days_map.get(i),
                    'date': str(d),
                    'status': 'summary',
                    'present_count': p_cnt,
                    'late_count': l_cnt,
                    'halfday_count': h_cnt,
                    'absent_count': a_cnt,
                    'total_count': t_cnt,
                    'label': day_label,
                    'color': day_color,
                })

        breakdown = [
            {
                'key': 'present',
                'label': 'Present',
                'count': present,
                'percentage': present_pct,
                'color': '#16a34a',
                'bg': '#f0fdf4',
                'description': 'Attended full class session',
            },
            {
                'key': 'late',
                'label': 'Late',
                'count': late,
                'percentage': late_pct,
                'color': '#d97706',
                'bg': '#fffbeb',
                'description': 'Arrived after schedule',
            },
            {
                'key': 'halfday',
                'label': 'Half Day',
                'count': halfday,
                'percentage': halfday_pct,
                'color': '#ea580c',
                'bg': '#fff7ed',
                'description': 'Attended half day session',
            },
            {
                'key': 'leave',
                'label': 'Leave',
                'count': leave,
                'percentage': leave_pct,
                'color': '#dc2626',
                'bg': '#fef2f2',
                'description': 'Excused leave or absent',
            },
        ]

        data = {
            'timeframe': timeframe,
            'timeframe_label': timeframe_label,
            'days_in_week': 6,
            'week_range': {'start': str(monday), 'end': str(saturday)},
            'week_days': week_days,
            'month_range': {'start': str(today.replace(day=1)), 'end': str(today)} if timeframe == 'month' else None,
            'scope': scope,
            'total_sessions': total,
            'present_count': present,
            'late_count': late,
            'halfday_count': halfday,
            'leave_count': leave,
            'attendance_rate': pct,
            'breakdown': breakdown,
            'records': [
                {
                    'id': a.id,
                    'student_id': a.student_id or (a.enrollment.student_id if a.enrollment else None),
                    'student_name': a.student.name if a.student else (a.enrollment.student.name if a.enrollment and a.enrollment.student else 'Student'),
                    'domain_name': a.student.course.name if a.student and a.student.course else (a.enrollment.course.name if a.enrollment and a.enrollment.course else 'General'),
                    'date': str(a.attendance_date),
                    'status': a.status,
                    'note': a.note or '',
                    'marked_by': a.marked_by.name if a.marked_by else 'Trainer',
                    'marked_time': timezone.localtime(a.marked_at).strftime('%I:%M %p') if a.marked_at else '',
                    'marked_at': a.marked_at.isoformat() if a.marked_at else '',
                }
                for a in (records_list if timeframe == 'date' else records_list[:500])
            ]
        }
        return Response(data)


class AdminAttendanceMarkView(APIView):
    """
    POST /api/admin/attendance/mark/
    Batch mark or override attendance.
    Payload: {"date": "YYYY-MM-DD", "records": [{"intern_id": 1, "status": "present"}, ...]}
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request):
        date_str = request.data.get('date', timezone.now().date().isoformat())
        records_data = request.data.get('records', [])
        single_student_id = request.data.get('student_id') or request.data.get('intern_id')
        if single_student_id:
            records_data = [{
                'student_id': single_student_id,
                'status': request.data.get('status', 'present'),
                'note': request.data.get('note', ''),
            }]

        updated = 0
        trainer = getattr(request.user, 'trainer_profile', None)
        for item in records_data:
            s_id = item.get('student_id') or item.get('intern_id')
            status_val = item.get('status')
            note_val = item.get('note', '')
            if s_id and status_val:
                try:
                    student_obj = Student.objects.get(id=s_id)
                    enrollment = student_obj.enrollments.first()
                    Attendance.objects.update_or_create(
                        student=student_obj,
                        attendance_date=date_str,
                        defaults={
                            'status': status_val,
                            'marked_by': trainer,
                            'note': note_val,
                            'enrollment': enrollment,
                        }
                    )
                    updated += 1
                except Student.DoesNotExist:
                    continue

        return Response({'success': True, 'updated_count': updated, 'date': date_str})


class AttendanceDetailView(APIView):
    """
    PATCH /api/attendance/<pk>/
    Update an individual attendance record (status, note, date).

    DELETE /api/attendance/<pk>/
    Delete an attendance record.
    """
    permission_classes = [IsTrainerOrAdmin]

    def patch(self, request, pk):
        from accounts.models import Attendance
        att = Attendance.objects.select_related('student').filter(id=pk).first()
        if not att:
            return Response({'error': 'Attendance record not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, att.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        data = request.data
        if 'status' in data:
            att.status = data['status']
        if 'note' in data:
            att.note = data['note']
        if 'date' in data:
            att.attendance_date = data['date']

        trainer = getattr(request.user, 'trainer_profile', None)
        if trainer:
            att.marked_by = trainer

        att.save()
        return Response({
            'id': att.id,
            'date': str(att.attendance_date),
            'status': att.status,
            'note': att.note or '',
            'marked_by': att.marked_by.name if att.marked_by else 'Trainer',
        })

    def delete(self, request, pk):
        from accounts.models import Attendance
        att = Attendance.objects.select_related('student').filter(id=pk).first()
        if not att:
            return Response({'error': 'Attendance record not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, att.student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        att.delete()
        return Response({'message': 'Attendance record removed successfully'})


class StudentAttendanceCreateOrUpdateView(APIView):
    """
    POST /api/students/<student_id>/attendance/
    Creates or updates attendance for a specific student and date.
    Body: {"date": "2026-01-20", "status": "present", "note": "Class session"}
    """
    permission_classes = [IsTrainerOrAdmin]

    def post(self, request, student_id):
        from accounts.models import Student, Attendance
        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)
        if not _trainer_can_access_student(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        date_str = request.data.get('date') or timezone.localdate().isoformat()
        status_val = request.data.get('status', 'present')
        note = request.data.get('note', '')

        trainer = getattr(request.user, 'trainer_profile', None)
        enrollment = student.enrollments.first()

        att, created = Attendance.objects.update_or_create(
            student=student,
            attendance_date=date_str,
            defaults={
                'status': status_val,
                'note': note,
                'marked_by': trainer,
                'enrollment': enrollment,
            }
        )

        return Response({
            'id': att.id,
            'date': str(att.attendance_date),
            'status': att.status,
            'note': att.note or '',
            'marked_by': att.marked_by.name if att.marked_by else 'Trainer',
            'created': created,
        }, status=status.HTTP_200_OK if not created else status.HTTP_201_CREATED)


# ============================================================
# TRAINER EXPERIENCE & PROFILE QUICK-UPDATE OPERATIONS
# ============================================================

class AdminTrainerExperienceView(APIView):
    """
    POST /api/admin/trainers/<pk>/experience/
    Body: {"experience": 5}
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request, pk):
        try:
            from decimal import Decimal
            trainer = Trainer.objects.get(pk=pk)
            exp = request.data.get('experience')
            if exp is None:
                return Response({'error': 'experience field is required'}, status=status.HTTP_400_BAD_REQUEST)
            trainer.experience_years = Decimal(str(exp))
            trainer.save(update_fields=['experience_years'])
            return Response({
                'id': trainer.id,
                'name': trainer.name,
                'experience': int(trainer.experience_years),
                'message': f'Experience updated to {int(trainer.experience_years)} years'
            })
        except Trainer.DoesNotExist:
            return Response({'error': 'Trainer not found'}, status=status.HTTP_404_NOT_FOUND)
        except (ValueError, TypeError, Exception) as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AdminTrainerPinView(APIView):
    """
    POST /api/admin/trainers/<pk>/pin/
    Body: {"pin": "1234"}
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request, pk):
        try:
            trainer = Trainer.objects.get(pk=pk)
            pin = str(request.data.get('pin', '')).strip()
            if not pin:
                return Response({'error': 'pin is required'}, status=status.HTTP_400_BAD_REQUEST)
            trainer.pin = pin
            trainer.save(update_fields=['pin'])
            return Response({
                'id': trainer.id,
                'name': trainer.name,
                'message': 'Login PIN successfully updated'
            })
        except Trainer.DoesNotExist:
            return Response({'error': 'Trainer not found'}, status=status.HTTP_404_NOT_FOUND)


# ============================================================
# TASK OPERATIONS
# ============================================================

class AdminTaskListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/admin/tasks/?trainer_id=<id> - List tasks
    POST /api/admin/tasks/ - Create a new task for a trainer
    Body: {"trainer": 2, "title": "Prepare mock interview", "desc": "Round 1", "deadline": "2026-11-30"}
    """
    permission_classes = [IsInstituteAdmin]
    serializer_class = TrainerTaskSerializer

    def get_queryset(self):
        qs = TrainerTask.objects.select_related('trainer__user', 'student', 'assigned_by').all()
        trainer_id = self.request.query_params.get('trainer_id')
        if trainer_id and trainer_id != 'all':
            qs = qs.filter(trainer_id=trainer_id)
        student_id = self.request.query_params.get('student_id')
        if student_id and student_id != 'all':
            qs = qs.filter(student_id=student_id)
        date_param = self.request.query_params.get('date')
        if date_param:
            qs = qs.filter(deadline=date_param)
        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'all':
            qs = qs.filter(status=status_param)
        return qs.order_by('-deadline', '-id')

    def perform_create(self, serializer):
        task = serializer.save(assigned_by=self.request.user)
        if task.trainer and task.trainer.user:
            from notifications.utils import notify_user
            notify_user(
                task.trainer.user,
                title='New Task Assigned',
                message=f"Admin assigned task: {task.title} (Due {task.deadline}).",
                category='task',
                link='/daily-tasks',
            )


class AdminTaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET, PUT, PATCH, DELETE /api/admin/tasks/<pk>/
    """
    permission_classes = [IsInstituteAdmin]
    serializer_class = TrainerTaskSerializer
    queryset = TrainerTask.objects.select_related('trainer__user').all()


class AdminTaskStatusView(APIView):
    """
    POST /api/admin/tasks/<pk>/status/
    Body: {"status": "pending" | "in_progress" | "completed" | "todo" | "progress" | "done", "remarks": "..."}
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request, pk):
        try:
            task = TrainerTask.objects.get(pk=pk)
            item_id = request.data.get('item_id')
            new_status = request.data.get('status')
            status_map = {
                'todo': 'pending',
                'progress': 'in_progress',
                'done': 'completed',
                'pending': 'pending',
                'in_progress': 'in_progress',
                'completed': 'completed',
            }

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
            else:
                if new_status not in status_map:
                    return Response({'error': 'Invalid status. Must be pending, in_progress, or completed.'}, status=status.HTTP_400_BAD_REQUEST)

                mapped_status = status_map[new_status]
                task.status = mapped_status
                if mapped_status == 'completed':
                    task.completed_on = timezone.localdate()
                else:
                    task.completed_on = None

                if isinstance(task.student_topics, list) and len(task.student_topics) > 0:
                    task.student_topics = [
                        {**dict(e), 'completed': (mapped_status == 'completed')}
                        for e in task.student_topics
                    ]

            remarks = request.data.get('remarks')
            if remarks is not None:
                task.remarks = remarks

            task.save()
            return Response({
                'id': task.id,
                'title': task.title,
                'status': task.status,
                'student_topics': task.student_topics or [],
                'remarks': task.remarks,
                'completed_on': str(task.completed_on) if task.completed_on else None,
            })
        except TrainerTask.DoesNotExist:
            return Response({'error': 'Task not found'}, status=status.HTTP_404_NOT_FOUND)


# ============================================================
# PASSWORD MANAGEMENT OPERATIONS
# ============================================================

class ChangePasswordView(APIView):
    """
    POST /api/admin/change-password/
    Body: {"old_password": "...", "new_password": "..."}
    Allows an authenticated user to change their own password.
    """
    def get_permissions(self):
        from rest_framework.permissions import IsAuthenticated
        return [IsAuthenticated()]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            user = request.user
            user.set_password(serializer.validated_data['new_password'])
            user.save()
            return Response({'success': True, 'message': 'Password changed successfully.'})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class AdminUserPasswordResetView(APIView):
    """
    POST /api/admin/users/<pk>/password/
    Body: {"new_password": "..."}
    Allows an Admin to directly reset any user's password.
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request, pk):
        try:
            user = User.objects.get(pk=pk)
            serializer = AdminResetPasswordSerializer(data=request.data)
            if serializer.is_valid():
                user.set_password(serializer.validated_data['new_password'])
                user.save()
                return Response({
                    'success': True,
                    'user_id': user.id,
                    'username': user.username,
                    'message': f'Password for user {user.username} has been successfully updated.'
                })
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except User.DoesNotExist:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)


class AdminTrainerPasswordResetView(APIView):
    """
    POST /api/admin/trainers/<pk>/password/
    Body: {"new_password": "..."}
    Allows an Admin to reset a trainer's password by their MentorProfile ID.
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request, pk):
        try:
            trainer = Trainer.objects.select_related('user').get(pk=pk)
            user = trainer.user
            serializer = AdminResetPasswordSerializer(data=request.data)
            if serializer.is_valid():
                user.set_password(serializer.validated_data['new_password'])
                user.save()
                return Response({
                    'success': True,
                    'trainer_id': trainer.id,
                    'username': user.username,
                    'trainer_name': trainer.name,
                    'message': f'Password for trainer {trainer.name} updated successfully.'
                })
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except Trainer.DoesNotExist:
            return Response({'error': 'Trainer not found'}, status=status.HTTP_404_NOT_FOUND)


class AdminLeaveRequestListView(APIView):
    """
    GET /api/admin/leaves/?status=pending|approved|rejected
    Lists all trainer leave requests with description/reason for Admin review.
    """
    permission_classes = [IsInstituteAdmin]

    def get(self, request):
        qs = LeaveRequest.objects.select_related('trainer', 'trainer__course', 'reviewed_by').order_by('-applied_at')
        status_param = request.query_params.get('status')
        if status_param and status_param != 'all':
            qs = qs.filter(status=status_param)

        data = [
            {
                'id': lr.id,
                'trainer_id': lr.trainer_id,
                'trainer_name': lr.trainer.name if lr.trainer else 'Trainer',
                'trainer_course': lr.trainer.course.name if lr.trainer and lr.trainer.course else 'General',
                'leave_type': lr.leave_type,
                'leave_type_display': lr.get_leave_type_display(),
                'from_date': str(lr.from_date),
                'to_date': str(lr.to_date),
                'reason': lr.reason,
                'status': lr.status,
                'review_note': lr.review_note or '',
                'applied_at': lr.applied_at.strftime('%Y-%m-%d') if lr.applied_at else '',
            }
            for lr in qs
        ]
        return Response(data)


class AdminLeaveRequestReviewView(APIView):
    """
    POST /api/admin/leaves/<pk>/review/
    Body: {"action": "approve" | "reject", "review_note": "..."}
    Allows Institute Admin to accept or reject a trainer's leave request.
    """
    permission_classes = [IsInstituteAdmin]

    def post(self, request, pk):
        leave = LeaveRequest.objects.select_related('trainer__user').filter(pk=pk).first()
        if not leave:
            return Response({'error': 'Leave request not found.'}, status=status.HTTP_404_NOT_FOUND)

        action = (request.data.get('action') or request.data.get('status') or '').lower()
        review_note = (request.data.get('review_note') or '').strip()

        if action in ['approve', 'approved', 'accept']:
            leave.status = LeaveStatus.APPROVED
            verb = 'approved'
        elif action in ['reject', 'rejected', 'decline']:
            leave.status = LeaveStatus.REJECTED
            verb = 'rejected'
        elif action in ['pending', 'reopen']:
            leave.status = LeaveStatus.PENDING
            verb = 'set to pending'
        else:
            return Response({'error': 'Invalid action. Use approve, reject, or pending.'}, status=status.HTTP_400_BAD_REQUEST)

        leave.review_note = review_note
        leave.reviewed_by = request.user
        leave.reviewed_at = timezone.now()
        leave.save(update_fields=['status', 'review_note', 'reviewed_by', 'reviewed_at'])

        if leave.trainer and leave.trainer.user:
            from notifications.utils import notify_user
            notify_user(
                leave.trainer.user,
                title=f"Leave Request {verb.capitalize()}",
                message=f"Your {leave.get_leave_type_display()} request ({leave.from_date} to {leave.to_date}) has been {verb}." + (f" Note: {review_note}" if review_note else ''),
                category='leave',
                link='/mentor-dashboard',
            )

        return Response({
            'success': True,
            'id': leave.id,
            'status': leave.status,
            'review_note': leave.review_note,
            'message': f"Leave request {verb} successfully.",
        })

