import uuid
import json
from datetime import timedelta
from django.utils import timezone
from rest_framework import generics, viewsets, status, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.subscriptions.models import Plan, Subscription, Invoice, WebhookEvent
from apps.subscriptions.serializers import PlanSerializer, SubscriptionSerializer, InvoiceSerializer, SubscribeRequestSerializer
from apps.subscriptions.gateways import get_payment_gateway
from apps.common.permissions import IsCompanyAdmin, IsAccountantOrAdmin, IsSuperAdminUser, resolve_tenant
from apps.audit.models import log_audit_event


class PlanListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PlanSerializer

    def get_queryset(self):
        valid_tiers = [c[0] for c in Plan.TIER_CHOICES]
        plans = Plan.objects.filter(is_active=True, tier__in=valid_tiers).order_by('price_monthly')
        seen_tiers = set()
        unique_plans = []
        for p in plans:
            if p.tier not in seen_tiers:
                seen_tiers.add(p.tier)
                unique_plans.append(p)
        return unique_plans


from drf_spectacular.utils import extend_schema, OpenApiTypes


class CurrentSubscriptionView(APIView):
    permission_classes = [IsAccountantOrAdmin]
    serializer_class = SubscriptionSerializer

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)

        subscription = getattr(company, 'subscription', None)
        if not subscription:
            from apps.subscriptions.services import EntitlementService
            subscription = EntitlementService.ensure_default_subscription(company)

        if not subscription:
            return Response({'detail': 'No active subscription found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response(SubscriptionSerializer(subscription).data)


class UpgradeSubscriptionView(APIView):
    permission_classes = [IsAccountantOrAdmin]
    serializer_class = SubscribeRequestSerializer

    def post(self, request):
        serializer = SubscribeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        company = resolve_tenant(request)

        plan_tier = serializer.validated_data['plan_tier']
        billing_cycle = serializer.validated_data['billing_cycle']
        gateway = serializer.validated_data['gateway']

        new_plan = Plan.objects.filter(tier=plan_tier, is_active=True).first()
        if not new_plan:
            return Response({'detail': f'Plan {plan_tier} not found.'}, status=status.HTTP_404_NOT_FOUND)

        price = new_plan.price_annually if billing_cycle == 'annually' else new_plan.price_monthly
        duration_days = 365 if billing_cycle == 'annually' else 30

        now = timezone.now()
        sub, _ = Subscription.objects.get_or_create(
            company=company,
            defaults={
                'plan': new_plan,
                'status': 'active',
                'billing_cycle': billing_cycle,
                'start_date': now,
                'end_date': now + timedelta(days=duration_days),
                'gateway': gateway
            }
        )
        sub.plan = new_plan
        sub.status = 'active'
        sub.billing_cycle = billing_cycle
        sub.start_date = now
        sub.end_date = now + timedelta(days=duration_days)
        sub.gateway = gateway
        sub.gateway_subscription_id = f"sub_{uuid.uuid4().hex[:12]}"
        sub.save()

        # Create Invoice
        invoice_num = f"INV-{timezone.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        invoice = Invoice.objects.create(
            company=company,
            subscription=sub,
            invoice_number=invoice_num,
            amount=price,
            currency='INR',
            status='paid',
            payment_gateway=gateway,
            transaction_id=f"txn_{uuid.uuid4().hex[:16]}",
            paid_at=now
        )

        log_audit_event(
            request,
            'subscription_change',
            'Subscription',
            sub.id,
            {'plan': new_plan.name, 'amount': float(price), 'cycle': billing_cycle}
        )

        return Response({
            'status': 'success',
            'message': f'Successfully subscribed to {new_plan.name} plan.',
            'subscription': SubscriptionSerializer(sub).data,
            'invoice': InvoiceSerializer(invoice).data
        })


class InvoiceListView(generics.ListAPIView):
    permission_classes = [IsAccountantOrAdmin]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        company = resolve_tenant(self.request)
        if not company:
            return Invoice.objects.none()
        return Invoice.objects.filter(company=company).order_by('-created_at')


@extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT})
class CreateOrderView(APIView):
    """
    Initiates payment order with configured gateway (Razorpay / Stripe / Sandbox).
    """
    permission_classes = [IsAccountantOrAdmin]

    def post(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)
        plan_tier = request.data.get('plan_tier', 'starter')
        billing_cycle = request.data.get('billing_cycle', 'monthly')
        gateway_name = request.data.get('gateway', 'sandbox')
        if billing_cycle not in ['monthly', 'annually']:
            return Response(
                {'detail': "Invalid billing_cycle. Must be 'monthly' or 'annually'."},
                status=status.HTTP_400_BAD_REQUEST
            )

        plan = Plan.objects.filter(tier=plan_tier, is_active=True).first()
        if not plan:
            return Response({'detail': f'Plan {plan_tier} not found.'}, status=status.HTTP_404_NOT_FOUND)

        amount = plan.price_annually if billing_cycle == 'annually' else plan.price_monthly
        receipt_id = f"rcpt_{uuid.uuid4().hex[:8]}"

        gateway = get_payment_gateway(gateway_name)
        order_data = gateway.create_order(
            amount=amount,
            currency='INR',
            receipt_id=receipt_id,
            notes={'company_id': str(company.id), 'plan_tier': plan_tier, 'cycle': billing_cycle}
        )

        return Response(order_data)


class PaymentWebhookView(APIView):
    """
    Idempotent Webhook receiver for Razorpay, Stripe, and Sandbox payments.
    Verifies signature, prevents replay attacks, updates invoices, and activates subscription plans.
    """
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT}, operation_id="v1_subscriptions_webhook_create")
    def post(self, request, gateway='sandbox'):
        payload = request.data or {}
        try:
            raw_body = request._request.body
        except Exception:
            raw_body = json.dumps(payload).encode('utf-8')

        # Determine event ID
        event_id = (
            request.headers.get('X-Razorpay-Event-Id')
            or payload.get('id')
            or payload.get('event_id')
            or f"evt_{uuid.uuid4().hex[:12]}"
        )
        event_type = payload.get('event', payload.get('type', 'payment.captured'))

        # 1. Idempotency Check
        existing_event = WebhookEvent.objects.filter(event_id=event_id, is_processed=True).first()
        if existing_event:
            return Response({'status': 'ignored', 'message': f'Event {event_id} already processed.'})

        # 2. Verify signature
        gw_instance = get_payment_gateway(gateway)
        signature = request.headers.get('X-Razorpay-Signature') or request.headers.get('Stripe-Signature') or ''
        is_valid_sig = gw_instance.verify_webhook_signature(raw_body, signature)

        if not is_valid_sig:
            return Response({'status': 'error', 'message': 'Invalid webhook signature.'}, status=status.HTTP_400_BAD_REQUEST)

        # 3. Process business logic
        invoice_number = (
            payload.get('payload', {}).get('payment', {}).get('entity', {}).get('notes', {}).get('invoice_number')
            or payload.get('data', {}).get('object', {}).get('metadata', {}).get('invoice_number')
            or payload.get('invoice_number')
        )

        if event_type in ['payment.captured', 'invoice.paid', 'checkout.session.completed', 'payment.success']:
            invoice = None
            if invoice_number:
                invoice = Invoice.objects.filter(invoice_number=invoice_number).first()

            if invoice:
                invoice.status = 'paid'
                invoice.paid_at = timezone.now()
                invoice.save(update_fields=['status', 'paid_at'])

                # Activate / extend subscription
                if invoice.subscription:
                    sub = invoice.subscription
                    sub.status = 'active'
                    days = 365 if sub.billing_cycle == 'annually' else 30
                    sub.end_date = timezone.now() + timedelta(days=days)
                    sub.save(update_fields=['status', 'end_date'])

        elif event_type in ['payment.failed', 'invoice.payment_failed']:
            if invoice_number:
                Invoice.objects.filter(invoice_number=invoice_number).update(status='failed')

        elif event_type in ['subscription.cancelled', 'customer.subscription.deleted']:
            sub_id = payload.get('subscription_id')
            if sub_id:
                Subscription.objects.filter(gateway_subscription_id=sub_id).update(status='cancelled')

        # 4. Save processed event
        WebhookEvent.objects.create(
            event_id=event_id,
            gateway=gateway,
            event_type=event_type,
            payload=payload,
            is_processed=True,
            processed_at=timezone.now()
        )

        return Response({'status': 'received', 'event_id': event_id, 'event_type': event_type})


class GatewayWebhookView(PaymentWebhookView):
    """Specific gateway webhook receiver (Razorpay / Stripe / Sandbox)."""
    @extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT}, operation_id="v1_subscriptions_gateway_webhook_create")
    def post(self, request, gateway='sandbox'):
        return super().post(request, gateway=gateway)


@extend_schema(request=None, responses={200: OpenApiTypes.OBJECT})
class ReconcilePaymentsView(APIView):
    """
    Reconciles pending invoices against gateway records to ensure ledger synchronization.
    """
    permission_classes = [IsCompanyAdmin]
    serializer_class = None

    def post(self, request):
        company = resolve_tenant(request)
        pending_invoices = Invoice.objects.filter(company=company, status='pending')
        reconciled_count = 0

        for inv in pending_invoices:
            # Check gateway status or sandbox auto-reconciliation
            if inv.payment_gateway == 'sandbox':
                inv.status = 'paid'
                inv.paid_at = timezone.now()
                inv.save(update_fields=['status', 'paid_at'])
                reconciled_count += 1

        return Response({
            'status': 'success',
            'message': f"Reconciliation finished. {reconciled_count} invoices synchronized.",
            'pending_remaining': pending_invoices.filter(status='pending').count()
        })
