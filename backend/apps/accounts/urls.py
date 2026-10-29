from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.accounts.views import CompanyViewSet, UserViewSet

router = DefaultRouter()
router.register(r'companies', CompanyViewSet, basename='company')
router.register(r'users', UserViewSet, basename='user')

urlpatterns = [
    path('', include(router.urls)),
]
