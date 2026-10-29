from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.vehicles.views import VehicleViewSet, VehicleDocumentViewSet

router = DefaultRouter()
router.register(r'documents', VehicleDocumentViewSet, basename='vehicle-document')
router.register(r'', VehicleViewSet, basename='vehicle')

urlpatterns = [
    path('', include(router.urls)),
]
