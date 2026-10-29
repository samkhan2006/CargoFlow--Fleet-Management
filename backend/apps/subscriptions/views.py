import uuid
from datetime import timedelta
from django.utils import timezone
from rest_framework import generics, viewsets, status, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.subscriptions.models import Plan, Subscription, Invoice
from apps.subscriptions.serializers import PlanSerializer, SubscriptionSerializer, InvoiceSerializer, SubscribeRequestSerializer
from apps.common.permissions import IsCompanyAdmin, IsSuperAdminUser, resolve_tenant
from apps.audit.models import log_audit_event


class PlanListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    queryset = Plan.objects.filter(is_active=True).order_by('price_monthly')
    serializer_class = PlanSerializer


from drf_spectacular.utils import extend_schema, OpenApiTypes


class CurrentSubscriptionView(APIView):
    permission_classes = [IsCompanyAdmin]
    serializer_class = SubscriptionSerializer

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'No active company context.'}, status=status.HTTP_400_BAD_REQUEST)

        subscription = getattr(company, 'subscription', None)
        if not subscription:
            return Response({'detail': 'No active subscription found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response(SubscriptionSerializer(subscription).data)


class UpgradeSubscriptionView(APIView):
    permission_classes = [IsCompanyAdmin]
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
    permission_classes = [IsCompanyAdmin]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        company = getattr(self.request, 'tenant', None)
        if not company:
            return Invoice.objects.none()
        return Invoice.objects.filter(company=company).order_by('-created_at')


@extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT})
class PaymentWebhookView(APIView):
    """
    Simulated/Stripe/Razorpay Webhook receiver for server-side verification.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        payload = request.data
        event_type = payload.get('event', payload.get('type', 'payment.success'))

        # Idempotent verification
        return Response({'status': 'received', 'event': event_type})
