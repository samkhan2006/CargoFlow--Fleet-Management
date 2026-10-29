export type RoleType =
  | 'superadmin'
  | 'company_admin'
  | 'dispatcher'
  | 'driver'
  | 'accountant'
  | 'maintenance'
  | 'viewer';

export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  role: RoleType;
  company: string | null;
  company_name: string | null;
  is_email_verified: boolean;
  avatar: string | null;
}

export interface Company {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  tax_id: string;
  is_active: boolean;
}

export interface Plan {
  id: string;
  name: string;
  tier: 'free' | 'starter' | 'pro' | 'enterprise';
  description: string;
  price_monthly: string | number;
  price_annually: string | number;
  max_vehicles: number;
  max_drivers: number;
  max_users: number;
  has_live_tracking: boolean;
  has_maintenance_module: boolean;
  has_advanced_analytics: boolean;
  has_api_access: boolean;
}

export interface Subscription {
  id: string;
  plan: Plan;
  status: 'active' | 'trialing' | 'past_due' | 'cancelled' | 'expired';
  billing_cycle: 'monthly' | 'annually';
  start_date: string;
  end_date: string;
  trial_ends_at: string | null;
  gateway: string;
  gateway_subscription_id: string;
  usage: {
    vehicles: { used: number; limit: number };
    drivers: { used: number; limit: number };
    users: { used: number; limit: number };
  };
  invoices: Invoice[];
}

export interface Invoice {
  id: string;
  invoice_number: string;
  amount: string | number;
  currency: string;
  status: 'paid' | 'pending' | 'failed';
  payment_gateway: string;
  transaction_id: string;
  paid_at: string | null;
  created_at: string;
}

export interface Vehicle {
  id: string;
  registration_number: string;
  make: string;
  model_name: string;
  year: number;
  vehicle_type: string;
  vehicle_type_display: string;
  fuel_type: string;
  capacity_tonnes: string | number;
  odometer: number;
  status: 'available' | 'on_trip' | 'in_maintenance' | 'out_of_service' | 'decommissioned';
  status_display: string;
  preferred_driver: string | null;
  preferred_driver_name: string | null;
  has_gps: boolean;
  last_latitude: number | null;
  last_longitude: number | null;
  last_location_time: string | null;
  is_active: boolean;
  documents?: VehicleDocument[];
}

export interface VehicleDocument {
  id: string;
  vehicle: string;
  doc_type: string;
  doc_type_display: string;
  document_number: string;
  issue_date: string | null;
  expiry_date: string | null;
  is_verified: boolean;
  notes: string;
}

export interface Driver {
  id: string;
  user: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  emergency_contact: string;
  license_number: string;
  license_category: string;
  license_category_display: string;
  license_expiry: string;
  status: 'available' | 'on_trip' | 'on_leave' | 'suspended' | 'inactive';
  status_display: string;
  experience_years: number;
  rating: string | number;
  total_trips_completed: number;
  current_latitude: number | null;
  current_longitude: number | null;
  last_location_time: string | null;
  is_active: boolean;
}

export interface Trip {
  id: string;
  trip_number: string;
  vehicle: string;
  vehicle_registration: string;
  driver: string;
  driver_name: string;
  status: 'scheduled' | 'assigned' | 'in_progress' | 'delayed' | 'completed' | 'cancelled';
  status_display: string;
  origin_name: string;
  origin_lat: number;
  origin_lng: number;
  destination_name: string;
  destination_lat: number;
  destination_lng: number;
  scheduled_departure: string;
  scheduled_arrival: string;
  actual_departure: string | null;
  actual_arrival: string | null;
  cargo_description: string;
  cargo_weight_tonnes: string | number;
  customer_name: string;
  customer_reference: string;
  start_odometer: number | null;
  end_odometer: number | null;
  distance_km: string | number;
  estimated_duration_hours: string | number;
  revenue: string | number;
  cancellation_reason?: string;
  delay_reason?: string;
  notes?: string;
  stops?: RouteStop[];
  incidents?: TripIncident[];
}

export interface RouteStop {
  id: string;
  trip: string;
  stop_order: number;
  stop_name: string;
  latitude: number;
  longitude: number;
  stop_type: string;
  stop_type_display: string;
  actual_arrival: string | null;
  is_completed: boolean;
}

export interface TripIncident {
  id: string;
  trip: string;
  incident_type: string;
  incident_type_display: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  reported_at: string;
  is_resolved: boolean;
  resolution_notes?: string;
}

export interface LiveMapItem {
  vehicle_id: string;
  registration_number: string;
  make: string;
  model_name: string;
  vehicle_type: string;
  status: string;
  tracking_state: 'live' | 'stale' | 'offline' | 'simulated';
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number;
  heading_degrees: number;
  last_location_time: string | null;
  driver_name: string;
  driver_phone: string;
  trip_id: string | null;
  trip_number: string;
  origin_name: string;
  destination_name: string;
}

export interface Expense {
  id: string;
  expense_number: string;
  category: string;
  category_name: string;
  trip: string | null;
  trip_number: string | null;
  vehicle: string | null;
  vehicle_registration: string | null;
  driver: string | null;
  driver_name: string | null;
  amount: string | number;
  liters_fuel: string | number | null;
  expense_date: string;
  payment_method: string;
  payment_method_display: string;
  status: 'submitted' | 'approved' | 'rejected' | 'reimbursed';
  status_display: string;
  description: string;
  approved_by_email?: string;
  rejection_reason?: string;
  created_at: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  code: string;
  is_tax_deductible: boolean;
}

export interface MaintenanceRecord {
  id: string;
  record_number: string;
  vehicle: string;
  vehicle_registration: string;
  service_type: string;
  service_type_display: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  status_display: string;
  service_date: string;
  odometer: number;
  workshop_name: string;
  parts_cost: string | number;
  labor_cost: string | number;
  total_cost: string | number;
  downtime_hours: string | number;
  description: string;
}

export interface MaintenanceSchedule {
  id: string;
  vehicle: string;
  vehicle_registration: string;
  service_title: string;
  interval_km: number;
  last_service_odometer: number;
  next_due_odometer: number;
  next_due_date: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  notification_type_display: string;
  severity: 'info' | 'success' | 'warning' | 'critical';
  is_read: boolean;
  link_url: string;
  created_at: string;
}

export interface ExpiringDocument {
  id: string;
  category: 'vehicle' | 'driver' | 'company';
  target: string;
  target_id: string;
  doc_type: string;
  document_number: string;
  expiry_date: string;
  days_remaining: number;
  status: 'expired' | 'expiring_soon';
}
