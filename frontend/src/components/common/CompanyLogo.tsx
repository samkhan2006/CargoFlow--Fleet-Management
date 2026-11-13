import React, { useState, useEffect } from 'react';
import { Building2 } from 'lucide-react';
import { getMediaUrl } from '../../utils/media';

export interface CompanyLogoProps {
  logo?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  imgClassName?: string;
  fallbackIconClassName?: string;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  logo,
  name,
  size = 'md',
  className = '',
  imgClassName = '',
  fallbackIconClassName = '',
}) => {
  const [hasError, setHasError] = useState(false);
  const mediaUrl = getMediaUrl(logo);

  // Reset error state when logo prop changes
  useEffect(() => {
    setHasError(false);
  }, [logo]);

  const sizeClasses = {
    xs: 'w-6 h-6',
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-16 h-16',
    xl: 'w-20 h-20',
  }[size];

  const iconSizes = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-8 h-8',
    xl: 'w-10 h-10',
  }[size];

  // If logo URL is valid and hasn't failed to load, render img
  if (mediaUrl && !hasError) {
    return (
      <img
        src={mediaUrl}
        alt={name ? `${name} Logo` : 'Company Logo'}
        className={`${sizeClasses} object-contain rounded-xl shrink-0 ${imgClassName} ${className}`}
        onError={() => setHasError(true)}
      />
    );
  }

  // Fallback building icon badge (never shows broken-image icon)
  return (
    <div
      className={`${sizeClasses} rounded-xl bg-accent-primary/15 text-accent-primary border border-accent-primary/25 flex items-center justify-center shrink-0 ${className}`}
      aria-label={name ? `${name} Logo` : 'Company Logo'}
    >
      <Building2 className={`${iconSizes} text-accent-primary ${fallbackIconClassName}`} />
    </div>
  );
};
