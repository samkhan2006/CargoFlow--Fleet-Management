import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/services';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n';

interface LanguageSelectorProps {
  variant?: 'light' | 'dark' | 'compact';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ variant = 'light' }) => {
  const { i18n } = useTranslation();
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLang = (i18n.language as SupportedLanguage) || 'en';
  const activeLangOption =
    SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];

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
        // Silently preserve local preference if network/offline
        console.warn('Failed to persist language preference to backend profile:', err);
      }
    }
  };

  const isDark = variant === 'dark';

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
          isDark
            ? 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white border border-slate-700'
            : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 shadow-xs'
        }`}
        title="Select Language / भाषा निवडा / भाषा चुनें"
      >
        <Globe className={`h-4 w-4 ${isDark ? 'text-teal-400' : 'text-teal-600'}`} />
        <span className="font-medium">{activeLangOption.nativeName}</span>
        <ChevronDown className={`h-3 w-3 opacity-60 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          className={`absolute right-0 mt-1.5 w-48 rounded-2xl shadow-xl z-50 py-1.5 border animate-in fade-in zoom-in-95 duration-150 ${
            isDark
              ? 'bg-slate-900 border-slate-800 text-slate-200'
              : 'bg-white border-slate-100 text-slate-800'
          }`}
        >
          <div className="px-3 py-1.5 border-b border-slate-100/10 text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                        ? 'bg-teal-500/15 text-teal-300 font-bold'
                        : 'bg-teal-50 text-teal-800 font-bold'
                      : isDark
                      ? 'hover:bg-slate-800 text-slate-300 hover:text-white'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-bold leading-tight">{lang.nativeName}</span>
                    <span className="text-[10px] text-slate-400">{lang.name}</span>
                  </div>
                  {isSelected && (
                    <Check className={`h-4 w-4 ${isDark ? 'text-teal-400' : 'text-teal-600'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
