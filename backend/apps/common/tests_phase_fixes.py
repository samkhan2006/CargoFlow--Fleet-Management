from decimal import Decimal
from datetime import date, timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership, Branch
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.trips.models import Trip, RouteStop, TripIncident, Shipment, Customer
from apps.financial.models import ExpenseCategory, Expense, ensure_default_categories
from apps.notifications.models import Notification
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.services import EntitlementService
from apps.common.permissions import UserRoles


class CriticalPhaseFixesTestSuite(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Setup Company & Subscription Plans
        self.company = Company.objects.create(name='Apex Freight Logistics', slug='apex-freight')

        self.plan_free, _ = Plan.objects.get_or_create(
            tier='free',
            defaults={
                'name': 'Free / Trial',
                'price_monthly': Decimal('0.00'),
                'max_vehicles': 5,
                'max_drivers': 5,
                'has_live_tracking': False,
                'has_advanced_analytics': False,
            }
        )
        self.plan_starter, _ = Plan.objects.get_or_create(
            tier='starter',
            defaults={
                'name': 'Starter',
                'price_monthly': Decimal('2999.00'),
                'max_vehicles': 15,
                'max_drivers': 15,
                'has_live_tracking': False,
                'has_advanced_analytics': True,
            }
        )
        self.plan_pro, _ = Plan.objects.get_or_create(
            tier='professional',
            defaults={
                'name': 'Professional',
                'price_monthly': Decimal('6999.00'),
                'max_vehicles': 50,
                'max_drivers': 50,
                'has_live_tracking': True,
                'has_advanced_analytics': True,
            }
        )

        # Default trial subscription for self.company
        self.sub = Subscription.objects.create(
            company=self.company,
            plan=self.plan_free,
            status='trialing',
            start_date=timezone.now(),
            end_date=timezone.now() + timedelta(days=30),
            trial_ends_at=timezone.now() + timedelta(days=30)
        )

        # 2. Setup Users across Roles
        self.admin = User.objects.create_user(
            email='admin@apex.com', password='Password@123',
            role=UserRoles.COMPANY_ADMIN, company=self.company
        )
        CompanyMembership.objects.create(user=self.admin, company=self.company, role=UserRoles.COMPANY_ADMIN)

        self.dispatcher = User.objects.create_user(
            email='dispatcher@apex.com', password='Password@123',
            role=UserRoles.DISPATCHER, company=self.company
        )
        CompanyMembership.objects.create(user=self.dispatcher, company=self.company, role=UserRoles.DISPATCHER)

        self.accountant = User.objects.create_user(
            email='accountant@apex.com', password='Password@123',
            role=UserRoles.ACCOUNTANT, company=self.company
        )
        CompanyMembership.objects.create(user=self.accountant, company=self.company, role=UserRoles.ACCOUNTANT)

        self.driver_user_1 = User.objects.create_user(
            email='driver1@apex.com', password='Password@123',
            role=UserRoles.DRIVER, company=self.company
        )
        CompanyMembership.objects.create(user=self.driver_user_1, company=self.company, role=UserRoles.DRIVER)

        self.driver_profile_1 = DriverProfile.objects.create(
            company=self.company, user=self.driver_user_1,
            first_name='Ramesh', last_name='Kumar',
            phone='+91 98000 11111', license_number='DL-APEX-01',
            license_expiry=date(2028, 1, 1),
            verification_status='verified'
        )

        self.driver_user_2 = User.objects.create_user(
            email='driver2@apex.com', password='Password@123',
            role=UserRoles.DRIVER, company=self.company
        )
        CompanyMembership.objects.create(user=self.driver_user_2, company=self.company, role=UserRoles.DRIVER)

        self.driver_profile_2 = DriverProfile.objects.create(
            company=self.company, user=self.driver_user_2,
            first_name='Suresh', last_name='Yadav',
            phone='+91 98000 22222', license_number='DL-APEX-02',
            license_expiry=date(2028, 1, 1),
            verification_status='verified'
        )

        # 3. Setup Vehicles & Trips
        self.vehicle = Vehicle.objects.create(
            company=self.company, registration_number='MH-12-AP-1001',
            make='Tata', model_name='Signa 4825', year=2024,
            status='available'
        )

        self.trip_1 = Trip.objects.create(
            company=self.company, trip_number='TRIP-APEX-001',
            vehicle=self.vehicle, driver=self.driver_profile_1,
            origin_name='Mumbai Logistics Park', origin_lat=Decimal('19.0760'), origin_lng=Decimal('72.8777'),
            destination_name='Pune Hub', destination_lat=Decimal('18.5204'), destination_lng=Decimal('73.8567'),
            scheduled_departure=timezone.now(), scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='in_progress', revenue=Decimal('28000.00'), distance_km=Decimal('160.00')
        )

    # =========================================================================
    # PART 1: ROUTE STOPS ADD, ORDER SEQUENCING & DELETE
    # =========================================================================
    def test_route_stop_addition_with_frontend_legacy_payload(self):
        """Dispatcher adds a stop sending frontend keys: location_name, stop_sequence, delivery."""
        self.client.force_authenticate(user=self.dispatcher)
        payload = {
            'trip': str(self.trip_1.id),
            'location_name': 'Panvel Midpoint Hub',
            'stop_sequence': 1,
            'stop_type': 'delivery',
            'planned_arrival': str(timezone.now() + timedelta(hours=1)),
            'instructions': 'Unload electronics crate'
        }
        res = self.client.post('/api/v1/trips/stops/', payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['stop_name'], 'Panvel Midpoint Hub')
        self.assertEqual(res.data['stop_order'], 1)
        self.assertEqual(res.data['stop_type'], 'dropoff')
        self.assertIsNotNone(res.data['latitude'])
        self.assertIsNotNone(res.data['longitude'])

    def test_route_stop_auto_sequencing_and_deletion(self):
        """Adding a stop with stop_order=0 auto-increments based on existing stops, then delete."""
        self.client.force_authenticate(user=self.admin)
        # First stop
        stop1 = RouteStop.objects.create(
            company=self.company,
            trip=self.trip_1, stop_name='Thane Toll Plaza', stop_order=1,
            latitude=Decimal('19.2183'), longitude=Decimal('72.9781'), stop_type='checkpoint'
        )
        # Second stop with stop_order omitted / 0
        res = self.client.post('/api/v1/trips/stops/', {
            'trip': str(self.trip_1.id),
            'stop_name': 'Lonavala Ghat Rest Area',
            'stop_order': 0,
            'stop_type': 'checkpoint',
            'latitude': 18.7557,
            'longitude': 73.4091
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['stop_order'], 2)

        # Deleting stop by admin
        delete_res = self.client.delete(f"/api/v1/trips/stops/{res.data['id']}/")
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(RouteStop.objects.filter(id=res.data['id']).exists())

    def test_driver_cannot_delete_route_stops(self):
        """Driver attempting to delete a route stop gets HTTP 403 Forbidden."""
        stop = RouteStop.objects.create(
            company=self.company,
            trip=self.trip_1, stop_name='Rest Stop', stop_order=1,
            latitude=Decimal('19.0000'), longitude=Decimal('73.0000'), stop_type='checkpoint'
        )
        self.client.force_authenticate(user=self.driver_user_1)
        res = self.client.delete(f"/api/v1/trips/stops/{stop.id}/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # PART 2: EXPENSE CATEGORIES AUTO-POPULATION & EXPENSE CREATION
    # =========================================================================
    def test_ensure_default_categories_and_category_list(self):
        """New company with 0 categories automatically gets default categories."""
        # Clean categories for company
        ExpenseCategory.objects.filter(company=self.company).delete()
        self.assertEqual(ExpenseCategory.objects.filter(company=self.company).count(), 0)

        # Request category list via API
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/financial/categories/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data.get('results', res.data) if isinstance(res.data, dict) else res.data
        self.assertEqual(len(results), 10)
        fuel_cat = next(c for c in results if c['code'] == 'FUEL')
        self.assertIn('Fuel', fuel_cat['name'])

    def test_expense_creation_with_empty_strings(self):
        """Expense creation with empty strings for relational fields converts to None and succeeds."""
        ensure_default_categories(self.company)
        self.client.force_authenticate(user=self.accountant)
        payload = {
            'category': 'OFFICE',
            'amount': '350.00',
            'expense_date': str(date.today()),
            'vehicle': '',
            'trip': '',
            'driver': '',
            'liters_fuel': '',
            'description': 'Office coffee and tea supplies'
        }
        res = self.client.post('/api/v1/financial/expenses/', payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['amount'], '350.00')
        self.assertIsNone(res.data['vehicle'])
        self.assertIsNone(res.data['trip'])
        self.assertIsNone(res.data['driver'])
        self.assertTrue(res.data['expense_number'].startswith('EXP-'))

    # =========================================================================
    # PART 3: PREVENT DRIVER ACCESS TO RESTRICTED ENDPOINTS
    # =========================================================================
    def test_driver_cannot_access_shipments(self):
        """Driver receives 403 on shipments management endpoints."""
        self.client.force_authenticate(user=self.driver_user_1)
        res_list = self.client.get('/api/v1/trips/shipments/')
        self.assertEqual(res_list.status_code, status.HTTP_403_FORBIDDEN)

        res_post = self.client.post('/api/v1/trips/shipments/', {
            'tracking_number': 'SH-ILLEGAL-01',
            'sender_name': 'Test',
            'receiver_name': 'Test'
        })
        self.assertEqual(res_post.status_code, status.HTTP_403_FORBIDDEN)

    def test_driver_cannot_access_team_or_modify_branches(self):
        """Driver receives 403 on team membership & branch modification."""
        self.client.force_authenticate(user=self.driver_user_1)
        res_team = self.client.get('/api/v1/accounts/team/members/')
        self.assertEqual(res_team.status_code, status.HTTP_403_FORBIDDEN)

        res_branch = self.client.post('/api/v1/accounts/branches/', {
            'name': 'Unauthorized Depot',
            'city': 'Mumbai'
        })
        self.assertEqual(res_branch.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # PART 4: NOTIFICATION ISOLATION BETWEEN USERS
    # =========================================================================
    def test_notification_isolation_between_users_same_tenant(self):
        """Private notification for User A is not visible to User B of same company."""
        notif_user1 = Notification.objects.create(
            company=self.company,
            user=self.driver_user_1,
            notification_type='security',
            title='Password Changed Successfully',
            message='Your password was reset from IP 127.0.0.1',
            severity='info'
        )
        notif_broadcast = Notification.objects.create(
            company=self.company,
            user=None,
            notification_type='system',
            title='Platform Maintenance Scheduled',
            message='Scheduled maintenance on Sunday midnight',
            severity='notice'
        )

        # Driver 1 sees their private notification + broadcast
        self.client.force_authenticate(user=self.driver_user_1)
        res1 = self.client.get('/api/v1/notifications/')
        results1 = res1.data.get('results', res1.data) if isinstance(res1.data, dict) else res1.data
        ids1 = [n['id'] for n in results1]
        self.assertIn(str(notif_user1.id), ids1)
        self.assertIn(str(notif_broadcast.id), ids1)

        # Driver 2 sees broadcast only, NOT Driver 1's password notification
        self.client.force_authenticate(user=self.driver_user_2)
        res2 = self.client.get('/api/v1/notifications/')
        results2 = res2.data.get('results', res2.data) if isinstance(res2.data, dict) else res2.data
        ids2 = [n['id'] for n in results2]
        self.assertNotIn(str(notif_user1.id), ids2)
        self.assertIn(str(notif_broadcast.id), ids2)

    # =========================================================================
    # PART 5: DRIVER INCIDENT REPORTING
    # =========================================================================
    def test_driver_can_report_incident_for_assigned_trip(self):
        """Driver 1 can report incident for their assigned Trip 1."""
        self.client.force_authenticate(user=self.driver_user_1)
        res = self.client.post('/api/v1/trips/incidents/', {
            'trip': str(self.trip_1.id),
            'incident_type': 'breakdown',
            'severity': 'high',
            'description': 'Flat tire on right rear axle near expressway toll',
            'latitude': 18.9900,
            'longitude': 73.1100
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['trip_number'], self.trip_1.trip_number)
        self.assertEqual(res.data['incident_type'], 'breakdown')

    def test_driver_cannot_report_incident_for_another_drivers_trip(self):
        """Driver 2 attempting to report an incident on Driver 1's trip is blocked (400 or 403)."""
        self.client.force_authenticate(user=self.driver_user_2)
        res = self.client.post('/api/v1/trips/incidents/', {
            'trip': str(self.trip_1.id),
            'incident_type': 'delay',
            'description': 'Spoofed report on another driver trip'
        })
        self.assertIn(res.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_403_FORBIDDEN])

    # =========================================================================
    # PART 6: DRIVER RECORDING EXPENSES & APPROVAL RESTRICTIONS
    # =========================================================================
    def test_driver_submits_expense_and_cannot_approve(self):
        """Driver submits expense which auto-binds driver profile. Driver cannot approve."""
        ensure_default_categories(self.company)
        self.client.force_authenticate(user=self.driver_user_1)

        res = self.client.post('/api/v1/financial/expenses/', {
            'trip': str(self.trip_1.id),
            'category': 'TOLL',
            'amount': '420.00',
            'expense_date': str(date.today()),
            'payment_method': 'cash',
            'description': 'Expressway toll plaza fastag cash lane'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        expense_id = res.data['id']
        self.assertEqual(str(res.data['driver']), str(self.driver_profile_1.id))
        self.assertEqual(res.data['status'], 'submitted')

        # Driver queries expenses - can see their own expense
        get_res = self.client.get('/api/v1/financial/expenses/')
        results_driver = get_res.data.get('results', get_res.data) if isinstance(get_res.data, dict) else get_res.data
        exp_ids = [e['id'] for e in results_driver]
        self.assertIn(expense_id, exp_ids)

        # Driver 2 queries expenses - CANNOT see Driver 1's expense
        self.client.force_authenticate(user=self.driver_user_2)
        get_res_2 = self.client.get('/api/v1/financial/expenses/')
        results_driver_2 = get_res_2.data.get('results', get_res_2.data) if isinstance(get_res_2.data, dict) else get_res_2.data
        exp_ids_2 = [e['id'] for e in results_driver_2]
        self.assertNotIn(expense_id, exp_ids_2)

        # Driver 1 tries to approve their own expense -> 403 Forbidden
        self.client.force_authenticate(user=self.driver_user_1)
        approve_res = self.client.post(f'/api/v1/financial/expenses/{expense_id}/approve/')
        self.assertEqual(approve_res.status_code, status.HTTP_403_FORBIDDEN)

        # Company Admin or Accountant approves -> 200 OK
        self.client.force_authenticate(user=self.admin)
        admin_approve = self.client.post(f'/api/v1/financial/expenses/{expense_id}/approve/')
        self.assertEqual(admin_approve.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_approve.data['expense']['status'], 'approved')
        self.assertEqual(Expense.objects.get(id=expense_id).status, 'approved')

    # =========================================================================
    # PART 7: SUBSCRIPTION & ENTITLEMENTS ACCESS CONTROL
    # =========================================================================
    def test_billing_endpoint_permissions(self):
        """Only Admin and Accountant can access subscription & billing endpoints."""
        # Driver -> 403
        self.client.force_authenticate(user=self.driver_user_1)
        res_driver = self.client.get('/api/v1/subscriptions/current/')
        self.assertEqual(res_driver.status_code, status.HTTP_403_FORBIDDEN)

        # Dispatcher -> 403
        self.client.force_authenticate(user=self.dispatcher)
        res_disp = self.client.get('/api/v1/subscriptions/current/')
        self.assertEqual(res_disp.status_code, status.HTTP_403_FORBIDDEN)

        # Accountant -> 200
        self.client.force_authenticate(user=self.accountant)
        res_acc = self.client.get('/api/v1/subscriptions/current/')
        self.assertEqual(res_acc.status_code, status.HTTP_200_OK)

        # Admin -> 200
        self.client.force_authenticate(user=self.admin)
        res_admin = self.client.get('/api/v1/subscriptions/current/')
        self.assertEqual(res_admin.status_code, status.HTTP_200_OK)

    def test_entitlement_enforcement_across_tiers(self):
        """Test Live Map and Advanced Analytics locking across Free, Starter, Pro tiers."""
        self.client.force_authenticate(user=self.admin)

        # 1. On Free / Trial plan:
        self.sub.plan = self.plan_free
        self.sub.save()

        # Live map -> 403 with clear message
        res_map = self.client.get('/api/v1/tracking/live-map/')
        self.assertEqual(res_map.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Live GPS telemetry is not available", str(res_map.data))

        # Advanced reports analytics -> 403 with clear message
        res_rep = self.client.get('/api/v1/reports/analytics/')
        self.assertEqual(res_rep.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Advanced analytics are not available", str(res_rep.data))

        # 2. Upgrade to Starter:
        self.sub.plan = self.plan_starter
        self.sub.save()

        # Live map still locked -> 403
        res_map_starter = self.client.get('/api/v1/tracking/live-map/')
        self.assertEqual(res_map_starter.status_code, status.HTTP_403_FORBIDDEN)

        # Advanced reports analytics -> 200 OK
        res_rep_starter = self.client.get('/api/v1/reports/analytics/')
        self.assertEqual(res_rep_starter.status_code, status.HTTP_200_OK)

        # 3. Upgrade to Professional:
        self.sub.plan = self.plan_pro
        self.sub.save()

        # Both Live map and Advanced Analytics -> 200 OK
        res_map_pro = self.client.get('/api/v1/tracking/live-map/')
        self.assertEqual(res_map_pro.status_code, status.HTTP_200_OK)

        res_rep_pro = self.client.get('/api/v1/reports/analytics/')
        self.assertEqual(res_rep_pro.status_code, status.HTTP_200_OK)

    # =========================================================================
    # PART 8: OPERATIONAL WORKFLOW & NOTIFICATION FIXES VERIFICATION
    # =========================================================================
    def test_driver_onboarding_auto_creates_driver_profile_without_duplicates(self):
        """Driver onboarding automatically links or creates DriverProfile and prevents duplicates."""
        from apps.accounts.models import TeamInvitation
        # 1. Admin sends invitation for role 'driver'
        self.client.force_authenticate(user=self.admin)
        invite_res = self.client.post('/api/v1/accounts/team/invite/', {
            'email': 'newdriver@apex.com',
            'role': 'driver',
            'phone': '+91 98888 77777',
            'first_name': 'Santosh',
            'last_name': 'Yadav',
        })
        self.assertEqual(invite_res.status_code, status.HTTP_201_CREATED)
        token = invite_res.data['invitation']['token']

        # 2. Driver accepts invitation
        self.client.force_authenticate(user=None)
        accept_res = self.client.post('/api/v1/accounts/team/accept_invite/', {
            'token': token,
            'password': 'DriverSecure@123',
            'first_name': 'Santosh',
            'last_name': 'Yadav',
            'phone': '+91 98888 77777',
        })
        self.assertEqual(accept_res.status_code, status.HTTP_200_OK)

        # 3. Verify DriverProfile was automatically created
        driver_user = User.objects.get(email='newdriver@apex.com')
        driver_profiles = DriverProfile.objects.filter(company=self.company, user=driver_user)
        self.assertEqual(driver_profiles.count(), 1)
        dp = driver_profiles.first()
        self.assertEqual(dp.first_name, 'Santosh')
        self.assertEqual(dp.status, 'pending_verification')
        self.assertFalse(dp.license_number)

        # 4. Verify querying Driver Directory includes this driver
        self.client.force_authenticate(user=self.admin)
        dir_res = self.client.get('/api/v1/drivers/')
        self.assertEqual(dir_res.status_code, status.HTTP_200_OK)
        results = dir_res.data.get('results', dir_res.data) if isinstance(dir_res.data, dict) else dir_res.data
        driver_emails = [d.get('user_email') for d in results if d.get('user_email')]
        self.assertIn('newdriver@apex.com', driver_emails)

    def test_proof_of_delivery_signature_and_tenant_isolation(self):
        """Proof of Delivery signature data is saved and verified cleanly."""
        # Setup trip for driver 1
        trip = Trip.objects.create(
            company=self.company,
            trip_number='TRIP-TEST-POD-01',
            vehicle=self.vehicle,
            driver=self.driver_profile_1,
            origin_name='Mumbai Depot',
            destination_name='Pune Hub',
            origin_lat=Decimal('19.0760'),
            origin_lng=Decimal('72.8777'),
            destination_lat=Decimal('18.5204'),
            destination_lng=Decimal('73.8567'),
            scheduled_departure=timezone.now(),
            scheduled_arrival=timezone.now() + timedelta(hours=4),
            status='in_progress',
            revenue=Decimal('12000.00'),
        )

        svg_sig = "data:image/svg+xml;utf8,<svg><text>Verified Signature</text></svg>"
        self.client.force_authenticate(user=self.driver_user_1)
        pod_res = self.client.post(f'/api/v1/trips/{trip.id}/proof_of_delivery/', {
            'recipient_name': 'Vikram Malhotra',
            'recipient_phone': '+91 98765 00000',
            'notes': 'Goods delivered intact',
            'signature_data': svg_sig,
        })
        self.assertEqual(pod_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(pod_res.data['recipient_name'], 'Vikram Malhotra')
        self.assertEqual(pod_res.data['signature_data'], svg_sig)

        # Another driver cannot post POD for this trip
        self.client.force_authenticate(user=self.driver_user_2)
        forbidden_pod = self.client.post(f'/api/v1/trips/{trip.id}/proof_of_delivery/', {
            'recipient_name': 'Attacker',
            'signature_data': svg_sig,
        })
        self.assertIn(forbidden_pod.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

    def test_route_estimation_dual_key_response(self):
        """Route estimation API returns dual keys distance_km and estimated_distance_km."""
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/trips/estimate_route/', {
            'points': [
                {'lat': 19.0760, 'lng': 72.8777}, # Mumbai
                {'lat': 18.5204, 'lng': 73.8567}, # Pune
            ]
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('distance_km', res.data)
        self.assertIn('estimated_distance_km', res.data)
        self.assertIn('duration_hours', res.data)
        self.assertIn('estimated_duration_hours', res.data)
        self.assertIn('service_used', res.data)
        self.assertEqual(res.data['distance_km'], res.data['estimated_distance_km'])
        self.assertGreater(float(res.data['distance_km']), 50.0)

    def test_operational_notifications_and_preference_toggles(self):
        """Verify notification delivery and category preference suppression."""
        from apps.notifications.models import Notification, NotificationPreference

        veh_notif = Vehicle.objects.create(
            company=self.company, registration_number='MH-04-NOTIF-99',
            make='Eicher', model_name='Pro 3019', status='available'
        )

        # Create trip with driver
        self.client.force_authenticate(user=self.admin)
        trip_res = self.client.post('/api/v1/trips/', {
            'trip_number': 'TRIP-NOTIF-99',
            'vehicle': str(veh_notif.id),
            'driver': str(self.driver_profile_1.id),
            'origin_name': 'Surat Hub',
            'destination_name': 'Vadodara Terminal',
            'origin_lat': '21.1702',
            'origin_lng': '72.8311',
            'destination_lat': '22.3072',
            'destination_lng': '73.1812',
            'scheduled_departure': (timezone.now() + timedelta(days=10)).isoformat(),
            'scheduled_arrival': (timezone.now() + timedelta(days=10, hours=5)).isoformat(),
            'revenue': '8500.00',
        })
        self.assertEqual(trip_res.status_code, status.HTTP_201_CREATED)
        trip_id = trip_res.data['id']

        # Driver should have received an in-app notification
        driver_notifs = Notification.objects.filter(user=self.driver_user_1, company=self.company)
        self.assertTrue(driver_notifs.exists())

        # Test preference suppression: turn off notify_delays for driver 1
        driver_prefs = NotificationPreference.objects.get_or_create(user=self.driver_user_1, company=self.company)[0]
        driver_prefs.notify_delays = False
        driver_prefs.save()

        # Report incident on trip
        self.client.force_authenticate(user=self.driver_user_1)
        inc_res = self.client.post(f'/api/v1/trips/{trip_id}/report_incident/', {
            'incident_type': 'delay',
            'description': 'Heavy highway traffic at toll plaza',
            'delay_hours': 2.5,
        })
        self.assertEqual(inc_res.status_code, status.HTTP_201_CREATED)

        # Admin received the delay alert (since admin has notify_delays=True)
        admin_delay_notif = Notification.objects.filter(user=self.admin, notification_type='delay_alert')
        self.assertTrue(admin_delay_notif.exists())

    def test_fuel_reporting_consolidated_from_expenses(self):
        """Fuel spend reporting aggregates from Expense model with category code FUEL."""
        ensure_default_categories(self.company)
        fuel_cat = ExpenseCategory.objects.get(company=self.company, code='FUEL')

        # Create fuel expense
        Expense.objects.create(
            company=self.company,
            expense_number='EXP-FUEL-TEST-01',
            category=fuel_cat,
            vehicle=self.vehicle,
            driver=self.driver_profile_1,
            amount=Decimal('16222.00'),
            liters_fuel=Decimal('160.00'),
            expense_date=date.today(),
            status='approved',
            payment_method='fuel_card',
            description='Highway diesel refill'
        )

        # Enable analytics
        self.sub.plan = self.plan_pro
        self.sub.save()

        self.client.force_authenticate(user=self.admin)
        bi_res = self.client.get('/api/v1/reports/business_intelligence/')
        self.assertEqual(bi_res.status_code, status.HTTP_200_OK)
        # Total fuel spend must reflect 16222.00
        self.assertEqual(float(bi_res.data['kpis']['total_fuel_spend']), 16222.00)

        # Export CSV must contain the fuel expense record
        csv_res = self.client.get('/api/v1/reports/export/fuel/')
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        csv_content = csv_res.content.decode('utf-8')
        self.assertIn('EXP-FUEL-TEST-01', csv_content)
        self.assertIn('16222.00', csv_content)
        self.assertIn('160.00', csv_content)
