import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { CargoFlowLogo } from '../../components/common/CargoFlowLogo';
import {
  MapPin, Fuel, MessageSquare, Wrench, BarChart3,
  Eye, EyeOff, ShieldCheck
} from 'lucide-react';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login({ email, password });
      navigate('/');
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.detail ||
        err.response?.data?.non_field_errors?.[0] ||
        'Invalid email or password. Please verify your credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-main overflow-x-hidden transition-colors duration-200">
      {/* Left Feature Showcase Panel (58% desktop width) */}
      <div className="relative w-full lg:w-[58%] min-h-full lg:min-h-screen bg-[#100E19] text-[#F4F1FA] p-8 sm:p-12 lg:p-16 xl:p-20 flex flex-col justify-between overflow-hidden">
        {/* Subtle decorative circular orbit & contour wave lines */}
        <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
          <svg className="w-full h-full min-w-[800px] min-h-[800px]" viewBox="0 0 1000 1000" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="150" cy="500" r="650" stroke="#6045E8" strokeWidth="1.2" strokeDasharray="6 6" />
            <circle cx="150" cy="500" r="500" stroke="#A78BFA" strokeWidth="1" />
            <circle cx="150" cy="500" r="350" stroke="#6045E8" strokeWidth="1.2" />
            <circle cx="150" cy="500" r="200" stroke="#C4B5FD" strokeWidth="0.8" strokeDasharray="4 4" />
            <path d="M-150 750 C 150 550, 450 750, 950 450" stroke="#6045E8" strokeWidth="1.5" />
            <path d="M-100 900 C 250 700, 550 850, 1050 650" stroke="#A78BFA" strokeWidth="1" />
          </svg>
        </div>

        {/* Top Brand Logo */}
        <div className="relative z-10 flex items-center gap-3.5">
          <CargoFlowLogo variant="full" themeMode="dark" className="h-9 w-auto max-w-[190px]" />
        </div>

        {/* Hero Section */}
        <div className="relative z-10 my-auto py-10 lg:py-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white">
            Your fleet under{' '}
            <span className="text-[#A78BFA] block sm:inline drop-shadow-sm">total control</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 font-normal leading-relaxed max-w-lg">
            Manage your fleet operations, drivers, trips and compliance from one connected platform.
          </p>

          {/* 5 Feature Rows */}
          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <MapPin className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Real-time GPS</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Fuel className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Fuel control</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <MessageSquare className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Chat with drivers</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Wrench className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Maintenance alerts</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <BarChart3 className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Reports and violations</span>
            </div>
          </div>
        </div>

        {/* Bottom Trust Pill Badge */}
        <div className="relative z-10 pt-6">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#1B1728]/80 border border-[#6045E8]/30 text-xs text-[#C4B5FD] font-medium backdrop-blur-sm">
            <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
            <span>Intelligent Fleet Management · Commercial Logistics Platform</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel (42% desktop width) */}
      <div className="w-full lg:w-[42%] min-h-screen bg-surface flex flex-col justify-center px-8 sm:px-14 lg:px-16 xl:px-20 py-12 sm:py-16 transition-colors duration-200 relative">
        {/* Floating Theme Toggle in upper right */}
        <div className="absolute top-6 right-6">
          <ThemeToggle />
        </div>

        <div className="max-w-md w-full mx-auto">
          {/* Mobile-only logo */}
          <div className="lg:hidden mb-6 flex items-center">
            <CargoFlowLogo variant="full" className="h-8 w-auto max-w-[170px]" />
          </div>

          {/* Header */}
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-black text-primary-text tracking-tight">
              Log in to your account
            </h2>
            <p className="mt-1 text-sm text-secondary-text font-normal">
              Welcome back
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs sm:text-sm rounded-xl font-medium animate-in fade-in duration-200">
              {error}
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-secondary-text mb-1.5">
                E-mail
              </label>
              <div className="relative rounded-xl">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="block w-full px-4 py-3 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary focus:border-transparent transition"
                  placeholder="admin@company.com"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-secondary-text">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-accent-primary hover:underline font-medium transition"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative rounded-xl">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="block w-full px-4 py-3 pr-11 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary focus:border-transparent transition"
                  placeholder="••••••••••••"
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
              className="w-full flex items-center justify-center py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-accent-primary hover:opacity-90 active:opacity-95 transition focus:outline-none cursor-pointer disabled:opacity-50 mt-2"
            >
              {loading ? 'Authenticating...' : 'Get into'}
            </button>
          </form>

          {/* Footer Registration Link */}
          <div className="mt-8 text-center text-xs text-secondary-text font-normal">
            Don't have an account?{' '}
            <Link to="/register" className="font-semibold text-accent-primary hover:underline">
              Register your company for free
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
