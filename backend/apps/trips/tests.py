from datetime import date, timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip, RouteStop, TripIncident
from apps.common.permissions import UserRoles


class TripAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Titan Logistics', slug='titan-logistics')

        self.admin = User.objects.create_user(
            email='admin@titan.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN)

        self.driver_user = User.objects.create_user(
            email='driver@titan.com', password='Password@123',
            role=UserRoles.DRIVER, company=self.company
        )
        CompanyMembership.objects.create(user=self.driver_user, company=self.company, role=UserRoles.DRIVER)

        self.driver_profile = DriverProfile.objects.create(
            company=self.company, user=self.driver_user,
            first_name='Anil', last_name='Verma',
            phone='+91 98888 12345', license_number='DL-99-TITAN',
            license_expiry=date(2028, 1, 1),
            verification_status='verified'
        )

        self.vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-TT-1000',
            make='Tata', model_name='Signa', year=2024,
            odometer=50000, status='available'
        )

    def test_schedule_and_assign_trip(self):
        """Test scheduling a trip and assigning driver & vehicle."""
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-2026-TEST',
            'vehicle': str(self.vehicle.id),
            'driver': str(self.driver_profile.id),
            'origin_name': 'Mumbai Port',
            'origin_lat': 18.9438,
            'origin_lng': 72.8354,
            'destination_name': 'Pune Industrial Hub',
            'destination_lat': 18.5204,
            'destination_lng': 73.8567,
            'scheduled_departure': str(timezone.now() + timedelta(hours=2)),
            'scheduled_arrival': str(timezone.now() + timedelta(hours=6)),
            'cargo_description': 'Container electronics',
            'cargo_weight_tonnes': '14.50',
            'customer_name': 'Reliance Retail',
            'customer_reference': 'PO-991122',
            'revenue': '24000.00',
            'distance_km': '150.00',
            'status': 'scheduled'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['trip_number'], 'TRIP-2026-TEST')

    def test_start_trip_odometer_validation(self):
        """Starting trip must reject start odometer less than vehicle odometer."""
        trip = Trip.objects.create(
            company=self.company, trip_number='TRIP-ODO-1',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='Origin', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='Dest', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='assigned'
        )
        self.client.force_authenticate(user=self.driver_user)

        # Vehicle odometer is 50000. Submitting 49000 must fail.
        res_fail = self.client.post(f'/api/v1/trips/{trip.id}/start_trip/', {
            'start_odometer': 49000
        })
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # Submitting 50000 or greater must succeed
        res_ok = self.client.post(f'/api/v1/trips/{trip.id}/start_trip/', {
            'start_odometer': 50000
        })
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        trip.refresh_from_db()
        self.assertEqual(trip.status, 'in_progress')
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.status, 'on_trip')

    def test_complete_trip_updates_vehicle_odometer(self):
        """Completing trip must validate end odometer >= start odometer and update vehicle."""
        trip = Trip.objects.create(
            company=self.company, trip_number='TRIP-ODO-COMPLETE',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='Origin', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='Dest', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=timezone.now() - timedelta(hours=5),
            scheduled_arrival=timezone.now(),
            start_odometer=50000,
            status='in_progress'
        )
        self.vehicle.status = 'on_trip'
        self.vehicle.save()

        self.client.force_authenticate(user=self.driver_user)

        # End odometer less than start odometer must fail
        res_fail = self.client.post(f'/api/v1/trips/{trip.id}/complete_trip/', {
            'end_odometer': 49900
        })
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid end odometer
        res_ok = self.client.post(f'/api/v1/trips/{trip.id}/complete_trip/', {
            'end_odometer': 50250
        })
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        trip.refresh_from_db()
        self.assertEqual(trip.status, 'completed')
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.odometer, 50250)
        self.assertEqual(self.vehicle.status, 'available')

    def test_trip_incident_reporting(self):
        """Driver can report delay or breakdown incident on an active trip."""
        trip = Trip.objects.create(
            company=self.company, trip_number='TRIP-INCIDENT',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='Origin', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='Dest', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='in_progress'
        )
        self.client.force_authenticate(user=self.driver_user)
        res = self.client.post(f'/api/v1/trips/{trip.id}/report_incident/', {
            'incident_type': 'breakdown',
            'severity': 'high',
            'location_description': 'NH48 km marker 142 near Lonavala',
            'description': 'Engine overheating and coolant leakage',
            'causes_delay': True,
            'estimated_delay_hours': '3.50'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        trip.refresh_from_db()
        self.assertEqual(trip.status, 'delayed')
        self.assertIn('Engine overheating', trip.delay_reason)

    def test_my_trips_filters_to_authenticated_driver(self):
        """Driver calling /my_trips/ should only see their assigned trips."""
        t1 = Trip.objects.create(
            company=self.company, trip_number='TRIP-D1',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='A', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='B', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=2)
        )
        # Another driver's trip
        other_driver = DriverProfile.objects.create(
            company=self.company, first_name='Other', last_name='Driver',
            phone='+91 90000 00000', license_number='DL-OTHER',
            license_expiry=date(2028, 1, 1),
            verification_status='verified'
        )
        t2 = Trip.objects.create(
            company=self.company, trip_number='TRIP-D2',
            vehicle=self.vehicle, driver=other_driver,
            origin_name='C', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='D', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=2)
        )

        self.client.force_authenticate(user=self.driver_user)
        res = self.client.get('/api/v1/trips/my_trips/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        trip_ids = [t['id'] for t in res.data]
        self.assertIn(str(t1.id), trip_ids)
        self.assertNotIn(str(t2.id), trip_ids)

    def test_prevent_overlapping_driver_or_vehicle_assignment(self):
        """Scheduling a trip overlapping an existing assignment must be rejected with conflict validation."""
        now = timezone.now()
        Trip.objects.create(
            company=self.company, trip_number='TRIP-EXISTING-1',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='A', origin_lat=19.0330, origin_lng=73.0297,
            destination_name='B', destination_lat=18.5204, destination_lng=73.8567,
            scheduled_departure=now + timedelta(hours=2),
            scheduled_arrival=now + timedelta(hours=6),
            status='scheduled'
        )

        self.client.force_authenticate(user=self.admin)

        # Attempt to schedule an overlapping trip (departure at now+4h, arrival at now+8h)
        # 1. Driver conflict
        other_vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-TT-9999',
            make='BharatBenz', model_name='2823R', year=2024,
            odometer=10000, status='available'
        )
        res_driver_conflict = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-OVERLAP-DRIVER',
            'vehicle': str(other_vehicle.id),
            'driver': str(self.driver_profile.id),
            'origin_name': 'X', 'origin_lat': 19.0, 'origin_lng': 73.0,
            'destination_name': 'Y', 'destination_lat': 18.0, 'destination_lng': 73.0,
            'scheduled_departure': str(now + timedelta(hours=3)),
            'scheduled_arrival': str(now + timedelta(hours=7)),
            'status': 'scheduled'
        })
        self.assertEqual(res_driver_conflict.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Conflict detected', str(res_driver_conflict.data))

        # 2. Vehicle conflict
        other_driver = DriverProfile.objects.create(
            company=self.company, first_name='Suresh', last_name='Patil',
            phone='+91 91111 22222', license_number='DL-SURESH',
            license_expiry=date(2028, 1, 1),
            verification_status='verified'
        )
        res_vehicle_conflict = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-OVERLAP-VEHICLE',
            'vehicle': str(self.vehicle.id),
            'driver': str(other_driver.id),
            'origin_name': 'X', 'origin_lat': 19.0, 'origin_lng': 73.0,
            'destination_name': 'Y', 'destination_lat': 18.0, 'destination_lng': 73.0,
            'scheduled_departure': str(now + timedelta(hours=4)),
            'scheduled_arrival': str(now + timedelta(hours=8)),
            'status': 'scheduled'
        })
        self.assertEqual(res_vehicle_conflict.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Conflict detected', str(res_vehicle_conflict.data))

    def test_route_stop_completion_and_proof_of_delivery(self):
        """Driver can mark route stops completed and record proof-of-delivery."""
        trip = Trip.objects.create(
            company=self.company, trip_number='TRIP-POD-TEST',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='Depot A', origin_lat=19.0, origin_lng=73.0,
            destination_name='Hub B', destination_lat=18.5, destination_lng=73.8,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='in_progress'
        )
        stop = RouteStop.objects.create(
            company=self.company, trip=trip, stop_order=1,
            stop_name='Customer Warehouse Stop',
            latitude=18.7, longitude=73.4, stop_type='dropoff'
        )

        self.client.force_authenticate(user=self.driver_user)

        # 1. Complete route stop
        res_stop = self.client.post(f'/api/v1/trips/stops/{stop.id}/complete_stop/')
        self.assertEqual(res_stop.status_code, status.HTTP_200_OK)
        stop.refresh_from_db()
        self.assertTrue(stop.is_completed)
        self.assertIsNotNone(stop.actual_departure)

        # 2. Record Proof of Delivery
        res_pod = self.client.post(f'/api/v1/trips/{trip.id}/proof_of_delivery/', {
            'stop': str(stop.id),
            'recipient_name': 'Ramesh Sharma',
            'recipient_phone': '+91 98765 43210',
            'notes': 'Delivered in sound condition, sealed barcode verified',
            'signature_data': 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
        })
        self.assertEqual(res_pod.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_pod.data['recipient_name'], 'Ramesh Sharma')

    def test_trip_event_timeline(self):
        """Trip timeline aggregates creation, departure, stops, incidents, and completion chronologically."""
        trip = Trip.objects.create(
            company=self.company, trip_number='TRIP-TIMELINE-1',
            vehicle=self.vehicle, driver=self.driver_profile,
            origin_name='Port', origin_lat=18.9, origin_lng=72.8,
            destination_name='Factory', destination_lat=18.5, destination_lng=73.8,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=3),
            actual_departure=timezone.now(),
            start_odometer=50000,
            status='in_progress'
        )
        RouteStop.objects.create(
            company=self.company, trip=trip, stop_order=1,
            stop_name='Toll Plaza 1', latitude=18.7, longitude=73.2,
            stop_type='checkpoint', is_completed=True
        )

        self.client.force_authenticate(user=self.admin)
        res = self.client.get(f'/api/v1/trips/{trip.id}/timeline/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('events', res.data)
        event_types = [e['type'] for e in res.data['events']]
        self.assertIn('created', event_types)
        self.assertIn('started', event_types)
        self.assertIn('stop', event_types)

    def test_public_shipment_tracking_safe_fields(self):
        """Public shipment tracking endpoint provides tracking without exposing internal revenue or driver PII."""
        from apps.trips.models import Customer, Shipment
        customer = Customer.objects.create(company=self.company, name='OmniCorp Logistics')
        shipment = Shipment.objects.create(
            company=self.company, customer=customer,
            tracking_number='SHP-TEST-001',
            origin_name='Mumbai Warehouse',
            destination_name='Pune Distribution Center',
            package_description='Automotive precision gears',
            weight_kg=450.00,
            status='in_transit',
            public_tracking_token='test-secret-token-12345'
        )

        # Unauthenticated request
        self.client.force_authenticate(user=None)
        res = self.client.get('/api/v1/trips/shipments/track/?token=test-secret-token-12345')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['tracking_number'], 'SHP-TEST-001')
        self.assertEqual(res.data['carrier_name'], self.company.name)
        self.assertIn('events_timeline', res.data)
        # CRITICAL SECURITY CHECK: No internal financial or driver personal data
        self.assertNotIn('revenue', res.data)
        self.assertNotIn('profit', res.data)
        self.assertNotIn('driver_phone', res.data)
        self.assertNotIn('license_number', res.data)

    def test_estimate_route_endpoint(self):
        """Route estimation endpoint returns estimated distance and coordinates."""
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/trips/estimate_route/', {
            'points': [
                {'lat': 18.9438, 'lng': 72.8354},  # Mumbai
                {'lat': 18.5204, 'lng': 73.8567}   # Pune
            ]
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn(res.data['status'], ['success'])
        self.assertGreater(res.data['distance_km'], 50)
        self.assertGreater(len(res.data['coordinates']), 1)

