import os
import django
from datetime import date, timedelta
from decimal import Decimal

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'LMS.settings')
django.setup()

from django.contrib.auth import get_user_model
from accounts.models import (
    User, UserRole,
    AdminProfile, Trainer, Student,
    Course, CourseDuration, Module, Topic,
    TrainerCourse, TrainerTask,
    Batch, Enrollment, ModuleProgress,
    ClassSession, SessionTopic, Attendance, AttendanceStatus,
    Assignment, AssignmentSubmission,
    Fee, FeeInstallment, Payment, PaymentMethod,
    Company, Interview, MockInterview, MockRound,
    Skill, StudentSkillRating, Placement
)

def run():
    print("--- Starting Full Schema Seeding ---")

    # 1. Admin User
    admin_user, _ = User.objects.get_or_create(
        username='midhun',
        defaults={
            'email': 'acadeno_admin@gmail.com',
            'first_name': 'Midhun',
            'last_name': 'Chandran',
            'role': UserRole.ADMIN,
            'is_staff': True,
            'is_superuser': True,
        }
    )
    admin_user.email = 'acadeno_admin@gmail.com'
    admin_user.set_password('acadeno2027')
    admin_user.save()

    admin_profile, _ = AdminProfile.objects.get_or_create(
        user=admin_user,
        defaults={
            'name': 'Midhun Chandran',
            'designation': 'Institute Head & Academic Director',
            'phone': '+91 9876543210',
            'photo_url': '',
        }
    )
    print("✓ Admin created: midhun / acadeno_admin@gmail.com (pwd: acadeno2027)")

    # 2. Skills
    skills_list = [
        'Communication', 'Teamwork', 'Problem solving',
        'Time management', 'Adaptability', 'Presentation'
    ]
    skill_objs = {}
    for s_name in skills_list:
        sk, _ = Skill.objects.get_or_create(name=s_name)
        skill_objs[s_name] = sk
    print(f"✓ {len(skill_objs)} Skills created")

    # 3. Companies
    companies_data = [
        ('Infosys', 'https://infosys.com', 'Trivandrum', 'hr@infosys.com'),
        ('TCS', 'https://tcs.com', 'Kochi', 'careers@tcs.com'),
        ('Wipro', 'https://wipro.com', 'Bangalore', 'talent@wipro.com'),
        ('UST Global', 'https://ust.com', 'Trivandrum', 'hr@ust.com'),
        ('Zoho', 'https://zoho.com', 'Chennai', 'recruit@zohocorp.com'),
    ]
    company_objs = []
    for c_name, web, loc, hr in companies_data:
        co, _ = Company.objects.get_or_create(
            name=c_name,
            defaults={'website': web, 'location': loc, 'hr_contact': hr}
        )
        company_objs.append(co)
    print(f"✓ {len(company_objs)} Companies created")

    # 4. Courses, Durations, Modules & Topics
    courses_info = [
        ('Python Full Stack', 'Development', 'Comprehensive Python, Django, DRF, React, PostgreSQL stack.'),
        ('MERN Stack', 'Development', 'MongoDB, Express.js, React.js, Node.js development.'),
        ('React JS', 'Development', 'Frontend development with modern React, Redux, Tailwind & Vite.'),
        ('Data Analytics', 'Technology', 'Python for data, Pandas, NumPy, PowerBI, SQL, Tableau.'),
        ('Cyber Security', 'Technology', 'Network security, ethical hacking, SOC operations, penetration testing.'),
        ('Flutter Development', 'Development', 'Cross-platform mobile apps for Android & iOS with Dart.'),
        ('AI & Machine Learning', 'Technology', 'Deep learning, neural networks, PyTorch, LangChain, LLMs.'),
    ]
    course_objs = {}
    for c_name, cat, desc in courses_info:
        crs, _ = Course.objects.get_or_create(
            name=c_name,
            defaults={'category': cat, 'description': desc, 'is_active': True}
        )
        course_objs[c_name] = crs

        # 6-month and 3-month durations
        for m in [6, 3]:
            fee = Decimal('45000.00') if m == 6 else Decimal('30000.00')
            cd, _ = CourseDuration.objects.get_or_create(
                course=crs,
                months=m,
                defaults={'fee_amount': fee, 'syllabus_doc_url': f'https://example.com/syllabus/{c_name}-{m}m.pdf'}
            )

            # Add syllabus modules & topics
            syllabus_catalogue = {
                'Python Full Stack': [
                    ('Python Core Foundations', 4, ['Variables & Types', 'Conditionals & Loops', 'Functions & Scopes', 'OOP Basics']),
                    ('Advanced Python & OOP', 4, ['Decorators & Generators', 'Exception Handling', 'File I/O', 'Testing with pytest']),
                    ('Django Web Framework', 6, ['Django Architecture', 'Models & ORM', 'Views & Templates', 'Authentication']),
                    ('Django REST Framework', 4, ['Serializers & APIViews', 'ViewSets & Routers', 'JWT Auth', 'Swagger Documentation']),
                    ('React Frontend Integration', 4, ['React Components', 'Hooks & State', 'Axios Integration', 'React Router']),
                    ('Full Stack Capstone Project', 2, ['Requirements & Architecture', 'Sprint Development', 'Dockerization', 'Deployment']),
                ],
                'MERN Stack': [
                    ('Modern JavaScript & Web Foundations', 3, ['HTML5 & Semantic Markup', 'Modern CSS & Flexbox', 'ES6+ Syntax', 'Async/Await & Fetch']),
                    ('Node.js & Express Backend', 4, ['Node Runtime & Modules', 'Express Router & Middleware', 'RESTful Endpoints', 'Error Handling']),
                    ('MongoDB & Mongoose Architecture', 3, ['NoSQL Fundamentals', 'Mongoose Schemas & Models', 'CRUD & Aggregations', 'Indexes']),
                    ('React.js & State Management', 5, ['Component Hierarchy', 'Hooks & Context', 'Redux Toolkit', 'Tailwind Styling']),
                    ('Full Stack Authentication & Security', 3, ['Bcrypt Password Hashing', 'JWT Access & Refresh Tokens', 'Role-Based Access', 'CORS']),
                    ('MERN Capstone & Deployment', 4, ['Architecture & Sprint Planning', 'Payment Gateway Integration', 'CI/CD Pipeline', 'Vercel & Render Deployment']),
                ],
                'React JS': [
                    ('Modern JavaScript Essentials', 3, ['ES6+ Syntax', 'Destructuring & Spread', 'Promises & Async JS', 'Module Bundling']),
                    ('React Core & Hooks Mastery', 4, ['JSX & Component Props', 'useState & useEffect', 'useRef & useMemo', 'Custom Hooks']),
                    ('Global State Management', 4, ['Context API', 'Redux Toolkit Store', 'RTK Query & Zustand', 'State Normalization']),
                    ('Client Routing & API Integration', 3, ['React Router v6', 'Dynamic Routes & Guards', 'Axios Interceptors', 'Data Fetching']),
                    ('Performance, Testing & Next.js', 4, ['Code Splitting & Lazy Loading', 'Unit Testing with Vitest', 'Next.js App Router', 'Vercel Deployment']),
                ],
                'Data Analytics': [
                    ('Excel & Statistical Foundations', 3, ['Formulas & Pivot Tables', 'Descriptive Statistics', 'Probability & Distributions', 'Hypothesis Testing']),
                    ('SQL for Data Analytics', 4, ['SELECT & Aggregations', 'JOINS & Subqueries', 'Window Functions', 'Query Optimization']),
                    ('Python for Data Science', 5, ['NumPy Arrays', 'Pandas DataFrames', 'Data Cleaning & Wrangling', 'Matplotlib & Seaborn']),
                    ('Business Intelligence with Power BI', 4, ['Power Query ETL', 'Data Modeling & Relationships', 'DAX Measures', 'Interactive Dashboards']),
                    ('Exploratory Data Analysis (EDA) Capstone', 4, ['Dataset Procurement', 'Exploratory Analysis', 'Insight Synthesis', 'Executive Presentation']),
                ],
                'Cyber Security': [
                    ('Linux & Networking Foundations', 4, ['Linux Command Line', 'TCP/IP & OSI Model', 'DNS, DHCP, & Subnetting', 'Wireshark Packet Analysis']),
                    ('Information Security Principles', 3, ['CIA Triad & Defense-in-Depth', 'Symmetric & Asymmetric Crypto', 'PKI & Certificates', 'Identity Management']),
                    ('Vulnerability Assessment & Pen Testing', 5, ['Reconnaissance & OSINT', 'Nmap & Vulnerability Scanners', 'Metasploit Framework', 'Exploitation Techniques']),
                    ('Web Application Security', 4, ['OWASP Top 10', 'SQL Injection & XSS', 'CSRF & Broken Auth', 'Burp Suite Pro Techniques']),
                    ('SOC Operations & Incident Response', 4, ['SIEM & Log Analysis', 'Incident Handling Steps', 'Malware Analysis Basics', 'Compliance & Reporting']),
                ],
                'Flutter Development': [
                    ('Dart Language Mastery', 3, ['Dart Syntax & Null Safety', 'OOP in Dart', 'Collections & Streams', 'Async Programming']),
                    ('Flutter UI & Layout Architecture', 4, ['Stateless & Stateful Widgets', 'Layout Widgets (Row, Col, Stack)', 'Material Design 3', 'Custom Painters']),
                    ('State Management Strategies', 4, ['InheritedWidget', 'Provider Pattern', 'Bloc / Cubit Architecture', 'Riverpod Basics']),
                    ('REST APIs, SQLite & Firebase', 4, ['HTTP Client & JSON Parsing', 'Local Storage (Hive/SQLite)', 'Firebase Authentication', 'Cloud Firestore']),
                    ('App Publishing & Capstone Project', 3, ['Push Notifications', 'App Store Guidelines', 'Google Play Console', 'Production Release']),
                ],
                'AI & Machine Learning': [
                    ('Mathematics & Python Foundations', 4, ['Linear Algebra & Matrices', 'Multivariate Calculus', 'NumPy & Vectorization', 'Pandas & Seaborn']),
                    ('Machine Learning Algorithms', 5, ['Linear & Logistic Regression', 'Decision Trees & Random Forests', 'Support Vector Machines', 'Clustering & PCA']),
                    ('Deep Learning & Neural Networks', 4, ['Perceptrons & Backpropagation', 'PyTorch Framework', 'Convolutional Networks (CNN)', 'Transfer Learning']),
                    ('Natural Language Processing (NLP)', 4, ['Text Preprocessing', 'TF-IDF & Word2Vec', 'Recurrent Networks (LSTM)', 'HuggingFace Transformers']),
                    ('Generative AI & LLM Applications', 4, ['Transformer Architecture & Attention', 'Prompt Engineering', 'LangChain & RAG Pipelines', 'Vector Databases (Chroma/Pinecone)']),
                ],
            }

            if c_name in syllabus_catalogue and m == 6:
                modules_spec = syllabus_catalogue[c_name]
                for idx, (m_title, weeks, topics) in enumerate(modules_spec, start=1):
                    mod, _ = Module.objects.get_or_create(
                        course_duration=cd,
                        title=m_title,
                        defaults={'weeks': weeks, 'sort_order': idx, 'is_done': idx <= 2}
                    )
                    for t_idx, t_name in enumerate(topics, start=1):
                        Topic.objects.get_or_create(
                            module=mod,
                            title=t_name,
                            defaults={'sort_order': t_idx}
                        )
    print(f"✓ {len(course_objs)} Courses & durations initialized")

    # 5. Trainers
    trainers_data = [
        ('arathy', 'arathy@acadeno.example', 'Arathy', 'Python Full Stack', 4.0, 'Senior Python Trainer'),
        ('misna', 'misna@acadeno.example', 'Misna', 'MERN Stack', 3.0, 'Senior MERN Specialist'),
        ('abhinand', 'abhinand@acadeno.example', 'Abhinand', 'Cyber Security', 5.0, 'Lead Security Consultant'),
    ]
    trainer_objs = {}
    for uname, email, fname, course_name, exp, desig in trainers_data:
        u, _ = User.objects.get_or_create(
            username=uname,
            defaults={
                'email': email,
                'first_name': fname,
                'last_name': '',
                'role': UserRole.TRAINER,
                'is_staff': False,
            }
        )
        u.set_password('trainer123')
        u.save()

        crs = course_objs.get(course_name)
        tr, _ = Trainer.objects.get_or_create(
            user=u,
            defaults={
                'name': fname,
                'designation': desig,
                'company_email': email,
                'phone': '+91 9847000000',
                'experience_years': Decimal(str(exp)),
                'joined_on': date(2023, 1, 15),
                'pin': '1234',
                'course': crs,
            }
        )
        tr.course = crs
        tr.save()
        trainer_objs[uname] = tr

        if crs:
            TrainerCourse.objects.get_or_create(trainer=tr, course=crs)

    arathy = trainer_objs['arathy']
    print("✓ Trainers created: Arathy, Misna, Abhinand")

    # 6. Tasks for Arathy
    TrainerTask.objects.get_or_create(
        trainer=arathy,
        title='Review Python Project Phase 1',
        defaults={
            'description': 'Review GitHub submissions and coding standards for Batch PFS-B1.',
            'deadline': date.today() + timedelta(days=7),
            'status': 'pending',
            'assigned_by': admin_user,
            'created_on': date.today(),
        }
    )
    TrainerTask.objects.get_or_create(
        trainer=arathy,
        title='Conduct Mock Interviews for Phase 1',
        defaults={
            'description': 'Schedule 30-min technical interviews for top 5 students.',
            'deadline': date.today() + timedelta(days=14),
            'status': 'pending',
            'assigned_by': admin_user,
            'created_on': date.today(),
        }
    )
    print("✓ Tasks assigned to Arathy")

    # 7. Batches
    batch_pfs, _ = Batch.objects.get_or_create(
        name='PFS-2026-B1',
        defaults={
            'course': course_objs['Python Full Stack'],
            'trainer': arathy,
            'start_date': date(2026, 1, 10),
            'end_date': date(2026, 7, 10),
            'timing': '10:00 AM - 1:00 PM',
        }
    )
    batch_react, _ = Batch.objects.get_or_create(
        name='REACT-2026-B1',
        defaults={
            'course': course_objs['React JS'],
            'trainer': arathy,
            'start_date': date(2026, 2, 1),
            'end_date': date(2026, 5, 1),
            'timing': '2:00 PM - 5:00 PM',
        }
    )
    batch_mern, _ = Batch.objects.get_or_create(
        name='MERN-2026-B1',
        defaults={
            'course': course_objs['MERN Stack'],
            'trainer': trainer_objs['misna'],
            'start_date': date(2026, 1, 15),
            'end_date': date(2026, 7, 15),
            'timing': '10:00 AM - 1:00 PM',
        }
    )
    batch_da, _ = Batch.objects.get_or_create(
        name='DA-2026-B1',
        defaults={
            'course': course_objs['Data Analytics'],
            'trainer': arathy,
            'start_date': date(2026, 1, 15),
            'end_date': date(2026, 7, 15),
            'timing': '2:00 PM - 5:00 PM',
        }
    )
    batch_cs, _ = Batch.objects.get_or_create(
        name='CS-2026-B1',
        defaults={
            'course': course_objs['Cyber Security'],
            'trainer': trainer_objs['abhinand'],
            'start_date': date(2026, 1, 15),
            'end_date': date(2026, 7, 15),
            'timing': '10:00 AM - 1:00 PM',
        }
    )
    print("✓ Batches created: PFS-2026-B1, REACT-2026-B1, MERN-2026-B1, DA-2026-B1, CS-2026-B1")

    # 8. Arathy's 11 Students
    students_data = [
        ('Aswin', 'React JS', batch_react, 'React JS'),
        ('Alna', 'React JS', batch_react, 'React JS'),
        ('Pavana', 'Python Full Stack', batch_pfs, 'Python Full Stack with Django'),
        ('Flint', 'Python Full Stack', batch_pfs, 'Python Full Stack with AI'),
        ('Haneen', 'Python Full Stack', batch_pfs, 'Python Full Stack Developer'),
        ('Shamil', 'Python Full Stack', batch_pfs, 'Python Full Stack with React'),
        ('Niranjana', 'Python Full Stack', batch_pfs, 'Python Full Stack Developer'),
        ('Rehda', 'MERN Stack', batch_mern, 'MERN Stack Developer'),
        ('Uvaiz', 'Data Analytics', batch_da, 'Data Analytics with AI'),
        ('Shika', 'MERN Stack', batch_mern, 'MERN Stack with Next.js'),
        ('Prathith', 'Cyber Security', batch_cs, 'Cyber Security & Ethical Hacking'),
    ]

    pfs_duration = CourseDuration.objects.filter(course=course_objs['Python Full Stack'], months=6).first()
    pfs_modules = list(pfs_duration.modules.all()) if pfs_duration else []

    enrollment_objs = []
    for s_name, c_name, b_obj, track in students_data:
        uname = s_name.lower().replace(' ', '.')
        email = f"{uname}@student.acadeno"
        su, _ = User.objects.get_or_create(
            username=uname,
            defaults={
                'email': email,
                'first_name': s_name,
                'last_name': '',
                'role': UserRole.STUDENT,
                'is_staff': False,
            }
        )
        su.set_password('student123')
        su.save()

        crs = course_objs[c_name]
        dur = CourseDuration.objects.filter(course=crs, months=6).first() or CourseDuration.objects.filter(course=crs).first()

        stud, _ = Student.objects.get_or_create(
            user=su,
            defaults={
                'name': s_name,
                'email': email,
                'phone': '+91 9988776655',
                'joined_on': date(2026, 1, 15),
                'course': crs,
                'track': track,
            }
        )
        stud.course = crs
        stud.track = track
        stud.save()

        enr, _ = Enrollment.objects.get_or_create(
            student=stud,
            course=crs,
            defaults={
                'course_duration': dur,
                'batch': b_obj,
                'track': track,
                'enrolled_on': date(2026, 1, 15),
                'status': 'active',
                'progress_percent': Decimal('33.33'),
            }
        )
        enrollment_objs.append(enr)

        # Module Progress
        for mod in pfs_modules[:3]:
            ModuleProgress.objects.get_or_create(
                enrollment=enr,
                module=mod,
                defaults={'is_done': mod.is_done, 'completed_on': date.today() if mod.is_done else None}
            )

        # Fees
        fee, _ = Fee.objects.get_or_create(
            enrollment=enr,
            defaults={
                'total_fee': Decimal('45000.00'),
                'discount': Decimal('5000.00'),
            }
        )
        FeeInstallment.objects.get_or_create(
            fee=fee,
            due_date=date(2026, 2, 1),
            defaults={'amount': Decimal('20000.00'), 'status': 'paid'}
        )
        FeeInstallment.objects.get_or_create(
            fee=fee,
            due_date=date(2026, 4, 1),
            defaults={'amount': Decimal('20000.00'), 'status': 'upcoming'}
        )
        Payment.objects.get_or_create(
            receipt_no=f"REC-2026-{stud.id:04d}",
            defaults={
                'fee': fee,
                'amount': Decimal('20000.00'),
                'paid_on': date(2026, 2, 1),
                'method': PaymentMethod.UPI,
                'note': f"UPI Ref #{100000 + stud.id}",
            }
        )

        # Mock Interview
        MockInterview.objects.get_or_create(
            student=stud,
            interview_date=date(2026, 2, 10),
            defaults={
                'round': MockRound.TECHNICAL,
                'interviewer': 'Arathy',
                'score': Decimal('8.5'),
                'feedback': 'Strong grasp of Python and OOP principles.',
            }
        )

        # Soft Skill Ratings
        for sk_name, sk_obj in skill_objs.items():
            StudentSkillRating.objects.get_or_create(
                student=stud,
                skill=sk_obj,
                defaults={'rating': 4}
            )

    print(f"✓ All {len(students_data)} Students created & enrolled with Fees, Mocks & Ratings")

    # 9. Attendance records (Last 10 Days)
    today = date.today()
    for day_offset in range(10, 0, -1):
        att_date = today - timedelta(days=day_offset)
        # Skip Sundays
        if att_date.weekday() == 6:
            continue
        for enr in enrollment_objs:
            # 85% Present, 15% Late
            status_val = AttendanceStatus.PRESENT if (enr.student.id + day_offset) % 7 != 0 else AttendanceStatus.LATE
            Attendance.objects.get_or_create(
                enrollment=enr,
                attendance_date=att_date,
                defaults={
                    'student': enr.student,
                    'status': status_val,
                    'marked_by': arathy,
                    'note': 'Regular class session',
                }
            )

    print("✓ 10-day attendance sessions generated")
    print("=== Full Schema Seeding Completed Successfully! ===")

if __name__ == '__main__':
    run()
