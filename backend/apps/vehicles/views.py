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
        from django.db import transaction
        tenant = resolve_tenant(self.request)
        with transaction.atomic():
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
        from apps.common.permissions import resolve_role, UserRoles
        tenant = resolve_tenant(self.request)
        if not tenant:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Active company context required.")
        vehicle = serializer.validated_data.get('vehicle')
        if vehicle and vehicle.company != tenant:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Vehicle does not belong to your company.")
        role = resolve_role(self.request)
        is_verified = False
        if role == UserRoles.COMPANY_ADMIN and 'is_verified' in self.request.data:
            is_verified = bool(self.request.data.get('is_verified'))
        serializer.save(company=tenant, is_verified=is_verified)

    def perform_update(self, serializer):
        from apps.notifications.models import Notification
        from apps.audit.models import log_audit_event
        from apps.common.permissions import resolve_role, UserRoles
        from django.db.models import Q

        prev_instance = serializer.instance
        prev_expiry = getattr(prev_instance, 'expiry_date', None)

        instance = serializer.save()
        new_expiry = instance.expiry_date
        file_replaced = bool('document_file' in self.request.FILES)

        # Uploaded replacement documents require re-verification
        if file_replaced:
            role = resolve_role(self.request)
            if role != UserRoles.COMPANY_ADMIN or not self.request.data.get('is_verified'):
                instance.is_verified = False
                instance.save(update_fields=['is_verified'])

        # Resolve/supersede existing notifications for this document
        Notification.objects.filter(
            company=instance.company,
            notification_type='document_expiry'
        ).filter(
            Q(document_id=instance.id) |
            Q(title__icontains=instance.document_number) |
            Q(message__icontains=instance.document_number)
        ).update(is_resolved=True, is_read=True)

        log_audit_event(
            request=self.request,
            action='update',
            resource_type='VehicleDocument',
            resource_id=str(instance.id),
            details={
                'event': 'document_renewal_or_edit',
                'vehicle': instance.vehicle.registration_number,
                'doc_type': instance.doc_type,
                'document_number': instance.document_number,
                'previous_expiry': str(prev_expiry) if prev_expiry else None,
                'new_expiry': str(new_expiry) if new_expiry else None,
                'file_replaced': file_replaced,
            }
        )
