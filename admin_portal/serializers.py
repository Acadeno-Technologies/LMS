from rest_framework import serializers
from django.db import transaction, models
from django.utils import timezone
from accounts.models import (
    User,
    Trainer,
    Student,
    Course,
    CourseDuration,
    Department,
    Module,
    Attendance,
    TrainerTask,
    MentorProfile,
    InternProfile,
    Domain,
    SyllabusModule,
)


def _display_name(profile, default=''):
    if not profile:
        return default
    name = (getattr(profile, 'name', '') or '').strip()
    if name:
        return name
    user = getattr(profile, 'user', None)
    if user:
        full = (user.get_full_name() or '').strip()
        if full:
            return full
        if user.username:
            return user.username
    return default


class AdminTrainerSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', required=False)
    email = serializers.EmailField(source='user.email', required=False, allow_blank=True)
    first_name = serializers.CharField(source='user.first_name', required=False, allow_blank=True)
    last_name = serializers.CharField(source='user.last_name', required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, default='trainer123')
    domain_id = serializers.PrimaryKeyRelatedField(
        queryset=Course.objects.all(),
        source='course',
        required=False,
        allow_null=True
    )
    domain_name = serializers.CharField(source='course.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    joined = serializers.DateField(source='joined_on', required=False, allow_null=True)
    experience = serializers.DecimalField(
        source='experience_years',
        max_digits=4,
        decimal_places=1,
        required=False,
        allow_null=True,
        coerce_to_string=False,
    )
    photo = serializers.CharField(source='photo_url', default='', read_only=True)
    full_name = serializers.SerializerMethodField()
    students_count = serializers.SerializerMethodField()
    open_tasks_count = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()
    hue = serializers.SerializerMethodField()
    students = serializers.SerializerMethodField()
    tasks = serializers.SerializerMethodField()

    class Meta:
        model = Trainer
        fields = [
            'id',
            'username',
            'password',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'phone',
            'designation',
            'experience',
            'pin',
            'department',
            'department_name',
            'domain_id',
            'domain_name',
            'joined',
            'photo',
            'photo_url',
            'students_count',
            'open_tasks_count',
            'initials',
            'hue',
            'students',
            'tasks',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        email = (data.get('email') or '').strip()
        if email.lower().endswith('@student.acadeno'):
            data['email'] = ''
        return data

    def get_full_name(self, obj):
        return obj.name or (obj.user.get_full_name() if obj.user else '') or (obj.user.username if obj.user else '')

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
        name = self.get_full_name(obj).strip().split()
        if not name:
            return 'TR'
        return (name[0][0] + (name[-1][0] if len(name) > 1 else '')).upper()

    def get_hue(self, obj):
        hues = [262, 285, 310, 336, 215, 172]
        return hues[obj.id % len(hues)]

    def get_students(self, obj):
        students_qs = Student.objects.filter(
            models.Q(trainer=obj) |
            models.Q(trainer__isnull=True, enrollments__batch__trainer=obj)
        ).select_related('course').distinct()
        result = []
        for s in students_qs:
            name = s.name
            parts = name.split()
            initials = parts[0][0].upper() if parts else 'S'
            result.append({
                'id': s.id,
                'name': name,
                'initials': initials,
                'track': s.track or (s.course.name if s.course else 'General'),
                'domain_name': s.course.name if s.course else 'General',
                'batch': '',
            })
        return result

    def get_tasks(self, obj):
        tasks_qs = obj.tasks.select_related('student', 'assigned_by').order_by('-deadline', '-id')
        return [
            {
                'id': t.id,
                'title': t.title,
                'topic': t.topic or '',
                'student_id': t.student_id,
                'student_name': t.student.name if t.student else 'All Students',
                'student_reg_no': getattr(t.student, 'reg_no', f"STU-{t.student.id:04d}") if t.student else '',
                'desc': t.desc,
                'description': t.description,
                'deadline': str(t.deadline) if t.deadline else '',
                'status': t.status,
                'remarks': t.remarks or '',
                'created_on': str(t.created_on) if t.created_on else '',
                'completed_on': str(t.completed_on) if t.completed_on else '',
                'done_at': str(t.done_at) if t.done_at else '',
                'is_self_planned': (t.assigned_by_id == (obj.user_id if obj.user else None)),
                'assigned_by': 'Trainer (Self-planned)' if (t.assigned_by_id == (obj.user_id if obj.user else None)) else (t.assigned_by.get_full_name() or t.assigned_by.username if t.assigned_by else 'Admin'),
            }
            for t in tasks_qs
        ]


    @transaction.atomic
    def create(self, validated_data):
        user_data = validated_data.pop('user', {})
        password = validated_data.pop('password', 'trainer123')
        username = user_data.get('username')

        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'email': user_data.get('email', f'{username}@acadeno.example'),
                'first_name': user_data.get('first_name', ''),
                'last_name': user_data.get('last_name', ''),
                'role': User.Role.MENTOR,
                'is_staff': False,
            }
        )
        if created:
            user.set_password(password)
            user.save()

        raw_name = self.initial_data.get('name') or self.initial_data.get('full_name') or ''
        raw_name = raw_name.strip() if isinstance(raw_name, str) else ''
        derived_name = (
            raw_name
            or f"{user_data.get('first_name', '')} {user_data.get('last_name', '')}".strip()
            or user.get_full_name().strip()
            or user.username
        )
        if not (validated_data.get('name') or '').strip():
            validated_data['name'] = derived_name
        if not validated_data.get('company_email'):
            validated_data['company_email'] = user.email

        if 'department_name' in self.initial_data and 'department' not in validated_data:
            raw_dept = self.initial_data.get('department_name')
            dept_name = raw_dept.strip() if isinstance(raw_dept, str) else ''
            if dept_name:
                dept_obj, _ = Department.objects.get_or_create(name=dept_name[:100])
                validated_data['department'] = dept_obj
            else:
                validated_data['department'] = None

        profile, _ = MentorProfile.objects.update_or_create(
            user=user,
            defaults=validated_data
        )
        if validated_data.get('domain'):
            profile.domains.add(validated_data['domain'])
        return profile

    @transaction.atomic
    def update(self, instance, validated_data):
        user_data = validated_data.pop('user', {})
        new_email = user_data.get('email') or self.initial_data.get('email')
        password = validated_data.pop('password', None)
        user = instance.user

        if user:
            if 'username' in user_data:
                new_username = str(user_data.get('username') or '').strip()
                if not new_username:
                    raise serializers.ValidationError({'username': 'Username cannot be empty.'})
                if User.objects.exclude(pk=user.pk).filter(username=new_username).exists():
                    raise serializers.ValidationError({'username': 'This username is already taken.'})
                user_data['username'] = new_username
            if new_email and new_email != user.email:
                user.email = new_email
            for attr, value in user_data.items():
                setattr(user, attr, value)
            if password:
                user.set_password(password)
            user.save()
            instance.company_email = user.email

        raw_name = self.initial_data.get('name') or self.initial_data.get('full_name') or ''
        raw_name = raw_name.strip() if isinstance(raw_name, str) else ''
        if raw_name:
            validated_data['name'] = raw_name
            if user and 'first_name' not in user_data and 'last_name' not in user_data:
                parts = raw_name.split(' ', 1)
                user.first_name = parts[0]
                user.last_name = parts[1] if len(parts) > 1 else ''
                user.save(update_fields=['first_name', 'last_name'])
        elif 'first_name' in user_data or 'last_name' in user_data or not (instance.name or '').strip():
            fallback_name = (user.get_full_name().strip() if user else '') or (user.username if user else '')
            if fallback_name:
                validated_data['name'] = fallback_name

        if 'department_name' in self.initial_data and 'department' not in validated_data:
            raw_dept = self.initial_data.get('department_name')
            dept_name = raw_dept.strip() if isinstance(raw_dept, str) else ''
            if dept_name:
                dept_obj, _ = Department.objects.get_or_create(name=dept_name[:100])
                validated_data['department'] = dept_obj
            else:
                validated_data['department'] = None

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if user:
            instance.user = user
        instance.save()
        return instance


class AdminStudentSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', required=False)
    email = serializers.EmailField(source='user.email', required=False, allow_blank=True)
    first_name = serializers.CharField(source='user.first_name', required=False, allow_blank=True)
    last_name = serializers.CharField(source='user.last_name', required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, default='student123')
    domain_id = serializers.PrimaryKeyRelatedField(
        queryset=Course.objects.all(),
        source='course',
        required=False,
        allow_null=True
    )
    domain_name = serializers.CharField(source='course.name', read_only=True)
    mentor_id = serializers.SerializerMethodField()
    mentor_name = serializers.SerializerMethodField()
    full_name = serializers.SerializerMethodField()
    intern_id = serializers.SerializerMethodField()
    track = serializers.SerializerMethodField()
    batch = serializers.SerializerMethodField()
    duration = serializers.SerializerMethodField()
    joining_date = serializers.SerializerMethodField()
    college = serializers.SerializerMethodField()
    attendance = serializers.SerializerMethodField()
    resume_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    resume = serializers.CharField(source='resume_url', required=False, allow_blank=True, allow_null=True)
    photo_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    linkedin_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    portfolio_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)

    class Meta:
        model = Student
        fields = [
            'id',
            'username',
            'password',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'intern_id',
            'domain_id',
            'domain_name',
            'course_type',
            'mentor_id',
            'mentor_name',
            'track',
            'batch',
            'duration',
            'joining_date',
            'college',
            'phone',
            'resume_url',
            'resume',
            'photo_url',
            'linkedin_url',
            'portfolio_url',
            'attendance',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        email = (data.get('email') or '').strip()
        if email.lower().endswith('@student.acadeno'):
            data['email'] = ''
        return data

    def get_full_name(self, obj):
        return obj.name or (obj.user.get_full_name() if obj.user else '') or (obj.user.username if obj.user else '')

    def get_mentor_id(self, obj):
        enr = obj.enrollments.first()
        batch = enr.batch if enr and enr.batch else None
        return batch.trainer.user_id if batch and batch.trainer and batch.trainer.user else None

    def get_mentor_name(self, obj):
        enr = obj.enrollments.first()
        batch = enr.batch if enr and enr.batch else None
        if batch and batch.trainer:
            return _display_name(batch.trainer, 'Unassigned')
        return 'Unassigned'

    def get_intern_id(self, obj):
        return f"STU-{obj.id:04d}"

    def get_track(self, obj):
        enr = obj.enrollments.first()
        return enr.track if enr and enr.track else (obj.course.name if obj.course else 'General')

    def get_batch(self, obj):
        enr = obj.enrollments.first()
        return enr.batch.name if enr and enr.batch else ''

    def get_duration(self, obj):
        enr = obj.enrollments.first()
        if enr and enr.course_duration:
            return f"{enr.course_duration.months} Months"
        return "6 Months"

    def get_joining_date(self, obj):
        return str(obj.joined_on) if obj.joined_on else ''

    def get_college(self, obj):
        return ""

    def get_attendance(self, obj):
        attendances = Attendance.objects.filter(
            models.Q(student=obj) | models.Q(enrollment__student=obj)
        ).distinct().order_by('-attendance_date', '-id')

        total = attendances.count()
        present = attendances.filter(status__in=['present', 'late', 'P', 'L']).count()
        absent = attendances.filter(status__in=['absent', 'A']).count()
        late = attendances.filter(status__in=['late', 'L']).count()
        percentage = round((present / total * 100), 1) if total > 0 else 0.0

        today = timezone.localdate()
        today_att = attendances.filter(attendance_date=today).first()
        today_status = today_att.status if today_att else 'unmarked'

        recent = [
            {
                'id': a.id,
                'date': str(a.attendance_date),
                'status': a.status,
                'note': a.note or '',
            }
            for a in attendances[:10]
        ]

        return {
            'total_sessions': total,
            'present_count': present,
            'absent_count': absent,
            'late_count': late,
            'percentage': percentage,
            'today_status': today_status,
            'recent': recent,
        }

    @transaction.atomic
    def create(self, validated_data):
        user_data = validated_data.pop('user', {})
        password = validated_data.pop('password', 'student123')
        username = user_data.get('username')

        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'email': user_data.get('email', f'{username}@student.acadeno'),
                'first_name': user_data.get('first_name', ''),
                'last_name': user_data.get('last_name', ''),
                'role': User.Role.INTERN,
                'is_staff': False,
            }
        )
        if created:
            user.set_password(password)
            user.save()

        raw_name = self.initial_data.get('name') or self.initial_data.get('full_name') or ''
        raw_name = raw_name.strip() if isinstance(raw_name, str) else ''
        derived_name = (
            raw_name
            or f"{user_data.get('first_name', '')} {user_data.get('last_name', '')}".strip()
            or user.get_full_name().strip()
            or user.username
        )
        if not (validated_data.get('name') or '').strip():
            validated_data['name'] = derived_name
        if not validated_data.get('email'):
            validated_data['email'] = user.email

        # Note: intern_id is a computed SerializerMethodField (STU-XXXX), not a DB column on Student.
        validated_data.pop('intern_id', None)

        profile, _ = InternProfile.objects.update_or_create(
            user=user,
            defaults=validated_data
        )
        return profile

    @transaction.atomic
    def update(self, instance, validated_data):
        user_data = validated_data.pop('user', {})
        new_email = user_data.get('email') or self.initial_data.get('email')
        password = validated_data.pop('password', None)
        user = instance.user

        if user:
            if new_email and new_email != user.email:
                user.email = new_email
            for attr, value in user_data.items():
                setattr(user, attr, value)
            if password:
                user.set_password(password)
            user.save()
            instance.email = user.email

        raw_name = self.initial_data.get('name') or self.initial_data.get('full_name') or ''
        raw_name = raw_name.strip() if isinstance(raw_name, str) else ''
        if raw_name:
            validated_data['name'] = raw_name
            if user and 'first_name' not in user_data and 'last_name' not in user_data:
                parts = raw_name.split(' ', 1)
                user.first_name = parts[0]
                user.last_name = parts[1] if len(parts) > 1 else ''
                user.save(update_fields=['first_name', 'last_name'])
        elif 'first_name' in user_data or 'last_name' in user_data or not (instance.name or '').strip():
            fallback_name = (user.get_full_name().strip() if user else '') or (user.username if user else '')
            if fallback_name:
                validated_data['name'] = fallback_name

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if user:
            instance.user = user
        instance.save()
        return instance


class AdminCourseSerializer(serializers.ModelSerializer):
    students_count = serializers.SerializerMethodField()
    trainers_count = serializers.SerializerMethodField()
    trainers = serializers.SerializerMethodField()
    syllabus_modules_count = serializers.SerializerMethodField()
    syllabus_progress = serializers.SerializerMethodField()
    durations = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = [
            'id',
            'name',
            'category',
            'description',
            'image_url',
            'is_active',
            'durations',
            'students_count',
            'trainers_count',
            'trainers',
            'syllabus_modules_count',
            'syllabus_progress',
        ]

    def _get_course_trainers(self, obj):
        seen = {}
        for t in obj.primary_trainers.all():
            seen[t.id] = t.name
        for tc in obj.course_trainers.all():
            if tc.trainer_id and tc.trainer:
                seen[tc.trainer_id] = tc.trainer.name
        return list(seen.values())

    def get_students_count(self, obj):
        annotated = getattr(obj, 'annotated_students_count', None)
        if annotated is not None:
            return annotated
        return Student.objects.filter(
            models.Q(course=obj) | models.Q(enrollments__course=obj)
        ).distinct().count()

    def get_trainers_count(self, obj):
        return len(self._get_course_trainers(obj))

    def get_trainers(self, obj):
        return self._get_course_trainers(obj)

    def get_syllabus_modules_count(self, obj):
        return sum(len(d.modules.all()) for d in obj.durations.all())

    def get_syllabus_progress(self, obj):
        mods = [m for d in obj.durations.all() for m in d.modules.all()]
        if not mods:
            return 0
        done = sum(1 for m in mods if m.is_done)
        return round(done / len(mods) * 100)

    def get_durations(self, obj):
        return [
            {
                'id': d.id,
                'months': d.months,
                'fee_amount': float(d.fee_amount) if d.fee_amount is not None else None,
                'syllabus_doc_url': d.syllabus_doc_url or '',
            }
            for d in sorted(obj.durations.all(), key=lambda x: x.months)
        ]


class AdminSyllabusSerializer(serializers.ModelSerializer):
    domain = serializers.IntegerField(source='domain_id', read_only=True)
    domain_name = serializers.CharField(source='domain.name', read_only=True)
    course_id = serializers.IntegerField(source='domain_id', read_only=True)
    course_duration = serializers.PrimaryKeyRelatedField(
        queryset=CourseDuration.objects.all(),
        required=False,
        allow_null=True
    )
    duration_months = serializers.IntegerField(read_only=True)
    doc_url = serializers.CharField(read_only=True)
    pdf_url = serializers.SerializerMethodField()
    order = serializers.IntegerField(source='sort_order', required=False)
    topics = serializers.SerializerMethodField()

    class Meta:
        model = Module
        fields = [
            'id',
            'domain',
            'domain_name',
            'course_id',
            'course_duration',
            'title',
            'weeks',
            'duration_months',
            'topics',
            'order',
            'is_done',
            'doc_url',
            'pdf_file',
            'pdf_url',
        ]
        extra_kwargs = {
            'course_duration': {'required': False},
            'pdf_file': {'required': False, 'allow_null': True},
        }

    def get_pdf_url(self, obj):
        if obj.pdf_file:
            try:
                return obj.pdf_file.url
            except Exception:
                return None
        return None

    def get_topics(self, obj):
        return [
            {
                'id': t.id,
                'title': t.title,
                'sort_order': t.sort_order,
            }
            for t in obj.topics.all().order_by('sort_order', 'id')
        ]


class AdminAttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    domain_name = serializers.SerializerMethodField()
    date = serializers.DateField(source='attendance_date', read_only=True)

    class Meta:
        model = Attendance
        fields = [
            'id',
            'student_name',
            'domain_name',
            'date',
            'attendance_date',
            'status',
            'note',
        ]

    def get_student_name(self, obj):
        if obj.student:
            return obj.student.name
        if obj.enrollment and obj.enrollment.student:
            return obj.enrollment.student.name
        return 'Student'

    def get_domain_name(self, obj):
        if obj.student and obj.student.course:
            return obj.student.course.name
        if obj.enrollment and obj.enrollment.course:
            return obj.enrollment.course.name
        return 'General'


class TrainerTaskSerializer(serializers.ModelSerializer):
    trainer_name = serializers.CharField(source='trainer.name', read_only=True)
    assigned_by_name = serializers.SerializerMethodField()
    is_self_planned = serializers.SerializerMethodField()
    student_name = serializers.SerializerMethodField()
    student_reg_no = serializers.SerializerMethodField()

    class Meta:
        model = TrainerTask
        fields = [
            'id',
            'trainer',
            'trainer_name',
            'topic',
            'student',
            'student_name',
            'student_reg_no',
            'student_topics',
            'title',
            'desc',
            'description',
            'deadline',
            'status',
            'remarks',
            'assigned_by',
            'assigned_by_name',
            'is_self_planned',
            'created_on',
            'completed_on',
            'done_at',
        ]
        read_only_fields = ['assigned_by', 'created_on', 'completed_on', 'done_at']

    def get_assigned_by_name(self, obj):
        if obj.assigned_by_id == (obj.trainer.user_id if obj.trainer else None):
            return 'Trainer (Self-planned)'
        return obj.assigned_by.get_full_name() or obj.assigned_by.username if obj.assigned_by else 'Admin'

    def get_is_self_planned(self, obj):
        return obj.assigned_by_id == (obj.trainer.user_id if obj.trainer else None)

    def get_student_name(self, obj):
        return obj.student.name if obj.student else 'All Students'

    def get_student_reg_no(self, obj):
        if not obj.student:
            return ''
        return getattr(obj.student, 'reg_no', f"STU-{obj.student.id:04d}")


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(required=True, min_length=6)

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value


class AdminResetPasswordSerializer(serializers.Serializer):
    new_password = serializers.CharField(required=True, min_length=6)


class StudentCustomTopicSerializer(serializers.ModelSerializer):
    class Meta:
        from accounts.models import StudentCustomTopic
        model = StudentCustomTopic
        fields = ['id', 'title', 'sort_order', 'is_completed']


class StudentCustomModuleSerializer(serializers.ModelSerializer):
    topics = StudentCustomTopicSerializer(many=True, read_only=True)
    assigned_by_name = serializers.SerializerMethodField()

    class Meta:
        from accounts.models import StudentCustomModule
        model = StudentCustomModule
        fields = [
            'id',
            'student',
            'enrollment',
            'source_module',
            'title',
            'weeks',
            'sort_order',
            'is_done',
            'completed_on',
            'assigned_by',
            'assigned_by_name',
            'notes',
            'topics',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'assigned_by_name']

    def get_assigned_by_name(self, obj):
        if obj.assigned_by:
            return obj.assigned_by.get_full_name() or obj.assigned_by.username
        return 'Trainer'


