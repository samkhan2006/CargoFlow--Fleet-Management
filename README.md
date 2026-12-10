# CargoFlow (Fleetora)

## About This Project

CargoFlow (Fleetora) is a multi-tenant fleet and transport management platform. Its backend is built using Django and Django REST Framework, with PostgreSQL for persistent data storage.
I personally designed and implemented the database structure, particularly the relationships between companies, branches, users, vehicles, drivers, and trips.
The remaining backend modules were developed with assistance from ChatGPT and Google Antigravity.
The hardest part of the project was designing relationships that support multiple companies, branch operations, and interconnected fleet activities.
Key models link companies (`Company`), operational depots (`Branch`), user memberships (`CompanyMembership`), fleet assets (`Vehicle`), verified drivers (`DriverProfile`), and freight dispatches (`Trip`).
Future improvements include completing live SMS and WhatsApp delivery for Fleetora Release 1.1, expanding asynchronous background workers, and hardening production observability.

---

## 1. Project Overview

CargoFlow (branded as **Fleetora**) is a multi-tenant Software-as-a-Service (SaaS) fleet and transport operations backend paired with a React + TypeScript frontend. Each transport company manages its own isolated fleet, depot branches, driver compliance records, trip dispatches, fuel and expense ledgers, maintenance work orders, and subscription entitlements.

The backend enforces strict multi-tenant data isolation derived from server-side `CompanyMembership` records, role-based access control (RBAC) across seven operational personas, and relational integrity in PostgreSQL.

---

## 2. Key Features

- **Multi-Tenant Company & Branch Isolation**: Companies operate in isolated workspaces; branches (`hub_depot`, `branch_office`, `warehouse`, `service_center`) connect vehicles, drivers, memberships, and origin/destination trip legs.
- **Role-Based Access Control (7 Roles)**: Enforced server-side permissions for `superadmin`, `company_admin`, `dispatcher` / `manager`, `driver`, `accountant`, `maintenance`, and `viewer` (strictly read-only).
- **Fleet & Driver Compliance**: Vehicle registration management (`unique_vehicle_registration_per_company`), driver licence verification lifecycle (`pending_verification`, `verified`, `correction_required`, `rejected`, `decommissioned`), and statutory document expiry alerts with secure streaming (`DocumentStreamView`).
- **Trip Dispatch, Routes & Proof of Delivery (POD)**: Trip scheduling with overlapping vehicle/driver conflict detection, odometer progression checks (`start_trip`, `complete_trip`), multi-stop waypoints (`RouteStop`), custom commercial corridors (`CompanyRoute`) with OSRM/Haversine estimation, roadside incidents (`TripIncident`), and digital/photo POD capture (`ProofOfDelivery`).
- **Shipments & Public Tracking**: Customer directory (`Customer`), shipment tracking (`Shipment`), and token-based public consignment tracking (`/api/v1/trips/shipments/track/`) that omits internal financial and driver PII fields.
- **Financial & Fuel Management**: High-precision `DecimalField` expense tracking (`Expense`, `ExpenseCategory`), accountant approval/rejection workflows, fuel efficiency calculation (`FuelEntry` km/L and anomaly detection), revenue records (`RevenueRecord`), and CSV exports.
- **Preventive Maintenance**: Mileage and calendar schedules (`MaintenanceSchedule`), repair work orders (`MaintenanceRecord`) with vehicle availability sync, and status transition audit logs (`MaintenanceStatusLog`).
- **Notifications (RC1 Scope)**: In-app alerts and transactional email notifications (with Django console/logging fallback in development) are included in Release Candidate 1 (RC1). SMS (Twilio) and WhatsApp (Meta Cloud API) messaging remain deferred to **Fleetora Release 1.1** (scaffolded with console sandbox fallbacks).
- **Subscriptions & Entitlements**: Plan tier limits (`Plan`, `Subscription`, `Invoice`, `WebhookEvent`) enforcing vehicle, driver, and staff quotas alongside sandbox/test payment gateway hooks.

---

## 3. Technology Stack

- **Backend Framework**: Python 3.11+, Django 5.1+ / 5.2, Django REST Framework 3.15+
- **Authentication**: `djangorestframework-simplejwt` (JWT access/refresh tokens, refresh rotation, token blacklisting)
- **Database**: PostgreSQL (primary persistent storage) with SQLite local development option
- **API Documentation**: `drf-spectacular` (OpenAPI 3 schema, Swagger UI, ReDoc)
- **Filtering & Validation**: `django-filter`, custom DRF validators and binary magic-byte upload checks
- **Async / Caching (Optional in Local Dev)**: Celery 5.4, Redis 7 (`CELERY_TASK_ALWAYS_EAGER=True` by default in development)
- **Frontend (Companion SPA)**: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Leaflet

---

## 4. Project Architecture

```text
CargoFlow/
├── backend/
│   ├── config/
│   │   ├── settings/
│   │   │   ├── base.py          # Core DRF, JWT, middleware, CORS, upload & throttle settings
│   │   │   ├── development.py   # Local PostgreSQL/SQLite, eager Celery, console email fallback
│   │   │   └── production.py    # Strict SECRET_KEY, DEBUG=False, HTTPS/HSTS, Redis cache
│   │   ├── urls.py              # Root URL routing (/api/v1/..., /api/docs/, /healthz)
│   │   └── celery.py            # Celery worker & beat schedule configuration
│   └── apps/
│       ├── common/              # TimeStampedModel, BaseTenantModel, middleware, permissions, validators, exception handler
│       ├── accounts/            # Company, Branch, User, CompanyMembership, TeamInvitation, OTPVerification
│       ├── vehicles/            # Vehicle, VehicleDocument
│       ├── drivers/             # DriverProfile, DriverDocument
│       ├── trips/               # Customer, Trip, RouteStop, TripIncident, ProofOfDelivery, Shipment, CompanyRoute
│       ├── tracking/            # TrackingSession, LocationLog, live-map & trail endpoints
│       ├── financial/           # ExpenseCategory, Expense, RevenueRecord, FuelEntry, CSV export
│       ├── maintenance/         # MaintenanceSchedule, MaintenanceRecord, MaintenanceStatusLog
│       ├── documents/           # CompanyDocument, unified compliance expiry scanner & secure file streaming
│       ├── notifications/       # Notification, NotificationPreference, NotificationLog
│       ├── subscriptions/       # Plan, Subscription, Invoice, WebhookEvent, EntitlementService
│       ├── audit/               # AuditLog & log_audit_event helper
│       └── reports/             # Dashboard summaries, BI analytics, CSV exports
├── frontend/                    # React + TypeScript + Vite SPA
├── docs/                        # Deployment & operations documentation
└── scripts/                     # PostgreSQL backup and restore utilities
```

### Request Flow

1. **Middleware Layer**: `TenantContextMiddleware` prioritizes explicit `Authorization: Bearer <jwt>` headers over ambient browser session cookies and calls `resolve_tenant(request)` and `resolve_role(request)` against active `CompanyMembership` records.
2. **Permission Layer**: DRF views evaluate `IsTenantMember` or role-specific `RoleTenantPermission` subclasses (`IsCompanyAdmin`, `IsDispatcherOrAdmin`, `IsAccountantOrAdmin`, `IsMaintenanceOrAdmin`, `IsAuditorOrAdmin`, `CanManageShipments`, `IsSuperAdminUser`) at both view and object level.
3. **Validation & Persistence Layer**: Serializers enforce field validation, non-negative constraints, date ranges, and cross-company/cross-branch ownership before writing to PostgreSQL.

---

## 5. Database Design and Relationships

The database schema was designed around `TimeStampedModel` (UUID primary keys, `created_at`, `updated_at`) and `BaseTenantModel` (indexed `company` foreign key to `Company` with `on_delete=models.CASCADE`).

### Core Relationships

- **Company 1 ── \* Branch**: `Branch.company` (`CASCADE`, `related_name='branches'`), with `UniqueConstraint(fields=['company', 'code'])` so branch codes are unique per tenant. `Branch.manager` references `User` (`SET_NULL`).
- **User \* ── \* Company (via `CompanyMembership`)**: Supports multi-company membership with per-company `role`, active status (`is_active`), optional `branch` assignment (`SET_NULL`), and `unique_together = ('user', 'company')`.
- **Company / Branch 1 ── \* Vehicle**: `Vehicle` belongs to `Company` (`CASCADE`) and optionally to a `Branch` (`SET_NULL`, `related_name='vehicles'`) and preferred `DriverProfile` (`SET_NULL`, `related_name='assigned_vehicles'`), with `UniqueConstraint(fields=['company', 'registration_number'])`.
- **Company / Branch / User ── DriverProfile**: `DriverProfile` links optionally `OneToOneField` to `User` (`SET_NULL`), belongs to `Company` (`CASCADE`), optionally links to `Branch` (`SET_NULL`, `related_name='drivers'`), and enforces a conditional `UniqueConstraint` on `(company, license_number)` for non-empty licences.
- **Trip Relationships**: `Trip` links to `Company` (`CASCADE`), `Vehicle` (`PROTECT`, preventing deletion of vehicles with trip history), `DriverProfile` (`PROTECT`), `origin_branch` and `destination_branch` (`Branch`, `SET_NULL`, `related_name='originating_trips'` / `'destination_trips'`), and `Customer` (`SET_NULL`), with `UniqueConstraint(fields=['company', 'trip_number'])`.
- **Operational Child Models**:
  - `RouteStop`, `TripIncident`, and `ProofOfDelivery` cascade from `Trip`.
  - `Shipment` protects `Customer` (`PROTECT`) and optionally references `Trip`, pickup/delivery `RouteStop`, and `ProofOfDelivery`.
  - `Expense`, `FuelEntry`, `RevenueRecord`, `MaintenanceSchedule`, and `MaintenanceRecord` connect operational costs and servicing back to `Vehicle`, `DriverProfile`, `Trip`, and `Company`.

---

## 6. Authentication and Authorization

- **JWT Authentication**: Configured via `rest_framework_simplejwt.authentication.JWTAuthentication` with `Bearer` tokens, refresh token rotation, and server-side token blacklisting on `/api/v1/auth/logout/`.
- **Tenant Isolation**: Requests resolve the active tenant via `resolve_tenant(request)`. Users belonging to multiple companies can switch context using the `X-Company-ID` header, which is validated strictly against active `CompanyMembership` rows—forged or unauthorized company IDs return `403 Forbidden`.
- **Role Hierarchy & Boundaries**:
  - `superadmin`: Platform-level company administration (`/api/v1/accounts/admin/companies/`) and explicitly selected tenant inspection via `X-Company-ID`.
  - `company_admin`: Full company administration, company profile updates, driver licence verification, billing, and team management.
  - `dispatcher` / `manager`: Fleet dispatch, routes, trips, branches, and restricted team invitations (blocked from inviting or modifying `company_admin` or `superadmin` accounts).
  - `accountant`: Financial analytics, expense approvals/rejections, revenue records, subscriptions, and CSV exports.
  - `maintenance`: Maintenance schedules, work orders, and alert scans.
  - `driver`: Scoped strictly to own driver profile, assigned trips, incidents, PODs, own expenses/fuel entries, and assigned vehicle map telemetry.
  - `viewer` (Auditor): Strict read-only (`SAFE_METHODS`) access to tenant operational records and audit logs (`403 Forbidden` on any POST/PATCH/PUT/DELETE).

---

## 7. Input Validation and Error Handling

- **Structured Error Envelope**: `apps.common.exceptions.custom_exception_handler` standardizes API errors as JSON with `status`, `status_code`, `message`, and `errors`.
- **Database Integrity Protection**: Unhandled Django `ValidationError` and `IntegrityError` exceptions are intercepted in `custom_exception_handler`, logged safely server-side, and returned as `400 Bad Request` without exposing raw SQL statements or table names.
- **Validation Rules Enforced Across Endpoints**:
  - Required fields, unique-per-company identifiers (`trip_number`, `registration_number`, `branch.code`, `customer.name`, `tracking_number`, `route.name`, `category.code`), and email format validation.
  - Phone number validation (`7–15` numeric digits with optional `+`, spaces, or hyphens).
  - Numeric bounds: positive vehicle capacity, reasonable manufacturing year (`1950` to current year + 2), `0.00–5.00` driver rating, positive expense/revenue amounts, non-negative trip distances/weights/revenues and maintenance costs.
  - Coordinate range checks (`-90 <= latitude <= 90`, `-180 <= longitude <= 180`).
  - Date and odometer checks (`expiry_date >= issue_date`, `scheduled_arrival > scheduled_departure`, `end_odometer >= start_odometer`).
  - Cross-company relational validation preventing linking another company's `branch`, `manager`, `vehicle`, `driver`, `customer`, `category`, or `schedule`.
  - Binary magic-byte inspection and 2 MB limit on uploaded compliance documents (`PDF`, `JPG`, `JPEG`, `PNG`).

---

## 8. API Endpoints

Interactive OpenAPI/Swagger docs are served at `/api/docs/` and ReDoc at `/api/redoc/`.

| Module | Endpoint | Methods | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `/api/v1/health/` | `GET` | Liveness check |
| | `/api/v1/health/ready/` | `GET` | Database, cache/Redis, and storage readiness check |
| **Auth** | `/api/v1/auth/register/` | `POST` | Register company admin and organization |
| | `/api/v1/auth/login/` | `POST` | Obtain JWT access & refresh tokens (rate limited) |
| | `/api/v1/auth/logout/` | `POST` | Blacklist refresh token |
| | `/api/v1/auth/token/refresh/` | `POST` | Rotate/refresh JWT access token |
| | `/api/v1/auth/me/` | `GET, PATCH` | Retrieve or update authenticated user profile |
| | `/api/v1/auth/change-password/` | `POST` | Change password for authenticated user |
| | `/api/v1/auth/otp/request/` | `POST` | Request email OTP (rate limited) |
| | `/api/v1/auth/otp/verify/` | `POST` | Verify OTP code |
| | `/api/v1/auth/password-reset/` | `POST` | Reset password with verified OTP |
| **Accounts** | `/api/v1/accounts/companies/current/` | `GET, PATCH` | View or update active company profile |
| | `/api/v1/accounts/branches/` | `GET, POST` | List and create depot branches |
| | `/api/v1/accounts/branches/{id}/assign_vehicle/` | `POST` | Assign a company vehicle to a branch |
| | `/api/v1/accounts/team/members/` | `GET` | List company team members |
| | `/api/v1/accounts/team/invite/` | `POST` | Send role-restricted team invitation |
| | `/api/v1/accounts/team/invitations/` | `GET` | List pending company invitations |
| | `/api/v1/accounts/team/accept_invite/` | `POST` | Accept invitation token and create account |
| | `/api/v1/accounts/admin/companies/` | `GET, POST` | Superadmin platform tenant management |
| **Fleet** | `/api/v1/vehicles/` | `GET, POST` | List and register vehicles (plan-quota enforced) |
| | `/api/v1/vehicles/{id}/` | `GET, PATCH, DELETE` | Retrieve, update, or decommission vehicle |
| | `/api/v1/vehicles/documents/` | `GET, POST` | Manage vehicle compliance documents |
| | `/api/v1/drivers/` | `GET, POST` | List and create driver profiles (plan-quota enforced) |
| | `/api/v1/drivers/{id}/verify/` | `POST` | Company Admin licence verification |
| | `/api/v1/drivers/documents/` | `GET, POST` | Manage driver compliance documents |
| **Trips** | `/api/v1/trips/` | `GET, POST` | Schedule trips with conflict & compliance checks |
| | `/api/v1/trips/{id}/start_trip/` | `POST` | Start trip with odometer verification |
| | `/api/v1/trips/{id}/complete_trip/` | `POST` | Complete trip and reconcile vehicle odometer |
| | `/api/v1/trips/{id}/proof_of_delivery/` | `POST` | Record Proof of Delivery |
| | `/api/v1/trips/{id}/report_incident/` | `POST` | Report roadside delay/breakdown incident |
| | `/api/v1/trips/routes/` | `GET, POST` | Manage company commercial corridor routes |
| | `/api/v1/trips/customers/` | `GET, POST` | Manage company customers |
| | `/api/v1/trips/shipments/` | `GET, POST` | Manage freight shipments |
| | `/api/v1/trips/shipments/track/` | `GET` | Public consignment tracking via token |
| **Tracking** | `/api/v1/tracking/live-map/` | `GET` | Fleet positions (plan-entitlement checked) |
| | `/api/v1/tracking/locations/ingest/` | `POST` | Ingest GPS location point (rate limited) |
| | `/api/v1/tracking/trail/{vehicle_id}/` | `GET` | Vehicle location breadcrumb history |
| **Financial** | `/api/v1/financial/expenses/` | `GET, POST` | Submit and view expenses |
| | `/api/v1/financial/expenses/{id}/approve/` | `POST` | Approve expense (Accountant / Admin) |
| | `/api/v1/financial/fuel/` | `GET, POST` | Log refuelling entries & km/L efficiency |
| | `/api/v1/financial/analytics/` | `GET` | Revenue, expenses, margin, and cost/km metrics |
| | `/api/v1/financial/export/csv/` | `GET` | Download expenses CSV |
| **Maintenance** | `/api/v1/maintenance/schedules/` | `GET, POST` | Manage preventive maintenance schedules |
| | `/api/v1/maintenance/records/` | `GET, POST` | Manage maintenance work orders |
| | `/api/v1/maintenance/records/{id}/update-status/` | `POST` | Advance work-order state machine |
| **Documents** | `/api/v1/documents/` | `GET, POST` | Manage corporate compliance documents |
| | `/api/v1/documents/expiring/` | `GET` | Scan expiring vehicle, driver, and company docs |
| | `/api/v1/documents/stream/{category}/{doc_id}/` | `GET` | Authenticated tenant-isolated file preview/download |
| **Notifications & Audit** | `/api/v1/notifications/` | `GET` | List role-scoped notifications |
| | `/api/v1/audit/` | `GET` | Read-only audit trail (Auditor / Admin) |
| **Reports** | `/api/v1/reports/dashboard/` | `GET` | Consolidated executive & operations KPIs |
| | `/api/v1/reports/business_intelligence/` | `GET` | Monthly trends and corridor profitability |
| | `/api/v1/reports/export/trips/` | `GET` | Export trips CSV (also `/fuel/`, `/profitability/`, `/drivers/`) |
| **Billing** | `/api/v1/subscriptions/plans/` | `GET` | Public active subscription plans |
| | `/api/v1/subscriptions/current/` | `GET` | Active company subscription and usage |

---

## 9. Installation and Setup (Windows)

### Prerequisites

- Python 3.11 or 3.12
- PostgreSQL 15+ (or 16 / 18)
- Git
- Node.js 18+ (only needed if running the React frontend)

### Setup Steps

```powershell
# 1. Clone the repository
git clone <repository-url>
cd CargoFlow

# 2. Create and activate a Python virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 3. Install backend dependencies
pip install -r backend\requirements.txt

# 4. Create local environment file from the template
copy backend\.env.example backend\.env
```

---

## 10. Environment Variables

Configure `backend\.env` before running migrations. Never commit `.env` files or real credentials to Git.

Key variables defined in `backend/.env.example`:

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `DJANGO_ENV` | Selects `development` or `production` settings | `development` |
| `DEBUG` | Enables debug mode locally (`False` in production) | `True` |
| `SECRET_KEY` | Django cryptographic signing key (min 32 chars in prod) | Local dev key in `.env.example`; replace in prod |
| `ALLOWED_HOSTS` | Comma-separated hostnames | `localhost,127.0.0.1` |
| `DATABASE_URL` | PostgreSQL connection string (or `sqlite:///db.sqlite3`) | `postgres://<db_user>:<db_password>@localhost:5432/fleetora_dev` |
| `CORS_ALLOWED_ORIGINS` | Allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `EMAIL_BACKEND` | Email backend (`console` fallback or `smtp`) | `django.core.mail.backends.console.EmailBackend` |
| `OSRM_BASE_URL` | OpenStreetMap OSRM route estimation service | `https://router.project-osrm.org` |

---

## 11. Database Setup and Migrations

### Configure PostgreSQL

Using `psql` (or pgAdmin), create a dedicated database and user for local development:

```sql
CREATE USER fleetora_user WITH PASSWORD 'your_local_db_password';
CREATE DATABASE fleetora_dev OWNER fleetora_user;
```

Set `DATABASE_URL` in `backend\.env`:

```env
DATABASE_URL=postgres://fleetora_user:your_local_db_password@localhost:5432/fleetora_dev
```

### Apply Migrations & Create a Local Account

```powershell
# Apply all Django migrations
.\.venv\Scripts\python.exe backend\manage.py migrate

# Verify project configuration
.\.venv\Scripts\python.exe backend\manage.py check

# Create a local platform superuser interactively
.\.venv\Scripts\python.exe backend\manage.py createsuperuser
```

To create a regular company admin and organization via the API, send a `POST` request to `/api/v1/auth/register/` with your own chosen email and password.

---

## 12. Running the Development Server

```powershell
# Start Django backend API on port 8000
.\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8000
```

- API Base URL: `http://127.0.0.1:8000/api/v1/`
- Swagger UI: `http://127.0.0.1:8000/api/docs/`
- Health Check: `http://127.0.0.1:8000/api/v1/health/`

*(Optional frontend dev server: `cd frontend && npm install && npm run dev` on `http://localhost:5173`.)*

---

## 13. Running Automated Tests

Run the backend test suite using Django's test runner:

```powershell
.\.venv\Scripts\python.exe backend\manage.py test apps
```

Or run targeted validation/security test modules:

```powershell
.\.venv\Scripts\python.exe backend\manage.py test apps.common.tests_evaluation_validation
```

> **Note on PostgreSQL test storage**: Running the full test suite creates a temporary PostgreSQL test database (`test_fleetora_dev`). Ensure sufficient free disk space (at least several GB) on the drive hosting your PostgreSQL data directory; low disk space can cause `psycopg2.errors.DiskFull` errors unrelated to application logic.

---

## 14. Example API Request and Response

### Create Vehicle (`POST /api/v1/vehicles/`)

**Authentication Header:**

```http
Authorization: Bearer <your_jwt_access_token>
Content-Type: application/json
```

*(Multi-tenant users with multiple company memberships may also pass `X-Company-ID: <company_uuid>`.)*

#### Valid Request Body (`201 Created`)

```json
{
  "registration_number": "MH-12-AB-1234",
  "make": "Tata",
  "model_name": "Signa 4825",
  "year": 2024,
  "vehicle_type": "heavy_truck",
  "fuel_type": "diesel",
  "capacity_tonnes": "25.00",
  "odometer": 12500,
  "branch": "f4881033-996a-464d-8451-bf30a16b17da"
}
```

#### Successful JSON Response (`201 Created`)

```json
{
  "id": "c0ee3c9c-8c7a-4951-b971-951607c52560",
  "registration_number": "MH-12-AB-1234",
  "make": "Tata",
  "model_name": "Signa 4825",
  "year": 2024,
  "vehicle_type": "heavy_truck",
  "vehicle_type_display": "Heavy Duty Truck",
  "fuel_type": "diesel",
  "capacity_tonnes": "25.00",
  "odometer": 12500,
  "status": "available",
  "status_display": "Available",
  "branch": "f4881033-996a-464d-8451-bf30a16b17da",
  "branch_name": "Mumbai Depot",
  "preferred_driver": null,
  "has_gps": true,
  "last_latitude": null,
  "last_longitude": null,
  "last_location_time": null,
  "is_active": true,
  "documents": [],
  "created_at": "2026-12-10T14:18:51.399091Z",
  "updated_at": "2026-12-10T14:18:51.399091Z"
}
```

#### Invalid Input Request Body (`400 Bad Request`)

```json
{
  "registration_number": "MH-12-ERR-1",
  "make": "Tata",
  "model_name": "Signa 4825",
  "year": 1890,
  "capacity_tonnes": "-5.00"
}
```

#### Error JSON Response (`400 Bad Request`)

```json
{
  "status": "error",
  "status_code": 400,
  "message": "An error occurred during request processing.",
  "errors": {
    "year": [
      "Vehicle manufacturing year must be between 1950 and 2028."
    ],
    "capacity_tonnes": [
      "Vehicle capacity must be greater than zero."
    ]
  }
}
```

---

## 15. AI Tools Disclosure

In the interest of academic and technical transparency:

- **My Personal Contribution**: I personally designed and implemented the PostgreSQL/Django database schema, domain entities, foreign keys, unique constraints, indexes, and multi-company/branch relational model linking `Company`, `Branch`, `User`, `CompanyMembership`, `Vehicle`, `DriverProfile`, and `Trip`.
- **AI Assistance Used**: **ChatGPT** and **Google Antigravity** were used to assist in generating, refactoring, and debugging the remaining backend API views, serializers, permission utilities, automated tests, and documentation.

---

## 16. Current Limitations

- **SMS & WhatsApp Messaging**: Live Twilio SMS and Meta WhatsApp delivery are deferred to **Fleetora Release 1.1**. In RC1, email notifications are supported (with Django console/logging fallback in local development), while SMS and WhatsApp providers default to console simulation (`ConsoleSMSProvider`, `ConsoleWhatsAppProvider`).
- **Payment Gateways**: Razorpay and Stripe integrations run in sandbox/test configuration unless live merchant credentials and webhook secrets are supplied.
- **Background Workers in Local Dev**: Celery runs synchronously (`CELERY_TASK_ALWAYS_EAGER=True`) in development without requiring a local Redis server.
- **OpenAPI Schema Hints**: `manage.py spectacular --validate` reports minor non-blocking schema type-hint warnings on custom `APIView` classes (`PlatformAdminCompanySerializer` method fields and document streaming views).

---

## 17. Future Improvements

- Complete production SMS (Twilio) and WhatsApp Business Cloud API delivery pipelines for **Fleetora Release 1.1**.
- Add full Celery + Redis asynchronous task execution and periodic Beat worker deployment in staging/production.
- Add explicit `@extend_schema_field` annotations across remaining `SerializerMethodField` properties for zero-warning OpenAPI schema generation.
- Expand branch-level access scoping (allowing branch managers to be restricted strictly to their assigned depot assets).
