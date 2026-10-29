import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripsApi, trackingApi, financialApi } from '../../api/services';
import type { Trip } from '../../types';
import {
  Truck, Play, CheckCircle, AlertTriangle,
  DollarSign, Radio, Clock
} from 'lucide-react';

export const DriverDashboard: React.FC = () => {
  const queryClient = useQueryClient();

  const [trackingActive, setTrackingActive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>('GPS Ready');
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Modals
  const [odometerModal, setOdometerModal] = useState<{ open: boolean; type: 'start' | 'complete'; tripId: string }>({
    open: false,
    type: 'start',
    tripId: '',
  });
  const [odometerInput, setOdometerInput] = useState<number>(0);

  const [incidentModal, setIncidentModal] = useState<{ open: boolean; tripId: string }>({
    open: false,
    tripId: '',
  });
  const [incidentType, setIncidentType] = useState('breakdown');
  const [incidentDesc, setIncidentDesc] = useState('');

  const [expenseModal, setExpenseModal] = useState<{ open: boolean; tripId: string }>({
    open: false,
    tripId: '',
  });
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('FUEL');
  const [expenseDesc, setExpenseDesc] = useState('');

  // Fetch driver assigned trips
  const { data: myTrips = [], isLoading } = useQuery({
    queryKey: ['myTrips'],
    queryFn: tripsApi.getMyTrips,
    refetchInterval: 10000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: financialApi.getCategories,
  });

  // Start Trip Mutation
  const startTripMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.startTrip(id, { start_odometer: odo, source: 'driver_mobile' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      setOdometerModal({ open: false, type: 'start', tripId: '' });
      setTrackingActive(true); // Automatically engage GPS
      alert('Trip started! Live location sharing enabled.');
    },
    onError: (err: any) => alert(err.response?.data?.detail || 'Failed to start trip.'),
  });

  // Complete Trip Mutation
  const completeTripMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.completeTrip(id, { end_odometer: odo }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      setOdometerModal({ open: false, type: 'complete', tripId: '' });
      setTrackingActive(false);
      alert('Trip completed successfully!');
    },
    onError: (err: any) => alert(err.response?.data?.detail || 'Failed to complete trip.'),
  });

  // Report Incident Mutation
  const reportIncidentMutation = useMutation({
    mutationFn: ({ tripId, type, desc }: { tripId: string; type: string; desc: string }) =>
      tripsApi.reportIncident(tripId, {
        incident_type: type,
        description: desc,
        latitude: lastCoords?.lat,
        longitude: lastCoords?.lng,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      setIncidentModal({ open: false, tripId: '' });
      setIncidentDesc('');
      alert('Incident reported to dispatcher.');
    },
  });

  // Submit Expense Mutation
  const submitExpenseMutation = useMutation({
    mutationFn: ({ tripId, amount, code, desc }: { tripId: string; amount: string; code: string; desc: string }) => {
      const catObj = categories.find((c) => c.code === code) || categories[0];
      return financialApi.createExpense({
        trip: tripId,
        category: catObj?.id,
        amount,
        expense_date: new Date().toISOString().split('T')[0],
        payment_method: 'cash',
        description: desc,
      });
    },
    onSuccess: () => {
      setExpenseModal({ open: false, tripId: '' });
      setExpenseAmount('');
      setExpenseDesc('');
      alert('Expense submitted for finance approval.');
    },
  });

  // Real Browser Geolocation Streaming
  useEffect(() => {
    let watchId: number | null = null;

    if (trackingActive) {
      if ('geolocation' in navigator) {
        setGpsStatus('Sharing Active GPS...');
        watchId = navigator.geolocation.watchPosition(
          async (pos) => {
            const { latitude, longitude, speed, heading, accuracy } = pos.coords;
            setLastCoords({ lat: latitude, lng: longitude });
            setGpsStatus(`Transmitting: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);

            const activeTrip = myTrips.find((t: Trip) => t.status === 'in_progress');
            if (activeTrip) {
              try {
                await trackingApi.ingestLocation({
                  trip_id: activeTrip.id,
                  latitude,
                  longitude,
                  speed_kmh: speed ? Math.round(speed * 3.6) : 55,
                  heading_degrees: heading || 0,
                  accuracy_meters: accuracy || 5,
                  source: 'driver_mobile',
                  is_simulated: false,
                });
              } catch (e) {
                console.error('Ingest error:', e);
              }
            }
          },
          (err) => {
            setGpsStatus(`GPS error: ${err.message}. Using simulated fallback.`);
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
        );
      } else {
        setGpsStatus('Geolocation not supported on this browser.');
      }
    } else {
      setGpsStatus('Tracking Idle (Turn on during trip)');
    }

    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [trackingActive, myTrips]);

  const activeTrip = myTrips.find((t: Trip) => t.status === 'in_progress' || t.status === 'delayed');
  const upcomingTrips = myTrips.filter((t: Trip) => t.status === 'scheduled' || t.status === 'assigned');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-16">
      {/* Driver Mobile Header */}
      <div className="bg-slate-900 text-white p-5 rounded-3xl shadow-xl border border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-12 w-12 rounded-2xl bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold text-lg border border-teal-500/30">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Driver Trip Portal</h1>
              <p className="text-xs text-slate-400">Mobile-First In-Cab Assistant</p>
            </div>
          </div>

          {/* GPS Toggle Switch */}
          <div className="flex flex-col items-end">
            <button
              onClick={() => setTrackingActive(!trackingActive)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition shadow-sm ${
                trackingActive
                  ? 'bg-teal-500 text-white animate-pulse'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{trackingActive ? 'GPS ON' : 'GPS OFF'}</span>
            </button>
            <span className="text-[10px] text-teal-400 mt-1 max-w-[140px] truncate text-right">
              {gpsStatus}
            </span>
          </div>
        </div>
      </div>

      {/* Active Trip Banner Card */}
      {activeTrip ? (
        <div className="bg-white rounded-3xl p-6 border-2 border-teal-500 shadow-md space-y-4">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 bg-teal-50 text-teal-800 text-xs font-bold rounded-full border border-teal-200">
              ACTIVE SHIPMENT IN TRANSIT
            </span>
            <span className="text-xs font-mono font-bold text-slate-500">
              {activeTrip.trip_number}
            </span>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-400 uppercase">Origin</div>
            <div className="text-base font-bold text-slate-900">{activeTrip.origin_name}</div>
            <div className="my-2 border-l-2 border-dashed border-teal-300 pl-4 py-1 text-xs text-teal-700 font-semibold">
              Vehicle: {activeTrip.vehicle_registration} • Cargo: {activeTrip.cargo_description || 'General Freight'}
            </div>
            <div className="text-xs font-semibold text-slate-400 uppercase">Destination</div>
            <div className="text-base font-bold text-slate-900">{activeTrip.destination_name}</div>
          </div>

          {/* Quick Action Buttons for Active Trip */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
            <button
              onClick={() => {
                setOdometerInput(activeTrip.start_odometer || 0);
                setOdometerModal({ open: true, type: 'complete', tripId: activeTrip.id });
              }}
              className="flex flex-col items-center justify-center p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition shadow-xs"
            >
              <CheckCircle className="h-5 w-5 mb-1" />
              <span>Finish Trip</span>
            </button>

            <button
              onClick={() => setExpenseModal({ open: true, tripId: activeTrip.id })}
              className="flex flex-col items-center justify-center p-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition shadow-xs"
            >
              <DollarSign className="h-5 w-5 mb-1 text-teal-400" />
              <span>Add Expense</span>
            </button>

            <button
              onClick={() => setIncidentModal({ open: true, tripId: activeTrip.id })}
              className="flex flex-col items-center justify-center p-3 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl text-xs font-bold transition shadow-xs"
            >
              <AlertTriangle className="h-5 w-5 mb-1" />
              <span>Delay / Alert</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center text-slate-500">
          <Truck className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-800 text-sm">No Active Trip In Transit</h3>
          <p className="text-xs mt-1">Check upcoming assignments below to start your next journey.</p>
        </div>
      )}

      {/* Upcoming Assigned Trips */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <h2 className="font-bold text-slate-900 text-sm flex items-center">
          <Clock className="h-4 w-4 mr-2 text-teal-600" />
          <span>Assigned & Upcoming Trips ({upcomingTrips.length})</span>
        </h2>

        {upcomingTrips.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-4">No pending assignments at this time.</div>
        ) : (
          upcomingTrips.map((trip: Trip) => (
            <div
              key={trip.id}
              className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono text-slate-700">{trip.trip_number}</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
                  {trip.status.toUpperCase()}
                </span>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-900">{trip.origin_name}</div>
                <div className="text-xs text-slate-500">to {trip.destination_name}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Vehicle: {trip.vehicle_registration} • Distance: ~{trip.distance_km} km
                </div>
              </div>

              <button
                onClick={() => {
                  setOdometerInput(trip.start_odometer || 0);
                  setOdometerModal({ open: true, type: 'start', tripId: trip.id });
                }}
                className="w-full flex items-center justify-center py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs"
              >
                <Play className="h-4 w-4 mr-1.5" />
                <span>Start This Trip</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Odometer Modal */}
      {odometerModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900">
              {odometerModal.type === 'start' ? 'Confirm Start Odometer' : 'Enter End Odometer'}
            </h3>
            <p className="text-xs text-slate-500">
              Please enter the odometer reading (in km) shown on your truck dashboard.
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700">Odometer (km)</label>
              <input
                type="number"
                value={odometerInput}
                onChange={(e) => setOdometerInput(parseInt(e.target.value) || 0)}
                className="mt-1 block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-base font-bold font-mono focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                onClick={() => setOdometerModal({ open: false, type: 'start', tripId: '' })}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (odometerModal.type === 'start') {
                    startTripMutation.mutate({ id: odometerModal.tripId, odo: odometerInput });
                  } else {
                    completeTripMutation.mutate({ id: odometerModal.tripId, odo: odometerInput });
                  }
                }}
                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold"
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incident Modal */}
      {incidentModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900 flex items-center text-amber-600">
              <AlertTriangle className="h-5 w-5 mr-1.5" />
              <span>Report Delay or Breakdown</span>
            </h3>

            <div>
              <label className="text-xs font-bold text-slate-700">Incident Type</label>
              <select
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              >
                <option value="breakdown">Mechanical Breakdown</option>
                <option value="accident">Traffic Accident</option>
                <option value="delay">Congestion / Weather Delay</option>
                <option value="checkpoint_hold">Customs / Police Checkpoint Hold</option>
                <option value="other">Other Incident</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">Description</label>
              <textarea
                value={incidentDesc}
                onChange={(e) => setIncidentDesc(e.target.value)}
                rows={3}
                placeholder="Describe location and issue for the dispatcher..."
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                onClick={() => setIncidentModal({ open: false, tripId: '' })}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  reportIncidentMutation.mutate({
                    tripId: incidentModal.tripId,
                    type: incidentType,
                    desc: incidentDesc,
                  })
                }
                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold"
              >
                Submit Incident
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {expenseModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900 flex items-center">
              <DollarSign className="h-5 w-5 mr-1 text-teal-600" />
              <span>Submit Trip Expense</span>
            </h3>

            <div>
              <label className="text-xs font-bold text-slate-700">Category</label>
              <select
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">Amount (₹ INR)</label>
              <input
                type="number"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="e.g. 1500"
                className="mt-1 block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-base font-bold font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">Notes / Fuel Station</label>
              <input
                type="text"
                value={expenseDesc}
                onChange={(e) => setExpenseDesc(e.target.value)}
                placeholder="e.g. BPCL Diesel 50L cash payment"
                className="mt-1 block w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                onClick={() => setExpenseModal({ open: false, tripId: '' })}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  submitExpenseMutation.mutate({
                    tripId: expenseModal.tripId,
                    amount: expenseAmount,
                    code: expenseCategory,
                    desc: expenseDesc,
                  })
                }
                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold"
              >
                Submit Expense
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
