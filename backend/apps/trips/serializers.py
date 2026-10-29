from rest_framework import serializers
from django.utils import timezone
from apps.trips.models import Trip, RouteStop, TripIncident
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.common.permissions import resolve_tenant


class RouteStopSerializer(serializers.ModelSerializer):
    stop_type_display = serializers.CharField(source='get_stop_type_display', read_only=True)

    class Meta:
        model = RouteStop
        fields = [
            'id', 'trip', 'stop_order', 'stop_name',
            'latitude', 'longitude', 'stop_type', 'stop_type_display',
            'scheduled_arrival', 'actual_arrival', 'is_completed'
        ]
        read_only_fields = ['id']


class TripIncidentSerializer(serializers.ModelSerializer):
    incident_type_display = serializers.CharField(source='get_incident_type_display', read_only=True)

    class Meta:
        model = TripIncident
        fields = [
            'id', 'trip', 'incident_type', 'incident_type_display',
            'description', 'latitude', 'longitude', 'reported_at',
            'is_resolved', 'resolution_notes'
        ]
        read_only_fields = ['id', 'trip', 'reported_at']


class TripSerializer(serializers.ModelSerializer):
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    stops = RouteStopSerializer(many=True, read_only=True)
    incidents = TripIncidentSerializer(many=True, read_only=True)

    class Meta:
        model = Trip
        fields = [
            'id', 'trip_number', 'vehicle', 'vehicle_registration',
            'driver', 'driver_name', 'status', 'status_display',
            'origin_name', 'origin_lat', 'origin_lng',
            'destination_name', 'destination_lat', 'destination_lng',
            'scheduled_departure', 'scheduled_arrival',
            'actual_departure', 'actual_arrival',
            'cargo_description', 'cargo_weight_tonnes',
            'customer_name', 'customer_reference',
            'start_odometer', 'end_odometer', 'distance_km',
            'estimated_duration_hours', 'revenue',
            'cancellation_reason', 'delay_reason', 'notes',
            'stops', 'incidents', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        vehicle = attrs.get('vehicle', getattr(self.instance, 'vehicle', None))
        driver = attrs.get('driver', getattr(self.instance, 'driver', None))
        company = resolve_tenant(self.context['request'])

        # Verify resource ownership
        if vehicle and vehicle.company_id != company.id:
            raise serializers.ValidationError({"vehicle": "Selected vehicle does not belong to your company."})
        if driver and driver.company_id != company.id:
            raise serializers.ValidationError({"driver": "Selected driver does not belong to your company."})

        # Availability validation on new trips or assignments
        if not self.instance:
            if vehicle and vehicle.status in ['in_maintenance', 'decommissioned', 'out_of_service']:
                raise serializers.ValidationError(
                    {"vehicle": f"Vehicle {vehicle.registration_number} is currently {vehicle.get_status_display()} and cannot be assigned."}
                )
            if driver and driver.status in ['suspended', 'inactive', 'on_leave']:
                raise serializers.ValidationError(
                    {"driver": f"Driver {driver.full_name} is currently {driver.get_status_display()} and cannot be assigned."}
                )

        # Odometer validation
        start_odo = attrs.get('start_odometer', getattr(self.instance, 'start_odometer', None))
        end_odo = attrs.get('end_odometer', getattr(self.instance, 'end_odometer', None))

        if start_odo is not None and end_odo is not None:
            if end_odo < start_odo:
                raise serializers.ValidationError(
                    {"end_odometer": f"End odometer ({end_odo} km) cannot be less than start odometer ({start_odo} km)."}
                )

        return attrs

    def create(self, validated_data):
        company = resolve_tenant(self.context['request'])
        validated_data['company'] = company
        
        # If no start odometer specified, default from vehicle's current odometer
        if 'start_odometer' not in validated_data or validated_data['start_odometer'] is None:
            validated_data['start_odometer'] = validated_data['vehicle'].odometer

        return super().create(validated_data)
