import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { tripsApi, fleetApi, routesApi } from '../../api/services';
import type { Trip, Vehicle, Driver, RouteStop, TripTimelineEvent, ProofOfDelivery, CompanyRouteItem } from '../../types';
import {
  Plus, Search, Play, CheckCircle, AlertTriangle,
  MapPin, Clock, Truck, User, ArrowRight, Eye, X,
  ShieldAlert, Navigation, Route, FileCheck, Phone,
  CheckCircle2, History, Trash2, Compass
} from 'lucide-react';
import { RouteManagementModal } from '../../components/trips/RouteManagementModal';
import { useToast } from '../../components/common/Toast';
import { useAuth } from '../../context/AuthContext';
import { TableSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { StatusBadge } from '../../components/common/Badge';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';

export const TripList: React.FC = () => {
  const { t } = useTranslation(['trips', 'common']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const { role } = useAuth();
  const canManageStops = role === 'company_admin' || role === 'dispatcher' || role === 'superadmin';

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [routesModalOpen, setRoutesModalOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [drawerTab, setDrawerTab] = useState<'overview' | 'stops' | 'timeline'>('overview');

  // Start / Complete Modal
  const [actionModal, setActionModal] = useState<{ open: boolean; type: 'start' | 'complete'; trip: Trip | null }>({
    open: false,
    type: 'start',
    trip: null,
  });
  const [odometerVal, setOdometerVal] = useState<number>(0);

  // Incident Modal
  const [incidentModal, setIncidentModal] = useState<{ open: boolean; trip: Trip | null }>({
    open: false,
    trip: null,
  });
  const [incidentForm, setIncidentForm] = useState({
    incident_type: 'breakdown',
    description: '',
    estimated_delay_hours: '2.0',
    causes_delay: true,
  });

  // OSRM Route Calculation State
  const [estimatingRoute, setEstimatingRoute] = useState(false);
  const [routeEstimationResult, setRouteEstimationResult] = useState<{
    distance_km: number;
    duration_hours: number;
    service: string;
  } | null>(null);

  // New Route Stop Modal
  const [newStopModalOpen, setNewStopModalOpen] = useState(false);
  const [newStopForm, setNewStopForm] = useState({
    location_name: '',
    latitude: '19.0760',
    longitude: '72.8774',
    stop_type: 'checkpoint',
    planned_arrival: '',
    contact_person: '',
    contact_phone: '',
    delivery_instructions: '',
  });

  // Dispatcher POD Modal State
  const [podModalOpen, setPodModalOpen] = useState(false);
  const [podForm, setPodForm] = useState({
    recipient_name: '',
    recipient_phone: '',
    notes: '',
    signature_data: '',
  });

  const PRESET_CORRIDORS = [
    {
      name: 'Mumbai ⇄ Delhi (NH48 Golden Freight Corridor)',
      origin_name: 'JNPT Port Container Terminal, Navi Mumbai',
      origin_lat: '18.9496',
      origin_lng: '72.9515',
      destination_name: 'ICD Tughlakabad Logistics Hub, New Delhi',
      destination_lat: '28.5085',
      destination_lng: '77.2917',
    },
    {
      name: 'Bengaluru ⇄ Chennai (Automotive & Tech Highway)',
      origin_name: 'Peenya Industrial Complex, Bengaluru',
      origin_lat: '13.0298',
      origin_lng: '77.5186',
      destination_name: 'Chennai Port Container Gate, Chennai',
      destination_lat: '13.0827',
      destination_lng: '80.2982',
    },
    {
      name: 'Pune ⇄ Hyderabad (NH65 Trans-Deccan Corridor)',
      origin_name: 'Chakan Industrial Zone, Pune',
      origin_lat: '18.7606',
      origin_lng: '73.8567',
      destination_name: 'Gachibowli Fulfillment Center, Hyderabad',
      destination_lat: '17.4401',
      destination_lng: '78.3489',
    },
    {
      name: 'Kolkata ⇄ Patna (Eastern Freight Corridor)',
      origin_name: 'Dankuni Multi-Modal Terminal, Kolkata',
      origin_lat: '22.6806',
      origin_lng: '88.3039',
      destination_name: 'Fatuha Inland Container Depot, Patna',
      destination_lat: '25.5097',
      destination_lng: '85.3117',
    },
  ];

  const [formData, setFormData] = useState({
    trip_number: `TRIP-${Math.floor(1000 + Math.random() * 9000)}`,
    vehicle: '',
    driver: '',
    origin_name: '',
    origin_lat: '19.0760',
    origin_lng: '72.8774',
    destination_name: '',
    destination_lat: '28.7041',
    destination_lng: '77.1025',
    scheduled_departure: new Date().toISOString().slice(0, 16),
    scheduled_arrival: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    cargo_description: '',
    cargo_weight_tonnes: '20.00',
    distance_km: '1400.00',
    revenue: '85000.00',
    customer_name: '',
    customer_reference: '',
  });

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripsApi.getTrips(),
  });

  const { data: allVehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => fleetApi.getVehicles(),
  });

  const { data: allDrivers = [] } = useQuery({
    queryKey: ['drivers'],
    queryFn: fleetApi.getDrivers,
  });

  const { data: companyRoutes = [] } = useQuery<CompanyRouteItem[]>({
    queryKey: ['companyRoutes'],
    queryFn: () => routesApi.getRoutes(),
  });

  const readyVehicles = allVehicles.filter((v: Vehicle) => v.status === 'available');
  const readyDrivers = allDrivers.filter((d: Driver) => d.status === 'available');

  const { data: timelineData, isLoading: timelineLoading } = useQuery({
    queryKey: ['trip-timeline', selectedTrip?.id],
    queryFn: () => tripsApi.getTimeline(selectedTrip!.id),
    enabled: !!selectedTrip,
  });

  const createMutation = useMutation({
    mutationFn: tripsApi.createTrip,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setScheduleModalOpen(false);
      success('Dispatch Scheduled', 'Vehicle and operator allocated to new corridor transit.');
      setFormData({
        trip_number: `TRIP-${Math.floor(1000 + Math.random() * 9000)}`,
        vehicle: '',
        driver: '',
        origin_name: '',
        origin_lat: '19.0760',
        origin_lng: '72.8774',
        destination_name: '',
        destination_lat: '28.7041',
        destination_lng: '77.1025',
        scheduled_departure: new Date().toISOString().slice(0, 16),
        scheduled_arrival: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
        cargo_description: '',
        cargo_weight_tonnes: '20.00',
        distance_km: '1400.00',
        revenue: '85000.00',
        customer_name: '',
        customer_reference: '',
      });
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.response?.data?.message || 'Failed to schedule trip.';
      error('Schedule failed', typeof msg === 'object' ? JSON.stringify(msg) : msg);
    },
  });

  const startMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.startTrip(id, { start_odometer: odo }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setActionModal({ open: false, type: 'start', trip: null });
      if (selectedTrip?.id === data?.trip?.id) {
        setSelectedTrip(data.trip);
      }
      success('Trip Started', 'Vehicle and driver status updated to In Transit.');
    },
    onError: (err: any) => {
      error('Cannot start trip', err.response?.data?.detail || 'Start odometer validation failed.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.completeTrip(id, { end_odometer: odo }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setActionModal({ open: false, type: 'complete', trip: null });
      if (selectedTrip?.id === data?.trip?.id) {
        setSelectedTrip(data.trip);
      }
      success('Trip Completed', 'Odometer updated and resources restored to Available.');
    },
    onError: (err: any) => {
      error('Cannot complete trip', err.response?.data?.detail || 'End odometer validation failed.');
    },
  });

  const incidentMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => tripsApi.reportIncident(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      setIncidentModal({ open: false, trip: null });
      success('Incident Logged', 'Trip flagged as delayed. Maintenance and dispatch teams notified.');
    },
    onError: (err: any) => {
      error('Incident logging failed', err.response?.data?.detail || 'Failed to record breakdown incident.');
    },
  });

  const submitPodMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => tripsApi.submitProofOfDelivery(id, payload),
    onSuccess: (updatedTrip) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip-timeline', selectedTrip?.id] });
      if (selectedTrip?.id === updatedTrip?.id) {
        setSelectedTrip(updatedTrip);
      }
      setPodModalOpen(false);
      setPodForm({
        recipient_name: '',
        recipient_phone: '',
        notes: '',
        signature_data: '',
      });
      success('Proof of Delivery Saved', 'Consignment delivery signed off and POD verified on ledger.');
    },
    onError: (err: any) => {
      error('POD upload failed', err.response?.data?.detail || 'Failed to record proof of delivery.');
    },
  });

  const handleEstimateRoute = async () => {
    if (!formData.origin_lat || !formData.origin_lng || !formData.destination_lat || !formData.destination_lng) {
      error('Coordinates Missing', 'Please select a corridor preset or ensure coordinates are filled.');
      return;
    }

    setEstimatingRoute(true);
    try {
      const res = await tripsApi.estimateRoute([
        { lat: parseFloat(formData.origin_lat), lng: parseFloat(formData.origin_lng) },
        { lat: parseFloat(formData.destination_lat), lng: parseFloat(formData.destination_lng) },
      ]);

      const dist = res.distance_km ?? res.data?.distance_km ?? 0;
      const dur = res.duration_hours ?? res.data?.duration_hours ?? 0;
      const srv = res.service ?? res.data?.service ?? 'OSRM';

      const numDist = typeof dist === 'number' ? dist : parseFloat(dist) || 0;
      const numDur = typeof dur === 'number' ? dur : parseFloat(dur) || 0;

      setFormData((prev) => ({
        ...prev,
        distance_km: numDist.toFixed(2),
      }));
      setRouteEstimationResult({
        distance_km: numDist,
        duration_hours: numDur,
        service: srv,
      });

      try {
        const depTime = new Date(formData.scheduled_departure).getTime();
        if (!isNaN(depTime) && numDur > 0) {
          const arrTime = new Date(depTime + numDur * 3600 * 1000);
          setFormData((prev) => ({
            ...prev,
            scheduled_arrival: arrTime.toISOString().slice(0, 16),
          }));
        }
      } catch {}

      success(
        'Route Calculated',
        `Distance: ${numDist.toFixed(1)} km • Estimated duration: ~${numDur.toFixed(1)} hrs via ${srv}`
      );
    } catch (err: any) {
      error('Route estimation failed', err.response?.data?.detail || 'Routing calculation failed.');
    } finally {
      setEstimatingRoute(false);
    }
  };

  const completeStopMutation = useMutation({
    mutationFn: (stopId: string) => tripsApi.completeStop(stopId),
    onSuccess: (updatedStop) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip-timeline', selectedTrip?.id] });
      if (selectedTrip && selectedTrip.stops) {
        setSelectedTrip({
          ...selectedTrip,
          stops: selectedTrip.stops.map((s) => (s.id === updatedStop.id ? updatedStop : s)),
        });
      }
      success('Stop Checked In', 'Route stop marked as completed and actual departure timestamp logged.');
    },
    onError: (err: any) => {
      error('Check-in failed', err.response?.data?.detail || 'Unable to update stop status.');
    },
  });

  const addStopMutation = useMutation({
    mutationFn: (payload: any) => tripsApi.createStop(payload),
    onSuccess: (newStop) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip-timeline', selectedTrip?.id] });
      if (selectedTrip) {
        setSelectedTrip({
          ...selectedTrip,
          stops: [...(selectedTrip.stops || []), newStop],
        });
      }
      setNewStopModalOpen(false);
      setNewStopForm({
        location_name: '',
        latitude: '19.0760',
        longitude: '72.8774',
        stop_type: 'checkpoint',
        planned_arrival: '',
        contact_person: '',
        contact_phone: '',
        delivery_instructions: '',
      });
      success('Route Stop Added', 'Intermediate transit stop attached to corridor.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.response?.data?.message || (err.response?.data && typeof err.response.data === 'object' ? Object.values(err.response.data).flat().join(' ') : 'Validation error.');
      error('Failed to add stop', msg);
    },
  });

  const deleteStopMutation = useMutation({
    mutationFn: (stopId: string) => tripsApi.deleteStop(stopId),
    onSuccess: (_, stopId) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip-timeline', selectedTrip?.id] });
      if (selectedTrip && selectedTrip.stops) {
        setSelectedTrip({
          ...selectedTrip,
          stops: selectedTrip.stops.filter((s) => s.id !== stopId),
        });
      }
      success('Stop Removed', 'Route stop removed from corridor.');
    },
    onError: (err: any) => {
      error('Failed to remove stop', err.response?.data?.detail || 'Unable to delete stop.');
    },
  });

  // Filter calculation
  const totalTrips = trips.length;
  const inProgressCount = trips.filter((t: Trip) => t.status === 'in_progress').length;
  const assignedCount = trips.filter((t: Trip) => t.status === 'assigned' || t.status === 'scheduled').length;
  const delayedCount = trips.filter((t: Trip) => t.status === 'delayed').length;
  const completedCount = trips.filter((t: Trip) => t.status === 'completed').length;

  const filteredTrips = trips.filter((t: Trip) => {
    const matchesStatus =
      !statusFilter ||
      (statusFilter === 'assigned' ? t.status === 'assigned' || t.status === 'scheduled' : t.status === statusFilter);

    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      t.trip_number.toLowerCase().includes(q) ||
      t.origin_name.toLowerCase().includes(q) ||
      t.destination_name.toLowerCase().includes(q) ||
      t.vehicle_registration?.toLowerCase().includes(q) ||
      t.driver_name?.toLowerCase().includes(q) ||
      t.customer_name?.toLowerCase().includes(q);

    return matchesStatus && matchesSearch;
  });

  const totalPages = Math.ceil(filteredTrips.length / pageSize) || 1;
  const paginatedTrips = filteredTrips.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      {/* Forma PageHeader */}
      <PageHeader
        tag="HIGHWAY DISPATCH"
        title={t('trips:trips_title', 'Trips & Freight Dispatch')}
        description={t('trips:trips_subtitle', 'Live corridor movements, multi-stop routing, delays, and proof of delivery.')}
        actions={
          <div className="flex items-center space-x-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRoutesModalOpen(true)}
              leftIcon={<Compass className="h-4 w-4" />}
            >
              Corridor Routes
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setScheduleModalOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {t('trips:new_trip', 'Schedule Dispatch')}
            </Button>
          </div>
        }
      />

      {/* Operational KPI Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: '', label: t('common:all'), count: totalTrips, color: 'text-primary-text', bg: 'bg-subtle' },
          { key: 'in_progress', label: t('trips:statuses.in_transit'), count: inProgressCount, color: 'text-accent', bg: 'bg-accent/10' },
          { key: 'assigned', label: t('trips:statuses.scheduled'), count: assignedCount, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-500/10' },
          { key: 'delayed', label: t('trips:statuses.delayed', 'Delayed'), count: delayedCount, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10' },
          { key: 'completed', label: t('trips:statuses.completed'), count: completedCount, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10' },
        ].map((tab) => {
          const isSelected = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                isSelected
                  ? 'bg-surface border-accent shadow-xs ring-2 ring-accent/10'
                  : 'bg-surface hover:bg-subtle/60 border-border-theme text-secondary-text'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-secondary-text">{tab.label}</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${tab.bg} ${tab.color}`}>
                  {tab.count}
                </span>
              </div>
              <div className="text-xl font-bold text-primary-text mt-1">{tab.count}</div>
            </button>
          );
        })}
      </div>

      {/* Search & Utility Bar */}
      <div className="bg-surface p-3.5 rounded-2xl border border-border-theme shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search trip #, vehicle, driver, customer, or city..."
            className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text rounded-xl text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2 text-xs text-secondary-text w-full sm:w-auto justify-end">
          <span>
            Showing <strong className="text-primary-text">{filteredTrips.length}</strong> of{' '}
            <strong className="text-primary-text">{totalTrips}</strong> dispatches
          </span>
        </div>
      </div>

      {/* Trips Table */}
      <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : filteredTrips.length === 0 ? (
          <EmptyState
            title="No matching dispatches found"
            description={
              search || statusFilter
                ? 'Try clearing the search or changing the status filter tab above.'
                : 'Get started by scheduling your first transport corridor dispatch.'
            }
            actionText={search || statusFilter ? 'Clear Filters' : 'Schedule First Trip'}
            onAction={() => {
              if (search || statusFilter) {
                setSearch('');
                setStatusFilter('');
              } else {
                setScheduleModalOpen(true);
              }
            }}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
              <thead className="bg-subtle text-secondary-text uppercase font-bold text-[10px] tracking-wider border-b border-border-theme">
                <tr>
                  <th className="px-5 py-3.5">{t('trips:trip_reference')}</th>
                  <th className="px-5 py-3.5">{t('trips:route_corridor')}</th>
                  <th className="px-5 py-3.5">{t('trips:assigned_asset')}</th>
                  <th className="px-5 py-3.5">{t('trips:assigned_driver')}</th>
                  <th className="px-5 py-3.5">{t('trips:customer_freight')}</th>
                  <th className="px-5 py-3.5">{t('common:status')}</th>
                  <th className="px-5 py-3.5 text-right">{t('common:actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-theme text-primary-text">
                {paginatedTrips.map((trip: Trip) => (
                  <tr key={trip.id} className="hover:bg-subtle/50 transition">
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="font-mono font-bold text-primary-text hover:text-accent transition text-left cursor-pointer flex items-center space-x-1"
                      >
                        <span>{trip.trip_number}</span>
                        <Eye className="h-3 w-3 text-secondary-text opacity-60" />
                      </button>
                      <div className="text-[10px] text-secondary-text mt-0.5">
                        Dep: {formatDate(trip.scheduled_departure, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center space-x-1.5 font-semibold text-primary-text">
                        <span className="truncate max-w-[130px]">{trip.origin_name}</span>
                        <ArrowRight className="h-3 w-3 text-secondary-text shrink-0" />
                        <span className="truncate max-w-[130px]">{trip.destination_name}</span>
                      </div>
                      <div className="text-[11px] text-secondary-text mt-0.5">
                        Distance: <strong className="font-mono text-primary-text">{trip.distance_km} km</strong>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-mono font-bold text-primary-text">{trip.vehicle_registration}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-primary-text">{trip.driver_name || 'Unassigned'}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-primary-text">{trip.customer_name || 'Standard Logistics'}</div>
                      <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-[11px]">
                        ₹{parseFloat(String(trip.revenue || 0)).toLocaleString('en-IN')}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <StatusBadge status={trip.status} label={trip.status_display} />
                      {trip.status === 'delayed' && trip.delay_reason && (
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium truncate max-w-[150px] mt-0.5" title={trip.delay_reason}>
                          ⚠️ {trip.delay_reason}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="inline-flex items-center px-2.5 py-1 bg-subtle hover:bg-border-theme text-primary-text rounded-lg text-xs font-semibold transition cursor-pointer"
                        title="View Details"
                      >
                        <Eye className="h-3 w-3 mr-1" />
                        Details
                      </button>

                      {trip.status === 'assigned' && (
                        <button
                          onClick={() => {
                            setOdometerVal(trip.start_odometer || 0);
                            setActionModal({ open: true, type: 'start', trip });
                          }}
                          className="inline-flex items-center px-2.5 py-1 bg-accent hover:bg-accent/90 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                        >
                          <Play className="h-3 w-3 mr-1" />
                          Start
                        </button>
                      )}

                      {(trip.status === 'in_progress' || trip.status === 'delayed') && (
                        <>
                          <button
                            onClick={() => {
                              setIncidentForm({ incident_type: 'breakdown', description: '', estimated_delay_hours: '2.0', causes_delay: true });
                              setIncidentModal({ open: true, trip });
                            }}
                            className="inline-flex items-center px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                            title="Report Incident / Breakdown"
                          >
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            Incident
                          </button>
                          <button
                            onClick={() => {
                              setOdometerVal(trip.start_odometer || 0);
                              setActionModal({ open: true, type: 'complete', trip });
                            }}
                            className="inline-flex items-center px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                          >
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Complete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border-theme p-4">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={filteredTrips.length}
              pageSize={pageSize}
              onPageChange={setPage}
              isLoading={isLoading}
            />
          </div>
        </>
      )}
      </div>

      {/* Trip Details Drawer / Slide-Over */}
      {selectedTrip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-end animate-in fade-in duration-200">
          <div className="bg-surface h-full max-w-xl w-full shadow-2xl p-6 overflow-y-auto space-y-5 flex flex-col justify-between border-l border-border-theme">
            <div className="space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-border-theme pb-4">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-lg font-bold text-primary-text">{selectedTrip.trip_number}</span>
                    <StatusBadge status={selectedTrip.status} label={selectedTrip.status_display} />
                  </div>
                  <p className="text-xs text-secondary-text mt-1">Customer: {selectedTrip.customer_name || 'Direct Freight'}</p>
                </div>
                <button
                  onClick={() => setSelectedTrip(null)}
                  className="p-1 rounded-lg text-secondary-text hover:text-primary-text hover:bg-subtle transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Navigation Tabs */}
              <div className="flex border-b border-border-theme">
                <button
                  onClick={() => setDrawerTab('overview')}
                  className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 cursor-pointer ${
                    drawerTab === 'overview'
                      ? 'border-accent text-accent'
                      : 'border-transparent text-secondary-text hover:text-primary-text'
                  }`}
                >
                  Overview
                </button>
                <button
                  onClick={() => setDrawerTab('stops')}
                  className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 flex items-center space-x-1.5 cursor-pointer ${
                    drawerTab === 'stops'
                      ? 'border-accent text-accent'
                      : 'border-transparent text-secondary-text hover:text-primary-text'
                  }`}
                >
                  <span>Route Stops & POD</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-subtle text-secondary-text border border-border-theme">
                    {selectedTrip.stops?.length || 0}
                  </span>
                </button>
                <button
                  onClick={() => setDrawerTab('timeline')}
                  className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 flex items-center space-x-1.5 cursor-pointer ${
                    drawerTab === 'timeline'
                      ? 'border-accent text-accent'
                      : 'border-transparent text-secondary-text hover:text-primary-text'
                  }`}
                >
                  <span>Live Timeline</span>
                  {timelineData?.events && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-accent/10 text-accent">
                      {timelineData.events.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Tab 1: Overview */}
              {drawerTab === 'overview' && (
                <div className="space-y-4">
                  {/* Route Corridor Card */}
                  <div className="p-4 bg-subtle rounded-2xl border border-border-theme space-y-3">
                    <div className="text-xs font-bold text-secondary-text uppercase tracking-wider">Transport Corridor</div>
                    <div className="flex items-center space-x-3">
                      <div className="flex flex-col items-center">
                        <span className="h-3 w-3 rounded-full bg-accent ring-2 ring-accent/20" />
                        <span className="h-8 w-0.5 bg-border-theme my-0.5" />
                        <span className="h-3 w-3 rounded-full bg-primary-text ring-2 ring-primary-text/20" />
                      </div>
                      <div className="flex-1 space-y-3 text-xs">
                        <div>
                          <div className="text-[10px] text-secondary-text uppercase font-semibold">Origin Hub</div>
                          <div className="font-bold text-primary-text">{selectedTrip.origin_name}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-secondary-text uppercase font-semibold">Destination Hub</div>
                          <div className="font-bold text-primary-text">{selectedTrip.destination_name}</div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border-theme flex justify-between text-xs text-secondary-text">
                      <span>Planned Distance: <strong className="text-primary-text">{selectedTrip.distance_km} km</strong></span>
                      <span>Freight: <strong className="text-emerald-600 dark:text-emerald-400">₹{parseFloat(String(selectedTrip.revenue || 0)).toLocaleString('en-IN')}</strong></span>
                    </div>
                  </div>

                  {/* Resource Allocation */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 bg-surface rounded-2xl border border-border-theme space-y-1">
                      <div className="flex items-center space-x-1.5 text-xs text-secondary-text">
                        <Truck className="h-3.5 w-3.5 text-secondary-text" />
                        <span>Assigned Vehicle</span>
                      </div>
                      <div className="font-mono font-bold text-primary-text text-sm">{selectedTrip.vehicle_registration}</div>
                    </div>

                    <div className="p-3.5 bg-surface rounded-2xl border border-border-theme space-y-1">
                      <div className="flex items-center space-x-1.5 text-xs text-secondary-text">
                        <User className="h-3.5 w-3.5 text-secondary-text" />
                        <span>Assigned Driver</span>
                      </div>
                      <div className="font-semibold text-primary-text text-sm flex items-center justify-between">
                        <span>{selectedTrip.driver_name}</span>
                        {selectedTrip.driver_phone && (
                          <a
                            href={`tel:${selectedTrip.driver_phone}`}
                            className="p-1 hover:bg-subtle text-accent rounded transition"
                            title="Call Driver"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cargo Details */}
                  <div className="p-3.5 bg-surface rounded-2xl border border-border-theme space-y-1 text-xs">
                    <span className="text-[10px] text-secondary-text block font-semibold uppercase">Cargo Manifest</span>
                    <div className="font-semibold text-primary-text">
                      {selectedTrip.cargo_description || 'General commercial freight palletised'}
                    </div>
                    <div className="text-secondary-text text-[11px]">
                      Gross Weight: <strong className="text-primary-text">{selectedTrip.cargo_weight_tonnes} MT</strong> • Ref: {selectedTrip.customer_reference || 'N/A'}
                    </div>
                  </div>

                  {/* Odometer & Timeline */}
                  <div className="p-4 bg-surface rounded-2xl border border-border-theme space-y-2.5 text-xs">
                    <div className="font-bold text-primary-text text-xs flex items-center space-x-1.5">
                      <Clock className="h-4 w-4 text-secondary-text" />
                      <span>Execution Timeline</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-secondary-text pt-1">
                      <div>
                        <span className="text-[10px] text-secondary-text block">Scheduled Dep</span>
                        <span className="font-semibold text-primary-text">{new Date(selectedTrip.scheduled_departure).toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-secondary-text block">Scheduled Arr</span>
                        <span className="font-semibold text-primary-text">{new Date(selectedTrip.scheduled_arrival).toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-secondary-text block">Start Odometer</span>
                        <span className="font-mono font-bold text-primary-text">{selectedTrip.start_odometer ? `${selectedTrip.start_odometer} km` : '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-secondary-text block">End Odometer</span>
                        <span className="font-mono font-bold text-primary-text">{selectedTrip.end_odometer ? `${selectedTrip.end_odometer} km` : '—'}</span>
                      </div>
                    </div>
                    {selectedTrip.delay_reason && (
                      <div className="mt-2 p-2.5 bg-amber-500/10 rounded-xl border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs">
                        <div className="font-bold flex items-center space-x-1 text-amber-700 dark:text-amber-400">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Roadside Incident Reported:</span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed">{selectedTrip.delay_reason}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Route Stops & POD */}
              {drawerTab === 'stops' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary-text">Intermediate Corridor Stops</span>
                    <button
                      onClick={() => setNewStopModalOpen(true)}
                      className="px-2.5 py-1 bg-accent hover:bg-accent/90 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer shadow-xs"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Stop</span>
                    </button>
                  </div>

                  {(!selectedTrip.stops || selectedTrip.stops.length === 0) ? (
                    <div className="p-6 text-center bg-subtle rounded-2xl border border-border-theme">
                      <Route className="h-6 w-6 text-secondary-text mx-auto mb-2" />
                      <p className="text-xs font-semibold text-primary-text">Direct Express Corridor</p>
                      <p className="text-[11px] text-secondary-text mt-0.5">No intermediate pickup, dropoff, or checkpoint stops registered.</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedTrip.stops.map((stop: RouteStop, index: number) => (
                        <div
                          key={stop.id}
                          className={`p-3.5 rounded-2xl border transition space-y-2 ${
                            stop.is_completed
                              ? 'bg-emerald-500/5 border-emerald-500/20'
                              : 'bg-surface border-border-theme'
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center space-x-2">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-subtle text-primary-text border border-border-theme">
                                #{stop.stop_order ?? stop.stop_sequence ?? (index + 1)}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                  stop.stop_type === 'pickup'
                                    ? 'bg-accent/10 text-accent'
                                    : (stop.stop_type === 'dropoff' || stop.stop_type === 'delivery')
                                    ? 'bg-accent/10 text-accent'
                                    : stop.stop_type === 'checkpoint'
                                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                    : 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                                }`}
                              >
                                {stop.stop_type_display || stop.stop_type}
                              </span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              {stop.is_completed ? (
                                <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Completed</span>
                                </span>
                              ) : (
                                <button
                                  onClick={() => completeStopMutation.mutate(stop.id)}
                                  disabled={completeStopMutation.isPending}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-xs cursor-pointer"
                                >
                                  Check-In
                                </button>
                              )}
                              {canManageStops && !stop.is_completed && (
                                <button
                                  onClick={() => {
                                    if (window.confirm(`Remove stop "${stop.stop_name || stop.location_name}"?`)) {
                                      deleteStopMutation.mutate(stop.id);
                                    }
                                  }}
                                  disabled={deleteStopMutation.isPending}
                                  className="p-1 text-secondary-text hover:text-rose-600 rounded-lg hover:bg-rose-500/10 transition cursor-pointer"
                                  title="Delete stop"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div>
                            <div className="font-bold text-xs text-primary-text">{stop.stop_name || stop.location_name}</div>
                            {stop.contact_person && (
                              <div className="text-[11px] text-secondary-text mt-0.5 flex items-center space-x-2">
                                <span>Contact: {stop.contact_person}</span>
                                {stop.contact_phone && (
                                  <a href={`tel:${stop.contact_phone}`} className="text-accent font-medium hover:underline">
                                    {stop.contact_phone}
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          {stop.delivery_instructions && (
                            <p className="text-[11px] text-secondary-text bg-subtle p-2 rounded-lg border border-border-theme">
                              ℹ️ {stop.delivery_instructions}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Digital Proof of Delivery (POD) Section */}
                  <div className="pt-3 border-t border-border-theme space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <FileCheck className="h-4 w-4 text-accent" />
                        <h4 className="text-xs font-bold text-primary-text">Proof of Delivery (POD) Sign-Off</h4>
                      </div>
                      {canManageStops && selectedTrip.status !== 'cancelled' && (
                        <button
                          onClick={() => setPodModalOpen(true)}
                          className="px-2.5 py-1 bg-accent hover:bg-accent/90 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Record / Upload POD</span>
                        </button>
                      )}
                    </div>

                    {selectedTrip.proofs_of_delivery && selectedTrip.proofs_of_delivery.length > 0 ? (
                      <div className="space-y-3">
                        {selectedTrip.proofs_of_delivery.map((pod: ProofOfDelivery) => (
                          <div key={pod.id} className="p-4 rounded-2xl bg-subtle border border-border-theme space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-primary-text">Delivered to: {pod.recipient_name}</span>
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Verified POD</span>
                              </span>
                            </div>

                            <div className="text-secondary-text text-[11px]">
                              Signed: {new Date(pod.delivery_timestamp).toLocaleString('en-IN')}
                              {pod.recipient_phone && ` • Phone: ${pod.recipient_phone}`}
                            </div>

                            {pod.notes && (
                              <div className="p-2 rounded-lg bg-surface border border-border-theme text-[11px] text-primary-text">
                                Notes: {pod.notes}
                              </div>
                            )}

                            {pod.signature_data ? (
                              <div className="mt-2">
                                <span className="text-[10px] font-bold text-secondary-text block mb-1 uppercase">Recipient Digital Signature</span>
                                <div className="p-2 bg-surface rounded-xl border border-border-theme inline-block min-w-[200px]">
                                  <img
                                    src={pod.signature_data}
                                    alt={`Signature of ${pod.recipient_name}`}
                                    className="h-16 max-w-full object-contain"
                                    onError={(e) => {
                                      const target = e.currentTarget;
                                      target.style.display = 'none';
                                      const msg = target.parentElement?.querySelector('.sig-missing');
                                      if (msg) (msg as HTMLElement).style.display = 'block';
                                    }}
                                  />
                                  <span className="sig-missing text-xs text-secondary-text italic hidden">Signature unavailable</span>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2 text-xs text-secondary-text italic">Signature unavailable</div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-5 text-center bg-subtle rounded-2xl border border-border-theme">
                        <FileCheck className="h-6 w-6 text-secondary-text mx-auto mb-1.5" />
                        <p className="text-xs font-semibold text-primary-text">Awaiting Delivery Sign-Off</p>
                        <p className="text-[11px] text-secondary-text mt-0.5">
                          Assigned driver will capture recipient signature and confirm consignment upon destination arrival.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: Live Timeline */}
              {drawerTab === 'timeline' && (
                <div className="space-y-3">
                  <span className="text-xs font-bold text-primary-text">Operational Lifecycle Event Stream</span>

                  {timelineLoading ? (
                    <div className="py-8 text-center text-xs text-secondary-text">Loading trip events...</div>
                  ) : !timelineData?.events || timelineData.events.length === 0 ? (
                    <div className="p-6 text-center bg-subtle rounded-2xl border border-border-theme">
                      <History className="h-6 w-6 text-secondary-text mx-auto mb-2" />
                      <p className="text-xs font-semibold text-primary-text">No events recorded</p>
                      <p className="text-[11px] text-secondary-text mt-0.5">Events will stream here automatically as the trip progresses.</p>
                    </div>
                  ) : (
                    <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-border-theme">
                      {timelineData.events.map((evt: TripTimelineEvent, idx: number) => (
                        <div key={idx} className="relative text-xs space-y-1">
                          <span
                            className={`absolute -left-6 top-0.5 h-4 w-4 rounded-full border-2 border-surface ring-2 ${
                              evt.event_type === 'incident_reported'
                                ? 'bg-amber-500 ring-amber-500/20'
                                : evt.event_type === 'trip_completed'
                                ? 'bg-emerald-500 ring-emerald-500/20'
                                : 'bg-accent ring-accent/20'
                            }`}
                          />
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-primary-text">{evt.title}</span>
                            <span className="text-[10px] text-secondary-text">
                              {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-secondary-text text-[11px] leading-relaxed">{evt.description}</p>
                          {evt.recorded_by && (
                            <div className="text-[10px] text-secondary-text">By: {evt.recorded_by}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="border-t border-border-theme pt-4 flex space-x-2">
              <button
                onClick={() => {
                  navigate(`/map`);
                }}
                className="flex-1 py-2.5 bg-primary-text text-surface rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer hover:opacity-90"
              >
                <MapPin className="h-4 w-4" />
                <span>Track on Live Map</span>
              </button>
              <button
                onClick={() => setSelectedTrip(null)}
                className="py-2.5 px-4 border border-border-theme hover:bg-subtle text-primary-text rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incident Reporting Modal */}
      {incidentModal.open && incidentModal.trip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-border-theme">
            <div className="flex items-center space-x-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-primary-text">Report Roadside Incident</h3>
                <p className="text-xs text-secondary-text">Trip #{incidentModal.trip.trip_number} • {incidentModal.trip.vehicle_registration}</p>
              </div>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                incidentMutation.mutate({
                  id: incidentModal.trip!.id,
                  payload: incidentForm,
                });
              }}
            >
              <div>
                <label className="text-xs font-bold text-secondary-text">Incident Category</label>
                <select
                  value={incidentForm.incident_type}
                  onChange={(e) => setIncidentForm({ ...incidentForm, incident_type: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                >
                  <option value="breakdown">Mechanical Breakdown</option>
                  <option value="accident">Traffic Accident</option>
                  <option value="delay">Severe Congestion / Weather Delay</option>
                  <option value="route_block">Roadblock / Police Diversion</option>
                  <option value="checkpoint_hold">Customs / RTO Checkpoint Hold</option>
                  <option value="other">Other Operational Incident</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-secondary-text">Incident Description & Location</label>
                <textarea
                  required
                  rows={3}
                  value={incidentForm.description}
                  onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                  placeholder="Detail the mechanical failure, highway landmark, or delay cause..."
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs leading-relaxed focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-secondary-text">Estimated Delay (Hours)</label>
                <input
                  type="text"
                  value={incidentForm.estimated_delay_hours}
                  onChange={(e) => setIncidentForm({ ...incidentForm, estimated_delay_hours: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIncidentModal({ open: false, trip: null })}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={incidentMutation.isPending}
                  className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {incidentMutation.isPending ? 'Logging Incident...' : 'Log Incident & Flag Delay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Start / Complete Odometer Modal */}
      {actionModal.open && actionModal.trip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-border-theme">
            <h3 className="font-bold text-base text-primary-text">
              {actionModal.type === 'start' ? 'Start Trip Dispatch' : 'Complete Trip Delivery'}
            </h3>
            <p className="text-xs text-secondary-text">
              Trip #{actionModal.trip.trip_number} • {actionModal.trip.vehicle_registration}
            </p>

            <div>
              <label className="text-xs font-bold text-secondary-text">
                {actionModal.type === 'start' ? 'Initial Departure Odometer (km)' : 'Final Delivery Odometer (km)'}
              </label>
              <input
                type="number"
                value={odometerVal}
                onChange={(e) => setOdometerVal(parseInt(e.target.value) || 0)}
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-sm font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
              />
              <p className="text-[11px] text-secondary-text mt-1">
                {actionModal.type === 'start'
                  ? 'Must be ≥ current vehicle odometer reading.'
                  : `Must be ≥ starting trip reading (${actionModal.trip.start_odometer || 0} km).`}
              </p>
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal({ open: false, type: 'start', trip: null })}
                className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (actionModal.type === 'start') {
                    startMutation.mutate({ id: actionModal.trip!.id, odo: odometerVal });
                  } else {
                    completeMutation.mutate({ id: actionModal.trip!.id, odo: odometerVal });
                  }
                }}
                className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Record / Upload POD Modal */}
      {podModalOpen && selectedTrip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-border-theme">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-accent/10 text-accent rounded-xl border border-accent/20">
                  <FileCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-primary-text">Record Proof of Delivery</h3>
                  <p className="text-xs text-secondary-text">Trip #{selectedTrip.trip_number} • {selectedTrip.customer_name || 'Consignment'}</p>
                </div>
              </div>
              <button
                onClick={() => setPodModalOpen(false)}
                className="text-secondary-text hover:text-primary-text cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="space-y-3 text-xs"
              onSubmit={(e) => {
                e.preventDefault();
                submitPodMutation.mutate({
                  id: selectedTrip.id,
                  payload: podForm,
                });
              }}
            >
              <div>
                <label className="block font-bold text-secondary-text mb-1">Recipient / Consignee Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Anand Mahindra (Receiving Officer)"
                  value={podForm.recipient_name}
                  onChange={(e) => setPodForm({ ...podForm, recipient_name: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl text-xs focus:ring-2 focus:ring-accent font-medium focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">Recipient Phone</label>
                <input
                  type="text"
                  placeholder="+91 98765 43210"
                  value={podForm.recipient_phone}
                  onChange={(e) => setPodForm({ ...podForm, recipient_phone: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl text-xs focus:ring-2 focus:ring-accent font-mono focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">Delivery Notes / Verification</label>
                <textarea
                  rows={2}
                  placeholder="Cargo intact, container seal intact, paper challan verified..."
                  value={podForm.notes}
                  onChange={(e) => setPodForm({ ...podForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl text-xs focus:ring-2 focus:ring-accent font-medium focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">
                  Signed Delivery Challan / POD Photo (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      setPodForm((prev) => ({ ...prev, signature_data: reader.result as string }));
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="w-full text-[11px] text-secondary-text file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-subtle file:text-primary-text hover:file:bg-border-theme cursor-pointer"
                />
                {podForm.signature_data && (
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">✓ Signed POD document attached</p>
                )}
              </div>

              <div className="flex space-x-2 pt-2 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => setPodModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitPodMutation.isPending || !podForm.recipient_name}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl font-bold transition disabled:opacity-50 shadow-xs cursor-pointer"
                >
                  {submitPodMutation.isPending ? 'Recording POD...' : 'Confirm Delivery POD'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Dispatch Modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-border-theme max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <div>
                <h3 className="font-bold text-base text-primary-text">Schedule Freight Dispatch</h3>
                <p className="text-xs text-secondary-text">Allocate available vehicle, driver, and commercial corridor.</p>
              </div>
              <button onClick={() => setScheduleModalOpen(false)} className="text-secondary-text hover:text-primary-text cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({
                  ...formData,
                  status: 'assigned',
                });
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Trip Reference</label>
                  <input
                    type="text"
                    required
                    value={formData.trip_number}
                    onChange={(e) => setFormData({ ...formData, trip_number: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Customer Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Reliance Retail"
                    value={formData.customer_name}
                    onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Resource Assignment with Availability Hints */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Assign Ready Vehicle</label>
                  <select
                    value={formData.vehicle}
                    onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="">Select Ready Vehicle ({readyVehicles.length} available)...</option>
                    {allVehicles.map((v: Vehicle) => (
                      <option key={v.id} value={v.id} disabled={v.status !== 'available'}>
                        {v.registration_number} — {v.status === 'available' ? '🟢 Ready' : `(${v.status_display})`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Assign Ready Driver</label>
                  <select
                    value={formData.driver}
                    onChange={(e) => setFormData({ ...formData, driver: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="">Select Ready Driver ({readyDrivers.length} available)...</option>
                    {allDrivers.map((d: Driver) => (
                      <option key={d.id} value={d.id} disabled={d.status !== 'available'}>
                        {d.full_name} — {d.status === 'available' ? '🟢 Ready' : `(${d.status_display})`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick Preset Corridors */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-secondary-text">Commercial Corridor Preset</label>
                  <button
                    type="button"
                    onClick={() => setRoutesModalOpen(true)}
                    className="text-[11px] text-accent hover:underline font-bold flex items-center space-x-1 cursor-pointer"
                  >
                    <Compass className="w-3 h-3" />
                    <span>Manage Company Routes</span>
                  </button>
                </div>
                <select
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    // Check dynamic company routes first
                    const companyRoute = companyRoutes.find((r) => r.id === val);
                    if (companyRoute) {
                      setFormData((prev) => ({
                        ...prev,
                        origin_name: companyRoute.origin_name,
                        origin_lat: String(companyRoute.origin_lat),
                        origin_lng: String(companyRoute.origin_lng),
                        destination_name: companyRoute.destination_name,
                        destination_lat: String(companyRoute.destination_lat),
                        destination_lng: String(companyRoute.destination_lng),
                        distance_km: String(companyRoute.distance_km || ''),
                      }));
                      return;
                    }
                    // Fallback to static presets
                    const p = PRESET_CORRIDORS.find((c) => c.name === val);
                    if (p) {
                      setFormData((prev) => ({
                        ...prev,
                        origin_name: p.origin_name,
                        origin_lat: p.origin_lat,
                        origin_lng: p.origin_lng,
                        destination_name: p.destination_name,
                        destination_lat: p.destination_lat,
                        destination_lng: p.destination_lng,
                      }));
                    }
                  }}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme text-xs bg-subtle text-primary-text font-medium focus:ring-2 focus:ring-accent focus:outline-hidden"
                >
                  <option value="">Select Commercial Corridor Preset (or enter custom hubs)...</option>
                  {companyRoutes.length > 0 && (
                    <optgroup label="🏢 Company Commercial Corridors">
                      {companyRoutes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.code ? `[${r.code}] ` : ''}{r.name} ({r.distance_km} km)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="🌐 Standard Highway Corridors">
                    {PRESET_CORRIDORS.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Origin Hub</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. JNPT Port, Mumbai"
                    value={formData.origin_name}
                    onChange={(e) => setFormData({ ...formData, origin_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Destination Hub</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ICD Tughlakabad, Delhi"
                    value={formData.destination_name}
                    onChange={(e) => setFormData({ ...formData, destination_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Automated OSRM Route Estimation Button & Card */}
              <div className="p-3 bg-subtle rounded-2xl border border-border-theme space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-primary-text">
                    <Route className="h-4 w-4 text-accent" />
                    <span>OSRM Distance & Duration Engine</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleEstimateRoute}
                    disabled={estimatingRoute}
                    className="px-3 py-1.5 bg-accent hover:bg-accent/90 text-white rounded-lg text-xs font-bold transition flex items-center space-x-1 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Navigation className={`h-3.5 w-3.5 ${estimatingRoute ? 'animate-spin' : ''}`} />
                    <span>{estimatingRoute ? 'Routing...' : 'Calculate Route'}</span>
                  </button>
                </div>
                {routeEstimationResult && (
                  <div className="text-[11px] text-secondary-text flex items-center justify-between pt-1 border-t border-border-theme">
                    <span>
                      Road Distance: <strong className="text-primary-text">{routeEstimationResult.distance_km} km</strong> •
                      Drive Time: ~<strong className="text-primary-text">{routeEstimationResult.duration_hours} hrs</strong>
                    </span>
                    <span className="text-[10px] uppercase font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-full border border-accent/20">
                      {routeEstimationResult.service}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Scheduled Departure</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduled_departure}
                    onChange={(e) => setFormData({ ...formData, scheduled_departure: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Scheduled Arrival</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduled_arrival}
                    onChange={(e) => setFormData({ ...formData, scheduled_arrival: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Distance (km)</label>
                  <input
                    type="text"
                    value={formData.distance_km}
                    onChange={(e) => setFormData({ ...formData, distance_km: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Cargo (MT)</label>
                  <input
                    type="text"
                    value={formData.cargo_weight_tonnes}
                    onChange={(e) => setFormData({ ...formData, cargo_weight_tonnes: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Freight Revenue (₹)</label>
                  <input
                    type="text"
                    value={formData.revenue}
                    onChange={(e) => setFormData({ ...formData, revenue: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {createMutation.isPending ? 'Allocating Resources...' : 'Dispatch Corridor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Intermediate Route Stop Modal */}
      {newStopModalOpen && selectedTrip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-border-theme">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <div>
                <h3 className="font-bold text-base text-primary-text">Add Route Stop</h3>
                <p className="text-xs text-secondary-text">Trip #{selectedTrip.trip_number} • Transit Corridor</p>
              </div>
              <button onClick={() => setNewStopModalOpen(false)} className="text-secondary-text hover:text-primary-text cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                addStopMutation.mutate({
                  trip: selectedTrip.id,
                  stop_order: (selectedTrip.stops?.length || 0) + 1,
                  stop_sequence: (selectedTrip.stops?.length || 0) + 1,
                  stop_name: newStopForm.location_name,
                  location_name: newStopForm.location_name,
                  latitude: parseFloat(newStopForm.latitude) || 19.0760,
                  longitude: parseFloat(newStopForm.longitude) || 72.8774,
                  stop_type: newStopForm.stop_type === 'delivery' ? 'dropoff' : newStopForm.stop_type,
                  planned_arrival: newStopForm.planned_arrival ? new Date(newStopForm.planned_arrival).toISOString() : null,
                  contact_person: newStopForm.contact_person,
                  contact_phone: newStopForm.contact_phone,
                  delivery_instructions: newStopForm.delivery_instructions,
                });
              }}
            >
              <div>
                <label className="text-xs font-bold text-secondary-text">Location / Stop Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Surat Highway Checkpoint"
                  value={newStopForm.location_name}
                  onChange={(e) => setNewStopForm({ ...newStopForm, location_name: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Stop Type</label>
                  <select
                    value={newStopForm.stop_type}
                    onChange={(e) => setNewStopForm({ ...newStopForm, stop_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="checkpoint">Checkpoint / Toll</option>
                    <option value="pickup">Mid-Route Pickup</option>
                    <option value="dropoff">Drop-off / Unload</option>
                    <option value="rest">Driver Rest / Meal</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Planned Arrival</label>
                  <input
                    type="datetime-local"
                    value={newStopForm.planned_arrival}
                    onChange={(e) => setNewStopForm({ ...newStopForm, planned_arrival: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Contact Person</label>
                  <input
                    type="text"
                    placeholder="Site Manager"
                    value={newStopForm.contact_person}
                    onChange={(e) => setNewStopForm({ ...newStopForm, contact_person: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Contact Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={newStopForm.contact_phone}
                    onChange={(e) => setNewStopForm({ ...newStopForm, contact_phone: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-secondary-text">Instructions / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Gate pass requirements, unloading bay info..."
                  value={newStopForm.delivery_instructions}
                  onChange={(e) => setNewStopForm({ ...newStopForm, delivery_instructions: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewStopModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addStopMutation.isPending}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {addStopMutation.isPending ? 'Attaching Stop...' : 'Attach Stop to Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Commercial Corridors & Company Routes Modal */}
      <RouteManagementModal
        isOpen={routesModalOpen}
        onClose={() => setRoutesModalOpen(false)}
        onSelectRoute={(route) => {
          setFormData((prev) => ({
            ...prev,
            origin_name: route.origin_name,
            origin_lat: String(route.origin_lat),
            origin_lng: String(route.origin_lng),
            destination_name: route.destination_name,
            destination_lat: String(route.destination_lat),
            destination_lng: String(route.destination_lng),
            distance_km: String(route.distance_km || ''),
          }));
          setScheduleModalOpen(true);
        }}
      />
    </div>
  );
};
