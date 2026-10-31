from rest_framework import viewsets, permissions, status, views, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, OpenApiTypes

from apps.notifications.models import Notification, NotificationPreference, NotificationLog
from apps.notifications.serializers import (
    NotificationSerializer, NotificationPreferenceSerializer, NotificationLogSerializer
)
from apps.notifications.delivery import NotificationDispatcher
from apps.common.permissions import IsTenantMember, resolve_tenant


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsTenantMember]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        user = self.request.user
        if not tenant or not user.is_authenticated:
            return Notification.objects.none()
        from django.db.models import Q
        return Notification.objects.filter(
            company=tenant
        ).filter(
            Q(user=user) | Q(user__isnull=True)
        ).order_by('-created_at')

    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.is_read = True
        notification.save(update_fields=['is_read'])
        return Response({'status': 'success', 'message': 'Notification marked as read.'})

    @action(detail=False, methods=['post'])
    def mark_all_read(self, request):
        tenant = resolve_tenant(request)
        user = request.user
        if tenant and user.is_authenticated:
            from django.db.models import Q
            Notification.objects.filter(
                company=tenant,
                is_read=False
            ).filter(
                Q(user=user) | Q(user__isnull=True)
            ).update(is_read=True)
        return Response({'status': 'success', 'message': 'All notifications marked as read.'})


class NotificationPreferenceView(views.APIView):
    """View and update current user's multi-channel notification preferences."""
    permission_classes = [IsTenantMember]

    @extend_schema(responses={200: NotificationPreferenceSerializer})
    def get(self, request):
        company = resolve_tenant(request)
        prefs = NotificationDispatcher.get_or_create_preferences(request.user, company)
        return Response(NotificationPreferenceSerializer(prefs).data)

    @extend_schema(request=NotificationPreferenceSerializer, responses={200: NotificationPreferenceSerializer})
    def put(self, request):
        company = resolve_tenant(request)
        prefs = NotificationDispatcher.get_or_create_preferences(request.user, company)
        serializer = NotificationPreferenceSerializer(prefs, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @extend_schema(request=NotificationPreferenceSerializer, responses={200: NotificationPreferenceSerializer})
    def patch(self, request):
        return self.put(request)


class NotificationLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Audit trail of multi-channel dispatched notifications."""
    serializer_class = NotificationLogSerializer
    permission_classes = [IsTenantMember]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['channel', 'status', 'template_name']
    search_fields = ['recipient', 'subject', 'template_name']
    ordering_fields = ['created_at', 'status']

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return NotificationLog.objects.none()
        return NotificationLog.objects.filter(company=tenant).select_related('user').order_by('-created_at')

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['post'])
    def retry(self, request, pk=None):
        log_entry = self.get_object()
        log_entry.retry_count += 1
        try:
            NotificationDispatcher.dispatch(
                company=log_entry.company,
                user=log_entry.user,
                template_name=log_entry.template_name,
                subject=log_entry.subject,
                message=log_entry.content,
                recipient_email=log_entry.recipient if log_entry.channel == 'email' else None,
                recipient_phone=log_entry.recipient if log_entry.channel in ['sms', 'whatsapp'] else None,
                forced_channels=[log_entry.channel]
            )
            log_entry.status = 'sent'
            log_entry.error_message = ''
            log_entry.save(update_fields=['retry_count', 'status', 'error_message'])
            return Response({'status': 'success', 'message': f'Re-delivery attempt completed for {log_entry.recipient}'})
        except Exception as e:
            log_entry.status = 'failed'
            log_entry.error_message = str(e)
            log_entry.save(update_fields=['retry_count', 'status', 'error_message'])
            return Response({'status': 'error', 'message': f'Retry failed: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)
