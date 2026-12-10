from rest_framework import serializers
from decimal import Decimal
from django.db import models
from apps.financial.models import ExpenseCategory, Expense, RevenueRecord, FuelEntry
from apps.common.permissions import resolve_tenant
from apps.common.validators import validate_tenant_relation


class ExpenseCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseCategory
        fields = ['id', 'name', 'code', 'is_tax_deductible', 'description']
        read_only_fields = ['id']

    def validate_code(self, value):
        cleaned = value.strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Category code cannot be blank.")
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        if company:
            qs = ExpenseCategory.objects.filter(company=company, code__iexact=cleaned)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError(f"Expense category code '{cleaned}' already exists in your company.")
        return cleaned


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_code = serializers.CharField(source='category.code', read_only=True)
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
            'id', 'expense_number', 'category', 'category_name', 'category_code',
            'trip', 'trip_number', 'vehicle', 'vehicle_registration',
            'driver', 'driver_name', 'amount', 'liters_fuel',
            'expense_date', 'payment_method', 'payment_method_display',
            'status', 'status_display', 'receipt_file', 'description',
            'approved_by', 'approved_by_email', 'approved_by_name', 'approved_at',
            'rejection_reason', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'status', 'approved_by', 'approved_at', 'rejection_reason', 'created_at', 'updated_at']
        extra_kwargs = {
            'expense_number': {'required': False, 'allow_blank': True},
            'vehicle': {'required': False, 'allow_null': True},
            'trip': {'required': False, 'allow_null': True},
            'driver': {'required': False, 'allow_null': True},
            'liters_fuel': {'required': False, 'allow_null': True},
        }

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)

        # Convert empty strings to None for optional relational fields
        for field in ['vehicle', 'trip', 'driver', 'liters_fuel']:
            if field in data and (data[field] == '' or data[field] is None):
                data[field] = None

        # Resolve category if code or name is passed instead of UUID
        cat_val = data.get('category')
        if cat_val and isinstance(cat_val, str):
            import uuid
            try:
                uuid.UUID(cat_val)
            except ValueError:
                request = self.context.get('request')
                tenant = resolve_tenant(request) if request else None
                if tenant:
                    cat_obj = ExpenseCategory.objects.filter(company=tenant).filter(
                        models.Q(code__iexact=cat_val) | models.Q(name__iexact=cat_val)
                    ).first()
                    if not cat_obj:
                        from apps.financial.models import ensure_default_categories
                        ensure_default_categories(tenant)
                        cat_obj = ExpenseCategory.objects.filter(company=tenant).filter(
                            models.Q(code__iexact=cat_val) | models.Q(name__iexact=cat_val)
                        ).first()
                    if cat_obj:
                        data['category'] = str(cat_obj.id)

        return super().to_internal_value(data)

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value

    def validate_liters_fuel(self, value):
        if value is not None and value <= Decimal('0.00'):
            raise serializers.ValidationError("Fuel liters must be greater than zero.")
        return value

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        validate_tenant_relation(attrs.get('category'), company, 'category', 'expense category')
        validate_tenant_relation(attrs.get('trip'), company, 'trip', 'trip')
        validate_tenant_relation(attrs.get('vehicle'), company, 'vehicle', 'vehicle')
        validate_tenant_relation(attrs.get('driver'), company, 'driver', 'driver')
        return attrs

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

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Revenue amount must be greater than zero.")
        return value

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        trip = attrs.get('trip')
        validate_tenant_relation(trip, company, 'trip', 'trip')
        if trip:
            existing = RevenueRecord.objects.filter(trip=trip)
            if self.instance:
                existing = existing.exclude(id=self.instance.id)
            if existing.exists():
                raise serializers.ValidationError({'trip': 'A revenue record already exists for this trip.'})
        return attrs

    def create(self, validated_data):
        validated_data['company'] = resolve_tenant(self.context['request'])
        return super().create(validated_data)


class FuelEntrySerializer(serializers.ModelSerializer):
    entry_number = serializers.CharField(required=False, allow_blank=True)
    total_cost = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    vehicle_registration = serializers.CharField(source='vehicle.registration_number', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True)
    trip_number = serializers.CharField(source='trip.trip_number', read_only=True)
    payment_method_display = serializers.CharField(source='get_payment_method_display', read_only=True)
    fuel_type_display = serializers.CharField(source='get_fuel_type_display', read_only=True)

    class Meta:
        model = FuelEntry
        fields = [
            'id', 'entry_number', 'vehicle', 'vehicle_registration',
            'driver', 'driver_name', 'trip', 'trip_number',
            'fuel_date', 'fuel_type', 'fuel_type_display',
            'quantity_litres', 'price_per_litre', 'total_cost',
            'odometer', 'fuel_station', 'station_vendor',
            'payment_method', 'payment_method_display', 'is_full_tank',
            'receipt_number', 'receipt_file', 'notes',
            'km_per_litre', 'cost_per_km', 'is_unusual_consumption',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'km_per_litre', 'cost_per_km', 'is_unusual_consumption', 'created_at', 'updated_at']

    def validate(self, attrs):
        request = self.context.get('request')
        company = resolve_tenant(request) if request else None
        validate_tenant_relation(attrs.get('vehicle'), company, 'vehicle', 'vehicle')
        validate_tenant_relation(attrs.get('driver'), company, 'driver', 'driver')
        validate_tenant_relation(attrs.get('trip'), company, 'trip', 'trip')

        quantity = attrs.get('quantity_litres')
        price = attrs.get('price_per_litre')
        total_cost = attrs.get('total_cost')
        if quantity is not None and quantity <= Decimal('0.00'):
            raise serializers.ValidationError({"quantity_litres": "Quantity must be greater than zero."})
        if price is not None and price <= Decimal('0.00'):
            raise serializers.ValidationError({"price_per_litre": "Price per litre must be greater than zero."})
        if total_cost is not None and total_cost < Decimal('0.00'):
            raise serializers.ValidationError({"total_cost": "Total cost cannot be negative."})

        # Calculate total cost if missing or zero
        if not attrs.get('total_cost') and quantity and price:
            attrs['total_cost'] = (quantity * price).quantize(Decimal('0.01'))

        return attrs

    def create(self, validated_data):
        company = resolve_tenant(self.context['request'])
        validated_data['company'] = company
        if not validated_data.get('entry_number'):
            import uuid
            validated_data['entry_number'] = f"FUEL-{uuid.uuid4().hex[:8].upper()}"

        fuel_entry = FuelEntry(**validated_data)
        fuel_entry.calculate_efficiency()
        fuel_entry.save()

        # Update vehicle odometer if this entry is higher
        if fuel_entry.vehicle and fuel_entry.odometer > fuel_entry.vehicle.odometer:
            fuel_entry.vehicle.odometer = fuel_entry.odometer
            fuel_entry.vehicle.save(update_fields=['odometer'])

        # Create or update corresponding expense under Fuel category
        try:
            fuel_cat, _ = ExpenseCategory.objects.get_or_create(
                company=company,
                code='fuel',
                defaults={'name': 'Fuel & Diesel', 'is_tax_deductible': True}
            )
            Expense.objects.create(
                company=company,
                expense_number=f"EXP-{fuel_entry.entry_number}",
                category=fuel_cat,
                vehicle=fuel_entry.vehicle,
                driver=fuel_entry.driver,
                trip=fuel_entry.trip,
                amount=fuel_entry.total_cost,
                liters_fuel=fuel_entry.quantity_litres,
                expense_date=fuel_entry.fuel_date,
                payment_method=fuel_entry.payment_method if fuel_entry.payment_method in dict(Expense.PAYMENT_METHOD_CHOICES) else 'cash',
                status='approved',
                description=f"Auto-logged from Refuelling {fuel_entry.entry_number} at {fuel_entry.fuel_station}",
            )
        except Exception:
            pass

        return fuel_entry
