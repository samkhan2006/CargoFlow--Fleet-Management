import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Truck, Users, MapPin, DollarSign, Wrench, FileText,
  CreditCard, LayoutDashboard, Bell, LogOut, ChevronRight,
  Menu, X, BarChart3,
  AlertTriangle, AlertCircle, CheckCircle2, Info, ExternalLink, Check,
  Package, Building2, Warehouse, Settings, ShieldCheck
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '../api/services';
import type { NotificationItem } from '../types';
import { NotificationSettingsModal } from './NotificationSettingsModal';
import { Pagination } from './common/Pagination';
import { LanguageSelector } from './common/LanguageSelector';
import { ThemeToggle } from './common/ThemeToggle';
import { UserAvatar } from './common/UserAvatar';
import { CompanyLogo } from './common/CompanyLogo';
import { CargoFlowLogo } from './common/CargoFlowLogo';
import { useTranslation } from 'react-i18next';

const formatTimeAgo = (dateStr: string) => {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  } catch {
    return dateStr;
  }
};

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, company, subscription, logout } = useAuth();
  const { t } = useTranslation(['navigation', 'common', 'notifications']);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'critical'>('all');
  const [notifSettingsOpen, setNotifSettingsOpen] = useState(false);

  // Fetch in-app notifications
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.getNotifications,
    refetchInterval: 30000,
  });

  const markAllReadMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markOneReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const [notifPage, setNotifPage] = useState(1);
  const notifPageSize = 10;

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const criticalCount = notifications.filter((n) => n.severity === 'critical' || n.severity === 'warning').length;

  const filteredNotifications = notifications.filter((n) => {
    if (notifFilter === 'unread') return !n.is_read;
    if (notifFilter === 'critical') return n.severity === 'critical' || n.severity === 'warning';
    return true;
  });

  const notifTotalPages = Math.ceil(filteredNotifications.length / notifPageSize) || 1;
  const paginatedNotifications = filteredNotifications.slice(
    (notifPage - 1) * notifPageSize,
    notifPage * notifPageSize
  );

  const hasLiveTracking = role === 'superadmin' || !!subscription?.has_live_tracking;
  const hasAdvancedAnalytics = role === 'superadmin' || !!subscription?.has_advanced_analytics;

  const getNavLinks = () => {
    if (role === 'superadmin') {
      return [
        { name: t('navigation:platform_admin'), path: '/', icon: LayoutDashboard },
        { name: t('navigation:subscription_plans'), path: '/billing', icon: CreditCard },
        { name: t('navigation:reports_analytics'), path: '/reports', icon: BarChart3 },
      ];
    }

    if (role === 'driver') {
      const links = [
        { name: t('navigation:my_driver_portal'), path: '/', icon: Truck },
      ];
      if (hasLiveTracking) {
        links.push({ name: t('navigation:live_map'), path: '/map', icon: MapPin });
      }
      links.push({ name: t('navigation:my_expenses'), path: '/expenses', icon: DollarSign });
      return links;
    }

    if (role === 'accountant') {
      const links = [
        { name: t('navigation:dashboard'), path: '/', icon: LayoutDashboard },
        { name: t('navigation:financials_expenses'), path: '/expenses', icon: DollarSign },
        { name: t('navigation:plans_billing'), path: '/billing', icon: CreditCard },
      ];
      if (hasAdvancedAnalytics) {
        links.push({ name: t('navigation:reports_analytics'), path: '/reports', icon: BarChart3 });
      }
      return links;
    }

    if (role === 'viewer') {
      return [
        { name: t('navigation:dashboard'), path: '/', icon: LayoutDashboard },
        { name: t('navigation:trips_dispatch'), path: '/trips', icon: ChevronRight },
        { name: t('navigation:vehicles'), path: '/vehicles', icon: Truck },
        { name: t('navigation:drivers'), path: '/drivers', icon: Users },
        { name: t('navigation:compliance_documents'), path: '/documents', icon: FileText },
        { name: t('navigation:audit_log'), path: '/audit-logs', icon: ShieldCheck },
      ];
    }

    if (role === 'maintenance') {
      return [
        { name: t('navigation:maintenance_hub'), path: '/', icon: Wrench },
        { name: t('navigation:vehicles'), path: '/vehicles', icon: Truck },
      ];
    }

    if (role === 'dispatcher') {
      const links = [
        { name: t('navigation:operations_center'), path: '/', icon: LayoutDashboard },
        { name: t('navigation:trips_dispatch'), path: '/trips', icon: ChevronRight },
        { name: t('navigation:shipments_customers'), path: '/shipments', icon: Package },
      ];
      if (hasLiveTracking) {
        links.push({ name: t('navigation:live_fleet_map'), path: '/map', icon: MapPin });
      }
      links.push(
        { name: t('navigation:hubs_depots'), path: '/branches', icon: Warehouse },
        { name: t('navigation:team_company'), path: '/team', icon: Building2 },
        { name: t('navigation:vehicles'), path: '/vehicles', icon: Truck },
        { name: t('navigation:drivers'), path: '/drivers', icon: Users },
      );
      if (hasAdvancedAnalytics) {
        links.push({ name: t('navigation:reports_analytics'), path: '/reports', icon: BarChart3 });
      }
      return links;
    }

    // Default: Company Admin / Owner
    const links = [
      { name: t('navigation:dashboard'), path: '/', icon: LayoutDashboard },
    ];
    if (hasLiveTracking) {
      links.push({ name: t('navigation:live_fleet_map'), path: '/map', icon: MapPin });
    }
    links.push(
      { name: t('navigation:hubs_depots'), path: '/branches', icon: Warehouse },
      { name: t('navigation:vehicles'), path: '/vehicles', icon: Truck },
      { name: t('navigation:drivers'), path: '/drivers', icon: Users },
      { name: t('navigation:trips_dispatch'), path: '/trips', icon: ChevronRight },
      { name: t('navigation:shipments_customers'), path: '/shipments', icon: Package },
      { name: t('navigation:financials_expenses'), path: '/expenses', icon: DollarSign },
      { name: t('navigation:maintenance'), path: '/maintenance', icon: Wrench },
      { name: t('navigation:compliance_documents'), path: '/documents', icon: FileText },
      { name: t('navigation:team_company'), path: '/team', icon: Building2 },
      { name: t('navigation:audit_log'), path: '/audit-logs', icon: ShieldCheck },
    );
    if (hasAdvancedAnalytics) {
      links.push({ name: t('navigation:reports_analytics'), path: '/reports', icon: BarChart3 });
    }
    links.push({ name: t('navigation:plans_billing'), path: '/billing', icon: CreditCard });
    return links;
  };

  const navLinks = getNavLinks();

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle className="h-3 w-3 text-rose-500" />
            <span className="uppercase">{t('common:critical')}</span>
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertTriangle className="h-3 w-3 text-amber-500" />
            <span className="uppercase">{t('common:warning')}</span>
          </span>
        );
      case 'success':
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            <span className="uppercase">{t('common:success')}</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            <Info className="h-3 w-3 text-sky-500" />
            <span className="uppercase">{t('common:notice')}</span>
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-main text-primary-text flex flex-col md:flex-row font-sans w-full overflow-x-hidden transition-colors duration-200">
      {/* Mobile Top Header */}
      <div className="md:hidden bg-sidebar text-primary-text flex items-center justify-between px-4 py-3 sticky top-0 z-50 border-b border-border-theme transition-colors">
        <div className="flex items-center space-x-2.5">
          <CargoFlowLogo variant="full" className="h-7 w-auto" />
        </div>
        <div className="flex items-center space-x-2">
          <ThemeToggle size="sm" />
          <LanguageSelector variant="auto" />
          <button
            onClick={() => setNotificationsOpen(true)}
            className="p-1.5 relative text-secondary-text hover:text-primary-text transition"
            aria-label="View notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-accent-primary ring-2 ring-sidebar" />
            )}
          </button>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 text-secondary-text hover:text-primary-text">
            {sidebarOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          sidebarOpen ? 'block' : 'hidden'
        } md:flex flex-col w-full md:w-[265px] md:min-w-[265px] md:max-w-[265px] bg-sidebar text-secondary-text min-h-screen border-r border-border-theme z-40 transition-colors`}
      >
        <div className="p-4.5 border-b border-border-theme hidden md:flex items-center space-x-3">
          <CargoFlowLogo variant="full" className="h-8 w-auto max-w-[180px]" />
        </div>

        {/* Company and Active Role Badge */}
        <div className="p-3 mx-3 my-3 bg-subtle rounded-2xl border border-border-theme transition-colors">
          <div className="flex items-center gap-3">
            <CompanyLogo
              logo={company?.logo}
              name={company?.name}
              size="md"
              imgClassName="bg-surface p-1 rounded-lg shadow-xs border border-border-theme"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold text-secondary-text uppercase tracking-wider">
                {role === 'superadmin' ? t('navigation:superadmin_context') : t('navigation:active_tenant')}
              </div>
              <div className="font-bold text-primary-text text-xs truncate">
                {role === 'superadmin' ? t('navigation:global_platform') : company?.name || 'My Transport Company'}
              </div>
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-border-theme flex items-center justify-between">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-nav-active-bg text-nav-active-text border border-accent-primary/20 uppercase tracking-wider">
              {role?.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 px-3 space-y-1 py-2 overflow-y-auto">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition ${
                  isActive
                    ? 'bg-nav-active-bg text-nav-active-text font-bold shadow-xs border border-accent-primary/20'
                    : 'text-secondary-text hover:bg-subtle hover:text-primary-text'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-nav-active-text' : 'text-secondary-text'}`} />
                <span className="truncate">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Card & Logout */}
        <div className="p-3.5 border-t border-border-theme bg-subtle/50 transition-colors">
          <div className="flex items-center justify-between">
            <Link to="/profile" className="flex items-center space-x-3 min-w-0 group hover:opacity-90">
              <UserAvatar
                avatar={user?.avatar}
                name={user?.full_name || user?.first_name}
                email={user?.email}
                size="md"
                className="border border-border-theme"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-primary-text group-hover:text-accent-primary transition truncate">
                  {user?.full_name || user?.first_name || 'User'}
                </p>
                <p className="text-[11px] text-secondary-text truncate">{user?.email}</p>
              </div>
            </Link>
            <button
              onClick={logout}
              className="p-2 rounded-xl text-secondary-text hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
              title={t('navigation:logout')}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-main transition-colors duration-200">
        {/* Desktop Top Header (68px tall) */}
        <header className="hidden md:flex items-center justify-between h-[68px] min-h-[68px] max-h-[68px] bg-surface border-b border-border-theme px-6 sm:px-10 lg:px-14 sticky top-0 z-30 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors">
          <div className="flex items-center space-x-3.5">
            <CompanyLogo
              logo={company?.logo}
              name={company?.name}
              size="sm"
              imgClassName="max-w-[120px]"
            />
            <span className="text-sm font-bold tracking-tight text-primary-text truncate max-w-sm">
              {company?.name ? `${company.name}` : 'CargoFlow — Fleet Management Platform'}
            </span>
            {role === 'superadmin' && localStorage.getItem('fleetora_active_company_id') && (
              <button
                onClick={() => {
                  localStorage.removeItem('fleetora_active_company_id');
                  window.location.href = '/';
                }}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition border border-rose-500/20 cursor-pointer flex items-center gap-1.5"
                title="Return to Platform Administration"
              >
                <span>Exit Workspace</span>
              </button>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {/* Theme Toggle */}
            <ThemeToggle />

            {/* Language Selector */}
            <LanguageSelector variant="auto" />

            {/* Notifications Button */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(true)}
                className="p-2 text-secondary-text hover:text-primary-text hover:bg-subtle rounded-xl transition relative cursor-pointer border border-transparent hover:border-border-theme"
                title={t('navigation:action_center')}
                aria-label={t('navigation:action_center')}
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-accent-primary ring-2 ring-surface" />
                )}
              </button>
            </div>

            {/* Subtle Vertical Divider */}
            <div className="h-6 w-px bg-border-theme" />

            {/* User Profile in Top Bar */}
            <div className="flex items-center space-x-3">
              <Link
                to="/profile"
                className="flex items-center space-x-3 hover:opacity-90 transition group"
                title="View Profile & Account Settings"
              >
                <UserAvatar
                  avatar={user?.avatar}
                  name={user?.full_name || user?.first_name}
                  email={user?.email}
                  size="md"
                  className="border border-border-theme shadow-xs"
                />
                <div className="text-left hidden lg:block">
                  <div className="text-xs font-bold text-primary-text group-hover:text-accent-primary transition flex items-center space-x-2">
                    <span className="truncate max-w-[140px]">{user?.full_name || user?.first_name || 'User'}</span>
                    <span className="text-[10px] font-bold text-accent-primary bg-nav-active-bg px-2 py-0.5 rounded-full border border-accent-primary/20 uppercase tracking-wider">
                      {role?.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-[11px] text-secondary-text font-normal truncate max-w-[160px]">{user?.email}</div>
                </div>
              </Link>

              <button
                onClick={logout}
                className="p-2 rounded-xl text-secondary-text hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                title={t('navigation:logout')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Dynamic Page Children with Desktop 56px horizontal padding */}
        <main className="flex-1 px-6 sm:px-10 lg:px-14 py-8 lg:py-10 max-w-[1664px] w-full mx-auto min-w-0 bg-main transition-colors">{children}</main>
      </div>

      {/* Slide-Over Notification Action Center */}
      {notificationsOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setNotificationsOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-surface text-primary-text border-l border-border-theme shadow-2xl flex flex-col transition-colors">
              {/* Drawer Header */}
              <div className="p-5 border-b border-border-theme bg-subtle">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-2 bg-nav-active-bg text-accent-primary rounded-xl">
                      <Bell className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-base text-primary-text">{t('navigation:action_center')}</h3>
                      <p className="text-xs text-secondary-text">{t('navigation:operational_alerts')}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => setNotifSettingsOpen(true)}
                      className="p-1.5 text-secondary-text hover:text-accent-primary hover:bg-surface rounded-xl transition"
                      title={t('navigation:preferences', 'Notification Delivery Preferences')}
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="p-1.5 text-secondary-text hover:text-primary-text hover:bg-surface rounded-xl transition"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* Filter Chips & Mark All Read */}
                <div className="mt-4 flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => {
                        setNotifFilter('all');
                        setNotifPage(1);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        notifFilter === 'all'
                          ? 'bg-accent-primary text-white shadow-xs'
                          : 'bg-surface text-secondary-text border border-border-theme hover:bg-subtle hover:text-primary-text'
                      }`}
                    >
                      {t('common:all')} ({notifications.length})
                    </button>
                    <button
                      onClick={() => {
                        setNotifFilter('unread');
                        setNotifPage(1);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        notifFilter === 'unread'
                          ? 'bg-accent-primary text-white shadow-xs'
                          : 'bg-surface text-secondary-text border border-border-theme hover:bg-subtle hover:text-primary-text'
                      }`}
                    >
                      {t('navigation:unread')} ({unreadCount})
                    </button>
                    <button
                      onClick={() => {
                        setNotifFilter('critical');
                        setNotifPage(1);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        notifFilter === 'critical'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-surface text-secondary-text border border-border-theme hover:bg-subtle hover:text-primary-text'
                      }`}
                    >
                      {t('navigation:urgent')} ({criticalCount})
                    </button>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllReadMutation.mutate()}
                      disabled={markAllReadMutation.isPending}
                      className="text-xs font-bold text-accent-primary hover:underline"
                    >
                      {t('navigation:mark_all_read')}
                    </button>
                  )}
                </div>
              </div>

              {/* Notifications List */}
              <div className="flex-1 overflow-y-auto divide-y divide-border-theme p-3 space-y-2">
                {filteredNotifications.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="h-12 w-12 rounded-full bg-subtle text-secondary-text flex items-center justify-center mx-auto">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-primary-text">{t('navigation:all_caught_up')}</p>
                    <p className="text-xs text-secondary-text max-w-xs mx-auto">
                      {t('navigation:no_active_notifications')}
                    </p>
                  </div>
                ) : (
                  <>
                    {paginatedNotifications.map((n: NotificationItem) => (
                      <div
                        key={n.id}
                        className={`p-4 rounded-2xl border transition space-y-2.5 ${
                          n.is_read
                            ? 'bg-surface border-border-theme'
                            : 'bg-nav-active-bg/40 border-accent-primary/30 shadow-xs'
                        }`}
                      >
                        {/* Top Row: Severity & Category & Time */}
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center space-x-2">
                            {getSeverityBadge(n.severity)}
                            <span className="text-[10px] font-semibold text-secondary-text uppercase tracking-wider">
                              {n.notification_type_display || n.notification_type}
                            </span>
                          </div>
                          <span className="text-[11px] text-secondary-text font-medium">
                            {formatTimeAgo(n.created_at)}
                          </span>
                        </div>

                        {/* Content */}
                        <div>
                          <h4 className="text-xs font-bold text-primary-text leading-snug">{n.title}</h4>
                          <p className="text-xs text-secondary-text mt-1 leading-relaxed">{n.message}</p>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center justify-between pt-1 border-t border-border-theme">
                          {n.link_url ? (
                            <button
                              onClick={() => {
                                if (!n.is_read) markOneReadMutation.mutate(n.id);
                                setNotificationsOpen(false);
                                navigate(n.link_url);
                              }}
                              className="inline-flex items-center space-x-1 text-xs font-bold text-accent-primary hover:underline"
                            >
                              <span>{t('navigation:open_details')}</span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          ) : (
                            <div />
                          )}

                          {!n.is_read && (
                            <button
                              onClick={() => markOneReadMutation.mutate(n.id)}
                              disabled={markOneReadMutation.isPending}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface border border-border-theme text-primary-text hover:bg-subtle transition"
                            >
                              <Check className="h-3 w-3 text-accent-primary" />
                              <span>{t('navigation:mark_read')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {filteredNotifications.length > notifPageSize && (
                      <div className="pt-2 pb-1">
                        <Pagination
                          currentPage={notifPage}
                          totalPages={notifTotalPages}
                          totalCount={filteredNotifications.length}
                          pageSize={notifPageSize}
                          onPageChange={setNotifPage}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-border-theme bg-subtle text-center">
                <span className="text-[11px] text-secondary-text">
                  {t('navigation:telemetry_engine')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Notification Delivery Preferences Modal */}
      <NotificationSettingsModal
        isOpen={notifSettingsOpen}
        onClose={() => setNotifSettingsOpen(false)}
      />
    </div>
  );
};