import uuid
from decimal import Decimal
from rest_framework import serializers
from django.utils import timezone
from apps.trips.models import (
    Trip, RouteStop, TripIncident, ProofOfDelivery, Customer, Shipment, CompanyRoute
)
from apps.common.permissions import resolve_tenant
from apps.common.validators import (
    validate_phone_number, validate_latitude, validate_longitude, validate_tenant_relation
)


class CustomerSerializer(serializers.ModelSerializer):
    shipments_count = serializers.IntegerField(source='shipments.count', read_only=True)

    class Meta:
        model = Customer
        fields = [
            'id', 'name', 'contact_person', 'email', 'phone',
            'address', 'city', 'gst_number', 'is_active',
            'shipments_count', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def validate_phone(self, value):
        return validate_phone_number(value)

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Customer name cannot be blank.")
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        if company:
            qs = Customer.objects.filter(company=company, name__iexact=cleaned)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError(f"A customer named '{cleaned}' already exists in your company.")
        return cleaned


class RouteStopSerializer(serializers.ModelSerializer):
    stop_type_display = serializers.CharField(source='get_stop_type_display', read_only=True)
    location_name = serializers.CharField(source='stop_name', required=False, allow_blank=True)
    stop_sequence = serializers.IntegerField(source='stop_order', required=False)

    class Meta:
        model = RouteStop
        fields = [
            'id', 'trip', 'stop_order', 'stop_sequence', 'stop_name', 'location_name',
            'latitude', 'longitude', 'stop_type', 'stop_type_display',
            'scheduled_arrival', 'planned_arrival', 'actual_arrival',
            'actual_departure', 'is_completed',
            'contact_person', 'contact_phone', 'notes', 'delivery_instructions'
        ]
        read_only_fields = ['id']
        extra_kwargs = {
            'latitude': {'required': False},
            'longitude': {'required': False},
            'stop_name': {'required': False},
            'stop_order': {'required': False},
        }

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)

        # Location name alias
        if 'location_name' in data and not data.get('stop_name'):
            data['stop_name'] = data['location_name']
        if not data.get('stop_name'):
            data['stop_name'] = 'Transit Stop'

        # Stop sequence alias
        if 'stop_sequence' in data and not data.get('stop_order'):
            data['stop_order'] = data['stop_sequence']

        # Stop type mapping (e.g. delivery -> dropoff)
        if data.get('stop_type') == 'delivery':
            data['stop_type'] = 'dropoff'

        # Coordinates fallback
        if not data.get('latitude') or data.get('latitude') == '':
            data['latitude'] = '19.076000'
        if not data.get('longitude') or data.get('longitude') == '':
            data['longitude'] = '72.877400'

        return super().to_internal_value(data)

    def validate_contact_phone(self, value):
        return validate_phone_number(value)

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        trip = attrs.get('trip', getattr(self.instance, 'trip', None))
        validate_tenant_relation(trip, company, 'trip', 'trip')
        validate_latitude(attrs.get('latitude'), 'latitude')
        validate_longitude(attrs.get('longitude'), 'longitude')
        return attrs

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        ret['location_name'] = instance.stop_name
        ret['stop_sequence'] = instance.stop_order
        return ret


class ProofOfDeliverySerializer(serializers.ModelSerializer):
    stop_name = serializers.CharField(source='stop.stop_name', read_only=True)
    trip_number = serializers.CharField(source='trip.trip_number', read_only=True)

    class Meta:
        model = ProofOfDelivery
        fields = [
            'id', 'trip', 'trip_number', 'stop', 'stop_name',
            'recipient_name', 'recipient_phone', 'delivery_timestamp',
            'notes', 'signature_data', 'photo', 'latitude', 'longitude', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def validate_recipient_phone(self, value):
        return validate_phone_number(value)

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        trip = attrs.get('trip', getattr(self.instance, 'trip', None))
        stop = attrs.get('stop', getattr(self.instance, 'stop', None))
        validate_tenant_relation(trip, company, 'trip', 'trip')
        validate_tenant_relation(stop, company, 'stop', 'route stop')
        if stop and trip and stop.trip_id != trip.id:
            raise serializers.ValidationError({'stop': 'Selected stop does not belong to this trip.'})
        validate_latitude(attrs.get('latitude'), 'latitude')
        validate_longitude(attrs.get('longitude'), 'longitude')
        return attrs


class ShipmentSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    trip_number = serializers.CharField(source='trip.trip_number', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    has_pod = serializers.BooleanField(source='proof_of_delivery__isnull', read_only=True)

    class Meta:
        model = Shipment
        fields = [
            'id', 'tracking_number', 'customer', 'customer_name',
            'trip', 'trip_number', 'pickup_stop', 'delivery_stop',
            'proof_of_delivery', 'has_pod', 'status', 'status_display',
            'origin_name', 'destination_name', 'package_description',
            'weight_kg', 'quantity', 'public_tracking_token',
            'is_tracking_active', 'delivery_instructions', 'created_at'
        ]
        read_only_fields = ['id', 'public_tracking_token', 'created_at']

    def validate_tracking_number(self, value):
        cleaned = value.strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Tracking number cannot be blank.")
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        if company:
            qs = Shipment.objects.filter(company=company, tracking_number__iexact=cleaned)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError(f"Tracking number '{cleaned}' already exists in your company.")
        return cleaned

    def validate_weight_kg(self, value):
        if value is not None and value < Decimal('0.00'):
            raise serializers.ValidationError("Shipment weight cannot be negative.")
        return value

    def validate_quantity(self, value):
        if value is not None and value < 1:
            raise serializers.ValidationError("Shipment quantity must be at least 1.")
        return value

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        validate_tenant_relation(attrs.get('customer'), company, 'customer', 'customer')
        validate_tenant_relation(attrs.get('trip'), company, 'trip', 'trip')
        validate_tenant_relation(attrs.get('pickup_stop'), company, 'pickup_stop', 'pickup stop')
        validate_tenant_relation(attrs.get('delivery_stop'), company, 'delivery_stop', 'delivery stop')
        validate_tenant_relation(attrs.get('proof_of_delivery'), company, 'proof_of_delivery', 'proof of delivery')
        return attrs

    def create(self, validated_data):
        company = resolve_tenant(self.context['request'])
        validated_data['company'] = company
        if not validated_data.get('public_tracking_token'):
            validated_data['public_tracking_token'] = uuid.uuid4().hex
        return super().create(validated_data)


class PublicShipmentTrackingSerializer(serializers.ModelSerializer):
    """
    Publicly accessible tracking serializer.
    SECURITY REQUIREMENT:
    Exposes only delivery milestones and safe package metadata.
    Never exposes internal financial data, vehicle telemetry tracklogs, driver private phone or license!
    """
    carrier_name = serializers.CharField(source='company.name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    delivered_at = serializers.DateTimeField(source='proof_of_delivery.delivery_timestamp', read_only=True)
    recipient_name = serializers.CharField(source='proof_of_delivery.recipient_name', read_only=True)

    class Meta:
        model = Shipment
        fields = [
            'tracking_number', 'status', 'status_display',
            'carrier_name', 'origin_name', 'destination_name',
            'package_description', 'weight_kg', 'quantity',
            'delivered_at', 'recipient_name', 'delivery_instructions',
            'created_at'
        ]


class TripIncidentSerializer(serializers.ModelSerializer):
    incident_type_display = serializers.CharField(source='get_incident_type_display', read_only=True)
    trip_number = serializers.CharField(source='trip.trip_number', read_only=True)
    driver_name = serializers.CharField(source='trip.driver.full_name', read_only=True)

    class Meta:
        model = TripIncident
        fields = [
            'id', 'trip', 'trip_number', 'driver_name', 'incident_type', 'incident_type_display',
            'description', 'latitude', 'longitude', 'reported_at',
            'is_resolved', 'resolution_notes'
        ]
        read_only_fields = ['id', 'reported_at']
        extra_kwargs = {
            'trip': {'required': False},
            'latitude': {'required': False, 'allow_null': True},
            'longitude': {'required': False, 'allow_null': True},
        }


class TripSerializer(serializers.ModelSerializer):
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True)
    driver_phone = serializers.CharField(source='driver.phone', read_only=True)
    origin_branch_name = serializers.CharField(source='origin_branch.name', read_only=True)
    destination_branch_name = serializers.CharField(source='destination_branch.name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    stops = RouteStopSerializer(many=True, read_only=True)
    incidents = TripIncidentSerializer(many=True, read_only=True)
    proofs_of_delivery = ProofOfDeliverySerializer(many=True, read_only=True)
    shipments = ShipmentSerializer(many=True, read_only=True)

    class Meta:
        model = Trip
        fields = [
            'id', 'trip_number', 'vehicle', 'vehicle_registration',
            'driver', 'driver_name', 'driver_phone', 'status', 'status_display',
            'origin_branch', 'origin_branch_name', 'origin_name', 'origin_lat', 'origin_lng',
            'destination_branch', 'destination_branch_name', 'destination_name', 'destination_lat', 'destination_lng',
            'scheduled_departure', 'scheduled_arrival',
            'actual_departure', 'actual_arrival',
            'cargo_description', 'cargo_weight_tonnes',
            'customer', 'customer_name', 'customer_reference',
            'start_odometer', 'end_odometer', 'distance_km',
            'estimated_duration_hours', 'revenue',
            'cancellation_reason', 'delay_reason', 'notes',
            'stops', 'incidents', 'proofs_of_delivery', 'shipments',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_trip_number(self, value):
        cleaned = value.strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Trip number cannot be blank.")
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        if company:
            qs = Trip.objects.filter(company=company, trip_number__iexact=cleaned)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError(f"Trip number '{cleaned}' already exists in your company.")
        return cleaned

    def validate(self, attrs):
        vehicle = attrs.get('vehicle', getattr(self.instance, 'vehicle', None))
        driver = attrs.get('driver', getattr(self.instance, 'driver', None))
        company = resolve_tenant(self.context['request'])

        # Verify resource ownership across all company-scoped foreign keys
        validate_tenant_relation(vehicle, company, 'vehicle', 'vehicle')
        validate_tenant_relation(driver, company, 'driver', 'driver')
        validate_tenant_relation(attrs.get('origin_branch'), company, 'origin_branch', 'origin branch')
        validate_tenant_relation(attrs.get('destination_branch'), company, 'destination_branch', 'destination branch')
        validate_tenant_relation(attrs.get('customer'), company, 'customer', 'customer')

        # Coordinate & non-negative numeric checks
        validate_latitude(attrs.get('origin_lat'), 'origin_lat')
        validate_longitude(attrs.get('origin_lng'), 'origin_lng')
        validate_latitude(attrs.get('destination_lat'), 'destination_lat')
        validate_longitude(attrs.get('destination_lng'), 'destination_lng')
        for non_neg_field in ['cargo_weight_tonnes', 'distance_km', 'estimated_duration_hours', 'revenue']:
            val = attrs.get(non_neg_field)
            if val is not None and val < Decimal('0.00'):
                raise serializers.ValidationError({non_neg_field: f"{non_neg_field.replace('_', ' ').capitalize()} cannot be negative."})

        # Prevent reopening terminal trip statuses via direct PATCH/PUT
        if self.instance and 'status' in attrs:
            new_status = attrs['status']
            if self.instance.status in ['completed', 'cancelled'] and new_status != self.instance.status:
                raise serializers.ValidationError({
                    'status': f"Cannot transition a {self.instance.get_status_display()} trip back to '{new_status}'."
                })

        # Availability, licence verification and statutory compliance validation on new trips or resource reassignment
        assigned_driver = attrs.get('driver')
        assigned_vehicle = attrs.get('vehicle')
        is_new_trip = not self.instance
        driver_changed = bool(self.instance and assigned_driver and self.instance.driver_id != assigned_driver.id)
        vehicle_changed = bool(self.instance and assigned_vehicle and self.instance.vehicle_id != assigned_vehicle.id)
        today = timezone.now().date()

        # 1. Vehicle operational & compliance checks
        if is_new_trip or vehicle_changed:
            target_vehicle = assigned_vehicle or (vehicle if is_new_trip else None)
            if target_vehicle:
                # Operational status check
                if target_vehicle.status in ['in_maintenance', 'decommissioned', 'out_of_service'] or not target_vehicle.is_active:
                    raise serializers.ValidationError(
                        {"vehicle": f"Vehicle {target_vehicle.registration_number} is currently {target_vehicle.get_status_display()} and cannot be assigned."}
                    )

                # Statutory document validity & verification check
                for vdoc in target_vehicle.documents.all():
                    if vdoc.expiry_date and vdoc.expiry_date < today:
                        days_overdue = (today - vdoc.expiry_date).days
                        raise serializers.ValidationError(
                            {"vehicle": f"Vehicle {target_vehicle.registration_number} cannot be assigned to trips. Statutory document '{vdoc.get_doc_type_display()}' expired on {vdoc.expiry_date} ({days_overdue} days overdue)."}
                        )
                    if not vdoc.is_verified:
                        raise serializers.ValidationError(
                            {"vehicle": f"Vehicle {target_vehicle.registration_number} cannot be assigned to trips. Statutory document '{vdoc.get_doc_type_display()}' is pending administrative verification."}
                        )

        # 2. Driver licence verification, statutory expiry and duty status checks
        if is_new_trip or driver_changed:
            target_driver = assigned_driver or (driver if is_new_trip else None)
            if target_driver:
                # Mandatory licence verification requirement
                if getattr(target_driver, 'verification_status', None) != 'verified':
                    verif_label = target_driver.get_verification_status_display() if hasattr(target_driver, 'get_verification_status_display') else str(target_driver.verification_status)
                    raise serializers.ValidationError(
                        {"driver": f"Driver {target_driver.full_name} cannot be assigned to trips. Driving licence is {verif_label} (commercial driving requires verified credentials)."}
                    )

                # Licence expiry date check
                if target_driver.license_expiry and target_driver.license_expiry < today:
                    days_overdue = (today - target_driver.license_expiry).days
                    raise serializers.ValidationError(
                        {"driver": f"Driver {target_driver.full_name} cannot be assigned to trips. Driving licence expired on {target_driver.license_expiry} ({days_overdue} days overdue)."}
                    )

                # Operational duty status check
                unassignable_statuses = [
                    'suspended', 'inactive', 'on_leave', 'decommissioned',
                    'pending_verification', 'rejected', 'correction_required'
                ]
                if target_driver.status in unassignable_statuses or not target_driver.is_active:
                    raise serializers.ValidationError(
                        {"driver": f"Driver {target_driver.full_name} is currently {target_driver.get_status_display()} and cannot be assigned to new trips."}
                    )

                # Driver document validity check
                for ddoc in target_driver.documents.all():
                    if ddoc.expiry_date and ddoc.expiry_date < today:
                        days_overdue = (today - ddoc.expiry_date).days
                        raise serializers.ValidationError(
                            {"driver": f"Driver {target_driver.full_name} cannot be assigned to trips. Statutory document '{ddoc.get_doc_type_display()}' expired on {ddoc.expiry_date} ({days_overdue} days overdue)."}
                        )
                    if not ddoc.is_verified:
                        raise serializers.ValidationError(
                            {"driver": f"Driver {target_driver.full_name} cannot be assigned to trips. Document '{ddoc.get_doc_type_display()}' is pending administrative verification."}
                        )

        # Scheduled dates validation & Overlapping Assignment Conflict Detection
        sched_dep = attrs.get('scheduled_departure', getattr(self.instance, 'scheduled_departure', None))
        sched_arr = attrs.get('scheduled_arrival', getattr(self.instance, 'scheduled_arrival', None))

        if sched_dep and sched_arr:
            if sched_arr <= sched_dep:
                raise serializers.ValidationError(
                    {"scheduled_arrival": "Scheduled arrival must be after scheduled departure time."}
                )

            # Check for conflicting overlapping trips
            active_statuses = ['scheduled', 'assigned', 'in_progress', 'delayed']
            conflict_base = Trip.objects.filter(
                company=company,
                status__in=active_statuses,
                scheduled_departure__lt=sched_arr,
                scheduled_arrival__gt=sched_dep
            )
            if self.instance:
                conflict_base = conflict_base.exclude(id=self.instance.id)

            if vehicle:
                veh_conflict = conflict_base.filter(vehicle=vehicle).first()
                if veh_conflict:
                    raise serializers.ValidationError({
                        "vehicle": f"Conflict detected: Vehicle {vehicle.registration_number} is already assigned to trip {veh_conflict.trip_number} ({veh_conflict.scheduled_departure.strftime('%d %b %H:%M')} – {veh_conflict.scheduled_arrival.strftime('%d %b %H:%M')})."
                    })

            if driver:
                drv_conflict = conflict_base.filter(driver=driver).first()
                if drv_conflict:
                    raise serializers.ValidationError({
                        "driver": f"Conflict detected: Driver {driver.full_name} is already assigned to trip {drv_conflict.trip_number} ({drv_conflict.scheduled_departure.strftime('%d %b %H:%M')} – {drv_conflict.scheduled_arrival.strftime('%d %b %H:%M')})."
                    })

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


class CompanyRouteSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True)
    stops_count = serializers.SerializerMethodField()

    class Meta:
        model = CompanyRoute
        fields = [
            'id', 'name', 'code',
            'origin_name', 'origin_city', 'origin_state', 'origin_address',
            'origin_lat', 'origin_lng',
            'destination_name', 'destination_city', 'destination_state', 'destination_address',
            'destination_lat', 'destination_lng',
            'stops', 'stops_count',
            'polyline_coordinates',
            'distance_km', 'estimated_duration_hours',
            'route_notes', 'is_active',
            'created_by', 'created_by_name',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by']

    def get_stops_count(self, obj) -> int:
        return len(obj.stops) if isinstance(obj.stops, list) else 0

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Route name cannot be blank.")
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        if company:
            qs = CompanyRoute.objects.filter(company=company, name__iexact=cleaned)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError(f"A route named '{cleaned}' already exists in your company.")
        return cleaned

    def validate(self, attrs):
        for field in ['origin_lat', 'origin_lng', 'destination_lat', 'destination_lng']:
            val = attrs.get(field, getattr(self.instance, field, None))
            if val is None:
                raise serializers.ValidationError({field: f'{field} is required.'})
            if 'lat' in field:
                validate_latitude(val, field)
            else:
                validate_longitude(val, field)
        for non_neg_field in ['distance_km', 'estimated_duration_hours']:
            val = attrs.get(non_neg_field)
            if val is not None and val < Decimal('0.00'):
                raise serializers.ValidationError({non_neg_field: f"{non_neg_field.replace('_', ' ').capitalize()} cannot be negative."})
        return attrs
