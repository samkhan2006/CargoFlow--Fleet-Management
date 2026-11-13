import React, { useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { Truck } from 'lucide-react';

export interface CargoFlowLogoProps {
  variant?: 'full' | 'icon';
  themeMode?: 'auto' | 'light' | 'dark';
  className?: string;
  imgClassName?: string;
  alt?: string;
}

export const CargoFlowLogo: React.FC<CargoFlowLogoProps> = ({
  variant = 'full',
  themeMode = 'auto',
  className = '',
  imgClassName = '',
  alt = 'CargoFlow Fleet Management',
}) => {
  const { isDark } = useTheme();
  const [hasError, setHasError] = useState(false);

  const activeDark = themeMode === 'dark' ? true : themeMode === 'light' ? false : isDark;

  const logoSrc = variant === 'icon'
    ? '/cargoflow-icon.png'
    : activeDark
    ? '/cargoflow-logo-dark.png'
    : '/cargoflow-logo-light.png';

  if (!hasError) {
    return (
      <img
        src={logoSrc}
        alt={alt}
        onError={() => setHasError(true)}
        className={`object-contain transition-opacity duration-200 ${
          variant === 'icon' ? 'h-8 w-auto' : 'h-8 w-auto max-w-[170px]'
        } ${imgClassName} ${className}`}
      />
    );
  }

  // Graceful fallback if image genuinely fails to load
  return (
    <div className={`flex items-center space-x-2 shrink-0 ${className}`}>
      <div className="h-8 w-8 rounded-xl bg-accent/20 text-accent flex items-center justify-center font-bold border border-accent/30 shadow-xs">
        <Truck className="h-4 w-4" />
      </div>
      {variant === 'full' && (
        <span className="font-extrabold text-base tracking-tight text-primary-text">
          CargoFlow
        </span>
      )}
    </div>
  );
};
