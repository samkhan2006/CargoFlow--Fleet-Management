import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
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
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#0E1726]">
      {/* Left Feature Showcase Panel (Matching Reference UI) */}
      <div className="relative w-full lg:w-[58%] bg-gradient-to-br from-[#0B1528] via-[#0E1A33] to-[#0A1224] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between overflow-hidden">
        {/* Subtle geometric contour wave background lines */}
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <svg className="w-full h-full" viewBox="0 0 800 800" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="200" cy="400" r="500" stroke="#0878E8" strokeWidth="1.5" strokeDasharray="6 6" />
            <circle cx="200" cy="400" r="380" stroke="#0878E8" strokeWidth="1" />
            <circle cx="200" cy="400" r="260" stroke="#00B4D8" strokeWidth="1" strokeDasharray="4 4" />
            <path d="M-100 600 C 150 450, 450 650, 800 400" stroke="#0878E8" strokeWidth="1.5" />
            <path d="M-50 750 C 200 600, 500 700, 850 550" stroke="#1765C0" strokeWidth="1" />
          </svg>
        </div>

        {/* Top Brand Emblem Badge */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-white/10 backdrop-blur-md p-1.5 flex items-center justify-center border border-white/20 shadow-md">
            <img src="/cargoflow-icon.png" alt="CargoFlow Emblem" className="h-full w-full object-contain" />
          </div>
          <div>
            <span className="font-extrabold text-xl tracking-tight text-white block leading-tight">CargoFlow</span>
            <span className="text-[10px] font-bold text-blue-400 tracking-wider uppercase block">Fleet Management</span>
          </div>
        </div>

        {/* Hero Section */}
        <div className="relative z-10 my-auto py-10 lg:py-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15] text-white">
            Your fleet under{' '}
            <span className="text-[#0878E8] drop-shadow-sm">total control</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 font-normal leading-relaxed max-w-lg">
            Real-time GPS, fuel control, driver chat and much more — all from a single dashboard.
          </p>

          {/* Feature List Badges */}
          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <MapPin className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Real-time GPS</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Fuel className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Fuel control</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <MessageSquare className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Chat with drivers</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Wrench className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Maintenance alerts</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <BarChart3 className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Reports and violations</span>
            </div>
          </div>
        </div>

        {/* Bottom Pill Badge */}
        <div className="relative z-10 pt-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-slate-300 font-medium backdrop-blur-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
            <span>Intelligent Fleet Management • Enterprise Cloud</span>
          </div>
        </div>
      </div>

      {/* Right Form Card Panel (Clean White Background) */}
      <div className="w-full lg:w-[42%] bg-white flex flex-col justify-center px-8 sm:px-14 lg:px-16 py-12 sm:py-16">
        <div className="max-w-md w-full mx-auto">
          {/* Header */}
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Log in to your account
            </h2>
            <p className="mt-1 text-sm text-slate-500 font-normal">
              Welcome back
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm rounded-xl font-medium animate-in fade-in duration-200">
              {error}
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                E-mail
              </label>
              <div className="relative rounded-xl">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="block w-full px-4 py-3 text-sm rounded-xl border border-slate-200 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0878E8] focus:border-transparent transition"
                  placeholder="admin@company.com"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-[#0878E8] hover:text-blue-700 font-medium transition"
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
                  className="block w-full px-4 py-3 pr-11 text-sm rounded-xl border border-slate-200 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0878E8] focus:border-transparent transition"
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-[#0878E8] hover:bg-blue-600 active:bg-blue-700 transition focus:outline-none cursor-pointer disabled:opacity-50 mt-2"
            >
              {loading ? 'Authenticating...' : 'Get into'}
            </button>
          </form>

          {/* Footer Registration Link */}
          <div className="mt-8 text-center text-xs text-slate-500 font-normal">
            Don't have an account?{' '}
            <Link to="/register" className="font-semibold text-[#0878E8] hover:underline">
              Register your company for free
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
