import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { platformAdminApi } from '../../api/services';
import type { AdminCompany } from '../../types';
import { CheckCircle, ShieldAlert } from 'lucide-react';
import { useToast } from '../../components/common/Toast';

export const SuperAdminDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const [suspendModal, setSuspendModal] = useState<{ open: boolean; companyId: string; companyName: string }>({
    open: false,
    companyId: '',
    companyName: '',
  });
  const [suspendReason, setSuspendReason] = useState('Non-payment / terms violation');

  const { data: overview, isLoading: isOverviewLoading } = useQuery({
    queryKey: ['platformOverview'],
    queryFn: platformAdminApi.getOverview,
    refetchInterval: 15000,
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['adminCompanies'],
    queryFn: platformAdminApi.getCompanies,
  });

  const approveMutation = useMutation({
    mutationFn: platformAdminApi.approveCompany,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCompanies'] });
      queryClient.invalidateQueries({ queryKey: ['platformOverview'] });
      success('Company Approved', 'Tenant status has been set to active.');
    },
    onError: (err: any) => error('Action Failed', err.response?.data?.error || 'Failed to approve tenant.'),
  });

  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      platformAdminApi.suspendCompany(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCompanies'] });
      queryClient.invalidateQueries({ queryKey: ['platformOverview'] });
      setSuspendModal({ open: false, companyId: '', companyName: '' });
      success('Company Suspended', 'Tenant access has been suspended.');
    },
    onError: (err: any) => error('Action Failed', err.response?.data?.error || 'Failed to suspend tenant.'),
  });

  const reactivateMutation = useMutation({
    mutationFn: platformAdminApi.reactivateCompany,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCompanies'] });
      queryClient.invalidateQueries({ queryKey: ['platformOverview'] });
      success('Company Reactivated', 'Tenant restored to active standing.');
    },
    onError: (err: any) => error('Action Failed', err.response?.data?.error || 'Failed to reactivate tenant.'),
  });

  if (isOverviewLoading || !overview) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-500/10 text-teal-700 border border-teal-500/20">
              PLATFORM ROOT SUPERADMIN
            </span>
            <span className="text-xs font-semibold text-emerald-600 flex items-center">
              <CheckCircle className="h-3.5 w-3.5 mr-1" />
              SaaS Multi-Tenant Gateway Operational
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">Platform Multi-Tenant Governance</h1>
          <p className="text-sm text-slate-500">Global SaaS telemetry, recurring MRR/ARR, tenant isolation, and approval controls.</p>
        </div>
      </div>

      {/* Global SaaS Financial & Fleet KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Monthly SaaS MRR</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            ₹{(overview.mrr || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            ARR: ₹{(overview.arr || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Active Transport Tenants</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {overview.active_companies} / {overview.total_companies}
          </div>
          <div className="text-xs text-teal-600 font-semibold mt-1">
            {overview.total_users} Users registered
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Platform Fleet Telemetry</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {overview.total_vehicles} Trucks
          </div>
          <div className="text-xs text-slate-400 mt-1">{overview.total_trips} Total trips logged</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Paid Revenue (YTD)</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">
            ₹{(overview.paid_revenue_ytd || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-slate-400 mt-1">Reconciled subscription invoices</div>
        </div>
      </div>

      {/* Tenant Plan Distribution */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
        <h2 className="text-base font-bold text-slate-900">Tenant Subscription Distribution</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
          {Object.entries(overview.plan_distribution || {}).map(([planName, count]) => (
            <div key={planName} className="p-4 rounded-xl border border-slate-100 bg-slate-50/50">
              <div className="text-xs font-bold text-slate-500 uppercase">{planName}</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">{count} Tenants</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tenants Table with Approval / Suspend / Reactivate Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Onboarded Transport Companies</h2>
            <p className="text-xs text-slate-500">Autonomous company workspaces with isolated databases and RBAC controls</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">Company / Slug</th>
                <th className="px-6 py-3.5">Contact Email</th>
                <th className="px-6 py-3.5 text-center">Fleet Assets</th>
                <th className="px-6 py-3.5 text-center">Active Plan</th>
                <th className="px-6 py-3.5 text-center">Tenant Status</th>
                <th className="px-6 py-3.5 text-right">Lifecycle Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {companies.map((comp: AdminCompany) => (
                <tr key={comp.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900 text-sm">{comp.name}</div>
                    <div className="font-mono text-slate-400 text-[11px]">{comp.slug} • {comp.city || 'India'}</div>
                  </td>

                  <td className="px-6 py-4">
                    <div>{comp.email || '—'}</div>
                    <div className="text-slate-400">{comp.phone || '—'}</div>
                  </td>

                  <td className="px-6 py-4 text-center">
                    <span className="font-bold text-slate-900">{comp.vehicles_count || 0}</span> trucks
                    <span className="text-slate-400"> • {comp.drivers_count || 0} drivers</span>
                  </td>

                  <td className="px-6 py-4 text-center">
                    <span className="px-2.5 py-1 rounded-md text-xs font-semibold uppercase bg-teal-50 text-teal-700 border border-teal-200">
                      {comp.plan_name || 'Free'}
                    </span>
                  </td>

                  <td className="px-6 py-4 text-center">
                    {comp.is_active ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                        SUSPENDED
                      </span>
                    )}
                  </td>

                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end space-x-2">
                      {!comp.is_active ? (
                        <>
                          <button
                            onClick={() => approveMutation.mutate(comp.id)}
                            disabled={approveMutation.isPending}
                            className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold text-xs transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => reactivateMutation.mutate(comp.id)}
                            disabled={reactivateMutation.isPending}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs transition-colors"
                          >
                            Reactivate
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => setSuspendModal({ open: true, companyId: comp.id, companyName: comp.name })}
                          className="px-2.5 py-1 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg font-semibold text-xs transition-colors"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suspend Confirmation Modal */}
      {suspendModal.open && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-red-600 mb-3">
              <ShieldAlert className="w-6 h-6" />
              <h3 className="font-bold text-base text-slate-900">Suspend Tenant Access</h3>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Suspending <strong className="text-slate-900">{suspendModal.companyName}</strong> will immediately disable logins and block API access for all associated users.
            </p>

            <label className="block text-xs font-semibold text-slate-700 mb-1">Suspension Reason</label>
            <input
              type="text"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 mb-4"
            />

            <div className="flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setSuspendModal({ open: false, companyId: '', companyName: '' })}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => suspendMutation.mutate({ id: suspendModal.companyId, reason: suspendReason })}
                disabled={suspendMutation.isPending}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-colors"
              >
                {suspendMutation.isPending ? 'Suspending...' : 'Confirm Suspension'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
