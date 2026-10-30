from datetime import timedelta, date
from decimal import Decimal
import uuid
from django.core.management.base import BaseCommand
from django.utils import timezone

import os
from django.conf import settings
from apps.accounts.models import Company, User, CompanyMembership
from apps.subscriptions.models import Plan, Subscription, Invoice
from apps.vehicles.models import Vehicle, VehicleDocument
from apps.drivers.models import DriverProfile, DriverDocument
from apps.trips.models import Trip, RouteStop, TripIncident
from apps.tracking.models import TrackingSession, LocationLog
from apps.financial.models import ExpenseCategory, Expense, RevenueRecord
from apps.maintenance.models import MaintenanceSchedule, MaintenanceRecord
from apps.documents.models import CompanyDocument
from apps.notifications.models import Notification
from apps.common.permissions import UserRoles


class Command(BaseCommand):
    help = 'Seeds production-ready demo data for all roles, multi-tenant isolation, and realistic fleet tracking.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help='Force execute seed data in production environment',
        )

    def handle(self, *args, **kwargs):
        if not settings.DEBUG and os.getenv('DJANGO_ENV', 'development').lower() == 'production' and not kwargs.get('force'):
            self.stdout.write(self.style.ERROR("Safety guard: seed_demo_data is restricted in production. Pass --force to override."))
            return

        self.stdout.write(self.style.NOTICE("Seeding Fleetora / CargoFlow demo data..."))

        # 1. Plans
        plans_data = [
            {
                'tier': 'free',
                'name': 'Free / Trial',
                'description': 'Ideal for individual operators or testing fleet automation.',
                'price_monthly': Decimal('0.00'),
                'price_annually': Decimal('0.00'),
                'max_vehicles': 5,
                'max_drivers': 5,
                'max_users': 3,
                'has_live_tracking': False,
                'has_maintenance_module': True,
                'has_advanced_analytics': False,
            },
            {
                'tier': 'starter',
                'name': 'Starter',
                'description': 'Full trip management, document alerts, and basic expense tracking.',
                'price_monthly': Decimal('2999.00'),
                'price_annually': Decimal('29990.00'),
                'max_vehicles': 15,
                'max_drivers': 15,
                'max_users': 10,
                'has_live_tracking': False,
                'has_maintenance_module': True,
                'has_advanced_analytics': True,
            },
            {
                'tier': 'pro',
                'name': 'Professional',
                'description': 'Live GPS truck tracking, maintenance downtime, and advanced financial profitability.',
                'price_monthly': Decimal('6999.00'),
                'price_annually': Decimal('69990.00'),
                'max_vehicles': 50,
                'max_drivers': 50,
                'max_users': 25,
                'has_live_tracking': True,
                'has_maintenance_module': True,
                'has_advanced_analytics': True,
            },
            {
                'tier': 'enterprise',
                'name': 'Enterprise',
                'description': 'Unlimited fleet, custom API webhooks, SLA, and multi-hub dispatching.',
                'price_monthly': Decimal('14999.00'),
                'price_annually': Decimal('149990.00'),
                'max_vehicles': 500,
                'max_drivers': 500,
                'max_users': 100,
                'has_live_tracking': True,
                'has_maintenance_module': True,
                'has_advanced_analytics': True,
                'has_api_access': True,
            },
        ]

        plans = {}
        for pdata in plans_data:
            plan, _ = Plan.objects.update_or_create(tier=pdata['tier'], defaults=pdata)
            plans[plan.tier] = plan

        # 2. Superadmin
        superadmin, _ = User.objects.update_or_create(
            email='superadmin@fleetora.app',
            defaults={
                'first_name': 'DevOps',
                'last_name': 'Superadmin',
                'phone': '+91 99999 00001',
                'role': UserRoles.SUPERADMIN,
                'is_staff': True,
                'is_superuser': True,
                'is_email_verified': True,
            }
        )
        superadmin.set_password('Fleetora@2026')
        superadmin.save()

        # 3. Tenants (Companies)
        apex_company, _ = Company.objects.update_or_create(
            slug='apex-freight-logistics',
            defaults={
                'name': 'Apex Freight Logistics Pvt Ltd',
                'email': 'contact@apexlogistics.in',
                'phone': '+91 22 4589 1200',
                'address': 'Plot 42, Nhava Sheva Freight Corridor, Sector 18',
                'city': 'Navi Mumbai',
                'country': 'India',
                'tax_id': '27AABCA1234F1Z8',
                'is_active': True,
            }
        )

        bluedart_company, _ = Company.objects.update_or_create(
            slug='bluedart-express-transport',
            defaults={
                'name': 'BlueDart Express Line',
                'email': 'ops@bluedartline.in',
                'phone': '+91 80 2344 9876',
                'address': 'Peenya Industrial Area, Stage 2',
                'city': 'Bengaluru',
                'country': 'India',
                'tax_id': '29AACB9876E1Z5',
                'is_active': True,
            }
        )

        # 4. Subscriptions for Companies
        now = timezone.now()
        sub_apex, _ = Subscription.objects.update_or_create(
            company=apex_company,
            defaults={
                'plan': plans['pro'],
                'status': 'active',
                'billing_cycle': 'monthly',
                'start_date': now - timedelta(days=15),
                'end_date': now + timedelta(days=15),
                'gateway': 'sandbox',
                'gateway_subscription_id': 'sub_apex_pro_2026'
            }
        )

        Invoice.objects.get_or_create(
            invoice_number='INV-2026-001',
            defaults={
                'company': apex_company,
                'subscription': sub_apex,
                'amount': plans['pro'].price_monthly,
                'currency': 'INR',
                'status': 'paid',
                'payment_gateway': 'sandbox',
                'transaction_id': 'txn_apex_initial_01',
                'paid_at': now - timedelta(days=15)
            }
        )

        Subscription.objects.update_or_create(
            company=bluedart_company,
            defaults={
                'plan': plans['starter'],
                'status': 'active',
                'billing_cycle': 'monthly',
                'start_date': now - timedelta(days=5),
                'end_date': now + timedelta(days=25),
                'gateway': 'sandbox',
            }
        )

        # 5. Role-Specific Users for Apex Freight Logistics
        roles_data = [
            ('admin@apexlogistics.in', 'Vikram', 'Singhania', '+91 98200 11223', UserRoles.COMPANY_ADMIN),
            ('dispatcher@apexlogistics.in', 'Rajesh', 'Sharma', '+91 98200 44556', UserRoles.DISPATCHER),
            ('driver@apexlogistics.in', 'Gurpreet', 'Singh', '+91 98200 77889', UserRoles.DRIVER),
            ('finance@apexlogistics.in', 'Ananya', 'Deshmukh', '+91 98200 99001', UserRoles.ACCOUNTANT),
            ('maintenance@apexlogistics.in', 'Mohan', 'Kadam', '+91 98200 33445', UserRoles.MAINTENANCE),
            ('auditor@apexlogistics.in', 'Rohan', 'Mehta', '+91 98200 66778', UserRoles.VIEWER),
        ]

        apex_users = {}
        for email, fn, ln, phone, role in roles_data:
            user, _ = User.objects.update_or_create(
                email=email,
                defaults={
                    'first_name': fn,
                    'last_name': ln,
                    'phone': phone,
                    'role': role,
                    'company': apex_company,
                    'is_email_verified': True,
                    'is_active': True,
                }
            )
            user.set_password('Fleetora@2026')
            user.save()
            apex_users[role] = user

            CompanyMembership.objects.update_or_create(
                user=user,
                company=apex_company,
                defaults={'role': role, 'is_active': True}
            )

        # 6. Drivers Profiles
        driver_profiles_data = [
            ('Gurpreet', 'Singh', '+91 98200 77889', '+91 98200 00111', 'MH04-20180045210', 'heavy_transport', date(2027, 8, 15), 'on_trip', 12, Decimal('4.92'), 184, apex_users[UserRoles.DRIVER]),
            ('Manoj', 'Kumar', '+91 98300 11224', '+91 98300 00222', 'DL01-20190089123', 'heavy_transport', date(2026, 12, 10), 'available', 8, Decimal('4.85'), 96, None),
            ('Sukhwinder', 'Sandhu', '+91 98400 22335', '+91 98400 00333', 'PB10-20160012890', 'heavy_transport', date(2028, 4, 20), 'available', 15, Decimal('4.98'), 310, None),
            ('Deepak', 'Patil', '+91 98500 33446', '+91 98500 00444', 'MH12-20200056789', 'commercial', date(2026, 11, 28), 'available', 5, Decimal('4.70'), 48, None),
            ('Balwinder', 'Dhillon', '+91 98600 44557', '+91 98600 00555', 'HR02-20170098456', 'hazardous', date(2027, 10, 5), 'on_trip', 11, Decimal('4.90'), 155, None),
        ]

        drivers = []
        for fn, ln, ph, em_ph, lic, cat, exp_d, st, exp_yr, rtg, trips_done, u_link in driver_profiles_data:
            drv, _ = DriverProfile.objects.update_or_create(
                company=apex_company,
                license_number=lic,
                defaults={
                    'user': u_link,
                    'first_name': fn,
                    'last_name': ln,
                    'phone': ph,
                    'emergency_contact': em_ph,
                    'license_category': cat,
                    'license_expiry': exp_d,
                    'status': st,
                    'experience_years': exp_yr,
                    'rating': rtg,
                    'total_trips_completed': trips_done,
                    'is_active': True,
                }
            )
            drivers.append(drv)

            DriverDocument.objects.get_or_create(
                company=apex_company,
                driver=drv,
                doc_type='license',
                defaults={
                    'document_number': lic,
                    'expiry_date': exp_d,
                    'is_verified': True
                }
            )

        # 7. Vehicles
        vehicles_data = [
            ('MH-04-AZ-9124', 'Tata Motors', 'Prima 5530.S Trailer', 2024, 'trailer', 'diesel', Decimal('40.00'), 54200, 'on_trip', drivers[0], Decimal('19.076090'), Decimal('72.877426')),
            ('MH-04-CL-4819', 'BharatBenz', '2823R Heavy Truck', 2023, 'heavy_truck', 'diesel', Decimal('28.00'), 88400, 'available', drivers[1], Decimal('19.033049'), Decimal('73.029663')),
            ('DL-01-AX-3412', 'Ashok Leyland', 'Captain 2518 Tipper', 2023, 'tipper', 'diesel', Decimal('25.00'), 62100, 'available', drivers[2], Decimal('28.704060'), Decimal('77.102493')),
            ('KA-01-MK-8877', 'Volvo Trucks', 'FH16 750 Container', 2024, 'container', 'diesel', Decimal('45.00'), 34900, 'on_trip', drivers[4], Decimal('12.971599'), Decimal('77.594566')),
            ('MH-12-PQ-5521', 'Tata Motors', 'Signa 4825.TK Multi-Axle', 2022, 'heavy_truck', 'diesel', Decimal('35.00'), 142000, 'in_maintenance', drivers[3], Decimal('18.520430'), Decimal('73.856743')),
            ('GJ-06-TR-9002', 'Scania', 'R500 V8 Tanker', 2024, 'tanker', 'diesel', Decimal('32.00'), 41200, 'available', None, Decimal('22.307159'), Decimal('73.181221')),
        ]

        vehicles = []
        for reg, mk, mdl, yr, v_typ, fuel, cap, odo, st, pref_drv, lat, lng in vehicles_data:
            veh, _ = Vehicle.objects.update_or_create(
                company=apex_company,
                registration_number=reg,
                defaults={
                    'make': mk,
                    'model_name': mdl,
                    'year': yr,
                    'vehicle_type': v_typ,
                    'fuel_type': fuel,
                    'capacity_tonnes': cap,
                    'odometer': odo,
                    'status': st,
                    'preferred_driver': pref_drv,
                    'has_gps': True,
                    'last_latitude': lat,
                    'last_longitude': lng,
                    'last_location_time': now - timedelta(minutes=5),
                    'is_active': True,
                }
            )
            vehicles.append(veh)

            # Compliance documents for vehicle
            VehicleDocument.objects.get_or_create(
                company=apex_company,
                vehicle=veh,
                doc_type='registration_rc',
                defaults={
                    'document_number': f"RC-{reg.replace('-', '')}",
                    'issue_date': date(yr, 1, 15),
                    'expiry_date': date(yr + 15, 1, 15),
                    'is_verified': True
                }
            )
            VehicleDocument.objects.get_or_create(
                company=apex_company,
                vehicle=veh,
                doc_type='insurance',
                defaults={
                    'document_number': f"POL-ICICI-{reg.replace('-', '')[:8]}",
                    'issue_date': date(2025, 11, 1),
                    'expiry_date': date(2026, 11, 20),  # Expiring soon!
                    'is_verified': True,
                    'notes': 'Comprehensive Commercial Vehicle Policy with Zero Depreciation'
                }
            )
            VehicleDocument.objects.get_or_create(
                company=apex_company,
                vehicle=veh,
                doc_type='fitness',
                defaults={
                    'document_number': f"FIT-RTO-{reg.replace('-', '')[:8]}",
                    'issue_date': date(2025, 5, 10),
                    'expiry_date': date(2026, 12, 10),
                    'is_verified': True
                }
            )

        # 8. Trips
        # Trip 1: Mumbai to Delhi (In Progress with live location tracking points)
        trip_active, _ = Trip.objects.update_or_create(
            company=apex_company,
            trip_number='TRIP-2026-00101',
            defaults={
                'vehicle': vehicles[0],
                'driver': drivers[0],
                'status': 'in_progress',
                'origin_name': 'Jawaharlal Nehru Port (JNPT), Navi Mumbai',
                'origin_lat': Decimal('18.949900'),
                'origin_lng': Decimal('72.951500'),
                'destination_name': 'Inland Container Depot (ICD) Tughlakabad, New Delhi',
                'destination_lat': Decimal('28.514400'),
                'destination_lng': Decimal('77.294600'),
                'scheduled_departure': now - timedelta(hours=14),
                'scheduled_arrival': now + timedelta(hours=18),
                'actual_departure': now - timedelta(hours=13, minutes=45),
                'cargo_description': 'Consumer Electronics & Solar Inverters (32 MT)',
                'cargo_weight_tonnes': Decimal('32.00'),
                'customer_name': 'Reliance Retail Supply Chain Ltd',
                'customer_reference': 'PO-RIL-884210',
                'start_odometer': 53800,
                'distance_km': Decimal('1420.00'),
                'estimated_duration_hours': Decimal('32.00'),
                'revenue': Decimal('125000.00'),
                'notes': 'High priority express shipment. Sealed container lock.'
            }
        )

        RouteStop.objects.get_or_create(
            trip=trip_active,
            stop_order=1,
            defaults={
                'company': apex_company,
                'stop_name': 'Surat Bypass Toll Plaza, Gujarat',
                'latitude': Decimal('21.170240'),
                'longitude': Decimal('72.831061'),
                'stop_type': 'checkpoint',
                'is_completed': True,
                'actual_arrival': now - timedelta(hours=8)
            }
        )
        RouteStop.objects.get_or_create(
            trip=trip_active,
            stop_order=2,
            defaults={
                'company': apex_company,
                'stop_name': 'Vadodara Golden Chokdi Logistics Hub',
                'latitude': Decimal('22.307159'),
                'longitude': Decimal('73.181221'),
                'stop_type': 'checkpoint',
                'is_completed': True,
                'actual_arrival': now - timedelta(hours=4)
            }
        )
        RouteStop.objects.get_or_create(
            trip=trip_active,
            stop_order=3,
            defaults={
                'company': apex_company,
                'stop_name': 'Udaipur Freight Hub & Driver Rest Area, Rajasthan',
                'latitude': Decimal('24.585445'),
                'longitude': Decimal('73.712479'),
                'stop_type': 'rest',
                'is_completed': False,
            }
        )

        # Tracking session & breadcrumbs for Trip 1 (currently passing near Godhra / Rajasthan border)
        session_1, _ = TrackingSession.objects.update_or_create(
            trip=trip_active,
            defaults={
                'company': apex_company,
                'driver': drivers[0],
                'vehicle': vehicles[0],
                'is_active': True,
                'source': 'driver_mobile'
            }
        )

        # Generate realistic breadcrumb trail from JNPT towards Delhi along NH48
        trail_points = [
            (Decimal('18.949900'), Decimal('72.951500'), 0, now - timedelta(hours=13, minutes=45)),
            (Decimal('19.218330'), Decimal('72.978090'), 55, now - timedelta(hours=12)),
            (Decimal('19.876200'), Decimal('72.902300'), 65, now - timedelta(hours=10)),
            (Decimal('21.170240'), Decimal('72.831061'), 70, now - timedelta(hours=8)),
            (Decimal('21.705100'), Decimal('72.995900'), 62, now - timedelta(hours=6)),
            (Decimal('22.307159'), Decimal('73.181221'), 58, now - timedelta(hours=4)),
            (Decimal('23.215600'), Decimal('73.442100'), 68, now - timedelta(hours=2)),
            (Decimal('23.834100'), Decimal('73.712300'), 64, now - timedelta(minutes=4)),  # Current live pos!
        ]

        for lat, lng, spd, t_stamp in trail_points:
            LocationLog.objects.get_or_create(
                session=session_1,
                timestamp=t_stamp,
                defaults={
                    'company': apex_company,
                    'vehicle': vehicles[0],
                    'driver': drivers[0],
                    'trip': trip_active,
                    'latitude': lat,
                    'longitude': lng,
                    'speed_kmh': Decimal(str(spd)),
                    'heading_degrees': Decimal('25.50'),
                    'accuracy_meters': Decimal('5.00'),
                    'battery_level': 84,
                    'source': 'driver_mobile',
                    'is_simulated': False
                }
            )

        # Update vehicle 0 current position to the latest breadcrumb
        vehicles[0].last_latitude = trail_points[-1][0]
        vehicles[0].last_longitude = trail_points[-1][1]
        vehicles[0].last_location_time = trail_points[-1][3]
        vehicles[0].save(update_fields=['last_latitude', 'last_longitude', 'last_location_time'])

        # Trip 2: Bengaluru to Chennai (Assigned / Scheduled)
        Trip.objects.update_or_create(
            company=apex_company,
            trip_number='TRIP-2026-00102',
            defaults={
                'vehicle': vehicles[1],
                'driver': drivers[1],
                'status': 'assigned',
                'origin_name': 'Electronic City Phase 1, Bengaluru',
                'origin_lat': Decimal('12.839900'),
                'origin_lng': Decimal('77.677000'),
                'destination_name': 'Chennai Port Trust Terminal 2, Chennai',
                'destination_lat': Decimal('13.082700'),
                'destination_lng': Decimal('80.270700'),
                'scheduled_departure': now + timedelta(hours=4),
                'scheduled_arrival': now + timedelta(hours=14),
                'cargo_description': 'Automotive Gearboxes & Machined Components',
                'cargo_weight_tonnes': Decimal('18.50'),
                'customer_name': 'Bosch India Automotive Ltd',
                'customer_reference': 'BOSCH-BLR-CHN-449',
                'start_odometer': 88400,
                'distance_km': Decimal('350.00'),
                'estimated_duration_hours': Decimal('8.00'),
                'revenue': Decimal('48000.00'),
            }
        )

        # Trip 3: Completed Trip Pune to Ahmedabad
        trip_done, _ = Trip.objects.update_or_create(
            company=apex_company,
            trip_number='TRIP-2026-00098',
            defaults={
                'vehicle': vehicles[2],
                'driver': drivers[2],
                'status': 'completed',
                'origin_name': 'Chakan Industrial Hub, Pune',
                'origin_lat': Decimal('18.760600'),
                'origin_lng': Decimal('73.856700'),
                'destination_name': 'Sanand GIDC Automotive Corridor, Ahmedabad',
                'destination_lat': Decimal('22.986800'),
                'destination_lng': Decimal('72.381200'),
                'scheduled_departure': now - timedelta(days=3),
                'scheduled_arrival': now - timedelta(days=2),
                'actual_departure': now - timedelta(days=3),
                'actual_arrival': now - timedelta(days=2, hours=2),
                'cargo_description': 'Steel Coils and Sheet Metal Fabrications',
                'cargo_weight_tonnes': Decimal('24.00'),
                'customer_name': 'Tata Motors Sanand Plant',
                'customer_reference': 'TATA-SND-9128',
                'start_odometer': 61440,
                'end_odometer': 62100,
                'distance_km': Decimal('660.00'),
                'estimated_duration_hours': Decimal('14.00'),
                'revenue': Decimal('72000.00'),
            }
        )

        # Revenue Record for Completed Trip
        RevenueRecord.objects.get_or_create(
            invoice_number='REV-2026-00098',
            defaults={
                'company': apex_company,
                'trip': trip_done,
                'customer_name': 'Tata Motors Sanand Plant',
                'amount': Decimal('72000.00'),
                'payment_status': 'received',
                'received_date': (now - timedelta(days=1)).date(),
                'notes': 'NEFT transfer confirmed by HDFC Bank.'
            }
        )

        # Trip 4: Delayed Trip with Breakdown Incident
        trip_delayed, _ = Trip.objects.update_or_create(
            company=apex_company,
            trip_number='TRIP-2026-00103',
            defaults={
                'vehicle': vehicles[3],
                'driver': drivers[4],
                'status': 'delayed',
                'origin_name': 'Hyderabad Logistics Park, Telangana',
                'origin_lat': Decimal('17.385000'),
                'origin_lng': Decimal('78.486700'),
                'destination_name': 'Kolkata Port Syama Prasad Mookerjee Port, West Bengal',
                'destination_lat': Decimal('22.572600'),
                'destination_lng': Decimal('88.363900'),
                'scheduled_departure': now - timedelta(hours=20),
                'scheduled_arrival': now + timedelta(hours=16),
                'actual_departure': now - timedelta(hours=19),
                'cargo_description': 'Heavy Industrial Valves & Pumps',
                'cargo_weight_tonnes': Decimal('28.00'),
                'customer_name': 'L&T Heavy Engineering Division',
                'customer_reference': 'LT-KOL-5510',
                'start_odometer': 34500,
                'distance_km': Decimal('1510.00'),
                'estimated_duration_hours': Decimal('34.00'),
                'revenue': Decimal('145000.00'),
                'delay_reason': 'Radiator coolant hose burst on NH16 near Vijayawada. Workshop technician on-site.'
            }
        )

        TripIncident.objects.get_or_create(
            trip=trip_delayed,
            incident_type='breakdown',
            defaults={
                'company': apex_company,
                'description': 'Engine overheating alert. Radiator hose clamp cracked causing coolant loss. Driver pulled over safely.',
                'latitude': Decimal('16.506174'),
                'longitude': Decimal('80.648015'),
                'is_resolved': False,
                'resolution_notes': 'Authorized Tata authorized mobile service van dispatched from Guntur.'
            }
        )

        # 9. Expense Categories & Expenses
        categories = [
            ('Fuel (Diesel)', 'FUEL', True, 'Diesel refilling across national highways'),
            ('Toll & Highway FASTag', 'TOLL', True, 'National highway authority FASTag toll debits'),
            ('Driver Trip Allowance', 'ALLOWANCE', True, 'Driver daily food, halt, and loading allowance'),
            ('Emergency Repairs', 'REPAIR', True, 'En-route tire punctures, welding, minor parts'),
            ('Border Taxes & Green Cess', 'TAX_CESS', True, 'Interstate border permits and statutory fees'),
            ('Loading & Unloading Hamali', 'LOADING', True, 'Warehouse labor charges'),
        ]

        cats = {}
        for name, code, tax_ded, desc in categories:
            cat, _ = ExpenseCategory.objects.update_or_create(
                company=apex_company,
                code=code,
                defaults={'name': name, 'is_tax_deductible': tax_ded, 'description': desc}
            )
            cats[code] = cat

        expenses_data = [
            ('EXP-2026-0012', cats['FUEL'], trip_active, vehicles[0], drivers[0], Decimal('18400.00'), Decimal('200.00'), (now - timedelta(hours=10)).date(), 'fuel_card', 'approved', 'IOCL COCO Station Surat bypass. 200 Ltrs Diesel @ Rs.92/Ltr', apex_users[UserRoles.ACCOUNTANT]),
            ('EXP-2026-0013', cats['TOLL'], trip_active, vehicles[0], drivers[0], Decimal('3250.00'), None, (now - timedelta(hours=6)).date(), 'upi', 'approved', 'FASTag deduction across Maharashtra - Gujarat NH48 toll plazas', apex_users[UserRoles.ACCOUNTANT]),
            ('EXP-2026-0014', cats['ALLOWANCE'], trip_active, vehicles[0], drivers[0], Decimal('2500.00'), None, (now - timedelta(hours=14)).date(), 'cash', 'approved', '3-day driver trip advance for JNPT to Delhi route', apex_users[UserRoles.ACCOUNTANT]),
            ('EXP-2026-0015', cats['FUEL'], trip_done, vehicles[2], drivers[2], Decimal('11040.00'), Decimal('120.00'), (now - timedelta(days=3)).date(), 'fuel_card', 'approved', 'BPCL Highway Oasis near Valsad. 120 Ltrs Diesel', apex_users[UserRoles.ACCOUNTANT]),
            ('EXP-2026-0016', cats['REPAIR'], trip_delayed, vehicles[3], drivers[4], Decimal('4800.00'), None, now.date(), 'cash', 'submitted', 'Radiator hose replacement and coolant refilling by roadside mobile mechanic', None),
        ]

        for exp_num, cat, tr, vh, dr, amt, ltr, dt, pm, st, desc, app_by in expenses_data:
            Expense.objects.update_or_create(
                company=apex_company,
                expense_number=exp_num,
                defaults={
                    'category': cat,
                    'trip': tr,
                    'vehicle': vh,
                    'driver': dr,
                    'amount': amt,
                    'liters_fuel': ltr,
                    'expense_date': dt,
                    'payment_method': pm,
                    'status': st,
                    'description': desc,
                    'approved_by': app_by,
                    'approved_at': now - timedelta(hours=2) if st == 'approved' else None,
                }
            )

        # 10. Maintenance Schedules & Records
        sch_1, _ = MaintenanceSchedule.objects.update_or_create(
            company=apex_company,
            vehicle=vehicles[0],
            service_title='10,000 km Routine Engine Oil & Lube Service',
            defaults={
                'interval_km': 10000,
                'last_service_odometer': 50000,
                'next_due_odometer': 60000,
                'interval_months': 4,
                'last_service_date': date(2026, 8, 10),
                'next_due_date': date(2026, 12, 10),
                'is_active': True,
            }
        )

        MaintenanceRecord.objects.get_or_create(
            record_number='MNT-2026-0042',
            defaults={
                'company': apex_company,
                'vehicle': vehicles[4],
                'service_type': 'preventive',
                'status': 'in_progress',
                'service_date': now.date(),
                'odometer': 142000,
                'workshop_name': 'Tata Motors Authorized Commercial Service Center, Pune',
                'mechanic_name': 'Sunil Gawde',
                'parts_cost': Decimal('16500.00'),
                'labor_cost': Decimal('4200.00'),
                'total_cost': Decimal('20700.00'),
                'downtime_hours': Decimal('18.00'),
                'description': 'Clutch plate replacement, flywheel resurfacing, and gearbox fluid flush.'
            }
        )

        # 11. Company Documents
        CompanyDocument.objects.get_or_create(
            company=apex_company,
            title='Apex Freight Certificate of Incorporation',
            defaults={
                'doc_type': 'incorporation',
                'document_number': 'U60200MH2016PTC288410',
                'issue_date': date(2016, 5, 12),
                'is_verified': True
            }
        )
        CompanyDocument.objects.get_or_create(
            company=apex_company,
            title='GST Tax Registration Certificate',
            defaults={
                'doc_type': 'gst_certificate',
                'document_number': '27AABCA1234F1Z8',
                'issue_date': date(2017, 7, 1),
                'is_verified': True
            }
        )

        # 12. Notifications
        notifications_data = [
            ('New Trip Assigned: Mumbai to Delhi', 'You have been assigned to trip TRIP-2026-00101 carrying 32 MT consumer electronics.', 'trip_assigned', 'info', '/trips/TRIP-2026-00101', apex_users[UserRoles.DRIVER]),
            ('Breakdown Alert: Vehicle MH-12-PQ-5521', 'Trip TRIP-2026-00103 reported a mechanical radiator hose breakdown on NH16.', 'breakdown', 'critical', '/trips/TRIP-2026-00103', apex_users[UserRoles.COMPANY_ADMIN]),
            ('Document Expiry Warning: Vehicle Insurance', 'Commercial Insurance for vehicle MH-04-AZ-9124 expires in 22 days on Nov 20, 2026.', 'document_expiry', 'warning', '/documents', apex_users[UserRoles.COMPANY_ADMIN]),
            ('Expense Approval Needed', 'Driver Gurpreet Singh submitted expense EXP-2026-0016 for Rs.4,800 (Emergency Repair).', 'expense_approval', 'info', '/expenses', apex_users[UserRoles.ACCOUNTANT]),
        ]

        for title, msg, n_typ, sev, url, usr in notifications_data:
            Notification.objects.get_or_create(
                company=apex_company,
                title=title,
                defaults={
                    'user': usr,
                    'message': msg,
                    'notification_type': n_typ,
                    'severity': sev,
                    'link_url': url,
                    'is_read': False
                }
            )

        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully!"))
        self.stdout.write("Credentials configured:")
        self.stdout.write(" - Superadmin: superadmin@fleetora.app / Fleetora@2026")
        self.stdout.write(" - Company Admin: admin@apexlogistics.in / Fleetora@2026")
        self.stdout.write(" - Dispatcher: dispatcher@apexlogistics.in / Fleetora@2026")
        self.stdout.write(" - Driver: driver@apexlogistics.in / Fleetora@2026")
        self.stdout.write(" - Accountant: finance@apexlogistics.in / Fleetora@2026")
        self.stdout.write(" - Maintenance: maintenance@apexlogistics.in / Fleetora@2026")
        self.stdout.write(" - Auditor / Viewer: auditor@apexlogistics.in / Fleetora@2026")
