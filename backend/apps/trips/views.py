import logging
from decimal import Decimal
from django.utils import timezone
from django.db import transaction
from django.core.exceptions import ObjectDoesNotExist
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.exceptions import PermissionDenied
from django_filters.rest_framework import DjangoFilterBackend

logger = logging.getLogger(__name__)

from apps.trips.models import (
    Trip, RouteStop, TripIncident, ProofOfDelivery, Customer, Shipment, CompanyRoute
)
from apps.trips.serializers import (
    TripSerializer, RouteStopSerializer, TripIncidentSerializer,
    ProofOfDeliverySerializer, CustomerSerializer, ShipmentSerializer,
    PublicShipmentTrackingSerializer, CompanyRouteSerializer
)
from apps.trips.routing_service import estimate_route
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.tracking.models import TrackingSession
from apps.common.permissions import (
    IsTenantMember, IsDispatcherOrAdmin, CanManageShipments, UserRoles, resolve_tenant, resolve_role
)
from apps.audit.models import log_audit_event
from apps.notifications.templates import (
    notify_trip_dispatch, notify_pod_completed, notify_roadside_delay
)


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'contact_person', 'email', 'phone', 'city', 'gst_number']
    ordering_fields = ['name', 'created_at']

    def get_permissions(self):
        return [CanManageShipments()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return Customer.objects.none()
        return Customer.objects.filter(company=tenant)

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))


class ShipmentViewSet(viewsets.ModelViewSet):
    serializer_class = ShipmentSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'customer', 'trip']
    search_fields = ['tracking_number', 'customer__name', 'origin_name', 'destination_name', 'package_description']
    ordering_fields = ['created_at', 'status']

    def get_permissions(self):
        if self.action == 'track':
            return [permissions.AllowAny()]
        return [CanManageShipments()]

    def get_queryset(self):
        if self.action == 'track':
            return Shipment.objects.all()
        tenant = resolve_tenant(self.request)
        if not tenant:
            return Shipment.objects.none()
        return Shipment.objects.filter(company=tenant).select_related('customer', 'trip', 'proof_of_delivery')

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny], throttle_classes=[ScopedRateThrottle])
    def track(self, request):
        """
        Public endpoint for customer shipment tracking using opaque token.
        SECURITY: No financial data, vehicle telemetry tracklogs, or private driver info exposed.
        """
        self.throttle_scope = 'public_tracking'
        token = request.query_params.get('token')
        tracking_num = request.query_params.get('tracking_number')

        if not token and not tracking_num:
            return Response(
                {'detail': 'Tracking token or tracking number is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        shipment = None
        if token:
            shipment = Shipment.objects.filter(public_tracking_token=token, is_tracking_active=True).first()
        elif tracking_num:
            shipment = Shipment.objects.filter(tracking_number=tracking_num, is_tracking_active=True).first()

        if not shipment:
            return Response(
                {'detail': 'Shipment not found or tracking token is invalid / revoked.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Generate customer-safe events timeline
        timeline = [
            {'event': 'Order Manifested & Booked', 'timestamp': shipment.created_at, 'completed': True}
        ]
        if shipment.status in ['dispatched', 'in_transit', 'out_for_delivery', 'delivered']:
            dep_time = shipment.trip.actual_departure if shipment.trip and shipment.trip.actual_departure else shipment.created_at
            timeline.append({'event': 'Dispatched from Terminal', 'timestamp': dep_time, 'completed': True})

        if shipment.status in ['in_transit', 'out_for_delivery', 'delivered']:
            timeline.append({'event': 'In Transit on Freight Corridor', 'timestamp': dep_time, 'completed': True})

        if shipment.status in ['out_for_delivery', 'delivered']:
            timeline.append({'event': 'Out for Final Delivery', 'timestamp': shipment.updated_at, 'completed': True})

        if shipment.status == 'delivered':
            pod_time = shipment.proof_of_delivery.delivery_timestamp if shipment.proof_of_delivery else shipment.updated_at
            timeline.append({
                'event': 'Delivered & Consignee Signed',
                'timestamp': pod_time,
                'completed': True,
                'recipient': shipment.proof_of_delivery.recipient_name if shipment.proof_of_delivery else None
            })

        data = PublicShipmentTrackingSerializer(shipment).data
        data['events_timeline'] = timeline
        return Response(data)


def safe_trip_driver(trip):
    if not trip:
        return None
    try:
        return trip.driver
    except ObjectDoesNotExist:
        return None


def safe_trip_vehicle(trip):
    if not trip:
        return None
    try:
        return trip.vehicle
    except ObjectDoesNotExist:
        return None


class TripViewSet(viewsets.ModelViewSet):
    serializer_class = TripSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'vehicle', 'driver', 'customer']
    search_fields = ['trip_number', 'origin_name', 'destination_name', 'customer_name', 'customer__name']
    ordering_fields = ['scheduled_departure', 'created_at', 'status', 'revenue']

    def get_permissions(self):
        if self.action in [
            'list', 'retrieve', 'my_trips', 'start_trip', 'complete_trip',
            'report_incident', 'proof_of_delivery', 'timeline', 'estimate_route'
        ]:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        tenant = resolve_tenant(self.request)
        if user.is_superuser:
            return Trip.objects.all().select_related('vehicle', 'driver', 'customer').prefetch_related('stops', 'incidents', 'proofs_of_delivery', 'shipments')
        if not tenant:
            return Trip.objects.none()

        role = resolve_role(self.request)
        if role == UserRoles.DRIVER:
            return Trip.objects.filter(
                company=tenant,
                driver__user=user
            ).select_related('vehicle', 'driver', 'customer').prefetch_related('stops', 'incidents', 'proofs_of_delivery', 'shipments')

        return Trip.objects.filter(company=tenant).select_related('vehicle', 'driver', 'customer').prefetch_related('stops', 'incidents', 'proofs_of_delivery', 'shipments')

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        trip = serializer.save(company=tenant)
        try:
            if trip.driver:
                notify_trip_dispatch(trip)
        except Exception as e:
            logger.warning(f"Failed to dispatch trip creation notification: {e}")

    def perform_update(self, serializer):
        old_driver = serializer.instance.driver
        old_status = serializer.instance.status
        trip = serializer.save()
        try:
            if (trip.driver and trip.driver != old_driver) or (trip.status in ['assigned', 'scheduled'] and old_status not in ['assigned', 'scheduled']):
                notify_trip_dispatch(trip)
        except Exception as e:
            logger.warning(f"Failed to dispatch trip update notification: {e}")

    @action(detail=False, methods=['post'])
    def estimate_route(self, request):
        """
        Estimate trip route distance, duration, and geojson coordinates.
        Accepts list of coordinate points [{lat: x, lng: y}, ...].
        Uses OSRM engine with fallback to haversine estimation.
        """
        points_data = request.data.get('points', [])
        if not points_data or len(points_data) < 2:
            return Response(
                {'detail': 'At least 2 points (origin and destination) are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            points = [(float(p['lat']), float(p['lng'])) for p in points_data]
        except (KeyError, ValueError, TypeError):
            return Response(
                {'detail': 'Invalid coordinate format. Must be objects with lat and lng numeric fields.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        result = estimate_route(points)
        dist = result.get('distance_km', result.get('estimated_distance_km', 0.0))
        dur = result.get('duration_hours', result.get('estimated_duration_hours', 0.0))
        src = result.get('source', result.get('service_used', 'haversine_fallback'))
        srv = result.get('service_used', src)
        result['distance_km'] = dist
        result['estimated_distance_km'] = dist
        result['duration_hours'] = dur
        result['estimated_duration_hours'] = dur
        result['source'] = src
        result['service_used'] = srv
        return Response(result)

    @action(detail=False, methods=['get'])
    def my_trips(self, request):
        tenant = resolve_tenant(request)
        driver = DriverProfile.objects.filter(user=request.user, company=tenant).first()
        if not driver:
            driver = DriverProfile.objects.filter(phone=request.user.phone, company=tenant).first()
        if not driver:
            return Response({'detail': 'No driver profile linked to this user.'}, status=status.HTTP_404_NOT_FOUND)

        trips = Trip.objects.filter(
            company=tenant,
            driver=driver
        ).exclude(status__in=['completed', 'cancelled']).order_by('scheduled_departure')

        return Response(TripSerializer(trips, many=True).data)

    @action(detail=True, methods=['get'])
    def timeline(self, request, pk=None):
        """
        Returns chronological events timeline for this trip:
        assignment, start, stop arrivals/departures, incidents, PODs, completion.
        """
        trip = self.get_object()
        events = []

        # 1. Scheduled / Created
        events.append({
            'type': 'created',
            'title': f'Trip Scheduled: {trip.trip_number}',
            'description': f'Scheduled route: {trip.origin_name} -> {trip.destination_name}',
            'timestamp': trip.created_at,
            'status': 'completed',
        })

        # 2. Driver & Vehicle Assigned
        driver = safe_trip_driver(trip)
        vehicle = safe_trip_vehicle(trip)
        drv_name = driver.full_name if driver else 'Unassigned'
        veh_reg = vehicle.registration_number if vehicle else 'Unassigned'
        events.append({
            'type': 'assigned',
            'title': 'Assigned to Driver & Vehicle',
            'description': f'Driver: {drv_name} | Vehicle: {veh_reg}',
            'timestamp': trip.created_at,
            'status': 'completed' if (driver and vehicle) else 'pending',
        })

        # 3. Trip Started
        if trip.actual_departure:
            events.append({
                'type': 'started',
                'title': 'Trip Dispatched & Started',
                'description': f'Departed origin. Start odometer: {trip.start_odometer} km',
                'timestamp': trip.actual_departure,
                'status': 'completed',
            })
        elif trip.status == 'scheduled' or trip.status == 'assigned':
            events.append({
                'type': 'scheduled_departure',
                'title': 'Scheduled Departure',
                'description': f'Planned departure time: {trip.scheduled_departure.strftime("%d %b %Y, %H:%M")}',
                'timestamp': trip.scheduled_departure,
                'status': 'pending',
            })

        # 4. Route Stops
        for stop in trip.stops.all():
            stop_time = stop.actual_arrival or stop.planned_arrival or stop.scheduled_arrival or trip.scheduled_departure
            events.append({
                'type': 'stop',
                'title': f'Stop #{stop.stop_order}: {stop.stop_name} ({stop.get_stop_type_display()})',
                'description': f'Instructions: {stop.delivery_instructions or stop.notes or "Standard stop"}' + (f' | Completed at {stop.actual_departure.strftime("%H:%M")}' if stop.actual_departure else ''),
                'timestamp': stop_time,
                'status': 'completed' if stop.is_completed else 'pending',
            })

        # 5. Reported Incidents
        for incident in trip.incidents.all():
            events.append({
                'type': 'incident',
                'title': f'Incident Reported: {incident.get_incident_type_display()}',
                'description': incident.description + (' (Resolved)' if incident.is_resolved else ' (Active Alert)'),
                'timestamp': incident.reported_at,
                'status': 'alert' if not incident.is_resolved else 'completed',
            })

        # 6. Proofs of Delivery
        for pod in trip.proofs_of_delivery.all():
            events.append({
                'type': 'proof_of_delivery',
                'title': f'Proof of Delivery: Received by {pod.recipient_name}',
                'description': f'Notes: {pod.notes or "Signature captured"}' + (f' | Contact: {pod.recipient_phone}' if pod.recipient_phone else ''),
                'timestamp': pod.delivery_timestamp,
                'status': 'completed',
            })

        # 7. Trip Completed
        if trip.actual_arrival:
            events.append({
                'type': 'completed',
                'title': 'Trip Completed & Delivery Confirmed',
                'description': f'Final odometer: {trip.end_odometer} km. Total distance: {trip.distance_km} km',
                'timestamp': trip.actual_arrival,
                'status': 'completed',
            })

        # Sort all events chronologically
        events.sort(key=lambda x: str(x['timestamp']))
        return Response({'trip_id': str(trip.id), 'trip_number': trip.trip_number, 'events': events})

    @action(detail=True, methods=['post'])
    def proof_of_delivery(self, request, pk=None):
        """
        Record Proof of Delivery (POD) for an active or completed trip.
        Drivers can only record for their own assigned trip.
        """
        trip = self.get_object()
        user = request.user
        role = resolve_role(request)
        driver = safe_trip_driver(trip)

        if role == UserRoles.DRIVER and (not driver or not driver.user or driver.user != user):
            return Response(
                {'detail': 'You can only submit Proof of Delivery for your own assigned trips.'},
                status=status.HTTP_403_FORBIDDEN
            )

        data = request.data.copy()
        data['trip'] = str(trip.id)
        serializer = ProofOfDeliverySerializer(data=data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        pod = serializer.save(company=trip.company, trip=trip)

        try:
            notify_pod_completed(pod)
        except Exception as e:
            logger.warning(f"Failed to dispatch POD completed notification: {e}")

        # If a stop is provided, mark it completed
        stop_id = request.data.get('stop')
        if stop_id:
            RouteStop.objects.filter(id=stop_id, trip=trip).update(
                is_completed=True,
                actual_arrival=timezone.now(),
                actual_departure=timezone.now()
            )

        # If a linked shipment exists, mark delivered and link POD
        shipment_id = request.data.get('shipment')
        if shipment_id:
            Shipment.objects.filter(id=shipment_id, trip=trip).update(
                proof_of_delivery=pod,
                status='delivered'
            )

        log_audit_event(
            request, 'create', 'ProofOfDelivery', pod.id,
            {'trip': trip.trip_number, 'recipient': pod.recipient_name}
        )
        return Response(ProofOfDeliverySerializer(pod).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def start_trip(self, request, pk=None):
        trip = self.get_object()

        if trip.status not in ['scheduled', 'assigned']:
            return Response(
                {'detail': f"Cannot start trip in '{trip.get_status_display()}' state. Must be scheduled or assigned."},
                status=status.HTTP_400_BAD_REQUEST
            )

        driver = safe_trip_driver(trip)
        vehicle = safe_trip_vehicle(trip)

        if not vehicle and not driver:
            return Response(
                {'detail': 'An assigned vehicle and driver are required to start this trip.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        if not vehicle:
            return Response(
                {'detail': 'An assigned vehicle is required to start this trip.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        if not driver:
            return Response(
                {'detail': 'An assigned driver is required to start this trip.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        start_odo = request.data.get('start_odometer', trip.start_odometer or (vehicle.odometer if vehicle else 0))
        try:
            start_odo = int(start_odo)
        except (ValueError, TypeError):
            return Response({'detail': 'Valid start odometer reading is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if vehicle and start_odo < vehicle.odometer:
            return Response(
                {'detail': f"Start odometer ({start_odo} km) cannot be less than vehicle odometer ({vehicle.odometer} km)."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            trip.status = 'in_progress'
            trip.actual_departure = timezone.now()
            trip.start_odometer = start_odo
            trip.save()

            if vehicle:
                vehicle.status = 'on_trip'
                vehicle.save(update_fields=['status'])

            if driver:
                driver.status = 'on_trip'
                driver.save(update_fields=['status'])

            # Update any linked shipments to dispatched / in_transit
            Shipment.objects.filter(trip=trip, status='booked').update(status='in_transit')

            TrackingSession.objects.update_or_create(
                trip=trip,
                defaults={
                    'company': trip.company,
                    'driver': driver,
                    'vehicle': vehicle,
                    'is_active': True,
                    'source': request.data.get('source', 'driver_mobile'),
                }
            )

        log_audit_event(request, 'status_change', 'Trip', trip.id, {'status': 'in_progress', 'start_odometer': start_odo})
        return Response({'status': 'success', 'message': 'Trip started successfully.', 'trip': TripSerializer(trip).data})

    @action(detail=True, methods=['post'])
    def complete_trip(self, request, pk=None):
        trip = self.get_object()

        if trip.status not in ['in_progress', 'delayed']:
            return Response(
                {'detail': f"Cannot complete trip in '{trip.get_status_display()}' state. Must be in progress or delayed."},
                status=status.HTTP_400_BAD_REQUEST
            )

        driver = safe_trip_driver(trip)
        vehicle = safe_trip_vehicle(trip)

        if not vehicle and not driver:
            return Response(
                {'detail': 'An assigned vehicle and driver are required to complete this trip.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        if not vehicle:
            return Response(
                {'detail': 'An assigned vehicle is required to complete this trip.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        if not driver:
            return Response(
                {'detail': 'An assigned driver is required to complete this trip.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        end_odo = request.data.get('end_odometer')
        if end_odo is None:
            return Response({'detail': 'End odometer reading is required to complete the trip.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            end_odo = int(end_odo)
        except (ValueError, TypeError):
            return Response({'detail': 'Valid end odometer reading is required.'}, status=status.HTTP_400_BAD_REQUEST)

        start_odo = trip.start_odometer or (vehicle.odometer if vehicle else 0)
        if end_odo < start_odo:
            return Response(
                {'detail': f"End odometer ({end_odo} km) cannot be less than start odometer ({start_odo} km)."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            distance = Decimal(end_odo - start_odo)
            trip.status = 'completed'
            trip.actual_arrival = timezone.now()
            trip.end_odometer = end_odo
            trip.distance_km = distance
            trip.save()

            if vehicle:
                vehicle.status = 'available'
                vehicle.odometer = max(vehicle.odometer, end_odo)
                vehicle.save(update_fields=['status', 'odometer'])

            if driver:
                driver.status = 'available'
                driver.total_trips_completed += 1
                driver.save(update_fields=['status', 'total_trips_completed'])

            # Complete any remaining open stops
            trip.stops.filter(is_completed=False).update(
                is_completed=True,
                actual_arrival=timezone.now(),
                actual_departure=timezone.now()
            )

            # Update remaining in-transit shipments to delivered if POD exists, or delivered
            Shipment.objects.filter(trip=trip, status__in=['booked', 'dispatched', 'in_transit', 'out_for_delivery']).update(
                status='delivered'
            )

            TrackingSession.objects.filter(trip=trip, is_active=True).update(
                is_active=False,
                ended_at=timezone.now()
            )

        log_audit_event(
            request, 'status_change', 'Trip', trip.id,
            {'status': 'completed', 'end_odometer': end_odo, 'distance_km': float(distance)}
        )
        return Response({'status': 'success', 'message': 'Trip marked as completed.', 'trip': TripSerializer(trip).data})

    @action(detail=True, methods=['post'])
    def report_incident(self, request, pk=None):
        trip = self.get_object()
        tenant = resolve_tenant(request)
        user = request.user
        role = resolve_role(request)

        if role == UserRoles.DRIVER:
            driver = safe_trip_driver(trip)
            if not driver or not driver.user or driver.user != user:
                return Response(
                    {'detail': 'You can only report incidents for your own assigned trips.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        serializer = TripIncidentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        incident = serializer.save(trip=trip, company=tenant)

        try:
            delay_h = self.request.data.get('delay_hours', 2)
            notify_roadside_delay(trip, incident.incident_type, incident.description, delay_h)
        except Exception as e:
            logger.warning(f"Failed to dispatch incident notification: {e}")

        incident_type = incident.incident_type
        if incident_type in ['breakdown', 'accident', 'delay'] and trip.status == 'in_progress':
            trip.status = 'delayed'
            trip.delay_reason = incident.description
            trip.save(update_fields=['status', 'delay_reason'])

        log_audit_event(request, 'create', 'TripIncident', incident.id, {'trip': trip.trip_number, 'type': incident_type})
        return Response({'status': 'success', 'incident': TripIncidentSerializer(incident).data}, status=status.HTTP_201_CREATED)


class TripIncidentViewSet(viewsets.ModelViewSet):
    serializer_class = TripIncidentSerializer
    permission_classes = [IsTenantMember]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['trip', 'incident_type', 'is_resolved']
    ordering_fields = ['reported_at', 'is_resolved']

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        user = self.request.user
        if not tenant:
            return TripIncident.objects.none()

        role = resolve_role(self.request)
        if role == UserRoles.DRIVER:
            return TripIncident.objects.filter(
                company=tenant,
                trip__driver__user=user
            ).select_related('trip', 'trip__driver')

        return TripIncident.objects.filter(company=tenant).select_related('trip', 'trip__driver')

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        user = self.request.user
        role = resolve_role(self.request)
        trip = serializer.validated_data.get('trip')

        if not trip or trip.company != tenant:
            raise PermissionDenied("Trip does not belong to your company.")

        if role == UserRoles.DRIVER:
            driver = safe_trip_driver(trip)
            if not driver or not driver.user or driver.user != user:
                raise PermissionDenied("You can only submit incidents for your own assigned trips.")

        incident = serializer.save(company=tenant)
        try:
            delay_h = self.request.data.get('delay_hours', 2)
            notify_roadside_delay(trip, incident.incident_type, incident.description, delay_h)
        except Exception as e:
            logger.warning(f"Failed to dispatch incident notification: {e}")
        if incident.incident_type in ['breakdown', 'accident', 'delay'] and trip.status == 'in_progress':
            trip.status = 'delayed'
            trip.delay_reason = incident.description
            trip.save(update_fields=['status', 'delay_reason'])

        log_audit_event(self.request, 'create', 'TripIncident', incident.id, {'trip': trip.trip_number, 'type': incident.incident_type})


class RouteStopViewSet(viewsets.ModelViewSet):
    serializer_class = RouteStopSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'complete_stop']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return RouteStop.objects.none()
        return RouteStop.objects.filter(company=tenant).select_related('trip')

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        trip = serializer.validated_data.get('trip')
        if trip and trip.company != tenant:
            raise PermissionDenied("Cannot add route stop to a trip belonging to another company.")

        if 'stop_order' not in serializer.validated_data or not serializer.validated_data.get('stop_order'):
            count = RouteStop.objects.filter(trip=trip).count()
            serializer.save(company=tenant, stop_order=count + 1)
        else:
            serializer.save(company=tenant)

    @action(detail=True, methods=['post'])
    def complete_stop(self, request, pk=None):
        """Mark a route stop as completed with arrival and departure timestamps."""
        stop = self.get_object()
        user = request.user
        role = resolve_role(request)

        # If driver, verify they are assigned to this trip
        if role == UserRoles.DRIVER:
            driver = safe_trip_driver(stop.trip) if stop.trip else None
            if not driver or not driver.user or driver.user != user:
                return Response(
                    {'detail': 'You can only update stops for your own assigned trips.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        now = timezone.now()
        stop.is_completed = True
        if not stop.actual_arrival:
            stop.actual_arrival = now
        stop.actual_departure = now
        stop.save(update_fields=['is_completed', 'actual_arrival', 'actual_departure'])

        log_audit_event(
            request, 'status_change', 'RouteStop', stop.id,
            {'trip': stop.trip.trip_number, 'stop': stop.stop_name, 'is_completed': True}
        )
        return Response({
            'status': 'success',
            'message': f'Stop #{stop.stop_order} ({stop.stop_name}) marked as completed.',
            'stop': RouteStopSerializer(stop).data
        })


class ProofOfDeliveryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ProofOfDeliverySerializer
    permission_classes = [IsTenantMember]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['trip', 'stop']
    ordering_fields = ['delivery_timestamp', 'created_at']

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return ProofOfDelivery.objects.none()
        user = self.request.user
        role = resolve_role(self.request)

        if role == UserRoles.DRIVER:
            return ProofOfDelivery.objects.filter(company=tenant, trip__driver__user=user).select_related('trip', 'stop')
        return ProofOfDelivery.objects.filter(company=tenant).select_related('trip', 'stop')


class CompanyRouteViewSet(viewsets.ModelViewSet):
    """
    CRUD ViewSet for Company Commercial Corridors / Routes.
    Includes automatic OSRM/Haversine route estimation, intermediate waypoints,
    and deletion safety checks against active trips.
    """
    serializer_class = CompanyRouteSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['is_active']
    search_fields = [
        'name', 'code', 'origin_name', 'destination_name',
        'origin_city', 'destination_city', 'route_notes'
    ]
    ordering_fields = ['name', 'created_at', 'distance_km']

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'estimate']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return CompanyRoute.objects.none()
        return CompanyRoute.objects.filter(company=tenant)

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        if not tenant:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Active company context required. Superadmin must specify an active company via X-Company-ID.")
        user = getattr(self.request, 'user', None)

        validated_data = serializer.validated_data
        origin_lat = float(validated_data.get('origin_lat', 0.0))
        origin_lng = float(validated_data.get('origin_lng', 0.0))
        dest_lat = float(validated_data.get('destination_lat', 0.0))
        dest_lng = float(validated_data.get('destination_lng', 0.0))
        stops = validated_data.get('stops', [])

        pts = [(origin_lat, origin_lng)]
        if isinstance(stops, list):
            for s in stops:
                if isinstance(s, dict) and 'lat' in s and 'lng' in s:
                    pts.append((float(s['lat']), float(s['lng'])))
        pts.append((dest_lat, dest_lng))

        polyline = validated_data.get('polyline_coordinates')
        distance = validated_data.get('distance_km')
        duration = validated_data.get('estimated_duration_hours')

        if not polyline or not distance:
            est = estimate_route(pts)
            if not distance:
                distance = Decimal(str(est.get('distance_km', 0.0)))
            if not duration:
                dur_val = est.get('duration_hours', est.get('estimated_duration_hours', 0.0))
                duration = Decimal(str(dur_val))
            if not polyline:
                polyline = est.get('coordinates', pts)

        serializer.save(
            company=tenant,
            created_by=user if (user and user.is_authenticated) else None,
            distance_km=distance,
            estimated_duration_hours=duration,
            polyline_coordinates=polyline
        )
        log_audit_event(
            self.request, 'create', 'CompanyRoute', serializer.instance.id,
            {'name': serializer.instance.name, 'distance_km': float(serializer.instance.distance_km)}
        )

    def perform_update(self, serializer):
        validated_data = serializer.validated_data
        origin_lat = float(validated_data.get('origin_lat', serializer.instance.origin_lat))
        origin_lng = float(validated_data.get('origin_lng', serializer.instance.origin_lng))
        dest_lat = float(validated_data.get('destination_lat', serializer.instance.destination_lat))
        dest_lng = float(validated_data.get('destination_lng', serializer.instance.destination_lng))
        stops = validated_data.get('stops', serializer.instance.stops)

        pts = [(origin_lat, origin_lng)]
        if isinstance(stops, list):
            for s in stops:
                if isinstance(s, dict) and 'lat' in s and 'lng' in s:
                    pts.append((float(s['lat']), float(s['lng'])))
        pts.append((dest_lat, dest_lng))

        if 'origin_lat' in validated_data or 'destination_lat' in validated_data or 'stops' in validated_data:
            if 'polyline_coordinates' not in validated_data or not validated_data['polyline_coordinates']:
                est = estimate_route(pts)
                serializer.validated_data['polyline_coordinates'] = est.get('coordinates', pts)
                if 'distance_km' not in validated_data or not validated_data['distance_km']:
                    serializer.validated_data['distance_km'] = Decimal(str(est.get('distance_km', 0.0)))
                if 'estimated_duration_hours' not in validated_data or not validated_data['estimated_duration_hours']:
                    dur_val = est.get('duration_hours', est.get('estimated_duration_hours', 0.0))
                    serializer.validated_data['estimated_duration_hours'] = Decimal(str(dur_val))

        instance = serializer.save()
        log_audit_event(
            self.request, 'update', 'CompanyRoute', instance.id,
            {'name': instance.name, 'distance_km': float(instance.distance_km)}
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        tenant = resolve_tenant(request)

        active_trips_count = Trip.objects.filter(
            company=tenant,
            status__in=['scheduled', 'assigned', 'in_progress', 'delayed']
        ).filter(
            origin_name=instance.origin_name,
            destination_name=instance.destination_name
        ).count()

        if active_trips_count > 0:
            if request.query_params.get('force') or request.query_params.get('soft'):
                instance.is_active = False
                instance.save(update_fields=['is_active'])
                return Response({
                    'status': 'soft_deleted',
                    'message': f"Route '{instance.name}' has {active_trips_count} active trips and was safely marked inactive instead of deleted."
                })
            return Response(
                {
                    'detail': f"Cannot delete route '{instance.name}' because {active_trips_count} active trip(s) are currently running on this corridor. Deactivate the route instead or complete the trips first.",
                    'active_trips_count': active_trips_count
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        log_audit_event(
            request, 'delete', 'CompanyRoute', instance.id,
            {'name': instance.name, 'code': instance.code}
        )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='estimate')
    def estimate(self, request):
        points = request.data.get('points', [])
        if not isinstance(points, list) or len(points) < 2:
            return Response(
                {'detail': 'At least 2 coordinate pairs [lat, lng] are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            formatted_pts = [(float(p[0]), float(p[1])) for p in points]
        except (ValueError, TypeError, IndexError):
            return Response(
                {'detail': 'Coordinates must be valid numbers [latitude, longitude].'},
                status=status.HTTP_400_BAD_REQUEST
            )

        result = estimate_route(formatted_pts)
        return Response(result)
