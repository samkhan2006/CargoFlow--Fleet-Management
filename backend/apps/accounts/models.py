import uuid
from datetime import timedelta
from django.db import models
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager
from django.utils import timezone
from apps.common.models import TimeStampedModel
from apps.common.permissions import UserRoles


class Company(TimeStampedModel):
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True)
    email = models.EmailField(blank=True, default='')
    phone = models.CharField(max_length=50, blank=True, default='')
    address = models.TextField(blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='')
    country = models.CharField(max_length=100, default='India')
    tax_id = models.CharField(max_length=50, blank=True, default='', help_text="GST / Tax Identification Number")
    is_active = models.BooleanField(default=True)
    logo = models.ImageField(upload_to='company_logos/', null=True, blank=True)

    class Meta:
        verbose_name_plural = 'Companies'
        ordering = ['name']

    def __str__(self):
        return self.name


class Branch(TimeStampedModel):
    BRANCH_TYPE_CHOICES = [
        ('hub_depot', 'Central Transport Hub / Depot'),
        ('branch_office', 'Regional Branch Office'),
        ('warehouse', 'Fulfillment / Storage Warehouse'),
        ('service_center', 'Fleet Workshop & Service Yard'),
    ]

    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='branches', db_index=True)
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=50, db_index=True)
    branch_type = models.CharField(max_length=30, choices=BRANCH_TYPE_CHOICES, default='branch_office')
    manager = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='managed_branches'
    )
    phone = models.CharField(max_length=50, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    address = models.TextField(blank=True, default='')
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100, blank=True, default='')
    pincode = models.CharField(max_length=20, blank=True, default='')
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    capacity_vehicles = models.PositiveIntegerField(default=20)
    storage_capacity_sqft = models.PositiveIntegerField(default=0, null=True, blank=True)
    dock_doors = models.PositiveIntegerField(default=4, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['company', 'code'], name='unique_branch_code_per_company')
        ]
        ordering = ['city', 'name']

    def __str__(self):
        return f"{self.name} ({self.code}) - {self.city}"


class CustomUserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('The Email field must be set')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('role', UserRoles.SUPERADMIN)
        extra_fields.setdefault('is_email_verified', True)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin, TimeStampedModel):
    email = models.EmailField(unique=True, db_index=True)
    first_name = models.CharField(max_length=150, blank=True, default='')
    last_name = models.CharField(max_length=150, blank=True, default='')
    phone = models.CharField(max_length=50, blank=True, default='')
    role = models.CharField(
        max_length=30,
        choices=UserRoles.CHOICES,
        default=UserRoles.COMPANY_ADMIN
    )
    company = models.ForeignKey(
        Company,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='primary_users'
    )
    is_email_verified = models.BooleanField(default=False)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    avatar = models.ImageField(upload_to='avatars/', null=True, blank=True)
    preferred_language = models.CharField(
        max_length=10,
        choices=[('en', 'English'), ('hi', 'Hindi'), ('mr', 'Marathi')],
        default='en'
    )

    objects = CustomUserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['first_name', 'last_name']

    class Meta:
        ordering = ['email']

    def __str__(self):
        return f"{self.email} ({self.get_full_name() or self.role})"

    def get_full_name(self):
        full_name = f"{self.first_name} {self.last_name}".strip()
        return full_name if full_name else self.email

    def get_short_name(self):
        return self.first_name or self.email


class CompanyMembership(TimeStampedModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='memberships')
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='memberships')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name='members')
    role = models.CharField(max_length=30, choices=UserRoles.CHOICES, default=UserRoles.COMPANY_ADMIN)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = ('user', 'company')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.email} - {self.company.name} ({self.role})"


class OTPVerification(TimeStampedModel):
    PURPOSE_CHOICES = [
        ('registration', 'Registration Verification'),
        ('password_reset', 'Password Reset'),
        ('login_2fa', 'Login Two-Factor Auth'),
    ]

    email = models.EmailField(db_index=True)
    otp_code = models.CharField(max_length=6)
    purpose = models.CharField(max_length=30, choices=PURPOSE_CHOICES, default='registration')
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)
    attempts = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['-created_at']

    def is_valid(self):
        return not self.is_used and timezone.now() < self.expires_at and self.attempts < 5


class TeamInvitation(TimeStampedModel):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='invitations')
    email = models.EmailField(db_index=True)
    role = models.CharField(max_length=30, choices=UserRoles.CHOICES)
    token = models.CharField(max_length=64, unique=True, db_index=True)
    invited_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='sent_invitations')
    expires_at = models.DateTimeField()
    is_accepted = models.BooleanField(default=False)
    accepted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Invite for {self.email} -> {self.company.name} as {self.role}"

    def is_valid(self):
        return not self.is_accepted and timezone.now() < self.expires_at

