import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { maintenanceApi, fleetApi } from '../../api/services';
import { Plus, Calendar, AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import type { Vehicle, MaintenanceSchedule } from '../../types';
import { useToast } from '../../components/common/Toast';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber, formatDate } from '../../i18n';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';

export const MaintenanceDashboard: React.FC = () => {
  const { t } = useTranslation(['maintenance', 'common']);
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [recordPage, setRecordPage] = useState(1);
  const pageSize = 10;

  const [statusForm, setStatusForm] = useState({
    status: '',
    completion_date: new Date().toISOString().split('T')[0],
    parts_cost: '0.00',
    labor_cost: '0.00',
    total_cost: '0.00',
    downtime_hours: '0.00',
    repair_notes: '',
    notes: '',
  });

  const [formData, setFormData] = useState({
    vehicle: '',
    service_type: 'preventive',
    status: 'in_progress',
    service_date: new Date().toISOString().split('T')[0],
    odometer: 0,
    workshop_name: '',
    mechanic_name: '',
    parts_cost: '0.00',
    labor_cost: '0.00',
    total_cost: '0.00',
    downtime_hours: '0.00',
    description: '',
  });

  const { data: recordData, isLoading: recordsLoading } = useQuery({
    queryKey: ['maintenanceRecords', recordPage],
    queryFn: () => maintenanceApi.getRecordsPaginated({ page: recordPage }),
  });
  const records = recordData?.results || [];
  const recordTotalCount = recordData?.count || 0;
  const recordTotalPages = recordData?.total_pages || Math.ceil(recordTotalCount / pageSize) || 1;

  const { data: allRecords = [] } = useQuery({
    queryKey: ['allMaintenanceRecords'],
    queryFn: maintenanceApi.getRecords,
  });

  const { data: schedules = [] } = useQuery<MaintenanceSchedule[]>({
    queryKey: ['maintenanceSchedules'],
    queryFn: maintenanceApi.getSchedules,
  });

  const { data: vehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: fleetApi.getVehicles,
  });

  const { data: summary } = useQuery({
    queryKey: ['maintenanceSummary'],
    queryFn: maintenanceApi.getStatusSummary,
    refetchInterval: 30000,
  });

  const scanMutation = useMutation({
    mutationFn: maintenanceApi.scanAlerts,
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['maintenanceSummary'] });
      queryClient.invalidateQueries({ queryKey: ['maintenanceSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (res.new_alerts_created > 0) {
        success(
          'Alert Scanner Completed',
          `Scanned ${res.scanned_schedules || 0} schedules & ${res.documents_scanned || 0} documents. Issued ${res.new_alerts_created} new actionable alerts (${res.overdue_count || 0} overdue, ${res.upcoming_count || 0} upcoming).`
        );
      } else {
        success(
          'Alert Scanner Completed',
          `Scanned ${res.scanned_schedules || 0} schedules & ${res.documents_scanned || 0} documents. All compliance alerts up to date (0 new alerts, ${res.skipped_duplicates_count || 0} active alerts preserved).`
        );
      }
    },
    onError: (err: any) => {
      error('Scan Failed', err.response?.data?.detail || 'Unable to scan maintenance alerts.');
    },
  });

  const createMutation = useMutation({
    mutationFn: maintenanceApi.createRecord,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenanceRecords'] });
      queryClient.invalidateQueries({ queryKey: ['allMaintenanceRecords'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['maintenanceSummary'] });
      setModalOpen(false);
      success('Work Order Created', 'Maintenance record created and vehicle status updated.');
    },
    onError: (err: any) => {
      error('Creation Failed', err.response?.data?.message || 'Failed to save maintenance record.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = parseFloat(formData.parts_cost) || 0;
    const labor = parseFloat(formData.labor_cost) || 0;
    createMutation.mutate({
      ...formData,
      total_cost: (parts + labor).toFixed(2),
    });
  };

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      maintenanceApi.updateRecordStatus(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenanceRecords'] });
      queryClient.invalidateQueries({ queryKey: ['allMaintenanceRecords'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['maintenanceSummary'] });
      queryClient.invalidateQueries({ queryKey: ['maintenanceSchedules'] });
      setStatusModalOpen(false);
      setSelectedRecord(null);
      success('Work Order Updated', 'Maintenance status transition completed and vehicle availability updated.');
    },
    onError: (err: any) => {
      error('Update Failed', err.response?.data?.error || err.response?.data?.detail || 'Failed to update work order status.');
    },
  });

  const handleOpenStatusModal = (rec: any) => {
    setSelectedRecord(rec);
    const nextDef =
      rec.status === 'pending'
        ? 'scheduled'
        : rec.status === 'scheduled'
        ? 'in_progress'
        : rec.status === 'in_progress'
        ? 'completed'
        : '';
    setStatusForm({
      status: nextDef,
      completion_date: new Date().toISOString().split('T')[0],
      parts_cost: rec.parts_cost || '0.00',
      labor_cost: rec.labor_cost || '0.00',
      total_cost: rec.total_cost || '0.00',
      downtime_hours: rec.downtime_hours || '0.00',
      repair_notes: rec.repair_notes || '',
      notes: '',
    });
    setStatusModalOpen(true);
  };

  const handleStatusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    const parts = parseFloat(statusForm.parts_cost) || 0;
    const labor = parseFloat(statusForm.labor_cost) || 0;
    updateStatusMutation.mutate({
      id: selectedRecord.id,
      data: {
        ...statusForm,
        total_cost: (parts + labor).toFixed(2),
      },
    });
  };

  const activeRepairs = records.filter((r) => r.status === 'in_progress' || r.status === 'scheduled');
  const overdueCount = summary?.overdue_count ?? schedules.filter(s => s.is_overdue).length;
  const upcomingCount = summary?.upcoming_count ?? schedules.filter(s => s.is_upcoming).length;

  return (
    <div className="space-y-8">
      <PageHeader
        tag="ASSET RELIABILITY"
        title={t('maintenance:maintenance_title', 'Fleet Maintenance & Work Orders')}
        description={t('maintenance:maintenance_subtitle', 'Preventive service schedules, odometer-based alerts, breakdown repairs, and parts cost ledger.')}
        actions={
          <div className="flex items-center space-x-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => scanMutation.mutate()}
              isLoading={scanMutation.isPending}
              leftIcon={<RefreshCw className="h-3.5 w-3.5 text-[#0878E8]" />}
            >
              {scanMutation.isPending ? t('maintenance:scanning_fleet') : t('maintenance:scan_alerts')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setModalOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {t('maintenance:log_work_order')}
            </Button>
          </div>
        }
      />

      {/* Actionable Overdue / Upcoming Alerts Banner */}
      {(overdueCount > 0 || upcomingCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {overdueCount > 0 && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-start space-x-3">
              <div className="p-2 bg-rose-500/20 text-rose-500 rounded-xl shrink-0 mt-0.5">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500">
                    {overdueCount} Service{overdueCount > 1 ? 's' : ''} Overdue
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500">
                    Immediate Action
                  </span>
                </div>
                <p className="text-xs text-secondary-text mt-1 leading-relaxed">
                  Vehicles have exceeded scheduled maintenance thresholds. Immediate workshop booking recommended to avoid breakdown.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(summary?.overdue_schedules || schedules.filter(s => s.is_overdue)).map((sch: any) => (
                    <span
                      key={sch.id}
                      className="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-bold bg-surface text-rose-500 border border-rose-500/30"
                    >
                      {sch.vehicle_registration || sch.service_title}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {upcomingCount > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-start space-x-3">
              <div className="p-2 bg-amber-500/20 text-amber-500 rounded-xl shrink-0 mt-0.5">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-500">
                    {upcomingCount} Service{upcomingCount > 1 ? 's' : ''} Upcoming
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500">
                    Next 1,000 km / 14 Days
                  </span>
                </div>
                <p className="text-xs text-secondary-text mt-1 leading-relaxed">
                  Preventive maintenance cycles approaching threshold. Review workshop capacity and plan scheduled stops.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(summary?.upcoming_schedules || schedules.filter(s => s.is_upcoming)).map((sch: any) => (
                    <span
                      key={sch.id}
                      className="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-bold bg-surface text-amber-500 border border-amber-500/30"
                    >
                      {sch.vehicle_registration || sch.service_title}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Vehicles In Workshop</div>
          <div className="text-2xl font-extrabold text-amber-500 mt-1">{activeRepairs.length} Active</div>
          <div className="text-xs text-secondary-text/80 mt-1">Vehicle downtime tracking engaged</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Overdue Thresholds</div>
          <div className={`text-2xl font-extrabold mt-1 ${overdueCount > 0 ? 'text-rose-500' : 'text-primary-text'}`}>
            {overdueCount} Alerts
          </div>
          <div className="text-xs text-secondary-text/80 mt-1">{overdueCount > 0 ? 'Requires attention' : 'All maintenance on-time'}</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Upcoming Cycles</div>
          <div className="text-2xl font-extrabold text-accent-primary mt-1">{upcomingCount} Due Soon</div>
          <div className="text-xs text-secondary-text/80 mt-1">Within next 1,000 km or 14d</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Completed Service Records</div>
          <div className="text-2xl font-extrabold text-emerald-500 mt-1">
            {allRecords.filter((r) => r.status === 'completed').length} Completed
          </div>
          <div className="text-xs text-secondary-text/80 mt-1">Full audit & mechanic history</div>
        </div>
      </div>

      {/* Routine Schedules Grid */}
      <div className="bg-surface rounded-3xl p-6 border border-border-theme shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-primary-text flex items-center">
            <Calendar className="h-4 w-4 mr-2 text-accent-primary" />
            <span>Preventive Maintenance Schedules & Odometer Thresholds</span>
          </h2>
          <span className="text-xs text-secondary-text font-medium">{schedules.length} configured plans</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schedules.map((sch) => {
            const isOverdue = sch.is_overdue;
            const isUpcoming = sch.is_upcoming;

            return (
              <div
                key={sch.id}
                className={`p-4 rounded-2xl border transition space-y-2.5 ${
                  isOverdue
                    ? 'border-rose-500/30 bg-rose-500/10 ring-1 ring-rose-500/30'
                    : isUpcoming
                    ? 'border-amber-500/30 bg-amber-500/10'
                    : 'border-border-theme bg-subtle'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-primary-text">{sch.vehicle_registration}</span>
                  {isOverdue ? (
                    <span className="text-[10px] font-bold text-rose-500 bg-rose-500/15 px-2 py-0.5 rounded-full border border-rose-500/30">
                      OVERDUE
                    </span>
                  ) : isUpcoming ? (
                    <span className="text-[10px] font-bold text-amber-500 bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30">
                      DUE SOON
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-accent-primary bg-accent-primary/15 px-2 py-0.5 rounded-full border border-accent-primary/30">
                      ON TRACK
                    </span>
                  )}
                </div>

                <div className="text-sm font-semibold text-primary-text">{sch.service_title}</div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-border-theme">
                  <div>
                    <span className="text-[10px] text-secondary-text block">Next Due Odometer</span>
                    <span className="font-mono font-bold text-primary-text">
                      {sch.next_due_odometer ? `${sch.next_due_odometer.toLocaleString()} km` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-secondary-text block">Remaining</span>
                    <span
                      className={`font-mono font-bold ${
                        isOverdue
                          ? 'text-rose-500'
                          : isUpcoming
                          ? 'text-amber-500'
                          : 'text-emerald-500'
                      }`}
                    >
                      {sch.km_remaining !== null && sch.km_remaining !== undefined
                        ? isOverdue
                          ? `${Math.abs(sch.km_remaining).toLocaleString()} km overdue`
                          : `${sch.km_remaining.toLocaleString()} km`
                        : '—'}
                    </span>
                  </div>
                </div>

                {sch.next_due_date && (
                  <div className="text-[11px] text-secondary-text">
                    Calendar Target: <span className="font-medium text-primary-text">{sch.next_due_date}</span>
                    {sch.days_remaining !== null && sch.days_remaining !== undefined && (
                      <span className="ml-1 text-[10px]">
                        ({sch.days_remaining < 0 ? `${Math.abs(sch.days_remaining)}d overdue` : `${sch.days_remaining}d left`})
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Maintenance Work Orders Table */}
      <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
        <div className="p-6 border-b border-border-theme">
          <h2 className="text-base font-bold text-primary-text">{t('maintenance:work_orders')}</h2>
          <p className="text-xs text-secondary-text">{t('maintenance:maintenance_subtitle')}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
              <tr>
                <th className="px-6 py-3.5">{t('maintenance:record_id')}</th>
                <th className="px-6 py-3.5">{t('fleet:fleet_title', 'Vehicle')}</th>
                <th className="px-6 py-3.5">{t('maintenance:service_type')}</th>
                <th className="px-6 py-3.5">{t('maintenance:workshop')}</th>
                <th className="px-6 py-3.5">{t('maintenance:downtime')}</th>
                <th className="px-6 py-3.5">{t('maintenance:total_cost')}</th>
                <th className="px-6 py-3.5">{t('common:status')}</th>
                <th className="px-6 py-3.5 text-right">{t('common:actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-theme text-secondary-text">
              {records.map((rec) => (
                <tr key={rec.id} className="hover:bg-subtle transition">
                  <td className="px-6 py-4 font-mono font-bold text-primary-text">{rec.record_number}</td>
                  <td className="px-6 py-4 font-mono font-bold text-accent-primary">{rec.vehicle_registration}</td>
                  <td className="px-6 py-4">{rec.service_type_display}</td>
                  <td className="px-6 py-4">
                    <div className="font-semibold text-primary-text">{rec.workshop_name}</div>
                    <div className="text-[11px] text-secondary-text">{formatDate(rec.service_date)}</div>
                  </td>
                  <td className="px-6 py-4 font-bold text-amber-500">{formatNumber(rec.downtime_hours)} hrs</td>
                  <td className="px-6 py-4 font-bold text-primary-text">
                    {formatCurrency(rec.total_cost)}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        rec.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                          : rec.status === 'cancelled'
                          ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                      }`}
                    >
                      {rec.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {rec.status !== 'completed' && rec.status !== 'cancelled' ? (
                      <button
                        onClick={() => handleOpenStatusModal(rec)}
                        className="px-3 py-1.5 bg-accent-primary hover:opacity-90 text-white font-bold rounded-xl text-[11px] transition shadow-xs cursor-pointer"
                      >
                        Update Status
                      </button>
                    ) : (
                      <span className="text-[11px] text-secondary-text font-medium">Terminal</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {recordTotalCount > 0 && (
          <div className="border-t border-border-theme p-4">
            <Pagination
              currentPage={recordPage}
              totalPages={recordTotalPages}
              totalCount={recordTotalCount}
              pageSize={pageSize}
              onPageChange={setRecordPage}
              isLoading={recordsLoading}
            />
          </div>
        )}
      </div>

      {/* Create Work Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-border-theme">
            <h3 className="font-bold text-base text-primary-text">Log Maintenance Work Order</h3>

            <form className="space-y-3" onSubmit={handleSubmit}>
              <div>
                <label className="text-xs font-bold text-primary-text">Vehicle</label>
                <select
                  value={formData.vehicle}
                  onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                  required
                  className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                >
                  <option value="">Select Vehicle...</option>
                  {vehicles.map((v: Vehicle) => (
                    <option key={v.id} value={v.id}>
                      {v.registration_number} - {v.make} {v.model_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-primary-text">Service Type</label>
                  <select
                    value={formData.service_type}
                    onChange={(e) => setFormData({ ...formData, service_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                  >
                    <option value="preventive">Routine Preventive</option>
                    <option value="breakdown_repair">Emergency Breakdown</option>
                    <option value="inspection">Inspection</option>
                    <option value="tire_replacement">Tire Replacement</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-primary-text">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                  >
                    <option value="in_progress">Work In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-primary-text">Workshop Name</label>
                <input
                  type="text"
                  value={formData.workshop_name}
                  onChange={(e) => setFormData({ ...formData, workshop_name: e.target.value })}
                  required
                  placeholder="e.g. Tata Authorized Service, Navi Mumbai"
                  className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text placeholder:text-secondary-text/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-primary-text">Parts Cost (₹)</label>
                  <input
                    type="number"
                    value={formData.parts_cost}
                    onChange={(e) => setFormData({ ...formData, parts_cost: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-primary-text">Labor Cost (₹)</label>
                  <input
                    type="number"
                    value={formData.labor_cost}
                    onChange={(e) => setFormData({ ...formData, labor_cost: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-primary-text">Odometer (km)</label>
                  <input
                    type="number"
                    value={formData.odometer}
                    onChange={(e) => setFormData({ ...formData, odometer: parseInt(e.target.value) || 0 })}
                    required
                    className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-primary-text">Downtime (Hours)</label>
                  <input
                    type="number"
                    value={formData.downtime_hours}
                    onChange={(e) => setFormData({ ...formData, downtime_hours: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-primary-text">Work Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  placeholder="Details of repairs or replaced parts..."
                  className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text placeholder:text-secondary-text/60"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold"
                >
                  {createMutation.isPending ? 'Saving...' : 'Save Work Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Work Order Status Modal */}
      {statusModalOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-border-theme max-h-[90vh] overflow-y-auto">
            <div className="border-b border-border-theme pb-3">
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-subtle text-secondary-text border border-border-theme">
                {selectedRecord.record_number}
              </span>
              <h3 className="font-bold text-base text-primary-text mt-1">Advance Work Order Status</h3>
              <p className="text-xs text-secondary-text">
                Current Status: <span className="font-bold uppercase text-amber-500">{selectedRecord.status}</span> ({selectedRecord.vehicle_registration})
              </p>
            </div>

            <form className="space-y-3" onSubmit={handleStatusSubmit}>
              <div>
                <label className="text-xs font-bold text-primary-text">Target Status</label>
                <select
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                  required
                  className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs font-bold text-primary-text"
                >
                  <option value="">Select Next Status...</option>
                  {selectedRecord.status === 'pending' && (
                    <>
                      <option value="scheduled">Scheduled</option>
                      <option value="cancelled">Cancelled</option>
                    </>
                  )}
                  {selectedRecord.status === 'scheduled' && (
                    <>
                      <option value="in_progress">Work In Progress</option>
                      <option value="cancelled">Cancelled</option>
                    </>
                  )}
                  {selectedRecord.status === 'in_progress' && (
                    <>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </>
                  )}
                </select>
              </div>

              {statusForm.status === 'completed' && (
                <div className="p-3 bg-subtle rounded-2xl border border-border-theme space-y-3">
                  <div>
                    <label className="text-xs font-bold text-primary-text">Completion Date</label>
                    <input
                      type="date"
                      value={statusForm.completion_date}
                      onChange={(e) => setStatusForm({ ...statusForm, completion_date: e.target.value })}
                      required
                      className="mt-1 block w-full px-3 py-2 bg-surface rounded-xl border border-border-theme text-xs text-primary-text"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-bold text-primary-text">Final Parts Cost (₹)</label>
                      <input
                        type="number"
                        value={statusForm.parts_cost}
                        onChange={(e) => setStatusForm({ ...statusForm, parts_cost: e.target.value })}
                        className="mt-1 block w-full px-3 py-2 bg-surface rounded-xl border border-border-theme text-xs text-primary-text"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-primary-text">Final Labor Cost (₹)</label>
                      <input
                        type="number"
                        value={statusForm.labor_cost}
                        onChange={(e) => setStatusForm({ ...statusForm, labor_cost: e.target.value })}
                        className="mt-1 block w-full px-3 py-2 bg-surface rounded-xl border border-border-theme text-xs text-primary-text"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-primary-text">Downtime (Hours)</label>
                    <input
                      type="number"
                      value={statusForm.downtime_hours}
                      onChange={(e) => setStatusForm({ ...statusForm, downtime_hours: e.target.value })}
                      className="mt-1 block w-full px-3 py-2 bg-surface rounded-xl border border-border-theme text-xs text-primary-text"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-primary-text">Repair Notes & Parts Replaced</label>
                    <textarea
                      value={statusForm.repair_notes}
                      onChange={(e) => setStatusForm({ ...statusForm, repair_notes: e.target.value })}
                      rows={2}
                      placeholder="e.g. Replaced oil filter, 15W-40 lube refilled, brake pads tightened."
                      className="mt-1 block w-full px-3 py-2 bg-surface rounded-xl border border-border-theme text-xs text-primary-text placeholder:text-secondary-text/60"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-primary-text">Transition Notes / Audit Reason</label>
                <input
                  type="text"
                  value={statusForm.notes}
                  onChange={(e) => setStatusForm({ ...statusForm, notes: e.target.value })}
                  placeholder="e.g. Vehicle entered workshop bay 2, technician assigned."
                  className="mt-1 block w-full px-3 py-2 bg-subtle rounded-xl border border-border-theme text-xs text-primary-text placeholder:text-secondary-text/60"
                />
              </div>

              {selectedRecord.status_logs && selectedRecord.status_logs.length > 0 && (
                <div className="pt-2 border-t border-border-theme">
                  <span className="text-[10px] font-bold uppercase text-secondary-text block mb-1.5">Transition History</span>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                    {selectedRecord.status_logs.map((log: any) => (
                      <div key={log.id} className="text-[11px] p-2 bg-subtle rounded-xl border border-border-theme flex items-center justify-between">
                        <div>
                          <span className="font-bold text-primary-text uppercase">{log.from_status} ➔ {log.to_status}</span>
                          {log.notes && <p className="text-[10px] text-secondary-text mt-0.5">{log.notes}</p>}
                        </div>
                        <span className="text-[10px] text-secondary-text/80 font-mono">
                          {new Date(log.changed_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateStatusMutation.isPending || !statusForm.status}
                  className="flex-1 py-2.5 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  {updateStatusMutation.isPending ? 'Advancing...' : 'Confirm Transition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
