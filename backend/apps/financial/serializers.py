from rest_framework import serializers
from decimal import Decimal
from apps.financial.models import ExpenseCategory, Expense, RevenueRecord
from apps.common.permissions import resolve_tenant


class ExpenseCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseCategory
        fields = ['id', 'name', 'code', 'is_tax_deductible', 'description']
        read_only_fields = ['id']


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    trip_number = serializers.CharField(source='trip.trip_number', read_only=True)
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payment_method_display = serializers.CharField(source='get_payment_method_display', read_only=True)
    approved_by_email = serializers.CharField(source='approved_by.email', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.get_full_name', read_only=True)

    class Meta:
        model = Expense
        fields = [
            'id', 'expense_number', 'category', 'category_name',
            'trip', 'trip_number', 'vehicle', 'vehicle_registration',
            'driver', 'driver_name', 'amount', 'liters_fuel',
            'expense_date', 'payment_method', 'payment_method_display',
            'status', 'status_display', 'receipt_file', 'description',
            'approved_by', 'approved_by_email', 'approved_by_name', 'approved_at',
            'rejection_reason', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'status', 'approved_by', 'approved_at', 'rejection_reason', 'created_at', 'updated_at']

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value

    def create(self, validated_data):
        validated_data['company'] = resolve_tenant(self.context['request'])
        if 'expense_number' not in validated_data or not validated_data['expense_number']:
            import uuid
            validated_data['expense_number'] = f"EXP-{uuid.uuid4().hex[:8].upper()}"
        return super().create(validated_data)


class RevenueRecordSerializer(serializers.ModelSerializer):
    trip_number = serializers.CharField(source='trip.trip_number', read_only=True)
    status_display = serializers.CharField(source='get_payment_status_display', read_only=True)

    class Meta:
        model = RevenueRecord
        fields = [
            'id', 'trip', 'trip_number', 'customer_name',
            'invoice_number', 'amount', 'payment_status',
            'status_display', 'received_date', 'notes', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def create(self, validated_data):
        validated_data['company'] = resolve_tenant(self.context['request'])
        return super().create(validated_data)
