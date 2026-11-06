from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.trips.views import (
    TripViewSet, RouteStopViewSet, CustomerViewSet,
    ShipmentViewSet, ProofOfDeliveryViewSet, TripIncidentViewSet,
    CompanyRouteViewSet
)

router = DefaultRouter()
router.register(r'routes', CompanyRouteViewSet, basename='route')
router.register(r'customers', CustomerViewSet, basename='customer')
router.register(r'shipments', ShipmentViewSet, basename='shipment')
router.register(r'pod', ProofOfDeliveryViewSet, basename='proof-of-delivery')
router.register(r'stops', RouteStopViewSet, basename='route-stop')
router.register(r'incidents', TripIncidentViewSet, basename='trip-incident')
router.register(r'', TripViewSet, basename='trip')

urlpatterns = [
    path('', include(router.urls)),
]
