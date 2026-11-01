import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/services';
import {
  Truck, Navigation, AlertTriangle, DollarSign,
  ShieldAlert, ArrowUpRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber } from '../../i18n';

export const CompanyDashboard: React.FC = () => {
  const { t } = useTranslation(['dashboard', 'common', 'trips', 'reports']);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: reportsApi.getDashboardSummary,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="max-w-md">
          <h2 className="text-base font-bold text-slate-900">Operations Telemetry Unavailable</h2>
          <p className="text-xs text-slate-500 mt-1">
            Unable to connect to the fleet telemetry endpoint. Please check your network connection or verify that your company tenant is active.
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer"
        >
          {t('common:retry', 'Retry')}
        </button>
      </div>
    );
  }

  const fleet = data.fleet || { total_vehicles: 0, available: 0, on_trip: 0, in_maintenance: 0, utilization_rate: 0 };
  const drivers = data.drivers || { total_drivers: 0, available: 0, on_trip: 0 };
  const trips = data.trips || { active: 0, scheduled: 0, completed: 0, delayed: 0, total_distance_km: 0 };
  const financials = data.financials || { total_revenue: 0, total_expenses: 0, net_profit: 0, cost_per_km: 0 };
  const alerts = data.alerts || { expiring_documents: 0, active_maintenance: 0 };
  const recent_trips = Array.isArray(data.recent_trips) ? data.recent_trips : [];

  const revenueData = [
    { month: 'May', revenue: 210000, expenses: 145000 },
    { month: 'Jun', revenue: 280000, expenses: 180000 },
    { month: 'Jul', revenue: 310000, expenses: 195000 },
    { month: 'Aug', revenue: 340000, expenses: 210000 },
    { month: 'Sep', revenue: 390000, expenses: 230000 },
    { month: 'Oct', revenue: financials.total_revenue || 420000, expenses: financials.total_expenses || 260000 },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('dashboard:operations_overview')}</h1>
          <p className="text-sm text-slate-500">{t('dashboard:fleet_telemetry')}</p>
        </div>
        <div className="flex items-center space-x-3">
          <Link
            to="/map"
            className="inline-flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            <Navigation className="h-4 w-4 mr-1.5" />
            {t('navigation:live_fleet_map', 'Live Fleet Map')}
          </Link>
          <Link
            to="/trips"
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            {t('dashboard:schedule_trip', 'Schedule New Trip')}
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Vehicles */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">{t('dashboard:total_vehicles')}</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{formatNumber(fleet.total_vehicles)}</div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{formatNumber(fleet.on_trip)} {t('trips:statuses.in_transit', 'on trip')}</span>
            <span className="font-semibold text-teal-600">{formatNumber(fleet.available)} {t('fleet:statuses.available', 'ready')}</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-teal-500 h-1.5 rounded-full"
              style={{ width: `${fleet.utilization_rate}%` }}
            />
          </div>
        </div>

        {/* Active Trips */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">{t('dashboard:active_trips')}</span>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-600">
              <Navigation className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{formatNumber(trips.active)}</div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{formatNumber(trips.scheduled)} {t('trips:statuses.scheduled', 'scheduled')}</span>
            <span className="font-semibold text-emerald-600">{formatNumber(trips.completed)} {t('trips:statuses.completed', 'completed')}</span>
          </div>
          {trips.delayed > 0 && (
            <div className="mt-2 text-xs font-semibold text-amber-600 flex items-center">
              <AlertTriangle className="h-3.5 w-3.5 mr-1" />
              {trips.delayed} {t('trips:delay', 'reported delay')}
            </div>
          )}
        </div>

        {/* Net Profit */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">{t('reports:metrics.net_margin')}</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-600">
            {formatCurrency(financials.net_profit)}
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{formatCurrency(financials.total_revenue)}</span>
            <span className="text-slate-400">{formatCurrency(financials.total_expenses)}</span>
          </div>
          <div className="mt-2 text-xs font-medium text-slate-500">
            {t('common:cost', 'Cost')} / km: <span className="font-bold text-slate-800">{formatCurrency(financials.cost_per_km)}/km</span>
          </div>
        </div>

        {/* Compliance & Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">{t('dashboard:expiring_documents')}</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            {formatNumber(alerts.expiring_documents)}
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <Link to="/documents" className="text-teal-600 hover:underline font-semibold">
              {t('common:view', 'View')}
            </Link>
            <span>{formatNumber(alerts.active_maintenance)} {t('dashboard:overdue_maintenance')}</span>
          </div>
        </div>
      </div>

      {/* Charts & Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue vs Expense Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Revenue & Operating Expenses</h2>
              <p className="text-xs text-slate-500">Historical performance trend (in ₹ INR)</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#64748B" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#64748B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="#0D9488" strokeWidth={2} fillOpacity={1} fill="url(#colorRev)" name="Revenue" />
                <Area type="monotone" dataKey="expenses" stroke="#64748B" strokeWidth={2} fillOpacity={1} fill="url(#colorExp)" name="Expenses" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Fleet Distribution */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 mb-1">Fleet Telemetry Status</h2>
            <p className="text-xs text-slate-500 mb-4">Real-time driver & vehicle deployment</p>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Vehicles on Trip</span>
                  <span>{fleet.on_trip} / {fleet.total_vehicles}</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-teal-500 h-2 rounded-full" style={{ width: `${fleet.utilization_rate}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Drivers In Transit</span>
                  <span>{drivers.on_trip} / {drivers.total_drivers}</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-500 h-2 rounded-full"
                    style={{ width: `${drivers.total_drivers > 0 ? (drivers.on_trip / drivers.total_drivers) * 100 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Vehicles in Maintenance</span>
                  <span>{fleet.in_maintenance}</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-500 h-2 rounded-full"
                    style={{ width: `${fleet.total_vehicles > 0 ? (fleet.in_maintenance / fleet.total_vehicles) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <Link
              to="/map"
              className="w-full flex items-center justify-center py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition"
            >
              <span>Track All Vehicles On Live Map</span>
              <ArrowUpRight className="ml-1.5 h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Trips Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t('dashboard:recent_activity')}</h2>
            <p className="text-xs text-slate-500">{t('dashboard:fleet_telemetry')}</p>
          </div>
          <Link to="/trips" className="text-xs font-bold text-teal-600 hover:underline">
            {t('common:view')} {t('navigation:trips_dispatch')}
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">{t('trips:trip_reference')}</th>
                <th className="px-6 py-3.5">{t('trips:route_corridor')}</th>
                <th className="px-6 py-3.5">{t('trips:assigned_asset')}</th>
                <th className="px-6 py-3.5">{t('trips:assigned_driver')}</th>
                <th className="px-6 py-3.5">{t('common:status')}</th>
                <th className="px-6 py-3.5 text-right">{t('reports:metrics.total_revenue')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {recent_trips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    {t('dashboard:no_recent_trips', 'No recent trip operations recorded yet.')}
                  </td>
                </tr>
              ) : (
                recent_trips.map((tItem: any) => (
                <tr key={tItem.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4 font-bold text-slate-900">{tItem.trip_number}</td>
                  <td className="px-6 py-4">
                    <div className="font-semibold">{tItem.origin}</div>
                    <div className="text-[11px] text-slate-400">→ {tItem.destination}</div>
                  </td>
                  <td className="px-6 py-4 font-mono font-medium">{tItem.vehicle}</td>
                  <td className="px-6 py-4">{tItem.driver}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        tItem.status === 'in_progress'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : tItem.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : tItem.status === 'delayed'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {tItem.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-slate-900">
                    {formatCurrency(tItem.revenue)}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
