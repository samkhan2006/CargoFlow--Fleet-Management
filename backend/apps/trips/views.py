from decimal import Decimal
from django.utils import timezone
from django.db import transaction
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from apps.trips.models import Trip, RouteStop, TripIncident
from apps.trips.serializers import TripSerializer, RouteStopSerializer, TripIncidentSerializer
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.tracking.models import TrackingSession
from apps.common.permissions import IsTenantMember, IsDispatcherOrAdmin, UserRoles, resolve_tenant, resolve_role
from apps.audit.models import log_audit_event


class TripViewSet(viewsets.ModelViewSet):
    serializer_class = TripSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'vehicle', 'driver']
    search_fields = ['trip_number', 'origin_name', 'destination_name', 'customer_name']
    ordering_fields = ['scheduled_departure', 'created_at', 'status', 'revenue']

    def get_permissions(self):
        if self.action in ['list', 'retrieve', 'my_trips', 'start_trip', 'complete_trip', 'report_incident']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        tenant = resolve_tenant(self.request)
        if user.is_superuser:
            return Trip.objects.all().select_related('vehicle', 'driver').prefetch_related('stops', 'incidents')
        if not tenant:
            return Trip.objects.none()

        role = resolve_role(self.request)
        if role == UserRoles.DRIVER:
            return Trip.objects.filter(
                company=tenant,
                driver__user=user
            ).select_related('vehicle', 'driver').prefetch_related('stops', 'incidents')

        return Trip.objects.filter(company=tenant).select_related('vehicle', 'driver').prefetch_related('stops', 'incidents')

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

    @action(detail=True, methods=['post'])
    def start_trip(self, request, pk=None):
        trip = self.get_object()

        if trip.status not in ['scheduled', 'assigned']:
            return Response(
                {'detail': f"Cannot start trip in '{trip.get_status_display()}' state. Must be scheduled or assigned."},
                status=status.HTTP_400_BAD_REQUEST
            )

        start_odo = request.data.get('start_odometer', trip.start_odometer or trip.vehicle.odometer)
        try:
            start_odo = int(start_odo)
        except (ValueError, TypeError):
            return Response({'detail': 'Valid start odometer reading is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if start_odo < trip.vehicle.odometer:
            return Response(
                {'detail': f"Start odometer ({start_odo} km) cannot be less than vehicle odometer ({trip.vehicle.odometer} km)."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            trip.status = 'in_progress'
            trip.actual_departure = timezone.now()
            trip.start_odometer = start_odo
            trip.save()

            trip.vehicle.status = 'on_trip'
            trip.vehicle.save(update_fields=['status'])

            trip.driver.status = 'on_trip'
            trip.driver.save(update_fields=['status'])

            TrackingSession.objects.update_or_create(
                trip=trip,
                defaults={
                    'company': trip.company,
                    'driver': trip.driver,
                    'vehicle': trip.vehicle,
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

        end_odo = request.data.get('end_odometer')
        if end_odo is None:
            return Response({'detail': 'End odometer reading is required to complete the trip.'}, status=status.HTTP_400_BAD_REQUEST)

        end_odo = int(end_odo)
        start_odo = trip.start_odometer or trip.vehicle.odometer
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

            trip.vehicle.status = 'available'
            trip.vehicle.odometer = max(trip.vehicle.odometer, end_odo)
            trip.vehicle.save(update_fields=['status', 'odometer'])

            trip.driver.status = 'available'
            trip.driver.total_trips_completed += 1
            trip.driver.save(update_fields=['status', 'total_trips_completed'])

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
        serializer = TripIncidentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        incident = serializer.save(trip=trip, company=tenant)

        incident_type = incident.incident_type
        if incident_type in ['breakdown', 'accident', 'delay'] and trip.status == 'in_progress':
            trip.status = 'delayed'
            trip.delay_reason = incident.description
            trip.save(update_fields=['status', 'delay_reason'])

        log_audit_event(request, 'create', 'TripIncident', incident.id, {'trip': trip.trip_number, 'type': incident_type})
        return Response({'status': 'success', 'incident': TripIncidentSerializer(incident).data}, status=status.HTTP_201_CREATED)


class RouteStopViewSet(viewsets.ModelViewSet):
    serializer_class = RouteStopSerializer
    permission_classes = [IsDispatcherOrAdmin]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return RouteStop.objects.none()
        return RouteStop.objects.filter(company=tenant).select_related('trip')

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))
