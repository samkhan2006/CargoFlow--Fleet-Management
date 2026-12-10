import uuid
import logging
from datetime import timedelta
from rest_framework import generics, viewsets, status, permissions, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
from django.core.mail import send_mail
from django.conf import settings
from django.utils import timezone
from django.db import transaction
from django.db.models import Sum

from apps.accounts.models import User, Company, CompanyMembership, TeamInvitation, Branch
from apps.accounts.serializers import (
    UserSerializer, CompanySerializer, PlatformAdminCompanySerializer, CompanyMembershipSerializer,
    RegisterSerializer, LoginSerializer, ChangePasswordSerializer,
    RequestOTPSerializer, VerifyOTPSerializer, ResetPasswordSerializer,
    TeamInvitationSerializer, InviteTeamMemberSerializer, AcceptInvitationSerializer,
    BranchSerializer
)
from apps.common.permissions import (
    IsSuperAdminUser, IsCompanyAdmin, IsDispatcherOrAdmin, IsTenantMember,
    UserRoles, resolve_tenant, resolve_role, is_valid_uuid
)
from apps.audit.models import log_audit_event
from apps.notifications.templates import (
    notify_team_invitation, notify_otp_code,
    notify_welcome_account, notify_password_changed
)
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiTypes

logger = logging.getLogger('fleetora.security')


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

        # Send welcome onboarding notification
        try:
            notify_welcome_account(user, user.company)
        except Exception:
            pass

        return Response({
            'status': 'success',
            'message': 'Account and company created successfully.',
            'tokens': {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            'user': UserSerializer(user, context={'request': request}).data,
            'role': user.role,
            'company': CompanySerializer(user.company, context={'request': request}).data if user.company else None,
        }, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_login'
    serializer_class = LoginSerializer

    def post(self, request, *args, **kwargs):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        refresh = RefreshToken.for_user(user)

        # Determine company membership without role escalation
        company = getattr(user, 'company', None)
        if company:
            user_role = getattr(user, 'role', None)
            if user_role in UserRoles.COMPANY_ROLES:
                CompanyMembership.objects.get_or_create(
                    user=user,
                    company=company,
                    defaults={'role': user_role, 'is_active': True}
                )
            else:
                logger.warning(
                    "Security warning: User %s (%s) has unverified role '%s' on login for company %s. "
                    "Automatic elevation prevented; skipping membership creation.",
                    user.id, user.email, user_role, company.id
                )
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            active_role = UserRoles.SUPERADMIN
        else:
            membership = CompanyMembership.objects.filter(user=user, is_active=True).first()
            if membership:
                active_role = membership.role
            elif user.role in UserRoles.COMPANY_ROLES:
                active_role = user.role
            else:
                active_role = UserRoles.VIEWER

        log_audit_event(request, 'login', 'User', user.id, {'email': user.email})

        # Fetch subscription details if company exists
        sub_info = None
        if company:
            from apps.subscriptions.services import EntitlementService
            sub = EntitlementService.get_active_subscription(company)
            if sub:
                sub_info = {
                    'plan_name': sub.plan.name,
                    'tier': sub.plan.tier,
                    'status': sub.status,
                    'max_vehicles': sub.plan.max_vehicles,
                    'max_drivers': sub.plan.max_drivers,
                    'has_live_tracking': sub.plan.has_live_tracking,
                    'has_maintenance': sub.plan.has_maintenance_module,
                    'has_advanced_analytics': sub.plan.has_advanced_analytics,
                }

        return Response({
            'status': 'success',
            'tokens': {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            'user': UserSerializer(user, context={'request': request}).data,
            'role': active_role,
            'company': CompanySerializer(company, context={'request': request}).data if company else None,
            'subscription': sub_info
        })


class LogoutView(APIView):
    """
    Terminates active session and blacklists the supplied refresh token.
    Prevents replay attacks and revokes the JWT session.
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass
        log_audit_event(request, 'status_change', 'User', request.user.id, {'action': 'logout'})
        return Response({'status': 'success', 'message': 'Logged out successfully.'})


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    serializer_class = UserSerializer

    def get(self, request):
        user = request.user
        try:
            company = resolve_tenant(request)
            role = resolve_role(request)
        except Exception:
            request.tenant = None
            request.user_role = None
            request._tenant_exception = None
            if hasattr(request, '_request'):
                request._request.tenant = None
                request._request.user_role = None
                request._request._tenant_exception = None
            m = CompanyMembership.objects.filter(user=user, is_active=True).first()
            if m:
                company = m.company
                role = m.role
            elif getattr(user, 'company', None) and user.company.is_active:
                company = user.company
                role = user.role
            else:
                company = None
                role = UserRoles.VIEWER

        sub_info = None
        if company:
            from apps.subscriptions.services import EntitlementService
            sub = EntitlementService.get_active_subscription(company)
            if sub:
                sub_info = {
                    'plan_name': sub.plan.name,
                    'tier': sub.plan.tier,
                    'status': sub.status,
                    'max_vehicles': sub.plan.max_vehicles,
                    'max_drivers': sub.plan.max_drivers,
                    'has_live_tracking': sub.plan.has_live_tracking,
                    'has_maintenance': sub.plan.has_maintenance_module,
                    'has_advanced_analytics': sub.plan.has_advanced_analytics,
                }

        return Response({
            'user': UserSerializer(user, context={'request': request}).data,
            'role': role,
            'company': CompanySerializer(company, context={'request': request}).data if company else None,
            'subscription': sub_info
        })

    def patch(self, request):
        user = request.user
        serializer = UserSerializer(user, data=request.data, partial=True, context={'request': request})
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
        try:
            notify_password_changed(user)
        except Exception:
            pass
        return Response({'status': 'success', 'message': 'Password updated successfully.'})


class RequestOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_otp'
    serializer_class = RequestOTPSerializer

    def post(self, request):
        serializer = RequestOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        otp_obj = serializer.save()

        user = User.objects.filter(email__iexact=otp_obj.email).first()
        company = user.company if user else None

        try:
            notify_otp_code(otp_obj.email, otp_obj.otp_code, purpose=otp_obj.purpose, company=company)
        except Exception:
            pass

        return Response({
            'status': 'success',
            'message': f'Verification OTP sent to {otp_obj.email}.'
        })


class VerifyOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_otp'
    serializer_class = VerifyOTPSerializer

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({'status': 'success', 'message': 'OTP verified successfully.'})


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_otp'
    serializer_class = ResetPasswordSerializer

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({'status': 'success', 'message': 'Password has been reset successfully. You can now login.'})


class CompanyViewSet(viewsets.ModelViewSet):
    serializer_class = CompanySerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ['list', 'create', 'destroy']:
            return [IsSuperAdminUser()]
        if self.action == 'current':
            if self.request.method == 'GET':
                return [IsDispatcherOrAdmin()]
            return [IsCompanyAdmin()]
        return [IsCompanyAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return Company.objects.all()
        tenant = resolve_tenant(self.request)
        if tenant:
            return Company.objects.filter(id=tenant.id)
        return Company.objects.none()

    @action(detail=False, methods=['get', 'patch'])
    def current(self, request):
        """View or update current company profile details."""
        tenant = resolve_tenant(request)
        if not tenant:
            return Response({'detail': 'No active company tenant.'}, status=status.HTTP_404_NOT_FOUND)

        if request.method == 'PATCH':
            role = resolve_role(request)
            if role != UserRoles.COMPANY_ADMIN and not request.user.is_superuser:
                return Response(
                    {'detail': 'Only company administrators can modify company settings.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            serializer = CompanySerializer(tenant, data=request.data, partial=True, context={'request': request})
            serializer.is_valid(raise_exception=True)
            serializer.save()
            log_audit_event(request, 'update', 'Company', tenant.id, {'fields': list(request.data.keys())})
            return Response(serializer.data)

        return Response(CompanySerializer(tenant, context={'request': request}).data)


class UserViewSet(viewsets.ModelViewSet):
    serializer_class = UserSerializer

    def get_permissions(self):
        return [IsCompanyAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser or getattr(user, 'role', '') == UserRoles.SUPERADMIN:
            return User.objects.all()
        tenant = resolve_tenant(self.request)
        if tenant:
            return User.objects.filter(company=tenant)
        return User.objects.filter(id=user.id)

    def perform_create(self, serializer):
        import secrets
        from apps.subscriptions.services import EntitlementService
        tenant = resolve_tenant(self.request)
        role = serializer.validated_data.get('role', self.request.data.get('role'))
        with transaction.atomic():
            if tenant:
                if role == UserRoles.DRIVER:
                    EntitlementService.check_driver_limit(tenant)
                elif role in UserRoles.STAFF_ROLES:
                    EntitlementService.check_staff_limit(tenant)

            password = self.request.data.get('password')
            if not password:
                password = secrets.token_urlsafe(16)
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


class TeamManagementViewSet(viewsets.ViewSet):
    """
    Company onboarding and team management interface.
    Allows company admins to invite team members, assign permitted company roles,
    activate/deactivate members, and safely accept invitations.
    """
    serializer_class = TeamInvitationSerializer
    queryset = TeamInvitation.objects.none()

    def get_permissions(self):
        if self.action in ['accept_invite', 'verify_invite']:
            return [permissions.AllowAny()]
        return [IsDispatcherOrAdmin()]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=['get'])
    def members(self, request):
        tenant = resolve_tenant(request)
        if not tenant:
            return Response([])

        # Safe read-only member query (strictly NO database writes in GET requests)
        memberships = CompanyMembership.objects.filter(company=tenant).select_related('user')
        data = []
        user_ids = set()
        for m in memberships:
            user_ids.add(m.user_id)
            avatar_url = None
            if getattr(m.user, 'avatar', None):
                try:
                    avatar_url = request.build_absolute_uri(m.user.avatar.url)
                except Exception:
                    avatar_url = None

            data.append({
                'id': str(m.id),
                'user_id': str(m.user.id),
                'email': m.user.email,
                'first_name': m.user.first_name,
                'last_name': m.user.last_name,
                'full_name': m.user.get_full_name(),
                'avatar': avatar_url,
                'phone': m.user.phone,
                'role': m.role,
                'role_display': m.get_role_display(),
                'is_active': m.is_active and m.user.is_active,
                'joined_at': m.created_at,
                'last_login': m.user.last_login,
            })

        # Include unlinked company users as view items without mutating the database
        company_users = User.objects.filter(company=tenant).exclude(id__in=user_ids)
        for u in company_users:
            role = u.role if u.role in UserRoles.COMPANY_ROLES else UserRoles.VIEWER
            data.append({
                'id': str(u.id),
                'user_id': str(u.id),
                'email': u.email,
                'first_name': u.first_name,
                'last_name': u.last_name,
                'full_name': u.get_full_name(),
                'avatar': None,
                'phone': u.phone,
                'role': role,
                'role_display': dict(UserRoles.CHOICES).get(role, role),
                'is_active': u.is_active,
                'joined_at': u.created_at,
                'last_login': u.last_login,
            })
        return Response(data)

    @extend_schema(request=InviteTeamMemberSerializer, responses={201: TeamInvitationSerializer})
    @action(detail=False, methods=['post'])
    def invite(self, request):
        tenant = resolve_tenant(request)
        if not tenant:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        serializer = InviteTeamMemberSerializer(data=request.data, context={'company': tenant})
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        role = serializer.validated_data['role']

        # Enforce RBAC boundary: Manager / Dispatcher cannot invite Company Admin or Superadmin
        caller_role = resolve_role(request)
        if caller_role in [UserRoles.DISPATCHER, UserRoles.MANAGER]:
            if role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]:
                return Response(
                    {'detail': 'Managers cannot invite Company Administrators or Superadmins.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        from apps.subscriptions.services import EntitlementService
        with transaction.atomic():
            if role == UserRoles.DRIVER:
                EntitlementService.check_driver_limit(tenant)
            else:
                EntitlementService.check_staff_limit(tenant)

            # Cancel any previous pending invites for this email and company
            TeamInvitation.objects.filter(company=tenant, email=email, is_accepted=False).delete()

            token = uuid.uuid4().hex
            invitation = TeamInvitation.objects.create(
                company=tenant,
                email=email,
                role=role,
                token=token,
                invited_by=request.user,
                expires_at=timezone.now() + timedelta(days=7)
            )

        log_audit_event(
            request, 'create', 'TeamInvitation', invitation.id,
            {'email': email, 'role': role, 'company': tenant.name}
        )

        frontend_url = getattr(settings, 'FRONTEND_URL', '').rstrip('/')
        if not frontend_url:
            frontend_url = request.headers.get('Origin', '').rstrip('/')
        if not frontend_url:
            frontend_url = f"{request.scheme}://{request.get_host()}"
        accept_url = f"{frontend_url}/accept-invite?token={token}"
        try:
            notify_team_invitation(invitation, accept_url)
        except Exception:
            pass

        return Response({
            'status': 'success',
            'message': f'Invitation generated for {email}. Valid for 7 days.',
            'invitation': TeamInvitationSerializer(invitation).data
        }, status=status.HTTP_201_CREATED)

    @extend_schema(responses={200: TeamInvitationSerializer(many=True)})
    @action(detail=False, methods=['get'])
    def invitations(self, request):
        tenant = resolve_tenant(request)
        if not tenant:
            return Response([])
        invites = TeamInvitation.objects.filter(company=tenant, is_accepted=False, expires_at__gt=timezone.now())
        return Response(TeamInvitationSerializer(invites, many=True).data)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['delete'])
    def cancel_invitation(self, request, pk=None):
        if not is_valid_uuid(pk):
            return Response({'detail': 'Invalid invitation identifier format.'}, status=status.HTTP_400_BAD_REQUEST)
        tenant = resolve_tenant(request)
        invite = TeamInvitation.objects.filter(id=pk, company=tenant).first()
        if not invite:
            return Response({'detail': 'Invitation not found.'}, status=status.HTTP_404_NOT_FOUND)

        caller_role = resolve_role(request)
        if caller_role in [UserRoles.DISPATCHER, UserRoles.MANAGER] and invite.role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]:
            return Response(
                {'detail': 'Managers cannot cancel invitations for Company Administrators or Superadmins.'},
                status=status.HTTP_403_FORBIDDEN
            )

        invite.delete()
        return Response({'status': 'success', 'message': 'Invitation cancelled.'})

    @extend_schema(
        parameters=[OpenApiParameter(name='token', type=str, location=OpenApiParameter.QUERY, description='Invitation token')],
        responses={200: TeamInvitationSerializer}
    )
    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def verify_invite(self, request):
        token = request.query_params.get('token')
        if not token:
            return Response({'detail': 'Token parameter is required.'}, status=status.HTTP_400_BAD_REQUEST)
        invite = TeamInvitation.objects.filter(token=token).first()
        if not invite:
            return Response({'detail': 'Invitation link is invalid or does not exist.'}, status=status.HTTP_404_NOT_FOUND)
        if invite.is_accepted:
            return Response({'detail': 'This invitation has already been accepted. Please log in with your credentials.'}, status=status.HTTP_400_BAD_REQUEST)
        if timezone.now() >= invite.expires_at:
            return Response({'detail': 'This invitation link has expired. Please ask your company administrator for a new invitation.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response(TeamInvitationSerializer(invite).data)

    @extend_schema(request=AcceptInvitationSerializer, responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=['post'], permission_classes=[permissions.AllowAny])
    def accept_invite(self, request):
        serializer = AcceptInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token = serializer.validated_data['token']
        first_name = serializer.validated_data['first_name']
        last_name = serializer.validated_data['last_name']
        password = serializer.validated_data['password']
        phone = serializer.validated_data.get('phone', '')

        invite = TeamInvitation.objects.filter(token=token).first()
        if not invite:
            return Response({'detail': 'Invitation is invalid or does not exist.'}, status=status.HTTP_404_NOT_FOUND)
        if invite.is_accepted:
            return Response({'detail': 'This invitation has already been accepted. Please log in.'}, status=status.HTTP_400_BAD_REQUEST)
        if timezone.now() >= invite.expires_at:
            return Response({'detail': 'This invitation has expired. Please request a new invitation.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            user = User.objects.filter(email__iexact=invite.email).first()
            if not user:
                user = User.objects.create_user(
                    email=invite.email,
                    password=password,
                    first_name=first_name,
                    last_name=last_name,
                    phone=phone,
                    role=invite.role,
                    company=invite.company,
                    is_email_verified=True
                )
            else:
                user.first_name = first_name
                user.last_name = last_name
                if phone:
                    user.phone = phone
                user.set_password(password)
                user.company = invite.company
                user.role = invite.role
                user.is_active = True
                user.save()

            CompanyMembership.objects.update_or_create(
                user=user,
                company=invite.company,
                defaults={'role': invite.role, 'is_active': True}
            )

            # If user has role 'driver', ensure exactly one linked DriverProfile exists
            if invite.role == UserRoles.DRIVER:
                from apps.drivers.models import DriverProfile
                driver_profile = DriverProfile.objects.filter(company=invite.company, user=user).first()
                if not driver_profile:
                    unlinked = DriverProfile.objects.filter(company=invite.company, user__isnull=True)
                    if user.phone:
                        driver_profile = unlinked.filter(phone=user.phone).first()

                    if driver_profile:
                        driver_profile.user = user
                        if user.phone and not driver_profile.phone:
                            driver_profile.phone = user.phone
                        driver_profile.is_active = True
                        driver_profile.save(update_fields=['user', 'phone', 'is_active', 'updated_at'])
                    else:
                        DriverProfile.objects.create(
                            company=invite.company,
                            user=user,
                            first_name=user.first_name or user.email.split('@')[0],
                            last_name=user.last_name or 'Driver',
                            phone=user.phone or phone or '',
                            license_number='',
                            license_expiry=None,
                            status='pending_verification',
                            experience_years=0,
                            is_active=True
                        )

            invite.is_accepted = True
            invite.accepted_at = timezone.now()
            invite.save(update_fields=['is_accepted', 'accepted_at'])

        refresh = RefreshToken.for_user(user)
        return Response({
            'status': 'success',
            'message': f'Welcome to {invite.company.name}! Account activated successfully.',
            'tokens': {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            'user': UserSerializer(user, context={'request': request}).data
        }, status=status.HTTP_200_OK)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['post'])
    def toggle_status(self, request, pk=None):
        if not is_valid_uuid(pk):
            return Response({'detail': 'Invalid team member identifier format.'}, status=status.HTTP_400_BAD_REQUEST)
        tenant = resolve_tenant(request)
        membership = CompanyMembership.objects.filter(id=pk, company=tenant).select_related('user').first()
        if not membership:
            return Response({'detail': 'Team member not found.'}, status=status.HTTP_404_NOT_FOUND)

        if membership.user == request.user:
            return Response({'detail': 'You cannot deactivate your own administrative account.'}, status=status.HTTP_400_BAD_REQUEST)

        caller_role = resolve_role(request)
        if caller_role in [UserRoles.DISPATCHER, UserRoles.MANAGER]:
            if (
                membership.role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]
                or membership.user.role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]
                or membership.user.is_superuser
            ):
                return Response(
                    {'detail': 'Managers cannot modify status of Company Administrators or Superadmins.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        membership.is_active = not membership.is_active
        membership.save(update_fields=['is_active'])
        membership.user.is_active = membership.is_active
        membership.user.save(update_fields=['is_active'])

        state_label = "activated" if membership.is_active else "deactivated"
        log_audit_event(
            request, 'status_change', 'CompanyMembership', membership.id,
            {'user': membership.user.email, 'status': state_label}
        )
        return Response({
            'status': 'success',
            'message': f'Team member {membership.user.email} has been {state_label}.',
            'is_active': membership.is_active
        })

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['patch', 'post'])
    def update_role(self, request, pk=None):
        if not is_valid_uuid(pk):
            return Response({'detail': 'Invalid team member identifier format.'}, status=status.HTTP_400_BAD_REQUEST)
        tenant = resolve_tenant(request)
        membership = CompanyMembership.objects.filter(id=pk, company=tenant).select_related('user').first()
        if not membership:
            return Response({'detail': 'Team member not found.'}, status=status.HTTP_404_NOT_FOUND)

        if membership.user == request.user:
            return Response({'detail': 'You cannot modify your own administrative role.'}, status=status.HTTP_400_BAD_REQUEST)

        caller_role = resolve_role(request)
        if caller_role in [UserRoles.DISPATCHER, UserRoles.MANAGER]:
            if (
                membership.role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]
                or membership.user.role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]
                or membership.user.is_superuser
            ):
                return Response(
                    {'detail': 'Managers cannot modify roles of Company Administrators.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        new_role = request.data.get('role')
        valid_roles = [r[0] for r in UserRoles.CHOICES if r[0] != UserRoles.SUPERADMIN]
        if not new_role or new_role not in valid_roles:
            return Response(
                {'detail': f"Invalid role specified. Must be one of: {', '.join(valid_roles)}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if caller_role in [UserRoles.DISPATCHER, UserRoles.MANAGER] and new_role in [UserRoles.COMPANY_ADMIN, UserRoles.SUPERADMIN]:
            return Response(
                {'detail': 'Managers cannot assign Company Administrator or Superadmin roles.'},
                status=status.HTTP_403_FORBIDDEN
            )

        old_role = membership.role
        membership.role = new_role
        membership.save(update_fields=['role'])
        membership.user.role = new_role
        membership.user.save(update_fields=['role'])

        log_audit_event(
            request, 'role_change', 'CompanyMembership', membership.id,
            {'user': membership.user.email, 'from_role': old_role, 'to_role': new_role}
        )
        return Response({
            'status': 'success',
            'message': f'Role for {membership.user.email} updated to {membership.get_role_display()}.',
            'role': new_role,
            'role_display': membership.get_role_display()
        })


class BranchViewSet(viewsets.ModelViewSet):
    serializer_class = BranchSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'code', 'city', 'state', 'phone']
    ordering_fields = ['name', 'code', 'city', 'created_at']

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return Branch.objects.none()

        return Branch.objects.filter(company=tenant).select_related('manager')

    def perform_create(self, serializer):
        branch = serializer.save()
        log_audit_event(self.request, 'create', 'Branch', branch.id, {'name': branch.name, 'code': branch.code})

    def perform_update(self, serializer):
        branch = serializer.save()
        log_audit_event(self.request, 'update', 'Branch', branch.id, {'name': branch.name, 'code': branch.code})

    def perform_destroy(self, instance):
        log_audit_event(self.request, 'delete', 'Branch', instance.id, {'name': instance.name, 'code': instance.code})
        instance.delete()

    @action(detail=True, methods=['post'], permission_classes=[IsDispatcherOrAdmin])
    def assign_vehicle(self, request, pk=None):
        branch = self.get_object()
        tenant = resolve_tenant(request)
        vehicle_id = request.data.get('vehicle_id') or request.data.get('vehicle')
        if not vehicle_id:
            return Response({'error': 'vehicle_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        if not is_valid_uuid(vehicle_id):
            return Response({'error': 'Invalid vehicle_id format.'}, status=status.HTTP_400_BAD_REQUEST)
        from apps.vehicles.models import Vehicle
        try:
            vehicle = Vehicle.objects.get(id=vehicle_id, company=tenant)
        except Vehicle.DoesNotExist:
            return Response({'error': 'Vehicle not found or does not belong to your company.'}, status=status.HTTP_404_NOT_FOUND)

        vehicle.branch = branch
        vehicle.save(update_fields=['branch'])
        log_audit_event(
            request, 'assign_vehicle', 'Branch', branch.id,
            {'vehicle_id': str(vehicle.id), 'vehicle_reg': vehicle.registration_number, 'branch': branch.name}
        )
        return Response({
            'status': 'success',
            'message': f"Vehicle {vehicle.registration_number} successfully assigned to {branch.name}.",
            'vehicle_id': str(vehicle.id),
            'branch_id': str(branch.id),
            'vehicles_count': branch.vehicles.count()
        })

    @action(detail=True, methods=['post'], permission_classes=[IsDispatcherOrAdmin])
    def unassign_vehicle(self, request, pk=None):
        branch = self.get_object()
        tenant = resolve_tenant(request)
        vehicle_id = request.data.get('vehicle_id') or request.data.get('vehicle')
        if not vehicle_id:
            return Response({'error': 'vehicle_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        if not is_valid_uuid(vehicle_id):
            return Response({'error': 'Invalid vehicle_id format.'}, status=status.HTTP_400_BAD_REQUEST)
        from apps.vehicles.models import Vehicle
        try:
            vehicle = Vehicle.objects.get(id=vehicle_id, company=tenant, branch=branch)
        except Vehicle.DoesNotExist:
            return Response({'error': 'Vehicle not found or not assigned to this branch.'}, status=status.HTTP_404_NOT_FOUND)
        vehicle.branch = None
        vehicle.save(update_fields=['branch'])
        log_audit_event(
            request, 'unassign_vehicle', 'Branch', branch.id,
            {'vehicle_id': str(vehicle.id), 'vehicle_reg': vehicle.registration_number}
        )
        return Response({
            'status': 'success',
            'message': f"Vehicle {vehicle.registration_number} unassigned from {branch.name}.",
            'vehicles_count': branch.vehicles.count()
        })


class PlatformAdminCompanyViewSet(viewsets.ModelViewSet):
    """
    Platform Superadmin Management of Tenant Companies:
    - List all companies with subscription status, fleet sizes, user counts.
    - Approve newly registered companies.
    - Suspend / Reactivate companies with audit logging.
    """
    serializer_class = PlatformAdminCompanySerializer
    permission_classes = [IsSuperAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'slug', 'email', 'tax_id', 'city']
    ordering_fields = ['name', 'created_at', 'is_active']

    def get_queryset(self):
        return Company.objects.all().order_by('-created_at')

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        company = self.get_object()
        company.is_active = True
        company.save(update_fields=['is_active'])
        log_audit_event(request, 'approve', 'Company', company.id, {'status': 'active'})
        return Response({'status': 'success', 'message': f"Company '{company.name}' approved and activated."})

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['post'])
    def suspend(self, request, pk=None):
        company = self.get_object()
        reason = request.data.get('reason', 'Administrative suspension.')
        company.is_active = False
        company.save(update_fields=['is_active'])
        log_audit_event(request, 'suspend', 'Company', company.id, {'reason': reason})
        return Response({'status': 'success', 'message': f"Company '{company.name}' suspended.", 'reason': reason})

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=['post'])
    def reactivate(self, request, pk=None):
        company = self.get_object()
        company.is_active = True
        company.save(update_fields=['is_active'])
        log_audit_event(request, 'reactivate', 'Company', company.id, {'status': 'active'})
        return Response({'status': 'success', 'message': f"Company '{company.name}' restored to active."})

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=['get'])
    def platform_overview(self, request):
        total_companies = Company.objects.count()
        active_companies = Company.objects.filter(is_active=True).count()
        suspended_companies = Company.objects.filter(is_active=False).count()

        from apps.vehicles.models import Vehicle
        from apps.drivers.models import DriverProfile
        from apps.trips.models import Trip
        from apps.subscriptions.models import Subscription, Invoice
        from decimal import Decimal

        total_vehicles = Vehicle.objects.count()
        total_drivers = DriverProfile.objects.count()
        total_trips = Trip.objects.count()
        total_users = User.objects.count()

        active_subs = Subscription.objects.filter(status='active').select_related('plan')
        mrr = sum([s.plan.price_monthly for s in active_subs], Decimal('0.00'))

        paid_invoices_amount = Invoice.objects.filter(status='paid').aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        plan_counts = {}
        for sub in active_subs:
            p_name = sub.plan.name if sub.plan else 'Unknown'
            plan_counts[p_name] = plan_counts.get(p_name, 0) + 1

        recent_companies = PlatformAdminCompanySerializer(
            Company.objects.all().order_by('-created_at')[:5],
            many=True,
            context={'request': request}
        ).data

        return Response({
            'total_companies': total_companies,
            'active_companies': active_companies,
            'suspended_companies': suspended_companies,
            'total_users': total_users,
            'total_vehicles': total_vehicles,
            'total_drivers': total_drivers,
            'total_trips': total_trips,
            'mrr': float(mrr),
            'arr': float(mrr * 12),
            'mrr_inr': float(mrr),
            'arr_inr': float(mrr * 12),
            'paid_revenue_ytd': float(paid_invoices_amount),
            'lifetime_paid_revenue_inr': float(paid_invoices_amount),
            'plan_distribution': plan_counts,
            'subscription_breakdown': plan_counts,
            'recent_companies': recent_companies,
        })
