import os
from celery import Celery
from celery.schedules import crontab

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

app = Celery('cargoflow')
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks()

# Celery Beat Scheduled Tasks
app.conf.beat_schedule = {
    'check-maintenance-schedules-daily': {
        'task': 'apps.maintenance.tasks.check_maintenance_schedules_task',
        'schedule': crontab(hour=6, minute=0),
    },
    'check-document-expiries-daily': {
        'task': 'apps.documents.tasks.check_document_expiries_task',
        'schedule': crontab(hour=7, minute=0),
    },
    'check-subscription-renewals-daily': {
        'task': 'apps.subscriptions.tasks.check_subscription_renewals_task',
        'schedule': crontab(hour=8, minute=0),
    },
    'reconcile-pending-invoices-hourly': {
        'task': 'apps.subscriptions.tasks.reconcile_pending_invoices_task',
        'schedule': crontab(minute=15),
    },
    'retry-failed-notifications-frequent': {
        'task': 'apps.notifications.tasks.retry_failed_notifications_task',
        'schedule': crontab(minute='*/15'),
    },
}
