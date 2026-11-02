import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../../api/services';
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
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#0E1726]">
      {/* Left Feature Showcase Panel */}
      <div className="relative w-full lg:w-[50%] bg-gradient-to-br from-[#0B1528] via-[#0E1A33] to-[#0A1224] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <svg className="w-full h-full" viewBox="0 0 800 800" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="200" cy="400" r="500" stroke="#0878E8" strokeWidth="1.5" strokeDasharray="6 6" />
            <circle cx="200" cy="400" r="380" stroke="#0878E8" strokeWidth="1" />
            <path d="M-100 600 C 150 450, 450 650, 800 400" stroke="#0878E8" strokeWidth="1.5" />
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
        <div className="relative z-10 my-auto py-10 lg:py-0 max-w-lg">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15] text-white">
            Register your company for{' '}
            <span className="text-[#0878E8]">free trial</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 font-normal leading-relaxed">
            Get instant access to live telematics, driver dispatch, maintenance tracking, and route profitability reports.
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Real-time GPS & live trip tracking</span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
                <Fuel className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Fuel log reconciliation & mileage analytics</span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Multi-tenant security with role-based access</span>
            </div>
          </div>
        </div>

        {/* Bottom Pill Badge */}
        <div className="relative z-10 pt-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-slate-300 font-medium backdrop-blur-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
            <span>30-Day Free Trial • No Credit Card Required</span>
          </div>
        </div>
      </div>

      {/* Right Form Card Panel */}
      <div className="w-full lg:w-[50%] bg-white flex flex-col justify-center px-8 sm:px-12 lg:px-16 py-12">
        <div className="max-w-lg w-full mx-auto">
          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Create your fleet account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Start managing your transport operations in minutes
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm rounded-xl font-medium animate-in fade-in duration-200">
              {error}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">First Name *</label>
                <input
                  type="text"
                  name="first_name"
                  value={formData.first_name}
                  onChange={handleChange}
                  required
                  placeholder="e.g. Vikram"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0878E8] transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name *</label>
                <input
                  type="text"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleChange}
                  required
                  placeholder="e.g. Mehta"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0878E8] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Transport Company Name *</label>
              <input
                type="text"
                name="company_name"
                value={formData.company_name}
                onChange={handleChange}
                required
                placeholder="e.g. Horizon Freight Logistics"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0878E8] transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Corporate Email *</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="admin@company.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0878E8] transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Contact</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0878E8] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Secure Password *</label>
              <div className="relative rounded-xl">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  placeholder="At least 8 characters"
                  className="w-full px-3.5 py-2.5 pr-11 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0878E8] transition"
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
              className="w-full mt-2 py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-[#0878E8] hover:bg-blue-600 active:bg-blue-700 transition focus:outline-none cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Setting up workspace...' : 'Register Company & Start Trial'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#0878E8] hover:underline">
              Log in to your account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
