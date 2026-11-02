import os
import hmac
import hashlib
import json
import logging
from abc import ABC, abstractmethod
from decimal import Decimal
from django.conf import settings

logger = logging.getLogger('fleetora.subscriptions')


class BasePaymentGateway(ABC):
    @abstractmethod
    def create_order(self, amount: Decimal, currency: str, receipt_id: str, notes: dict = None) -> dict:
        """Create order/checkout session with gateway. Returns order dictionary."""
        pass

    @abstractmethod
    def verify_payment_signature(self, order_id: str, payment_id: str, signature: str) -> bool:
        """Verify client/webhook payment signature."""
        pass

    @abstractmethod
    def verify_webhook_signature(self, payload_bytes: bytes, signature: str) -> bool:
        """Verify webhook payload signature."""
        pass

    def create_subscription(self, plan, billing_cycle: str = 'monthly', customer_notify: int = 1, notes: dict = None) -> dict:
        """Create recurring subscription with gateway. Returns subscription dictionary."""
        raise NotImplementedError

    def verify_subscription_payment_signature(self, subscription_id: str, payment_id: str, signature: str) -> bool:
        """Verify client subscription payment signature."""
        raise NotImplementedError


class RazorpayGateway(BasePaymentGateway):
    """
    Razorpay integration using official HMAC SHA256 verification and Subscriptions API.
    Requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment.
    """
    def __init__(self, key_id: str = None, key_secret: str = None, webhook_secret: str = None):
        self.key_id = key_id or getattr(settings, 'RAZORPAY_KEY_ID', '') or os.getenv('RAZORPAY_KEY_ID', '')
        self.key_secret = key_secret or getattr(settings, 'RAZORPAY_KEY_SECRET', '') or os.getenv('RAZORPAY_KEY_SECRET', '')
        self.webhook_secret = webhook_secret or getattr(settings, 'RAZORPAY_WEBHOOK_SECRET', '') or os.getenv('RAZORPAY_WEBHOOK_SECRET', '')

    def create_order(self, amount: Decimal, currency: str = 'INR', receipt_id: str = '', notes: dict = None) -> dict:
        amount_paise = int(amount * 100)
        if not self.key_id or not self.key_secret:
            logger.warning("Razorpay credentials missing. Falling back to sandbox order.")
            return SandboxGateway().create_order(amount, currency, receipt_id, notes)

        try:
            import razorpay
            client = razorpay.Client(auth=(self.key_id, self.key_secret))
            data = {
                'amount': amount_paise,
                'currency': currency,
                'receipt': receipt_id,
                'notes': notes or {}
            }
            order = client.order.create(data=data)
            return {
                'order_id': order['id'],
                'amount': float(amount),
                'currency': currency,
                'gateway': 'razorpay',
                'key_id': self.key_id,
            }
        except Exception as e:
            logger.error(f"Razorpay order creation failed: {str(e)}")
            raise

    def verify_payment_signature(self, order_id: str, payment_id: str, signature: str) -> bool:
        if not self.key_secret:
            return True
        msg = f"{order_id}|{payment_id}".encode('utf-8')
        expected = hmac.new(self.key_secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)

    def verify_subscription_payment_signature(self, subscription_id: str, payment_id: str, signature: str) -> bool:
        """
        Verifies Razorpay subscription checkout signature:
        HMAC-SHA256(razorpay_payment_id + '|' + razorpay_subscription_id, secret) == signature
        """
        if not self.key_secret:
            return True
        msg = f"{payment_id}|{subscription_id}".encode('utf-8')
        expected = hmac.new(self.key_secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)

    def verify_webhook_signature(self, payload_bytes: bytes, signature: str) -> bool:
        secret = self.webhook_secret or self.key_secret
        if not secret:
            return True
        expected = hmac.new(secret.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)

    def get_or_create_plan(self, plan, billing_cycle: str = 'monthly') -> str:
        """
        Idempotent Razorpay Plan creation/retrieval.
        Reuses stored razorpay_plan_id_monthly / razorpay_plan_id_annually if present.
        Does NOT alter subscriptions or entitlements.
        """
        existing_id = plan.get_razorpay_plan_id(billing_cycle)
        if existing_id:
            return existing_id

        price = plan.price_annually if billing_cycle == 'annually' else plan.price_monthly
        if price <= 0:
            return ''

        amount_paise = int(price * 100)
        period = 'yearly' if billing_cycle == 'annually' else 'monthly'

        if not self.key_id or not self.key_secret:
            logger.warning("Razorpay credentials missing. Generating sandbox plan ID.")
            fake_id = f"plan_sandbox_{plan.tier}_{billing_cycle}"
            plan.set_razorpay_plan_id(billing_cycle, fake_id)
            plan.save(update_fields=[f"razorpay_plan_id_{billing_cycle}"])
            return fake_id

        try:
            import razorpay
            client = razorpay.Client(auth=(self.key_id, self.key_secret))
            data = {
                'period': period,
                'interval': 1,
                'item': {
                    'name': f"CargoFlow {plan.name} ({billing_cycle.capitalize()})",
                    'amount': amount_paise,
                    'currency': 'INR',
                    'description': f"{billing_cycle.capitalize()} recurring subscription for CargoFlow {plan.name}",
                },
                'notes': {
                    'plan_tier': plan.tier,
                    'billing_cycle': billing_cycle,
                }
            }
            res = client.plan.create(data=data)
            plan_id = res['id']
            plan.set_razorpay_plan_id(billing_cycle, plan_id)
            plan.save(update_fields=[f"razorpay_plan_id_{billing_cycle}"])
            logger.info(f"Created and mapped Razorpay Plan: {plan_id} for {plan.tier} ({billing_cycle})")
            return plan_id
        except Exception as e:
            logger.error(f"Razorpay plan creation failed for {plan.tier} ({billing_cycle}): {str(e)}")
            raise

    def create_subscription(self, plan, billing_cycle: str = 'monthly', customer_notify: int = 1, notes: dict = None) -> dict:
        """
        Creates a Razorpay Subscription using the idempotent plan ID.
        Does NOT activate the subscription or grant paid entitlements.
        """
        razorpay_plan_id = self.get_or_create_plan(plan, billing_cycle)
        total_count = 5 if billing_cycle == 'annually' else 60
        price = plan.price_annually if billing_cycle == 'annually' else plan.price_monthly
        amount_paise = int(price * 100)

        if not self.key_id or not self.key_secret:
            logger.warning("Razorpay credentials missing. Falling back to sandbox subscription.")
            return SandboxGateway().create_subscription(plan, billing_cycle, customer_notify, notes)

        try:
            import razorpay
            client = razorpay.Client(auth=(self.key_id, self.key_secret))
            data = {
                'plan_id': razorpay_plan_id,
                'total_count': total_count,
                'quantity': 1,
                'customer_notify': customer_notify,
                'notes': notes or {}
            }
            sub_res = client.subscription.create(data=data)
            return {
                'subscription_id': sub_res['id'],
                'plan_id': razorpay_plan_id,
                'amount': float(price),
                'amount_paise': amount_paise,
                'currency': 'INR',
                'gateway': 'razorpay',
                'key_id': self.key_id,
                'total_count': total_count,
            }
        except Exception as e:
            logger.error(f"Razorpay subscription creation failed: {str(e)}")
            raise


class StripeGateway(BasePaymentGateway):
    """
    Stripe checkout and webhook verification.
    Requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in environment.
    """
    def __init__(self, secret_key: str = None, webhook_secret: str = None):
        self.secret_key = secret_key or os.getenv('STRIPE_SECRET_KEY', '')
        self.webhook_secret = webhook_secret or os.getenv('STRIPE_WEBHOOK_SECRET', '')

    def create_order(self, amount: Decimal, currency: str = 'INR', receipt_id: str = '', notes: dict = None) -> dict:
        if not self.secret_key:
            logger.warning("Stripe credentials missing. Falling back to sandbox.")
            return SandboxGateway().create_order(amount, currency, receipt_id, notes)

        try:
            import stripe
            stripe.api_key = self.secret_key
            session = stripe.checkout.Session.create(
                payment_method_types=['card'],
                line_items=[{
                    'price_data': {
                        'currency': currency.lower(),
                        'product_data': {'name': f"CargoFlow Subscription ({receipt_id})"},
                        'unit_amount': int(amount * 100),
                    },
                    'quantity': 1,
                }],
                mode='payment',
                success_url='https://fleetora.app/billing?session_id={CHECKOUT_SESSION_ID}',
                cancel_url='https://fleetora.app/billing?cancelled=true',
                metadata=notes or {},
            )
            return {
                'order_id': session.id,
                'checkout_url': session.url,
                'amount': float(amount),
                'currency': currency,
                'gateway': 'stripe'
            }
        except Exception as e:
            logger.error(f"Stripe session creation failed: {str(e)}")
            raise

    def verify_payment_signature(self, order_id: str, payment_id: str, signature: str) -> bool:
        return True

    def verify_webhook_signature(self, payload_bytes: bytes, signature: str) -> bool:
        if not self.webhook_secret:
            return True
        try:
            import stripe
            stripe.Webhook.construct_event(payload_bytes, signature, self.webhook_secret)
            return True
        except Exception:
            return False


class SandboxGateway(BasePaymentGateway):
    """
    Sandbox / Development gateway for instant local test workflows without external hardware.
    """
    def create_order(self, amount: Decimal, currency: str = 'INR', receipt_id: str = '', notes: dict = None) -> dict:
        import uuid
        order_id = f"order_mock_{uuid.uuid4().hex[:12]}"
        return {
            'order_id': order_id,
            'amount': float(amount),
            'currency': currency,
            'gateway': 'sandbox',
            'is_sandbox': True,
            'notes': notes or {}
        }

    def verify_payment_signature(self, order_id: str, payment_id: str, signature: str) -> bool:
        return True

    def verify_subscription_payment_signature(self, subscription_id: str, payment_id: str, signature: str) -> bool:
        return True

    def verify_webhook_signature(self, payload_bytes: bytes, signature: str) -> bool:
        return True

    def create_subscription(self, plan, billing_cycle: str = 'monthly', customer_notify: int = 1, notes: dict = None) -> dict:
        import uuid
        price = plan.price_annually if billing_cycle == 'annually' else plan.price_monthly
        return {
            'subscription_id': f"sub_mock_{uuid.uuid4().hex[:12]}",
            'plan_id': f"plan_mock_{plan.tier}_{billing_cycle}",
            'amount': float(price),
            'amount_paise': int(price * 100),
            'currency': 'INR',
            'gateway': 'sandbox',
            'is_sandbox': True,
            'total_count': 5 if billing_cycle == 'annually' else 60,
            'notes': notes or {}
        }


def get_payment_gateway(gateway_name: str = None) -> BasePaymentGateway:
    gw = (gateway_name or getattr(settings, 'PAYMENT_GATEWAY', 'sandbox') or os.getenv('PAYMENT_GATEWAY', 'sandbox')).lower()
    rzp_key = getattr(settings, 'RAZORPAY_KEY_ID', '') or os.getenv('RAZORPAY_KEY_ID', '')
    if gw == 'razorpay' and rzp_key:
        return RazorpayGateway()
    elif gw == 'stripe' and (getattr(settings, 'STRIPE_SECRET_KEY', '') or os.getenv('STRIPE_SECRET_KEY', '')):
        return StripeGateway()
    return SandboxGateway()
