import os
import mimetypes
from datetime import timedelta
from django.utils import timezone
from django.http import FileResponse
from rest_framework import viewsets, views, permissions, status
from rest_framework.response import Response

from apps.documents.models import CompanyDocument
from apps.documents.serializers import CompanyDocumentSerializer
from apps.vehicles.models import VehicleDocument
from apps.drivers.models import DriverDocument
from apps.common.permissions import IsTenantMember, IsDispatcherOrAdmin, resolve_tenant, is_valid_uuid
from drf_spectacular.utils import extend_schema, OpenApiTypes


class CompanyDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = CompanyDocumentSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsTenantMember()]
        return [IsDispatcherOrAdmin()]

    def get_queryset(self):
        tenant = resolve_tenant(self.request)
        if not tenant:
            return CompanyDocument.objects.none()
        return CompanyDocument.objects.filter(company=tenant)

    def perform_create(self, serializer):
        tenant = resolve_tenant(self.request)
        if not tenant:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Active company context required.")
        serializer.save(company=tenant)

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

        raw_days = request.query_params.get('days', '30')
        try:
            days_ahead = int(raw_days)
            if days_ahead < 0 or days_ahead > 3650:
                return Response(
                    {'detail': "Query parameter 'days' must be an integer between 0 and 3650."},
                    status=status.HTTP_400_BAD_REQUEST
                )
        except (ValueError, TypeError):
            return Response(
                {'detail': "Invalid 'days' parameter. Must be a valid integer."},
                status=status.HTTP_400_BAD_REQUEST
            )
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


class DocumentStreamView(views.APIView):
    """
    Secure authenticated streaming view for vehicle, driver, and company documents.
    Enforces strict tenant isolation and streams the file inline or as attachment.
    """
    permission_classes = [IsTenantMember]

    def get(self, request, category: str, doc_id: str):
        if not is_valid_uuid(doc_id):
            return Response({'detail': 'Invalid document identifier format.'}, status=status.HTTP_400_BAD_REQUEST)
        tenant = resolve_tenant(request)
        if not tenant:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        category = category.lower()
        doc = None
        if category == 'vehicle':
            doc = VehicleDocument.objects.filter(company=tenant, id=doc_id).first()
        elif category == 'driver':
            doc = DriverDocument.objects.filter(company=tenant, id=doc_id).first()
        elif category == 'company':
            doc = CompanyDocument.objects.filter(company=tenant, id=doc_id).first()
        else:
            return Response(
                {'detail': f"Invalid document category '{category}'. Must be vehicle, driver, or company."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not doc:
            return Response({'detail': 'Document record not found in company tenant.'}, status=status.HTTP_404_NOT_FOUND)

        if not doc.document_file or not doc.document_file.name:
            return Response({'detail': 'No document file has been uploaded for this record.'}, status=status.HTTP_404_NOT_FOUND)

        try:
            if not doc.document_file.storage.exists(doc.document_file.name):
                return Response({'detail': 'Uploaded document file is missing from server storage.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception:
            pass

        try:
            file_handle = doc.document_file.open('rb')
        except Exception as e:
            return Response({'detail': f'Could not open document file: {str(e)}'}, status=status.HTTP_404_NOT_FOUND)

        mime_type, _ = mimetypes.guess_type(doc.document_file.name)
        if not mime_type:
            fname = doc.document_file.name.lower()
            if fname.endswith('.pdf'):
                mime_type = 'application/pdf'
            elif fname.endswith(('.jpg', '.jpeg')):
                mime_type = 'image/jpeg'
            elif fname.endswith('.png'):
                mime_type = 'image/png'
            elif fname.endswith('.webp'):
                mime_type = 'image/webp'
            else:
                mime_type = 'application/octet-stream'

        is_download = request.query_params.get('download') in ['1', 'true', 'yes']
        filename = os.path.basename(doc.document_file.name)
        disposition = 'attachment' if is_download else 'inline'

        response = FileResponse(file_handle, content_type=mime_type)
        response['Content-Disposition'] = f'{disposition}; filename="{filename}"'
        return response


class DocumentMetadataView(views.APIView):
    """
    Returns rich metadata and secure stream URLs for previewing documents in-app.
    """
    permission_classes = [IsTenantMember]

    def get(self, request, category: str, doc_id: str):
        if not is_valid_uuid(doc_id):
            return Response({'detail': 'Invalid document identifier format.'}, status=status.HTTP_400_BAD_REQUEST)
        tenant = resolve_tenant(request)
        if not tenant:
            return Response({'detail': 'Tenant context required.'}, status=status.HTTP_400_BAD_REQUEST)

        category = category.lower()
        doc = None
        target_name = ''
        title = ''
        if category == 'vehicle':
            doc = VehicleDocument.objects.filter(company=tenant, id=doc_id).select_related('vehicle').first()
            if doc and doc.vehicle:
                target_name = f"{doc.vehicle.registration_number} ({doc.vehicle.get_vehicle_type_display()})"
                title = f"{doc.get_doc_type_display()} - {doc.vehicle.registration_number}"
        elif category == 'driver':
            doc = DriverDocument.objects.filter(company=tenant, id=doc_id).select_related('driver').first()
            if doc and doc.driver:
                target_name = doc.driver.full_name
                title = f"{doc.get_doc_type_display()} - {doc.driver.full_name}"
        elif category == 'company':
            doc = CompanyDocument.objects.filter(company=tenant, id=doc_id).first()
            if doc:
                target_name = tenant.name
                title = doc.title or doc.get_doc_type_display()
        else:
            return Response({'detail': f"Invalid category '{category}'."}, status=status.HTTP_400_BAD_REQUEST)

        if not doc:
            return Response({'detail': 'Document record not found in company tenant.'}, status=status.HTTP_404_NOT_FOUND)

        has_file = bool(doc.document_file and doc.document_file.name)
        file_name = os.path.basename(doc.document_file.name) if has_file else None

        file_missing = False
        if has_file:
            try:
                if not doc.document_file.storage.exists(doc.document_file.name):
                    file_missing = True
            except Exception:
                file_missing = False

        mime_type = None
        if file_name:
            mime_type, _ = mimetypes.guess_type(file_name)
            if not mime_type and file_name.lower().endswith('.pdf'):
                mime_type = 'application/pdf'

        stream_url = request.build_absolute_uri(f"/api/v1/documents/stream/{category}/{doc_id}/")
        download_url = f"{stream_url}?download=1"

        return Response({
            'id': str(doc.id),
            'category': category,
            'title': title,
            'target_name': target_name,
            'doc_type': doc.doc_type,
            'doc_type_display': doc.get_doc_type_display(),
            'document_number': getattr(doc, 'document_number', '') or '',
            'issue_date': getattr(doc, 'issue_date', None),
            'expiry_date': getattr(doc, 'expiry_date', None),
            'is_verified': getattr(doc, 'is_verified', True),
            'notes': getattr(doc, 'notes', '') or '',
            'created_at': doc.created_at,
            'has_file': has_file,
            'file_missing': file_missing,
            'file_name': file_name,
            'mime_type': mime_type,
            'stream_url': stream_url,
            'download_url': download_url,
        })
