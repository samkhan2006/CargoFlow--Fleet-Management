from django.urls import path
from apps.tracking.views import LiveFleetMapView, IngestLocationView, SimulateStepView, VehicleTrailView

urlpatterns = [
    path('live-map/', LiveFleetMapView.as_view(), name='live-fleet-map'),
    path('locations/ingest/', IngestLocationView.as_view(), name='ingest-location'),
    path('simulate-step/', SimulateStepView.as_view(), name='simulate-step'),
    path('trail/<uuid:vehicle_id>/', VehicleTrailView.as_view(), name='vehicle-trail'),
]
