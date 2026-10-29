from decimal import Decimal
from datetime import timedelta
from django.utils import timezone
from django.db.models import Sum, Count
from rest_framework import views, status, permissions
from rest_framework.response import Response

from apps.accounts.models import Company, User
from apps.subscriptions.models import Subscription, Plan, Invoice
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.trips.models import Trip
from apps.financial.models import Expense, RevenueRecord
from apps.maintenance.models import MaintenanceRecord, MaintenanceSchedule
from apps.common.permissions import IsTenantMember, IsSuperAdminUser, resolve_tenant
from drf_spectacular.utils import extend_schema, OpenApiTypes


@extend_schema(responses={200: OpenApiTypes.OBJECT})
class DashboardSummaryView(views.APIView):
    """
    Consolidated metrics endpoint for Company Admin, Dispatcher, and Accountant dashboards.
    Respects company multi-tenant isolation.
    """
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({})

        now = timezone.now()
        thirty_days_ahead = now.date() + timedelta(days=30)

        # 1. Vehicles Metrics
        vehicles_qs = Vehicle.objects.filter(company=company, is_active=True)
        total_vehicles = vehicles_qs.count()
        vehicles_available = vehicles_qs.filter(status='available').count()
        vehicles_on_trip = vehicles_qs.filter(status='on_trip').count()
        vehicles_maintenance = vehicles_qs.filter(status='in_maintenance').count()

        # 2. Drivers Metrics
        drivers_qs = DriverProfile.objects.filter(company=company, is_active=True)
        total_drivers = drivers_qs.count()
        drivers_available = drivers_qs.filter(status='available').count()
        drivers_on_trip = drivers_qs.filter(status='on_trip').count()

        # 3. Trips Metrics
        trips_qs = Trip.objects.filter(company=company)
        active_trips = trips_qs.filter(status='in_progress').count()
        scheduled_trips = trips_qs.filter(status__in=['scheduled', 'assigned']).count()
        completed_trips = trips_qs.filter(status='completed').count()
        delayed_trips = trips_qs.filter(status='delayed').count()

        # 4. Financials
        trip_revenue = trips_qs.aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')
        extra_revenue = RevenueRecord.objects.filter(company=company, payment_status='received').aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        total_revenue = trip_revenue + extra_revenue

        total_expenses = Expense.objects.filter(company=company).exclude(status='rejected').aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        net_profit = total_revenue - total_expenses

        total_distance = trips_qs.filter(status='completed').aggregate(total=Sum('distance_km'))['total'] or Decimal('0.00')
        cost_per_km = (total_expenses / total_distance) if total_distance > Decimal('0.00') else Decimal('0.00')

        # 5. Expiry & Maintenance Alerts
        expiring_vdocs = VehicleDocument.objects.filter(company=company, expiry_date__lte=thirty_days_ahead).count()
        expiring_ddocs = DriverDocument.objects.filter(company=company, expiry_date__lte=thirty_days_ahead).count()
        total_expiring_docs = expiring_vdocs + expiring_ddocs

        active_maintenance_count = MaintenanceRecord.objects.filter(company=company, status__in=['scheduled', 'in_progress']).count()

        # 6. Recent Trips
        recent_trips = trips_qs.select_related('vehicle', 'driver').order_by('-created_at')[:5]
        recent_trips_data = [{
            'id': str(t.id),
            'trip_number': t.trip_number,
            'origin': t.origin_name,
            'destination': t.destination_name,
            'vehicle': t.vehicle.registration_number,
            'driver': t.driver.full_name,
            'status': t.status,
            'revenue': float(t.revenue),
            'departure': t.scheduled_departure
        } for t in recent_trips]

        return Response({
            'company': {
                'id': str(company.id),
                'name': company.name,
                'slug': company.slug
            },
            'fleet': {
                'total_vehicles': total_vehicles,
                'available': vehicles_available,
                'on_trip': vehicles_on_trip,
                'in_maintenance': vehicles_maintenance,
                'utilization_rate': round((vehicles_on_trip / total_vehicles * 100), 1) if total_vehicles > 0 else 0
            },
            'drivers': {
                'total_drivers': total_drivers,
                'available': drivers_available,
                'on_trip': drivers_on_trip
            },
            'trips': {
                'active': active_trips,
                'scheduled': scheduled_trips,
                'completed': completed_trips,
                'delayed': delayed_trips,
                'total_distance_km': float(total_distance)
            },
            'financials': {
                'total_revenue': float(total_revenue),
                'total_expenses': float(total_expenses),
                'net_profit': float(net_profit),
                'cost_per_km': round(float(cost_per_km), 2)
            },
            'alerts': {
                'expiring_documents': total_expiring_docs,
                'active_maintenance': active_maintenance_count
            },
            'recent_trips': recent_trips_data
        })


@extend_schema(responses={200: OpenApiTypes.OBJECT})
class SuperAdminDashboardView(views.APIView):
    """
    Platform Superadmin statistics:
    Multi-tenant overview, global revenue, active subscriptions, platform health.
    """
    permission_classes = [IsSuperAdminUser]

    def get(self, request):
        total_companies = Company.objects.count()
        active_companies = Company.objects.filter(is_active=True).count()
        total_users = User.objects.count()
        total_vehicles = Vehicle.objects.count()
        total_trips = Trip.objects.count()

        # Subscription Breakdown
        subs = Subscription.objects.select_related('plan').all()
        plan_counts = {}
        mrr = Decimal('0.00')

        for sub in subs:
            plan_name = sub.plan.name
            plan_counts[plan_name] = plan_counts.get(plan_name, 0) + 1
            if sub.status == 'active':
                mrr += sub.plan.price_monthly

        recent_companies = Company.objects.order_by('-created_at')[:5]
        companies_data = [{
            'id': str(c.id),
            'name': c.name,
            'slug': c.slug,
            'email': c.email,
            'is_active': c.is_active,
            'created_at': c.created_at
        } for c in recent_companies]

        return Response({
            'platform_metrics': {
                'total_companies': total_companies,
                'active_companies': active_companies,
                'total_users': total_users,
                'total_vehicles': total_vehicles,
                'total_trips': total_trips,
                'mrr_inr': float(mrr),
                'system_status': 'Operational',
            },
            'subscription_distribution': plan_counts,
            'recent_companies': companies_data
        })
