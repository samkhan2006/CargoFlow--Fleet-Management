from decimal import Decimal
from django.db import models
from apps.common.models import BaseTenantModel
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip
from apps.accounts.models import User
from apps.common.validators import validate_document_file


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


DEFAULT_EXPENSE_CATEGORIES = [
    ('Fuel (Diesel)', 'FUEL', True, 'Diesel refilling across national highways'),
    ('Toll & Highway FASTag', 'TOLL', True, 'National highway authority FASTag toll debits'),
    ('Driver Trip Allowance', 'ALLOWANCE', True, 'Driver daily food, halt, and loading allowance'),
    ('Emergency Repairs', 'REPAIR', True, 'En-route tire punctures, welding, minor parts'),
    ('Border Taxes & Green Cess', 'TAX_CESS', True, 'Interstate border permits and statutory fees'),
    ('Loading & Unloading Hamali', 'LOADING', True, 'Warehouse labor charges'),
    ('Vehicle Maintenance & Spares', 'MAINTENANCE', True, 'Scheduled maintenance and replacement parts'),
    ('Insurance & Road Tax', 'INSURANCE', True, 'Annual commercial vehicle insurance premium and fitness'),
    ('Office & Administrative', 'OFFICE', False, 'Stationery, depot maintenance, internet and office supplies'),
    ('Miscellaneous / Other', 'MISC', False, 'General operational expenses'),
]


def ensure_default_categories(company):
    """
    Populates predefined expense categories for a company without duplicates.
    """
    if not company:
        return []
    cats = []
    for name, code, is_tax, desc in DEFAULT_EXPENSE_CATEGORIES:
        cat, _ = ExpenseCategory.objects.get_or_create(
            company=company,
            code=code,
            defaults={
                'name': name,
                'is_tax_deductible': is_tax,
                'description': desc
            }
        )
        cats.append(cat)
    return cats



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
    
    receipt_file = models.FileField(upload_to='expense_receipts/', null=True, blank=True, validators=[validate_document_file])
    description = models.TextField(blank=True, default='')

    # Approval audit
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_expenses')
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default='')

    class Meta:
        indexes = [
            models.Index(fields=['company', 'expense_date']),
            models.Index(fields=['company', 'status']),
            models.Index(fields=['category', 'expense_date']),
        ]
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


class FuelEntry(BaseTenantModel):
    PAYMENT_METHOD_CHOICES = [
        ('fuel_card', 'Fleet Fuel Card (HPCL/IOCL/BPCL)'),
        ('cash', 'Cash'),
        ('upi', 'UPI / Fastag / QR'),
        ('credit', 'Station Credit / Account'),
        ('company_card', 'Corporate Credit Card'),
    ]

    FUEL_TYPE_CHOICES = [
        ('diesel', 'Diesel'),
        ('petrol', 'Petrol'),
        ('cng', 'CNG'),
        ('electric', 'Electric (kWh)'),
        ('adblue', 'AdBlue / DEF'),
    ]

    entry_number = models.CharField(max_length=50, db_index=True)
    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='fuel_entries')
    driver = models.ForeignKey(DriverProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='fuel_entries')
    trip = models.ForeignKey(Trip, on_delete=models.SET_NULL, null=True, blank=True, related_name='fuel_entries')

    fuel_date = models.DateField(db_index=True)
    fuel_type = models.CharField(max_length=20, choices=FUEL_TYPE_CHOICES, default='diesel')
    quantity_litres = models.DecimalField(max_digits=10, decimal_places=2, help_text="Volume in Litres or kg or kWh")
    price_per_litre = models.DecimalField(max_digits=10, decimal_places=2, help_text="Unit price in INR")
    total_cost = models.DecimalField(max_digits=12, decimal_places=2, help_text="Total refuelling expense")

    odometer = models.PositiveIntegerField(help_text="Current vehicle odometer reading in km")
    fuel_station = models.CharField(max_length=200, help_text="Station name or highway location")
    station_vendor = models.CharField(max_length=100, blank=True, default='', help_text="e.g. IndianOil, Bharat Petroleum, HPCL, Shell")
    payment_method = models.CharField(max_length=30, choices=PAYMENT_METHOD_CHOICES, default='fuel_card')
    is_full_tank = models.BooleanField(default=True, help_text="Refilled to full capacity (enables efficiency calculation)")
    receipt_number = models.CharField(max_length=100, blank=True, default='')
    receipt_file = models.FileField(upload_to='fuel_receipts/', null=True, blank=True, validators=[validate_document_file])
    notes = models.TextField(blank=True, default='')

    # Computed metrics
    km_per_litre = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True, help_text="Fuel efficiency since last full tank")
    cost_per_km = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True, help_text="Fuel cost per km driven")
    is_unusual_consumption = models.BooleanField(default=False, help_text="Flagged if efficiency deviates significantly from vehicle norm")

    class Meta:
        indexes = [
            models.Index(fields=['company', 'fuel_date']),
            models.Index(fields=['vehicle', 'fuel_date']),
            models.Index(fields=['is_unusual_consumption']),
        ]
        ordering = ['-fuel_date', '-odometer', '-created_at']

    def __str__(self):
        return f"{self.entry_number} - {self.vehicle.registration_number}: {self.quantity_litres}L @ Rs.{self.total_cost}"

    def calculate_efficiency(self):
        """
        Calculates fuel economy (km/L) and cost/km relative to the preceding refuelling log.
        """
        previous_entry = FuelEntry.objects.filter(
            company=self.company,
            vehicle=self.vehicle,
            odometer__lt=self.odometer,
        ).order_by('-odometer').first()

        if previous_entry and previous_entry.is_full_tank and self.is_full_tank:
            distance = self.odometer - previous_entry.odometer
            if distance > 0 and self.quantity_litres > 0:
                calc_km_l = round(distance / float(self.quantity_litres), 2)
                self.km_per_litre = Decimal(str(calc_km_l))
                if self.total_cost and self.total_cost > 0:
                    calc_cost_km = round(float(self.total_cost) / distance, 2)
                    self.cost_per_km = Decimal(str(calc_cost_km))

                if self.km_per_litre < Decimal('2.20') or self.km_per_litre > Decimal('8.00'):
                    self.is_unusual_consumption = True

