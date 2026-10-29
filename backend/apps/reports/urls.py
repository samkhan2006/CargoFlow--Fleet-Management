from django.urls import path
from apps.reports.views import DashboardSummaryView, SuperAdminDashboardView

urlpatterns = [
    path('dashboard/', DashboardSummaryView.as_view(), name='dashboard-summary'),
    path('superadmin/', SuperAdminDashboardView.as_view(), name='superadmin-dashboard'),
]
