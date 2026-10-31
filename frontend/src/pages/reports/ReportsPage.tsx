import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { biReportsApi, branchesApi } from '../../api/services';
import type { Branch } from '../../types';
import { useToast } from '../../components/common/Toast';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Legend, CartesianGrid
} from 'recharts';
import {
  Download, FileSpreadsheet, TrendingUp, DollarSign,
  Navigation, Award, Building2, Calendar
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber } from '../../i18n';

export const ReportsPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'common']);
  const { error: toastError, success: toastSuccess } = useToast();
  const [activeTab, setActiveTab] = useState<'bi' | 'vehicles' | 'drivers' | 'exports'>('bi');
  const [exportingType, setExportingType] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState({
    start_date: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0],
  });
  const [selectedBranch, setSelectedBranch] = useState<string>('');

  const handleExport = async (type: 'trips' | 'fuel' | 'profitability' | 'drivers', label: string) => {
    if (exportingType) return;
    try {
      setExportingType(type);
      if (type === 'trips') await biReportsApi.exportTripsCSV();
      else if (type === 'fuel') await biReportsApi.exportFuelCSV();
      else if (type === 'profitability') await biReportsApi.exportProfitabilityCSV();
      else if (type === 'drivers') await biReportsApi.exportDriversCSV();
      toastSuccess('Export Complete', `${label} successfully generated and downloaded.`);
    } catch (err: any) {
      toastError('Export Failed', err.response?.data?.detail || `Failed to export ${label}. Please verify permissions.`);
    } finally {
      setExportingType(null);
    }
  };

  const { data: biData } = useQuery({
    queryKey: ['businessIntelligence', dateRange, selectedBranch],
    queryFn: () => biReportsApi.getBusinessIntelligence({
      start_date: dateRange.start_date,
      end_date: dateRange.end_date,
      branch: selectedBranch || undefined,
    }),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchesApi.getBranches(),
  });

  const kpis = biData?.kpis || {};
  const monthlyTrends = biData?.monthly_trends || [];
  const vehiclePerformance = biData?.vehicle_performance || [];
  const driverScorecards = biData?.driver_scorecards || [];
  const corridorProfitability = biData?.corridor_profitability || [];
  const customerAnalytics = biData?.customer_analytics || [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-500/10 text-teal-700 border border-teal-500/20">
              {t('reports:reports_title')}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">{t('reports:reports_title')}</h1>
          <p className="text-sm text-slate-500">{t('reports:reports_subtitle')}</p>
        </div>

        {/* Global Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-white px-3 py-1.5 border border-slate-200 rounded-xl text-xs space-x-2 shadow-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange({ ...dateRange, start_date: e.target.value })}
              className="text-xs font-medium text-slate-700 focus:outline-none"
            />
            <span className="text-slate-300">to</span>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange({ ...dateRange, end_date: e.target.value })}
              className="text-xs font-medium text-slate-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center bg-white px-3 py-1.5 border border-slate-200 rounded-xl text-xs space-x-2 shadow-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="text-xs font-medium text-slate-700 focus:outline-none bg-transparent"
            >
              <option value="">All Branches / Hubs</option>
              {branches.map((b: Branch) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center space-x-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('bi')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'bi'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Executive Financials & Trends
        </button>
        <button
          onClick={() => setActiveTab('vehicles')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'vehicles'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Vehicle Fuel & Efficiency ({vehiclePerformance.length})
        </button>
        <button
          onClick={() => setActiveTab('drivers')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'drivers'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Driver Scorecards ({driverScorecards.length})
        </button>
        <button
          onClick={() => setActiveTab('exports')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'exports'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Data Exports (CSV)
        </button>
      </div>

      {/* Top Level Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Gross Revenue</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {formatCurrency(kpis.gross_revenue || 0, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-slate-500 mt-1">Total customer freight billing</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Operating Expenses</span>
            <div className="p-2 bg-red-50 text-red-600 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {formatCurrency(kpis.total_expenses || 0, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Fuel: {formatCurrency(kpis.fuel_spend || 0, { maximumFractionDigits: 0 })}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Net Operating Profit</span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-2xl font-extrabold mt-2 ${(kpis.net_profit || 0) >= 0 ? 'text-teal-700' : 'text-red-600'}`}>
            {formatCurrency(kpis.net_profit || 0, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs font-semibold text-emerald-600 mt-1">
            {kpis.profit_margin_percent ? `${kpis.profit_margin_percent.toFixed(1)}% Operating Margin` : '0.0% Margin'}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Unit Cost / KM</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Navigation className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {formatCurrency(kpis.avg_cost_per_km || 0)} <span className="text-sm font-normal text-slate-500">/ km</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Revenue: {formatCurrency(kpis.avg_revenue_per_km || 0)}/km across {formatNumber(kpis.total_distance_km || 0)} km
          </div>
        </div>
      </div>

      {/* TAB 1: EXECUTIVE FINANCIALS & TRENDS */}
      {activeTab === 'bi' && (
        <div className="space-y-6">
          {/* Monthly Revenue vs Expense Trend Chart */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Monthly Revenue vs. Expense Trends</h2>
                <p className="text-xs text-slate-500">Aggregated freight billing, fuel costs, maintenance, and net operating profit</p>
              </div>
            </div>

            <div className="h-72 w-full">
              {monthlyTrends.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No monthly ledger history available for the selected date range.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: any) => [`₹${parseFloat(val).toLocaleString('en-IN')}`, '']}
                      contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                    />
                    <Legend verticalAlign="top" iconType="circle" />
                    <Bar dataKey="revenue" name="Revenue" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="fuel_spend" name="Fuel Spend" fill="#f97316" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="maintenance_spend" name="Maintenance" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="total_expenses" name="Total Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Corridor Profitability & Customer Volume SLA */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Corridor Profitability */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-slate-900 text-sm">Corridor Profitability Analysis</h3>
                <span className="text-xs text-slate-500">Route margins</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Route Corridor</th>
                      <th className="py-2.5 px-3 text-center">Trips</th>
                      <th className="py-2.5 px-3 text-right">Revenue</th>
                      <th className="py-2.5 px-3 text-right">Fuel Spend</th>
                      <th className="py-2.5 px-3 text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {corridorProfitability.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No completed corridor trips found.
                        </td>
                      </tr>
                    ) : (
                      corridorProfitability.slice(0, 6).map((c: any, idx: number) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{c.corridor}</td>
                          <td className="py-2.5 px-3 text-center font-medium">{c.trips_count}</td>
                          <td className="py-2.5 px-3 text-right font-medium">₹{c.total_revenue?.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right text-slate-600">₹{c.fuel_spend?.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-teal-700">
                            {c.gross_margin_percent ? `${c.gross_margin_percent.toFixed(1)}%` : '0%'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Customer Volume & SLA */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-slate-900 text-sm">Customer Volume & SLA Compliance</h3>
                <span className="text-xs text-slate-500">On-time performance</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3 text-center">Shipments</th>
                      <th className="py-2.5 px-3 text-center">SLA Compliance</th>
                      <th className="py-2.5 px-3 text-right">Billed Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customerAnalytics.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          No customer shipment data in selected period.
                        </td>
                      </tr>
                    ) : (
                      customerAnalytics.slice(0, 6).map((cust: any) => (
                        <tr key={cust.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{cust.name}</td>
                          <td className="py-2.5 px-3 text-center font-medium">{cust.total_shipments}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold ${
                                cust.sla_compliance_rate >= 90
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {cust.sla_compliance_rate ? `${cust.sla_compliance_rate.toFixed(1)}%` : '100%'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                            ₹{cust.total_billed?.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VEHICLE FUEL & EFFICIENCY */}
      {activeTab === 'vehicles' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Vehicle Efficiency & Fuel Economy Matrix</h2>
              <p className="text-xs text-slate-500">Track distance, revenue, fuel spend, km/L economy, and workshop downtime per truck</p>
            </div>
            <button
              onClick={() => handleExport('fuel', 'Fuel & Mileage CSV')}
              disabled={exportingType !== null}
              className="inline-flex items-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className={`w-3.5 h-3.5 mr-1 ${exportingType === 'fuel' ? 'animate-bounce' : ''}`} />
              {exportingType === 'fuel' ? 'Exporting...' : 'Download Fuel CSV'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold uppercase">
                <tr>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4 text-center">Trips</th>
                  <th className="py-3 px-4 text-right">Total KM</th>
                  <th className="py-3 px-4 text-right">Revenue</th>
                  <th className="py-3 px-4 text-right">Fuel Spend</th>
                  <th className="py-3 px-4 text-center">Avg km / L</th>
                  <th className="py-3 px-4 text-center">Downtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehiclePerformance.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No vehicle telemetry records available.
                    </td>
                  </tr>
                ) : (
                  vehiclePerformance.map((v: any) => (
                    <tr key={v.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{v.registration_number}</div>
                        <div className="text-[11px] text-slate-400">{v.make_model} • {v.vehicle_type}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">{v.branch_name}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-800">{v.trips_count}</td>
                      <td className="py-3 px-4 text-right font-medium">{v.total_distance_km?.toLocaleString()} km</td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700">₹{v.revenue_generated?.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-right font-medium text-slate-900">₹{v.fuel_spend?.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-extrabold text-slate-900">
                          {v.avg_km_per_litre ? `${v.avg_km_per_litre.toFixed(2)} km/L` : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center text-slate-500">
                        {v.downtime_hours ? `${v.downtime_hours} hrs` : '0 hrs'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DRIVER SCORECARDS */}
      {activeTab === 'drivers' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Driver Safety & Performance Scorecards</h2>
              <p className="text-xs text-slate-500">Evaluation based on completed dispatches, safety ratings, and on-time arrival rate</p>
            </div>
            <button
              onClick={() => handleExport('drivers', 'Driver Scorecards CSV')}
              disabled={exportingType !== null}
              className="inline-flex items-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className={`w-3.5 h-3.5 mr-1 ${exportingType === 'drivers' ? 'animate-bounce' : ''}`} />
              {exportingType === 'drivers' ? 'Exporting...' : 'Download Driver CSV'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold uppercase">
                <tr>
                  <th className="py-3 px-4">Driver Name</th>
                  <th className="py-3 px-4">License / Phone</th>
                  <th className="py-3 px-4 text-center">Completed Trips</th>
                  <th className="py-3 px-4 text-right">Distance Driven</th>
                  <th className="py-3 px-4 text-center">Safety Rating</th>
                  <th className="py-3 px-4 text-center">On-Time Rate</th>
                  <th className="py-3 px-4 text-center">Incidents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {driverScorecards.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No driver scorecards logged yet.
                    </td>
                  </tr>
                ) : (
                  driverScorecards.map((d: any) => (
                    <tr key={d.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4 font-bold text-slate-900">{d.name}</td>
                      <td className="py-3 px-4 text-slate-500">{d.license_number} • {d.phone}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-800">{d.trips_completed}</td>
                      <td className="py-3 px-4 text-right font-medium">{d.total_km?.toLocaleString()} km</td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          ★ {d.safety_rating?.toFixed(1) || '5.0'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-extrabold text-emerald-700">
                          {d.on_time_delivery_percent ? `${d.on_time_delivery_percent.toFixed(1)}%` : '100%'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {d.incident_count > 0 ? (
                          <span className="text-red-600 font-bold">{d.incident_count}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DIRECT DATA EXPORTS */}
      {activeTab === 'exports' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Direct Enterprise Data Exports Center</h2>
            <p className="text-xs text-slate-500">
              Download raw database tables in standard CSV format for integration with ERPs (SAP, Tally, Oracle) and external auditors.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            {/* 1. Trips CSV */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-teal-700 font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Trip Dispatch Ledgers</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Corridor routes, vehicles, drivers, odometer readings, freight revenues, and timestamps.
                </p>
              </div>
              <button
                onClick={() => handleExport('trips', 'Trip Dispatch CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'trips' ? 'animate-bounce' : ''}`} />
                {exportingType === 'trips' ? 'Exporting...' : 'Export Trips CSV'}
              </button>
            </div>

            {/* 2. Fuel CSV */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-amber-700 font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Fuel & Mileage Records</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Refuelling logs, liters, price per liter, fuel station, km/L economy, and anomaly flags.
                </p>
              </div>
              <button
                onClick={() => handleExport('fuel', 'Fuel & Mileage CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'fuel' ? 'animate-bounce' : ''}`} />
                {exportingType === 'fuel' ? 'Exporting...' : 'Export Fuel CSV'}
              </button>
            </div>

            {/* 3. Profitability CSV */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-blue-700 font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Corridor Profitability</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Route corridor margins, gross revenues, fuel costs, toll charges, and gross margin percentages.
                </p>
              </div>
              <button
                onClick={() => handleExport('profitability', 'Corridor Profitability CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'profitability' ? 'animate-bounce' : ''}`} />
                {exportingType === 'profitability' ? 'Exporting...' : 'Export Profitability CSV'}
              </button>
            </div>

            {/* 4. Driver Scorecards CSV */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-indigo-700 font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Driver Scorecards</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Driver trip completion metrics, safety ratings, on-time delivery percentages, and total distance.
                </p>
              </div>
              <button
                onClick={() => handleExport('drivers', 'Driver Scorecards CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'drivers' ? 'animate-bounce' : ''}`} />
                {exportingType === 'drivers' ? 'Exporting...' : 'Export Drivers CSV'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
