import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fleetApi, driversApi } from '../../api/services';
import type { Driver } from '../../types';
import {
  Plus, Search, Phone, ShieldCheck, Star, X, Pencil,
  CheckCircle2, AlertTriangle, AlertOctagon, FileText, ExternalLink, RotateCcw
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { CardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { StatusBadge } from '../../components/common/Badge';
import { Pagination } from '../../components/common/Pagination';
import { SubscriptionLimitModal, type SubscriptionLimitData } from '../../components/common/SubscriptionLimitModal';
import { DriverVerificationModal } from '../../components/drivers/DriverVerificationModal';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n';

export const DriverList: React.FC = () => {
  const { t } = useTranslation(['drivers', 'common']);
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const { user, role } = useAuth();
  const isCompanyAdmin = role === 'company_admin' || role === 'superadmin' || Boolean((user as any)?.is_superuser);

  const [modalOpen, setModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [verifyingDriver, setVerifyingDriver] = useState<Driver | null>(null);
  const [decommissionModalOpen, setDecommissionModalOpen] = useState(false);
  const [decommissionReason, setDecommissionReason] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitModalData, setLimitModalData] = useState<SubscriptionLimitData | null>(null);

  const [editFormData, setEditFormData] = useState<{
    first_name: string;
    last_name: string;
    phone: string;
    emergency_contact: string;
    license_number: string;
    license_category: string;
    license_expiry: string;
    experience_years: number;
  }>({
    first_name: '',
    last_name: '',
    phone: '',
    emergency_contact: '',
    license_number: '',
    license_category: 'heavy_transport',
    license_expiry: '',
    experience_years: 5,
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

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
    queryFn: () => fleetApi.getDrivers(),
  });

  const createMutation = useMutation({
    mutationFn: fleetApi.createDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setModalOpen(false);
      setFormData({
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
      success('Driver Enrolled', 'Driver profile created with license validation.');
    },
    onError: (err: any) => {
      if (err.response?.data?.code === 'SUBSCRIPTION_LIMIT_REACHED') {
        setModalOpen(false);
        setLimitModalData(err.response.data.data);
        setLimitModalOpen(true);
        return;
      }
      const msg = err.response?.data?.license_number?.[0] || err.response?.data?.detail || err.response?.data?.message || 'Failed to enroll driver.';
      error('Enrollment error', typeof msg === 'object' ? JSON.stringify(msg) : msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  const decommissionMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      fleetApi.deactivateDriver(id, reason),
    onSuccess: (updated: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setSelectedDriver(updated);
      setDecommissionModalOpen(false);
      setDecommissionReason('');
      success('Driver Decommissioned', `${updated.full_name} is now marked decommissioned and cannot be assigned to trips.`);
    },
    onError: (err: any) => {
      error('Decommission Failed', err.response?.data?.detail || 'Failed to decommission driver.');
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: (id: string) => fleetApi.reactivateDriver(id),
    onSuccess: (updated: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setSelectedDriver(updated);
      success('Driver Reactivated', `${updated.full_name} is now active and available for dispatch.`);
    },
    onError: (err: any) => {
      error('Reactivation Failed', err.response?.data?.detail || 'Failed to reactivate driver.');
    },
  });

  const resubmitMutation = useMutation({
    mutationFn: (id: string) => driversApi.resubmitDriverLicence(id),
    onSuccess: (updated: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setSelectedDriver(updated);
      success('Licence Resubmitted', `${updated.full_name}'s credentials were submitted for verification.`);
    },
    onError: (err: any) => {
      error('Resubmission Failed', err.response?.data?.detail || 'Failed to resubmit driver licence.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Driver> }) =>
      fleetApi.updateDriver(id, data),
    onSuccess: (updated: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      if (selectedDriver?.id === updated.id) {
        setSelectedDriver(updated);
      }
      setEditModalOpen(false);
      setEditingDriver(null);
      setEditErrors({});
      success('Driver Updated', `${updated.full_name}'s profile details updated successfully.`);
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
        error('Update failed', err.message || 'Failed to update driver profile.');
      }
    },
  });

  const handleOpenEdit = (driver: Driver, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingDriver(driver);
    setEditFormData({
      first_name: driver.first_name,
      last_name: driver.last_name,
      phone: driver.phone,
      emergency_contact: driver.emergency_contact || '',
      license_number: driver.license_number,
      license_category: driver.license_category,
      license_expiry: driver.license_expiry ? driver.license_expiry.split('T')[0] : '',
      experience_years: driver.experience_years,
    });
    setEditErrors({});
    setEditModalOpen(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDriver) return;
    setEditErrors({});
    updateMutation.mutate({
      id: editingDriver.id,
      data: {
        first_name: editFormData.first_name,
        last_name: editFormData.last_name,
        phone: editFormData.phone,
        emergency_contact: editFormData.emergency_contact,
        license_number: editFormData.license_number,
        license_category: editFormData.license_category,
        license_expiry: editFormData.license_expiry,
        experience_years: editFormData.experience_years,
      },
    });
  };

  const filteredDrivers = drivers.filter((d: Driver) => {
    const q = search.toLowerCase();
    const matchesSearch =
      d.full_name.toLowerCase().includes(q) ||
      d.phone.toLowerCase().includes(q) ||
      d.license_number.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (statusFilter === 'pending_verification') {
      return (d.verification_status || d.status) === 'pending_verification';
    }
    if (statusFilter === 'decommissioned') {
      return d.status === 'decommissioned' || d.status === 'inactive' || !d.is_active;
    }
    if (statusFilter) {
      return d.status === statusFilter || d.verification_status === statusFilter;
    }
    return true;
  });

  const totalPages = Math.ceil(filteredDrivers.length / pageSize) || 1;
  const paginatedDrivers = filteredDrivers.slice((page - 1) * pageSize, page * pageSize);

  const totalDrivers = drivers.length;
  const pendingVerificationCount = drivers.filter(
    (d: Driver) => (d.verification_status || d.status) === 'pending_verification'
  ).length;
  const availableCount = drivers.filter((d: Driver) => d.status === 'available').length;
  const onTripCount = drivers.filter((d: Driver) => d.status === 'on_trip').length;
  const decommissionedCount = drivers.filter(
    (d: Driver) => d.status === 'decommissioned' || d.status === 'inactive' || !d.is_active
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>{t('drivers:drivers_title')}</span>
            <span>/</span>
            <span className="text-slate-700">{t('drivers:drivers_title')}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('drivers:drivers_title')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('drivers:drivers_subtitle')}
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          {t('drivers:enroll_driver')}
        </button>
      </div>

      {/* KPI Metric Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: '', label: t('common:all'), count: totalDrivers, color: 'text-slate-900', bg: 'bg-slate-100' },
          { key: 'pending_verification', label: 'Pending Verification', count: pendingVerificationCount, color: 'text-amber-700', bg: 'bg-amber-50' },
          { key: 'available', label: t('drivers:statuses.available'), count: availableCount, color: 'text-emerald-700', bg: 'bg-emerald-50' },
          { key: 'on_trip', label: t('drivers:statuses.on_trip'), count: onTripCount, color: 'text-blue-700', bg: 'bg-blue-50' },
          { key: 'decommissioned', label: t('drivers:statuses.decommissioned'), count: decommissionedCount, color: 'text-rose-700', bg: 'bg-rose-50' },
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

      {/* Search Bar */}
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
            placeholder="Search driver name, phone, license..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
          />
        </div>

        <div className="text-xs text-slate-500">
          Showing <strong className="text-slate-800">{filteredDrivers.length}</strong> of{' '}
          <strong className="text-slate-800">{totalDrivers}</strong> drivers
        </div>
      </div>

      {/* Driver Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : filteredDrivers.length === 0 ? (
        <EmptyState
          title="No drivers found"
          description={
            search || statusFilter
              ? 'No driver profiles match your search criteria.'
              : 'Add commercial drivers to dispatch corridor trips.'
          }
          actionText={search || statusFilter ? 'Clear Filters' : 'Enroll First Driver'}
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
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedDrivers.map((driver: Driver) => {
            const expiryDate = new Date(driver.license_expiry);
            const isExpiringSoon = (expiryDate.getTime() - Date.now()) / (1000 * 3600 * 24) < 30;
            const isPending = (driver.verification_status || driver.status) === 'pending_verification';
            const isRejected = driver.verification_status === 'rejected' || driver.status === 'rejected';
            const isCorrection = driver.verification_status === 'correction_required' || driver.status === 'correction_required';
            const isVerified = driver.verification_status === 'verified';

            return (
              <div
                key={driver.id}
                onClick={() => setSelectedDriver(driver)}
                className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col justify-between space-y-4 group"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="h-10 w-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-sm border border-teal-200/60">
                        {driver.first_name[0]}{driver.last_name[0]}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900 group-hover:text-teal-600 transition flex items-center gap-1.5">
                          <span>{driver.full_name}</span>
                          {isVerified && (
                            <span title="Licence Verified" className="text-emerald-600 inline-flex">
                              <ShieldCheck className="h-4 w-4" />
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-slate-500 flex items-center space-x-1 mt-0.5">
                          <Phone className="h-3 w-3 text-slate-400" />
                          <span>{driver.phone}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      {isPending ? (
                        <StatusBadge status="pending_verification" label="Pending Verification" />
                      ) : isRejected ? (
                        <StatusBadge status="rejected" label="Licence Rejected" />
                      ) : isCorrection ? (
                        <StatusBadge status="correction_required" label="Correction Required" />
                      ) : (
                        <StatusBadge status={driver.status} label={driver.status_display} />
                      )}
                      <button
                        onClick={(e) => handleOpenEdit(driver, e)}
                        className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600 transition cursor-pointer"
                        title="Edit Driver Profile"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Driver Details Box */}
                  <div className="mt-4 p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span className="flex items-center space-x-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span>License No:</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900">{driver.license_number}</span>
                    </div>

                    <div className="flex items-center justify-between text-slate-600">
                      <span>Category:</span>
                      <span className="font-semibold text-slate-800">{driver.license_category_display}</span>
                    </div>

                    <div className="flex items-center justify-between text-slate-600">
                      <span>License Validity:</span>
                      <span className={`font-semibold ${isExpiringSoon ? 'text-amber-700 font-bold' : 'text-slate-800'}`}>
                        {formatDate(driver.license_expiry, { month: 'short', day: 'numeric', year: 'numeric' })}
                        {isExpiringSoon && ' ⚠️'}
                      </span>
                    </div>
                  </div>

                  {/* Rejection / Correction Callout */}
                  {isRejected && driver.rejection_reason && (
                    <div className="mt-2.5 p-2.5 bg-rose-50/90 border border-rose-200 rounded-xl text-xs text-rose-800">
                      <div className="font-bold flex items-center gap-1 text-[11px] uppercase tracking-wider text-rose-700">
                        <AlertOctagon className="h-3.5 w-3.5" />
                        Rejection Reason
                      </div>
                      <p className="mt-0.5 text-rose-900 line-clamp-2">{driver.rejection_reason}</p>
                    </div>
                  )}

                  {isCorrection && driver.correction_message && (
                    <div className="mt-2.5 p-2.5 bg-orange-50/90 border border-orange-200 rounded-xl text-xs text-orange-800">
                      <div className="font-bold flex items-center gap-1 text-[11px] uppercase tracking-wider text-orange-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Correction Required
                      </div>
                      <p className="mt-0.5 text-orange-900 line-clamp-2">{driver.correction_message}</p>
                    </div>
                  )}

                  {/* Quick Verification Actions for Admins */}
                  {isCompanyAdmin && isPending && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setVerifyingDriver(driver);
                      }}
                      className="w-full mt-3 py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Verify Licence</span>
                    </button>
                  )}
                  {isCompanyAdmin && isRejected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setVerifyingDriver(driver);
                      }}
                      className="w-full mt-3 py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Review Rejection</span>
                    </button>
                  )}
                  {isCompanyAdmin && isCorrection && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setVerifyingDriver(driver);
                      }}
                      className="w-full mt-3 py-2 px-3 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Review Correction</span>
                    </button>
                  )}
                </div>

                {/* Performance Stats Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <div className="flex items-center space-x-1 text-amber-500 font-bold">
                    <Star className="h-3.5 w-3.5 fill-amber-400" />
                    <span>{parseFloat(String(driver.rating)).toFixed(1)}</span>
                  </div>
                  <div>
                    <strong className="text-slate-900">{driver.experience_years}</strong> yrs experience
                  </div>
                  <div>
                    <strong className="text-slate-900">{driver.total_trips_completed}</strong> trips
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={filteredDrivers.length}
              pageSize={pageSize}
              onPageChange={setPage}
              isLoading={isLoading}
            />
          </div>
        </div>
      )}

      {/* Driver Detail Slide-Over / Modal */}
      {selectedDriver && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-end animate-in fade-in duration-200">
          <div className="bg-white h-full max-w-lg w-full shadow-2xl p-6 overflow-y-auto space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center space-x-3">
                  <div className="h-12 w-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-base border border-teal-200">
                    {selectedDriver.first_name[0]}{selectedDriver.last_name[0]}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{selectedDriver.full_name}</h3>
                    <p className="text-xs text-slate-500">Commercial Transport Operator</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedDriver(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Status Pill */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="text-xs font-semibold text-slate-600">Current Duty State</div>
                <StatusBadge status={selectedDriver.status} label={selectedDriver.status_display} />
              </div>

              {/* Contact Information */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 text-xs">
                <div className="font-bold text-slate-800 text-xs">Contact & Emergency Coordinates</div>
                <div className="grid grid-cols-2 gap-2 text-slate-600">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Primary Mobile</span>
                    <span className="font-semibold text-slate-900">{selectedDriver.phone}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Emergency Contact</span>
                    <span className="font-semibold text-slate-900">{selectedDriver.emergency_contact || 'None registered'}</span>
                  </div>
                </div>
              </div>

              {/* Statutory License Details */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800 text-xs flex items-center space-x-1.5">
                  <ShieldCheck className="h-4 w-4 text-slate-500" />
                  <span>Commercial Driving Credentials</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-600 pt-1">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">License Number</span>
                    <span className="font-mono font-bold text-slate-900">{selectedDriver.license_number}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Endorsement Category</span>
                    <span className="font-semibold text-slate-900">{selectedDriver.license_category_display}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">License Expiry Date</span>
                    <span className="font-semibold text-slate-900">
                      {new Date(selectedDriver.license_expiry).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Experience</span>
                    <span className="font-semibold text-slate-900">{selectedDriver.experience_years} Years</span>
                  </div>
                </div>
              </div>

              {/* Licence & Compliance Verification Card */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 text-xs shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900 text-xs flex items-center space-x-1.5">
                    <ShieldCheck className="h-4 w-4 text-teal-600" />
                    <span>Licence & Compliance Verification</span>
                  </div>
                  <StatusBadge
                    status={selectedDriver.verification_status || 'pending_verification'}
                    label={
                      selectedDriver.verification_status === 'verified'
                        ? 'Verified'
                        : selectedDriver.verification_status === 'rejected'
                        ? 'Licence Rejected'
                        : selectedDriver.verification_status === 'correction_required'
                        ? 'Correction Required'
                        : 'Pending Verification'
                    }
                  />
                </div>

                {selectedDriver.verification_status === 'verified' && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 space-y-1">
                    <div className="flex items-center space-x-1.5 font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>Licence Verified & Active</span>
                    </div>
                    <p className="text-[11px] text-emerald-700">
                      Commercial driving credentials have been audited and verified for corridor trip dispatch.
                    </p>
                    {selectedDriver.verified_by_email && (
                      <p className="text-[11px] text-emerald-600">
                        Audited by: <span className="font-semibold">{selectedDriver.verified_by_email}</span>
                        {selectedDriver.verified_at &&
                          ` on ${new Date(selectedDriver.verified_at).toLocaleDateString('en-IN', {
                            dateStyle: 'medium',
                          })}`}
                      </p>
                    )}
                  </div>
                )}

                {selectedDriver.verification_status === 'rejected' && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 space-y-2">
                    <div className="flex items-center space-x-1.5 font-bold text-rose-900">
                      <AlertOctagon className="h-4 w-4 text-rose-600" />
                      <span>Licence Rejected</span>
                    </div>
                    {selectedDriver.rejection_reason && (
                      <div>
                        <span className="text-[10px] uppercase font-bold text-rose-600 tracking-wider block">
                          Rejection Reason:
                        </span>
                        <p className="font-medium text-rose-900 text-xs mt-0.5">{selectedDriver.rejection_reason}</p>
                      </div>
                    )}
                    <p className="text-[11px] text-rose-700">
                      This operator is blocked from new trip assignments until valid licence credentials are submitted and approved.
                    </p>
                  </div>
                )}

                {selectedDriver.verification_status === 'correction_required' && (
                  <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl text-orange-800 space-y-2">
                    <div className="flex items-center space-x-1.5 font-bold text-orange-900">
                      <AlertTriangle className="h-4 w-4 text-orange-600" />
                      <span>Correction Required</span>
                    </div>
                    {selectedDriver.correction_message && (
                      <div>
                        <span className="text-[10px] uppercase font-bold text-orange-600 tracking-wider block">
                          Administrator Feedback:
                        </span>
                        <p className="font-medium text-orange-900 text-xs mt-0.5">{selectedDriver.correction_message}</p>
                      </div>
                    )}
                    <p className="text-[11px] text-orange-700">
                      Please update license details or provide updated documents to re-initiate verification.
                    </p>
                  </div>
                )}

                {(!selectedDriver.verification_status || selectedDriver.verification_status === 'pending_verification') && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 space-y-1">
                    <div className="flex items-center space-x-1.5 font-bold text-amber-900">
                      <ShieldCheck className="h-4 w-4 text-amber-600" />
                      <span>Pending Administrative Review</span>
                    </div>
                    <p className="text-[11px] text-amber-700">
                      Credentials submitted. An authorized Company Admin must audit licence documents before commercial trip dispatch can occur.
                    </p>
                  </div>
                )}

                {/* Uploaded Documents List */}
                {selectedDriver.documents && selectedDriver.documents.length > 0 ? (
                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                      Attached Licence & Compliance Scans ({selectedDriver.documents.length})
                    </span>
                    <div className="space-y-1.5">
                      {selectedDriver.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between p-2 bg-slate-50 rounded-xl border border-slate-100 text-xs"
                        >
                          <div className="flex items-center space-x-2 truncate">
                            <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span className="font-medium text-slate-700 truncate">
                              {doc.doc_type_display || doc.doc_type}
                            </span>
                          </div>
                          {doc.document_file && (
                            <a
                              href={doc.document_file}
                              target="_blank"
                              rel="noreferrer"
                              className="text-teal-600 hover:text-teal-700 font-semibold text-[11px] flex items-center space-x-1 shrink-0 ml-2"
                            >
                              <span>View Scan</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 italic">
                    No physical document scans currently attached to this profile.
                  </div>
                )}
              </div>

              {/* Operational Track Record */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Completed Trips</span>
                  <span className="text-xl font-bold text-slate-900">{selectedDriver.total_trips_completed}</span>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Safety Rating</span>
                  <div className="flex items-center space-x-1 text-xl font-bold text-amber-500">
                    <Star className="h-5 w-5 fill-amber-400" />
                    <span>{parseFloat(String(selectedDriver.rating)).toFixed(1)}</span>
                  </div>
                </div>
              </div>

              {/* Decommission details if applicable */}
              {(!selectedDriver.is_active || selectedDriver.status === 'decommissioned') && (
                <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 text-xs text-rose-900 space-y-1">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-rose-800">
                    Decommissioned Operator
                  </div>
                  {selectedDriver.decommission_reason && (
                    <p className="text-rose-700">Reason: {selectedDriver.decommission_reason}</p>
                  )}
                  {selectedDriver.decommissioned_at && (
                    <p className="text-[11px] text-rose-600 font-mono">
                      Date: {new Date(selectedDriver.decommissioned_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="border-t border-slate-100 pt-4 flex flex-wrap gap-2">
              {isCompanyAdmin && (
                <button
                  onClick={() => setVerifyingDriver(selectedDriver)}
                  className="py-2.5 px-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Verify Licence</span>
                </button>
              )}
              {(selectedDriver.verification_status === 'rejected' ||
                selectedDriver.verification_status === 'correction_required') && (
                <button
                  onClick={() => resubmitMutation.mutate(selectedDriver.id)}
                  disabled={resubmitMutation.isPending}
                  className="py-2.5 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{resubmitMutation.isPending ? 'Resubmitting...' : 'Resubmit for Review'}</span>
                </button>
              )}
              <button
                onClick={() => handleOpenEdit(selectedDriver)}
                className="py-2.5 px-3.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
              >
                <Pencil className="h-4 w-4" />
                <span>Edit</span>
              </button>
              {selectedDriver.is_active && selectedDriver.status !== 'decommissioned' ? (
                <button
                  onClick={() => setDecommissionModalOpen(true)}
                  className="flex-1 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Decommission Driver
                </button>
              ) : (
                <button
                  onClick={() => reactivateMutation.mutate(selectedDriver.id)}
                  disabled={reactivateMutation.isPending}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {reactivateMutation.isPending ? 'Reactivating...' : 'Reactivate Driver'}
                </button>
              )}
              <button
                onClick={() => setSelectedDriver(null)}
                className="py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enroll Driver Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Enroll Commercial Driver</h3>
                <p className="text-xs text-slate-500">Register operator with verified commercial driving credentials.</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">First Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suresh"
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
                    placeholder="e.g. Raina"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Primary Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Emergency Contact</label>
                  <input
                    type="tel"
                    placeholder="+91 99887 76655"
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">License Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MH-14-2018-00912"
                    value={formData.license_number}
                    onChange={(e) => setFormData({ ...formData, license_number: e.target.value.toUpperCase() })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">License Category</label>
                  <select
                    value={formData.license_category}
                    onChange={(e) => setFormData({ ...formData, license_category: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="heavy_transport">Heavy Goods Vehicle (HGV/HTV)</option>
                    <option value="commercial">Commercial Transport (HMV)</option>
                    <option value="light_motor">Light Commercial (LMV-TR)</option>
                    <option value="hazardous">Hazardous Materials Endorsement</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">License Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={formData.license_expiry}
                    onChange={(e) => setFormData({ ...formData, license_expiry: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Years of Experience</label>
                  <input
                    type="number"
                    value={formData.experience_years}
                    onChange={(e) => setFormData({ ...formData, experience_years: parseInt(e.target.value) || 0 })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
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
                  {createMutation.isPending ? 'Enrolling...' : 'Enroll Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Decommission Confirmation Modal */}
      {decommissionModalOpen && selectedDriver && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">Decommission Driver</h3>
                <p className="text-xs text-slate-500">
                  Driver: <span className="font-bold text-slate-800">{selectedDriver.full_name}</span> ({selectedDriver.license_number})
                </p>
              </div>
              <button
                onClick={() => setDecommissionModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200 leading-relaxed">
              Decommissioning will inactivate this driver and prevent future trip assignments. Historical trips, expense receipts, and proof of delivery records will remain preserved on the ledger.
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Reason for Decommissioning</label>
              <textarea
                value={decommissionReason}
                onChange={(e) => setDecommissionReason(e.target.value)}
                required
                rows={3}
                placeholder="e.g. Resigned from company, contract completed, statutory license suspension..."
                className="w-full p-2.5 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 font-medium"
              />
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setDecommissionModalOpen(false)}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!decommissionReason.trim()) {
                    alert('Please enter a reason for decommissioning this driver.');
                    return;
                  }
                  decommissionMutation.mutate({
                    id: selectedDriver.id,
                    reason: decommissionReason,
                  });
                }}
                disabled={decommissionMutation.isPending}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50"
              >
                {decommissionMutation.isPending ? 'Decommissioning...' : 'Confirm Decommission'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Driver Modal */}
      {editModalOpen && editingDriver && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-bold text-base text-slate-900">Edit Commercial Driver</h3>
                  <span className="font-mono text-xs px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-semibold">
                    {editingDriver.license_number}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Update contact, emergency info, license details, and experience.</p>
              </div>
              <button
                onClick={() => {
                  setEditModalOpen(false);
                  setEditingDriver(null);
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
                  <label className="text-xs font-bold text-slate-700">First Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suresh"
                    value={editFormData.first_name}
                    onChange={(e) => setEditFormData({ ...editFormData, first_name: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.first_name ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.first_name && <p className="text-[11px] text-rose-500 mt-1">{editErrors.first_name}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Last Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Raina"
                    value={editFormData.last_name}
                    onChange={(e) => setEditFormData({ ...editFormData, last_name: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.last_name ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.last_name && <p className="text-[11px] text-rose-500 mt-1">{editErrors.last_name}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Primary Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.phone ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.phone && <p className="text-[11px] text-rose-500 mt-1">{editErrors.phone}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Emergency Contact</label>
                  <input
                    type="tel"
                    placeholder="+91 99887 76655"
                    value={editFormData.emergency_contact}
                    onChange={(e) => setEditFormData({ ...editFormData, emergency_contact: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.emergency_contact ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.emergency_contact && <p className="text-[11px] text-rose-500 mt-1">{editErrors.emergency_contact}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">License Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MH-14-2018-00912"
                    value={editFormData.license_number}
                    onChange={(e) => setEditFormData({ ...editFormData, license_number: e.target.value.toUpperCase() })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs font-mono font-bold ${
                      editErrors.license_number ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.license_number && <p className="text-[11px] text-rose-500 mt-1">{editErrors.license_number}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">License Category</label>
                  <select
                    value={editFormData.license_category}
                    onChange={(e) => setEditFormData({ ...editFormData, license_category: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs ${
                      editErrors.license_category ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  >
                    <option value="heavy_transport">Heavy Goods Vehicle (HGV/HTV)</option>
                    <option value="commercial">Commercial Transport (HMV)</option>
                    <option value="light_motor">Light Commercial (LMV-TR)</option>
                    <option value="hazardous">Hazardous Materials Endorsement</option>
                  </select>
                  {editErrors.license_category && <p className="text-[11px] text-rose-500 mt-1">{editErrors.license_category}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">License Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={editFormData.license_expiry}
                    onChange={(e) => setEditFormData({ ...editFormData, license_expiry: e.target.value })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      editErrors.license_expiry ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.license_expiry && <p className="text-[11px] text-rose-500 mt-1">{editErrors.license_expiry}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Years of Experience</label>
                  <input
                    type="number"
                    value={editFormData.experience_years}
                    onChange={(e) => setEditFormData({ ...editFormData, experience_years: parseInt(e.target.value) || 0 })}
                    className={`mt-1 block w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                      editErrors.experience_years ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  {editErrors.experience_years && <p className="text-[11px] text-rose-500 mt-1">{editErrors.experience_years}</p>}
                </div>
              </div>

              <div className="flex space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditingDriver(null);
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

      {/* Driver Licence Verification Modal */}
      <DriverVerificationModal
        driver={verifyingDriver}
        isOpen={!!verifyingDriver}
        onClose={() => setVerifyingDriver(null)}
        onSuccess={(updated) => {
          if (selectedDriver?.id === updated.id) {
            setSelectedDriver(updated);
          }
          setVerifyingDriver(null);
        }}
      />

      {/* Subscription Limit Upgrade Modal */}
      <SubscriptionLimitModal
        isOpen={limitModalOpen}
        onClose={() => setLimitModalOpen(false)}
        limitData={limitModalData}
      />
    </div>
  );
};
