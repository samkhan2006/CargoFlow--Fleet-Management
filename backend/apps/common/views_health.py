import os
import time
from django.utils import timezone
from django.db import connection
from django.conf import settings
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, status
from drf_spectacular.utils import extend_schema, OpenApiTypes


class HealthLivenessView(APIView):
    """
    Lightweight health liveness probe for container orchestrators and load balancers.
    Confirms web server process is responsive.
    """
    permission_classes = [permissions.AllowAny]

    @extend_schema(responses={200: OpenApiTypes.OBJECT}, operation_id="health_liveness")
    def get(self, request):
        return Response({
            'status': 'healthy',
            'timestamp': timezone.now().isoformat(),
            'service': 'cargoflow-fleet-management',
            'version': '1.0.0',
            'environment': os.getenv('DJANGO_ENV', 'development'),
        })


class HealthReadinessView(APIView):
    """
    Deep readiness probe verifying active connectivity to:
    1. Primary PostgreSQL / SQLite database.
    2. Redis cache & Celery broker.
    3. Media filesystem write access.
    Returns 200 if fully ready to accept traffic, or 503 if any dependency is degraded.
    """
    permission_classes = [permissions.AllowAny]

    @extend_schema(responses={200: OpenApiTypes.OBJECT, 503: OpenApiTypes.OBJECT}, operation_id="health_readiness")
    def get(self, request):
        checks = {}
        all_healthy = True

        # 1. Database Check
        try:
            start_db = time.time()
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.fetchone()
            db_latency = round((time.time() - start_db) * 1000, 2)
            checks['database'] = {
                'status': 'connected',
                'latency_ms': db_latency,
                'engine': connection.settings_dict.get('ENGINE', '').split('.')[-1],
            }
        except Exception as e:
            all_healthy = False
            checks['database'] = {
                'status': 'unhealthy',
                'error': str(e),
            }

        # 2. Redis Cache / Celery Broker Check
        allow_empty_redis = getattr(settings, 'ALLOW_EMPTY_REDIS', False)
        redis_url = getattr(settings, 'REDIS_URL', '') or getattr(settings, 'CELERY_BROKER_URL', '')

        if allow_empty_redis and (not redis_url or redis_url.startswith('memory://')):
            checks['redis'] = {
                'status': 'disabled',
                'detail': 'Redis skipped (ALLOW_EMPTY_REDIS=true, running in eager/LocMemCache mode)',
            }
        else:
            try:
                start_redis = time.time()
                import redis
                if not redis_url or not any(redis_url.startswith(scheme) for scheme in ['redis://', 'rediss://', 'unix://']):
                    raise ValueError(f"Redis URL must specify one of the following schemes (redis://, rediss://, unix://). Received: '{redis_url}'")
                r = redis.from_url(redis_url, socket_timeout=1)
                r.ping()
                redis_latency = round((time.time() - start_redis) * 1000, 2)
                checks['redis'] = {
                    'status': 'connected',
                    'latency_ms': redis_latency,
                }
            except Exception as e:
                is_production = os.getenv('DJANGO_ENV', 'development').lower() == 'production'
                is_mandatory = is_production and not allow_empty_redis
                checks['redis'] = {
                    'status': 'unhealthy' if is_mandatory else 'degraded',
                    'error': str(e),
                }
                if is_mandatory:
                    all_healthy = False

        # 3. Media Directory Writable Check
        try:
            media_root = settings.MEDIA_ROOT
            test_file = media_root / '.healthcheck_probe'
            media_root.mkdir(parents=True, exist_ok=True)
            test_file.write_text('healthcheck')
            test_file.unlink(missing_ok=True)
            checks['storage'] = {
                'status': 'writable',
                'path': str(media_root),
            }
        except Exception as e:
            all_healthy = False
            checks['storage'] = {
                'status': 'unhealthy',
                'error': str(e),
            }

        http_status = status.HTTP_200_OK if all_healthy else status.HTTP_503_SERVICE_UNAVAILABLE

        return Response({
            'status': 'ready' if all_healthy else 'degraded',
            'timestamp': timezone.now().isoformat(),
            'checks': checks,
        }, status=http_status)
