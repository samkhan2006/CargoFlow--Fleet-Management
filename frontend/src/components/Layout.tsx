import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Truck, Users, MapPin, DollarSign, Wrench, FileText,
  CreditCard, LayoutDashboard, Bell, LogOut, ChevronRight,
  Menu, X, CheckCircle, ArrowRightLeft, BarChart3,
  AlertTriangle, AlertCircle, CheckCircle2, Info, ExternalLink, Check,
  Package, Building2, Fuel, Warehouse, Settings
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '../api/services';
import type { NotificationItem } from '../types';
import { NotificationSettingsModal } from './NotificationSettingsModal';

const DEMO_ACCOUNTS = [
  { role: 'company_admin', label: 'Company Owner / Admin', email: 'admin@apexlogistics.in' },
  { role: 'dispatcher', label: 'Manager / Dispatcher', email: 'dispatcher@apexlogistics.in' },
  { role: 'driver', label: 'Driver (Mobile View)', email: 'driver@apexlogistics.in' },
  { role: 'accountant', label: 'Accountant / Finance', email: 'finance@apexlogistics.in' },
  { role: 'maintenance', label: 'Maintenance Staff', email: 'maintenance@apexlogistics.in' },
  { role: 'viewer', label: 'Auditor / Viewer', email: 'auditor@apexlogistics.in' },
  { role: 'superadmin', label: 'Platform Superadmin', email: 'superadmin@fleetora.app' },
];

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
  const { user, role, company, logout, switchRoleDemo } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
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

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const criticalCount = notifications.filter((n) => n.severity === 'critical' || n.severity === 'warning').length;

  const filteredNotifications = notifications.filter((n) => {
    if (notifFilter === 'unread') return !n.is_read;
    if (notifFilter === 'critical') return n.severity === 'critical' || n.severity === 'warning';
    return true;
  });

  const getNavLinks = () => {
    if (role === 'superadmin') {
      return [
        { name: 'Platform Admin', path: '/', icon: LayoutDashboard },
        { name: 'Subscription Plans', path: '/billing', icon: CreditCard },
        { name: 'Reports & Analytics', path: '/reports', icon: BarChart3 },
      ];
    }

    if (role === 'driver') {
      return [
        { name: 'My Driver Portal', path: '/', icon: Truck },
        { name: 'Live Map', path: '/map', icon: MapPin },
        { name: 'My Expenses', path: '/expenses', icon: DollarSign },
      ];
    }

    if (role === 'accountant') {
      return [
        { name: 'Finance Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'Expense Approvals', path: '/expenses', icon: DollarSign },
        { name: 'Fuel & Mileage', path: '/fuel', icon: Fuel },
        { name: 'Invoices & Billing', path: '/billing', icon: CreditCard },
        { name: 'Reports & Analytics', path: '/reports', icon: BarChart3 },
      ];
    }

    if (role === 'maintenance') {
      return [
        { name: 'Maintenance Hub', path: '/', icon: Wrench },
        { name: 'Fleet Vehicles', path: '/vehicles', icon: Truck },
        { name: 'Fuel Logs', path: '/fuel', icon: Fuel },
      ];
    }

    if (role === 'dispatcher') {
      return [
        { name: 'Operations Center', path: '/', icon: LayoutDashboard },
        { name: 'Trips & Dispatch', path: '/trips', icon: ChevronRight },
        { name: 'Shipments & Customers', path: '/shipments', icon: Package },
        { name: 'Live Fleet Map', path: '/map', icon: MapPin },
        { name: 'Hubs & Depots', path: '/branches', icon: Warehouse },
        { name: 'Vehicles', path: '/vehicles', icon: Truck },
        { name: 'Drivers', path: '/drivers', icon: Users },
        { name: 'Fuel & Mileage', path: '/fuel', icon: Fuel },
        { name: 'Reports & Analytics', path: '/reports', icon: BarChart3 },
      ];
    }

    // Default: Company Admin / Owner / Viewer
    return [
      { name: 'Dashboard', path: '/', icon: LayoutDashboard },
      { name: 'Live Fleet Map', path: '/map', icon: MapPin },
      { name: 'Hubs & Depots', path: '/branches', icon: Warehouse },
      { name: 'Vehicles', path: '/vehicles', icon: Truck },
      { name: 'Drivers', path: '/drivers', icon: Users },
      { name: 'Trips & Dispatch', path: '/trips', icon: ChevronRight },
      { name: 'Shipments & Customers', path: '/shipments', icon: Package },
      { name: 'Financials & Expenses', path: '/expenses', icon: DollarSign },
      { name: 'Fuel & Mileage', path: '/fuel', icon: Fuel },
      { name: 'Maintenance', path: '/maintenance', icon: Wrench },
      { name: 'Compliance & Documents', path: '/documents', icon: FileText },
      { name: 'Team & Company', path: '/team', icon: Building2 },
      { name: 'Reports & Analytics', path: '/reports', icon: BarChart3 },
      { name: 'Plans & Billing', path: '/billing', icon: CreditCard },
    ];
  };

  const navLinks = getNavLinks();

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle className="h-3 w-3 text-rose-500" />
            <span className="uppercase">Critical</span>
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertTriangle className="h-3 w-3 text-amber-500" />
            <span className="uppercase">Warning</span>
          </span>
        );
      case 'success':
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            <span className="uppercase">Success</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            <Info className="h-3 w-3 text-sky-500" />
            <span className="uppercase">Notice</span>
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Mobile Top Header */}
      <div className="md:hidden bg-slate-900 text-white flex items-center justify-between px-4 py-3 sticky top-0 z-50">
        <div className="flex items-center space-x-2">
          <Truck className="h-6 w-6 text-teal-400" />
          <span className="font-bold text-lg tracking-wide">Fleetora</span>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setNotificationsOpen(true)}
            className="p-2 relative text-slate-300 hover:text-white"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-teal-400 ring-2 ring-slate-900" />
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
        <div className="p-5 border-b border-slate-800 hidden md:flex items-center space-x-3">
          <div className="h-9 w-9 bg-teal-500/20 text-teal-400 flex items-center justify-center rounded-xl border border-teal-500/30">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-white font-bold text-lg leading-tight tracking-tight">CargoFlow</h1>
            <p className="text-xs text-teal-400 font-medium">Fleetora Platform</p>
          </div>
        </div>

        {/* Company and Active Role Badge */}
        <div className="p-4 mx-3 my-3 bg-slate-800/80 rounded-xl border border-slate-700/60">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
            {role === 'superadmin' ? 'Superadmin Context' : 'Active Tenant'}
          </div>
          <div className="font-semibold text-white text-sm truncate">
            {role === 'superadmin' ? 'Global Platform' : company?.name || 'My Transport Company'}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-teal-400/10 text-teal-300 border border-teal-400/20">
              {role?.replace('_', ' ').toUpperCase()}
            </span>
            <button
              onClick={() => setRoleSwitcherOpen(!roleSwitcherOpen)}
              className="text-xs text-slate-400 hover:text-teal-400 flex items-center space-x-1"
              title="Switch demo role"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>Switch</span>
            </button>
          </div>

          {/* Quick Demo Role Switcher Popup */}
          {roleSwitcherOpen && (
            <div className="mt-3 pt-3 border-t border-slate-700 space-y-1">
              <div className="text-[11px] text-slate-400 mb-1 font-semibold">1-Click Role Switch:</div>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  onClick={() => {
                    setRoleSwitcherOpen(false);
                    switchRoleDemo(acc.email);
                  }}
                  className={`w-full text-left px-2 py-1 text-xs rounded transition flex items-center justify-between ${
                    user?.email === acc.email
                      ? 'bg-teal-500 text-white font-semibold'
                      : 'hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  <span className="truncate">{acc.label}</span>
                  {user?.email === acc.email && <CheckCircle className="h-3 w-3" />}
                </button>
              ))}
            </div>
          )}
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
                    ? 'bg-teal-600 text-white shadow-sm'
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
            <div className="flex items-center space-x-3 min-w-0">
              <div className="h-9 w-9 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs uppercase">
                {user?.first_name?.[0] || 'U'}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{user?.full_name}</p>
                <p className="text-xs text-slate-400 truncate">{user?.email}</p>
              </div>
            </div>
            <button
              onClick={logout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
              title="Logout"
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
          <div className="flex items-center space-x-4">
            <span className="text-sm font-semibold text-slate-700">
              {company?.name ? `${company.name} Hub` : 'Fleetora Logistics Management Platform'}
            </span>
          </div>

          <div className="flex items-center space-x-4">
            {/* Notifications Button */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(true)}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition relative"
                title="Notifications Action Center"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-teal-500 ring-2 ring-white" />
                )}
              </button>
            </div>

            {/* Quick Demo Role Switcher in Top Bar */}
            <div className="flex items-center space-x-2 border-l border-slate-200 pl-4">
              <span className="text-xs text-slate-500 font-medium">Logged as:</span>
              <span className="text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                {user?.first_name} ({role})
              </span>
            </div>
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
                      <h3 className="font-extrabold text-base text-slate-900">Action Center</h3>
                      <p className="text-xs text-slate-500">Live operational events & alerts</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => setNotifSettingsOpen(true)}
                      className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-slate-100 rounded-xl transition"
                      title="Notification Delivery Preferences"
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
                      onClick={() => setNotifFilter('all')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        notifFilter === 'all'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      onClick={() => setNotifFilter('unread')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        notifFilter === 'unread'
                          ? 'bg-teal-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Unread ({unreadCount})
                    </button>
                    <button
                      onClick={() => setNotifFilter('critical')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        notifFilter === 'critical'
                          ? 'bg-rose-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Urgent ({criticalCount})
                    </button>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllReadMutation.mutate()}
                      disabled={markAllReadMutation.isPending}
                      className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline"
                    >
                      Mark all read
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
                    <p className="text-sm font-semibold text-slate-700">All caught up!</p>
                    <p className="text-xs text-slate-400 max-w-xs mx-auto">
                      There are no active {notifFilter !== 'all' ? notifFilter : ''} notifications requiring attention.
                    </p>
                  </div>
                ) : (
                  filteredNotifications.map((n: NotificationItem) => (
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
                            <span>Open Details</span>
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
                            <span>Mark read</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-center">
                <span className="text-[11px] text-slate-400">
                  CargoFlow Real-time Telemetry & Dispatch Webhook Engine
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