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

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.severity.upper()}] {self.title}"
