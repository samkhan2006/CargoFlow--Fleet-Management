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

export const CompanyDashboard: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: reportsApi.getDashboardSummary,
    refetchInterval: 15000,
  });

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600" />
      </div>
    );
  }

  const { fleet, drivers, trips, financials, alerts, recent_trips } = data;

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
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Executive Fleet Overview</h1>
          <p className="text-sm text-slate-500">Real-time telemetry, trip dispatching, and financial metrics.</p>
        </div>
        <div className="flex items-center space-x-3">
          <Link
            to="/map"
            className="inline-flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            <Navigation className="h-4 w-4 mr-1.5" />
            Open Live GPS Map
          </Link>
          <Link
            to="/trips"
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            Schedule New Trip
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Vehicles */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Fleet Capacity</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{fleet.total_vehicles} Vehicles</div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{fleet.on_trip} on trip</span>
            <span className="font-semibold text-teal-600">{fleet.available} ready</span>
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
            <span className="text-xs font-semibold uppercase tracking-wider">Active Operations</span>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-600">
              <Navigation className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{trips.active} In Transit</div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{trips.scheduled} scheduled</span>
            <span className="font-semibold text-emerald-600">{trips.completed} completed</span>
          </div>
          {trips.delayed > 0 && (
            <div className="mt-2 text-xs font-semibold text-amber-600 flex items-center">
              <AlertTriangle className="h-3.5 w-3.5 mr-1" />
              {trips.delayed} trip reported delay
            </div>
          )}
        </div>

        {/* Net Profit */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Net Operating Profit</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-600">
            ₹{financials.net_profit?.toLocaleString('en-IN') || '0'}
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>Revenue: ₹{financials.total_revenue?.toLocaleString('en-IN')}</span>
            <span className="text-slate-400">Exp: ₹{financials.total_expenses?.toLocaleString('en-IN')}</span>
          </div>
          <div className="mt-2 text-xs font-medium text-slate-500">
            Cost / km: <span className="font-bold text-slate-800">₹{financials.cost_per_km}/km</span>
          </div>
        </div>

        {/* Compliance & Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Compliance Status</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            {alerts.expiring_documents} Alerts
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <Link to="/documents" className="text-teal-600 hover:underline font-semibold">
              View documents
            </Link>
            <span>{alerts.active_maintenance} maintenance due</span>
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
            <h2 className="text-base font-bold text-slate-900">Recent Dispatches</h2>
            <p className="text-xs text-slate-500">Live trip execution across transport hubs</p>
          </div>
          <Link to="/trips" className="text-xs font-bold text-teal-600 hover:underline">
            View All Trips
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">Trip Number</th>
                <th className="px-6 py-3.5">Route</th>
                <th className="px-6 py-3.5">Vehicle</th>
                <th className="px-6 py-3.5">Driver</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {recent_trips.map((t: any) => (
                <tr key={t.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4 font-bold text-slate-900">{t.trip_number}</td>
                  <td className="px-6 py-4">
                    <div className="font-semibold">{t.origin}</div>
                    <div className="text-[11px] text-slate-400">→ {t.destination}</div>
                  </td>
                  <td className="px-6 py-4 font-mono font-medium">{t.vehicle}</td>
                  <td className="px-6 py-4">{t.driver}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        t.status === 'in_progress'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : t.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : t.status === 'delayed'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {t.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-slate-900">
                    ₹{t.revenue.toLocaleString('en-IN')}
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
