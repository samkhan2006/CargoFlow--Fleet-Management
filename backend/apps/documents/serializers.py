from rest_framework import serializers
from apps.documents.models import CompanyDocument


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

    def create(self, validated_data):
        validated_data['company'] = self.context['request'].tenant
        return super().create(validated_data)
