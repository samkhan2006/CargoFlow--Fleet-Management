import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Inbox,
  title,
  description,
  actionText,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center bg-surface rounded-3xl border border-dashed border-border-theme transition-colors">
      <div className="h-14 w-14 rounded-2xl bg-subtle flex items-center justify-center text-secondary-text mb-4 border border-border-theme">
        <Icon className="h-7 w-7 text-accent-primary" />
      </div>
      <h3 className="text-base font-bold text-primary-text tracking-tight">{title}</h3>
      <p className="text-xs text-secondary-text max-w-sm mt-1 mb-5 leading-relaxed">{description}</p>
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="inline-flex items-center px-4 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
        >
          {actionText}
        </button>
      )}
    </div>
  );
};
