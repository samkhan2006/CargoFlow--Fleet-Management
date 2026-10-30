import logging
from datetime import date, timedelta
from celery import shared_task
from django.utils import timezone

from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord
from apps.notifications.delivery import NotificationDispatcher
from apps.notifications.models import Notification

logger = logging.getLogger('fleetora.maintenance')


@shared_task(name='apps.maintenance.tasks.check_maintenance_schedules_task')
def check_maintenance_schedules_task():
    """
    Scans active maintenance schedules against current odometer and calendar dates.
    Dispatches maintenance alert if overdue or upcoming, with 24-hour deduplication.
    """
    logger.info("Executing scheduled task: check_maintenance_schedules_task")
    today = date.today()
    schedules = MaintenanceSchedule.objects.filter(is_active=True).select_related('vehicle', 'company')

    alerts_triggered = 0

    for sched in schedules:
        vehicle = sched.vehicle
        current_odo = vehicle.odometer

        # Check thresholds
        odo_due = current_odo >= sched.next_due_odometer
        date_due = sched.next_due_date and today >= sched.next_due_date

        if odo_due or date_due:
            # Idempotency check: don't spam duplicate alerts within 24 hours
            recent_alert = Notification.objects.filter(
                company=sched.company,
                notification_type='maintenance_due',
                message__icontains=vehicle.registration_number,
                created_at__gte=timezone.now() - timedelta(hours=24)
            ).exists()

            if not recent_alert:
                reason = []
                if odo_due:
                    reason.append(f"odometer reached {current_odo} km (due at {sched.next_due_odometer} km)")
                if date_due:
                    reason.append(f"due date {sched.next_due_date} reached")

                subject = f"Maintenance Due: {vehicle.registration_number}"
                msg = (
                    f"Vehicle {vehicle.registration_number} ({vehicle.make} {vehicle.model_name}) "
                    f"is due for scheduled service '{sched.service_title}'. Reason: {', '.join(reason)}."
                )

                NotificationDispatcher.dispatch(
                    company=sched.company,
                    template_name='maintenance_due',
                    subject=subject,
                    message=msg,
                    severity='warning',
                    notification_type='maintenance_due',
                    link_url='/maintenance'
                )
                alerts_triggered += 1
                logger.info(f"Triggered maintenance alert for vehicle {vehicle.registration_number}: {sched.service_title}")

    logger.info(f"Completed check_maintenance_schedules_task: {alerts_triggered} alerts dispatched.")
    return {'alerts_triggered': alerts_triggered}
