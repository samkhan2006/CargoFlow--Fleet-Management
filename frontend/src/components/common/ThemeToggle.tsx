import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export interface ThemeToggleProps {
  className?: string;
  size?: 'sm' | 'md';
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  className = '',
  size = 'md',
}) => {
  const { toggleTheme, isDark } = useTheme();

  const isSmall = size === 'sm';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`relative inline-flex items-center justify-center rounded-xl transition-all duration-200 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#6045E8]/40 border ${
        isDark
          ? 'bg-[#15121F] border-[#292438] text-[#C4B5FD] hover:text-white hover:bg-[#1B1728] hover:border-[#3D3552]'
          : 'bg-white border-[#E8E4F2] text-[#73718A] hover:text-[#171326] hover:bg-[#F7F5FC] hover:border-[#D5CEE8]'
      } ${
        isSmall ? 'p-1.5 h-8 w-8 text-xs' : 'p-2 h-9 w-9 text-sm'
      } ${className}`}
    >
      <span className="sr-only">{label}</span>
      {isDark ? (
        <Sun className={`${isSmall ? 'h-4 w-4' : 'h-4.5 w-4.5'} text-[#A78BFA] transition-transform duration-300 rotate-0 hover:rotate-45`} />
      ) : (
        <Moon className={`${isSmall ? 'h-4 w-4' : 'h-4.5 w-4.5'} text-[#6045E8] transition-transform duration-300 -rotate-12 hover:rotate-0`} />
      )}
    </button>
  );
};
