import csv
from datetime import timedelta
from decimal import Decimal
from django.http import HttpResponse
from django.utils import timezone
from django.db.models import Sum, Count, Avg, Q
from rest_framework import viewsets, permissions, filters, status, views
from rest_framework.exceptions import PermissionDenied
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from apps.financial.models import ExpenseCategory, Expense, RevenueRecord, FuelEntry
from apps.financial.serializers import ExpenseCategorySerializer, ExpenseSerializer, RevenueRecordSerializer, FuelEntrySerializer
from apps.trips.models import Trip
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import IsTenantMember, IsAccountantOrAdmin, UserRoles, resolve_tenant, resolve_role
from apps.audit.models import log_audit_event
from drf_spectacular.utils import extend_schema, OpenApiTypes


class ExpenseCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseCategorySerializer
    permission_classes = [IsTenantMember]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return ExpenseCategory.objects.none()
        qs = ExpenseCategory.objects.filter(company=tenant)
        if not qs.exists():
            from apps.financial.models import ensure_default_categories
            ensure_default_categories(tenant)
            qs = ExpenseCategory.objects.filter(company=tenant)
        return qs

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))


class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'category', 'payment_method', 'trip', 'vehicle', 'driver']
    search_fields = ['expense_number', 'description', 'vehicle__registration_number', 'driver__first_name']
    ordering_fields = ['expense_date', 'amount', 'created_at']

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'create']:
            return [IsTenantMember()]
        return [IsAccountantOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        tenant = resolve_tenant(self.request)
        if user.is_superuser:
            return Expense.objects.all().select_related('category', 'trip', 'vehicle', 'driver', 'approved_by')
        if not tenant:
            return Expense.objects.none()

        role = resolve_role(self.request)
        if role == UserRoles.DRIVER:
            from apps.drivers.models import DriverProfile
            driver = DriverProfile.objects.filter(user=user, company=tenant).first()
            return Expense.objects.filter(
                company=tenant
            ).filter(
                Q(driver=driver) | Q(driver__user=user)
            ).select_related('category', 'trip', 'vehicle', 'driver')

        return Expense.objects.filter(company=tenant).select_related('category', 'trip', 'vehicle', 'driver', 'approved_by')

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        user = self.request.user
        role = resolve_role(self.request)
        extra = {}

        if role == UserRoles.DRIVER:
            from apps.drivers.models import DriverProfile
            driver = DriverProfile.objects.filter(user=user, company=tenant).first()
            if not driver and user.phone:
                driver = DriverProfile.objects.filter(company=tenant, phone=user.phone).first()
                if driver and not driver.user:
                    driver.user = user
                    driver.save(update_fields=['user', 'updated_at'])
            if not driver:
                driver = DriverProfile.objects.create(
                    company=tenant,
                    user=user,
                    first_name=user.first_name or user.email.split('@')[0],
                    last_name=user.last_name or 'Driver',
                    phone=user.phone or '',
                    license_number='',
                    license_expiry=None,
                    status='pending_verification',
                    is_active=True
                )
            extra['driver'] = driver
            # Drivers cannot submit expenses for someone else
            serializer.validated_data.pop('driver', None)
        else:
            dr = serializer.validated_data.get('driver')
            if dr and dr.company != tenant:
                raise PermissionDenied("Specified driver does not belong to your company.")

        # If trip is provided, verify it belongs to tenant and validate driver ownership
        tr = serializer.validated_data.get('trip')
        if tr:
            if tr.company != tenant:
                raise PermissionDenied("Specified trip does not belong to your company.")
            if role == UserRoles.DRIVER and tr.driver and tr.driver.user != user:
                raise PermissionDenied("You can only log expenses against your own assigned trips.")
            if 'vehicle' not in serializer.validated_data and tr.vehicle:
                extra['vehicle'] = tr.vehicle

        vh = serializer.validated_data.get('vehicle')
        if vh and vh.company != tenant:
            raise PermissionDenied("Specified vehicle does not belong to your company.")

        expense = serializer.save(**extra)
        log_audit_event(self.request, 'create', 'Expense', expense.id, {'amount': float(expense.amount), 'category': expense.category.name})

    @action(detail=True, methods=['post'], permission_classes=[IsAccountantOrAdmin])
    def approve(self, request, pk=None):
        expense = self.get_object()
        expense.status = 'approved'
        expense.approved_by = request.user
        expense.approved_at = timezone.now()
        expense.save(update_fields=['status', 'approved_by', 'approved_at'])

        log_audit_event(request, 'approval', 'Expense', expense.id, {'amount': float(expense.amount)})
        return Response({'status': 'success', 'message': 'Expense approved.', 'expense': ExpenseSerializer(expense).data})

    @action(detail=True, methods=['post'], permission_classes=[IsAccountantOrAdmin])
    def reject(self, request, pk=None):
        expense = self.get_object()
        reason = request.data.get('reason', 'Rejected by finance manager.')
        expense.status = 'rejected'
        expense.rejection_reason = reason
        expense.save(update_fields=['status', 'rejection_reason'])

        log_audit_event(request, 'rejection', 'Expense', expense.id, {'reason': reason})
        return Response({'status': 'success', 'message': 'Expense rejected.', 'expense': ExpenseSerializer(expense).data})


class RevenueRecordViewSet(viewsets.ModelViewSet):
    serializer_class = RevenueRecordSerializer
    permission_classes = [IsAccountantOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['payment_status', 'trip']
    search_fields = ['invoice_number', 'customer_name']
    ordering_fields = ['received_date', 'amount', 'created_at']

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return RevenueRecord.objects.none()
        return RevenueRecord.objects.filter(company=tenant).select_related('trip')


class FuelEntryViewSet(viewsets.ModelViewSet):
    serializer_class = FuelEntrySerializer
    permission_classes = [IsTenantMember]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['vehicle', 'driver', 'trip', 'fuel_type', 'is_full_tank', 'is_unusual_consumption']
    search_fields = ['entry_number', 'fuel_station', 'station_vendor', 'receipt_number', 'vehicle__registration_number']
    ordering_fields = ['fuel_date', 'total_cost', 'quantity_litres', 'km_per_litre', 'created_at']

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return FuelEntry.objects.none()

        role = resolve_role(self.request)
        if role == UserRoles.DRIVER:
            return FuelEntry.objects.filter(
                company=tenant,
                driver__user=self.request.user
            ).select_related('vehicle', 'driver', 'trip')

        return FuelEntry.objects.filter(company=tenant).select_related('vehicle', 'driver', 'trip')

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        user = self.request.user
        extra = {}
        role = resolve_role(self.request)
        if role == UserRoles.DRIVER:
            from apps.drivers.models import DriverProfile
            driver = DriverProfile.objects.filter(user=user, company=tenant).first()
            if driver and 'driver' not in serializer.validated_data:
                extra['driver'] = driver

        fuel_entry = serializer.save(**extra)

        # Synchronize with general financial ledger under FUEL category
        try:
            from apps.financial.models import Expense, ExpenseCategory, ensure_default_categories
            ensure_default_categories(tenant)
            fuel_cat = ExpenseCategory.objects.filter(company=tenant, code__iexact='FUEL').order_by('id').first()
            if fuel_cat:
                payment_meth = fuel_entry.payment_method if fuel_entry.payment_method in [m[0] for m in Expense.PAYMENT_METHOD_CHOICES] else 'cash'
                Expense.objects.get_or_create(
                    company=tenant,
                    expense_number=f"EXP-{fuel_entry.entry_number}",
                    defaults={
                        'category': fuel_cat,
                        'trip': fuel_entry.trip,
                        'vehicle': fuel_entry.vehicle,
                        'driver': fuel_entry.driver,
                        'amount': fuel_entry.total_cost,
                        'liters_fuel': fuel_entry.quantity_litres,
                        'expense_date': fuel_entry.fuel_date,
                        'payment_method': payment_meth,
                        'status': 'approved',
                        'description': f"Refuel {fuel_entry.quantity_litres}L at {fuel_entry.fuel_station} ({fuel_entry.entry_number})"
                    }
                )
        except Exception as e:
            logger.warning(f"Could not auto-sync FuelEntry to Expense ledger: {e}")

        log_audit_event(
            self.request, 'create', 'FuelEntry', fuel_entry.id,
            {'total_cost': float(fuel_entry.total_cost), 'quantity': float(fuel_entry.quantity_litres)}
        )

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=['get'])
    def fleet_summary(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({})

        qs = FuelEntry.objects.filter(company=company)
        total_litres = qs.aggregate(total=Sum('quantity_litres'))['total'] or Decimal('0.00')
        total_spend = qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
        avg_price = (total_spend / total_litres) if total_litres > Decimal('0.00') else Decimal('0.00')

        valid_eff = qs.filter(km_per_litre__isnull=False)
        avg_km_l = valid_eff.aggregate(avg=Avg('km_per_litre'))['avg'] or 0.0

        unusual_count = qs.filter(is_unusual_consumption=True).count()

        from django.db.models.functions import TruncMonth
        monthly_trend = (
            qs.annotate(month=TruncMonth('fuel_date'))
            .values('month')
            .annotate(
                total_spend=Sum('total_cost'),
                total_litres=Sum('quantity_litres'),
                count=Count('id')
            )
            .order_by('month')
        )

        trend_data = [{
            'month': item['month'].strftime('%b %Y') if item['month'] else 'Unknown',
            'spend': float(item['total_spend']),
            'litres': float(item['total_litres']),
            'entries': item['count']
        } for item in monthly_trend]

        return Response({
            'total_litres': float(total_litres),
            'total_spend': float(total_spend),
            'avg_price_per_litre': round(float(avg_price), 2),
            'fleet_avg_km_per_litre': round(float(avg_km_l), 2),
            'unusual_consumption_alerts': unusual_count,
            'total_refuelling_entries': qs.count(),
            'monthly_trend': trend_data,
        })

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=['get'])
    def vehicle_summary(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response([])

        from apps.vehicles.models import Vehicle
        vehicles = Vehicle.objects.filter(company=company, is_active=True)
        result = []
        for v in vehicles:
            v_qs = FuelEntry.objects.filter(company=company, vehicle=v)
            v_litres = v_qs.aggregate(total=Sum('quantity_litres'))['total'] or Decimal('0.00')
            v_spend = v_qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
            v_avg_km_l = v_qs.filter(km_per_litre__isnull=False).aggregate(avg=Avg('km_per_litre'))['avg'] or 0.0
            unusual_v = v_qs.filter(is_unusual_consumption=True).count()

            result.append({
                'vehicle_id': str(v.id),
                'registration_number': v.registration_number,
                'make_model': f"{v.make} {v.model_name}",
                'current_odometer': v.odometer,
                'total_litres': float(v_litres),
                'total_spend': float(v_spend),
                'avg_km_per_litre': round(float(v_avg_km_l), 2),
                'unusual_alerts_count': unusual_v,
                'refuel_count': v_qs.count(),
            })

        return Response(result)


from drf_spectacular.utils import extend_schema, OpenApiTypes


@extend_schema(responses={200: OpenApiTypes.OBJECT})
class FinancialAnalyticsView(views.APIView):
    """
    Computes exact financial metrics using Decimal math:
    Total Revenue, Total Expenses, Net Profit, Profit Margin, Cost Per KM.
    """
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({})

        # Total revenue from trips and revenue records
        trip_revenue = Trip.objects.filter(company=company).aggregate(total=Sum('revenue'))['total'] or Decimal('0.00')
        extra_revenue = RevenueRecord.objects.filter(company=company, payment_status='received').aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        total_revenue = trip_revenue + extra_revenue

        # Expenses
        expenses_qs = Expense.objects.filter(company=company).exclude(status='rejected')
        total_expenses = expenses_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        net_profit = total_revenue - total_expenses
        profit_margin = ((net_profit / total_revenue) * Decimal('100.00')) if total_revenue > Decimal('0.00') else Decimal('0.00')

        # Distance & Cost Per KM
        total_distance = Trip.objects.filter(company=company, status='completed').aggregate(total=Sum('distance_km'))['total'] or Decimal('0.00')
        cost_per_km = (total_expenses / total_distance) if total_distance > Decimal('0.00') else Decimal('0.00')

        # Category breakdown
        category_breakdown = []
        for cat in ExpenseCategory.objects.filter(company=company):
            cat_sum = Expense.objects.filter(company=company, category=cat).exclude(status='rejected').aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
            if cat_sum > Decimal('0.00'):
                category_breakdown.append({
                    'category': cat.name,
                    'code': cat.code,
                    'amount': float(cat_sum)
                })

        return Response({
            'total_revenue': float(total_revenue),
            'total_expenses': float(total_expenses),
            'net_profit': float(net_profit),
            'profit_margin_percent': round(float(profit_margin), 2),
            'total_distance_km': float(total_distance),
            'cost_per_km': round(float(cost_per_km), 2),
            'category_breakdown': category_breakdown,
        })


@extend_schema(responses={200: OpenApiTypes.BINARY})
class ExportExpensesCSVView(views.APIView):
    """Generates and streams a CSV report of company expenses."""
    permission_classes = [IsAccountantOrAdmin]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)

        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="cargoflow_expenses_{timezone.now().strftime("%Y%m%d")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'Expense Number', 'Date', 'Category', 'Vehicle', 'Driver',
            'Trip Number', 'Amount (INR)', 'Payment Method', 'Status', 'Description'
        ])

        expenses = Expense.objects.filter(company=company).select_related('category', 'vehicle', 'driver', 'trip')
        for exp in expenses:
            writer.writerow([
                exp.expense_number,
                exp.expense_date,
                exp.category.name if exp.category else '',
                exp.vehicle.registration_number if exp.vehicle else '',
                exp.driver.full_name if exp.driver else '',
                exp.trip.trip_number if exp.trip else '',
                f"{exp.amount:.2f}",
                exp.get_payment_method_display(),
                exp.get_status_display(),
                exp.description
            ])

        return response
