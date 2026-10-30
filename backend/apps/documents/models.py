from django.db import models
from apps.common.models import BaseTenantModel
from apps.common.validators import validate_document_file


class CompanyDocument(BaseTenantModel):
    DOC_TYPE_CHOICES = [
        ('incorporation', 'Certificate of Incorporation / Registration'),
        ('gst_certificate', 'GST Registration Certificate'),
        ('pan_card', 'Company PAN / Tax Card'),
        ('trade_license', 'Municipal Trade / Operating License'),
        ('msme_udyam', 'MSME / Udyam Certificate'),
        ('customer_contract', 'Customer Master Service Agreement (MSA)'),
        ('vendor_agreement', 'Vendor / Supplier Agreement'),
        ('insurance_policy', 'Corporate Liability Insurance'),
        ('other', 'Other Corporate Document'),
    ]

    title = models.CharField(max_length=200)
    doc_type = models.CharField(max_length=30, choices=DOC_TYPE_CHOICES, default='other')
    document_number = models.CharField(max_length=100, blank=True, default='')
    issue_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)
    document_file = models.FileField(upload_to='company_docs/', null=True, blank=True, validators=[validate_document_file])
    is_verified = models.BooleanField(default=True)
    notes = models.TextField(blank=True, default='')

    class Meta:
        indexes = [
            models.Index(fields=['company', 'expiry_date']),
            models.Index(fields=['doc_type']),
        ]
        ordering = ['expiry_date', '-created_at']

    def __str__(self):
        return f"{self.title} ({self.get_doc_type_display()})"
