import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { subscriptionsApi } from '../../api/services';
import {
  Truck, ShieldCheck, MapPin, Users, ArrowRight,
  CheckCircle2, ChevronRight, Navigation, Sparkles,
  FileText, Bell, Layers, Check, Menu, X,
  Lock, Zap, DollarSign, RefreshCw
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { CargoFlowLogo } from '../../components/common/CargoFlowLogo';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../../components/common/ThemeToggle';

export const LandingPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annually'>('monthly');
  const [activeSolutionTab, setActiveSolutionTab] = useState<'admin' | 'dispatcher' | 'driver' | 'compliance' | 'finance'>('admin');

  // Fetch real backend subscription plans
  const {
    data: remotePlans = [],
    isLoading: isPlansLoading,
    isError: isPlansError,
    refetch: refetchPlans
  } = useQuery({
    queryKey: ['publicSubscriptionPlans'],
    queryFn: subscriptionsApi.getPlans,
    staleTime: 600000,
  });

  // Default fallback matching exact backend database Plan rows
  const defaultPlans = [
    {
      tier: 'free',
      name: 'Free / Trial',
      price_monthly: 0,
      price_annually: 0,
      description: 'Ideal for trial evaluation and single-depot pilot fleets.',
      max_vehicles: 5,
      max_drivers: 5,
      max_users: 3,
      has_live_tracking: false,
      has_maintenance_module: true,
      has_advanced_analytics: false,
      popular: false,
    },
    {
      tier: 'starter',
      name: 'Starter Fleet',
      price_monthly: 2999,
      price_annually: 29990,
      description: 'Growing transport businesses scaling regional operations.',
      max_vehicles: 15,
      max_drivers: 15,
      max_users: 10,
      has_live_tracking: false,
      has_maintenance_module: true,
      has_advanced_analytics: true,
      popular: false,
    },
    {
      tier: 'pro',
      name: 'Professional',
      price_monthly: 6999,
      price_annually: 69990,
      description: 'Mid-sized logistics operators requiring real-time telemetry and compliance.',
      max_vehicles: 50,
      max_drivers: 50,
      max_users: 25,
      has_live_tracking: true,
      has_maintenance_module: true,
      has_advanced_analytics: true,
      popular: true,
    },
    {
      tier: 'enterprise',
      name: 'Enterprise',
      price_monthly: 14999,
      price_annually: 149990,
      description: 'Nationwide carrier networks requiring maximum throughput and custom scale.',
      max_vehicles: 500,
      max_drivers: 500,
      max_users: 100,
      has_live_tracking: true,
      has_maintenance_module: true,
      has_advanced_analytics: true,
      popular: false,
    },
  ];

  const deriveFeatures = (plan: any) => {
    return [
      `${plan.max_vehicles} Commercial Vehicles & ${plan.max_drivers} Drivers`,
      `${plan.max_users} Staff User Seats`,
      plan.has_live_tracking
        ? 'OpenStreetMap Live Fleet Map & Telemetry'
        : 'Standard Corridor Trip State Machine',
      plan.has_maintenance_module
        ? 'Preventive Maintenance Schedules & Work Orders'
        : 'Basic Maintenance Records',
      plan.has_advanced_analytics
        ? 'Advanced Financial BI & Revenue Analytics'
        : 'Standard Operational Reports',
      'Statutory Document Vault & Expiry Reminders (30d/15d/7d)',
      'Driver Licence Verification & Audit Logs',
    ];
  };

  const rawPlans = remotePlans.length > 0 ? remotePlans : defaultPlans;
  const plansToDisplay = rawPlans.map((rp: any) => {
    return {
      tier: rp.tier,
      name: rp.name,
      price_monthly: Number(rp.price_monthly) || 0,
      price_annually: Number(rp.price_annually) || 0,
      description: rp.description || defaultPlans.find((dp) => dp.tier === rp.tier)?.description || 'Fleet management tier.',
      max_vehicles: rp.max_vehicles,
      max_drivers: rp.max_drivers,
      max_users: rp.max_users,
      has_live_tracking: Boolean(rp.has_live_tracking),
      has_maintenance_module: Boolean(rp.has_maintenance_module),
      has_advanced_analytics: Boolean(rp.has_advanced_analytics),
      features: deriveFeatures(rp),
      popular: rp.tier === 'pro',
    };
  });

  const solutions = {
    admin: {
      role: 'Fleet Administrators',
      headline: 'Complete executive visibility and total fleet governance.',
      description: 'Maintain strict control over company assets, team invitations, multi-branch depots, subscription limits, and regulatory compliance from one unified executive cockpit.',
      metrics: [
        { label: 'Role Governance', value: '7 Standard Roles' },
        { label: 'Tenant Isolation', value: 'Strict Context' },
      ],
      capabilities: [
        'Multi-tenant workspace isolation with role-based access control (RBAC)',
        'Dynamic subscription seat and fleet capacity limits',
        'Company document repository & statutory audit readiness',
        'Multi-branch transport depot management with regional scoping',
      ],
      previewBadge: 'Executive Control',
    },
    dispatcher: {
      role: 'Dispatch & Operations Managers',
      headline: 'Effortless trip scheduling and real-time corridor monitoring.',
      description: 'Automate route planning, dispatch verified drivers and operational vehicles, avoid overlapping conflict schedules, and track delayed trips in real time.',
      metrics: [
        { label: 'Routing Engine', value: 'OSRM Corridors' },
        { label: 'Pre-Flight Checks', value: 'Gatekeeper Guard' },
      ],
      capabilities: [
        'Pre-flight trip eligibility gatekeeper preventing unverified dispatches',
        'Interactive OpenStreetMap telemetry with driver location streaming',
        'Real-time incident reporting and roadside delay broadcasts',
        'Multi-stop corridor route optimization with arrival estimates',
      ],
      previewBadge: 'Operations Center',
    },
    driver: {
      role: 'Commercial Drivers',
      headline: 'A streamlined, mobile-first experience built for the highway.',
      description: 'Empower commercial drivers with an intuitive interface to inspect assigned trips, log starting and ending odometers, submit expenses, and record digital proof of delivery.',
      metrics: [
        { label: 'Proof of Delivery', value: 'Signature + Photo' },
        { label: 'In-Cab Access', value: 'Mobile-First UI' },
      ],
      capabilities: [
        'One-tap trip start, stop check-ins, and completion state machine',
        'HTML5 touch-screen digital signature pad for instant consignee sign-off',
        'En-route roadside incident and breakdown reporting',
        'Transparent licence verification status and renewal reminders',
      ],
      previewBadge: 'Driver Portal',
    },
    compliance: {
      role: 'Compliance & Safety Officers',
      headline: 'Statutory protection with automated expiry intelligence.',
      description: 'Protect your transport licence with 30-day, 15-day, 7-day, and on-expiry monitoring across driving licences, vehicle RC, commercial insurance, fitness, and PUC certificates.',
      metrics: [
        { label: 'Milestone Alerts', value: '30d, 15d, 7d' },
        { label: 'Alert Engine', value: 'Deduplicated' },
      ],
      capabilities: [
        'Idempotent automated scanning with deduplicated notification alerts',
        'Formal administrator licence verification, rejection, and correction workflow',
        'Vehicle compliance rating score and expiry countdown gauge',
        'Single-click company-wide compliance audit execution',
      ],
      previewBadge: 'Safety & Compliance',
    },
    finance: {
      role: 'Finance & Accounts Teams',
      headline: 'High-precision freight profitability and fuel reconciliation.',
      description: 'Track trip revenue, driver refuelling expenses, and maintenance costs with decimal-precision accounting, avoiding double-counting and uncovering cost-per-kilometer insights.',
      metrics: [
        { label: 'Ledger Precision', value: 'Decimal (2-Places)' },
        { label: 'Fuel Accounting', value: 'Expense Priority' },
      ],
      capabilities: [
        'Consolidated fuel ledger eliminating expense double-counting',
        'Driver trip expense approval and rejection workflows with audit notes',
        '4-series financial performance analytics (Revenue, Fuel, Maintenance, Profit)',
        'One-click CSV financial ledger and multidimensional tax exports',
      ],
      previewBadge: 'Financial Ledger',
    },
  };

  return (
    <div className="min-h-screen bg-main text-primary-text font-sans selection:bg-accent-primary/20 selection:text-accent-primary transition-colors duration-200">
      {/* =========================================================================
          1. NAVIGATION (Forma Sticky Glassmorphism Navbar)
         ========================================================================= */}
      <header className="sticky top-0 z-50 bg-main/80 backdrop-blur-md border-b border-border-theme transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          {/* Brand Logo & Name */}
          <Link to="/" className="flex items-center gap-3 group">
            <CargoFlowLogo variant="full" className="h-9 w-auto max-w-[190px]" />
          </Link>

          {/* Desktop Center Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-secondary-text">
            <a href="#features" className="hover:text-primary-text transition">Features</a>
            <a href="#solutions" className="hover:text-primary-text transition">Solutions</a>
            <a href="#how-it-works" className="hover:text-primary-text transition">How It Works</a>
            <a href="#capabilities" className="hover:text-primary-text transition">Capabilities</a>
            <a href="#pricing" className="hover:text-primary-text transition">Pricing</a>
          </nav>

          {/* Right Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link to="/">
                <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                    Get Started Free
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-xl text-secondary-text hover:text-primary-text hover:bg-subtle transition"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-border-theme bg-surface/95 backdrop-blur-xl px-4 py-5 space-y-4 animate-in slide-in-from-top-2 duration-200">
            <nav className="flex flex-col gap-3 text-sm font-semibold text-secondary-text">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg hover:bg-subtle hover:text-primary-text transition"
              >
                Features
              </a>
              <a
                href="#solutions"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg hover:bg-subtle hover:text-primary-text transition"
              >
                Solutions
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg hover:bg-subtle hover:text-primary-text transition"
              >
                How It Works
              </a>
              <a
                href="#capabilities"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg hover:bg-subtle hover:text-primary-text transition"
              >
                Capabilities
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg hover:bg-subtle hover:text-primary-text transition"
              >
                Pricing
              </a>
            </nav>

            <div className="pt-3 border-t border-border-theme flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-xs font-semibold text-secondary-text">Appearance</span>
                <ThemeToggle />
              </div>
              {isAuthenticated ? (
                <Link to="/" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="primary" className="w-full">
                    Go to Dashboard
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="outline" className="w-full">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="secondary" className="w-full">
                      Get Started Free
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* =========================================================================
          2. HERO SECTION (Forma Confident Typography & Product-First Layout)
         ========================================================================= */}
      <section className="relative pt-16 sm:pt-24 pb-16 overflow-hidden">
        {/* Subtle Ambient Background Radial Gradients */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 pointer-events-none opacity-20 dark:opacity-30">
          <div className="absolute -top-32 left-1/4 w-96 h-96 bg-accent-primary rounded-full blur-3xl" />
          <div className="absolute -top-24 right-1/4 w-96 h-96 bg-purple-400 rounded-full blur-3xl" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          {/* Announcement Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-accent-primary text-xs font-semibold mb-6 shadow-2xs backdrop-blur-xs">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Intelligent Fleet Platform • Live OpenStreetMap & Compliance Engine</span>
            <ChevronRight className="w-3 h-3 opacity-70" />
          </div>

          {/* Confident Headline */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-primary-text max-w-4xl mx-auto leading-[1.08]">
            Every vehicle. <br />
            Every driver. <br />
            <span className="text-accent-primary underline decoration-accent-primary/30 underline-offset-8">One smarter fleet.</span>
          </h1>

          {/* Supporting Subheading */}
          <p className="mt-6 text-base sm:text-lg lg:text-xl text-secondary-text max-w-2xl mx-auto font-normal leading-relaxed">
            Manage commercial vehicles, driver verification, corridor trips, statutory documents, automated compliance, and decimal financial accounting from one unified platform.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link to="/register" className="w-full sm:w-auto">
              <Button size="lg" variant="primary" className="w-full sm:w-auto px-7" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Get Started Free
              </Button>
            </Link>
            <a href="#product-preview" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto px-7" leftIcon={<Navigation className="w-4 h-4 text-accent-primary" />}>
                Explore Platform Preview
              </Button>
            </a>
          </div>

          {/* Verified Platform Capabilities */}
          <div className="mt-12 pt-8 border-t border-border-theme max-w-3xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-primary-text tracking-tight">14 Days</div>
              <div className="text-xs text-secondary-text font-medium mt-0.5">Free Trial, No Credit Card</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-primary-text tracking-tight">7 Roles</div>
              <div className="text-xs text-secondary-text font-medium mt-0.5">Role-Based Access Control</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-primary-text tracking-tight">OpenStreetMap</div>
              <div className="text-xs text-secondary-text font-medium mt-0.5">Zero Map License Fees</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-primary-text tracking-tight">Multi-Tenant</div>
              <div className="text-xs text-secondary-text font-medium mt-0.5">Strict Tenant Data Isolation</div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            3. PRODUCT PREVIEW (Product Demonstration with Clear Disclaimer)
           ========================================================================= */}
        <div id="product-preview" className="mt-14 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-20">
          {/* Prominent Demonstration Disclaimer */}
          <div className="mb-3 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-subtle text-secondary-text text-[11px] font-bold tracking-wide border border-border-theme shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-accent-primary" />
              Product Demonstration — Illustrative interface preview based on CargoFlow application architecture
            </span>
          </div>

          <div className="relative rounded-3xl p-2 sm:p-3 bg-surface border border-border-theme shadow-2xl">
            {/* The Inner Mockup Shell */}
            <div className="rounded-2xl bg-surface border border-border-theme overflow-hidden shadow-inner flex flex-col md:flex-row min-h-[580px]">
              {/* Mockup Sidebar */}
              <div className="w-full md:w-56 bg-sidebar text-secondary-text p-4 flex flex-col justify-between border-r border-border-theme shrink-0">
                <div>
                  {/* Brand Header */}
                  <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-border-theme">
                    <div className="w-7 h-7 rounded-lg bg-accent-primary flex items-center justify-center text-white">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-extrabold text-sm text-primary-text tracking-tight block">CargoFlow</span>
                      <span className="text-[9px] font-bold text-accent-primary uppercase tracking-wider block">Fleet OS</span>
                    </div>
                  </div>

                  {/* Mock Navigation */}
                  <div className="space-y-1 text-xs font-medium">
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-nav-active-bg text-nav-active-text font-semibold shadow-xs">
                      <Layers className="w-4 h-4" />
                      <span>Operations Hub</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-secondary-text hover:text-primary-text transition">
                      <Navigation className="w-4 h-4" />
                      <span>Live Fleet Map</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-secondary-text hover:text-primary-text transition">
                      <Truck className="w-4 h-4" />
                      <span>Vehicles (Demo)</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-secondary-text hover:text-primary-text transition">
                      <Users className="w-4 h-4" />
                      <span>Drivers (Demo)</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-secondary-text hover:text-primary-text transition">
                      <FileText className="w-4 h-4" />
                      <span>Compliance Vault</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-secondary-text hover:text-primary-text transition">
                      <DollarSign className="w-4 h-4" />
                      <span>Financial Ledger</span>
                    </div>
                  </div>
                </div>

                {/* Tenant Pill */}
                <div className="mt-6 p-2.5 rounded-xl bg-subtle border border-border-theme flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-accent-primary/20 text-accent-primary flex items-center justify-center font-bold text-xs">
                    CF
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] text-secondary-text uppercase font-bold">Active Tenant</div>
                    <div className="text-xs font-bold text-primary-text truncate">Apex Logistics Hub</div>
                  </div>
                </div>
              </div>

              {/* Mockup Main Workspace */}
              <div className="flex-1 bg-main p-4 sm:p-6 flex flex-col justify-between overflow-hidden">
                {/* Mock Workspace Top Header */}
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-border-theme">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-primary-text tracking-tight">
                      Operations Cockpit
                    </h3>
                    <p className="text-xs text-secondary-text">Live operational telemetry across corridors</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-bold">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Telemetry Live</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-surface border border-border-theme flex items-center justify-center text-secondary-text">
                      <Bell className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Mock 4 KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                  <div className="bg-surface p-3.5 rounded-xl border border-border-theme shadow-2xs">
                    <div className="text-[10px] font-bold text-secondary-text uppercase tracking-wider">Fleet Assets</div>
                    <div className="text-xl font-extrabold text-primary-text mt-1">15 Units</div>
                    <div className="text-[11px] text-emerald-500 font-semibold mt-0.5">Commercial Ready</div>
                  </div>
                  <div className="bg-surface p-3.5 rounded-xl border border-border-theme shadow-2xs">
                    <div className="text-[10px] font-bold text-secondary-text uppercase tracking-wider">Active Trips</div>
                    <div className="text-xl font-extrabold text-primary-text mt-1">6 Active</div>
                    <div className="text-[11px] text-accent-primary font-semibold mt-0.5">Corridor Transit</div>
                  </div>
                  <div className="bg-surface p-3.5 rounded-xl border border-border-theme shadow-2xs">
                    <div className="text-[10px] font-bold text-secondary-text uppercase tracking-wider">Licence Audit</div>
                    <div className="text-xl font-extrabold text-primary-text mt-1">Verified</div>
                    <div className="text-[11px] text-emerald-500 font-semibold mt-0.5">Admin Approved</div>
                  </div>
                  <div className="bg-surface p-3.5 rounded-xl border border-border-theme shadow-2xs">
                    <div className="text-[10px] font-bold text-secondary-text uppercase tracking-wider">Compliance</div>
                    <div className="text-xl font-extrabold text-primary-text mt-1">Monitored</div>
                    <div className="text-[11px] text-emerald-500 font-semibold mt-0.5">Automated 30d/15d/7d</div>
                  </div>
                </div>

                {/* Split Workspace View: Route Map Preview + Live Trips Table */}
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-3.5">
                  {/* Route Telemetry Card (2 Cols) */}
                  <div className="lg:col-span-2 bg-surface text-primary-text rounded-xl p-4 flex flex-col justify-between border border-border-theme relative overflow-hidden">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-3">
                        <span className="font-bold text-primary-text">Corridor Route Telemetry</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-accent-primary/10 text-accent-primary">NH48 Highway</span>
                      </div>
                      <div className="text-sm font-extrabold text-primary-text">Mumbai DC ➔ Pune Central Hub</div>
                      <p className="text-xs text-secondary-text mt-1">Truck MH-12-TITAN-01 • Driver Rajesh Sharma</p>
                    </div>

                    {/* Progress Bar Visualization */}
                    <div className="my-4 space-y-1.5">
                      <div className="flex justify-between text-[11px] font-semibold text-secondary-text">
                        <span>Transit 128 / 150 km</span>
                        <span className="text-emerald-500">85% Complete</span>
                      </div>
                      <div className="w-full h-2 bg-subtle rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-accent-primary to-emerald-400 rounded-full w-[85%]" />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border-theme flex items-center justify-between text-[11px] text-secondary-text">
                      <span>Speed: 58 km/h</span>
                      <span>ETA: 42 mins</span>
                    </div>
                  </div>

                  {/* Dispatch Table Card (3 Cols) */}
                  <div className="lg:col-span-3 bg-surface rounded-xl border border-border-theme p-3.5 shadow-2xs">
                    <div className="flex items-center justify-between mb-3 text-xs">
                      <span className="font-bold text-primary-text">Active Corridor Dispatches</span>
                      <span className="text-accent-primary font-semibold">Live Route State ➔</span>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-subtle border border-border-theme">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-accent-primary" />
                          <div>
                            <span className="font-bold text-primary-text block">TRIP-2026-901</span>
                            <span className="text-[11px] text-secondary-text">Tata Signa • Container Freight</span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-accent-primary/15 text-accent-primary border border-accent-primary/30">
                          IN TRANSIT
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-subtle border border-border-theme">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-emerald-500" />
                          <div>
                            <span className="font-bold text-primary-text block">TRIP-2026-898</span>
                            <span className="text-[11px] text-secondary-text">BharatBenz 3528 • POD Signed</span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                          DELIVERED
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-subtle border border-border-theme">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-secondary-text/50" />
                          <div>
                            <span className="font-bold text-primary-text block">TRIP-2026-905</span>
                            <span className="text-[11px] text-secondary-text">Mahindra Blazo • Scheduled</span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-subtle text-secondary-text border border-border-theme">
                          SCHEDULED
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Compliance Pill Banner */}
                <div className="mt-3.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
                  <div className="flex items-center gap-2 font-medium">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Statutory Compliance Engine Active: Automatic 30d/15d/7d expiry monitoring engaged.</span>
                  </div>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 hidden sm:inline">Audit Guard Active</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          4. 4-CATEGORY FEATURE SHOWCASE (Forma Bento Showcase)
         ========================================================================= */}
      <section id="features" className="py-20 sm:py-28 border-t border-border-theme bg-main">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-accent-primary uppercase tracking-widest bg-accent-primary/10 px-3 py-1 rounded-full border border-accent-primary/20">
              Core Platform Capabilities
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary-text tracking-tight mt-4">
              Built for commercial transport & logistics fleets
            </h2>
            <p className="mt-4 text-base text-secondary-text">
              Manage vehicles, dispatch highway corridor trips, verify personnel, and maintain continuous statutory compliance.
            </p>
          </div>

          {/* 4 Feature Bento Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {/* 1. Fleet Management */}
            <Card className="flex flex-col justify-between p-8 border-border-theme bg-surface hover:border-accent-primary/50 transition-all group" hoverEffect>
              <div>
                <div className="w-12 h-12 rounded-2xl bg-accent-primary/10 text-accent-primary flex items-center justify-center mb-6 group-hover:scale-105 transition-transform border border-accent-primary/20">
                  <Truck className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-primary-text tracking-tight">1. Fleet Management</h3>
                <p className="mt-2.5 text-sm text-secondary-text leading-relaxed">
                  Register commercial vehicles, track fuel types, capacity tonnage, and lifecycle status. Prevent breakdown bottlenecks with automated maintenance schedules.
                </p>
                <ul className="mt-6 space-y-2.5 text-xs text-secondary-text font-medium">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-accent-primary shrink-0" />
                    <span>Unique registration numbers and operational status tracking</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-accent-primary shrink-0" />
                    <span>Preventive maintenance work orders with downtime logging</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-accent-primary shrink-0" />
                    <span>Fuel refuelling ledger with km/L mileage analytics</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-5 border-t border-border-theme flex items-center justify-between text-xs font-semibold text-accent-primary">
                <span>Manage commercial assets</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Card>

            {/* 2. Driver Management */}
            <Card className="flex flex-col justify-between p-8 border-border-theme bg-surface hover:border-accent-primary/50 transition-all group" hoverEffect>
              <div>
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform border border-indigo-500/20">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-primary-text tracking-tight">2. Driver Management & Verification</h3>
                <p className="mt-2.5 text-sm text-secondary-text leading-relaxed">
                  Maintain verified commercial driver records. Built-in verification workflow allows authorized administrators to approve, reject with reason, or request corrections.
                </p>
                <ul className="mt-6 space-y-2.5 text-xs text-secondary-text font-medium">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>Administrative licence approval, rejection, and correction workflows</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>Unverified drivers strictly blocked from new commercial trips</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>Mobile driver portal for trip completion, odometers, & expenses</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-5 border-t border-border-theme flex items-center justify-between text-xs font-semibold text-indigo-500">
                <span>Verify driver records</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Card>

            {/* 3. Trip & Operations Management */}
            <Card className="flex flex-col justify-between p-8 border-border-theme bg-surface hover:border-accent-primary/50 transition-all group" hoverEffect>
              <div>
                <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-500 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform border border-sky-500/20">
                  <Navigation className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-primary-text tracking-tight">3. Trip Operations & Corridor Dispatch</h3>
                <p className="mt-2.5 text-sm text-secondary-text leading-relaxed">
                  Full trip dispatch state machine. Assign verified drivers and available vehicles with automated conflict checks, OpenStreetMap location streaming, and digital Proof of Delivery.
                </p>
                <ul className="mt-6 space-y-2.5 text-xs text-secondary-text font-medium">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>Multi-stop corridor dispatch with OSRM route distance estimation</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>Leaflet OpenStreetMap tracking with simulated route streams</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>Digital touch signature & physical delivery challan upload (POD)</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-5 border-t border-border-theme flex items-center justify-between text-xs font-semibold text-sky-500">
                <span>Optimize dispatch operations</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Card>

            {/* 4. Fleet Compliance & Automation */}
            <Card className="flex flex-col justify-between p-8 border-border-theme bg-surface hover:border-accent-primary/50 transition-all group" hoverEffect>
              <div>
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform border border-emerald-500/20">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-primary-text tracking-tight">4. Compliance Automation & Expiry Engine</h3>
                <p className="mt-2.5 text-sm text-secondary-text leading-relaxed">
                  Automated background scanner monitors insurance, fitness certificates, PUC, registration, and driver licences with 30d, 15d, 7d, and expired reminders.
                </p>
                <ul className="mt-6 space-y-2.5 text-xs text-secondary-text font-medium">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Milestone reminder alerts with mathematical deduplication</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Pre-flight trip gatekeeper blocks expired or unverified resources</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Company-local timezone awareness (Asia/Kolkata UTC+5:30)</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-5 border-t border-border-theme flex items-center justify-between text-xs font-semibold text-emerald-500">
                <span>Explore compliance automation</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. HOW IT WORKS (Forma 3-Step Connected Progression)
         ========================================================================= */}
      <section id="how-it-works" className="py-20 sm:py-28 bg-main border-t border-border-theme">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-accent-primary uppercase tracking-widest bg-accent-primary/10 px-3 py-1 rounded-full border border-accent-primary/20">
              Streamlined Onboarding
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary-text tracking-tight mt-4">
              Get your entire fleet operational in three simple steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Step 1 */}
            <div className="relative bg-surface rounded-2xl p-7 border border-border-theme shadow-xs flex flex-col justify-between">
              <div>
                <div className="text-3xl font-extrabold text-accent-primary/40 mb-4 tracking-tight">01</div>
                <h3 className="text-lg font-bold text-primary-text tracking-tight">Set up your fleet</h3>
                <p className="mt-2 text-xs sm:text-sm text-secondary-text leading-relaxed">
                  Register your transport company, configure regional depot hubs, onboard commercial trucks with capacity tonnage, and upload driver profiles with licences.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-border-theme text-xs font-semibold text-secondary-text flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-500" />
                <span>Multi-branch company structure</span>
              </div>
            </div>

            {/* Step 2 */}
            <div className="relative bg-surface rounded-2xl p-7 border border-border-theme shadow-xs flex flex-col justify-between">
              <div>
                <div className="text-3xl font-extrabold text-accent-primary/40 mb-4 tracking-tight">02</div>
                <h3 className="text-lg font-bold text-primary-text tracking-tight">Manage operations</h3>
                <p className="mt-2 text-xs sm:text-sm text-secondary-text leading-relaxed">
                  Schedule freight trips, assign verified drivers and active trucks with automated conflict validation, and track corridor journeys with telemetry.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-border-theme text-xs font-semibold text-secondary-text flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-500" />
                <span>Zero scheduling conflicts</span>
              </div>
            </div>

            {/* Step 3 */}
            <div className="relative bg-surface rounded-2xl p-7 border border-border-theme shadow-xs flex flex-col justify-between">
              <div>
                <div className="text-3xl font-extrabold text-accent-primary/40 mb-4 tracking-tight">03</div>
                <h3 className="text-lg font-bold text-primary-text tracking-tight">Stay compliant</h3>
                <p className="mt-2 text-xs sm:text-sm text-secondary-text leading-relaxed">
                  Let CargoFlow automatically audit document expiries (30d, 15d, 7d), dispatch multi-channel alerts, and ensure non-compliant resources never dispatch.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-border-theme text-xs font-semibold text-secondary-text flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-500" />
                <span>Automated statutory compliance</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6. SOLUTIONS BY TEAM ROLE (Forma Interactive Role Showcase)
         ========================================================================= */}
      <section id="solutions" className="py-20 sm:py-28 bg-main border-t border-border-theme">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold text-accent-primary uppercase tracking-widest bg-accent-primary/10 px-3 py-1 rounded-full border border-accent-primary/20">
              Role-Tailored Portals
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary-text tracking-tight mt-4">
              Designed specifically for every team in your transport company
            </h2>
          </div>

          {/* Solution Tabs */}
          <div className="flex items-center justify-center gap-2 flex-wrap mb-10">
            {(Object.keys(solutions) as Array<keyof typeof solutions>).map((key) => {
              const sol = solutions[key];
              const isActive = activeSolutionTab === key;
              return (
                <button
                  key={key}
                  onClick={() => setActiveSolutionTab(key)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-accent-primary text-white shadow-xs'
                      : 'bg-subtle text-secondary-text hover:text-primary-text hover:bg-surface border border-border-theme'
                  }`}
                >
                  {sol.role}
                </button>
              );
            })}
          </div>

          {/* Active Solution Content Card */}
          {(() => {
            const sol = solutions[activeSolutionTab];
            return (
              <div className="bg-surface rounded-3xl border border-border-theme p-8 sm:p-12 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-primary/10 text-accent-primary text-xs font-bold border border-accent-primary/20 mb-4">
                    <span>{sol.previewBadge}</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-primary-text tracking-tight">
                    {sol.headline}
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-secondary-text leading-relaxed">
                    {sol.description}
                  </p>

                  <div className="mt-6 space-y-2.5">
                    {sol.capabilities.map((cap, idx) => (
                      <div key={idx} className="flex items-center gap-2.5 text-xs sm:text-sm text-secondary-text font-medium">
                        <CheckCircle2 className="w-4 h-4 text-accent-primary shrink-0" />
                        <span className="text-primary-text">{cap}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 flex items-center gap-4">
                    <Link to="/register">
                      <Button variant="primary" size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                        Deploy for {sol.role}
                      </Button>
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-subtle rounded-2xl p-6 border border-border-theme shadow-sm space-y-6">
                  <div className="text-xs font-bold text-secondary-text uppercase tracking-wider">
                    Core Technical Specifications
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {sol.metrics.map((m, idx) => (
                      <div key={idx} className="p-4 rounded-xl bg-surface border border-border-theme">
                        <div className="text-lg sm:text-xl font-extrabold text-primary-text">{m.value}</div>
                        <div className="text-xs text-secondary-text mt-1 font-medium">{m.label}</div>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 rounded-xl bg-accent-primary/10 border border-accent-primary/20 flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-accent-primary shrink-0" />
                    <p className="text-xs text-primary-text font-medium">
                      Built-in RBAC ensures users access only their designated workspace boundaries.
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* =========================================================================
          7. PLATFORM CAPABILITIES (Forma Capabilities Grid)
         ========================================================================= */}
      <section id="capabilities" className="py-20 sm:py-28 bg-main border-t border-border-theme">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-accent-primary uppercase tracking-widest bg-accent-primary/10 px-3 py-1 rounded-full border border-accent-primary/20">
              Enterprise Grade Infrastructure
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary-text tracking-tight mt-4">
              Real capabilities powering production fleet logistics
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-surface rounded-2xl p-6 border border-border-theme shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center mb-4">
                <MapPin className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-primary-text">Leaflet OpenStreetMap</h4>
              <p className="mt-2 text-xs text-secondary-text leading-relaxed">
                Open-source mapping without expensive per-request API licensing. Real-time telemetry, custom markers, and historical breadcrumb route tracking.
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-6 border border-border-theme shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-primary-text">Statutory Compliance Engine</h4>
              <p className="mt-2 text-xs text-secondary-text leading-relaxed">
                Automated 30-day, 15-day, 7-day, and on-expiry monitoring across driving licences, vehicle RC, commercial insurance, fitness, and PUC certificates.
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-6 border border-border-theme shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-4">
                <Lock className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-primary-text">Multi-Tenant Isolation</h4>
              <p className="mt-2 text-xs text-secondary-text leading-relaxed">
                Strict database separation guarantees complete isolation between carrier organizations. Every query is filtered by company tenant context.
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-6 border border-border-theme shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-4">
                <Bell className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-primary-text">Multi-Channel Alerts</h4>
              <p className="mt-2 text-xs text-secondary-text leading-relaxed">
                In-app notification action center with preference toggles, transactional SMTP emails, and provider abstraction logs.
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-6 border border-border-theme shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center mb-4">
                <DollarSign className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-primary-text">Decimal Financial Ledger</h4>
              <p className="mt-2 text-xs text-secondary-text leading-relaxed">
                High-precision financial calculations avoiding floating point rounding bugs. Trip-level profitability, expense approvals, and CSV exports.
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-6 border border-border-theme shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center mb-4">
                <Zap className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-primary-text">Pre-Flight Assignment Gatekeeper</h4>
              <p className="mt-2 text-xs text-secondary-text leading-relaxed">
                Guarantees trucks undergoing maintenance or drivers with expired or unverified licences cannot be dispatched on commercial corridors.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          8. PRICING SECTION (Tied 100% to Real Backend Subscription Plans)
         ========================================================================= */}
      <section id="pricing" className="py-20 sm:py-28 bg-main border-t border-border-theme">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold text-accent-primary uppercase tracking-widest bg-accent-primary/10 px-3 py-1 rounded-full border border-accent-primary/20">
              Transparent Plans
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary-text tracking-tight mt-4">
              Predictable pricing designed to scale with your fleet
            </h2>
            <p className="mt-4 text-base text-secondary-text">
              Start with our 14-day free trial. Upgrade seamlessly as your vehicle count and team expand.
            </p>

            {/* Monthly / Annually Billing Toggle */}
            <div className="mt-8 inline-flex items-center gap-2 p-1 bg-subtle rounded-2xl border border-border-theme">
              <button
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-surface text-primary-text shadow-xs'
                    : 'text-secondary-text hover:text-primary-text'
                }`}
              >
                Monthly Billing
              </button>
              <button
                onClick={() => setBillingCycle('annually')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  billingCycle === 'annually'
                    ? 'bg-surface text-primary-text shadow-xs'
                    : 'text-secondary-text hover:text-primary-text'
                }`}
              >
                <span>Annual Billing</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-500">
                  Save ~17% (2 Months Free)
                </span>
              </button>
            </div>
          </div>

          {/* Pricing Loading / Error State Handling */}
          {isPlansLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-96 rounded-3xl bg-surface border border-border-theme p-7" />
              ))}
            </div>
          ) : isPlansError ? (
            <div className="text-center py-12 p-6 rounded-3xl bg-amber-500/10 border border-amber-500/20 max-w-lg mx-auto space-y-3">
              <p className="text-xs font-bold text-amber-500">
                Unable to load subscription plans from server at this time.
              </p>
              <p className="text-xs text-secondary-text">
                Please verify your network connection or try again.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => refetchPlans()}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Retry Loading Plans
              </Button>
            </div>
          ) : (
            /* Pricing Cards Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {plansToDisplay.map((plan: any) => {
                const price = billingCycle === 'annually'
                  ? Math.round(plan.price_annually / 12)
                  : plan.price_monthly;
                const formattedPrice = price > 0 ? `₹${price.toLocaleString('en-IN')}` : 'Free';

                return (
                  <div
                    key={plan.tier}
                    className={`rounded-3xl p-7 flex flex-col justify-between transition-all duration-200 relative ${
                      plan.popular
                        ? 'bg-surface text-primary-text shadow-2xl border-2 border-accent-primary scale-[1.02]'
                        : 'bg-surface text-primary-text border border-border-theme hover:border-accent-primary/50'
                    }`}
                  >
                    {plan.popular && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-accent-primary text-white font-extrabold text-[10px] uppercase tracking-wider shadow-sm">
                        Most Popular
                      </div>
                    )}

                    <div>
                      <h3 className="text-lg font-bold tracking-tight text-primary-text">
                        {plan.name}
                      </h3>
                      <p className="text-xs mt-1.5 text-secondary-text">
                        {plan.description}
                      </p>

                      {/* Price Display */}
                      <div className="my-6">
                        <div className="flex items-baseline gap-1">
                          <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-primary-text">
                            {formattedPrice}
                          </span>
                          {price > 0 && (
                            <span className="text-xs font-medium text-secondary-text">
                              / month
                            </span>
                          )}
                        </div>
                        {billingCycle === 'annually' && price > 0 && (
                          <div className="text-[11px] mt-1 text-accent-primary font-semibold">
                            Billed annually (₹{plan.price_annually.toLocaleString('en-IN')}/yr)
                          </div>
                        )}
                      </div>

                      {/* Entitlement Quotas */}
                      <div className="py-3 px-3.5 rounded-xl mb-6 text-xs font-semibold bg-subtle border border-border-theme text-primary-text">
                        <div>{plan.max_vehicles} Commercial Vehicles</div>
                        <div className="mt-1">{plan.max_drivers} Registered Drivers</div>
                        <div className="mt-1">{plan.max_users} Staff User Seats</div>
                      </div>

                      {/* Feature Bullets Derived from Model */}
                      <ul className="space-y-2.5 text-xs">
                        {plan.features.map((feat: string, idx: number) => (
                          <li key={idx} className="flex items-center gap-2">
                            <Check className="w-4 h-4 shrink-0 text-accent-primary" />
                            <span className="text-secondary-text">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Plan CTA */}
                    <div className="mt-8">
                      <Link to="/register">
                        <Button
                          variant={plan.popular ? 'primary' : 'outline'}
                          className="w-full"
                        >
                          {plan.price_monthly === 0 ? 'Start Free Trial' : 'Choose ' + plan.name}
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* =========================================================================
          9. FINAL HIGH-IMPACT CTA & FOOTER (Forma Style)
         ========================================================================= */}
      <section className="py-20 sm:py-28 bg-[#100E19] text-white relative overflow-hidden border-t border-border-theme">
        {/* Subtle Background Glow */}
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-accent-primary rounded-full blur-[120px]" />
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Take control of your fleet.
          </h2>
          <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-xl mx-auto font-normal">
            Bring your fleet operations, commercial drivers, trips, and statutory compliance into one connected, intelligent platform.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/register" className="w-full sm:w-auto">
              <Button size="lg" variant="primary" className="w-full sm:w-auto px-8" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Get Started Free
              </Button>
            </Link>
            <Link to="/login" className="w-full sm:w-auto">
              <Button size="lg" variant="white" className="w-full sm:w-auto px-8">
                Sign In to Hub
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-sidebar text-secondary-text py-14 border-t border-border-theme text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-5 gap-8">
          {/* Brand Col */}
          <div className="col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <CargoFlowLogo variant="full" className="h-8 w-auto max-w-[170px]" />
            </div>
            <p className="text-secondary-text max-w-sm leading-relaxed">
              Enterprise Fleet Operations & Compliance Management SaaS platform. Designed for modern carriers, freight operators, and logistics enterprises.
            </p>
            <div className="mt-4 text-secondary-text/80">
              © {new Date().getFullYear()} CargoFlow — Fleet Management. All rights reserved.
            </div>
          </div>

          {/* Nav Col 1 */}
          <div>
            <div className="font-bold text-primary-text uppercase tracking-wider text-[11px] mb-3">Product</div>
            <ul className="space-y-2">
              <li><a href="#features" className="hover:text-primary-text transition">Fleet Management</a></li>
              <li><a href="#features" className="hover:text-primary-text transition">Driver Verification</a></li>
              <li><a href="#features" className="hover:text-primary-text transition">Corridor Telemetry</a></li>
              <li><a href="#features" className="hover:text-primary-text transition">Compliance Engine</a></li>
              <li><a href="#pricing" className="hover:text-primary-text transition">Pricing Plans</a></li>
            </ul>
          </div>

          {/* Nav Col 2 */}
          <div>
            <div className="font-bold text-primary-text uppercase tracking-wider text-[11px] mb-3">Solutions</div>
            <ul className="space-y-2">
              <li><a href="#solutions" className="hover:text-primary-text transition">Fleet Administrators</a></li>
              <li><a href="#solutions" className="hover:text-primary-text transition">Dispatch Teams</a></li>
              <li><a href="#solutions" className="hover:text-primary-text transition">Commercial Drivers</a></li>
              <li><a href="#solutions" className="hover:text-primary-text transition">Compliance Officers</a></li>
              <li><a href="#solutions" className="hover:text-primary-text transition">Finance & Accounts</a></li>
            </ul>
          </div>

          {/* Nav Col 3 */}
          <div>
            <div className="font-bold text-primary-text uppercase tracking-wider text-[11px] mb-3">Platform</div>
            <ul className="space-y-2">
              <li><Link to="/login" className="hover:text-primary-text transition">Customer Sign In</Link></li>
              <li><Link to="/register" className="hover:text-primary-text transition">Create Free Account</Link></li>
              <li><Link to="/track" className="hover:text-primary-text transition">Consignment Tracking</Link></li>
              <li><span className="text-secondary-text/70">Infrastructure: Operational</span></li>
            </ul>
          </div>
        </div>
      </footer>

    </div>
  );
};
