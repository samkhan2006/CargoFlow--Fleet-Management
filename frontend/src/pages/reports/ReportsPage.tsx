import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { biReportsApi, branchesApi } from '../../api/services';
import type { Branch } from '../../types';
import { useToast } from '../../components/common/Toast';
import { PageHeader } from '../../components/common/PageHeader';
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
import { useTheme } from '../../context/ThemeContext';

export const ReportsPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'common']);
  const { error: toastError, success: toastSuccess } = useToast();
  const { isDark } = useTheme();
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

  const gridColor = isDark ? '#292438' : '#E8E4F2';
  const axisColor = isDark ? '#9691A8' : '#73718A';
  const tooltipBg = isDark ? '#15121F' : '#FFFFFF';
  const tooltipBorder = isDark ? '#292438' : '#E8E4F2';
  const tooltipTextColor = isDark ? '#F4F1FA' : '#171326';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        tag="BUSINESS INTELLIGENCE & ANALYTICS"
        title={t('reports:reports_title')}
        description={t('reports:reports_subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center bg-surface px-3 py-1.5 border border-border-theme rounded-xl text-xs space-x-2 shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-secondary-text" />
              <input
                type="date"
                value={dateRange.start_date}
                onChange={(e) => setDateRange({ ...dateRange, start_date: e.target.value })}
                className="text-xs font-medium text-primary-text bg-transparent focus:outline-none"
              />
              <span className="text-secondary-text/60">to</span>
              <input
                type="date"
                value={dateRange.end_date}
                onChange={(e) => setDateRange({ ...dateRange, end_date: e.target.value })}
                className="text-xs font-medium text-primary-text bg-transparent focus:outline-none"
              />
            </div>

            <div className="flex items-center bg-surface px-3 py-1.5 border border-border-theme rounded-xl text-xs space-x-2 shadow-xs">
              <Building2 className="w-3.5 h-3.5 text-secondary-text" />
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="text-xs font-medium text-primary-text focus:outline-none bg-surface"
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
        }
      />

      {/* Tabs Navigation */}
      <div className="flex items-center space-x-2 border-b border-border-theme">
        <button
          onClick={() => setActiveTab('bi')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'bi'
              ? 'border-accent-primary text-accent-primary'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          Executive Financials & Trends
        </button>
        <button
          onClick={() => setActiveTab('vehicles')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'vehicles'
              ? 'border-accent-primary text-accent-primary'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          Vehicle Fuel & Efficiency ({vehiclePerformance.length})
        </button>
        <button
          onClick={() => setActiveTab('drivers')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'drivers'
              ? 'border-accent-primary text-accent-primary'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          Driver Scorecards ({driverScorecards.length})
        </button>
        <button
          onClick={() => setActiveTab('exports')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'exports'
              ? 'border-accent-primary text-accent-primary'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          Data Exports (CSV)
        </button>
      </div>

      {/* Top Level Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Gross Revenue</span>
            <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">
            {formatCurrency(kpis.gross_revenue || 0, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-secondary-text mt-1">Total customer freight billing</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Operating Expenses</span>
            <div className="p-2 bg-rose-500/10 text-rose-500 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">
            {formatCurrency(kpis.total_expenses || 0, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-secondary-text mt-1">
            Fuel: {formatCurrency(kpis.fuel_spend || 0, { maximumFractionDigits: 0 })}
          </div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Net Operating Profit</span>
            <div className="p-2 bg-accent-primary/10 text-accent-primary rounded-xl">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-2xl font-extrabold mt-2 ${(kpis.net_profit || 0) >= 0 ? 'text-accent-primary' : 'text-rose-500'}`}>
            {formatCurrency(kpis.net_profit || 0, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs font-semibold text-emerald-500 mt-1">
            {kpis.profit_margin_percent ? `${kpis.profit_margin_percent.toFixed(1)}% Operating Margin` : '0.0% Margin'}
          </div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-secondary-text uppercase">Unit Cost / KM</span>
            <div className="p-2 bg-accent-primary/10 text-accent-primary rounded-xl">
              <Navigation className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-primary-text mt-2">
            {formatCurrency(kpis.avg_cost_per_km || 0)} <span className="text-sm font-normal text-secondary-text">/ km</span>
          </div>
          <div className="text-xs text-secondary-text mt-1">
            Revenue: {formatCurrency(kpis.avg_revenue_per_km || 0)}/km across {formatNumber(kpis.total_distance_km || 0)} km
          </div>
        </div>
      </div>

      {/* TAB 1: EXECUTIVE FINANCIALS & TRENDS */}
      {activeTab === 'bi' && (
        <div className="space-y-6">
          {/* Monthly Revenue vs Expense Trend Chart */}
          <div className="bg-surface p-6 rounded-2xl border border-border-theme shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-primary-text">Monthly Revenue vs. Expense Trends</h2>
                <p className="text-xs text-secondary-text">Aggregated freight billing, fuel costs, maintenance, and net operating profit</p>
              </div>
            </div>

            <div className="h-72 w-full">
              {monthlyTrends.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-secondary-text">
                  No monthly ledger history available for the selected date range.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisColor }} />
                    <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                    <Tooltip
                      formatter={(val: any) => [`₹${parseFloat(val).toLocaleString('en-IN')}`, '']}
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderRadius: 12,
                        border: `1px solid ${tooltipBorder}`,
                        fontSize: 11,
                        color: tooltipTextColor,
                      }}
                      itemStyle={{ color: tooltipTextColor }}
                    />
                    <Legend verticalAlign="top" iconType="circle" />
                    <Bar dataKey="revenue" name="Revenue" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="fuel_spend" name="Fuel Spend" fill="#f97316" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="maintenance_spend" name="Maintenance" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="total_expenses" name="Total Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Corridor Profitability & Customer Volume SLA */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Corridor Profitability */}
            <div className="bg-surface rounded-2xl border border-border-theme shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-primary-text text-sm">Corridor Profitability Analysis</h3>
                <span className="text-xs text-secondary-text">Route margins</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-subtle text-secondary-text font-semibold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Route Corridor</th>
                      <th className="py-2.5 px-3 text-center">Trips</th>
                      <th className="py-2.5 px-3 text-right">Revenue</th>
                      <th className="py-2.5 px-3 text-right">Fuel Spend</th>
                      <th className="py-2.5 px-3 text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-theme text-secondary-text">
                    {corridorProfitability.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-secondary-text">
                          No completed corridor trips found.
                        </td>
                      </tr>
                    ) : (
                      corridorProfitability.slice(0, 6).map((c: any, idx: number) => (
                        <tr key={idx} className="hover:bg-subtle transition">
                          <td className="py-2.5 px-3 font-semibold text-primary-text">{c.corridor}</td>
                          <td className="py-2.5 px-3 text-center font-medium">{c.trips_count}</td>
                          <td className="py-2.5 px-3 text-right font-medium">₹{c.total_revenue?.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right text-secondary-text">₹{c.fuel_spend?.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-accent-primary">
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
            <div className="bg-surface rounded-2xl border border-border-theme shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-primary-text text-sm">Customer Volume & SLA Compliance</h3>
                <span className="text-xs text-secondary-text">On-time performance</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-subtle text-secondary-text font-semibold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3 text-center">Shipments</th>
                      <th className="py-2.5 px-3 text-center">SLA Compliance</th>
                      <th className="py-2.5 px-3 text-right">Billed Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-theme text-secondary-text">
                    {customerAnalytics.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-secondary-text">
                          No customer shipment data in selected period.
                        </td>
                      </tr>
                    ) : (
                      customerAnalytics.slice(0, 6).map((cust: any) => (
                        <tr key={cust.id} className="hover:bg-subtle transition">
                          <td className="py-2.5 px-3 font-semibold text-primary-text">{cust.name}</td>
                          <td className="py-2.5 px-3 text-center font-medium">{cust.total_shipments}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold ${
                                cust.sla_compliance_rate >= 90
                                  ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                              }`}
                            >
                              {cust.sla_compliance_rate ? `${cust.sla_compliance_rate.toFixed(1)}%` : '100%'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-primary-text">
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
        <div className="bg-surface rounded-2xl border border-border-theme shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border-theme flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-primary-text">Vehicle Efficiency & Fuel Economy Matrix</h2>
              <p className="text-xs text-secondary-text">Track distance, revenue, fuel spend, km/L economy, and workshop downtime per truck</p>
            </div>
            <button
              onClick={() => handleExport('fuel', 'Fuel & Mileage CSV')}
              disabled={exportingType !== null}
              className="inline-flex items-center px-3 py-1.5 bg-subtle hover:bg-surface border border-border-theme text-primary-text text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className={`w-3.5 h-3.5 mr-1 ${exportingType === 'fuel' ? 'animate-bounce' : ''}`} />
              {exportingType === 'fuel' ? 'Exporting...' : 'Download Fuel CSV'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle text-secondary-text font-semibold uppercase">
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
              <tbody className="divide-y divide-border-theme text-secondary-text">
                {vehiclePerformance.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-secondary-text">
                      No vehicle telemetry records available.
                    </td>
                  </tr>
                ) : (
                  vehiclePerformance.map((v: any) => (
                    <tr key={v.id} className="hover:bg-subtle transition">
                      <td className="py-3 px-4">
                        <div className="font-bold text-primary-text">{v.registration_number}</div>
                        <div className="text-[11px] text-secondary-text">{v.make_model} • {v.vehicle_type}</div>
                      </td>
                      <td className="py-3 px-4 text-secondary-text font-medium">{v.branch_name}</td>
                      <td className="py-3 px-4 text-center font-bold text-primary-text">{v.trips_count}</td>
                      <td className="py-3 px-4 text-right font-medium">{v.total_distance_km?.toLocaleString()} km</td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-500">₹{v.revenue_generated?.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-right font-medium text-primary-text">₹{v.fuel_spend?.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-extrabold text-primary-text">
                          {v.avg_km_per_litre ? `${v.avg_km_per_litre.toFixed(2)} km/L` : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center text-secondary-text">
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
        <div className="bg-surface rounded-2xl border border-border-theme shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border-theme flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-primary-text">Driver Safety & Performance Scorecards</h2>
              <p className="text-xs text-secondary-text">Evaluation based on completed dispatches, safety ratings, and on-time arrival rate</p>
            </div>
            <button
              onClick={() => handleExport('drivers', 'Driver Scorecards CSV')}
              disabled={exportingType !== null}
              className="inline-flex items-center px-3 py-1.5 bg-subtle hover:bg-surface border border-border-theme text-primary-text text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className={`w-3.5 h-3.5 mr-1 ${exportingType === 'drivers' ? 'animate-bounce' : ''}`} />
              {exportingType === 'drivers' ? 'Exporting...' : 'Download Driver CSV'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle text-secondary-text font-semibold uppercase">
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
              <tbody className="divide-y divide-border-theme text-secondary-text">
                {driverScorecards.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-secondary-text">
                      No driver scorecards logged yet.
                    </td>
                  </tr>
                ) : (
                  driverScorecards.map((d: any) => (
                    <tr key={d.id} className="hover:bg-subtle transition">
                      <td className="py-3 px-4 font-bold text-primary-text">{d.name}</td>
                      <td className="py-3 px-4 text-secondary-text">{d.license_number} • {d.phone}</td>
                      <td className="py-3 px-4 text-center font-bold text-primary-text">{d.trips_completed}</td>
                      <td className="py-3 px-4 text-right font-medium">{d.total_km?.toLocaleString()} km</td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                          ★ {d.safety_rating?.toFixed(1) || '5.0'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-extrabold text-emerald-500">
                          {d.on_time_delivery_percent ? `${d.on_time_delivery_percent.toFixed(1)}%` : '100%'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {d.incident_count > 0 ? (
                          <span className="text-rose-500 font-bold">{d.incident_count}</span>
                        ) : (
                          <span className="text-secondary-text/80">0</span>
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
        <div className="bg-surface rounded-3xl p-6 border border-border-theme shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-primary-text">Direct Enterprise Data Exports Center</h2>
            <p className="text-xs text-secondary-text">
              Download raw database tables in standard CSV format for integration with ERPs (SAP, Tally, Oracle) and external auditors.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            {/* 1. Trips CSV */}
            <div className="p-4 rounded-2xl bg-subtle border border-border-theme flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-accent-primary font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Trip Dispatch Ledgers</span>
                </div>
                <p className="text-[11px] text-secondary-text mt-1 leading-snug">
                  Corridor routes, vehicles, drivers, odometer readings, freight revenues, and timestamps.
                </p>
              </div>
              <button
                onClick={() => handleExport('trips', 'Trip Dispatch CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'trips' ? 'animate-bounce' : ''}`} />
                {exportingType === 'trips' ? 'Exporting...' : 'Export Trips CSV'}
              </button>
            </div>

            {/* 2. Fuel CSV */}
            <div className="p-4 rounded-2xl bg-subtle border border-border-theme flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-amber-500 font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Fuel & Mileage Records</span>
                </div>
                <p className="text-[11px] text-secondary-text mt-1 leading-snug">
                  Refuelling logs, liters, price per liter, fuel station, km/L economy, and anomaly flags.
                </p>
              </div>
              <button
                onClick={() => handleExport('fuel', 'Fuel & Mileage CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'fuel' ? 'animate-bounce' : ''}`} />
                {exportingType === 'fuel' ? 'Exporting...' : 'Export Fuel CSV'}
              </button>
            </div>

            {/* 3. Profitability CSV */}
            <div className="p-4 rounded-2xl bg-subtle border border-border-theme flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-accent-primary font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Corridor Profitability</span>
                </div>
                <p className="text-[11px] text-secondary-text mt-1 leading-snug">
                  Route corridor margins, gross revenues, fuel costs, toll charges, and gross margin percentages.
                </p>
              </div>
              <button
                onClick={() => handleExport('profitability', 'Corridor Profitability CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className={`h-3.5 w-3.5 mr-1.5 ${exportingType === 'profitability' ? 'animate-bounce' : ''}`} />
                {exportingType === 'profitability' ? 'Exporting...' : 'Export Profitability CSV'}
              </button>
            </div>

            {/* 4. Driver Scorecards CSV */}
            <div className="p-4 rounded-2xl bg-subtle border border-border-theme flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center space-x-2 text-indigo-500 font-bold text-xs">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Driver Scorecards</span>
                </div>
                <p className="text-[11px] text-secondary-text mt-1 leading-snug">
                  Driver trip completion metrics, safety ratings, on-time delivery percentages, and total distance.
                </p>
              </div>
              <button
                onClick={() => handleExport('drivers', 'Driver Scorecards CSV')}
                disabled={exportingType !== null}
                className="inline-flex items-center justify-center px-4 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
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
