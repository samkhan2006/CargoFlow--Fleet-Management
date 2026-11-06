import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { platformAdminApi } from '../../api/services';
import type { AdminCompany } from '../../types';
import { ShieldAlert, DollarSign, Building2, Truck, CreditCard, ExternalLink, RefreshCw } from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';

export const SuperAdminDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const [suspendModal, setSuspendModal] = useState<{ open: boolean; companyId: string; companyName: string }>({
    open: false,
    companyId: '',
    companyName: '',
  });
  const [suspendReason, setSuspendReason] = useState('Non-payment / terms violation');

  const {
    data: overview,
    isLoading: isOverviewLoading,
    isError: isOverviewError,
    error: overviewError,
    refetch: refetchOverview,
  } = useQuery({
    queryKey: ['platformOverview'],
    queryFn: platformAdminApi.getOverview,
    refetchInterval: 15000,
  });

  const {
    data: companies = [],
    isLoading: isCompaniesLoading,
    isError: isCompaniesError,
    refetch: refetchCompanies,
  } = useQuery({
    queryKey: ['adminCompanies'],
    queryFn: platformAdminApi.getCompanies,
  });

  const handleInspectWorkspace = (comp: AdminCompany) => {
    localStorage.setItem('fleetora_active_company_id', comp.id);
    window.location.href = '/';
  };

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

  if (isOverviewLoading || isCompaniesLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent-primary" />
        <p className="text-xs text-secondary-text font-medium">Connecting to platform root telemetry...</p>
      </div>
    );
  }

  if (isOverviewError || isCompaniesError || !overview) {
    return (
      <div className="p-8 max-w-xl mx-auto my-12 bg-surface rounded-3xl border border-rose-500/20 text-center shadow-lg space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-primary-text">Platform Overview Unavailable</h3>
        <p className="text-xs text-secondary-text leading-relaxed">
          Unable to establish authorized connection with the global platform administration endpoint.
          {(overviewError as any)?.response?.data?.detail && (
            <span className="block mt-1 font-mono text-[11px] text-rose-500">
              {(overviewError as any).response.data.detail}
            </span>
          )}
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              refetchOverview();
              refetchCompanies();
            }}
            leftIcon={<RefreshCw className="w-4 h-4" />}
          >
            Retry Connection
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Forma PageHeader */}
      <PageHeader
        tag="PLATFORM ROOT SUPERADMIN"
        title="Multi-Tenant Governance"
        description="Global SaaS telemetry, recurring MRR/ARR, tenant isolation, and fleet company approval controls."
        actions={
          <Badge variant="success" size="md" dot>
            SaaS Multi-Tenant Gateway Operational
          </Badge>
        }
      />

      {/* Global SaaS Financial & Fleet KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Monthly SaaS MRR"
          value={`₹${(overview.mrr || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
          icon={<DollarSign className="h-5 w-5 text-emerald-500" />}
          badgeText={`ARR: ₹${(overview.arr || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
          badgeVariant="success"
        />

        <StatCard
          label="Active Transport Tenants"
          value={`${overview.active_companies} / ${overview.total_companies}`}
          icon={<Building2 className="h-5 w-5 text-accent-primary" />}
          badgeText={`${overview.total_users} Users`}
          badgeVariant="neutral"
        />

        <StatCard
          label="Platform Fleet Telemetry"
          value={`${overview.total_vehicles} Trucks`}
          icon={<Truck className="h-5 w-5 text-secondary-text" />}
          badgeText={`${overview.total_trips} Trips logged`}
          badgeVariant="neutral"
        />

        <StatCard
          label="Paid Revenue (YTD)"
          value={`₹${(overview.paid_revenue_ytd || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
          icon={<CreditCard className="h-5 w-5 text-indigo-500" />}
          badgeText="Subscription Invoices"
          badgeVariant="neutral"
        />
      </div>

      {/* Tenant Plan Distribution */}
      <Card variant="default" padding="lg">
        <h2 className="text-base font-bold text-primary-text tracking-tight mb-4">Tenant Subscription Distribution</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {Object.entries(overview.plan_distribution || {}).map(([planName, count]) => (
            <div key={planName} className="p-4 rounded-2xl border border-border-theme bg-subtle">
              <div className="text-xs font-bold text-secondary-text uppercase tracking-wider">{planName}</div>
              <div className="text-2xl font-extrabold text-primary-text mt-1">{count} Tenants</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Tenants Table with Approval / Suspend / Reactivate Controls */}
      <Card variant="default" padding="none">
        <div className="p-6 border-b border-border-theme flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-primary-text tracking-tight">Onboarded Transport Companies</h2>
            <p className="text-xs text-secondary-text">Autonomous company workspaces with isolated databases and RBAC controls</p>
          </div>
        </div>

        {companies.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No Transport Companies"
              description="No tenant companies registered on the platform yet."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle text-secondary-text uppercase font-bold tracking-wider text-[11px] border-b border-border-theme">
                <tr>
                  <th className="px-6 py-4">Company / Slug</th>
                  <th className="px-6 py-4">Contact Email</th>
                  <th className="px-6 py-4 text-center">Fleet Assets</th>
                  <th className="px-6 py-4 text-center">Active Plan</th>
                  <th className="px-6 py-4 text-center">Tenant Status</th>
                  <th className="px-6 py-4 text-right">Lifecycle Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-theme text-secondary-text">
                {companies.map((comp: AdminCompany) => (
                  <tr key={comp.id} className="hover:bg-subtle transition">
                    <td className="px-6 py-4">
                      <div className="font-bold text-primary-text text-sm">{comp.name}</div>
                      <div className="font-mono text-secondary-text/80 text-[11px]">{comp.slug} • {comp.city || 'India'}</div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="font-medium text-primary-text">{comp.email || '—'}</div>
                      <div className="text-secondary-text">{comp.phone || '—'}</div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <span className="font-bold text-primary-text">{comp.vehicles_count || 0}</span> trucks
                      <span className="text-secondary-text"> • {comp.drivers_count || 0} drivers</span>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <Badge variant="blue" size="sm">
                        {comp.plan_name || 'Free'}
                      </Badge>
                    </td>

                    <td className="px-6 py-4 text-center">
                      {comp.is_active ? (
                        <Badge variant="success" size="sm" dot>
                          ACTIVE
                        </Badge>
                      ) : (
                        <Badge variant="danger" size="sm" dot>
                          SUSPENDED
                        </Badge>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {comp.is_active && (
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => handleInspectWorkspace(comp)}
                            title="Enter tenant workspace"
                            leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                          >
                            Workspace
                          </Button>
                        )}
                        {!comp.is_active ? (
                          <>
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() => approveMutation.mutate(comp.id)}
                              isLoading={approveMutation.isPending}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => reactivateMutation.mutate(comp.id)}
                              isLoading={reactivateMutation.isPending}
                            >
                              Reactivate
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={() => setSuspendModal({ open: true, companyId: comp.id, companyName: comp.name })}
                          >
                            Suspend
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Suspend Confirmation Modal */}
      {suspendModal.open && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-theme">
            <div className="flex items-center space-x-3 text-rose-500 mb-3">
              <ShieldAlert className="w-6 h-6" />
              <h3 className="font-bold text-base text-primary-text">Suspend Tenant Access</h3>
            </div>
            <p className="text-xs text-secondary-text mb-4 leading-relaxed">
              Suspending <strong className="text-primary-text">{suspendModal.companyName}</strong> will immediately disable logins and block API access for all associated users.
            </p>

            <label className="block text-xs font-semibold text-secondary-text mb-1">Suspension Reason</label>
            <input
              type="text"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              className="w-full px-3 py-2 bg-subtle border border-border-theme rounded-xl text-xs text-primary-text focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 mb-5"
            />

            <div className="flex items-center justify-end space-x-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSuspendModal({ open: false, companyId: '', companyName: '' })}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => suspendMutation.mutate({ id: suspendModal.companyId, reason: suspendReason })}
                isLoading={suspendMutation.isPending}
              >
                Confirm Suspension
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
