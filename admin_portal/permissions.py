from rest_framework.permissions import BasePermission


class IsInstituteAdmin(BasePermission):
    """
    Allows access only to Institute Administrators (is_staff, is_superuser, or role == 'ADMIN' / 'admin').
    """
    def has_permission(self, request, view):
        user = request.user
        role = getattr(user, 'role', '') or ''
        return bool(
            user
            and user.is_authenticated
            and (user.is_staff or user.is_superuser or role.lower() in ('admin', 'institute_admin'))
        )


class IsTrainerOrAdmin(BasePermission):
    """
    Allows access to Trainers, Mentors, and Institute Admins.
    """
    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.is_staff or user.is_superuser:
            return True
        role = (getattr(user, 'role', '') or '').lower()
        return role in ('admin', 'trainer', 'mentor')


class IsTrainerOnly(BasePermission):
    """
    Allows modification strictly to Trainers/Mentors.
    Admin has read-only access (GET, HEAD, OPTIONS).
    """
    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        # Read-only operations allowed for admin
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        # Write operations (POST, PATCH, PUT, DELETE) restricted to Trainer
        role = (getattr(user, 'role', '') or '').lower()
        return role in ('trainer', 'mentor') or hasattr(user, 'trainer_profile')



