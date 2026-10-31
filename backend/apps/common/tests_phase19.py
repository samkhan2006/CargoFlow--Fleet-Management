import io
from decimal import Decimal
from datetime import date, timedelta
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership, Branch
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip, Customer
from apps.trips.serializers import TripSerializer
from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord, MaintenanceStatusLog
from apps.financial.models import ExpenseCategory, Expense, FuelEntry, ensure_default_categories
from apps.audit.models import AuditLog, log_audit_event
from apps.subscriptions.models import Plan, Subscription
from apps.common.permissions import UserRoles
from apps.common.validators import validate_document_file


class Phase19OperationalIntegrityTestSuite(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Tenant & Pro Plan
        self.company = Company.objects.create(name='Fleetora Logistics Ltd', slug='fleetora-logistics')
        self.other_company = Company.objects.create(name='Rival Cargo Inc', slug='rival-cargo')

        self.plan_pro, _ = Plan.objects.get_or_create(
            tier='pro',
            defaults={
                'name': 'Professional',
                'price_monthly': Decimal('6999.00'),
                'max_vehicles': 50,
                'max_drivers': 50,
                'has_live_tracking': True,
                'has_advanced_analytics': True,
            }
        )
        self.subscription = Subscription.objects.create(
            company=self.company,
            plan=self.plan_pro,
            status='active',
            start_date=timezone.now(),
            end_date=timezone.now() + timedelta(days=365)
        )

        # 2. Users
        self.admin = User.objects.create_user(
            email='admin@fleetora.com', password='Password123!',
            first_name='Aditi', last_name='Sharma', role=UserRoles.COMPANY_ADMIN
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN, is_active=True)

        self.viewer = User.objects.create_user(
            email='auditor@fleetora.com', password='Password123!',
            first_name='Vikram', last_name='Auditor', role=UserRoles.VIEWER
        )
        CompanyMembership.objects.create(user=self.viewer, company=self.company, role=UserRoles.VIEWER, is_active=True)

        self.driver_user = User.objects.create_user(
            email='driver@fleetora.com', password='Password123!',
            phone='+91 98000 12345', first_name='Ramesh', last_name='Kumar', role=UserRoles.DRIVER
        )
        CompanyMembership.objects.create(user=self.driver_user, company=self.company, role=UserRoles.DRIVER, is_active=True)

        # 3. Branch / Depots
        self.branch = Branch.objects.create(
            company=self.company, name='Mumbai Central Hub', code='MUM-HUB',
            city='Mumbai', state='Maharashtra', capacity_vehicles=30,
            storage_capacity_sqft=45000, dock_doors=6
        )

        # 4. Vehicles
        self.vehicle1 = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-AB-1001',
            make='Tata', model_name='Signa 4825.TK', year=2023,
            odometer=50000, status='available', branch=self.branch
        )
        self.vehicle2 = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-CD-2002',
            make='BharatBenz', model_name='3528C', year=2022,
            odometer=80000, status='available'
        )

        # 5. Driver Profiles
        self.driver1 = DriverProfile.objects.create(
            company=self.company, user=self.driver_user,
            first_name='Ramesh', last_name='Kumar', phone='+91 98000 12345',
            license_number='MH-04-2019-0099', license_expiry=date.today() + timedelta(days=400),
            status='available', is_active=True
        )

        # Other company resources for isolation tests
        self.other_vehicle = Vehicle.objects.create(
            company=self.other_company, registration_number='DL-01-XX-9999',
            make='Eicher', model_name='Pro 6028', year=2023, status='available'
        )

        ensure_default_categories(self.company)

    # -------------------------------------------------------------------------
    # PART 1: Maintenance Management & Status Transitions
    # -------------------------------------------------------------------------
    def test_maintenance_status_transition_workflow(self):
        self.client.force_authenticate(user=self.admin)

        sch = MaintenanceSchedule.objects.create(
            company=self.company, vehicle=self.vehicle1, service_title='50,000 KM Engine Overhaul',
            interval_km=10000, last_service_odometer=40000, next_due_odometer=50000
        )

        record = MaintenanceRecord.objects.create(
            company=self.company, record_number='MNT-TEST-01', vehicle=self.vehicle1,
            schedule=sch, service_type='preventive', status='pending',
            service_date=date.today(), odometer=50000, workshop_name='Tata Workshop'
        )

        # 1. Invalid direct transition pending -> completed should fail (HTTP 400)
        res_invalid = self.client.post(f'/api/v1/maintenance/records/{record.id}/update-status/', {
            'status': 'completed'
        })
        self.assertEqual(res_invalid.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Transition pending -> scheduled
        res_sched = self.client.post(f'/api/v1/maintenance/records/{record.id}/update-status/', {
            'status': 'scheduled',
            'notes': 'Booked workshop slot for tomorrow'
        })
        self.assertEqual(res_sched.status_code, status.HTTP_200_OK)
        record.refresh_from_db()
        self.assertEqual(record.status, 'scheduled')

        # 3. Transition scheduled -> in_progress (Vehicle should become in_maintenance)
        res_prog = self.client.post(f'/api/v1/maintenance/records/{record.id}/update-status/', {
            'status': 'in_progress',
            'notes': 'Vehicle pulled into maintenance bay'
        })
        self.assertEqual(res_prog.status_code, status.HTTP_200_OK)
        record.refresh_from_db()
        self.vehicle1.refresh_from_db()
        self.assertEqual(record.status, 'in_progress')
        self.assertEqual(self.vehicle1.status, 'in_maintenance')

        # 4. Transition in_progress -> completed (Vehicle should become available, costs & schedule updated)
        res_comp = self.client.post(f'/api/v1/maintenance/records/{record.id}/update-status/', {
            'status': 'completed',
            'completion_date': str(date.today()),
            'parts_cost': '12500.00',
            'labor_cost': '3500.00',
            'total_cost': '16000.00',
            'downtime_hours': '6.5',
            'repair_notes': 'Oil filters swapped, synthetic grease packed',
            'notes': 'Service signed off by fleet supervisor'
        })
        self.assertEqual(res_comp.status_code, status.HTTP_200_OK)
        record.refresh_from_db()
        self.vehicle1.refresh_from_db()
        sch.refresh_from_db()

        self.assertEqual(record.status, 'completed')
        self.assertEqual(self.vehicle1.status, 'available')
        self.assertEqual(Decimal(str(record.total_cost)), Decimal('16000.00'))
        self.assertEqual(record.repair_notes, 'Oil filters swapped, synthetic grease packed')
        self.assertEqual(sch.next_due_odometer, 60000)

        # 5. Check transition audit trail in MaintenanceStatusLog
        logs = MaintenanceStatusLog.objects.filter(record=record).order_by('changed_at')
        self.assertGreaterEqual(logs.count(), 3)
        self.assertEqual(logs[0].from_status, 'pending')
        self.assertEqual(logs[0].to_status, 'scheduled')
        self.assertEqual(logs.last().to_status, 'completed')

    # -------------------------------------------------------------------------
    # PART 2: Auditor / Viewer Role Strict Read-Only & Audit Log
    # -------------------------------------------------------------------------
    def test_viewer_role_strict_read_only_and_audit_log(self):
        self.client.force_authenticate(user=self.viewer)

        # 1. Read operations succeed
        res_veh_get = self.client.get('/api/v1/vehicles/')
        self.assertEqual(res_veh_get.status_code, status.HTTP_200_OK)

        res_drv_get = self.client.get('/api/v1/drivers/')
        self.assertEqual(res_drv_get.status_code, status.HTTP_200_OK)

        # 2. Write operations fail with HTTP 403 Forbidden
        res_veh_post = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-04-HACK-01',
            'make': 'Test', 'model_name': 'Hacker'
        })
        self.assertEqual(res_veh_post.status_code, status.HTTP_403_FORBIDDEN)

        res_drv_post = self.client.post('/api/v1/drivers/', {
            'first_name': 'Hacked', 'last_name': 'Driver', 'phone': '+91 99999 00000',
            'license_number': 'DL-HACK'
        })
        self.assertEqual(res_drv_post.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Viewer can view AuditLog
        log_audit_event(None, 'login', 'User', self.viewer.id, {'test': True})
        res_audit = self.client.get('/api/v1/audit/')
        self.assertEqual(res_audit.status_code, status.HTTP_200_OK)

    # -------------------------------------------------------------------------
    # PART 3: Depot Capacity & Vehicle Assignment
    # -------------------------------------------------------------------------
    def test_depot_capacity_and_vehicle_assignment(self):
        self.client.force_authenticate(user=self.admin)

        # Check depot serializer fields
        res_branch = self.client.get(f'/api/v1/accounts/branches/{self.branch.id}/')
        self.assertEqual(res_branch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_branch.data['storage_capacity_sqft'], 45000)
        self.assertEqual(res_branch.data['dock_doors'], 6)
        self.assertEqual(res_branch.data['dock_count'], 6)
        self.assertEqual(res_branch.data['vehicle_count'], 1)  # vehicle1 is assigned to self.branch

        # Assign vehicle2 to self.branch
        res_assign = self.client.post(f'/api/v1/accounts/branches/{self.branch.id}/assign_vehicle/', {
            'vehicle_id': str(self.vehicle2.id)
        })
        self.assertEqual(res_assign.status_code, status.HTTP_200_OK)
        self.vehicle2.refresh_from_db()
        self.assertEqual(self.vehicle2.branch, self.branch)
        self.assertEqual(res_assign.data['vehicles_count'], 2)

        # Cross-company assignment attempt fails
        res_cross = self.client.post(f'/api/v1/accounts/branches/{self.branch.id}/assign_vehicle/', {
            'vehicle_id': str(self.other_vehicle.id)
        })
        self.assertEqual(res_cross.status_code, status.HTTP_404_NOT_FOUND)

    # -------------------------------------------------------------------------
    # PART 4: Driver Decommissioning & Assignment Prevention
    # -------------------------------------------------------------------------
    def test_driver_decommissioning_and_trip_assignment_block(self):
        self.client.force_authenticate(user=self.admin)

        # 1. Decommission driver
        res_decom = self.client.post(f'/api/v1/drivers/{self.driver1.id}/deactivate/', {
            'reason': 'Resigned to pursue higher education'
        })
        self.assertEqual(res_decom.status_code, status.HTTP_200_OK)
        self.driver1.refresh_from_db()
        self.assertFalse(self.driver1.is_active)
        self.assertEqual(self.driver1.status, 'decommissioned')
        self.assertEqual(self.driver1.decommission_reason, 'Resigned to pursue higher education')
        self.assertIsNotNone(self.driver1.decommissioned_at)

        # 2. Attempting to assign decommissioned driver to a new trip fails validation
        serializer = TripSerializer(data={
            'trip_number': 'TRIP-BLK-001',
            'vehicle': str(self.vehicle1.id),
            'driver': str(self.driver1.id),
            'origin_name': 'Mumbai Hub', 'origin_lat': 19.0760, 'origin_lng': 72.8777,
            'destination_name': 'Pune Yard', 'destination_lat': 18.5204, 'destination_lng': 73.8567,
            'scheduled_departure': timezone.now() + timedelta(hours=2),
            'scheduled_arrival': timezone.now() + timedelta(hours=6),
            'revenue': '15000.00'
        }, context={'request': type('MockReq', (), {'tenant': self.company})()})

        self.assertFalse(serializer.is_valid())
        self.assertIn('driver', serializer.errors)

        # 3. Reactivate driver
        res_react = self.client.post(f'/api/v1/drivers/{self.driver1.id}/reactivate/')
        self.assertEqual(res_react.status_code, status.HTTP_200_OK)
        self.driver1.refresh_from_db()
        self.assertTrue(self.driver1.is_active)
        self.assertEqual(self.driver1.status, 'available')
        self.assertIsNone(self.driver1.decommissioned_at)

    # -------------------------------------------------------------------------
    # PART 5: Document Upload 2MB Limit and Magic Bytes
    # -------------------------------------------------------------------------
    def test_document_upload_2mb_limit_and_magic_bytes(self):
        # 1. Valid PDF (< 2MB)
        valid_pdf = SimpleUploadedFile("insurance.pdf", b"%PDF-1.4\nvalid pdf content", content_type="application/pdf")
        try:
            validate_document_file(valid_pdf)
        except ValidationError:
            self.fail("validate_document_file raised ValidationError on valid PDF")

        # 2. Over 2MB file
        large_content = b"%PDF-1.4\n" + (b"0" * (2 * 1024 * 1024 + 100))
        large_pdf = SimpleUploadedFile("huge.pdf", large_content, content_type="application/pdf")
        with self.assertRaises(ValidationError) as ctx:
            validate_document_file(large_pdf)
        self.assertIn("exceeds maximum allowed limit of 2MB", str(ctx.exception))

        # 3. Spoofed file header (txt renamed to pdf)
        spoofed = SimpleUploadedFile("fake.pdf", b"This is not a pdf header text", content_type="application/pdf")
        with self.assertRaises(ValidationError) as ctx:
            validate_document_file(spoofed)
        self.assertIn("Corrupted or unauthorized file contents", str(ctx.exception))

    # -------------------------------------------------------------------------
    # PART 9: Driver Live Map Assigned Vehicle Scoping
    # -------------------------------------------------------------------------
    def test_driver_live_map_assigned_vehicle_scoping(self):
        # Assign vehicle1 to active trip with driver1
        Trip.objects.create(
            company=self.company, trip_number='TRIP-DRV-01',
            vehicle=self.vehicle1, driver=self.driver1,
            origin_name='Mumbai', origin_lat=19.07, origin_lng=72.87,
            destination_name='Pune', destination_lat=18.52, destination_lng=73.85,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='in_progress', revenue=Decimal('10000.00')
        )

        self.client.force_authenticate(user=self.driver_user)

        res = self.client.get('/api/v1/tracking/live-map/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # Driver should ONLY see vehicle1, NOT vehicle2
        returned_vehicles = [item['registration_number'] for item in res.data]
        self.assertIn('MH-04-AB-1001', returned_vehicles)
        self.assertNotIn('MH-04-CD-2002', returned_vehicles)

        # Vehicle trail for non-assigned vehicle returns 403 Forbidden
        res_trail_other = self.client.get(f'/api/v1/tracking/trail/{self.vehicle2.id}/')
        self.assertEqual(res_trail_other.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # PART 11 & 12: Fuel Reporting Double Counting Prevention & 4-Series BI
    # -------------------------------------------------------------------------
    def test_fuel_reporting_and_4_series_bi(self):
        self.client.force_authenticate(user=self.admin)

        fuel_cat = ExpenseCategory.objects.get(company=self.company, code='FUEL')

        # Create fuel expense
        Expense.objects.create(
            company=self.company, expense_number='EXP-FUEL-01', category=fuel_cat,
            amount=Decimal('8000.00'), expense_date=date.today(), status='approved'
        )

        # Create maintenance record with cost
        MaintenanceRecord.objects.create(
            company=self.company, record_number='MNT-REV-01', vehicle=self.vehicle1,
            service_type='preventive', status='completed',
            service_date=date.today(), odometer=52000, workshop_name='Shop',
            parts_cost=Decimal('3000.00'), labor_cost=Decimal('1000.00'), total_cost=Decimal('4000.00')
        )

        # Create trip with revenue
        Trip.objects.create(
            company=self.company, trip_number='TRIP-REV-01',
            vehicle=self.vehicle1, driver=self.driver1,
            origin_name='Mumbai', origin_lat=19.07, origin_lng=72.87,
            destination_name='Pune', destination_lat=18.52, destination_lng=73.85,
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='completed', revenue=Decimal('25000.00'), distance_km=Decimal('160.00')
        )

        res_bi = self.client.get('/api/v1/reports/business_intelligence/')
        self.assertEqual(res_bi.status_code, status.HTTP_200_OK)

        kpis = res_bi.data['kpis']
        self.assertEqual(kpis['gross_revenue'], 25000.0)
        self.assertEqual(kpis['fuel_spend'], 8000.0)
        self.assertEqual(kpis['maintenance_spend'], 4000.0)
        self.assertEqual(kpis['total_expenses'], 8000.0)

        # Check monthly trend series
        trends = res_bi.data['monthly_trends']
        self.assertGreater(len(trends), 0)
        curr_month = trends[0]
        self.assertIn('revenue', curr_month)
        self.assertIn('total_expenses', curr_month)
        self.assertIn('fuel_spend', curr_month)
        self.assertIn('maintenance_spend', curr_month)
        self.assertEqual(curr_month['revenue'], 25000.0)
        self.assertEqual(curr_month['fuel_spend'], 8000.0)
        self.assertEqual(curr_month['maintenance_spend'], 4000.0)
