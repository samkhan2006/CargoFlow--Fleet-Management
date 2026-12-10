import logging
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import PermissionDenied

logger = logging.getLogger('fleetora.security')


class SubscriptionLimitExceeded(PermissionDenied):
    status_code = status.HTTP_403_FORBIDDEN
    default_code = 'SUBSCRIPTION_LIMIT_REACHED'

    def __init__(self, resource: str, current_usage: int, limit: int, plan_name: str, message: str = None):
        self.resource = resource
        self.current_usage = current_usage
        self.limit = limit
        self.plan_name = plan_name
        if not message:
            message = f"Your {resource} limit has been reached ({current_usage}/{limit}) on the {plan_name} plan. Please upgrade your subscription to expand capacity."

        self.detail_data = {
            'resource': resource,
            'current_usage': current_usage,
            'limit': limit,
            'plan': plan_name,
        }
        detail = {
            'code': 'SUBSCRIPTION_LIMIT_REACHED',
            'message': message,
            'detail': message,
            'data': self.detail_data
        }
        super().__init__(detail=detail, code=self.default_code)


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    # Gracefully handle Django model ValidationError and database IntegrityError
    # without leaking raw SQL statements or internal schema details to clients.
    if response is None:
        if isinstance(exc, DjangoValidationError):
            detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
            return Response({
                'status': 'error',
                'status_code': status.HTTP_400_BAD_REQUEST,
                'message': 'Validation failed for one or more fields.',
                'errors': detail,
            }, status=status.HTTP_400_BAD_REQUEST)

        if isinstance(exc, IntegrityError):
            view = context.get('view')
            logger.warning(
                "Database IntegrityError intercepted in %s: %s",
                view.__class__.__name__ if view else 'API',
                str(exc).splitlines()[0]
            )
            return Response({
                'status': 'error',
                'status_code': status.HTTP_400_BAD_REQUEST,
                'message': 'A conflicting or duplicate record already exists, or a referenced item is invalid.',
                'errors': {'detail': 'Database integrity constraint violation.'},
            }, status=status.HTTP_400_BAD_REQUEST)

        return None

    custom_data = {
        'status': 'error',
        'status_code': response.status_code,
        'message': 'An error occurred during request processing.',
        'errors': response.data
    }

    # Handle structured subscription limit reached exceptions
    if isinstance(exc, SubscriptionLimitExceeded):
        custom_data['success'] = False
        custom_data['code'] = 'SUBSCRIPTION_LIMIT_REACHED'
        custom_data['message'] = exc.detail.get('message') if isinstance(exc.detail, dict) else str(exc.detail)
        custom_data['data'] = exc.detail_data
    elif isinstance(response.data, dict) and response.data.get('code') == 'SUBSCRIPTION_LIMIT_REACHED':
        custom_data['success'] = False
        custom_data['code'] = 'SUBSCRIPTION_LIMIT_REACHED'
        custom_data['message'] = str(response.data.get('message', response.data.get('detail', 'Subscription limit reached.')))
        custom_data['data'] = response.data.get('data', {})
    else:
        # If detail string exists, surface it in message
        if isinstance(response.data, dict) and 'detail' in response.data:
            custom_data['message'] = str(response.data['detail'])
        elif isinstance(response.data, list) and len(response.data) > 0:
            custom_data['message'] = str(response.data[0])

    response.data = custom_data
    return response

