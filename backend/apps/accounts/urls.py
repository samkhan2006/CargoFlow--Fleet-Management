from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.accounts.views import CompanyViewSet, UserViewSet, TeamManagementViewSet

router = DefaultRouter()
router.register(r'companies', CompanyViewSet, basename='company')
router.register(r'users', UserViewSet, basename='user')
router.register(r'team', TeamManagementViewSet, basename='team')

urlpatterns = [
    path('', include(router.urls)),
]
