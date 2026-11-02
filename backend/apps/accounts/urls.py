from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.accounts.views import (
    CompanyViewSet, UserViewSet, TeamManagementViewSet,
    BranchViewSet, PlatformAdminCompanyViewSet, MeView
)

router = DefaultRouter()
router.register(r'companies', CompanyViewSet, basename='company')
router.register(r'users', UserViewSet, basename='user')
router.register(r'team', TeamManagementViewSet, basename='team')
router.register(r'branches', BranchViewSet, basename='branch')
router.register(r'admin/companies', PlatformAdminCompanyViewSet, basename='admin-companies')

urlpatterns = [
    path('me/', MeView.as_view(), name='account-me'),
    path('', include(router.urls)),
]
