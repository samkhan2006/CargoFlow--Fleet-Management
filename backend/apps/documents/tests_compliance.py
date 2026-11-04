from datetime import date, timedelta
from django.utils import timezone
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import Company, User, CompanyMembership
from apps.common.permissions import UserRoles
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.documents.models import CompanyDocument
from apps.documents.compliance_engine import ComplianceEngine, ComplianceStatus, ReminderInterval
from apps.notifications.models import Notification


class FleetComplianceEngineTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.today = timezone.now().date()

        # Company 1 (Primary)
        self.company1 = Company.objects.create(name='Titan Logistics', slug='titan-logistics')
        self.admin1 = User.objects.create_user(
            email='admin@titan.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company1
        )
        CompanyMembership.objects.create(user=self.admin1, company=self.company1, role=UserRoles.COMPANY_ADMIN)

        self.dispatcher1 = User.objects.create_user(
            email='dispatcher@titan.com',
            password='Password@123',
            role=UserRoles.DISPATCHER,
            company=self.company1
        )
        CompanyMembership.objects.create(user=self.dispatcher1, company=self.company1, role=UserRoles.DISPATCHER)

        self.driver_user = User.objects.create_user(
            email='driver@titan.com',
            password='Password@123',
            role=UserRoles.DRIVER,
            company=self.company1
        )
        CompanyMembership.objects.create(user=self.driver_user, company=self.company1, role=UserRoles.DRIVER)

        # Company 2 (Isolation Test)
        self.company2 = Company.objects.create(name='Apex Carriers', slug='apex-carriers')
        self.admin2 = User.objects.create_user(
            email='admin@apex.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company2
        )
        CompanyMembership.objects.create(user=self.admin2, company=self.company2, role=UserRoles.COMPANY_ADMIN)

        # Compliant driver by default
        self.compliant_driver = DriverProfile.objects.create(
            company=self.company1,
            user=self.driver_user,
            first_name='Vikram',
            last_name='Singh',
            phone='+91 98765 43210',
            license_number='DL-MH-2022-001',
            license_category='heavy_transport',
            license_expiry=self.today + timedelta(days=180),
            verification_status='verified',
            status='available',
            is_active=True
        )

        # Compliant vehicle by default
        self.compliant_vehicle = Vehicle.objects.create(
            company=self.company1,
            registration_number='MH-12-TITAN-01',
            make='BharatBenz',
            model_name='3528C',
            year=2024,
            status='available',
            is_active=True
        )
        # Valid insurance
        VehicleDocument.objects.create(
            company=self.company1,
            vehicle=self.compliant_vehicle,
            doc_type='insurance',
            document_number='POL-TITAN-100',
            expiry_date=self.today + timedelta(days=120),
            is_verified=True
        )

    def test_reminder_interval_resolution(self):
        """Verifies mathematical mapping of days remaining to reminder intervals."""
        self.assertEqual(ReminderInterval.resolve_interval(-5), ReminderInterval.INTERVAL_EXPIRED)
        self.assertEqual(ReminderInterval.resolve_interval(0), ReminderInterval.INTERVAL_EXPIRED)
        self.assertEqual(ReminderInterval.resolve_interval(3), ReminderInterval.INTERVAL_7_DAYS)
        self.assertEqual(ReminderInterval.resolve_interval(7), ReminderInterval.INTERVAL_7_DAYS)
        self.assertEqual(ReminderInterval.resolve_interval(10), ReminderInterval.INTERVAL_15_DAYS)
        self.assertEqual(ReminderInterval.resolve_interval(15), ReminderInterval.INTERVAL_15_DAYS)
        self.assertEqual(ReminderInterval.resolve_interval(20), ReminderInterval.INTERVAL_30_DAYS)
        self.assertEqual(ReminderInterval.resolve_interval(30), ReminderInterval.INTERVAL_30_DAYS)
        self.assertIsNone(ReminderInterval.resolve_interval(45))

    def test_reminder_deduplication(self):
        """Proves automated monitoring dispatches alerts on first scan and suppresses duplicates on second scan."""
        # Create expiring driver (due in 10 days -> 15_days interval)
        expiring_driver = DriverProfile.objects.create(
            company=self.company1,
            first_name='Rohan',
            last_name='Mehra',
            phone='+91 99999 11111',
            license_number='DL-MH-2021-999',
            license_expiry=self.today + timedelta(days=10),
            verification_status='verified',
            status='available',
            is_active=True
        )

        # Create expiring vehicle doc (due in 5 days -> 7_days interval)
        VehicleDocument.objects.create(
            company=self.company1,
            vehicle=self.compliant_vehicle,
            doc_type='fitness',
            document_number='FIT-9900',
            expiry_date=self.today + timedelta(days=5),
            is_verified=True
        )

        # First scan
        stats1 = ComplianceEngine.run_compliance_monitoring(company=self.company1, today=self.today)
        self.assertGreaterEqual(stats1['alerts_created'], 2)
        self.assertEqual(stats1['alerts_skipped_duplicates'], 0)

        # Second scan on same day
        stats2 = ComplianceEngine.run_compliance_monitoring(company=self.company1, today=self.today)
        self.assertEqual(stats2['alerts_created'], 0)
        self.assertGreaterEqual(stats2['alerts_skipped_duplicates'], 2)

    def test_trip_assignment_blocked_by_expired_driver_license(self):
        """Strict validation blocks trip assignment when driver licence is expired."""
        expired_driver = DriverProfile.objects.create(
            company=self.company1,
            first_name='Suresh',
            last_name='K',
            phone='+91 98888 77777',
            license_number='DL-EXPIRED-99',
            license_expiry=self.today - timedelta(days=5),
            verification_status='verified',
            status='available',
            is_active=True
        )

        self.client.force_authenticate(user=self.admin1)
        res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-COMPL-01',
            'driver': str(expired_driver.id),
            'vehicle': str(self.compliant_vehicle.id),
            'origin_name': 'Mumbai DC',
            'origin_lat': 18.9438,
            'origin_lng': 72.8354,
            'destination_name': 'Pune DC',
            'destination_lat': 18.5204,
            'destination_lng': 73.8567,
            'scheduled_departure': str(timezone.now() + timedelta(hours=2)),
            'scheduled_arrival': str(timezone.now() + timedelta(hours=6)),
            'cargo_description': 'Auto parts'
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        error_msg = str(res.data.get('errors', {}).get('driver', res.data.get('driver', '')))
        self.assertIn('expired', error_msg.lower())

    def test_trip_assignment_blocked_by_expired_vehicle_document(self):
        """Strict validation blocks trip assignment when vehicle has an expired statutory document."""
        # Add expired PUC to vehicle
        VehicleDocument.objects.create(
            company=self.company1,
            vehicle=self.compliant_vehicle,
            doc_type='pollution_puc',
            document_number='PUC-EXP-001',
            expiry_date=self.today - timedelta(days=2),
            is_verified=True
        )

        self.client.force_authenticate(user=self.admin1)
        res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-COMPL-02',
            'driver': str(self.compliant_driver.id),
            'vehicle': str(self.compliant_vehicle.id),
            'origin_name': 'Mumbai Port',
            'origin_lat': 18.9438,
            'origin_lng': 72.8354,
            'destination_name': 'Nashik Hub',
            'destination_lat': 19.9975,
            'destination_lng': 73.7898,
            'scheduled_departure': str(timezone.now() + timedelta(hours=3)),
            'scheduled_arrival': str(timezone.now() + timedelta(hours=8)),
            'cargo_description': 'Steel coils'
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        error_msg = str(res.data.get('errors', {}).get('vehicle', res.data.get('vehicle', '')))
        self.assertIn('expired', error_msg.lower())

    def test_trip_assignment_blocked_by_unverified_driver(self):
        """Unverified driver cannot be assigned to trips."""
        unverified_driver = DriverProfile.objects.create(
            company=self.company1,
            first_name='Ajay',
            last_name='Dev',
            phone='+91 97777 66666',
            license_number='DL-PENDING-01',
            license_expiry=self.today + timedelta(days=300),
            verification_status='pending_verification',
            status='pending_verification',
            is_active=True
        )

        self.client.force_authenticate(user=self.admin1)
        res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-COMPL-03',
            'driver': str(unverified_driver.id),
            'vehicle': str(self.compliant_vehicle.id),
            'origin_name': 'Mumbai Port',
            'origin_lat': 18.9438,
            'origin_lng': 72.8354,
            'destination_name': 'Goa Terminal',
            'destination_lat': 15.2993,
            'destination_lng': 74.1240,
            'scheduled_departure': str(timezone.now() + timedelta(hours=2)),
            'scheduled_arrival': str(timezone.now() + timedelta(hours=12)),
            'cargo_description': 'FMCG goods'
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_valid_driver_and_vehicle_trip_assignment_succeeds(self):
        """Compliant verified driver and vehicle successfully schedules trip."""
        self.client.force_authenticate(user=self.admin1)
        res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-COMPL-OK',
            'driver': str(self.compliant_driver.id),
            'vehicle': str(self.compliant_vehicle.id),
            'origin_name': 'Bhiwandi Hub',
            'origin_lat': 19.2967,
            'origin_lng': 73.0631,
            'destination_name': 'Ahmedabad Logistics Park',
            'destination_lat': 23.0225,
            'destination_lng': 72.5714,
            'scheduled_departure': str(timezone.now() + timedelta(hours=2)),
            'scheduled_arrival': str(timezone.now() + timedelta(hours=10)),
            'cargo_description': 'Apparel'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['trip_number'], 'TRIP-COMPL-OK')

    def test_cross_tenant_isolation(self):
        """Company 2 admin cannot view Company 1's compliance metrics or documents."""
        # Query overview as Company 2
        self.client.force_authenticate(user=self.admin2)
        res = self.client.get('/api/v1/compliance/overview/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # Should show 0 for Company 2
        self.assertEqual(res.data['metrics']['total_drivers'], 0)
        self.assertEqual(res.data['metrics']['total_vehicles'], 0)
        self.assertEqual(len(res.data['drivers']), 0)
        self.assertEqual(len(res.data['vehicles']), 0)

        # Cross-tenant eligibility check returns 404
        res_elig = self.client.get(f'/api/v1/compliance/check_eligibility/?driver_id={self.compliant_driver.id}')
        self.assertEqual(res_elig.status_code, status.HTTP_404_NOT_FOUND)

    def test_compliance_overview_kpis(self):
        """Dashboard overview accurately aggregates compliance metrics and overall score."""
        # Add a vehicle with expired document
        veh2 = Vehicle.objects.create(
            company=self.company1,
            registration_number='MH-12-EXPIRED-V',
            make='Tata',
            model_name='Signa',
            status='available',
            is_active=True
        )
        VehicleDocument.objects.create(
            company=self.company1,
            vehicle=veh2,
            doc_type='insurance',
            document_number='POL-EXP-2',
            expiry_date=self.today - timedelta(days=10),
            is_verified=True
        )

        self.client.force_authenticate(user=self.admin1)
        res = self.client.get('/api/v1/compliance/overview/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        m = res.data['metrics']
        self.assertEqual(m['total_drivers'], 1)
        self.assertEqual(m['verified_drivers'], 1)
        self.assertEqual(m['total_vehicles'], 2)
        self.assertEqual(m['compliant_vehicles'], 1)
        self.assertEqual(m['vehicles_with_expired_docs'], 1)
        # 2 compliant out of 3 total entities = 66.7%
        self.assertEqual(m['overall_compliance_percentage'], 66.7)

    def test_preflight_eligibility_api(self):
        """Pre-flight eligibility API provides actionable boolean status and error breakdown."""
        self.client.force_authenticate(user=self.dispatcher1)
        # Compliant test
        res = self.client.get(
            f'/api/v1/compliance/check_eligibility/?driver_id={self.compliant_driver.id}&vehicle_id={self.compliant_vehicle.id}'
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['is_eligible'])
        self.assertEqual(len(res.data['errors']), 0)

    def test_notification_permissions(self):
        """Admins and dispatchers can trigger compliance runs; drivers cannot."""
        # Dispatcher permitted
        self.client.force_authenticate(user=self.dispatcher1)
        res_disp = self.client.post('/api/v1/compliance/run_checks/')
        self.assertEqual(res_disp.status_code, status.HTTP_200_OK)

        # Driver forbidden
        self.client.force_authenticate(user=self.driver_user)
        res_drv = self.client.post('/api/v1/compliance/run_checks/')
        self.assertEqual(res_drv.status_code, status.HTTP_403_FORBIDDEN)

    def test_renewed_document_starts_new_reminder_cycle(self):
        """When a document is renewed with a new expiry date, it initiates a new reminder cycle."""
        # 1. Document initially expiring in 5 days
        doc = VehicleDocument.objects.create(
            company=self.company1,
            vehicle=self.compliant_vehicle,
            doc_type='pollution_puc',
            document_number='PUC-CYCLE-1',
            expiry_date=self.today + timedelta(days=5),
            is_verified=True
        )
        stats1 = ComplianceEngine.run_compliance_monitoring(company=self.company1, today=self.today)
        self.assertGreaterEqual(stats1['alerts_created'], 1)

        # 2. Document is renewed to expire in 10 days (new cycle milestone)
        doc.expiry_date = self.today + timedelta(days=10)
        doc.save()

        # 3. Next scan recognizes the renewed expiry date
        stats2 = ComplianceEngine.run_compliance_monitoring(company=self.company1, today=self.today)
        self.assertGreaterEqual(stats2['alerts_created'], 1)

    def test_vehicle_missing_documents_pending_review(self):
        """Active vehicle with zero documents is marked pending review rather than silently compliant."""
        bare_vehicle = Vehicle.objects.create(
            company=self.company1,
            registration_number='MH-12-BARE-01',
            make='Mahindra',
            model_name='Blazo',
            status='available',
            is_active=True
        )
        evaluation = ComplianceEngine.evaluate_vehicle(bare_vehicle, today=self.today)
        self.assertEqual(evaluation['status'], ComplianceStatus.PENDING_REVIEW)
        self.assertTrue(any('No statutory documents' in r for r in evaluation['reasons']))

    def test_uploaded_vehicle_document_not_auto_verified(self):
        """Uploaded documents are not automatically verified upon submission."""
        self.client.force_authenticate(user=self.dispatcher1)
        res = self.client.post('/api/v1/vehicles/documents/', {
            'vehicle': str(self.compliant_vehicle.id),
            'doc_type': 'national_permit',
            'document_number': 'NP-2026-UPLOAD',
            'expiry_date': str(self.today + timedelta(days=90)),
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res.data['is_verified'])
