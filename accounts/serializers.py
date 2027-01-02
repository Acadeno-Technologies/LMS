from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth import authenticate
from django.db import models, transaction
from django.utils import timezone
from datetime import timedelta
from .models import (
    MentorProfile, Trainer, TrainerCourse, Student, Course, CourseDuration,
    Batch, Enrollment, User, Attendance, Skill, StudentSkillRating,
)



class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields[self.username_field].required = False
        self.fields['email'] = serializers.CharField(required=False, write_only=True)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)

        if user.is_staff or user.is_superuser or user.role in ['admin', 'ADMIN']:
            effective_role = 'ADMIN'
        elif user.role in ['trainer', 'TRAINER', 'mentor', 'MENTOR']:
            effective_role = 'MENTOR'
        elif user.role in ['student', 'STUDENT', 'intern', 'INTERN']:
            effective_role = 'INTERN'
        else:
            effective_role = user.role

        token['username'] = user.username
        token['email'] = user.email
        token['role'] = effective_role
        token['first_name'] = user.first_name
        token['last_name'] = user.last_name
        return token

    def validate(self, attrs):
        # Support either 'username' or 'email' field in request body
        identifier = attrs.get('username') or attrs.get('email')
        if not identifier:
            raise serializers.ValidationError({"username": ["Either username or email is required."]})

        # If user entered an email as the identifier, resolve username
        from accounts.models import User
        user = User.objects.filter(models.Q(username__iexact=identifier) | models.Q(email__iexact=identifier)).first()
        if user:
            attrs[self.username_field] = user.username
        else:
            attrs[self.username_field] = identifier

        data = super().validate(attrs)

        if self.user.is_staff or self.user.is_superuser or self.user.role in ['admin', 'ADMIN']:
            effective_role = 'ADMIN'
        elif self.user.role in ['trainer', 'TRAINER', 'mentor', 'MENTOR']:
            effective_role = 'MENTOR'
        elif self.user.role in ['student', 'STUDENT', 'intern', 'INTERN']:
            effective_role = 'INTERN'
        else:
            effective_role = self.user.role

        # Additional user info returned alongside the JWT tokens
        user_data = {
            'id': self.user.id,
            'username': self.user.username,
            'email': self.user.email,
            'first_name': self.user.first_name,
            'last_name': self.user.last_name,
            'role': effective_role,
        }

        if hasattr(self.user, 'trainer_profile'):
            user_data['trainer_id'] = self.user.trainer_profile.id
        elif hasattr(self.user, 'student_profile'):
            user_data['student_id'] = self.user.student_profile.id

        redirect_map = {
            'ADMIN': '/admin-dashboard',
            'MENTOR': '/mentor-dashboard',
            'INTERN': '/student-dashboard',
        }
        data['role'] = effective_role
        data['user'] = user_data
        data['redirect_url'] = redirect_map.get(effective_role, '/admin-dashboard')
        return data


class TrainerSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', required=False)
    first_name = serializers.CharField(source='user.first_name', required=False, allow_blank=True)
    last_name = serializers.CharField(source='user.last_name', required=False, allow_blank=True)
    email = serializers.CharField(source='user.email', required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, default='trainer123')
    full_name = serializers.SerializerMethodField()
    department_name = serializers.CharField(source='department.name', default='', read_only=True)
    domain_name = serializers.CharField(source='course.name', default='', read_only=True)
    handled_domains = serializers.SerializerMethodField()
    students_count = serializers.SerializerMethodField()
    open_tasks_count = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()
    hue = serializers.SerializerMethodField()
    employee_id = serializers.SerializerMethodField()
    specialization = serializers.SerializerMethodField()
    photo = serializers.CharField(source='photo_url', default='', read_only=True)

    class Meta:
        model = Trainer
        fields = [
            'id',
            'username',
            'password',
            'first_name',
            'last_name',
            'full_name',
            'email',
            'phone',
            'employee_id',
            'designation',
            'department',
            'department_name',
            'course',
            'domain_name',
            'handled_domains',
            'specialization',
            'experience',
            'photo',
            'joined',
            'students_count',
            'open_tasks_count',
            'initials',
            'hue',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        email = (data.get('email') or '').strip()
        if email.lower().endswith('@student.acadeno'):
            data['email'] = ''
        return data

    def get_full_name(self, obj):
        return obj.name or (obj.user.get_full_name() if obj.user else '') or (obj.user.username if obj.user else '')

    def get_employee_id(self, obj):
        return f"EMP-{obj.id:04d}"

    def get_specialization(self, obj):
        return obj.course.name if obj.course else 'Software Engineering'

    def get_handled_domains(self, obj):
        courses = []
        if obj.course:
            courses.append({
                'id': obj.course.id,
                'name': obj.course.name,
                'category': obj.course.category,
            })
        for tc in obj.trainer_courses.select_related('course').all():
            if tc.course and not any(c['id'] == tc.course.id for c in courses):
                courses.append({
                    'id': tc.course.id,
                    'name': tc.course.name,
                    'category': tc.course.category,
                })
        return courses

    def get_students_count(self, obj):
        annotated = getattr(obj, 'annotated_students_count', None)
        if annotated is not None:
            return annotated
        return Student.objects.filter(
            models.Q(trainer=obj) |
            models.Q(trainer__isnull=True, enrollments__batch__trainer=obj)
        ).distinct().count()

    def get_open_tasks_count(self, obj):
        annotated = getattr(obj, 'annotated_open_tasks_count', None)
        if annotated is not None:
            return annotated
        return obj.tasks.exclude(status='completed').count() if hasattr(obj, 'tasks') else 0

    def get_initials(self, obj):
        name = self.get_full_name(obj)
        parts = name.strip().split()
        if not parts:
            return 'TR'
        first = parts[0][0]
        last = parts[-1][0] if len(parts) > 1 else ''
        return (first + last).upper()

    def get_hue(self, obj):
        hues = [262, 285, 310, 336, 215, 172]
        return hues[obj.id % len(hues)]

    @transaction.atomic
    def create(self, validated_data):
        user_data = validated_data.pop('user', {})
        password = validated_data.pop('password', None) or self.initial_data.get('password') or 'trainer123'
        username = user_data.get('username') or self.initial_data.get('username')
        email = user_data.get('email') or self.initial_data.get('email')
        first_name = user_data.get('first_name', '') or self.initial_data.get('first_name', '')
        last_name = user_data.get('last_name', '') or self.initial_data.get('last_name', '')
        name = validated_data.get('name') or f"{first_name} {last_name}".strip() or username or 'Trainer'

        if not username:
            import uuid
            username = f"trainer_{uuid.uuid4().hex[:6]}"
        if not email:
            email = f"{username}@acadeno.example"

        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'email': email,
                'first_name': first_name,
                'last_name': last_name,
                'role': 'trainer',
                'is_staff': False,
            }
        )
        if created or password:
            user.set_password(password)
            user.role = 'trainer'
            user.save()

        validated_data['user'] = user
        if not validated_data.get('name'):
            validated_data['name'] = name
        if not validated_data.get('company_email'):
            validated_data['company_email'] = email

        trainer = Trainer.objects.create(**validated_data)
        return trainer

    @transaction.atomic
    def update(self, instance, validated_data):
        user_data = validated_data.pop('user', {})
        new_email = user_data.get('email') or self.initial_data.get('email') or self.initial_data.get('company_email')
        password = validated_data.pop('password', None) or self.initial_data.get('password')

        user = instance.user
        if user:
            if new_email and new_email != user.email:
                user.email = new_email
            if 'username' in user_data:
                user.username = user_data['username']
            if 'first_name' in user_data:
                user.first_name = user_data['first_name']
            if 'last_name' in user_data:
                user.last_name = user_data['last_name']
            if password:
                user.set_password(password)
            user.save()
            instance.company_email = user.email

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance






class StudentSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', required=False)
    first_name = serializers.CharField(source='user.first_name', required=False, allow_blank=True)
    last_name = serializers.CharField(source='user.last_name', required=False, allow_blank=True)
    email = serializers.CharField(source='user.email', required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, default='student123')
    full_name = serializers.SerializerMethodField()
    intern_id = serializers.SerializerMethodField()
    course_name = serializers.CharField(source='course.name', default='', read_only=True)
    domain_name = serializers.CharField(source='course.name', default='', read_only=True)
    batch_name = serializers.SerializerMethodField()
    trainer_id = serializers.SerializerMethodField()
    trainer_name = serializers.SerializerMethodField()
    attendance = serializers.SerializerMethodField()
    all_attendances = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()
    progress_percent = serializers.SerializerMethodField()
    course_duration = serializers.SerializerMethodField()
    fee = serializers.SerializerMethodField()
    mock_interviews = serializers.SerializerMethodField()
    soft_skills = serializers.SerializerMethodField()
    duration_months = serializers.SerializerMethodField()
    custom_modules = serializers.SerializerMethodField()
    resume = serializers.CharField(source='resume_url', required=False, allow_blank=True, allow_null=True)

    class Meta:
        model = Student
        fields = [
            'id',
            'name',
            'user_id',
            'username',
            'password',
            'first_name',
            'last_name',
            'full_name',
            'email',
            'phone',
            'photo_url',
            'resume_url',
            'resume_file',
            'resume',
            'linkedin_url',
            'github_url',
            'portfolio_url',
            'intern_id',
            'course',
            'course_name',
            'domain_name',
            'course_type',
            'track',
            'batch_name',
            'trainer_id',
            'trainer_name',
            'status',
            'placement_status',
            'joined_on',
            'initials',
            'attendance',
            'all_attendances',
            'progress_percent',
            'course_duration',
            'duration_months',
            'custom_modules',
            'fee',
            'mock_interviews',
            'soft_skills',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        email = (data.get('email') or '').strip()
        if email.lower().endswith('@student.acadeno'):
            data['email'] = ''
        return data

    def get_full_name(self, obj):
        return obj.name or (obj.user.get_full_name() if obj.user else '') or (obj.user.username if obj.user else '')

    def get_intern_id(self, obj):
        return f"STU-{obj.id:04d}"

    def _get_first_enrollment(self, obj):
        enrollments = list(obj.enrollments.all())
        return enrollments[0] if enrollments else None

    def _get_resolved_trainer(self, obj):
        if obj.trainer:
            return obj.trainer
        enr = self._get_first_enrollment(obj)
        batch = enr.batch if enr and enr.batch else None
        if batch and batch.trainer:
            return batch.trainer
        if obj.course:
            course_trainers = list(obj.course.course_trainers.all())
            if course_trainers and course_trainers[0].trainer:
                return course_trainers[0].trainer
            cache = getattr(self, '_course_trainer_cache', None)
            if cache is None:
                cache = {}
                self._course_trainer_cache = cache
            if obj.course_id not in cache:
                cache[obj.course_id] = Trainer.objects.filter(course=obj.course).first()
            return cache[obj.course_id]
        return None

    def get_batch_name(self, obj):
        enr = self._get_first_enrollment(obj)
        return enr.batch.name if enr and enr.batch else 'Regular'

    def get_trainer_id(self, obj):
        trainer = self._get_resolved_trainer(obj)
        return trainer.id if trainer else None

    def get_trainer_name(self, obj):
        trainer = self._get_resolved_trainer(obj)
        return trainer.name if trainer else 'Unassigned'

    def get_initials(self, obj):
        name = self.get_full_name(obj)
        parts = name.strip().split()
        if not parts:
            return 'ST'
        first = parts[0][0]
        last = parts[-1][0] if len(parts) > 1 else ''
        return (first + last).upper()

    def _get_student_attendances(self, obj):
        cache_dict = getattr(self, '_atts_cache', None)
        if cache_dict is None:
            cache_dict = {}
            self._atts_cache = cache_dict
        if obj.id not in cache_dict:
            cache_dict[obj.id] = list(
                Attendance.objects.filter(
                    models.Q(student=obj) | models.Q(enrollment__student=obj)
                )
                .select_related('marked_by')
                .distinct()
                .order_by('-attendance_date', '-id')
            )
        return cache_dict[obj.id]

    def get_attendance(self, obj):
        atts = self._get_student_attendances(obj)

        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        saturday = monday + timedelta(days=5)
        month_start = today.replace(day=1)

        # Single-pass in-memory aggregation
        week_atts = [a for a in atts if monday <= a.attendance_date <= saturday]
        week_by_date = {}
        for a in week_atts:
            if a.attendance_date not in week_by_date:
                week_by_date[a.attendance_date] = a

        week_present = sum(1 for a in week_atts if a.status in ('present', 'P'))
        week_late = sum(1 for a in week_atts if a.status in ('late', 'L'))
        week_halfday = sum(1 for a in week_atts if a.status in ('halfday', 'half_day', 'H'))
        week_leave = sum(1 for a in week_atts if a.status in ('leave', 'absent', 'A'))

        week_recorded_total = week_present + week_late + week_halfday + week_leave
        week_total = max(6, week_recorded_total)
        week_divisor = week_total if week_total > 0 else 6

        week_present_pct = round((week_present / week_divisor * 100), 1)
        week_late_pct = round((week_late / week_divisor * 100), 1)
        week_halfday_pct = round((week_halfday / week_divisor * 100), 1)
        week_leave_pct = round((week_leave / week_divisor * 100), 1)

        week_pct = round(((week_present + (week_halfday * 0.5) + (week_late * 0.8)) / week_divisor * 100), 1) if week_recorded_total > 0 else 0.0

        days_map = {0: 'Mon', 1: 'Tue', 2: 'Wed', 3: 'Thu', 4: 'Fri', 5: 'Sat'}
        week_days = []
        for i in range(6):
            d = monday + timedelta(days=i)
            rec = week_by_date.get(d)
            s_val = rec.status if rec else 'unmarked'
            week_days.append({
                'day': days_map.get(i),
                'date': str(d),
                'status': s_val,
                'label': 'Present' if s_val in ['present', 'P'] else ('Late' if s_val in ['late', 'L'] else ('Half Day' if s_val in ['halfday', 'half_day', 'H'] else ('Leave' if s_val in ['leave', 'absent', 'A'] else 'Unmarked'))),
                'color': '#16a34a' if s_val in ['present', 'P'] else ('#d97706' if s_val in ['late', 'L'] else ('#ea580c' if s_val in ['halfday', 'half_day', 'H'] else ('#dc2626' if s_val in ['leave', 'absent', 'A'] else '#94a3b8'))),
            })

        # 1-Month (Current Month: 1st of month to today)
        month_atts = [a for a in atts if month_start <= a.attendance_date <= today]
        month_present = sum(1 for a in month_atts if a.status in ('present', 'P'))
        month_late = sum(1 for a in month_atts if a.status in ('late', 'L'))
        month_halfday = sum(1 for a in month_atts if a.status in ('halfday', 'half_day', 'H'))
        month_leave = sum(1 for a in month_atts if a.status in ('leave', 'absent', 'A'))
        month_total = month_present + month_late + month_halfday + month_leave
        m_div = month_total if month_total > 0 else 1
        month_pct = round(((month_present + (month_halfday * 0.5) + (month_late * 0.8)) / m_div * 100), 1) if month_total > 0 else 0.0

        month_breakdown = [
            {
                'key': 'present',
                'label': 'Present',
                'count': month_present,
                'percentage': round((month_present / m_div * 100), 1) if month_total > 0 else 0,
                'color': '#22c55e',
                'bg': '#dcfce7',
                'description': 'Attended full class session',
            },
            {
                'key': 'late',
                'label': 'Late',
                'count': month_late,
                'percentage': round((month_late / m_div * 100), 1) if month_total > 0 else 0,
                'color': '#d97706',
                'bg': '#fffbeb',
                'description': 'Arrived after schedule',
            },
            {
                'key': 'halfday',
                'label': 'Half Day',
                'count': month_halfday,
                'percentage': round((month_halfday / m_div * 100), 1) if month_total > 0 else 0,
                'color': '#854d0e',
                'bg': '#fef3c7',
                'description': 'Attended half day session',
            },
            {
                'key': 'leave',
                'label': 'Leave',
                'count': month_leave,
                'percentage': round((month_leave / m_div * 100), 1) if month_total > 0 else 0,
                'color': '#ef4444',
                'bg': '#fee2e2',
                'description': 'Excused leave or absent',
            },
        ]

        # All-Time Totals
        all_total = len(atts)
        all_present = sum(1 for a in atts if a.status in ('present', 'P'))
        all_late = sum(1 for a in atts if a.status in ('late', 'L'))
        all_halfday = sum(1 for a in atts if a.status in ('halfday', 'half_day', 'H'))
        all_leave = sum(1 for a in atts if a.status in ('leave', 'absent', 'A'))
        all_pct = round(((all_present + (all_halfday * 0.5) + (all_late * 0.8)) / all_total * 100), 1) if all_total > 0 else 0.0

        # Breakdown defaults to 1 Week (6 Days)
        breakdown = [
            {
                'key': 'present',
                'label': 'Present',
                'count': week_present,
                'percentage': week_present_pct,
                'color': '#22c55e',
                'bg': '#dcfce7',
                'description': 'Attended full class session',
            },
            {
                'key': 'late',
                'label': 'Late',
                'count': week_late,
                'percentage': week_late_pct,
                'color': '#d97706',
                'bg': '#fffbeb',
                'description': 'Arrived after schedule',
            },
            {
                'key': 'halfday',
                'label': 'Half Day',
                'count': week_halfday,
                'percentage': week_halfday_pct,
                'color': '#854d0e',
                'bg': '#fef3c7',
                'description': 'Attended half day session',
            },
            {
                'key': 'leave',
                'label': 'Leave',
                'count': week_leave,
                'percentage': week_leave_pct,
                'color': '#ef4444',
                'bg': '#fee2e2',
                'description': 'Excused leave or absent',
            },
        ]

        all_time_breakdown = [
            {
                'key': 'present',
                'label': 'Present',
                'count': all_present,
                'percentage': round((all_present / all_total * 100), 1) if all_total > 0 else 0,
                'color': '#22c55e',
                'bg': '#dcfce7',
                'description': 'Attended full class',
            },
            {
                'key': 'late',
                'label': 'Late',
                'count': all_late,
                'percentage': round((all_late / all_total * 100), 1) if all_total > 0 else 0,
                'color': '#d97706',
                'bg': '#fffbeb',
                'description': 'Arrived after schedule',
            },
            {
                'key': 'halfday',
                'label': 'Half Day',
                'count': all_halfday,
                'percentage': round((all_halfday / all_total * 100), 1) if all_total > 0 else 0,
                'color': '#854d0e',
                'bg': '#fef3c7',
                'description': 'Attended half day session',
            },
            {
                'key': 'leave',
                'label': 'Leave',
                'count': all_leave,
                'percentage': round((all_leave / all_total * 100), 1) if all_total > 0 else 0,
                'color': '#ef4444',
                'bg': '#fee2e2',
                'description': 'Excused leave or absent',
            },
        ]

        today_att = next((a for a in atts if a.attendance_date == today), None)
        today_status = today_att.status if today_att else 'unmarked'

        recent = [
            {
                'id': a.id,
                'date': str(a.attendance_date),
                'status': a.status,
                'note': a.note or '',
            }
            for a in atts[:10]
        ]

        return {
            'timeframe': 'week',
            'days_in_week': 6,
            'week_range': {'start': str(monday), 'end': str(saturday)},
            'week_days': week_days,
            'total_sessions': week_total,
            'present_count': week_present,
            'late_count': week_late,
            'halfday_count': week_halfday,
            'leave_count': week_leave,
            'absent_count': week_leave,
            'percentage': week_pct,
            'today_status': today_status,
            'breakdown': breakdown,
            'month_total': month_total,
            'month_percentage': month_pct,
            'month_breakdown': month_breakdown,
            'all_time_total': all_total,
            'all_time_percentage': all_pct,
            'all_time_breakdown': all_time_breakdown,
            'recent': recent,
        }

    def get_all_attendances(self, obj):
        atts = self._get_student_attendances(obj)
        return [
            {
                'id': a.id,
                'date': str(a.attendance_date),
                'status': a.status,
                'note': a.note or '',
                'marked_by': a.marked_by.name if a.marked_by else 'Trainer',
            }
            for a in atts[:90]
        ]

    def get_progress_percent(self, obj):
        custom_mods = list(obj.custom_modules.all())
        if custom_mods:
            done = sum(1 for m in custom_mods if m.is_done)
            return round((done / len(custom_mods)) * 100, 1)
        return 0.0

    def get_duration_months(self, obj):
        enr = self._get_first_enrollment(obj)
        if enr and enr.course_duration:
            return enr.course_duration.months
        return 6

    def get_custom_modules(self, obj):
        mods = sorted(obj.custom_modules.all(), key=lambda m: (m.sort_order, m.id))
        from admin_portal.serializers import StudentCustomModuleSerializer
        return StudentCustomModuleSerializer(mods, many=True).data

    def get_course_duration(self, obj):
        enr = self._get_first_enrollment(obj)
        if enr and enr.course_duration:
            return f"{enr.course_duration.months} Months"
        return "6 Months"

    def get_fee(self, obj):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user and user.is_authenticated:
            is_admin = user.is_staff or user.is_superuser or getattr(user, 'role', '').upper() == 'ADMIN'
            role_low = getattr(user, 'role', '').lower()
            if not is_admin and role_low in ['trainer', 'mentor']:
                return None
        enr = self._get_first_enrollment(obj)
        if enr and hasattr(enr, 'fee') and enr.fee:
            f = enr.fee
            return {
                'total_amount': float(f.net_amount) if f.net_amount else 0.0,
                'paid_amount': float(getattr(f, 'paid_amount', f.net_amount)) if getattr(f, 'paid_amount', None) else float(f.net_amount or 0.0),
                'status': getattr(f, 'status', 'Paid'),
            }
        return {'total_amount': 0.0, 'paid_amount': 0.0, 'status': 'Not Set'}

    def get_mock_interviews(self, obj):
        mocks = sorted(
            obj.mock_interviews.all(),
            key=lambda m: (m.interview_date.toordinal() if m.interview_date else 0, m.id),
            reverse=True,
        )
        return [
            {
                'id': m.id,
                'round': m.round,
                'round_type': m.get_round_display(),
                'interviewer': m.interviewer or '',
                'score': float(m.score) if m.score is not None else None,
                'feedback': m.feedback or '',
                'date': str(m.interview_date) if m.interview_date else '',
            }
            for m in mocks
        ]

    def get_soft_skills(self, obj):
        default_skills = [
            'Communication',
            'Teamwork',
            'Problem solving',
            'Time management',
            'Adaptability',
            'Presentation',
        ]
        existing = {
            sr.skill.name: sr.rating
            for sr in obj.skill_ratings.all()
        }
        ratings = {name: existing.get(name, 0) for name in default_skills}
        # Include any extra skills if present
        for k, v in existing.items():
            if k not in ratings:
                ratings[k] = v
        rated_vals = [v for v in ratings.values() if v and v > 0]
        avg = round(sum(rated_vals) / len(rated_vals), 1) if rated_vals else None
        return {
            'ratings': ratings,
            'average': avg,
            'rated_count': len(rated_vals),
            'total_count': len(ratings),
        }

    @transaction.atomic
    def create(self, validated_data):
        user_data = validated_data.pop('user', {})
        password = validated_data.pop('password', None) or self.initial_data.get('password') or 'student123'
        username = user_data.get('username') or self.initial_data.get('username')
        email = user_data.get('email') or self.initial_data.get('email')
        first_name = user_data.get('first_name', '') or self.initial_data.get('first_name', '')
        last_name = user_data.get('last_name', '') or self.initial_data.get('last_name', '')
        name = validated_data.get('name') or self.initial_data.get('name') or f"{first_name} {last_name}".strip() or username or 'Student'
        if not first_name and not last_name and name:
            parts = name.strip().split(' ', 1)
            first_name = parts[0]
            last_name = parts[1] if len(parts) > 1 else ''

        if not username:
            import uuid
            username = f"student_{uuid.uuid4().hex[:6]}"
        if not email:
            email = f"{username}@student.acadeno"

        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'email': email,
                'first_name': first_name,
                'last_name': last_name,
                'role': 'student',
                'is_staff': False,
            }
        )
        if created or password:
            user.set_password(password)
            user.role = 'student'
            user.save()

        validated_data['user'] = user
        if not validated_data.get('name'):
            validated_data['name'] = name
        if not validated_data.get('email'):
            validated_data['email'] = email

        student = Student.objects.create(**validated_data)
        return student

    @transaction.atomic
    def update(self, instance, validated_data):
        user_data = validated_data.pop('user', {})
        new_email = user_data.get('email') or self.initial_data.get('email')
        password = validated_data.pop('password', None) or self.initial_data.get('password')

        user = instance.user
        if user:
            if new_email and new_email != user.email:
                user.email = new_email
            if 'username' in user_data:
                user.username = user_data['username']
            if 'first_name' in user_data:
                user.first_name = user_data['first_name']
            if 'last_name' in user_data:
                user.last_name = user_data['last_name']
            if password:
                user.set_password(password)
            user.save()
            instance.email = user.email

        old_course_id = instance.course_id
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Synchronize course/batch/duration with student enrollments when course changes
        if 'course' in validated_data and instance.course_id != old_course_id and instance.course:
            new_course = instance.course
            batch = None
            if instance.trainer:
                TrainerCourse.objects.get_or_create(trainer=instance.trainer, course=new_course)
                batch = Batch.objects.filter(trainer=instance.trainer, course=new_course).first()
                if not batch:
                    code = ''.join(w[0].upper() for w in new_course.name.split() if w)[:6] or 'COURSE'
                    batch = Batch.objects.create(
                        name=f"{code}-{timezone.localdate().year}-{instance.trainer.id}",
                        course=new_course,
                        trainer=instance.trainer,
                        start_date=timezone.localdate(),
                    )
            else:
                batch = Batch.objects.filter(course=new_course).first()

            existing_enr = instance.enrollments.select_related('course_duration').first()
            preferred_months = existing_enr.course_duration.months if existing_enr and existing_enr.course_duration else 6
            cd = (
                CourseDuration.objects.filter(course=new_course, months=preferred_months).first()
                or CourseDuration.objects.filter(course=new_course).first()
            )
            if not cd:
                cd = CourseDuration.objects.create(course=new_course, months=preferred_months)

            if existing_enr:
                existing_enr.course = new_course
                existing_enr.course_duration = cd
                update_fields = ['course', 'course_duration']
                if batch:
                    existing_enr.batch = batch
                    update_fields.append('batch')
                existing_enr.save(update_fields=update_fields)
            elif batch:
                Enrollment.objects.create(
                    student=instance,
                    batch=batch,
                    course=new_course,
                    course_duration=cd,
                    status='active' if instance.status == 'active' else 'pending',
                )
            if hasattr(instance, '_prefetched_objects_cache'):
                instance._prefetched_objects_cache.pop('enrollments', None)

        # Synchronize course status with student enrollments
        if 'status' in validated_data:
            instance.enrollments.all().update(status=instance.status)
            if hasattr(instance, '_prefetched_objects_cache'):
                instance._prefetched_objects_cache.pop('enrollments', None)

        return instance





