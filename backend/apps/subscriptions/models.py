from django.db import models
from apps.common.models import TimeStampedModel
from apps.accounts.models import Company


class Plan(TimeStampedModel):
    TIER_CHOICES = [
        ('free', 'Free / Trial'),
        ('starter', 'Starter'),
        ('pro', 'Professional'),
        ('enterprise', 'Enterprise'),
    ]

    name = models.CharField(max_length=100)
    tier = models.CharField(max_length=20, choices=TIER_CHOICES, unique=True)
    description = models.TextField(blank=True, default='')
    price_monthly = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    price_annually = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

    # Entitlement Limits
    max_vehicles = models.PositiveIntegerField(default=5)
    max_drivers = models.PositiveIntegerField(default=5)
    max_users = models.PositiveIntegerField(default=3)

    # Feature Flags
    has_live_tracking = models.BooleanField(default=True)
    has_maintenance_module = models.BooleanField(default=True)
    has_advanced_analytics = models.BooleanField(default=True)
    has_api_access = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    # Razorpay Subscriptions Plan Mapping
    razorpay_plan_id_monthly = models.CharField(
        max_length=100, blank=True, default='',
        help_text="Razorpay Plan ID for monthly billing cycle (e.g. plan_xxx)"
    )
    razorpay_plan_id_annually = models.CharField(
        max_length=100, blank=True, default='',
        help_text="Razorpay Plan ID for annual billing cycle (e.g. plan_xxx)"
    )

    class Meta:
        ordering = ['price_monthly']

    def __str__(self):
        return f"{self.name} (Tier: {self.tier})"

    def get_razorpay_plan_id(self, billing_cycle: str = 'monthly') -> str:
        if billing_cycle == 'annually':
            return self.razorpay_plan_id_annually
        return self.razorpay_plan_id_monthly

    def set_razorpay_plan_id(self, billing_cycle: str, plan_id: str):
        if billing_cycle == 'annually':
            self.razorpay_plan_id_annually = plan_id
        else:
            self.razorpay_plan_id_monthly = plan_id


class Subscription(TimeStampedModel):
    STATUS_CHOICES = [
        ('trialing', 'Trialing'),
        ('active', 'Active'),
        ('past_due', 'Past Due'),
        ('cancelled', 'Cancelled'),
        ('expired', 'Expired'),
    ]

    CYCLE_CHOICES = [
        ('monthly', 'Monthly'),
        ('annually', 'Annually'),
    ]

    company = models.OneToOneField(Company, on_delete=models.CASCADE, related_name='subscription')
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name='subscriptions')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    billing_cycle = models.CharField(max_length=20, choices=CYCLE_CHOICES, default='monthly')
    start_date = models.DateTimeField()
    end_date = models.DateTimeField()
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    gateway = models.CharField(max_length=50, default='sandbox', help_text="e.g. razorpay, stripe, sandbox")
    gateway_subscription_id = models.CharField(max_length=150, blank=True, default='')

    class Meta:
        indexes = [
            models.Index(fields=['status', 'end_date']),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.company.name} - {self.plan.name} ({self.status})"

    def is_valid(self):
        return self.status in ['active', 'trialing']


class Invoice(TimeStampedModel):
    STATUS_CHOICES = [
        ('paid', 'Paid'),
        ('pending', 'Pending'),
        ('failed', 'Failed'),
    ]

    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='invoices')
    subscription = models.ForeignKey(Subscription, on_delete=models.SET_NULL, null=True, blank=True, related_name='invoices')
    invoice_number = models.CharField(max_length=100, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=10, default='INR')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='paid')
    payment_gateway = models.CharField(max_length=50, default='sandbox')
    transaction_id = models.CharField(max_length=150, blank=True, default='')
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['status', 'created_at']),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f"Invoice {self.invoice_number} - {self.company.name} ({self.amount} {self.currency})"


class WebhookEvent(TimeStampedModel):
    GATEWAY_CHOICES = [
        ('razorpay', 'Razorpay'),
        ('stripe', 'Stripe'),
        ('sandbox', 'Sandbox / Mock'),
    ]

    event_id = models.CharField(max_length=150, unique=True, db_index=True)
    gateway = models.CharField(max_length=50, choices=GATEWAY_CHOICES, default='sandbox')
    event_type = models.CharField(max_length=100, db_index=True)
    payload = models.JSONField(default=dict)
    is_processed = models.BooleanField(default=False)
    processed_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Webhook [{self.gateway}] {self.event_type} - {self.event_id}"
