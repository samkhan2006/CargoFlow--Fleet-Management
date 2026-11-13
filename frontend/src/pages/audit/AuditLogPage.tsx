import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { auditApi } from '../../api/services';
import { Search, Filter, RefreshCw, Clock, User, Globe, Activity } from 'lucide-react';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n';

interface AuditLogItem {
  id: string;
  user: string | null;
  user_email: string | null;
  action: string;
  action_display: string;
  resource_type: string;
  resource_id: string;
  ip_address: string | null;
  details: Record<string, any>;
  created_at: string;
}

export const AuditLogPage: React.FC = () => {
  const { t } = useTranslation(['navigation', 'common']);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const { data: logs = [], isLoading, refetch, isFetching } = useQuery<AuditLogItem[]>({
    queryKey: ['auditLogs', actionFilter, resourceFilter],
    queryFn: () =>
      auditApi.getAuditLogs({
        ...(actionFilter ? { action: actionFilter } : {}),
        ...(resourceFilter ? { resource_type: resourceFilter } : {}),
      }),
  });

  const filteredLogs = logs.filter((log) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      (log.user_email && log.user_email.toLowerCase().includes(term)) ||
      log.resource_type.toLowerCase().includes(term) ||
      (log.resource_id && log.resource_id.toLowerCase().includes(term)) ||
      log.action.toLowerCase().includes(term)
    );
  });

  const totalPages = Math.ceil(filteredLogs.length / pageSize) || 1;
  const paginatedLogs = filteredLogs.slice((page - 1) * pageSize, page * pageSize);

  const getActionBadgeClass = (action: string) => {
    switch (action) {
      case 'create':
        return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'update':
        return 'bg-accent/10 text-accent border-accent/20';
      case 'delete':
        return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      case 'status_change':
        return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'approval':
        return 'bg-accent/10 text-accent border-accent/20';
      case 'rejection':
        return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      case 'login':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'security_event':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      default:
        return 'bg-subtle text-secondary-text border-border-theme';
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        tag="SECURITY & COMPLIANCE"
        title={t('navigation:audit_log')}
        description="Cryptographic-ready, immutable historical event ledger tracking user actions, lifecycle changes, and security operations."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 text-accent ${isFetching ? 'animate-spin' : ''}`} />}
          >
            {isFetching ? t('common:loading') : t('common:refresh')}
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Total Logged Events</div>
          <div className="text-2xl font-extrabold text-primary-text mt-1">{logs.length}</div>
          <div className="text-xs text-secondary-text mt-1">Tenant-scoped audit entries</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Modifications & Updates</div>
          <div className="text-2xl font-extrabold text-accent mt-1">
            {logs.filter((l) => l.action === 'update' || l.action === 'status_change').length}
          </div>
          <div className="text-xs text-secondary-text mt-1">State and record adjustments</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Creations & Enrollments</div>
          <div className="text-2xl font-extrabold text-emerald-500 mt-1">
            {logs.filter((l) => l.action === 'create').length}
          </div>
          <div className="text-xs text-secondary-text mt-1">New resources registered</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="text-xs font-semibold text-secondary-text uppercase">Compliance Mode</div>
          <div className="text-2xl font-extrabold text-accent mt-1">Enforced</div>
          <div className="text-xs text-secondary-text mt-1">Read-only tamper protection</div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-surface p-4 rounded-2xl border border-border-theme shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search email, resource, action..."
            className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text/60 rounded-xl text-xs focus:ring-2 focus:ring-accent/20 focus:border-accent focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <Filter className="h-4 w-4 text-secondary-text hidden sm:block" />
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-subtle border border-border-theme rounded-xl text-xs font-medium text-primary-text focus:ring-2 focus:ring-accent/20 focus:border-accent"
          >
            <option value="">All Actions</option>
            <option value="login">User Login</option>
            <option value="create">Resource Created</option>
            <option value="update">Resource Updated</option>
            <option value="status_change">Status Changed</option>
            <option value="approval">Record Approved</option>
            <option value="rejection">Record Rejected</option>
            <option value="delete">Resource Deleted</option>
            <option value="security_event">Security Alert</option>
          </select>

          <select
            value={resourceFilter}
            onChange={(e) => {
              setResourceFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-subtle border border-border-theme rounded-xl text-xs font-medium text-primary-text focus:ring-2 focus:ring-accent/20 focus:border-accent"
          >
            <option value="">All Modules</option>
            <option value="Trip">Trips</option>
            <option value="Vehicle">Vehicles</option>
            <option value="DriverProfile">Drivers</option>
            <option value="MaintenanceRecord">Maintenance</option>
            <option value="Expense">Expenses</option>
            <option value="Branch">Depots / Hubs</option>
            <option value="User">User Accounts</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
              <tr>
                <th className="px-6 py-4">Timestamp</th>
                <th className="px-6 py-4">Actor / User</th>
                <th className="px-6 py-4">Action</th>
                <th className="px-6 py-4">Target Entity</th>
                <th className="px-6 py-4">IP Address</th>
                <th className="px-6 py-4">Context Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-theme text-primary-text">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto" />
                    <p className="text-xs text-secondary-text mt-2">Loading audit event log...</p>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-secondary-text">
                    <Activity className="h-8 w-8 text-secondary-text/40 mx-auto mb-2" />
                    <p className="font-semibold text-primary-text">No Audit Events Recorded</p>
                    <p className="text-xs text-secondary-text mt-1">Actions taken within your company ledger will appear here.</p>
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => {
                  const formattedDate = formatDate(log.created_at, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });

                  return (
                    <tr key={log.id} className="hover:bg-subtle/70 transition">
                      <td className="px-6 py-4 whitespace-nowrap font-mono text-[11px] text-secondary-text">
                        <div className="flex items-center space-x-1.5">
                          <Clock className="h-3 w-3 text-secondary-text/70" />
                          <span>{formattedDate}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center space-x-1.5 font-medium text-primary-text">
                          <User className="h-3.5 w-3.5 text-secondary-text" />
                          <span>{log.user_email || 'System Daemon'}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getActionBadgeClass(
                            log.action
                          )}`}
                        >
                          {log.action_display || log.action}
                        </span>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap font-medium text-primary-text">
                        <span className="font-bold text-accent">{log.resource_type}</span>
                        {log.resource_id && (
                          <span className="ml-1 text-[11px] font-mono text-secondary-text">#{log.resource_id}</span>
                        )}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap font-mono text-[11px] text-secondary-text">
                        <div className="flex items-center space-x-1">
                          <Globe className="h-3 w-3 text-secondary-text/70" />
                          <span>{log.ip_address || 'Internal RPC'}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-xs">
                        {log.details && Object.keys(log.details).length > 0 ? (
                          <div className="max-w-xs truncate text-[11px] font-mono text-secondary-text bg-subtle px-2 py-1 rounded-md border border-border-theme" title={JSON.stringify(log.details, null, 2)}>
                            {JSON.stringify(log.details)}
                          </div>
                        ) : (
                          <span className="text-secondary-text/40 text-[11px]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalCount={filteredLogs.length}
          pageSize={pageSize}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};
