# CargoFlow (Fleetora) — Production Deployment & Operations Guide

> **Platform Brand**: Fleetora  
> **Repository**: `CargoFlow`  
> **Target Environment**: Production Linux (Debian/Ubuntu/RHEL) / Docker Engine / Kubernetes / Cloud VM (AWS, GCP, DigitalOcean, Azure)  
> **Last Updated**: October 2026 — Phase 17 Production Readiness & Security Hardening  

---

## 1. Production Architecture & Topology

Fleetora is engineered with a horizontally scalable, multi-tenant micro-architecture adhering to 12-factor cloud-native application standards.

```mermaid
flowchart TD
    subgraph Ingress & Edge Layer
        Internet((Clients & Mobile Drivers)) -->|HTTPS / WSS| Nginx[Nginx Reverse Proxy<br/>Port 80/443 TLS Termination<br/>Gzip • Static Cache • Rate Limiting]
    end

    subgraph Container Network [Docker / VPC]
        Nginx -->|Proxy Pass /api/| Web[Django 5.2 / Gunicorn WSGI<br/>Unprivileged 'appuser' UID 1000<br/>Port 8000]
        Nginx -->|Static / Media| Volumes[Persistent Shared Volumes<br/>static_volume • media_volume]
        
        Web --> PG[(PostgreSQL 16 Enterprise<br/>Port 5432 • Conn Pooling<br/>B-Tree & Composite Indexes)]
        Web --> Redis[(Redis 7 In-Memory Cache<br/>Port 6379 • Task Broker)]

        Worker[Celery Asynchronous Worker<br/>GPS Ingestion • Delivery Retries] --> Redis
        Worker --> PG
        
        Beat[Celery Beat Scheduler<br/>Recurring Statutory & Renewal Scans] --> Redis
    end

    subgraph External Cloud Services
        Web -.->|SMTP TLS 587| SendGrid[SendGrid / AWS SES]
        Worker -.->|REST API| Twilio[Twilio SMS Gateway]
        Worker -.->|Cloud Graph API| Meta[Meta WhatsApp Business API]
        Web -.->|Webhooks & Charges| Razorpay[Razorpay & Stripe]
        Web -.->|Route Matrix| OSRM[OSRM Routing Server]
    end
```

### Component Roles & Responsibilities

| Service | Technology | Role | Failover / Redundancy |
| :--- | :--- | :--- | :--- |
| **Edge / Proxy** | Nginx 1.25+ Alpine | TLS termination, HTTP/2, Brotli/Gzip compression, static assets caching (`1y immutable`), security headers. | Active-passive HAProxy / Cloud Load Balancer |
| **API Backend** | Python 3.12, Gunicorn, Django 5.2 | REST Framework endpoints, multi-tenant enforcement, JWT authentication, decimal financial logic. | Multiple Gunicorn workers across replicated containers |
| **Async Worker** | Celery 5.4 | Asynchronous GPS location stream ingestion, multi-channel notification dispatch, webhook retries. | Horizontally scalable Celery worker pods |
| **Scheduler** | Celery Beat | Periodic tasks (06:00 UTC maintenance scans, 07:00 UTC document expiry scans, 08:00 UTC subscription renewal alerts). | Single active master with lock |
| **Broker / Cache** | Redis 7 Alpine | Celery message broker, Django query caching, rate-limiting counters. | Redis Sentinel or AWS ElastiCache |
| **Primary Database** | PostgreSQL 16 Alpine | Relational storage, tenant schema isolation, composite indices, connection pooling (`CONN_MAX_AGE=600`). | Read replicas + automated PITR WAL archiving |

---

## 2. Production Security Hardening

Fleetora enforces a zero-trust, defense-in-depth security model across the entire application stack:

### A. Environment Configuration & Secrets Management
- **Settings Dispatcher**: `DJANGO_ENV=production` automatically activates `config.settings.production`.
- **Strict `SECRET_KEY` Enforcement**: Startup will **immediately fail with `ImproperlyConfigured`** if `SECRET_KEY` is missing, blank, insecure, or equals development defaults. Minimum length is 50 characters with high entropy.
- **Allowed Hosts Prohibition**: Wildcards (`*`) in `ALLOWED_HOSTS` are strictly prohibited in production mode.
- **`DEBUG=False`**: Django interactive debug screens, stack traces, and local traceback endpoints are completely disabled.

### B. Transport & Cookie Security
- **Strict HTTPS / SSL**: All HTTP requests are automatically redirected to HTTPS (`SECURE_SSL_REDIRECT=True`).
- **HTTP Strict Transport Security (HSTS)**: `SECURE_HSTS_SECONDS=31536000` (1 year), `SECURE_HSTS_INCLUDE_SUBDOMAINS=True`, `SECURE_HSTS_PRELOAD=True`.
- **Hardened Cookies**: `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, `SESSION_COOKIE_HTTPONLY=True`, `SESSION_COOKIE_SAMESITE='Lax'`.
- **Custom Security Headers (`SecurityHeadersMiddleware`)**:
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`
  - `X-Frame-Options: DENY` (and Nginx `SAMEORIGIN`)

### C. Rate Limiting & Denial-of-Service Protection
Fleetora integrates Django REST Framework `ScopedRateThrottle` across sensitive and public endpoints:
- `auth_login`: **5 requests/minute** (brute-force defense)
- `auth_otp`: **3 requests/minute** (OTP exhaustion defense)
- `tracking_ingest`: **120 requests/minute** per driver/vehicle (prevents GPS flooding)
- `public_tracking`: **30 requests/minute** per IP (prevents public tracking scraping)
- `anon`: **60 requests/minute** across anonymous endpoints
- `user`: **1000 requests/minute** across authenticated user sessions

### D. Binary Magic Byte File Upload Validation
User-uploaded files (RC copies, driver licenses, insurance policies, maintenance invoices, expense receipts) pass strict validation before hitting disk:
- **Max Document File Size**: 2 MB (`MAX_UPLOAD_SIZE = 2 * 1024 * 1024` in `validate_document_file`; Django in-memory buffer limit `FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024`).
- **Allowed Extensions**: `.pdf`, `.jpg`, `.jpeg`, `.png`.
- **Binary Magic Byte Inspection**: File headers are inspected for true binary signatures:
  - PDF: `%PDF-` (`0x25 0x50 0x44 0x46 0x2D`)
  - JPEG: `0xFF 0xD8 0xFF`
  - PNG: `\x89PNG\r\n\x1a\n` (`0x89 0x50 0x4E 0x47`)
  *Executable files disguised with `.png` or `.pdf` extensions are rejected with HTTP 400 `ValidationError`.*

### E. Sensitive Data Masking in Logs
The custom `SensitiveDataFilter` intercepts all log records before output:
- Redacts authorization headers, JWT Bearer tokens, passwords, OTP codes, credit card numbers, webhook secrets, and private API keys to `[REDACTED]`.
- Enforces GDPR and statutory compliance for production audit logs.

### F. Multi-Tenant IDOR Protection
- Client-supplied `company_id` parameters are never trusted.
- The active tenant company is derived directly from `request.user.memberships.filter(is_active=True).first().company`.
- Every model queryset automatically restricts data access to `company=active_tenant`.

---

## 3. Database Strategy, Connection Pooling & Indexing

### PostgreSQL Connection Pooling
Production settings configure persistent database connections to eliminate per-request TCP/TLS handshake latency:
- `CONN_MAX_AGE = 600` (Connections persist for up to 10 minutes).
- `CONN_HEALTH_CHECKS = True` (Verifies connection integrity before reusing existing sockets, preventing stale connection exceptions).

### Performance Index Matrix
The database schema includes composite and targeted B-Tree indexes on all frequently filtered and joined columns:

| Model | Indexed Columns | Query Purpose |
| :--- | :--- | :--- |
| **`Trip`** | `[company, status]`, `[company, scheduled_start]`, `tracking_token` | Operational dispatch board, public tracking lookup, date-range reports. |
| **`Vehicle`** | `[company, status]`, `registration_number` | Fleet capacity filtering, unique lookup. |
| **`DriverProfile`** | `[company, is_available]`, `license_number` | Driver assignment selector, statutory compliance. |
| **`Expense`** | `[company, status]`, `[company, expense_date]` | Accountant approvals queue, monthly financial analytics. |
| **`FuelEntry`** | `[company, vehicle]`, `[company, entry_date]` | Fleet mileage trends, vehicle km/L calculation. |
| **`MaintenanceSchedule`** | `[company, is_active]`, `next_due_date` | Celery Beat 06:00 UTC daily preventive scan. |
| **`MaintenanceRecord`** | `[company, status]` | Workshop work orders, downtime calculations. |
| **`CompanyDocument`** | `[company, expiry_date]` | Celery Beat 07:00 UTC daily compliance scan. |
| **`Notification`** | `[company, user, is_read]`, `created_at` | Notification bell dropdown, unread count badge. |
| **`NotificationLog`** | `[status, retry_count]`, `[channel, status]` | Celery retry worker (15-min scan for status='FAILED'). |
| **`Subscription`** | `[company, status]`, `current_period_end` | Celery Beat 08:00 UTC renewal alert scan. |
| **`Invoice`** | `[company, status]`, `created_at` | Celery Beat hourly pending invoice reconciliation. |

---

## 4. Automated Backup & Disaster Recovery Strategy

### Automated Backup Script (`scripts/backup_db.sh`)
- Performs atomic compressed database dumps using `pg_dump -Fc` piped through `gzip -9`.
- Generates a cryptographically secure `SHA256` checksum file for every backup.
- Automatically purges backups older than 14 days according to the retention policy.

```bash
# Setup daily cron job on production host (runs daily at 02:00 AM UTC):
crontab -e
# Add the following entry:
0 2 * * * /bin/bash /opt/cargoflow/scripts/backup_db.sh >> /var/log/fleetora_backups.log 2>&1
```

For Windows production hosts, use the equivalent PowerShell script:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup_db.ps1
```

### Complete Disaster Recovery Restore Procedure (`scripts/restore_db.sh`)
To restore a backup into a fresh or existing database:

1. Locate the backup file and verify checksum integrity:
   ```bash
   cd /var/backups/fleetora
   sha256sum -c cargoflow_backup_20261030_020000.sql.gz.sha256
   ```
2. Execute the interactive restore script:
   ```bash
   export DB_NAME="cargoflow_prod"
   export DB_USER="cargoflow_user"
   export DB_HOST="localhost"
   export DB_PORT="5432"
   export PGPASSWORD="your_secure_db_password"

   /bin/bash /opt/cargoflow/scripts/restore_db.sh /var/backups/fleetora/cargoflow_backup_20261030_020000.sql.gz
   ```
3. Run post-restore verification:
   ```bash
   python backend/manage.py migrate --noinput
   curl -f http://localhost:8000/api/v1/health/ready/
   ```

---

## 5. Background Jobs & Celery Beat Schedule

Fleetora uses Celery Beat to manage automated maintenance, compliance, and billing jobs. All tasks include built-in deduplication to prevent alert spam:

| Task Name | Cron Schedule | Task Path | Purpose & Deduplication |
| :--- | :--- | :--- | :--- |
| **`check-maintenance-schedules-daily`** | Daily at 06:00 UTC | `apps.maintenance.tasks.check_maintenance_schedules_task` | Compares vehicle odometer and date against active schedules. Deduplicates within 24 hours. |
| **`check-document-expiries-daily`** | Daily at 07:00 UTC | `apps.documents.tasks.check_document_expiries_task` | Scans vehicle RCs, insurance, permits, and driver licenses expiring within 30 days. Deduplicates within 24 hours. |
| **`check-subscription-renewals-daily`** | Daily at 08:00 UTC | `apps.subscriptions.tasks.check_subscription_renewals_task` | Sends renewal reminders for subscriptions expiring within 7 days. Deduplicates within 48 hours. |
| **`reconcile-pending-invoices-hourly`** | Hourly at minute :15 | `apps.subscriptions.tasks.reconcile_pending_invoices_task` | Checks pending invoices older than 24 hours and marks unpaid/abandoned items as expired. |
| **`retry-failed-notifications-periodic`** | Every 15 minutes | `apps.notifications.tasks.retry_failed_notifications_task` | Queries `NotificationLog` for failed dispatches (`retry_count < 3`) and retries delivery. |

---

## 6. External Provider Integration Guide

Fleetora seamlessly toggles between **Live Production Gateways** and **Sandbox/Simulated Providers** based on environment variables:

### 1. SMTP Email Notification Provider
- **Production Setup**: Set `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`, `EMAIL_HOST=smtp.sendgrid.net` (or Postmark/SES), `EMAIL_PORT=587`, `EMAIL_USE_TLS=True`, `EMAIL_HOST_USER=apikey`, and `EMAIL_HOST_PASSWORD=<SENDGRID_API_KEY>`.
- **Sandbox Fallback**: If unset, defaults to `django.core.mail.backends.console.EmailBackend`.

### 2. SMS Notifications (Twilio — Deferred to Release 1.1)
- **Scope Note**: SMS delivery is deferred to Fleetora Release 1.1 (Email notifications are included in RC1).
- **Provider Configuration**: Provide `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER` to activate `TwilioSMSProvider`.
- **Sandbox Fallback**: If credentials are empty, the system automatically uses `ConsoleSMSProvider`, which logs formatted SMS messages to the console and records status as `simulated`.

### 3. WhatsApp Business Notifications (Meta Cloud API — Deferred to Release 1.1)
- **Scope Note**: WhatsApp delivery is deferred to Fleetora Release 1.1.
- **Provider Configuration**: Provide `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_API_TOKEN` to activate `MetaWhatsAppProvider`.
- **Sandbox Fallback**: If credentials are empty, the system automatically uses `ConsoleWhatsAppProvider`, logging structured message payloads with status `simulated`.

### 4. Payment Gateways (Razorpay & Stripe)
- **Razorpay**: Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Webhooks at `/api/v1/subscriptions/webhook/razorpay/` verify HMAC SHA256 signatures and enforce idempotency using event IDs.
- **Stripe**: Set `STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`. Webhooks at `/api/v1/subscriptions/webhook/stripe/` verify Stripe signatures (`stripe.Webhook.construct_event`) and guard against replay attacks.
- **Sandbox Mode**: When payment credentials are empty, subscriptions and invoices process via the built-in Sandbox Simulator (`GATEWAY_SANDBOX`).

### 5. Routing Engine (OSRM)
- **Self-Hosted / High Volume**: Set `OSRM_BASE_URL=https://your-osrm-cluster.yourdomain.com`.
- **Public Fallback**: Defaults to `https://router.project-osrm.org/route/v1/driving/` with automatic graceful fallback to Haversine great-circle calculation if network timeout occurs.

---

## 7. Docker Production Deployment Quickstart

### Step 1: Clone Repository & Create Environment Configuration
```bash
git clone https://github.com/your-org/CargoFlow.git /opt/cargoflow
cd /opt/cargoflow

# Copy production template
cp .env.production.example .env.production
```

### Step 2: Edit Production Secrets
```bash
nano .env.production
```
*Crucial parameters to set:*
- `DJANGO_ENV=production`
- `SECRET_KEY`: Generate via `openssl rand -base64 48`
- `ALLOWED_HOSTS=fleetora.app,api.fleetora.app,yourdomain.com`
- `CORS_ALLOWED_ORIGINS=https://fleetora.app,https://yourdomain.com`
- `POSTGRES_DB=cargoflow_prod`
- `POSTGRES_USER=cargoflow_user`
- `POSTGRES_PASSWORD=<strong_unique_database_password>`

### Step 3: Launch Production Containers
```bash
docker compose --env-file .env.production up -d --build
```

### Step 4: Run Migrations & Collect Static Files
```bash
# Run database migrations
docker compose exec backend python manage.py migrate --noinput

# Collect static assets into static_volume
docker compose exec backend python manage.py collectstatic --noinput

# Optional: Seed initial demo data (for staging/testing environments)
docker compose exec backend python manage.py seed_demo_data

# Create initial Superadmin (for fresh production environments)
docker compose exec -it backend python manage.py createsuperuser
```

### Step 5: Verify Container Health
```bash
docker compose ps
```
All containers (`backend`, `celery_worker`, `celery_beat`, `db`, `redis`, `nginx`) should report `Up (healthy)`.

---

## 8. Observability & Health Probes

Fleetora includes dual-level health probes designed for Kubernetes, AWS ECS, Docker Compose, and load balancer health checks:

### 1. Liveness Probe (`GET /api/v1/health/`)
- Confirms Gunicorn WSGI process responsiveness without database overhead.
- HTTP Status: `200 OK`
- Output:
  ```json
  {
    "status": "healthy",
    "timestamp": "2026-10-30T18:30:00.000Z",
    "service": "fleetora-logistics-os",
    "version": "1.0.0",
    "environment": "production"
  }
  ```

### 2. Deep Readiness Probe (`GET /api/v1/health/ready/`)
- Performs active end-to-end verification of all vital infrastructure dependencies:
  - **Database**: Executes `SELECT 1;` and measures database roundtrip query latency in ms.
  - **Redis Cache & Broker**: Executes `redis.ping()` and measures socket latency in ms. In production (`DEBUG=False`), unreachable Redis marks the probe as degraded (`503`).
  - **Persistent Storage**: Validates write and unlink access to `MEDIA_ROOT`.
- HTTP Status: `200 OK` when ready; `503 Service Unavailable` if degraded.
- Output:
  ```json
  {
    "status": "ready",
    "timestamp": "2026-10-30T18:30:00.000Z",
    "checks": {
      "database": {
        "status": "connected",
        "latency_ms": 1.45,
        "engine": "postgresql"
      },
      "redis": {
        "status": "connected",
        "latency_ms": 0.82
      },
      "storage": {
        "status": "writable",
        "path": "/app/media"
      }
    }
  }
  ```

---

## 9. Maintenance & Troubleshooting

### Viewing Production Logs
```bash
# View backend application access and error logs
docker compose logs -f --tail=100 backend

# View Celery background worker tasks
docker compose logs -f --tail=100 celery_worker

# View Celery Beat scheduler executions
docker compose logs -f --tail=100 celery_beat
```

### Rotating Logs
Log files in `backend/logs/` are automatically rotated via `RotatingFileHandler` with a max size of 10MB and 5 historical backups. Redacted sensitive headers protect user credentials in stored log archives.

### Zero-Downtime Deployment Command
```bash
git pull origin master
docker compose --env-file .env.production build web
docker compose --env-file .env.production up -d --no-deps web
docker compose exec backend python manage.py migrate --noinput
```
