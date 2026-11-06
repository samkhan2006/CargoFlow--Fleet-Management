from django.utils import timezone
from django.db import transaction
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from django_filters.rest_framework import DjangoFilterBackend
from apps.drivers.models import DriverProfile, DriverDocument
from apps.drivers.serializers import DriverProfileSerializer, DriverDocumentSerializer
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import (
    IsTenantMember, IsDispatcherOrAdmin, IsCompanyAdmin,
    resolve_tenant, resolve_role, UserRoles
)
from apps.audit.models import log_audit_event


class DriverProfileViewSet(viewsets.ModelViewSet):
    serializer_class = DriverProfileSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'verification_status', 'license_category', 'is_active']
    search_fields = ['first_name', 'last_name', 'phone', 'license_number']
    ordering_fields = ['first_name', 'rating', 'total_trips_completed', 'created_at']

    def get_permissions(self):
        if self.action in ['verify', 'reject', 'request_correction']:
            return [IsCompanyAdmin()]
        if self.action in ['list', 'retrieve', 'my_profile', 'resubmit']:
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

    @action(detail=True, methods=['post'], permission_classes=[IsCompanyAdmin])
    def verify(self, request, pk=None):
        """
        Company Administrator approves and verifies driver's commercial driving licence.
        Enables the driver for commercial trip dispatch.
        """
        driver = self.get_object()
        tenant = resolve_tenant(request)

        # 1. Tenant boundary enforcement
        if driver.company_id != tenant.id and not request.user.is_superuser:
            raise PermissionDenied("Cannot verify drivers belonging to another company.")

        # 2. Prevent self-verification
        if driver.user and driver.user.id == request.user.id:
            raise PermissionDenied("Drivers cannot verify their own licence.")

        # 3. Status checks: cannot verify inactive/decommissioned driver
        if driver.status == 'decommissioned' or not driver.is_active:
            return Response(
                {'detail': 'Cannot verify licence of an inactive or decommissioned driver.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 4. Status checks: cannot verify already verified licence
        if driver.verification_status == 'verified':
            return Response(
                {'detail': 'Driver licence is already verified.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            prev_status = driver.verification_status
            driver.verification_status = 'verified'
            # If driver was in pending/rejected/correction state, make available for dispatch
            if driver.status in ['pending_verification', 'rejected', 'correction_required']:
                driver.status = 'available'
            driver.verified_by = request.user
            driver.verified_at = timezone.now()
            driver.rejection_reason = ''
            driver.correction_message = ''
            driver.save(update_fields=[
                'verification_status', 'status', 'verified_by', 'verified_at',
                'rejection_reason', 'correction_message', 'updated_at'
            ])

            log_audit_event(
                request=request,
                action='approval',
                resource_type='DriverProfile',
                resource_id=str(driver.id),
                details={
                    'action': 'licence_verified',
                    'driver': driver.full_name,
                    'previous_status': prev_status,
                    'new_status': driver.verification_status,
                    'reviewer': request.user.email,
                    'timestamp': driver.verified_at.isoformat(),
                }
            )

        return Response(DriverProfileSerializer(driver, context={'request': request}).data)

    @action(detail=True, methods=['post'], permission_classes=[IsCompanyAdmin])
    def reject(self, request, pk=None):
        """
        Company Administrator rejects driver licence with a required reason.
        """
        driver = self.get_object()
        tenant = resolve_tenant(request)

        if driver.company_id != tenant.id and not request.user.is_superuser:
            raise PermissionDenied("Cannot review drivers belonging to another company.")

        if driver.user and driver.user.id == request.user.id:
            raise PermissionDenied("Drivers cannot review or reject their own licence.")

        if driver.status == 'decommissioned' or not driver.is_active:
            return Response(
                {'detail': 'Cannot reject licence of an inactive or decommissioned driver.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        reason = str(request.data.get('reason', '')).strip()
        if not reason:
            return Response(
                {'reason': ['A valid rejection reason is required.']},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            prev_status = driver.verification_status
            driver.verification_status = 'rejected'
            driver.status = 'rejected'
            driver.verified_by = request.user
            driver.verified_at = timezone.now()
            driver.rejection_reason = reason
            driver.correction_message = ''
            driver.save(update_fields=[
                'verification_status', 'status', 'verified_by', 'verified_at',
                'rejection_reason', 'correction_message', 'updated_at'
            ])

            log_audit_event(
                request=request,
                action='rejection',
                resource_type='DriverProfile',
                resource_id=str(driver.id),
                details={
                    'action': 'licence_rejected',
                    'driver': driver.full_name,
                    'previous_status': prev_status,
                    'new_status': driver.verification_status,
                    'reviewer': request.user.email,
                    'reason': reason,
                    'timestamp': driver.verified_at.isoformat(),
                }
            )

        return Response(DriverProfileSerializer(driver, context={'request': request}).data)

    @action(detail=True, methods=['post'], permission_classes=[IsCompanyAdmin])
    def request_correction(self, request, pk=None):
        """
        Company Administrator requests correction of licence details or documents.
        """
        driver = self.get_object()
        tenant = resolve_tenant(request)

        if driver.company_id != tenant.id and not request.user.is_superuser:
            raise PermissionDenied("Cannot review drivers belonging to another company.")

        if driver.user and driver.user.id == request.user.id:
            raise PermissionDenied("Drivers cannot review their own licence.")

        if driver.status == 'decommissioned' or not driver.is_active:
            return Response(
                {'detail': 'Cannot request correction for an inactive or decommissioned driver.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        message = str(request.data.get('message', '')).strip()
        if not message:
            return Response(
                {'message': ['A correction message explaining required changes is required.']},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            prev_status = driver.verification_status
            driver.verification_status = 'correction_required'
            driver.status = 'correction_required'
            driver.verified_by = request.user
            driver.verified_at = timezone.now()
            driver.correction_message = message
            driver.rejection_reason = ''
            driver.save(update_fields=[
                'verification_status', 'status', 'verified_by', 'verified_at',
                'rejection_reason', 'correction_message', 'updated_at'
            ])

            log_audit_event(
                request=request,
                action='status_change',
                resource_type='DriverProfile',
                resource_id=str(driver.id),
                details={
                    'action': 'licence_correction_requested',
                    'driver': driver.full_name,
                    'previous_status': prev_status,
                    'new_status': driver.verification_status,
                    'reviewer': request.user.email,
                    'message': message,
                    'timestamp': driver.verified_at.isoformat(),
                }
            )

        return Response(DriverProfileSerializer(driver, context={'request': request}).data)

    @action(detail=True, methods=['post'], permission_classes=[IsTenantMember])
    def resubmit(self, request, pk=None):
        """
        Allows driver or tenant staff to resubmit corrected licence details for review.
        """
        driver = self.get_object()
        tenant = resolve_tenant(request)

        if driver.company_id != tenant.id and not request.user.is_superuser:
            raise PermissionDenied("Cannot modify drivers belonging to another company.")

        role = resolve_role(request)
        if role == UserRoles.DRIVER and driver.user_id != request.user.id:
            raise PermissionDenied("Cannot resubmit licence for another driver.")

        if driver.verification_status not in ['correction_required', 'rejected', 'pending_verification']:
            return Response(
                {'detail': f"Cannot resubmit driver licence currently in '{driver.get_verification_status_display()}' state."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            prev_status = driver.verification_status
            driver.verification_status = 'pending_verification'
            driver.status = 'pending_verification'
            driver.rejection_reason = ''
            driver.correction_message = ''
            driver.save(update_fields=[
                'verification_status', 'status', 'rejection_reason', 'correction_message', 'updated_at'
            ])

            log_audit_event(
                request=request,
                action='status_change',
                resource_type='DriverProfile',
                resource_id=str(driver.id),
                details={
                    'action': 'licence_resubmitted',
                    'driver': driver.full_name,
                    'previous_status': prev_status,
                    'new_status': 'pending_verification',
                    'user': request.user.email,
                }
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
        from apps.common.permissions import resolve_role, UserRoles
        tenant = resolve_tenant(self.request)
        if not tenant:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Active company context required.")
        driver = serializer.validated_data.get('driver')
        if driver and driver.company != tenant:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Driver does not belong to your company.")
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
