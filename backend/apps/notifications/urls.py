from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.notifications.views import (
    NotificationViewSet, NotificationPreferenceView, NotificationLogViewSet
)

router = DefaultRouter()
router.register(r'logs', NotificationLogViewSet, basename='notification-log')
router.register(r'', NotificationViewSet, basename='notification')

urlpatterns = [
    path('preferences/', NotificationPreferenceView.as_view(), name='notification-preferences'),
    path('', include(router.urls)),
]
