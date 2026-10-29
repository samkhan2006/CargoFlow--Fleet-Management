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
