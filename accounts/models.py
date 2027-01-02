from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


# ==============================================================================
# ENUMS
# ==============================================================================

class UserRole(models.TextChoices):
    ADMIN = 'admin', 'Admin'
    TRAINER = 'trainer', 'Trainer'
    STUDENT = 'student', 'Student'


class AttendanceStatus(models.TextChoices):
    PRESENT = 'present', 'Present'
    LATE = 'late', 'Late'
    HALFDAY = 'halfday', 'Half Day'
    LEAVE = 'leave', 'Leave'
    ABSENT = 'absent', 'Absent'


class StudentStatus(models.TextChoices):
    ACTIVE = 'active', 'Active'
    PENDING_VERIFICATION = 'pending_verification', 'Pending Verification'
    COMPLETED = 'completed', 'Completed'
    DROPPED = 'dropped', 'Dropped'
    BLACKLISTED = 'blacklisted', 'Blacklisted'


class PlacementStatus(models.TextChoices):
    IN_TRAINING = 'in_training', 'In Training'
    PLACEMENT_READY = 'placement_ready', 'Placement Ready'
    INTERVIEWING = 'interviewing', 'Interviewing'
    OFFER_RECEIVED = 'offer_received', 'Offer Received'
    PLACED = 'placed', 'Placed'


class CourseType(models.TextChoices):
    ONLINE = 'online', 'Online'
    OFFLINE = 'offline', 'Offline'


class InterviewStatus(models.TextChoices):
    SCHEDULED = 'scheduled', 'Scheduled'
    ATTENDED = 'attended', 'Attended'
    SELECTED = 'selected', 'Selected'
    REJECTED = 'rejected', 'Rejected'
    NO_SHOW = 'no_show', 'No Show'


class OfferStatus(models.TextChoices):
    OFFERED = 'offered', 'Offered'
    JOINED = 'joined', 'Joined'
    DECLINED = 'declined', 'Declined'


class PaymentMethod(models.TextChoices):
    CASH = 'cash', 'Cash'
    UPI = 'upi', 'UPI'
    CARD = 'card', 'Card'
    BANK_TRANSFER = 'bank_transfer', 'Bank Transfer'
    CHEQUE = 'cheque', 'Cheque'


class TaskStatus(models.TextChoices):
    PENDING = 'pending', 'Pending'
    IN_PROGRESS = 'in_progress', 'In Progress'
    COMPLETED = 'completed', 'Completed'


class MockRound(models.TextChoices):
    TECHNICAL = 'technical', 'Technical'
    HR = 'hr', 'HR'
    COMMUNICATION = 'communication', 'Communication'
    FULL_MOCK = 'full_mock', 'Full Mock'


class InstallmentStatus(models.TextChoices):
    UPCOMING = 'upcoming', 'Upcoming'
    DUE = 'due', 'Due'
    PAID = 'paid', 'Paid'
    OVERDUE = 'overdue', 'Overdue'


class LeaveType(models.TextChoices):
    CASUAL = 'casual', 'Casual'
    SICK = 'sick', 'Sick'
    EMERGENCY = 'emergency', 'Emergency'
    OTHER = 'other', 'Other'


class LeaveStatus(models.TextChoices):
    PENDING = 'pending', 'Pending'
    APPROVED = 'approved', 'Approved'
    REJECTED = 'rejected', 'Rejected'
    CANCELLED = 'cancelled', 'Cancelled'


class ComplaintCategory(models.TextChoices):
    STUDENT_ISSUE = 'student_issue', 'Student Issue'
    INFRASTRUCTURE = 'infrastructure', 'Infrastructure'
    SCHEDULE = 'schedule', 'Schedule'
    ADMIN_SUPPORT = 'admin_support', 'Admin Support'
    OTHER = 'other', 'Other'


class ComplaintStatus(models.TextChoices):
    OPEN = 'open', 'Open'
    IN_REVIEW = 'in_review', 'In Review'
    RESOLVED = 'resolved', 'Resolved'
    REJECTED = 'rejected', 'Rejected'


class SubmissionStatus(models.TextChoices):
    SUBMITTED = 'submitted', 'Submitted'
    LATE = 'late', 'Late'
    REVIEWED = 'reviewed', 'Reviewed'
    MISSING = 'missing', 'Missing'


# ==============================================================================
# AUTH & CORE USERS
# ==============================================================================

class User(AbstractUser):
    # Compatibility Role
    class Role:
        ADMIN = 'admin'
        TRAINER = 'trainer'
        STUDENT = 'student'
        MENTOR = 'trainer'
        INTERN = 'student'

    email = models.EmailField(unique=True, help_text="Login email")
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.STUDENT,
        help_text="User role: admin, trainer, or student",
    )
    created_by = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_logins',
        help_text="Admin user who created this login",
    )
    must_change_password = models.BooleanField(
        default=True,
        help_text="Prompt user to change password on first login",
    )
    last_login_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'users'

    def save(self, *args, **kwargs):
        if self.is_staff or self.is_superuser:
            self.role = UserRole.ADMIN
        elif self.role == UserRole.ADMIN:
            self.is_staff = True
        super().save(*args, **kwargs)

    @property
    def is_admin_role(self):
        return self.role == UserRole.ADMIN or self.is_staff or self.is_superuser

    @property
    def is_trainer_role(self):
        return self.role == UserRole.TRAINER

    @property
    def is_student_role(self):
        return self.role == UserRole.STUDENT

    @property
    def is_mentor_role(self):
        return self.is_trainer_role

    @property
    def is_intern_role(self):
        return self.is_student_role

    @property
    def mentor_profile(self):
        return getattr(self, 'trainer_profile', None)

    @property
    def intern_profile(self):
        return getattr(self, 'student_profile', None)

    @property
    def assigned_interns(self):
        if hasattr(self, 'trainer_profile'):
            return Student.objects.filter(
                models.Q(enrollments__batch__trainer=self.trainer_profile) |
                models.Q(course=self.trainer_profile.course)
            ).distinct()
        return Student.objects.none()

    def __str__(self):
        full_name = self.get_full_name()
        display = full_name if full_name else self.username
        return f"{display} ({self.get_role_display()})"


# ==============================================================================
# DEPARTMENTS (Optional Academic Organization)
# ==============================================================================

class Department(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, blank=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'departments'
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.code})" if self.code else self.name


# ==============================================================================
# COURSE SIDE (Courses, Durations, Modules, Topics)
# ==============================================================================

class Course(models.Model):
    name = models.CharField(max_length=100, unique=True)
    category = models.CharField(
        max_length=50,
        blank=True,
        help_text="Development / Technology / Business",
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='courses',
    )
    image_url = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'courses'
        ordering = ['name']

    @property
    def interns(self):
        return self.primary_students

    @property
    def syllabus_modules(self):
        return Module.objects.filter(course_duration__course=self)

    def __str__(self):
        return self.name


class CourseDuration(models.Model):
    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name='durations',
    )
    months = models.IntegerField(help_text="3, 4 or 6 month version of the course")
    fee_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Default fee for this duration",
    )
    syllabus_doc_url = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = 'course_durations'
        constraints = [
            models.UniqueConstraint(fields=['course', 'months'], name='unique_course_duration')
        ]
        ordering = ['course', 'months']

    def __str__(self):
        return f"{self.course.name} ({self.months} Months)"


class Module(models.Model):
    course_duration = models.ForeignKey(
        CourseDuration,
        on_delete=models.CASCADE,
        related_name='modules',
    )
    title = models.CharField(max_length=150)
    weeks = models.IntegerField(null=True, blank=True)
    sort_order = models.IntegerField(default=0)
    is_done = models.BooleanField(default=False)
    pdf_file = models.FileField(upload_to='syllabus_pdfs/', null=True, blank=True)

    class Meta:
        db_table = 'modules'
        ordering = ['course_duration', 'sort_order', 'id']

    @property
    def domain(self):
        return self.course_duration.course if self.course_duration else None

    @property
    def domain_id(self):
        return self.course_duration.course_id if self.course_duration else None

    @property
    def order(self):
        return self.sort_order

    @order.setter
    def order(self, val):
        self.sort_order = val

    @property
    def duration_months(self):
        return self.course_duration.months if self.course_duration else 6

    @property
    def doc_url(self):
        return self.course_duration.syllabus_doc_url if self.course_duration else ''

    @property
    def topic_list(self):
        return [t.title for t in self.topics.all().order_by('sort_order', 'id')]

    def __str__(self):
        return f"{self.course_duration} - {self.title}"


class Topic(models.Model):
    module = models.ForeignKey(
        Module,
        on_delete=models.CASCADE,
        related_name='topics',
    )
    title = models.CharField(max_length=150)
    sort_order = models.IntegerField(default=0)

    class Meta:
        db_table = 'topics'
        ordering = ['module', 'sort_order', 'id']

    def __str__(self):
        return f"{self.module.title} -> {self.title}"


# ==============================================================================
# PEOPLE PROFILES (Admins, Trainers, Students)
# ==============================================================================

class AdminProfile(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='admin_profile',
    )
    name = models.CharField(max_length=100)
    designation = models.CharField(
        max_length=100,
        blank=True,
        help_text="e.g. Institute Manager, Academic Head",
    )
    phone = models.CharField(max_length=20, blank=True)
    photo_url = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = 'admins'

    def __str__(self):
        return f"Admin: {self.name}"


Admin = AdminProfile  # Alias matching dbdiagram schema name


class Trainer(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='trainer_profile',
    )
    name = models.CharField(max_length=100)
    designation = models.CharField(max_length=100, blank=True)
    company_email = models.CharField(max_length=120, null=True, blank=True, help_text="Synchronized with user.email (single source of truth)")
    phone = models.CharField(max_length=20, blank=True)
    experience_years = models.DecimalField(
        max_digits=4,
        decimal_places=1,
        null=True,
        blank=True,
    )
    joined_on = models.DateField(null=True, blank=True)
    photo_url = models.CharField(max_length=255, blank=True)
    pin = models.CharField(max_length=6, default='1234', blank=True, help_text="4-6 digit login PIN")

    # Convenience direct links
    department = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='trainers',
    )
    course = models.ForeignKey(
        Course,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='primary_trainers',
    )

    class Meta:
        db_table = 'trainers'

    @property
    def experience(self):
        if self.experience_years is None:
            return None
        val = float(self.experience_years)
        return int(val) if val.is_integer() else round(val, 1)

    @experience.setter
    def experience(self, val):
        self.experience_years = val

    @property
    def joined(self):
        return self.joined_on

    @joined.setter
    def joined(self, val):
        self.joined_on = val

    @property
    def domain(self):
        return self.course

    @domain.setter
    def domain(self, val):
        self.course = val

    @property
    def email(self):
        return self.user.email if self.user else (self.company_email or '')

    @email.setter
    def email(self, val):
        if self.user:
            self.user.email = val
            self.user.save(update_fields=['email'])
        self.company_email = val

    def save(self, *args, **kwargs):
        if self.user and self.user.email:
            self.company_email = self.user.email
        super().save(*args, **kwargs)

    @property
    def photo(self):
        return self.photo_url

    def __str__(self):
        return f"Trainer: {self.name}"


class TrainerCourse(models.Model):
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='trainer_courses',
    )
    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name='course_trainers',
    )

    class Meta:
        db_table = 'trainer_courses'
        constraints = [
            models.UniqueConstraint(fields=['trainer', 'course'], name='unique_trainer_course')
        ]

    def __str__(self):
        return f"{self.trainer.name} -> {self.course.name}"


class TrainerTask(models.Model):
    Status = TaskStatus

    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='tasks',
    )
    title = models.CharField(max_length=150)
    topic = models.CharField(max_length=200, blank=True, default='', help_text="Syllabus topic covered")
    student = models.ForeignKey(
        'Student',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='trainer_tasks',
        help_text="Assigned student (or null for all students / batch)",
    )
    student_topics = models.JSONField(
        default=list,
        blank=True,
        help_text="Checklist of {id, student_id, student_name, student_reg_no, topic, completed} items for a single day task",
    )
    description = models.TextField(blank=True)
    deadline = models.DateField(null=True, blank=True, db_index=True)
    status = models.CharField(
        max_length=20,
        choices=TaskStatus.choices,
        default=TaskStatus.PENDING,
    )
    assigned_by = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='assigned_tasks',
        help_text="User who created the task: an admin or trainer",
    )
    remarks = models.TextField(blank=True, help_text="Trainer note when updating status")
    created_on = models.DateField(default=timezone.localdate)
    completed_on = models.DateField(null=True, blank=True)

    class Meta:
        db_table = 'trainer_tasks'
        ordering = ['deadline', 'id']

    @property
    def desc(self):
        return self.description

    @desc.setter
    def desc(self, val):
        self.description = val

    @property
    def done_at(self):
        return self.completed_on

    @done_at.setter
    def done_at(self, val):
        self.completed_on = val

    def __str__(self):
        return f"{self.title} ({self.get_status_display()})"


class Student(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='student_profile',
    )
    name = models.CharField(max_length=100)
    email = models.CharField(max_length=120, null=True, blank=True, help_text="Synchronized with user.email (single source of truth)")
    phone = models.CharField(max_length=20, blank=True)
    resume_url = models.CharField(max_length=255, blank=True)
    resume_file = models.FileField(upload_to='resumes/', null=True, blank=True)
    linkedin_url = models.CharField(max_length=255, blank=True)
    github_url = models.CharField(max_length=255, blank=True)
    portfolio_url = models.CharField(max_length=255, blank=True)
    photo_url = models.CharField(max_length=255, blank=True)
    joined_on = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=StudentStatus.choices,
        default=StudentStatus.ACTIVE,
        db_index=True,
    )
    placement_status = models.CharField(
        max_length=30,
        choices=PlacementStatus.choices,
        default=PlacementStatus.IN_TRAINING,
    )

    # Direct trainer & course assignment (independent of syllabus/course)
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='students',
    )
    course = models.ForeignKey(
        Course,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='primary_students',
    )
    course_type = models.CharField(
        max_length=15,
        choices=CourseType.choices,
        default=CourseType.OFFLINE,
    )
    track = models.CharField(max_length=100, blank=True)

    class Meta:
        db_table = 'students'

    @property
    def domain(self):
        return self.course

    @domain.setter
    def domain(self, val):
        self.course = val

    @property
    def photo(self):
        return self.photo_url

    @property
    def resume(self):
        return self.resume_url

    @property
    def linkedin(self):
        return self.linkedin_url

    @property
    def portfolio(self):
        return self.portfolio_url

    def save(self, *args, **kwargs):
        if self.user and self.user.email:
            self.email = self.user.email
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Student: {self.name}"


# ==============================================================================
# BATCH & ENROLLMENT (CORE LEARNING HUB)
# ==============================================================================

class Batch(models.Model):
    name = models.CharField(max_length=100)
    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name='batches',
    )
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='batches',
    )
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    timing = models.CharField(max_length=50, blank=True, help_text="e.g. 10:00 AM - 12:00 PM")

    class Meta:
        db_table = 'batches'
        ordering = ['-start_date', 'name']

    def __str__(self):
        return f"{self.name} ({self.course.name})"


class Enrollment(models.Model):
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='enrollments',
    )
    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name='enrollments',
    )
    course_duration = models.ForeignKey(
        CourseDuration,
        on_delete=models.CASCADE,
        related_name='enrollments',
    )
    batch = models.ForeignKey(
        Batch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='enrollments',
    )
    track = models.CharField(max_length=100, blank=True, help_text="e.g. Data Analytics with AI")
    enrolled_on = models.DateField(default=timezone.localdate)
    status = models.CharField(
        max_length=20,
        choices=StudentStatus.choices,
        default=StudentStatus.ACTIVE,
        db_index=True,
    )
    progress_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        help_text="Cached from module_progress",
    )

    class Meta:
        db_table = 'enrollments'
        constraints = [
            models.UniqueConstraint(fields=['student', 'course'], name='unique_student_course_enrollment')
        ]

    def __str__(self):
        return f"{self.student.name} -> {self.course.name}"


class ModuleProgress(models.Model):
    enrollment = models.ForeignKey(
        Enrollment,
        on_delete=models.CASCADE,
        related_name='module_progress',
    )
    module = models.ForeignKey(
        Module,
        on_delete=models.CASCADE,
        related_name='enrollment_progress',
    )
    is_done = models.BooleanField(default=False)
    completed_on = models.DateField(null=True, blank=True)

    class Meta:
        db_table = 'module_progress'
        constraints = [
            models.UniqueConstraint(fields=['enrollment', 'module'], name='unique_enrollment_module_progress')
        ]

    def __str__(self):
        return f"{self.enrollment.student.name} - {self.module.title}: {'Done' if self.is_done else 'Pending'}"


class StudentCustomModule(models.Model):
    """
    Per-student customized syllabus module created, customized, or reordered
    by the Trainer. Enables drag-and-drop syllabus composition across 6-month
    or 3-month durations with custom week allocations.
    """
    student = models.ForeignKey(
        'Student',
        on_delete=models.CASCADE,
        related_name='custom_modules',
    )
    enrollment = models.ForeignKey(
        'Enrollment',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='custom_modules',
    )
    source_module = models.ForeignKey(
        'Module',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_custom_modules',
        help_text="Original template module if imported or dragged from course syllabus",
    )
    title = models.CharField(max_length=200)
    weeks = models.IntegerField(default=4, help_text="Duration in weeks for this student")
    sort_order = models.IntegerField(default=0, help_text="Position order in student 3-month or 6-month plan")
    is_done = models.BooleanField(default=False)
    completed_on = models.DateField(null=True, blank=True)
    assigned_by = models.ForeignKey(
        'User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='trainer_created_modules',
        help_text="Trainer who created or assigned this module",
    )
    notes = models.TextField(blank=True, help_text="Trainer remarks or specific requirements")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'student_custom_modules'
        ordering = ['student', 'sort_order', 'id']

    @property
    def topic_list(self):
        return [t.title for t in self.topics.all().order_by('sort_order', 'id')]

    def __str__(self):
        return f"{self.student.name} - {self.title} (Week {self.weeks})"


class StudentCustomTopic(models.Model):
    module = models.ForeignKey(
        StudentCustomModule,
        on_delete=models.CASCADE,
        related_name='topics',
    )
    title = models.CharField(max_length=200)
    sort_order = models.IntegerField(default=0)
    is_completed = models.BooleanField(default=False)

    class Meta:
        db_table = 'student_custom_topics'
        ordering = ['module', 'sort_order', 'id']

    def __str__(self):
        return f"{self.module.title} -> {self.title}"



# ==============================================================================
# CLASS SESSIONS & TOPICS
# ==============================================================================

class ClassSession(models.Model):
    batch = models.ForeignKey(
        Batch,
        on_delete=models.CASCADE,
        related_name='sessions',
    )
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='sessions',
    )
    session_date = models.DateField()
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    summary = models.TextField(blank=True, help_text="What was taught today")
    homework = models.TextField(blank=True)

    class Meta:
        db_table = 'class_sessions'
        constraints = [
            models.UniqueConstraint(fields=['batch', 'session_date'], name='unique_batch_session_date')
        ]
        ordering = ['-session_date', '-start_time']

    def __str__(self):
        return f"{self.batch.name} on {self.session_date}"


class SessionTopic(models.Model):
    session = models.ForeignKey(
        ClassSession,
        on_delete=models.CASCADE,
        related_name='session_topics',
    )
    topic = models.ForeignKey(
        Topic,
        on_delete=models.CASCADE,
        related_name='topic_sessions',
    )
    is_completed = models.BooleanField(default=True)

    class Meta:
        db_table = 'session_topics'
        constraints = [
            models.UniqueConstraint(fields=['session', 'topic'], name='unique_session_topic')
        ]

    def __str__(self):
        return f"{self.session} -> {self.topic.title}"


# ==============================================================================
# ATTENDANCE
# ==============================================================================

class Attendance(models.Model):
    Status = AttendanceStatus

    enrollment = models.ForeignKey(
        Enrollment,
        on_delete=models.CASCADE,
        related_name='attendances',
        null=True,
        blank=True,
    )
    # Direct link compatibility
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='direct_attendances',
    )
    session = models.ForeignKey(
        ClassSession,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='attendances',
        help_text="Class session this was marked in",
    )
    attendance_date = models.DateField(default=timezone.localdate, db_index=True)
    status = models.CharField(
        max_length=20,
        choices=AttendanceStatus.choices,
        default=AttendanceStatus.PRESENT,
    )
    marked_by = models.ForeignKey(
        Trainer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='marked_attendances',
        help_text="Trainer who marked it",
    )
    marked_at = models.DateTimeField(auto_now=True, null=True, blank=True)
    note = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = 'attendance'
        ordering = ['-attendance_date', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'attendance_date'],
                condition=models.Q(student__isnull=False),
                name='unique_student_attendance_date',
            )
        ]

    @property
    def date(self):
        return self.attendance_date

    @date.setter
    def date(self, val):
        self.attendance_date = val

    @property
    def intern(self):
        if self.enrollment:
            return self.enrollment.student
        return self.student

    @intern.setter
    def intern(self, val):
        self.student = val

    @property
    def domain(self):
        if self.enrollment:
            return self.enrollment.course
        if self.student:
            return self.student.course
        return None

    def __str__(self):
        s_name = self.intern.name if self.intern else "Student"
        return f"{s_name} - {self.attendance_date}: {self.get_status_display()}"


# ==============================================================================
# STUDENT ASSIGNMENTS & SUBMISSIONS
# ==============================================================================

class Assignment(models.Model):
    batch = models.ForeignKey(
        Batch,
        on_delete=models.CASCADE,
        related_name='assignments',
    )
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='assignments',
    )
    module = models.ForeignKey(
        Module,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assignments',
    )
    title = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    attachment_url = models.CharField(max_length=255, blank=True)
    assigned_on = models.DateField(default=timezone.localdate)
    due_date = models.DateField(null=True, blank=True)
    max_score = models.IntegerField(default=10)

    class Meta:
        db_table = 'assignments'
        ordering = ['-assigned_on', 'id']

    def __str__(self):
        return f"{self.batch.name} - {self.title}"


class AssignmentSubmission(models.Model):
    assignment = models.ForeignKey(
        Assignment,
        on_delete=models.CASCADE,
        related_name='submissions',
    )
    enrollment = models.ForeignKey(
        Enrollment,
        on_delete=models.CASCADE,
        related_name='submissions',
    )
    file_url = models.CharField(max_length=255, blank=True)
    submitted_at = models.DateTimeField(default=timezone.now)
    uploaded_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='uploaded_submissions',
        help_text="User who uploaded: trainer or student",
    )
    status = models.CharField(
        max_length=20,
        choices=SubmissionStatus.choices,
        default=SubmissionStatus.SUBMITTED,
    )
    score = models.DecimalField(max_digits=4, decimal_places=1, null=True, blank=True)
    feedback = models.TextField(blank=True)

    class Meta:
        db_table = 'assignment_submissions'
        constraints = [
            models.UniqueConstraint(fields=['assignment', 'enrollment'], name='unique_assignment_enrollment_submission')
        ]

    def __str__(self):
        return f"{self.assignment.title} - {self.enrollment.student.name} ({self.get_status_display()})"


# ==============================================================================
# TRAINER COMPLAINTS & LEAVE
# ==============================================================================

class Complaint(models.Model):
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='complaints',
    )
    student = models.ForeignKey(
        Student,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='complaints_about',
        help_text="Optional: complaint about a student",
    )
    category = models.CharField(
        max_length=30,
        choices=ComplaintCategory.choices,
    )
    subject = models.CharField(max_length=150)
    description = models.TextField()
    attachment_url = models.CharField(max_length=255, blank=True)
    status = models.CharField(
        max_length=20,
        choices=ComplaintStatus.choices,
        default=ComplaintStatus.OPEN,
    )
    admin_response = models.TextField(blank=True)
    resolved_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='resolved_complaints',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'complaints'
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.get_category_display()}] {self.subject} ({self.get_status_display()})"


class LeaveRequest(models.Model):
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name='leave_requests',
    )
    leave_type = models.CharField(
        max_length=20,
        choices=LeaveType.choices,
    )
    from_date = models.DateField()
    to_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=LeaveStatus.choices,
        default=LeaveStatus.PENDING,
    )
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_leaves',
    )
    review_note = models.TextField(blank=True)
    applied_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'leave_requests'
        ordering = ['-applied_at']

    def __str__(self):
        return f"{self.trainer.name} - {self.get_leave_type_display()} ({self.from_date} to {self.to_date})"


# ==============================================================================
# FEES & PAYMENTS
# ==============================================================================

class Fee(models.Model):
    enrollment = models.OneToOneField(
        Enrollment,
        on_delete=models.CASCADE,
        related_name='fee',
    )
    total_fee = models.DecimalField(max_digits=10, decimal_places=2)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    class Meta:
        db_table = 'fees'

    @property
    def net_amount(self):
        return max(0, self.total_fee - self.discount)

    def __str__(self):
        return f"Fee for {self.enrollment.student.name}: ₹{self.net_amount}"


class FeeInstallment(models.Model):
    fee = models.ForeignKey(
        Fee,
        on_delete=models.CASCADE,
        related_name='installments',
    )
    due_date = models.DateField()
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=20,
        choices=InstallmentStatus.choices,
        default=InstallmentStatus.UPCOMING,
        help_text="Derived from payments vs due date",
    )

    class Meta:
        db_table = 'fee_installments'
        ordering = ['due_date', 'id']

    def __str__(self):
        return f"Installment ₹{self.amount} due {self.due_date} ({self.get_status_display()})"


class Payment(models.Model):
    fee = models.ForeignKey(
        Fee,
        on_delete=models.CASCADE,
        related_name='payments',
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    paid_on = models.DateField(default=timezone.localdate)
    method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.UPI,
    )
    note = models.CharField(max_length=255, blank=True, help_text="e.g. UPI reference number")
    receipt_no = models.CharField(max_length=50, unique=True)

    class Meta:
        db_table = 'payments'
        ordering = ['-paid_on', '-id']

    def __str__(self):
        return f"Payment ₹{self.amount} via {self.get_method_display()} on {self.paid_on}"


# ==============================================================================
# PLACEMENT & INTERVIEW READINESS
# ==============================================================================

class Company(models.Model):
    name = models.CharField(max_length=120)
    website = models.CharField(max_length=200, blank=True)
    location = models.CharField(max_length=100, blank=True)
    hr_contact = models.CharField(max_length=120, blank=True)

    class Meta:
        db_table = 'companies'
        ordering = ['name']

    def __str__(self):
        return self.name


class Interview(models.Model):
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='interviews',
    )
    company = models.ForeignKey(
        Company,
        on_delete=models.CASCADE,
        related_name='interviews',
    )
    scheduled_at = models.DateTimeField()
    round_name = models.CharField(max_length=50, help_text="HR / Technical / Final")
    status = models.CharField(
        max_length=20,
        choices=InterviewStatus.choices,
        default=InterviewStatus.SCHEDULED,
    )
    feedback = models.TextField(blank=True)

    class Meta:
        db_table = 'interviews'
        ordering = ['-scheduled_at']

    def __str__(self):
        return f"{self.student.name} @ {self.company.name} ({self.round_name})"


class MockInterview(models.Model):
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='mock_interviews',
    )
    interview_date = models.DateField(default=timezone.localdate)
    round = models.CharField(
        max_length=30,
        choices=MockRound.choices,
        default=MockRound.TECHNICAL,
    )
    interviewer = models.CharField(max_length=100, blank=True)
    score = models.DecimalField(max_digits=3, decimal_places=1, null=True, blank=True, help_text="0 to 10")
    feedback = models.TextField(blank=True)

    class Meta:
        db_table = 'mock_interviews'
        ordering = ['-interview_date', '-id']

    def __str__(self):
        return f"{self.student.name} - {self.get_round_display()}: {self.score}/10"


class Skill(models.Model):
    name = models.CharField(
        max_length=60,
        unique=True,
        help_text="Communication, Teamwork, Problem solving, Time management, Adaptability, Presentation",
    )

    class Meta:
        db_table = 'skills'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentSkillRating(models.Model):
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='skill_ratings',
    )
    skill = models.ForeignKey(
        Skill,
        on_delete=models.CASCADE,
        related_name='student_ratings',
    )
    rating = models.IntegerField(help_text="1 to 5")

    class Meta:
        db_table = 'student_skill_ratings'
        constraints = [
            models.UniqueConstraint(fields=['student', 'skill'], name='unique_student_skill_rating')
        ]

    def __str__(self):
        return f"{self.student.name} - {self.skill.name}: {self.rating}/5"


class Placement(models.Model):
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='placements',
    )
    company = models.ForeignKey(
        Company,
        on_delete=models.CASCADE,
        related_name='placements',
    )
    interview = models.ForeignKey(
        Interview,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='placements',
    )
    job_role = models.CharField(max_length=100)
    package_lpa = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    offer_date = models.DateField(null=True, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=OfferStatus.choices,
        default=OfferStatus.OFFERED,
    )

    class Meta:
        db_table = 'placements'

    def __str__(self):
        return f"{self.student.name} - {self.company.name} ({self.job_role})"


class SpecialDay(models.Model):
    CATEGORY_CHOICES = [
        ('holiday', 'Holiday'),
        ('festival', 'Festival'),
        ('event', 'Special Event'),
        ('exam', 'Exam / Assessment'),
    ]

    date = models.DateField(db_index=True)
    title = models.CharField(max_length=120)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default='holiday')
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_special_days',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'calendar_special_days'
        ordering = ['date', 'id']

    def __str__(self):
        return f"{self.date} - {self.title}"


# ==============================================================================
# BACKWARD COMPATIBILITY ALIASES
# ==============================================================================
MentorProfile = Trainer
InternProfile = Student
Domain = Course
SyllabusModule = Module
StudentModuleProgress = ModuleProgress
FeeStructure = Fee
FeePayment = Payment
SoftSkillRating = StudentSkillRating
