import React from 'react';

export type StatusVariant =
  | 'available'
  | 'on_trip'
  | 'in_maintenance'
  | 'decommissioned'
  | 'scheduled'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'delayed'
  | 'cancelled'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'expired'
  | 'expiring_soon'
  | 'valid'
  | 'verified'
  | 'pending_verification'
  | 'correction_required';

const VARIANT_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  // Available / Completed / Approved / Valid / Active / Verified / Compliant
  compliant: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  verified: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  available: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  completed: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  approved: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  valid: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  active: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },

  // In Transit / Progress / Assigned
  on_trip: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  in_progress: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  assigned: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  scheduled: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' },

  // Maintenance / Expiring Soon / Warning / Verification States / Pending Review
  pending_review: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  pending_verification: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  correction_required: { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  in_maintenance: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  delayed: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  expiring_soon: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  submitted: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  trialing: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },

  // Cancelled / Decommissioned / Rejected / Expired / Non-Compliant
  non_compliant: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  decommissioned: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  cancelled: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  rejected: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  expired: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  past_due: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
};

interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className = '' }) => {
  const normKey = status.toLowerCase();
  const style = VARIANT_STYLES[normKey] || { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border tracking-tight ${style.bg} ${style.text} ${style.border} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full mr-1.5 ${style.text.replace('text-', 'bg-')}`} />
      {label || status.replace(/_/g, ' ').toUpperCase()}
    </span>
  );
};
