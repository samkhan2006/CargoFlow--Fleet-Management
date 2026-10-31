from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.accounts.models import User


class EntitlementService:
    @staticmethod
    def ensure_default_subscription(company):
        """
        Assigns the default Free / Trial plan to a company automatically.
        Ensures idempotency - never creates duplicate subscriptions.
        """
        if not company:
            return None
        from apps.subscriptions.models import Subscription, Plan
        sub = Subscription.objects.filter(company=company).select_related('plan').first()
        if sub:
            return sub

        trial_plan, _ = Plan.objects.get_or_create(
            tier='free',
            defaults={
                'name': 'Free / Trial',
                'description': '30-day trial with standard fleet management capabilities.',
                'price_monthly': Decimal('0.00'),
                'price_annually': Decimal('0.00'),
                'max_vehicles': 5,
                'max_drivers': 5,
                'max_users': 3,
                'has_live_tracking': False,
                'has_maintenance_module': True,
                'has_advanced_analytics': False,
            }
        )

        now = timezone.now()
        sub = Subscription.objects.create(
            company=company,
            plan=trial_plan,
            status='trialing',
            billing_cycle='monthly',
            start_date=now,
            end_date=now + timedelta(days=30),
            trial_ends_at=now + timedelta(days=30),
            gateway='sandbox'
        )
        return sub

    @staticmethod
    def get_active_subscription(company):
        if not company:
            return None
        from apps.subscriptions.models import Subscription
        sub = Subscription.objects.filter(
            company=company,
            status__in=['active', 'trialing']
        ).select_related('plan').first()
        if not sub:
            sub = EntitlementService.ensure_default_subscription(company)
        return sub

    @classmethod
    def check_vehicle_limit(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        plan = sub.plan
        current_count = Vehicle.objects.filter(company=company, is_active=True).count()
        if current_count >= plan.max_vehicles:
            raise PermissionDenied(
                f"Vehicle limit reached ({current_count}/{plan.max_vehicles}) for the {plan.name} plan. "
                "Please upgrade your subscription to add more vehicles."
            )
        return True

    @classmethod
    def check_driver_limit(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        plan = sub.plan
        current_count = DriverProfile.objects.filter(company=company, is_active=True).count()
        if current_count >= plan.max_drivers:
            raise PermissionDenied(
                f"Driver limit reached ({current_count}/{plan.max_drivers}) for the {plan.name} plan. "
                "Please upgrade your subscription to add more drivers."
            )
        return True

    @classmethod
    def check_live_tracking_allowed(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        if not sub.plan.has_live_tracking:
            raise PermissionDenied(
                "Live GPS telemetry is not available on your current plan. Please upgrade to Professional."
            )
        return True

    @classmethod
    def check_advanced_analytics_allowed(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        if not sub.plan.has_advanced_analytics:
            raise PermissionDenied(
                "Advanced analytics are not available on your current plan. Please upgrade to Starter."
            )
        return True

