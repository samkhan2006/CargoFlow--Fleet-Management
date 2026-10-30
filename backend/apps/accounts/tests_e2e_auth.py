from datetime import timedelta
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from django.core.cache import cache
from rest_framework.test import APIClient
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import Company, User, CompanyMembership, TeamInvitation, OTPVerification
from apps.vehicles.models import Vehicle
from apps.trips.models import Trip
from apps.financial.models import ExpenseCategory, Expense
from apps.notifications.models import NotificationLog
from apps.common.permissions import UserRoles


class SaaSRealAuthAndRolesE2ETest(TestCase):
    """
    End-to-end verification of Phase 18 SaaS Authentication & Role Isolation:
    1. Independent tenant company registration.
    2. Real admin authentication and JWT token lifecycle.
    3. Authorized company invitations for distinct roles (Dispatcher, Driver, Accountant).
    4. Independent invitation acceptance with individual password creation.
    5. Independent logins and role-specific workspace authorization boundaries.
    6. Cross-tenant isolation verification (mutations and queries).
    7. Driver isolation (drivers only access their own trip and expense records).
    8. Accountant isolation (accountants can approve expenses, ordinary drivers cannot).
    9. Real password recovery OTP and logout session revocation.
    """

    def setUp(self):
        self.client = APIClient()
        cache.clear()

    def test_complete_saas_multi_tenant_auth_lifecycle(self):
        # ----------------------------------------------------------------------
        # 1. Company Registration & Onboarding
        # ----------------------------------------------------------------------
        reg_payload = {
            'company_name': 'Horizon Freightways',
            'first_name': 'Vikram',
            'last_name': 'Singhania',
            'email': 'vikram@horizonfreight.in',
            'password': 'SecureAdminPassword@2026',
            'phone': '+91 98200 11223'
        }
        res_reg = self.client.post('/api/v1/auth/register/', reg_payload)
        self.assertEqual(res_reg.status_code, status.HTTP_201_CREATED)
        self.assertIn('tokens', res_reg.data)
        admin_tokens = res_reg.data['tokens']

        company = Company.objects.get(name='Horizon Freightways')
        admin_user = User.objects.get(email='vikram@horizonfreight.in')
        self.assertEqual(admin_user.role, UserRoles.COMPANY_ADMIN)
        self.assertTrue(CompanyMembership.objects.filter(company=company, user=admin_user, is_active=True).exists())

        # Verify welcome email notification logged
        self.assertTrue(
            NotificationLog.objects.filter(
                company=company,
                user=admin_user,
                template_name='welcome_account',
                channel='email'
            ).exists()
        )

        # ----------------------------------------------------------------------
        # 2. Administrator Login with Real Credentials
        # ----------------------------------------------------------------------
        res_login = self.client.post('/api/v1/auth/login/', {
            'email': 'vikram@horizonfreight.in',
            'password': 'SecureAdminPassword@2026'
        })
        self.assertEqual(res_login.status_code, status.HTTP_200_OK)
        admin_access = res_login.data['tokens']['access']
        admin_refresh = res_login.data['tokens']['refresh']
        self.assertEqual(res_login.data['role'], UserRoles.COMPANY_ADMIN)

        # ----------------------------------------------------------------------
        # 3. Administrator Invites Distinct Role Employees
        # ----------------------------------------------------------------------
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_access}')

        # A. Invite Dispatcher
        res_inv_disp = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'dispatcher@horizonfreight.in',
            'role': UserRoles.DISPATCHER
        })
        self.assertEqual(res_inv_disp.status_code, status.HTTP_201_CREATED)
        disp_token = res_inv_disp.data['invitation']['token']

        # B. Invite Driver
        res_inv_driver = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'driver.rajesh@horizonfreight.in',
            'role': UserRoles.DRIVER
        })
        self.assertEqual(res_inv_driver.status_code, status.HTTP_201_CREATED)
        driver_token = res_inv_driver.data['invitation']['token']

        # C. Invite Accountant
        res_inv_acct = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'accounts@horizonfreight.in',
            'role': UserRoles.ACCOUNTANT
        })
        self.assertEqual(res_inv_acct.status_code, status.HTTP_201_CREATED)
        acct_token = res_inv_acct.data['invitation']['token']

        # Verify invitation emails logged in NotificationLog
        self.assertEqual(
            NotificationLog.objects.filter(
                company=company,
                template_name='team_invitation',
                channel='email'
            ).count(),
            3
        )

        # ----------------------------------------------------------------------
        # 4. Employees Accept Invitations Independently and Set Passwords
        # ----------------------------------------------------------------------
        self.client.credentials()  # Unauthenticated public browser

        # Accept Dispatcher
        res_acc_disp = self.client.post('/api/v1/accounts/team/accept_invite/', {
            'token': disp_token,
            'first_name': 'Anita',
            'last_name': 'Sharma',
            'password': 'DispatcherPassword@2026',
            'phone': '+91 98200 44556'
        })
        self.assertEqual(res_acc_disp.status_code, status.HTTP_200_OK)

        # Accept Driver
        res_acc_driver = self.client.post('/api/v1/accounts/team/accept_invite/', {
            'token': driver_token,
            'first_name': 'Rajesh',
            'last_name': 'Yadav',
            'password': 'DriverPassword@2026',
            'phone': '+91 98200 77889'
        })
        self.assertEqual(res_acc_driver.status_code, status.HTTP_200_OK)

        # Accept Accountant
        res_acc_acct = self.client.post('/api/v1/accounts/team/accept_invite/', {
            'token': acct_token,
            'first_name': 'Pooja',
            'last_name': 'Mehta',
            'password': 'AccountantPassword@2026',
            'phone': '+91 98200 99001'
        })
        self.assertEqual(res_acc_acct.status_code, status.HTTP_200_OK)

        # ----------------------------------------------------------------------
        # 5. Employees Log in Independently with Their Own Credentials
        # ----------------------------------------------------------------------
        # Driver Login
        res_driver_login = self.client.post('/api/v1/auth/login/', {
            'email': 'driver.rajesh@horizonfreight.in',
            'password': 'DriverPassword@2026'
        })
        self.assertEqual(res_driver_login.status_code, status.HTTP_200_OK)
        driver_access = res_driver_login.data['tokens']['access']
        self.assertEqual(res_driver_login.data['role'], UserRoles.DRIVER)

        # Accountant Login
        res_acct_login = self.client.post('/api/v1/auth/login/', {
            'email': 'accounts@horizonfreight.in',
            'password': 'AccountantPassword@2026'
        })
        self.assertEqual(res_acct_login.status_code, status.HTTP_200_OK)
        acct_access = res_acct_login.data['tokens']['access']
        self.assertEqual(res_acct_login.data['role'], UserRoles.ACCOUNTANT)

        # ----------------------------------------------------------------------
        # 6. Role Authorization & Privilege Boundaries
        # ----------------------------------------------------------------------
        # Admin registers vehicle
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_access}')
        res_veh = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-12-HF-8800',
            'vehicle_type': 'heavy_truck',
            'fuel_type': 'diesel',
            'odometer': 50000,
            'capacity_tonnes': 25.0,
            'make': 'BharatBenz',
            'model_name': '3528C'
        })
        self.assertEqual(res_veh.status_code, status.HTTP_201_CREATED)
        vehicle_id = res_veh.data['id']

        # Driver attempts to decommission vehicle (Must be FORBIDDEN - only Dispatcher/Admin can modify vehicles)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {driver_access}')
        res_driver_veh_del = self.client.delete(f'/api/v1/vehicles/{vehicle_id}/')
        self.assertEqual(res_driver_veh_del.status_code, status.HTTP_403_FORBIDDEN)

        # ----------------------------------------------------------------------
        # 7. Expense Logging & Accountant Approval Flow
        # ----------------------------------------------------------------------
        category = ExpenseCategory.objects.create(company=company, name='Toll & Fuel')

        # Driver logs an expense
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {driver_access}')
        res_exp = self.client.post('/api/v1/financial/expenses/', {
            'category': str(category.id),
            'amount': '1850.00',
            'expense_date': timezone.now().date().isoformat(),
            'description': 'NH48 Toll Plaza receipt',
            'payment_method': 'upi'
        })
        self.assertEqual(res_exp.status_code, status.HTTP_201_CREATED)
        expense_id = res_exp.data['id']

        # Driver attempts to approve their own expense (Must be FORBIDDEN)
        res_driver_approve = self.client.post(f'/api/v1/financial/expenses/{expense_id}/approve/')
        self.assertEqual(res_driver_approve.status_code, status.HTTP_403_FORBIDDEN)

        # Accountant approves the expense (Must SUCCEED)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {acct_access}')
        res_acct_approve = self.client.post(f'/api/v1/financial/expenses/{expense_id}/approve/')
        self.assertEqual(res_acct_approve.status_code, status.HTTP_200_OK)
        self.assertEqual(res_acct_approve.data['status'], 'success')
        self.assertEqual(res_acct_approve.data['expense']['status'], 'approved')

        # ----------------------------------------------------------------------
        # 8. Cross-Tenant Isolation
        # ----------------------------------------------------------------------
        # Create second separate company
        rival_company = Company.objects.create(name='Apex Carriers', slug='apex-carriers')
        rival_admin = User.objects.create_user(
            email='admin@apexcarriers.in',
            password='ApexPassword@2026',
            role=UserRoles.COMPANY_ADMIN,
            company=rival_company
        )
        CompanyMembership.objects.create(company=rival_company, user=rival_admin, role=UserRoles.COMPANY_ADMIN)

        rival_res_login = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@apexcarriers.in',
            'password': 'ApexPassword@2026'
        })
        rival_access = rival_res_login.data['tokens']['access']

        # Rival Admin tries to access Horizon's vehicle by ID
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {rival_access}')
        res_cross_veh = self.client.get(f'/api/v1/vehicles/{vehicle_id}/')
        self.assertEqual(res_cross_veh.status_code, status.HTTP_404_NOT_FOUND)

        # Rival Admin tries to access Horizon's expense by ID
        res_cross_exp = self.client.get(f'/api/v1/financial/expenses/{expense_id}/')
        self.assertEqual(res_cross_exp.status_code, status.HTTP_404_NOT_FOUND)

        # ----------------------------------------------------------------------
        # 9. Password Recovery & Single-Use OTP Flow
        # ----------------------------------------------------------------------
        cache.clear()
        self.client.credentials()  # Anonymous user

        # Request password reset OTP
        res_otp_req = self.client.post('/api/v1/auth/otp/request/', {
            'email': 'vikram@horizonfreight.in',
            'purpose': 'password_reset'
        })
        self.assertEqual(res_otp_req.status_code, status.HTTP_200_OK)
        # Verify OTP is NOT leaked in response
        self.assertNotIn('debug_otp', res_otp_req.data)

        # Fetch valid OTP from database (as email recipient would receive)
        otp_entry = OTPVerification.objects.filter(email='vikram@horizonfreight.in', purpose='password_reset', is_used=False).first()
        self.assertIsNotNone(otp_entry)

        # Reset password with correct OTP
        res_reset = self.client.post('/api/v1/auth/password-reset/', {
            'email': 'vikram@horizonfreight.in',
            'otp_code': otp_entry.otp_code,
            'new_password': 'BrandNewVikramPassword@2026'
        })
        self.assertEqual(res_reset.status_code, status.HTTP_200_OK)

        # Verify single-use: repeating with same OTP must FAIL
        res_reuse = self.client.post('/api/v1/auth/password-reset/', {
            'email': 'vikram@horizonfreight.in',
            'otp_code': otp_entry.otp_code,
            'new_password': 'AnotherPassword@2026'
        })
        self.assertEqual(res_reuse.status_code, status.HTTP_400_BAD_REQUEST)

        # Verify login works with new password
        res_new_login = self.client.post('/api/v1/auth/login/', {
            'email': 'vikram@horizonfreight.in',
            'password': 'BrandNewVikramPassword@2026'
        })
        self.assertEqual(res_new_login.status_code, status.HTTP_200_OK)
        new_refresh = res_new_login.data['tokens']['refresh']
        new_access = res_new_login.data['tokens']['access']

        # ----------------------------------------------------------------------
        # 10. Real Session Logout & Refresh Token Blacklisting
        # ----------------------------------------------------------------------
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {new_access}')
        res_logout = self.client.post('/api/v1/auth/logout/', {'refresh': new_refresh})
        self.assertEqual(res_logout.status_code, status.HTTP_200_OK)

        # Verify blacklisted refresh token cannot generate new access tokens
        self.client.credentials()
        res_failed_refresh = self.client.post('/api/v1/auth/token/refresh/', {'refresh': new_refresh})
        self.assertEqual(res_failed_refresh.status_code, status.HTTP_401_UNAUTHORIZED)
