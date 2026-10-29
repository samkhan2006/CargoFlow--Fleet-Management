from datetime import date
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile
from apps.common.permissions import UserRoles


class VehicleAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company1 = Company.objects.create(name='Alpha Fleet', slug='alpha-fleet')
        self.company2 = Company.objects.create(name='Beta Fleet', slug='beta-fleet')

        self.user1 = User.objects.create_user(
            email='admin@alpha.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company1
        )
        CompanyMembership.objects.create(user=self.user1, company=self.company1, role=UserRoles.COMPANY_ADMIN)

        self.driver1 = DriverProfile.objects.create(
            company=self.company1,
            first_name='Amit',
            last_name='Kumar',
            phone='+91 99999 88888',
            license_number='DL-04-12345',
            license_expiry=date(2028, 1, 1)
        )

    def test_create_and_retrieve_vehicle(self):
        """Test creating a vehicle with specifications and retrieving it."""
        self.client.force_authenticate(user=self.user1)
        res = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-12-AB-1234',
            'make': 'BharatBenz',
            'model_name': '2823R',
            'year': 2024,
            'vehicle_type': 'heavy_truck',
            'fuel_type': 'diesel',
            'capacity_tonnes': '25.00',
            'odometer': 15000,
            'preferred_driver': str(self.driver1.id),
            'status': 'available'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['registration_number'], 'MH-12-AB-1234')
        self.assertEqual(res.data['preferred_driver_name'], 'Amit Kumar')

        # Retrieve vehicle by ID
        v_id = res.data['id']
        detail = self.client.get(f'/api/v1/vehicles/{v_id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data['odometer'], 15000)

    def test_duplicate_registration_number_within_same_company_rejected(self):
        """Ensure a company cannot register duplicate vehicle registration numbers."""
        Vehicle.objects.create(
            company=self.company1,
            registration_number='DL-01-XX-9999',
            make='Tata',
            model_name='Signa',
            year=2023
        )
        self.client.force_authenticate(user=self.user1)
        res = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'DL-01-XX-9999',
            'make': 'Tata',
            'model_name': 'Prima',
            'year': 2024
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_vehicle_filtering_by_status(self):
        """Test filtering vehicles by available, in_maintenance, on_trip."""
        Vehicle.objects.create(
            company=self.company1, registration_number='MH-01-V1', make='Tata', model_name='Ace', status='available'
        )
        Vehicle.objects.create(
            company=self.company1, registration_number='MH-01-V2', make='Tata', model_name='Ace', status='in_maintenance'
        )
        self.client.force_authenticate(user=self.user1)

        res_avail = self.client.get('/api/v1/vehicles/?status=available')
        self.assertEqual(res_avail.status_code, status.HTTP_200_OK)
        regs = [v['registration_number'] for v in res_avail.data['results']]
        self.assertIn('MH-01-V1', regs)
        self.assertNotIn('MH-01-V2', regs)

    def test_vehicle_document_association(self):
        """Test adding and retrieving compliance documents for a vehicle."""
        v = Vehicle.objects.create(
            company=self.company1, registration_number='MH-01-DOC-TEST', make='Tata', model_name='Signa'
        )
        VehicleDocument.objects.create(
            company=self.company1,
            vehicle=v,
            doc_type='insurance',
            document_number='POL-999888'
        )
        self.client.force_authenticate(user=self.user1)
        detail = self.client.get(f'/api/v1/vehicles/{v.id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(len(detail.data['documents']), 1)
        self.assertEqual(detail.data['documents'][0]['document_number'], 'POL-999888')

    def test_vehicle_decommission_or_delete(self):
        """Test deleting or soft-deleting a vehicle."""
        v = Vehicle.objects.create(
            company=self.company1, registration_number='MH-01-DELETE', make='Tata', model_name='Ace'
        )
        self.client.force_authenticate(user=self.user1)
        res = self.client.delete(f'/api/v1/vehicles/{v.id}/')
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        v.refresh_from_db()
        self.assertFalse(v.is_active)
        self.assertEqual(v.status, 'decommissioned')
