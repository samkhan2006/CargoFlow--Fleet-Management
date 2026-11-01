from datetime import timedelta
from django.utils import timezone
from decimal import Decimal
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle
from apps.trips.models import Trip
from apps.subscriptions.models import Plan, Subscription
from apps.common.permissions import UserRoles


class ReportsAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Report Fleet', slug='report-fleet')

        pro_plan, _ = Plan.objects.get_or_create(
            tier='professional',
            defaults={'name': 'Professional', 'has_live_tracking': True, 'has_advanced_analytics': True}
        )
        pro_plan.has_advanced_analytics = True
        pro_plan.save()
        Subscription.objects.create(
            company=self.company, plan=pro_plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=30)
        )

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

    def test_business_intelligence_analytics(self):
        """Test business intelligence endpoint returns structured BI metrics."""
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/reports/business_intelligence/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('kpis', res.data)
        self.assertIn('monthly_trends', res.data)
        self.assertIn('vehicle_performance', res.data)
        self.assertIn('driver_scorecards', res.data)
        self.assertIn('corridor_profitability', res.data)
        self.assertIn('customer_analytics', res.data)
        self.assertIn('branch_metrics', res.data)

    def test_csv_export_endpoints(self):
        """Test downloading CSV exports for trips, fuel, profitability, and drivers."""
        self.client.force_authenticate(user=self.admin)

        endpoints = [
            '/api/v1/reports/export/trips/',
            '/api/v1/reports/export/fuel/',
            '/api/v1/reports/export/profitability/',
            '/api/v1/reports/export/drivers/',
        ]
        for url in endpoints:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res['Content-Type'], 'text/csv')
            self.assertIn('attachment; filename=', res['Content-Disposition'])

    def test_dashboard_summary_with_empty_and_populated_trips(self):
        """Test dashboard summary returns safe structured telemetry for active trips."""
        from apps.drivers.models import DriverProfile
        from decimal import Decimal
        driver = DriverProfile.objects.create(
            company=self.company,
            first_name='Ramesh',
            last_name='Kumar',
            phone='+91 99999 00000',
            license_number='MH-DL-TEST',
            license_expiry=timezone.now().date() + timedelta(days=180),
            status='available'
        )
        Trip.objects.create(
            company=self.company,
            trip_number='TRP-TEST-1',
            vehicle=Vehicle.objects.filter(company=self.company).first(),
            driver=driver,
            origin_name='Mumbai Central Depot',
            origin_lat=Decimal('19.0760'),
            origin_lng=Decimal('72.8777'),
            destination_name='Pune Hub',
            destination_lat=Decimal('18.5204'),
            destination_lng=Decimal('73.8567'),
            scheduled_departure=timezone.now(),
            scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='in_progress',
            revenue=Decimal('25000.00')
        )
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/reports/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('recent_trips', res.data)
        self.assertEqual(len(res.data['recent_trips']), 1)
        self.assertEqual(res.data['recent_trips'][0]['trip_number'], 'TRP-TEST-1')
        self.assertEqual(res.data['recent_trips'][0]['revenue'], 25000.0)

    def test_dashboard_summary_empty_company(self):
        """Test dashboard summary returns clean zeroes when company has no assets or trips."""
        empty_company = Company.objects.create(name='Brand New Fleet', slug='brand-new-fleet')
        empty_admin = User.objects.create_user(
            email='newadmin@brandnew.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=empty_company
        )
        CompanyMembership.objects.create(user=empty_admin, company=empty_company, role=UserRoles.COMPANY_ADMIN)
        self.client.force_authenticate(user=empty_admin)
        res = self.client.get('/api/v1/reports/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['fleet']['total_vehicles'], 0)
        self.assertEqual(res.data['fleet']['utilization_rate'], 0)
        self.assertEqual(res.data['trips']['active'], 0)
        self.assertEqual(res.data['financials']['total_revenue'], 0.0)
        self.assertEqual(res.data['recent_trips'], [])
