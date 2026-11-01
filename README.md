# CargoFlow (Fleetora) — Fleet & Transport Management SaaS

> **Tagline**: *Move Smarter.*  
> **Repository**: `CargoFlow` | **Platform Brand**: `Fleetora`  
> An enterprise-grade, multi-tenant fleet and transport management SaaS platform engineered with Django REST Framework, PostgreSQL, and React + TypeScript + Tailwind CSS.

---

## Architecture Overview

```mermaid
flowchart TD
    Client["React 19 + TypeScript + Vite SPA<br/>(Tailwind v4 • Leaflet Maps • TanStack Query)"]
    API["Django 5.2 REST Framework Gateway<br/>(SimpleJWT • Tenant Isolation • drf-spectacular)"]
    
    subgraph Data Layer
        DB[(PostgreSQL 16 / SQLite)]
        Cache[(Redis 7)]
    end

    subgraph Async Workers
        Worker["Celery Worker<br/>(GPS Ingestion & Notifications)"]
        Beat["Celery Beat<br/>(Statutory Expiry Scans)"]
    end

    Client -->|REST & JWT Auth| API
    Client -->|Browser Geolocation| API
    API --> DB
    API --> Cache
    Worker --> Cache
    Worker --> DB
    Beat --> Cache
```

---

## Key Features

1. **Strict Multi-Tenant SaaS Isolation**: Each transport company operates inside an isolated workspace. All API queries strictly derive the active tenant context from authenticated user memberships—client-supplied IDs are never trusted.
2. **Role-Based Portals & Dashboards (7 Roles)**:
   - **Platform Superadmin**: SaaS telemetry, tenant company approvals, subscription MRR analytics, platform audit logs.
   - **Company Admin / Owner**: Full executive control, fleet capacity, revenue/cost charts, user invites, plan upgrades.
   - **Manager / Dispatcher**: Operations dispatch desk, trip scheduling, driver & truck assignment, delayed-trip warnings.
   - **Driver (Mobile-First)**: Responsive touch UI for Android, start/complete trip workflows, odometer verification, roadside incident reporting, expense submission, and live GPS streaming.
   - **Accountant / Finance**: Multi-category expense ledger, one-click approvals/rejections, decimal profitability analysis, CSV ledger export.
   - **Maintenance Staff**: Preventive maintenance schedules, emergency repair work orders, parts/labor tracking, vehicle downtime metrics.
   - **Auditor / Viewer**: Read-only statutory compliance explorer, vehicle and driver records.
3. **Open-Source Interactive GPS Tracking (Leaflet & OpenStreetMap)**:
   - Zero dependency on expensive paid map APIs (Google Maps).
   - Real-time fleet map with custom color-coded status markers (Live GPS, Simulated Stream, Stale GPS, Parked/Offline).
   - Historical breadcrumb trail playback for completed and active trips.
   - Live location ingestion supporting driver mobile GPS or simulation steps along NH48.
4. **Trip State Machine & Odometer Validation**:
   - Strict transition rules: `SCHEDULED` ➔ `ASSIGNED` ➔ `IN_PROGRESS` ➔ `COMPLETED` (or `DELAYED` / `CANCELLED`).
   - Validates that starting odometer is not less than the vehicle's last recorded odometer, and ending odometer is not less than the starting odometer.
5. **Exact Decimal Financial Intelligence**:
   - High-precision monetary fields (`DecimalField(max_digits=12, decimal_places=2)`) across revenue records, expenses, and service costs.
   - Automated net profit calculation (`Revenue - Expenses`) and trip-level cost per kilometer metrics.
6. **Statutory Document & Expiry Scanner**:
   - Unified compliance center scanning vehicle RCs, insurance certificates, fitness permits, and driver licenses.
   - Real-time alert highlights for documents expiring in ≤30 days or already expired.
8. **Fuel & Mileage Optimization**:
   - Consecutive odometer-linked refuelling records (`FuelEntry`) calculating exact km/L fuel economy and unit cost/km.
   - Intelligent consumption anomaly scanner flagging suspicious drains or data entry errors (<2.2 or >8.0 km/L) with automatic ledger expense sync.
9. **Multi-Branch & Depot Management**:
   - Topology management for central hubs (`hub_depot`), branch offices, fulfillment warehouses, and maintenance service centers.
   - Location-specific parking/dock capacities, branch managers, and vehicle/driver/trip depot assignments.
10. **Centralized Multi-Channel Notification Dispatcher**:
   - Provider abstractions for SMTP Email, Twilio SMS (`ConsoleSMSProvider` fallback), and Meta WhatsApp Business Cloud API (`ConsoleWhatsAppProvider` fallback).
   - Per-user notification preferences with auditable delivery status logs and retry engine.
11. **Payment Gateway Readiness & Idempotent Webhooks**:
   - Support for Razorpay and Stripe with webhook signature verification, replay attack prevention, and automatic invoice reconciliation.
12. **Enterprise Business Intelligence & Multidimensional Analytics**:
   - Comprehensive executive BI matrix: monthly revenue vs expenses, corridor profitability, driver performance scorecards, customer volume & SLA compliance.
   - 4 direct one-click CSV export endpoints for Trips, Fuel Logs, Corridor Profitability, and Driver Scorecards.
13. **Production Security Hardening & Observability**:
   - Modular settings (`base.py`, `development.py`, `production.py`) enforcing `DEBUG=False` in production, non-wildcard `ALLOWED_HOSTS`, and strong `SECRET_KEY` validation.
   - DRF `ScopedRateThrottle` on login, OTP, GPS stream ingestion, and public tracking endpoints.
   - Binary magic byte validation for document uploads (`.pdf`, `.jpg`, `.png` signature verification up to 5MB).
   - Sensitive data masking in logs (`SensitiveDataFilter`) redacting tokens, passwords, OTPs, and secrets.
   - Container liveness probe (`/api/v1/health/`) and deep readiness probe (`/api/v1/health/ready/` measuring DB, Redis, and disk write latency).
   - Automated PostgreSQL backup & restore scripts (`scripts/backup_db.sh`, `scripts/restore_db.sh`, `scripts/backup_db.ps1`) with SHA-256 checksums and 14-day retention.
   - Celery Beat scheduled tasks for daily preventive maintenance, statutory document scans, subscription renewals, invoice reconciliation, and notification retries.
   - Comprehensive operations manual: [docs/DEPLOYMENT_GUIDE.md](file:///docs/DEPLOYMENT_GUIDE.md).
14. **Global Multilingual Interface**:
   - Native language switching across **English**, **Hindi (हिन्दी)**, and **Marathi (मराठी)**.
   - Accessible top-bar language selector directly beside the notification bell.
   - Per-user database persistence in PostgreSQL (`preferred_language` on `User` model, synchronized with `/api/v1/auth/me/`).
   - Regional Indian numbering (`en-IN`, `hi-IN`, `mr-IN`), currency formatting (`₹`), and complete business data identifier preservation.

---

## Real User Accounts & Dedicated Role Portals

Fleetora operates strictly on genuine, individual user accounts. Demo role-switching and local role manipulation have been removed. Every role logs in using authentic credentials and accesses only their designated role portal and company workspace.

Seeded test accounts configured with the standard credential: **`Fleetora@2026`**

| Role | Email | Key Capabilities |
| :--- | :--- | :--- |
| **Superadmin** | `superadmin@fleetora.app` | Global SaaS overview, registered tenants, platform MRR |
| **Company Admin** | `admin@apexlogistics.in` | Executive dashboard, fleet management, billing, plans |
| **Dispatcher** | `dispatcher@apexlogistics.in` | Operations center, trip scheduling, live tracking |
| **Driver** | `driver@apexlogistics.in` | Mobile dashboard, trip execution, GPS sharing, expenses |
| **Accountant** | `finance@apexlogistics.in` | Expense ledger, approvals, profit analytics, CSV export |
| **Maintenance** | `maintenance@apexlogistics.in` | Workshop work orders, service schedules, downtime |
| **Auditor** | `auditor@apexlogistics.in` | Read-only compliance scanner, document audits |

> **Security & Identity**: Authentication is managed with SimpleJWT, featuring refresh token rotation, `/api/v1/auth/logout/` token blacklisting, single-use email OTP password recovery, profile management (`/profile`), and strict multi-tenant boundary checks.

---

## Local Development Quickstart

### Prerequisites
- Python 3.11+ (Python 3.12 recommended)
- Node.js 18+ & npm
- Git

### 1. Backend Setup

```bash
# Clone repository
git clone <repo-url>
cd CargoFlow

# Set up virtual environment
python -m venv .venv
.\.venv\Scripts\activate   # Windows PowerShell
# source .venv/bin/activate # Linux / macOS

# Install backend dependencies
pip install -r backend/requirements.txt

# Configure environment
copy backend\.env.example backend\.env

# Run database migrations
python backend/manage.py migrate

# Seed multi-tenant demo data
python backend/manage.py seed_demo_data

# Start Django API server
python backend/manage.py runserver 8000
```

The Django REST API will run at `http://localhost:8000/api/v1/`.  
Interactive Swagger documentation is available at `http://localhost:8000/api/docs/`.

### 2. Frontend Setup

```bash
# In a separate terminal
cd frontend

# Install frontend dependencies
npm install

# Start Vite dev server
npm run dev
```

The React frontend application will launch at `http://localhost:5173`.

---

## Production Deployment with Docker Compose

To spin up the entire production stack (PostgreSQL 16, Redis 7, Django Gunicorn backend with health checks, Celery worker & beat, and Nginx React SPA) in a single command:

```bash
docker compose up -d --build
```

- **Frontend Application**: `http://localhost:3000`
- **Django REST API**: `http://localhost:8000/api/v1/`
- **Liveness Health Probe**: `http://localhost:8000/api/v1/health/`
- **Deep Readiness Probe**: `http://localhost:8000/api/v1/health/ready/`
- **Interactive Swagger Docs**: `http://localhost:8000/api/docs/`
- **Django Admin**: `http://localhost:8000/admin/`

For comprehensive deployment instructions, database connection pooling, automated backup cron jobs, and external provider credentials, see [DEPLOYMENT_GUIDE.md](file:///docs/DEPLOYMENT_GUIDE.md).

---

## Running Automated Tests

Run the full automated test suite verifying tenant isolation, role-based authorization, trip state transitions, financial profitability, compliance scanning, live GPS telemetry, subscription limits, security headers, file upload binary validation, and JWT authentication across all 13 SaaS apps:

```bash
.\.venv\Scripts\python.exe backend\manage.py test apps
```

**Result**: 68/68 tests passing (100% pass rate, 0 failures, 0 skipped).

---

## API Endpoints Overview

| Category | Endpoint | Methods | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `/api/v1/health/` | `GET` | Lightweight liveness probe for orchestrators |
| | `/api/v1/health/ready/` | `GET` | Deep readiness probe (DB query, Redis ping, disk write) |
| **Auth** | `/api/v1/auth/login/` | `POST` | Authenticate and obtain JWT access & refresh tokens (rate limited) |
| | `/api/v1/auth/refresh/` | `POST` | Refresh expired access token |
| | `/api/v1/auth/register/` | `POST` | Tenant registration with 30-day trial creation |
| | `/api/v1/auth/request-otp/` | `POST` | Request password reset OTP (rate limited) |
| | `/api/v1/auth/verify-otp/` | `POST` | Verify OTP and reset password |
| | `/api/v1/auth/me/` | `GET` | Retrieve authenticated user profile and company context |
| | `/api/v1/auth/invitations/` | `GET, POST` | Invite company dispatchers, drivers, or accountants |
| **Fleet** | `/api/v1/vehicles/` | `GET, POST` | List and register fleet vehicles (quota enforced) |
| | `/api/v1/vehicles/{id}/` | `GET, PATCH, DELETE` | Vehicle details and decommissioning |
| | `/api/v1/drivers/` | `GET, POST` | Driver profiles and license registration |
| | `/api/v1/branches/` | `GET, POST` | Multi-branch and depot hub management |
| **Trips** | `/api/v1/trips/` | `GET, POST` | Trip dispatch scheduling with conflict detection |
| | `/api/v1/trips/{id}/start_trip/` | `POST` | Start trip with odometer validation |
| | `/api/v1/trips/{id}/complete_trip/` | `POST` | Complete trip with end odometer validation |
| | `/api/v1/trips/{id}/report_incident/`| `POST` | Report delays, breakdowns, or route incidents |
| | `/api/v1/trips/{id}/stops/` | `GET, POST` | Multi-stop corridor route management |
| | `/api/v1/trips/{id}/submit_pod/` | `POST` | Digital Proof of Delivery with signature & receiver |
| | `/api/v1/shipments/track/` | `GET` | Public tracking by secure consignment token |
| **Tracking** | `/api/v1/tracking/live-map/` | `GET` | Live telemetry positions for all company vehicles |
| | `/api/v1/tracking/locations/ingest/`| `POST` | Ingest real or simulated GPS coordinates (rate limited) |
| | `/api/v1/tracking/simulate-step/` | `POST` | Advance simulated truck movement along NH48 |
| | `/api/v1/tracking/trail/{vehicle_id}/` | `GET` | Historical GPS breadcrumb trail |
| **Financial**| `/api/v1/financial/expenses/` | `GET, POST` | Expense ledger with binary file validation |
| | `/api/v1/financial/expenses/{id}/approve/` | `POST` | Approve submitted expense |
| | `/api/v1/financial/fuel-entries/` | `GET, POST` | Refuelling log with automatic km/L and anomaly scan |
| | `/api/v1/financial/export/csv/` | `GET` | Download full financial CSV export |
| | `/api/v1/financial/export/fuel-csv/` | `GET` | Download fuel economy CSV log |
| **Billing** | `/api/v1/subscriptions/current/` | `GET` | View current plan usage and limits |
| | `/api/v1/subscriptions/upgrade/` | `POST` | Upgrade subscription tier |
| | `/api/v1/subscriptions/webhook/razorpay/` | `POST` | Idempotent Razorpay webhook listener |
| | `/api/v1/subscriptions/webhook/stripe/` | `POST` | Replay-protected Stripe webhook listener |
| **Docs** | `/api/v1/documents/expiring/` | `GET` | Unified compliance scanner for expiring certificates |
| **BI & KPIs**| `/api/v1/reports/kpis/` | `GET` | Executive dashboard KPI summary |
| | `/api/v1/reports/bi/` | `GET` | Multidimensional business intelligence matrix |
| | `/api/v1/reports/export/corridor-profitability-csv/` | `GET` | Corridor profitability CSV report |
| | `/api/v1/reports/export/driver-performance-csv/` | `GET` | Driver scorecards CSV report |
