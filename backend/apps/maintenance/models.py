from django.db import models
from apps.common.models import BaseTenantModel
from apps.common.validators import validate_document_file
from apps.vehicles.models import Vehicle


class MaintenanceSchedule(BaseTenantModel):
    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='maintenance_schedules')
    service_title = models.CharField(max_length=200)
    interval_km = models.PositiveIntegerField(default=10000, help_text="Service every X kilometers")
    last_service_odometer = models.PositiveIntegerField(default=0)
    next_due_odometer = models.PositiveIntegerField(default=10000)
    interval_months = models.PositiveIntegerField(default=6, help_text="Service every X months")
    last_service_date = models.DateField(null=True, blank=True)
    next_due_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        indexes = [
            models.Index(fields=['company', 'is_active']),
            models.Index(fields=['vehicle', 'is_active']),
            models.Index(fields=['next_due_date']),
            models.Index(fields=['next_due_odometer']),
        ]
        ordering = ['next_due_date', 'next_due_odometer']

    def __str__(self):
        return f"{self.vehicle.registration_number} - {self.service_title} (Due: {self.next_due_odometer} km)"


class MaintenanceRecord(BaseTenantModel):
    SERVICE_TYPE_CHOICES = [
        ('preventive', 'Routine Preventive Service'),
        ('breakdown_repair', 'Emergency Breakdown Repair'),
        ('inspection', 'Safety & Statutory Inspection'),
        ('tire_replacement', 'Tire Replacement & Balancing'),
        ('battery_electrical', 'Battery & Electrical Repair'),
        ('bodywork_accidental', 'Bodywork & Accidental Repair'),
    ]

    STATUS_CHOICES = [
        ('pending', 'Pending / Under Review'),
        ('scheduled', 'Scheduled'),
        ('in_progress', 'Work In Progress'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    record_number = models.CharField(max_length=50, db_index=True)
    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='maintenance_records')
    schedule = models.ForeignKey(MaintenanceSchedule, on_delete=models.SET_NULL, null=True, blank=True, related_name='records')
    service_type = models.CharField(max_length=30, choices=SERVICE_TYPE_CHOICES, default='preventive')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='scheduled')
    
    service_date = models.DateField()
    completion_date = models.DateField(null=True, blank=True)
    odometer = models.PositiveIntegerField(help_text="Odometer at time of service")
    workshop_name = models.CharField(max_length=255)
    mechanic_name = models.CharField(max_length=150, blank=True, default='')

    parts_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    labor_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    total_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    downtime_hours = models.DecimalField(max_digits=6, decimal_places=2, default=0.00, help_text="Hours vehicle was out of operation")

    invoice_file = models.FileField(upload_to='maintenance_invoices/', null=True, blank=True, validators=[validate_document_file])
    description = models.TextField(blank=True, default='')
    repair_notes = models.TextField(blank=True, default='')

    class Meta:
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['vehicle', 'service_date']),
        ]
        ordering = ['-service_date', '-created_at']

    def __str__(self):
        return f"{self.record_number} - {self.vehicle.registration_number} ({self.service_type})"


class MaintenanceStatusLog(BaseTenantModel):
    record = models.ForeignKey(MaintenanceRecord, on_delete=models.CASCADE, related_name='status_logs')
    from_status = models.CharField(max_length=30)
    to_status = models.CharField(max_length=30)
    changed_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True, related_name='maintenance_status_changes')
    changed_at = models.DateTimeField(auto_now_add=True)
    notes = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-changed_at']

    def __str__(self):
        return f"{self.record.record_number}: {self.from_status} -> {self.to_status} at {self.changed_at}"
