from django.urls import path
from apps.common.views_health import HealthLivenessView, HealthReadinessView

urlpatterns = [
    path('', HealthLivenessView.as_view(), name='health-liveness'),
    path('ready/', HealthReadinessView.as_view(), name='health-readiness'),
]
