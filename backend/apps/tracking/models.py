from django.db import models
from apps.common.models import BaseTenantModel
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip


class TrackingSession(BaseTenantModel):
    SOURCE_CHOICES = [
        ('driver_mobile', 'Driver Mobile Browser (HTML5 Geolocation)'),
        ('gps_hardware', 'OBD-II / Hardwired GPS Device'),
        ('simulated', 'Development Simulated Feed'),
    ]

    trip = models.OneToOneField(Trip, on_delete=models.CASCADE, related_name='tracking_session')
    driver = models.ForeignKey(DriverProfile, on_delete=models.CASCADE, related_name='tracking_sessions')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='tracking_sessions')
    is_active = models.BooleanField(default=True)
    source = models.CharField(max_length=30, choices=SOURCE_CHOICES, default='driver_mobile')
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-started_at']

    def __str__(self):
        return f"Tracking Session for Trip {self.trip.trip_number} ({self.vehicle.registration_number})"


class LocationLog(BaseTenantModel):
    SOURCE_CHOICES = [
        ('driver_mobile', 'Driver Mobile'),
        ('gps_hardware', 'GPS Hardware'),
        ('simulated', 'Simulated Development Stream'),
    ]

    session = models.ForeignKey(TrackingSession, on_delete=models.CASCADE, null=True, blank=True, related_name='breadcrumbs')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='location_logs')
    driver = models.ForeignKey(DriverProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='location_logs')
    trip = models.ForeignKey(Trip, on_delete=models.SET_NULL, null=True, blank=True, related_name='location_logs')
    
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    speed_kmh = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    heading_degrees = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    accuracy_meters = models.DecimalField(max_digits=6, decimal_places=2, default=10.00)
    battery_level = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Device battery percentage")
    
    source = models.CharField(max_length=30, choices=SOURCE_CHOICES, default='driver_mobile')
    is_simulated = models.BooleanField(default=False)
    timestamp = models.DateTimeField(db_index=True)

    class Meta:
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['vehicle', '-timestamp']),
            models.Index(fields=['trip', '-timestamp']),
        ]

    def __str__(self):
        sim_tag = " [SIMULATED]" if self.is_simulated else ""
        return f"{self.vehicle.registration_number} @ ({self.latitude}, {self.longitude}){sim_tag} on {self.timestamp}"
