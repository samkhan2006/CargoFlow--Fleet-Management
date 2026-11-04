from django.urls import path
from apps.documents.views_compliance import (
    ComplianceOverviewView,
    TripEligibilityCheckView,
    RunComplianceChecksView
)

urlpatterns = [
    path('overview/', ComplianceOverviewView.as_view(), name='compliance-overview'),
    path('check_eligibility/', TripEligibilityCheckView.as_view(), name='compliance-check-eligibility'),
    path('run_checks/', RunComplianceChecksView.as_view(), name='compliance-run-checks'),
]
