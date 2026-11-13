import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'white';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none';

  const sizeStyles = {
    xs: 'px-2.5 py-1 text-xs rounded-lg gap-1.5',
    sm: 'px-3 py-1.5 text-xs rounded-xl gap-1.5',
    md: 'px-4 py-2 text-sm rounded-xl gap-2',
    lg: 'px-5 py-2.5 text-base rounded-2xl gap-2.5',
  };

  const variantStyles = {
    primary: 'bg-accent-primary hover:opacity-90 active:opacity-95 text-white shadow-xs focus:ring-accent-primary/40 border border-accent-primary/30',
    secondary: 'bg-primary-text hover:opacity-90 active:opacity-95 text-surface shadow-xs focus:ring-primary-text/40 border border-border-theme',
    outline: 'bg-surface hover:bg-subtle active:bg-subtle/80 text-primary-text border border-border-theme shadow-2xs hover:border-accent-primary/40 focus:ring-accent-primary/20',
    ghost: 'bg-transparent hover:bg-subtle active:bg-subtle/80 text-secondary-text hover:text-primary-text focus:ring-accent-primary/20',
    danger: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-xs focus:ring-rose-500/40 border border-rose-700/30',
    white: 'bg-surface hover:bg-subtle active:bg-subtle/80 text-primary-text shadow-xs focus:ring-accent-primary/30 border border-border-theme',
  };

  return (
    <button
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        leftIcon && <span className="shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
};
