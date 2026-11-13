import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi, tripsApi } from '../../api/services';
import { Link } from 'react-router-dom';
import { Navigation, Plus, Truck, Users, Package, AlertTriangle, ArrowUpRight } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { useAuth } from '../../context/AuthContext';

export const DispatcherDashboard: React.FC = () => {
  const { subscription, role } = useAuth();
  const hasLiveTracking = role === 'superadmin' || !!subscription?.has_live_tracking;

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
    <div className="space-y-8">
      {/* Forma PageHeader */}
      <PageHeader
        tag="OPERATIONS HUB"
        title="Freight Dispatch Control"
        description="Live highway corridor monitoring, vehicle allocation, and driver dispatch execution."
        actions={
          <div className="flex items-center gap-3">
            {hasLiveTracking ? (
              <Link to="/map">
                <Button variant="secondary" leftIcon={<Navigation className="h-4 w-4 text-accent-primary" />}>
                  Live Fleet Map
                </Button>
              </Link>
            ) : (
              <Link to="/trips">
                <Button variant="secondary" leftIcon={<Package className="h-4 w-4 text-secondary-text" />}>
                  Active Corridors
                </Button>
              </Link>
            )}
            <Link to="/trips">
              <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />}>
                Schedule Dispatch
              </Button>
            </Link>
          </div>
        }
      />

      {/* Quick Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Available Vehicles"
          value={`${summary?.fleet?.available || 0} Ready`}
          icon={<Truck className="h-5 w-5 text-accent-primary" />}
          badgeText={`Out of ${summary?.fleet?.total_vehicles || 0} fleet`}
          badgeVariant="neutral"
        />

        <StatCard
          label="Available Drivers"
          value={`${summary?.drivers?.available || 0} Ready`}
          icon={<Users className="h-5 w-5 text-accent-primary" />}
          badgeText={`Out of ${summary?.drivers?.total_drivers || 0} drivers`}
          badgeVariant="neutral"
        />

        <StatCard
          label="In-Transit Shipments"
          value={`${summary?.trips?.active || 0} Active`}
          icon={<Package className="h-5 w-5 text-emerald-500" />}
          badgeText={`${summary?.trips?.scheduled || 0} scheduled`}
          badgeVariant="success"
        />

        <StatCard
          label="Corridor Exceptions"
          value={`${summary?.trips?.delayed || 0} Delays`}
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          badgeText="Attention Required"
          badgeVariant="warning"
        />
      </div>

      {/* Active Trips Execution Table */}
      <Card variant="default" padding="none">
        <div className="p-6 border-b border-border-theme flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-primary-text tracking-tight">Active Freight Movements</h2>
            <p className="text-xs text-secondary-text">Live shipments executing on regional and national highway corridors</p>
          </div>
          {hasLiveTracking ? (
            <Link to="/map" className="inline-flex items-center text-xs font-bold text-accent-primary hover:underline">
              <span>Track on Fleet Map</span>
              <ArrowUpRight className="h-3.5 w-3.5 ml-1" />
            </Link>
          ) : (
            <Link to="/trips" className="inline-flex items-center text-xs font-bold text-secondary-text hover:text-primary-text">
              <span>View All Trips</span>
              <ArrowUpRight className="h-3.5 w-3.5 ml-1" />
            </Link>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle text-secondary-text uppercase font-bold tracking-wider text-[11px] border-b border-border-theme">
              <tr>
                <th className="px-6 py-4">Trip Number</th>
                <th className="px-6 py-4">Corridor Route</th>
                <th className="px-6 py-4">Assigned Vehicle</th>
                <th className="px-6 py-4">Driver Profile</th>
                <th className="px-6 py-4">Telemetry Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-theme text-secondary-text">
              {activeTrips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-secondary-text">
                    <Package className="h-8 w-8 mx-auto text-secondary-text/40 mb-2" />
                    No active freight shipments currently in transit.
                  </td>
                </tr>
              ) : (
                activeTrips.map((trip: any) => (
                  <tr key={trip.id} className="hover:bg-subtle transition">
                    <td className="px-6 py-4 font-bold text-primary-text font-mono">{trip.trip_number}</td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-primary-text">{trip.origin_name}</div>
                      <div className="text-[11px] text-secondary-text flex items-center gap-1">
                        <span>→</span>
                        <span>{trip.destination_name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-accent-primary">{trip.vehicle_registration}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-primary-text">{trip.driver_name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="blue" size="sm" dot>
                        IN TRANSIT
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {hasLiveTracking ? (
                        <Link to={`/map?vehicle=${encodeURIComponent(trip.vehicle_registration || trip.vehicle || '')}`}>
                          <Button variant="secondary" size="xs">
                            Locate
                          </Button>
                        </Link>
                      ) : (
                        <Link to="/trips">
                          <Button variant="secondary" size="xs">
                            Details
                          </Button>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
