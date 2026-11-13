import React, { useState, useEffect } from 'react';
import { getMediaUrl, getInitials } from '../../utils/media';

export interface UserAvatarProps {
  avatar?: string | null;
  name?: string | null;
  email?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  className?: string;
  imgClassName?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatar,
  name,
  email,
  size = 'md',
  shape = 'circle',
  className = '',
  imgClassName = '',
}) => {
  const [hasError, setHasError] = useState(false);
  const mediaUrl = getMediaUrl(avatar);

  // Reset error state when avatar changes
  useEffect(() => {
    setHasError(false);
  }, [avatar]);

  const initials = getInitials(name, email);

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
    xl: 'w-22 h-22 text-2xl font-extrabold',
  }[size];

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';

  // If avatar URL is valid and hasn't failed to load, render img
  if (mediaUrl && !hasError) {
    return (
      <img
        src={mediaUrl}
        alt={name || email || 'User Avatar'}
        className={`${sizeClasses} ${shapeClass} object-cover shrink-0 ${imgClassName} ${className}`}
        onError={() => setHasError(true)}
      />
    );
  }

  // Fallback initials badge (never shows broken-image icon)
  return (
    <div
      className={`${sizeClasses} ${shapeClass} bg-accent-primary text-white font-bold flex items-center justify-center uppercase shrink-0 shadow-xs select-none ${className}`}
      aria-label={name || email || 'User Avatar'}
    >
      <span>{initials}</span>
    </div>
  );
};
