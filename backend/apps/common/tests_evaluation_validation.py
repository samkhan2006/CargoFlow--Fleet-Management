import io
from datetime import date, timedelta
from decimal import Decimal
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Branch, Company, CompanyMembership, User
from apps.common.exceptions import custom_exception_handler
from apps.common.permissions import UserRoles
from apps.drivers.models import DriverProfile
from apps.financial.models import ExpenseCategory, FuelEntry
from apps.maintenance.models import MaintenanceRecord, MaintenanceSchedule
from apps.subscriptions.models import Plan, Subscription
from apps.trips.models import Customer, Shipment, Trip
from apps.vehicles.models import Vehicle


class EvaluationValidationAndSecurityTests(TestCase):
    """
    Focused regression tests verifying input validation, cross-company/cross-branch
    relational integrity, duplicate prevention, graceful invalid ID handling,
    authentication/permission checks, and safe IntegrityError handling.
    """

    def setUp(self):
        self.client = APIClient()

        self.company_a = Company.objects.create(name='Alpha Hauling Ltd', slug='alpha-hauling-eval')
        self.company_b = Company.objects.create(name='Beta Transport Ltd', slug='beta-transport-eval')

        self.pro_plan, _ = Plan.objects.get_or_create(
            tier='pro',
            defaults={
                'name': 'Professional',
                'price_monthly': Decimal('6999.00'),
                'price_annually': Decimal('69990.00'),
                'max_vehicles': 50,
                'max_drivers': 50,
                'max_users': 25,
                'has_live_tracking': True,
                'has_maintenance_module': True,
                'has_advanced_analytics': True,
            }
        )
        for comp in (self.company_a, self.company_b):
            Subscription.objects.create(
                company=comp,
                plan=self.pro_plan,
                status='active',
                start_date=timezone.now(),
                end_date=timezone.now() + timedelta(days=365),
            )

        self.admin_a = User.objects.create_user(
            email='admin_a@evaltest.com',
            password='StrongPass@2026',
            first_name='Aarav',
            last_name='Admin',
            phone='+91 98200 11111',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company_a,
        )
        CompanyMembership.objects.create(user=self.admin_a, company=self.company_a, role=UserRoles.COMPANY_ADMIN, is_active=True)

        self.driver_user_a = User.objects.create_user(
            email='driver_a@evaltest.com',
            password='StrongPass@2026',
            first_name='Vikram',
            last_name='Driver',
            phone='+91 98200 22222',
            role=UserRoles.DRIVER,
            company=self.company_a,
        )
        CompanyMembership.objects.create(user=self.driver_user_a, company=self.company_a, role=UserRoles.DRIVER, is_active=True)

        self.admin_b = User.objects.create_user(
            email='admin_b@evaltest.com',
            password='StrongPass@2026',
            first_name='Rohan',
            last_name='Beta',
            phone='+91 98200 33333',
            role=UserRoles.COMPANY_ADMIN,
            company=self.company_b,
        )
        CompanyMembership.objects.create(user=self.admin_b, company=self.company_b, role=UserRoles.COMPANY_ADMIN, is_active=True)

        self.branch_a_origin = Branch.objects.create(
            company=self.company_a, name='Mumbai Depot', code='MUM-01', city='Mumbai', manager=self.admin_a
        )
        self.branch_a_dest = Branch.objects.create(
            company=self.company_a, name='Pune Hub', code='PUN-01', city='Pune'
        )
        self.branch_b = Branch.objects.create(
            company=self.company_b, name='Delhi Yard', code='DEL-01', city='Delhi', manager=self.admin_b
        )

        self.driver_a = DriverProfile.objects.create(
            company=self.company_a,
            user=self.driver_user_a,
            branch=self.branch_a_origin,
            first_name='Vikram',
            last_name='Driver',
            phone='+91 98200 22222',
            license_number='MH-01-EVAL-101',
            license_expiry=date.today() + timedelta(days=365),
            verification_status='verified',
            status='available',
        )
        self.driver_b = DriverProfile.objects.create(
            company=self.company_b,
            branch=self.branch_b,
            first_name='Suresh',
            last_name='Beta',
            phone='+91 98200 44444',
            license_number='DL-01-EVAL-202',
            license_expiry=date.today() + timedelta(days=365),
            verification_status='verified',
            status='available',
        )

        self.vehicle_a = Vehicle.objects.create(
            company=self.company_a,
            branch=self.branch_a_origin,
            preferred_driver=self.driver_a,
            registration_number='MH-01-EV-1001',
            make='Tata',
            model_name='Signa',
            year=2024,
            capacity_tonnes=Decimal('25.00'),
            odometer=10000,
        )
        self.vehicle_b = Vehicle.objects.create(
            company=self.company_b,
            branch=self.branch_b,
            registration_number='DL-01-EV-2002',
            make='Ashok Leyland',
            model_name='2820',
            year=2024,
            capacity_tonnes=Decimal('20.00'),
            odometer=5000,
        )
        self.customer_a = Customer.objects.create(company=self.company_a, name='Reliance Cargo')
        self.customer_b = Customer.objects.create(company=self.company_b, name='Tata Steel Freight')
        self.expense_cat_a = ExpenseCategory.objects.create(company=self.company_a, name='Diesel Fuel', code='FUEL')

    def test_authentication_and_permission_failures(self):
        # Unauthenticated request returns 401
        res_anon = self.client.get('/api/v1/vehicles/')
        self.assertEqual(res_anon.status_code, status.HTTP_401_UNAUTHORIZED)

        # Driver cannot create a vehicle or trip (403)
        self.client.force_authenticate(user=self.driver_user_a)
        res_drv_veh = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-01-UNAUTH', 'make': 'Tata', 'model_name': 'Ace'
        })
        self.assertEqual(res_drv_veh.status_code, status.HTTP_403_FORBIDDEN)

    def test_vehicle_validation_and_cross_company_relations_rejected(self):
        self.client.force_authenticate(user=self.admin_a)

        # Missing required fields
        res_missing = self.client.post('/api/v1/vehicles/', {})
        self.assertEqual(res_missing.status_code, status.HTTP_400_BAD_REQUEST)

        # Negative capacity & invalid year
        res_bad_vals = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-01-BAD-1',
            'make': 'Tata',
            'model_name': 'Prima',
            'year': 1890,
            'capacity_tonnes': '-5.00',
        })
        self.assertEqual(res_bad_vals.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('year', res_bad_vals.data['errors'])
        self.assertIn('capacity_tonnes', res_bad_vals.data['errors'])

        # Cross-company branch and preferred_driver rejected
        res_cross = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'MH-01-CROSS-1',
            'make': 'Tata',
            'model_name': 'Prima',
            'branch': str(self.branch_b.id),
            'preferred_driver': str(self.driver_b.id),
        })
        self.assertEqual(res_cross.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('branch', res_cross.data['errors'])

        # Duplicate registration within company rejected with 400
        res_dup = self.client.post('/api/v1/vehicles/', {
            'registration_number': 'mh-01-ev-1001',
            'make': 'Tata',
            'model_name': 'Signa',
        })
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

    def test_branch_validation_and_cross_company_manager_rejected(self):
        self.client.force_authenticate(user=self.admin_a)

        # Invalid phone rejected
        res_phone = self.client.post('/api/v1/accounts/branches/', {
            'name': 'Bad Phone Branch',
            'code': 'BAD-PH',
            'city': 'Mumbai',
            'phone': 'invalid-phone-xyz',
        })
        self.assertEqual(res_phone.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone', res_phone.data['errors'])

        # Invalid latitude rejected
        res_lat = self.client.post('/api/v1/accounts/branches/', {
            'name': 'Bad Lat Branch',
            'code': 'BAD-LT',
            'city': 'Mumbai',
            'latitude': '125.000000',
        })
        self.assertEqual(res_lat.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('latitude', res_lat.data['errors'])

        # Cross-company manager rejected
        res_mgr = self.client.post('/api/v1/accounts/branches/', {
            'name': 'Bad Mgr Branch',
            'code': 'BAD-MG',
            'city': 'Mumbai',
            'manager': str(self.admin_b.id),
        })
        self.assertEqual(res_mgr.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('manager', res_mgr.data['errors'])

        # Invalid vehicle UUID on assign_vehicle returns 400 (not 500)
        res_uuid = self.client.post(f'/api/v1/accounts/branches/{self.branch_a_origin.id}/assign_vehicle/', {
            'vehicle_id': 'not-a-valid-uuid',
        })
        self.assertEqual(res_uuid.status_code, status.HTTP_400_BAD_REQUEST)

    def test_driver_validation_and_invalid_phone_or_rating(self):
        self.client.force_authenticate(user=self.admin_a)

        res_fields = self.client.post('/api/v1/drivers/', {
            'first_name': 'Test',
            'last_name': 'BadDriver',
            'phone': 'abc',
            'rating': '6.50',
            'user': str(self.driver_user_a.id),  # already linked to driver_a
        })
        self.assertEqual(res_fields.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone', res_fields.data['errors'])
        self.assertIn('rating', res_fields.data['errors'])
        self.assertIn('user', res_fields.data['errors'])

        res_cross_branch = self.client.post('/api/v1/drivers/', {
            'first_name': 'Test',
            'last_name': 'CrossBranch',
            'phone': '+91 98200 55555',
            'branch': str(self.branch_b.id),
        })
        self.assertEqual(res_cross_branch.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('branch', res_cross_branch.data['errors'])

    def test_trip_creation_validation_cross_company_and_terminal_guard(self):
        self.client.force_authenticate(user=self.admin_a)
        dep = timezone.now() + timedelta(hours=2)
        arr = timezone.now() + timedelta(hours=8)

        # 1a. Cross-company origin_branch rejected
        res_cross_branch = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-EV-CROSS-BR',
            'vehicle': str(self.vehicle_a.id),
            'driver': str(self.driver_a.id),
            'origin_branch': str(self.branch_b.id),
            'destination_branch': str(self.branch_a_dest.id),
            'origin_name': 'Mumbai Depot',
            'origin_lat': '19.076000',
            'origin_lng': '72.877700',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.520400',
            'destination_lng': '73.856700',
            'scheduled_departure': dep.isoformat(),
            'scheduled_arrival': arr.isoformat(),
        })
        self.assertEqual(res_cross_branch.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('origin_branch', res_cross_branch.data['errors'])

        # 1b. Cross-company customer rejected
        res_cross_cust = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-EV-CROSS-CU',
            'vehicle': str(self.vehicle_a.id),
            'driver': str(self.driver_a.id),
            'customer': str(self.customer_b.id),
            'origin_name': 'Mumbai Depot',
            'origin_lat': '19.076000',
            'origin_lng': '72.877700',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.520400',
            'destination_lng': '73.856700',
            'scheduled_departure': dep.isoformat(),
            'scheduled_arrival': arr.isoformat(),
        })
        self.assertEqual(res_cross_cust.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('customer', res_cross_cust.data['errors'])

        # 2a. Invalid lat rejected
        res_bad_lat = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-EV-LAT',
            'vehicle': str(self.vehicle_a.id),
            'driver': str(self.driver_a.id),
            'origin_name': 'Mumbai Depot',
            'origin_lat': '99.000000',
            'origin_lng': '72.877700',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.520400',
            'destination_lng': '73.856700',
            'scheduled_departure': dep.isoformat(),
            'scheduled_arrival': arr.isoformat(),
        })
        self.assertEqual(res_bad_lat.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('origin_lat', res_bad_lat.data['errors'])

        # 2b. Negative revenue rejected
        res_neg = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-EV-NEG',
            'vehicle': str(self.vehicle_a.id),
            'driver': str(self.driver_a.id),
            'origin_name': 'Mumbai Depot',
            'origin_lat': '19.076000',
            'origin_lng': '72.877700',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.520400',
            'destination_lng': '73.856700',
            'scheduled_departure': dep.isoformat(),
            'scheduled_arrival': arr.isoformat(),
            'revenue': '-100.00',
        })
        self.assertEqual(res_neg.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('revenue', res_neg.data['errors'])

        # 3. Valid trip creation succeeds
        res_ok = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-EV-001',
            'vehicle': str(self.vehicle_a.id),
            'driver': str(self.driver_a.id),
            'origin_branch': str(self.branch_a_origin.id),
            'destination_branch': str(self.branch_a_dest.id),
            'customer': str(self.customer_a.id),
            'origin_name': 'Mumbai Depot',
            'origin_lat': '19.076000',
            'origin_lng': '72.877700',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.520400',
            'destination_lng': '73.856700',
            'scheduled_departure': dep.isoformat(),
            'scheduled_arrival': arr.isoformat(),
            'revenue': '18500.00',
        })
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        trip_id = res_ok.data['id']

        # 4. Duplicate trip_number returns 400 cleanly
        res_dup = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-EV-001',
            'vehicle': str(self.vehicle_a.id),
            'driver': str(self.driver_a.id),
            'origin_name': 'Mumbai Depot',
            'origin_lat': '19.076000',
            'origin_lng': '72.877700',
            'destination_name': 'Pune Hub',
            'destination_lat': '18.520400',
            'destination_lng': '73.856700',
            'scheduled_departure': (dep + timedelta(days=2)).isoformat(),
            'scheduled_arrival': (arr + timedelta(days=2)).isoformat(),
        })
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('trip_number', res_dup.data['errors'])

        # 5. Terminal trip status transition guard
        trip = Trip.objects.get(id=trip_id)
        trip.status = 'completed'
        trip.save(update_fields=['status'])
        res_reopen = self.client.patch(f'/api/v1/trips/{trip_id}/', {'status': 'scheduled'})
        self.assertEqual(res_reopen.status_code, status.HTTP_400_BAD_REQUEST)

        # 6. Cross-company admin cannot view trip_a
        self.client.force_authenticate(user=self.admin_b)
        res_other_co = self.client.get(f'/api/v1/trips/{trip_id}/')
        self.assertEqual(res_other_co.status_code, status.HTTP_404_NOT_FOUND)

    def test_document_date_range_and_invalid_query_or_uuid(self):
        self.client.force_authenticate(user=self.admin_a)

        # Inverted issue_date / expiry_date on vehicle document rejected
        res_bad_dates = self.client.post('/api/v1/vehicles/documents/', {
            'vehicle': str(self.vehicle_a.id),
            'doc_type': 'insurance',
            'document_number': 'INS-BAD-DATE',
            'issue_date': '2027-05-01',
            'expiry_date': '2026-05-01',
        })
        self.assertEqual(res_bad_dates.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('expiry_date', res_bad_dates.data['errors'])

        # Invalid days param on expiring documents returns 400 (not 500)
        res_bad_days = self.client.get('/api/v1/documents/expiring/?days=notanumber')
        self.assertEqual(res_bad_days.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid UUID on document metadata returns 400 (not 500)
        res_bad_uuid = self.client.get('/api/v1/documents/metadata/vehicle/not-a-uuid/')
        self.assertEqual(res_bad_uuid.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid UUID on ViewSet lookup returns 400 cleanly via exception handler (not 500)
        res_veh_bad_uuid = self.client.get('/api/v1/vehicles/not-a-uuid/')
        self.assertIn(res_veh_bad_uuid.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_404_NOT_FOUND])

    def test_financial_and_maintenance_cross_tenant_and_negative_checks(self):
        self.client.force_authenticate(user=self.admin_a)

        # Cross-tenant vehicle in fuel entry rejected
        res_fuel = self.client.post('/api/v1/financial/fuel/', {
            'vehicle': str(self.vehicle_b.id),
            'fuel_date': str(date.today()),
            'quantity_litres': '50.00',
            'price_per_litre': '90.00',
            'odometer': 6000,
            'fuel_station': 'Highway Pump',
        })
        self.assertEqual(res_fuel.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('vehicle', res_fuel.data['errors'])

        # Duplicate expense category code returns 400 (not 500 IntegrityError)
        res_cat = self.client.post('/api/v1/financial/categories/', {
            'name': 'Another Fuel',
            'code': 'fuel',
        })
        self.assertEqual(res_cat.status_code, status.HTTP_400_BAD_REQUEST)

        # Negative downtime/cost on maintenance update-status returns 400
        mnt = MaintenanceRecord.objects.create(
            company=self.company_a,
            record_number='MNT-EVAL-01',
            vehicle=self.vehicle_a,
            service_type='preventive',
            status='in_progress',
            service_date=date.today(),
            odometer=10000,
            workshop_name='Mumbai Service Bay',
        )
        res_mnt_bad = self.client.post(f'/api/v1/maintenance/records/{mnt.id}/update-status/', {
            'status': 'completed',
            'parts_cost': '-150.00',
        })
        self.assertEqual(res_mnt_bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('parts_cost', res_mnt_bad.data)

    def test_cross_branch_and_invalid_email_validation(self):
        self.client.force_authenticate(user=self.admin_a)

        # Invalid email on team invite returns 400
        res_bad_email = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'not-an-email',
            'role': UserRoles.DISPATCHER,
        })
        self.assertEqual(res_bad_email.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', res_bad_email.data['errors'])

        # Cross-company branch assignment returns 404 (queryset isolated by tenant)
        res_cross_branch_assign = self.client.post(f'/api/v1/accounts/branches/{self.branch_b.id}/assign_vehicle/', {
            'vehicle_id': str(self.vehicle_a.id),
        })
        self.assertEqual(res_cross_branch_assign.status_code, status.HTTP_404_NOT_FOUND)

        # Same-company branch assignment & unassignment works cleanly
        res_assign = self.client.post(f'/api/v1/accounts/branches/{self.branch_a_dest.id}/assign_vehicle/', {
            'vehicle_id': str(self.vehicle_a.id),
        })
        self.assertEqual(res_assign.status_code, status.HTTP_200_OK)
        self.vehicle_a.refresh_from_db()
        self.assertEqual(self.vehicle_a.branch_id, self.branch_a_dest.id)

    def test_integrity_error_exception_handler_hides_internal_sql(self):
        exc = IntegrityError('duplicate key value violates unique constraint "accounts_branch_company_id_code_key" DETAIL: Key (company_id, code)=(...) already exists.')
        resp = custom_exception_handler(exc, {'view': self})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(resp.data['status'], 'error')
        self.assertNotIn('accounts_branch', str(resp.data))
        self.assertNotIn('duplicate key value', str(resp.data))
