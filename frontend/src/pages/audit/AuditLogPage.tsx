import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { auditApi } from '../../api/services';
import { Search, Shield, Filter, RefreshCw, Clock, User, Globe, Activity } from 'lucide-react';
import { Pagination } from '../../components/common/Pagination';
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
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'update':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'delete':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'status_change':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'approval':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'rejection':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'login':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'security_event':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>{t('navigation:audit_log')}</span>
            <span>/</span>
            <span className="text-slate-700">{t('navigation:audit_log')}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center">
            <Shield className="h-6 w-6 text-teal-600 mr-2" />
            {t('navigation:audit_log')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cryptographic-ready, immutable historical event ledger tracking user actions, lifecycle changes, and security operations.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl shadow-xs transition disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 text-teal-600 ${isFetching ? 'animate-spin' : ''}`} />
          {isFetching ? t('common:loading') : t('common:refresh')}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Logged Events</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{logs.length}</div>
          <div className="text-xs text-slate-400 mt-1">Tenant-scoped audit entries</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Modifications & Updates</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">
            {logs.filter((l) => l.action === 'update' || l.action === 'status_change').length}
          </div>
          <div className="text-xs text-slate-400 mt-1">State and record adjustments</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Creations & Enrollments</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {logs.filter((l) => l.action === 'create').length}
          </div>
          <div className="text-xs text-slate-400 mt-1">New resources registered</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Compliance Mode</div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">Enforced</div>
          <div className="text-xs text-slate-400 mt-1">Read-only tamper protection</div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search email, resource, action..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <Filter className="h-4 w-4 text-slate-400 hidden sm:block" />
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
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
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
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
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Timestamp</th>
                <th className="px-6 py-4">Actor / User</th>
                <th className="px-6 py-4">Action</th>
                <th className="px-6 py-4">Target Entity</th>
                <th className="px-6 py-4">IP Address</th>
                <th className="px-6 py-4">Context Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mx-auto" />
                    <p className="text-xs text-slate-400 mt-2">Loading audit event log...</p>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    <Activity className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">No Audit Events Recorded</p>
                    <p className="text-xs text-slate-400 mt-1">Actions taken within your company ledger will appear here.</p>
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
                    <tr key={log.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-6 py-4 whitespace-nowrap font-mono text-[11px] text-slate-500">
                        <div className="flex items-center space-x-1.5">
                          <Clock className="h-3 w-3 text-slate-400" />
                          <span>{formattedDate}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center space-x-1.5 font-medium text-slate-900">
                          <User className="h-3.5 w-3.5 text-slate-400" />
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

                      <td className="px-6 py-4 whitespace-nowrap font-medium text-slate-800">
                        <span className="font-bold text-teal-700">{log.resource_type}</span>
                        {log.resource_id && (
                          <span className="ml-1 text-[11px] font-mono text-slate-400">#{log.resource_id}</span>
                        )}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap font-mono text-[11px] text-slate-500">
                        <div className="flex items-center space-x-1">
                          <Globe className="h-3 w-3 text-slate-400" />
                          <span>{log.ip_address || 'Internal RPC'}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-xs">
                        {log.details && Object.keys(log.details).length > 0 ? (
                          <div className="max-w-xs truncate text-[11px] font-mono text-slate-600 bg-slate-50 px-2 py-1 rounded-md border border-slate-100" title={JSON.stringify(log.details, null, 2)}>
                            {JSON.stringify(log.details)}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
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
