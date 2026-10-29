import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fleetApi } from '../../api/services';
import type { Driver } from '../../types';
import { Plus, Search } from 'lucide-react';

export const DriverList: React.FC = () => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');

  const [formData, setFormData] = useState<{
    first_name: string;
    last_name: string;
    phone: string;
    emergency_contact: string;
    license_number: string;
    license_category: string;
    license_expiry: string;
    experience_years: number;
    status: Driver['status'];
  }>({
    first_name: '',
    last_name: '',
    phone: '',
    emergency_contact: '',
    license_number: '',
    license_category: 'heavy_transport',
    license_expiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    experience_years: 5,
    status: 'available',
  });

  const { data: drivers = [], isLoading } = useQuery({
    queryKey: ['drivers'],
    queryFn: fleetApi.getDrivers,
  });

  const createMutation = useMutation({
    mutationFn: fleetApi.createDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setModalOpen(false);
      alert('Driver profile created successfully!');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.response?.data?.license_number?.[0] || 'Failed to save driver.';
      alert(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  const filteredDrivers = drivers.filter((d: Driver) => {
    const q = search.toLowerCase();
    return (
      d.full_name.toLowerCase().includes(q) ||
      d.phone.toLowerCase().includes(q) ||
      d.license_number.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Driver Directory</h1>
          <p className="text-sm text-slate-500">Commercial transport drivers, license categories, and safety ratings.</p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Add Driver
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search driver name, phone, license..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* Driver Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {isLoading ? (
          <div className="col-span-3 text-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mx-auto" />
          </div>
        ) : filteredDrivers.length === 0 ? (
          <div className="col-span-3 text-center py-12 bg-white rounded-3xl border border-slate-200 text-slate-400 text-xs">
            No drivers found.
          </div>
        ) : (
          filteredDrivers.map((driver: Driver) => (
            <div
              key={driver.id}
              className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-800 flex items-center justify-center font-bold text-sm border border-slate-200">
                    {driver.first_name[0]}{driver.last_name[0]}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm leading-tight">{driver.full_name}</h3>
                    <span className="text-[11px] text-slate-400">{driver.experience_years} yrs exp.</span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    driver.status === 'available'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : driver.status === 'on_trip'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {driver.status_display}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                <div className="flex justify-between">
                  <span className="text-slate-400">Phone:</span>
                  <strong className="text-slate-800">{driver.phone}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">License:</span>
                  <strong className="font-mono text-slate-800">{driver.license_number}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">License Expiry:</span>
                  <span className="font-medium text-slate-700">{driver.license_expiry}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Completed Trips</span>
                  <strong className="text-slate-800 text-sm">{driver.total_trips_completed}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Safety Rating</span>
                  <strong className="text-emerald-600 text-sm">★ {driver.rating}</strong>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Driver Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900">Add Driver Profile</h3>

            <form className="space-y-3" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">First Name</label>
                  <input
                    type="text"
                    required
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Last Name</label>
                  <input
                    type="text"
                    required
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Mobile Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98200 00000"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Emergency Contact</label>
                  <input
                    type="tel"
                    placeholder="Emergency Phone"
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">License Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MH04-20180045210"
                  value={formData.license_number}
                  onChange={(e) => setFormData({ ...formData, license_number: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Category</label>
                  <select
                    value={formData.license_category}
                    onChange={(e) => setFormData({ ...formData, license_category: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="heavy_transport">Heavy Goods Vehicle (HGV)</option>
                    <option value="commercial">Commercial Transport (HMV)</option>
                    <option value="hazardous">Hazardous Materials</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">License Expiry</label>
                  <input
                    type="date"
                    required
                    value={formData.license_expiry}
                    onChange={(e) => setFormData({ ...formData, license_expiry: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                  {createMutation.isPending ? 'Saving...' : 'Register Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
