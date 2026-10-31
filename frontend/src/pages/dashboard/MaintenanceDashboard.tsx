import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { maintenanceApi, fleetApi } from '../../api/services';
import { Plus, Calendar, AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import type { Vehicle, MaintenanceSchedule } from '../../types';
import { useToast } from '../../components/common/Toast';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber, formatDate } from '../../i18n';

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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('maintenance:maintenance_title')}</h1>
          <p className="text-sm text-slate-500">{t('maintenance:maintenance_subtitle')}</p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending}
            className="inline-flex items-center px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl shadow-xs transition disabled:opacity-50"
            title="Scan odometer and calendar thresholds and dispatch in-app notifications"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 text-teal-600 ${scanMutation.isPending ? 'animate-spin' : ''}`} />
            {scanMutation.isPending ? t('maintenance:scanning_fleet') : t('maintenance:scan_alerts')}
          </button>

          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {t('maintenance:log_work_order')}
          </button>
        </div>
      </div>

      {/* Actionable Overdue / Upcoming Alerts Banner */}
      {(overdueCount > 0 || upcomingCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {overdueCount > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start space-x-3">
              <div className="p-2 bg-rose-500/10 text-rose-600 rounded-xl shrink-0 mt-0.5">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800">
                    {overdueCount} Service{overdueCount > 1 ? 's' : ''} Overdue
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-200/60 text-rose-800">
                    Immediate Action
                  </span>
                </div>
                <p className="text-xs text-rose-700 mt-1 leading-relaxed">
                  Vehicles have exceeded scheduled maintenance thresholds. Immediate workshop booking recommended to avoid breakdown.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(summary?.overdue_schedules || schedules.filter(s => s.is_overdue)).map((sch: any) => (
                    <span
                      key={sch.id}
                      className="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-bold bg-white text-rose-700 border border-rose-200"
                    >
                      {sch.vehicle_registration || sch.service_title}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {upcomingCount > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start space-x-3">
              <div className="p-2 bg-amber-500/10 text-amber-600 rounded-xl shrink-0 mt-0.5">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    {upcomingCount} Service{upcomingCount > 1 ? 's' : ''} Upcoming
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/60 text-amber-800">
                    Next 1,000 km / 14 Days
                  </span>
                </div>
                <p className="text-xs text-amber-700 mt-1 leading-relaxed">
                  Preventive maintenance cycles approaching threshold. Review workshop capacity and plan scheduled stops.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(summary?.upcoming_schedules || schedules.filter(s => s.is_upcoming)).map((sch: any) => (
                    <span
                      key={sch.id}
                      className="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-bold bg-white text-amber-700 border border-amber-200"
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
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Vehicles In Workshop</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{activeRepairs.length} Active</div>
          <div className="text-xs text-slate-400 mt-1">Vehicle downtime tracking engaged</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Overdue Thresholds</div>
          <div className={`text-2xl font-extrabold mt-1 ${overdueCount > 0 ? 'text-rose-600' : 'text-slate-800'}`}>
            {overdueCount} Alerts
          </div>
          <div className="text-xs text-slate-400 mt-1">{overdueCount > 0 ? 'Requires attention' : 'All maintenance on-time'}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Upcoming Cycles</div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">{upcomingCount} Due Soon</div>
          <div className="text-xs text-slate-400 mt-1">Within next 1,000 km or 14d</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Completed Service Records</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {allRecords.filter((r) => r.status === 'completed').length} Completed
          </div>
          <div className="text-xs text-slate-400 mt-1">Full audit & mechanic history</div>
        </div>
      </div>

      {/* Routine Schedules Grid */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center">
            <Calendar className="h-4 w-4 mr-2 text-teal-600" />
            <span>Preventive Maintenance Schedules & Odometer Thresholds</span>
          </h2>
          <span className="text-xs text-slate-400 font-medium">{schedules.length} configured plans</span>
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
                    ? 'border-rose-200 bg-rose-50/30 ring-1 ring-rose-200'
                    : isUpcoming
                    ? 'border-amber-200 bg-amber-50/30'
                    : 'border-slate-100 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-900">{sch.vehicle_registration}</span>
                  {isOverdue ? (
                    <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-200">
                      OVERDUE
                    </span>
                  ) : isUpcoming ? (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                      DUE SOON
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                      ON TRACK
                    </span>
                  )}
                </div>

                <div className="text-sm font-semibold text-slate-800">{sch.service_title}</div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-200/40">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Next Due Odometer</span>
                    <span className="font-mono font-bold text-slate-700">
                      {sch.next_due_odometer ? `${sch.next_due_odometer.toLocaleString()} km` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Remaining</span>
                    <span
                      className={`font-mono font-bold ${
                        isOverdue
                          ? 'text-rose-600'
                          : isUpcoming
                          ? 'text-amber-600'
                          : 'text-emerald-600'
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
                  <div className="text-[11px] text-slate-400">
                    Calendar Target: <span className="font-medium text-slate-600">{sch.next_due_date}</span>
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
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">{t('maintenance:work_orders')}</h2>
          <p className="text-xs text-slate-500">{t('maintenance:maintenance_subtitle')}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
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
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {records.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4 font-mono font-bold text-slate-900">{rec.record_number}</td>
                  <td className="px-6 py-4 font-mono font-bold text-teal-700">{rec.vehicle_registration}</td>
                  <td className="px-6 py-4">{rec.service_type_display}</td>
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">{rec.workshop_name}</div>
                    <div className="text-[11px] text-slate-400">{formatDate(rec.service_date)}</div>
                  </td>
                  <td className="px-6 py-4 font-bold text-amber-600">{formatNumber(rec.downtime_hours)} hrs</td>
                  <td className="px-6 py-4 font-bold text-slate-900">
                    {formatCurrency(rec.total_cost)}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        rec.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : rec.status === 'cancelled'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {rec.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {rec.status !== 'completed' && rec.status !== 'cancelled' ? (
                      <button
                        onClick={() => handleOpenStatusModal(rec)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-[11px] transition shadow-xs cursor-pointer"
                      >
                        Update Status
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">Terminal</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {recordTotalCount > 0 && (
          <div className="border-t border-slate-100 p-4">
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900">Log Maintenance Work Order</h3>

            <form className="space-y-3" onSubmit={handleSubmit}>
              <div>
                <label className="text-xs font-bold text-slate-700">Vehicle</label>
                <select
                  value={formData.vehicle}
                  onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                  required
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                  <label className="text-xs font-bold text-slate-700">Service Type</label>
                  <select
                    value={formData.service_type}
                    onChange={(e) => setFormData({ ...formData, service_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="preventive">Routine Preventive</option>
                    <option value="breakdown_repair">Emergency Breakdown</option>
                    <option value="inspection">Inspection</option>
                    <option value="tire_replacement">Tire Replacement</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="in_progress">Work In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Workshop Name</label>
                <input
                  type="text"
                  value={formData.workshop_name}
                  onChange={(e) => setFormData({ ...formData, workshop_name: e.target.value })}
                  required
                  placeholder="e.g. Tata Authorized Service, Navi Mumbai"
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Parts Cost (₹)</label>
                  <input
                    type="number"
                    value={formData.parts_cost}
                    onChange={(e) => setFormData({ ...formData, parts_cost: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Labor Cost (₹)</label>
                  <input
                    type="number"
                    value={formData.labor_cost}
                    onChange={(e) => setFormData({ ...formData, labor_cost: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Odometer (km)</label>
                  <input
                    type="number"
                    value={formData.odometer}
                    onChange={(e) => setFormData({ ...formData, odometer: parseInt(e.target.value) || 0 })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Downtime (Hours)</label>
                  <input
                    type="number"
                    value={formData.downtime_hours}
                    onChange={(e) => setFormData({ ...formData, downtime_hours: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Work Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  placeholder="Details of repairs or replaced parts..."
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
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
                  {createMutation.isPending ? 'Saving...' : 'Save Work Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Work Order Status Modal */}
      {statusModalOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="border-b border-slate-100 pb-3">
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                {selectedRecord.record_number}
              </span>
              <h3 className="font-bold text-base text-slate-900 mt-1">Advance Work Order Status</h3>
              <p className="text-xs text-slate-500">
                Current Status: <span className="font-bold uppercase text-amber-700">{selectedRecord.status}</span> ({selectedRecord.vehicle_registration})
              </p>
            </div>

            <form className="space-y-3" onSubmit={handleStatusSubmit}>
              <div>
                <label className="text-xs font-bold text-slate-700">Target Status</label>
                <select
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                  required
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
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
                <div className="p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700">Completion Date</label>
                    <input
                      type="date"
                      value={statusForm.completion_date}
                      onChange={(e) => setStatusForm({ ...statusForm, completion_date: e.target.value })}
                      required
                      className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-bold text-slate-700">Final Parts Cost (₹)</label>
                      <input
                        type="number"
                        value={statusForm.parts_cost}
                        onChange={(e) => setStatusForm({ ...statusForm, parts_cost: e.target.value })}
                        className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">Final Labor Cost (₹)</label>
                      <input
                        type="number"
                        value={statusForm.labor_cost}
                        onChange={(e) => setStatusForm({ ...statusForm, labor_cost: e.target.value })}
                        className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700">Downtime (Hours)</label>
                    <input
                      type="number"
                      value={statusForm.downtime_hours}
                      onChange={(e) => setStatusForm({ ...statusForm, downtime_hours: e.target.value })}
                      className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700">Repair Notes & Parts Replaced</label>
                    <textarea
                      value={statusForm.repair_notes}
                      onChange={(e) => setStatusForm({ ...statusForm, repair_notes: e.target.value })}
                      rows={2}
                      placeholder="e.g. Replaced oil filter, 15W-40 lube refilled, brake pads tightened."
                      className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700">Transition Notes / Audit Reason</label>
                <input
                  type="text"
                  value={statusForm.notes}
                  onChange={(e) => setStatusForm({ ...statusForm, notes: e.target.value })}
                  placeholder="e.g. Vehicle entered workshop bay 2, technician assigned."
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              {selectedRecord.status_logs && selectedRecord.status_logs.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">Transition History</span>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                    {selectedRecord.status_logs.map((log: any) => (
                      <div key={log.id} className="text-[11px] p-2 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-800 uppercase">{log.from_status} ➔ {log.to_status}</span>
                          {log.notes && <p className="text-[10px] text-slate-500 mt-0.5">{log.notes}</p>}
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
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
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateStatusMutation.isPending || !statusForm.status}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50"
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
