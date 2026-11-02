import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { fleetApi } from '../../api/services';
import type { Vehicle, Driver } from '../../types';
import {
  Plus, Search, Trash2, Eye, Truck, User, MapPin, X, FileText, Pencil
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { TableSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { StatusBadge } from '../../components/common/Badge';
import { Pagination } from '../../components/common/Pagination';
import { SubscriptionLimitModal, type SubscriptionLimitData } from '../../components/common/SubscriptionLimitModal';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../i18n';

export const VehicleList: React.FC = () => {
  const { t } = useTranslation(['fleet', 'common']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [decommissionVehicle, setDecommissionVehicle] = useState<Vehicle | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitModalData, setLimitModalData] = useState<SubscriptionLimitData | null>(null);

  const [editFormData, setEditFormData] = useState<{
    make: string;
    model_name: string;
    year: number;
    vehicle_type: string;
    fuel_type: string;
    capacity_tonnes: string;
    odometer: number;
    status: Vehicle['status'];
    preferred_driver: string;
  }>({
    make: '',
    model_name: '',
    year: 2024,
    vehicle_type: 'heavy_truck',
    fuel_type: 'diesel',
    capacity_tonnes: '20.00',
    odometer: 0,
    status: 'available',
    preferred_driver: '',
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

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
    preferred_driver: string;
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
    preferred_driver: '',
  });

  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ['vehicles', statusFilter],
    queryFn: () => fleetApi.getVehicles(statusFilter ? { status: statusFilter } : {}),
  });

  const { data: drivers = [] } = useQuery({
    queryKey: ['drivers'],
    queryFn: fleetApi.getDrivers,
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
        preferred_driver: '',
      });
      success('Vehicle registered', 'Truck added to company fleet repository.');
    },
    onError: (err: any) => {
      if (err.response?.data?.code === 'SUBSCRIPTION_LIMIT_REACHED') {
        setModalOpen(false);
        setLimitModalData(err.response.data.data);
        setLimitModalOpen(true);
        return;
      }
      const msg = err.response?.data?.registration_number?.[0] || err.response?.data?.detail || err.response?.data?.message || 'Failed to save vehicle.';
      error('Registration failed', typeof msg === 'object' ? JSON.stringify(msg) : msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => fleetApi.deleteVehicle(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setDecommissionVehicle(null);
      if (selectedVehicle?.id === decommissionVehicle?.id) {
        setSelectedVehicle(null);
      }
      success('Vehicle Decommissioned', 'Asset moved to decommissioned status.');
    },
    onError: (err: any) => {
      error('Decommission error', err.response?.data?.detail || 'Failed to update vehicle status.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Vehicle> }) =>
      fleetApi.updateVehicle(id, data),
    onSuccess: (updated: Vehicle) => {
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      if (selectedVehicle?.id === updated.id) {
        setSelectedVehicle(updated);
      }
      setEditModalOpen(false);
      setEditingVehicle(null);
      setEditErrors({});
      success('Vehicle updated', `${updated.registration_number} specifications updated successfully.`);
    },
    onError: (err: any) => {
      const respData = err.response?.data;
      if (respData && typeof respData === 'object') {
        const fieldErrors: Record<string, string> = {};
        for (const [key, val] of Object.entries(respData)) {
          if (Array.isArray(val)) {
            fieldErrors[key] = val.join(' ');
          } else if (typeof val === 'string') {
            fieldErrors[key] = val;
          }
        }
        setEditErrors(fieldErrors);
        const topError = respData.detail || Object.values(fieldErrors)[0] || 'Validation error.';
        error('Update failed', typeof topError === 'object' ? JSON.stringify(topError) : topError);
      } else {
        error('Update failed', err.message || 'Failed to update vehicle.');
      }
    },
  });

  const handleOpenEdit = (vehicle: Vehicle, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingVehicle(vehicle);
    setEditFormData({
      make: vehicle.make,
      model_name: vehicle.model_name,
      year: vehicle.year,
      vehicle_type: vehicle.vehicle_type,
      fuel_type: vehicle.fuel_type,
      capacity_tonnes: String(vehicle.capacity_tonnes),
      odometer: vehicle.odometer,
      status: vehicle.status,
      preferred_driver: vehicle.preferred_driver || '',
    });
    setEditErrors({});
    setEditModalOpen(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    setEditErrors({});
    updateMutation.mutate({
      id: editingVehicle.id,
      data: {
        make: editFormData.make,
        model_name: editFormData.model_name,
        year: editFormData.year,
        vehicle_type: editFormData.vehicle_type,
        fuel_type: editFormData.fuel_type,
        capacity_tonnes: editFormData.capacity_tonnes,
        odometer: editFormData.odometer,
        status: editFormData.status,
        preferred_driver: editFormData.preferred_driver ? editFormData.preferred_driver : null,
      },
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      ...formData,
      preferred_driver: formData.preferred_driver || undefined,
    });
  };

  const filteredVehicles = vehicles.filter((v: Vehicle) => {
    const q = search.toLowerCase();
    return (
      v.registration_number.toLowerCase().includes(q) ||
      v.make.toLowerCase().includes(q) ||
      v.model_name.toLowerCase().includes(q) ||
      v.preferred_driver_name?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.ceil(filteredVehicles.length / pageSize) || 1;
  const paginatedVehicles = filteredVehicles.slice((page - 1) * pageSize, page * pageSize);

  // KPI counts
  const totalVehicles = vehicles.length;
  const availableCount = vehicles.filter((v: Vehicle) => v.status === 'available').length;
  const onTripCount = vehicles.filter((v: Vehicle) => v.status === 'on_trip').length;
  const maintenanceCount = vehicles.filter((v: Vehicle) => v.status === 'in_maintenance').length;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>{t('fleet:fleet_title')}</span>
            <span>/</span>
            <span className="text-slate-700">{t('fleet:fleet_title')}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('fleet:fleet_title')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('fleet:fleet_subtitle')}
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          {t('fleet:add_vehicle')}
        </button>
      </div>

      {/* Utilization Metric Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { key: '', label: t('common:all'), count: totalVehicles, color: 'text-slate-900', bg: 'bg-slate-100' },
          { key: 'available', label: t('fleet:statuses.available'), count: availableCount, color: 'text-emerald-700', bg: 'bg-emerald-50' },
          { key: 'on_trip', label: t('fleet:statuses.on_trip'), count: onTripCount, color: 'text-blue-700', bg: 'bg-blue-50' },
          { key: 'in_maintenance', label: t('fleet:statuses.in_maintenance'), count: maintenanceCount, color: 'text-amber-700', bg: 'bg-amber-50' },
        ].map((tab) => {
          const isSelected = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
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

      {/* Filter and Search */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search registration, make, model..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
          />
        </div>

        <div className="text-xs text-slate-500">
          Showing <strong className="text-slate-800">{filteredVehicles.length}</strong> of{' '}
          <strong className="text-slate-800">{totalVehicles}</strong> assets
        </div>
      </div>

      {/* Vehicles Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : filteredVehicles.length === 0 ? (
          <EmptyState
            title="No vehicles found"
            description={
              search || statusFilter
                ? 'No fleet vehicles match the active search or status filter.'
                : 'Start tracking your commercial fleet assets by adding your first vehicle.'
            }
            actionText={search || statusFilter ? 'Clear Filters' : 'Add Vehicle'}
            onAction={() => {
              if (search || statusFilter) {
                setSearch('');
                setStatusFilter('');
              } else {
                setModalOpen(true);
              }
            }}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase font-bold text-[10px] tracking-wider border-b border-slate-100">
                <tr>
                  <th className="px-5 py-3.5">{t('fleet:registration_number')}</th>
                  <th className="px-5 py-3.5">{t('fleet:make_model')}</th>
                  <th className="px-5 py-3.5">{t('fleet:capacity_fuel')}</th>
                  <th className="px-5 py-3.5">{t('fleet:odometer')}</th>
                  <th className="px-5 py-3.5">{t('fleet:preferred_driver')}</th>
                  <th className="px-5 py-3.5">{t('common:status')}</th>
                  <th className="px-5 py-3.5 text-right">{t('common:actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedVehicles.map((vehicle: Vehicle) => (
                  <tr key={vehicle.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => setSelectedVehicle(vehicle)}
                        className="font-mono font-bold text-slate-900 hover:text-teal-600 transition flex items-center space-x-1 cursor-pointer"
                      >
                        <span>{vehicle.registration_number}</span>
                        <Eye className="h-3 w-3 text-slate-400 opacity-60" />
                      </button>
                      <span className="text-[10px] text-slate-400 font-medium">Model Year: {vehicle.year}</span>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{vehicle.make} {vehicle.model_name}</div>
                      <div className="text-[11px] text-slate-500">{vehicle.vehicle_type_display}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-800">{formatNumber(vehicle.capacity_tonnes)} MT</div>
                      <div className="text-[11px] text-slate-400 capitalize">{vehicle.fuel_type}</div>
                    </td>

                    <td className="px-5 py-3.5 font-mono font-semibold text-slate-800">
                      {formatNumber(vehicle.odometer)} km
                    </td>

                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      {vehicle.preferred_driver_name || <span className="text-slate-400 italic">None assigned</span>}
                    </td>

                    <td className="px-5 py-3.5">
                      <StatusBadge status={vehicle.status} label={vehicle.status_display} />
                    </td>

                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={(e) => handleOpenEdit(vehicle, e)}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-teal-600 transition cursor-pointer"
                        title="Edit Asset"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setSelectedVehicle(vehicle)}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition cursor-pointer"
                        title="View Asset Details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => navigate('/map')}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-teal-600 hover:text-teal-800 transition cursor-pointer"
                        title="Locate on Map"
                      >
                        <MapPin className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDecommissionVehicle(vehicle)}
                        className="p-1.5 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 transition cursor-pointer"
                        title="Decommission Asset"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 p-4">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={filteredVehicles.length}
              pageSize={pageSize}
              onPageChange={setPage}
              isLoading={isLoading}
            />
          </div>
        </>
      )}
      </div>

      {/* Vehicle Details Drawer / Slide-Over */}
      {selectedVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-end animate-in fade-in duration-200">
          <div className="bg-white h-full max-w-lg w-full shadow-2xl p-6 overflow-y-auto space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center space-x-3">
                  <div className="h-11 w-11 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold border border-teal-200">
                    <Truck className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-mono text-lg font-bold text-slate-900">{selectedVehicle.registration_number}</h3>
                    <p className="text-xs text-slate-500">{selectedVehicle.make} {selectedVehicle.model_name} ({selectedVehicle.year})</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedVehicle(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Status & Telemetry Pill */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="text-xs font-semibold text-slate-600">Operational Status</div>
                <StatusBadge status={selectedVehicle.status} label={selectedVehicle.status_display} />
              </div>

              {/* Specifications Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Vehicle Category</span>
                  <span className="font-bold text-slate-900">{selectedVehicle.vehicle_type_display}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Fuel Type</span>
                  <span className="font-bold text-slate-900 capitalize">{selectedVehicle.fuel_type}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Rated Capacity</span>
                  <span className="font-bold text-slate-900">{selectedVehicle.capacity_tonnes} Metric Tonnes</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Current Odometer</span>
                  <span className="font-mono font-bold text-slate-900">{selectedVehicle.odometer.toLocaleString('en-IN')} km</span>
                </div>
              </div>

              {/* Assigned Driver */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2">
                <div className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                  <User className="h-4 w-4 text-slate-500" />
                  <span>Assigned Operator</span>
                </div>
                {selectedVehicle.preferred_driver_name ? (
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-semibold text-slate-900">{selectedVehicle.preferred_driver_name}</span>
                    <span className="text-teal-700 text-[11px] font-medium">Primary Designated Driver</span>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No dedicated driver assigned. Dispatched dynamically per trip.</p>
                )}
              </div>

              {/* Statutory Documents */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2.5">
                <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <FileText className="h-4 w-4 text-slate-500" />
                    <span>Statutory Documents ({selectedVehicle.documents?.length || 0})</span>
                  </span>
                  <button
                    onClick={() => navigate('/documents')}
                    className="text-[11px] text-teal-600 hover:underline font-semibold cursor-pointer"
                  >
                    View All →
                  </button>
                </div>

                {selectedVehicle.documents && selectedVehicle.documents.length > 0 ? (
                  <div className="space-y-1.5">
                    {selectedVehicle.documents.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between p-2 bg-slate-50 rounded-xl text-xs">
                        <div>
                          <div className="font-semibold text-slate-800">{doc.doc_type_display}</div>
                          <div className="font-mono text-[10px] text-slate-400">{doc.document_number}</div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-500 block">
                            Exp: {doc.expiry_date ? new Date(doc.expiry_date).toLocaleDateString('en-IN') : 'Permanent'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No documents uploaded for this asset.</p>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="border-t border-slate-100 pt-4 flex space-x-2">
              <button
                onClick={() => handleOpenEdit(selectedVehicle)}
                className="py-2.5 px-3.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
              >
                <Pencil className="h-4 w-4" />
                <span>Edit</span>
              </button>
              <button
                onClick={() => navigate('/map')}
                className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                <span>Locate on Map</span>
              </button>
              <button
                onClick={() => setSelectedVehicle(null)}
                className="py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decommission Confirmation Modal */}
      <ConfirmModal
        isOpen={!!decommissionVehicle}
        title="Decommission Fleet Vehicle"
        message={`Are you sure you want to decommission ${decommissionVehicle?.registration_number}? The vehicle status will be updated to decommissioned and will no longer be available for dispatch.`}
        confirmText="Decommission"
        isDestructive={true}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (decommissionVehicle) {
            deleteMutation.mutate(decommissionVehicle.id);
          }
        }}
        onCancel={() => setDecommissionVehicle(null)}
      />

      {/* Register Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Register Commercial Vehicle</h3>
                <p className="text-xs text-slate-500">Add a new transport asset to your company fleet.</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Registration Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MH-12-RN-8821"
                    value={formData.registration_number}
                    onChange={(e) => setFormData({ ...formData, registration_number: e.target.value.toUpperCase() })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Model Year</label>
                  <input
                    type="number"
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) || 2024 })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Manufacturer / Make</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. BharatBenz, Tata, Volvo"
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
                    placeholder="e.g. Signa 3523.TK"
                    value={formData.model_name}
                    onChange={(e) => setFormData({ ...formData, model_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                    <option value="medium_truck">Medium Duty Truck</option>
                    <option value="container">Container Carrier</option>
                    <option value="tanker">Petroleum / Chemical Tanker</option>
                    <option value="trailer">Multi-Axle Trailer</option>
                    <option value="flatbed">Flatbed</option>
                    <option value="tipper">Tipper / Dumper</option>
                    <option value="light_commercial">Light Commercial Vehicle</option>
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
                    <option value="lng">LNG</option>
                    <option value="electric">Electric (EV)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Payload Capacity (Tonnes)</label>
                  <input
                    type="text"
                    value={formData.capacity_tonnes}
                    onChange={(e) => setFormData({ ...formData, capacity_tonnes: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Current Odometer (km)</label>
                  <input
                    type="number"
                    value={formData.odometer}
                    onChange={(e) => setFormData({ ...formData, odometer: parseInt(e.target.value) || 0 })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Preferred Driver (Optional)</label>
                <select
                  value={formData.preferred_driver}
                  onChange={(e) => setFormData({ ...formData, preferred_driver: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                >
                  <option value="">None (assign dynamically per dispatch)</option>
                  {drivers.map((d: Driver) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {createMutation.isPending ? 'Registering...' : 'Register Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Vehicle Modal */}
      {editModalOpen && editingVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-bold text-base text-slate-900">Edit Commercial Vehicle</h3>
                  <span className="font-mono text-xs px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-semibold">
                    {editingVehicle.registration_number}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Update vehicle specifications, capacity, or assigned operator.</p>
              </div>
              <button
                onClick={() => {
                  setEditModalOpen(false);
                  setEditingVehicle(null);
                  setEditErrors({});
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Manufacturer / Make</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. BharatBenz, Tata, Volvo"
                    value={editFormData.make}
                    onChange={(e) => setEditFormData({ ...editFormData, make: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.make ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.make && <p className="text-[11px] text-rose-500 mt-1">{editErrors.make}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Model Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Signa 3523.TK"
                    value={editFormData.model_name}
                    onChange={(e) => setEditFormData({ ...editFormData, model_name: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.model_name ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.model_name && <p className="text-[11px] text-rose-500 mt-1">{editErrors.model_name}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Model Year</label>
                  <input
                    type="number"
                    value={editFormData.year}
                    onChange={(e) => setEditFormData({ ...editFormData, year: parseInt(e.target.value) || 2024 })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      editErrors.year ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.year && <p className="text-[11px] text-rose-500 mt-1">{editErrors.year}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Vehicle Type</label>
                  <select
                    value={editFormData.vehicle_type}
                    onChange={(e) => setEditFormData({ ...editFormData, vehicle_type: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.vehicle_type ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  >
                    <option value="heavy_truck">Heavy Duty Truck</option>
                    <option value="medium_truck">Medium Duty Truck</option>
                    <option value="container">Container Carrier</option>
                    <option value="tanker">Petroleum / Chemical Tanker</option>
                    <option value="trailer">Multi-Axle Trailer</option>
                    <option value="flatbed">Flatbed</option>
                    <option value="tipper">Tipper / Dumper</option>
                    <option value="light_commercial">Light Commercial Vehicle</option>
                  </select>
                  {editErrors.vehicle_type && <p className="text-[11px] text-rose-500 mt-1">{editErrors.vehicle_type}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Fuel Type</label>
                  <select
                    value={editFormData.fuel_type}
                    onChange={(e) => setEditFormData({ ...editFormData, fuel_type: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.fuel_type ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  >
                    <option value="diesel">Diesel</option>
                    <option value="cng">CNG</option>
                    <option value="lng">LNG</option>
                    <option value="electric">Electric (EV)</option>
                    <option value="petrol">Petrol</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                  {editErrors.fuel_type && <p className="text-[11px] text-rose-500 mt-1">{editErrors.fuel_type}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Payload Capacity (Tonnes)</label>
                  <input
                    type="text"
                    value={editFormData.capacity_tonnes}
                    onChange={(e) => setEditFormData({ ...editFormData, capacity_tonnes: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      editErrors.capacity_tonnes ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.capacity_tonnes && <p className="text-[11px] text-rose-500 mt-1">{editErrors.capacity_tonnes}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Current Odometer (km)</label>
                  <input
                    type="number"
                    value={editFormData.odometer}
                    onChange={(e) => setEditFormData({ ...editFormData, odometer: parseInt(e.target.value) || 0 })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      editErrors.odometer ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.odometer && <p className="text-[11px] text-rose-500 mt-1">{editErrors.odometer}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Preferred Driver</label>
                  <select
                    value={editFormData.preferred_driver}
                    onChange={(e) => setEditFormData({ ...editFormData, preferred_driver: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.preferred_driver ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  >
                    <option value="">None (assign dynamically per dispatch)</option>
                    {drivers.map((d: Driver) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} ({d.phone})
                      </option>
                    ))}
                  </select>
                  {editErrors.preferred_driver && <p className="text-[11px] text-rose-500 mt-1">{editErrors.preferred_driver}</p>}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Operational Status</label>
                <select
                  value={editFormData.status}
                  onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value as Vehicle['status'] })}
                  disabled={editingVehicle.status === 'on_trip'}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                >
                  {editingVehicle.status === 'on_trip' && (
                    <option value="on_trip">On Active Trip (Managed by Dispatch)</option>
                  )}
                  <option value="available">🟢 Available (Ready for Dispatch)</option>
                  <option value="in_maintenance">🟡 In Maintenance (Under Repair)</option>
                  <option value="out_of_service">🔴 Out of Service (Awaiting Parts/Inspection)</option>
                  <option value="decommissioned">⚪ Decommissioned</option>
                </select>
                {editingVehicle.status === 'on_trip' && (
                  <p className="text-[11px] text-amber-600 mt-1">Vehicle is actively in transit. Complete trip to change status.</p>
                )}
              </div>

              <div className="flex space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditingVehicle(null);
                    setEditErrors({});
                  }}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {updateMutation.isPending ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subscription Limit Upgrade Modal */}
      <SubscriptionLimitModal
        isOpen={limitModalOpen}
        onClose={() => setLimitModalOpen(false)}
        limitData={limitModalData}
      />
    </div>
  );
};
