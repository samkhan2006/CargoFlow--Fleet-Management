from datetime import date, timedelta
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.drivers.models import DriverProfile, DriverDocument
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
