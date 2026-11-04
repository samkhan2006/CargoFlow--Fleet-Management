from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.documents.views import CompanyDocumentViewSet, ExpiringDocumentsView

router = DefaultRouter()
router.register(r'', CompanyDocumentViewSet, basename='company-document')

urlpatterns = [
    path('expiring/', ExpiringDocumentsView.as_view(), name='expiring-documents'),
    path('compliance/', include('apps.documents.urls_compliance')),
    path('', include(router.urls)),
]
