import uuid
from decimal import Decimal
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User, Company, CompanyMembership, TeamInvitation
from apps.common.permissions import UserRoles


class TeamCompanyRBACRegressionTests(APITestCase):
    """
    Regression test suite specifically verifying RBAC & multi-tenant isolation
    for Company Profile and Team Management APIs:
    - GET /api/v1/accounts/companies/current/
    - GET /api/v1/accounts/team/members/
    - GET /api/v1/accounts/team/invitations/
    """

    def setUp(self):
        # 1. Primary Tenant Company
        self.company_alpha = Company.objects.create(name='Alpha Fleet Logistics', slug='alpha-fleet-logistics')
        # 2. Rival Tenant Company (for isolation checks)
        self.company_beta = Company.objects.create(name='Beta Cargo Lines', slug='beta-cargo-lines')

        # Platform Superadmin
        self.superadmin = User.objects.create_superuser(
            email='platform.super@fleetora.app',
            password='Password@123',
            role=UserRoles.SUPERADMIN
        )

        # Company Admin (Alpha)
        self.company_admin = User.objects.create_user(
            email='admin@alphafleet.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company_alpha
        )
        CompanyMembership.objects.create(
            user=self.company_admin,
            company=self.company_alpha,
            role=UserRoles.COMPANY_ADMIN,
            is_active=True
        )

        # Manager (Alpha)
        self.manager = User.objects.create_user(
            email='manager@alphafleet.com',
            password='Password@123',
            role='manager',
            company=self.company_alpha
        )
        CompanyMembership.objects.create(
            user=self.manager,
            company=self.company_alpha,
            role='manager',
            is_active=True
        )

        # Dispatcher (Alpha)
        self.dispatcher = User.objects.create_user(
            email='dispatcher@alphafleet.com',
            password='Password@123',
            role=UserRoles.DISPATCHER,
            company=self.company_alpha
        )
        CompanyMembership.objects.create(
            user=self.dispatcher,
            company=self.company_alpha,
            role=UserRoles.DISPATCHER,
            is_active=True
        )

        # Driver (Alpha)
        self.driver = User.objects.create_user(
            email='driver@alphafleet.com',
            password='Password@123',
            role=UserRoles.DRIVER,
            company=self.company_alpha
        )
        CompanyMembership.objects.create(
            user=self.driver,
            company=self.company_alpha,
            role=UserRoles.DRIVER,
            is_active=True
        )

        # Auditor / Viewer (Alpha)
        self.auditor = User.objects.create_user(
            email='auditor@alphafleet.com',
            password='Password@123',
            role=UserRoles.VIEWER,
            company=self.company_alpha
        )
        CompanyMembership.objects.create(
            user=self.auditor,
            company=self.company_alpha,
            role=UserRoles.VIEWER,
            is_active=True
        )

        # User with NO active membership
        self.unaffiliated_user = User.objects.create_user(
            email='unaffiliated@outside.com',
            password='Password@123',
            role=UserRoles.VIEWER,
            company=None
        )

        # User with MULTIPLE memberships (Admin in Alpha, Viewer in Beta)
        self.multi_tenant_user = User.objects.create_user(
            email='consultant@multicompany.com',
            password='Password@123',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company_alpha
        )
        CompanyMembership.objects.create(
            user=self.multi_tenant_user,
            company=self.company_alpha,
            role=UserRoles.COMPANY_ADMIN,
            is_active=True
        )
        CompanyMembership.objects.create(
            user=self.multi_tenant_user,
            company=self.company_beta,
            role=UserRoles.VIEWER,
            is_active=True
        )

        # Sample active invitation in Alpha
        TeamInvitation.objects.create(
            company=self.company_alpha,
            email='pending.driver@alphafleet.com',
            role=UserRoles.DRIVER,
            token=uuid.uuid4().hex,
            invited_by=self.company_admin,
            expires_at=timezone.now() + timezone.timedelta(days=7)
        )

    def _headers(self, user, company_id=None, omit_company_header=False):
        token = str(RefreshToken.for_user(user).access_token)
        h = {'HTTP_AUTHORIZATION': f'Bearer {token}', 'HTTP_HOST': 'localhost'}
        if not omit_company_header:
            h['HTTP_X_COMPANY_ID'] = str(company_id or self.company_alpha.id)
        return h

    # 1. COMPANY_ADMIN can access all three endpoints
    def test_01_company_admin_access_all_three_endpoints(self):
        headers = self._headers(self.company_admin)
        res_current = self.client.get('/api/v1/accounts/companies/current/', **headers)
        self.assertEqual(res_current.status_code, status.HTTP_200_OK)
        self.assertEqual(res_current.data['id'], str(self.company_alpha.id))

        res_members = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(res_members.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(res_members.data), 1)

        res_invites = self.client.get('/api/v1/accounts/team/invitations/', **headers)
        self.assertEqual(res_invites.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_invites.data), 1)

    # 2. MANAGER access conforms to intended policy (view GET allowed, modify PATCH denied)
    def test_02_manager_access_policy(self):
        headers = self._headers(self.manager)
        res_current_get = self.client.get('/api/v1/accounts/companies/current/', **headers)
        self.assertEqual(res_current_get.status_code, status.HTTP_200_OK)

        res_members = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(res_members.status_code, status.HTTP_200_OK)

        res_invites = self.client.get('/api/v1/accounts/team/invitations/', **headers)
        self.assertEqual(res_invites.status_code, status.HTTP_200_OK)

        # Manager cannot modify company settings (PATCH must be 403)
        res_current_patch = self.client.patch(
            '/api/v1/accounts/companies/current/',
            {'name': 'Renamed by Manager'},
            format='json',
            **headers
        )
        self.assertEqual(res_current_patch.status_code, status.HTTP_403_FORBIDDEN)

    # 3. DISPATCHER access conforms to intended policy (view GET allowed, modify PATCH denied)
    def test_03_dispatcher_access_policy(self):
        headers = self._headers(self.dispatcher)
        res_current_get = self.client.get('/api/v1/accounts/companies/current/', **headers)
        self.assertEqual(res_current_get.status_code, status.HTTP_200_OK)

        res_members = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(res_members.status_code, status.HTTP_200_OK)

        res_invites = self.client.get('/api/v1/accounts/team/invitations/', **headers)
        self.assertEqual(res_invites.status_code, status.HTTP_200_OK)

        # Dispatcher cannot modify company settings
        res_current_patch = self.client.patch(
            '/api/v1/accounts/companies/current/',
            {'name': 'Renamed by Dispatcher'},
            format='json',
            **headers
        )
        self.assertEqual(res_current_patch.status_code, status.HTTP_403_FORBIDDEN)

    # 4. DRIVER access is denied (HTTP 403 on all three)
    def test_04_driver_access_denied_403(self):
        headers = self._headers(self.driver)
        r1 = self.client.get('/api/v1/accounts/companies/current/', **headers)
        self.assertEqual(r1.status_code, status.HTTP_403_FORBIDDEN)

        r2 = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(r2.status_code, status.HTTP_403_FORBIDDEN)

        r3 = self.client.get('/api/v1/accounts/team/invitations/', **headers)
        self.assertEqual(r3.status_code, status.HTTP_403_FORBIDDEN)

    # 5. AUDITOR access is denied (HTTP 403 on all three)
    def test_05_auditor_access_denied_403(self):
        headers = self._headers(self.auditor)
        r1 = self.client.get('/api/v1/accounts/companies/current/', **headers)
        self.assertEqual(r1.status_code, status.HTTP_403_FORBIDDEN)

        r2 = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(r2.status_code, status.HTTP_403_FORBIDDEN)

        r3 = self.client.get('/api/v1/accounts/team/invitations/', **headers)
        self.assertEqual(r3.status_code, status.HTTP_403_FORBIDDEN)

    # 6. User with no active company membership is denied (HTTP 403)
    def test_06_unaffiliated_user_denied_403(self):
        headers = self._headers(self.unaffiliated_user, omit_company_header=True)
        r1 = self.client.get('/api/v1/accounts/companies/current/', **headers)
        self.assertEqual(r1.status_code, status.HTTP_403_FORBIDDEN)

        r2 = self.client.get('/api/v1/accounts/team/members/', **headers)
        self.assertEqual(r2.status_code, status.HTTP_403_FORBIDDEN)

        r3 = self.client.get('/api/v1/accounts/team/invitations/', **headers)
        self.assertEqual(r3.status_code, status.HTTP_403_FORBIDDEN)

    # 7. Forged or mismatched X-Company-ID is rejected (HTTP 403)
    def test_07_forged_or_mismatched_company_id_rejected_403(self):
        # Admin of Alpha attempts to inspect Beta's resources
        headers_mismatched = self._headers(self.company_admin, company_id=self.company_beta.id)
        r1 = self.client.get('/api/v1/accounts/companies/current/', **headers_mismatched)
        self.assertEqual(r1.status_code, status.HTTP_403_FORBIDDEN)

        r2 = self.client.get('/api/v1/accounts/team/members/', **headers_mismatched)
        self.assertEqual(r2.status_code, status.HTTP_403_FORBIDDEN)

        r3 = self.client.get('/api/v1/accounts/team/invitations/', **headers_mismatched)
        self.assertEqual(r3.status_code, status.HTTP_403_FORBIDDEN)

    # 8. Role resolution correctly derives role from active membership
    def test_08_role_resolution_multi_membership(self):
        # When multi-tenant user accesses Alpha (where they are COMPANY_ADMIN)
        headers_alpha = self._headers(self.multi_tenant_user, company_id=self.company_alpha.id)
        r_alpha = self.client.get('/api/v1/accounts/companies/current/', **headers_alpha)
        self.assertEqual(r_alpha.status_code, status.HTTP_200_OK)

        # When multi-tenant user accesses Beta (where they are VIEWER)
        headers_beta = self._headers(self.multi_tenant_user, company_id=self.company_beta.id)
        r_beta = self.client.get('/api/v1/accounts/companies/current/', **headers_beta)
        self.assertEqual(r_beta.status_code, status.HTTP_403_FORBIDDEN)

    # 9. SuperAdmin can access platform administration and inspect tenant resources
    def test_09_superadmin_inspects_tenant_resources(self):
        # Superadmin targeting Alpha company
        headers_inspect = self._headers(self.superadmin, company_id=self.company_alpha.id)
        res_current = self.client.get('/api/v1/accounts/companies/current/', **headers_inspect)
        self.assertEqual(res_current.status_code, status.HTTP_200_OK)
        self.assertEqual(res_current.data['id'], str(self.company_alpha.id))

        res_members = self.client.get('/api/v1/accounts/team/members/', **headers_inspect)
        self.assertEqual(res_members.status_code, status.HTTP_200_OK)

    # 10. SuperAdmin global views do not require tenant context
    def test_10_superadmin_global_views_no_tenant_context(self):
        headers_global = self._headers(self.superadmin, omit_company_header=True)
        res_overview = self.client.get('/api/v1/accounts/admin/companies/platform_overview/', **headers_global)
        self.assertEqual(res_overview.status_code, status.HTTP_200_OK)
        self.assertIn('total_companies', res_overview.data)

        res_list = self.client.get('/api/v1/accounts/admin/companies/', **headers_global)
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
