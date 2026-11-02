from django.db import models
from apps.common.models import BaseTenantModel
from apps.accounts.models import User
from apps.common.validators import validate_document_file


class DriverProfile(BaseTenantModel):
    STATUS_CHOICES = [
        ('available', 'Available'),
        ('on_trip', 'On Active Trip'),
        ('on_leave', 'On Leave'),
        ('suspended', 'Suspended'),
        ('inactive', 'Inactive'),
        ('decommissioned', 'Decommissioned'),
        ('pending_verification', 'Pending Verification'),
        ('rejected', 'Licence Rejected'),
        ('correction_required', 'Correction Required'),
    ]

    VERIFICATION_STATUS_CHOICES = [
        ('pending_verification', 'Pending Verification'),
        ('verified', 'Verified'),
        ('rejected', 'Rejected'),
        ('correction_required', 'Correction Required'),
    ]

    LICENSE_CHOICES = [
        ('heavy_transport', 'Heavy Goods Vehicle (HGV / HTV)'),
        ('commercial', 'Commercial Transport (HMV)'),
        ('light_motor', 'Light Commercial (LMV-TR)'),
        ('hazardous', 'Hazardous Materials Endorsement'),
    ]

    user = models.OneToOneField(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='driver_profile'
    )
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    phone = models.CharField(max_length=50)
    emergency_contact = models.CharField(max_length=50, blank=True, default='')
    license_number = models.CharField(max_length=100, blank=True, default='')
    license_category = models.CharField(max_length=30, choices=LICENSE_CHOICES, default='heavy_transport')
    license_expiry = models.DateField(null=True, blank=True, db_index=True)
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='available')
    verification_status = models.CharField(
        max_length=30,
        choices=VERIFICATION_STATUS_CHOICES,
        default='pending_verification',
        db_index=True
    )
    verified_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_driver_profiles'
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default='')
    correction_message = models.TextField(blank=True, default='')
    branch = models.ForeignKey(
        'accounts.Branch',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='drivers'
    )
    experience_years = models.PositiveIntegerField(default=3)
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=5.00)
    total_trips_completed = models.PositiveIntegerField(default=0)
    current_latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    current_longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    last_location_time = models.DateTimeField(null=True, blank=True)
    decommission_reason = models.TextField(blank=True, default='')
    decommissioned_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'license_number'],
                condition=models.Q(license_number__isnull=False) & ~models.Q(license_number=''),
                name='unique_driver_license_per_company'
            )
        ]
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['company', 'verification_status']),
            models.Index(fields=['company', 'is_active']),
            models.Index(fields=['license_expiry']),
            models.Index(fields=['branch']),
        ]
        ordering = ['first_name', 'last_name']

    def __str__(self):
        return f"{self.first_name} {self.last_name} ({self.license_number})"

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()


class DriverDocument(BaseTenantModel):
    DOC_CHOICES = [
        ('license', 'Driver License'),
        ('license_front', 'Driver License (Front)'),
        ('license_back', 'Driver License (Back)'),
        ('medical_fitness', 'Medical Fitness Certificate'),
        ('police_verification', 'Police Clearance / Background Check'),
        ('id_proof', 'National ID (Aadhaar / Passport / SSN)'),
    ]

    driver = models.ForeignKey(DriverProfile, on_delete=models.CASCADE, related_name='documents')
    doc_type = models.CharField(max_length=30, choices=DOC_CHOICES, default='license')
    document_number = models.CharField(max_length=100)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)
    document_file = models.FileField(upload_to='driver_docs/', null=True, blank=True, validators=[validate_document_file])
    is_verified = models.BooleanField(default=True)

    class Meta:
        ordering = ['expiry_date']

    def __str__(self):
        return f"{self.driver.full_name} - {self.get_doc_type_display()}"
