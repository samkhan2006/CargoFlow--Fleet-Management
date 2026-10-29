import logging
from django.utils.deprecation import MiddlewareMixin

logger = logging.getLogger(__name__)


class TenantContextMiddleware(MiddlewareMixin):
    """
    Resolves and securely sets request.tenant and request.user_role
    for authenticated requests.
    Prevents cross-tenant data leakage by validating memberships server-side.
    """
    def process_request(self, request):
        request.tenant = None
        request.user_role = None

        if not hasattr(request, 'user') or not request.user.is_authenticated:
            return

        from apps.accounts.models import CompanyMembership, Company
        from apps.common.permissions import UserRoles

        # Superadmin handling
        if request.user.is_superuser or getattr(request.user, 'role', '') == UserRoles.SUPERADMIN:
            request.user_role = UserRoles.SUPERADMIN
            target_company_id = request.headers.get('X-Company-ID')
            if target_company_id:
                try:
                    request.tenant = Company.objects.filter(id=target_company_id, is_active=True).first()
                except Exception:
                    request.tenant = None
            if not request.tenant:
                # Default to user's first company or primary company if exists
                request.tenant = getattr(request.user, 'company', None)
            return

        # Regular user membership resolution
        memberships = CompanyMembership.objects.filter(
            user=request.user,
            is_active=True,
            company__is_active=True
        ).select_related('company')

        requested_company_id = request.headers.get('X-Company-ID')
        active_membership = None

        if requested_company_id:
            # User must actually be an active member of the requested company
            active_membership = memberships.filter(company_id=requested_company_id).first()

        if not active_membership:
            active_membership = memberships.first()

        if active_membership:
            request.tenant = active_membership.company
            request.user_role = active_membership.role
        elif getattr(request.user, 'company', None):
            request.tenant = request.user.company
            request.user_role = getattr(request.user, 'role', UserRoles.VIEWER)
