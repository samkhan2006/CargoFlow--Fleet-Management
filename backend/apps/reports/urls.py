from django.urls import path
from apps.reports.views import (
    DashboardSummaryView, SuperAdminDashboardView, BusinessIntelligenceView,
    ExportTripsCSVView, ExportFuelCSVView, ExportProfitabilityCSVView, ExportDriversCSVView
)

urlpatterns = [
    path('dashboard/', DashboardSummaryView.as_view(), name='dashboard-summary'),
    path('superadmin/', SuperAdminDashboardView.as_view(), name='superadmin-dashboard'),
    path('business_intelligence/', BusinessIntelligenceView.as_view(), name='business-intelligence'),
    path('analytics/', BusinessIntelligenceView.as_view(), name='reports-analytics'),
    path('export/trips_csv/', ExportTripsCSVView.as_view(), name='export-trips-csv'),
    path('export/trips/', ExportTripsCSVView.as_view(), name='export-trips-alt'),
    path('export/fuel_csv/', ExportFuelCSVView.as_view(), name='export-fuel-csv'),
    path('export/fuel/', ExportFuelCSVView.as_view(), name='export-fuel-alt'),
    path('export/profitability_csv/', ExportProfitabilityCSVView.as_view(), name='export-profitability-csv'),
    path('export/profitability/', ExportProfitabilityCSVView.as_view(), name='export-profitability-alt'),
    path('export/drivers_csv/', ExportDriversCSVView.as_view(), name='export-drivers-csv'),
    path('export/drivers/', ExportDriversCSVView.as_view(), name='export-drivers-alt'),
]
