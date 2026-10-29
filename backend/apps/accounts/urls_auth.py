from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from apps.accounts.views import (
    RegisterView, LoginView, MeView, ChangePasswordView,
    RequestOTPView, VerifyOTPView, ResetPasswordView
)

urlpatterns = [
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token-refresh'),
    path('refresh/', TokenRefreshView.as_view(), name='token-refresh-alias'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    path('otp/request/', RequestOTPView.as_view(), name='auth-otp-request'),
    path('otp/verify/', VerifyOTPView.as_view(), name='auth-otp-verify'),
    path('password-reset/', ResetPasswordView.as_view(), name='auth-password-reset'),
]
