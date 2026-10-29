from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.trips.views import TripViewSet, RouteStopViewSet

router = DefaultRouter()
router.register(r'stops', RouteStopViewSet, basename='route-stop')
router.register(r'', TripViewSet, basename='trip')

urlpatterns = [
    path('', include(router.urls)),
]
