import os
import random
from datetime import timedelta
from django.utils import timezone
from django.contrib.auth import authenticate
from rest_framework import serializers
from apps.accounts.models import User, Company, CompanyMembership, OTPVerification, TeamInvitation, Branch
from apps.common.permissions import UserRoles, resolve_tenant
from apps.common.validators import validate_phone_number, validate_latitude, validate_longitude
from apps.subscriptions.models import Plan, Subscription


def validate_image_file(file_obj, max_mb=5):
    """Validates that the uploaded file does not exceed max_mb and is JPG, PNG, or WebP."""
    if not file_obj:
        return file_obj

    if file_obj.size > max_mb * 1024 * 1024:
        raise serializers.ValidationError(f"Image file size must not exceed {max_mb}MB.")

    valid_content_types = ['image/jpeg', 'image/png', 'image/webp']
    valid_extensions = ['.jpg', '.jpeg', '.png', '.webp']

    ext = os.path.splitext(file_obj.name.lower())[1]
    content_type = getattr(file_obj, 'content_type', '').lower()

    if content_type and content_type not in valid_content_types:
        raise serializers.ValidationError("Only JPG, PNG, and WebP image formats are supported.")
    if ext not in valid_extensions:
        raise serializers.ValidationError("Only JPG, PNG, and WebP image formats are supported.")

    return file_obj


class CompanySerializer(serializers.ModelSerializer):
    logo = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = Company
        fields = [
            'id', 'name', 'slug', 'email', 'phone', 'address',
            'city', 'country', 'tax_id', 'is_active', 'logo',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_phone(self, value):
        return validate_phone_number(value)

    def validate_logo(self, value):
        if not value:
            return None
        return validate_image_file(value, max_mb=5)

    def to_internal_value(self, data):
        data = data.copy()
        if data.get('remove_logo') in [True, 'true', '1'] or data.get('logo') in ['', 'null', None]:
            data['logo'] = None
        return super().to_internal_value(data)

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        request = self.context.get('request')
        if getattr(instance, 'logo', None):
            try:
                url = instance.logo.url
                if request is not None:
                    ret['logo'] = request.build_absolute_uri(url)
                else:
                    ret['logo'] = url
            except Exception:
                ret['logo'] = None
        else:
            ret['logo'] = None
        return ret


class PlatformAdminCompanySerializer(CompanySerializer):
    vehicles_count = serializers.SerializerMethodField()
    drivers_count = serializers.SerializerMethodField()
    users_count = serializers.SerializerMethodField()
    plan_name = serializers.SerializerMethodField()
    subscription_status = serializers.SerializerMethodField()

    class Meta(CompanySerializer.Meta):
        fields = CompanySerializer.Meta.fields + [
            'vehicles_count', 'drivers_count', 'users_count', 'plan_name', 'subscription_status'
        ]

    def get_vehicles_count(self, obj):
        return obj.vehicles.count()

    def get_drivers_count(self, obj):
        return obj.driverprofiles.count()

    def get_users_count(self, obj):
        return obj.memberships.filter(is_active=True).count()

    def get_plan_name(self, obj):
        try:
            sub = getattr(obj, 'subscription', None)
            if sub and sub.plan:
                return sub.plan.name
        except Exception:
            pass
        return 'Free Plan'

    def get_subscription_status(self, obj):
        try:
            sub = getattr(obj, 'subscription', None)
            if sub:
                return sub.status
        except Exception:
            pass
        return 'active'


class UserSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source='company.name', read_only=True)
    full_name = serializers.CharField(source='get_full_name', read_only=True)
    avatar = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = [
            'id', 'email', 'first_name', 'last_name', 'full_name',
            'phone', 'role', 'company', 'company_name',
            'is_email_verified', 'is_staff', 'is_active', 'avatar',
            'preferred_language',
            'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'role', 'company', 'company_name',
            'is_email_verified', 'is_staff', 'is_active',
            'created_at', 'updated_at'
        ]

    def validate_phone(self, value):
        return validate_phone_number(value)

    def validate_avatar(self, value):
        if not value:
            return None
        return validate_image_file(value, max_mb=5)

    def to_internal_value(self, data):
        data = data.copy()
        if data.get('remove_avatar') in [True, 'true', '1'] or data.get('avatar') in ['', 'null', None]:
            data['avatar'] = None
        return super().to_internal_value(data)

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        request = self.context.get('request')
        if getattr(instance, 'avatar', None):
            try:
                url = instance.avatar.url
                if request is not None:
                    ret['avatar'] = request.build_absolute_uri(url)
                else:
                    ret['avatar'] = url
            except Exception:
                ret['avatar'] = None
        else:
            ret['avatar'] = None
        return ret


class CompanyMembershipSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    company = CompanySerializer(read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)

    class Meta:
        model = CompanyMembership
        fields = ['id', 'user', 'company', 'branch', 'branch_name', 'role', 'is_active', 'created_at']


class BranchSerializer(serializers.ModelSerializer):
    manager_name = serializers.CharField(source='manager.get_full_name', read_only=True)
    manager_email = serializers.CharField(source='manager.email', read_only=True)
    branch_type_display = serializers.CharField(source='get_branch_type_display', read_only=True)
    vehicles_count = serializers.IntegerField(source='vehicles.count', read_only=True)
    vehicle_count = serializers.IntegerField(source='vehicles.count', read_only=True)
    drivers_count = serializers.IntegerField(source='drivers.count', read_only=True)
    dock_count = serializers.IntegerField(source='dock_doors', required=False, allow_null=True)
    vehicle_capacity = serializers.IntegerField(source='capacity_vehicles', required=False, allow_null=True)

    class Meta:
        model = Branch
        fields = [
            'id', 'name', 'code', 'branch_type', 'branch_type_display',
            'manager', 'manager_name', 'manager_email',
            'phone', 'email', 'address', 'city', 'state', 'pincode',
            'latitude', 'longitude', 'capacity_vehicles', 'vehicle_capacity',
            'storage_capacity_sqft', 'dock_doors', 'dock_count', 'is_active',
            'vehicles_count', 'vehicle_count', 'drivers_count', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'vehicles_count', 'vehicle_count', 'drivers_count', 'created_at', 'updated_at']

    def to_internal_value(self, data):
        data = data.copy()
        if 'dock_count' in data and 'dock_doors' not in data:
            data['dock_doors'] = data.get('dock_count')
        if 'vehicle_capacity' in data and 'capacity_vehicles' not in data:
            data['capacity_vehicles'] = data.get('vehicle_capacity')
        if 'postal_code' in data and 'pincode' not in data:
            data['pincode'] = data.get('postal_code')
        if 'address_line1' in data and 'address' not in data:
            addr = data.get('address_line1', '')
            if data.get('address_line2'):
                addr = f"{addr}, {data['address_line2']}"
            data['address'] = addr
        return super().to_internal_value(data)

    def validate_phone(self, value):
        return validate_phone_number(value)

    def validate_code(self, value):
        company = resolve_tenant(self.context['request'])
        existing = Branch.objects.filter(company=company, code__iexact=value)
        if self.instance:
            existing = existing.exclude(id=self.instance.id)
        if existing.exists():
            raise serializers.ValidationError(f"Branch code '{value}' already exists in your company.")
        return value.upper()

    def validate(self, attrs):
        validate_latitude(attrs.get('latitude'), 'latitude')
        validate_longitude(attrs.get('longitude'), 'longitude')

        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        manager = attrs.get('manager')
        if manager and company:
            is_member = (
                CompanyMembership.objects.filter(user=manager, company=company, is_active=True).exists()
                or manager.company_id == company.id
            )
            if not is_member:
                raise serializers.ValidationError({
                    'manager': 'Selected branch manager does not belong to your company.'
                })
        return attrs

    def create(self, validated_data):
        validated_data['company'] = resolve_tenant(self.context['request'])
        return super().create(validated_data)


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    company_name = serializers.CharField(max_length=255)
    phone = serializers.CharField(max_length=50, required=False, default='')

    def validate_first_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("First name cannot be blank.")
        return cleaned

    def validate_last_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Last name cannot be blank.")
        return cleaned

    def validate_company_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Company name cannot be blank.")
        return cleaned

    def validate_phone(self, value):
        return validate_phone_number(value)

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("A user with this email address already exists.")
        return value.lower()

    def create(self, validated_data):
        email = validated_data['email']
        password = validated_data['password']
        first_name = validated_data['first_name']
        last_name = validated_data['last_name']
        company_name = validated_data['company_name']
        phone = validated_data.get('phone', '')

        # Generate unique company slug
        base_slug = company_name.lower().replace(' ', '-').replace('/', '-')
        slug = "".join([c for c in base_slug if c.isalnum() or c == '-'])
        unique_slug = slug
        counter = 1
        while Company.objects.filter(slug=unique_slug).exists():
            unique_slug = f"{slug}-{counter}"
            counter += 1

        company = Company.objects.create(
            name=company_name,
            slug=unique_slug,
            email=email,
            phone=phone
        )

        user = User.objects.create_user(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            phone=phone,
            role=UserRoles.COMPANY_ADMIN,
            company=company,
            is_email_verified=True
        )

        CompanyMembership.objects.create(
            user=user,
            company=company,
            role=UserRoles.COMPANY_ADMIN,
            is_active=True
        )

        # Automatically assign Free/Trial Plan
        from apps.subscriptions.services import EntitlementService
        EntitlementService.ensure_default_subscription(company)

        # Prepopulate standard expense categories
        from apps.financial.models import ensure_default_categories
        ensure_default_categories(company)

        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        email = attrs.get('email', '').lower()
        password = attrs.get('password')

        user = authenticate(username=email, password=password)
        if not user:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("Account is inactive. Please contact your company administrator.")

        attrs['user'] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password does not match.")
        return value


class RequestOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    purpose = serializers.ChoiceField(choices=OTPVerification.PURPOSE_CHOICES, default='registration')

    def save(self):
        email = self.validated_data['email'].lower()
        purpose = self.validated_data['purpose']

        # Invalidate existing pending OTPs
        OTPVerification.objects.filter(email=email, purpose=purpose, is_used=False).update(is_used=True)

        otp_code = f"{random.randint(100000, 999999)}"
        expires_at = timezone.now() + timedelta(minutes=10)

        otp_obj = OTPVerification.objects.create(
            email=email,
            otp_code=otp_code,
            purpose=purpose,
            expires_at=expires_at
        )
        return otp_obj


class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp_code = serializers.CharField(max_length=6)
    purpose = serializers.ChoiceField(choices=OTPVerification.PURPOSE_CHOICES, default='registration')

    def validate(self, attrs):
        email = attrs['email'].lower()
        otp_code = attrs['otp_code']
        purpose = attrs['purpose']

        otp_obj = OTPVerification.objects.filter(
            email=email,
            purpose=purpose,
            is_used=False
        ).order_by('-created_at').first()

        if not otp_obj:
            raise serializers.ValidationError("No active OTP request found for this email.")

        if not otp_obj.is_valid():
            raise serializers.ValidationError("OTP has expired or reached the maximum attempt limit.")

        otp_obj.attempts += 1
        otp_obj.save(update_fields=['attempts'])

        if otp_obj.otp_code != otp_code:
            raise serializers.ValidationError("Incorrect verification code.")

        if otp_obj.purpose != 'password_reset':
            otp_obj.is_used = True
            otp_obj.save(update_fields=['is_used'])
        attrs['otp_obj'] = otp_obj
        return attrs


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp_code = serializers.CharField(max_length=6)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        email = attrs['email'].lower()
        otp_code = attrs['otp_code']
        new_password = attrs['new_password']

        user = User.objects.filter(email=email).first()
        if not user:
            raise serializers.ValidationError("No user account found with this email.")

        otp_obj = OTPVerification.objects.filter(
            email=email,
            purpose='password_reset',
            is_used=False
        ).order_by('-created_at').first()

        if not otp_obj or not otp_obj.is_valid() or otp_obj.otp_code != otp_code:
            raise serializers.ValidationError("Invalid or expired password reset OTP.")

        otp_obj.is_used = True
        otp_obj.save(update_fields=['is_used'])
        user.set_password(new_password)
        user.save()
        attrs['user'] = user
        return attrs


class TeamInvitationSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    invited_by_name = serializers.CharField(source='invited_by.get_full_name', read_only=True)
    company_name = serializers.CharField(source='company.name', read_only=True)
    is_valid = serializers.BooleanField(read_only=True)

    class Meta:
        from apps.accounts.models import TeamInvitation
        model = TeamInvitation
        fields = [
            'id', 'email', 'role', 'role_display', 'token',
            'invited_by', 'invited_by_name', 'company_name',
            'expires_at', 'is_accepted', 'accepted_at', 'is_valid', 'created_at'
        ]
        read_only_fields = ['id', 'token', 'is_accepted', 'accepted_at', 'created_at']


class InviteTeamMemberSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=UserRoles.CHOICES)

    def validate_role(self, value):
        if value == UserRoles.SUPERADMIN:
            raise serializers.ValidationError("Platform Superadmin role cannot be assigned via company invitation.")
        return value

    def validate(self, attrs):
        email = attrs['email'].lower()
        company = self.context['company']

        # Check if active member already exists
        if CompanyMembership.objects.filter(company=company, user__email__iexact=email, is_active=True).exists():
            raise serializers.ValidationError({"email": "This user is already an active member of your company."})

        attrs['email'] = email
        return attrs


class AcceptInvitationSerializer(serializers.Serializer):
    token = serializers.CharField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8)
    phone = serializers.CharField(max_length=50, required=False, default='')

    def validate_phone(self, value):
        return validate_phone_number(value)

