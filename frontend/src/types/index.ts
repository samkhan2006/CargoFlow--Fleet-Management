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
  is_active?: boolean;
  avatar: string | null;
  preferred_language?: 'en' | 'hi' | 'mr';
  created_at?: string;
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
  logo?: string | null;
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
  branch?: string | null;
  branch_name?: string | null;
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

export interface DriverDocumentItem {
  id: string;
  driver: string;
  doc_type: string;
  doc_type_display: string;
  document_number: string;
  expiry_date: string | null;
  document_file: string | null;
  is_verified: boolean;
  created_at: string;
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
  status: 'available' | 'on_trip' | 'on_leave' | 'suspended' | 'inactive' | 'decommissioned' | 'pending_verification' | 'rejected' | 'correction_required';
  status_display: string;
  verification_status?: 'pending_verification' | 'verified' | 'rejected' | 'correction_required';
  verification_status_display?: string;
  verified_by?: string | null;
  verified_by_email?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  correction_message?: string | null;
  documents?: DriverDocumentItem[];
  decommission_reason?: string | null;
  decommissioned_at?: string | null;
  experience_years: number;
  rating: string | number;
  total_trips_completed: number;
  current_latitude: number | null;
  current_longitude: number | null;
  last_location_time: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Trip {
  id: string;
  trip_number: string;
  vehicle: string;
  vehicle_registration: string;
  driver: string;
  driver_name: string;
  driver_phone?: string;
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
  customer?: string | null;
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
  proofs_of_delivery?: ProofOfDelivery[];
  shipments?: Shipment[];
}

export interface RouteStop {
  id: string;
  trip: string;
  stop_sequence?: number;
  stop_order?: number;
  location_name?: string;
  stop_name?: string;
  latitude: number;
  longitude: number;
  stop_type: string;
  stop_type_display?: string;
  scheduled_arrival?: string | null;
  planned_arrival?: string | null;
  actual_arrival?: string | null;
  actual_departure?: string | null;
  is_completed: boolean;
  contact_person?: string;
  contact_phone?: string;
  notes?: string;
  delivery_instructions?: string;
}

export interface ProofOfDelivery {
  id: string;
  trip: string;
  trip_number?: string;
  stop?: string | null;
  stop_name?: string | null;
  recipient_name: string;
  recipient_phone?: string;
  delivery_timestamp: string;
  notes?: string;
  signature_data?: string;
  photo?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string;
}

export interface Customer {
  id: string;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  gst_number: string;
  is_active: boolean;
  shipments_count?: number;
  created_at?: string;
}

export interface Shipment {
  id: string;
  tracking_number: string;
  customer: string;
  customer_name?: string;
  trip?: string | null;
  trip_number?: string | null;
  pickup_stop?: string | null;
  delivery_stop?: string | null;
  proof_of_delivery?: string | null;
  has_pod?: boolean;
  status: 'booked' | 'dispatched' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'failed' | 'cancelled';
  status_display: string;
  origin_name: string;
  destination_name: string;
  package_description: string;
  weight_kg: string | number;
  quantity: number;
  public_tracking_token: string;
  is_tracking_active: boolean;
  delivery_instructions: string;
  created_at: string;
}

export interface PublicTrackingData {
  tracking_number: string;
  status: string;
  status_display: string;
  carrier_name: string;
  origin_name: string;
  destination_name: string;
  package_description: string;
  weight_kg: string | number;
  quantity: number;
  delivered_at?: string | null;
  recipient_name?: string | null;
  delivery_instructions?: string;
  created_at: string;
  events_timeline?: Array<{
    event: string;
    timestamp: string;
    completed: boolean;
    recipient?: string | null;
  }>;
}

export interface TeamMember {
  id: string;
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  avatar?: string | null;
  phone: string;
  role: string;
  role_display: string;
  is_active: boolean;
  joined_at: string;
  last_login?: string | null;
}

export interface TeamInvitation {
  id: string;
  email: string;
  role: string;
  role_display: string;
  token: string;
  invited_by?: string;
  invited_by_name?: string;
  company_name?: string;
  expires_at: string;
  is_accepted: boolean;
  is_valid: boolean;
  created_at: string;
}

export interface TripTimelineEvent {
  type?: string;
  event_type?: string;
  title: string;
  description: string;
  timestamp: string;
  status?: 'completed' | 'pending' | 'alert';
  recorded_by?: string;
  metadata?: Record<string, any>;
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
  current_odometer?: number;
  service_title: string;
  interval_km: number;
  last_service_odometer: number;
  next_due_odometer: number;
  interval_months?: number;
  last_service_date?: string | null;
  next_due_date: string | null;
  is_active: boolean;
  is_overdue?: boolean;
  is_upcoming?: boolean;
  km_remaining?: number;
  days_remaining?: number | null;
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
  document_id?: string | null;
  document_type?: string;
  document_expiry_date?: string | null;
  is_resolved?: boolean;
  created_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  total_pages?: number;
  current_page?: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ExpiringDocument {
  id: string;
  category: 'vehicle' | 'driver' | 'company';
  target: string;
  target_id: string;
  doc_type: string;
  raw_doc_type?: string;
  document_number: string;
  issue_date?: string | null;
  expiry_date: string;
  notes?: string;
  document_file?: string | null;
  days_remaining: number;
  status: 'expired' | 'expiring_soon';
}

// Phase 16: Enterprise Operations & Business Intelligence
export interface FuelEntry {
  id: string;
  entry_number: string;
  vehicle: string;
  vehicle_registration?: string;
  driver?: string | null;
  driver_name?: string | null;
  fuel_date: string;
  odometer_reading: number;
  quantity_litres: string | number;
  price_per_litre: string | number;
  total_cost: string | number;
  fuel_station: string;
  fuel_type: string;
  fuel_type_display?: string;
  is_full_tank: boolean;
  distance_since_last_refuel: number | null;
  km_per_litre: string | number | null;
  cost_per_km: string | number | null;
  is_abnormal_consumption: boolean;
  abnormal_reason: string;
  receipt_document: string | null;
  notes: string;
  created_at: string;
}

export interface FuelFleetSummary {
  period_days: number;
  total_entries: number;
  total_litres: number;
  total_spend: number;
  fleet_avg_km_per_litre: number;
  fleet_avg_cost_per_km: number;
  abnormal_entries_count: number;
  top_efficient_vehicles: Array<{ vehicle_id: string; registration: string; avg_km_l: number }>;
  top_consuming_vehicles: Array<{ vehicle_id: string; registration: string; avg_km_l: number }>;
}

export interface VehicleFuelSummary {
  vehicle_id: string;
  registration: string;
  total_litres: number;
  total_spend: number;
  total_distance: number;
  avg_km_per_litre: number;
  avg_cost_per_km: number;
  abnormal_count: number;
  entries_count: number;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  branch_type: 'hub_depot' | 'branch_office' | 'warehouse' | 'service_center';
  branch_type_display?: string;
  manager?: string | null;
  manager_name?: string | null;
  manager_email?: string | null;
  phone: string;
  email: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  storage_capacity_sqft?: number | null;
  dock_count?: number;
  dock_doors?: number;
  vehicle_capacity?: number;
  capacity_vehicles?: number;
  is_active: boolean;
  notes?: string;
  vehicle_count?: number;
  vehicles_count?: number;
  active_trips_count?: number;
  created_at: string;
}

export interface BusinessIntelligenceData {
  summary: {
    total_trips: number;
    completed_trips: number;
    completion_rate: number;
    total_distance_km: number;
    total_revenue: number;
    total_operating_cost: number;
    net_operating_profit: number;
    operating_margin_pct: number;
    total_fuel_litres: number;
    total_fuel_cost: number;
    total_maintenance_cost: number;
    fleet_avg_km_per_litre: number;
  };
  financial_trends: Array<{
    month: string;
    revenue: number;
    fuel_cost: number;
    maintenance_cost: number;
    other_expenses: number;
    total_expenses: number;
    profit: number;
    trip_count: number;
  }>;
  vehicle_efficiency: Array<{
    vehicle_id: string;
    registration: string;
    vehicle_type: string;
    trip_count: number;
    total_km: number;
    total_fuel_cost: number;
    avg_km_per_litre: number;
    fuel_cost_per_km: number;
    utilization_rate_pct: number;
  }>;
  driver_scorecards: Array<{
    driver_id: string;
    name: string;
    license: string;
    trips_completed: number;
    total_km: number;
    safety_score: number;
    on_time_delivery_pct: number;
    fuel_efficiency_km_l: number;
    incidents_count: number;
  }>;
  corridor_profitability: Array<{
    corridor: string;
    trip_count: number;
    total_revenue: number;
    total_fuel_cost: number;
    total_toll_cost: number;
    total_expenses: number;
    gross_margin_pct: number;
  }>;
  customer_volume_sla: Array<{
    customer_id: string;
    name: string;
    total_shipments: number;
    delivered_on_time: number;
    sla_compliance_pct: number;
    total_billed: number;
  }>;
}

export interface NotificationPreference {
  id?: string;
  email_enabled: boolean;
  sms_enabled: boolean;
  whatsapp_enabled: boolean;
  in_app_enabled: boolean;
  notify_trip_dispatch: boolean;
  notify_delays: boolean;
  notify_breakdowns: boolean;
  notify_pod: boolean;
  notify_maintenance: boolean;
  notify_invoices: boolean;
}

export interface NotificationLog {
  id: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'in_app';
  recipient: string;
  template_key: string;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'retry_scheduled';
  error_message?: string;
  retry_count: number;
  created_at: string;
  delivered_at?: string | null;
}

export interface AdminCompany {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  is_active: boolean;
  subscription_status?: string;
  plan_name?: string;
  mrr?: number;
  vehicles_count?: number;
  drivers_count?: number;
  users_count?: number;
  created_at: string;
}

export interface PlatformOverviewMetrics {
  total_companies: number;
  active_companies: number;
  total_users: number;
  total_vehicles: number;
  total_trips: number;
  mrr: number;
  arr: number;
  paid_revenue_ytd: number;
  subscription_breakdown: Record<string, number>;
  plan_distribution: Record<string, number>;
  recent_companies: AdminCompany[];
}

// -------------------------------------------------------------
// Fleet Compliance Automation Types
// -------------------------------------------------------------

export type ComplianceEvaluationStatus = 'compliant' | 'expiring_soon' | 'non_compliant' | 'pending_review';

export interface ComplianceMetrics {
  total_drivers: number;
  verified_drivers: number;
  pending_verifications: number;
  expired_licences: number;
  expiring_licences: number;
  total_vehicles: number;
  compliant_vehicles: number;
  vehicles_with_expired_docs: number;
  vehicles_pending_review: number;
  documents_expiring_30_days: number;
  total_expired_documents: number;
  overall_compliance_percentage: number;
}

export interface DriverComplianceDetail {
  driver_id: string;
  driver_name: string;
  phone: string;
  license_number: string;
  license_expiry: string | null;
  days_remaining: number | null;
  status: ComplianceEvaluationStatus;
  is_eligible_for_trip: boolean;
  reasons: string[];
}

export interface VehicleComplianceDetail {
  vehicle_id: string;
  registration_number: string;
  make_model: string;
  status: ComplianceEvaluationStatus;
  is_eligible_for_trip: boolean;
  reasons: string[];
  total_documents: number;
  expired_docs_count: number;
  expiring_docs_count: number;
  unverified_docs_count: number;
}

export interface ComplianceOverviewResponse {
  metrics: ComplianceMetrics;
  drivers: DriverComplianceDetail[];
  vehicles: VehicleComplianceDetail[];
}

export interface TripEligibilityResponse {
  is_eligible: boolean;
  errors: string[];
  driver?: DriverComplianceDetail | null;
  vehicle?: VehicleComplianceDetail | null;
}

export interface RouteWaypoint {
  name: string;
  stop_type: 'pickup' | 'dropoff' | 'checkpoint' | 'rest';
  lat: number;
  lng: number;
  city?: string;
  notes?: string;
}

export interface CompanyRouteItem {
  id: string;
  name: string;
  code?: string;
  origin_name: string;
  origin_city?: string;
  origin_state?: string;
  origin_address?: string;
  origin_lat: number | string;
  origin_lng: number | string;
  destination_name: string;
  destination_city?: string;
  destination_state?: string;
  destination_address?: string;
  destination_lat: number | string;
  destination_lng: number | string;
  stops: RouteWaypoint[];
  stops_count?: number;
  polyline_coordinates: Array<[number, number]>;
  distance_km: number;
  estimated_duration_hours: number;
  route_notes?: string;
  is_active: boolean;
  created_by?: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentMetadata {
  id: string;
  category: 'vehicle' | 'driver' | 'company';
  title: string;
  target_name: string;
  doc_type: string;
  doc_type_display: string;
  document_number: string;
  issue_date?: string | null;
  expiry_date?: string | null;
  is_verified: boolean;
  notes?: string;
  created_at: string;
  has_file: boolean;
  file_missing: boolean;
  file_name?: string | null;
  mime_type?: string | null;
  stream_url: string;
  download_url: string;
}

