from decimal import Decimal
from datetime import date
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle
from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord
from apps.common.permissions import UserRoles


class MaintenanceAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Heavy Haulage', slug='heavy-haulage')

        self.mechanic = User.objects.create_user(
            email='mechanic@heavy.com', password='Password@123',
            role=UserRoles.MAINTENANCE, company=self.company
        )
        CompanyMembership.objects.create(user=self.mechanic, company=self.company, role=UserRoles.MAINTENANCE)

        self.vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-MAINT-1',
            make='Volvo', model_name='FH16', year=2024,
            odometer=100000, status='available'
        )

    def test_create_preventive_maintenance_schedule(self):
        """Test scheduling routine preventive service interval."""
        self.client.force_authenticate(user=self.mechanic)
        res = self.client.post('/api/v1/maintenance/schedules/', {
            'vehicle': str(self.vehicle.id),
            'service_title': 'Engine Oil & Lube Overhaul',
            'interval_km': 15000,
            'last_service_odometer': 95000,
            'is_active': True
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['vehicle_registration'], 'MH-04-MAINT-1')
        self.assertEqual(res.data['interval_km'], 15000)

    def test_log_maintenance_work_order_and_downtime(self):
        """Test logging workshop repairs calculates total cost and updates vehicle status."""
        self.client.force_authenticate(user=self.mechanic)
        res = self.client.post('/api/v1/maintenance/records/', {
            'vehicle': str(self.vehicle.id),
            'service_type': 'breakdown_repair',
            'status': 'in_progress',
            'service_date': str(date.today()),
            'odometer': 100500,
            'workshop_name': 'Volvo Authorized Workshop Thane',
            'mechanic_name': 'Ganesh Gaikwad',
            'parts_cost': '18500.00',
            'labor_cost': '6500.00',
            'total_cost': '25000.00',
            'downtime_hours': '14.50',
            'description': 'Replaced damaged radiator hose and alternator belt.'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(float(res.data['total_cost']), 25000.00)
        self.assertEqual(float(res.data['downtime_hours']), 14.50)

        # Vehicle status should be in_maintenance
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.status, 'in_maintenance')

        # When record is completed, vehicle status should return to available
        record_id = res.data['id']
        patch_res = self.client.patch(f'/api/v1/maintenance/records/{record_id}/', {
            'status': 'completed'
        })
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.status, 'available')

    def test_maintenance_status_summary_and_overdue_detection(self):
        """Status summary correctly detects overdue and upcoming maintenance."""
        self.client.force_authenticate(user=self.mechanic)
        # 1. Overdue schedule (vehicle odometer is 100,000, next due is 98,000)
        MaintenanceSchedule.objects.create(
            company=self.company, vehicle=self.vehicle,
            service_title='Brake Pad Replacement',
            interval_km=20000, last_service_odometer=78000,
            next_due_odometer=98000, is_active=True
        )

        res = self.client.get('/api/v1/maintenance/schedules/status_summary/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['overdue_count'], 1)
        self.assertEqual(res.data['overdue'][0]['service_title'], 'Brake Pad Replacement')

    def test_maintenance_scan_alerts_and_deduplication(self):
        """Alert scanner generates actionable notifications and suppresses duplicates within 7 days."""
        from apps.notifications.models import Notification
        self.client.force_authenticate(user=self.mechanic)

        # Create overdue schedule
        MaintenanceSchedule.objects.create(
            company=self.company, vehicle=self.vehicle,
            service_title='Differential Fluid Flush',
            interval_km=10000, last_service_odometer=80000,
            next_due_odometer=90000, is_active=True
        )

        # First scan: should generate alert
        res1 = self.client.post('/api/v1/maintenance/schedules/scan_alerts/')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(res1.data['alerts_created_count'], 1)
        self.assertTrue(Notification.objects.filter(
            company=self.company, notification_type='maintenance_due', is_read=False
        ).exists())

        # Second scan immediately after: duplicate suppression must result in 0 new alerts for same vehicle
        res2 = self.client.post('/api/v1/maintenance/schedules/scan_alerts/')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data['alerts_created_count'], 0)

