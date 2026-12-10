from .base import *

DEBUG = True

SECRET_KEY = env('SECRET_KEY', default=env('DJANGO_SECRET_KEY', default='fleetora-dev-insecure-secret-key-replace-in-prod-2026'))

ALLOWED_HOSTS = env.list('ALLOWED_HOSTS', default=['localhost', '127.0.0.1'])

DATABASES = {
    'default': env.db('DATABASE_URL', default=f'sqlite:///{BASE_DIR}/db.sqlite3'),
    'sqlite': env.db('SQLITE_DATABASE_URL', default=f'sqlite:///{BASE_DIR.parent}/db.sqlite3'),
}
if DATABASES['default'].get('ENGINE') == 'django.db.backends.postgresql':
    DATABASES['default']['CONN_HEALTH_CHECKS'] = True
    if '-pooler.' in DATABASES['default'].get('HOST', ''):
        # Required for PgBouncer transaction pooling (e.g. Neon pooled URLs)
        DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True

# CORS
CORS_ALLOW_ALL_ORIGINS = env.bool('CORS_ALLOW_ALL_ORIGINS', default=False)
CORS_ALLOWED_ORIGINS = env.list('CORS_ALLOWED_ORIGINS', default=[
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'https://cargoflow-frontend.onrender.com',
])
CORS_ALLOW_CREDENTIALS = True

# CSRF
CSRF_TRUSTED_ORIGINS = env.list('CSRF_TRUSTED_ORIGINS', default=[
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'https://cargoflow-frontend.onrender.com',
])

PROD_FRONTEND_ORIGIN = 'https://cargoflow-frontend.onrender.com'
if PROD_FRONTEND_ORIGIN not in CORS_ALLOWED_ORIGINS:
    CORS_ALLOWED_ORIGINS.append(PROD_FRONTEND_ORIGIN)
if PROD_FRONTEND_ORIGIN not in CSRF_TRUSTED_ORIGINS:
    CSRF_TRUSTED_ORIGINS.append(PROD_FRONTEND_ORIGIN)

# SimpleJWT for Local Development
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=4),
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

# Celery & Redis
CELERY_BROKER_URL = env('CELERY_BROKER_URL', default='redis://localhost:6379/1')
CELERY_RESULT_BACKEND = env('CELERY_RESULT_BACKEND', default=env('REDIS_URL', default='redis://localhost:6379/0'))
CELERY_TASK_ALWAYS_EAGER = env.bool('CELERY_TASK_ALWAYS_EAGER', default=True)
CELERY_TASK_EAGER_PROPAGATES = True

# Email Configuration (Supports both EMAIL_* and SMTP_* aliases, handles TLS vs SSL mutual exclusivity)
EMAIL_HOST = env('EMAIL_HOST', default=env('SMTP_HOST', default=''))
EMAIL_PORT = env.int('EMAIL_PORT', default=env.int('SMTP_PORT', default=587))
EMAIL_USE_SSL = env.bool('EMAIL_USE_SSL', default=env.bool('SMTP_USE_SSL', default=(EMAIL_PORT == 465)))
EMAIL_USE_TLS = False if EMAIL_USE_SSL else env.bool('EMAIL_USE_TLS', default=env.bool('SMTP_USE_TLS', default=(EMAIL_PORT != 465)))

EMAIL_HOST_USER = env('EMAIL_HOST_USER', default=env('SMTP_USER', default=''))
EMAIL_HOST_PASSWORD = env('EMAIL_HOST_PASSWORD', default=env('SMTP_PASSWORD', default=''))
DEFAULT_FROM_EMAIL = env('DEFAULT_FROM_EMAIL', default=env('SENDER_EMAIL', default='Fleetora <no-reply@fleetora.app>'))
SERVER_EMAIL = DEFAULT_FROM_EMAIL

EMAIL_BACKEND = env(
    'EMAIL_BACKEND',
    default='django.core.mail.backends.smtp.EmailBackend' if (EMAIL_HOST and EMAIL_HOST_USER) else 'django.core.mail.backends.console.EmailBackend'
)

# Payment Gateways (Mock / Sandbox)
RAZORPAY_KEY_ID = env('RAZORPAY_KEY_ID', default='rzp_test_fleetora_demo_key')
RAZORPAY_KEY_SECRET = env('RAZORPAY_KEY_SECRET', default='rzp_test_fleetora_demo_secret')
RAZORPAY_WEBHOOK_SECRET = env('RAZORPAY_WEBHOOK_SECRET', default='rzp_whsec_demo_secret')
STRIPE_PUBLIC_KEY = env('STRIPE_PUBLIC_KEY', default='pk_test_fleetora_demo_public')
STRIPE_SECRET_KEY = env('STRIPE_SECRET_KEY', default='sk_test_fleetora_demo_secret')
STRIPE_WEBHOOK_SECRET = env('STRIPE_WEBHOOK_SECRET', default='whsec_test_fleetora_demo_webhook')

# Development Logging
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'filters': {
        'mask_sensitive_data': {
            '()': 'apps.common.logging.SensitiveDataFilter',
        },
    },
    'formatters': {
        'verbose': {
            'format': '[{asctime}] {levelname} [{name}:{lineno}] {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
            'filters': ['mask_sensitive_data'],
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'INFO',
    },
    'loggers': {
        'django.db.backends': {
            'handlers': ['console'],
            'level': 'WARNING',
            'propagate': False,
        },
        'fleetora': {
            'handlers': ['console'],
            'level': 'DEBUG',
            'propagate': False,
        },
    },
}
