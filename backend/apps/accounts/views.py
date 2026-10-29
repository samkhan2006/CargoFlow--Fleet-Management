from rest_framework import generics, viewsets, status, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
from django.core.mail import send_mail
from django.conf import settings

from apps.accounts.models import User, Company, CompanyMembership
from apps.accounts.serializers import (
    UserSerializer, CompanySerializer, CompanyMembershipSerializer,
    RegisterSerializer, LoginSerializer, ChangePasswordSerializer,
    RequestOTPSerializer, VerifyOTPSerializer, ResetPasswordSerializer
)
from apps.common.permissions import IsSuperAdminUser, IsCompanyAdmin, UserRoles, resolve_tenant, resolve_role
from apps.audit.models import log_audit_event


class RegisterView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Generate JWT tokens for instant login upon registration
        refresh = RefreshToken.for_user(user)
        log_audit_event(request, 'create', 'User', user.id, {'email': user.email, 'action': 'self_registration'})

        return Response({
            'status': 'success',
            'message': 'Account and company created successfully.',
            'tokens': {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            'user': UserSerializer(user).data
        }, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = LoginSerializer

    def post(self, request, *args, **kwargs):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        refresh = RefreshToken.for_user(user)
        
        # Determine company membership
        company = getattr(user, 'company', None)
        membership = CompanyMembership.objects.filter(user=user, is_active=True).first()
        active_role = membership.role if membership else user.role

        log_audit_event(request, 'login', 'User', user.id, {'email': user.email})

        # Fetch subscription details if company exists
        sub_info = None
        if company and hasattr(company, 'subscription'):
            sub = company.subscription
            sub_info = {
                'plan_name': sub.plan.name,
                'tier': sub.plan.tier,
                'status': sub.status,
                'max_vehicles': sub.plan.max_vehicles,
                'max_drivers': sub.plan.max_drivers,
                'has_live_tracking': sub.plan.has_live_tracking,
                'has_maintenance': sub.plan.has_maintenance_module,
            }

        return Response({
            'status': 'success',
            'tokens': {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            'user': UserSerializer(user).data,
            'role': active_role,
            'company': CompanySerializer(company).data if company else None,
            'subscription': sub_info
        })


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = UserSerializer

    def get(self, request):
        user = request.user
        company = resolve_tenant(request)
        role = resolve_role(request)

        sub_info = None
        if company and hasattr(company, 'subscription'):
            sub = company.subscription
            sub_info = {
                'plan_name': sub.plan.name,
                'tier': sub.plan.tier,
                'status': sub.status,
                'max_vehicles': sub.plan.max_vehicles,
                'max_drivers': sub.plan.max_drivers,
                'has_live_tracking': sub.plan.has_live_tracking,
                'has_maintenance': sub.plan.has_maintenance_module,
            }

        return Response({
            'user': UserSerializer(user).data,
            'role': role,
            'company': CompanySerializer(company).data if company else None,
            'subscription': sub_info
        })

    def patch(self, request):
        user = request.user
        serializer = UserSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_audit_event(request, 'update', 'User', user.id, {'fields': list(request.data.keys())})
        return Response(serializer.data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data['new_password'])
        user.save()
        log_audit_event(request, 'update', 'User', user.id, {'action': 'password_change'})
        return Response({'status': 'success', 'message': 'Password updated successfully.'})


class RequestOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = RequestOTPSerializer

    def post(self, request):
        serializer = RequestOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        otp_obj = serializer.save()

        # In local/sandbox development, output OTP to console/response
        try:
            send_mail(
                subject='Your Fleetora Verification Code',
                message=f'Your verification code is: {otp_obj.otp_code}. Valid for 10 minutes.',
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[otp_obj.email],
                fail_silently=True
            )
        except Exception:
            pass

        response_data = {
            'status': 'success',
            'message': f'Verification OTP sent to {otp_obj.email}.'
        }
        if settings.DEBUG:
            response_data['debug_otp'] = otp_obj.otp_code

        return Response(response_data)


class VerifyOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = VerifyOTPSerializer

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({'status': 'success', 'message': 'OTP verified successfully.'})


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = ResetPasswordSerializer

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({'status': 'success', 'message': 'Password has been reset successfully. You can now login.'})


class CompanyViewSet(viewsets.ModelViewSet):
    serializer_class = CompanySerializer

    def get_permissions(self):
        if self.action in ['list', 'create', 'destroy']:
            return [IsSuperAdminUser()]
        return [IsCompanyAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return Company.objects.all()
        tenant = getattr(self.request, 'tenant', None)
        if tenant:
            return Company.objects.filter(id=tenant.id)
        return Company.objects.none()


class UserViewSet(viewsets.ModelViewSet):
    serializer_class = UserSerializer

    def get_permissions(self):
        return [IsCompanyAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return User.objects.all()
        tenant = getattr(self.request, 'tenant', None)
        if tenant:
            return User.objects.filter(company=tenant)
        return User.objects.filter(id=user.id)

    def perform_create(self, serializer):
        tenant = getattr(self.request, 'tenant', None)
        password = self.request.data.get('password', 'Fleetora@2026')
        user = serializer.save(company=tenant)
        user.set_password(password)
        user.save()

        # Create membership
        if tenant:
            CompanyMembership.objects.create(
                user=user,
                company=tenant,
                role=user.role,
                is_active=True
            )
        log_audit_event(self.request, 'create', 'User', user.id, {'email': user.email, 'role': user.role})
