import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripsApi, fleetApi } from '../../api/services';
import type { Trip, Vehicle, Driver } from '../../types';
import { Plus, Search, Play, CheckCircle } from 'lucide-react';

export const TripList: React.FC = () => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Complete/Start Modal
  const [actionModal, setActionModal] = useState<{ open: boolean; type: 'start' | 'complete'; trip: Trip | null }>({
    open: false,
    type: 'start',
    trip: null,
  });
  const [odometerVal, setOdometerVal] = useState<number>(0);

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
  });

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips', statusFilter],
    queryFn: () => tripsApi.getTrips(statusFilter ? { status: statusFilter } : {}),
  });

  const { data: vehicles = [] } = useQuery({
    queryKey: ['vehicles', 'available'],
    queryFn: () => fleetApi.getVehicles({ status: 'available' }),
  });

  const { data: drivers = [] } = useQuery({
    queryKey: ['drivers', 'available'],
    queryFn: () => fleetApi.getDrivers({ status: 'available' }),
  });

  const createMutation = useMutation({
    mutationFn: tripsApi.createTrip,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      setModalOpen(false);
      alert('Trip scheduled successfully!');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.response?.data?.detail || 'Failed to schedule trip.';
      alert(msg);
    },
  });

  const startMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.startTrip(id, { start_odometer: odo }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      setActionModal({ open: false, type: 'start', trip: null });
      alert('Trip marked as In Progress.');
    },
    onError: (err: any) => alert(err.response?.data?.detail || 'Failed to start trip.'),
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.completeTrip(id, { end_odometer: odo }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      setActionModal({ open: false, type: 'complete', trip: null });
      alert('Trip marked as Completed.');
    },
    onError: (err: any) => alert(err.response?.data?.detail || 'Failed to complete trip.'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      ...formData,
      status: 'assigned',
    });
  };

  const filteredTrips = trips.filter((t: Trip) => {
    const q = search.toLowerCase();
    return (
      t.trip_number.toLowerCase().includes(q) ||
      t.origin_name.toLowerCase().includes(q) ||
      t.destination_name.toLowerCase().includes(q) ||
      t.vehicle_registration?.toLowerCase().includes(q) ||
      t.driver_name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Trips & Dispatch</h1>
          <p className="text-sm text-slate-500">Scheduled freight corridors, driver assignments, and trip lifecycles.</p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Schedule New Trip
        </button>
      </div>

      {/* Filter and Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search trip, route, vehicle, driver..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full sm:w-auto px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
        >
          <option value="">All Trip Statuses</option>
          <option value="in_progress">In Transit</option>
          <option value="assigned">Assigned / Scheduled</option>
          <option value="completed">Completed</option>
          <option value="delayed">Delayed</option>
        </select>
      </div>

      {/* Trips Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Trip #</th>
                <th className="px-6 py-4">Route Corridors</th>
                <th className="px-6 py-4">Assigned Vehicle</th>
                <th className="px-6 py-4">Driver</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Freight Revenue</th>
                <th className="px-6 py-4 text-right">Lifecycle Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No trips found matching filter criteria.
                  </td>
                </tr>
              ) : (
                filteredTrips.map((trip: Trip) => (
                  <tr key={trip.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-4 font-mono font-bold text-slate-900">{trip.trip_number}</td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{trip.origin_name}</div>
                      <div className="text-[11px] text-slate-400">→ {trip.destination_name}</div>
                      <div className="text-[10px] text-teal-700 font-medium mt-0.5">
                        Distance: ~{trip.distance_km} km
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-teal-700">
                      {trip.vehicle_registration}
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-800">
                      {trip.driver_name}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          trip.status === 'in_progress'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : trip.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : trip.status === 'delayed'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {trip.status_display}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      ₹{parseFloat(String(trip.revenue)).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {trip.status === 'assigned' && (
                        <button
                          onClick={() => {
                            setOdometerVal(trip.start_odometer || 0);
                            setActionModal({ open: true, type: 'start', trip });
                          }}
                          className="inline-flex items-center px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-xs"
                        >
                          <Play className="h-3 w-3 mr-1" />
                          Start
                        </button>
                      )}
                      {(trip.status === 'in_progress' || trip.status === 'delayed') && (
                        <button
                          onClick={() => {
                            setOdometerVal(trip.start_odometer || 0);
                            setActionModal({ open: true, type: 'complete', trip });
                          }}
                          className="inline-flex items-center px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs"
                        >
                          <CheckCircle className="h-3 w-3 mr-1" />
                          Complete
                        </button>
                      )}
                      {trip.status === 'completed' && (
                        <span className="text-slate-400 text-xs font-medium">Completed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Schedule Trip Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900">Schedule Freight Dispatch</h3>

            <form className="space-y-3" onSubmit={handleSubmit}>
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Assign Truck</label>
                  <select
                    value={formData.vehicle}
                    onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="">Select Ready Vehicle...</option>
                    {vehicles.map((v: Vehicle) => (
                      <option key={v.id} value={v.id}>
                        {v.registration_number} ({v.capacity_tonnes} MT)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Assign Driver</label>
                  <select
                    value={formData.driver}
                    onChange={(e) => setFormData({ ...formData, driver: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="">Select Ready Driver...</option>
                    {drivers.map((d: Driver) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} ({d.phone})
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
                  <label className="text-xs font-bold text-slate-700">Freight (₹)</label>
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
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold"
                >
                  {createMutation.isPending ? 'Scheduling...' : 'Dispatch Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Start / Complete Modal */}
      {actionModal.open && actionModal.trip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900">
              {actionModal.type === 'start' ? 'Start Trip' : 'Complete Trip'}
            </h3>
            <p className="text-xs text-slate-500">
              Trip #{actionModal.trip.trip_number} • {actionModal.trip.vehicle_registration}
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700">
                {actionModal.type === 'start' ? 'Start Odometer (km)' : 'Final End Odometer (km)'}
              </label>
              <input
                type="number"
                value={odometerVal}
                onChange={(e) => setOdometerVal(parseInt(e.target.value) || 0)}
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
              />
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal({ open: false, type: 'start', trip: null })}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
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
                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
