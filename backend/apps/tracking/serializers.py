from decimal import Decimal
from rest_framework import serializers
from apps.tracking.models import LocationLog, TrackingSession


class LocationLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = LocationLog
        fields = [
            'id', 'vehicle', 'driver', 'trip',
            'latitude', 'longitude', 'speed_kmh',
            'heading_degrees', 'accuracy_meters',
            'battery_level', 'source', 'is_simulated',
            'timestamp'
        ]
        read_only_fields = ['id', 'timestamp']


class IngestLocationSerializer(serializers.Serializer):
    trip_id = serializers.UUIDField(required=False, allow_null=True)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6)
    speed_kmh = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, default=Decimal('0.00'))
    heading_degrees = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, default=Decimal('0.00'))
    accuracy_meters = serializers.DecimalField(max_digits=6, decimal_places=2, required=False, default=Decimal('10.00'))
    battery_level = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=100)
    source = serializers.ChoiceField(choices=['driver_mobile', 'gps_hardware', 'simulated'], default='driver_mobile')
    is_simulated = serializers.BooleanField(default=False)

    def validate_latitude(self, value):
        if value < Decimal('-90.0') or value > Decimal('90.0'):
            raise serializers.ValidationError("Latitude must be between -90 and 90 degrees.")
        return value

    def validate_longitude(self, value):
        if value < Decimal('-180.0') or value > Decimal('180.0'):
            raise serializers.ValidationError("Longitude must be between -180 and 180 degrees.")
        return value


class LiveFleetMapItemSerializer(serializers.Serializer):
    vehicle_id = serializers.UUIDField()
    registration_number = serializers.CharField()
    make = serializers.CharField()
    model_name = serializers.CharField()
    vehicle_type = serializers.CharField()
    status = serializers.CharField()
    tracking_state = serializers.ChoiceField(choices=['live', 'stale', 'offline', 'simulated'])
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, allow_null=True)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, allow_null=True)
    speed_kmh = serializers.DecimalField(max_digits=5, decimal_places=2)
    heading_degrees = serializers.DecimalField(max_digits=5, decimal_places=2)
    last_location_time = serializers.DateTimeField(allow_null=True)
    driver_name = serializers.CharField(allow_blank=True, default='')
    driver_phone = serializers.CharField(allow_blank=True, default='')
    trip_id = serializers.UUIDField(allow_null=True, required=False)
    trip_number = serializers.CharField(allow_blank=True, default='')
    origin_name = serializers.CharField(allow_blank=True, default='')
    destination_name = serializers.CharField(allow_blank=True, default='')
