import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { trackingApi } from '../../api/services';
import type { LiveMapItem } from '../../types';
import {
  Play, RefreshCw, Search, Navigation, Radio,
  Compass, ExternalLink, X, MapPin, Gauge
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';

export const LiveMapPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [key: string]: L.Marker }>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const [selectedVehicle, setSelectedVehicle] = useState<LiveMapItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterState, setFilterState] = useState<'all' | 'live' | 'stale' | 'offline' | 'simulated'>('all');
  const [isSharingGps, setIsSharingGps] = useState(false);

  // Fetch live fleet positions
  const { data: fleetPositions = [], isFetching } = useQuery({
    queryKey: ['liveFleetMap'],
    queryFn: trackingApi.getLiveMap,
    refetchInterval: 10000,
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

      let pinColor = '#0D9488'; // Live (teal)
      if (v.tracking_state === 'simulated') pinColor = '#2563EB'; // Blue
      else if (v.tracking_state === 'stale') pinColor = '#D97706'; // Amber
      else if (v.tracking_state === 'offline') pinColor = '#64748B'; // Gray

      // Create Custom SVG Marker Icon
      const customIcon = L.divIcon({
        className: 'custom-truck-pin',
        html: `
          <div style="background-color: ${pinColor}; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.3); border: 2.5px solid white;">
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
        color: '#0D9488',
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
      <div className="flex-1 rounded-3xl overflow-hidden border border-slate-200/80 shadow-md relative bg-slate-100 min-h-[400px]">
        {/* OpenStreetMap Container */}
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Floating Telemetry Controls */}
        <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
          {/* Simulate Step Button */}
          <button
            onClick={() => simulateStepMutation.mutate()}
            disabled={simulateStepMutation.isPending}
            className="flex items-center space-x-2 px-4 py-2.5 bg-slate-900/90 hover:bg-slate-900 text-white rounded-2xl text-xs font-bold shadow-lg backdrop-blur-md transition border border-slate-700/50"
          >
            <Play className={`h-3.5 w-3.5 text-teal-400 ${simulateStepMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{simulateStepMutation.isPending ? 'Advancing GPS...' : 'Simulate Telemetry Step'}</span>
          </button>

          {/* Share Driver GPS Toggle */}
          <button
            onClick={toggleGpsSharing}
            className={`flex items-center space-x-2 px-3.5 py-2.5 rounded-2xl text-xs font-bold shadow-lg backdrop-blur-md transition border ${
              isSharingGps
                ? 'bg-emerald-600 text-white border-emerald-500 animate-pulse'
                : 'bg-white/90 hover:bg-white text-slate-800 border-slate-200/80'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${isSharingGps ? 'text-white' : 'text-emerald-600'}`} />
            <span>{isSharingGps ? 'Streaming Device GPS' : 'Share My GPS'}</span>
          </button>

          {/* Refresh GPS Button */}
          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: ['liveFleetMap'] })}
            className="flex items-center space-x-1.5 px-3 py-2.5 bg-white/90 hover:bg-white text-slate-800 rounded-2xl text-xs font-semibold shadow-lg backdrop-blur-md transition border border-slate-200/80"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${isFetching ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {/* Map Legend (Bottom Left) */}
        <div className="absolute bottom-4 left-4 z-20 bg-white/95 backdrop-blur-md p-3 rounded-2xl shadow-lg border border-slate-200/80 text-[11px] font-semibold text-slate-700 space-y-1.5 hidden sm:block">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Telemetry States:</div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-500 ring-2 ring-teal-200" />
            <span>Live GPS (&lt;15m)</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-blue-200" />
            <span>Simulated Stream</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-amber-200" />
            <span>Stale GPS (&gt;15m)</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400 ring-2 ring-slate-200" />
            <span>Parked / Offline</span>
          </div>
        </div>
      </div>

      {/* Fleet Sidebar Drawer */}
      <div className="w-full md:w-80 lg:w-96 bg-white rounded-3xl border border-slate-200/80 shadow-md flex flex-col overflow-hidden">
        {/* Search & Filter Bar */}
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by truck or driver..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex space-x-1 overflow-x-auto text-[11px] font-bold">
            {(['all', 'live', 'simulated', 'stale'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setFilterState(st)}
                className={`px-2.5 py-1 rounded-lg transition capitalize whitespace-nowrap ${
                  filterState === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Vehicle List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
          {filteredFleet.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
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
                      ? 'bg-teal-50/80 border border-teal-200 shadow-xs'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-slate-900">
                      {v.registration_number}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        v.tracking_state === 'live'
                          ? 'bg-teal-100 text-teal-800'
                          : v.tracking_state === 'simulated'
                          ? 'bg-blue-100 text-blue-800'
                          : v.tracking_state === 'stale'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {v.tracking_state}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600">
                    <span className="font-semibold">{v.make} {v.model_name}</span>
                    {v.driver_name && (
                      <span className="text-slate-500"> • {v.driver_name}</span>
                    )}
                  </div>

                  {v.trip_number && (
                    <div className="text-[11px] font-medium text-teal-800 bg-teal-50/60 p-2 rounded-xl">
                      <div className="font-bold">{v.trip_number}</div>
                      <div className="text-slate-500 truncate">
                        {v.origin_name} → {v.destination_name}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span className="flex items-center space-x-1">
                      <Gauge className="h-3 w-3 text-slate-500" />
                      <span>Speed: <strong className="text-slate-700">{v.speed_kmh} km/h</strong></span>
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
          <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs space-y-3">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span className="font-mono text-sm">{selectedVehicle.registration_number}</span>
              <button
                onClick={() => setSelectedVehicle(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-white p-2 rounded-xl border border-slate-200/80">
                <span className="text-slate-400">Driver Contact:</span>
                <p className="font-bold text-slate-800 truncate">{selectedVehicle.driver_phone || 'N/A'}</p>
              </div>
              <div className="bg-white p-2 rounded-xl border border-slate-200/80">
                <span className="text-slate-400">Heading & Speed:</span>
                <p className="font-bold text-slate-800 flex items-center space-x-1">
                  <Compass className="h-3 w-3 text-teal-600" />
                  <span>{selectedVehicle.heading_degrees}° • {selectedVehicle.speed_kmh} km/h</span>
                </p>
              </div>
            </div>

            {trailPoints.length > 0 && (
              <div className="text-[11px] text-teal-700 font-semibold flex items-center space-x-1">
                <Navigation className="h-3.5 w-3.5 text-teal-600" />
                <span>Showing {trailPoints.length} breadcrumb telemetry logs on map</span>
              </div>
            )}

            <div className="flex items-center space-x-2 pt-1">
              <button
                onClick={() => focusVehicle(selectedVehicle)}
                className="flex-1 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px] hover:bg-slate-800 transition flex items-center justify-center space-x-1"
              >
                <MapPin className="h-3 w-3" />
                <span>Focus Truck</span>
              </button>
              {selectedVehicle.trip_id && (
                <button
                  onClick={() => navigate('/trips')}
                  className="py-1.5 px-3 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 font-bold text-[11px] hover:bg-teal-100 transition flex items-center space-x-1"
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