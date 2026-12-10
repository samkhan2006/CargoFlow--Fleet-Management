import os
from django.core.exceptions import ImproperlyConfigured
from corsheaders.defaults import default_headers
from .base import *

DEBUG = False

# Validate SECRET_KEY in Production
SECRET_KEY = env('SECRET_KEY', default=env('DJANGO_SECRET_KEY', default=''))
if not SECRET_KEY or len(SECRET_KEY) < 32 or any(w in SECRET_KEY.lower() for w in ['insecure', 'replace', 'dummy', 'default', 'fleetora-dev', '39281729']):
    raise ImproperlyConfigured(
        "CRITICAL SECURITY ERROR: A secure, high-entropy SECRET_KEY must be provided in production environments. "
        "Set DJANGO_SECRET_KEY / SECRET_KEY in your production environment variables (min 32 chars)."
    )

# Validate ALLOWED_HOSTS
ALLOWED_HOSTS = env.list('ALLOWED_HOSTS', default=[])
render_external_hostname = env('RENDER_EXTERNAL_HOSTNAME', default='')
if render_external_hostname and render_external_hostname not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(render_external_hostname)

if not ALLOWED_HOSTS or '*' in ALLOWED_HOSTS:
    raise ImproperlyConfigured(
        "CRITICAL SECURITY ERROR: Wildcard '*' or empty ALLOWED_HOSTS is forbidden in production. "
        "Explicitly specify production hostnames/domains via ALLOWED_HOSTS or RENDER_EXTERNAL_HOSTNAME."
    )

# Database Configuration with Connection Pooling
DATABASES = {
    'default': env.db('DATABASE_URL')
}
if DATABASES['default']['ENGINE'] == 'django.db.backends.sqlite3':
    raise ImproperlyConfigured(
        "CRITICAL SECURITY ERROR: SQLite is forbidden in production environments. "
        "Configure a production PostgreSQL instance via DATABASE_URL."
    )
DATABASES['default']['CONN_MAX_AGE'] = env.int('CONN_MAX_AGE', default=600)
DATABASES['default']['CONN_HEALTH_CHECKS'] = True
if '-pooler.' in DATABASES['default'].get('HOST', ''):
    # Required for PgBouncer transaction pooling (e.g. Neon pooled URLs)
    DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True

# HTTPS, HSTS and Secure Cookie Hardening
SECURE_SSL_REDIRECT = env.bool('SECURE_SSL_REDIRECT', default=True)
SECURE_REDIRECT_EXEMPT = [
    r'^api/v1/health/?',
    r'^healthz/?',
]
SESSION_COOKIE_SECURE = env.bool('SESSION_COOKIE_SECURE', default=True)
CSRF_COOKIE_SECURE = env.bool('CSRF_COOKIE_SECURE', default=True)
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True

SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'

SECURE_HSTS_SECONDS = env.int('SECURE_HSTS_SECONDS', default=31536000)  # 1 Year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = True

# CORS & CSRF Hardening
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = env.list('CORS_ALLOWED_ORIGINS', default=[])
CSRF_TRUSTED_ORIGINS = env.list('CSRF_TRUSTED_ORIGINS', default=[])
CORS_ALLOW_CREDENTIALS = True

# Allowed CORS Headers
CORS_ALLOW_HEADERS = (
    *default_headers,
    'x-company-id',
)

# Explicitly ensure production frontend origin is allowed
PROD_FRONTEND_ORIGIN = 'https://cargoflow-frontend.onrender.com'
FRONTEND_URL = env('FRONTEND_URL', default=PROD_FRONTEND_ORIGIN).rstrip('/')
if FRONTEND_URL not in CORS_ALLOWED_ORIGINS:
    CORS_ALLOWED_ORIGINS.append(FRONTEND_URL)
if FRONTEND_URL not in CSRF_TRUSTED_ORIGINS:
    CSRF_TRUSTED_ORIGINS.append(FRONTEND_URL)
if PROD_FRONTEND_ORIGIN not in CORS_ALLOWED_ORIGINS:
    CORS_ALLOWED_ORIGINS.append(PROD_FRONTEND_ORIGIN)
if PROD_FRONTEND_ORIGIN not in CSRF_TRUSTED_ORIGINS:
    CSRF_TRUSTED_ORIGINS.append(PROD_FRONTEND_ORIGIN)

if render_external_hostname:
    render_origin = f"https://{render_external_hostname}"
    if render_origin not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(render_origin)

# JWT Security in Production
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=30),  # Stricter lifetime for production
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# Production Rate Limiting
REST_FRAMEWORK['DEFAULT_THROTTLE_RATES'] = {
    'anon': '30/minute',
    'user': '300/minute',
    'auth_login': '5/minute',
    'auth_otp': '3/minute',
    'tracking_ingest': '60/minute',
    'public_tracking': '30/minute',
}

# Celery & Redis Configuration
ALLOW_EMPTY_REDIS = env.bool('ALLOW_EMPTY_REDIS', default=False)
raw_redis_url = env('REDIS_URL', default='').strip()
raw_celery_broker = env('CELERY_BROKER_URL', default=raw_redis_url).strip()
raw_celery_backend = env('CELERY_RESULT_BACKEND', default=raw_redis_url).strip()

if ALLOW_EMPTY_REDIS:
    import logging
    logging.getLogger('fleetora.config').info(
        "ALLOW_EMPTY_REDIS=True: Operating in staging mode without external Redis. "
        "Configuring LocMemCache and Celery eager execution."
    )
    # 1. Use LocMemCache for staging to avoid attempting Redis connections
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'fleetora-staging-locmem-cache',
        }
    }
    # 2. Celery in-memory eager execution (synchronous local execution, no broker needed)
    CELERY_TASK_ALWAYS_EAGER = True
    CELERY_TASK_EAGER_PROPAGATES = True
    CELERY_BROKER_URL = 'memory://'
    CELERY_RESULT_BACKEND = 'cache+memory://'
    REDIS_URL = ''
else:
    # Production mode: Real Redis is strictly mandatory
    if not raw_celery_broker or not any(raw_celery_broker.startswith(s) for s in ['redis://', 'rediss://', 'unix://']):
        raise ImproperlyConfigured(
            "CRITICAL CONFIGURATION ERROR: CELERY_BROKER_URL or REDIS_URL must be configured with a valid "
            "redis:// or rediss:// scheme in production. For staging on Render Free without Redis, set ALLOW_EMPTY_REDIS=True."
        )
    CELERY_TASK_ALWAYS_EAGER = False
    CELERY_BROKER_URL = raw_celery_broker
    CELERY_RESULT_BACKEND = raw_celery_backend
    REDIS_URL = raw_redis_url or raw_celery_broker

    # Configure RedisCache
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': REDIS_URL,
        }
    }

# Production SMTP Email Delivery (Supports both EMAIL_* and SMTP_* aliases, handles TLS vs SSL mutual exclusivity)
EMAIL_HOST = env('EMAIL_HOST', default=env('SMTP_HOST', default=''))
EMAIL_PORT = env.int('EMAIL_PORT', default=env.int('SMTP_PORT', default=587))
EMAIL_USE_SSL = env.bool('EMAIL_USE_SSL', default=env.bool('SMTP_USE_SSL', default=(EMAIL_PORT == 465)))
EMAIL_USE_TLS = False if EMAIL_USE_SSL else env.bool('EMAIL_USE_TLS', default=env.bool('SMTP_USE_TLS', default=(EMAIL_PORT != 465)))

EMAIL_HOST_USER = env('EMAIL_HOST_USER', default=env('SMTP_USER', default=''))
EMAIL_HOST_PASSWORD = env('EMAIL_HOST_PASSWORD', default=env('SMTP_PASSWORD', default=''))
DEFAULT_FROM_EMAIL = env('DEFAULT_FROM_EMAIL', default=env('SENDER_EMAIL', default='Fleetora <noreply@fleetora.app>'))
SERVER_EMAIL = DEFAULT_FROM_EMAIL

EMAIL_BACKEND = env('EMAIL_BACKEND', default='django.core.mail.backends.smtp.EmailBackend')

# Payment Gateways (Live Credentials)
RAZORPAY_KEY_ID = env('RAZORPAY_KEY_ID', default='')
RAZORPAY_KEY_SECRET = env('RAZORPAY_KEY_SECRET', default='')
RAZORPAY_WEBHOOK_SECRET = env('RAZORPAY_WEBHOOK_SECRET', default='')
STRIPE_PUBLIC_KEY = env('STRIPE_PUBLIC_KEY', default='')
STRIPE_SECRET_KEY = env('STRIPE_SECRET_KEY', default='')
STRIPE_WEBHOOK_SECRET = env('STRIPE_WEBHOOK_SECRET', default='')

# Reject demo / dummy credentials in production
demo_keywords = ['fleetora_demo', 'dummy', 'change_this', 'replace_in_prod']
if any(w in RAZORPAY_KEY_ID.lower() for w in demo_keywords) or any(w in RAZORPAY_KEY_SECRET.lower() for w in demo_keywords):
    raise ImproperlyConfigured(
        "CRITICAL SECURITY ERROR: Demo Razorpay keys detected in production environment. "
        "Provide live production credentials or leave keys unset."
    )
if any(w in STRIPE_SECRET_KEY.lower() for w in demo_keywords) or any(w in STRIPE_PUBLIC_KEY.lower() for w in demo_keywords):
    raise ImproperlyConfigured(
        "CRITICAL SECURITY ERROR: Demo Stripe keys detected in production environment. "
        "Provide live production credentials or leave keys unset."
    )

# Live GPS Tracking in Production (Simulations disabled by default)
SIMULATED_LOCATION_ENABLED = env.bool('SIMULATED_LOCATION_ENABLED', default=False)

# Production Structured Logging with Sensitive Data Redaction
LOGS_DIR = BASE_DIR / 'logs'
LOGS_DIR.mkdir(exist_ok=True)

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'filters': {
        'mask_sensitive_data': {
            '()': 'apps.common.logging.SensitiveDataFilter',
        },
    },
    'formatters': {
        'production_structured': {
            'format': (
                '{{"timestamp": "{asctime}", "level": "{levelname}", "logger": "{name}", '
                '"pid": {process:d}, "thread": {thread:d}, "message": "{message}"}}'
            ),
            'style': '{',
        },
        'standard': {
            'format': '[{asctime}] {levelname} [{name}] {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'standard',
            'filters': ['mask_sensitive_data'],
        },
        'app_file': {
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': str(LOGS_DIR / 'application.log'),
            'maxBytes': 10 * 1024 * 1024,  # 10 MB
            'backupCount': 5,
            'formatter': 'production_structured',
            'filters': ['mask_sensitive_data'],
        },
        'security_file': {
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': str(LOGS_DIR / 'security.log'),
            'maxBytes': 10 * 1024 * 1024,
            'backupCount': 10,
            'formatter': 'production_structured',
            'filters': ['mask_sensitive_data'],
        },
    },
    'root': {
        'handlers': ['console', 'app_file'],
        'level': 'INFO',
    },
    'loggers': {
        'django.security': {
            'handlers': ['security_file', 'console'],
            'level': 'WARNING',
            'propagate': False,
        },
        'fleetora.security': {
            'handlers': ['security_file', 'console'],
            'level': 'INFO',
            'propagate': False,
        },
        'django.request': {
            'handlers': ['app_file', 'console'],
            'level': 'ERROR',
            'propagate': False,
        },
    },
}
