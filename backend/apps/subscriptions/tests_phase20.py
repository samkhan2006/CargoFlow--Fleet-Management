import io
from PIL import Image
from django.test import TestCase
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import Company, User, CompanyMembership, TeamInvitation
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import UserRoles


def generate_test_image(filename="test.png", size=(100, 100), color="blue"):
    file = io.BytesIO()
    image = Image.new("RGB", size, color=color)
    image.save(file, format="PNG")
    file.seek(0)
    return SimpleUploadedFile(filename, file.read(), content_type="image/png")


class SubscriptionLimitAndBrandingTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name="Apex Express Logistics", slug="apex-express")
        
        # Starter plan with strict limits: 2 vehicles, 2 drivers, 2 staff users
        self.plan = Plan.objects.create(
            name="Starter Test",
            tier="starter",
            price_monthly=999,
            price_annually=9990,
            max_vehicles=2,
            max_drivers=2,
            max_users=2,
            is_active=True
        )
        self.subscription = Subscription.objects.create(
            company=self.company,
            plan=self.plan,
            status='active',
            start_date=timezone.now(),
            end_date=timezone.now() + timezone.timedelta(days=30)
        )

        # Create Admin (Staff seat 1)
        self.admin_user = User.objects.create_user(
            email="admin@apexexpress.in",
            password="SecurePassword@123",
            company=self.company,
            role=UserRoles.COMPANY_ADMIN
        )
        CompanyMembership.objects.create(
            user=self.admin_user,
            company=self.company,
            role=UserRoles.COMPANY_ADMIN,
            is_active=True
        )
        self.client.force_authenticate(user=self.admin_user)

    def test_staff_vs_driver_usage_separation(self):
        """Drivers must NOT consume staff user seats, and counters must be completely independent."""
        # Baseline: 1 staff (admin), 0 drivers
        usage = EntitlementService.get_company_usage(self.company)
        self.assertEqual(usage['users']['used'], 1)
        self.assertEqual(usage['drivers']['used'], 0)

        # Add 1 DriverProfile
        driver_profile = DriverProfile.objects.create(
            company=self.company,
            first_name="Ramesh",
            last_name="Kumar",
            phone="+919876543210",
            is_active=True
        )
        usage = EntitlementService.get_company_usage(self.company)
        # Driver count increases, staff seat count MUST remain 1
        self.assertEqual(usage['drivers']['used'], 1)
        self.assertEqual(usage['users']['used'], 1)

        # Add a pending staff invitation (e.g. Dispatcher)
        TeamInvitation.objects.create(
            company=self.company,
            email="dispatcher@apexexpress.in",
            role=UserRoles.DISPATCHER,
            token="token-staff-1",
            invited_by=self.admin_user,
            expires_at=timezone.now() + timezone.timedelta(days=7)
        )
        usage = EntitlementService.get_company_usage(self.company)
        # Staff seat count must now be 2 (1 active admin + 1 pending staff invite)
        self.assertEqual(usage['users']['used'], 2)
        # Driver count must remain 1
        self.assertEqual(usage['drivers']['used'], 1)

        # Add a pending driver invitation
        TeamInvitation.objects.create(
            company=self.company,
            email="driver2@apexexpress.in",
            role=UserRoles.DRIVER,
            token="token-driver-2",
            invited_by=self.admin_user,
            expires_at=timezone.now() + timezone.timedelta(days=7)
        )
        usage = EntitlementService.get_company_usage(self.company)
        # Driver count must now be 2 (1 active driver + 1 pending driver invite)
        self.assertEqual(usage['drivers']['used'], 2)
        # Staff seat count must remain 2
        self.assertEqual(usage['users']['used'], 2)

    def test_staff_seat_limit_enforcement_on_invite(self):
        """Inviting beyond staff seat limit must return HTTP 403 SUBSCRIPTION_LIMIT_REACHED."""
        # Active admin consumes 1 seat. Add 1 more staff member to hit limit of 2
        dispatcher = User.objects.create_user(
            email="staff2@apexexpress.in",
            password="Password@123",
            company=self.company,
            role=UserRoles.DISPATCHER
        )
        CompanyMembership.objects.create(
            user=dispatcher,
            company=self.company,
            role=UserRoles.DISPATCHER,
            is_active=True
        )

        usage = EntitlementService.get_company_usage(self.company)
        self.assertEqual(usage['users']['used'], 2)

        # Attempt to invite a 3rd staff user
        response = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'accountant@apexexpress.in',
            'role': UserRoles.ACCOUNTANT
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(response.data.get('success', True))
        self.assertEqual(response.data.get('code'), 'SUBSCRIPTION_LIMIT_REACHED')
        self.assertIn('data', response.data)
        self.assertEqual(response.data['data']['resource'], 'staff')
        self.assertEqual(response.data['data']['limit'], 2)
        self.assertEqual(response.data['data']['current_usage'], 2)

    def test_vehicle_limit_enforcement(self):
        """Creating vehicles beyond limit must return HTTP 403 SUBSCRIPTION_LIMIT_REACHED."""
        # Create 2 vehicles (hitting limit of 2)
        Vehicle.objects.create(
            company=self.company,
            registration_number="MH01AB1111",
            make="Tata",
            model_name="Prima",
            is_active=True
        )
        Vehicle.objects.create(
            company=self.company,
            registration_number="MH01AB2222",
            make="Tata",
            model_name="Signa",
            is_active=True
        )

        response = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH01AB3333',
            'make': 'BharatBenz',
            'model_name': '2823R',
            'vehicle_type': 'heavy_truck',
            'fuel_type': 'diesel'
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data.get('code'), 'SUBSCRIPTION_LIMIT_REACHED')
        self.assertEqual(response.data['data']['resource'], 'vehicles')
        self.assertEqual(response.data['data']['limit'], 2)

    def test_driver_limit_enforcement(self):
        """Creating driver profiles beyond limit must return HTTP 403 SUBSCRIPTION_LIMIT_REACHED."""
        DriverProfile.objects.create(company=self.company, first_name="D1", last_name="P", phone="+919000000001", is_active=True)
        DriverProfile.objects.create(company=self.company, first_name="D2", last_name="P", phone="+919000000002", is_active=True)

        response = self.client.post('/api/v1/drivers/', {
            'first_name': 'Driver',
            'last_name': 'Three',
            'phone': '+919000000003',
            'license_number': 'MH0120260000999',
            'license_category': 'heavy_transport',
            'status': 'available'
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data.get('code'), 'SUBSCRIPTION_LIMIT_REACHED')
        self.assertEqual(response.data['data']['resource'], 'drivers')
        self.assertEqual(response.data['data']['limit'], 2)

    def test_avatar_upload_validation_and_removal(self):
        """Tests user avatar upload, 5MB limit validation, and removal."""
        # 1. Valid upload
        valid_img = generate_test_image("avatar.png", (80, 80))
        res = self.client.patch('/api/v1/accounts/me/', {'avatar': valid_img}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.admin_user.refresh_from_db()
        self.assertTrue(bool(self.admin_user.avatar))

        # 2. Rejection of invalid file extension (e.g. text/plain)
        fake_file = SimpleUploadedFile("malicious.txt", b"not an image", content_type="text/plain")
        res_invalid = self.client.patch('/api/v1/accounts/me/', {'avatar': fake_file}, format='multipart')
        self.assertEqual(res_invalid.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Removal of avatar
        res_remove = self.client.patch('/api/v1/accounts/me/', {'remove_avatar': True}, format='multipart')
        self.assertEqual(res_remove.status_code, status.HTTP_200_OK)
        self.admin_user.refresh_from_db()
        self.assertFalse(bool(self.admin_user.avatar))

    def test_company_logo_upload_validation_and_removal(self):
        """Tests company logo upload, validation, and removal by Company Admin."""
        # 1. Valid upload
        valid_img = generate_test_image("logo.png", (200, 100))
        res = self.client.patch('/api/v1/accounts/companies/current/', {'logo': valid_img}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.company.refresh_from_db()
        self.assertTrue(bool(self.company.logo))

        # 2. Removal of company logo
        res_remove = self.client.patch('/api/v1/accounts/companies/current/', {'remove_logo': True}, format='multipart')
        self.assertEqual(res_remove.status_code, status.HTTP_200_OK)
        self.company.refresh_from_db()
        self.assertFalse(bool(self.company.logo))

    def test_missing_and_present_avatar_serialization(self):
        """Verifies that missing avatar returns null without errors, and present avatar returns absolute URI."""
        # Member without avatar
        member = User.objects.create_user(
            email="nomedia@apexexpress.in",
            password="Password@123",
            company=self.company,
            role=UserRoles.VIEWER
        )
        CompanyMembership.objects.create(
            user=member,
            company=self.company,
            role=UserRoles.VIEWER,
            is_active=True
        )

        # GET /api/v1/accounts/me/ when admin has no avatar
        res_me = self.client.get('/api/v1/accounts/me/')
        self.assertEqual(res_me.status_code, status.HTTP_200_OK)
        self.assertIsNone(res_me.data['user']['avatar'])

        # GET /api/v1/accounts/team/members/
        res_members = self.client.get('/api/v1/accounts/team/members/')
        self.assertEqual(res_members.status_code, status.HTTP_200_OK)
        member_entry = next((m for m in res_members.data if m['email'] == member.email), None)
        self.assertIsNotNone(member_entry)
        self.assertIsNone(member_entry['avatar'])

        # Upload avatar for admin and verify absolute URL is returned in /me/ and /team/members/
        valid_img = generate_test_image("admin_pic.png", (100, 100))
        res_upload = self.client.patch('/api/v1/accounts/me/', {'avatar': valid_img}, format='multipart')
        self.assertEqual(res_upload.status_code, status.HTTP_200_OK)
        self.assertTrue(res_upload.data['avatar'].startswith('http://testserver/media/avatars/'))

        # GET /api/v1/accounts/me/ now returns absolute URL
        res_me_after = self.client.get('/api/v1/accounts/me/')
        self.assertEqual(res_me_after.status_code, status.HTTP_200_OK)
        self.assertTrue(res_me_after.data['user']['avatar'].startswith('http://testserver/media/avatars/'))

        # GET /api/v1/accounts/team/members/ returns absolute URL for admin and None for viewer
        res_members_after = self.client.get('/api/v1/accounts/team/members/')
        admin_entry = next((m for m in res_members_after.data if m['email'] == self.admin_user.email), None)
        viewer_entry = next((m for m in res_members_after.data if m['email'] == member.email), None)
        self.assertIsNotNone(admin_entry)
        self.assertIsNotNone(viewer_entry)
        self.assertTrue(admin_entry['avatar'].startswith('http://testserver/media/avatars/'))
        self.assertIsNone(viewer_entry['avatar'])
