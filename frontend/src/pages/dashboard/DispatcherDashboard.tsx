import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi, tripsApi } from '../../api/services';
import { Link } from 'react-router-dom';
import { Navigation } from 'lucide-react';

export const DispatcherDashboard: React.FC = () => {
  const { data: summary } = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: reportsApi.getDashboardSummary,
    refetchInterval: 15000,
  });

  const { data: activeTrips = [] } = useQuery({
    queryKey: ['trips', 'active'],
    queryFn: () => tripsApi.getTrips({ status: 'in_progress' }),
    refetchInterval: 15000,
  });

  return (
    <div className="space-y-6">
      {/* Dispatcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Operations Dispatch Hub</h1>
          <p className="text-sm text-slate-500">Live route monitoring, vehicle availability, and trip execution.</p>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            to="/map"
            className="inline-flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            <Navigation className="h-4 w-4 mr-1.5" />
            Live Fleet Map
          </Link>
          <Link
            to="/trips"
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
          >
            Schedule Dispatch
          </Link>
        </div>
      </div>

      {/* Quick Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Available Vehicles</div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">
            {summary?.fleet?.available || 0} Ready
          </div>
          <div className="text-xs text-slate-400 mt-1">Out of {summary?.fleet?.total_vehicles || 0} total fleet</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Available Drivers</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">
            {summary?.drivers?.available || 0} Ready
          </div>
          <div className="text-xs text-slate-400 mt-1">Out of {summary?.drivers?.total_drivers || 0} registered</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">In-Transit Shipments</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {summary?.trips?.active || 0} Active
          </div>
          <div className="text-xs text-slate-400 mt-1">{summary?.trips?.scheduled || 0} scheduled next</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Reported Exceptions</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {summary?.trips?.delayed || 0} Delays
          </div>
          <div className="text-xs text-slate-400 mt-1">Requiring dispatcher attention</div>
        </div>
      </div>

      {/* Active Trips Execution Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Active Freight Movements</h2>
            <p className="text-xs text-slate-500">Live shipments on highway corridors</p>
          </div>
          <Link to="/map" className="text-xs font-bold text-teal-600 hover:underline">
            Track on Map →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">Trip</th>
                <th className="px-6 py-3.5">Route</th>
                <th className="px-6 py-3.5">Assigned Vehicle</th>
                <th className="px-6 py-3.5">Driver & Phone</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {activeTrips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No active freight shipments in transit currently.
                  </td>
                </tr>
              ) : (
                activeTrips.map((trip: any) => (
                <tr key={trip.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4 font-bold text-slate-900">{trip.trip_number}</td>
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">{trip.origin_name}</div>
                    <div className="text-[11px] text-slate-400">→ {trip.destination_name}</div>
                  </td>
                  <td className="px-6 py-4 font-mono font-bold text-teal-700">{trip.vehicle_registration}</td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-900">{trip.driver_name}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      IN TRANSIT
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link
                      to="/map"
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition"
                    >
                      Locate
                    </Link>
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
