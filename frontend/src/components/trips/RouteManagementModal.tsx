import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { routesApi } from '../../api/services';
import type { CompanyRouteItem, RouteWaypoint } from '../../types';
import { useToast } from '../common/Toast';
import { Button } from '../common/Button';
import { useAuth } from '../../context/AuthContext';
import {
  Compass, MapPin, Route, Plus, Trash2, Pencil, Navigation,
  Clock, ArrowRight, X, AlertTriangle
} from 'lucide-react';

interface RouteManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRoute?: (route: CompanyRouteItem) => void;
}

export const RouteManagementModal: React.FC<RouteManagementModalProps> = ({
  isOpen,
  onClose,
  onSelectRoute,
}) => {
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const { company } = useAuth();

  const [view, setView] = useState<'list' | 'create' | 'edit'>('list');
  const [editingRoute, setEditingRoute] = useState<CompanyRouteItem | null>(null);
  const [deletingRoute, setDeletingRoute] = useState<CompanyRouteItem | null>(null);
  const [softDelete, setSoftDelete] = useState(false);
  const [isEstimating, setIsEstimating] = useState(false);

  // Form State
  const [form, setForm] = useState<{
    name: string;
    code: string;
    origin_name: string;
    origin_city: string;
    origin_state: string;
    origin_lat: string;
    origin_lng: string;
    destination_name: string;
    destination_city: string;
    destination_state: string;
    destination_lat: string;
    destination_lng: string;
    distance_km: string;
    estimated_duration_hours: string;
    route_notes: string;
    is_active: boolean;
    stops: RouteWaypoint[];
  }>({
    name: '',
    code: '',
    origin_name: '',
    origin_city: '',
    origin_state: '',
    origin_lat: '',
    origin_lng: '',
    destination_name: '',
    destination_city: '',
    destination_state: '',
    destination_lat: '',
    destination_lng: '',
    distance_km: '',
    estimated_duration_hours: '',
    route_notes: '',
    is_active: true,
    stops: [],
  });

  const { data: routes = [], isLoading } = useQuery<CompanyRouteItem[]>({
    queryKey: ['companyRoutes'],
    queryFn: () => routesApi.getRoutes(),
    enabled: isOpen,
  });

  const resetForm = () => {
    setForm({
      name: '',
      code: '',
      origin_name: '',
      origin_city: '',
      origin_state: '',
      origin_lat: '',
      origin_lng: '',
      destination_name: '',
      destination_city: '',
      destination_state: '',
      destination_lat: '',
      destination_lng: '',
      distance_km: '',
      estimated_duration_hours: '',
      route_notes: '',
      is_active: true,
      stops: [],
    });
    setEditingRoute(null);
    setView('list');
  };

  const handleStartCreate = () => {
    resetForm();
    setView('create');
  };

  const handleStartEdit = (route: CompanyRouteItem) => {
    setEditingRoute(route);
    setForm({
      name: route.name,
      code: route.code || '',
      origin_name: route.origin_name,
      origin_city: route.origin_city || '',
      origin_state: route.origin_state || '',
      origin_lat: String(route.origin_lat),
      origin_lng: String(route.origin_lng),
      destination_name: route.destination_name,
      destination_city: route.destination_city || '',
      destination_state: route.destination_state || '',
      destination_lat: String(route.destination_lat),
      destination_lng: String(route.destination_lng),
      distance_km: String(route.distance_km || ''),
      estimated_duration_hours: String(route.estimated_duration_hours || ''),
      route_notes: route.route_notes || '',
      is_active: route.is_active,
      stops: route.stops ? [...route.stops] : [],
    });
    setView('edit');
  };

  const addWaypoint = () => {
    setForm((prev) => ({
      ...prev,
      stops: [
        ...prev.stops,
        {
          name: '',
          stop_type: 'checkpoint',
          lat: 0,
          lng: 0,
        },
      ],
    }));
  };

  const updateWaypoint = (index: number, key: keyof RouteWaypoint, value: any) => {
    setForm((prev) => {
      const updated = [...prev.stops];
      updated[index] = { ...updated[index], [key]: value };
      return { ...prev, stops: updated };
    });
  };

  const removeWaypoint = (index: number) => {
    setForm((prev) => {
      const updated = prev.stops.filter((_, i) => i !== index);
      const reordered = updated.map((s, idx) => ({ ...s, stop_order: idx + 1 }));
      return { ...prev, stops: reordered };
    });
  };

  // Automated Distance & Duration Calculation
  const handleCalculateRoute = async () => {
    if (!form.origin_lat || !form.origin_lng || !form.destination_lat || !form.destination_lng) {
      error('Coordinates Required', 'Please enter valid origin and destination coordinates to estimate the route.');
      return;
    }

    const points: [number, number][] = [
      [parseFloat(form.origin_lat), parseFloat(form.origin_lng)],
      ...form.stops.filter((s) => s.lat && s.lng).map((s) => [s.lat, s.lng] as [number, number]),
      [parseFloat(form.destination_lat), parseFloat(form.destination_lng)],
    ];

    setIsEstimating(true);
    try {
      const result = await routesApi.estimateRoute(points);
      const dist = result.distance_km || 0;
      const dur = result.duration_hours || 0;

      setForm((prev) => ({
        ...prev,
        distance_km: dist.toFixed(2),
        estimated_duration_hours: dur.toFixed(2),
      }));

      success(
        'Route Calculated',
        `Road distance: ${dist.toFixed(1)} km • Est. transit time: ~${dur.toFixed(1)} hrs (${points.length} waypoints via ${result.service || 'OSRM'})`
      );
    } catch (err: any) {
      error('Calculation Failed', err.response?.data?.detail || 'Unable to calculate road distance.');
    } finally {
      setIsEstimating(false);
    }
  };

  // Create Mutation
  const createMutation = useMutation({
    mutationFn: (payload: any) => routesApi.createRoute(payload),
    onSuccess: (newRoute) => {
      queryClient.invalidateQueries({ queryKey: ['companyRoutes'] });
      success('Corridor Route Created', `Route ${newRoute.name} (${newRoute.code}) has been saved.`);
      resetForm();
    },
    onError: (err: any) => {
      const msg =
        err.response?.data?.detail ||
        (err.response?.data && typeof err.response.data === 'object'
          ? Object.entries(err.response.data)
              .map(([k, v]) => `${k}: ${v}`)
              .join('; ')
          : 'Failed to create route.');
      error('Creation Error', msg);
    },
  });

  // Update Mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      routesApi.updateRoute(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['companyRoutes'] });
      success('Route Updated', `Changes to ${updated.name} have been saved.`);
      resetForm();
    },
    onError: (err: any) => {
      const msg =
        err.response?.data?.detail ||
        (err.response?.data && typeof err.response.data === 'object'
          ? Object.entries(err.response.data)
              .map(([k, v]) => `${k}: ${v}`)
              .join('; ')
          : 'Failed to update route.');
      error('Update Error', msg);
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: ({ id, soft }: { id: string; soft: boolean }) =>
      routesApi.deleteRoute(id, soft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companyRoutes'] });
      success('Route Deleted', 'Corridor route removed from active catalog.');
      setDeletingRoute(null);
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail || 'Failed to remove route.';
      error('Cannot Delete Route', detail);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.name || !form.code || !form.origin_name || !form.destination_name) {
      error('Missing Fields', 'Please complete route name, code, origin, and destination.');
      return;
    }

    const payload = {
      name: form.name,
      code: form.code,
      origin_name: form.origin_name,
      origin_city: form.origin_city,
      origin_state: form.origin_state,
      origin_lat: parseFloat(form.origin_lat) || 0,
      origin_lng: parseFloat(form.origin_lng) || 0,
      destination_name: form.destination_name,
      destination_city: form.destination_city,
      destination_state: form.destination_state,
      destination_lat: parseFloat(form.destination_lat) || 0,
      destination_lng: parseFloat(form.destination_lng) || 0,
      distance_km: parseFloat(form.distance_km) || 0,
      estimated_duration_hours: parseFloat(form.estimated_duration_hours) || 0,
      route_notes: form.route_notes,
      is_active: form.is_active,
      stops: form.stops.filter((s) => s.name.trim().length > 0),
    };

    if (view === 'edit' && editingRoute) {
      updateMutation.mutate({ id: editingRoute.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface rounded-3xl max-w-4xl w-full shadow-2xl border border-border-theme overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 bg-subtle border-b border-border-theme flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-primary-text leading-tight">
                  Commercial Corridors & Company Routes
                </h2>
                {company?.name && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent-primary/10 text-accent-primary border border-accent-primary/20">
                    {company.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-secondary-text mt-0.5">
                Dynamic transport corridors, highway presets, waypoints, and routing intelligence.
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {view === 'list' ? (
              <Button
                variant="primary"
                size="sm"
                onClick={handleStartCreate}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                New Corridor
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={resetForm}
              >
                Back to Routes
              </Button>
            )}
            <button
              onClick={onClose}
              className="p-2 text-secondary-text hover:text-primary-text hover:bg-subtle rounded-xl transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {view === 'list' ? (
            <div className="space-y-4">
              {isLoading ? (
                <div className="p-12 text-center text-xs text-secondary-text">
                  Loading commercial routes catalog...
                </div>
              ) : routes.length === 0 ? (
                <div className="p-12 text-center bg-subtle rounded-3xl border border-dashed border-border-theme space-y-3">
                  <Route className="w-10 h-10 text-secondary-text/50 mx-auto" />
                  <div>
                    <h3 className="font-bold text-sm text-primary-text">No Commercial Routes Defined</h3>
                    <p className="text-xs text-secondary-text mt-1 max-w-md mx-auto">
                      Create your company's primary transport corridors to standardize dispatch distances, automate travel times, and track assets against planned routes.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleStartCreate}
                    leftIcon={<Plus className="w-4 h-4" />}
                  >
                    Create First Route
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {routes.map((route) => (
                    <div
                      key={route.id}
                      className="p-4 bg-surface hover:bg-subtle border border-border-theme rounded-2xl transition space-y-3 shadow-2xs group flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[10px] uppercase font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-md border border-accent/20">
                              {route.code}
                            </span>
                            <h4 className="font-bold text-sm text-primary-text mt-1.5 leading-snug">
                              {route.name}
                            </h4>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              route.is_active
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-subtle text-secondary-text'
                            }`}
                          >
                            {route.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </div>

                        {/* Origin -> Destination Flow */}
                        <div className="mt-3 p-2.5 bg-subtle rounded-xl border border-border-theme/40 text-xs space-y-1.5">
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="font-medium text-primary-text truncate">
                              {route.origin_name}
                              {route.origin_city && ` (${route.origin_city})`}
                            </span>
                          </div>
                          <div className="pl-1 text-[10px] text-secondary-text flex items-center space-x-1">
                            <ArrowRight className="w-3 h-3 text-secondary-text/60" />
                            <span>
                              {route.stops?.length || 0} intermediate waypoint
                              {(route.stops?.length || 0) !== 1 ? 's' : ''}
                            </span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                            <span className="font-medium text-primary-text truncate">
                              {route.destination_name}
                              {route.destination_city && ` (${route.destination_city})`}
                            </span>
                          </div>
                        </div>

                        {/* Distance & Duration Metrics */}
                        <div className="mt-3 flex items-center justify-between text-xs text-secondary-text">
                          <div className="flex items-center space-x-1 font-mono">
                            <Navigation className="w-3.5 h-3.5 text-accent" />
                            <span className="font-bold text-primary-text">{route.distance_km}</span> km
                          </div>
                          <div className="flex items-center space-x-1 font-mono">
                            <Clock className="w-3.5 h-3.5 text-secondary-text" />
                            <span>~{route.estimated_duration_hours} hrs</span>
                          </div>
                        </div>
                      </div>

                      {/* Card Actions */}
                      <div className="pt-3 border-t border-border-theme/60 flex items-center justify-between">
                        {onSelectRoute && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectRoute(route);
                              onClose();
                            }}
                            className="text-xs text-accent hover:underline font-bold cursor-pointer"
                          >
                            Use in Dispatch →
                          </button>
                        )}
                        <div className="flex items-center space-x-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(route)}
                            className="p-1.5 text-secondary-text hover:text-primary-text hover:bg-surface rounded-lg transition border border-transparent hover:border-border-theme cursor-pointer"
                            title="Edit Route"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRoute(route)}
                            className="p-1.5 text-secondary-text hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                            title="Delete Route"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Create / Edit Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="text-xs font-bold text-secondary-text">Route Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mumbai — Delhi Golden Freight Corridor (NH48)"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Route Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CORR-MD-01"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono uppercase focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Origin Section */}
              <div className="p-3.5 bg-subtle rounded-2xl border border-border-theme space-y-2.5">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-primary-text">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>Origin Terminal / Hub</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <div className="md:col-span-2">
                    <input
                      type="text"
                      required
                      placeholder="Hub name (e.g. JNPT Container Freight Station)"
                      value={form.origin_name}
                      onChange={(e) => setForm({ ...form, origin_name: e.target.value })}
                      className="block w-full px-3 py-2 rounded-xl border border-border-theme bg-surface text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      placeholder="City (e.g. Navi Mumbai)"
                      value={form.origin_city}
                      onChange={(e) => setForm({ ...form, origin_city: e.target.value })}
                      className="block w-full px-3 py-2 rounded-xl border border-border-theme bg-surface text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Origin Latitude (e.g. 18.9496)"
                    value={form.origin_lat}
                    onChange={(e) => setForm({ ...form, origin_lat: e.target.value })}
                    className="block w-full px-3 py-1.5 rounded-xl border border-border-theme bg-surface text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Origin Longitude (e.g. 72.9515)"
                    value={form.origin_lng}
                    onChange={(e) => setForm({ ...form, origin_lng: e.target.value })}
                    className="block w-full px-3 py-1.5 rounded-xl border border-border-theme bg-surface text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Intermediate Waypoints / Stops */}
              <div className="p-3.5 bg-subtle rounded-2xl border border-border-theme space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-primary-text">
                    <MapPin className="w-3.5 h-3.5 text-accent" />
                    <span>Intermediate Waypoints ({form.stops.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={addWaypoint}
                    className="px-2 py-1 bg-surface hover:bg-card-hover border border-border-theme text-accent rounded-lg text-xs font-bold transition flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Waypoint</span>
                  </button>
                </div>

                {form.stops.length === 0 ? (
                  <p className="text-[11px] text-secondary-text italic">
                    Direct corridor without intermediate scheduled transit waypoints.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {form.stops.map((stop, index) => (
                      <div
                        key={index}
                        className="p-2.5 bg-surface rounded-xl border border-border-theme flex items-center gap-2"
                      >
                        <span className="w-5 h-5 rounded-full bg-accent/10 text-accent font-bold text-[10px] flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <input
                          type="text"
                          required
                          placeholder="Waypoint name (e.g. Surat Toll Plaza)"
                          value={stop.name}
                          onChange={(e) => updateWaypoint(index, 'name', e.target.value)}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-border-theme bg-subtle text-primary-text text-xs focus:ring-1 focus:ring-accent focus:outline-hidden"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Lat"
                          value={stop.lat || ''}
                          onChange={(e) => updateWaypoint(index, 'lat', parseFloat(e.target.value) || 0)}
                          className="w-24 px-2 py-1.5 rounded-lg border border-border-theme bg-subtle text-primary-text text-xs font-mono focus:ring-1 focus:ring-accent focus:outline-hidden"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Lng"
                          value={stop.lng || ''}
                          onChange={(e) => updateWaypoint(index, 'lng', parseFloat(e.target.value) || 0)}
                          className="w-24 px-2 py-1.5 rounded-lg border border-border-theme bg-subtle text-primary-text text-xs font-mono focus:ring-1 focus:ring-accent focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => removeWaypoint(index)}
                          className="p-1.5 text-secondary-text hover:text-rose-600 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Destination Section */}
              <div className="p-3.5 bg-subtle rounded-2xl border border-border-theme space-y-2.5">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-primary-text">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span>Destination Terminal / Hub</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <div className="md:col-span-2">
                    <input
                      type="text"
                      required
                      placeholder="Hub name (e.g. ICD Tughlakabad Inland Depot)"
                      value={form.destination_name}
                      onChange={(e) => setForm({ ...form, destination_name: e.target.value })}
                      className="block w-full px-3 py-2 rounded-xl border border-border-theme bg-surface text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      placeholder="City (e.g. New Delhi)"
                      value={form.destination_city}
                      onChange={(e) => setForm({ ...form, destination_city: e.target.value })}
                      className="block w-full px-3 py-2 rounded-xl border border-border-theme bg-surface text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Destination Latitude (e.g. 28.5085)"
                    value={form.destination_lat}
                    onChange={(e) => setForm({ ...form, destination_lat: e.target.value })}
                    className="block w-full px-3 py-1.5 rounded-xl border border-border-theme bg-surface text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Destination Longitude (e.g. 77.2917)"
                    value={form.destination_lng}
                    onChange={(e) => setForm({ ...form, destination_lng: e.target.value })}
                    className="block w-full px-3 py-1.5 rounded-xl border border-border-theme bg-surface text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Automatic Calculation & Road Distance */}
              <div className="p-3.5 bg-subtle rounded-2xl border border-border-theme flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-primary-text block">Automated OSRM Route Calculation</span>
                  <span className="text-[11px] text-secondary-text">
                    Calculates highway road distance, realistic transit duration, and high-fidelity polyline geometry.
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCalculateRoute}
                  isLoading={isEstimating}
                  leftIcon={<Navigation className="w-3.5 h-3.5" />}
                >
                  Estimate Route
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Total Distance (km)</label>
                  <input
                    type="text"
                    value={form.distance_km}
                    onChange={(e) => setForm({ ...form, distance_km: e.target.value })}
                    placeholder="e.g. 1420.50"
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Estimated Transit Time (Hours)</label>
                  <input
                    type="text"
                    value={form.estimated_duration_hours}
                    onChange={(e) => setForm({ ...form, estimated_duration_hours: e.target.value })}
                    placeholder="e.g. 24.50"
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-secondary-text">Operational Route Notes / Guidance</label>
                <textarea
                  rows={2}
                  placeholder="Key toll plazas, bridge weight limits, driver changeover hubs, diesel refuelling points..."
                  value={form.route_notes}
                  onChange={(e) => setForm({ ...form, route_notes: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-border-theme flex items-center justify-end space-x-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={resetForm}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={createMutation.isPending || updateMutation.isPending}
                >
                  {view === 'edit' ? 'Update Route' : 'Save Corridor Route'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deletingRoute && (
        <div className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl p-6 max-w-md w-full shadow-2xl border border-border-theme space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-primary-text">Delete Route Corridor</h3>
                <p className="text-xs text-secondary-text mt-0.5">
                  Are you sure you want to remove <span className="font-semibold text-primary-text">{deletingRoute.name}</span>?
                </p>
              </div>
            </div>

            <div className="p-3 bg-subtle rounded-xl border border-border-theme text-xs space-y-2">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={softDelete}
                  onChange={(e) => setSoftDelete(e.target.checked)}
                  className="rounded text-accent focus:ring-accent"
                />
                <span className="font-medium text-primary-text">
                  Soft delete only (deactivate without breaking past trip audits)
                </span>
              </label>
              <p className="text-[11px] text-secondary-text">
                If active trips currently rely on this corridor, a hard delete will be blocked by backend compliance checks.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDeletingRoute(null);
                  setSoftDelete(false);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                isLoading={deleteMutation.isPending}
                onClick={() =>
                  deleteMutation.mutate({ id: deletingRoute.id, soft: softDelete })
                }
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
