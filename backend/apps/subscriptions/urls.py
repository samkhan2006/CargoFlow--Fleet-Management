from django.urls import path
from apps.subscriptions.views import (
    PlanListView, CurrentSubscriptionView,
    UpgradeSubscriptionView, InvoiceListView, PaymentWebhookView
)

urlpatterns = [
    path('plans/', PlanListView.as_view(), name='plan-list'),
    path('current/', CurrentSubscriptionView.as_view(), name='subscription-current'),
    path('upgrade/', UpgradeSubscriptionView.as_view(), name='subscription-upgrade'),
    path('invoices/', InvoiceListView.as_view(), name='invoice-list'),
    path('webhook/', PaymentWebhookView.as_view(), name='subscription-webhook'),
]
