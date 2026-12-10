import logging
from rest_framework import permissions

logger = logging.getLogger('fleetora.security')


class UserRoles:
    SUPERADMIN = 'superadmin'
    COMPANY_ADMIN = 'company_admin'
    DISPATCHER = 'dispatcher'
    MANAGER = 'manager'
    DRIVER = 'driver'
    ACCOUNTANT = 'accountant'
    MAINTENANCE = 'maintenance'
    VIEWER = 'viewer'

    CHOICES = [
        (SUPERADMIN, 'Superadmin'),
        (COMPANY_ADMIN, 'Company Admin'),
        (DISPATCHER, 'Dispatcher / Manager'),
        (MANAGER, 'Manager'),
        (DRIVER, 'Driver'),
        (ACCOUNTANT, 'Accountant / Finance'),
        (MAINTENANCE, 'Maintenance Staff'),
        (VIEWER, 'Auditor / Viewer'),
    ]

    COMPANY_ROLES = (
        COMPANY_ADMIN,
        DISPATCHER,
        MANAGER,
        DRIVER,
        ACCOUNTANT,
        MAINTENANCE,
        VIEWER,
    )

    STAFF_ROLES = (
        COMPANY_ADMIN,
        DISPATCHER,
        MANAGER,
        ACCOUNTANT,
        MAINTENANCE,
        VIEWER,
    )


def is_valid_uuid(val):
    if not val:
        return False
    try:
        import uuid
        uuid.UUID(str(val).strip())
        return True
    except (ValueError, AttributeError, TypeError):
        return False


def normalize_role(role):
    """Normalize role aliases (e.g. manager -> dispatcher)."""
    if not role:
        return None
    r = str(role).lower().strip()
    if r == 'manager':
        return UserRoles.DISPATCHER
    return r


def resolve_tenant(request):
    """
    Safely resolves and caches request.tenant and request.user_role
    on both DRF Request and underlying WSGIRequest.
    Supports active company selection via X-Company-ID header while
    strictly validating tenant membership without role escalation or DB writes on GET.
    Rejects unauthorized or forged company IDs with PermissionDenied.
    """
    if getattr(request, '_tenant_exception', None):
        raise getattr(request, '_tenant_exception')
    if hasattr(request, '_request') and getattr(request._request, '_tenant_exception', None):
        raise getattr(request._request, '_tenant_exception')

    tenant = getattr(request, 'tenant', None)
    if tenant is None and hasattr(request, '_request'):
        tenant = getattr(request._request, 'tenant', None)
    if tenant is not None:
        return tenant

    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return None

    import uuid
    from apps.accounts.models import CompanyMembership, Company
    from rest_framework.exceptions import PermissionDenied

    # Extract target company ID from headers
    target_company_id = None
    if hasattr(request, 'headers'):
        target_company_id = request.headers.get('X-Company-ID')
    if not target_company_id and hasattr(request, 'META'):
        target_company_id = request.META.get('HTTP_X_COMPANY_ID')

    if target_company_id:
        target_company_id = str(target_company_id).strip()
        if not target_company_id or target_company_id in ('undefined', 'null', 'None'):
            target_company_id = None
        elif not is_valid_uuid(target_company_id):
            logger.warning("Invalid UUID in X-Company-ID header: %s", target_company_id)
            raise PermissionDenied("Invalid company identifier format.")

    # Superadmin authorization logic
    if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
        if target_company_id:
            tenant = Company.objects.filter(id=target_company_id, is_active=True).first()
            if not tenant:
                raise PermissionDenied("Selected company not found or is inactive.")
        else:
            tenant = getattr(user, 'company', None)
            if tenant and not tenant.is_active:
                tenant = None

        request.tenant = tenant
        request.user_role = UserRoles.SUPERADMIN
        if hasattr(request, '_request'):
            request._request.tenant = tenant
            request._request.user_role = UserRoles.SUPERADMIN
        return tenant

    # Regular user: evaluate active memberships
    memberships = CompanyMembership.objects.filter(
        user=user,
        is_active=True,
        company__is_active=True
    ).select_related('company')

    if target_company_id:
        active_membership = memberships.filter(company_id=target_company_id).first()
        if not active_membership:
            logger.warning(
                "Security violation: User %s (%s) attempted unauthorized tenant access to company %s.",
                user.id, user.email, target_company_id
            )
            raise PermissionDenied("You do not have authorization to access the specified company.")
        tenant = active_membership.company
        role = normalize_role(active_membership.role)
        request.user_role = role
    else:
        # No explicit header: safe default to primary company membership
        active_membership = memberships.first()
        if active_membership:
            tenant = active_membership.company
            role = normalize_role(active_membership.role)
            request.user_role = role
        elif getattr(user, 'company', None) and user.company.is_active:
            tenant = user.company
            user_role = normalize_role(getattr(user, 'role', None))
            if user_role in UserRoles.COMPANY_ROLES:
                request.user_role = user_role
            else:
                logger.warning(
                    "Security warning: User %s (%s) has unverified company role '%s' for company %s. "
                    "Applying least-privilege VIEWER role.",
                    user.id, user.email, user_role, tenant.id
                )
                request.user_role = UserRoles.VIEWER
        else:
            tenant = None
            request.user_role = UserRoles.VIEWER

    request.tenant = tenant
    if hasattr(request, '_request'):
        request._request.tenant = tenant
        request._request.user_role = getattr(request, 'user_role', None)

    logger.debug(
        "resolve_tenant: user=%s target_company_id=%s memberships_count=%d "
        "active_membership_id=%s resolved_tenant_id=%s resolved_tenant_slug=%s resolved_role=%s",
        getattr(user, 'email', 'anon'), target_company_id, memberships.count(),
        str(active_membership.id) if active_membership else None,
        getattr(tenant, 'id', None), getattr(tenant, 'slug', None), request.user_role
    )
    return tenant


def resolve_role(request):
    """Safely resolves request.user_role with verified least-privilege fallback."""
    if getattr(request, '_tenant_exception', None):
        raise getattr(request, '_tenant_exception')
    if hasattr(request, '_request') and getattr(request._request, '_tenant_exception', None):
        raise getattr(request._request, '_tenant_exception')

    role = getattr(request, 'user_role', None)
    if not role and hasattr(request, '_request'):
        role = getattr(request._request, 'user_role', None)
    if role:
        norm = normalize_role(role)
        if norm == UserRoles.SUPERADMIN or norm in UserRoles.COMPANY_ROLES:
            request.user_role = norm
            if hasattr(request, '_request'):
                request._request.user_role = norm
            return norm

    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return None

    if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
        request.user_role = UserRoles.SUPERADMIN
        if hasattr(request, '_request'):
            request._request.user_role = UserRoles.SUPERADMIN
        return UserRoles.SUPERADMIN

    resolve_tenant(request)
    resolved = normalize_role(getattr(request, 'user_role', None))
    if not resolved and hasattr(request, '_request'):
        resolved = normalize_role(getattr(request._request, 'user_role', None))
    if resolved in UserRoles.COMPANY_ROLES:
        request.user_role = resolved
        if hasattr(request, '_request'):
            request._request.user_role = resolved
        return resolved

    user_role = normalize_role(getattr(user, 'role', None))
    if user_role in UserRoles.COMPANY_ROLES:
        request.user_role = user_role
        if hasattr(request, '_request'):
            request._request.user_role = user_role
        return user_role

    # Verified least-privilege fallback: VIEWER (never elevated)
    request.user_role = UserRoles.VIEWER
    if hasattr(request, '_request'):
        request._request.user_role = UserRoles.VIEWER
    return UserRoles.VIEWER


class IsSuperAdminUser(permissions.BasePermission):
    """Allows access only to platform superadmins."""
    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        return bool(
            user and
            user.is_authenticated and
            (user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN)
        )


def _has_tenant_object_access(request, obj):
    """Verifies object-level tenant ownership across all tenant-scoped models."""
    user = getattr(request, 'user', None)
    if user and (user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN):
        return True
    tenant = resolve_tenant(request)
    if not tenant:
        return False
    if obj.__class__.__name__ == 'Company':
        return obj.id == tenant.id
    if obj.__class__.__name__ == 'User':
        return obj.company_id == tenant.id or obj.memberships.filter(company=tenant, is_active=True).exists()
    obj_company_id = getattr(obj, 'company_id', None)
    if obj_company_id is not None:
        return obj_company_id == tenant.id
    if hasattr(obj, 'user'):
        return True
    return False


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
        if not tenant:
            logger.warning("IsTenantMember rejected: No active tenant resolved for user=%s", user.email)
            return False
        from apps.accounts.models import CompanyMembership
        has_membership = CompanyMembership.objects.filter(
            user=user,
            company=tenant,
            is_active=True
        ).exists() or getattr(user, 'company_id', None) == tenant.id
        if not has_membership:
            logger.warning(
                "IsTenantMember rejected: user=%s has no active membership in tenant=%s",
                user.email, tenant.slug
            )
            return False
        # Auditor / Viewer role is strictly read-only on all tenant endpoints
        role = resolve_role(request)
        if role == UserRoles.VIEWER and request.method not in permissions.SAFE_METHODS:
            logger.warning(
                "IsTenantMember rejected: user=%s has read-only viewer role on %s",
                user.email, request.method
            )
            return False
        return True

    def has_object_permission(self, request, view, obj):
        return _has_tenant_object_access(request, obj)


class RoleTenantPermission(permissions.BasePermission):
    """
    Base permission class for company-scoped role authorization with object-level tenant verification.
    """
    allowed_roles = ()

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return True
        if not resolve_tenant(request):
            return False
        role = resolve_role(request)
        if role not in self.allowed_roles:
            logger.warning(
                "%s rejected: view=%s action=%s user=%s tenant=%s role=%s",
                self.__class__.__name__,
                view.__class__.__name__,
                getattr(view, 'action', None),
                user.email,
                getattr(getattr(request, 'tenant', None), 'slug', None),
                role,
            )
            return False
        return True

    def has_object_permission(self, request, view, obj):
        return _has_tenant_object_access(request, obj)


class IsCompanyAdmin(RoleTenantPermission):
    """Allows access to company administrators or platform superadmins."""
    allowed_roles = (UserRoles.COMPANY_ADMIN,)


class IsAuditorOrAdmin(RoleTenantPermission):
    """Allows read access to Auditors / Viewers, Company Admins, and Superadmins."""
    allowed_roles = (UserRoles.COMPANY_ADMIN, UserRoles.VIEWER)


class IsDispatcherOrAdmin(RoleTenantPermission):
    """Allows access to Dispatchers, Managers, Company Admins, and Superadmins."""
    allowed_roles = (UserRoles.COMPANY_ADMIN, UserRoles.DISPATCHER, UserRoles.MANAGER)


class IsAccountantOrAdmin(RoleTenantPermission):
    """Allows access to Finance/Accountants, Company Admins, and Superadmins."""
    allowed_roles = (UserRoles.COMPANY_ADMIN, UserRoles.ACCOUNTANT)


class IsMaintenanceOrAdmin(RoleTenantPermission):
    """Allows access to Maintenance Staff, Company Admins, and Superadmins."""
    allowed_roles = (UserRoles.COMPANY_ADMIN, UserRoles.MAINTENANCE)


class IsDriverUser(RoleTenantPermission):
    """Allows access to Drivers."""
    allowed_roles = (UserRoles.DRIVER,)


class CanManageShipments(RoleTenantPermission):
    """Allows Superadmin, Company Admin, Dispatcher, Manager, and Accountant to manage shipments."""
    allowed_roles = (UserRoles.COMPANY_ADMIN, UserRoles.DISPATCHER, UserRoles.MANAGER, UserRoles.ACCOUNTANT)
