import os
import hmac
import hashlib
import json
import logging
from abc import ABC, abstractmethod
from decimal import Decimal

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


class RazorpayGateway(BasePaymentGateway):
    """
    Razorpay integration using official HMAC SHA256 verification.
    Requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment.
    """
    def __init__(self, key_id: str = None, key_secret: str = None, webhook_secret: str = None):
        self.key_id = key_id or os.getenv('RAZORPAY_KEY_ID', '')
        self.key_secret = key_secret or os.getenv('RAZORPAY_KEY_SECRET', '')
        self.webhook_secret = webhook_secret or os.getenv('RAZORPAY_WEBHOOK_SECRET', '')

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

    def verify_webhook_signature(self, payload_bytes: bytes, signature: str) -> bool:
        secret = self.webhook_secret or self.key_secret
        if not secret:
            return True
        expected = hmac.new(secret.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)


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
                        'product_data': {'name': f"Fleetora Subscription ({receipt_id})"},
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

    def verify_webhook_signature(self, payload_bytes: bytes, signature: str) -> bool:
        return True


def get_payment_gateway(gateway_name: str = None) -> BasePaymentGateway:
    gw = (gateway_name or os.getenv('PAYMENT_GATEWAY', 'sandbox')).lower()
    if gw == 'razorpay' and os.getenv('RAZORPAY_KEY_ID'):
        return RazorpayGateway()
    elif gw == 'stripe' and os.getenv('STRIPE_SECRET_KEY'):
        return StripeGateway()
    return SandboxGateway()
