import logging
from datetime import date, timedelta
from celery import shared_task
from django.utils import timezone

from apps.vehicles.models import VehicleDocument
from apps.drivers.models import DriverProfile
from apps.documents.models import CompanyDocument
from apps.notifications.delivery import NotificationDispatcher
from apps.notifications.models import Notification

logger = logging.getLogger('fleetora.documents')


@shared_task(name='apps.documents.tasks.check_document_expiries_task')
def check_document_expiries_task():
    """
    Scans vehicle, driver, and company statutory documents expiring within 30 days.
    Dispatches automated compliance alerts with 24-hour deduplication.
    """
    logger.info("Executing scheduled task: check_document_expiries_task")
    today = date.today()
    threshold = today + timedelta(days=30)
    alerts_triggered = 0

    # 1. Vehicle Documents Expiries
    v_docs = VehicleDocument.objects.filter(
        expiry_date__isnull=False,
        expiry_date__lte=threshold
    ).select_related('vehicle', 'company')

    for doc in v_docs:
        vehicle = doc.vehicle
        doc_label = doc.get_doc_type_display()
        days_remaining = (doc.expiry_date - today).days

        # Deduplication check
        recent_alert = Notification.objects.filter(
            company=doc.company,
            notification_type='document_expiry',
            document_id=doc.id,
            is_resolved=False
        ).exists() or Notification.objects.filter(
            company=doc.company,
            notification_type='document_expiry',
            message__icontains=f"{vehicle.registration_number} {doc_label}",
            is_resolved=False
        ).exists()

        if not recent_alert:
            status_text = f"expired on {doc.expiry_date}" if days_remaining < 0 else f"expires in {days_remaining} days ({doc.expiry_date})"
            severity = 'critical' if days_remaining <= 7 else 'warning'

            notif = Notification.objects.create(
                company=doc.company,
                document_id=doc.id,
                document_type='vehicle_document',
                document_expiry_date=doc.expiry_date,
                title=f"Document Expiry: {vehicle.registration_number} {doc_label}",
                message=f"Statutory document '{doc_label}' for truck {vehicle.registration_number} {status_text}.",
                severity=severity,
                notification_type='document_expiry',
                link_url='/documents'
            )
            alerts_triggered += 1

    # 2. Driver License Expiries
    drivers = DriverProfile.objects.filter(
        license_expiry__lte=threshold,
        is_active=True
    ).select_related('company')

    for driver in drivers:
        days_remaining = (driver.license_expiry - today).days

        recent_alert = Notification.objects.filter(
            company=driver.company,
            notification_type='document_expiry',
            message__icontains=f"{driver.full_name} license",
            created_at__gte=timezone.now() - timedelta(hours=24)
        ).exists()

        if not recent_alert:
            status_text = f"expired on {driver.license_expiry}" if days_remaining < 0 else f"expires in {days_remaining} days"
            severity = 'critical' if days_remaining <= 7 else 'warning'

            NotificationDispatcher.dispatch(
                company=driver.company,
                template_name='document_expiry',
                subject=f"Driver License Expiry: {driver.full_name}",
                message=f"Commercial driver license for {driver.full_name} ({driver.license_number}) {status_text}.",
                severity=severity,
                notification_type='document_expiry',
                link_url='/documents'
            )
            alerts_triggered += 1

    # 3. Company Regulatory Documents
    c_docs = CompanyDocument.objects.filter(
        expiry_date__isnull=False,
        expiry_date__lte=threshold
    ).select_related('company')

    for cdoc in c_docs:
        days_remaining = (cdoc.expiry_date - today).days
        recent_alert = Notification.objects.filter(
            company=cdoc.company,
            notification_type='document_expiry',
            document_id=cdoc.id,
            is_resolved=False
        ).exists() or Notification.objects.filter(
            company=cdoc.company,
            notification_type='document_expiry',
            message__icontains=cdoc.title,
            is_resolved=False
        ).exists()

        if not recent_alert:
            notif = Notification.objects.create(
                company=cdoc.company,
                document_id=cdoc.id,
                document_type='company_document',
                document_expiry_date=cdoc.expiry_date,
                title=f"Corporate Document Expiry: {cdoc.title}",
                message=f"Corporate regulatory document '{cdoc.title}' expires in {days_remaining} days ({cdoc.expiry_date}).",
                severity='warning',
                notification_type='document_expiry',
                link_url='/documents'
            )
            alerts_triggered += 1

    logger.info(f"Completed check_document_expiries_task: {alerts_triggered} alerts dispatched.")
    return {'alerts_triggered': alerts_triggered}
