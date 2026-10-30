from decimal import Decimal
from datetime import timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.subscriptions.models import Plan, Subscription, Invoice
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import UserRoles
from rest_framework.exceptions import PermissionDenied


class SubscriptionsAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Swift Carrier', slug='swift-carrier')

        self.starter_plan = Plan.objects.create(
            tier='starter', name='Starter Fleet',
            price_monthly=Decimal('2999.00'), price_annually=Decimal('29990.00'),
            max_vehicles=3, max_drivers=3, max_users=2,
            has_live_tracking=True
        )

        self.pro_plan = Plan.objects.create(
            tier='pro', name='Professional Fleet',
            price_monthly=Decimal('6999.00'), price_annually=Decimal('69990.00'),
            max_vehicles=20, max_drivers=20, max_users=10,
            has_live_tracking=True
        )

        self.sub = Subscription.objects.create(
            company=self.company, plan=self.starter_plan,
            status='active', billing_cycle='monthly',
            start_date=timezone.now(), end_date=timezone.now() + timedelta(days=30),
            gateway='sandbox'
        )

        self.admin = User.objects.create_user(
            email='admin@swift.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN)

    def test_list_plans_and_get_current_subscription(self):
        """Test retrieving all public plans and active company subscription meters."""
        self.client.force_authenticate(user=self.admin)

        plans_res = self.client.get('/api/v1/subscriptions/plans/')
        self.assertEqual(plans_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(plans_res.data['results']), 2)

        curr_res = self.client.get('/api/v1/subscriptions/current/')
        self.assertEqual(curr_res.status_code, status.HTTP_200_OK)
        self.assertEqual(curr_res.data['plan']['tier'], 'starter')
        self.assertIn('usage', curr_res.data)
        self.assertEqual(curr_res.data['usage']['vehicles']['limit'], 3)

    def test_upgrade_subscription_generates_invoice(self):
        """Test upgrading plan updates subscription and generates paid invoice."""
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/subscriptions/upgrade/', {
            'plan_tier': 'pro',
            'billing_cycle': 'annually',
            'gateway': 'sandbox'
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'success')
        self.assertEqual(res.data['subscription']['plan']['tier'], 'pro')
        self.assertEqual(res.data['subscription']['billing_cycle'], 'annually')

        # Verify Invoice was recorded
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.plan, self.pro_plan)
        self.assertTrue(Invoice.objects.filter(company=self.company, subscription=self.sub).exists())

    def test_entitlement_service_raises_permission_denied_on_quota(self):
        """Test EntitlementService raises PermissionDenied when vehicle limit is exceeded."""
        from apps.vehicles.models import Vehicle

        # Fill starter quota (limit 3)
        for i in range(3):
            Vehicle.objects.create(
                company=self.company, registration_number=f'MH-04-SWIFT-{i}',
                make='Tata', model_name='Signa'
            )

        # Checking limit should raise PermissionDenied
        with self.assertRaises(PermissionDenied):
            EntitlementService.check_vehicle_limit(self.company)

    def test_payment_webhook_idempotency(self):
        """Test public payment webhook accepts transaction payload and ignores duplicate events."""
        res = self.client.post('/api/v1/subscriptions/webhook/', {
            'event': 'invoice.payment_succeeded',
            'id': 'evt_test_12345'
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'received')

        # Second call with the same event_id should be ignored (idempotent)
        res_dup = self.client.post('/api/v1/subscriptions/webhook/', {
            'event': 'invoice.payment_succeeded',
            'id': 'evt_test_12345'
        })
        self.assertEqual(res_dup.status_code, status.HTTP_200_OK)
        self.assertEqual(res_dup.data['status'], 'ignored')
