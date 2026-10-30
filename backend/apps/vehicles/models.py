from django.db import models
from apps.common.models import BaseTenantModel
from apps.common.validators import validate_document_file


class Vehicle(BaseTenantModel):
    STATUS_CHOICES = [
        ('available', 'Available'),
        ('on_trip', 'On Active Trip'),
        ('in_maintenance', 'In Maintenance'),
        ('out_of_service', 'Out of Service'),
        ('decommissioned', 'Decommissioned'),
    ]

    VEHICLE_TYPE_CHOICES = [
        ('heavy_truck', 'Heavy Duty Truck'),
        ('medium_truck', 'Medium Duty Truck'),
        ('container', 'Container Carrier'),
        ('tanker', 'Tanker'),
        ('trailer', 'Multi-Axle Trailer'),
        ('flatbed', 'Flatbed'),
        ('tipper', 'Tipper / Dumper'),
        ('light_commercial', 'Light Commercial Vehicle (LCV)'),
    ]

    FUEL_TYPE_CHOICES = [
        ('diesel', 'Diesel'),
        ('cng', 'CNG'),
        ('electric', 'Electric / EV'),
        ('petrol', 'Petrol'),
        ('hybrid', 'Hybrid'),
    ]

    registration_number = models.CharField(max_length=50, db_index=True)
    make = models.CharField(max_length=100)
    model_name = models.CharField(max_length=100)
    year = models.PositiveIntegerField(default=2024)
    vehicle_type = models.CharField(max_length=30, choices=VEHICLE_TYPE_CHOICES, default='heavy_truck')
    fuel_type = models.CharField(max_length=20, choices=FUEL_TYPE_CHOICES, default='diesel')
    capacity_tonnes = models.DecimalField(max_digits=6, decimal_places=2, default=20.00)
    odometer = models.PositiveIntegerField(default=0, help_text="Current odometer reading in km")
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='available')
    branch = models.ForeignKey(
        'accounts.Branch',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='vehicles'
    )
    preferred_driver = models.ForeignKey(
        'drivers.DriverProfile',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_vehicles'
    )
    has_gps = models.BooleanField(default=True)
    last_latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    last_longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    last_location_time = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'registration_number'],
                name='unique_vehicle_registration_per_company'
            )
        ]
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['company', 'is_active']),
            models.Index(fields=['registration_number']),
            models.Index(fields=['branch']),
        ]
        ordering = ['registration_number']

    def __str__(self):
        return f"{self.registration_number} - {self.make} {self.model_name}"


class VehicleDocument(BaseTenantModel):
    DOC_TYPE_CHOICES = [
        ('registration_rc', 'Registration Certificate (RC)'),
        ('insurance', 'Commercial Insurance'),
        ('fitness', 'Fitness Certificate'),
        ('national_permit', 'National / State Permit'),
        ('pollution_puc', 'Pollution Control (PUC)'),
        ('road_tax', 'Road Tax Token'),
        ('other', 'Other Document'),
    ]

    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='documents')
    doc_type = models.CharField(max_length=30, choices=DOC_TYPE_CHOICES, default='registration_rc')
    document_number = models.CharField(max_length=100)
    issue_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)
    document_file = models.FileField(upload_to='vehicle_docs/', null=True, blank=True, validators=[validate_document_file])
    is_verified = models.BooleanField(default=True)
    notes = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        indexes = [
            models.Index(fields=['vehicle', 'doc_type']),
            models.Index(fields=['expiry_date']),
        ]
        ordering = ['expiry_date']

    def __str__(self):
        return f"{self.vehicle.registration_number} - {self.get_doc_type_display()} ({self.document_number})"
