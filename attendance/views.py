from accounts.views import TrainerAttendanceMarkAPIView
from admin_portal.views import (
    AttendanceDetailView as AttendanceDetailProxyView,
    StudentAttendanceCreateOrUpdateView as StudentAttendanceCreateOrUpdateProxyView,
)

__all__ = [
    'TrainerAttendanceMarkAPIView',
    'AttendanceDetailProxyView',
    'StudentAttendanceCreateOrUpdateProxyView',
]
