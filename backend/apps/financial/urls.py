from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.financial.views import (
    ExpenseCategoryViewSet, ExpenseViewSet, RevenueRecordViewSet,
    FinancialAnalyticsView, ExportExpensesCSVView
)

router = DefaultRouter()
router.register(r'categories', ExpenseCategoryViewSet, basename='expense-category')
router.register(r'revenues', RevenueRecordViewSet, basename='revenue')
router.register(r'expenses', ExpenseViewSet, basename='expense')

urlpatterns = [
    path('analytics/', FinancialAnalyticsView.as_view(), name='financial-analytics'),
    path('export/csv/', ExportExpensesCSVView.as_view(), name='expenses-export-csv'),
    path('', include(router.urls)),
]
