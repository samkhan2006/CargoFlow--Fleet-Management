from django.db import models
from apps.common.models import TimeStampedModel
from apps.accounts.models import Company, User


class AuditLog(TimeStampedModel):
    ACTION_CHOICES = [
        ('login', 'User Login'),
        ('logout', 'User Logout'),
        ('create', 'Resource Created'),
        ('update', 'Resource Updated'),
        ('delete', 'Resource Deleted'),
        ('status_change', 'Status Changed'),
        ('approval', 'Record Approved'),
        ('rejection', 'Record Rejected'),
        ('subscription_change', 'Subscription Plan Changed'),
        ('security_event', 'Security Alert / Rate Limit'),
    ]

    company = models.ForeignKey(Company, on_delete=models.CASCADE, null=True, blank=True, related_name='audit_logs')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    action = models.CharField(max_length=30, choices=ACTION_CHOICES, default='update', db_index=True)
    resource_type = models.CharField(max_length=100, db_index=True)
    resource_id = models.CharField(max_length=100, blank=True, default='')
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    details = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        user_str = self.user.email if self.user else "System"
        return f"{self.action} on {self.resource_type} ({self.resource_id}) by {user_str}"


def log_audit_event(request, action, resource_type, resource_id="", details=None):
    """Utility function to log an audit event safely without raising exceptions."""
    try:
        user = getattr(request, 'user', None)
        if user and not user.is_authenticated:
            user = None
        company = getattr(request, 'tenant', None)
        ip = request.META.get('REMOTE_ADDR') if request else None

        AuditLog.objects.create(
            company=company,
            user=user,
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id),
            ip_address=ip,
            details=details or {}
        )
    except Exception:
        # Never break main request flow for audit logging errors
        pass
