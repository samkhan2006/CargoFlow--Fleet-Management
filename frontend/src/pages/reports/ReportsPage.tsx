import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi, financialApi, tripsApi, fleetApi } from '../../api/services';
import type { Trip, Vehicle } from '../../types';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import {
  Download, FileSpreadsheet, TrendingUp, DollarSign,
  Truck, Navigation
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { CardSkeleton } from '../../components/common/Skeleton';

export const ReportsPage: React.FC = () => {
  const { success } = useToast();
  const [dateFilter, setDateFilter] = useState<'all' | '30d' | '90d'>('all');

  const { data: summary, isLoading: isSummaryLoading } = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: reportsApi.getDashboardSummary,
  });

  const { data: analytics, isLoading: isAnalyticsLoading } = useQuery({
    queryKey: ['financialAnalytics'],
    queryFn: financialApi.getAnalytics,
  });

  const { data: trips = [] } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripsApi.getTrips(),
  });

  const { data: vehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => fleetApi.getVehicles(),
  });

  // Export Trips as CSV
  const handleExportTripsCSV = () => {
    if (trips.length === 0) return;
    const headers = [
      'Trip #',
      'Origin',
      'Destination',
      'Vehicle',
      'Driver',
      'Customer',
      'Distance (km)',
      'Freight Revenue (INR)',
      'Status',
      'Scheduled Departure',
      'Actual Departure',
      'Actual Arrival',
    ];

    const rows = trips.map((t: Trip) => [
      t.trip_number,
      `"${t.origin_name}"`,
      `"${t.destination_name}"`,
      t.vehicle_registration,
      `"${t.driver_name || ''}"`,
      `"${t.customer_name || ''}"`,
      t.distance_km,
      t.revenue,
      t.status,
      t.scheduled_departure,
      t.actual_departure || '',
      t.actual_arrival || '',
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `cargoflow_trips_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Trips exported', 'CSV file downloaded to your system.');
  };

  // Export Fleet Inventory as CSV
  const handleExportFleetCSV = () => {
    if (vehicles.length === 0) return;
    const headers = [
      'Registration #',
      'Make',
      'Model',
      'Year',
      'Type',
      'Fuel',
      'Capacity (MT)',
      'Odometer (km)',
      'Status',
      'Preferred Driver',
    ];

    const rows = vehicles.map((v: Vehicle) => [
      v.registration_number,
      `"${v.make}"`,
      `"${v.model_name}"`,
      v.year,
      v.vehicle_type_display,
      v.fuel_type,
      v.capacity_tonnes,
      v.odometer,
      v.status,
      `"${v.preferred_driver_name || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `cargoflow_fleet_inventory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Fleet inventory exported', 'CSV file downloaded to your system.');
  };

  // Category breakdown for chart
  const categoryData = analytics?.category_breakdown?.map((item: any) => ({
    name: item.category,
    amount: item.amount,
  })) || [];

  // Vehicle status breakdown for chart
  const vehicleStatusData = [
    { name: 'Available', value: summary?.fleet?.available || 0, color: '#0D9488' },
    { name: 'On Trip', value: summary?.fleet?.on_trip || 0, color: '#2563EB' },
    { name: 'Maintenance', value: summary?.fleet?.in_maintenance || 0, color: '#D97706' },
  ].filter((item) => item.value > 0);

  // Trip status breakdown
  const tripStatusData = [
    { name: 'In Progress', value: summary?.trips?.active || 0, color: '#2563EB' },
    { name: 'Scheduled', value: summary?.trips?.scheduled || 0, color: '#64748B' },
    { name: 'Completed', value: summary?.trips?.completed || 0, color: '#0D9488' },
    { name: 'Delayed', value: summary?.trips?.delayed || 0, color: '#E11D48' },
  ].filter((item) => item.value > 0);

  const fleetUtilizationRate =
    summary?.fleet?.total_vehicles > 0
      ? Math.round(((summary.fleet.on_trip) / summary.fleet.total_vehicles) * 100)
      : 0;

  if (isSummaryLoading || isAnalyticsLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton /><CardSkeleton /><CardSkeleton /><CardSkeleton />
        </div>
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>Intelligence</span>
            <span>/</span>
            <span className="text-slate-700">Reports & Analytics</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Fleet Intelligence & Financial Ledger</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational KPIs, cost-per-kilometer profitability, asset utilization, and multi-format exports.
          </p>
        </div>

        {/* Date Filter & Export Triggers */}
        <div className="flex items-center space-x-2">
          <div className="bg-white rounded-xl border border-slate-200 p-1 flex items-center space-x-1 text-xs">
            {(['all', '30d', '90d'] as const).map((period) => (
              <button
                key={period}
                onClick={() => setDateFilter(period)}
                className={`px-3 py-1 rounded-lg font-bold transition uppercase ${
                  dateFilter === period
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {period === 'all' ? 'All Time' : period === '30d' ? '30 Days' : 'Quarter'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Fleet Utilization</span>
            <Truck className="h-4 w-4 text-teal-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            {fleetUtilizationRate}%
          </div>
          <div className="text-xs text-slate-400">
            {summary?.fleet?.on_trip || 0} active / {summary?.fleet?.total_vehicles || 0} total trucks
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Gross Freight Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700">
            ₹{parseFloat(String(analytics?.total_revenue || 0)).toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-slate-400">
            Net Profit: <strong className="text-emerald-600">₹{parseFloat(String(analytics?.net_profit || 0)).toLocaleString('en-IN')}</strong>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Operating Profit Margin</span>
            <TrendingUp className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-blue-700">
            {analytics?.profit_margin_percent || 0}%
          </div>
          <div className="text-xs text-slate-400">
            Expenses: ₹{parseFloat(String(analytics?.total_expenses || 0)).toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cost per Kilometer</span>
            <Navigation className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            ₹{analytics?.cost_per_km || 0} <span className="text-xs font-normal text-slate-400">/ km</span>
          </div>
          <div className="text-xs text-slate-400">
            Across {parseFloat(String(analytics?.total_distance_km || 0)).toLocaleString('en-IN')} km completed
          </div>
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Operating Expense Distribution */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Expense Breakdown</h2>
            <p className="text-xs text-slate-500">Fuel, maintenance, tolls & permits.</p>
          </div>

          <div className="h-64 w-full">
            {categoryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No expense records logged yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    formatter={(val: any) => [`₹${parseFloat(val).toLocaleString('en-IN')}`, 'Amount']}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                  />
                  <Bar dataKey="amount" fill="#0D9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Fleet & Corridor Status Distribution */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Fleet Asset States</h2>
            <p className="text-xs text-slate-500">Available vs in-transit vs service.</p>
          </div>

          <div className="h-64 w-full flex items-center justify-center">
            {vehicleStatusData.length === 0 ? (
              <div className="text-xs text-slate-400">No vehicle telemetry data available.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={vehicleStatusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {vehicleStatusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [val, 'Trucks']}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    formatter={(val) => <span className="text-xs text-slate-700">{val}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Trip Dispatch Lifecycle States */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Trip Dispatch Lifecycle</h2>
            <p className="text-xs text-slate-500">Active vs scheduled vs completed.</p>
          </div>

          <div className="h-64 w-full flex items-center justify-center">
            {tripStatusData.length === 0 ? (
              <div className="text-xs text-slate-400">No trip dispatches logged yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={tripStatusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {tripStatusData.map((entry, index) => (
                      <Cell key={`trip-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [val, 'Trips']}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    formatter={(val) => <span className="text-xs text-slate-700">{val}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Direct Data Exports Center */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Data Exports Center</h2>
          <p className="text-xs text-slate-500">
            Export structured operational ledgers and compliance audit records directly to CSV for external ERPs or spreadsheets.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {/* Export Expenses CSV */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center space-x-2 text-teal-700 font-bold text-xs">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Financial Expense Ledger</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                Complete audit ledger of expenses, approval metadata, tax deductible receipts, and fuel tracking.
              </p>
            </div>
            <a
              href="/api/v1/financial/export/csv/"
              download
              className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Download Expenses CSV
            </a>
          </div>

          {/* Export Trips CSV */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center space-x-2 text-blue-700 font-bold text-xs">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Trip Dispatch History</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                All transport corridor records, planned vs actual distance, start/end odometer, and driver assignments.
              </p>
            </div>
            <button
              onClick={handleExportTripsCSV}
              className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Export Trips CSV
            </button>
          </div>

          {/* Export Fleet Assets CSV */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center space-x-2 text-indigo-700 font-bold text-xs">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Fleet Asset Inventory</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                Commercial vehicle specifications, registration numbers, odometer readings, and current status.
              </p>
            </div>
            <button
              onClick={handleExportFleetCSV}
              className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Export Fleet CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};