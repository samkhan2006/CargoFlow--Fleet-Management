from rest_framework import permissions


class UserRoles:
    SUPERADMIN = 'superadmin'
    COMPANY_ADMIN = 'company_admin'
    DISPATCHER = 'dispatcher'
    DRIVER = 'driver'
    ACCOUNTANT = 'accountant'
    MAINTENANCE = 'maintenance'
    VIEWER = 'viewer'

    CHOICES = [
        (SUPERADMIN, 'Superadmin'),
        (COMPANY_ADMIN, 'Company Admin'),
        (DISPATCHER, 'Dispatcher / Manager'),
        (DRIVER, 'Driver'),
        (ACCOUNTANT, 'Accountant / Finance'),
        (MAINTENANCE, 'Maintenance Staff'),
        (VIEWER, 'Auditor / Viewer'),
    ]


def resolve_tenant(request):
    """
    Safely resolves and caches request.tenant even when DRF
    authenticates after Django middleware.
    """
    tenant = getattr(request, 'tenant', None)
    if tenant is not None:
        return tenant

    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return None

    from apps.accounts.models import CompanyMembership, Company

    # Superadmin header override
    if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
        target_company_id = request.headers.get('X-Company-ID')
        if target_company_id:
            tenant = Company.objects.filter(id=target_company_id, is_active=True).first()
        if not tenant:
            tenant = getattr(user, 'company', None) or Company.objects.filter(is_active=True).first()
        request.tenant = tenant
        return tenant

    # Regular user
    membership = CompanyMembership.objects.filter(
        user=user,
        is_active=True,
        company__is_active=True
    ).select_related('company').first()

    if membership:
        tenant = membership.company
        request.user_role = membership.role
    elif getattr(user, 'company', None):
        tenant = user.company
        request.user_role = getattr(user, 'role', UserRoles.VIEWER)

    request.tenant = tenant
    return tenant


def resolve_role(request):
    """Safely resolves request.user_role."""
    role = getattr(request, 'user_role', None)
    if role:
        return role

    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return None

    if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
        request.user_role = UserRoles.SUPERADMIN
        return UserRoles.SUPERADMIN

    resolve_tenant(request)
    return getattr(request, 'user_role', getattr(user, 'role', UserRoles.VIEWER))


class IsSuperAdminUser(permissions.BasePermission):
    """Allows access only to platform superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        return bool(
            user and
            user.is_authenticated and
            (user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN)
        )


class IsTenantMember(permissions.BasePermission):
    """
    Ensures that the user belongs to the active tenant/company.
    Superadmins are exempted and can inspect any tenant.
    """
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        tenant = resolve_tenant(request)
        if tenant is None:
            return False
        # Auditor / Viewer role is strictly read-only on all tenant endpoints
        role = resolve_role(request)
        if role == UserRoles.VIEWER and request.method not in permissions.SAFE_METHODS:
            return False
        return True

    def has_object_permission(self, request, view, obj):
        user = getattr(request, 'user', None)
        if user and (user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN):
            return True
        tenant = resolve_tenant(request)
        obj_company = getattr(obj, 'company', None)
        if obj_company is None and hasattr(obj, 'user'):
            return True
        return obj_company is not None and tenant is not None and obj_company.id == tenant.id


class IsCompanyAdmin(permissions.BasePermission):
    """Allows access to company administrators or platform superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        role = resolve_role(request)
        return role == UserRoles.COMPANY_ADMIN


class IsAuditorOrAdmin(permissions.BasePermission):
    """Allows read access to Auditors / Viewers, Company Admins, and Superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        role = resolve_role(request)
        return role in [UserRoles.COMPANY_ADMIN, UserRoles.VIEWER]


class IsDispatcherOrAdmin(permissions.BasePermission):
    """Allows access to Dispatchers, Company Admins, and Superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        role = resolve_role(request)
        return role in [UserRoles.COMPANY_ADMIN, UserRoles.DISPATCHER]


class IsAccountantOrAdmin(permissions.BasePermission):
    """Allows access to Finance/Accountants, Company Admins, and Superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        role = resolve_role(request)
        return role in [UserRoles.COMPANY_ADMIN, UserRoles.ACCOUNTANT]


class IsMaintenanceOrAdmin(permissions.BasePermission):
    """Allows access to Maintenance Staff, Company Admins, and Superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        role = resolve_role(request)
        return role in [UserRoles.COMPANY_ADMIN, UserRoles.MAINTENANCE]


class IsDriverUser(permissions.BasePermission):
    """Allows access to Drivers."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        role = resolve_role(request)
        return role == UserRoles.DRIVER


class CanManageShipments(permissions.BasePermission):
    """Allows Superadmin, Company Admin, Dispatcher, and Accountant to manage shipments. Denies Drivers, Maintenance, and Auditors."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        role = resolve_role(request)
        return role in [UserRoles.COMPANY_ADMIN, UserRoles.DISPATCHER, UserRoles.ACCOUNTANT]

