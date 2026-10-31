from decimal import Decimal
from datetime import date, timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip
from apps.tracking.models import LocationLog, TrackingSession
from apps.common.permissions import UserRoles


class TrackingAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Global Express', slug='global-express')

        from apps.subscriptions.models import Plan, Subscription
        pro_plan, _ = Plan.objects.get_or_create(
            tier='professional',
            defaults={'name': 'Professional', 'has_live_tracking': True, 'has_advanced_analytics': True}
        )
        pro_plan.has_live_tracking = True
        pro_plan.save()
        Subscription.objects.create(
            company=self.company, plan=pro_plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=30)
        )

        self.user = User.objects.create_user(
            email='admin@global.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company
        )
        CompanyMembership.objects.create(user=self.user, company=self.company, role=UserRoles.COMPANY_ADMIN)

        self.driver = DriverProfile.objects.create(
            company=self.company, first_name='Vikram', last_name='Singh',
            phone='+91 99999 44444', license_number='DL-99-GLOBAL',
            license_expiry=date(2028, 1, 1)
        )

        self.vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-TRACK-1',
            make='BharatBenz', model_name='3528C', year=2024,
            preferred_driver=self.driver, status='available'
        )

        self.trip = Trip.objects.create(
            company=self.company, trip_number='TRIP-TRACK-1',
            vehicle=self.vehicle, driver=self.driver,
            origin_name='Navi Mumbai', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='Pune Ring Road', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=3),
            status='in_progress'
        )

    def test_ingest_location_from_driver_mobile(self):
        """Test ingesting GPS coordinates from driver browser and updating vehicle last location."""
        self.client.force_authenticate(user=self.user)
        payload = {
            'trip_id': str(self.trip.id),
            'latitude': 18.9800,
            'longitude': 73.1200,
            'speed_kmh': 65.5,
            'heading_degrees': 135.0,
            'accuracy_meters': 4.5,
            'source': 'driver_mobile',
            'is_simulated': False
        }
        res = self.client.post('/api/v1/tracking/locations/ingest/', payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Verify location log stored
        self.assertTrue(LocationLog.objects.filter(trip=self.trip, vehicle=self.vehicle).exists())

        # Verify vehicle updated
        self.vehicle.refresh_from_db()
        self.assertAlmostEqual(float(self.vehicle.last_latitude), 18.9800, places=3)
        self.assertAlmostEqual(float(self.vehicle.last_longitude), 73.1200, places=3)

    def test_live_map_status_indicators(self):
        """Test live map returns correct state (live, simulated, stale, offline)."""
        self.client.force_authenticate(user=self.user)

        # Vehicle with fresh live log
        LocationLog.objects.create(
            company=self.company, vehicle=self.vehicle, trip=self.trip,
            latitude=Decimal('18.9800'), longitude=Decimal('73.1200'),
            timestamp=timezone.now(), is_simulated=False
        )
        self.vehicle.last_latitude = Decimal('18.9800')
        self.vehicle.last_longitude = Decimal('73.1200')
        self.vehicle.last_location_time = timezone.now()
        self.vehicle.save()

        res = self.client.get('/api/v1/tracking/live-map/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(len(res.data) > 0)
        item = [x for x in res.data if x['vehicle_id'] == str(self.vehicle.id)][0]
        self.assertEqual(item['tracking_state'], 'live')

        # Test stale state (> 15 minutes)
        self.vehicle.last_location_time = timezone.now() - timedelta(minutes=20)
        self.vehicle.save()
        res_stale = self.client.get('/api/v1/tracking/live-map/')
        item_stale = [x for x in res_stale.data if x['vehicle_id'] == str(self.vehicle.id)][0]
        self.assertEqual(item_stale['tracking_state'], 'stale')

    def test_simulate_step_advances_active_trips(self):
        """Test simulate step endpoint moves active trips along route coordinates."""
        self.client.force_authenticate(user=self.user)
        res = self.client.post('/api/v1/tracking/simulate-step/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'success')
        self.assertGreaterEqual(res.data['simulated_updates_count'], 1)

    def test_vehicle_trail_endpoint(self):
        """Test retrieving historical breadcrumb coordinates for a vehicle."""
        for i in range(5):
            LocationLog.objects.create(
                company=self.company, vehicle=self.vehicle, trip=self.trip,
                latitude=Decimal(f'18.{9000 + i * 100}'),
                longitude=Decimal(f'73.{1000 + i * 100}'),
                timestamp=timezone.now() - timedelta(minutes=10 - i)
            )

        self.client.force_authenticate(user=self.user)
        res = self.client.get(f'/api/v1/tracking/trail/{self.vehicle.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 5)
