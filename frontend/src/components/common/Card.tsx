import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: 'default' | 'flat' | 'elevated' | 'glass' | 'dark';
  padding?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  hoverEffect?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  padding = 'md',
  hoverEffect = false,
  className = '',
  ...props
}) => {
  const baseStyles = 'rounded-2xl transition-all duration-200';

  const variantStyles = {
    default: 'bg-surface text-primary-text border border-border-theme shadow-xs',
    flat: 'bg-subtle text-primary-text border border-border-theme',
    elevated: 'bg-surface text-primary-text border border-border-theme shadow-md',
    glass: 'bg-surface/80 backdrop-blur-md border border-border-theme shadow-sm',
    dark: 'bg-[#15121F] border border-[#292438] text-[#F4F1FA] shadow-xl',
  };

  const paddingStyles = {
    none: 'p-0',
    sm: 'p-3.5 sm:p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
    xl: 'p-8 sm:p-10',
  };

  const hoverStyles = hoverEffect
    ? 'hover:-translate-y-0.5 hover:shadow-md hover:border-accent-primary/40'
    : '';

  return (
    <div
      className={`${baseStyles} ${variantStyles[variant]} ${paddingStyles[padding]} ${hoverStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, description, action, className = '' }) => (
  <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 ${className}`}>
    <div>
      {title && (
        <h3 className="text-base sm:text-lg font-bold text-primary-text tracking-tight">
          {title}
        </h3>
      )}
      {description && (
        <p className="text-xs sm:text-sm text-secondary-text mt-0.5 font-normal">
          {description}
        </p>
      )}
    </div>
    {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
  </div>
);
