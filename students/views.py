import datetime
from django.db import models
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response

from rest_framework.views import APIView

from accounts.models import Student, Trainer, Attendance, Batch, Course, Enrollment, CourseDuration, StudentStatus
from .serializers import StudentListSerializer, StudentDetailSerializer

# Re-export syllabus & custom module management views
from admin_portal.views import (
    StudentCustomModuleListView as StudentCustomModuleProxyView,
    StudentCustomModuleDetailView as StudentCustomModuleDetailProxyView,
    StudentCustomModuleReorderView as StudentCustomModuleReorderProxyView,
    StudentAssignSyllabusView as StudentAssignSyllabusProxyView,
    StudentCourseStatusUpdateView as StudentCourseStatusUpdateProxyView,
    StudentCustomTopicToggleView as StudentCustomTopicToggleProxyView,
    StudentCustomTopicManageView as StudentCustomTopicManageProxyView,
)


class StudentListAPIView(generics.ListCreateAPIView):
    """
    GET  /api/students/
    High-performance student list query with batch attendance calculation.

    POST /api/students/
    Create a new student record.
    """
    permission_classes = [permissions.AllowAny]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return StudentDetailSerializer
        return StudentListSerializer

    def get_queryset(self):
        queryset = Student.objects.select_related('user', 'course').prefetch_related(
            'enrollments__batch__trainer'
        ).all().order_by('id')
        user = self.request.user

        # 1. Restrict if requesting user is a Trainer
        trainer = None
        if user and user.is_authenticated:
            if hasattr(user, 'trainer_profile'):
                trainer = user.trainer_profile
            elif getattr(user, 'role', '').lower() in ['trainer', 'mentor']:
                trainer = Trainer.objects.filter(user=user).first()

        # 2. Allow admin to filter by trainer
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
                models.Q(enrollments__batch__trainer=trainer) |
                models.Q(course=trainer.course) |
                models.Q(course__course_trainers__trainer=trainer)
            ).distinct()
        elif user and user.is_authenticated and not (user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'):
            if hasattr(user, 'student_profile'):
                queryset = queryset.filter(id=user.student_profile.id)
            elif getattr(user, 'role', '').lower() in ['student', 'intern']:
                queryset = queryset.filter(user=user)

        # Filters
        batch_id = self.request.query_params.get('batch_id') or self.request.query_params.get('batch')
        if batch_id:
            queryset = queryset.filter(enrollments__batch_id=batch_id).distinct()

        course_id = self.request.query_params.get('course_id') or self.request.query_params.get('domain_id') or self.request.query_params.get('domain')
        if course_id:
            queryset = queryset.filter(course_id=course_id).distinct()

        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'all':
            queryset = queryset.filter(status=status_param)

        search = self.request.query_params.get('search')
        if search:
            queryset = queryset.filter(
                models.Q(name__icontains=search) |
                models.Q(user__username__icontains=search) |
                models.Q(user__email__icontains=search)
            ).distinct()

        return queryset

    def perform_create(self, serializer):
        user = self.request.user
        is_admin = user and user.is_authenticated and (user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN')
        
        # When a Trainer adds/enrolls a student, student is set to 'pending_verification'
        # When an Admin adds directly, student is set to 'active'
        status_val = StudentStatus.ACTIVE if is_admin else StudentStatus.PENDING_VERIFICATION
        
        student = serializer.save(status=status_val)

        # Handle batch or course enrollment
        batch_id = self.request.data.get('batch_id') or self.request.data.get('batch')
        course_id = self.request.data.get('course_id') or self.request.data.get('course')

        if batch_id:
            try:
                batch = Batch.objects.filter(id=batch_id).first()
                if batch:
                    student.course = batch.course
                    student.save(update_fields=['course'])
                    cd = CourseDuration.objects.filter(course=batch.course).first()
                    if not cd:
                        cd = CourseDuration.objects.create(course=batch.course, months=6)
                    Enrollment.objects.get_or_create(
                        student=student,
                        batch=batch,
                        course_duration=cd,
                        defaults={'status': 'active' if is_admin else 'pending'}
                    )
            except Exception:
                pass
        elif course_id and not student.course_id:
            try:
                course = Course.objects.filter(id=course_id).first()
                if course:
                    student.course = course
                    student.save(update_fields=['course'])
            except Exception:
                pass

        if not is_admin:
            from notifications.utils import notify_admins
            submitter = user.get_full_name() or user.username if user and user.is_authenticated else 'Trainer'
            notify_admins(
                title='New Student Pending Verification',
                message=f"{submitter} submitted {student.name} for enrollment verification.",
                category='student_verification',
                link='/students',
            )

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.request.method == 'GET':
            today = timezone.localdate()
            # Batch fetch today's attendance in a single query
            today_records = Attendance.objects.filter(attendance_date=today)
            att_map = {a.student_id: a.status for a in today_records}

            # Batch aggregate all-time attendance counts in a single query
            agg_qs = Attendance.objects.values('student_id').annotate(
                total=models.Count('id'),
                present=models.Count('id', filter=models.Q(status__in=['present', 'P'])),
                late=models.Count('id', filter=models.Q(status__in=['late', 'L'])),
                halfday=models.Count('id', filter=models.Q(status__in=['halfday', 'half_day', 'H'])),
            )
            stats_map = {}
            for row in agg_qs:
                sid = row['student_id']
                tot = row['total']
                pres = row['present']
                late = row['late']
                hd = row['halfday']
                pct = round(((pres + (hd * 0.5) + (late * 0.8)) / tot * 100), 1) if tot > 0 else 100.0
                stats_map[sid] = {'total': tot, 'present': pres, 'pct': pct}

            # Batch fetch course trainers in a single query
            course_trainer_map = {t.course_id: t for t in Trainer.objects.filter(course__isnull=False)}
            context['course_trainer_map'] = course_trainer_map
            context['att_map'] = att_map
            context['stats_map'] = stats_map

        return context


class StudentDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET /api/students/<pk>/
    Complete detailed student profile including attendance logs, custom modules, and fee details.
    """
    serializer_class = StudentDetailSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = Student.objects.select_related('user', 'course').prefetch_related(
            'enrollments__batch__trainer'
        ).all()
        user = self.request.user
        trainer = None
        if user and user.is_authenticated:
            if hasattr(user, 'trainer_profile'):
                trainer = user.trainer_profile
            elif getattr(user, 'role', '').lower() in ['trainer', 'mentor']:
                trainer = Trainer.objects.filter(user=user).first()

        if trainer and not (user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'):
            queryset = queryset.filter(
                models.Q(enrollments__batch__trainer=trainer) |
                models.Q(course=trainer.course) |
                models.Q(course__course_trainers__trainer=trainer)
            ).distinct()

        return queryset


class StudentVerifyAPIView(APIView):
    """
    POST /api/students/<pk>/verify/
    Admin approves a student submitted by a trainer or staff:
    Transitions status to 'active' and activates any pending enrollment.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        if not (user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'):
            return Response(
                {'error': 'Permission denied. Only institute administrators can verify and enroll students.'},
                status=status.HTTP_403_FORBIDDEN
            )

        student = generics.get_object_or_404(Student, pk=pk)
        action = request.data.get('action', 'approve')

        if action == 'reject':
            student.status = StudentStatus.DROPPED
            student.save(update_fields=['status'])
            return Response({
                'success': True,
                'message': f"Student {student.name} verification has been rejected.",
                'student_id': student.id,
                'status': student.status,
            })

        student.status = StudentStatus.ACTIVE
        student.save(update_fields=['status'])

        # Activate any pending enrollments
        activated_count = 0
        for enr in student.enrollments.all():
            if enr.status != 'active':
                enr.status = 'active'
                enr.save(update_fields=['status'])
                activated_count += 1

        from notifications.utils import notify_user
        if student.user:
            notify_user(
                student.user,
                title='Enrollment Verified',
                message=f"Welcome {student.name}! Your enrollment has been verified and activated.",
                category='student_verification',
                link='/student-dashboard',
            )
        if student.course:
            for t in Trainer.objects.filter(course=student.course).select_related('user'):
                if t.user:
                    notify_user(
                        t.user,
                        title='Student Enrollment Approved',
                        message=f"{student.name} has been verified and enrolled by Admin.",
                        category='student_verification',
                        link='/students',
                    )

        return Response({
            'success': True,
            'message': f"Student {student.name} has been verified and enrolled successfully.",
            'student_id': student.id,
            'status': student.status,
            'activated_enrollments': activated_count,
        })
