from django.urls import path
from apps.subscriptions.views import (
    PlanListView, CurrentSubscriptionView,
    UpgradeSubscriptionView, InvoiceListView, PaymentWebhookView,
    GatewayWebhookView, CreateOrderView, ReconcilePaymentsView
)

urlpatterns = [
    path('plans/', PlanListView.as_view(), name='plan-list'),
    path('current/', CurrentSubscriptionView.as_view(), name='subscription-current'),
    path('upgrade/', UpgradeSubscriptionView.as_view(), name='subscription-upgrade'),
    path('order/', CreateOrderView.as_view(), name='subscription-order'),
    path('reconcile/', ReconcilePaymentsView.as_view(), name='subscription-reconcile'),
    path('invoices/', InvoiceListView.as_view(), name='invoice-list'),
    path('webhook/<str:gateway>/', GatewayWebhookView.as_view(), name='subscription-gateway-webhook'),
    path('webhook/', PaymentWebhookView.as_view(), name='subscription-webhook'),
]
