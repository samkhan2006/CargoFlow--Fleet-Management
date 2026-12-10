from decimal import Decimal
from django.utils import timezone
from rest_framework import serializers
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.common.permissions import resolve_tenant
from apps.common.validators import (
    validate_date_range, validate_latitude, validate_longitude, validate_tenant_relation
)


class VehicleDocumentSerializer(serializers.ModelSerializer):
    doc_type_display = serializers.CharField(source='get_doc_type_display', read_only=True)

    class Meta:
        model = VehicleDocument
        fields = [
            'id', 'vehicle', 'doc_type', 'doc_type_display',
            'document_number', 'issue_date', 'expiry_date',
            'document_file', 'is_verified', 'notes', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        vehicle = attrs.get('vehicle', getattr(self.instance, 'vehicle', None))
        validate_tenant_relation(vehicle, company, 'vehicle', 'vehicle')

        issue_date = attrs.get('issue_date', getattr(self.instance, 'issue_date', None))
        expiry_date = attrs.get('expiry_date', getattr(self.instance, 'expiry_date', None))
        validate_date_range(issue_date, expiry_date)
        return attrs


class VehicleSerializer(serializers.ModelSerializer):
    preferred_driver_name = serializers.CharField(source='preferred_driver.full_name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    documents = VehicleDocumentSerializer(many=True, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    vehicle_type_display = serializers.CharField(source='get_vehicle_type_display', read_only=True)
    is_active = serializers.BooleanField(default=True)
    has_gps = serializers.BooleanField(default=True)

    class Meta:
        model = Vehicle
        fields = [
            'id', 'registration_number', 'make', 'model_name', 'year',
            'vehicle_type', 'vehicle_type_display', 'fuel_type',
            'capacity_tonnes', 'odometer', 'status', 'status_display',
            'branch', 'branch_name',
            'preferred_driver', 'preferred_driver_name',
            'has_gps', 'last_latitude', 'last_longitude', 'last_location_time',
            'is_active', 'documents', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_year(self, value):
        max_year = timezone.now().year + 2
        if value < 1950 or value > max_year:
            raise serializers.ValidationError(f"Vehicle manufacturing year must be between 1950 and {max_year}.")
        return value

    def validate_capacity_tonnes(self, value):
        if value is not None and value <= Decimal('0.00'):
            raise serializers.ValidationError("Vehicle capacity must be greater than zero.")
        return value

    def validate_registration_number(self, value):
        cleaned = value.strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Registration number cannot be blank.")
        company = resolve_tenant(self.context['request'])
        qs = Vehicle.objects.filter(company=company, registration_number__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError(f"A vehicle with registration '{cleaned}' already exists in your fleet.")
        return cleaned

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        validate_tenant_relation(attrs.get('branch'), company, 'branch', 'branch')
        validate_tenant_relation(attrs.get('preferred_driver'), company, 'preferred_driver', 'preferred driver')
        validate_latitude(attrs.get('last_latitude'), 'last_latitude')
        validate_longitude(attrs.get('last_longitude'), 'last_longitude')
        return attrs
