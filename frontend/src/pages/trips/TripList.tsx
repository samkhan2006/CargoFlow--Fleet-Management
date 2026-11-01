import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { tripsApi, fleetApi } from '../../api/services';
import type { Trip, Vehicle, Driver, RouteStop, TripTimelineEvent, ProofOfDelivery } from '../../types';
import {
  Plus, Search, Play, CheckCircle, AlertTriangle,
  MapPin, Clock, Truck, User, ArrowRight, Eye, X,
  ShieldAlert, Navigation, Route, FileCheck, Phone,
  CheckCircle2, History, Trash2
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { useAuth } from '../../context/AuthContext';
import { TableSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { StatusBadge } from '../../components/common/Badge';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n';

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
      origin_lng: '88.2975',
      destination_name: 'Fatuha Container Depot, Patna',
      destination_lat: '25.5126',
      destination_lng: '85.3117',
    },
  ];

  const [formData, setFormData] = useState({
    trip_number: `TRIP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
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

  // Queries
  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripsApi.getTrips(),
    refetchInterval: 15000,
  });

  // Timeline Query for Drawer
  const { data: timelineData, isLoading: timelineLoading } = useQuery({
    queryKey: ['trip-timeline', selectedTrip?.id],
    queryFn: () => (selectedTrip ? tripsApi.getTimeline(selectedTrip.id) : null),
    enabled: !!selectedTrip,
  });

  const { data: allVehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => fleetApi.getVehicles(),
  });

  const { data: allDrivers = [] } = useQuery({
    queryKey: ['drivers'],
    queryFn: () => fleetApi.getDrivers(),
  });

  // Available resources for dispatch
  const readyVehicles = allVehicles.filter((v: Vehicle) => v.status === 'available');
  const readyDrivers = allDrivers.filter((d: Driver) => d.status === 'available');

  // Mutations
  const createMutation = useMutation({
    mutationFn: tripsApi.createTrip,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setScheduleModalOpen(false);
      success('Trip scheduled successfully', 'Resources allocated and dispatch record created.');
      setFormData({
        trip_number: `TRIP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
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
      success('Incident Reported', 'Trip status flagged as delayed and incident logged.');
    },
    onError: (err: any) => {
      error('Failed to log incident', err.response?.data?.detail || 'Validation error.');
    },
  });

  const submitPodMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => tripsApi.submitProofOfDelivery(id, payload),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip-timeline', selectedTrip?.id] });
      setPodModalOpen(false);
      setPodForm({ recipient_name: '', recipient_phone: '', notes: '', signature_data: '' });
      if (selectedTrip) {
        setSelectedTrip({
          ...selectedTrip,
          proofs_of_delivery: [...(selectedTrip.proofs_of_delivery || []), data],
        });
      }
      success('Proof of Delivery Recorded', 'Consignment sign-off documented successfully.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || 'Failed to record Proof of Delivery.';
      error('POD Error', msg);
    },
  });

  const handleEstimateRoute = async () => {
    const oLat = parseFloat(formData.origin_lat);
    const oLng = parseFloat(formData.origin_lng);
    const dLat = parseFloat(formData.destination_lat);
    const dLng = parseFloat(formData.destination_lng);

    if (isNaN(oLat) || isNaN(oLng) || isNaN(dLat) || isNaN(dLng)) {
      error('Invalid coordinates', 'Please ensure origin and destination coordinates are valid numbers.');
      return;
    }

    try {
      setEstimatingRoute(true);
      const res = await tripsApi.estimateRoute([
        { lat: oLat, lng: oLng },
        { lat: dLat, lng: dLng },
      ]);
      const dist = res.distance_km ?? res.estimated_distance_km ?? 0;
      const dur = res.duration_hours ?? res.estimated_duration_hours ?? 0;
      const srv = res.service_used ?? res.source ?? 'Routing Engine';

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

      // Optionally adjust scheduled arrival if departure is set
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
      {/* Top Banner / Breadcrumb & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>{t('trips:trips_title')}</span>
            <span>/</span>
            <span className="text-slate-700">{t('trips:trips_title')}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('trips:trips_title')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('trips:trips_subtitle')}
          </p>
        </div>

        <button
          onClick={() => setScheduleModalOpen(true)}
          className="inline-flex items-center px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          {t('trips:new_trip')}
        </button>
      </div>

      {/* Operational KPI Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: '', label: t('common:all'), count: totalTrips, color: 'text-slate-800', bg: 'bg-slate-100' },
          { key: 'in_progress', label: t('trips:statuses.in_transit'), count: inProgressCount, color: 'text-blue-700', bg: 'bg-blue-50' },
          { key: 'assigned', label: t('trips:statuses.scheduled'), count: assignedCount, color: 'text-indigo-700', bg: 'bg-indigo-50' },
          { key: 'delayed', label: t('trips:statuses.delayed', 'Delayed'), count: delayedCount, color: 'text-amber-700', bg: 'bg-amber-50' },
          { key: 'completed', label: t('trips:statuses.completed'), count: completedCount, color: 'text-emerald-700', bg: 'bg-emerald-50' },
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
                  ? 'bg-white border-teal-500 shadow-xs ring-2 ring-teal-500/10'
                  : 'bg-white/70 hover:bg-white border-slate-200/80 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{tab.label}</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${tab.bg} ${tab.color}`}>
                  {tab.count}
                </span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1">{tab.count}</div>
            </button>
          );
        })}
      </div>

      {/* Search & Utility Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search trip #, vehicle, driver, customer, or city..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2 text-xs text-slate-500 w-full sm:w-auto justify-end">
          <span>
            Showing <strong className="text-slate-800">{filteredTrips.length}</strong> of{' '}
            <strong className="text-slate-800">{totalTrips}</strong> dispatches
          </span>
        </div>
      </div>

      {/* Trips Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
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
              <thead className="bg-slate-50/80 text-slate-500 uppercase font-bold text-[10px] tracking-wider border-b border-slate-100">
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
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedTrips.map((trip: Trip) => (
                  <tr key={trip.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="font-mono font-bold text-slate-900 hover:text-teal-600 transition text-left cursor-pointer flex items-center space-x-1"
                      >
                        <span>{trip.trip_number}</span>
                        <Eye className="h-3 w-3 text-slate-400 opacity-60" />
                      </button>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Dep: {formatDate(trip.scheduled_departure, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center space-x-1.5 font-semibold text-slate-900">
                        <span className="truncate max-w-[130px]">{trip.origin_name}</span>
                        <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[130px]">{trip.destination_name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Distance: <strong className="font-mono">{trip.distance_km} km</strong>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-mono font-bold text-slate-800">{trip.vehicle_registration}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-800">{trip.driver_name || 'Unassigned'}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{trip.customer_name || 'Standard Logistics'}</div>
                      <div className="font-mono font-bold text-emerald-700 text-[11px]">
                        ₹{parseFloat(String(trip.revenue || 0)).toLocaleString('en-IN')}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <StatusBadge status={trip.status} label={trip.status_display} />
                      {trip.status === 'delayed' && trip.delay_reason && (
                        <div className="text-[10px] text-amber-700 font-medium truncate max-w-[150px] mt-0.5" title={trip.delay_reason}>
                          ⚠️ {trip.delay_reason}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="inline-flex items-center px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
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
                          className="inline-flex items-center px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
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
          <div className="border-t border-slate-100 p-4">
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-end animate-in fade-in duration-200">
          <div className="bg-white h-full max-w-xl w-full shadow-2xl p-6 overflow-y-auto space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-lg font-bold text-slate-900">{selectedTrip.trip_number}</span>
                    <StatusBadge status={selectedTrip.status} label={selectedTrip.status_display} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Customer: {selectedTrip.customer_name || 'Direct Freight'}</p>
                </div>
                <button
                  onClick={() => setSelectedTrip(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Navigation Tabs */}
              <div className="flex border-b border-slate-200">
                <button
                  onClick={() => setDrawerTab('overview')}
                  className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 ${
                    drawerTab === 'overview'
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Overview
                </button>
                <button
                  onClick={() => setDrawerTab('stops')}
                  className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 flex items-center space-x-1.5 ${
                    drawerTab === 'stops'
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>Route Stops & POD</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600">
                    {selectedTrip.stops?.length || 0}
                  </span>
                </button>
                <button
                  onClick={() => setDrawerTab('timeline')}
                  className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 flex items-center space-x-1.5 ${
                    drawerTab === 'timeline'
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>Live Timeline</span>
                  {timelineData?.events && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-teal-50 text-teal-700">
                      {timelineData.events.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Tab 1: Overview */}
              {drawerTab === 'overview' && (
                <div className="space-y-4">
                  {/* Route Corridor Card */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Transport Corridor</div>
                    <div className="flex items-center space-x-3">
                      <div className="flex flex-col items-center">
                        <span className="h-3 w-3 rounded-full bg-teal-500 ring-2 ring-teal-100" />
                        <span className="h-8 w-0.5 bg-slate-300 my-0.5" />
                        <span className="h-3 w-3 rounded-full bg-slate-700 ring-2 ring-slate-100" />
                      </div>
                      <div className="flex-1 space-y-3 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase font-semibold">Origin Hub</div>
                          <div className="font-bold text-slate-900">{selectedTrip.origin_name}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase font-semibold">Destination Hub</div>
                          <div className="font-bold text-slate-900">{selectedTrip.destination_name}</div>
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/60 flex justify-between text-xs text-slate-600">
                      <span>Planned Distance: <strong>{selectedTrip.distance_km} km</strong></span>
                      <span>Freight: <strong className="text-emerald-700">₹{parseFloat(String(selectedTrip.revenue || 0)).toLocaleString('en-IN')}</strong></span>
                    </div>
                  </div>

                  {/* Resource Allocation */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-1">
                      <div className="flex items-center space-x-1.5 text-xs text-slate-400">
                        <Truck className="h-3.5 w-3.5 text-slate-500" />
                        <span>Assigned Vehicle</span>
                      </div>
                      <div className="font-mono font-bold text-slate-900 text-sm">{selectedTrip.vehicle_registration}</div>
                    </div>

                    <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-1">
                      <div className="flex items-center space-x-1.5 text-xs text-slate-400">
                        <User className="h-3.5 w-3.5 text-slate-500" />
                        <span>Assigned Driver</span>
                      </div>
                      <div className="font-semibold text-slate-900 text-sm flex items-center justify-between">
                        <span>{selectedTrip.driver_name}</span>
                        {selectedTrip.driver_phone && (
                          <a
                            href={`tel:${selectedTrip.driver_phone}`}
                            className="p-1 hover:bg-slate-100 text-teal-600 rounded"
                            title="Call Driver"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cargo Details */}
                  <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-1 text-xs">
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Cargo Manifest</span>
                    <div className="font-semibold text-slate-800">
                      {selectedTrip.cargo_description || 'General commercial freight palletised'}
                    </div>
                    <div className="text-slate-500 text-[11px]">
                      Gross Weight: <strong>{selectedTrip.cargo_weight_tonnes} MT</strong> • Ref: {selectedTrip.customer_reference || 'N/A'}
                    </div>
                  </div>

                  {/* Odometer & Timeline */}
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2.5 text-xs">
                    <div className="font-bold text-slate-800 text-xs flex items-center space-x-1.5">
                      <Clock className="h-4 w-4 text-slate-500" />
                      <span>Execution Timeline</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-slate-600 pt-1">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Scheduled Dep</span>
                        <span className="font-semibold">{new Date(selectedTrip.scheduled_departure).toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Scheduled Arr</span>
                        <span className="font-semibold">{new Date(selectedTrip.scheduled_arrival).toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Start Odometer</span>
                        <span className="font-mono font-bold">{selectedTrip.start_odometer ? `${selectedTrip.start_odometer} km` : '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">End Odometer</span>
                        <span className="font-mono font-bold">{selectedTrip.end_odometer ? `${selectedTrip.end_odometer} km` : '—'}</span>
                      </div>
                    </div>
                    {selectedTrip.delay_reason && (
                      <div className="mt-2 p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs">
                        <div className="font-bold flex items-center space-x-1">
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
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
                    <span className="text-xs font-bold text-slate-700">Intermediate Corridor Stops</span>
                    <button
                      onClick={() => setNewStopModalOpen(true)}
                      className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center space-x-1"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Stop</span>
                    </button>
                  </div>

                  {(!selectedTrip.stops || selectedTrip.stops.length === 0) ? (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200/60">
                      <Route className="h-6 w-6 text-slate-400 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-slate-700">Direct Express Corridor</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">No intermediate pickup, dropoff, or checkpoint stops registered.</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedTrip.stops.map((stop: RouteStop, index: number) => (
                        <div
                          key={stop.id}
                          className={`p-3.5 rounded-2xl border transition space-y-2 ${
                            stop.is_completed
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center space-x-2">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                #{stop.stop_order ?? stop.stop_sequence ?? (index + 1)}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                  stop.stop_type === 'pickup'
                                    ? 'bg-blue-100 text-blue-700'
                                    : (stop.stop_type === 'dropoff' || stop.stop_type === 'delivery')
                                    ? 'bg-teal-100 text-teal-700'
                                    : stop.stop_type === 'checkpoint'
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-purple-100 text-purple-700'
                                }`}
                              >
                                {stop.stop_type_display || stop.stop_type}
                              </span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              {stop.is_completed ? (
                                <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700">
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
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                                  title="Delete stop"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div>
                            <div className="font-bold text-xs text-slate-900">{stop.stop_name || stop.location_name}</div>
                            {stop.contact_person && (
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center space-x-2">
                                <span>Contact: {stop.contact_person}</span>
                                {stop.contact_phone && (
                                  <a href={`tel:${stop.contact_phone}`} className="text-teal-600 font-medium hover:underline">
                                    {stop.contact_phone}
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          {stop.delivery_instructions && (
                            <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                              ℹ️ {stop.delivery_instructions}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Digital Proof of Delivery (POD) Section */}
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <FileCheck className="h-4 w-4 text-teal-600" />
                        <h4 className="text-xs font-bold text-slate-900">Proof of Delivery (POD) Sign-Off</h4>
                      </div>
                      {canManageStops && selectedTrip.status !== 'cancelled' && (
                        <button
                          onClick={() => setPodModalOpen(true)}
                          className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Record / Upload POD</span>
                        </button>
                      )}
                    </div>

                    {selectedTrip.proofs_of_delivery && selectedTrip.proofs_of_delivery.length > 0 ? (
                      <div className="space-y-3">
                        {selectedTrip.proofs_of_delivery.map((pod: ProofOfDelivery) => (
                          <div key={pod.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">Delivered to: {pod.recipient_name}</span>
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Verified POD</span>
                              </span>
                            </div>

                            <div className="text-slate-500 text-[11px]">
                              Signed: {new Date(pod.delivery_timestamp).toLocaleString('en-IN')}
                              {pod.recipient_phone && ` • Phone: ${pod.recipient_phone}`}
                            </div>

                            {pod.notes && (
                              <div className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700">
                                Notes: {pod.notes}
                              </div>
                            )}

                            {pod.signature_data ? (
                              <div className="mt-2">
                                <span className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Recipient Digital Signature</span>
                                <div className="p-2 bg-white rounded-xl border border-slate-200 inline-block min-w-[200px]">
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
                                  <span className="sig-missing text-xs text-slate-400 italic hidden">Signature unavailable</span>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2 text-xs text-slate-400 italic">Signature unavailable</div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-5 text-center bg-slate-50 rounded-2xl border border-slate-200/60">
                        <FileCheck className="h-6 w-6 text-slate-400 mx-auto mb-1.5" />
                        <p className="text-xs font-semibold text-slate-700">Awaiting Delivery Sign-Off</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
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
                  <span className="text-xs font-bold text-slate-700">Operational Lifecycle Event Stream</span>

                  {timelineLoading ? (
                    <div className="py-8 text-center text-xs text-slate-400">Loading trip events...</div>
                  ) : !timelineData?.events || timelineData.events.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200/60">
                      <History className="h-6 w-6 text-slate-400 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-slate-700">No events recorded</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Events will stream here automatically as the trip progresses.</p>
                    </div>
                  ) : (
                    <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                      {timelineData.events.map((evt: TripTimelineEvent, idx: number) => (
                        <div key={idx} className="relative text-xs space-y-1">
                          <span
                            className={`absolute -left-6 top-0.5 h-4 w-4 rounded-full border-2 border-white ring-2 ${
                              evt.event_type === 'incident_reported'
                                ? 'bg-amber-500 ring-amber-100'
                                : evt.event_type === 'trip_completed'
                                ? 'bg-emerald-500 ring-emerald-100'
                                : 'bg-teal-500 ring-teal-100'
                            }`}
                          />
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{evt.title}</span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-slate-600 text-[11px] leading-relaxed">{evt.description}</p>
                          {evt.recorded_by && (
                            <div className="text-[10px] text-slate-400">By: {evt.recorded_by}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="border-t border-slate-100 pt-4 flex space-x-2">
              <button
                onClick={() => {
                  navigate(`/map`);
                }}
                className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                <span>Track on Live Map</span>
              </button>
              <button
                onClick={() => setSelectedTrip(null)}
                className="py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incident Reporting Modal */}
      {incidentModal.open && incidentModal.trip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-100">
            <div className="flex items-center space-x-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Report Roadside Incident</h3>
                <p className="text-xs text-slate-500">Trip #{incidentModal.trip.trip_number} • {incidentModal.trip.vehicle_registration}</p>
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
                <label className="text-xs font-bold text-slate-700">Incident Category</label>
                <select
                  value={incidentForm.incident_type}
                  onChange={(e) => setIncidentForm({ ...incidentForm, incident_type: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                <label className="text-xs font-bold text-slate-700">Incident Description & Location</label>
                <textarea
                  required
                  rows={3}
                  value={incidentForm.description}
                  onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                  placeholder="Detail the mechanical failure, highway landmark, or delay cause..."
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs leading-relaxed"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Estimated Delay (Hours)</label>
                <input
                  type="text"
                  value={incidentForm.estimated_delay_hours}
                  onChange={(e) => setIncidentForm({ ...incidentForm, estimated_delay_hours: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIncidentModal({ open: false, trip: null })}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-slate-100">
            <h3 className="font-bold text-base text-slate-900">
              {actionModal.type === 'start' ? 'Start Trip Dispatch' : 'Complete Trip Delivery'}
            </h3>
            <p className="text-xs text-slate-500">
              Trip #{actionModal.trip.trip_number} • {actionModal.trip.vehicle_registration}
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700">
                {actionModal.type === 'start' ? 'Initial Departure Odometer (km)' : 'Final Delivery Odometer (km)'}
              </label>
              <input
                type="number"
                value={odometerVal}
                onChange={(e) => setOdometerVal(parseInt(e.target.value) || 0)}
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {actionModal.type === 'start'
                  ? 'Must be ≥ current vehicle odometer reading.'
                  : `Must be ≥ starting trip reading (${actionModal.trip.start_odometer || 0} km).`}
              </p>
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal({ open: false, type: 'start', trip: null })}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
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
                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Record / Upload POD Modal */}
      {podModalOpen && selectedTrip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-teal-50 text-teal-700 rounded-xl border border-teal-200">
                  <FileCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Record Proof of Delivery</h3>
                  <p className="text-xs text-slate-500">Trip #{selectedTrip.trip_number} • {selectedTrip.customer_name || 'Consignment'}</p>
                </div>
              </div>
              <button
                onClick={() => setPodModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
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
                <label className="block font-bold text-slate-700 mb-1">Recipient / Consignee Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Anand Mahindra (Receiving Officer)"
                  value={podForm.recipient_name}
                  onChange={(e) => setPodForm({ ...podForm, recipient_name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Recipient Phone</label>
                <input
                  type="text"
                  placeholder="+91 98765 43210"
                  value={podForm.recipient_phone}
                  onChange={(e) => setPodForm({ ...podForm, recipient_phone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Delivery Notes / Verification</label>
                <textarea
                  rows={2}
                  placeholder="Cargo intact, container seal intact, paper challan verified..."
                  value={podForm.notes}
                  onChange={(e) => setPodForm({ ...podForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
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
                  className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                />
                {podForm.signature_data && (
                  <p className="text-[10px] text-emerald-600 font-bold mt-1">✓ Signed POD document attached</p>
                )}
              </div>

              <div className="flex space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPodModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitPodMutation.isPending || !podForm.recipient_name}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition disabled:opacity-50 shadow-xs cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Schedule Freight Dispatch</h3>
                <p className="text-xs text-slate-500">Allocate available vehicle, driver, and commercial corridor.</p>
              </div>
              <button onClick={() => setScheduleModalOpen(false)} className="text-slate-400 hover:text-slate-600">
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
                  <label className="text-xs font-bold text-slate-700">Trip Reference</label>
                  <input
                    type="text"
                    required
                    value={formData.trip_number}
                    onChange={(e) => setFormData({ ...formData, trip_number: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Customer Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Reliance Retail"
                    value={formData.customer_name}
                    onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Resource Assignment with Availability Hints */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Assign Ready Vehicle</label>
                  <select
                    value={formData.vehicle}
                    onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                  <label className="text-xs font-bold text-slate-700">Assign Ready Driver</label>
                  <select
                    value={formData.driver}
                    onChange={(e) => setFormData({ ...formData, driver: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                <label className="text-xs font-bold text-slate-700">Quick Corridor Preset</label>
                <select
                  onChange={(e) => {
                    const p = PRESET_CORRIDORS.find((c) => c.name === e.target.value);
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
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 font-medium"
                >
                  <option value="">Select Popular Commercial Corridor (or enter custom hubs)...</option>
                  {PRESET_CORRIDORS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Origin Hub</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. JNPT Port, Mumbai"
                    value={formData.origin_name}
                    onChange={(e) => setFormData({ ...formData, origin_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Destination Hub</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ICD Tughlakabad, Delhi"
                    value={formData.destination_name}
                    onChange={(e) => setFormData({ ...formData, destination_name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Automated OSRM Route Estimation Button & Card */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-800">
                    <Route className="h-4 w-4 text-teal-600" />
                    <span>OSRM Distance & Duration Engine</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleEstimateRoute}
                    disabled={estimatingRoute}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition flex items-center space-x-1 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Navigation className={`h-3.5 w-3.5 ${estimatingRoute ? 'animate-spin' : ''}`} />
                    <span>{estimatingRoute ? 'Routing...' : 'Calculate Route'}</span>
                  </button>
                </div>
                {routeEstimationResult && (
                  <div className="text-[11px] text-slate-600 flex items-center justify-between pt-1 border-t border-slate-200/60">
                    <span>
                      Road Distance: <strong className="text-slate-900">{routeEstimationResult.distance_km} km</strong> •
                      Drive Time: ~<strong className="text-slate-900">{routeEstimationResult.duration_hours} hrs</strong>
                    </span>
                    <span className="text-[10px] uppercase font-bold text-teal-700 bg-teal-100/70 px-2 py-0.5 rounded-full">
                      {routeEstimationResult.service}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Scheduled Departure</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduled_departure}
                    onChange={(e) => setFormData({ ...formData, scheduled_departure: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Scheduled Arrival</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduled_arrival}
                    onChange={(e) => setFormData({ ...formData, scheduled_arrival: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Distance (km)</label>
                  <input
                    type="text"
                    value={formData.distance_km}
                    onChange={(e) => setFormData({ ...formData, distance_km: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Cargo (MT)</label>
                  <input
                    type="text"
                    value={formData.cargo_weight_tonnes}
                    onChange={(e) => setFormData({ ...formData, cargo_weight_tonnes: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Freight Revenue (₹)</label>
                  <input
                    type="text"
                    value={formData.revenue}
                    onChange={(e) => setFormData({ ...formData, revenue: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Add Route Stop</h3>
                <p className="text-xs text-slate-500">Trip #{selectedTrip.trip_number} • Transit Corridor</p>
              </div>
              <button onClick={() => setNewStopModalOpen(false)} className="text-slate-400 hover:text-slate-600">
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
                <label className="text-xs font-bold text-slate-700">Location / Stop Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Surat Highway Checkpoint"
                  value={newStopForm.location_name}
                  onChange={(e) => setNewStopForm({ ...newStopForm, location_name: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Stop Type</label>
                  <select
                    value={newStopForm.stop_type}
                    onChange={(e) => setNewStopForm({ ...newStopForm, stop_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="checkpoint">Checkpoint / Toll</option>
                    <option value="pickup">Mid-Route Pickup</option>
                    <option value="dropoff">Drop-off / Unload</option>
                    <option value="rest">Driver Rest / Meal</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Planned Arrival</label>
                  <input
                    type="datetime-local"
                    value={newStopForm.planned_arrival}
                    onChange={(e) => setNewStopForm({ ...newStopForm, planned_arrival: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">Contact Person</label>
                  <input
                    type="text"
                    placeholder="Site Manager"
                    value={newStopForm.contact_person}
                    onChange={(e) => setNewStopForm({ ...newStopForm, contact_person: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">Contact Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={newStopForm.contact_phone}
                    onChange={(e) => setNewStopForm({ ...newStopForm, contact_phone: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Instructions / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Gate pass requirements, unloading bay info..."
                  value={newStopForm.delivery_instructions}
                  onChange={(e) => setNewStopForm({ ...newStopForm, delivery_instructions: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewStopModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addStopMutation.isPending}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {addStopMutation.isPending ? 'Attaching Stop...' : 'Attach Stop to Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
