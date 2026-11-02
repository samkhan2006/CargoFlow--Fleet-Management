from rest_framework import serializers
from apps.drivers.models import DriverProfile, DriverDocument
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import resolve_tenant


class DriverDocumentSerializer(serializers.ModelSerializer):
    doc_type_display = serializers.CharField(source='get_doc_type_display', read_only=True)

    class Meta:
        model = DriverDocument
        fields = [
            'id', 'driver', 'doc_type', 'doc_type_display',
            'document_number', 'expiry_date', 'document_file',
            'is_verified', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        request = self.context.get('request')
        if getattr(instance, 'document_file', None):
            try:
                url = instance.document_file.url
                if request is not None:
                    ret['document_file'] = request.build_absolute_uri(url)
                else:
                    ret['document_file'] = url
            except Exception:
                ret['document_file'] = None
        else:
            ret['document_file'] = None
        return ret


class DriverProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    verification_status_display = serializers.CharField(source='get_verification_status_display', read_only=True)
    verified_by = serializers.CharField(source='verified_by.get_full_name', read_only=True)
    verified_by_email = serializers.CharField(source='verified_by.email', read_only=True)
    license_category_display = serializers.CharField(source='get_license_category_display', read_only=True)
    documents = DriverDocumentSerializer(many=True, read_only=True)
    is_active = serializers.BooleanField(default=True)

    class Meta:
        model = DriverProfile
        fields = [
            'id', 'user', 'user_email', 'first_name', 'last_name', 'full_name',
            'phone', 'emergency_contact', 'license_number',
            'license_category', 'license_category_display',
            'license_expiry', 'status', 'status_display',
            'verification_status', 'verification_status_display',
            'verified_by', 'verified_by_email', 'verified_at',
            'rejection_reason', 'correction_message',
            'branch', 'branch_name',
            'experience_years', 'rating', 'total_trips_completed',
            'current_latitude', 'current_longitude', 'last_location_time',
            'decommission_reason', 'decommissioned_at',
            'is_active', 'documents', 'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at', 'total_trips_completed',
            'verification_status', 'verification_status_display',
            'verified_by', 'verified_by_email', 'verified_at',
            'rejection_reason', 'correction_message'
        ]

    def validate_license_number(self, value):
        if not value or not value.strip():
            return ''
        company = resolve_tenant(self.context['request'])
        cleaned = value.strip().upper()
        qs = DriverProfile.objects.filter(company=company, license_number__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError(f"A driver with license number '{cleaned}' already exists.")
        return cleaned

    def create(self, validated_data):
        company = resolve_tenant(self.context['request'])
        EntitlementService.check_driver_limit(company)
        validated_data['company'] = company
        return super().create(validated_data)

    def update(self, instance, validated_data):
        # If in correction_required or rejected, updating license details resets status to pending_verification
        if instance.verification_status in ['correction_required', 'rejected']:
            license_fields = ['license_number', 'license_category', 'license_expiry']
            if any(k in validated_data for k in license_fields):
                instance.verification_status = 'pending_verification'
                instance.status = 'pending_verification'
                instance.rejection_reason = ''
                instance.correction_message = ''
        return super().update(instance, validated_data)
