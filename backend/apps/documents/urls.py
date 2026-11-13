from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.documents.views import (
    CompanyDocumentViewSet,
    ExpiringDocumentsView,
    DocumentStreamView,
    DocumentMetadataView,
)

router = DefaultRouter()
router.register(r'', CompanyDocumentViewSet, basename='company-document')

urlpatterns = [
    path('expiring/', ExpiringDocumentsView.as_view(), name='expiring-documents'),
    path('stream/<str:category>/<str:doc_id>/', DocumentStreamView.as_view(), name='document-stream'),
    path('metadata/<str:category>/<str:doc_id>/', DocumentMetadataView.as_view(), name='document-metadata'),
    path('compliance/', include('apps.documents.urls_compliance')),
    path('', include(router.urls)),
]
