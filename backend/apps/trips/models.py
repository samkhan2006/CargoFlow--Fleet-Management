import uuid
from django.db import models
from django.utils import timezone
from apps.common.models import BaseTenantModel
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile


class Customer(BaseTenantModel):
    name = models.CharField(max_length=255)
    contact_person = models.CharField(max_length=150, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    phone = models.CharField(max_length=50, blank=True, default='')
    address = models.TextField(blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='')
    gst_number = models.CharField(max_length=50, blank=True, default='', help_text="GST / Tax ID Number")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'name'],
                name='unique_customer_per_company'
            )
        ]

    def __str__(self):
        return self.name


class Trip(BaseTenantModel):
    STATUS_CHOICES = [
        ('scheduled', 'Scheduled'),
        ('assigned', 'Assigned'),
        ('in_progress', 'In Progress'),
        ('delayed', 'Delayed'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    trip_number = models.CharField(max_length=50, db_index=True)
    vehicle = models.ForeignKey(Vehicle, on_delete=models.PROTECT, related_name='trips')
    driver = models.ForeignKey(DriverProfile, on_delete=models.PROTECT, related_name='trips')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='scheduled', db_index=True)

    # Locations
    origin_name = models.CharField(max_length=255)
    origin_lat = models.DecimalField(max_digits=9, decimal_places=6)
    origin_lng = models.DecimalField(max_digits=9, decimal_places=6)

    destination_name = models.CharField(max_length=255)
    destination_lat = models.DecimalField(max_digits=9, decimal_places=6)
    destination_lng = models.DecimalField(max_digits=9, decimal_places=6)

    origin_branch = models.ForeignKey(
        'accounts.Branch',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='originating_trips'
    )
    destination_branch = models.ForeignKey(
        'accounts.Branch',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='destination_trips'
    )

    # Schedules
    scheduled_departure = models.DateTimeField()
    scheduled_arrival = models.DateTimeField()
    actual_departure = models.DateTimeField(null=True, blank=True)
    actual_arrival = models.DateTimeField(null=True, blank=True)

    # Cargo & Customer
    cargo_description = models.CharField(max_length=255, blank=True, default='')
    cargo_weight_tonnes = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    customer_name = models.CharField(max_length=255, blank=True, default='')
    customer_reference = models.CharField(max_length=100, blank=True, default='')
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='trips')

    # Odometers & Distance
    start_odometer = models.PositiveIntegerField(null=True, blank=True)
    end_odometer = models.PositiveIntegerField(null=True, blank=True)
    distance_km = models.DecimalField(max_digits=8, decimal_places=2, default=0.00)
    estimated_duration_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)

    # Financials
    revenue = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)

    # Exceptions & Logs
    cancellation_reason = models.TextField(blank=True, default='')
    delay_reason = models.TextField(blank=True, default='')
    notes = models.TextField(blank=True, default='')

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'trip_number'],
                name='unique_trip_number_per_company'
            )
        ]
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['company', 'scheduled_departure']),
            models.Index(fields=['status']),
            models.Index(fields=['vehicle', 'status']),
            models.Index(fields=['driver', 'status']),
        ]
        ordering = ['-scheduled_departure']

    def __str__(self):
        return f"{self.trip_number} ({self.origin_name} -> {self.destination_name}) - {self.status}"


class RouteStop(BaseTenantModel):
    STOP_TYPE_CHOICES = [
        ('pickup', 'Cargo Pickup'),
        ('dropoff', 'Cargo Dropoff'),
        ('checkpoint', 'Toll / Border Checkpoint'),
        ('rest', 'Rest Area / Fuel Halt'),
    ]

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name='stops')
    stop_order = models.PositiveIntegerField(default=1)
    stop_name = models.CharField(max_length=255)
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    stop_type = models.CharField(max_length=30, choices=STOP_TYPE_CHOICES, default='checkpoint')
    scheduled_arrival = models.DateTimeField(null=True, blank=True)
    planned_arrival = models.DateTimeField(null=True, blank=True)
    actual_arrival = models.DateTimeField(null=True, blank=True)
    actual_departure = models.DateTimeField(null=True, blank=True)
    is_completed = models.BooleanField(default=False)

    contact_person = models.CharField(max_length=150, blank=True, default='')
    contact_phone = models.CharField(max_length=50, blank=True, default='')
    notes = models.TextField(blank=True, default='')
    delivery_instructions = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['trip', 'stop_order']

    def __str__(self):
        return f"{self.trip.trip_number} - Stop #{self.stop_order}: {self.stop_name}"


class TripIncident(BaseTenantModel):
    INCIDENT_TYPE_CHOICES = [
        ('breakdown', 'Mechanical Breakdown'),
        ('accident', 'Traffic Accident'),
        ('delay', 'Congestion / Weather Delay'),
        ('route_block', 'Roadblock / Diversion'),
        ('checkpoint_hold', 'Customs / Police Checkpoint Hold'),
        ('other', 'Other Incident'),
    ]

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name='incidents')
    incident_type = models.CharField(max_length=30, choices=INCIDENT_TYPE_CHOICES, default='breakdown')
    description = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    reported_at = models.DateTimeField(auto_now_add=True)
    is_resolved = models.BooleanField(default=False)
    resolution_notes = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-reported_at']

    def __str__(self):
        return f"Incident on {self.trip.trip_number}: {self.get_incident_type_display()}"


class ProofOfDelivery(BaseTenantModel):
    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name='proofs_of_delivery')
    stop = models.ForeignKey(RouteStop, on_delete=models.SET_NULL, null=True, blank=True, related_name='pod_records')
    recipient_name = models.CharField(max_length=255)
    recipient_phone = models.CharField(max_length=50, blank=True, default='')
    delivery_timestamp = models.DateTimeField(default=timezone.now)
    notes = models.TextField(blank=True, default='')
    signature_data = models.TextField(blank=True, default='', help_text="Base64 encoded signature image or canvas SVG data")
    photo = models.ImageField(upload_to='pod_photos/', null=True, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    class Meta:
        ordering = ['-delivery_timestamp']

    def __str__(self):
        return f"POD for {self.trip.trip_number} - {self.recipient_name}"


class Shipment(BaseTenantModel):
    STATUS_CHOICES = [
        ('booked', 'Booked / Manifested'),
        ('dispatched', 'Dispatched'),
        ('in_transit', 'In Transit'),
        ('out_for_delivery', 'Out for Delivery'),
        ('delivered', 'Delivered'),
        ('failed', 'Delivery Attempt Failed'),
        ('cancelled', 'Cancelled'),
    ]

    tracking_number = models.CharField(max_length=50, db_index=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='shipments')
    trip = models.ForeignKey(Trip, on_delete=models.SET_NULL, null=True, blank=True, related_name='shipments')
    pickup_stop = models.ForeignKey(RouteStop, on_delete=models.SET_NULL, null=True, blank=True, related_name='pickup_shipments')
    delivery_stop = models.ForeignKey(RouteStop, on_delete=models.SET_NULL, null=True, blank=True, related_name='delivery_shipments')
    proof_of_delivery = models.OneToOneField(ProofOfDelivery, on_delete=models.SET_NULL, null=True, blank=True, related_name='shipment')

    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='booked', db_index=True)
    origin_name = models.CharField(max_length=255)
    destination_name = models.CharField(max_length=255)
    package_description = models.CharField(max_length=255)
    weight_kg = models.DecimalField(max_digits=8, decimal_places=2, default=0.00)
    quantity = models.PositiveIntegerField(default=1)

    # Public Tracking Token for customer-facing tracking without authentication
    public_tracking_token = models.CharField(max_length=64, unique=True, db_index=True)
    is_tracking_active = models.BooleanField(default=True)
    delivery_instructions = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'tracking_number'],
                name='unique_shipment_number_per_company'
            )
        ]

    def __str__(self):
        return f"{self.tracking_number} - {self.customer.name} ({self.status})"


class CompanyRoute(BaseTenantModel):
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=50, blank=True, default='')

    # Origin details
    origin_name = models.CharField(max_length=255)
    origin_city = models.CharField(max_length=100, blank=True, default='')
    origin_state = models.CharField(max_length=100, blank=True, default='')
    origin_address = models.TextField(blank=True, default='')
    origin_lat = models.DecimalField(max_digits=9, decimal_places=6)
    origin_lng = models.DecimalField(max_digits=9, decimal_places=6)

    # Destination details
    destination_name = models.CharField(max_length=255)
    destination_city = models.CharField(max_length=100, blank=True, default='')
    destination_state = models.CharField(max_length=100, blank=True, default='')
    destination_address = models.TextField(blank=True, default='')
    destination_lat = models.DecimalField(max_digits=9, decimal_places=6)
    destination_lng = models.DecimalField(max_digits=9, decimal_places=6)

    # Intermediate Waypoints / Stops
    # List of objects: [{"name": str, "stop_type": str, "lat": float, "lng": float, "city": str, "notes": str}]
    stops = models.JSONField(default=list, blank=True)

    # Pre-calculated Polyline Coordinates for Leaflet map: [[lat, lng], [lat, lng], ...]
    polyline_coordinates = models.JSONField(default=list, blank=True)

    # Distance & Duration
    distance_km = models.DecimalField(max_digits=8, decimal_places=2, default=0.00)
    estimated_duration_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)

    # Operational Notes (tolls, checkpoints, restrictions)
    route_notes = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_routes'
    )

    class Meta:
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'name'],
                name='unique_route_name_per_company'
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.origin_name} -> {self.destination_name})"
