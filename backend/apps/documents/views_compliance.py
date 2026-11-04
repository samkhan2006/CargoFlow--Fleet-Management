from rest_framework import views, status, permissions
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiTypes

from apps.common.permissions import IsTenantMember, IsDispatcherOrAdmin, resolve_tenant
from apps.vehicles.models import Vehicle
from apps.drivers.models import DriverProfile
from apps.documents.compliance_engine import ComplianceEngine


class ComplianceOverviewView(views.APIView):
    """
    Fleet Compliance Overview dashboard endpoint.
    Aggregates statutory verification KPIs, expiring licence counts,
    vehicle compliance health, and document expiry metrics.
    """
    permission_classes = [IsTenantMember]

    @extend_schema(
        parameters=[
            OpenApiParameter('branch', OpenApiTypes.STR, description='Filter by branch/hub UUID'),
            OpenApiParameter('vehicle', OpenApiTypes.STR, description='Filter by vehicle UUID'),
            OpenApiParameter('search', OpenApiTypes.STR, description='Search query for driver, vehicle, or licence'),
        ],
        responses={200: OpenApiTypes.OBJECT}
    )
    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        branch_id = request.query_params.get('branch')
        vehicle_id = request.query_params.get('vehicle')
        search = request.query_params.get('search')

        data = ComplianceEngine.get_compliance_overview(
            company=company,
            branch_id=branch_id,
            vehicle_id=vehicle_id,
            search=search
        )
        return Response(data, status=status.HTTP_200_OK)


class TripEligibilityCheckView(views.APIView):
    """
    Trip eligibility pre-flight check endpoint.
    Validates driver verification & licence validity alongside vehicle operational and document compliance.
    """
    permission_classes = [IsTenantMember]

    @extend_schema(
        parameters=[
            OpenApiParameter('driver_id', OpenApiTypes.STR, description='Driver profile UUID'),
            OpenApiParameter('vehicle_id', OpenApiTypes.STR, description='Vehicle UUID'),
        ],
        responses={200: OpenApiTypes.OBJECT}
    )
    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        driver_id = request.query_params.get('driver_id')
        vehicle_id = request.query_params.get('vehicle_id')

        driver = None
        vehicle = None

        if driver_id:
            driver = DriverProfile.objects.filter(company=company, id=driver_id).first()
            if not driver:
                return Response({'detail': 'Driver not found in your company.'}, status=status.HTTP_404_NOT_FOUND)

        if vehicle_id:
            vehicle = Vehicle.objects.filter(company=company, id=vehicle_id).first()
            if not vehicle:
                return Response({'detail': 'Vehicle not found in your company.'}, status=status.HTTP_404_NOT_FOUND)

        result = ComplianceEngine.validate_trip_eligibility(
            driver=driver,
            vehicle=vehicle
        )
        return Response(result, status=status.HTTP_200_OK)


class RunComplianceChecksView(views.APIView):
    """
    On-demand or webhook compliance monitoring scan.
    Evaluates 30d, 15d, 7d, and expired milestones, deduplicating notifications.
    """
    permission_classes = [IsDispatcherOrAdmin]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        results = ComplianceEngine.run_compliance_monitoring(company=company)
        return Response({
            'status': 'success',
            'scanned': results
        }, status=status.HTTP_200_OK)
