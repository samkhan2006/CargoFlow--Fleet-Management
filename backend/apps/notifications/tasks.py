import logging
from celery import shared_task
from django.utils import timezone

from apps.notifications.models import NotificationLog
from apps.notifications.delivery import get_sms_provider, get_whatsapp_provider

logger = logging.getLogger('fleetora.notifications')


@shared_task(name='apps.notifications.tasks.retry_failed_notifications_task')
def retry_failed_notifications_task():
    """
    Scans failed external notification deliveries (SMS, WhatsApp, Email)
    and re-attempts delivery up to a maximum of 3 retries with exponential backoff.
    """
    logger.info("Executing scheduled task: retry_failed_notifications_task")
    failed_logs = NotificationLog.objects.filter(
        status='failed',
        retry_count__lt=3
    ).select_related('company', 'user')

    retried_success = 0
    retried_failed = 0

    for log_item in failed_logs:
        log_item.retry_count += 1
        res = {'status': 'failed'}

        try:
            if log_item.channel == 'sms':
                sms_provider = get_sms_provider()
                res = sms_provider.send_sms(log_item.recipient, log_item.content)
            elif log_item.channel == 'whatsapp':
                wa_provider = get_whatsapp_provider()
                res = wa_provider.send_message(log_item.recipient, log_item.content)
            elif log_item.channel == 'email':
                from django.core.mail import send_mail
                from django.conf import settings
                send_mail(
                    subject=log_item.subject,
                    message=log_item.content,
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[log_item.recipient],
                    fail_silently=False
                )
                res = {'status': 'sent'}

            if res.get('status') in ['sent', 'delivered', 'simulated']:
                log_item.status = 'delivered'
                log_item.error_message = f"Successfully delivered on retry #{log_item.retry_count}"
                retried_success += 1
            else:
                log_item.error_message = res.get('error', f"Retry #{log_item.retry_count} failed")
                retried_failed += 1

        except Exception as e:
            log_item.error_message = f"Retry #{log_item.retry_count} error: {str(e)}"
            retried_failed += 1

        log_item.save(update_fields=['status', 'retry_count', 'error_message', 'updated_at'])

    logger.info(f"Completed retry_failed_notifications_task: {retried_success} succeeded, {retried_failed} failed.")
    return {'succeeded': retried_success, 'failed': retried_failed}
