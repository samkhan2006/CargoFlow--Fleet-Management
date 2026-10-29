import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Truck, Users, MapPin, DollarSign, Wrench, FileText,
  CreditCard, LayoutDashboard, Bell, LogOut, ChevronRight,
  Menu, X, CheckCircle, ArrowRightLeft
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '../api/services';

const DEMO_ACCOUNTS = [
  { role: 'company_admin', label: 'Company Owner / Admin', email: 'admin@apexlogistics.in' },
  { role: 'dispatcher', label: 'Manager / Dispatcher', email: 'dispatcher@apexlogistics.in' },
  { role: 'driver', label: 'Driver (Mobile View)', email: 'driver@apexlogistics.in' },
  { role: 'accountant', label: 'Accountant / Finance', email: 'finance@apexlogistics.in' },
  { role: 'maintenance', label: 'Maintenance Staff', email: 'maintenance@apexlogistics.in' },
  { role: 'viewer', label: 'Auditor / Viewer', email: 'auditor@apexlogistics.in' },
  { role: 'superadmin', label: 'Platform Superadmin', email: 'superadmin@fleetora.app' },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, company, logout, switchRoleDemo } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);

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

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const getNavLinks = () => {
    if (role === 'superadmin') {
      return [
        { name: 'Platform Admin', path: '/', icon: LayoutDashboard },
        { name: 'Subscription Plans', path: '/billing', icon: CreditCard },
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
        { name: 'Invoices & Billing', path: '/billing', icon: CreditCard },
      ];
    }

    if (role === 'maintenance') {
      return [
        { name: 'Maintenance Hub', path: '/', icon: Wrench },
        { name: 'Fleet Vehicles', path: '/vehicles', icon: Truck },
      ];
    }

    if (role === 'dispatcher') {
      return [
        { name: 'Operations Center', path: '/', icon: LayoutDashboard },
        { name: 'Trips & Dispatch', path: '/trips', icon: ChevronRight },
        { name: 'Live Fleet Map', path: '/map', icon: MapPin },
        { name: 'Vehicles', path: '/vehicles', icon: Truck },
        { name: 'Drivers', path: '/drivers', icon: Users },
      ];
    }

    // Default: Company Admin / Owner / Viewer
    return [
      { name: 'Dashboard', path: '/', icon: LayoutDashboard },
      { name: 'Live Fleet Map', path: '/map', icon: MapPin },
      { name: 'Vehicles', path: '/vehicles', icon: Truck },
      { name: 'Drivers', path: '/drivers', icon: Users },
      { name: 'Trips & Dispatch', path: '/trips', icon: ChevronRight },
      { name: 'Financials & Expenses', path: '/expenses', icon: DollarSign },
      { name: 'Maintenance', path: '/maintenance', icon: Wrench },
      { name: 'Compliance & Documents', path: '/documents', icon: FileText },
      { name: 'Plans & Billing', path: '/billing', icon: CreditCard },
    ];
  };

  const navLinks = getNavLinks();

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
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="p-2 relative text-slate-300 hover:text-white"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-teal-400" />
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
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition relative"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-teal-500 ring-2 ring-white" />
                )}
              </button>

              {/* Notification Drawer */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100">
                    <span className="text-sm font-bold text-slate-800">Notifications ({unreadCount})</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => markAllReadMutation.mutate()}
                        className="text-xs text-teal-600 hover:underline font-medium"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">No new notifications.</div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 text-xs ${n.is_read ? 'bg-white' : 'bg-teal-50/50'}`}
                        >
                          <div className="font-semibold text-slate-800">{n.title}</div>
                          <div className="text-slate-600 mt-0.5">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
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
    </div>
  );
};
