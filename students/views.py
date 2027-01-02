import datetime
from django.db import models
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response

from rest_framework.views import APIView

from accounts.models import (
    Student, Trainer, TrainerCourse, Attendance, Batch, Course, Enrollment,
    CourseDuration, StudentStatus, MockInterview, MockRound, Skill, StudentSkillRating,
)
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
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return StudentDetailSerializer
        return StudentListSerializer

    def get_queryset(self):
        queryset = Student.objects.select_related('user', 'course', 'trainer').prefetch_related(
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
                models.Q(trainer=trainer) |
                models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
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
        save_kwargs = {'status': status_val}
        if not serializer.validated_data.get('joined_on'):
            save_kwargs['joined_on'] = timezone.localdate()

        student = serializer.save(**save_kwargs)

        # Handle direct trainer assignment + batch/course enrollment
        batch_id = self.request.data.get('batch_id') or self.request.data.get('batch')
        course_id = self.request.data.get('course_id') or self.request.data.get('course')
        trainer_id_param = self.request.data.get('trainer_id') or self.request.data.get('trainer')
        submitting_trainer = None
        if not is_admin and user and user.is_authenticated:
            submitting_trainer = getattr(user, 'trainer_profile', None) or Trainer.objects.filter(user=user).first()

        assigned_trainer = submitting_trainer
        if is_admin and trainer_id_param:
            assigned_trainer = Trainer.objects.filter(id=trainer_id_param).first()

        batch = None
        if batch_id:
            batch = Batch.objects.filter(id=batch_id).first()
            if batch and not assigned_trainer:
                assigned_trainer = batch.trainer
        elif assigned_trainer:
            # Trainers can take multiple syllabuses/courses: keep the chosen course
            # and ensure the student is enrolled under a batch belonging to this trainer.
            if course_id:
                target_course = Course.objects.filter(id=course_id).first()
                if target_course:
                    TrainerCourse.objects.get_or_create(trainer=assigned_trainer, course=target_course)
                    batch = Batch.objects.filter(trainer=assigned_trainer, course=target_course).first()
                    if not batch:
                        code = ''.join(w[0].upper() for w in target_course.name.split() if w)[:6] or 'COURSE'
                        batch = Batch.objects.create(
                            name=f"{code}-{timezone.localdate().year}-{assigned_trainer.id}",
                            course=target_course,
                            trainer=assigned_trainer,
                            start_date=timezone.localdate(),
                        )
            if not batch:
                batch = Batch.objects.filter(trainer=assigned_trainer).first()
        elif course_id:
            batch = Batch.objects.filter(course_id=course_id).first()
            if batch and not assigned_trainer:
                assigned_trainer = batch.trainer

        if assigned_trainer and student.trainer_id != assigned_trainer.id:
            student.trainer = assigned_trainer
            student.save(update_fields=['trainer'])

        if batch:
            try:
                if not student.course_id or (submitting_trainer and not course_id):
                    student.course = batch.course
                    student.save(update_fields=['course'])
                target_course = student.course or batch.course
                cd = CourseDuration.objects.filter(course=target_course).first()
                if not cd:
                    cd = CourseDuration.objects.create(course=target_course, months=6)
                Enrollment.objects.get_or_create(
                    student=student,
                    batch=batch,
                    course=target_course,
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
                link=f'/students?status=pending_verification&highlight={student.id}',
            )
        elif assigned_trainer and assigned_trainer.user:
            from notifications.utils import notify_user
            notify_user(
                assigned_trainer.user,
                title='New Student Assigned',
                message=f"{student.name} has been enrolled and assigned to you by Admin.",
                category='student_verification',
                link='/mentor-dashboard',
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
                pct = round(((pres + (hd * 0.5) + (late * 0.8)) / tot * 100), 1) if tot > 0 else 0.0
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
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        queryset = Student.objects.select_related('user', 'course', 'trainer').prefetch_related(
            'course__course_trainers__trainer',
            'enrollments__batch__trainer',
            'enrollments__course_duration',
            'enrollments__fee__payments',
            'custom_modules__topics',
            'custom_modules__assigned_by',
            'mock_interviews',
            'skill_ratings__skill',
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
                models.Q(trainer=trainer) |
                models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
            ).distinct()

        return queryset

    def destroy(self, request, *args, **kwargs):
        user = request.user
        if not (user and user.is_authenticated and (user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN')):
            return Response(
                {'error': 'Only institute administrators can remove students.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        student = self.get_object()
        linked_user = student.user
        student.delete()
        if linked_user and not linked_user.is_staff and not linked_user.is_superuser:
            linked_user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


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
        trainer_id_param = request.data.get('trainer_id') or request.data.get('trainer')
        if trainer_id_param:
            assigned_trainer = Trainer.objects.filter(id=trainer_id_param).first()
            if assigned_trainer:
                student.trainer = assigned_trainer
                student.save(update_fields=['status', 'trainer'])
            else:
                student.save(update_fields=['status'])
        else:
            student.save(update_fields=['status'])

        # Activate any pending enrollments (or create one if course has a batch)
        activated_count = 0
        for enr in student.enrollments.all():
            if enr.status != 'active':
                enr.status = 'active'
                enr.save(update_fields=['status'])
                activated_count += 1

        if student.enrollments.count() == 0 and student.course:
            batch = Batch.objects.filter(course=student.course).first()
            if batch:
                cd = CourseDuration.objects.filter(course=student.course).first()
                if not cd:
                    cd = CourseDuration.objects.create(course=student.course, months=6)
                Enrollment.objects.get_or_create(
                    student=student,
                    batch=batch,
                    course=student.course,
                    course_duration=cd,
                    defaults={'status': 'active'}
                )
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
        notified_trainer_user_ids = set()
        if student.trainer and student.trainer.user:
            notified_trainer_user_ids.add(student.trainer.user_id)
            notify_user(
                student.trainer.user,
                title='Student Enrollment Approved',
                message=f"{student.name} has been verified and enrolled by Admin.",
                category='student_verification',
                link='/students',
            )
        for enr in student.enrollments.select_related('batch__trainer__user').all():
            t = enr.batch.trainer if enr.batch else None
            if t and t.user and t.user_id not in notified_trainer_user_ids:
                notified_trainer_user_ids.add(t.user_id)
                notify_user(
                    t.user,
                    title='Student Enrollment Approved',
                    message=f"{student.name} has been verified and enrolled by Admin.",
                    category='student_verification',
                    link='/students',
                )
        if student.course:
            for t in Trainer.objects.filter(course=student.course).select_related('user'):
                if t.user and t.user_id not in notified_trainer_user_ids:
                    notified_trainer_user_ids.add(t.user_id)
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


def _can_manage_student_evaluation(user, student):
    if not user or not user.is_authenticated:
        return False
    if user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN':
        return False
    trainer = getattr(user, 'trainer_profile', None) or Trainer.objects.filter(user=user).first()
    if not trainer:
        return False
    return Student.objects.filter(pk=student.pk).filter(
        models.Q(trainer=trainer) |
        models.Q(trainer__isnull=True, enrollments__batch__trainer=trainer)
    ).exists()


class StudentMockInterviewAPIView(APIView):
    """
    POST   /api/students/<pk>/mock-interviews/
    DELETE /api/students/<pk>/mock-interviews/<mock_id>/
    Trainer or Admin adds/removes a mock interview evaluation for a student.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        student = get_object_or_404(Student, pk=pk)
        if not _can_manage_student_evaluation(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        round_val = (request.data.get('round') or MockRound.TECHNICAL).strip().lower()
        valid_rounds = [c[0] for c in MockRound.choices]
        if round_val not in valid_rounds:
            round_val = MockRound.TECHNICAL

        interview_date = request.data.get('interview_date') or str(timezone.localdate())
        interviewer = (request.data.get('interviewer') or '').strip()
        if not interviewer:
            trainer = getattr(request.user, 'trainer_profile', None) or Trainer.objects.filter(user=request.user).first()
            interviewer = trainer.name if trainer else (request.user.get_full_name() or request.user.username)

        raw_score = request.data.get('score')
        score = None
        if raw_score is not None and str(raw_score).strip() != '':
            try:
                score = float(raw_score)
                if score < 0 or score > 10:
                    return Response({'error': 'Score must be between 0 and 10.'}, status=status.HTTP_400_BAD_REQUEST)
            except (ValueError, TypeError):
                return Response({'error': 'Invalid score value.'}, status=status.HTTP_400_BAD_REQUEST)

        feedback = (request.data.get('feedback') or '').strip()
        mock = MockInterview.objects.create(
            student=student,
            interview_date=interview_date,
            round=round_val,
            interviewer=interviewer,
            score=score,
            feedback=feedback,
        )

        is_admin = request.user.is_staff or request.user.is_superuser or getattr(request.user, 'role', '').upper() == 'ADMIN'
        if not is_admin:
            from notifications.utils import notify_admins
            notify_admins(
                title='Mock Interview Recorded',
                message=f"{interviewer} recorded a {mock.get_round_display()} mock interview for {student.name}" + (f" ({score}/10)." if score is not None else "."),
                category='evaluation',
                link=f'/students/{student.id}',
                exclude_user_id=request.user.id,
            )

        return Response({
            'id': mock.id,
            'round': mock.round,
            'round_type': mock.get_round_display(),
            'interviewer': mock.interviewer,
            'score': float(mock.score) if mock.score is not None else None,
            'feedback': mock.feedback,
            'date': str(mock.interview_date),
        }, status=status.HTTP_201_CREATED)

    def delete(self, request, pk, mock_id=None):
        student = get_object_or_404(Student, pk=pk)
        if not _can_manage_student_evaluation(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        mock = get_object_or_404(MockInterview, pk=mock_id, student=student)
        mock.delete()
        return Response({'success': True}, status=status.HTTP_200_OK)


class StudentSoftSkillAPIView(APIView):
    """
    POST /api/students/<pk>/skills/
    Body: { "skill_name": "Communication", "rating": 4 } (rating=0 or null clears it)
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        student = get_object_or_404(Student, pk=pk)
        if not _can_manage_student_evaluation(request.user, student):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        skill_name = (request.data.get('skill_name') or '').strip()
        if not skill_name:
            return Response({'error': 'skill_name is required.'}, status=status.HTTP_400_BAD_REQUEST)

        raw_rating = request.data.get('rating')
        if raw_rating is None or raw_rating == '' or str(raw_rating) == '0':
            StudentSkillRating.objects.filter(student=student, skill__name=skill_name).delete()
        else:
            try:
                rating_int = int(raw_rating)
            except (ValueError, TypeError):
                return Response({'error': 'Rating must be an integer from 1 to 5.'}, status=status.HTTP_400_BAD_REQUEST)
            if rating_int < 1 or rating_int > 5:
                return Response({'error': 'Rating must be between 1 and 5.'}, status=status.HTTP_400_BAD_REQUEST)
            skill_obj, _ = Skill.objects.get_or_create(name=skill_name)
            StudentSkillRating.objects.update_or_create(
                student=student,
                skill=skill_obj,
                defaults={'rating': rating_int},
            )

        serializer = StudentDetailSerializer(student, context={'request': request})
        return Response({'success': True, 'soft_skills': serializer.data.get('soft_skills', {})})
