from decimal import Decimal
from datetime import date
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip
from apps.financial.models import ExpenseCategory, Expense, RevenueRecord, FuelEntry
from apps.common.permissions import UserRoles


class FinancialAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Pinnacle Freight', slug='pinnacle-freight')

        self.accountant = User.objects.create_user(
            email='finance@pinnacle.com', password='Password@123',
            role=UserRoles.ACCOUNTANT, company=self.company
        )
        CompanyMembership.objects.create(user=self.accountant, company=self.company, role=UserRoles.ACCOUNTANT)

        self.driver = DriverProfile.objects.create(
            company=self.company, first_name='Harish', last_name='Mehta',
            phone='+91 91111 22222', license_number='DL-99-FIN',
            license_expiry=date(2028, 1, 1)
        )

        self.vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-FIN-1',
            make='Tata', model_name='Prima', year=2024
        )

        self.fuel_category = ExpenseCategory.objects.create(
            company=self.company, name='Diesel Fuel', code='FUEL'
        )

    def test_expense_creation_and_approval_workflow(self):
        """Test accountant reviewing and approving submitted expense."""
        self.client.force_authenticate(user=self.accountant)

        # 1. Create expense
        create_res = self.client.post('/api/v1/financial/expenses/', {
            'expense_number': 'EXP-2026-001',
            'category': str(self.fuel_category.id),
            'vehicle': str(self.vehicle.id),
            'amount': '12500.50',
            'liters_fuel': '140.00',
            'payment_method': 'fuel_card',
            'expense_date': str(date.today()),
            'status': 'submitted'
        })
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        exp_id = create_res.data['id']
        self.assertEqual(create_res.data['status'], 'submitted')

        # 2. Approve expense
        approve_res = self.client.post(f'/api/v1/financial/expenses/{exp_id}/approve/')
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data['status'], 'success')
        self.assertEqual(approve_res.data['expense']['status'], 'approved')
        self.assertEqual(approve_res.data['expense']['approved_by_name'], self.accountant.get_full_name())

    def test_expense_rejection_with_reason(self):
        """Test rejecting an expense records the rejection reason."""
        exp = Expense.objects.create(
            company=self.company, expense_number='EXP-REJECT',
            category=self.fuel_category, amount=Decimal('5000.00'),
            expense_date=date.today(), status='submitted'
        )
        self.client.force_authenticate(user=self.accountant)
        reject_res = self.client.post(f'/api/v1/financial/expenses/{exp.id}/reject/', {
            'reason': 'Duplicate toll receipt submitted.'
        })
        self.assertEqual(reject_res.status_code, status.HTTP_200_OK)
        exp.refresh_from_db()
        self.assertEqual(exp.status, 'rejected')
        self.assertEqual(exp.rejection_reason, 'Duplicate toll receipt submitted.')

    def test_financial_analytics_endpoint_precision(self):
        """Test financial analytics returns exact revenue, expenses, net profit, and cost/km."""
        Trip.objects.create(
            company=self.company, trip_number='TRIP-REV-1',
            vehicle=self.vehicle, driver=self.driver,
            origin_name='A', origin_lat=Decimal('19.0330'), origin_lng=Decimal('73.0297'),
            destination_name='B', destination_lat=Decimal('18.5204'), destination_lng=Decimal('73.8567'),
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now(),
            revenue=Decimal('45000.00'), distance_km=Decimal('300.00'),
            status='completed'
        )
        Expense.objects.create(
            company=self.company, expense_number='EXP-ANALYTICS',
            category=self.fuel_category, amount=Decimal('20000.00'),
            expense_date=date.today(), status='approved'
        )

        self.client.force_authenticate(user=self.accountant)
        res = self.client.get('/api/v1/financial/analytics/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['total_revenue'], 45000.00)
        self.assertEqual(res.data['total_expenses'], 20000.00)
        self.assertEqual(res.data['net_profit'], 25000.00)
        # 20000 / 300 = 66.67
        self.assertAlmostEqual(res.data['cost_per_km'], 66.67, places=1)

    def test_export_expenses_csv(self):
        """Test downloading financial expenses as CSV attachment."""
        Expense.objects.create(
            company=self.company, expense_number='EXP-CSV-1',
            category=self.fuel_category, vehicle=self.vehicle,
            amount=Decimal('8500.00'), expense_date=date.today(),
            status='approved', payment_method='cash'
        )
        self.client.force_authenticate(user=self.accountant)
        res = self.client.get('/api/v1/financial/export/csv/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res['Content-Type'], 'text/csv')
        self.assertIn('EXP-CSV-1', res.content.decode('utf-8'))
        self.assertIn('8500.00', res.content.decode('utf-8'))

    def test_fuel_entry_creation_and_auto_expense(self):
        """Test refuelling log creation auto-computes cost and records corresponding expense."""
        self.client.force_authenticate(user=self.accountant)
        res = self.client.post('/api/v1/financial/fuel/', {
            'vehicle': str(self.vehicle.id),
            'driver': str(self.driver.id),
            'fuel_date': str(date.today()),
            'fuel_type': 'diesel',
            'quantity_litres': '150.00',
            'price_per_litre': '92.50',
            'odometer': 55000,
            'fuel_station': 'IOCL Highway Service, Vashi',
            'is_full_tank': True,
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(float(res.data['total_cost']), 13875.00)
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.odometer, 55000)

        # Check auto-created expense
        exp = Expense.objects.filter(company=self.company, vehicle=self.vehicle, amount=Decimal('13875.00')).first()
        self.assertIsNotNone(exp)
        self.assertEqual(exp.status, 'approved')

    def test_fuel_efficiency_and_abnormal_consumption_alert(self):
        """Test consecutive full-tank refuelling calculates km/L and flags abnormal consumption."""
        self.client.force_authenticate(user=self.accountant)

        # Initial full tank refuel at 50,000 km
        self.client.post('/api/v1/financial/fuel/', {
            'vehicle': str(self.vehicle.id),
            'fuel_date': str(date.today()),
            'quantity_litres': '100.00',
            'price_per_litre': '90.00',
            'odometer': 50000,
            'fuel_station': 'Station A',
            'is_full_tank': True,
        })

        # Second full tank at 50,200 km with 120 L (efficiency: 200 km / 120 L = 1.67 km/L -> ABNORMAL < 2.2)
        res2 = self.client.post('/api/v1/financial/fuel/', {
            'vehicle': str(self.vehicle.id),
            'fuel_date': str(date.today()),
            'quantity_litres': '120.00',
            'price_per_litre': '90.00',
            'odometer': 50200,
            'fuel_station': 'Station B',
            'is_full_tank': True,
        })
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(float(res2.data['km_per_litre']), 1.67)
        self.assertTrue(res2.data['is_unusual_consumption'])

        # Check fleet summary endpoint
        summary_res = self.client.get('/api/v1/financial/fuel/fleet_summary/')
        self.assertEqual(summary_res.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_res.data['total_litres'], 220.00)
        self.assertEqual(summary_res.data['unusual_consumption_alerts'], 1)
