from rest_framework import viewsets, filters
from django_filters.rest_framework import DjangoFilterBackend
from apps.audit.models import AuditLog
from apps.audit.serializers import AuditLogSerializer
from apps.common.permissions import IsAuditorOrAdmin, resolve_tenant


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer
    permission_classes = [IsAuditorOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['action', 'resource_type']
    search_fields = ['resource_type', 'resource_id', 'user__email']
    ordering_fields = ['created_at']

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return AuditLog.objects.all().select_related('user', 'company')
        tenant = resolve_tenant(self.request)
        if not tenant:
            return AuditLog.objects.none()
        return AuditLog.objects.filter(company=tenant).select_related('user')
