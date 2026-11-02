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
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Mobile Top Header */}
      <div className="md:hidden bg-slate-900 text-white flex items-center justify-between px-4 py-3 sticky top-0 z-50">
        <div className="flex items-center space-x-2.5">
          <img src="/cargoflow-icon.png" alt="CargoFlow Logo" className="h-7 w-7 object-contain" />
          <span className="font-extrabold text-lg tracking-tight">CargoFlow</span>
        </div>
        <div className="flex items-center space-x-2">
          <LanguageSelector variant="dark" />
          <button
            onClick={() => setNotificationsOpen(true)}
            className="p-2 relative text-slate-300 hover:text-white"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-slate-900" />
            )}
          </button>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 text-slate-300">
            {sidebarOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          sidebarOpen ? 'block' : 'hidden'
        } md:flex flex-col w-full md:w-64 bg-slate-900 text-slate-300 min-h-screen border-r border-slate-800 z-40`}
      >
        <div className="p-4.5 border-b border-slate-800 hidden md:flex items-center space-x-3">
          <img src="/cargoflow-icon.png" alt="CargoFlow Logo" className="h-8 w-8 object-contain" />
          <div>
            <h1 className="text-white font-extrabold text-base leading-tight tracking-tight">CargoFlow</h1>
            <p className="text-[11px] text-blue-400 font-semibold tracking-wide uppercase">Fleet Management</p>
          </div>
        </div>

        {/* Company and Active Role Badge */}
        <div className="p-3.5 mx-3 my-3 bg-slate-800/80 rounded-2xl border border-slate-700/60">
          <div className="flex items-center gap-3">
            {company?.logo ? (
              <img
                src={company.logo}
                alt={company.name}
                className="w-9 h-9 rounded-xl object-contain bg-white p-1 shrink-0 shadow-xs"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
                <Building2 className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {role === 'superadmin' ? t('navigation:superadmin_context') : t('navigation:active_tenant')}
              </div>
              <div className="font-bold text-white text-xs truncate">
                {role === 'superadmin' ? t('navigation:global_platform') : company?.name || 'My Transport Company'}
              </div>
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-700/50 flex items-center justify-between">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-400/20 uppercase tracking-wider">
              {role?.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 px-3 space-y-1 py-2">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Card & Logout */}
        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center justify-between">
            <Link to="/profile" className="flex items-center space-x-3 min-w-0 group hover:opacity-90">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.full_name || 'User'}
                  className="h-9 w-9 rounded-full object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs uppercase shrink-0 shadow-xs">
                  {(user?.first_name?.[0] || user?.email?.[0] || 'U').toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white group-hover:text-blue-300 transition truncate">
                  {user?.full_name || user?.first_name || 'User'}
                </p>
                <p className="text-xs text-slate-400 truncate">{user?.email}</p>
              </div>
            </Link>
            <button
              onClick={logout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
              title={t('navigation:logout')}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Top Header */}
        <header className="hidden md:flex items-center justify-between bg-white border-b border-slate-200 px-8 py-3.5 sticky top-0 z-30">
          <div className="flex items-center space-x-3">
            {company?.logo ? (
              <img
                src={company.logo}
                alt={company.name}
                className="h-7 max-w-[120px] object-contain rounded"
              />
            ) : null}
            <span className="text-sm font-bold text-slate-800">
              {company?.name ? `${company.name} Hub` : 'CargoFlow — Fleet Management Platform'}
            </span>
          </div>

          <div className="flex items-center space-x-3">
            {/* Language Selector */}
            <LanguageSelector />

            {/* Notifications Button */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(true)}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition relative cursor-pointer"
                title={t('navigation:action_center')}
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-white" />
                )}
              </button>
            </div>

            {/* User Profile Pill in Top Bar */}
            <Link
              to="/profile"
              className="flex items-center space-x-2.5 border-l border-slate-200 pl-4 hover:opacity-90 transition group"
              title="View Profile & Account Settings"
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.full_name || 'User'}
                  className="h-8 w-8 rounded-full object-cover border border-slate-200 shadow-xs shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs uppercase shadow-xs shrink-0">
                  {(user?.first_name?.[0] || user?.email?.[0] || 'U').toUpperCase()}
                </div>
              )}
              <div className="text-left hidden lg:block">
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition flex items-center space-x-1.5">
                  <span className="truncate max-w-[120px]">{user?.first_name || 'User'}</span>
                  <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 uppercase">
                    {role?.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate max-w-[140px]">{user?.email}</div>
              </div>
            </Link>
          </div>
        </header>

        {/* Dynamic Page Children */}
        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Slide-Over Notification Action Center */}
      {notificationsOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={() => setNotificationsOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-2 bg-teal-500/10 text-teal-600 rounded-xl">
                      <Bell className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-base text-slate-900">{t('navigation:action_center')}</h3>
                      <p className="text-xs text-slate-500">{t('navigation:operational_alerts')}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => setNotifSettingsOpen(true)}
                      className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-slate-100 rounded-xl transition"
                      title={t('navigation:preferences', 'Notification Delivery Preferences')}
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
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
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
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
                          ? 'bg-teal-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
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
                          ? 'bg-rose-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t('navigation:urgent')} ({criticalCount})
                    </button>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllReadMutation.mutate()}
                      disabled={markAllReadMutation.isPending}
                      className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline"
                    >
                      {t('navigation:mark_all_read')}
                    </button>
                  )}
                </div>
              </div>

              {/* Notifications List */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-3 space-y-2">
                {filteredNotifications.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="h-12 w-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-slate-700">{t('navigation:all_caught_up')}</p>
                    <p className="text-xs text-slate-400 max-w-xs mx-auto">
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
                            ? 'bg-white border-slate-200/80'
                            : 'bg-teal-50/40 border-teal-200 shadow-xs'
                        }`}
                      >
                        {/* Top Row: Severity & Category & Time */}
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center space-x-2">
                            {getSeverityBadge(n.severity)}
                            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                              {n.notification_type_display || n.notification_type}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {formatTimeAgo(n.created_at)}
                          </span>
                        </div>

                        {/* Content */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 leading-snug">{n.title}</h4>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                          {n.link_url ? (
                            <button
                              onClick={() => {
                                if (!n.is_read) markOneReadMutation.mutate(n.id);
                                setNotificationsOpen(false);
                                navigate(n.link_url);
                              }}
                              className="inline-flex items-center space-x-1 text-xs font-bold text-teal-700 hover:text-teal-800"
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
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
                            >
                              <Check className="h-3 w-3 text-teal-600" />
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
              <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-center">
                <span className="text-[11px] text-slate-400">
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