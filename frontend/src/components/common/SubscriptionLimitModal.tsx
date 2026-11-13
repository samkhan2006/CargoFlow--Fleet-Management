import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, X, ArrowUpRight, ShieldAlert, CheckCircle2 } from 'lucide-react';

export interface SubscriptionLimitData {
  resource?: string;
  current_usage?: number;
  limit?: number;
  plan?: string;
}

interface SubscriptionLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  limitData?: SubscriptionLimitData | null;
  title?: string;
  message?: string;
}

export const SubscriptionLimitModal: React.FC<SubscriptionLimitModalProps> = ({
  isOpen,
  onClose,
  limitData,
  title,
  message,
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const resourceRaw = limitData?.resource || 'resource';
  const resourceLabel =
    resourceRaw.toLowerCase() === 'vehicles'
      ? 'Vehicle Allowance'
      : resourceRaw.toLowerCase() === 'drivers'
      ? 'Driver Profiles'
      : resourceRaw.toLowerCase() === 'staff' || resourceRaw.toLowerCase() === 'staff_users' || resourceRaw.toLowerCase() === 'users'
      ? 'Staff User Seats'
      : resourceRaw.charAt(0).toUpperCase() + resourceRaw.slice(1);

  const currentUsage = limitData?.current_usage ?? 0;
  const limit = limitData?.limit ?? 0;
  const planName = limitData?.plan || 'Current';
  const percentage = limit > 0 ? Math.min(100, Math.round((currentUsage / limit) * 100)) : 100;

  const handleUpgrade = () => {
    onClose();
    navigate('/billing');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg bg-surface text-primary-text rounded-2xl shadow-2xl border border-border-theme overflow-hidden transition-colors"
        role="dialog"
        aria-modal="true"
        aria-labelledby="limit-modal-title"
      >
        {/* Accent top banner */}
        <div className="bg-gradient-to-r from-[#6045E8] via-[#4F35C2] to-[#7C3AED] px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner">
              <Zap className="w-5 h-5 text-amber-300 fill-amber-300" />
            </div>
            <div>
              <h3 id="limit-modal-title" className="text-lg font-bold tracking-tight text-white">
                {title || 'Subscription Plan Limit Reached'}
              </h3>
              <p className="text-xs text-white/80 font-medium">
                Active Tier: <span className="font-semibold text-white">{planName} Plan</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200">
            <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-sm leading-relaxed">
              {message ||
                `You have reached your ${resourceLabel} cap (${currentUsage} / ${limit}) on the ${planName} plan. Upgrade to the next tier to add more ${resourceLabel.toLowerCase()} and continue expanding your operations.`}
            </p>
          </div>

          {/* Usage meter */}
          <div className="bg-subtle border border-border-theme rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-primary-text">{resourceLabel} Quota</span>
              <span className="text-accent-primary font-bold">
                {currentUsage} / {limit} Used ({percentage}%)
              </span>
            </div>
            <div className="w-full bg-border-theme h-2.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  percentage >= 100 ? 'bg-rose-500' : percentage >= 80 ? 'bg-amber-500' : 'bg-accent-primary'
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[11px] text-secondary-text pt-1">
              <span>0%</span>
              <span className="font-medium text-rose-500">Capacity Exceeded (100%)</span>
            </div>
          </div>

          {/* Upgrade perks preview */}
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-bold text-secondary-text uppercase tracking-wider">
              Benefits of Upgrading:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-secondary-text">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent-primary shrink-0" />
                <span>Expanded fleet & driver capacity</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent-primary shrink-0" />
                <span>Additional staff user seats</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent-primary shrink-0" />
                <span>Live GPS tracking & telematics</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent-primary shrink-0" />
                <span>Priority support & audit logs</span>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-3 border-t border-border-theme">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 text-sm font-medium text-secondary-text hover:text-primary-text hover:bg-subtle rounded-xl transition-colors text-center cursor-pointer"
            >
              Maybe Later
            </button>
            <button
              type="button"
              onClick={handleUpgrade}
              className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold text-white bg-accent-primary hover:opacity-90 active:opacity-95 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 group cursor-pointer"
            >
              <span>Upgrade Plan Now</span>
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
