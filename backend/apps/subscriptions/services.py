from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from apps.common.exceptions import SubscriptionLimitExceeded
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
    def get_staff_usage(cls, company):
        """
        Calculates active staff user seat usage for a tenant.
        Staff seats include:
        - Company Admin
        - Dispatcher / Manager
        - Accountant / Finance
        - Maintenance Staff
        - Auditor / Viewer
        - Pending unexpired invitations for non-driver staff roles.
        DRIVERS ARE STRICTLY EXCLUDED (drivers consume only driver profile allowance).
        Superadmins are strictly excluded.
        """
        if not company:
            return 0
        from apps.accounts.models import User, CompanyMembership, TeamInvitation
        from apps.common.permissions import UserRoles

        # 1. Active company memberships with non-driver roles
        active_member_user_ids = set(
            CompanyMembership.objects.filter(
                company=company,
                is_active=True,
                user__is_active=True,
                user__is_superuser=False
            ).exclude(role=UserRoles.DRIVER).values_list('user_id', flat=True)
        )

        # 2. Direct primary company users (fallback/auto-healing)
        direct_staff_user_ids = set(
            User.objects.filter(
                company=company,
                is_active=True,
                is_superuser=False
            ).exclude(role=UserRoles.DRIVER).values_list('id', flat=True)
        )

        all_active_staff_ids = active_member_user_ids.union(direct_staff_user_ids)
        active_staff_count = len(all_active_staff_ids)

        # 3. Pending unexpired staff invitations holding a reserved seat
        active_staff_emails = set(User.objects.filter(id__in=all_active_staff_ids).values_list('email', flat=True))
        pending_staff_invites = TeamInvitation.objects.filter(
            company=company,
            is_accepted=False,
            expires_at__gt=timezone.now()
        ).exclude(role=UserRoles.DRIVER).exclude(email__in=active_staff_emails).count()

        return active_staff_count + pending_staff_invites

    @classmethod
    def get_driver_usage(cls, company):
        """
        Calculates driver allowance usage.
        Includes active DriverProfile records and pending unexpired driver invitations.
        """
        if not company:
            return 0
        from apps.drivers.models import DriverProfile
        from apps.accounts.models import TeamInvitation
        from apps.common.permissions import UserRoles

        active_drivers = DriverProfile.objects.filter(company=company, is_active=True).count()
        active_driver_emails = set(
            DriverProfile.objects.filter(
                company=company,
                is_active=True,
                user__isnull=False
            ).values_list('user__email', flat=True)
        )

        pending_driver_invites = TeamInvitation.objects.filter(
            company=company,
            role=UserRoles.DRIVER,
            is_accepted=False,
            expires_at__gt=timezone.now()
        ).exclude(email__in=active_driver_emails).count()

        return active_drivers + pending_driver_invites

    @classmethod
    def get_vehicle_usage(cls, company):
        if not company:
            return 0
        from apps.vehicles.models import Vehicle
        return Vehicle.objects.filter(company=company, is_active=True).count()

    @classmethod
    def get_company_usage(cls, company):
        if not company:
            return {
                'vehicles': {'used': 0, 'limit': 0},
                'drivers': {'used': 0, 'limit': 0},
                'users': {'used': 0, 'limit': 0},
            }
        sub = cls.get_active_subscription(company)
        plan = sub.plan if sub else None

        v_limit = plan.max_vehicles if plan else 5
        d_limit = plan.max_drivers if plan else 5
        u_limit = plan.max_users if plan else 3

        return {
            'vehicles': {'used': cls.get_vehicle_usage(company), 'limit': v_limit},
            'drivers': {'used': cls.get_driver_usage(company), 'limit': d_limit},
            'users': {'used': cls.get_staff_usage(company), 'limit': u_limit},
        }

    @classmethod
    def check_vehicle_limit(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        plan = sub.plan
        current_count = cls.get_vehicle_usage(company)
        if current_count >= plan.max_vehicles:
            raise SubscriptionLimitExceeded(
                resource='vehicles',
                current_usage=current_count,
                limit=plan.max_vehicles,
                plan_name=plan.name,
                message=f"Your vehicle limit has been reached ({current_count}/{plan.max_vehicles}) on the {plan.name} plan. Upgrade your plan to expand your fleet."
            )
        return True

    @classmethod
    def check_driver_limit(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        plan = sub.plan
        current_count = cls.get_driver_usage(company)
        if current_count >= plan.max_drivers:
            raise SubscriptionLimitExceeded(
                resource='drivers',
                current_usage=current_count,
                limit=plan.max_drivers,
                plan_name=plan.name,
                message=f"Your driver limit has been reached ({current_count}/{plan.max_drivers}) on the {plan.name} plan. Upgrade your plan to add more drivers."
            )
        return True

    @classmethod
    def check_staff_limit(cls, company):
        sub = cls.get_active_subscription(company)
        if not sub:
            return True
        plan = sub.plan
        current_count = cls.get_staff_usage(company)
        if current_count >= plan.max_users:
            raise SubscriptionLimitExceeded(
                resource='staff',
                current_usage=current_count,
                limit=plan.max_users,
                plan_name=plan.name,
                message=f"Your staff seat limit has been reached ({current_count}/{plan.max_users}) on the {plan.name} plan. Upgrade your plan to invite additional team members."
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


