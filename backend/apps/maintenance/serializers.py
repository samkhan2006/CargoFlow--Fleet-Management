from decimal import Decimal
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord, MaintenanceStatusLog
from apps.common.permissions import resolve_tenant
from apps.common.validators import validate_date_range, validate_tenant_relation


class MaintenanceStatusLogSerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)

    class Meta:
        model = MaintenanceStatusLog
        fields = [
            'id', 'from_status', 'to_status', 'changed_by', 'changed_by_name',
            'changed_at', 'notes'
        ]
        read_only_fields = ['id', 'changed_at']


class MaintenanceScheduleSerializer(serializers.ModelSerializer):
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    current_odometer = serializers.IntegerField(source='vehicle.odometer', read_only=True)
    is_overdue = serializers.SerializerMethodField()
    is_upcoming = serializers.SerializerMethodField()
    km_remaining = serializers.SerializerMethodField()
    days_remaining = serializers.SerializerMethodField()

    class Meta:
        model = MaintenanceSchedule
        fields = [
            'id', 'vehicle', 'vehicle_registration', 'current_odometer',
            'service_title', 'interval_km', 'last_service_odometer',
            'next_due_odometer', 'interval_months', 'last_service_date',
            'next_due_date', 'is_active', 'is_overdue', 'is_upcoming',
            'km_remaining', 'days_remaining', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    @extend_schema_field(serializers.BooleanField())
    def get_is_overdue(self, obj) -> bool:
        from datetime import date
        today = date.today()
        odo_overdue = obj.vehicle.odometer >= obj.next_due_odometer
        date_overdue = bool(obj.next_due_date and today > obj.next_due_date)
        return odo_overdue or date_overdue

    @extend_schema_field(serializers.BooleanField())
    def get_is_upcoming(self, obj) -> bool:
        from datetime import date
        today = date.today()
        odo_diff = obj.next_due_odometer - obj.vehicle.odometer
        odo_upcoming = 0 < odo_diff <= 1000
        date_upcoming = False
        if obj.next_due_date:
            days = (obj.next_due_date - today).days
            date_upcoming = 0 <= days <= 14
        return (odo_upcoming or date_upcoming) and not self.get_is_overdue(obj)

    @extend_schema_field(serializers.IntegerField())
    def get_km_remaining(self, obj) -> int:
        return obj.next_due_odometer - obj.vehicle.odometer

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_days_remaining(self, obj):
        from datetime import date
        if not obj.next_due_date:
            return None
        return (obj.next_due_date - date.today()).days


    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        vehicle = attrs.get('vehicle', getattr(self.instance, 'vehicle', None))
        validate_tenant_relation(vehicle, company, 'vehicle', 'vehicle')

        interval_km = attrs.get('interval_km', getattr(self.instance, 'interval_km', 10000))
        if interval_km is not None and interval_km <= 0:
            raise serializers.ValidationError({'interval_km': 'Service interval (km) must be greater than zero.'})

        interval_months = attrs.get('interval_months', getattr(self.instance, 'interval_months', 6))
        if interval_months is not None and interval_months <= 0:
            raise serializers.ValidationError({'interval_months': 'Service interval (months) must be greater than zero.'})

        last_odo = attrs.get('last_service_odometer', getattr(self.instance, 'last_service_odometer', 0))
        next_odo = attrs.get('next_due_odometer', getattr(self.instance, 'next_due_odometer', None))
        if last_odo is not None and next_odo is not None and next_odo < last_odo:
            raise serializers.ValidationError({
                'next_due_odometer': f"Next due odometer ({next_odo} km) cannot be less than last service odometer ({last_odo} km)."
            })

        last_date = attrs.get('last_service_date', getattr(self.instance, 'last_service_date', None))
        next_date = attrs.get('next_due_date', getattr(self.instance, 'next_due_date', None))
        validate_date_range(last_date, next_date, field_name='next_due_date', start_label='last service date', end_label='next due date')
        return attrs

    def create(self, validated_data):
        validated_data['company'] = resolve_tenant(self.context['request'])
        return super().create(validated_data)


class MaintenanceRecordSerializer(serializers.ModelSerializer):
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    service_type_display = serializers.CharField(source='get_service_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    status_logs = MaintenanceStatusLogSerializer(many=True, read_only=True)

    class Meta:
        model = MaintenanceRecord
        fields = [
            'id', 'record_number', 'vehicle', 'vehicle_registration',
            'schedule', 'service_type', 'service_type_display',
            'status', 'status_display', 'service_date', 'completion_date',
            'odometer', 'workshop_name', 'mechanic_name', 'parts_cost',
            'labor_cost', 'total_cost', 'downtime_hours',
            'invoice_file', 'description', 'repair_notes',
            'status_logs', 'created_at'
        ]
        read_only_fields = ['id', 'record_number', 'status_logs', 'created_at']

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        vehicle = attrs.get('vehicle', getattr(self.instance, 'vehicle', None))
        schedule = attrs.get('schedule', getattr(self.instance, 'schedule', None))
        validate_tenant_relation(vehicle, company, 'vehicle', 'vehicle')
        validate_tenant_relation(schedule, company, 'schedule', 'maintenance schedule')
        if schedule and vehicle and schedule.vehicle_id != vehicle.id:
            raise serializers.ValidationError({'schedule': 'Selected maintenance schedule belongs to a different vehicle.'})

        for cost_field in ['parts_cost', 'labor_cost', 'total_cost', 'downtime_hours']:
            val = attrs.get(cost_field)
            if val is not None and val < Decimal('0.00'):
                raise serializers.ValidationError({cost_field: f"{cost_field.replace('_', ' ').capitalize()} cannot be negative."})

        service_date = attrs.get('service_date', getattr(self.instance, 'service_date', None))
        completion_date = attrs.get('completion_date', getattr(self.instance, 'completion_date', None))
        validate_date_range(service_date, completion_date, field_name='completion_date', start_label='service date', end_label='completion date')
        return attrs

    def create(self, validated_data):
        import uuid
        validated_data['company'] = resolve_tenant(self.context['request'])
        if 'record_number' not in validated_data or not validated_data['record_number']:
            validated_data['record_number'] = f"MNT-{uuid.uuid4().hex[:8].upper()}"
        return super().create(validated_data)
