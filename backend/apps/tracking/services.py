import math
import random
from decimal import Decimal
from django.utils import timezone
from apps.trips.models import Trip
from apps.tracking.models import LocationLog, TrackingSession
from apps.vehicles.models import Vehicle


class SimulationService:
    @staticmethod
    def step_active_trips(company):
        """
        Simulates progress along the route for active trips in the company.
        Advances latitude/longitude toward destination with slight realistic jitter.
        """
        active_trips = Trip.objects.filter(
            company=company,
            status='in_progress'
        ).select_related('vehicle', 'driver')

        logs_created = []

        for trip in active_trips:
            vehicle = trip.vehicle
            driver = trip.driver

            # Current position: either vehicle's last position or trip origin
            curr_lat = float(vehicle.last_latitude or trip.origin_lat)
            curr_lng = float(vehicle.last_longitude or trip.origin_lng)
            dest_lat = float(trip.destination_lat)
            dest_lng = float(trip.destination_lng)

            # Calculate direction vector
            d_lat = dest_lat - curr_lat
            d_lng = dest_lng - curr_lng
            distance = math.sqrt(d_lat**2 + d_lng**2)

            if distance < 0.01:
                # Arrived at destination
                next_lat = dest_lat
                next_lng = dest_lng
                speed = 0.0
            else:
                # Move ~0.02 - 0.04 degrees (~2 to 4 km per step)
                step_size = random.uniform(0.015, 0.035)
                ratio = min(step_size / distance, 1.0)
                next_lat = curr_lat + d_lat * ratio + random.uniform(-0.002, 0.002)
                next_lng = curr_lng + d_lng * ratio + random.uniform(-0.002, 0.002)
                speed = random.uniform(45.0, 75.0)

            heading = (math.degrees(math.atan2(d_lng, d_lat)) + 360) % 360

            session, _ = TrackingSession.objects.get_or_create(
                trip=trip,
                defaults={
                    'company': company,
                    'driver': driver,
                    'vehicle': vehicle,
                    'is_active': True,
                    'source': 'simulated'
                }
            )

            now = timezone.now()
            log = LocationLog.objects.create(
                company=company,
                session=session,
                vehicle=vehicle,
                driver=driver,
                trip=trip,
                latitude=Decimal(f"{next_lat:.6f}"),
                longitude=Decimal(f"{next_lng:.6f}"),
                speed_kmh=Decimal(f"{speed:.2f}"),
                heading_degrees=Decimal(f"{heading:.2f}"),
                accuracy_meters=Decimal("5.00"),
                battery_level=random.randint(60, 95),
                source='simulated',
                is_simulated=True,
                timestamp=now
            )

            # Update vehicle cache
            vehicle.last_latitude = log.latitude
            vehicle.last_longitude = log.longitude
            vehicle.last_location_time = now
            vehicle.save(update_fields=['last_latitude', 'last_longitude', 'last_location_time'])

            # Update driver cache
            driver.current_latitude = log.latitude
            driver.current_longitude = log.longitude
            driver.last_location_time = now
            driver.save(update_fields=['current_latitude', 'current_longitude', 'last_location_time'])

            logs_created.append(log)

        return logs_created
