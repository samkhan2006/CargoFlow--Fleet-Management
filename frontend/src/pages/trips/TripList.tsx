import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { tripsApi, fleetApi } from '../../api/services';
import type { Trip, Vehicle, Driver } from '../../types';
import {
  Plus, Search, Play, CheckCircle, AlertTriangle,
  MapPin, Clock, Truck, User, ArrowRight, Eye, X,
  ShieldAlert
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { TableSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { StatusBadge } from '../../components/common/Badge';

export const TripList: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);

  // Start / Complete Modal
  const [actionModal, setActionModal] = useState<{ open: boolean; type: 'start' | 'complete'; trip: Trip | null }>({
    open: false,
    type: 'start',
    trip: null,
  });
  const [odometerVal, setOdometerVal] = useState<number>(0);

  // Incident Modal
  const [incidentModal, setIncidentModal] = useState<{ open: boolean; trip: Trip | null }>({
    open: false,
    trip: null,
  });
  const [incidentForm, setIncidentForm] = useState({
    incident_type: 'breakdown',
    description: '',
    estimated_delay_hours: '2.0',
    causes_delay: true,
  });

  const [formData, setFormData] = useState({
    trip_number: `TRIP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    vehicle: '',
    driver: '',
    origin_name: '',
    origin_lat: '19.0760',
    origin_lng: '72.8774',
    destination_name: '',
    destination_lat: '28.7041',
    destination_lng: '77.1025',
    scheduled_departure: new Date().toISOString().slice(0, 16),
    scheduled_arrival: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    cargo_description: '',
    cargo_weight_tonnes: '20.00',
    distance_km: '1400.00',
    revenue: '85000.00',
    customer_name: '',
    customer_reference: '',
  });

  // Queries
  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripsApi.getTrips(),
    refetchInterval: 15000,
  });

  const { data: allVehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => fleetApi.getVehicles(),
  });

  const { data: allDrivers = [] } = useQuery({
    queryKey: ['drivers'],
    queryFn: () => fleetApi.getDrivers(),
  });

  // Available resources for dispatch
  const readyVehicles = allVehicles.filter((v: Vehicle) => v.status === 'available');
  const readyDrivers = allDrivers.filter((d: Driver) => d.status === 'available');

  // Mutations
  const createMutation = useMutation({
    mutationFn: tripsApi.createTrip,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setScheduleModalOpen(false);
      success('Trip scheduled successfully', 'Resources allocated and dispatch record created.');
      setFormData({
        trip_number: `TRIP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        vehicle: '',
        driver: '',
        origin_name: '',
        origin_lat: '19.0760',
        origin_lng: '72.8774',
        destination_name: '',
        destination_lat: '28.7041',
        destination_lng: '77.1025',
        scheduled_departure: new Date().toISOString().slice(0, 16),
        scheduled_arrival: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
        cargo_description: '',
        cargo_weight_tonnes: '20.00',
        distance_km: '1400.00',
        revenue: '85000.00',
        customer_name: '',
        customer_reference: '',
      });
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.response?.data?.message || 'Failed to schedule trip.';
      error('Schedule failed', typeof msg === 'object' ? JSON.stringify(msg) : msg);
    },
  });

  const startMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.startTrip(id, { start_odometer: odo }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setActionModal({ open: false, type: 'start', trip: null });
      if (selectedTrip?.id === data?.trip?.id) {
        setSelectedTrip(data.trip);
      }
      success('Trip Started', 'Vehicle and driver status updated to In Transit.');
    },
    onError: (err: any) => {
      error('Cannot start trip', err.response?.data?.detail || 'Start odometer validation failed.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.completeTrip(id, { end_odometer: odo }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setActionModal({ open: false, type: 'complete', trip: null });
      if (selectedTrip?.id === data?.trip?.id) {
        setSelectedTrip(data.trip);
      }
      success('Trip Completed', 'Odometer updated and resources restored to Available.');
    },
    onError: (err: any) => {
      error('Cannot complete trip', err.response?.data?.detail || 'End odometer validation failed.');
    },
  });

  const incidentMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => tripsApi.reportIncident(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      setIncidentModal({ open: false, trip: null });
      success('Incident Reported', 'Trip status flagged as delayed and incident logged.');
    },
    onError: (err: any) => {
      error('Failed to log incident', err.response?.data?.detail || 'Validation error.');
    },
  });

  // Filter calculation
  const totalTrips = trips.length;
  const inProgressCount = trips.filter((t: Trip) => t.status === 'in_progress').length;
  const assignedCount = trips.filter((t: Trip) => t.status === 'assigned' || t.status === 'scheduled').length;
  const delayedCount = trips.filter((t: Trip) => t.status === 'delayed').length;
  const completedCount = trips.filter((t: Trip) => t.status === 'completed').length;

  const filteredTrips = trips.filter((t: Trip) => {
    const matchesStatus =
      !statusFilter ||
      (statusFilter === 'assigned' ? t.status === 'assigned' || t.status === 'scheduled' : t.status === statusFilter);

    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      t.trip_number.toLowerCase().includes(q) ||
      t.origin_name.toLowerCase().includes(q) ||
      t.destination_name.toLowerCase().includes(q) ||
      t.vehicle_registration?.toLowerCase().includes(q) ||
      t.driver_name?.toLowerCase().includes(q) ||
      t.customer_name?.toLowerCase().includes(q);

    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner / Breadcrumb & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>Operations</span>
            <span>/</span>
            <span className="text-slate-700">Dispatch Board</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Freight Dispatch Board</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Active transport corridors, vehicle allocation, odometer control, and roadside incident logging.
          </p>
        </div>

        <button
          onClick={() => setScheduleModalOpen(true)}
          className="inline-flex items-center px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Schedule Dispatch
        </button>
      </div>

      {/* Operational KPI Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: '', label: 'All Dispatches', count: totalTrips, color: 'text-slate-800', bg: 'bg-slate-100' },
          { key: 'in_progress', label: 'In Transit', count: inProgressCount, color: 'text-blue-700', bg: 'bg-blue-50' },
          { key: 'assigned', label: 'Assigned / Ready', count: assignedCount, color: 'text-indigo-700', bg: 'bg-indigo-50' },
          { key: 'delayed', label: 'Delayed / Incidents', count: delayedCount, color: 'text-amber-700', bg: 'bg-amber-50' },
          { key: 'completed', label: 'Delivered', count: completedCount, color: 'text-emerald-700', bg: 'bg-emerald-50' },
        ].map((tab) => {
          const isSelected = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                isSelected
                  ? 'bg-white border-teal-500 shadow-xs ring-2 ring-teal-500/10'
                  : 'bg-white/70 hover:bg-white border-slate-200/80 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{tab.label}</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${tab.bg} ${tab.color}`}>
                  {tab.count}
                </span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1">{tab.count}</div>
            </button>
          );
        })}
      </div>

      {/* Search & Utility Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search trip #, vehicle, driver, customer, or city..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2 text-xs text-slate-500 w-full sm:w-auto justify-end">
          <span>
            Showing <strong className="text-slate-800">{filteredTrips.length}</strong> of{' '}
            <strong className="text-slate-800">{totalTrips}</strong> dispatches
          </span>
        </div>
      </div>

      {/* Trips Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : filteredTrips.length === 0 ? (
          <EmptyState
            title="No matching dispatches found"
            description={
              search || statusFilter
                ? 'Try clearing the search or changing the status filter tab above.'
                : 'Get started by scheduling your first transport corridor dispatch.'
            }
            actionText={search || statusFilter ? 'Clear Filters' : 'Schedule First Trip'}
            onAction={() => {
              if (search || statusFilter) {
                setSearch('');
                setStatusFilter('');
              } else {
                setScheduleModalOpen(true);
              }
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase font-bold text-[10px] tracking-wider border-b border-slate-100">
                <tr>
                  <th className="px-5 py-3.5">Trip Reference</th>
                  <th className="px-5 py-3.5">Route Corridor</th>
                  <th className="px-5 py-3.5">Assigned Asset</th>
                  <th className="px-5 py-3.5">Assigned Driver</th>
                  <th className="px-5 py-3.5">Customer & Freight</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredTrips.map((trip: Trip) => (
                  <tr key={trip.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="font-mono font-bold text-slate-900 hover:text-teal-600 transition text-left cursor-pointer flex items-center space-x-1"
                      >
                        <span>{trip.trip_number}</span>
                        <Eye className="h-3 w-3 text-slate-400 opacity-60" />
                      </button>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Dep: {new Date(trip.scheduled_departure).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center space-x-1.5 font-semibold text-slate-900">
                        <span className="truncate max-w-[130px]">{trip.origin_name}</span>
                        <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[130px]">{trip.destination_name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Distance: <strong className="font-mono">{trip.distance_km} km</strong>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-mono font-bold text-slate-800">{trip.vehicle_registration}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-800">{trip.driver_name || 'Unassigned'}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{trip.customer_name || 'Standard Logistics'}</div>
                      <div className="font-mono font-bold text-emerald-700 text-[11px]">
                        ₹{parseFloat(String(trip.revenue || 0)).toLocaleString('en-IN')}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <StatusBadge status={trip.status} label={trip.status_display} />
                      {trip.status === 'delayed' && trip.delay_reason && (
                        <div className="text-[10px] text-amber-700 font-medium truncate max-w-[150px] mt-0.5" title={trip.delay_reason}>
                          ⚠️ {trip.delay_reason}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="inline-flex items-center px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
                        title="View Details"
                      >
                        <Eye className="h-3 w-3 mr-1" />
                        Details
                      </button>

                      {trip.status === 'assigned' && (
                        <button
                          onClick={() => {
                            setOdometerVal(trip.start_odometer || 0);
                            setActionModal({ open: true, type: 'start', trip });
                          }}
                          className="inline-flex items-center px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                        >
                          <Play className="h-3 w-3 mr-1" />
                          Start
                        </button>
                      )}

                      {(trip.status === 'in_progress' || trip.status === 'delayed') && (
                        <>
                          <button
                            onClick={() => {
                              setIncidentForm({ incident_type: 'breakdown', description: '', estimated_delay_hours: '2.0', causes_delay: true });
                              setIncidentModal({ open: true, trip });
                            }}
                            className="inline-flex items-center px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                            title="Report Incident / Breakdown"
                          >
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            Incident
                          </button>
                          <button
                            onClick={() => {
                              setOdometerVal(trip.start_odometer || 0);
                              setActionModal({ open: true, type: 'complete', trip });
                            }}
                            className="inline-flex items-center px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                          >
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Complete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trip Details Drawer / Slide-Over */}
      {selectedTrip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-end animate-in fade-in duration-200">
          <div className="bg-white h-full max-w-lg w-full shadow-2xl p-6 overflow-y-auto space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-lg font-bold text-slate-900">{selectedTrip.trip_number}</span>
                    <StatusBadge status={selectedTrip.status} label={selectedTrip.status_display} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Customer: {selectedTrip.customer_name || 'Direct Freight'}</p>
                </div>
                <button
                  onClick={() => setSelectedTrip(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Route Corridor Card */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Transport Corridor</div>
                <div className="flex items-center space-x-3">
                  <div className="flex flex-col items-center">
                    <span className="h-3 w-3 rounded-full bg-teal-500 ring-2 ring-teal-100" />
                    <span className="h-8 w-0.5 bg-slate-300 my-0.5" />
                    <span className="h-3 w-3 rounded-full bg-slate-700 ring-2 ring-slate-100" />
                  </div>
                  <div className="flex-1 space-y-3 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Origin Hub</div>
                      <div className="font-bold text-slate-900">{selectedTrip.origin_name}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Destination Hub</div>
                      <div className="font-bold text-slate-900">{selectedTrip.destination_name}</div>
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200/60 flex justify-between text-xs text-slate-600">
                  <span>Planned Distance: <strong>{selectedTrip.distance_km} km</strong></span>
                  <span>Freight: <strong className="text-emerald-700">₹{parseFloat(String(selectedTrip.revenue || 0)).toLocaleString('en-IN')}</strong></span>
                </div>
              </div>

              {/* Resource Allocation */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-1">
                  <div className="flex items-center space-x-1.5 text-xs text-slate-400">
                    <Truck className="h-3.5 w-3.5 text-slate-500" />
                    <span>Assigned Vehicle</span>
                  </div>
                  <div className="font-mono font-bold text-slate-900 text-sm">{selectedTrip.vehicle_registration}</div>
                </div>

                <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-1">
                  <div className="flex items-center space-x-1.5 text-xs text-slate-400">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    <span>Assigned Driver</span>
                  </div>
                  <div className="font-semibold text-slate-900 text-sm">{selectedTrip.driver_name}</div>
                </div>
              </div>

              {/* Odometer & Timeline */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800 text-xs flex items-center space-x-1.5">
                  <Clock className="h-4 w-4 text-slate-500" />
                  <span>Execution Timeline</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-600 pt-1">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Scheduled Dep</span>
                    <span className="font-semibold">{new Date(selectedTrip.scheduled_departure).toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Scheduled Arr</span>
                    <span className="font-semibold">{new Date(selectedTrip.scheduled_arrival).toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Start Odometer</span>
                    <span className="font-mono font-bold">{selectedTrip.start_odometer ? `${selectedTrip.start_odometer} km` : '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">End Odometer</span>
                    <span className="font-mono font-bold">{selectedTrip.end_odometer ? `${selectedTrip.end_odometer} km` : '—'}</span>
                  </div>
                </div>
                {selectedTrip.delay_reason && (
                  <div className="mt-2 p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs">
                    <div className="font-bold flex items-center space-x-1">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                      <span>Roadside Incident Reported:</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed">{selectedTrip.delay_reason}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="border-t border-slate-100 pt-4 flex space-x-2">
              <button
                onClick={() => {
                  navigate(`/map`);
                }}
                className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                <span>Track on Live Map</span>
              </button>
              <button
                onClick={() => setSelectedTrip(null)}
                className="py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incident Reporting Modal */}
      {incidentModal.open && incidentModal.trip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-100">
            <div className="flex items-center space-x-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Report Roadside Incident</h3>
                <p className="text-xs text-slate-500">Trip #{incidentModal.trip.trip_number} • {incidentModal.trip.vehicle_registration}</p>
              </div>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                incidentMutation.mutate({
                  id: incidentModal.trip!.id,
                  payload: incidentForm,
                });
              }}
            >
              <div>
                <label className="text-xs font-bold text-slate-700">Incident Category</label>
                <select
                  value={incidentForm.incident_type}
                  onChange={(e) => setIncidentForm({ ...incidentForm, incident_type: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                >
                  <option value="breakdown">Mechanical Breakdown</option>
                  <option value="accident">Traffic Accident</option>
                  <option value="delay">Severe Congestion / Weather Delay</option>
                  <option value="route_block">Roadblock / Police Diversion</option>
                  <option value="checkpoint_hold">Customs / RTO Checkpoint Hold</option>
                  <option value="other">Other Operational Incident</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Incident Description & Location</label>
                <textarea
                  required
                  rows={3}
                  value={incidentForm.description}
                  onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                  placeholder="Detail the mechanical failure, highway landmark, or delay cause..."
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs leading-relaxed"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Estimated Delay (Hours)</label>
                <input
                  type="text"
                  value={incidentForm.estimated_delay_hours}
                  onChange={(e) => setIncidentForm({ ...incidentForm, estimated_delay_hours: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIncidentModal({ open: false, trip: null })}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={incidentMutation.isPending}
                  className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {incidentMutation.isPending ? 'Logging Incident...' : 'Log Incident & Flag Delay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Start / Complete Odometer Modal */}
      {actionModal.open && actionModal.trip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-slate-100">
            <h3 className="font-bold text-base text-slate-900">
              {actionModal.type === 'start' ? 'Start Trip Dispatch' : 'Complete Trip Delivery'}
            </h3>
            <p className="text-xs text-slate-500">
              Trip #{actionModal.trip.trip_number} • {actionModal.trip.vehicle_registration}
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700">
                {actionModal.type === 'start' ? 'Initial Departure Odometer (km)' : 'Final Delivery Odometer (km)'}
              </label>
              <input
                type="number"
                value={odometerVal}
                onChange={(e) => setOdometerVal(parseInt(e.target.value) || 0)}
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {actionModal.type === 'start'
                  ? 'Must be ≥ current vehicle odometer reading.'
                  : `Must be ≥ starting trip reading (${actionModal.trip.start_odometer || 0} km).`}
              </p>
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal({ open: false, type: 'start', trip: null })}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (actionModal.type === 'start') {
                    startMutation.mutate({ id: actionModal.trip!.id, odo: odometerVal });
                  } else {
                    completeMutation.mutate({ id: actionModal.trip!.id, odo: odometerVal });
                  }
                }}
                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Dispatch Modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Schedule Freight Dispatch</h3>
                <p className="text-xs text-slate-500">Allocate available vehicle, driver, and commercial corridor.</p>
              </div>
              <button onClick={() => setScheduleModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({
                  ...formData,
                  status: 'assigned',
                });
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Trip Reference</label>
                  <input
                    type="text"
                    required
                    value={formData.trip_number}
                    onChange={(e) => setFormData({ ...formData, trip_number: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Customer Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Reliance Retail"
                    value={formData.customer_name}
                    onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Resource Assignment with Availability Hints */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Assign Ready Vehicle</label>
                  <select
                    value={formData.vehicle}
                    onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="">Select Ready Vehicle ({readyVehicles.length} available)...</option>
                    {allVehicles.map((v: Vehicle) => (
                      <option key={v.id} value={v.id} disabled={v.status !== 'available'}>
                        {v.registration_number} — {v.status === 'available' ? '🟢 Ready' : `(${v.status_display})`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Assign Ready Driver</label>
                  <select
                    value={formData.driver}
                    onChange={(e) => setFormData({ ...formData, driver: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="">Select Ready Driver ({readyDrivers.length} available)...</option>
                    {allDrivers.map((d: Driver) => (
                      <option key={d.id} value={d.id} disabled={d.status !== 'available'}>
                        {d.full_name} — {d.status === 'available' ? '🟢 Ready' : `(${d.status_display})`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Origin Hub</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. JNPT Port, Mumbai"
                    value={formData.origin_name}
                    onChange={(e) => setFormData({ ...formData, origin_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Destination Hub</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ICD Tughlakabad, Delhi"
                    value={formData.destination_name}
                    onChange={(e) => setFormData({ ...formData, destination_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Scheduled Departure</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduled_departure}
                    onChange={(e) => setFormData({ ...formData, scheduled_departure: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Scheduled Arrival</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduled_arrival}
                    onChange={(e) => setFormData({ ...formData, scheduled_arrival: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Distance (km)</label>
                  <input
                    type="text"
                    value={formData.distance_km}
                    onChange={(e) => setFormData({ ...formData, distance_km: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Cargo (MT)</label>
                  <input
                    type="text"
                    value={formData.cargo_weight_tonnes}
                    onChange={(e) => setFormData({ ...formData, cargo_weight_tonnes: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Freight Revenue (₹)</label>
                  <input
                    type="text"
                    value={formData.revenue}
                    onChange={(e) => setFormData({ ...formData, revenue: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {createMutation.isPending ? 'Allocating Resources...' : 'Dispatch Corridor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
