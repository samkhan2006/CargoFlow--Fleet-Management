import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../../api/services';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { CargoFlowLogo } from '../../components/common/CargoFlowLogo';
import {
  MapPin, Fuel, ShieldCheck, Eye, EyeOff
} from 'lucide-react';

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    company_name: '',
    email: '',
    phone: '',
    password: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authApi.register(formData);
      localStorage.setItem('fleetora_access_token', res.tokens.access);
      localStorage.setItem('fleetora_refresh_token', res.tokens.refresh);
      if (res.company?.id) {
        localStorage.setItem('fleetora_active_company_id', res.company.id);
      } else {
        localStorage.removeItem('fleetora_active_company_id');
      }
      navigate('/', { replace: true });
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.errors?.email?.[0] ||
        'Registration failed. Please verify your details.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-main overflow-x-hidden transition-colors duration-200">
      {/* Left Feature Showcase Panel (58% desktop width) */}
      <div className="relative w-full lg:w-[58%] min-h-full lg:min-h-screen bg-[#100E19] text-[#F4F1FA] p-8 sm:p-12 lg:p-16 xl:p-20 flex flex-col justify-between overflow-hidden">
        {/* Subtle decorative circular orbit lines */}
        <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
          <svg className="w-full h-full min-w-[800px] min-h-[800px]" viewBox="0 0 1000 1000" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="150" cy="500" r="650" stroke="#6045E8" strokeWidth="1.2" strokeDasharray="6 6" />
            <circle cx="150" cy="500" r="500" stroke="#A78BFA" strokeWidth="1" />
            <circle cx="150" cy="500" r="350" stroke="#6045E8" strokeWidth="1.2" />
            <path d="M-150 750 C 150 550, 450 750, 950 450" stroke="#6045E8" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Top Brand Logo */}
        <div className="relative z-10 flex items-center gap-3.5">
          <CargoFlowLogo variant="full" themeMode="dark" className="h-9 w-auto max-w-[190px]" />
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 my-auto py-10 lg:py-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white">
            Transform your transport fleet with{' '}
            <span className="text-[#A78BFA] block sm:inline">intelligent operations</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 font-normal leading-relaxed max-w-lg">
            Join logistics carriers and fleet owners across India streamlining dispatch, compliance, and expenses.
          </p>

          <div className="mt-8 space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-sm text-slate-200">14-day full platform trial with live sandbox mode</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <span className="text-sm text-slate-200">Automated trip dispatch and route tracking</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <Fuel className="w-4 h-4" />
              </div>
              <span className="text-sm text-slate-200">Comprehensive fuel and maintenance ledger</span>
            </div>
          </div>
        </div>

        {/* Bottom Trust Badge */}
        <div className="relative z-10 pt-6">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#1B1728]/80 border border-[#6045E8]/30 text-xs text-[#C4B5FD] font-medium backdrop-blur-sm">
            <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
            <span>Enterprise-Grade Multi-Tenant Fleet Architecture</span>
          </div>
        </div>
      </div>

      {/* Right Form Card Panel (42% desktop width) */}
      <div className="w-full lg:w-[42%] min-h-screen bg-surface flex flex-col justify-center px-8 sm:px-14 lg:px-16 xl:px-20 py-12 sm:py-16 transition-colors duration-200 relative">
        <div className="absolute top-6 right-6">
          <ThemeToggle />
        </div>

        <div className="max-w-md w-full mx-auto">
          {/* Mobile-only logo */}
          <div className="lg:hidden mb-6 flex items-center">
            <CargoFlowLogo variant="full" className="h-8 w-auto max-w-[170px]" />
          </div>

          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-black text-primary-text tracking-tight">
              Create your fleet account
            </h2>
            <p className="mt-1 text-sm text-secondary-text font-normal">
              Start managing your transport operations in minutes
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs sm:text-sm rounded-xl font-medium animate-in fade-in duration-200">
              {error}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">First Name *</label>
                <input
                  type="text"
                  name="first_name"
                  value={formData.first_name}
                  onChange={handleChange}
                  required
                  placeholder="e.g. Vikram"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">Last Name *</label>
                <input
                  type="text"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleChange}
                  required
                  placeholder="e.g. Mehta"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary-text mb-1">Transport Company Name *</label>
              <input
                type="text"
                name="company_name"
                value={formData.company_name}
                onChange={handleChange}
                required
                placeholder="e.g. Horizon Freight Logistics"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">Corporate Email *</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="admin@company.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">Phone Contact</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary-text mb-1">Secure Password *</label>
              <div className="relative rounded-xl">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  placeholder="At least 8 characters"
                  className="w-full px-3.5 py-2.5 pr-11 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-secondary-text hover:text-primary-text cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-accent-primary hover:opacity-90 active:opacity-95 transition focus:outline-none cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Setting up workspace...' : 'Register Company & Start Trial'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-secondary-text font-normal">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-accent-primary hover:underline">
              Log in to your account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
