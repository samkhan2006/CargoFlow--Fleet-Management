import React from 'react';
import { TrendingUp, TrendingDown, ArrowUpRight } from 'lucide-react';

export interface StatCardProps {
  title?: string;
  label?: string;
  value: React.ReactNode;
  subtitle?: string;
  icon?: React.ReactNode;
  iconColor?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' | 'indigo' | 'violet';
  trend?: {
    value: string;
    isPositive?: boolean;
    label?: string;
  };
  badge?: React.ReactNode;
  badgeText?: string;
  badgeVariant?: 'neutral' | 'blue' | 'success' | 'warning' | 'danger';
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  label,
  value,
  subtitle,
  icon,
  iconColor = 'blue',
  trend,
  badge,
  badgeText,
  badgeVariant = 'neutral',
  actionText,
  onAction,
  className = '',
}) => {
  const displayTitle = title || label || '';

  const iconColorStyles = {
    blue: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-500/20',
    emerald: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/20',
    amber: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-500/20',
    rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-500/20',
    slate: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    indigo: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/20',
    violet: 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-100 dark:border-violet-500/20',
  };

  const badgeVariantStyles = {
    neutral: 'bg-subtle text-secondary-text border-border-theme',
    blue: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
    success: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    warning: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    danger: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
  };

  return (
    <div
      className={`bg-surface rounded-2xl border border-border-theme p-6 shadow-xs hover:border-accent-primary/40 transition-all duration-200 flex flex-col justify-between ${className}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[11px] font-bold text-secondary-text uppercase tracking-wider">
            {displayTitle}
          </span>
          {icon && (
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${iconColorStyles[iconColor]}`}
            >
              {icon}
            </div>
          )}
        </div>

        <div className="text-2xl lg:text-3xl font-black text-primary-text tracking-tight leading-none">
          {value}
        </div>

        {subtitle && (
          <p className="text-xs text-secondary-text mt-2 leading-relaxed font-normal">
            {subtitle}
          </p>
        )}
      </div>

      <div className="mt-5 pt-3.5 border-t border-border-theme flex items-center justify-between gap-2">
        {trend && (
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded-md font-bold text-[11px] ${
                trend.isPositive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-500/30'
                  : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200/60 dark:border-rose-500/30'
              }`}
            >
              {trend.isPositive ? (
                <TrendingUp className="w-3 h-3 mr-0.5" />
              ) : (
                <TrendingDown className="w-3 h-3 mr-0.5" />
              )}
              {trend.value}
            </span>
            {trend.label && (
              <span className="text-secondary-text font-medium text-[11px]">
                {trend.label}
              </span>
            )}
          </div>
        )}

        {badgeText && !trend && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border tracking-tight ${badgeVariantStyles[badgeVariant]}`}
          >
            {badgeText}
          </span>
        )}

        {badge && !trend && !badgeText && (
          <div>{badge}</div>
        )}

        {actionText && onAction && (
          <button
            onClick={onAction}
            className="inline-flex items-center text-xs font-bold text-accent-primary hover:opacity-80 transition ml-auto cursor-pointer"
          >
            <span>{actionText}</span>
            <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
          </button>
        )}
      </div>
    </div>
  );
};
