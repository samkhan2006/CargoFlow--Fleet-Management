import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// English translations
import enCommon from './locales/en/common.json';
import enNavigation from './locales/en/navigation.json';
import enDashboard from './locales/en/dashboard.json';
import enFleet from './locales/en/fleet.json';
import enDrivers from './locales/en/drivers.json';
import enTrips from './locales/en/trips.json';
import enDocuments from './locales/en/documents.json';
import enExpenses from './locales/en/expenses.json';
import enMaintenance from './locales/en/maintenance.json';
import enNotifications from './locales/en/notifications.json';
import enReports from './locales/en/reports.json';
import enTeam from './locales/en/team.json';
import enSettings from './locales/en/settings.json';

// Hindi translations
import hiCommon from './locales/hi/common.json';
import hiNavigation from './locales/hi/navigation.json';
import hiDashboard from './locales/hi/dashboard.json';
import hiFleet from './locales/hi/fleet.json';
import hiDrivers from './locales/hi/drivers.json';
import hiTrips from './locales/hi/trips.json';
import hiDocuments from './locales/hi/documents.json';
import hiExpenses from './locales/hi/expenses.json';
import hiMaintenance from './locales/hi/maintenance.json';
import hiNotifications from './locales/hi/notifications.json';
import hiReports from './locales/hi/reports.json';
import hiTeam from './locales/hi/team.json';
import hiSettings from './locales/hi/settings.json';

// Marathi translations
import mrCommon from './locales/mr/common.json';
import mrNavigation from './locales/mr/navigation.json';
import mrDashboard from './locales/mr/dashboard.json';
import mrFleet from './locales/mr/fleet.json';
import mrDrivers from './locales/mr/drivers.json';
import mrTrips from './locales/mr/trips.json';
import mrDocuments from './locales/mr/documents.json';
import mrExpenses from './locales/mr/expenses.json';
import mrMaintenance from './locales/mr/maintenance.json';
import mrNotifications from './locales/mr/notifications.json';
import mrReports from './locales/mr/reports.json';
import mrTeam from './locales/mr/team.json';
import mrSettings from './locales/mr/settings.json';

export type SupportedLanguage = 'en' | 'hi' | 'mr';

export interface LanguageOption {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
];

export const resources = {
  en: {
    common: enCommon,
    navigation: enNavigation,
    dashboard: enDashboard,
    fleet: enFleet,
    drivers: enDrivers,
    trips: enTrips,
    documents: enDocuments,
    expenses: enExpenses,
    maintenance: enMaintenance,
    notifications: enNotifications,
    reports: enReports,
    team: enTeam,
    settings: enSettings,
  },
  hi: {
    common: hiCommon,
    navigation: hiNavigation,
    dashboard: hiDashboard,
    fleet: hiFleet,
    drivers: hiDrivers,
    trips: hiTrips,
    documents: hiDocuments,
    expenses: hiExpenses,
    maintenance: hiMaintenance,
    notifications: hiNotifications,
    reports: hiReports,
    team: hiTeam,
    settings: hiSettings,
  },
  mr: {
    common: mrCommon,
    navigation: mrNavigation,
    dashboard: mrDashboard,
    fleet: mrFleet,
    drivers: mrDrivers,
    trips: mrTrips,
    documents: mrDocuments,
    expenses: mrExpenses,
    maintenance: mrMaintenance,
    notifications: mrNotifications,
    reports: mrReports,
    team: mrTeam,
    settings: mrSettings,
  },
} as const;

const initialLanguage = (localStorage.getItem('fleetora_language') as SupportedLanguage) || 'en';

i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: [
    'common',
    'navigation',
    'dashboard',
    'fleet',
    'drivers',
    'trips',
    'documents',
    'expenses',
    'maintenance',
    'notifications',
    'reports',
    'team',
    'settings',
  ],
  interpolation: {
    escapeValue: false, // React already escapes values
  },
  returnNull: false,
  returnEmptyString: false,
});

/**
 * Locale-aware date formatting
 */
export const formatDate = (
  dateInput: string | number | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string => {
  if (!dateInput) return '—';
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);

    const lang = i18n.language || 'en';
    const localeMap: Record<string, string> = {
      en: 'en-IN',
      hi: 'hi-IN',
      mr: 'mr-IN',
    };
    const locale = localeMap[lang] || 'en-IN';

    const defaultOptions: Intl.DateTimeFormatOptions = options || {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    };

    return new Intl.DateTimeFormat(locale, defaultOptions).format(d);
  } catch {
    return String(dateInput);
  }
};

/**
 * Locale-aware currency formatting (INR)
 */
export const formatCurrency = (
  amount: number | string | null | undefined,
  options?: Intl.NumberFormatOptions
): string => {
  if (amount === null || amount === undefined || amount === '') return '₹0';
  const val = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(val)) return '₹0';

  const lang = i18n.language || 'en';
  const localeMap: Record<string, string> = {
    en: 'en-IN',
    hi: 'hi-IN',
    mr: 'mr-IN',
  };
  const locale = localeMap[lang] || 'en-IN';

  const defaultOptions: Intl.NumberFormatOptions = {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
    ...options,
  };

  return new Intl.NumberFormat(locale, defaultOptions).format(val);
};

/**
 * Locale-aware number formatting
 */
export const formatNumber = (
  num: number | string | null | undefined,
  options?: Intl.NumberFormatOptions
): string => {
  if (num === null || num === undefined || num === '') return '0';
  const val = typeof num === 'string' ? parseFloat(num) : num;
  if (isNaN(val)) return '0';

  const lang = i18n.language || 'en';
  const localeMap: Record<string, string> = {
    en: 'en-IN',
    hi: 'hi-IN',
    mr: 'mr-IN',
  };
  const locale = localeMap[lang] || 'en-IN';

  return new Intl.NumberFormat(locale, options).format(val);
};

export default i18n;
