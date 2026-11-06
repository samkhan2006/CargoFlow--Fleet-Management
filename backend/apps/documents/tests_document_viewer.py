import os
from decimal import Decimal
from datetime import timedelta
from django.utils import timezone
from django.test import TestCase
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import User, Company, CompanyMembership
from apps.common.permissions import UserRoles
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.documents.models import CompanyDocument
from apps.subscriptions.models import Plan, Subscription


class DocumentViewerTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.plan = Plan.objects.create(
            name="Pro", tier="pro", price_monthly=Decimal("6999.00"), is_active=True
        )

        # Company A
        self.company_a = Company.objects.create(name="Fleet A", slug="fleet-a", is_active=True)
        Subscription.objects.create(
            company=self.company_a, plan=self.plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=365)
        )
        self.user_a = User.objects.create_user(
            email="dispatcher@fleeta.com", password="Password123!",
            role=UserRoles.DISPATCHER, company=self.company_a
        )
        CompanyMembership.objects.create(user=self.user_a, company=self.company_a, role=UserRoles.DISPATCHER, is_active=True)

        # Company B
        self.company_b = Company.objects.create(name="Fleet B", slug="fleet-b", is_active=True)
        Subscription.objects.create(
            company=self.company_b, plan=self.plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=365)
        )
        self.user_b = User.objects.create_user(
            email="dispatcher@fleetb.com", password="Password123!",
            role=UserRoles.DISPATCHER, company=self.company_b
        )
        CompanyMembership.objects.create(user=self.user_b, company=self.company_b, role=UserRoles.DISPATCHER, is_active=True)

        # Create dummy PDF file
        self.dummy_pdf = SimpleUploadedFile("insurance_policy.pdf", b"%PDF-1.4 test dummy content", content_type="application/pdf")
        
        # Vehicle document in Company A
        self.vehicle_a = Vehicle.objects.create(
            company=self.company_a, registration_number="MH-12-TEST-01", vehicle_type="semi_trailer", is_active=True
        )
        self.veh_doc = VehicleDocument.objects.create(
            company=self.company_a, vehicle=self.vehicle_a, doc_type="insurance",
            document_number="POL-123456", document_file=self.dummy_pdf
        )

    def tearDown(self):
        if self.veh_doc.document_file:
            try:
                self.veh_doc.document_file.delete(save=False)
            except Exception:
                pass

    def test_document_metadata_endpoint(self):
        self.client.force_authenticate(user=self.user_a)
        res = self.client.get(f'/api/v1/documents/metadata/vehicle/{self.veh_doc.id}/', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['document_number'], "POL-123456")
        self.assertEqual(res.data['category'], "vehicle")
        self.assertTrue(res.data['has_file'])
        self.assertIn("stream_url", res.data)

    def test_document_streaming_endpoint(self):
        self.client.force_authenticate(user=self.user_a)
        res = self.client.get(f'/api/v1/documents/stream/vehicle/{self.veh_doc.id}/', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('application/pdf', res['Content-Type'])
        self.assertIn('inline', res['Content-Disposition'])

    def test_document_download_endpoint(self):
        self.client.force_authenticate(user=self.user_a)
        res = self.client.get(f'/api/v1/documents/stream/vehicle/{self.veh_doc.id}/?download=1', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('attachment', res['Content-Disposition'])

    def test_cross_tenant_document_access_blocked(self):
        # Company B user cannot access Company A document
        self.client.force_authenticate(user=self.user_b)
        res = self.client.get(f'/api/v1/documents/stream/vehicle/{self.veh_doc.id}/', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

        res_meta = self.client.get(f'/api/v1/documents/metadata/vehicle/{self.veh_doc.id}/', HTTP_HOST='localhost')
        self.assertEqual(res_meta.status_code, status.HTTP_404_NOT_FOUND)
