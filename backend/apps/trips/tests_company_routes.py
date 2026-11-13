from decimal import Decimal
from django.test import TestCase
from datetime import timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import User, Company, CompanyMembership
from apps.common.permissions import UserRoles
from apps.trips.models import CompanyRoute, Trip
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.subscriptions.models import Plan, Subscription


class CompanyRouteTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.plan = Plan.objects.create(
            name="Pro Plan", tier="pro", price_monthly=Decimal("6999.00"), is_active=True
        )

        # Company A
        self.company_a = Company.objects.create(name="Route Carrier A", slug="route-carrier-a", is_active=True)
        Subscription.objects.create(
            company=self.company_a, plan=self.plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=365)
        )
        self.dispatcher_a = User.objects.create_user(
            email="dispatch@carriera.com", password="Password123!",
            role=UserRoles.DISPATCHER, company=self.company_a
        )
        CompanyMembership.objects.create(user=self.dispatcher_a, company=self.company_a, role=UserRoles.DISPATCHER, is_active=True)

        # Company B
        self.company_b = Company.objects.create(name="Route Carrier B", slug="route-carrier-b", is_active=True)
        Subscription.objects.create(
            company=self.company_b, plan=self.plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=365)
        )
        self.dispatcher_b = User.objects.create_user(
            email="dispatch@carrierb.com", password="Password123!",
            role=UserRoles.DISPATCHER, company=self.company_b
        )
        CompanyMembership.objects.create(user=self.dispatcher_b, company=self.company_b, role=UserRoles.DISPATCHER, is_active=True)

    def test_create_route_with_auto_estimation(self):
        self.client.force_authenticate(user=self.dispatcher_a)
        payload = {
            "name": "Delhi to Jaipur Commercial Route",
            "code": "DEL-JAI-01",
            "origin_name": "Delhi Terminal Hub",
            "origin_city": "Delhi",
            "origin_state": "Delhi",
            "origin_lat": 28.6139,
            "origin_lng": 77.2090,
            "destination_name": "Jaipur Transport Nagar",
            "destination_city": "Jaipur",
            "destination_state": "Rajasthan",
            "destination_lat": 26.9124,
            "destination_lng": 75.7873,
            "stops": [
                {"name": "Gurugram Halt", "stop_type": "checkpoint", "lat": 28.4595, "lng": 77.0266, "city": "Gurugram", "notes": "FASTag check"}
            ],
            "route_notes": "Standard express NH48 route."
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Delhi to Jaipur Commercial Route")
        # Ensure distance and duration were automatically estimated
        self.assertGreater(float(res.data['distance_km']), 100.0)
        self.assertGreater(float(res.data['estimated_duration_hours']), 1.0)
        self.assertTrue(len(res.data['polyline_coordinates']) >= 2)

    def test_tenant_isolation_on_routes(self):
        # Create route in Company A
        route_a = CompanyRoute.objects.create(
            company=self.company_a, name="Mumbai Pune Express",
            origin_name="Mumbai", origin_lat=18.94, origin_lng=72.95,
            destination_name="Pune", destination_lat=18.52, destination_lng=73.85
        )
        # Company B cannot see Company A routes
        self.client.force_authenticate(user=self.dispatcher_b)
        res = self.client.get('/api/v1/trips/routes/', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        route_ids = [r['id'] for r in res.data['results']] if 'results' in res.data else [r['id'] for r in res.data]
        self.assertNotIn(str(route_a.id), route_ids)

    def test_delete_route_safety_check_with_active_trips(self):
        self.client.force_authenticate(user=self.dispatcher_a)
        route_a = CompanyRoute.objects.create(
            company=self.company_a, name="Active Transit Route",
            origin_name="Depot X", origin_lat=18.94, origin_lng=72.95,
            destination_name="Depot Y", destination_lat=18.52, destination_lng=73.85
        )

        vehicle = Vehicle.objects.create(company=self.company_a, registration_number="MH-12-RT-01", vehicle_type="semi_trailer", is_active=True)
        driver = DriverProfile.objects.create(company=self.company_a, first_name="Raju", last_name="Kumar", phone="9988776655", is_active=True)
        
        # Active trip running on this route
        trip = Trip.objects.create(
            company=self.company_a, trip_number="TRIP-ROUTE-01",
            vehicle=vehicle, driver=driver, status="in_progress",
            origin_name="Depot X", origin_lat=18.94, origin_lng=72.95,
            destination_name="Depot Y", destination_lat=18.52, destination_lng=73.85,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timezone.timedelta(hours=10)
        )

        # Deleting the route should be blocked
        res_del = self.client.delete(f'/api/v1/trips/routes/{route_a.id}/', HTTP_HOST='localhost')
        self.assertEqual(res_del.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("active trip", res_del.data['detail'])

        # Soft delete flag allows deactivation
        res_soft = self.client.delete(f'/api/v1/trips/routes/{route_a.id}/?soft=1', HTTP_HOST='localhost')
        self.assertEqual(res_soft.status_code, status.HTTP_200_OK)
        route_a.refresh_from_db()
        self.assertFalse(route_a.is_active)
