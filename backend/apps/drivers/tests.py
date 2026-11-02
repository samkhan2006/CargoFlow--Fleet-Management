from datetime import date, timedelta
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import Company, User, CompanyMembership
from apps.drivers.models import DriverProfile, DriverDocument
from apps.vehicles.models import Vehicle
from apps.trips.models import Trip
from apps.audit.models import AuditLog
from apps.common.permissions import UserRoles


class DriverAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Express Cargo', slug='express-cargo')

        self.admin_user = User.objects.create_user(
            email='admin@express.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.admin_user, company=self.company, role=UserRoles.COMPANY_ADMIN)

        self.driver_user = User.objects.create_user(
            email='driver@express.com',
            password='Password@123',
            role=UserRoles.DRIVER,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.driver_user, company=self.company, role=UserRoles.DRIVER)

    def test_create_and_list_drivers(self):
        """Test registering a new driver profile with license and emergency contact."""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post('/api/v1/drivers/', {
            'first_name': 'Suresh',
            'last_name': 'Raina',
            'phone': '+91 91234 56789',
            'emergency_contact': '+91 99887 76655',
            'license_number': 'MH-14-2015-001234',
            'license_category': 'heavy_transport',
            'license_expiry': str(date.today() + timedelta(days=730)),
            'experience_years': 8,
            'status': 'available'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['full_name'], 'Suresh Raina')

        list_res = self.client.get('/api/v1/drivers/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        names = [d['full_name'] for d in list_res.data['results']]
        self.assertIn('Suresh Raina', names)

    def test_my_profile_endpoint_for_driver(self):
        """Test /api/v1/drivers/my_profile/ returns the authenticated driver's profile."""
        profile = DriverProfile.objects.create(
            company=self.company,
            user=self.driver_user,
            first_name='Dave',
            last_name='Driver',
            phone='+91 99999 00000',
            license_number='DL-999-XYZ',
            license_expiry=date(2028, 1, 1)
        )
        self.client.force_authenticate(user=self.driver_user)
        res = self.client.get('/api/v1/drivers/my_profile/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['id'], str(profile.id))
        self.assertEqual(res.data['license_number'], 'DL-999-XYZ')

    def test_driver_document_creation(self):
        """Test uploading statutory driver documents (commercial badge, medical certificate)."""
        profile = DriverProfile.objects.create(
            company=self.company,
            first_name='Karan',
            last_name='Sharma',
            phone='+91 98765 43210',
            license_number='DL-555-ABC',
            license_expiry=date(2028, 1, 1)
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post('/api/v1/drivers/documents/', {
            'driver': str(profile.id),
            'doc_type': 'license',
            'document_number': 'DL-555-ABC',
            'expiry_date': str(date.today() + timedelta(days=365))
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['doc_type'], 'license')

    def test_admin_verifies_pending_driver_and_audit_logged(self):
        """Admin successfully verifies a pending driver licence and generates audit log."""
        driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Ramesh',
            last_name='Yadav',
            phone='+91 97777 11111',
            license_number='MH-12-2020-0099',
            status='pending_verification',
            verification_status='pending_verification',
            is_active=True
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(f'/api/v1/drivers/{driver.id}/verify/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['verification_status'], 'verified')
        self.assertEqual(res.data['status'], 'available')

        driver.refresh_from_db()
        self.assertEqual(driver.verification_status, 'verified')
        self.assertEqual(driver.status, 'available')
        self.assertEqual(driver.verified_by, self.admin_user)
        self.assertIsNotNone(driver.verified_at)

        # Verify audit log
        log = AuditLog.objects.filter(resource_type='DriverProfile', resource_id=str(driver.id), action='approval').first()
        self.assertIsNotNone(log)
        self.assertEqual(log.details.get('action'), 'licence_verified')
        self.assertEqual(log.details.get('new_status'), 'verified')

    def test_admin_rejects_driver_with_reason(self):
        """Admin rejects a driver licence with a required reason."""
        driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Sanjay',
            last_name='Dutt',
            phone='+91 97777 22222',
            license_number='MH-12-2020-0088',
            status='pending_verification',
            verification_status='pending_verification',
            is_active=True
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(f'/api/v1/drivers/{driver.id}/reject/', {
            'reason': 'Licence document image is unreadable / blurred.'
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['verification_status'], 'rejected')
        self.assertEqual(res.data['status'], 'rejected')

        driver.refresh_from_db()
        self.assertEqual(driver.verification_status, 'rejected')
        self.assertEqual(driver.rejection_reason, 'Licence document image is unreadable / blurred.')

        # Verify audit log
        log = AuditLog.objects.filter(resource_type='DriverProfile', resource_id=str(driver.id), action='rejection').first()
        self.assertIsNotNone(log)
        self.assertEqual(log.details.get('reason'), 'Licence document image is unreadable / blurred.')

    def test_rejection_without_reason_blocked(self):
        """Rejecting a driver licence without providing a reason must be blocked (HTTP 400)."""
        driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Anil',
            last_name='Kapoor',
            phone='+91 97777 33333',
            license_number='MH-12-2020-0077',
            status='pending_verification',
            verification_status='pending_verification'
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(f'/api/v1/drivers/{driver.id}/reject/', {'reason': '   '}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('reason', res.data)

    def test_admin_requests_correction(self):
        """Admin requests correction with a message, and message is required."""
        driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Govinda',
            last_name='Ahuja',
            phone='+91 97777 44444',
            license_number='MH-12-2020-0066',
            status='pending_verification',
            verification_status='pending_verification'
        )
        self.client.force_authenticate(user=self.admin_user)

        # Missing message blocked
        res_empty = self.client.post(f'/api/v1/drivers/{driver.id}/request_correction/', {'message': ''}, format='json')
        self.assertEqual(res_empty.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid message accepted
        res = self.client.post(f'/api/v1/drivers/{driver.id}/request_correction/', {
            'message': 'Please re-upload a clear photograph of the back of your driving licence.'
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['verification_status'], 'correction_required')

        driver.refresh_from_db()
        self.assertEqual(driver.verification_status, 'correction_required')
        self.assertEqual(driver.correction_message, 'Please re-upload a clear photograph of the back of your driving licence.')

    def test_driver_cannot_verify_own_licence(self):
        """Driver accounts are strictly prohibited from approving their own licences."""
        driver_profile = DriverProfile.objects.create(
            company=self.company,
            user=self.driver_user,
            first_name='Self',
            last_name='Driver',
            phone='+91 91111 22222',
            license_number='DL-SELF-123',
            status='pending_verification',
            verification_status='pending_verification'
        )
        self.client.force_authenticate(user=self.driver_user)
        res = self.client.post(f'/api/v1/drivers/{driver_profile.id}/verify/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_cross_tenant_verification_blocked(self):
        """Company A administrator cannot verify Company B's drivers."""
        other_company = Company.objects.create(name='Other Fleet Ltd', slug='other-fleet')
        other_driver = DriverProfile.objects.create(
            company=other_company,
            first_name='Foreign',
            last_name='Driver',
            phone='+91 92222 33333',
            license_number='DL-FOREIGN-1',
            status='pending_verification',
            verification_status='pending_verification'
        )
        self.client.force_authenticate(user=self.admin_user)
        # Because of tenant filtering, get_object returns 404
        res = self.client.post(f'/api/v1/drivers/{other_driver.id}/verify/')
        self.assertIn(res.status_code, [status.HTTP_404_NOT_FOUND, status.HTTP_403_FORBIDDEN])

    def test_invalid_status_transitions_rejected(self):
        """Verifying already verified driver or decommissioned driver must return HTTP 400."""
        self.client.force_authenticate(user=self.admin_user)

        # 1. Already verified
        verified_driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Verified',
            last_name='Driver',
            phone='+91 93333 44444',
            license_number='DL-VERIFIED-1',
            status='available',
            verification_status='verified'
        )
        res_already = self.client.post(f'/api/v1/drivers/{verified_driver.id}/verify/')
        self.assertEqual(res_already.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Decommissioned driver
        decomm_driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Decomm',
            last_name='Driver',
            phone='+91 94444 55555',
            license_number='DL-DECOMM-1',
            status='decommissioned',
            verification_status='pending_verification',
            is_active=False
        )
        res_decomm = self.client.post(f'/api/v1/drivers/{decomm_driver.id}/verify/')
        self.assertEqual(res_decomm.status_code, status.HTTP_400_BAD_REQUEST)

    def test_resubmit_licence_workflow(self):
        """Driver in correction_required can resubmit licence back to pending_verification."""
        driver_profile = DriverProfile.objects.create(
            company=self.company,
            user=self.driver_user,
            first_name='Dave',
            last_name='Driver',
            phone='+91 95555 66666',
            license_number='DL-CORR-1',
            status='correction_required',
            verification_status='correction_required',
            correction_message='Need back scan'
        )
        self.client.force_authenticate(user=self.driver_user)
        res = self.client.post(f'/api/v1/drivers/{driver_profile.id}/resubmit/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['verification_status'], 'pending_verification')
        self.assertEqual(res.data['status'], 'pending_verification')

        driver_profile.refresh_from_db()
        self.assertEqual(driver_profile.verification_status, 'pending_verification')
        self.assertEqual(driver_profile.correction_message, '')

    def test_unverified_driver_cannot_be_assigned_to_trips(self):
        """Drivers in pending_verification, rejected, or correction_required cannot be assigned to trips."""
        vehicle = Vehicle.objects.create(
            company=self.company,
            registration_number='MH12AB9999',
            make='Tata',
            model_name='Prima',
            is_active=True,
            status='available'
        )
        unverified_driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Pending',
            last_name='Driver',
            phone='+91 96666 77777',
            license_number='DL-TRIP-PENDING',
            status='pending_verification',
            verification_status='pending_verification',
            is_active=True
        )

        self.client.force_authenticate(user=self.admin_user)

        # 1. Attempt assigning pending_verification driver
        dep_time = timezone.now() + timedelta(hours=2)
        arr_time = timezone.now() + timedelta(hours=8)
        res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-VERIF-01',
            'vehicle': str(vehicle.id),
            'driver': str(unverified_driver.id),
            'origin_name': 'Mumbai DC',
            'origin_lat': '19.0760',
            'origin_lng': '72.8777',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.5204',
            'destination_lng': '73.8567',
            'scheduled_departure': dep_time.isoformat(),
            'scheduled_arrival': arr_time.isoformat(),
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        errors = res.data.get('errors') or res.data
        self.assertIn('driver', errors)

        # 2. Approve driver licence
        res_verify = self.client.post(f'/api/v1/drivers/{unverified_driver.id}/verify/')
        self.assertEqual(res_verify.status_code, status.HTTP_200_OK)

        # 3. Trip assignment now succeeds
        res_success = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-VERIF-02',
            'vehicle': str(vehicle.id),
            'driver': str(unverified_driver.id),
            'origin_name': 'Mumbai DC',
            'origin_lat': '19.0760',
            'origin_lng': '72.8777',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.5204',
            'destination_lng': '73.8567',
            'scheduled_departure': dep_time.isoformat(),
            'scheduled_arrival': arr_time.isoformat(),
        }, format='json')
        self.assertEqual(res_success.status_code, status.HTTP_201_CREATED)
