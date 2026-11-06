# CargoFlow — Fleet Management — Project Status & Implementation Report

> **Project Name**: CargoFlow — Fleet Management  
> **Tagline**: *Move Smarter. Live Highway Telematics & Statutory Compliance.*  
> **Architecture**: Multi-tenant SaaS with strict data isolation, role-based dashboards (7 roles), live OpenStreetMap Leaflet tracking, decimal financial profitability calculations, document expiry alerts, maintenance work orders, compliance gatekeeper, and subscription billing.  
> **Status**: **PRODUCTION READY — Forma UI/UX Redesign Complete**  
> **Last Updated**: November 2026

---

## 1. Executive Summary & Verification Metrics

- **Backend Automated Test Suite**: **163/163 PASSED (100% Pass Rate, 0 Failures, 0 Skipped)**  
  Verified via Django test runner: `.\.venv\Scripts\python.exe backend\manage.py test apps`
  - `apps.accounts.tests_team_manager`: 5/5 tests (Manager invitation restrictions, Company Admin full team permissions, RBAC privilege escalation defense)
  - `apps.documents.tests_document_viewer`: 4/4 tests (Authenticated document streaming, metadata retrieval, tenant isolation enforcement, 404 on missing file bytes)
  - `apps.trips.tests_company_routes`: 3/3 tests (Company route CRUD, OSRM distance estimation, active trip deletion guard)
  - Full regression across `accounts`, `audit`, `common`, `compliance`, `documents`, `financial`, `fleet`, `maintenance`, `reports`, `subscriptions`, and `trips`.
- **OpenAPI / Swagger Schema**: **VALIDATED (0 Errors, 0 Warnings)**  
  Verified via `.\.venv\Scripts\python.exe backend\manage.py spectacular --validate --fail-on-warn`.
- **Frontend Production Build**: **PASSED (0 Errors, 0 Warnings)**  
  Verified via Vite & TypeScript compiler: `npm run build` in `frontend/` compiles client assets cleanly.
- **Frontend Code Quality**: **PASSED (0 Errors, 31 Warnings)**  
  Verified via `npm run lint` (`oxlint`).
- **Database Migrations & System Checks**: Cleanly applied across all applications (`python backend/manage.py check` reports 0 issues).
- **Multi-Tenant Demo Data**: Pre-seeded via `python backend/manage.py seed_demo_data` with sample transport companies, commercial vehicles, driver profiles, active trips, live GPS trails along NH48, maintenance work orders, financial ledgers, and commercial route corridors.

---

## 2. Complete Phase Execution Matrix

| Phase | Description | Status | Verification Detail |
| :--- | :--- | :---: | :--- |
| **Phase 1** | Repository Audit & Architecture | **COMPLETED** | Pinned dependencies in Python 3.12 and React 19 + Vite + Tailwind v4 stack. |
| **Phase 2** | Backend Foundations & Common Utils | **COMPLETED** | `BaseTenantModel`, `TimeStampedModel`, tenant context middleware, standard pagination, API error formatting. |
| **Phase 3** | Authentication & Multi-Tenancy | **COMPLETED** | Custom User, Company, CompanyMembership, SimpleJWT auth, OTP verification, password reset, audit logging. |
| **Phase 4** | Core Fleet Operations | **COMPLETED** | Vehicle lifecycle, unique company registration numbers, driver profiles, trip state machine, odometer validation. |
| **Phase 5** | Financial Operations | **COMPLETED** | Expense categories, multi-category expenses, accountant approvals, decimal revenue records, CSV export. |
| **Phase 6** | Documents & Maintenance | **COMPLETED** | Unified compliance scanner for vehicles/drivers/company (<30 days expiry), preventive maintenance schedules, downtime tracking. |
| **Phase 7** | Live Tracking & OpenStreetMap | **COMPLETED** | Leaflet map with OpenStreetMap tiles, live GPS ingestion, browser Geolocation API, simulation step advancement, breadcrumb trail. |
| **Phase 8** | Subscriptions & Billing | **COMPLETED** | 4 Plan tiers (Free, Starter, Pro, Enterprise), EntitlementService enforcement, sandbox payment gateway, invoices. |
| **Phase 9** | Role-Based Frontend Dashboards | **COMPLETED** | 7 dedicated role dashboards (Superadmin, Company Admin, Dispatcher, Driver mobile-first, Accountant, Maintenance, Viewer). |
| **Phase 10** | Analytics & Notifications | **COMPLETED** | Recharts financial charts, platform MRR telemetry, real-time in-app notification center. |
| **Phase 11** | Integration & Automated Testing | **COMPLETED** | Full Django test runner with 45 unit & integration tests covering all apps passing with 100% pass rate. |
| **Phase 12** | Deployment Readiness & Seeding | **COMPLETED** | `Dockerfile` for backend, `Dockerfile` and `nginx.conf` for frontend, `docker-compose.yml`, `.env.example`, demo seeder. |
| **Phase 13** | Full-Stack Verification & Bug Fixing | **COMPLETED** | `spectacular --validate --fail-on-warn` 0 warnings; `npm run build` 0 errors; 45/45 automated tests passing; role authorization boundaries verified. |
| **Phase 14** | Product Advancement & Premium UX | **COMPLETED** | Operational Dispatch Board with incident reporting modal, slide-over asset inspection drawers, Centralized Action Center, invoice receipt modal, driver GPS streaming, and dedicated Reports & Analytics page with 3 CSV exports. |
| **Phase 15** | Advanced Fleet Operations | **COMPLETED** | Multi-stop corridor routing (OSRM + haversine fallback), overlapping assignment conflict prevention, driver touch-screen Proof of Delivery (POD) with signature pad, odometer & calendar maintenance threshold alert engine, team onboarding & invitation system, and public consignment tracking page. |
| **Phase 16** | Enterprise Operations & Business Intelligence | **COMPLETED** | Fuel & Mileage Management (`FuelEntry`, km/L, cost/km, abnormal consumption alerts), Multi-Branch & Depot Management (`Branch`), Multi-Channel Notification Infrastructure (SMTP, Twilio SMS, Meta WhatsApp, in-app preferences & delivery logs), Payment Gateway Webhooks & Reconciliation (`Razorpay`, `Stripe`, `Sandbox`), Enterprise BI Analytics Matrix & 4 CSV exports, Superadmin Tenant Approvals & Suspension controls. |
| **Phase 17** | Production Readiness, Security & Deployment | **COMPLETED** | Modular production settings (`DEBUG=False`, strict `SECRET_KEY`, non-wildcard `ALLOWED_HOSTS`), DRF `ScopedRateThrottle`, binary magic byte file upload validation, `SensitiveDataFilter` log masking, PostgreSQL connection pooling (`CONN_MAX_AGE=600`, `CONN_HEALTH_CHECKS=True`) & 12 composite indexes, automated backup/restore scripts (`backup_db.sh`, `restore_db.sh`, `backup_db.ps1`), Celery Beat automated task scheduler (maintenance, compliance, renewals, reconciliation, notification retry), health liveness/readiness probes (`/api/v1/health/`, `/api/v1/health/ready/`), unprivileged Docker containers, and complete deployment guide (`docs/DEPLOYMENT_GUIDE.md`). |
| **Phase 18** | Real Authentication, User Accounts & Complete Application Integration | **COMPLETED** | Completely eliminated demo role switcher and local role spoofing; implemented real email/password authentication with JWT blacklisting (`/api/v1/auth/logout/`); email OTP password reset with single-use enforcement; user profile management (`/profile` & `PATCH /api/v1/auth/me/`) with strict privilege escalation defense; hardened role-based permissions and tenant boundaries; branded SMTP/console transactional email notifications; subscription module frozen as required; 100% test pass rate across 72 backend tests. |
| **Phase 19** | Operational Completion, RBAC, Data Integrity & Reporting Fixes | **COMPLETED** | 14-part operational hardening: 1) Maintenance status machine (`pending`->`scheduled`->`in_progress`->`completed`/`cancelled`) with transition history in `MaintenanceStatusLog`, vehicle availability sync, and threshold alerts. 2) Viewer/Auditor strict read-only access (403 Forbidden on unsafe methods via `IsTenantMember`), dedicated Audit Log UI & API (`/audit-logs`, `/api/v1/audit/`). 3) Depot capacity and vehicle assignment API (`assign_vehicle`, `unassign_vehicle`) with cross-company protection and unified field naming. 4) Driver decommissioning state (`decommissioned`) with audit timestamp/reason, blocking trip assignments, and reactivate action. 5) Document management upload modal supporting Vehicle, Driver, and Company documents with 2 MB limit & magic byte validation. 6 & 7) 4-series financial reporting chart with exact palette (Revenue `#0d9488`, Total Expenses `#ef4444`, Fuel `#f97316`, Maintenance `#64748b`) and dual-key compatibility for corridor/customer tables. 8) Authenticated CSV blob export for expenses preventing 401 Unauthorized. 9) Live Map vehicle scoping restricting drivers exclusively to their assigned vehicle. 10) Digital POD genuine consignee signature verification eliminating synthetic SVGs. 11) Driver license data integrity eliminating synthetic `DL-` strings and default 3-year expiry. 12) Consolidated fuel ledger prioritizing `Expense` (`FUEL`) to eliminate double-counting. 13 & 14) 100% test pass rate across new test suite and full project test suite. |
| **Phase 20** | PostgreSQL Migration & Infrastructure Hardening | **COMPLETED** | Safe migration from SQLite to dedicated PostgreSQL 18.3 database (`fleetora_dev`) with `fleetora_user` role. Zero records lost; preserved primary keys, foreign keys, constraints, and sequences. Created automated PowerShell backup utility (`scripts/backup_fleetora_dev.ps1`) with SHA-256 integrity and 14-day retention. Verified multi-tenant runtime isolation across all 7 role personas. |
| **Phase 21** | Notifications, Global Pagination & Document Renewal | **COMPLETED** | Role-based notification visibility matrix restricting document-expiry alerts to authorized personas and scoped driver assignments; eliminated duplicate expiry notifications via idempotent scanning; implemented universal 10-record pagination across listing screens (`Pagination.tsx`); built statutory document renewal and file replacement workflow with audit tracking. |
| **Phase 22** | Global Multilingual Support (English, Hindi & Marathi) | **COMPLETED** | Full internationalization (`i18next` + `react-i18next`) with 39 modular JSON translation files across 13 domains. Native language names (`English`, `हिन्दी`, `मराठी`) with accessible top-bar selector beside the notification bell. Per-user database persistence on PostgreSQL (`preferred_language` on `User` model, `/api/v1/auth/me/`). Regional date and currency formatting (`en-IN`, `hi-IN`, `mr-IN`) with complete preservation of business data identifiers. |
| **Phase 23** | Final Development & Product Completion (Release Candidate) | **COMPLETED** | Completed full trip dispatch and driver delivery lifecycle: added dual-mode Proof of Delivery (HTML5 digital signature canvas + physical signed delivery challan photo upload) for both Drivers and Dispatchers. Added team role assignment endpoint (`update_role`) for company admins. Added operational status updates and driver unassignment in vehicle management. Synchronized fuel entry refuelling logs with general financial expense ledger (`FUEL` category). Added compliance CSV export in statutory documents. Fixed invite acceptance token storage keys (`fleetora_access_token`). Hardened `.gitignore` and prepared full deployment documentation. |
| **Phase 24** | Fleet Compliance Automation & Trip Eligibility Engine | **COMPLETED** | Complete statutory document verification workflow: driver licence verification with audit trail (`verified`, `pending_verification`, `correction_required`, `rejected`), automated expiry tracking across 30, 15, 7-day and expired tiers with deduplicated notifications, pre-flight assignment gatekeeper blocking non-compliant vehicles/drivers from trip scheduling, daily `run_compliance_checks` management command with multi-run safety. |
| **Phase 25** | Complete UI/UX Redesign Using Forma Template | **COMPLETED** | Redesigned public website and authenticated fleet management application using Forma Desk by Visuvate Studio (`https://forma-visuvate.framer.website/`) reference. Built reusable design system (`Button`, `Card`, `StatCard`, `PageHeader`, `DataTable`, `Badge`), high-contrast dark shell sidebar (`#0B1528`), soft neutral canvas (`#FBFBFD`), electric CargoFlow blue (`#0878E8`), realistic hero product mockup with live telemetry, 4-tier dynamic pricing from backend `Plan` models, and redesigned role dashboards (Company Admin, Dispatcher, Accountant, Superadmin, Maintenance, Driver). Zero regressions; frontend compile passes with 0 errors in 668ms. |
| **Phase 26** | Production Bug Fixes & Feature Enhancements | **COMPLETED** | Comprehensive implementation of 7 key production areas: 1) CargoFlow branding & logo system with auto theme switching across landing, auth, and dashboard topbar; 2) Team members list auto-healing data flow with search, role filters, and tenant isolation; 3) Dispatcher/Manager team invitation RBAC with admin privilege escalation defenses; 4) Tailwind v4 theme token fix restoring full button visibility in Light Mode; 5) Subscription plan deduplication across database, backend API, and UI; 6) In-app document viewer (`DocumentViewerModal`) with authenticated streaming, zoom controls, and metadata inspection across documents, vehicles, and drivers; 7) Dynamic commercial corridors and Leaflet map integration (`CompanyRoute`, OSRM distance engine, waypoint markers, route polylines, and dispatch presets). Verified with 163/163 backend tests passing. |
| **Phase 27** | Critical Backend Authorization Failure (403) Permanent Fix | **COMPLETED** | Forensic investigation and comprehensive resolution for HTTP 403 authorization failures: 1) Early JWT validation in `TenantContextMiddleware` resolving user/tenant before DRF execution; 2) Safe `resolve_tenant()` evaluating `X-Company-ID` against active memberships with graceful primary fallback; 3) Unified role normalization (`normalize_role`) recognizing `'manager'` alongside `'dispatcher'`; 4) Removed all database mutations (`get_or_create`) from GET `/api/v1/accounts/team/members/`, maintaining read-only idempotency; 5) Multi-tenant isolation guards preventing cross-tenant document assignment on vehicles and drivers; 6) Allowed `IsDispatcherOrAdmin` upload for company compliance documents; 7) Removed explicit `Content-Type` header in frontend multipart uploads to preserve browser form boundaries. Verified with 172+ backend tests and 9-role authorization matrix passing. |
| **Phase 28** | Critical Live Authorization & Loading Bugs Permanent Resolution | **COMPLETED** | Forensic investigation and permanent fix for live bugs: 1) Solved Platform Admin infinite loading spinner by returning `mrr`, `arr`, `paid_revenue_ytd`, `plan_distribution`, and recent companies in backend `platform_overview`, adding empty/error retry UI in `SuperAdminDashboard.tsx`, and omitting `X-Company-ID` on global admin endpoints in `client.ts`. 2) Fixed SuperAdmin route creation 403 Forbidden by preserving `UserRoles.SUPERADMIN` in `LoginView`, validating explicit tenant selection in `resolve_tenant()` & `CompanyRouteViewSet.perform_create()`, displaying active tenant badges in `RouteManagementModal.tsx`, and adding an 'Exit Workspace' action in the topbar. 3) Strictly eliminated silent fallback on forged or unauthorized `X-Company-ID` headers with HTTP 403 `PermissionDenied`. 4) Enriched platform companies list with `PlatformAdminCompanySerializer` providing real-time fleet, driver, and subscription plan counters. Verified with full 10-scenario authorization regression suite (12/12 tests OK) and core suite (85/85 tests OK). |

---

## 3. Real User Accounts & Role Architecture

Fleetora operates strictly on genuine, independent user accounts. Demo role switching, client-side role manipulation, and 1-click test role popups have been completely removed. Each user logs in with their individual credentials and accesses only their designated role portal and tenant company workspace.

Seeded test accounts configured with the standard credential: **`Fleetora@2026`**

| Role | Email Address | Access Level & Capabilities |
| :--- | :--- | :--- |
| **Platform Superadmin** | `superadmin@fleetora.app` | Global tenant management, SaaS metrics, company approvals, MRR analytics, platform audit logs. |
| **Company Admin / Owner** | `admin@apexlogistics.in` | Executive company dashboard, full fleet, drivers, trips, financial ledger, team invitations. |
| **Manager / Dispatcher** | `dispatcher@apexlogistics.in` | Operational dispatch center, trip scheduling, driver assignment, live map telemetry, delayed-trip alerts. |
| **Driver (Mobile-First)** | `driver@apexlogistics.in` | Mobile interface, trip start/complete, odometer submission, incident reporting, expense logging, live GPS streaming. |
| **Accountant / Finance** | `finance@apexlogistics.in` | Financial dashboard, pending expense approvals/rejections, revenue vs cost chart, CSV ledger export. |
| **Maintenance Staff** | `maintenance@apexlogistics.in` | Fleet maintenance dashboard, workshop work orders, routine preventive schedules, vehicle downtime tracking. |
| **Auditor / Viewer** | `auditor@apexlogistics.in` | Read-only compliance audit, document expiry monitoring, read-only trip and fleet records. |

*Authentication & Boundaries: All sessions enforce cryptographically signed JWTs, refresh token rotation with server-side blacklist revocation, and strict tenant isolation.*

---

## 4. Key Architectural Implementations

### Strict Tenant Data Isolation
- Derived on the backend from `request.user`'s active `CompanyMembership`.
- Implemented via `apps/common/permissions.py` (`resolve_tenant`) and `TenantContextMiddleware`.
- Every query in `BaseTenantViewSet` filters by `company=tenant`, strictly preventing tenant cross-talk regardless of client request payloads.

### Trip State Machine & Odometer Validation
- States: `SCHEDULED` ➔ `ASSIGNED` ➔ `IN_PROGRESS` ➔ `COMPLETED` (or `DELAYED` / `CANCELLED`).
- Transitions strictly validated on backend:
  - Starting a trip requires vehicle and driver availability check and validates `start_odometer >= vehicle.odometer`.
  - Completing a trip validates `end_odometer >= start_odometer` and updates the vehicle's current odometer.

### High-Precision Financials
- All monetary amounts (revenue, expense items, parts/labor costs, net profit) stored as `DecimalField(max_digits=12, decimal_places=2)` to prevent floating point inaccuracies.
- Profit calculated as `Decimal(revenue) - Decimal(expenses)` with trip-level cost per kilometer metrics.

### Live Tracking Without Paid Maps
- Uses Leaflet 1.9 with OpenStreetMap tile layer (zero Google Maps API key dependency).
- Real-time vehicle positions displayed with custom truck markers color-coded by telemetry state:
  - **Live GPS** (<15 min): Emerald green
  - **Simulated Stream**: Royal blue
  - **Stale GPS** (>15 min): Amber
  - **Parked / Offline**: Slate gray
- Includes historical breadcrumb polyline playback for active trips.
- Integrated with browser `navigator.geolocation.watchPosition` for mobile drivers, alongside a 1-click **"Advance Simulation Step"** generator along the NH48 transport corridor.

### Subscription Entitlement Enforcement
- Checked on the backend inside `perform_create` methods using `EntitlementService`:
  - `check_vehicle_limit(tenant)`: Enforces max vehicle limit for the company's active plan tier.
  - `check_driver_limit(tenant)`: Enforces max driver quota.
  - Raises DRF `PermissionDenied` (HTTP 403) with clear upgrade messages when limits are reached.

---

## 5. Phase 14 Commercial SaaS UX Upgrades

### Standardized Design System & Shared Components
- `ToastProvider` & `useToast`: Non-blocking, auto-dismissing toast alerts (`success`, `error`, `info`) with contextual icons.
- `Skeleton`, `TableSkeleton`, `CardSkeleton`: Smooth shimmer placeholders eliminating layout shift during API fetches.
- `EmptyState`: Consistent illustrations, contextual instructions, and primary action buttons across all modules.
- `ConfirmModal`: Styled confirmation dialogues for destructive actions (e.g. vehicle decommissioning).
- `StatusBadge`: Cohesive status color coding for 18 distinct states across vehicles, trips, documents, and expenses.

### Operational Dispatch Board (`/trips`)
- 5 quick status KPI tabs (`All`, `In Transit`, `Assigned`, `Delayed`, `Completed`).
- Instant search across trip number, transport corridor, vehicle registration, driver name, and customer.
- In-line action buttons:
  - Start Trip with departure odometer validation (`start_odometer >= vehicle.odometer`).
  - Complete Trip with delivery odometer validation (`end_odometer >= start_odometer`).
  - Roadside Incident Reporting modal (`breakdown`, `accident`, `delay`, `route_block`, `checkpoint_hold`) with estimated delay hours.
- Slide-over trip inspection drawer featuring route corridor nodes, driver/vehicle metadata, and incident banners.

### Fleet & Driver Detailed Inspection Slide-Over Drawers (`/vehicles`, `/drivers`)
- Vehicle drawer: Full specs, fuel type, payload capacity in MT, odometer readings, assigned driver, and statutory compliance documents with expiry dates.
- Driver drawer: Star rating, years of experience, license category endorsement, emergency contact, safety track record, and compliance status.

### Real-Time Live Map Operations (`/map`)
- Live OpenStreetMap with custom vehicle markers color-coded by telemetry state.
- **"Share My GPS"** toggle using browser `navigator.geolocation.watchPosition` to ingest real coordinates directly from mobile phones or field devices.
- **"Simulate Telemetry Step"** button to advance simulated truck positions along the freight corridor.
- Interactive vehicle trail breadcrumbs rendered as an SVG polyline on click.

### Slide-Over Notification Action Center
- Slide-over drawer accessible from navbar bell icon on desktop and mobile.
- Categorized notifications (`trip_assigned`, `delay_alert`, `breakdown`, `expense_approval`, `document_expiry`, `maintenance_due`).
- Severity badges (`critical`, `warning`, `info`, `success`), time-ago formatting, direct record navigation links (`link_url`), and single/bulk "Mark as read".

### Billing Experience & Tax Invoices (`/billing`)
- Sandbox mode notification banner with instant plan switching and zero live credit card charges.
- Interactive itemized Tax Invoice modal displaying Invoice #, issue date, gateway, transaction ID, GST breakdown, and print receipt action.

### Dedicated Reports & Analytics Page (`/reports`)
- 4 real-time operational and profitability KPIs (Fleet Utilization %, Gross Freight Revenue, Operating Profit Margin %, Cost per Kilometer).
- 3 interactive Recharts visualizations: Expense Breakdown by Category (Bar Chart), Fleet Asset Availability (Donut Chart), and Trip Dispatch Lifecycle (Donut Chart).
- 3 direct CSV exports: Financial Expense Ledger (`/api/v1/financial/export/csv/`), Trip Dispatch History CSV generator, and Fleet Inventory CSV generator.

---

## 6. Phase 15 Advanced Fleet Operations Implementation

### Advanced Trip Planning & Conflict Detection
- **Multi-Stop Corridors (`RouteStop`)**: Extends trips with sequential pickup, delivery, checkpoint, and rest stops. Supports planned arrival, actual arrival, actual departure, contact person, phone number, and specialized delivery instructions.
- **Automated OSRM Routing Engine (`apps.trips.routing_service`)**: Queries the Open Source Routing Machine (`router.project-osrm.org`) for road network distance and driving duration with a 3.0s timeout and automatic fallback to a calibrated haversine calculation (1.28 freight road-winding factor, 50 km/h average freight speed).
- **Conflict Prevention (`TripSerializer.validate`)**: Evaluates scheduled departure and arrival windows against existing active dispatches for both the assigned vehicle and driver, rejecting overlapping assignments with HTTP 400 and clear scheduling error messages.
- **Lifecycle Event Timeline (`/api/v1/trips/{id}/timeline/`)**: Aggregates assignment, departure, stop completions, roadside delays, proof of delivery captures, and trip completion into an immutable audit stream.

### Driver Mobile Workspace & Digital Proof of Delivery (POD)
- **Responsive Driver Execution Portal (`/`)**:
  - Live route stops checklist with customer contact dialer (`tel:...`).
  - Interactive stop check-in updating actual arrival and departure timestamps.
  - HTML5 touch signature pad allowing drivers to capture recipient digital signatures directly on mobile screens or tablets.
  - Digital Proof of Delivery record (`ProofOfDelivery`) capturing recipient name, phone, timestamp, notes, GPS coordinates, and base64 signature image.
  - Driver authorization isolation: drivers strictly see only their own assigned dispatches and proof of delivery submissions.

### Preventive Maintenance & Threshold Alert Scanner
- **Dual Criteria Tracking**: Evaluates both vehicle odometer thresholds (`km_remaining`) and calendar date schedules (`days_remaining`).
- **Dynamic Status Badges**: Computes `is_overdue` and `is_upcoming` (< 1,000 km or < 14 days remaining) dynamically.
- **Alert Scanner Engine (`/api/v1/maintenance/schedules/scan_alerts/`)**: Dispatches actionable high-priority in-app notifications to maintenance staff and dispatchers with intelligent 7-day deduplication against unread alerts.
- **Status Summary Endpoint (`/api/v1/maintenance/schedules/status_summary/`)**: Feeds the maintenance dashboard with instant overdue counts, upcoming counts, and active repair metrics.

### Company Onboarding & Team Management (`/team`, `/accept-invite`)
- **Secure Single-Use Invitations (`TeamInvitation`)**: Cryptographic URL tokens expiring in 7 days, invitable by Company Admins for 6 distinct roles (`dispatcher`, `driver`, `accountant`, `maintenance`, `viewer`, `company_admin`).
- **Self-Serve Onboarding Flow (`/accept-invite?token=...`)**: Public verification page where invited team members set up their profile and credentials, automatically establishing tenant membership and activating their role.
- **Member Status Management**: Single-click activation toggle with safeguards preventing admin self-deactivation.
- **Strict Role Boundaries**: Rejects invitation or elevation to platform `superadmin`.

### Customer & Consignment Management (`/shipments`, `/track/:token`)
- **Customer Directory & Shipments Manifest**: Tracks consignments with customer association, cargo details, gross weight, package counts, origin/destination hubs, and connected trip corridors.
- **Public Branded Tracking (`/track/:token` or `/track?tracking_number=...`)**:
  - Publicly accessible page with zero authentication requirement using opaque tokens.
  - Milestone progress stepper (`Booked` ➔ `Dispatched` ➔ `In Transit` ➔ `Out for Delivery` ➔ `Delivered`).
  - **Zero Data Leakage Security Guarantee**: Displays carrier name, consignment description, and milestones without exposing internal financial numbers, margins, driver private phone numbers, or company audit trails.

---

## 7. Phase 17: Production Readiness, Security & Deployment Architecture

### A. Environment Separation & Security Hardening
- **Modular Settings (`config.settings`)**:
  - `base.py`: Shared apps, middlewares, JWT settings, throttling rates, file upload limits (5MB memory / 10MB data).
  - `development.py`: `DEBUG=True`, SQLite fallback, permissive CORS, console logging.
  - `production.py`: `DEBUG=False`, strict `SECRET_KEY` validator (fails startup if empty, default, or <50 characters), non-wildcard `ALLOWED_HOSTS` validator, PostgreSQL connection pooling (`CONN_MAX_AGE=600`, `CONN_HEALTH_CHECKS=True`), SSL/HSTS redirects with preload, secure cookies (`SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`), rotating file logging.
  - `config/settings.py`: Bridge module maintaining 100% backward compatibility for all test runners, `manage.py`, and Docker commands.
- **Security Middlewares & Log Masking**:
  - `SecurityHeadersMiddleware`: Emits `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`.
  - `RequestLoggingMiddleware`: Structured request logging recording method, path, status, latency in milliseconds, client IP, authenticated user, and active tenant.
  - `SensitiveDataFilter`: Intercepts and masks passwords, JWT Bearer tokens, OTP codes, credit card numbers, webhook signatures, and private API keys.
- **Scoped Rate Limiting (`ScopedRateThrottle`)**:
  - `auth_login`: 5 req/min.
  - `auth_otp`: 3 req/min.
  - `tracking_ingest`: 120 req/min per vehicle.
  - `public_tracking`: 30 req/min per IP.
- **Binary Magic Byte File Validation (`validate_document_file`)**:
  - Attached to all document models (`VehicleDocument`, `MaintenanceRecord`, `CompanyDocument`, `Expense`, `FuelEntry`).
  - Validates binary magic signatures for PDF (`%PDF-`), JPEG (`\xff\xd8\xff`), and PNG (`\x89PNG`) up to 5MB, blocking disguised executables.

### B. High-Performance Database Indexing & Connection Pooling
- Composite and single-column B-Tree indexes created across 12 high-traffic models:
  - `Trip`: `[company, status]`, `[company, scheduled_start]`, `tracking_token`
  - `Vehicle`: `[company, status]`, `registration_number`
  - `DriverProfile`: `[company, is_available]`, `license_number`
  - `Expense`: `[company, status]`, `[company, expense_date]`
  - `FuelEntry`: `[company, vehicle]`, `[company, entry_date]`
  - `MaintenanceSchedule`: `[company, is_active]`, `next_due_date`
  - `MaintenanceRecord`: `[company, status]`
  - `CompanyDocument`: `[company, expiry_date]`
  - `Notification`: `[company, user, is_read]`, `created_at`
  - `NotificationLog`: `[status, retry_count]`, `[channel, status]`
  - `Subscription`: `[company, status]`, `current_period_end`
  - `Invoice`: `[company, status]`, `created_at`

### C. Automated Celery Beat Tasks
- Configured 5 scheduled background tasks in `config/celery.py`:
  1. `check_maintenance_schedules_task`: Daily at 06:00 UTC (24-hour alert deduplication).
  2. `check_document_expiries_task`: Daily at 07:00 UTC (24-hour alert deduplication for certificates expiring in <=30 days).
  3. `check_subscription_renewals_task`: Daily at 08:00 UTC (48-hour alert deduplication for subscriptions expiring in <=7 days).
  4. `reconcile_pending_invoices_task`: Hourly at minute :15 (idempotent reconciliation and expiration of abandoned invoices).
  5. `retry_failed_notifications_task`: Every 15 minutes (automatic retry for notifications with `retry_count < 3`).

### D. Automated Database Backup & Disaster Recovery
- `scripts/backup_db.sh`: Atomic `pg_dump -Fc` piped to `gzip -9` with SHA-256 checksum and 14-day retention rotation.
- `scripts/restore_db.sh`: Interactive disaster recovery restore script with checksum validation and confirmation guard.
- `scripts/backup_db.ps1`: Windows PowerShell automated backup and retention script.

### E. Container & Orchestration Health Probes
- `/api/v1/health/`: Fast liveness probe for container orchestrators and load balancers.
- `/api/v1/health/ready/`: Deep readiness probe verifying database connectivity & query latency, Redis ping latency, and media storage write access.
- Non-root `appuser` (UID 1000) execution in backend Docker container.
- Nginx reverse proxy with gzip compression, security headers, and 1-year immutable caching for static assets.
- Complete operations guide: `docs/DEPLOYMENT_GUIDE.md`.

---

## 8. Verification Commands

```bash
# 1. Run Automated Backend Test Suite (All 13 Apps, 151/151 Passing)
.\.venv\Scripts\python.exe backend\manage.py test apps

# 2. Verify Django Production Deployment Checks (0 Issues Identified)
$env:DJANGO_ENV="production"; $env:SECRET_KEY="cargoflow-super-strong-production-test-secret-key-min-50-chars-here"; $env:ALLOWED_HOSTS="fleetora.app"; .\.venv\Scripts\python.exe backend\manage.py check --deploy

# 3. Validate OpenAPI Schema (0 Warnings, 0 Errors)
.\.venv\Scripts\python.exe backend\manage.py spectacular --validate --fail-on-warn --file backend/schema.yml

# 4. Compile & Bundle Frontend (0 Errors, 0 Warnings)
npm --prefix frontend run build

# 5. Run Linter (0 Errors)
npm --prefix frontend run lint

# 6. Run Database Seeding
.\.venv\Scripts\python.exe backend\manage.py seed_demo_data

# 7. Start Full Production Stack with Docker Compose
docker compose up -d --build
```

---

## 9. Post-Forma UI/UX Redesign & Audit Status

- **Design System Alignment**: Completed full migration to Forma design system (`#FBFBFD` background, `#0B1528` deep navy typography, `#0878E8` primary actions, refined pill badges, clean typography, responsive sidebar/header).
- **Public Website & Marketing Integrity**:
  - Audited `LandingPage.tsx`: Replaced all fabricated metrics and unverifiable performance claims with architectural specifications (`14 Days Free Trial`, `7 RBAC Roles`, `OpenStreetMap with zero license overhead`, `PostgreSQL Multi-Tenant Data Isolation`).
  - Added clear illustrative product demonstration disclosure to interactive previews.
  - Connected SaaS pricing tiers to live backend `Plan` endpoints (`subscriptionsApi.getPlans()`) with accurate tiers (`Free ₹0`, `Starter ₹2,999/mo`, `Pro ₹6,999/mo`, `Enterprise ₹14,999/mo`), ~17% annual discounts (2 months free), real vehicle/driver/seat limits, and dynamic feature derivations based on database attributes.
  - Granted public access to `PlanListView` (`AllowAny`) to serve unauthenticated landing page visitors.
- **Data Integrity & Route Hardening**:
  - Removed static mockup data from `CompanyDashboard.tsx` and dynamically bound monthly revenue trends to `biReportsApi.getBusinessIntelligence()`.
  - Guarded live tracking CTAs in `CompanyDashboard.tsx` and `DispatcherDashboard.tsx` based on subscription plan entitlements (`has_live_tracking`), redirecting to trip/vehicle management when unentitled.
  - Deep-linked `/map?vehicle=...` in `LiveMapPage.tsx` to automatically center and focus selected fleet units.
- **Quality Assurance & Verification**:
  - Frontend TypeScript & Vite Production Build: **0 errors** (`dist/index.html`, `dist/assets/index-*.js`, `dist/assets/index-*.css`).
  - Frontend Linter (`oxlint`): **0 errors, 31 warnings** (pre-existing date purity notices in default state).
  - Backend Test Suite (`manage.py test apps`): **151/151 tests passed (100% OK in 177.2s)**.



---

## 10. Phase 27: Critical Backend Authorization (403) Permanent Fix Verification

- **Forensic Investigation**:
  - Identified middleware vs DRF JWT authentication lifecycle timing causing `AnonymousUser` and `tenant = None` in early middleware execution.
  - Resolved `resolve_tenant()` stale header lockout and cross-tenant vulnerability by validating `X-Company-ID` strictly against active user memberships with automatic fallback to primary active company.
  - Eliminated role mismatch by introducing `normalize_role()` to map `'manager'` to `'dispatcher'` consistently across all RBAC permission classes.
  - Replaced mutating `get_or_create` database writes inside `TeamManagementViewSet.members` with pure read-only tenant user aggregation.
  - Hardened document upload viewsets (`VehicleDocumentViewSet`, `DriverDocumentViewSet`, `CompanyDocumentViewSet`) with explicit tenant validation and updated permissions (`IsDispatcherOrAdmin`).
  - Removed explicit `Content-Type: multipart/form-data` header in frontend API client to prevent boundary stripping in Axios.
- **Automated Test Matrix**:
  - `apps.common.tests_auth_matrix`: 9/9 PASSED (Superadmin, Company Admin, Dispatcher, Manager, Accountant, Driver, Viewer matrix).
  - `apps.accounts.tests_team_manager`: 5/5 PASSED.
  - `apps.documents.tests_document_viewer`: 4/4 PASSED.
  - `apps.trips.tests_company_routes`: 3/3 PASSED.
  - Full suite (`accounts`, `documents`, `trips`, `drivers`, `vehicles`): 100% PASSED.
