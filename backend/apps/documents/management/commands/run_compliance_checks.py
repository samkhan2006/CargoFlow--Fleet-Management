import json
from django.core.management.base import BaseCommand
from apps.documents.compliance_engine import ComplianceEngine
from apps.accounts.models import Company


class Command(BaseCommand):
    help = 'Executes automated fleet compliance and document expiry monitoring across all companies or a specific company.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--company-id',
            type=str,
            default=None,
            help='Run compliance check for a specific company UUID.'
        )

    def handle(self, *args, **options):
        company_id = options.get('company_id')
        company = None
        if company_id:
            try:
                company = Company.objects.get(id=company_id)
                self.stdout.write(self.style.NOTICE(f"Running compliance monitoring for company: {company.name} ({company.id})"))
            except Company.DoesNotExist:
                self.stdout.write(self.style.ERROR(f"Company {company_id} not found."))
                return

        results = ComplianceEngine.run_compliance_monitoring(company=company)
        self.stdout.write(self.style.SUCCESS(f"Compliance check completed successfully: {json.dumps(results, indent=2)}"))
