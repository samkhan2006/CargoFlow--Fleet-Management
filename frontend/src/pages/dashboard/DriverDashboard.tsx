import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripsApi, trackingApi, financialApi } from '../../api/services';
import type { Trip, RouteStop } from '../../types';
import {
  Truck, Play, CheckCircle, AlertTriangle, DollarSign,
  Radio, Clock, Phone, FileCheck, CheckCircle2,
  PenTool, RotateCcw, Plus
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';

export const DriverDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const { success, error, info } = useToast();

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

  // Proof of Delivery Modal
  const [podModal, setPodModal] = useState<{ open: boolean; tripId: string; stopId?: string }>({
    open: false,
    tripId: '',
  });
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [podNotes, setPodNotes] = useState('');
  const [signatureData, setSignatureData] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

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

  const { data: myExpenses = [] } = useQuery({
    queryKey: ['my-expenses'],
    queryFn: () => financialApi.getExpenses(),
  });

  const { data: myIncidents = [] } = useQuery({
    queryKey: ['driver-incidents'],
    queryFn: () => tripsApi.getIncidents(),
  });

  // Start Trip Mutation
  const startTripMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.startTrip(id, { start_odometer: odo, source: 'driver_mobile' }),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      setOdometerModal({ open: false, type: 'start', tripId: '' });
      setTrackingActive(true);
      success('Trip Started', data.message || 'Corridor dispatch started! Live location sharing engaged.');
    },
    onError: (err: any) => {
      error('Cannot Start Trip', err.response?.data?.detail || 'Failed to start trip.');
    },
  });

  // Complete Trip Mutation
  const completeTripMutation = useMutation({
    mutationFn: ({ id, odo }: { id: string; odo: number }) =>
      tripsApi.completeTrip(id, { end_odometer: odo }),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      setOdometerModal({ open: false, type: 'complete', tripId: '' });
      setTrackingActive(false);
      success('Trip Completed', data.message || 'Freight corridor completed successfully.');
    },
    onError: (err: any) => {
      error('Cannot Complete Trip', err.response?.data?.detail || 'Failed to complete trip.');
    },
  });

  // Complete Stop Mutation
  const completeStopMutation = useMutation({
    mutationFn: (stopId: string) => tripsApi.completeStop(stopId),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      success('Stop Completed', data.message || 'Route waypoint marked as completed.');
    },
    onError: (err: any) => {
      error('Action Failed', err.response?.data?.detail || 'Failed to complete stop.');
    },
  });

  // Submit Proof of Delivery Mutation
  const submitPodMutation = useMutation({
    mutationFn: () => {
      if (!signatureData) {
        throw new Error('Consignee signature is required. Please capture the consignee signature on screen.');
      }
      return tripsApi.submitProofOfDelivery(podModal.tripId, {
        stop: podModal.stopId || null,
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        notes: podNotes,
        signature_data: signatureData,
        latitude: lastCoords?.lat,
        longitude: lastCoords?.lng,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myTrips'] });
      setPodModal({ open: false, tripId: '' });
      setRecipientName('');
      setRecipientPhone('');
      setPodNotes('');
      setSignatureData('');
      success('Proof of Delivery Recorded', 'Consignee signature & timestamp verified on ledger.');
    },
    onError: (err: any) => {
      error('POD Failed', err.response?.data?.detail || 'Could not record proof of delivery.');
    },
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
      queryClient.invalidateQueries({ queryKey: ['driver-incidents'] });
      setIncidentModal({ open: false, tripId: '' });
      setIncidentDesc('');
      info('Alert Transmitted', 'Roadside incident dispatched to logistics fleet manager.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.response?.data?.message || 'Unable to submit incident.';
      error('Incident Report Failed', msg);
    },
  });

  // Submit Expense Mutation
  const submitExpenseMutation = useMutation({
    mutationFn: ({ tripId, amount, code, desc }: { tripId: string; amount: string; code: string; desc: string }) => {
      const catObj = categories.find((c) => c.code === code) || categories.find((c) => c.id === code) || categories[0];
      const payload: any = {
        category: catObj?.id || code,
        amount,
        expense_date: new Date().toISOString().split('T')[0],
        payment_method: 'cash',
        description: desc,
      };
      if (tripId) payload.trip = tripId;
      return financialApi.createExpense(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-expenses'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      setExpenseModal({ open: false, tripId: '' });
      setExpenseAmount('');
      setExpenseDesc('');
      success('Expense Logged', 'Expense record submitted to accountant review queue.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.response?.data?.message || (err.response?.data && typeof err.response.data === 'object' ? Object.values(err.response.data).flat().join(' ') : 'Unable to log expense.');
      error('Expense Submission Failed', msg);
    },
  });

  // Real Browser Geolocation Streaming
  useEffect(() => {
    let watchId: number | null = null;

    if (trackingActive) {
      if ('geolocation' in navigator) {
        setGpsStatus('Live GPS Broadcasting...');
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
            setGpsStatus(`GPS: ${err.message}.`);
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
        );
      } else {
        setGpsStatus('Geolocation not supported on browser.');
      }
    } else {
      setGpsStatus('GPS Ready (Standby)');
    }

    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [trackingActive, myTrips]);

  // Canvas Signature Capture Helpers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current) {
      setSignatureData(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureData('');
  };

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
              <h1 className="text-xl font-bold tracking-tight">Driver Workspace</h1>
              <p className="text-xs text-slate-400">Mobile-First In-Cab Assistant</p>
            </div>
          </div>

          {/* GPS Toggle Switch */}
          <div className="flex flex-col items-end">
            <button
              onClick={() => setTrackingActive(!trackingActive)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition shadow-sm cursor-pointer ${
                trackingActive
                  ? 'bg-teal-500 text-slate-950 font-extrabold animate-pulse'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{trackingActive ? 'GPS ACTIVE' : 'GPS STANDBY'}</span>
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
              ACTIVE FREIGHT CORRIDOR
            </span>
            <span className="text-xs font-mono font-bold text-slate-500">
              {activeTrip.trip_number}
            </span>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-400 uppercase">Origin Depot</div>
            <div className="text-base font-bold text-slate-900">{activeTrip.origin_name}</div>
            <div className="my-2 border-l-2 border-dashed border-teal-300 pl-4 py-1 text-xs text-teal-700 font-semibold">
              Vehicle: {activeTrip.vehicle_registration} • Cargo: {activeTrip.cargo_description || 'General Freight'}
            </div>
            <div className="text-xs font-semibold text-slate-400 uppercase">Destination Terminal</div>
            <div className="text-base font-bold text-slate-900">{activeTrip.destination_name}</div>
          </div>

          {/* Route Stops Execution Sub-card */}
          {activeTrip.stops && activeTrip.stops.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>Route Stops & Pickups ({activeTrip.stops.length})</span>
                <span className="text-slate-400 font-normal">Sequence order</span>
              </div>

              <div className="space-y-2">
                {activeTrip.stops.map((stop: RouteStop) => (
                  <div
                    key={stop.id}
                    className={`p-3 rounded-2xl border transition text-xs space-y-1.5 ${
                      stop.is_completed
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="h-5 w-5 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px]">
                          {stop.stop_order}
                        </span>
                        <span className="font-bold text-slate-900">{stop.stop_name}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 capitalize">
                        {stop.stop_type_display || stop.stop_type}
                      </span>
                    </div>

                    {(stop.delivery_instructions || stop.notes) && (
                      <p className="text-[11px] text-slate-600 pl-7">
                        {stop.delivery_instructions || stop.notes}
                      </p>
                    )}

                    <div className="flex items-center justify-between pl-7 pt-1">
                      {stop.contact_phone ? (
                        <a
                          href={`tel:${stop.contact_phone}`}
                          className="inline-flex items-center space-x-1 text-teal-700 font-bold text-[11px] hover:underline"
                        >
                          <Phone className="h-3 w-3" />
                          <span>Call: {stop.contact_person || stop.contact_phone}</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400">No contact phone</span>
                      )}

                      {stop.is_completed ? (
                        <span className="inline-flex items-center space-x-1 text-emerald-700 font-bold text-[11px]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Completed</span>
                        </span>
                      ) : (
                        <div className="flex space-x-1.5">
                          {stop.stop_type === 'dropoff' && (
                            <button
                              onClick={() => setPodModal({ open: true, tripId: activeTrip.id, stopId: stop.id })}
                              className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-[11px] font-bold transition flex items-center space-x-1"
                            >
                              <FileCheck className="h-3 w-3" />
                              <span>Sign POD</span>
                            </button>
                          )}
                          <button
                            onClick={() => completeStopMutation.mutate(stop.id)}
                            disabled={completeStopMutation.isPending}
                            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold transition"
                          >
                            Mark Done
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Action Buttons for Active Trip */}
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100">
            <button
              onClick={() => {
                setOdometerInput(activeTrip.start_odometer || 0);
                setOdometerModal({ open: true, type: 'complete', tripId: activeTrip.id });
              }}
              className="flex flex-col items-center justify-center p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-[11px] font-bold transition shadow-xs cursor-pointer"
            >
              <CheckCircle className="h-4 w-4 mb-1" />
              <span>Finish Trip</span>
            </button>

            <button
              onClick={() => setPodModal({ open: true, tripId: activeTrip.id })}
              className="flex flex-col items-center justify-center p-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-2xl text-[11px] font-bold transition shadow-xs cursor-pointer"
            >
              <FileCheck className="h-4 w-4 mb-1" />
              <span>Record POD</span>
            </button>

            <button
              onClick={() => setExpenseModal({ open: true, tripId: activeTrip.id })}
              className="flex flex-col items-center justify-center p-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-[11px] font-bold transition shadow-xs cursor-pointer"
            >
              <DollarSign className="h-4 w-4 mb-1 text-teal-400" />
              <span>Add Expense</span>
            </button>

            <button
              onClick={() => setIncidentModal({ open: true, tripId: activeTrip.id })}
              className="flex flex-col items-center justify-center p-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl text-[11px] font-bold transition shadow-xs cursor-pointer"
            >
              <AlertTriangle className="h-4 w-4 mb-1" />
              <span>Road Alert</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center text-slate-500">
          <Truck className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-800 text-sm">No Active Corridor In Transit</h3>
          <p className="text-xs mt-1">Review upcoming assignments below to start your next scheduled journey.</p>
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
                className="w-full flex items-center justify-center py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
              >
                <Play className="h-4 w-4 mr-1.5" />
                <span>Start This Trip</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Driver Submitted Expenses */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900 text-sm flex items-center">
            <DollarSign className="h-4 w-4 mr-2 text-teal-600" />
            <span>My Submitted Expenses ({myExpenses.length})</span>
          </h2>
          <button
            onClick={() => setExpenseModal({ open: true, tripId: activeTrip?.id || '' })}
            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center space-x-1"
          >
            <Plus className="h-3 w-3" />
            <span>Log Expense</span>
          </button>
        </div>

        {myExpenses.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-3">No expenses recorded yet.</div>
        ) : (
          <div className="space-y-2">
            {myExpenses.slice(0, 5).map((exp: any) => (
              <div key={exp.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-800">
                    ₹{parseFloat(exp.amount).toLocaleString('en-IN')} • {exp.category_name || exp.category}
                  </div>
                  <div className="text-[11px] text-slate-500">{exp.expense_date} • {exp.description || 'No description'}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${
                  exp.status === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                  exp.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                }`}>
                  {exp.status_display || exp.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Driver Reported Incidents */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3">
        <h2 className="font-bold text-slate-900 text-sm flex items-center">
          <AlertTriangle className="h-4 w-4 mr-2 text-amber-600" />
          <span>My Incident Reports ({myIncidents.length})</span>
        </h2>

        {myIncidents.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-3">No incidents reported. Safe driving!</div>
        ) : (
          <div className="space-y-2">
            {myIncidents.slice(0, 5).map((inc: any) => (
              <div key={inc.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-800 capitalize">
                    {inc.incident_type_display || inc.incident_type} {inc.trip_number && `• Trip #${inc.trip_number}`}
                  </div>
                  <div className="text-[11px] text-slate-500">{inc.description}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                  inc.is_resolved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}>
                  {inc.is_resolved ? 'Resolved' : 'Under Review'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Proof of Delivery (POD) Modal */}
      {podModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-teal-50 text-teal-700 rounded-xl">
                  <FileCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Record Proof of Delivery</h3>
                  <p className="text-[11px] text-slate-400">Consignee sign-off confirmation</p>
                </div>
              </div>
              <button
                onClick={() => setPodModal({ open: false, tripId: '' })}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Recipient / Consignee Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Sharma (Store Mgr)"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Recipient Phone</label>
                <input
                  type="text"
                  placeholder="+91 98765 43210"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Delivery Notes / Seal #</label>
                <input
                  type="text"
                  placeholder="Received in good condition, seal #8812 verified"
                  value={podNotes}
                  onChange={(e) => setPodNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Digital Signature Canvas Pad */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700 flex items-center space-x-1">
                    <PenTool className="h-3.5 w-3.5 text-teal-600" />
                    <span>Consignee Signature (Sign on screen)</span>
                  </label>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="text-[10px] text-slate-400 hover:text-slate-600 flex items-center space-x-1"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    <span>Clear</span>
                  </button>
                </div>
                <div className="border border-slate-300 rounded-2xl bg-slate-50 overflow-hidden touch-none">
                  <canvas
                    ref={canvasRef}
                    width={320}
                    height={120}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    className="w-full h-[120px] bg-slate-50 cursor-crosshair"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Sign with finger or stylus above.</p>
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">
                    Or upload signed delivery challan / paper receipt photo
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        setSignatureData(reader.result as string);
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                  />
                  {signatureData && (
                    <p className="text-[10px] text-emerald-600 font-bold mt-1">✓ Signature / POD document attached</p>
                  )}
                </div>
              </div>

              <div className="flex space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPodModal({ open: false, tripId: '' })}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitPodMutation.isPending || !recipientName || !signatureData}
                  onClick={() => submitPodMutation.mutate()}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition disabled:opacity-50"
                >
                  {submitPodMutation.isPending ? 'Saving POD...' : 'Confirm Delivery'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
