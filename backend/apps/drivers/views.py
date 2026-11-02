from django.utils import timezone
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from apps.drivers.models import DriverProfile, DriverDocument
from apps.drivers.serializers import DriverProfileSerializer, DriverDocumentSerializer
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import IsTenantMember, IsDispatcherOrAdmin, resolve_tenant
from apps.audit.models import log_audit_event


class DriverProfileViewSet(viewsets.ModelViewSet):
    serializer_class = DriverProfileSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'license_category', 'is_active']
    search_fields = ['first_name', 'last_name', 'phone', 'license_number']
    ordering_fields = ['first_name', 'rating', 'total_trips_completed', 'created_at']

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'my_profile']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return DriverProfile.objects.all().select_related('user').prefetch_related('documents')
        tenant = resolve_tenant(self.request)
        if not tenant:
            return DriverProfile.objects.none()
        return DriverProfile.objects.filter(company=tenant).select_related('user').prefetch_related('documents')

    @action(detail=False, methods=['get'])
    def my_profile(self, request):
        tenant = resolve_tenant(request)
        driver = DriverProfile.objects.filter(user=request.user, company=tenant).first()
        if not driver:
            return Response({'detail': 'No driver profile associated with this account.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(DriverProfileSerializer(driver).data)

    def perform_create(self, serializer):
        from django.db import transaction
        tenant = resolve_tenant(self.request)
        with transaction.atomic():
            EntitlementService.check_driver_limit(tenant)
            user = serializer.validated_data.get('user')
            if not user:
                phone = serializer.validated_data.get('phone')
                from apps.accounts.models import User
                matched_user = None
                if phone:
                    matched_user = User.objects.filter(company=tenant, role='driver', phone=phone, driver_profile__isnull=True).first()
                if matched_user:
                    user = matched_user

            driver = serializer.save(company=tenant, user=user)
        log_audit_event(
            self.request, 'create', 'DriverProfile', driver.id,
            {'name': driver.full_name, 'license': driver.license_number}
        )

    def perform_update(self, serializer):
        driver = serializer.save()
        log_audit_event(
            self.request, 'update', 'DriverProfile', driver.id,
            {'name': driver.full_name, 'status': driver.status}
        )

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.status = 'decommissioned'
        instance.decommissioned_at = timezone.now()
        instance.save(update_fields=['is_active', 'status', 'decommissioned_at', 'updated_at'])
        log_audit_event(self.request, 'delete', 'DriverProfile', instance.id, {'name': instance.full_name})

    @action(detail=True, methods=['post'], permission_classes=[IsDispatcherOrAdmin])
    def deactivate(self, request, pk=None):
        driver = self.get_object()
        reason = request.data.get('reason', '')
        driver.is_active = False
        driver.status = 'decommissioned'
        driver.decommission_reason = reason
        driver.decommissioned_at = timezone.now()
        driver.save(update_fields=['is_active', 'status', 'decommission_reason', 'decommissioned_at', 'updated_at'])
        log_audit_event(
            request, 'status_change', 'DriverProfile', driver.id,
            {'action': 'decommission', 'reason': reason}
        )
        return Response(DriverProfileSerializer(driver, context={'request': request}).data)

    @action(detail=True, methods=['post'], permission_classes=[IsDispatcherOrAdmin])
    def reactivate(self, request, pk=None):
        driver = self.get_object()
        driver.is_active = True
        driver.status = 'available'
        driver.decommission_reason = ''
        driver.decommissioned_at = None
        driver.save(update_fields=['is_active', 'status', 'decommission_reason', 'decommissioned_at', 'updated_at'])
        log_audit_event(
            request, 'status_change', 'DriverProfile', driver.id,
            {'action': 'reactivate'}
        )
        return Response(DriverProfileSerializer(driver, context={'request': request}).data)


class DriverDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = DriverDocumentSerializer
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['doc_type', 'is_verified', 'driver']
    ordering_fields = ['expiry_date', 'created_at']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return DriverDocument.objects.none()
        return DriverDocument.objects.filter(company=tenant).select_related('driver')

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))

    def perform_update(self, serializer):
        from apps.notifications.models import Notification
        from apps.audit.models import log_audit_event
        from django.db.models import Q

        prev_instance = serializer.instance
        prev_expiry = getattr(prev_instance, 'expiry_date', None)

        instance = serializer.save()
        new_expiry = instance.expiry_date
        file_replaced = bool('document_file' in self.request.FILES)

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
            resource_type='DriverDocument',
            resource_id=str(instance.id),
            details={
                'event': 'document_renewal_or_edit',
                'driver': instance.driver.full_name,
                'doc_type': instance.doc_type,
                'document_number': instance.document_number,
                'previous_expiry': str(prev_expiry) if prev_expiry else None,
                'new_expiry': str(new_expiry) if new_expiry else None,
                'file_replaced': file_replaced,
            }
        )
