from datetime import timedelta
from django.utils import timezone
from rest_framework import viewsets, views, permissions, status
from rest_framework.response import Response

from apps.documents.models import CompanyDocument
from apps.documents.serializers import CompanyDocumentSerializer
from apps.vehicles.models import VehicleDocument
from apps.drivers.models import DriverDocument
from apps.common.permissions import IsTenantMember, IsCompanyAdmin, resolve_tenant
from drf_spectacular.utils import extend_schema, OpenApiTypes


class CompanyDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = CompanyDocumentSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsCompanyAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return CompanyDocument.objects.none()
        return CompanyDocument.objects.filter(company=tenant)

    def perform_create(self, serializer):
        serializer.save(company=resolve_tenant(self.request))

    def perform_update(self, serializer):
        from apps.notifications.models import Notification
        from apps.audit.models import log_audit_event
        from django.db.models import Q

        prev_instance = serializer.instance
        prev_expiry = getattr(prev_instance, 'expiry_date', None)

        instance = serializer.save()
        new_expiry = instance.expiry_date
        file_replaced = bool('document_file' in self.request.FILES)

        Notification.objects.filter(
            company=instance.company,
            notification_type='document_expiry'
        ).filter(
            Q(document_id=instance.id) |
            Q(title__icontains=instance.document_number) |
            Q(message__icontains=instance.document_number)
        ).update(is_resolved=True, is_read=True)

        log_audit_event(
            request=self.request,
            action='update',
            resource_type='CompanyDocument',
            resource_id=str(instance.id),
            details={
                'event': 'document_renewal_or_edit',
                'title': instance.title,
                'doc_type': instance.doc_type,
                'document_number': instance.document_number,
                'previous_expiry': str(prev_expiry) if prev_expiry else None,
                'new_expiry': str(new_expiry) if new_expiry else None,
                'file_replaced': file_replaced,
            }
        )


@extend_schema(responses={200: OpenApiTypes.OBJECT})
class ExpiringDocumentsView(views.APIView):
    """
    Unified compliance scanner: aggregates all vehicle documents, driver documents,
    and company documents that are expiring within the next 30 days or already expired.
    """
    permission_classes = [IsTenantMember]

    def get(self, request):
        company = resolve_tenant(request)
        if not company:
            return Response([])

        days_ahead = int(request.query_params.get('days', 30))
        now = timezone.now().date()
        future_limit = now + timedelta(days=days_ahead)

        expiring_items = []

        # 1. Vehicle Documents
        v_docs = VehicleDocument.objects.filter(
            company=company,
            expiry_date__lte=future_limit
        ).select_related('vehicle')

        for vd in v_docs:
            days_left = (vd.expiry_date - now).days if vd.expiry_date else None
            expiring_items.append({
                'id': str(vd.id),
                'category': 'vehicle',
                'target': vd.vehicle.registration_number,
                'target_id': str(vd.vehicle.id),
                'doc_type': vd.get_doc_type_display(),
                'raw_doc_type': vd.doc_type,
                'document_number': vd.document_number,
                'issue_date': str(vd.issue_date) if vd.issue_date else None,
                'expiry_date': str(vd.expiry_date) if vd.expiry_date else None,
                'notes': getattr(vd, 'notes', '') or '',
                'document_file': vd.document_file.url if vd.document_file else None,
                'days_remaining': days_left,
                'status': 'expired' if days_left is not None and days_left < 0 else 'expiring_soon'
            })

        # 2. Driver Documents
        d_docs = DriverDocument.objects.filter(
            company=company,
            expiry_date__lte=future_limit
        ).select_related('driver')

        for dd in d_docs:
            days_left = (dd.expiry_date - now).days if dd.expiry_date else None
            expiring_items.append({
                'id': str(dd.id),
                'category': 'driver',
                'target': dd.driver.full_name,
                'target_id': str(dd.driver.id),
                'doc_type': dd.get_doc_type_display(),
                'raw_doc_type': dd.doc_type,
                'document_number': dd.document_number,
                'issue_date': None,
                'expiry_date': str(dd.expiry_date) if dd.expiry_date else None,
                'notes': '',
                'document_file': dd.document_file.url if dd.document_file else None,
                'days_remaining': days_left,
                'status': 'expired' if days_left is not None and days_left < 0 else 'expiring_soon'
            })

        # 3. Company Documents
        c_docs = CompanyDocument.objects.filter(
            company=company,
            expiry_date__lte=future_limit
        )

        for cd in c_docs:
            days_left = (cd.expiry_date - now).days if cd.expiry_date else None
            expiring_items.append({
                'id': str(cd.id),
                'category': 'company',
                'target': cd.title,
                'target_id': str(cd.id),
                'doc_type': cd.get_doc_type_display(),
                'raw_doc_type': cd.doc_type,
                'document_number': cd.document_number,
                'issue_date': str(cd.issue_date) if cd.issue_date else None,
                'expiry_date': str(cd.expiry_date) if cd.expiry_date else None,
                'notes': getattr(cd, 'notes', '') or '',
                'document_file': cd.document_file.url if cd.document_file else None,
                'days_remaining': days_left,
                'status': 'expired' if days_left is not None and days_left < 0 else 'expiring_soon'
            })

        # Sort by days_remaining ascending
        expiring_items.sort(key=lambda x: x['days_remaining'] if x['days_remaining'] is not None else 9999)

        return Response(expiring_items)
