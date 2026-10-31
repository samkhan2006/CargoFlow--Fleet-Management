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
        tenant = resolve_tenant(self.request)
        EntitlementService.check_driver_limit(tenant)
        user = serializer.validated_data.get('user')
        if not user:
            phone = serializer.validated_data.get('phone')
            fn = serializer.validated_data.get('first_name')
            ln = serializer.validated_data.get('last_name')
            from apps.accounts.models import User
            matched_user = None
            if phone:
                matched_user = User.objects.filter(company=tenant, role='driver', phone=phone, driver_profile__isnull=True).first()
            if not matched_user and fn and ln:
                matched_user = User.objects.filter(company=tenant, role='driver', first_name__iexact=fn, last_name__iexact=ln, driver_profile__isnull=True).first()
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
        instance.status = 'inactive'
        instance.save()
        log_audit_event(self.request, 'delete', 'DriverProfile', instance.id, {'name': instance.full_name})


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
