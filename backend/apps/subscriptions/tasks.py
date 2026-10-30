import logging
from datetime import timedelta
from celery import shared_task
from django.utils import timezone

from apps.subscriptions.models import Subscription, Invoice
from apps.subscriptions.gateways import get_payment_gateway
from apps.notifications.delivery import NotificationDispatcher
from apps.notifications.models import Notification

logger = logging.getLogger('fleetora.subscriptions')


@shared_task(name='apps.subscriptions.tasks.reconcile_pending_invoices_task')
def reconcile_pending_invoices_task():
    """
    Periodically checks pending invoices against gateway records to prevent
    stale unfinalized invoices. Automatically finalizes settled or expired transactions.
    """
    logger.info("Executing scheduled task: reconcile_pending_invoices_task")
    now = timezone.now()
    pending_invoices = Invoice.objects.filter(status='pending').select_related('company', 'subscription')
    reconciled_count = 0
    expired_count = 0

    for inv in pending_invoices:
        gw = get_payment_gateway(inv.payment_gateway)
        res = gw.verify_payment(inv.transaction_id or inv.invoice_number, inv.amount)

        if res.get('status') == 'paid':
            inv.status = 'paid'
            inv.paid_at = now
            inv.save(update_fields=['status', 'paid_at', 'updated_at'])
            reconciled_count += 1
            logger.info(f"Reconciled invoice {inv.invoice_number} as PAID.")
        elif inv.created_at < now - timedelta(hours=48):
            # Mark invoice failed after 48h expiration window
            inv.status = 'failed'
            inv.save(update_fields=['status', 'updated_at'])
            expired_count += 1
            logger.info(f"Marked stale pending invoice {inv.invoice_number} as FAILED (>48h).")

    logger.info(f"Completed reconcile_pending_invoices_task: {reconciled_count} paid, {expired_count} expired.")
    return {'reconciled': reconciled_count, 'expired': expired_count}


@shared_task(name='apps.subscriptions.tasks.check_subscription_renewals_task')
def check_subscription_renewals_task():
    """
    Scans active subscriptions expiring within 7 days and dispatches renewal reminders.
    Deduplicated to once every 48 hours.
    """
    logger.info("Executing scheduled task: check_subscription_renewals_task")
    now = timezone.now()
    renewal_window = now + timedelta(days=7)

    expiring_subs = Subscription.objects.filter(
        status='active',
        end_date__lte=renewal_window,
        end_date__gte=now
    ).select_related('company', 'plan')

    reminders_sent = 0

    for sub in expiring_subs:
        recent_reminder = Notification.objects.filter(
            company=sub.company,
            notification_type='subscription_limit',
            created_at__gte=now - timedelta(hours=48)
        ).exists()

        if not recent_reminder:
            days_left = (sub.end_date - now).days
            NotificationDispatcher.dispatch(
                company=sub.company,
                template_name='subscription_renewal',
                subject=f"Plan Renewal: {sub.plan.name} Tier",
                message=(
                    f"Your {sub.plan.name} subscription will renew in {days_left} days on "
                    f"{sub.end_date.strftime('%d %b %Y')}. Verify payment methods to ensure continuous service."
                ),
                severity='warning',
                notification_type='subscription_limit',
                link_url='/billing'
            )
            reminders_sent += 1

    logger.info(f"Completed check_subscription_renewals_task: {reminders_sent} reminders sent.")
    return {'reminders_sent': reminders_sent}
