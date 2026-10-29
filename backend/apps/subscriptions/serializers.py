from rest_framework import serializers
from apps.subscriptions.models import Plan, Subscription, Invoice


class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = [
            'id', 'name', 'tier', 'description',
            'price_monthly', 'price_annually',
            'max_vehicles', 'max_drivers', 'max_users',
            'has_live_tracking', 'has_maintenance_module',
            'has_advanced_analytics', 'has_api_access',
            'is_active'
        ]


class InvoiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Invoice
        fields = [
            'id', 'invoice_number', 'amount', 'currency',
            'status', 'payment_gateway', 'transaction_id',
            'paid_at', 'created_at'
        ]


from drf_spectacular.utils import extend_schema_field, OpenApiTypes


class SubscriptionSerializer(serializers.ModelSerializer):
    plan = PlanSerializer(read_only=True)
    invoices = InvoiceSerializer(many=True, read_only=True)
    usage = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields = [
            'id', 'plan', 'status', 'billing_cycle',
            'start_date', 'end_date', 'trial_ends_at',
            'gateway', 'gateway_subscription_id',
            'usage', 'invoices', 'created_at'
        ]

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_usage(self, obj):
        company = obj.company
        from apps.vehicles.models import Vehicle
        from apps.drivers.models import DriverProfile
        from apps.accounts.models import User

        vehicle_count = Vehicle.objects.filter(company=company, is_active=True).count()
        driver_count = DriverProfile.objects.filter(company=company, is_active=True).count()
        user_count = User.objects.filter(company=company, is_active=True).count()

        return {
            'vehicles': {'used': vehicle_count, 'limit': obj.plan.max_vehicles},
            'drivers': {'used': driver_count, 'limit': obj.plan.max_drivers},
            'users': {'used': user_count, 'limit': obj.plan.max_users},
        }


from apps.subscriptions.models import Plan, Subscription, Invoice


class SubscribeRequestSerializer(serializers.Serializer):
    plan_tier = serializers.ChoiceField(choices=['starter', 'pro', 'enterprise'])
    billing_cycle = serializers.ChoiceField(choices=Subscription.CYCLE_CHOICES, default='monthly')
    payment_method_id = serializers.CharField(required=False, default='demo_pm_card')
    gateway = serializers.ChoiceField(choices=['razorpay', 'stripe', 'sandbox'], default='sandbox')
