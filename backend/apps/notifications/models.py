from django.db import models
from apps.common.models import BaseTenantModel
from apps.accounts.models import User


class Notification(BaseTenantModel):
    TYPE_CHOICES = [
        ('trip_assigned', 'Trip Assigned'),
        ('trip_started', 'Trip Started'),
        ('trip_completed', 'Trip Completed'),
        ('delay_alert', 'Trip Delay Alert'),
        ('breakdown', 'Breakdown Incident'),
        ('expense_approval', 'Expense Status Updated'),
        ('document_expiry', 'Document Expiry Warning'),
        ('maintenance_due', 'Vehicle Maintenance Due'),
        ('subscription_limit', 'Subscription Plan Alert'),
        ('general', 'General System Notification'),
    ]

    SEVERITY_CHOICES = [
        ('info', 'Information'),
        ('success', 'Success'),
        ('warning', 'Warning'),
        ('critical', 'Critical Action Required'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True, related_name='notifications')
    title = models.CharField(max_length=200)
    message = models.TextField()
    notification_type = models.CharField(max_length=30, choices=TYPE_CHOICES, default='general')
    severity = models.CharField(max_length=20, choices=SEVERITY_CHOICES, default='info')
    is_read = models.BooleanField(default=False, db_index=True)
    link_url = models.CharField(max_length=255, blank=True, default='')

    # Lifecycle tracking & deduplication for document expiries and maintenance schedules
    document_id = models.UUIDField(null=True, blank=True, db_index=True)
    document_type = models.CharField(max_length=50, blank=True, default='', db_index=True)
    document_expiry_date = models.DateField(null=True, blank=True)
    reminder_interval = models.CharField(
        max_length=30,
        blank=True,
        default='',
        db_index=True,
        help_text="Configurable reminder milestone: 30_days, 15_days, 7_days, expired, ineligible"
    )
    is_resolved = models.BooleanField(default=False, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=['company', 'is_read']),
            models.Index(fields=['user', 'is_read']),
            models.Index(fields=['company', 'document_id', 'is_resolved']),
            models.Index(fields=['company', 'document_id', 'reminder_interval', 'is_resolved']),
            models.Index(fields=['company', 'notification_type', 'is_resolved']),
            models.Index(fields=['created_at']),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.severity.upper()}] {self.title}"


class NotificationPreference(BaseTenantModel):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='notification_preferences')

    email_enabled = models.BooleanField(default=True)
    sms_enabled = models.BooleanField(default=False)
    whatsapp_enabled = models.BooleanField(default=False)
    in_app_enabled = models.BooleanField(default=True)

    # Event Categories
    notify_trip_dispatch = models.BooleanField(default=True)
    notify_delays = models.BooleanField(default=True)
    notify_breakdowns = models.BooleanField(default=True)
    notify_pod = models.BooleanField(default=True)
    notify_maintenance = models.BooleanField(default=True)
    notify_invoices = models.BooleanField(default=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Preferences for {self.user.email}"


class NotificationLog(BaseTenantModel):
    CHANNEL_CHOICES = [
        ('email', 'Email (SMTP)'),
        ('sms', 'SMS'),
        ('whatsapp', 'WhatsApp Business'),
        ('in_app', 'In-App'),
    ]

    STATUS_CHOICES = [
        ('queued', 'Queued'),
        ('sent', 'Sent'),
        ('delivered', 'Delivered'),
        ('failed', 'Failed'),
        ('simulated', 'Simulated (Sandbox)'),
    ]

    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='delivery_logs')
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default='email')
    recipient = models.CharField(max_length=150, help_text="Email address or phone number")
    template_name = models.CharField(max_length=100)
    subject = models.CharField(max_length=255, blank=True, default='')
    content = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='sent')
    error_message = models.TextField(blank=True, default='')
    retry_count = models.PositiveIntegerField(default=0)
    provider_response_id = models.CharField(max_length=150, blank=True, default='')

    class Meta:
        indexes = [
            models.Index(fields=['status', 'retry_count']),
            models.Index(fields=['channel', 'status']),
            models.Index(fields=['created_at']),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.channel.upper()}] {self.template_name} -> {self.recipient} ({self.status})"

