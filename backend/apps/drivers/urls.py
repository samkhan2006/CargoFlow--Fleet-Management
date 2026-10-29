from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.drivers.views import DriverProfileViewSet, DriverDocumentViewSet

router = DefaultRouter()
router.register(r'documents', DriverDocumentViewSet, basename='driver-document')
router.register(r'', DriverProfileViewSet, basename='driver')

urlpatterns = [
    path('', include(router.urls)),
]
