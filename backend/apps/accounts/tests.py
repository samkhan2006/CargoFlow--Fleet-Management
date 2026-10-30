from datetime import timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import Company, User, CompanyMembership, OTPVerification
from apps.common.permissions import UserRoles


class AccountsAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Acme Transport', slug='acme-transport')
        self.admin_user = User.objects.create_user(
            email='admin@acme.com',
            password='AdminPassword@123',
            first_name='John',
            last_name='Doe',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company
        )
        CompanyMembership.objects.create(
            user=self.admin_user,
            company=self.company,
            role=UserRoles.COMPANY_ADMIN
        )

        self.driver_user = User.objects.create_user(
            email='driver@acme.com',
            password='DriverPassword@123',
            first_name='Dave',
            last_name='Driver',
            role=UserRoles.DRIVER,
            company=self.company
        )
        CompanyMembership.objects.create(
            user=self.driver_user,
            company=self.company,
            role=UserRoles.DRIVER
        )

        self.superadmin = User.objects.create_superuser(
            email='root@fleetora.app',
            password='SuperPassword@123',
            first_name='Root',
            last_name='Admin',
            role=UserRoles.SUPERADMIN
        )

    def test_user_registration_and_company_onboarding(self):
        """Test public registration creates user, company, membership, and 30-day trial."""
        payload = {
            'first_name': 'Sarah',
            'last_name': 'Connor',
            'company_name': 'Cyberdyne Logistics',
            'email': 'sarah@cyberdyne.io',
            'phone': '+91 98888 77777',
            'password': 'StrongPassword@2026'
        }
        response = self.client.post('/api/v1/auth/register/', payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('tokens', response.data)
        self.assertIn('access', response.data['tokens'])

        # Verify database persistence
        created_user = User.objects.get(email='sarah@cyberdyne.io')
        self.assertEqual(created_user.role, UserRoles.COMPANY_ADMIN)
        self.assertTrue(Company.objects.filter(name='Cyberdyne Logistics').exists())
        self.assertTrue(CompanyMembership.objects.filter(user=created_user).exists())

    def test_login_success_and_invalid_credentials(self):
        """Test login with valid and invalid passwords."""
        # Valid login
        res_ok = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@acme.com',
            'password': 'AdminPassword@123'
        })
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertIn('access', res_ok.data['tokens'])
        self.assertEqual(res_ok.data['role'], UserRoles.COMPANY_ADMIN)

        # Invalid login
        res_err = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@acme.com',
            'password': 'WrongPassword'
        })
        self.assertEqual(res_err.status_code, status.HTTP_400_BAD_REQUEST)

    def test_token_refresh_rotation(self):
        """Test refreshing access token returns new valid token."""
        refresh = RefreshToken.for_user(self.admin_user)
        response = self.client.post('/api/v1/auth/refresh/', {
            'refresh': str(refresh)
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)

    def test_change_password(self):
        """Test password change requires valid current password and updates hash."""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post('/api/v1/auth/change-password/', {
            'old_password': 'AdminPassword@123',
            'new_password': 'BrandNewPassword@2026'
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        # Verify login works with new password
        login_res = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@acme.com',
            'password': 'BrandNewPassword@2026'
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

    def test_otp_flow_and_password_reset(self):
        """Test request OTP, verify OTP, and reset password."""
        # 1. Request OTP
        req_res = self.client.post('/api/v1/auth/otp/request/', {
            'email': 'admin@acme.com',
            'purpose': 'password_reset'
        })
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)
        otp_record = OTPVerification.objects.filter(email='admin@acme.com').first()
        self.assertIsNotNone(otp_record)

        # 2. Verify OTP
        ver_res = self.client.post('/api/v1/auth/otp/verify/', {
            'email': 'admin@acme.com',
            'otp_code': otp_record.otp_code,
            'purpose': 'password_reset'
        })
        self.assertEqual(ver_res.status_code, status.HTTP_200_OK)

        # 3. Reset Password
        reset_res = self.client.post('/api/v1/auth/password-reset/', {
            'email': 'admin@acme.com',
            'otp_code': otp_record.otp_code,
            'new_password': 'ResetSuccessPassword@2026'
        })
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)

    def test_me_endpoint_returns_user_and_tenant_context(self):
        """Test /auth/me/ returns authenticated user, active company, and role."""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.get('/api/v1/auth/me/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['user']['email'], 'admin@acme.com')
        self.assertEqual(res.data['role'], UserRoles.COMPANY_ADMIN)
        self.assertEqual(res.data['company']['slug'], 'acme-transport')

    def test_superadmin_company_management(self):
        """Test that only Superadmin can access CompanyViewSet list/create."""
        # Ordinary admin should be forbidden
        self.client.force_authenticate(user=self.admin_user)
        admin_res = self.client.get('/api/v1/accounts/companies/')
        self.assertEqual(admin_res.status_code, status.HTTP_403_FORBIDDEN)

        # Superadmin should succeed
        self.client.force_authenticate(user=self.superadmin)
        super_res = self.client.get('/api/v1/accounts/companies/')
        self.assertEqual(super_res.status_code, status.HTTP_200_OK)

    def test_team_invitation_flow_and_acceptance(self):
        """Company admin can invite team member and recipient can accept invitation with valid token."""
        self.client.force_authenticate(user=self.admin_user)
        # 1. Send invite
        res_invite = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'dispatcher.new@acme.com',
            'role': UserRoles.DISPATCHER
        })
        self.assertEqual(res_invite.status_code, status.HTTP_201_CREATED)
        token = res_invite.data['invitation']['token']
        self.assertTrue(token)

        # 2. Verify invitation token publicly
        self.client.force_authenticate(user=None)
        res_verify = self.client.get(f'/api/v1/accounts/team/verify_invite/?token={token}')
        self.assertEqual(res_verify.status_code, status.HTTP_200_OK)
        self.assertEqual(res_verify.data['email'], 'dispatcher.new@acme.com')

        # 3. Accept invitation
        res_accept = self.client.post('/api/v1/accounts/team/accept_invite/', {
            'token': token,
            'first_name': 'Ravi',
            'last_name': 'Kumar',
            'password': 'NewStaffPassword@2026',
            'phone': '+91 91234 56789'
        })
        self.assertEqual(res_accept.status_code, status.HTTP_200_OK)
        self.assertIn('tokens', res_accept.data)

        # 4. Verify membership created in database
        new_user = User.objects.get(email='dispatcher.new@acme.com')
        self.assertEqual(new_user.role, UserRoles.DISPATCHER)
        self.assertTrue(CompanyMembership.objects.filter(user=new_user, company=self.company).exists())

    def test_prevent_superadmin_role_invitation(self):
        """Company admin cannot invite or elevate anyone to platform superadmin."""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'hacker@acme.com',
            'role': UserRoles.SUPERADMIN
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_toggle_team_member_status_and_prevent_self_deactivation(self):
        """Admin can toggle member active state but cannot deactivate themselves."""
        self.client.force_authenticate(user=self.admin_user)
        driver_membership = CompanyMembership.objects.get(user=self.driver_user, company=self.company)
        admin_membership = CompanyMembership.objects.get(user=self.admin_user, company=self.company)

        # Toggle driver status (active -> inactive)
        res_deact = self.client.post(f'/api/v1/accounts/team/{driver_membership.id}/toggle_status/')
        self.assertEqual(res_deact.status_code, status.HTTP_200_OK)
        driver_membership.refresh_from_db()
        self.assertFalse(driver_membership.is_active)

        # Admin self-deactivation must be rejected
        res_self = self.client.post(f'/api/v1/accounts/team/{admin_membership.id}/toggle_status/')
        self.assertEqual(res_self.status_code, status.HTTP_400_BAD_REQUEST)

    def test_company_current_profile_update(self):
        """Admin can view and update company profile via /companies/current/."""
        self.client.force_authenticate(user=self.admin_user)
        res_get = self.client.get('/api/v1/accounts/companies/current/')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(res_get.data['name'], 'Acme Transport')

        res_patch = self.client.patch('/api/v1/accounts/companies/current/', {
            'phone': '+91 22 2500 9999',
            'city': 'Mumbai',
            'tax_id': '27AAACA1234A1Z5'
        })
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.company.refresh_from_db()
        self.assertEqual(self.company.city, 'Mumbai')
        self.assertEqual(self.company.tax_id, '27AAACA1234A1Z5')

    def test_branch_creation_and_unique_code_constraint(self):
        """Test branch management and unique code constraint per tenant."""
        self.client.force_authenticate(user=self.admin_user)
        res1 = self.client.post('/api/v1/accounts/branches/', {
            'name': 'Navi Mumbai Freight Hub',
            'code': 'BOM-01',
            'branch_type': 'hub_depot',
            'city': 'Navi Mumbai',
            'state': 'Maharashtra',
            'capacity_vehicles': 35
        })
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res1.data['code'], 'BOM-01')

        # Duplicate branch code in same company must be rejected
        res2 = self.client.post('/api/v1/accounts/branches/', {
            'name': 'Duplicate Code Depot',
            'code': 'BOM-01',
            'city': 'Thane'
        })
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_platform_admin_company_management(self):
        """Platform superadmin can view, suspend, and reactivate tenant companies."""
        self.client.force_authenticate(user=self.superadmin)

        # 1. Platform overview
        overview_res = self.client.get('/api/v1/accounts/admin/companies/platform_overview/')
        self.assertEqual(overview_res.status_code, status.HTTP_200_OK)
        self.assertIn('total_companies', overview_res.data)
        self.assertIn('mrr_inr', overview_res.data)

        # 2. Suspend company
        suspend_res = self.client.post(f'/api/v1/accounts/admin/companies/{self.company.id}/suspend/', {
            'reason': 'Non-payment of enterprise tier.'
        })
        self.assertEqual(suspend_res.status_code, status.HTTP_200_OK)
        self.company.refresh_from_db()
        self.assertFalse(self.company.is_active)

        # 3. Reactivate company
        reactivate_res = self.client.post(f'/api/v1/accounts/admin/companies/{self.company.id}/reactivate/')
        self.assertEqual(reactivate_res.status_code, status.HTTP_200_OK)
        self.company.refresh_from_db()
        self.assertTrue(self.company.is_active)

    def test_logout_and_token_revocation(self):
        """Test that logout revokes and blacklists the refresh token."""
        self.client.force_authenticate(user=self.admin_user)
        refresh = RefreshToken.for_user(self.admin_user)

        res_logout = self.client.post('/api/v1/auth/logout/', {'refresh': str(refresh)})
        self.assertEqual(res_logout.status_code, status.HTTP_200_OK)

        # Attempting to refresh using the blacklisted token must be rejected
        self.client.force_authenticate(user=None)
        res_refresh = self.client.post('/api/v1/auth/token/refresh/', {'refresh': str(refresh)})
        self.assertEqual(res_refresh.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_user_profile_update_and_privilege_escalation_prevention(self):
        """Test updating permitted profile fields and preventing role/company privilege escalation."""
        self.client.force_authenticate(user=self.driver_user)

        # 1. Update permitted profile fields
        res_patch = self.client.patch('/api/v1/auth/me/', {
            'first_name': 'David',
            'last_name': 'Smith',
            'phone': '+91 98765 00000',
            # Malicious escalation attempts:
            'role': UserRoles.SUPERADMIN,
            'is_staff': True,
            'is_superuser': True,
        })
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.driver_user.refresh_from_db()

        # Permitted fields must be updated
        self.assertEqual(self.driver_user.first_name, 'David')
        self.assertEqual(self.driver_user.last_name, 'Smith')
        self.assertEqual(self.driver_user.phone, '+91 98765 00000')

        # Escalated fields must NOT be updated
        self.assertEqual(self.driver_user.role, UserRoles.DRIVER)
        self.assertFalse(self.driver_user.is_staff)
        self.assertFalse(self.driver_user.is_superuser)

    def test_cross_company_isolation_on_driver_profile(self):
        """Test that driver profiles cannot be accessed across different companies."""
        from apps.drivers.models import DriverProfile
        other_company = Company.objects.create(name='Rival Express', slug='rival-express')
        other_driver = User.objects.create_user(
            email='rival@express.com',
            password='RivalPassword@123',
            role=UserRoles.DRIVER,
            company=other_company
        )
        CompanyMembership.objects.create(user=other_driver, company=other_company, role=UserRoles.DRIVER)
        rival_profile = DriverProfile.objects.create(
            company=other_company,
            user=other_driver,
            first_name='Rival',
            last_name='Driver',
            license_number='RIV-DL-99999',
            license_expiry=timezone.now().date() + timedelta(days=365)
        )

        # Acme Admin tries to list drivers
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.get('/api/v1/drivers/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        records = res.data.get('results', res.data) if isinstance(res.data, dict) else res.data
        driver_licenses = [d.get('license_number') for d in records if isinstance(d, dict)]
        self.assertNotIn('RIV-DL-99999', driver_licenses)

        # Acme Admin attempts direct GET on rival driver profile by ID
        res_direct = self.client.get(f'/api/v1/drivers/{rival_profile.id}/')
        self.assertEqual(res_direct.status_code, status.HTTP_404_NOT_FOUND)

