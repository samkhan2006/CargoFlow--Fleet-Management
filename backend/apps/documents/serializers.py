from rest_framework import serializers
from apps.documents.models import CompanyDocument
from apps.common.permissions import resolve_tenant
from apps.common.validators import validate_date_range


class CompanyDocumentSerializer(serializers.ModelSerializer):
    doc_type_display = serializers.CharField(source='get_doc_type_display', read_only=True)

    class Meta:
        model = CompanyDocument
        fields = [
            'id', 'title', 'doc_type', 'doc_type_display',
            'document_number', 'issue_date', 'expiry_date',
            'document_file', 'is_verified', 'notes', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        issue_date = attrs.get('issue_date', getattr(self.instance, 'issue_date', None))
        expiry_date = attrs.get('expiry_date', getattr(self.instance, 'expiry_date', None))
        validate_date_range(issue_date, expiry_date)
        return attrs

    def create(self, validated_data):
        validated_data['company'] = resolve_tenant(self.context['request'])
        return super().create(validated_data)
