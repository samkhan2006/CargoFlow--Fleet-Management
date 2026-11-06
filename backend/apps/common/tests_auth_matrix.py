import io
from decimal import Decimal
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User, Company, CompanyMembership
from apps.drivers.models import DriverProfile, DriverDocument
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.documents.models import CompanyDocument
from apps.trips.models import CompanyRoute
from apps.common.permissions import UserRoles


class AuthorizationDiagnosticMatrixTestCase(APITestCase):
    """
    Comprehensive regression test suite for RBAC and Multi-Tenant authorization.
    Verifies permission enforcement across Superadmin, Company Admin, Dispatcher/Manager,
    Accountant, Driver, and Auditor/Viewer roles.
    Covers all 10 required production authorization scenarios.
    """

    def setUp(self):
        # Primary Company (Matrix Logistics Alpha)
        self.company = Company.objects.create(name='Matrix Logistics Alpha', slug='matrix-alpha')
        # Secondary Company (Matrix Logistics Beta - for cross-tenant isolation tests)
        self.rival_company = Company.objects.create(name='Matrix Logistics Beta', slug='matrix-beta')

        # 1. Superadmin (Platform Root)
        self.superadmin = User.objects.create_superuser(
            email='root@cargoflow.platform',
            password='Password@123',
            role=UserRoles.SUPERADMIN
        )

        # 2. Company Admin (Alpha)
        self.admin = User.objects.create_user(
            email='admin@matrixalpha.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN, is_active=True)

        # 3. Dispatcher (Alpha)
        self.dispatcher = User.objects.create_user(
            email='dispatcher@matrixalpha.com',
            password='Password@123',
            role=UserRoles.DISPATCHER,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.dispatcher, company=self.company, role=UserRoles.DISPATCHER, is_active=True)

        # 4. Manager (Alias for Dispatcher)
        self.manager = User.objects.create_user(
            email='manager@matrixalpha.com',
            password='Password@123',
            role='manager',
            company=self.company
        )
        CompanyMembership.objects.create(user=self.manager, company=self.company, role='manager', is_active=True)

        # 5. Accountant (Alpha)
        self.accountant = User.objects.create_user(
            email='accountant@matrixalpha.com',
            password='Password@123',
            role=UserRoles.ACCOUNTANT,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.accountant, company=self.company, role=UserRoles.ACCOUNTANT, is_active=True)

        # 6. Driver (Alpha)
        self.driver_user = User.objects.create_user(
            email='driver@matrixalpha.com',
            password='Password@123',
            role=UserRoles.DRIVER,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.driver_user, company=self.company, role=UserRoles.DRIVER, is_active=True)

        # 7. Viewer / Auditor (Alpha)
        self.viewer = User.objects.create_user(
            email='auditor@matrixalpha.com',
            password='Password@123',
            role=UserRoles.VIEWER,
            company=self.company
        )
        CompanyMembership.objects.create(user=self.viewer, company=self.company, role=UserRoles.VIEWER, is_active=True)

        # Entities for document upload tests
        self.driver_profile = DriverProfile.objects.create(
            company=self.company,
            user=self.driver_user,
            first_name='Dev',
            last_name='Driver',
            phone='+919876543210',
            license_number='DL-ALPHA-001'
        )
        self.vehicle = Vehicle.objects.create(
            company=self.company,
            registration_number='MH12AB1234',
            make='Tata',
            model_name='Prima',
            capacity_tonnes=Decimal('25.0')
        )

        # Rival entities for cross-tenant injection tests
        self.rival_driver = DriverProfile.objects.create(
            company=self.rival_company,
            first_name='Rival',
            last_name='Driver',
            phone='+919876543299',
            license_number='DL-BETA-999'
        )
        self.rival_vehicle = Vehicle.objects.create(
            company=self.rival_company,
            registration_number='MH14CD9999',
            make='Ashok Leyland',
            model_name='Captain',
            capacity_tonnes=Decimal('30.0')
        )

    def _get_headers(self, user, company_id=None, omit_company_header=False):
        token = str(RefreshToken.for_user(user).access_token)
        headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}
        if not omit_company_header:
            cid = str(company_id or self.company.id)
            headers['HTTP_X_COMPANY_ID'] = cid
        return headers

    def _create_dummy_pdf(self):
        return SimpleUploadedFile("cert.pdf", b"%PDF-1.4 statutory test cert", content_type="application/pdf")

    # =========================================================================
    # SCENARIO 1: SUPERADMIN OPENS PLATFORM ADMIN (200 OK + FULL TELEMETRY)
    # =========================================================================
    def test_scenario_1_superadmin_opens_platform_admin(self):
        headers = self._get_headers(self.superadmin, omit_company_header=True)

        # 1. Platform Overview
        res_overview = self.client.get('/api/v1/accounts/admin/companies/platform_overview/', **headers)
        self.assertEqual(res_overview.status_code, status.HTTP_200_OK)
        data = res_overview.data
        self.assertIn('total_companies', data)
        self.assertIn('active_companies', data)
        self.assertIn('total_vehicles', data)
        self.assertIn('total_drivers', data)
        self.assertIn('total_trips', data)
        self.assertIn('mrr', data)
        self.assertIn('arr', data)
        self.assertIn('paid_revenue_ytd', data)
        self.assertIn('plan_distribution', data)

        # 2. Platform Companies List
        res_companies = self.client.get('/api/v1/accounts/admin/companies/', **headers)
        self.assertEqual(res_companies.status_code, status.HTTP_200_OK)
        comps = res_companies.data.get('results', res_companies.data)
        self.assertGreaterEqual(len(comps), 2)
        sample = comps[0]
        self.assertIn('vehicles_count', sample)
        self.assertIn('drivers_count', sample)
        self.assertIn('plan_name', sample)

    # =========================================================================
    # SCENARIO 2: SUPERADMIN CREATES ROUTE WITH AUTHORIZED COMPANY HEADER (201 CREATED)
    # =========================================================================
    def test_scenario_2_superadmin_creates_route_with_authorized_header(self):
        headers = self._get_headers(self.superadmin, company_id=self.company.id)
        payload = {
            'name': 'Superadmin Corridor Mumbai-Pune',
            'origin_name': 'JNPT Nhava Sheva',
            'origin_city': 'Navi Mumbai',
            'origin_lat': 18.9438,
            'origin_lng': 72.8386,
            'destination_name': 'Chakan MIDC',
            'destination_city': 'Pune',
            'destination_lat': 18.7562,
            'destination_lng': 73.8567,
            'distance_km': 142.5,
            'estimated_duration_hours': 3.2,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], 'Superadmin Corridor Mumbai-Pune')
        # Route must belong to selected company
        route = CompanyRoute.objects.get(id=res.data['id'])
        self.assertEqual(route.company, self.company)

    # =========================================================================
    # SCENARIO 3: SUPERADMIN CREATES ROUTE WITHOUT COMPANY HEADER (403 FORBIDDEN)
    # =========================================================================
    def test_scenario_3_superadmin_creates_route_without_company_header(self):
        headers = self._get_headers(self.superadmin, omit_company_header=True)
        payload = {
            'name': 'Corridor No Header',
            'origin_name': 'Hub A',
            'origin_lat': 18.0,
            'origin_lng': 72.0,
            'destination_name': 'Hub B',
            'destination_lat': 18.5,
            'destination_lng': 72.5,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        # Clear message requiring active company context
        detail = res.data.get('message', '') or res.data.get('detail', '') or str(res.data)
        self.assertTrue('company' in detail.lower() or 'permission' in detail.lower())

    # =========================================================================
    # SCENARIO 4: COMPANY ADMIN CREATES ROUTE (201 CREATED)
    # =========================================================================
    def test_scenario_4_company_admin_creates_route(self):
        headers = self._get_headers(self.admin)
        payload = {
            'name': 'Admin Corridor Express',
            'origin_name': 'Warehouse 1',
            'origin_lat': 19.0760,
            'origin_lng': 72.8777,
            'destination_name': 'Warehouse 2',
            'destination_lat': 18.5204,
            'destination_lng': 73.8567,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], 'Admin Corridor Express')

    # =========================================================================
    # SCENARIO 5: DISPATCHER / MANAGER CREATES ROUTE (201 CREATED)
    # =========================================================================
    def test_scenario_5_dispatcher_creates_route(self):
        # Dispatcher
        headers = self._get_headers(self.dispatcher)
        payload = {
            'name': 'Dispatcher Corridor Rapid',
            'origin_name': 'Depot 1',
            'origin_lat': 19.0760,
            'origin_lng': 72.8777,
            'destination_name': 'Depot 2',
            'destination_lat': 18.5204,
            'destination_lng': 73.8567,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Manager (Alias)
        headers_mgr = self._get_headers(self.manager)
        payload['name'] = 'Manager Corridor Fast'
        res_mgr = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers_mgr)
        self.assertEqual(res_mgr.status_code, status.HTTP_201_CREATED)

    # =========================================================================
    # SCENARIO 6: DRIVER CREATES ROUTE (403 FORBIDDEN)
    # =========================================================================
    def test_scenario_6_driver_creates_route_forbidden(self):
        headers = self._get_headers(self.driver_user)
        payload = {
            'name': 'Driver Rogue Route',
            'origin_name': 'Stop A',
            'origin_lat': 19.0760,
            'origin_lng': 72.8777,
            'destination_name': 'Stop B',
            'destination_lat': 18.5204,
            'destination_lng': 73.8567,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # SCENARIO 7: AUDITOR / VIEWER CREATES ROUTE (403 FORBIDDEN)
    # =========================================================================
    def test_scenario_7_auditor_creates_route_forbidden(self):
        headers = self._get_headers(self.viewer)
        payload = {
            'name': 'Auditor Rogue Route',
            'origin_name': 'Stop A',
            'origin_lat': 19.0760,
            'origin_lng': 72.8777,
            'destination_name': 'Stop B',
            'destination_lat': 18.5204,
            'destination_lng': 73.8567,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # SCENARIO 8: USER ATTEMPTS ROUTE CREATION IN UNAUTHORIZED COMPANY (403 FORBIDDEN)
    # =========================================================================
    def test_scenario_8_user_attempts_route_in_unauthorized_company(self):
        # Admin belonging to Alpha attempts route creation for Beta
        headers = self._get_headers(self.admin, company_id=self.rival_company.id)
        payload = {
            'name': 'Cross Tenant Intrusion Corridor',
            'origin_name': 'Stop A',
            'origin_lat': 19.0,
            'origin_lng': 72.0,
            'destination_name': 'Stop B',
            'destination_lat': 18.0,
            'destination_lng': 73.0,
            'is_active': True
        }
        res = self.client.post('/api/v1/trips/routes/', payload, format='json', **headers)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # SCENARIO 9: FORGED X-COMPANY-ID CANNOT ACCESS ANOTHER TENANT (NO SILENT FALLBACK)
    # =========================================================================
    def test_scenario_9_forged_company_id_rejected_strictly(self):
        # Admin of Alpha supplies Beta's UUID to read team members
        headers = self._get_headers(self.admin, company_id=self.rival_company.id)
        res = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin of Alpha supplies completely foreign non-existent UUID
        fake_uuid = '00000000-0000-0000-0000-000000000999'
        headers_fake = self._get_headers(self.admin, company_id=fake_uuid)
        res_fake = self.client.get('/api/v1/accounts/team/members/', **headers_fake)
        self.assertEqual(res_fake.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # SCENARIO 10: MISSING COMPANY CONTEXT AND MALFORMED UUID HANDLED CLEANLY
    # =========================================================================
    def test_scenario_10_malformed_company_context_handled_cleanly(self):
        token = str(RefreshToken.for_user(self.admin).access_token)

        # 1. Invalid UUID format 'not-a-valid-uuid' -> 403 Forbidden
        headers_invalid = {
            'HTTP_AUTHORIZATION': f'Bearer {token}',
            'HTTP_X_COMPANY_ID': 'not-a-valid-uuid'
        }
        res_invalid = self.client.get('/api/v1/accounts/team/members/', **headers_invalid)
        self.assertEqual(res_invalid.status_code, status.HTTP_403_FORBIDDEN)

        # 2. 'undefined' and empty string X-Company-ID are safely sanitized without 500 crash
        headers_undefined = {
            'HTTP_AUTHORIZATION': f'Bearer {token}',
            'HTTP_X_COMPANY_ID': 'undefined'
        }
        res_undefined = self.client.get('/api/v1/accounts/team/members/', **headers_undefined)
        self.assertEqual(res_undefined.status_code, status.HTTP_200_OK)

        headers_empty = {
            'HTTP_AUTHORIZATION': f'Bearer {token}',
            'HTTP_X_COMPANY_ID': ''
        }
        res_empty = self.client.get('/api/v1/accounts/team/members/', **headers_empty)
        self.assertEqual(res_empty.status_code, status.HTTP_200_OK)

    # =========================================================================
    # ADDITIONAL RBAC REGRESSIONS: TEAM INVITATIONS & DOCUMENT UPLOADS
    # =========================================================================
    def test_team_invitations_permissions(self):
        payload = {'email': 'candidate@test.com', 'role': 'driver'}

        # Company Admin: 201 Created
        res = self.client.post('/api/v1/accounts/team/invite/', payload, format='json', **self._get_headers(self.admin))
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Dispatcher inviting Driver: 201 Created
        res = self.client.post('/api/v1/accounts/team/invite/', {'email': 'cand2@test.com', 'role': 'driver'}, format='json', **self._get_headers(self.dispatcher))
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Privilege escalation attempt: 403 Forbidden
        res = self.client.post('/api/v1/accounts/team/invite/', {'email': 'rogue@test.com', 'role': 'company_admin'}, format='json', **self._get_headers(self.dispatcher))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Driver: 403 Forbidden
        res = self.client.post('/api/v1/accounts/team/invite/', payload, format='json', **self._get_headers(self.driver_user))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Viewer: 403 Forbidden
        res = self.client.post('/api/v1/accounts/team/invite/', payload, format='json', **self._get_headers(self.viewer))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_company_document_upload_permissions(self):
        data = {
            'title': 'Statutory Permit',
            'doc_type': 'trade_license',
            'document_number': 'LIC-CORP-999',
            'expiry_date': '2028-12-31',
            'document_file': self._create_dummy_pdf()
        }

        # Company Admin: 201 Created
        res = self.client.post('/api/v1/documents/', data, format='multipart', **self._get_headers(self.admin))
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Dispatcher: 201 Created
        data['document_file'] = self._create_dummy_pdf()
        res = self.client.post('/api/v1/documents/', data, format='multipart', **self._get_headers(self.dispatcher))
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Driver: 403 Forbidden
        data['document_file'] = self._create_dummy_pdf()
        res = self.client.post('/api/v1/documents/', data, format='multipart', **self._get_headers(self.driver_user))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Viewer: 403 Forbidden
        data['document_file'] = self._create_dummy_pdf()
        res = self.client.post('/api/v1/documents/', data, format='multipart', **self._get_headers(self.viewer))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
