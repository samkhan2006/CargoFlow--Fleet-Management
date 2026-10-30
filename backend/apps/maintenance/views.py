from datetime import date, timedelta
from django.utils import timezone
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord
from apps.maintenance.serializers import MaintenanceScheduleSerializer, MaintenanceRecordSerializer
from apps.common.permissions import IsTenantMember, IsMaintenanceOrAdmin, resolve_tenant
from apps.audit.models import log_audit_event


class MaintenanceScheduleViewSet(viewsets.ModelViewSet):
    serializer_class = MaintenanceScheduleSerializer
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['vehicle', 'is_active']
    ordering_fields = ['next_due_date', 'next_due_odometer']

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'status_summary', 'scan_alerts']:
            return [IsTenantMember()]
        return [IsMaintenanceOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return MaintenanceSchedule.objects.none()
        return MaintenanceSchedule.objects.filter(company=tenant).select_related('vehicle')

    @action(detail=False, methods=['get'])
    def status_summary(self, request):
        """Returns categorized breakdown of maintenance schedules: overdue, upcoming, and on-schedule."""
        tenant = resolve_tenant(request)
        if not tenant:
            return Response({'total_schedules': 0, 'overdue_count': 0, 'upcoming_count': 0, 'overdue': [], 'upcoming': []})

        schedules = self.get_queryset().filter(is_active=True)
        serialized = MaintenanceScheduleSerializer(schedules, many=True).data
        overdue = [s for s in serialized if s['is_overdue']]
        upcoming = [s for s in serialized if s['is_upcoming']]

        return Response({
            'total_schedules': len(serialized),
            'overdue_count': len(overdue),
            'upcoming_count': len(upcoming),
            'overdue': overdue,
            'upcoming': upcoming,
        })

    @action(detail=False, methods=['post'])
    def scan_alerts(self, request):
        """
        Scans all maintenance schedules and compliance documents for upcoming deadlines and overdue items.
        Generates actionable notifications while preventing duplicates (suppresses repeated alerts within 7 days).
        """
        from apps.notifications.models import Notification
        from apps.vehicles.models import VehicleDocument
        from apps.drivers.models import DriverDocument
        from apps.documents.models import CompanyDocument

        tenant = resolve_tenant(request)
        if not tenant:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        today = date.today()
        seven_days_ago = timezone.now() - timedelta(days=7)
        alerts_created = []

        # 1. Maintenance schedules scan
        schedules = MaintenanceSchedule.objects.filter(company=tenant, is_active=True).select_related('vehicle')
        for sch in schedules:
            odo_overdue = sch.vehicle.odometer >= sch.next_due_odometer
            date_overdue = bool(sch.next_due_date and today > sch.next_due_date)
            is_overdue = odo_overdue or date_overdue

            odo_diff = sch.next_due_odometer - sch.vehicle.odometer
            odo_upcoming = 0 < odo_diff <= 1000
            date_upcoming = bool(sch.next_due_date and 0 <= (sch.next_due_date - today).days <= 14)
            is_upcoming = (odo_upcoming or date_upcoming) and not is_overdue

            if is_overdue or is_upcoming:
                # Deduplication check
                already_notified = Notification.objects.filter(
                    company=tenant,
                    notification_type='maintenance_due',
                    title__icontains=sch.vehicle.registration_number,
                    is_read=False,
                    created_at__gte=seven_days_ago
                ).exists()

                if not already_notified:
                    sev = 'critical' if is_overdue else 'warning'
                    reason = "Overdue" if is_overdue else "Due Soon"
                    notif = Notification.objects.create(
                        company=tenant,
                        title=f"Maintenance {reason}: {sch.vehicle.registration_number} - {sch.service_title}",
                        message=f"{sch.service_title} is {reason.lower()}! Current odometer: {sch.vehicle.odometer} km (Due: {sch.next_due_odometer} km)" + (f", Due Date: {sch.next_due_date}" if sch.next_due_date else ""),
                        notification_type='maintenance_due',
                        severity=sev,
                        link_url='/maintenance'
                    )
                    alerts_created.append({'type': 'maintenance', 'id': notif.id, 'title': notif.title})

        # 2. Compliance documents scan (expiring within 30 days)
        limit_date = today + timedelta(days=30)
        # Vehicle docs
        for vd in VehicleDocument.objects.filter(company=tenant, expiry_date__lte=limit_date).select_related('vehicle'):
            already = Notification.objects.filter(
                company=tenant,
                notification_type='document_expiry',
                title__icontains=vd.document_number,
                is_read=False,
                created_at__gte=seven_days_ago
            ).exists()
            if not already:
                days_left = (vd.expiry_date - today).days if vd.expiry_date else 0
                sev = 'critical' if days_left <= 7 else 'warning'
                notif = Notification.objects.create(
                    company=tenant,
                    title=f"Document Expiring: {vd.get_doc_type_display()} ({vd.vehicle.registration_number})",
                    message=f"Doc #{vd.document_number} for {vd.vehicle.registration_number} expires in {days_left} day(s) on {vd.expiry_date}.",
                    notification_type='document_expiry',
                    severity=sev,
                    link_url='/documents'
                )
                alerts_created.append({'type': 'vehicle_document', 'id': notif.id, 'title': notif.title})

        # Driver docs
        for dd in DriverDocument.objects.filter(company=tenant, expiry_date__lte=limit_date).select_related('driver'):
            already = Notification.objects.filter(
                company=tenant,
                notification_type='document_expiry',
                title__icontains=dd.document_number,
                is_read=False,
                created_at__gte=seven_days_ago
            ).exists()
            if not already:
                days_left = (dd.expiry_date - today).days if dd.expiry_date else 0
                sev = 'critical' if days_left <= 7 else 'warning'
                notif = Notification.objects.create(
                    company=tenant,
                    title=f"Driver Document Expiring: {dd.get_doc_type_display()} ({dd.driver.full_name})",
                    message=f"Doc #{dd.document_number} for {dd.driver.full_name} expires in {days_left} day(s) on {dd.expiry_date}.",
                    notification_type='document_expiry',
                    severity=sev,
                    link_url='/documents'
                )
                alerts_created.append({'type': 'driver_document', 'id': notif.id, 'title': notif.title})

        return Response({
            'status': 'success',
            'alerts_created_count': len(alerts_created),
            'alerts': alerts_created
        })


class MaintenanceRecordViewSet(viewsets.ModelViewSet):
    serializer_class = MaintenanceRecordSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['vehicle', 'service_type', 'status']
    search_fields = ['record_number', 'workshop_name', 'vehicle__registration_number']
    ordering_fields = ['service_date', 'total_cost', 'downtime_hours']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsMaintenanceOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return MaintenanceRecord.objects.none()
        return MaintenanceRecord.objects.filter(company=tenant).select_related('vehicle', 'schedule')

    def perform_create(self, serializer):
        record = serializer.save()
        vehicle = record.vehicle

        if record.status == 'in_progress':
            vehicle.status = 'in_maintenance'
            vehicle.save(update_fields=['status'])
        elif record.status == 'completed':
            if vehicle.status == 'in_maintenance':
                vehicle.status = 'available'
                vehicle.save(update_fields=['status'])
            # Update schedule if linked
            if record.schedule:
                sch = record.schedule
                sch.last_service_odometer = record.odometer
                sch.next_due_odometer = record.odometer + sch.interval_km
                sch.last_service_date = record.service_date
                if sch.interval_months:
                    sch.next_due_date = record.service_date + timedelta(days=sch.interval_months * 30)
                sch.save()

        log_audit_event(self.request, 'create', 'MaintenanceRecord', record.id, {'vehicle': vehicle.registration_number, 'cost': float(record.total_cost)})

    def perform_update(self, serializer):
        record = serializer.save()
        vehicle = record.vehicle
        if record.status == 'completed' and vehicle.status == 'in_maintenance':
            vehicle.status = 'available'
            vehicle.save(update_fields=['status'])
        log_audit_event(self.request, 'update', 'MaintenanceRecord', record.id, {'status': record.status})
