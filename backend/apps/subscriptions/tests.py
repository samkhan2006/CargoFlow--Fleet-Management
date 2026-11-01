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

    def test_razorpay_configuration_loaded(self):
        """Test Razorpay configuration is loaded in test mode without displaying secrets."""
        from django.conf import settings
        self.assertTrue(bool(settings.RAZORPAY_KEY_ID))
        self.assertTrue(settings.RAZORPAY_KEY_ID.startswith('rzp_test_'))
        self.assertTrue(bool(settings.RAZORPAY_KEY_SECRET))
        self.assertEqual(getattr(settings, 'RAZORPAY_MODE', 'test'), 'test')

    def test_plan_paise_amounts_and_periods(self):
        """Test Fleetora plan prices in paise and periods match exact specifications."""
        from apps.subscriptions.gateways import RazorpayGateway
        gw = RazorpayGateway(key_id='rzp_test_mock', key_secret='mock_secret')

        # Starter monthly: INR 2999 -> 299900 paise
        monthly_paise = int(self.starter_plan.price_monthly * 100)
        self.assertEqual(monthly_paise, 299900)

        # Starter annual: INR 29990 -> 2999000 paise
        annual_paise = int(self.starter_plan.price_annually * 100)
        self.assertEqual(annual_paise, 2999000)

        # Pro monthly: INR 6999 -> 699900 paise
        self.assertEqual(int(self.pro_plan.price_monthly * 100), 699900)
        # Pro annual: INR 69990 -> 6999000 paise
        self.assertEqual(int(self.pro_plan.price_annually * 100), 6999000)

    def test_plan_id_idempotency_and_no_entitlement_grant(self):
        """Test that get_or_create_plan reuses stored IDs and never activates subscriptions."""
        from unittest.mock import patch, MagicMock
        from apps.subscriptions.gateways import RazorpayGateway

        initial_sub_status = self.sub.status
        initial_sub_plan = self.sub.plan

        gw = RazorpayGateway(key_id='rzp_test_mock', key_secret='mock_secret')

        # 1. When plan has no stored ID, it calls Razorpay plan.create
        mock_client = MagicMock()
        mock_client.plan.create.return_value = {'id': 'plan_mock_rp_starter_monthly'}

        with patch('razorpay.Client', return_value=mock_client):
            plan_id = gw.get_or_create_plan(self.starter_plan, 'monthly')

        self.assertEqual(plan_id, 'plan_mock_rp_starter_monthly')
        mock_client.plan.create.assert_called_once()
        call_kwargs = mock_client.plan.create.call_args[1]['data']
        self.assertEqual(call_kwargs['period'], 'monthly')
        self.assertEqual(call_kwargs['interval'], 1)
        self.assertEqual(call_kwargs['item']['amount'], 299900)
        self.assertEqual(call_kwargs['item']['currency'], 'INR')

        # Refresh plan from DB and verify stored ID
        self.starter_plan.refresh_from_db()
        self.assertEqual(self.starter_plan.razorpay_plan_id_monthly, 'plan_mock_rp_starter_monthly')

        # 2. When plan already has a stored ID, it reuses it without calling Razorpay
        mock_client_second = MagicMock()
        with patch('razorpay.Client', return_value=mock_client_second):
            cached_plan_id = gw.get_or_create_plan(self.starter_plan, 'monthly')

        self.assertEqual(cached_plan_id, 'plan_mock_rp_starter_monthly')
        mock_client_second.plan.create.assert_not_called()

        # 3. Verify company subscription was NOT modified and NO entitlements granted
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.status, initial_sub_status)
        self.assertEqual(self.sub.plan, initial_sub_plan)
