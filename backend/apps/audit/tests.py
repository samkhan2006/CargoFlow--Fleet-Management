from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.audit.models import AuditLog, log_audit_event
from apps.common.permissions import UserRoles


class AuditAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Secure Transit', slug='secure-transit')

        self.admin = User.objects.create_user(
            email='admin@secure.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN)

    def test_audit_event_logging_and_query(self):
        """Test recording audit events and querying them via API."""
        self.client.force_authenticate(user=self.admin)

        # Create dummy audit log
        AuditLog.objects.create(
            company=self.company,
            user=self.admin,
            action='create',
            resource_type='Vehicle',
            resource_id='11111111-1111-1111-1111-111111111111',
            details={'registration_number': 'MH-04-AUDIT-1'},
            ip_address='127.0.0.1'
        )

        res = self.client.get('/api/v1/audit/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data['results']), 1)
        self.assertEqual(res.data['results'][0]['action'], 'create')
        self.assertEqual(res.data['results'][0]['user_email'], 'admin@secure.com')
