from django.db import models
from apps.common.models import BaseTenantModel
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile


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
    actual_arrival = models.DateTimeField(null=True, blank=True)
    is_completed = models.BooleanField(default=False)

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
