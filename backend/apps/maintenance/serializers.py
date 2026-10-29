from rest_framework import serializers
from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord


class MaintenanceScheduleSerializer(serializers.ModelSerializer):
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)

    class Meta:
        model = MaintenanceSchedule
        fields = [
            'id', 'vehicle', 'vehicle_registration', 'service_title',
            'interval_km', 'last_service_odometer', 'next_due_odometer',
            'interval_months', 'last_service_date', 'next_due_date',
            'is_active', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def create(self, validated_data):
        from apps.common.permissions import resolve_tenant
        validated_data['company'] = resolve_tenant(self.context['request'])
        return super().create(validated_data)


class MaintenanceRecordSerializer(serializers.ModelSerializer):
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    service_type_display = serializers.CharField(source='get_service_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = MaintenanceRecord
        fields = [
            'id', 'record_number', 'vehicle', 'vehicle_registration',
            'schedule', 'service_type', 'service_type_display',
            'status', 'status_display', 'service_date', 'odometer',
            'workshop_name', 'mechanic_name', 'parts_cost',
            'labor_cost', 'total_cost', 'downtime_hours',
            'invoice_file', 'description', 'created_at'
        ]
        read_only_fields = ['id', 'record_number', 'created_at']

    def create(self, validated_data):
        import uuid
        from apps.common.permissions import resolve_tenant
        validated_data['company'] = resolve_tenant(self.context['request'])
        if 'record_number' not in validated_data or not validated_data['record_number']:
            validated_data['record_number'] = f"MNT-{uuid.uuid4().hex[:8].upper()}"
        return super().create(validated_data)
