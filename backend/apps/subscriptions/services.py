from rest_framework.exceptions import PermissionDenied
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.accounts.models import User


class EntitlementService:
    @staticmethod
    def get_active_subscription(company):
        if not company:
            return None
        from apps.subscriptions.models import Subscription
        return Subscription.objects.filter(
            company=company,
            status__in=['active', 'trialing']
        ).select_related('plan').first()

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
                f"Live GPS tracking is a premium feature not included in your {sub.plan.name} plan. "
                "Please upgrade to Professional or Enterprise to unlock real-time tracking."
            )
        return True
