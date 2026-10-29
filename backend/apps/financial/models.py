from django.db import models
from apps.common.models import BaseTenantModel
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip
from apps.accounts.models import User


class ExpenseCategory(BaseTenantModel):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=50)
    is_tax_deductible = models.BooleanField(default=True)
    description = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['company', 'code'], name='unique_expense_category_per_company')
        ]
        ordering = ['name']

    def __str__(self):
        return self.name


class Expense(BaseTenantModel):
    STATUS_CHOICES = [
        ('submitted', 'Submitted / Pending Approval'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
        ('reimbursed', 'Reimbursed / Settled'),
    ]

    PAYMENT_METHOD_CHOICES = [
        ('cash', 'Cash In Hand'),
        ('fuel_card', 'Fleet Fuel Card (HPCL/IOCL/BPCL)'),
        ('upi', 'UPI / QR Payment'),
        ('bank_transfer', 'Bank Wire / NEFT'),
        ('credit', 'Vendor Credit / Account'),
    ]

    expense_number = models.CharField(max_length=50, db_index=True)
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, related_name='expenses')
    trip = models.ForeignKey(Trip, on_delete=models.SET_NULL, null=True, blank=True, related_name='expenses')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.SET_NULL, null=True, blank=True, related_name='expenses')
    driver = models.ForeignKey(DriverProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='expenses')

    amount = models.DecimalField(max_digits=12, decimal_places=2, help_text="Monetary amount in INR")
    liters_fuel = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True, help_text="Fuel quantity if fuel expense")
    expense_date = models.DateField(db_index=True)
    payment_method = models.CharField(max_length=30, choices=PAYMENT_METHOD_CHOICES, default='cash')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='submitted', db_index=True)
    
    receipt_file = models.FileField(upload_to='expense_receipts/', null=True, blank=True)
    description = models.TextField(blank=True, default='')

    # Approval audit
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_expenses')
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-expense_date', '-created_at']

    def __str__(self):
        return f"{self.expense_number} - {self.category.name}: Rs.{self.amount} ({self.status})"


class RevenueRecord(BaseTenantModel):
    STATUS_CHOICES = [
        ('pending', 'Invoice Pending'),
        ('received', 'Payment Received'),
        ('overdue', 'Payment Overdue'),
    ]

    trip = models.OneToOneField(Trip, on_delete=models.SET_NULL, null=True, blank=True, related_name='revenue_record')
    customer_name = models.CharField(max_length=255)
    invoice_number = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='pending')
    received_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Revenue {self.invoice_number} ({self.customer_name}) - Rs.{self.amount}"
