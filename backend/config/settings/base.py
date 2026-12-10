import os
import sys
from pathlib import Path
from datetime import timedelta
import environ
from corsheaders.defaults import default_headers

# Base Directory: CargoFlow/backend
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Add apps and backend to sys.path
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / 'apps'))

env = environ.Env(
    DEBUG=(bool, False),
    DJANGO_ENV=(str, 'development'),
    SECRET_KEY=(str, ''),
    ALLOWED_HOSTS=(list, ['localhost', '127.0.0.1']),
    CORS_ALLOWED_ORIGINS=(list, [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'https://cargoflow-frontend.onrender.com',
    ]),
    CSRF_TRUSTED_ORIGINS=(list, [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'https://cargoflow-frontend.onrender.com',
    ]),
    DATABASE_URL=(str, f'sqlite:///{BASE_DIR}/db.sqlite3'),
    REDIS_URL=(str, 'redis://localhost:6379/0'),
    CELERY_BROKER_URL=(str, 'redis://localhost:6379/1'),
    CELERY_RESULT_BACKEND=(str, 'redis://localhost:6379/2'),
    ALLOW_EMPTY_REDIS=(bool, False),
    EMAIL_BACKEND=(str, 'django.core.mail.backends.console.EmailBackend'),
    DEFAULT_FROM_EMAIL=(str, 'CargoFlow Support <support@cargoflow.app>'),
    SIMULATED_LOCATION_ENABLED=(bool, True),
    TRACKING_LOCATION_EXPIRY_MINUTES=(int, 15),
    RAZORPAY_KEY_ID=(str, ''),
    RAZORPAY_KEY_SECRET=(str, ''),
    RAZORPAY_WEBHOOK_SECRET=(str, ''),
    RAZORPAY_MODE=(str, 'test'),
    STRIPE_PUBLIC_KEY=(str, ''),
    STRIPE_SECRET_KEY=(str, ''),
    STRIPE_WEBHOOK_SECRET=(str, ''),
    OSRM_BASE_URL=(str, 'https://router.project-osrm.org'),
    CONN_MAX_AGE=(int, 600),
    FRONTEND_URL=(str, 'http://localhost:5173'),
)

# Read .env.local (e.g. Neon CLI) and .env if present (process env vars take precedence)
for env_file in (
    BASE_DIR / '.env.local',
    BASE_DIR.parent / '.env.local',
    BASE_DIR / '.env',
    BASE_DIR.parent / '.env',
):
    if env_file.exists():
        environ.Env.read_env(str(env_file))

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third party apps
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'django_filters',
    'drf_spectacular',

    # Fleetora Domain Apps
    'apps.common',
    'apps.accounts',
    'apps.subscriptions',
    'apps.vehicles',
    'apps.drivers',
    'apps.trips',
    'apps.tracking',
    'apps.financial',
    'apps.maintenance',
    'apps.documents',
    'apps.notifications',
    'apps.audit',
    'apps.reports',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    # Tenant context middleware
    'apps.common.middleware.TenantContextMiddleware',
    # Production Request logging & security headers middleware
    'apps.common.middleware.RequestLoggingMiddleware',
    'apps.common.middleware.SecurityHeadersMiddleware',
]

# CORS Headers Configuration
CORS_ALLOW_HEADERS = (
    *default_headers,
    'x-company-id',
)

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

# Custom User Model
AUTH_USER_MODEL = 'accounts.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 8}},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

# Upload limits (5MB per file, 10MB max request body)
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# REST Framework Configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '100/minute',
        'user': '1000/minute',
        'auth_login': '10/minute',
        'auth_otp': '5/minute',
        'tracking_ingest': '60/minute',
        'public_tracking': '60/minute',
    },
    'DEFAULT_FILTER_BACKENDS': (
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ),
    'DEFAULT_PAGINATION_CLASS': 'apps.common.pagination.StandardResultsSetPagination',
    'PAGE_SIZE': 10,
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'EXCEPTION_HANDLER': 'apps.common.exceptions.custom_exception_handler',
}

# Spectacular OpenAPI
SPECTACULAR_SETTINGS = {
    'TITLE': 'CargoFlow — Fleet Management API',
    'DESCRIPTION': 'Enterprise Fleet & Transport Management SaaS API with multi-tenancy and live GPS tracking.',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'COMPONENT_SPLIT_REQUEST': True,
}

# Celery Base Configuration
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = 'UTC'
CELERY_ENABLE_UTC = True
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_TIME_LIMIT = 30 * 60  # 30 minutes hard timeout

# Cache Configuration (Default: LocMemCache)
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'fleetora-default-locmem',
    }
}

# Redis & Celery Environment Binding
ALLOW_EMPTY_REDIS = env('ALLOW_EMPTY_REDIS', default=False)
REDIS_URL = env('REDIS_URL', default='redis://localhost:6379/0')
CELERY_BROKER_URL = env('CELERY_BROKER_URL', default=REDIS_URL)
CELERY_RESULT_BACKEND = env('CELERY_RESULT_BACKEND', default=REDIS_URL)

# Live Tracking
SIMULATED_LOCATION_ENABLED = env('SIMULATED_LOCATION_ENABLED')
TRACKING_LOCATION_EXPIRY_MINUTES = env('TRACKING_LOCATION_EXPIRY_MINUTES')
OSRM_BASE_URL = env('OSRM_BASE_URL', default=env('OSRM_ROUTE_API_URL', default='https://router.project-osrm.org'))

# Payment Gateways Configuration
PAYMENT_GATEWAY = env('PAYMENT_GATEWAY', default='sandbox')
RAZORPAY_KEY_ID = env('RAZORPAY_KEY_ID', default='')
RAZORPAY_KEY_SECRET = env('RAZORPAY_KEY_SECRET', default='')
RAZORPAY_WEBHOOK_SECRET = env('RAZORPAY_WEBHOOK_SECRET', default='')
RAZORPAY_MODE = env('RAZORPAY_MODE', default='test')
STRIPE_PUBLIC_KEY = env('STRIPE_PUBLIC_KEY', default='')
STRIPE_SECRET_KEY = env('STRIPE_SECRET_KEY', default='')
STRIPE_WEBHOOK_SECRET = env('STRIPE_WEBHOOK_SECRET', default='')

# Frontend URL
FRONTEND_URL = env('FRONTEND_URL', default='http://localhost:5173').rstrip('/')

