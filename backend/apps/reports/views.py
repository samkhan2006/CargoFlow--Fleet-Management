import csv
from decimal import Decimal
from datetime import timedelta
from django.http import HttpResponse
from django.utils import timezone
from django.db.models import Sum, Count, Avg, Q
from rest_framework import views, status, permissions
from rest_framework.response import Response

from apps.accounts.models import Company, User, Branch
from apps.subscriptions.models import Subscription, Plan, Invoice
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.trips.models import Trip, Shipment, Customer
from apps.financial.models import Expense, RevenueRecord, FuelEntry
from apps.maintenance.models import MaintenanceRecord, MaintenanceSchedule
from apps.subscriptions.services import EntitlementService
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
            return Response({
                'company': None,
                'fleet': {
                    'total_vehicles': 0,
                    'available': 0,
                    'on_trip': 0,
                    'in_maintenance': 0,
                    'utilization_rate': 0
                },
                'drivers': {
                    'total_drivers': 0,
                    'available': 0,
                    'on_trip': 0
                },
                'trips': {
                    'active': 0,
                    'scheduled': 0,
                    'completed': 0,
                    'delayed': 0,
                    'total_distance_km': 0.0
                },
                'financials': {
                    'total_revenue': 0.0,
                    'total_expenses': 0.0,
                    'net_profit': 0.0,
                    'cost_per_km': 0.0
                },
                'alerts': {
                    'expiring_documents': 0,
                    'active_maintenance': 0
                },
                'recent_trips': []
            })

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
            'trip_number': t.trip_number or '',
            'origin': t.origin_name or '',
            'destination': t.destination_name or '',
            'vehicle': t.vehicle.registration_number if t.vehicle else 'N/A',
            'driver': t.driver.full_name if t.driver else 'Unassigned',
            'status': t.status,
            'revenue': float(t.revenue) if t.revenue is not None else 0.0,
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


@extend_schema(responses={200: OpenApiTypes.OBJECT})
class BusinessIntelligenceView(views.APIView):
    """
    Comprehensive Fleet Business Intelligence endpoint:
    - Monthly revenue & expense trends
    - Vehicle utilization & fuel efficiency comparisons
    - Driver performance scorecards & safety ratings
    - Corridor profitability & net operating margins
    - Customer shipment volume & delivery SLAs
    - Branch-specific operational performance
    """
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({})

        EntitlementService.check_advanced_analytics_allowed(company)

        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        branch_id = request.query_params.get('branch_id')

        trips_qs = Trip.objects.filter(company=company)
        expenses_qs = Expense.objects.filter(company=company).exclude(status='rejected')
        fuel_qs = FuelEntry.objects.filter(company=company)
        maintenance_qs = MaintenanceRecord.objects.filter(company=company)
        shipments_qs = Shipment.objects.filter(company=company)

        if start_date:
            trips_qs = trips_qs.filter(scheduled_departure__date__gte=start_date)
            expenses_qs = expenses_qs.filter(expense_date__gte=start_date)
            fuel_qs = fuel_qs.filter(fuel_date__gte=start_date)
            maintenance_qs = maintenance_qs.filter(service_date__gte=start_date)
            shipments_qs = shipments_qs.filter(created_at__date__gte=start_date)

        if end_date:
            trips_qs = trips_qs.filter(scheduled_departure__date__lte=end_date)
            expenses_qs = expenses_qs.filter(expense_date__lte=end_date)
            fuel_qs = fuel_qs.filter(fuel_date__lte=end_date)
            maintenance_qs = maintenance_qs.filter(service_date__lte=end_date)
            shipments_qs = shipments_qs.filter(created_at__date__lte=end_date)

        if branch_id:
            trips_qs = trips_qs.filter(origin_branch_id=branch_id)
            fuel_qs = fuel_qs.filter(vehicle__branch_id=branch_id)

        # 1. High Level Executive Totals
        total_revenue = trips_qs.aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')
        extra_rev = RevenueRecord.objects.filter(company=company, payment_status='received').aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        gross_revenue = total_revenue + extra_rev

        total_expenses = expenses_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        # Consolidated fuel expenses: Expense ledger (category FUEL) is the financial source of truth
        fuel_expenses_qs = expenses_qs.filter(
            Q(category__code__iexact='FUEL') | Q(category__name__icontains='fuel')
        )
        expense_fuel_spend = fuel_expenses_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        fuel_entry_spend = fuel_qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
        # Prevent double-counting: use Expense if recorded, fallback to FuelEntry only if no Expense recorded
        if expense_fuel_spend > Decimal('0.00'):
            total_fuel_spend = expense_fuel_spend
        else:
            total_fuel_spend = fuel_entry_spend

        total_maintenance_spend = maintenance_qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')

        net_profit = gross_revenue - total_expenses
        profit_margin = ((net_profit / gross_revenue) * Decimal('100.00')) if gross_revenue > Decimal('0.00') else Decimal('0.00')

        total_distance = trips_qs.filter(status='completed').aggregate(total=Sum('distance_km'))['total'] or Decimal('0.00')
        avg_cost_per_km = (total_expenses / total_distance) if total_distance > Decimal('0.00') else Decimal('0.00')
        avg_revenue_per_km = (gross_revenue / total_distance) if total_distance > Decimal('0.00') else Decimal('0.00')

        # 2. Monthly Revenue vs Expense Trend
        from django.db.models.functions import TruncMonth
        rev_by_month = trips_qs.annotate(month=TruncMonth('scheduled_departure')).values('month').annotate(total=Sum('revenue')).order_by('month')
        exp_by_month = expenses_qs.annotate(month=TruncMonth('expense_date')).values('month').annotate(total=Sum('amount')).order_by('month')
        exp_fuel_by_month = fuel_expenses_qs.annotate(month=TruncMonth('expense_date')).values('month').annotate(total=Sum('amount')).order_by('month')
        fuel_by_month = fuel_qs.annotate(month=TruncMonth('fuel_date')).values('month').annotate(total=Sum('total_cost')).order_by('month')
        maint_by_month = maintenance_qs.annotate(month=TruncMonth('service_date')).values('month').annotate(total=Sum('total_cost')).order_by('month')

        monthly_dict = {}

        def get_or_create_month(m_str):
            return monthly_dict.setdefault(m_str, {
                'month': m_str,
                'revenue': 0.0,
                'expenses': 0.0,
                'total_expenses': 0.0,
                'fuel': 0.0,
                'fuel_spend': 0.0,
                'maintenance': 0.0,
                'maintenance_spend': 0.0,
                'profit': 0.0
            })

        for r in rev_by_month:
            if r['month']:
                m_str = r['month'].strftime('%b %Y')
                get_or_create_month(m_str)['revenue'] += float(r['total'])

        for e in exp_by_month:
            if e['month']:
                m_str = e['month'].strftime('%b %Y')
                entry = get_or_create_month(m_str)
                entry['expenses'] += float(e['total'])
                entry['total_expenses'] += float(e['total'])

        for f in exp_fuel_by_month:
            if f['month']:
                m_str = f['month'].strftime('%b %Y')
                entry = get_or_create_month(m_str)
                entry['fuel'] = float(f['total'])
                entry['fuel_spend'] = float(f['total'])

        for f in fuel_by_month:
            if f['month']:
                m_str = f['month'].strftime('%b %Y')
                entry = get_or_create_month(m_str)
                # If fuel not already captured from Expense ledger, fallback to FuelEntry
                if entry['fuel'] == 0.0:
                    entry['fuel'] = float(f['total'])
                    entry['fuel_spend'] = float(f['total'])

        for m in maint_by_month:
            if m['month']:
                m_str = m['month'].strftime('%b %Y')
                entry = get_or_create_month(m_str)
                entry['maintenance'] += float(m['total'])
                entry['maintenance_spend'] += float(m['total'])

        for m_str in monthly_dict:
            monthly_dict[m_str]['profit'] = round(monthly_dict[m_str]['revenue'] - monthly_dict[m_str]['total_expenses'], 2)

        monthly_trends = list(monthly_dict.values())

        # 3. Vehicle Utilization & Fuel Efficiency
        vehicles = Vehicle.objects.filter(company=company, is_active=True).select_related('branch')
        if branch_id:
            vehicles = vehicles.filter(branch_id=branch_id)

        vehicle_performance = []
        for v in vehicles[:15]:
            v_trips = trips_qs.filter(vehicle=v)
            v_trips_count = v_trips.count()
            v_dist = v_trips.filter(status='completed').aggregate(total=Sum('distance_km'))['total'] or Decimal('0.00')
            v_rev = v_trips.aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')

            v_fuel_exp = fuel_expenses_qs.filter(Q(vehicle=v) | Q(trip__vehicle=v)).aggregate(total=Sum('amount'), litres=Sum('liters_fuel'))
            v_fuel_entries = fuel_qs.filter(vehicle=v).aggregate(total=Sum('total_cost'), litres=Sum('quantity_litres'), avg_km_l=Avg('km_per_litre'))
            v_exp_total = v_fuel_exp['total'] or Decimal('0.00')
            v_entry_total = v_fuel_entries['total'] or Decimal('0.00')
            v_fuel_cost = v_exp_total if v_exp_total > Decimal('0.00') else v_entry_total

            v_exp_litres = v_fuel_exp['litres'] or Decimal('0.00')
            v_entry_litres = v_fuel_entries['litres'] or Decimal('0.00')
            v_litres = v_exp_litres if v_exp_litres > Decimal('0.00') else v_entry_litres

            if v_litres > Decimal('0.00') and v_dist > Decimal('0.00'):
                v_km_l = round(float(v_dist / v_litres), 2)
            else:
                v_km_l = float(v_fuel_entries['avg_km_l'] or 0.0)

            v_downtime = maintenance_qs.filter(vehicle=v).aggregate(dt=Sum('downtime_hours'))['dt'] or Decimal('0.00')

            vehicle_performance.append({
                'id': str(v.id),
                'registration_number': v.registration_number,
                'make_model': f"{v.make} {v.model_name}",
                'vehicle_type': v.get_vehicle_type_display(),
                'status': v.status,
                'branch_name': v.branch.name if v.branch else 'Unassigned',
                'trips_count': v_trips_count,
                'total_distance_km': float(v_dist),
                'revenue_generated': float(v_rev),
                'fuel_spend': float(v_fuel_cost),
                'avg_km_per_litre': round(float(v_km_l), 2),
                'downtime_hours': float(v_downtime),
            })

        # 4. Driver Performance Scorecards
        drivers = DriverProfile.objects.filter(company=company, is_active=True).select_related('branch')
        if branch_id:
            drivers = drivers.filter(branch_id=branch_id)

        driver_scorecards = []
        for d in drivers[:15]:
            d_trips = trips_qs.filter(driver=d)
            completed_cnt = d_trips.filter(status='completed').count()
            delayed_cnt = d_trips.filter(status='delayed').count()
            total_d_trips = d_trips.count()
            d_rev = d_trips.aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')
            on_time_pct = round(((completed_cnt) / total_d_trips * 100), 1) if total_d_trips > 0 else 100.0

            driver_scorecards.append({
                'id': str(d.id),
                'full_name': d.full_name,
                'phone': d.phone,
                'rating': float(d.rating),
                'branch_name': d.branch.name if d.branch else 'Unassigned',
                'trips_assigned': total_d_trips,
                'trips_completed': completed_cnt,
                'delays_reported': delayed_cnt,
                'on_time_rate_percent': on_time_pct,
                'revenue_handled': float(d_rev),
            })

        # 5. Corridor Profitability
        corridors = (
            trips_qs.values('origin_name', 'destination_name')
            .annotate(
                trips_count=Count('id'),
                total_rev=Sum('revenue'),
                avg_distance=Avg('distance_km')
            )
            .order_by('-total_rev')[:8]
        )
        corridor_data = []
        for c in corridors:
            corridor_label = f"{c['origin_name']} ➔ {c['destination_name']}"
            c_trips = trips_qs.filter(origin_name=c['origin_name'], destination_name=c['destination_name'])
            c_fuel = fuel_expenses_qs.filter(trip__in=c_trips).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
            if c_fuel == Decimal('0.00'):
                c_fuel = fuel_qs.filter(trip__in=c_trips).aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
            rev = float(c['total_rev'] or 0)
            f_spend = float(c_fuel)
            margin_pct = round(((rev - f_spend) / rev * 100), 1) if rev > 0 else 0.0

            corridor_data.append({
                'corridor': corridor_label,
                'route': corridor_label,
                'trips_count': c['trips_count'],
                'total_revenue': rev,
                'fuel_spend': f_spend,
                'gross_margin_percent': margin_pct,
                'avg_distance_km': round(float(c['avg_distance'] or 0), 1),
                'avg_revenue_per_trip': round(rev / c['trips_count'], 2) if c['trips_count'] > 0 else 0,
            })

        # 6. Customer Shipment Volumes & SLA
        customers = Customer.objects.filter(company=company)[:10]
        customer_analytics = []
        for cust in customers:
            c_shipments = shipments_qs.filter(customer=cust)
            total_shipped = c_shipments.count()
            delivered_cnt = c_shipments.filter(status='delivered').count()
            total_wt = c_shipments.aggregate(wt=Sum('weight_kg'))['wt'] or 0
            sla_pct = round((delivered_cnt / total_shipped * 100), 1) if total_shipped > 0 else 100.0

            c_trips = trips_qs.filter(customer=cust)
            c_rev = c_trips.aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')

            customer_analytics.append({
                'id': str(cust.id),
                'name': cust.name,
                'contact_person': cust.contact_person,
                'shipments_count': total_shipped,
                'total_shipments': total_shipped,
                'delivered_count': delivered_cnt,
                'delivery_rate_percent': sla_pct,
                'sla_compliance_rate': sla_pct,
                'total_weight_kg': float(total_wt),
                'total_billed': float(c_rev),
                'billed_revenue': float(c_rev),
            })

        # 7. Branch Comparison Metrics
        branches = Branch.objects.filter(company=company, is_active=True)
        branch_metrics = []
        for b in branches:
            b_trips = Trip.objects.filter(company=company, origin_branch=b)
            b_rev = b_trips.aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')
            branch_metrics.append({
                'id': str(b.id),
                'name': b.name,
                'code': b.code,
                'city': b.city,
                'branch_type': b.get_branch_type_display(),
                'vehicles_assigned': b.vehicles.count(),
                'drivers_assigned': b.drivers.count(),
                'originating_trips': b_trips.count(),
                'revenue_contribution': float(b_rev),
            })

        return Response({
            'kpis': {
                'gross_revenue': float(gross_revenue),
                'total_expenses': float(total_expenses),
                'fuel_spend': float(total_fuel_spend),
                'total_fuel_spend': float(total_fuel_spend),
                'maintenance_spend': float(total_maintenance_spend),
                'net_profit': float(net_profit),
                'profit_margin_percent': round(float(profit_margin), 2),
                'total_distance_km': float(total_distance),
                'avg_cost_per_km': round(float(avg_cost_per_km), 2),
                'avg_revenue_per_km': round(float(avg_revenue_per_km), 2),
            },
            'monthly_trends': monthly_trends,
            'vehicle_performance': vehicle_performance,
            'driver_scorecards': driver_scorecards,
            'corridor_profitability': corridor_data,
            'customer_analytics': customer_analytics,
            'branch_metrics': branch_metrics,
        })


@extend_schema(responses={200: OpenApiTypes.BINARY})
class ExportTripsCSVView(views.APIView):
    """Export trips CSV with corridor, status, vehicle, driver and financials."""
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        EntitlementService.check_advanced_analytics_allowed(company)
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="cargoflow_trips_{timezone.now().strftime("%Y%m%d")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'Trip Number', 'Status', 'Vehicle', 'Driver', 'Origin Hub', 'Destination Hub',
            'Scheduled Departure', 'Scheduled Arrival', 'Distance (km)', 'Gross Freight (INR)',
            'Cargo Description', 'Weight (MT)'
        ])

        trips = Trip.objects.filter(company=company).select_related('vehicle', 'driver')
        for t in trips:
            writer.writerow([
                t.trip_number, t.get_status_display(),
                t.vehicle.registration_number if t.vehicle else '',
                t.driver.full_name if t.driver else '',
                t.origin_name, t.destination_name,
                t.scheduled_departure, t.scheduled_arrival,
                t.distance_km, f"{t.revenue:.2f}",
                t.cargo_description, t.cargo_weight_tonnes
            ])
        return response


@extend_schema(responses={200: OpenApiTypes.BINARY})
class ExportFuelCSVView(views.APIView):
    """Export refuelling logs CSV with volume, pricing, economy, and station."""
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        EntitlementService.check_advanced_analytics_allowed(company)
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="cargoflow_fuel_logs_{timezone.now().strftime("%Y%m%d")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'Entry #', 'Date', 'Vehicle', 'Driver', 'Fuel Type', 'Quantity (L)',
            'Price/L (INR)', 'Total Spend (INR)', 'Odometer', 'Station', 'Vendor',
            'Km/L', 'Cost/Km', 'Unusual Alert'
        ])

        # 1. Export consolidated fuel expenses
        fuel_expenses = Expense.objects.filter(
            company=company
        ).filter(
            Q(category__code__iexact='FUEL') | Q(category__name__icontains='fuel')
        ).exclude(status='rejected').select_related('vehicle', 'driver', 'trip', 'trip__vehicle', 'trip__driver')

        for e in fuel_expenses:
            veh = e.vehicle or (e.trip.vehicle if e.trip else None)
            drv = e.driver or (e.trip.driver if e.trip else None)
            liters = float(e.liters_fuel) if e.liters_fuel else 0.0
            amount = float(e.amount)
            price_per_l = round(amount / liters, 2) if liters > 0 else 0.0
            trip_km = float(e.trip.distance_km) if (e.trip and e.trip.distance_km) else 0.0
            km_per_l = round(trip_km / liters, 2) if (trip_km > 0 and liters > 0) else ''
            cost_per_km = round(amount / trip_km, 2) if (amount > 0 and trip_km > 0) else ''
            odo = e.trip.start_odometer if (e.trip and e.trip.start_odometer) else (veh.odometer if veh else '')

            writer.writerow([
                e.expense_number,
                e.expense_date,
                veh.registration_number if veh else '',
                drv.full_name if drv else '',
                'Diesel',
                f"{liters:.2f}" if liters > 0 else '',
                f"{price_per_l:.2f}" if price_per_l > 0 else '',
                f"{amount:.2f}",
                odo,
                e.description or 'Depot/Highway refuel',
                e.get_payment_method_display(),
                km_per_l,
                cost_per_km,
                'NO'
            ])

        # 2. Export any legacy FuelEntry records if present
        entries = FuelEntry.objects.filter(company=company).select_related('vehicle', 'driver')
        for e in entries:
            writer.writerow([
                e.entry_number, e.fuel_date,
                e.vehicle.registration_number if e.vehicle else '',
                e.driver.full_name if e.driver else '',
                e.get_fuel_type_display(),
                f"{e.quantity_litres:.2f}", f"{e.price_per_litre:.2f}", f"{e.total_cost:.2f}",
                e.odometer, e.fuel_station, e.station_vendor,
                f"{e.km_per_litre:.2f}" if e.km_per_litre else '',
                f"{e.cost_per_km:.2f}" if e.cost_per_km else '',
                'YES' if e.is_unusual_consumption else 'NO'
            ])
        return response


@extend_schema(responses={200: OpenApiTypes.BINARY})
class ExportProfitabilityCSVView(views.APIView):
    """Export trip profitability analysis CSV."""
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        EntitlementService.check_advanced_analytics_allowed(company)
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="cargoflow_profitability_{timezone.now().strftime("%Y%m%d")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'Trip #', 'Vehicle', 'Driver', 'Route', 'Revenue (INR)',
            'Expenses (INR)', 'Net Profit (INR)', 'Operating Margin %', 'Distance (km)'
        ])

        trips = Trip.objects.filter(company=company).select_related('vehicle', 'driver')
        for t in trips:
            exp_sum = Expense.objects.filter(trip=t).exclude(status='rejected').aggregate(s=Sum('amount'))['s'] or Decimal('0.00')
            net = t.revenue - exp_sum
            margin = round(float(net / t.revenue * 100), 2) if t.revenue > Decimal('0.00') else 0.0
            writer.writerow([
                t.trip_number,
                t.vehicle.registration_number if t.vehicle else '',
                t.driver.full_name if t.driver else '',
                f"{t.origin_name} to {t.destination_name}",
                f"{t.revenue:.2f}", f"{exp_sum:.2f}", f"{net:.2f}",
                f"{margin}%", t.distance_km
            ])
        return response


@extend_schema(responses={200: OpenApiTypes.BINARY})
class ExportDriversCSVView(views.APIView):
    """Export driver performance CSV."""
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        EntitlementService.check_advanced_analytics_allowed(company)
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="cargoflow_drivers_{timezone.now().strftime("%Y%m%d")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'Driver Name', 'Phone', 'License #', 'Category', 'Rating',
            'Status', 'Trips Completed', 'Total Experience (Yrs)'
        ])

        drivers = DriverProfile.objects.filter(company=company)
        for d in drivers:
            writer.writerow([
                d.full_name, d.phone, d.license_number,
                d.get_license_category_display(), d.rating,
                d.get_status_display(), d.total_trips_completed,
                d.experience_years
            ])
        return response
