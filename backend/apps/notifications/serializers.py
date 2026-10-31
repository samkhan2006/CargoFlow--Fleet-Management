from rest_framework import serializers
from apps.notifications.models import Notification, NotificationPreference, NotificationLog


class NotificationSerializer(serializers.ModelSerializer):
    notification_type_display = serializers.CharField(source='get_notification_type_display', read_only=True)
    severity_display = serializers.CharField(source='get_severity_display', read_only=True)

    class Meta:
        model = Notification
        fields = [
            'id', 'title', 'message', 'notification_type',
            'notification_type_display', 'severity', 'severity_display',
            'is_read', 'link_url', 'document_id', 'document_type',
            'document_expiry_date', 'is_resolved', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            'id', 'email_enabled', 'sms_enabled', 'whatsapp_enabled', 'in_app_enabled',
            'notify_trip_dispatch', 'notify_delays', 'notify_breakdowns',
            'notify_pod', 'notify_maintenance', 'notify_invoices'
        ]
        read_only_fields = ['id']


class NotificationLogSerializer(serializers.ModelSerializer):
    channel_display = serializers.CharField(source='get_channel_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = NotificationLog
        fields = [
            'id', 'user', 'user_email', 'channel', 'channel_display',
            'recipient', 'template_name', 'subject', 'content',
            'status', 'status_display', 'error_message', 'retry_count',
            'provider_response_id', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']
