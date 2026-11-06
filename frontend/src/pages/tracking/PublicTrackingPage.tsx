import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { shipmentsApi } from '../../api/services';
import type { PublicTrackingData } from '../../types';
import {
  CheckCircle2, MapPin,
  ShieldCheck, AlertCircle, ArrowRight, Search
} from 'lucide-react';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { CargoFlowLogo } from '../../components/common/CargoFlowLogo';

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
    <div className="min-h-screen bg-main text-primary-text flex flex-col justify-between transition-colors duration-200">
      {/* Public Top Navbar */}
      <header className="border-b border-border-theme bg-surface/80 backdrop-blur-md px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <CargoFlowLogo variant="full" className="h-8 w-auto max-w-[170px]" />
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              to="/login"
              className="text-xs text-secondary-text hover:text-primary-text transition flex items-center space-x-1"
            >
              <span>Carrier Portal Login</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Tracking Content Area */}
      <main className="max-w-3xl w-full mx-auto px-4 py-8 flex-1 space-y-6">
        {/* Search Bar */}
        <div className="bg-surface p-3 rounded-2xl border border-border-theme shadow-lg">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
              <input
                type="text"
                placeholder="Enter Consignment Tracking Number or Secure Token..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme rounded-xl text-xs text-primary-text focus:ring-2 focus:ring-accent-primary placeholder:text-secondary-text/60"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Track Package
            </button>
          </form>
        </div>

        {loading && (
          <div className="py-20 text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent-primary mx-auto" />
            <p className="text-xs text-secondary-text mt-3">Connecting to carrier logistics gateway...</p>
          </div>
        )}

        {errorMsg && !loading && (
          <div className="bg-rose-500/10 border border-rose-500/30 p-6 rounded-3xl text-center space-y-2">
            <AlertCircle className="h-6 w-6 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-rose-500">Unable to locate consignment</p>
            <p className="text-xs text-secondary-text max-w-sm mx-auto">{errorMsg}</p>
          </div>
        )}

        {data && !loading && (
          <div className="bg-surface border border-border-theme rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
            {/* Top Header Card */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-border-theme">
              <div>
                <span className="text-[11px] font-bold text-accent-primary uppercase tracking-wider">
                  Carrier: {data.carrier_name}
                </span>
                <h1 className="text-2xl font-mono font-extrabold text-primary-text mt-0.5 tracking-tight">
                  {data.tracking_number}
                </h1>
                <p className="text-xs text-secondary-text mt-1">
                  Booked on {new Date(data.created_at).toLocaleDateString()}
                </p>
              </div>

              <div className="text-right self-start sm:self-auto">
                <span
                  className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                    data.status === 'delivered'
                      ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                      : 'bg-accent-primary/15 text-accent-primary border border-accent-primary/30'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{data.status_display || data.status}</span>
                </span>
                {data.delivered_at && (
                  <p className="text-[11px] text-emerald-500 mt-1 font-medium">
                    Delivered on {new Date(data.delivered_at).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {/* Route Corridor Nodes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-subtle p-4 rounded-2xl border border-border-theme text-xs">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-secondary-text">Origin Depot</span>
                <p className="font-bold text-primary-text text-sm flex items-center space-x-1.5">
                  <MapPin className="h-4 w-4 text-accent-primary" />
                  <span>{data.origin_name}</span>
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-secondary-text">Destination Address</span>
                <p className="font-bold text-primary-text text-sm flex items-center space-x-1.5">
                  <MapPin className="h-4 w-4 text-emerald-500" />
                  <span>{data.destination_name}</span>
                </p>
              </div>
            </div>

            {/* Cargo Details */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-subtle p-3 rounded-xl border border-border-theme">
                <span className="text-secondary-text">Package Description:</span>
                <p className="font-bold text-primary-text mt-0.5 truncate">{data.package_description}</p>
              </div>
              <div className="bg-subtle p-3 rounded-xl border border-border-theme">
                <span className="text-secondary-text">Weight & Quantity:</span>
                <p className="font-bold text-primary-text mt-0.5">{data.weight_kg} kg ({data.quantity} units)</p>
              </div>
              {data.recipient_name && (
                <div className="bg-subtle p-3 rounded-xl border border-border-theme col-span-2 sm:col-span-1">
                  <span className="text-secondary-text">Consignee Signee:</span>
                  <p className="font-bold text-emerald-500 mt-0.5">{data.recipient_name}</p>
                </div>
              )}
            </div>

            {/* Milestones Stepper Timeline */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold uppercase text-secondary-text tracking-wider">
                Consignment Milestones
              </h3>
              <div className="space-y-2 border-l-2 border-border-theme pl-4 ml-2">
                {data.events_timeline?.map((evt, idx) => (
                  <div key={idx} className="relative pb-2 last:pb-0">
                    <div className="absolute -left-[23px] top-0.5 h-3.5 w-3.5 rounded-full bg-accent-primary ring-4 ring-surface" />
                    <div className="text-xs font-bold text-primary-text">{evt.event}</div>
                    <div className="text-[11px] text-secondary-text">
                      {new Date(evt.timestamp).toLocaleString()}
                      {evt.recipient && ` • Received by ${evt.recipient}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Security Guarantee Banner */}
            <div className="p-3.5 bg-subtle border border-border-theme rounded-2xl flex items-center space-x-3 text-[11px] text-secondary-text">
              <ShieldCheck className="h-5 w-5 text-accent-primary shrink-0" />
              <span>
                Verified freight transit ledger. Opaque token authentication guarantees customer privacy with zero internal driver or carrier pricing exposure.
              </span>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border-theme text-center py-4 text-xs text-secondary-text">
        Powered by CargoFlow — Fleet Management Platform
      </footer>
    </div>
  );
};
