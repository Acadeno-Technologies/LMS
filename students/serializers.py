from rest_framework import serializers
from accounts.models import Student, Attendance, Trainer
from accounts.serializers import StudentSerializer as FullStudentSerializer


class StudentListSerializer(serializers.ModelSerializer):
    """
    High-performance lightweight serializer for the Students roster table.
    Eliminates N+1 database queries, providing instant response times.
    """
    full_name = serializers.SerializerMethodField()
    intern_id = serializers.SerializerMethodField()
    course_name = serializers.CharField(source='course.name', default='', read_only=True)
    domain_name = serializers.CharField(source='course.name', default='', read_only=True)
    batch_name = serializers.SerializerMethodField()
    trainer_id = serializers.SerializerMethodField()
    trainer_name = serializers.SerializerMethodField()
    attendance = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()
    resume = serializers.SerializerMethodField()
    resume_file = serializers.FileField(read_only=True)

    class Meta:
        model = Student
        fields = [
            'id',
            'name',
            'full_name',
            'intern_id',
            'email',
            'phone',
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
            'photo_url',
            'resume_url',
            'resume_file',
            'resume',
            'linkedin_url',
            'github_url',
            'initials',
            'attendance',
        ]

    def get_resume(self, obj):
        if obj.resume_file:
            try:
                return obj.resume_file.url
            except Exception:
                pass
        return obj.resume_url or ''

    def get_full_name(self, obj):
        if obj.user and (obj.user.first_name or obj.user.last_name):
            return f"{obj.user.first_name} {obj.user.last_name}".strip()
        return obj.name or 'Student'

    def get_intern_id(self, obj):
        return getattr(obj, 'reg_no', None) or f"STU-{obj.id:04d}"

    def get_initials(self, obj):
        name = self.get_full_name(obj).strip()
        parts = name.split()
        if not parts:
            return 'ST'
        first = parts[0][0]
        last = parts[-1][0] if len(parts) > 1 else ''
        return (first + last).upper()

    def get_batch_name(self, obj):
        # Use Django prefetch cache without triggering .first() query
        enrollments = list(obj.enrollments.all())
        if enrollments and enrollments[0].batch:
            return enrollments[0].batch.name
        return 'Regular Batch'

    def get_trainer_id(self, obj):
        if obj.trainer_id:
            return obj.trainer_id
        enrollments = list(obj.enrollments.all())
        if enrollments and enrollments[0].batch and enrollments[0].batch.trainer_id:
            return enrollments[0].batch.trainer_id
        if obj.course_id:
            trainer_map = self.context.get('course_trainer_map', {})
            t = trainer_map.get(obj.course_id)
            return t.id if t else None
        return None

    def get_trainer_name(self, obj):
        if obj.trainer:
            return obj.trainer.name
        enrollments = list(obj.enrollments.all())
        if enrollments and enrollments[0].batch and enrollments[0].batch.trainer:
            return enrollments[0].batch.trainer.name
        if obj.course_id:
            trainer_map = self.context.get('course_trainer_map', {})
            t = trainer_map.get(obj.course_id)
            return t.name if t else 'Faculty'
        return 'Faculty'

    def to_representation(self, instance):
        data = super().to_representation(instance)
        email = (data.get('email') or '').strip()
        if email.lower().endswith('@student.acadeno'):
            data['email'] = ''
        return data

    def get_attendance(self, obj):
        att_map = self.context.get('att_map', {})
        stats_map = self.context.get('stats_map', {})

        today_status = att_map.get(obj.id, 'unmarked')
        stats = stats_map.get(obj.id, {'total': 0, 'present': 0, 'pct': 0.0})

        return {
            'today_status': today_status,
            'percentage': stats.get('pct', 0.0),
            'present_count': stats.get('present', 0),
            'total_sessions': stats.get('total', 0),
        }


# Single-student detailed view uses full detailed serializer
StudentDetailSerializer = FullStudentSerializer
