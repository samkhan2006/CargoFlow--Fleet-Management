from django.contrib import admin
from django.views.static import serve
from django.urls import path, include, re_path
from django.conf import settings
from django.conf.urls.static import static
from django.views.generic import RedirectView
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from apps.common.views_health import HealthLivenessView


class AcceptInviteRedirectView(RedirectView):
    permanent = False
    query_string = True

    def get_redirect_url(self, *args, **kwargs):
        frontend_url = getattr(settings, 'FRONTEND_URL', 'https://cargoflow-frontend.onrender.com').rstrip('/')
        url = f"{frontend_url}/accept-invite"
        query = self.request.META.get("QUERY_STRING", "")
        if query:
            url = f"{url}?{query}"
        return url


urlpatterns = [
    # Top-level Health Check Probe
    path('healthz', HealthLivenessView.as_view(), name='healthz'),

    # Frontend SPA Forwarding for Public Invitation Links on Backend Domain
    path('accept-invite', AcceptInviteRedirectView.as_view(), name='accept-invite-backend-redirect-slashless'),
    path('accept-invite/', AcceptInviteRedirectView.as_view(), name='accept-invite-backend-redirect'),

    path('admin/', admin.site.urls),

    # OpenAPI 3 Schema & Interactive Documentation
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),

    # API v1 Versioned Endpoints
    path('api/v1/health/', include('apps.common.urls_health')),
    path('api/v1/auth/', include('apps.accounts.urls_auth')),
    path('api/v1/accounts/', include('apps.accounts.urls')),
    path('api/v1/subscriptions/', include('apps.subscriptions.urls')),
    path('api/v1/vehicles/', include('apps.vehicles.urls')),
    path('api/v1/drivers/', include('apps.drivers.urls')),
    path('api/v1/trips/', include('apps.trips.urls')),
    path('api/v1/tracking/', include('apps.tracking.urls')),
    path('api/v1/financial/', include('apps.financial.urls')),
    path('api/v1/maintenance/', include('apps.maintenance.urls')),
    path('api/v1/documents/', include('apps.documents.urls')),
    path('api/v1/compliance/', include('apps.documents.urls_compliance')),
    path('api/v1/notifications/', include('apps.notifications.urls')),
    path('api/v1/audit/', include('apps.audit.urls')),
    path('api/v1/reports/', include('apps.reports.urls')),
    re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
]
