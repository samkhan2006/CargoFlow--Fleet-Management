import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { authApi } from '../../api/services';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n';

interface LanguageSelectorProps {
  variant?: 'light' | 'dark' | 'auto';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ variant = 'auto' }) => {
  const { i18n } = useTranslation();
  const { user } = useAuth();
  const { isDark: themeIsDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLang = (i18n.language as SupportedLanguage) || 'en';
  const activeLangOption =
    SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];

  const isDark = variant === 'auto' ? themeIsDark : variant === 'dark';

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectLanguage = async (code: SupportedLanguage) => {
    setIsOpen(false);
    if (code === currentLang) return;

    // Immediately switch UI
    await i18n.changeLanguage(code);
    localStorage.setItem('fleetora_language', code);

    // If authenticated, persist to user profile in backend database
    if (user?.id) {
      try {
        await authApi.updateProfile({ preferred_language: code });
      } catch (err) {
        console.warn('Failed to persist language preference to backend profile:', err);
      }
    }
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#6045E8]/40 border ${
          isDark
            ? 'bg-[#15121F] text-[#F4F1FA] hover:bg-[#1B1728] border-[#292438]'
            : 'bg-white hover:bg-[#F7F5FC] text-[#171326] border-[#E8E4F2] shadow-xs'
        }`}
        title="Select Language / भाषा निवडा / भाषा चुनें"
      >
        <Globe className={`h-4 w-4 ${isDark ? 'text-[#A78BFA]' : 'text-[#6045E8]'}`} />
        <span className="font-medium">{activeLangOption.nativeName}</span>
        <ChevronDown className={`h-3 w-3 opacity-60 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          className={`absolute right-0 mt-1.5 w-48 rounded-2xl shadow-xl z-50 py-1.5 border animate-in fade-in zoom-in-95 duration-150 ${
            isDark
              ? 'bg-[#15121F] border-[#292438] text-[#F4F1FA]'
              : 'bg-white border-[#E8E4F2] text-[#171326]'
          }`}
        >
          <div className={`px-3 py-1.5 border-b text-[10px] font-bold uppercase tracking-wider ${
            isDark ? 'border-[#292438] text-[#9691A8]' : 'border-[#E8E4F2] text-[#73718A]'
          }`}>
            Select Language / भाषा
          </div>

          <div className="py-1">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = lang.code === currentLang;
              return (
                <button
                  key={lang.code}
                  onClick={() => handleSelectLanguage(lang.code)}
                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between transition cursor-pointer ${
                    isSelected
                      ? isDark
                        ? 'bg-[#2B2141] text-[#C4B5FD] font-bold'
                        : 'bg-[#F0EBFF] text-[#6045E8] font-bold'
                      : isDark
                      ? 'text-[#9691A8] hover:bg-[#1B1728] hover:text-[#F4F1FA]'
                      : 'text-[#73718A] hover:bg-[#F7F5FC] hover:text-[#171326]'
                  }`}
                >
                  <span className="flex items-center space-x-2">
                    <span className="uppercase text-[10px] tracking-wider font-mono opacity-60">{lang.code}</span>
                    <span>{lang.nativeName}</span>
                  </span>
                  {isSelected && <Check className={`h-3.5 w-3.5 ${isDark ? 'text-[#C4B5FD]' : 'text-[#6045E8]'}`} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
