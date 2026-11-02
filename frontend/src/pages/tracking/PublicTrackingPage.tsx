import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { shipmentsApi } from '../../api/services';
import type { PublicTrackingData } from '../../types';
import {
  Truck, CheckCircle2, MapPin,
  ShieldCheck, AlertCircle, ArrowRight, Search
} from 'lucide-react';

export const PublicTrackingPage: React.FC = () => {
  const { token } = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();

  const activeToken = token || searchParams.get('token') || searchParams.get('tracking_number') || '';

  const [searchInput, setSearchInput] = useState('');
  const [data, setData] = useState<PublicTrackingData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchTracking = (identifier: string) => {
    if (!identifier) return;
    setLoading(true);
    setErrorMsg('');
    shipmentsApi
      .trackPublic(identifier)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMsg(err.response?.data?.detail || 'Consignment not found or tracking token is invalid.');
        setData(null);
        setLoading(false);
      });
  };

  useEffect(() => {
    if (activeToken) {
      fetchTracking(activeToken);
    }
  }, [activeToken]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      fetchTracking(searchInput.trim());
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
      {/* Public Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="h-9 w-9 bg-teal-500/10 text-teal-400 flex items-center justify-center rounded-xl border border-teal-500/20">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <span className="font-extrabold text-white text-base tracking-tight">CargoFlow Tracking Hub</span>
              <p className="text-[10px] text-teal-400 font-medium">Consignee Live Freight Verification</p>
            </div>
          </div>

          <Link
            to="/login"
            className="text-xs text-slate-400 hover:text-white transition flex items-center space-x-1"
          >
            <span>Carrier Portal Login</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </header>

      {/* Main Tracking Content Area */}
      <main className="max-w-3xl w-full mx-auto px-4 py-8 flex-1 space-y-6">
        {/* Search Bar */}
        <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700/80 shadow-lg">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Enter Consignment Tracking Number or Secure Token..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:ring-2 focus:ring-teal-500 placeholder-slate-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-slate-950 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Track Package
            </button>
          </form>
        </div>

        {loading && (
          <div className="py-20 text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-400 mx-auto" />
            <p className="text-xs text-slate-400 mt-3">Connecting to carrier logistics gateway...</p>
          </div>
        )}

        {errorMsg && !loading && (
          <div className="bg-rose-950/40 border border-rose-800/60 p-6 rounded-3xl text-center space-y-2">
            <AlertCircle className="h-6 w-6 text-rose-400 mx-auto" />
            <p className="text-sm font-bold text-rose-200">Unable to locate consignment</p>
            <p className="text-xs text-rose-300/80 max-w-sm mx-auto">{errorMsg}</p>
          </div>
        )}

        {data && !loading && (
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
            {/* Top Header Card */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-700/80">
              <div>
                <span className="text-[11px] font-bold text-teal-400 uppercase tracking-wider">
                  Carrier: {data.carrier_name}
                </span>
                <h1 className="text-2xl font-mono font-extrabold text-white mt-0.5 tracking-tight">
                  {data.tracking_number}
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Booked on {new Date(data.created_at).toLocaleDateString()}
                </p>
              </div>

              <div className="text-right self-start sm:self-auto">
                <span
                  className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                    data.status === 'delivered'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{data.status_display || data.status}</span>
                </span>
                {data.delivered_at && (
                  <p className="text-[11px] text-emerald-400 mt-1 font-medium">
                    Delivered on {new Date(data.delivered_at).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {/* Route Corridor Nodes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-900/60 p-4 rounded-2xl border border-slate-700/60 text-xs">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Origin Depot</span>
                <p className="font-bold text-white text-sm flex items-center space-x-1.5">
                  <MapPin className="h-4 w-4 text-teal-400" />
                  <span>{data.origin_name}</span>
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Destination Address</span>
                <p className="font-bold text-white text-sm flex items-center space-x-1.5">
                  <MapPin className="h-4 w-4 text-emerald-400" />
                  <span>{data.destination_name}</span>
                </p>
              </div>
            </div>

            {/* Cargo Details */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-700/40">
                <span className="text-slate-500">Package Description:</span>
                <p className="font-bold text-slate-200 mt-0.5 truncate">{data.package_description}</p>
              </div>
              <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-700/40">
                <span className="text-slate-500">Weight & Quantity:</span>
                <p className="font-bold text-slate-200 mt-0.5">{data.weight_kg} kg ({data.quantity} units)</p>
              </div>
              {data.recipient_name && (
                <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-700/40 col-span-2 sm:col-span-1">
                  <span className="text-slate-500">Consignee Signee:</span>
                  <p className="font-bold text-emerald-300 mt-0.5">{data.recipient_name}</p>
                </div>
              )}
            </div>

            {/* Milestones Stepper Timeline */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                Consignment Milestones
              </h3>
              <div className="space-y-2 border-l-2 border-slate-700 pl-4 ml-2">
                {data.events_timeline?.map((evt, idx) => (
                  <div key={idx} className="relative pb-2 last:pb-0">
                    <div className="absolute -left-[23px] top-0.5 h-3.5 w-3.5 rounded-full bg-teal-500 ring-4 ring-slate-900" />
                    <div className="text-xs font-bold text-white">{evt.event}</div>
                    <div className="text-[11px] text-slate-400">
                      {new Date(evt.timestamp).toLocaleString()}
                      {evt.recipient && ` • Received by ${evt.recipient}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Security Guarantee Banner */}
            <div className="p-3.5 bg-slate-900/80 border border-slate-700/80 rounded-2xl flex items-center space-x-3 text-[11px] text-slate-400">
              <ShieldCheck className="h-5 w-5 text-teal-400 flex-shrink-0" />
              <span>
                Verified freight transit ledger. Opaque token authentication guarantees customer privacy with zero internal driver or carrier pricing exposure.
              </span>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 text-center py-4 text-xs text-slate-500">
        Powered by CargoFlow — Fleet Management Platform
      </footer>
    </div>
  );
};
