import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fleetApi } from '../../api/services';
import type { Vehicle } from '../../types';
import { Plus, Search, Trash2 } from 'lucide-react';

export const VehicleList: React.FC = () => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formData, setFormData] = useState<{
    registration_number: string;
    make: string;
    model_name: string;
    year: number;
    vehicle_type: string;
    fuel_type: string;
    capacity_tonnes: string;
    odometer: number;
    status: Vehicle['status'];
  }>({
    registration_number: '',
    make: '',
    model_name: '',
    year: 2024,
    vehicle_type: 'heavy_truck',
    fuel_type: 'diesel',
    capacity_tonnes: '20.00',
    odometer: 0,
    status: 'available',
  });

  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ['vehicles', statusFilter],
    queryFn: () => fleetApi.getVehicles(statusFilter ? { status: statusFilter } : {}),
  });

  const createMutation = useMutation({
    mutationFn: fleetApi.createVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setModalOpen(false);
      setFormData({
        registration_number: '',
        make: '',
        model_name: '',
        year: 2024,
        vehicle_type: 'heavy_truck',
        fuel_type: 'diesel',
        capacity_tonnes: '20.00',
        odometer: 0,
        status: 'available',
      });
      alert('Vehicle registered successfully!');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.response?.data?.registration_number?.[0] || 'Failed to save vehicle.';
      alert(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: fleetApi.deleteVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      alert('Vehicle decommissioned.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  const filteredVehicles = vehicles.filter((v: Vehicle) => {
    const q = search.toLowerCase();
    return (
      v.registration_number.toLowerCase().includes(q) ||
      v.make.toLowerCase().includes(q) ||
      v.model_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Fleet Vehicles</h1>
          <p className="text-sm text-slate-500">Manage truck registrations, telemetry, capacity, and operational status.</p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Add Vehicle
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search registration, make, model..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="on_trip">On Active Trip</option>
            <option value="in_maintenance">In Maintenance</option>
            <option value="decommissioned">Decommissioned</option>
          </select>
        </div>
      </div>

      {/* Vehicles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {isLoading ? (
          <div className="col-span-3 text-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mx-auto" />
          </div>
        ) : filteredVehicles.length === 0 ? (
          <div className="col-span-3 text-center py-12 bg-white rounded-3xl border border-slate-200 text-slate-400 text-xs">
            No vehicles found matching filters.
          </div>
        ) : (
          filteredVehicles.map((vehicle: Vehicle) => (
            <div
              key={vehicle.id}
              className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition space-y-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono font-bold text-base text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                    {vehicle.registration_number}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      vehicle.status === 'available'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : vehicle.status === 'on_trip'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : vehicle.status === 'in_maintenance'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {vehicle.status_display}
                  </span>
                </div>

                <div className="text-sm font-bold text-slate-800">
                  {vehicle.make} {vehicle.model_name}
                </div>
                <div className="text-xs text-slate-500">{vehicle.vehicle_type_display} • {vehicle.year}</div>

                <div className="mt-4 grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-2xl text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Payload</span>
                    <strong className="text-slate-800">{vehicle.capacity_tonnes} MT</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Fuel</span>
                    <strong className="text-slate-800 capitalize">{vehicle.fuel_type}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Odometer</span>
                    <strong className="text-slate-800 font-mono">{vehicle.odometer.toLocaleString()} km</strong>
                  </div>
                </div>

                {vehicle.preferred_driver_name && (
                  <div className="mt-2 text-xs text-slate-500">
                    Assigned Driver: <strong className="text-slate-800">{vehicle.preferred_driver_name}</strong>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400 font-medium">
                  {vehicle.has_gps ? '• GPS Enabled' : '• No Hardware GPS'}
                </span>
                <button
                  onClick={() => {
                    if (confirm(`Decommission vehicle ${vehicle.registration_number}?`)) {
                      deleteMutation.mutate(vehicle.id);
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition"
                  title="Decommission vehicle"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900">Add Vehicle to Fleet</h3>

            <form className="space-y-3" onSubmit={handleSubmit}>
              <div>
                <label className="text-xs font-bold text-slate-700">Registration Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MH-04-AZ-9124"
                  value={formData.registration_number}
                  onChange={(e) => setFormData({ ...formData, registration_number: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Make / Manufacturer</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tata Motors"
                    value={formData.make}
                    onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Model Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Prima 5530.S"
                    value={formData.model_name}
                    onChange={(e) => setFormData({ ...formData, model_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Year</label>
                  <input
                    type="number"
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) || 2024 })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Capacity (MT)</label>
                  <input
                    type="text"
                    value={formData.capacity_tonnes}
                    onChange={(e) => setFormData({ ...formData, capacity_tonnes: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Odometer (km)</label>
                  <input
                    type="number"
                    value={formData.odometer}
                    onChange={(e) => setFormData({ ...formData, odometer: parseInt(e.target.value) || 0 })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Vehicle Type</label>
                  <select
                    value={formData.vehicle_type}
                    onChange={(e) => setFormData({ ...formData, vehicle_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="heavy_truck">Heavy Duty Truck</option>
                    <option value="trailer">Multi-Axle Trailer</option>
                    <option value="container">Container Carrier</option>
                    <option value="tanker">Tanker</option>
                    <option value="tipper">Tipper / Dumper</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">Fuel Type</label>
                  <select
                    value={formData.fuel_type}
                    onChange={(e) => setFormData({ ...formData, fuel_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="diesel">Diesel</option>
                    <option value="cng">CNG</option>
                    <option value="electric">Electric / EV</option>
                    <option value="petrol">Petrol</option>
                  </select>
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
                  {createMutation.isPending ? 'Saving...' : 'Register Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
