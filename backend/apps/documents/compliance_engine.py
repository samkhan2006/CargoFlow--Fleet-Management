import logging
from datetime import date, timedelta
from typing import Dict, Any, List, Optional
from django.utils import timezone
from django.db.models import Q

from apps.accounts.models import User
from apps.common.permissions import UserRoles
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.documents.models import CompanyDocument
from apps.notifications.models import Notification
from apps.notifications.delivery import NotificationDispatcher

logger = logging.getLogger('cargoflow.compliance')


def get_company_today(company=None) -> date:
    """
    Returns company-local current calendar date.
    Calculated using company region/timezone (defaulting to Asia/Kolkata UTC+5:30 for Indian operations).
    """
    if company and getattr(company, 'country', '').lower() == 'india':
        try:
            import zoneinfo
            return timezone.now().astimezone(zoneinfo.ZoneInfo('Asia/Kolkata')).date()
        except Exception:
            pass
    return timezone.localtime(timezone.now()).date()


class ComplianceStatus:
    COMPLIANT = 'compliant'
    EXPIRING_SOON = 'expiring_soon'
    NON_COMPLIANT = 'non_compliant'
    PENDING_REVIEW = 'pending_review'

    STATUS_CHOICES = [
        (COMPLIANT, 'Compliant'),
        (EXPIRING_SOON, 'Expiring Soon'),
        (NON_COMPLIANT, 'Non-Compliant'),
        (PENDING_REVIEW, 'Pending Review'),
    ]


class ReminderInterval:
    INTERVAL_30_DAYS = '30_days'
    INTERVAL_15_DAYS = '15_days'
    INTERVAL_7_DAYS = '7_days'
    INTERVAL_EXPIRED = 'expired'
    INTERVAL_INELIGIBLE = 'ineligible'

    ALL_INTERVALS = [
        INTERVAL_30_DAYS,
        INTERVAL_15_DAYS,
        INTERVAL_7_DAYS,
        INTERVAL_EXPIRED,
        INTERVAL_INELIGIBLE
    ]

    @classmethod
    def resolve_interval(cls, days_remaining: int) -> Optional[str]:
        """
        Maps days remaining to milestone reminder interval.
        - days_remaining <= 0: expired
        - 1 to 7: 7_days
        - 8 to 15: 15_days
        - 16 to 30: 30_days
        - > 30: None
        """
        if days_remaining <= 0:
            return cls.INTERVAL_EXPIRED
        elif days_remaining <= 7:
            return cls.INTERVAL_7_DAYS
        elif days_remaining <= 15:
            return cls.INTERVAL_15_DAYS
        elif days_remaining <= 30:
            return cls.INTERVAL_30_DAYS
        return None


class ComplianceEngine:
    """
    Central business engine for:
    1. Driver statutory compliance evaluation.
    2. Vehicle document and operational compliance evaluation.
    3. Trip eligibility validation.
    4. Automated multi-interval expiry tracking and deduplicated alerting.
    5. Fleet-wide compliance KPI metrics computation.
    """

    @classmethod
    def evaluate_driver(cls, driver: DriverProfile, today: Optional[date] = None) -> Dict[str, Any]:
        """
        Evaluates full statutory compliance for a driver profile.
        """
        if today is None:
            today = get_company_today(driver.company if hasattr(driver, 'company') else None)

        reasons = []
        is_eligible = True
        status = ComplianceStatus.COMPLIANT

        # 1. Active status check
        if not driver.is_active or driver.status in ['suspended', 'inactive', 'decommissioned']:
            status = ComplianceStatus.NON_COMPLIANT
            is_eligible = False
            reasons.append(f"Driver account is {driver.get_status_display().lower()} and inactive for operations.")

        # 2. Administrative verification status check
        if driver.verification_status == 'rejected':
            status = ComplianceStatus.NON_COMPLIANT
            is_eligible = False
            reason_msg = f"Licence was rejected: {driver.rejection_reason}" if driver.rejection_reason else "Licence rejected by administrator."
            reasons.append(reason_msg)
        elif driver.verification_status in ['pending_verification', 'correction_required']:
            # Non-eligible for trip dispatch, status is PENDING_REVIEW
            if status != ComplianceStatus.NON_COMPLIANT:
                status = ComplianceStatus.PENDING_REVIEW
            is_eligible = False
            verif_label = driver.get_verification_status_display()
            reasons.append(f"Driver licence is {verif_label} (requires administrative verification).")

        # 3. Licence expiry date check
        days_remaining = None
        if not driver.license_expiry:
            status = ComplianceStatus.NON_COMPLIANT
            is_eligible = False
            reasons.append("Driving licence expiry date is not recorded.")
        else:
            days_remaining = (driver.license_expiry - today).days
            if days_remaining < 0:
                status = ComplianceStatus.NON_COMPLIANT
                is_eligible = False
                reasons.append(f"Commercial driving licence expired on {driver.license_expiry} ({abs(days_remaining)} days overdue).")
            elif days_remaining <= 30:
                if status == ComplianceStatus.COMPLIANT:
                    status = ComplianceStatus.EXPIRING_SOON
                reasons.append(f"Commercial driving licence expires in {days_remaining} days ({driver.license_expiry}).")

        # 4. DriverDocument checks (scans, medicals, police clearances)
        unverified_docs = []
        expired_docs = []
        for doc in driver.documents.all():
            if not doc.is_verified:
                unverified_docs.append(doc.get_doc_type_display())
            if doc.expiry_date and doc.expiry_date < today:
                expired_docs.append(f"{doc.get_doc_type_display()} (expired {doc.expiry_date})")

        if expired_docs:
            status = ComplianceStatus.NON_COMPLIANT
            is_eligible = False
            reasons.extend(expired_docs)

        if unverified_docs and status == ComplianceStatus.COMPLIANT:
            status = ComplianceStatus.PENDING_REVIEW
            reasons.append(f"Uploaded documents pending review: {', '.join(unverified_docs)}")

        return {
            'driver_id': str(driver.id),
            'driver_name': driver.full_name,
            'phone': driver.phone,
            'license_number': driver.license_number,
            'license_expiry': str(driver.license_expiry) if driver.license_expiry else None,
            'days_remaining': days_remaining,
            'status': status,
            'is_eligible_for_trip': is_eligible,
            'reasons': reasons,
        }

    @classmethod
    def evaluate_vehicle(cls, vehicle: Vehicle, today: Optional[date] = None) -> Dict[str, Any]:
        """
        Evaluates operational and statutory document compliance for a vehicle.
        """
        if today is None:
            today = get_company_today(vehicle.company if hasattr(vehicle, 'company') else None)

        reasons = []
        is_eligible = True
        status = ComplianceStatus.COMPLIANT

        # 1. Operational status
        if not vehicle.is_active or vehicle.status in ['out_of_service', 'decommissioned']:
            status = ComplianceStatus.NON_COMPLIANT
            is_eligible = False
            reasons.append(f"Vehicle {vehicle.registration_number} is {vehicle.get_status_display().lower()}.")
        elif vehicle.status == 'in_maintenance':
            status = ComplianceStatus.NON_COMPLIANT
            is_eligible = False
            reasons.append(f"Vehicle {vehicle.registration_number} is currently undergoing maintenance.")

        # 2. Associated statutory documents
        documents = list(vehicle.documents.all())
        expired_docs = []
        expiring_docs = []
        unverified_docs = []

        if not documents:
            # Missing mandatory documentation is not silently treated as compliant
            if status != ComplianceStatus.NON_COMPLIANT:
                status = ComplianceStatus.PENDING_REVIEW
            reasons.append("No statutory documents on record for this vehicle (pending documentation upload).")
        else:
            for doc in documents:
                doc_label = doc.get_doc_type_display()
                if not doc.is_verified:
                    unverified_docs.append(doc_label)
                    is_eligible = False

                if doc.expiry_date:
                    days_left = (doc.expiry_date - today).days
                    if days_left < 0:
                        expired_docs.append(f"{doc_label} expired on {doc.expiry_date} ({abs(days_left)} days ago)")
                        is_eligible = False
                    elif days_left <= 30:
                        expiring_docs.append(f"{doc_label} expires in {days_left} days ({doc.expiry_date})")
                elif doc.doc_type in ['insurance', 'fitness', 'pollution_puc']:
                    unverified_docs.append(f"{doc_label} (missing expiry date)")
                    is_eligible = False

        if expired_docs:
            status = ComplianceStatus.NON_COMPLIANT
            reasons.extend(expired_docs)
        elif unverified_docs:
            if status != ComplianceStatus.NON_COMPLIANT:
                status = ComplianceStatus.PENDING_REVIEW
            reasons.append(f"Documents pending verification: {', '.join(unverified_docs)}")
        elif expiring_docs:
            if status == ComplianceStatus.COMPLIANT:
                status = ComplianceStatus.EXPIRING_SOON
            reasons.extend(expiring_docs)

        return {
            'vehicle_id': str(vehicle.id),
            'registration_number': vehicle.registration_number,
            'make_model': f"{vehicle.make} {vehicle.model_name}",
            'status': status,
            'is_eligible_for_trip': is_eligible,
            'reasons': reasons,
            'total_documents': len(documents),
            'expired_docs_count': len(expired_docs),
            'expiring_docs_count': len(expiring_docs),
            'unverified_docs_count': len(unverified_docs),
        }

    @classmethod
    def validate_trip_eligibility(
        cls,
        driver: Optional[DriverProfile],
        vehicle: Optional[Vehicle],
        today: Optional[date] = None
    ) -> Dict[str, Any]:
        """
        Strict trip assignment gatekeeper.
        Evaluates both driver and vehicle against compliance and operational eligibility.
        """
        if today is None:
            today = timezone.now().date()

        errors = []
        driver_result = None
        vehicle_result = None

        if driver:
            driver_result = cls.evaluate_driver(driver, today)
            if not driver_result['is_eligible_for_trip']:
                for r in driver_result['reasons']:
                    errors.append(f"Driver {driver.full_name}: {r}")

        if vehicle:
            vehicle_result = cls.evaluate_vehicle(vehicle, today)
            if not vehicle_result['is_eligible_for_trip']:
                for r in vehicle_result['reasons']:
                    errors.append(f"Vehicle {vehicle.registration_number}: {r}")

        return {
            'is_eligible': len(errors) == 0,
            'errors': errors,
            'driver': driver_result,
            'vehicle': vehicle_result,
        }

    @classmethod
    def run_compliance_monitoring(
        cls,
        company=None,
        today: Optional[date] = None
    ) -> Dict[str, int]:
        """
        Scans all statutory documents and licences across:
        1. Driver licences and driver documents.
        2. Vehicle documents (insurance, RC, PUC, fitness, permit).
        3. Company corporate documents.

        Applies configurable reminder milestones:
        - 30 days before expiry ('30_days')
        - 15 days before expiry ('15_days')
        - 7 days before expiry ('7_days')
        - On expiry ('expired')

        Deduplication rule:
        Avoids sending duplicate notifications for the same document/driver and reminder interval.
        Dispatches alerts with proper severity, linking directly to compliance management.
        """
        if today is None:
            today = get_company_today(company)

        stats = {
            'drivers_scanned': 0,
            'vehicle_docs_scanned': 0,
            'company_docs_scanned': 0,
            'alerts_created': 0,
            'alerts_skipped_duplicates': 0,
        }

        # -------------------------------------------------------------
        # 1. Scan Driver Licences
        # -------------------------------------------------------------
        driver_qs = DriverProfile.objects.filter(is_active=True).select_related('company', 'user')
        if company:
            driver_qs = driver_qs.filter(company=company)

        for drv in driver_qs:
            stats['drivers_scanned'] += 1
            if not drv.license_expiry:
                continue

            days_remaining = (drv.license_expiry - today).days
            interval = ReminderInterval.resolve_interval(days_remaining)
            if not interval:
                continue

            # Deduplication check: checks company, document_id, interval, unresolved status, and current expiry date
            exists = Notification.objects.filter(
                company=drv.company,
                document_id=drv.id,
                document_type='driver_license',
                reminder_interval=interval,
                is_resolved=False
            ).filter(
                Q(document_expiry_date=drv.license_expiry) | Q(document_expiry_date__isnull=True)
            ).exists()

            if exists:
                stats['alerts_skipped_duplicates'] += 1
                continue

            # Determine severity and text
            is_expired = days_remaining <= 0
            severity = 'critical' if (is_expired or interval == ReminderInterval.INTERVAL_7_DAYS) else 'warning'
            status_desc = f"expired on {drv.license_expiry}" if is_expired else f"expires in {days_remaining} days ({drv.license_expiry})"

            title = f"Driver Licence Expired: {drv.full_name}" if is_expired else f"Licence Expiry ({interval.replace('_', ' ')}): {drv.full_name}"
            msg = (
                f"Commercial driving licence for {drv.full_name} ({drv.license_number}) {status_desc}. "
                + ("Driver is strictly ineligible for corridor trips until renewed." if is_expired else "Please initiate licence renewal.")
            )

            # Create notification
            cls._dispatch_compliance_alert(
                company=drv.company,
                document_id=drv.id,
                document_type='driver_license',
                document_expiry_date=drv.license_expiry,
                reminder_interval=interval,
                title=title,
                message=msg,
                severity=severity,
                link_url='/documents',
                target_driver=drv
            )
            stats['alerts_created'] += 1

        # -------------------------------------------------------------
        # 2. Scan Vehicle Documents
        # -------------------------------------------------------------
        vdoc_qs = VehicleDocument.objects.filter(expiry_date__isnull=False).select_related('vehicle', 'company')
        if company:
            vdoc_qs = vdoc_qs.filter(company=company)

        for vd in vdoc_qs:
            stats['vehicle_docs_scanned'] += 1
            days_remaining = (vd.expiry_date - today).days
            interval = ReminderInterval.resolve_interval(days_remaining)
            if not interval:
                continue

            exists = Notification.objects.filter(
                company=vd.company,
                document_id=vd.id,
                reminder_interval=interval,
                is_resolved=False
            ).filter(
                Q(document_expiry_date=vd.expiry_date) | Q(document_expiry_date__isnull=True)
            ).exists()

            if exists:
                stats['alerts_skipped_duplicates'] += 1
                continue

            is_expired = days_remaining <= 0
            severity = 'critical' if (is_expired or interval == ReminderInterval.INTERVAL_7_DAYS) else 'warning'
            doc_label = vd.get_doc_type_display()
            reg_num = vd.vehicle.registration_number
            status_desc = f"expired on {vd.expiry_date}" if is_expired else f"expires in {days_remaining} days ({vd.expiry_date})"

            title = f"Vehicle Document Expired: {reg_num} ({doc_label})" if is_expired else f"Document Expiry ({interval.replace('_', ' ')}): {reg_num} ({doc_label})"
            msg = (
                f"Statutory document '{doc_label}' for truck {reg_num} {status_desc}. "
                + ("Vehicle is non-compliant and blocked from trip dispatch." if is_expired else "Please ensure timely renewal.")
            )

            cls._dispatch_compliance_alert(
                company=vd.company,
                document_id=vd.id,
                document_type='vehicle_document',
                document_expiry_date=vd.expiry_date,
                reminder_interval=interval,
                title=title,
                message=msg,
                severity=severity,
                link_url='/documents'
            )
            stats['alerts_created'] += 1

        # -------------------------------------------------------------
        # 3. Scan Company Regulatory Documents
        # -------------------------------------------------------------
        cdoc_qs = CompanyDocument.objects.filter(expiry_date__isnull=False).select_related('company')
        if company:
            cdoc_qs = cdoc_qs.filter(company=company)

        for cd in cdoc_qs:
            stats['company_docs_scanned'] += 1
            days_remaining = (cd.expiry_date - today).days
            interval = ReminderInterval.resolve_interval(days_remaining)
            if not interval:
                continue

            exists = Notification.objects.filter(
                company=cd.company,
                document_id=cd.id,
                reminder_interval=interval,
                is_resolved=False
            ).filter(
                Q(document_expiry_date=cd.expiry_date) | Q(document_expiry_date__isnull=True)
            ).exists()

            if exists:
                stats['alerts_skipped_duplicates'] += 1
                continue

            is_expired = days_remaining <= 0
            severity = 'critical' if (is_expired or interval == ReminderInterval.INTERVAL_7_DAYS) else 'warning'
            doc_label = cd.get_doc_type_display()
            status_desc = f"expired on {cd.expiry_date}" if is_expired else f"expires in {days_remaining} days ({cd.expiry_date})"

            title = f"Corporate Document Expired: {cd.title}" if is_expired else f"Corporate Expiry ({interval.replace('_', ' ')}): {cd.title}"
            msg = f"Regulatory certificate '{cd.title}' ({doc_label}) {status_desc}."

            cls._dispatch_compliance_alert(
                company=cd.company,
                document_id=cd.id,
                document_type='company_document',
                document_expiry_date=cd.expiry_date,
                reminder_interval=interval,
                title=title,
                message=msg,
                severity=severity,
                link_url='/documents'
            )
            stats['alerts_created'] += 1

        logger.info(f"Compliance scan completed: {stats}")
        return stats

    @classmethod
    def _dispatch_compliance_alert(
        cls,
        company,
        document_id,
        document_type: str,
        document_expiry_date: date,
        reminder_interval: str,
        title: str,
        message: str,
        severity: str,
        link_url: str = '/documents',
        target_driver: Optional[DriverProfile] = None
    ):
        """
        Creates broadcast and targeted notifications respecting role-based visibility.
        - Broadcasts company-wide in-app notification.
        - Delivers to individual driver account if user profile exists.
        """
        # 1. Company-wide Notification record
        Notification.objects.create(
            company=company,
            user=None,
            document_id=document_id,
            document_type=document_type,
            document_expiry_date=document_expiry_date,
            reminder_interval=reminder_interval,
            title=title,
            message=message,
            notification_type='document_expiry',
            severity=severity,
            link_url=link_url
        )

        # 2. Targeted driver notification if applicable
        if target_driver and target_driver.user:
            try:
                NotificationDispatcher.dispatch(
                    company=company,
                    template_name='document_expiry',
                    subject=title,
                    message=message,
                    user=target_driver.user,
                    severity=severity,
                    notification_type='document_expiry',
                    link_url=link_url
                )
            except Exception as e:
                logger.warning(f"Could not dispatch direct driver notification: {e}")

    @classmethod
    def get_compliance_overview(
        cls,
        company,
        branch_id: Optional[str] = None,
        vehicle_id: Optional[str] = None,
        search: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Aggregates KPI metrics and entity compliance records for the dashboard.
        """
        today = get_company_today(company)
        future_limit = today + timedelta(days=30)

        # Query drivers
        driver_qs = DriverProfile.objects.filter(company=company, is_active=True).select_related('branch', 'user')
        if branch_id:
            driver_qs = driver_qs.filter(branch_id=branch_id)
        if search:
            driver_qs = driver_qs.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(license_number__icontains=search) |
                Q(phone__icontains=search)
            )

        # Query vehicles
        vehicle_qs = Vehicle.objects.filter(company=company, is_active=True).select_related('branch').prefetch_related('documents')
        if branch_id:
            vehicle_qs = vehicle_qs.filter(branch_id=branch_id)
        if vehicle_id:
            vehicle_qs = vehicle_qs.filter(id=vehicle_id)
        if search:
            vehicle_qs = vehicle_qs.filter(
                Q(registration_number__icontains=search) |
                Q(make__icontains=search) |
                Q(model_name__icontains=search)
            )

        driver_evaluations = [cls.evaluate_driver(d, today) for d in driver_qs]
        vehicle_evaluations = [cls.evaluate_vehicle(v, today) for v in vehicle_qs]

        # Calculate driver metrics
        total_drivers = len(driver_evaluations)
        verified_drivers = sum(1 for d in driver_evaluations if d['status'] == ComplianceStatus.COMPLIANT)
        pending_verifications = sum(1 for d in driver_evaluations if d['status'] == ComplianceStatus.PENDING_REVIEW)
        expired_licences = sum(1 for d in driver_evaluations if d['days_remaining'] is not None and d['days_remaining'] < 0)
        expiring_licences = sum(1 for d in driver_evaluations if d['days_remaining'] is not None and 0 <= d['days_remaining'] <= 30)

        # Calculate vehicle metrics
        total_vehicles = len(vehicle_evaluations)
        compliant_vehicles = sum(1 for v in vehicle_evaluations if v['status'] == ComplianceStatus.COMPLIANT)
        vehicles_with_expired_docs = sum(1 for v in vehicle_evaluations if v['expired_docs_count'] > 0)
        vehicles_pending_review = sum(1 for v in vehicle_evaluations if v['status'] == ComplianceStatus.PENDING_REVIEW)

        # Document expiries within 30 days across all models
        v_exp_count = VehicleDocument.objects.filter(
            company=company,
            expiry_date__gte=today,
            expiry_date__lte=future_limit
        ).count()
        d_exp_count = DriverDocument.objects.filter(
            company=company,
            expiry_date__gte=today,
            expiry_date__lte=future_limit
        ).count()
        c_exp_count = CompanyDocument.objects.filter(
            company=company,
            expiry_date__gte=today,
            expiry_date__lte=future_limit
        ).count()
        drv_lic_exp_count = DriverProfile.objects.filter(
            company=company,
            is_active=True,
            license_expiry__gte=today,
            license_expiry__lte=future_limit
        ).count()

        total_expiring_30_days = v_exp_count + d_exp_count + c_exp_count + drv_lic_exp_count

        # Total expired documents count
        total_expired_docs = (
            VehicleDocument.objects.filter(company=company, expiry_date__lt=today).count()
            + DriverDocument.objects.filter(company=company, expiry_date__lt=today).count()
            + CompanyDocument.objects.filter(company=company, expiry_date__lt=today).count()
            + DriverProfile.objects.filter(company=company, is_active=True, license_expiry__lt=today).count()
        )

        # Overall compliance percentage
        total_entities = total_drivers + total_vehicles
        compliant_entities = verified_drivers + compliant_vehicles
        if total_entities > 0:
            overall_pct = round((compliant_entities / total_entities) * 100, 1)
        else:
            overall_pct = 100.0

        return {
            'metrics': {
                'total_drivers': total_drivers,
                'verified_drivers': verified_drivers,
                'pending_verifications': pending_verifications,
                'expired_licences': expired_licences,
                'expiring_licences': expiring_licences,
                'total_vehicles': total_vehicles,
                'compliant_vehicles': compliant_vehicles,
                'vehicles_with_expired_docs': vehicles_with_expired_docs,
                'vehicles_pending_review': vehicles_pending_review,
                'documents_expiring_30_days': total_expiring_30_days,
                'total_expired_documents': total_expired_docs,
                'overall_compliance_percentage': overall_pct,
            },
            'drivers': driver_evaluations,
            'vehicles': vehicle_evaluations,
        }
