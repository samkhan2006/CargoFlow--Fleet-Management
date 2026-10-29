from rest_framework import viewsets, permissions, filters
from django_filters.rest_framework import DjangoFilterBackend
from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord
from apps.maintenance.serializers import MaintenanceScheduleSerializer, MaintenanceRecordSerializer
from apps.common.permissions import IsTenantMember, IsMaintenanceOrAdmin
from apps.audit.models import log_audit_event


class MaintenanceScheduleViewSet(viewsets.ModelViewSet):
    serializer_class = MaintenanceScheduleSerializer
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['vehicle', 'is_active']
    ordering_fields = ['next_due_date', 'next_due_odometer']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsMaintenanceOrAdmin()]

    def get_queryset(self):
        tenant = getattr(self.request, 'tenant', None)
        if not tenant:
            return MaintenanceSchedule.objects.none()
        return MaintenanceSchedule.objects.filter(company=tenant).select_related('vehicle')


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
        tenant = getattr(self.request, 'tenant', None)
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
                sch.save()

        log_audit_event(self.request, 'create', 'MaintenanceRecord', record.id, {'vehicle': vehicle.registration_number, 'cost': float(record.total_cost)})

    def perform_update(self, serializer):
        record = serializer.save()
        vehicle = record.vehicle
        if record.status == 'completed' and vehicle.status == 'in_maintenance':
            vehicle.status = 'available'
            vehicle.save(update_fields=['status'])
        log_audit_event(self.request, 'update', 'MaintenanceRecord', record.id, {'status': record.status})
