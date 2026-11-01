from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from apps.common.views_health import HealthLivenessView

urlpatterns = [
    # Top-level Health Check Probe
    path('healthz', HealthLivenessView.as_view(), name='healthz'),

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
    path('api/v1/notifications/', include('apps.notifications.urls')),
    path('api/v1/audit/', include('apps.audit.urls')),
    path('api/v1/reports/', include('apps.reports.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
