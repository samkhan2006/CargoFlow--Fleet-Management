import uuid
from django.db import models


class TimeStampedModel(models.Model):
    """Abstract base model with created and updated timestamps."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class BaseTenantModel(TimeStampedModel):
    """
    Abstract base model for multi-tenant data isolation.
    Every tenant-owned entity links directly to a Company.
    """
    company = models.ForeignKey(
        'accounts.Company',
        on_delete=models.CASCADE,
        related_name="%(class)ss",
        db_index=True
    )

    class Meta:
        abstract = True
