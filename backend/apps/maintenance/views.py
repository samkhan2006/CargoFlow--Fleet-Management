from datetime import date, timedelta
from django.utils import timezone
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord, MaintenanceStatusLog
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
        alerts_created = []
        skipped_duplicates_count = 0
        overdue_count = 0
        upcoming_count = 0

        # 1. Maintenance schedules scan
        schedules = MaintenanceSchedule.objects.filter(company=tenant, is_active=True).select_related('vehicle')
        scanned_schedules_count = schedules.count()

        for sch in schedules:
            odo_overdue = sch.vehicle.odometer >= sch.next_due_odometer
            date_overdue = bool(sch.next_due_date and today > sch.next_due_date)
            is_overdue = odo_overdue or date_overdue

            odo_diff = sch.next_due_odometer - sch.vehicle.odometer
            odo_upcoming = 0 < odo_diff <= 1000
            date_upcoming = bool(sch.next_due_date and 0 <= (sch.next_due_date - today).days <= 14)
            is_upcoming = (odo_upcoming or date_upcoming) and not is_overdue

            if is_overdue:
                overdue_count += 1
            elif is_upcoming:
                upcoming_count += 1

            if is_overdue or is_upcoming:
                # Idempotent deduplication check
                already_notified = Notification.objects.filter(
                    company=tenant,
                    notification_type='maintenance_due',
                    document_id=sch.id,
                    is_resolved=False
                ).exists()

                if not already_notified:
                    legacy_notif = Notification.objects.filter(
                        company=tenant,
                        notification_type='maintenance_due',
                        title__icontains=sch.vehicle.registration_number,
                        message__icontains=sch.service_title,
                        is_resolved=False
                    ).first()
                    if legacy_notif:
                        legacy_notif.document_id = sch.id
                        legacy_notif.document_type = 'maintenance_schedule'
                        legacy_notif.save(update_fields=['document_id', 'document_type'])
                        already_notified = True

                if already_notified:
                    skipped_duplicates_count += 1
                else:
                    sev = 'critical' if is_overdue else 'warning'
                    reason = "Overdue" if is_overdue else "Due Soon"
                    notif = Notification.objects.create(
                        company=tenant,
                        document_id=sch.id,
                        document_type='maintenance_schedule',
                        document_expiry_date=sch.next_due_date,
                        title=f"Maintenance {reason}: {sch.vehicle.registration_number} - {sch.service_title}",
                        message=f"{sch.service_title} is {reason.lower()}! Current odometer: {sch.vehicle.odometer} km (Due: {sch.next_due_odometer} km)" + (f", Due Date: {sch.next_due_date}" if sch.next_due_date else ""),
                        notification_type='maintenance_due',
                        severity=sev,
                        link_url='/maintenance'
                    )
                    alerts_created.append({'type': 'maintenance', 'id': str(notif.id), 'title': notif.title})

        # 2. Compliance documents scan (expiring within 30 days or already expired)
        limit_date = today + timedelta(days=30)
        v_docs_qs = VehicleDocument.objects.filter(company=tenant, expiry_date__isnull=False, expiry_date__lte=limit_date).select_related('vehicle')
        d_docs_qs = DriverDocument.objects.filter(company=tenant, expiry_date__isnull=False, expiry_date__lte=limit_date).select_related('driver')
        c_docs_qs = CompanyDocument.objects.filter(company=tenant, expiry_date__isnull=False, expiry_date__lte=limit_date)

        documents_scanned_count = v_docs_qs.count() + d_docs_qs.count() + c_docs_qs.count()

        # Vehicle docs
        for vd in v_docs_qs:
            is_doc_overdue = vd.expiry_date < today
            if is_doc_overdue:
                overdue_count += 1
            else:
                upcoming_count += 1

            already = Notification.objects.filter(
                company=tenant,
                notification_type='document_expiry',
                document_id=vd.id,
                is_resolved=False
            ).exists()

            if not already:
                legacy = Notification.objects.filter(
                    company=tenant,
                    notification_type='document_expiry',
                    title__icontains=vd.document_number,
                    is_resolved=False
                ).first()
                if legacy:
                    legacy.document_id = vd.id
                    legacy.document_type = 'vehicle_document'
                    legacy.document_expiry_date = vd.expiry_date
                    legacy.save(update_fields=['document_id', 'document_type', 'document_expiry_date'])
                    already = True

            if already:
                skipped_duplicates_count += 1
            else:
                days_left = (vd.expiry_date - today).days
                sev = 'critical' if days_left <= 7 else 'warning'
                status_desc = f"expired on {vd.expiry_date}" if days_left < 0 else f"expires in {days_left} day(s) on {vd.expiry_date}"
                notif = Notification.objects.create(
                    company=tenant,
                    document_id=vd.id,
                    document_type='vehicle_document',
                    document_expiry_date=vd.expiry_date,
                    title=f"Document Expiring: {vd.get_doc_type_display()} ({vd.vehicle.registration_number})",
                    message=f"Doc #{vd.document_number} for {vd.vehicle.registration_number} {status_desc}.",
                    notification_type='document_expiry',
                    severity=sev,
                    link_url='/documents'
                )
                alerts_created.append({'type': 'vehicle_document', 'id': str(notif.id), 'title': notif.title})

        # Driver docs
        for dd in d_docs_qs:
            is_doc_overdue = dd.expiry_date < today
            if is_doc_overdue:
                overdue_count += 1
            else:
                upcoming_count += 1

            already = Notification.objects.filter(
                company=tenant,
                notification_type='document_expiry',
                document_id=dd.id,
                is_resolved=False
            ).exists()

            if not already:
                legacy = Notification.objects.filter(
                    company=tenant,
                    notification_type='document_expiry',
                    title__icontains=dd.document_number,
                    is_resolved=False
                ).first()
                if legacy:
                    legacy.document_id = dd.id
                    legacy.document_type = 'driver_document'
                    legacy.document_expiry_date = dd.expiry_date
                    legacy.save(update_fields=['document_id', 'document_type', 'document_expiry_date'])
                    already = True

            if already:
                skipped_duplicates_count += 1
            else:
                days_left = (dd.expiry_date - today).days
                sev = 'critical' if days_left <= 7 else 'warning'
                status_desc = f"expired on {dd.expiry_date}" if days_left < 0 else f"expires in {days_left} day(s) on {dd.expiry_date}"
                notif = Notification.objects.create(
                    company=tenant,
                    document_id=dd.id,
                    document_type='driver_document',
                    document_expiry_date=dd.expiry_date,
                    title=f"Driver Document Expiring: {dd.get_doc_type_display()} ({dd.driver.full_name})",
                    message=f"Doc #{dd.document_number} for {dd.driver.full_name} {status_desc}.",
                    notification_type='document_expiry',
                    severity=sev,
                    link_url='/documents'
                )
                alerts_created.append({'type': 'driver_document', 'id': str(notif.id), 'title': notif.title})

        # Company docs
        for cd in c_docs_qs:
            is_doc_overdue = cd.expiry_date < today
            if is_doc_overdue:
                overdue_count += 1
            else:
                upcoming_count += 1

            already = Notification.objects.filter(
                company=tenant,
                notification_type='document_expiry',
                document_id=cd.id,
                is_resolved=False
            ).exists()

            if not already:
                legacy = Notification.objects.filter(
                    company=tenant,
                    notification_type='document_expiry',
                    title__icontains=cd.document_number or cd.title,
                    is_resolved=False
                ).first()
                if legacy:
                    legacy.document_id = cd.id
                    legacy.document_type = 'company_document'
                    legacy.document_expiry_date = cd.expiry_date
                    legacy.save(update_fields=['document_id', 'document_type', 'document_expiry_date'])
                    already = True

            if already:
                skipped_duplicates_count += 1
            else:
                days_left = (cd.expiry_date - today).days
                sev = 'critical' if days_left <= 7 else 'warning'
                status_desc = f"expired on {cd.expiry_date}" if days_left < 0 else f"expires in {days_left} day(s) on {cd.expiry_date}"
                notif = Notification.objects.create(
                    company=tenant,
                    document_id=cd.id,
                    document_type='company_document',
                    document_expiry_date=cd.expiry_date,
                    title=f"Corporate Document Expiring: {cd.title}",
                    message=f"Corporate document '{cd.title}' (#{cd.document_number}) {status_desc}.",
                    notification_type='document_expiry',
                    severity=sev,
                    link_url='/documents'
                )
                alerts_created.append({'type': 'company_document', 'id': str(notif.id), 'title': notif.title})

        return Response({
            'status': 'success',
            'scanned_schedules': scanned_schedules_count,
            'documents_scanned': documents_scanned_count,
            'new_alerts_created': len(alerts_created),
            'alerts_created_count': len(alerts_created),
            'skipped_duplicates_count': skipped_duplicates_count,
            'overdue_count': overdue_count,
            'upcoming_count': upcoming_count,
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
        old_status = self.get_object().status
        record = serializer.save()
        vehicle = record.vehicle
        if record.status == 'in_progress':
            vehicle.status = 'in_maintenance'
            vehicle.save(update_fields=['status'])
        elif record.status == 'completed' and vehicle.status == 'in_maintenance':
            vehicle.status = 'available'
            vehicle.save(update_fields=['status'])
        elif record.status == 'cancelled' and vehicle.status == 'in_maintenance':
            vehicle.status = 'available'
            vehicle.save(update_fields=['status'])

        if old_status != record.status:
            MaintenanceStatusLog.objects.create(
                company=record.company,
                record=record,
                from_status=old_status,
                to_status=record.status,
                changed_by=self.request.user if self.request.user.is_authenticated else None,
                notes=record.description
            )
        log_audit_event(self.request, 'update', 'MaintenanceRecord', record.id, {'status': record.status})

    @action(detail=True, methods=['post'], url_path='update-status', permission_classes=[IsMaintenanceOrAdmin])
    def update_status(self, request, pk=None):
        record = self.get_object()
        new_status = request.data.get('status')
        notes = request.data.get('notes', '')

        valid_transitions = {
            'pending': ['scheduled', 'cancelled'],
            'scheduled': ['in_progress', 'cancelled'],
            'in_progress': ['completed', 'cancelled'],
            'completed': [],
            'cancelled': [],
        }

        if new_status not in dict(MaintenanceRecord.STATUS_CHOICES):
            return Response(
                {'error': f"Invalid status '{new_status}'. Allowed choices: {list(dict(MaintenanceRecord.STATUS_CHOICES).keys())}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        allowed = valid_transitions.get(record.status, [])
        if new_status not in allowed:
            return Response(
                {'error': f"Cannot transition maintenance record from '{record.status}' to '{new_status}'. Allowed next transitions: {allowed}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        old_status = record.status
        record.status = new_status
        vehicle = record.vehicle

        if new_status == 'in_progress':
            vehicle.status = 'in_maintenance'
            vehicle.save(update_fields=['status'])

        elif new_status == 'completed':
            from decimal import Decimal, InvalidOperation
            completion_date_val = request.data.get('completion_date')
            if completion_date_val:
                if isinstance(completion_date_val, str):
                    try:
                        parsed_date = date.fromisoformat(completion_date_val.split('T')[0])
                    except ValueError:
                        return Response(
                            {'completion_date': ['Invalid date format. Expected YYYY-MM-DD.']},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                    if record.service_date and parsed_date < record.service_date:
                        return Response(
                            {'completion_date': ['Completion date cannot be earlier than service date.']},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                    record.completion_date = parsed_date
                else:
                    record.completion_date = completion_date_val
            else:
                record.completion_date = date.today()

            for cost_key in ['parts_cost', 'labor_cost', 'total_cost', 'downtime_hours']:
                if cost_key in request.data and request.data[cost_key] not in [None, '']:
                    try:
                        dec_val = Decimal(str(request.data[cost_key]))
                    except (InvalidOperation, ValueError, TypeError):
                        return Response(
                            {cost_key: [f'Invalid numeric value for {cost_key}.']},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                    if dec_val < Decimal('0.00'):
                        return Response(
                            {cost_key: [f'{cost_key.replace("_", " ").capitalize()} cannot be negative.']},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                    setattr(record, cost_key, dec_val)

            if 'total_cost' not in request.data and ('parts_cost' in request.data or 'labor_cost' in request.data):
                p = Decimal(str(record.parts_cost or 0))
                l = Decimal(str(record.labor_cost or 0))
                record.total_cost = p + l

            if 'repair_notes' in request.data:
                record.repair_notes = request.data['repair_notes']

            if vehicle.status == 'in_maintenance':
                vehicle.status = 'available'
                vehicle.save(update_fields=['status'])

            # Update schedule if linked
            if record.schedule:
                sch = record.schedule
                sch.last_service_odometer = record.odometer
                sch.next_due_odometer = record.odometer + sch.interval_km
                
                base_date = record.completion_date or record.service_date
                if isinstance(base_date, str):
                    try:
                        base_date = date.fromisoformat(base_date.split('T')[0])
                    except Exception:
                        base_date = date.today()
                sch.last_service_date = base_date
                if sch.interval_months and base_date:
                    sch.next_due_date = base_date + timedelta(days=sch.interval_months * 30)
                sch.save()

        elif new_status == 'cancelled':
            if vehicle.status == 'in_maintenance':
                vehicle.status = 'available'
                vehicle.save(update_fields=['status'])

        record.save()

        # Log status transition
        MaintenanceStatusLog.objects.create(
            company=record.company,
            record=record,
            from_status=old_status,
            to_status=new_status,
            changed_by=request.user if request.user.is_authenticated else None,
            notes=notes
        )

        log_audit_event(
            request, 'status_change', 'MaintenanceRecord', record.id,
            {'from_status': old_status, 'to_status': new_status, 'notes': notes}
        )

        return Response(MaintenanceRecordSerializer(record, context={'request': request}).data)
