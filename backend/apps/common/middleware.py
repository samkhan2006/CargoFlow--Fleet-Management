import time
import logging
from django.utils.deprecation import MiddlewareMixin

logger = logging.getLogger('fleetora.access')


class TenantContextMiddleware(MiddlewareMixin):
    """
    Resolves and securely sets request.tenant and request.user_role
    for authenticated requests, prioritizing explicit JWT Bearer authorization headers
    over ambient browser session cookies before DRF's view layer.
    Prevents cross-tenant data leakage by validating memberships server-side.
    """
    def process_request(self, request):
        request.tenant = None
        request.user_role = None

        # Safe diagnostic inspection of incoming request metadata
        origin_header = None
        company_header = None
        auth_header = None
        if hasattr(request, 'headers'):
            origin_header = request.headers.get('Origin')
            company_header = request.headers.get('X-Company-ID')
            auth_header = request.headers.get('Authorization')
        if not origin_header and hasattr(request, 'META'):
            origin_header = request.META.get('HTTP_ORIGIN')
        if not company_header and hasattr(request, 'META'):
            company_header = request.META.get('HTTP_X_COMPANY_ID')
        if not auth_header and hasattr(request, 'META'):
            auth_header = request.META.get('HTTP_AUTHORIZATION')

        cookie_keys = list(request.COOKIES.keys()) if hasattr(request, 'COOKIES') else []
        session_user = getattr(request, 'user', None)
        initial_user_email = session_user.email if (session_user and session_user.is_authenticated) else None

        # Prioritize Bearer token over session cookie for API requests
        is_bearer = bool(auth_header and auth_header.startswith('Bearer '))
        if is_bearer:
            try:
                from rest_framework_simplejwt.authentication import JWTAuthentication
                jwt_auth = JWTAuthentication()
                token_str = auth_header.split(' ', 1)[1].strip()
                validated_token = jwt_auth.get_validated_token(token_str)
                user = jwt_auth.get_user(validated_token)
                request.user = user
            except Exception as e:
                logger.debug("TenantContextMiddleware JWT parsing failed: %s", str(e))

        user = getattr(request, 'user', None)
        user_auth_status = bool(user and user.is_authenticated)

        logger.info(
            "[DIAGNOSTIC] TenantContextMiddleware: path=%s method=%s origin=%s "
            "has_auth_header=%s is_bearer=%s cookies=%s initial_session_user=%s "
            "effective_user=%s is_authenticated=%s x_company_id=%s",
            request.path, request.method, origin_header,
            bool(auth_header), is_bearer, cookie_keys, initial_user_email,
            getattr(user, 'email', 'anonymous') if user_auth_status else 'anonymous',
            user_auth_status, company_header
        )

        if not user_auth_status:
            return

        from apps.common.permissions import resolve_tenant, resolve_role
        try:
            tenant = resolve_tenant(request)
            role = resolve_role(request)
            logger.info(
                "[DIAGNOSTIC] TenantContextMiddleware resolved: user=%s tenant_id=%s "
                "tenant_slug=%s role=%s",
                user.email,
                getattr(tenant, 'id', None),
                getattr(tenant, 'slug', None),
                role
            )
        except Exception as exc:
            request._tenant_exception = exc
            if hasattr(request, '_request'):
                request._request._tenant_exception = exc
            logger.warning(
                "[DIAGNOSTIC] TenantContextMiddleware caught tenant exception for user=%s: %s",
                getattr(user, 'email', 'unknown'), str(exc)
            )


class SecurityHeadersMiddleware(MiddlewareMixin):
    """
    Adds hardening HTTP headers to all outbound responses.
    """
    def process_response(self, request, response):
        response['X-Content-Type-Options'] = 'nosniff'
        response['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        response['Permissions-Policy'] = 'camera=(), microphone=(), payment=()'
        return response


class RequestLoggingMiddleware(MiddlewareMixin):
    """
    Structured access logging middleware tracking request duration,
    client IP, response status, and authenticated tenant identity.
    """
    def process_request(self, request):
        request._start_time = time.time()

    def process_response(self, request, response):
        # Exclude static/media/health poll spam from verbose access logging
        path = request.path
        if path.startswith('/static/') or path.startswith('/media/'):
            return response

        duration_ms = 0.0
        if hasattr(request, '_start_time'):
            duration_ms = round((time.time() - request._start_time) * 1000, 2)

        client_ip = (
            request.headers.get('X-Forwarded-For', '').split(',')[0].strip()
            or request.META.get('REMOTE_ADDR', '')
        )
        user_identifier = getattr(request.user, 'email', 'anonymous') if hasattr(request, 'user') and request.user.is_authenticated else 'anonymous'
        tenant_identifier = getattr(getattr(request, 'tenant', None), 'slug', 'none')

        log_level = logging.INFO
        if response.status_code >= 500:
            log_level = logging.ERROR
        elif response.status_code >= 400:
            log_level = logging.WARNING

        logger.log(
            log_level,
            f"{request.method} {path} {response.status_code} ({duration_ms}ms) "
            f"IP={client_ip} User={user_identifier} Tenant={tenant_identifier}"
        )
        return response

