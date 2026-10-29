import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/services';
import { CheckCircle } from 'lucide-react';

export const SuperAdminDashboard: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['superadminDashboard'],
    queryFn: reportsApi.getSuperadminDashboard,
    refetchInterval: 15000,
  });

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600" />
      </div>
    );
  }

  const { platform_metrics, subscription_distribution, recent_companies } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-500/10 text-teal-700 border border-teal-500/20">
              PLATFORM ROOT SUPERADMIN
            </span>
            <span className="text-xs font-semibold text-emerald-600 flex items-center">
              <CheckCircle className="h-3.5 w-3.5 mr-1" />
              All Systems Operational
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">Multi-Tenant Platform Control</h1>
          <p className="text-sm text-slate-500">Global SaaS telemetry, tenant lifecycle, and subscription MRR.</p>
        </div>
      </div>

      {/* Global Platform KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Onboarded Tenants</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {platform_metrics.total_companies} Companies
          </div>
          <div className="text-xs text-teal-600 font-semibold mt-1">
            {platform_metrics.active_companies} Active Subscriptions
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total User Accounts</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">
            {platform_metrics.total_users} Users
          </div>
          <div className="text-xs text-slate-400 mt-1">Across all role categories</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Platform Fleet Telemetry</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {platform_metrics.total_vehicles} Trucks
          </div>
          <div className="text-xs text-slate-400 mt-1">{platform_metrics.total_trips} Total trips logged</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Monthly SaaS MRR</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            ₹{platform_metrics.mrr_inr?.toLocaleString('en-IN') || '0'}
          </div>
          <div className="text-xs text-slate-400 mt-1">Recurring subscription revenue</div>
        </div>
      </div>

      {/* Subscriptions by Tier */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
        <h2 className="text-base font-bold text-slate-900">Tenant Plan Distribution</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
          {Object.entries(subscription_distribution || {}).map(([planName, count]) => (
            <div key={planName} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
              <div className="text-xs font-bold text-slate-500 uppercase">{planName}</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">{count as number} Tenants</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tenants Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Registered Transport Tenants</h2>
          <p className="text-xs text-slate-500">Autonomous company workspaces with isolated databases</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">Company Name</th>
                <th className="px-6 py-3.5">Slug ID</th>
                <th className="px-6 py-3.5">Contact Email</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Joined Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {recent_companies.map((comp: any) => (
                <tr key={comp.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4 font-bold text-slate-900">{comp.name}</td>
                  <td className="px-6 py-4 font-mono text-slate-500">{comp.slug}</td>
                  <td className="px-6 py-4">{comp.email || '—'}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ACTIVE
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-500">
                    {new Date(comp.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
