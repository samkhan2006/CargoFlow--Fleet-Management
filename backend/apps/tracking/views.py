from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework import views, status, permissions
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.response import Response

from apps.tracking.models import LocationLog, TrackingSession
from apps.tracking.serializers import (
    LocationLogSerializer, IngestLocationSerializer, LiveFleetMapItemSerializer
)
from apps.tracking.services import SimulationService
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import IsTenantMember, resolve_tenant, resolve_role, UserRoles
from drf_spectacular.utils import extend_schema, OpenApiTypes


class LiveFleetMapView(views.APIView):
    """
    Returns live positions, trip contexts, and status indicators
    (live, stale, offline, simulated) for all vehicles in the tenant fleet.
    """
    permission_classes = [IsTenantMember]
    serializer_class = LiveFleetMapItemSerializer

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response([])

        EntitlementService.check_live_tracking_allowed(company)

        vehicles = Vehicle.objects.filter(company=company, is_active=True).select_related('preferred_driver')

        # Driver scoping: drivers are restricted to their currently assigned vehicle
        role = resolve_role(request)
        if role == UserRoles.DRIVER:
            driver = DriverProfile.objects.filter(user=request.user, company=company).first()
            if not driver:
                return Response([])
            assigned_trip = Trip.objects.filter(
                company=company,
                driver=driver,
                status__in=['in_progress', 'delayed', 'scheduled', 'assigned']
            ).select_related('vehicle').first()

            assigned_vehicle_ids = []
            if assigned_trip and assigned_trip.vehicle_id:
                assigned_vehicle_ids.append(assigned_trip.vehicle_id)
            else:
                pref_v = Vehicle.objects.filter(company=company, preferred_driver=driver).first()
                if pref_v:
                    assigned_vehicle_ids.append(pref_v.id)

            if not assigned_vehicle_ids:
                return Response([])
            vehicles = vehicles.filter(id__in=assigned_vehicle_ids)
        
        # Prefetch active trips for these vehicles
        active_trips = {
            t.vehicle_id: t for t in Trip.objects.filter(
                company=company,
                status__in=['in_progress', 'delayed']
            ).select_related('driver')
        }

        now = timezone.now()
        freshness_threshold = now - timedelta(minutes=15)
        results = []

        for v in vehicles:
            active_trip = active_trips.get(v.id)
            
            # Determine tracking state
            tracking_state = 'offline'
            if v.last_latitude is not None and v.last_longitude is not None and v.last_location_time:
                if v.last_location_time >= freshness_threshold:
                    # Check if last log was simulated
                    last_log = LocationLog.objects.filter(vehicle=v).only('is_simulated', 'speed_kmh', 'heading_degrees').first()
                    if last_log and last_log.is_simulated:
                        tracking_state = 'simulated'
                    else:
                        tracking_state = 'live'
                else:
                    tracking_state = 'stale'

            last_log = LocationLog.objects.filter(vehicle=v).first()
            speed = last_log.speed_kmh if last_log else Decimal('0.00')
            heading = last_log.heading_degrees if last_log else Decimal('0.00')

            driver_name = ''
            driver_phone = ''
            if active_trip and active_trip.driver:
                driver_name = active_trip.driver.full_name
                driver_phone = active_trip.driver.phone
            elif v.preferred_driver:
                driver_name = v.preferred_driver.full_name
                driver_phone = v.preferred_driver.phone

            item = {
                'vehicle_id': v.id,
                'registration_number': v.registration_number,
                'make': v.make,
                'model_name': v.model_name,
                'vehicle_type': v.vehicle_type,
                'status': v.status,
                'tracking_state': tracking_state,
                'latitude': v.last_latitude,
                'longitude': v.last_longitude,
                'speed_kmh': speed,
                'heading_degrees': heading,
                'last_location_time': v.last_location_time,
                'driver_name': driver_name,
                'driver_phone': driver_phone,
                'trip_id': active_trip.id if active_trip else None,
                'trip_number': active_trip.trip_number if active_trip else '',
                'origin_name': active_trip.origin_name if active_trip else '',
                'destination_name': active_trip.destination_name if active_trip else '',
            }
            results.append(item)

        serializer = LiveFleetMapItemSerializer(results, many=True)
        return Response(serializer.data)


class IngestLocationView(views.APIView):
    """
    Ingests GPS coordinates transmitted by driver mobile browser
    or dedicated GPS hardware tracking module.
    """
    permission_classes = [IsTenantMember]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'tracking_ingest'
    serializer_class = IngestLocationSerializer

    def post(self, request):
        serializer = IngestLocationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        company = resolve_tenant(request)

        trip = None
        vehicle = None
        driver = None

        trip_id = data.get('trip_id')
        if trip_id:
            trip = Trip.objects.filter(id=trip_id, company=company).first()
            if trip:
                vehicle = trip.vehicle
                driver = trip.driver

        if not vehicle:
            # Check if user is a driver with an active vehicle or active trip
            driver_prof = DriverProfile.objects.filter(user=request.user, company=company).first()
            if driver_prof:
                driver = driver_prof
                trip = Trip.objects.filter(driver=driver_prof, status='in_progress', company=company).first()
                if trip:
                    vehicle = trip.vehicle

        if not vehicle:
            return Response({'detail': 'No active trip or assigned vehicle identified for location ingestion.'}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        session = TrackingSession.objects.filter(vehicle=vehicle, is_active=True).first()

        log = LocationLog.objects.create(
            company=company,
            session=session,
            vehicle=vehicle,
            driver=driver,
            trip=trip,
            latitude=data['latitude'],
            longitude=data['longitude'],
            speed_kmh=data.get('speed_kmh', Decimal('0.00')),
            heading_degrees=data.get('heading_degrees', Decimal('0.00')),
            accuracy_meters=data.get('accuracy_meters', Decimal('10.00')),
            battery_level=data.get('battery_level'),
            source=data.get('source', 'driver_mobile'),
            is_simulated=data.get('is_simulated', False),
            timestamp=now
        )

        vehicle.last_latitude = log.latitude
        vehicle.last_longitude = log.longitude
        vehicle.last_location_time = now
        vehicle.save(update_fields=['last_latitude', 'last_longitude', 'last_location_time'])

        if driver:
            driver.current_latitude = log.latitude
            driver.current_longitude = log.longitude
            driver.last_location_time = now
            driver.save(update_fields=['current_latitude', 'current_longitude', 'last_location_time'])

        return Response({'status': 'success', 'message': 'Location point ingested successfully.'}, status=status.HTTP_201_CREATED)


@extend_schema(request=None, responses={200: OpenApiTypes.OBJECT})
class SimulateStepView(views.APIView):
    """
    Advances simulated movement for active trips. Ideal for testing and demoing live maps.
    """
    permission_classes = [IsTenantMember]

    def post(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        EntitlementService.check_live_tracking_allowed(company)
        logs = SimulationService.step_active_trips(company)
        return Response({
            'status': 'success',
            'simulated_updates_count': len(logs),
            'message': f"Simulated positions updated for {len(logs)} active trips."
        })


class VehicleTrailView(views.APIView):
    """
    Returns the historical breadcrumb path for a vehicle to draw route polyline on Leaflet map.
    """
    permission_classes = [IsTenantMember]
    serializer_class = LocationLogSerializer

    def get(self, request, vehicle_id):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        EntitlementService.check_live_tracking_allowed(company)

        # Scoping check: If caller is a driver, verify that vehicle_id is their assigned vehicle
        role = resolve_role(request)
        if role == UserRoles.DRIVER:
            driver = DriverProfile.objects.filter(user=request.user, company=company).first()
            if not driver:
                return Response({'detail': 'No driver profile associated with this account.'}, status=status.HTTP_403_FORBIDDEN)
            assigned_trip = Trip.objects.filter(
                company=company,
                driver=driver,
                status__in=['in_progress', 'delayed', 'scheduled', 'assigned']
            ).first()
            is_allowed = False
            if assigned_trip and str(assigned_trip.vehicle_id) == str(vehicle_id):
                is_allowed = True
            elif Vehicle.objects.filter(company=company, id=vehicle_id, preferred_driver=driver).exists():
                is_allowed = True

            if not is_allowed:
                return Response({'detail': 'Drivers are restricted to viewing only their assigned vehicle telemetry.'}, status=status.HTTP_403_FORBIDDEN)

        logs = LocationLog.objects.filter(
            company=company,
            vehicle_id=vehicle_id
        ).order_by('-timestamp')[:50]

        return Response(LocationLogSerializer(reversed(list(logs)), many=True).data)
