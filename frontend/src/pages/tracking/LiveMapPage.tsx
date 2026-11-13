import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { trackingApi, routesApi } from '../../api/services';
import type { LiveMapItem, CompanyRouteItem } from '../../types';
import {
  Play, RefreshCw, Search, Navigation, Radio,
  Compass, ExternalLink, X, MapPin, Gauge, Route,
  ArrowRight, Clock
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import L from 'leaflet';

export const LiveMapPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetVehicle = searchParams.get('vehicle');

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [key: string]: L.Marker }>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const routeMarkersRef = useRef<L.Marker[]>([]);
  const watchIdRef = useRef<number | null>(null);

  const [selectedVehicle, setSelectedVehicle] = useState<LiveMapItem | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<CompanyRouteItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterState, setFilterState] = useState<'all' | 'live' | 'stale' | 'offline' | 'simulated'>('all');
  const [isSharingGps, setIsSharingGps] = useState(false);

  // Fetch live fleet positions
  const { data: fleetPositions = [], isFetching } = useQuery({
    queryKey: ['liveFleetMap'],
    queryFn: trackingApi.getLiveMap,
    refetchInterval: 10000,
  });

  // Fetch company routes for map corridor overlay
  const { data: companyRoutes = [] } = useQuery<CompanyRouteItem[]>({
    queryKey: ['companyRoutes'],
    queryFn: () => routesApi.getRoutes(),
  });

  // Advance simulation step mutation
  const simulateStepMutation = useMutation({
    mutationFn: trackingApi.simulateStep,
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['liveFleetMap'] });
      if (selectedVehicle) {
        queryClient.invalidateQueries({ queryKey: ['vehicleTrail', selectedVehicle.vehicle_id] });
      }
      addToast('success', data?.message || 'Advanced simulation coordinates along corridor.');
    },
    onError: () => {
      addToast('error', 'Failed to advance simulation step.');
    },
  });

  // Fetch vehicle trail breadcrumbs if a vehicle is selected
  const { data: trailPoints = [] } = useQuery({
    queryKey: ['vehicleTrail', selectedVehicle?.vehicle_id],
    queryFn: () => (selectedVehicle ? trackingApi.getVehicleTrail(selectedVehicle.vehicle_id) : Promise.resolve([])),
    enabled: !!selectedVehicle,
  });

  // Pre-select vehicle if specified in query parameter (?vehicle=MH-12-TITAN-01)
  useEffect(() => {
    if (targetVehicle && fleetPositions.length > 0 && !selectedVehicle) {
      const match = fleetPositions.find(
        (v) => v.registration_number === targetVehicle || v.vehicle_id === targetVehicle
      );
      if (match) {
        setSelectedVehicle(match);
        if (mapInstanceRef.current && match.latitude && match.longitude) {
          mapInstanceRef.current.setView([Number(match.latitude), Number(match.longitude)], 13);
        }
      }
    }
  }, [targetVehicle, fleetPositions, selectedVehicle]);

  // Driver / Tester browser geolocation sharing
  const toggleGpsSharing = () => {
    if (isSharingGps) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsSharingGps(false);
      addToast('info', 'Live GPS sharing stopped.');
    } else {
      if (!navigator.geolocation) {
        addToast('error', 'Geolocation is not supported by your browser.');
        return;
      }

      addToast('info', 'Acquiring GPS fix from your device...');
      const watchId = navigator.geolocation.watchPosition(
        async (pos) => {
          try {
            await trackingApi.ingestLocation({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              speed_kmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
              heading_degrees: pos.coords.heading || 0,
              accuracy_meters: pos.coords.accuracy || 10,
              source: 'browser_mobile_gps',
              is_simulated: false,
            });
            queryClient.invalidateQueries({ queryKey: ['liveFleetMap'] });
            setIsSharingGps(true);
          } catch (err) {
            console.error('GPS ingestion error:', err);
          }
        },
        (err) => {
          addToast('error', `GPS sharing error: ${err.message}`);
          setIsSharingGps(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 5000,
        }
      );
      watchIdRef.current = watchId;
      setIsSharingGps(true);
      addToast('success', 'Streaming your real device coordinates to live fleet map.');
    }
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      // Default centered over India (freight corridor hub)
      const map = L.map(mapContainerRef.current, {
        center: [21.5, 76.5],
        zoom: 5,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      mapInstanceRef.current = map;
    }
  }, []);

  // Update Markers when fleet positions change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Filter positions with valid coordinates
    const validPositions = fleetPositions.filter(
      (v) => v.latitude !== null && v.longitude !== null
    );

    // Track active marker ids
    const activeIds = new Set<string>();

    validPositions.forEach((v) => {
      activeIds.add(v.vehicle_id);
      const lat = Number(v.latitude);
      const lng = Number(v.longitude);

      let pinColor = '#10B981'; // Live (emerald)
      if (v.tracking_state === 'simulated') pinColor = '#8B5CF6'; // Accent purple
      else if (v.tracking_state === 'stale') pinColor = '#F59E0B'; // Amber
      else if (v.tracking_state === 'offline') pinColor = '#64748B'; // Gray

      // Create Custom SVG Marker Icon
      const customIcon = L.divIcon({
        className: 'custom-truck-pin',
        html: `
          <div style="background-color: ${pinColor}; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"></path>
              <path d="M15 18H9"></path>
              <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"></path>
              <circle cx="17" cy="18" r="2"></circle>
              <circle cx="7" cy="18" r="2"></circle>
            </svg>
          </div>
        `,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      if (markersRef.current[v.vehicle_id]) {
        markersRef.current[v.vehicle_id].setLatLng([lat, lng]);
        markersRef.current[v.vehicle_id].setIcon(customIcon);
      } else {
        const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
        marker.on('click', () => {
          setSelectedVehicle(v);
        });
        markersRef.current[v.vehicle_id] = marker;
      }
    });

    // Remove old markers
    Object.keys(markersRef.current).forEach((id) => {
      if (!activeIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });
  }, [fleetPositions]);

  // Render Trail Polyline when selected vehicle trail points change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    if (trailPoints.length > 1) {
      const latlngs: [number, number][] = trailPoints.map((pt: any) => [
        Number(pt.latitude),
        Number(pt.longitude),
      ]);

      const polyline = L.polyline(latlngs, {
        color: '#8B5CF6',
        weight: 4,
        opacity: 0.8,
        dashArray: '6, 8',
      }).addTo(map);

      polylineRef.current = polyline;
      map.fitBounds(polyline.getBounds(), { padding: [50, 50] });
    } else if (selectedVehicle && selectedVehicle.latitude && selectedVehicle.longitude) {
      map.flyTo([Number(selectedVehicle.latitude), Number(selectedVehicle.longitude)], 12, {
        duration: 1.2,
      });
    }
  }, [trailPoints, selectedVehicle]);

  // Render Selected Route Corridor Polyline and Waypoint Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clean up previous route polyline
    if (routePolylineRef.current) {
      routePolylineRef.current.remove();
      routePolylineRef.current = null;
    }

    // Clean up previous route markers
    routeMarkersRef.current.forEach((m) => m.remove());
    routeMarkersRef.current = [];

    if (!selectedRoute) return;

    // Build polyline coordinates
    let latlngs: [number, number][] = [];
    if (selectedRoute.polyline_coordinates && selectedRoute.polyline_coordinates.length > 0) {
      latlngs = selectedRoute.polyline_coordinates;
    } else {
      latlngs = [
        [Number(selectedRoute.origin_lat), Number(selectedRoute.origin_lng)],
        ...(selectedRoute.stops || []).map((s) => [Number(s.lat), Number(s.lng)] as [number, number]),
        [Number(selectedRoute.destination_lat), Number(selectedRoute.destination_lng)],
      ];
    }

    // Polyline
    const polyline = L.polyline(latlngs, {
      color: '#8B5CF6',
      weight: 5,
      opacity: 0.9,
      dashArray: '8, 8',
    }).addTo(map);
    routePolylineRef.current = polyline;

    // Origin Marker (Emerald Green)
    const originIcon = L.divIcon({
      className: 'route-origin-pin',
      html: `
        <div style="background-color: #10b981; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 14 14"></polyline>
          </svg>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
    const originMarker = L.marker([Number(selectedRoute.origin_lat), Number(selectedRoute.origin_lng)], {
      icon: originIcon,
    })
      .bindPopup(`<b>Origin Hub:</b><br/>${selectedRoute.origin_name}`)
      .addTo(map);
    routeMarkersRef.current.push(originMarker);

    // Intermediate Waypoint Markers (Blue)
    (selectedRoute.stops || []).forEach((stop, idx) => {
      if (!stop.lat || !stop.lng) return;
      const wpIcon = L.divIcon({
        className: 'route-wp-pin',
        html: `
          <div style="background-color: #3b82f6; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 3px 8px rgba(0,0,0,0.3); border: 2px solid white; font-size: 10px; font-weight: bold; color: white;">
            ${idx + 1}
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      const wpMarker = L.marker([Number(stop.lat), Number(stop.lng)], { icon: wpIcon })
        .bindPopup(`<b>Waypoint #${idx + 1}:</b><br/>${stop.name} (${stop.stop_type || 'checkpoint'})`)
        .addTo(map);
      routeMarkersRef.current.push(wpMarker);
    });

    // Destination Marker (Crimson / Rose)
    const destIcon = L.divIcon({
      className: 'route-dest-pin',
      html: `
        <div style="background-color: #ef4444; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path>
            <line x1="4" y1="22" x2="4" y2="15"></line>
          </svg>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
    const destMarker = L.marker([Number(selectedRoute.destination_lat), Number(selectedRoute.destination_lng)], {
      icon: destIcon,
    })
      .bindPopup(`<b>Destination Hub:</b><br/>${selectedRoute.destination_name}`)
      .addTo(map);
    routeMarkersRef.current.push(destMarker);

    if (latlngs.length > 0) {
      map.fitBounds(polyline.getBounds(), { padding: [60, 60] });
    }
  }, [selectedRoute]);

  const focusVehicle = (v: LiveMapItem) => {
    setSelectedVehicle(v);
    if (v.latitude && v.longitude && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([Number(v.latitude), Number(v.longitude)], 14, { duration: 1.2 });
    }
  };

  const filteredFleet = fleetPositions.filter((v) => {
    const matchesSearch =
      v.registration_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.make.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.driver_name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterState === 'all' || v.tracking_state === filterState;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="h-[calc(100vh-140px)] flex flex-col md:flex-row gap-4">
      {/* Map Interactive Canvas */}
      <div className="flex-1 rounded-3xl overflow-hidden border border-border-theme shadow-xs relative bg-subtle min-h-[400px]">
        {/* OpenStreetMap Container */}
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Floating Telemetry Controls */}
        <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
          {/* Simulate Step Button */}
          <button
            onClick={() => simulateStepMutation.mutate()}
            disabled={simulateStepMutation.isPending}
            className="flex items-center space-x-2 px-4 py-2.5 bg-surface/95 hover:bg-surface text-primary-text rounded-2xl text-xs font-bold shadow-lg backdrop-blur-md transition border border-border-theme cursor-pointer"
          >
            <Play className={`h-3.5 w-3.5 text-accent ${simulateStepMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{simulateStepMutation.isPending ? 'Advancing GPS...' : 'Simulate Telemetry Step'}</span>
          </button>

          {/* Share Driver GPS Toggle */}
          <button
            onClick={toggleGpsSharing}
            className={`flex items-center space-x-2 px-3.5 py-2.5 rounded-2xl text-xs font-bold shadow-lg backdrop-blur-md transition border cursor-pointer ${
              isSharingGps
                ? 'bg-emerald-600 text-white border-emerald-500 animate-pulse'
                : 'bg-surface/95 hover:bg-surface text-primary-text border-border-theme'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${isSharingGps ? 'text-white' : 'text-emerald-500'}`} />
            <span>{isSharingGps ? 'Streaming Device GPS' : 'Share My GPS'}</span>
          </button>

          {/* Refresh GPS Button */}
          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: ['liveFleetMap'] })}
            className="flex items-center space-x-1.5 px-3 py-2.5 bg-surface/95 hover:bg-surface text-primary-text rounded-2xl text-xs font-semibold shadow-lg backdrop-blur-md transition border border-border-theme cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-secondary-text ${isFetching ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {/* Corridor Route Overlay Selector */}
          <div className="flex items-center space-x-1.5 px-3 py-2 bg-surface/95 text-primary-text rounded-2xl text-xs font-semibold shadow-lg backdrop-blur-md border border-border-theme">
            <Route className="h-3.5 w-3.5 text-accent shrink-0" />
            <select
              value={selectedRoute?.id || ''}
              onChange={(e) => {
                const found = companyRoutes.find((r) => r.id === e.target.value);
                setSelectedRoute(found || null);
              }}
              className="bg-transparent text-primary-text text-xs font-medium focus:outline-hidden max-w-[170px] truncate cursor-pointer"
            >
              <option value="" className="bg-surface text-primary-text">Overlay Corridor Route...</option>
              {companyRoutes.map((r) => (
                <option key={r.id} value={r.id} className="bg-surface text-primary-text">
                  {r.code ? `[${r.code}] ` : ''}{r.name}
                </option>
              ))}
            </select>
            {selectedRoute && (
              <button
                type="button"
                onClick={() => setSelectedRoute(null)}
                className="p-0.5 hover:bg-subtle rounded-md text-secondary-text hover:text-primary-text cursor-pointer"
                title="Clear Route Overlay"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Active Route Corridor Floating Info Card */}
        {selectedRoute && (
          <div className="absolute top-20 left-4 z-20 bg-surface/95 backdrop-blur-md p-4 rounded-2xl shadow-xl border border-border-theme max-w-sm w-full space-y-3 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-[10px] uppercase font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-md border border-accent/20">
                  {selectedRoute.code || 'CORRIDOR'}
                </span>
                <h4 className="font-bold text-xs text-primary-text mt-1">{selectedRoute.name}</h4>
              </div>
              <button
                onClick={() => setSelectedRoute(null)}
                className="p-1 text-secondary-text hover:text-primary-text rounded-lg hover:bg-subtle cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-2.5 bg-subtle rounded-xl border border-border-theme/40 text-[11px] space-y-1.5">
              <div className="flex items-center space-x-1.5 text-primary-text">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="font-semibold truncate">{selectedRoute.origin_name}</span>
              </div>
              <div className="pl-1 text-[10px] text-secondary-text flex items-center space-x-1">
                <ArrowRight className="w-3 h-3 text-secondary-text/60" />
                <span>{selectedRoute.stops?.length || 0} scheduled waypoints</span>
              </div>
              <div className="flex items-center space-x-1.5 text-primary-text">
                <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                <span className="font-semibold truncate">{selectedRoute.destination_name}</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-secondary-text pt-0.5">
              <span className="flex items-center space-x-1">
                <Navigation className="h-3 w-3 text-accent" />
                <span><strong>{selectedRoute.distance_km}</strong> km</span>
              </span>
              <span className="flex items-center space-x-1">
                <Clock className="h-3 w-3 text-secondary-text" />
                <span>~<strong>{selectedRoute.estimated_duration_hours}</strong> hrs</span>
              </span>
            </div>

            <div className="flex items-center space-x-2 pt-1 border-t border-border-theme">
              <button
                onClick={() => navigate('/trips')}
                className="flex-1 py-1.5 px-3 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1 shadow-xs cursor-pointer"
              >
                <span>Dispatch Trip</span>
                <ExternalLink className="h-3 w-3" />
              </button>
              <button
                onClick={() => setSelectedRoute(null)}
                className="py-1.5 px-3 border border-border-theme hover:bg-subtle text-primary-text rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Map Legend (Bottom Left) */}
        <div className="absolute bottom-4 left-4 z-20 bg-surface/95 backdrop-blur-md p-3.5 rounded-2xl shadow-lg border border-border-theme text-[11px] font-semibold text-primary-text space-y-1.5 hidden sm:block">
          <div className="text-[10px] uppercase font-bold text-secondary-text mb-1">Telemetry States:</div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" />
            <span className="text-secondary-text">Live GPS (&lt;15m)</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-accent/20" />
            <span className="text-secondary-text">Simulated Stream</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-amber-500/20" />
            <span className="text-secondary-text">Stale GPS (&gt;15m)</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-secondary-text ring-2 ring-secondary-text/20" />
            <span className="text-secondary-text">Parked / Offline</span>
          </div>
        </div>
      </div>

      {/* Fleet Sidebar Drawer */}
      <div className="w-full md:w-80 lg:w-96 bg-surface rounded-3xl border border-border-theme shadow-xs flex flex-col overflow-hidden">
        {/* Search & Filter Bar */}
        <div className="p-4 border-b border-border-theme space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by truck or driver..."
              className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text/60 rounded-xl text-xs focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
          </div>

          <div className="flex space-x-1 overflow-x-auto text-[11px] font-bold">
            {(['all', 'live', 'simulated', 'stale'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setFilterState(st)}
                className={`px-2.5 py-1 rounded-lg transition capitalize whitespace-nowrap cursor-pointer ${
                  filterState === st
                    ? 'bg-accent text-white'
                    : 'bg-subtle text-secondary-text hover:text-primary-text hover:bg-border-theme'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Vehicle List */}
        <div className="flex-1 overflow-y-auto divide-y divide-border-theme p-2">
          {filteredFleet.length === 0 ? (
            <div className="p-8 text-center text-xs text-secondary-text">
              No vehicles match current filters.
            </div>
          ) : (
            filteredFleet.map((v: LiveMapItem) => {
              const isSelected = selectedVehicle?.vehicle_id === v.vehicle_id;
              return (
                <div
                  key={v.vehicle_id}
                  onClick={() => focusVehicle(v)}
                  className={`p-3.5 rounded-2xl cursor-pointer transition space-y-2 ${
                    isSelected
                      ? 'bg-accent/10 border border-accent/30 shadow-xs'
                      : 'hover:bg-subtle/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-primary-text">
                      {v.registration_number}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        v.tracking_state === 'live'
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                          : v.tracking_state === 'simulated'
                          ? 'bg-accent/10 text-accent border border-accent/20'
                          : v.tracking_state === 'stale'
                          ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                          : 'bg-subtle text-secondary-text border border-border-theme'
                      }`}
                    >
                      {v.tracking_state}
                    </span>
                  </div>

                  <div className="text-xs text-secondary-text">
                    <span className="font-semibold text-primary-text">{v.make} {v.model_name}</span>
                    {v.driver_name && (
                      <span className="text-secondary-text"> • {v.driver_name}</span>
                    )}
                  </div>

                  {v.trip_number && (
                    <div className="text-[11px] font-medium text-accent bg-accent/10 border border-accent/20 p-2 rounded-xl">
                      <div className="font-bold text-accent">{v.trip_number}</div>
                      <div className="text-secondary-text truncate">
                        {v.origin_name} → {v.destination_name}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-secondary-text pt-1">
                    <span className="flex items-center space-x-1">
                      <Gauge className="h-3 w-3 text-secondary-text" />
                      <span>Speed: <strong className="text-primary-text">{v.speed_kmh} km/h</strong></span>
                    </span>
                    <span>
                      {v.last_location_time
                        ? new Date(v.last_location_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'No GPS ping'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Selected Vehicle Card Details Footer */}
        {selectedVehicle && (
          <div className="p-4 bg-subtle border-t border-border-theme text-xs space-y-3">
            <div className="flex items-center justify-between font-bold text-primary-text">
              <span className="font-mono text-sm">{selectedVehicle.registration_number}</span>
              <button
                onClick={() => setSelectedVehicle(null)}
                className="text-secondary-text hover:text-primary-text p-1 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-surface p-2.5 rounded-xl border border-border-theme">
                <span className="text-secondary-text">Driver Contact:</span>
                <p className="font-bold text-primary-text truncate">{selectedVehicle.driver_phone || 'N/A'}</p>
              </div>
              <div className="bg-surface p-2.5 rounded-xl border border-border-theme">
                <span className="text-secondary-text">Heading & Speed:</span>
                <p className="font-bold text-primary-text flex items-center space-x-1">
                  <Compass className="h-3 w-3 text-accent" />
                  <span>{selectedVehicle.heading_degrees}° • {selectedVehicle.speed_kmh} km/h</span>
                </p>
              </div>
            </div>

            {trailPoints.length > 0 && (
              <div className="text-[11px] text-accent font-semibold flex items-center space-x-1">
                <Navigation className="h-3.5 w-3.5 text-accent" />
                <span>Showing {trailPoints.length} breadcrumb telemetry logs on map</span>
              </div>
            )}

            <div className="flex items-center space-x-2 pt-1">
              <button
                onClick={() => focusVehicle(selectedVehicle)}
                className="flex-1 py-2 rounded-xl bg-accent text-white font-bold text-[11px] hover:opacity-90 transition flex items-center justify-center space-x-1 cursor-pointer"
              >
                <MapPin className="h-3 w-3" />
                <span>Focus Truck</span>
              </button>
              {selectedVehicle.trip_id && (
                <button
                  onClick={() => navigate('/trips')}
                  className="py-2 px-3 rounded-xl bg-accent/10 text-accent border border-accent/20 font-bold text-[11px] hover:bg-accent/20 transition flex items-center space-x-1 cursor-pointer"
                >
                  <span>Trip</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
