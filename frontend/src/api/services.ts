import api from './client';
import type {
  Vehicle, Driver, Trip, Expense,
  ExpenseCategory, MaintenanceRecord, MaintenanceSchedule,
  Plan, Subscription, Invoice, LiveMapItem, NotificationItem, ExpiringDocument,
  Customer, Shipment, PublicTrackingData, TeamMember, TeamInvitation,
  TripTimelineEvent, FuelEntry, FuelFleetSummary, VehicleFuelSummary,
  Branch, NotificationPreference, NotificationLog,
  AdminCompany, PlatformOverviewMetrics, PaginatedResponse,
  ComplianceOverviewResponse, TripEligibilityResponse,
  CompanyRouteItem, DocumentMetadata
} from '../types';

export const authApi = {
  login: async (credentials: { email: string; password: string }) => {
    const res = await api.post('/auth/login/', credentials);
    return res.data;
  },
  register: async (data: any) => {
    const res = await api.post('/auth/register/', data);
    return res.data;
  },
  getMe: async () => {
    const res = await api.get('/auth/me/');
    return res.data;
  },
  updateProfile: async (data: any) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const res = await api.patch('/auth/me/', data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    });
    return res.data;
  },
  logout: async (refreshToken?: string) => {
    try {
      await api.post('/auth/logout/', { refresh: refreshToken });
    } catch {
      // Best-effort logout
    }
  },
  changePassword: async (passwords: { old_password: string; new_password: string }) => {
    const res = await api.post('/auth/change-password/', passwords);
    return res.data;
  },
  requestOtp: async (data: { email: string; purpose?: string }) => {
    const res = await api.post('/auth/otp/request/', data);
    return res.data;
  },
  verifyOtp: async (data: { email: string; otp_code: string; purpose?: string }) => {
    const res = await api.post('/auth/otp/verify/', data);
    return res.data;
  },
  resetPassword: async (data: { email: string; otp_code: string; new_password: string }) => {
    const res = await api.post('/auth/password-reset/', data);
    return res.data;
  },
};

export const fleetApi = {
  getVehicles: async (params?: any): Promise<Vehicle[]> => {
    const res = await api.get('/vehicles/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getVehiclesPaginated: async (params?: any): Promise<PaginatedResponse<Vehicle>> => {
    const res = await api.get('/vehicles/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  getVehicle: async (id: string): Promise<Vehicle> => {
    const res = await api.get(`/vehicles/${id}/`);
    return res.data;
  },
  createVehicle: async (data: Partial<Vehicle>) => {
    const res = await api.post('/vehicles/', data);
    return res.data;
  },
  updateVehicle: async (id: string, data: Partial<Vehicle>) => {
    const res = await api.patch(`/vehicles/${id}/`, data);
    return res.data;
  },
  deleteVehicle: async (id: string) => {
    const res = await api.delete(`/vehicles/${id}/`);
    return res.data;
  },

  getDrivers: async (params?: any): Promise<Driver[]> => {
    const res = await api.get('/drivers/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getDriversPaginated: async (params?: any): Promise<PaginatedResponse<Driver>> => {
    const res = await api.get('/drivers/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  getDriver: async (id: string): Promise<Driver> => {
    const res = await api.get(`/drivers/${id}/`);
    return res.data;
  },
  createDriver: async (data: Partial<Driver>) => {
    const res = await api.post('/drivers/', data);
    return res.data;
  },
  updateDriver: async (id: string, data: Partial<Driver>) => {
    const res = await api.patch(`/drivers/${id}/`, data);
    return res.data;
  },
  getMyDriverProfile: async (): Promise<Driver> => {
    const res = await api.get('/drivers/my_profile/');
    return res.data;
  },
  deactivateDriver: async (id: string, reason: string) => {
    const res = await api.post(`/drivers/${id}/deactivate/`, { reason });
    return res.data;
  },
  reactivateDriver: async (id: string) => {
    const res = await api.post(`/drivers/${id}/reactivate/`);
    return res.data;
  },
  verifyDriverLicence: async (id: string) => {
    const res = await api.post(`/drivers/${id}/verify/`);
    return res.data;
  },
  rejectDriverLicence: async (id: string, reason: string) => {
    const res = await api.post(`/drivers/${id}/reject/`, { reason });
    return res.data;
  },
  requestDriverCorrection: async (id: string, message: string) => {
    const res = await api.post(`/drivers/${id}/request_correction/`, { message });
    return res.data;
  },
  resubmitDriverLicence: async (id: string) => {
    const res = await api.post(`/drivers/${id}/resubmit/`);
    return res.data;
  },
};

export const driversApi = fleetApi;

export const tripsApi = {
  getTrips: async (params?: any): Promise<Trip[]> => {
    const res = await api.get('/trips/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getTripsPaginated: async (params?: any): Promise<PaginatedResponse<Trip>> => {
    const res = await api.get('/trips/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  getTrip: async (id: string): Promise<Trip> => {
    const res = await api.get(`/trips/${id}/`);
    return res.data;
  },
  createTrip: async (data: any) => {
    const res = await api.post('/trips/', data);
    return res.data;
  },
  startTrip: async (id: string, data?: { start_odometer?: number; source?: string }) => {
    const res = await api.post(`/trips/${id}/start_trip/`, data || {});
    return res.data;
  },
  completeTrip: async (id: string, data: { end_odometer: number }) => {
    const res = await api.post(`/trips/${id}/complete_trip/`, data);
    return res.data;
  },
  reportIncident: async (id: string, data: any) => {
    const res = await api.post(`/trips/${id}/report_incident/`, data);
    return res.data;
  },
  getMyTrips: async (): Promise<Trip[]> => {
    const res = await api.get('/trips/my_trips/');
    return res.data;
  },
  estimateRoute: async (points: Array<{ lat: number; lng: number }>) => {
    const res = await api.post('/trips/estimate_route/', { points });
    return res.data;
  },
  getTimeline: async (id: string): Promise<{ trip_id: string; trip_number: string; events: TripTimelineEvent[] }> => {
    const res = await api.get(`/trips/${id}/timeline/`);
    return res.data;
  },
  submitProofOfDelivery: async (id: string, data: any) => {
    const res = await api.post(`/trips/${id}/proof_of_delivery/`, data);
    return res.data;
  },
  createStop: async (data: any) => {
    const res = await api.post('/trips/stops/', data);
    return res.data;
  },
  updateStop: async (stopId: string, data: any) => {
    const res = await api.patch(`/trips/stops/${stopId}/`, data);
    return res.data;
  },
  completeStop: async (stopId: string) => {
    const res = await api.post(`/trips/stops/${stopId}/complete_stop/`);
    return res.data;
  },
  deleteStop: async (stopId: string) => {
    const res = await api.delete(`/trips/stops/${stopId}/`);
    return res.data;
  },
  getIncidents: async (params?: any) => {
    const res = await api.get('/trips/incidents/', { params });
    return res.data.results ? res.data.results : res.data;
  },
};

export const customersApi = {
  getCustomers: async (params?: any): Promise<Customer[]> => {
    const res = await api.get('/trips/customers/', { params });
    return res.data.results ? res.data.results : res.data;
  },
  createCustomer: async (data: Partial<Customer>) => {
    const res = await api.post('/trips/customers/', data);
    return res.data;
  },
  updateCustomer: async (id: string, data: Partial<Customer>) => {
    const res = await api.patch(`/trips/customers/${id}/`, data);
    return res.data;
  },
  deleteCustomer: async (id: string) => {
    const res = await api.delete(`/trips/customers/${id}/`);
    return res.data;
  },
};

export const shipmentsApi = {
  getShipments: async (params?: any): Promise<Shipment[]> => {
    const res = await api.get('/trips/shipments/', { params });
    return res.data.results ? res.data.results : res.data;
  },
  createShipment: async (data: Partial<Shipment>) => {
    const res = await api.post('/trips/shipments/', data);
    return res.data;
  },
  updateShipment: async (id: string, data: Partial<Shipment>) => {
    const res = await api.patch(`/trips/shipments/${id}/`, data);
    return res.data;
  },
  trackPublic: async (tokenOrNumber: string): Promise<PublicTrackingData> => {
    const isToken = tokenOrNumber.length > 20;
    const param = isToken ? `token=${encodeURIComponent(tokenOrNumber)}` : `tracking_number=${encodeURIComponent(tokenOrNumber)}`;
    const res = await api.get(`/trips/shipments/track/?${param}`);
    return res.data;
  },
};

export const teamApi = {
  getMembers: async (): Promise<TeamMember[]> => {
    const res = await api.get('/accounts/team/members/');
    if (Array.isArray(res.data)) return res.data;
    if (res.data && Array.isArray(res.data.results)) return res.data.results;
    return [];
  },
  inviteMember: async (data: { email: string; role: string }) => {
    const res = await api.post('/accounts/team/invite/', data);
    return res.data;
  },
  getInvitations: async (): Promise<TeamInvitation[]> => {
    const res = await api.get('/accounts/team/invitations/');
    if (Array.isArray(res.data)) return res.data;
    if (res.data && Array.isArray(res.data.results)) return res.data.results;
    return [];
  },
  cancelInvitation: async (id: string) => {
    const res = await api.delete(`/accounts/team/${id}/cancel_invitation/`);
    return res.data;
  },
  toggleMemberStatus: async (membershipId: string) => {
    const res = await api.post(`/accounts/team/${membershipId}/toggle_status/`);
    return res.data;
  },
  updateMemberRole: async (membershipId: string, role: string) => {
    const res = await api.post(`/accounts/team/${membershipId}/update_role/`, { role });
    return res.data;
  },
  getCompanyProfile: async () => {
    const res = await api.get('/accounts/companies/current/');
    return res.data;
  },
  updateCompanyProfile: async (data: any) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const res = await api.patch('/accounts/companies/current/', data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    });
    return res.data;
  },
  verifyInvite: async (token: string): Promise<TeamInvitation> => {
    const res = await api.get(`/accounts/team/verify_invite/?token=${encodeURIComponent(token)}`);
    return res.data;
  },
  acceptInvite: async (data: any) => {
    const res = await api.post('/accounts/team/accept_invite/', data);
    return res.data;
  },
};

export const trackingApi = {
  getLiveMap: async (): Promise<LiveMapItem[]> => {
    const res = await api.get('/tracking/live-map/');
    return res.data;
  },
  ingestLocation: async (data: {
    trip_id?: string;
    latitude: number;
    longitude: number;
    speed_kmh?: number;
    heading_degrees?: number;
    accuracy_meters?: number;
    battery_level?: number;
    source?: string;
    is_simulated?: boolean;
  }) => {
    const res = await api.post('/tracking/locations/ingest/', data);
    return res.data;
  },
  simulateStep: async () => {
    const res = await api.post('/tracking/simulate-step/');
    return res.data;
  },
  getVehicleTrail: async (vehicleId: string) => {
    const res = await api.get(`/tracking/trail/${vehicleId}/`);
    return res.data;
  },
};

export const financialApi = {
  getExpenses: async (params?: any): Promise<Expense[]> => {
    const res = await api.get('/financial/expenses/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getExpensesPaginated: async (params?: any): Promise<PaginatedResponse<Expense>> => {
    const res = await api.get('/financial/expenses/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  createExpense: async (data: any) => {
    const res = await api.post('/financial/expenses/', data);
    return res.data;
  },
  approveExpense: async (id: string) => {
    const res = await api.post(`/financial/expenses/${id}/approve/`);
    return res.data;
  },
  rejectExpense: async (id: string, reason: string) => {
    const res = await api.post(`/financial/expenses/${id}/reject/`, { reason });
    return res.data;
  },
  getCategories: async (): Promise<ExpenseCategory[]> => {
    const res = await api.get('/financial/categories/');
    return res.data.results ? res.data.results : res.data;
  },
  getAnalytics: async () => {
    const res = await api.get('/financial/analytics/');
    return res.data;
  },
  downloadCSVUrl: () => '/api/v1/financial/export/csv/',
  exportExpensesCSV: async () => {
    const res = await api.get('/financial/export/csv/', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `expenses_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
};

export const maintenanceApi = {
  getRecords: async (params?: any): Promise<MaintenanceRecord[]> => {
    const res = await api.get('/maintenance/records/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getRecordsPaginated: async (params?: any): Promise<PaginatedResponse<MaintenanceRecord>> => {
    const res = await api.get('/maintenance/records/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  createRecord: async (data: any) => {
    const res = await api.post('/maintenance/records/', data);
    return res.data;
  },
  updateRecordStatus: async (id: string, data: any) => {
    const res = await api.post(`/maintenance/records/${id}/update-status/`, data);
    return res.data;
  },
  getSchedules: async (params?: any): Promise<MaintenanceSchedule[]> => {
    const res = await api.get('/maintenance/schedules/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getSchedulesPaginated: async (params?: any): Promise<PaginatedResponse<MaintenanceSchedule>> => {
    const res = await api.get('/maintenance/schedules/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  getStatusSummary: async () => {
    const res = await api.get('/maintenance/schedules/status_summary/');
    return res.data;
  },
  scanAlerts: async () => {
    const res = await api.post('/maintenance/schedules/scan_alerts/');
    return res.data;
  },
};

export const documentsApi = {
  getExpiringDocuments: async (days: number = 30): Promise<ExpiringDocument[]> => {
    const res = await api.get(`/documents/expiring/?days=${days}`);
    return res.data;
  },
  getCompanyDocuments: async () => {
    const res = await api.get('/documents/');
    return res.data.results ? res.data.results : res.data;
  },
  uploadVehicleDocument: async (data: FormData) => {
    const res = await api.post('/vehicles/documents/', data);
    return res.data;
  },
  uploadDriverDocument: async (data: FormData) => {
    const res = await api.post('/drivers/documents/', data);
    return res.data;
  },
  uploadCompanyDocument: async (data: FormData) => {
    const res = await api.post('/documents/', data);
    return res.data;
  },
  updateVehicleDocument: async (id: string, data: FormData) => {
    const res = await api.patch(`/vehicles/documents/${id}/`, data);
    return res.data;
  },
  updateDriverDocument: async (id: string, data: FormData) => {
    const res = await api.patch(`/drivers/documents/${id}/`, data);
    return res.data;
  },
  updateCompanyDocument: async (id: string, data: FormData) => {
    const res = await api.patch(`/documents/${id}/`, data);
    return res.data;
  },
  getDocumentMetadata: async (category: string, docId: string): Promise<DocumentMetadata> => {
    const res = await api.get(`/documents/metadata/${category}/${docId}/`);
    return res.data;
  },
  getDocumentStreamUrl: (category: string, docId: string, download = false): string => {
    return `/api/v1/documents/stream/${category}/${docId}/${download ? '?download=1' : ''}`;
  },
};

export const routesApi = {
  getRoutes: async (params?: any): Promise<CompanyRouteItem[]> => {
    const res = await api.get('/trips/routes/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getRoute: async (id: string): Promise<CompanyRouteItem> => {
    const res = await api.get(`/trips/routes/${id}/`);
    return res.data;
  },
  createRoute: async (data: Partial<CompanyRouteItem>) => {
    const res = await api.post('/trips/routes/', data);
    return res.data;
  },
  updateRoute: async (id: string, data: Partial<CompanyRouteItem>) => {
    const res = await api.patch(`/trips/routes/${id}/`, data);
    return res.data;
  },
  deleteRoute: async (id: string, soft = false) => {
    const res = await api.delete(`/trips/routes/${id}/${soft ? '?soft=1' : ''}`);
    return res.data;
  },
  estimateRoute: async (points: Array<[number, number]>) => {
    const res = await api.post('/trips/routes/estimate/', { points });
    return res.data;
  },
};

export const auditApi = {
  getAuditLogs: async (params?: any) => {
    const res = await api.get('/audit/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getAuditLogsPaginated: async (params?: any): Promise<PaginatedResponse<any>> => {
    const res = await api.get('/audit/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
};

export const subscriptionsApi = {
  getPlans: async (): Promise<Plan[]> => {
    const res = await api.get('/subscriptions/plans/');
    return res.data.results ? res.data.results : res.data;
  },
  getCurrentSubscription: async (): Promise<Subscription> => {
    const res = await api.get('/subscriptions/current/');
    return res.data;
  },
  upgradeSubscription: async (data: {
    plan_tier: string;
    billing_cycle: 'monthly' | 'annually';
    gateway?: string;
  }) => {
    const res = await api.post('/subscriptions/upgrade/', data);
    return res.data;
  },
  getInvoices: async (): Promise<Invoice[]> => {
    const res = await api.get('/subscriptions/invoices/');
    return res.data.results ? res.data.results : res.data;
  },
};

export const reportsApi = {
  getDashboardSummary: async () => {
    const res = await api.get('/reports/dashboard/');
    return res.data;
  },
  getSuperadminDashboard: async () => {
    const res = await api.get('/reports/superadmin/');
    return res.data;
  },
};

export const notificationsApi = {
  getNotifications: async (params?: any): Promise<NotificationItem[]> => {
    const res = await api.get('/notifications/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getNotificationsPaginated: async (params?: any): Promise<PaginatedResponse<NotificationItem>> => {
    const res = await api.get('/notifications/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  markRead: async (id: string) => {
    const res = await api.post(`/notifications/${id}/mark_read/`);
    return res.data;
  },
  markAllRead: async () => {
    const res = await api.post('/notifications/mark_all_read/');
    return res.data;
  },
};

export const fuelApi = {
  getFuelEntries: async (params?: any): Promise<FuelEntry[]> => {
    const res = await api.get('/financial/fuel/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getFuelEntriesPaginated: async (params?: any): Promise<PaginatedResponse<FuelEntry>> => {
    const res = await api.get('/financial/fuel/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  getFuelEntry: async (id: string): Promise<FuelEntry> => {
    const res = await api.get(`/financial/fuel/${id}/`);
    return res.data;
  },
  createFuelEntry: async (data: any): Promise<FuelEntry> => {
    const res = await api.post('/financial/fuel/', data);
    return res.data;
  },
  getFleetSummary: async (days: number = 30): Promise<FuelFleetSummary> => {
    const res = await api.get('/financial/fuel/fleet_summary/', { params: { days } });
    return res.data;
  },
  getVehicleSummary: async (vehicleId: string): Promise<VehicleFuelSummary> => {
    const res = await api.get('/financial/fuel/vehicle_summary/', { params: { vehicle_id: vehicleId } });
    return res.data;
  },
};

export const branchesApi = {
  getBranches: async (params?: any): Promise<Branch[]> => {
    const res = await api.get('/accounts/branches/', { params: { page_size: 100, ...params } });
    return res.data.results ? res.data.results : res.data;
  },
  getBranchesPaginated: async (params?: any): Promise<PaginatedResponse<Branch>> => {
    const res = await api.get('/accounts/branches/', { params: { page_size: 10, ...params } });
    if (res.data.results) return res.data;
    return { count: res.data.length, total_pages: 1, current_page: 1, next: null, previous: null, results: res.data };
  },
  getBranch: async (id: string): Promise<Branch> => {
    const res = await api.get(`/accounts/branches/${id}/`);
    return res.data;
  },
  createBranch: async (data: Partial<Branch>): Promise<Branch> => {
    const res = await api.post('/accounts/branches/', data);
    return res.data;
  },
  updateBranch: async (id: string, data: Partial<Branch>): Promise<Branch> => {
    const res = await api.patch(`/accounts/branches/${id}/`, data);
    return res.data;
  },
  deleteBranch: async (id: string): Promise<void> => {
    await api.delete(`/accounts/branches/${id}/`);
  },
  assignVehicle: async (branchId: string, vehicleId: string) => {
    const res = await api.post(`/accounts/branches/${branchId}/assign_vehicle/`, { vehicle_id: vehicleId });
    return res.data;
  },
  unassignVehicle: async (branchId: string, vehicleId: string) => {
    const res = await api.post(`/accounts/branches/${branchId}/unassign_vehicle/`, { vehicle_id: vehicleId });
    return res.data;
  },
};

export const biReportsApi = {
  getBusinessIntelligence: async (params?: { start_date?: string; end_date?: string; branch?: string }) => {
    const res = await api.get('/reports/business_intelligence/', { params });
    return res.data;
  },
  getExportTripsUrl: () => `${api.defaults.baseURL}/reports/export/trips_csv/`,
  getExportFuelUrl: () => `${api.defaults.baseURL}/reports/export/fuel_csv/`,
  getExportProfitabilityUrl: () => `${api.defaults.baseURL}/reports/export/profitability_csv/`,
  getExportDriversUrl: () => `${api.defaults.baseURL}/reports/export/drivers_csv/`,

  exportTripsCSV: async () => {
    const res = await api.get('/reports/export/trips_csv/', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cargoflow_trips_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
  exportFuelCSV: async () => {
    const res = await api.get('/reports/export/fuel_csv/', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cargoflow_fuel_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
  exportProfitabilityCSV: async () => {
    const res = await api.get('/reports/export/profitability_csv/', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cargoflow_profitability_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
  exportDriversCSV: async () => {
    const res = await api.get('/reports/export/drivers_csv/', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cargoflow_drivers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
};

export const notificationSettingsApi = {
  getPreferences: async (): Promise<NotificationPreference> => {
    const res = await api.get('/notifications/preferences/');
    return res.data;
  },
  updatePreferences: async (data: Partial<NotificationPreference>): Promise<NotificationPreference> => {
    const res = await api.patch('/notifications/preferences/', data);
    return res.data;
  },
  getLogs: async (params?: any): Promise<NotificationLog[]> => {
    const res = await api.get('/notifications/logs/', { params });
    return res.data.results ? res.data.results : res.data;
  },
  retryLog: async (id: string) => {
    const res = await api.post(`/notifications/logs/${id}/retry/`);
    return res.data;
  },
};

export const platformAdminApi = {
  getOverview: async (): Promise<PlatformOverviewMetrics> => {
    const res = await api.get('/accounts/admin/companies/platform_overview/');
    return res.data;
  },
  getCompanies: async (params?: any): Promise<AdminCompany[]> => {
    const res = await api.get('/accounts/admin/companies/', { params });
    return res.data.results ? res.data.results : res.data;
  },
  approveCompany: async (id: string) => {
    const res = await api.post(`/accounts/admin/companies/${id}/approve/`);
    return res.data;
  },
  suspendCompany: async (id: string, reason?: string) => {
    const res = await api.post(`/accounts/admin/companies/${id}/suspend/`, { reason });
    return res.data;
  },
  reactivateCompany: async (id: string) => {
    const res = await api.post(`/accounts/admin/companies/${id}/reactivate/`);
    return res.data;
  },
};

export const complianceApi = {
  getOverview: async (params?: { branch?: string; vehicle?: string; search?: string }): Promise<ComplianceOverviewResponse> => {
    const res = await api.get('/compliance/overview/', { params });
    return res.data;
  },
  checkEligibility: async (params: { driver_id?: string; vehicle_id?: string }): Promise<TripEligibilityResponse> => {
    const res = await api.get('/compliance/check_eligibility/', { params });
    return res.data;
  },
  runChecks: async (): Promise<any> => {
    const res = await api.post('/compliance/run_checks/');
    return res.data;
  },
};
