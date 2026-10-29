from decimal import Decimal
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle
from apps.trips.models import Trip
from apps.common.permissions import UserRoles


class ReportsAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Report Fleet', slug='report-fleet')

        self.admin = User.objects.create_user(
            email='admin@report.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN)

        self.superadmin = User.objects.create_superuser(
            email='super@fleetora.app', password='SuperPassword@123',
            role=UserRoles.SUPERADMIN
        )

        Vehicle.objects.create(
            company=self.company, registration_number='MH-04-REP-1',
            make='Tata', model_name='Signa', status='available'
        )

    def test_tenant_dashboard_summary_kpis(self):
        """Test tenant dashboard summary returns fleet, trips, and financial KPIs."""
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/reports/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('fleet', res.data)
        self.assertIn('trips', res.data)
        self.assertIn('financials', res.data)
        self.assertEqual(res.data['fleet']['total_vehicles'], 1)
        self.assertEqual(res.data['company']['slug'], 'report-fleet')

    def test_superadmin_dashboard_authorization(self):
        """Test only Superadmin can access /api/v1/reports/superadmin/."""
        # Ordinary company admin must get 403 Forbidden
        self.client.force_authenticate(user=self.admin)
        forbidden_res = self.client.get('/api/v1/reports/superadmin/')
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # Root superadmin must get 200 OK with global telemetry
        self.client.force_authenticate(user=self.superadmin)
        ok_res = self.client.get('/api/v1/reports/superadmin/')
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertIn('platform_metrics', ok_res.data)
        self.assertIn('total_companies', ok_res.data['platform_metrics'])
