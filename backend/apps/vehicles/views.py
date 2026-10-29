from rest_framework import viewsets, permissions, filters
from django_filters.rest_framework import DjangoFilterBackend
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.vehicles.serializers import VehicleSerializer, VehicleDocumentSerializer
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import IsTenantMember, IsDispatcherOrAdmin, resolve_tenant
from apps.audit.models import log_audit_event


class VehicleViewSet(viewsets.ModelViewSet):
    serializer_class = VehicleSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'vehicle_type', 'fuel_type', 'is_active', 'has_gps']
    search_fields = ['registration_number', 'make', 'model_name']
    ordering_fields = ['registration_number', 'created_at', 'odometer', 'capacity_tonnes']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Vehicle.objects.all().select_related('preferred_driver', 'company').prefetch_related('documents')
        tenant = resolve_tenant(self.request)
        if not tenant:
            return Vehicle.objects.none()
        return Vehicle.objects.filter(company=tenant).select_related('preferred_driver').prefetch_related('documents')

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        EntitlementService.check_vehicle_limit(tenant)
        vehicle = serializer.save(company=tenant)
        log_audit_event(
            self.request, 'create', 'Vehicle', vehicle.id,
            {'registration': vehicle.registration_number, 'make': vehicle.make}
        )

    def perform_update(self, serializer):
        vehicle = serializer.save()
        log_audit_event(
            self.request, 'update', 'Vehicle', vehicle.id,
            {'registration': vehicle.registration_number, 'status': vehicle.status}
        )

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.status = 'decommissioned'
        instance.save()
        log_audit_event(
            self.request, 'delete', 'Vehicle', instance.id,
            {'registration': instance.registration_number}
        )


class VehicleDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = VehicleDocumentSerializer
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['doc_type', 'is_verified', 'vehicle']
    ordering_fields = ['expiry_date', 'created_at']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return VehicleDocument.objects.none()
        return VehicleDocument.objects.filter(company=tenant).select_related('vehicle')

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))
