import sys
from django.core.management.base import BaseCommand, CommandError
from django.db import connections, transaction
from django.apps import apps
from django.core.management import call_command


class Command(BaseCommand):
    help = "Safely migrates all application data from SQLite database to PostgreSQL development database with zero record loss."

    def handle(self, *args, **options):
        # 1. Verify connections
        if 'default' not in connections or 'sqlite' not in connections:
            raise CommandError("Both 'default' (PostgreSQL) and 'sqlite' database aliases must be configured in settings.")

        pg_conn = connections['default']
        sq_conn = connections['sqlite']

        if 'postgresql' not in pg_conn.vendor:
            raise CommandError(f"'default' database must be PostgreSQL, found: {pg_conn.vendor}")
        if 'sqlite' not in sq_conn.vendor:
            raise CommandError(f"'sqlite' database must be SQLite, found: {sq_conn.vendor}")

        self.stdout.write(self.style.MIGRATE_HEADING("=== Fleetora Safe SQLite to PostgreSQL Migration ==="))
        self.stdout.write(f"Source Database      : SQLite ({sq_conn.settings_dict['NAME']})")
        self.stdout.write(f"Destination Database : PostgreSQL ({pg_conn.settings_dict['NAME']} on {pg_conn.settings_dict['HOST']}:{pg_conn.settings_dict['PORT']})")
        self.stdout.write("=" * 65)

        # 2. Strict topological order of models to preserve all foreign keys and relationships
        ordered_models = [
            # Root Accounts & Users
            apps.get_model('accounts', 'Company'),
            apps.get_model('accounts', 'User'),
            apps.get_model('token_blacklist', 'OutstandingToken'),
            apps.get_model('token_blacklist', 'BlacklistedToken'),
            apps.get_model('accounts', 'Branch'),
            apps.get_model('accounts', 'CompanyMembership'),
            apps.get_model('accounts', 'OTPVerification'),
            apps.get_model('accounts', 'TeamInvitation'),

            # Subscriptions & Billing
            apps.get_model('subscriptions', 'Plan'),
            apps.get_model('subscriptions', 'Subscription'),
            apps.get_model('subscriptions', 'Invoice'),
            apps.get_model('subscriptions', 'WebhookEvent'),

            # Fleet: Drivers & Vehicles
            apps.get_model('drivers', 'DriverProfile'),
            apps.get_model('vehicles', 'Vehicle'),
            apps.get_model('vehicles', 'VehicleDocument'),
            apps.get_model('drivers', 'DriverDocument'),

            # Trips, Stops, POD, Shipments
            apps.get_model('trips', 'Customer'),
            apps.get_model('trips', 'Trip'),
            apps.get_model('trips', 'RouteStop'),
            apps.get_model('trips', 'TripIncident'),
            apps.get_model('trips', 'ProofOfDelivery'),
            apps.get_model('trips', 'Shipment'),

            # Live Tracking & Logs
            apps.get_model('tracking', 'TrackingSession'),
            apps.get_model('tracking', 'LocationLog'),

            # Financial & Expenses
            apps.get_model('financial', 'ExpenseCategory'),
            apps.get_model('financial', 'Expense'),
            apps.get_model('financial', 'RevenueRecord'),
            apps.get_model('financial', 'FuelEntry'),

            # Maintenance
            apps.get_model('maintenance', 'MaintenanceSchedule'),
            apps.get_model('maintenance', 'MaintenanceRecord'),
            apps.get_model('maintenance', 'MaintenanceStatusLog'),

            # Documents & Compliance
            apps.get_model('documents', 'CompanyDocument'),

            # Notifications & Audit
            apps.get_model('notifications', 'Notification'),
            apps.get_model('notifications', 'NotificationPreference'),
            apps.get_model('notifications', 'NotificationLog'),
            apps.get_model('audit', 'AuditLog'),
        ]

        total_source_records = 0
        total_dest_records = 0
        migration_results = []

        try:
            with transaction.atomic(using='default'):
                self.stdout.write("[*] Starting atomic data transfer under normal foreign-key constraint checking...")

                for model in ordered_models:
                    tbl = model._meta.db_table
                    source_records = list(model.objects.using('sqlite').all())
                    source_count = len(source_records)
                    total_source_records += source_count

                    # Clear any destination records if present to prevent duplication
                    dest_existing = model.objects.using('default').count()
                    if dest_existing > 0:
                        model.objects.using('default').all().delete()

                    if source_count > 0:
                        # Batch insert preserving all PKs, FKs, UUIDs, datetimes, decimals
                        model.objects.using('default').bulk_create(source_records, batch_size=500)

                    dest_count = model.objects.using('default').count()
                    total_dest_records += dest_count

                    if source_count != dest_count:
                        raise CommandError(
                            f"CRITICAL DISCREPANCY in table '{tbl}': Source count = {source_count}, Destination count = {dest_count}. "
                            "Aborting migration and rolling back transaction!"
                        )

                    migration_results.append((tbl, model.__name__, source_count, dest_count, "MATCH"))
                    self.stdout.write(f"  [+] {tbl:<42} ({source_count} records migrated)")

                # Reset integer sequences in PostgreSQL
                self.stdout.write("\n[*] Syncing PostgreSQL integer sequences (sqlsequencereset)...")
                with pg_conn.cursor() as cursor:
                    for model in ordered_models:
                        tbl = model._meta.db_table
                        pk_field = model._meta.pk
                        if pk_field.get_internal_type() in ['AutoField', 'BigAutoField', 'SmallAutoField']:
                            seq_sql = f"SELECT setval(pg_get_serial_sequence('{tbl}', '{pk_field.column}'), COALESCE(MAX({pk_field.column}), 1)) FROM {tbl};"
                            try:
                                cursor.execute(seq_sql)
                            except Exception as e:
                                self.stdout.write(self.style.WARNING(f"  [!] Sequence reset notice for {tbl}: {e}"))

                self.stdout.write(self.style.SUCCESS("[OK] All data transferred and sequences updated."))

        except Exception as e:
            self.stdout.write(self.style.ERROR(f"\n[FATAL ERROR] Migration failed: {e}"))
            self.stdout.write(self.style.NOTICE("Transaction rolled back automatically. No partial data persisted in PostgreSQL."))
            raise

        # 3. Final Verification Report
        self.stdout.write("\n" + "=" * 75)
        self.stdout.write(f"{'Table Name':<42} {'Source (SQLite)':<16} {'Dest (PostgreSQL)':<16}")
        self.stdout.write("=" * 75)
        for tbl, name, s_cnt, d_cnt, status in migration_results:
            self.stdout.write(f"{tbl:<42} {s_cnt:<16} {d_cnt:<16}")
        self.stdout.write("=" * 75)
        self.stdout.write(self.style.SUCCESS(
            f"TOTAL RECORDS: Source = {total_source_records} | Destination = {total_dest_records} (100% MATCH)\n"
        ))
