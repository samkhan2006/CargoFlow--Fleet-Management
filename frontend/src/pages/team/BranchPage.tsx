import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { branchesApi, fleetApi } from '../../api/services';
import type { Branch, Vehicle } from '../../types';
import {
  Building2, Plus, Search, MapPin, Phone, Mail,
  Warehouse, Truck, Layers, Edit2, Trash2, X
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { Pagination } from '../../components/common/Pagination';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { useTranslation } from 'react-i18next';

export const BranchPage: React.FC = () => {
  const { t } = useTranslation(['team', 'common']);
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [formData, setFormData] = useState<{
    name: string;
    code: string;
    branch_type: 'hub_depot' | 'branch_office' | 'warehouse' | 'service_center';
    manager: string;
    phone: string;
    email: string;
    address_line1: string;
    address_line2: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    storage_capacity_sqft: string;
    dock_count: string;
    vehicle_capacity: string;
    is_active: boolean;
  }>({
    name: '',
    code: '',
    branch_type: 'hub_depot',
    manager: '',
    phone: '',
    email: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
    storage_capacity_sqft: '',
    dock_count: '4',
    vehicle_capacity: '25',
    is_active: true,
  });

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedBranchForAssign, setSelectedBranchForAssign] = useState<Branch | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  const { data: branches = [], isLoading } = useQuery({
    queryKey: ['branches', typeFilter],
    queryFn: () => branchesApi.getBranches(typeFilter ? { branch_type: typeFilter } : {}),
  });

  const { data: vehicles = [] } = useQuery<Vehicle[]>({
    queryKey: ['vehicles'],
    queryFn: fleetApi.getVehicles,
  });

  const assignVehicleMutation = useMutation({
    mutationFn: ({ branchId, vehicleId }: { branchId: string; vehicleId: string }) =>
      branchesApi.assignVehicle(branchId, vehicleId),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setAssignModalOpen(false);
      setSelectedBranchForAssign(null);
      setSelectedVehicleId('');
      success('Vehicle Assigned', res?.message || 'Vehicle allocated to branch location.');
    },
    onError: (err: any) => {
      error('Assignment Failed', err.response?.data?.error || 'Failed to assign vehicle.');
    },
  });

  const [unassignTarget, setUnassignTarget] = useState<{ branch: Branch; vehicle: Vehicle } | null>(null);

  const unassignVehicleMutation = useMutation({
    mutationFn: ({ branchId, vehicleId }: { branchId: string; vehicleId: string }) =>
      branchesApi.unassignVehicle(branchId, vehicleId),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setUnassignTarget(null);
      success('Vehicle Unassigned', res?.message || 'Vehicle unassigned from depot successfully.');
    },
    onError: (err: any) => {
      error('Unassignment Failed', err.response?.data?.error || 'Failed to unassign vehicle.');
    },
  });

  const createMutation = useMutation({
    mutationFn: branchesApi.createBranch,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      setModalOpen(false);
      resetForm();
      success('Branch Created', 'Depot location created and ready for vehicle/driver assignment.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.response?.data?.code?.[0] || 'Failed to save branch.';
      error('Creation Error', msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Branch> }) =>
      branchesApi.updateBranch(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      setModalOpen(false);
      setEditingBranch(null);
      resetForm();
      success('Branch Updated', 'Depot location details updated successfully.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || 'Failed to update branch.';
      error('Update Error', msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: branchesApi.deleteBranch,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      success('Branch Removed', 'Depot location successfully decommissioned.');
    },
    onError: (err: any) => {
      error('Deletion Error', err.response?.data?.error || 'Failed to delete branch.');
    },
  });

  const resetForm = () => {
    setFormData({
      name: '',
      code: '',
      branch_type: 'hub_depot',
      manager: '',
      phone: '',
      email: '',
      address_line1: '',
      address_line2: '',
      city: '',
      state: '',
      postal_code: '',
      country: 'India',
      storage_capacity_sqft: '',
      dock_count: '4',
      vehicle_capacity: '25',
      is_active: true,
    });
  };

  const handleOpenEdit = (branch: Branch) => {
    setEditingBranch(branch);
    setFormData({
      name: branch.name,
      code: branch.code,
      branch_type: branch.branch_type,
      manager: branch.manager || '',
      phone: branch.phone || '',
      email: branch.email || '',
      address_line1: branch.address_line1 || '',
      address_line2: branch.address_line2 || '',
      city: branch.city || '',
      state: branch.state || '',
      postal_code: branch.postal_code || '',
      country: branch.country || 'India',
      storage_capacity_sqft: branch.storage_capacity_sqft ? String(branch.storage_capacity_sqft) : '',
      dock_count: branch.dock_count ? String(branch.dock_count) : '4',
      vehicle_capacity: branch.vehicle_capacity ? String(branch.vehicle_capacity) : '25',
      is_active: branch.is_active,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      ...formData,
      manager: formData.manager || null,
      storage_capacity_sqft: formData.storage_capacity_sqft ? parseFloat(formData.storage_capacity_sqft) : null,
      dock_count: parseInt(formData.dock_count, 10) || 0,
      vehicle_capacity: parseInt(formData.vehicle_capacity, 10) || 0,
    };

    if (editingBranch) {
      updateMutation.mutate({ id: editingBranch.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const filteredBranches = branches.filter((b) => {
    const term = search.toLowerCase();
    return (
      b.name.toLowerCase().includes(term) ||
      b.code.toLowerCase().includes(term) ||
      b.city.toLowerCase().includes(term)
    );
  });

  const totalPages = Math.ceil(filteredBranches.length / pageSize) || 1;
  const paginatedBranches = filteredBranches.slice((page - 1) * pageSize, page * pageSize);

  const hubCount = branches.filter((b) => b.branch_type === 'hub_depot').length;
  const warehouseCount = branches.filter((b) => b.branch_type === 'warehouse').length;
  const serviceCenterCount = branches.filter((b) => b.branch_type === 'service_center').length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        tag="NETWORK INFRASTRUCTURE"
        title={t('team:hubs_title')}
        description={t('team:hubs_subtitle')}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditingBranch(null);
              resetForm();
              setModalOpen(true);
            }}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            {t('team:add_hub')}
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Total Locations</span>
            <div className="p-2 bg-accent/10 text-accent rounded-xl">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">{branches.length} Depots</div>
          <div className="text-xs text-secondary-text mt-1">Multi-city transport network</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Central Hubs</span>
            <div className="p-2 bg-accent/10 text-accent rounded-xl">
              <Warehouse className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">{hubCount} Hubs</div>
          <div className="text-xs text-secondary-text mt-1">Primary dispatch origin points</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Fulfillment Warehouses</span>
            <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">{warehouseCount} Warehouses</div>
          <div className="text-xs text-secondary-text mt-1">Storage & inventory distribution</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Service Centers</span>
            <div className="p-2 bg-amber-500/10 text-amber-500 rounded-xl">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">{serviceCenterCount} Centers</div>
          <div className="text-xs text-secondary-text mt-1">Fleet maintenance & repair bays</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-surface p-4 rounded-2xl border border-border-theme shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-secondary-text" />
          <input
            type="text"
            placeholder="Search depot name, code, or city..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-border-theme bg-subtle text-primary-text rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent w-full sm:w-auto"
        >
          <option value="">All Branch Types</option>
          <option value="hub_depot">Hub / Central Depot</option>
          <option value="branch_office">Branch Office</option>
          <option value="warehouse">Warehouse / Fulfillment</option>
          <option value="service_center">Service & Maintenance Center</option>
        </select>
      </div>

      {/* Branches Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {isLoading ? (
          <div className="col-span-full py-12 text-center text-secondary-text">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-accent mb-2" />
            <p>Loading depot facilities...</p>
          </div>
        ) : filteredBranches.length === 0 ? (
          <div className="col-span-full py-12 text-center text-secondary-text bg-surface rounded-2xl border border-border-theme">
            <Building2 className="w-10 h-10 mx-auto text-secondary-text/40 mb-2" />
            <p className="font-semibold text-primary-text">No Branches or Depots Found</p>
            <p className="text-xs text-secondary-text mt-1">Create your first hub location to organize fleet operations.</p>
          </div>
        ) : (
          paginatedBranches.map((branch: Branch) => {
            const branchVehicles = vehicles.filter((v: Vehicle) => v.branch === branch.id);

            return (
              <div
                key={branch.id}
                className="bg-surface rounded-2xl border border-border-theme p-5 shadow-xs hover:border-accent/40 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wide uppercase bg-subtle text-secondary-text border border-border-theme">
                        {branch.code}
                      </span>
                      <h3 className="font-bold text-primary-text text-base mt-2">{branch.name}</h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        branch.is_active
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                          : 'bg-subtle text-secondary-text border border-border-theme'
                      }`}
                    >
                      {branch.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="mt-2 text-xs font-semibold text-accent bg-accent/10 border border-accent/20 inline-block px-2.5 py-1 rounded-md">
                    {branch.branch_type_display || branch.branch_type.replace('_', ' ').toUpperCase()}
                  </div>

                  <div className="space-y-2 mt-4 text-xs text-secondary-text">
                    <div className="flex items-center">
                      <MapPin className="w-3.5 h-3.5 mr-2 text-secondary-text/70 shrink-0" />
                      <span>
                        {branch.address_line1}, {branch.city}, {branch.state}
                      </span>
                    </div>

                    {branch.phone && (
                      <div className="flex items-center">
                        <Phone className="w-3.5 h-3.5 mr-2 text-secondary-text/70 shrink-0" />
                        <span>{branch.phone}</span>
                      </div>
                    )}

                    {branch.manager_name && (
                      <div className="flex items-center">
                        <Mail className="w-3.5 h-3.5 mr-2 text-secondary-text/70 shrink-0" />
                        <span>Manager: {branch.manager_name}</span>
                      </div>
                    )}
                  </div>

                  {/* Capacity stats */}
                  <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-border-theme text-center">
                    <div className="bg-subtle p-2 rounded-xl border border-border-theme/60">
                      <div className="text-[10px] text-secondary-text font-semibold uppercase">Vehicles</div>
                      <div className="text-sm font-bold text-accent">{branchVehicles.length}</div>
                    </div>
                    <div className="bg-subtle p-2 rounded-xl border border-border-theme/60">
                      <div className="text-[10px] text-secondary-text font-semibold uppercase">Docks</div>
                      <div className="text-sm font-bold text-primary-text">{branch.dock_count ?? branch.dock_doors ?? 0}</div>
                    </div>
                    <div className="bg-subtle p-2 rounded-xl border border-border-theme/60">
                      <div className="text-[10px] text-secondary-text font-semibold uppercase">Parking Cap</div>
                      <div className="text-sm font-bold text-primary-text">{branch.vehicle_capacity ?? branch.capacity_vehicles ?? 0}</div>
                    </div>
                  </div>

                  {branch.storage_capacity_sqft ? (
                    <div className="mt-2 text-[11px] text-secondary-text text-center">
                      Storage Floor: <strong className="text-primary-text">{Number(branch.storage_capacity_sqft).toLocaleString()} sq ft</strong>
                    </div>
                  ) : null}

                  {/* Stationed Vehicles List */}
                  <div className="mt-4 pt-3 border-t border-border-theme">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-bold text-primary-text flex items-center space-x-1.5">
                        <Truck className="w-3.5 h-3.5 text-secondary-text" />
                        <span>Stationed Vehicles ({branchVehicles.length})</span>
                      </span>
                    </div>
                    {branchVehicles.length === 0 ? (
                      <p className="text-[11px] text-secondary-text italic py-1">No vehicles stationed at this depot.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {branchVehicles.map((veh: Vehicle) => (
                          <div
                            key={veh.id}
                            className="flex items-center justify-between p-2 rounded-xl bg-subtle border border-border-theme text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-primary-text block leading-tight">
                                {veh.registration_number}
                              </span>
                              <span className="text-[10px] text-secondary-text">
                                {veh.make} {veh.model_name} • {veh.capacity_tonnes} MT
                              </span>
                            </div>
                            <button
                              onClick={() => setUnassignTarget({ branch, vehicle: veh })}
                              disabled={unassignVehicleMutation.isPending && unassignTarget?.vehicle.id === veh.id}
                              className="text-[11px] font-semibold text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 px-2 py-1 rounded-lg transition cursor-pointer disabled:opacity-50"
                              title="Unassign vehicle from depot"
                            >
                              Unassign
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-border-theme">
                  <button
                    onClick={() => {
                      setSelectedBranchForAssign(branch);
                      setSelectedVehicleId('');
                      setAssignModalOpen(true);
                    }}
                    className="inline-flex items-center px-2.5 py-1 bg-accent/10 hover:bg-accent/20 text-accent font-bold rounded-lg text-xs transition cursor-pointer border border-accent/20"
                  >
                    <Truck className="w-3.5 h-3.5 mr-1" />
                    Assign Vehicle
                  </button>
                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => handleOpenEdit(branch)}
                      className="p-1.5 text-secondary-text hover:text-accent hover:bg-accent/10 rounded-lg transition-colors cursor-pointer"
                      title="Edit Branch"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete branch "${branch.name}"?`)) {
                          deleteMutation.mutate(branch.id);
                        }
                      }}
                      className="p-1.5 text-secondary-text hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                      title="Delete Branch"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="bg-surface rounded-2xl border border-border-theme shadow-xs overflow-hidden">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalCount={filteredBranches.length}
          pageSize={pageSize}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      </div>

      {/* Create / Edit Branch Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-xl w-full p-6 shadow-xl border border-border-theme">
            <div className="flex items-center justify-between pb-4 border-b border-border-theme">
              <div>
                <h3 className="text-lg font-bold text-primary-text">
                  {editingBranch ? 'Edit Location / Depot' : 'Add New Hub or Branch'}
                </h3>
                <p className="text-xs text-secondary-text">Configure depot address, handling capacity, and management contacts.</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-secondary-text hover:text-primary-text rounded-full p-1 cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">
                    Branch Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mumbai Central Depot"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">
                    Branch Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. DEP-BOM-01"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm uppercase focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Branch Type</label>
                  <select
                    value={formData.branch_type}
                    onChange={(e) => setFormData({ ...formData, branch_type: e.target.value as any })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  >
                    <option value="hub_depot">Hub / Central Depot</option>
                    <option value="branch_office">Regional Branch Office</option>
                    <option value="warehouse">Warehouse & Fulfillment</option>
                    <option value="service_center">Service & Maintenance Center</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 22 4567 8900"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">
                    Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Plot 45, MIDC Industrial Area"
                    value={formData.address_line1}
                    onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Navi Mumbai"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">
                    State <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Maharashtra"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Postal Code</label>
                  <input
                    type="text"
                    placeholder="400705"
                    value={formData.postal_code}
                    onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Country</label>
                  <input
                    type="text"
                    value={formData.country}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Storage (Sq. Ft.)</label>
                  <input
                    type="number"
                    placeholder="25000"
                    value={formData.storage_capacity_sqft}
                    onChange={(e) => setFormData({ ...formData, storage_capacity_sqft: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Loading Docks</label>
                  <input
                    type="number"
                    placeholder="6"
                    value={formData.dock_count}
                    onChange={(e) => setFormData({ ...formData, dock_count: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-primary-text mb-1">Parking Capacity</label>
                  <input
                    type="number"
                    placeholder="40"
                    value={formData.vehicle_capacity}
                    onChange={(e) => setFormData({ ...formData, vehicle_capacity: e.target.value })}
                    className="w-full px-3 py-2 border border-border-theme bg-subtle text-primary-text placeholder:text-secondary-text/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="branch_active"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="rounded text-accent focus:ring-accent h-4 w-4"
                />
                <label htmlFor="branch_active" className="text-xs text-primary-text font-medium cursor-pointer">
                  Active location (Enabled for dispatches and vehicle assignments)
                </label>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-border-theme bg-subtle rounded-xl text-sm font-medium text-secondary-text hover:text-primary-text hover:bg-border-theme transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="px-5 py-2 bg-accent hover:opacity-90 text-white rounded-xl text-sm font-semibold shadow-xs transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? 'Saving...'
                    : editingBranch
                    ? 'Update Branch'
                    : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Vehicle Modal */}
      {assignModalOpen && selectedBranchForAssign && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-theme space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-theme">
              <div>
                <h3 className="font-bold text-base text-primary-text">Assign Vehicle to Depot</h3>
                <p className="text-xs text-secondary-text">
                  Target Hub: <span className="font-bold text-accent">{selectedBranchForAssign.name}</span> ({selectedBranchForAssign.code})
                </p>
              </div>
              <button
                onClick={() => {
                  setAssignModalOpen(false);
                  setSelectedBranchForAssign(null);
                }}
                className="text-secondary-text hover:text-primary-text cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedVehicleId) return;
                assignVehicleMutation.mutate({
                  branchId: selectedBranchForAssign.id,
                  vehicleId: selectedVehicleId,
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs font-bold text-primary-text block mb-1">
                  Select Fleet Vehicle
                </label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent font-medium"
                >
                  <option value="">Choose a vehicle to assign...</option>
                  {vehicles.map((v) => {
                    const isAlreadyHere = v.branch === selectedBranchForAssign.id;
                    return (
                      <option key={v.id} value={v.id}>
                        {v.registration_number} - {v.make} {v.model_name} {isAlreadyHere ? '(Currently Assigned Here)' : v.branch_name ? `(At: ${v.branch_name})` : '(Unassigned)'}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-secondary-text mt-1">
                  Assigning will reallocate the vehicle to this depot facility for dispatch and maintenance tracking.
                </p>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAssignModalOpen(false);
                    setSelectedBranchForAssign(null);
                  }}
                  className="flex-1 py-2.5 border border-border-theme bg-subtle rounded-xl text-xs font-bold text-secondary-text hover:text-primary-text hover:bg-border-theme cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignVehicleMutation.isPending || !selectedVehicleId}
                  className="flex-1 py-2.5 bg-accent hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {assignVehicleMutation.isPending ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Unassign Confirmation Modal */}
      <ConfirmModal
        isOpen={!!unassignTarget}
        title="Unassign Depot Vehicle"
        message={`Are you sure you want to unassign ${unassignTarget?.vehicle.registration_number} (${unassignTarget?.vehicle.make} ${unassignTarget?.vehicle.model_name}) from ${unassignTarget?.branch.name}? The vehicle will become an unallocated fleet asset.`}
        confirmText="Unassign Vehicle"
        isDestructive={true}
        isLoading={unassignVehicleMutation.isPending}
        onConfirm={() => {
          if (unassignTarget) {
            unassignVehicleMutation.mutate({
              branchId: unassignTarget.branch.id,
              vehicleId: unassignTarget.vehicle.id,
            });
          }
        }}
        onCancel={() => setUnassignTarget(null)}
      />
    </div>
  );
};
