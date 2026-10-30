from rest_framework import serializers
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.common.permissions import resolve_tenant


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

    def validate_registration_number(self, value):
        company = resolve_tenant(self.context['request'])
        cleaned = value.strip().upper()
        qs = Vehicle.objects.filter(company=company, registration_number__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError(f"A vehicle with registration '{cleaned}' already exists in your fleet.")
        return cleaned
