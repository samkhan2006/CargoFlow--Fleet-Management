import uuid
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import User, Company, CompanyMembership, TeamInvitation
from apps.common.permissions import UserRoles
from apps.subscriptions.models import Plan, Subscription


class TeamManagerPermissionsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.plan = Plan.objects.create(
            name="Test Pro", tier="pro", price_monthly=Decimal("6999.00"),
            max_vehicles=50, max_drivers=50, max_users=25, is_active=True
        )

        # Company A
        self.company_a = Company.objects.create(name="Carrier Alpha", slug="carrier-alpha", is_active=True)
        Subscription.objects.create(
            company=self.company_a, plan=self.plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timezone.timedelta(days=365)
        )

        self.admin_a = User.objects.create_user(
            email="admin@alpha.com", password="Password123!",
            role=UserRoles.COMPANY_ADMIN, company=self.company_a
        )
        self.manager_a = User.objects.create_user(
            email="manager@alpha.com", password="Password123!",
            role=UserRoles.DISPATCHER, company=self.company_a
        )
        self.driver_a = User.objects.create_user(
            email="driver@alpha.com", password="Password123!",
            role=UserRoles.DRIVER, company=self.company_a
        )

        CompanyMembership.objects.create(user=self.admin_a, company=self.company_a, role=UserRoles.COMPANY_ADMIN, is_active=True)
        self.manager_membership = CompanyMembership.objects.create(user=self.manager_a, company=self.company_a, role=UserRoles.DISPATCHER, is_active=True)
        self.driver_membership = CompanyMembership.objects.create(user=self.driver_a, company=self.company_a, role=UserRoles.DRIVER, is_active=True)

        # Company B (for tenant isolation check)
        self.company_b = Company.objects.create(name="Carrier Beta", slug="carrier-beta", is_active=True)
        Subscription.objects.create(
            company=self.company_b, plan=self.plan, status='active',
            start_date=timezone.now(), end_date=timezone.now() + timezone.timedelta(days=365)
        )
        self.admin_b = User.objects.create_user(
            email="admin@beta.com", password="Password123!",
            role=UserRoles.COMPANY_ADMIN, company=self.company_b
        )
        CompanyMembership.objects.create(user=self.admin_b, company=self.company_b, role=UserRoles.COMPANY_ADMIN, is_active=True)

    def test_manager_can_view_team_members_with_last_login(self):
        self.client.force_authenticate(user=self.manager_a)
        res = self.client.get('/api/v1/accounts/team/members/', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        emails = [m['email'] for m in res.data]
        self.assertIn("admin@alpha.com", emails)
        self.assertIn("manager@alpha.com", emails)
        self.assertIn("driver@alpha.com", emails)
        # Tenant isolation
        self.assertNotIn("admin@beta.com", emails)
        # Verify last_login field exists in response
        for item in res.data:
            self.assertIn('last_login', item)

    def test_manager_can_view_invitations(self):
        TeamInvitation.objects.create(
            company=self.company_a, email="pending@alpha.com", role=UserRoles.DRIVER,
            token="token123", invited_by=self.admin_a, expires_at=timezone.now() + timezone.timedelta(days=7)
        )
        self.client.force_authenticate(user=self.manager_a)
        res = self.client.get('/api/v1/accounts/team/invitations/', HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]['email'], "pending@alpha.com")

    def test_manager_can_invite_regular_staff_or_driver(self):
        self.client.force_authenticate(user=self.manager_a)
        payload = {"email": "newdriver@alpha.com", "role": UserRoles.DRIVER}
        res = self.client.post('/api/v1/accounts/team/invite/', payload, HTTP_HOST='localhost')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(TeamInvitation.objects.filter(email="newdriver@alpha.com", company=self.company_a).exists())

    def test_manager_cannot_invite_company_admin_or_superadmin(self):
        self.client.force_authenticate(user=self.manager_a)
        # Attempt to invite company admin
        res_admin = self.client.post('/api/v1/accounts/team/invite/', {"email": "sneaky@alpha.com", "role": UserRoles.COMPANY_ADMIN}, HTTP_HOST='localhost')
        self.assertEqual(res_admin.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Managers cannot invite Company Administrators", res_admin.data['detail'])

        # Attempt to invite superadmin
        res_super = self.client.post('/api/v1/accounts/team/invite/', {"email": "sneaky2@alpha.com", "role": UserRoles.SUPERADMIN}, HTTP_HOST='localhost')
        # DRF choice validation or our RBAC check blocks superadmin
        self.assertIn(res_super.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_403_FORBIDDEN])

    def test_manager_cannot_modify_admin_status_or_role(self):
        self.client.force_authenticate(user=self.manager_a)
        admin_membership = CompanyMembership.objects.get(user=self.admin_a, company=self.company_a)
        
        # Toggle status of admin should be forbidden
        res_toggle = self.client.post(f'/api/v1/accounts/team/{admin_membership.id}/toggle_status/', HTTP_HOST='localhost')
        self.assertEqual(res_toggle.status_code, status.HTTP_403_FORBIDDEN)

        # Update role of admin should be forbidden
        res_role = self.client.patch(f'/api/v1/accounts/team/{admin_membership.id}/update_role/', {"role": UserRoles.VIEWER}, HTTP_HOST='localhost')
        self.assertEqual(res_role.status_code, status.HTTP_403_FORBIDDEN)

        # Promoting another user to admin should also be forbidden for manager
        res_promote = self.client.patch(f'/api/v1/accounts/team/{self.driver_membership.id}/update_role/', {"role": UserRoles.COMPANY_ADMIN}, HTTP_HOST='localhost')
        self.assertEqual(res_promote.status_code, status.HTTP_403_FORBIDDEN)
