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


class DriverProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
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
            'branch', 'branch_name',
            'experience_years', 'rating', 'total_trips_completed',
            'current_latitude', 'current_longitude', 'last_location_time',
            'decommission_reason', 'decommissioned_at',
            'is_active', 'documents', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'total_trips_completed']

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
