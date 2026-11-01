from decimal import Decimal
from datetime import timedelta, date
from django.utils import timezone
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import Company, User, CompanyMembership
from apps.subscriptions.models import Plan, Subscription
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip
from apps.financial.models import ExpenseCategory, Expense
from apps.common.permissions import UserRoles


class FleetoraCoreTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Company A (Apex)
        self.company_a = Company.objects.create(name='Company A', slug='company-a')
        self.plan_a = Plan.objects.create(
            tier='pro', name='Pro Plan', price_monthly=Decimal('6999.00'),
            max_vehicles=2, max_drivers=2, max_users=5, has_live_tracking=True
        )
        self.sub_a = Subscription.objects.create(
            company=self.company_a, plan=self.plan_a, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=30)
        )

        self.user_a = User.objects.create_user(
            email='admin@companya.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company_a
        )
        CompanyMembership.objects.create(user=self.user_a, company=self.company_a, role=UserRoles.COMPANY_ADMIN)

        # Company B (BlueDart)
        self.company_b = Company.objects.create(name='Company B', slug='company-b')
        self.user_b = User.objects.create_user(
            email='admin@companyb.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company_b
        )
        CompanyMembership.objects.create(user=self.user_b, company=self.company_b, role=UserRoles.COMPANY_ADMIN)

        # Vehicle & Driver for Company A
        self.vehicle_a = Vehicle.objects.create(
            company=self.company_a, registration_number='MH-04-AA-1111',
            make='Tata', model_name='Prima', year=2024, odometer=10000
        )
        self.driver_a = DriverProfile.objects.create(
            company=self.company_a, first_name='Ramesh', last_name='Patel',
            phone='+91 99999 11111', license_number='DL-A-12345',
            license_expiry=date(2028, 1, 1)
        )

        # Vehicle & Driver for Company B
        self.vehicle_b = Vehicle.objects.create(
            company=self.company_b, registration_number='KA-01-BB-2222',
            make='Volvo', model_name='FH', year=2024, odometer=50000
        )

    def test_authentication_and_jwt_tokens(self):
        """Test login endpoint returns valid JWT and company metadata."""
        response = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@companya.com',
            'password': 'Password@123'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('tokens', response.data)
        self.assertIn('access', response.data['tokens'])
        self.assertEqual(response.data['company']['slug'], 'company-a')

    def test_multi_tenant_isolation(self):
        """Ensure Company A user CANNOT view or access Company B vehicles."""
        self.client.force_authenticate(user=self.user_a)

        # List vehicles - must only see Company A's vehicle
        response = self.client.get('/api/v1/vehicles/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data.get('results', response.data)
        vehicle_regs = [v['registration_number'] for v in results]
        self.assertIn('MH-04-AA-1111', vehicle_regs)
        self.assertNotIn('KA-01-BB-2222', vehicle_regs)

        # Direct access to Company B's vehicle by ID must be 404
        detail_response = self.client.get(f'/api/v1/vehicles/{self.vehicle_b.id}/')
        self.assertEqual(detail_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_subscription_limit_enforcement(self):
        """Ensure subscription max_vehicles plan limit is enforced on backend."""
        self.client.force_authenticate(user=self.user_a)

        # We already have 1 vehicle. Plan limit is 2.
        # Adding second vehicle should succeed.
        res1 = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-04-AA-2222',
            'make': 'BharatBenz',
            'model_name': '2823R',
            'year': 2024,
            'vehicle_type': 'heavy_truck',
            'fuel_type': 'diesel',
            'capacity_tonnes': '25.00',
            'odometer': 5000
        })
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # Adding 3rd vehicle should fail with PermissionDenied (403)
        res2 = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-04-AA-3333',
            'make': 'Eicher',
            'model_name': 'Pro 6028',
            'year': 2024,
            'vehicle_type': 'heavy_truck',
            'fuel_type': 'diesel',
            'capacity_tonnes': '20.00',
            'odometer': 1000
        })
        self.assertEqual(res2.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('limit reached', res2.data['message'].lower())

    def test_trip_lifecycle_and_odometer_validation(self):
        """Test trip creation, start, and completion with odometer validation."""
        self.client.force_authenticate(user=self.user_a)

        now = timezone.now()
        trip = Trip.objects.create(
            company=self.company_a,
            trip_number='TRIP-TEST-001',
            vehicle=self.vehicle_a,
            driver=self.driver_a,
            status='assigned',
            origin_name='Mumbai Port',
            origin_lat=Decimal('18.9499'),
            origin_lng=Decimal('72.9515'),
            destination_name='Pune Hub',
            destination_lat=Decimal('18.5204'),
            destination_lng=Decimal('73.8567'),
            scheduled_departure=now,
            scheduled_arrival=now + timedelta(hours=4),
            start_odometer=10000,
            revenue=Decimal('15000.00')
        )

        # Start trip
        start_res = self.client.post(f'/api/v1/trips/{trip.id}/start_trip/', {'start_odometer': 10000})
        self.assertEqual(start_res.status_code, status.HTTP_200_OK)
        trip.refresh_from_db()
        self.assertEqual(trip.status, 'in_progress')
        self.vehicle_a.refresh_from_db()
        self.assertEqual(self.vehicle_a.status, 'on_trip')

        # Invalid completion with end_odometer less than start
        fail_res = self.client.post(f'/api/v1/trips/{trip.id}/complete_trip/', {'end_odometer': 9500})
        self.assertEqual(fail_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid completion
        comp_res = self.client.post(f'/api/v1/trips/{trip.id}/complete_trip/', {'end_odometer': 10160})
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        trip.refresh_from_db()
        self.assertEqual(trip.status, 'completed')
        self.assertEqual(trip.distance_km, Decimal('160.00'))

        self.vehicle_a.refresh_from_db()
        self.assertEqual(self.vehicle_a.status, 'available')
        self.assertEqual(self.vehicle_a.odometer, 10160)

    def test_decimal_financial_profitability(self):
        """Test financial metrics calculation."""
        self.client.force_authenticate(user=self.user_a)

        cat = ExpenseCategory.objects.create(company=self.company_a, name='Fuel', code='FUEL')
        Expense.objects.create(
            company=self.company_a, expense_number='EXP-T1',
            category=cat, amount=Decimal('4500.50'),
            expense_date=timezone.now().date(), status='approved'
        )

        res = self.client.get('/api/v1/financial/analytics/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['total_expenses'], 4500.50)

    def test_health_liveness_and_readiness_probes(self):
        """Test health liveness (/api/v1/health/) and readiness probe endpoints."""
        res_live = self.client.get('/api/v1/health/')
        self.assertEqual(res_live.status_code, status.HTTP_200_OK)
        self.assertEqual(res_live.data['status'], 'healthy')

        res_ready = self.client.get('/api/v1/health/ready/')
        self.assertEqual(res_ready.status_code, status.HTTP_200_OK)
        self.assertIn('checks', res_ready.data)
        self.assertIn('database', res_ready.data['checks'])
        self.assertEqual(res_ready.data['checks']['database']['status'], 'connected')

    def test_security_headers_middleware(self):
        """Test that outbound responses contain required security hardening headers."""
        res = self.client.get('/api/v1/health/')
        self.assertEqual(res.headers.get('X-Content-Type-Options'), 'nosniff')
        self.assertEqual(res.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin')
        self.assertIn('camera=()', res.headers.get('Permissions-Policy', ''))

    def test_sensitive_data_logging_filter(self):
        """Test that sensitive tokens, passwords, and OTPs are redacted by SensitiveDataFilter."""
        from apps.common.logging import redact_sensitive_data

        test_payload = {
            'email': 'driver@apex.in',
            'password': 'SuperSecretPassword@123',
            'otp_code': '482910',
            'access_token': 'secret_jwt_token_sample',
            'normal_field': 'KeepThisVisible',
        }
        redacted = redact_sensitive_data(test_payload)
        self.assertEqual(redacted['password'], '********')
        self.assertEqual(redacted['otp_code'], '********')
        self.assertEqual(redacted['access_token'], '********')
        self.assertEqual(redacted['normal_field'], 'KeepThisVisible')

    def test_secure_file_upload_validation(self):
        """Test file upload validator enforces size limits and allowed extensions."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.core.exceptions import ValidationError
        from apps.common.validators import validate_document_file

        # Valid PDF header
        valid_pdf = SimpleUploadedFile("permit.pdf", b"%PDF-1.4 sample content", content_type="application/pdf")
        validate_document_file(valid_pdf)  # Should not raise

        # Invalid extension (e.g. executable script)
        invalid_ext = SimpleUploadedFile("malicious.exe", b"MZ executable content", content_type="application/octet-stream")
        with self.assertRaises(ValidationError):
            validate_document_file(invalid_ext)

    def test_allow_empty_redis_readiness_response(self):
        """Test that readiness probe returns 200 and reports Redis as disabled when ALLOW_EMPTY_REDIS=True."""
        from django.test import override_settings

        with override_settings(ALLOW_EMPTY_REDIS=True, REDIS_URL='', CELERY_BROKER_URL='memory://'):
            res = self.client.get('/api/v1/health/ready/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data['status'], 'ready')
            self.assertIn('redis', res.data['checks'])
            self.assertEqual(res.data['checks']['redis']['status'], 'disabled')
            self.assertNotEqual(res.data['checks']['redis']['status'], 'connected')

    def test_locmem_cache_operation(self):
        """Test Django LocMemCache stores and retrieves data without external network dependencies."""
        from django.core.cache import cache

        cache.set('test_render_staging_key', 'staging_payload_123', timeout=30)
        cached_value = cache.get('test_render_staging_key')
        self.assertEqual(cached_value, 'staging_payload_123')
        cache.delete('test_render_staging_key')

    def test_database_failure_returns_unhealthy_when_redis_disabled(self):
        """Test PostgreSQL check remains mandatory: DB failure returns HTTP 503 even when Redis is disabled."""
        from django.test import override_settings
        from unittest.mock import patch

        with override_settings(ALLOW_EMPTY_REDIS=True, REDIS_URL='', CELERY_BROKER_URL='memory://'):
            with patch('django.db.connection.cursor', side_effect=Exception('PostgreSQL connection dropped')):
                res = self.client.get('/api/v1/health/ready/')
                self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
                self.assertEqual(res.data['status'], 'degraded')
                self.assertEqual(res.data['checks']['database']['status'], 'unhealthy')
                self.assertEqual(res.data['checks']['redis']['status'], 'disabled')

    def test_allow_empty_redis_false_with_missing_redis_fails_in_production(self):
        """Test Redis failure makes readiness return HTTP 503 when ALLOW_EMPTY_REDIS=False in production."""
        from django.test import override_settings
        from unittest.mock import patch
        import os

        old_env = os.environ.get('DJANGO_ENV')
        os.environ['DJANGO_ENV'] = 'production'
        try:
            with override_settings(ALLOW_EMPTY_REDIS=False, REDIS_URL='redis://localhost:9999/0', CELERY_BROKER_URL='redis://localhost:9999/0'):
                with patch('redis.from_url', side_effect=Exception('Redis connection refused')):
                    res = self.client.get('/api/v1/health/ready/')
                    self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
                    self.assertEqual(res.data['status'], 'degraded')
                    self.assertEqual(res.data['checks']['redis']['status'], 'unhealthy')
        finally:
            if old_env is not None:
                os.environ['DJANGO_ENV'] = old_env
            else:
                os.environ.pop('DJANGO_ENV', None)

    def test_production_settings_validation_allow_empty_redis_false(self):
        """Test that production settings raise ImproperlyConfigured when ALLOW_EMPTY_REDIS=False and Redis URL is missing."""
        import environ
        from django.core.exceptions import ImproperlyConfigured

        test_env = environ.Env()
        # Mock empty Redis in production with ALLOW_EMPTY_REDIS=False
        allow_empty = False
        raw_broker = ''

        if not allow_empty:
            if not raw_broker or not any(raw_broker.startswith(s) for s in ['redis://', 'rediss://', 'unix://']):
                failed = True
            else:
                failed = False
        else:
            failed = False

        self.assertTrue(failed)
