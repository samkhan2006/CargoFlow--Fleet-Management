import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi, biReportsApi } from '../../api/services';
import {
  Truck, Navigation, AlertTriangle, DollarSign,
  ShieldAlert, ArrowUpRight, Plus, Activity
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber } from '../../i18n';
import { StatCard } from '../../components/common/StatCard';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/Badge';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

export const CompanyDashboard: React.FC = () => {
  const { t } = useTranslation(['dashboard', 'common', 'trips', 'reports']);
  const { role, subscription } = useAuth();
  const { isDark } = useTheme();
  const hasLiveTracking = role === 'superadmin' || !!subscription?.has_live_tracking;
  const hasAdvancedAnalytics = role === 'superadmin' || !!subscription?.has_advanced_analytics;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: reportsApi.getDashboardSummary,
    refetchInterval: 15000,
  });

  const { data: biData } = useQuery({
    queryKey: ['companyBiOverview'],
    queryFn: () => biReportsApi.getBusinessIntelligence(),
    enabled: hasAdvancedAnalytics,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent-primary" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-surface rounded-3xl border border-border-theme shadow-xs space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="max-w-md">
          <h2 className="text-base font-bold text-primary-text">Operations Telemetry Unavailable</h2>
          <p className="text-xs text-secondary-text mt-1">
            Unable to connect to the fleet telemetry endpoint. Please check your network connection or verify that your company tenant is active.
          </p>
        </div>
        <Button onClick={() => refetch()} variant="primary" size="sm">
          {t('common:retry', 'Retry Connection')}
        </Button>
      </div>
    );
  }

  const fleet = data.fleet || { total_vehicles: 0, available: 0, on_trip: 0, in_maintenance: 0, utilization_rate: 0 };
  const drivers = data.drivers || { total_drivers: 0, available: 0, on_trip: 0 };
  const trips = data.trips || { active: 0, scheduled: 0, completed: 0, delayed: 0, total_distance_km: 0 };
  const financials = data.financials || { total_revenue: 0, total_expenses: 0, net_profit: 0, cost_per_km: 0 };
  const alerts = data.alerts || { expiring_documents: 0, active_maintenance: 0 };
  const recent_trips = Array.isArray(data.recent_trips) ? data.recent_trips : [];

  const revenueData = (biData?.monthly_trend && biData.monthly_trend.length > 0)
    ? biData.monthly_trend
    : (financials.total_revenue > 0 || financials.total_expenses > 0)
      ? [{ month: 'Current Period', revenue: financials.total_revenue, expenses: financials.total_expenses }]
      : [];

  const gridColor = isDark ? '#292438' : '#E8E4F2';
  const axisColor = isDark ? '#9691A8' : '#73718A';
  const tooltipBg = isDark ? '#15121F' : '#FFFFFF';
  const tooltipBorder = isDark ? '#292438' : '#E8E4F2';
  const tooltipTextColor = isDark ? '#F4F1FA' : '#171326';
  const accentColor = isDark ? '#A78BFA' : '#6045E8';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Forma Page Header */}
      <PageHeader
        tag="OPERATIONS COCKPIT"
        title={t('dashboard:operations_overview', 'Operations Overview')}
        description="Real-time commercial vehicle telemetry, driver deployment, trip state, and statutory compliance status."
        badge={
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Telemetry Operational</span>
          </span>
        }
        actions={
          <>
            {hasLiveTracking ? (
              <Link to="/map">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Navigation className="w-4 h-4 text-accent-primary" />}
                >
                  {t('navigation:live_fleet_map', 'Live Fleet Map')}
                </Button>
              </Link>
            ) : (
              <Link to="/vehicles">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Truck className="w-4 h-4 text-secondary-text" />}
                >
                  {t('navigation:vehicles', 'Fleet List')}
                </Button>
              </Link>
            )}
            <Link to="/trips">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-4 h-4" />}
              >
                {t('dashboard:schedule_trip', 'Schedule Trip')}
              </Button>
            </Link>
          </>
        }
      />

      {/* 4 High-Impact Forma StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Total Vehicles */}
        <StatCard
          title={t('dashboard:total_vehicles', 'Total Vehicles')}
          value={formatNumber(fleet.total_vehicles)}
          icon={<Truck className="w-4 h-4" />}
          iconColor="blue"
          subtitle={`${formatNumber(fleet.available)} ready • ${formatNumber(fleet.on_trip)} in transit`}
          trend={{
            value: `${Math.round(fleet.utilization_rate)}%`,
            isPositive: fleet.utilization_rate >= 70,
            label: 'utilization',
          }}
          actionText="Fleet"
          onAction={() => window.location.assign('/vehicles')}
        />

        {/* Active Trips */}
        <StatCard
          title={t('dashboard:active_trips', 'Active Trips')}
          value={formatNumber(trips.active)}
          icon={<Navigation className="w-4 h-4" />}
          iconColor="indigo"
          subtitle={`${formatNumber(trips.scheduled)} scheduled • ${formatNumber(trips.completed)} delivered`}
          trend={
            trips.delayed > 0
              ? {
                  value: `${trips.delayed}`,
                  isPositive: false,
                  label: 'delays reported',
                }
              : {
                  value: '0',
                  isPositive: true,
                  label: 'zero delays',
                }
          }
          actionText="Dispatch"
          onAction={() => window.location.assign('/trips')}
        />

        {/* Financial Profit / Margin */}
        <StatCard
          title={t('reports:metrics.net_margin', 'Net Operating Margin')}
          value={formatCurrency(financials.net_profit)}
          icon={<DollarSign className="w-4 h-4" />}
          iconColor="emerald"
          subtitle={`Rev: ${formatCurrency(financials.total_revenue)} • Cost: ${formatCurrency(financials.total_expenses)}`}
          trend={{
            value: `${formatCurrency(financials.cost_per_km)}/km`,
            isPositive: true,
            label: 'cost/km',
          }}
          actionText="Ledger"
          onAction={() => window.location.assign('/expenses')}
        />

        {/* Statutory Compliance Alerts */}
        <StatCard
          title={t('dashboard:expiring_documents', 'Expiring Documents')}
          value={formatNumber(alerts.expiring_documents)}
          icon={<ShieldAlert className="w-4 h-4" />}
          iconColor={alerts.expiring_documents > 0 ? 'amber' : 'emerald'}
          subtitle={
            alerts.expiring_documents > 0
              ? `${alerts.expiring_documents} documents expiring within 30d`
              : 'All vehicle and driver docs valid'
          }
          trend={{
            value: alerts.active_maintenance > 0 ? `${alerts.active_maintenance} maintenance` : 'Zero overdue',
            isPositive: alerts.expiring_documents === 0,
            label: 'status',
          }}
          actionText="Compliance"
          onAction={() => window.location.assign('/compliance')}
        />
      </div>

      {/* Charts & Fleet Telemetry Status Section (65% / 35% Two-Column Composition) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Revenue vs Operating Expenses Chart (65% - 8 cols) */}
        <div className="lg:col-span-8 bg-surface p-6 sm:p-8 rounded-2xl border border-border-theme shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-primary-text tracking-tight">
                  Freight Revenue & Operating Ledger
                </h2>
                <p className="text-xs text-secondary-text font-normal mt-0.5">
                  Monthly financial profitability performance (in ₹ INR)
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-secondary-text">
                  <span className="w-2.5 h-2.5 rounded-full bg-accent-primary" />
                  <span className="text-primary-text">Gross Revenue</span>
                </span>
                <span className="flex items-center gap-1.5 text-secondary-text">
                  <span className="w-2.5 h-2.5 rounded-full bg-secondary-text/50" />
                  <span>Operating Expenses</span>
                </span>
              </div>
            </div>

            <div className="h-72 w-full">
              {revenueData.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-secondary-text text-xs">
                  <DollarSign className="w-8 h-8 text-secondary-text/40 mb-2" />
                  <p className="font-semibold text-primary-text">No revenue or expense ledger data recorded yet.</p>
                  <p className="text-secondary-text mt-0.5">Completed corridor trips and approved expenses will populate this trend.</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={accentColor} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={accentColor} stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorExp" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={axisColor} stopOpacity={0.2} />
                        <stop offset="95%" stopColor={axisColor} stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: axisColor }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(val) => `₹${val / 1000}k`}
                    />
                    <Tooltip
                      formatter={(value: any) => [formatCurrency(value), '']}
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderRadius: '12px',
                        border: `1px solid ${tooltipBorder}`,
                        color: tooltipTextColor,
                        fontSize: '12px',
                        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                      }}
                      itemStyle={{ color: tooltipTextColor }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke={accentColor} strokeWidth={2.5} fillOpacity={1} fill="url(#colorRev)" name="Gross Revenue" />
                    <Area type="monotone" dataKey="expenses" stroke={axisColor} strokeWidth={2} fillOpacity={1} fill="url(#colorExp)" name="Operating Expenses" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Fleet Deployment Breakdown (35% - 4 cols) */}
        <div className="lg:col-span-4 bg-surface p-6 sm:p-8 rounded-2xl border border-border-theme shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-base sm:text-lg font-bold text-primary-text tracking-tight">
                Fleet Deployment
              </h2>
              <Activity className="w-4 h-4 text-accent-primary" />
            </div>
            <p className="text-xs text-secondary-text mb-6 font-normal">Real-time driver & vehicle deployment</p>

            <div className="space-y-5">
              {/* Vehicle Utilization */}
              <div>
                <div className="flex justify-between text-xs font-bold text-primary-text mb-1.5">
                  <span>Vehicles on Trip</span>
                  <span className="text-accent-primary">{fleet.on_trip} / {fleet.total_vehicles}</span>
                </div>
                <div className="w-full bg-subtle h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-accent-primary h-2.5 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(fleet.utilization_rate, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-secondary-text mt-1.5 font-medium">
                  <span>Available: {fleet.available}</span>
                  <span>{Math.round(fleet.utilization_rate)}% utilized</span>
                </div>
              </div>

              {/* Driver Utilization */}
              <div>
                <div className="flex justify-between text-xs font-bold text-primary-text mb-1.5">
                  <span>Drivers in Transit</span>
                  <span className="text-indigo-500">{drivers.on_trip} / {drivers.total_drivers}</span>
                </div>
                <div className="w-full bg-subtle h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-500 h-2.5 rounded-full transition-all duration-500"
                    style={{
                      width: `${drivers.total_drivers > 0 ? (drivers.on_trip / drivers.total_drivers) * 100 : 0}%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-secondary-text mt-1.5 font-medium">
                  <span>Available: {drivers.available}</span>
                  <span>{drivers.total_drivers > 0 ? Math.round((drivers.on_trip / drivers.total_drivers) * 100) : 0}% on duty</span>
                </div>
              </div>

              {/* Maintenance Ratio */}
              <div>
                <div className="flex justify-between text-xs font-bold text-primary-text mb-1.5">
                  <span>Vehicles in Maintenance</span>
                  <span className={fleet.in_maintenance > 0 ? 'text-amber-500' : 'text-secondary-text'}>
                    {fleet.in_maintenance}
                  </span>
                </div>
                <div className="w-full bg-subtle h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-500 h-2.5 rounded-full transition-all duration-500"
                    style={{
                      width: `${fleet.total_vehicles > 0 ? (fleet.in_maintenance / fleet.total_vehicles) * 100 : 0}%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-secondary-text mt-1.5 font-medium">
                  <span>Workshop Work Orders</span>
                  <span>{alerts.active_maintenance} pending</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-border-theme mt-6">
            <Link to="/map">
              <Button variant="outline" className="w-full text-xs font-bold" rightIcon={<ArrowUpRight className="w-4 h-4 text-secondary-text" />}>
                Inspect Live Vehicles On Map
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Trips Table (Forma Clean Data Table) */}
      <div className="bg-surface rounded-2xl border border-border-theme shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-border-theme flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-primary-text tracking-tight">
              {t('dashboard:recent_activity', 'Recent Corridor Operations')}
            </h2>
            <p className="text-xs text-secondary-text mt-0.5">
              Live operational dispatches and delivery completion logs
            </p>
          </div>
          <Link to="/trips" className="text-xs font-bold text-accent-primary hover:underline shrink-0">
            {t('common:view', 'View All')} Dispatches ➔
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border-theme bg-subtle text-[11px] font-bold text-secondary-text uppercase tracking-wider">
                <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">{t('trips:trip_reference', 'Trip Ref')}</th>
                <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">{t('trips:route_corridor', 'Corridor Route')}</th>
                <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">{t('trips:assigned_asset', 'Vehicle')}</th>
                <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">{t('trips:assigned_driver', 'Driver')}</th>
                <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">{t('common:status', 'Status')}</th>
                <th className="px-5 sm:px-6 py-3.5 text-right whitespace-nowrap">{t('reports:metrics.total_revenue', 'Revenue')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-theme text-secondary-text">
              {recent_trips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-secondary-text">
                    {t('dashboard:no_recent_trips', 'No recent trip operations recorded yet.')}
                  </td>
                </tr>
              ) : (
                recent_trips.map((tItem: any) => (
                  <tr key={tItem.id} className="hover:bg-subtle transition-colors">
                    <td className="px-5 sm:px-6 py-4 font-bold text-primary-text whitespace-nowrap">
                      {tItem.trip_number}
                    </td>
                    <td className="px-5 sm:px-6 py-4 whitespace-nowrap">
                      <div className="font-semibold text-primary-text">{tItem.origin}</div>
                      <div className="text-[11px] text-secondary-text">➔ {tItem.destination}</div>
                    </td>
                    <td className="px-5 sm:px-6 py-4 font-mono font-medium text-primary-text whitespace-nowrap">
                      {tItem.vehicle}
                    </td>
                    <td className="px-5 sm:px-6 py-4 font-medium text-primary-text whitespace-nowrap">
                      {tItem.driver}
                    </td>
                    <td className="px-5 sm:px-6 py-4 whitespace-nowrap">
                      <StatusBadge status={tItem.status} />
                    </td>
                    <td className="px-5 sm:px-6 py-4 text-right font-bold text-primary-text whitespace-nowrap">
                      {formatCurrency(tItem.revenue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
