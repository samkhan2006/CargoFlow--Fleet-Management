import logging
from celery import shared_task
from apps.documents.compliance_engine import ComplianceEngine

logger = logging.getLogger('cargoflow.documents')


@shared_task(name='apps.documents.tasks.check_document_expiries_task')
def check_document_expiries_task():
    """
    Automated fleet compliance task.
    Scans driver licences, vehicle documents, and corporate certificates.
    Evaluates 30d, 15d, 7d, and expired milestones, enforcing deduplication.
    """
    logger.info("Executing scheduled fleet compliance check: check_document_expiries_task")
    results = ComplianceEngine.run_compliance_monitoring()
    logger.info(f"Fleet compliance task completed: {results}")
    return results
