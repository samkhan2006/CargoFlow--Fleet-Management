from datetime import date, timedelta
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.documents.models import CompanyDocument
from apps.common.permissions import UserRoles


class DocumentsAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='National Logistics', slug='national-logistics')

        self.user = User.objects.create_user(
            email='auditor@national.com', password='Password@123',
            role=UserRoles.VIEWER, company=self.company
        )
        CompanyMembership.objects.create(user=self.user, company=self.company, role=UserRoles.VIEWER)

        self.vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-DOCS-1',
            make='Tata', model_name='Signa', year=2024
        )

        self.driver = DriverProfile.objects.create(
            company=self.company, first_name='Rajesh', last_name='Khanna',
            phone='+91 92222 33333', license_number='DL-DOC-1',
            license_expiry=date(2028, 1, 1)
        )

    def test_unified_compliance_scanner_detects_expiring_documents(self):
        """Unified compliance scanner must aggregate vehicle, driver, and company certificates."""
        # 1. Vehicle Insurance expiring in 10 days
        VehicleDocument.objects.create(
            company=self.company, vehicle=self.vehicle,
            doc_type='insurance', document_number='INS-EXP-10',
            expiry_date=date.today() + timedelta(days=10)
        )

        # 2. Driver License already expired (5 days ago)
        DriverDocument.objects.create(
            company=self.company, driver=self.driver,
            doc_type='license', document_number='DL-EXPIRED',
            expiry_date=date.today() - timedelta(days=5)
        )

        # 3. Company GST document valid for 1 year (should not be in 30-day window)
        CompanyDocument.objects.create(
            company=self.company, title='GST Registration',
            doc_type='gst_certificate', document_number='27AAACN0000A1Z5',
            expiry_date=date.today() + timedelta(days=365)
        )

        self.client.force_authenticate(user=self.user)
        res = self.client.get('/api/v1/documents/expiring/?days=30')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        doc_numbers = [d['document_number'] for d in res.data]
        self.assertIn('INS-EXP-10', doc_numbers)
        self.assertIn('DL-EXPIRED', doc_numbers)
        self.assertNotIn('27AAACN0000A1Z5', doc_numbers)

        # Verify status flag
        expired_doc = [d for d in res.data if d['document_number'] == 'DL-EXPIRED'][0]
        self.assertEqual(expired_doc['status'], 'expired')
