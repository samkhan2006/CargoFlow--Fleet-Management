import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Truck, Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';

const QUICK_DEMO_USERS = [
  { role: 'Company Admin / Owner', email: 'admin@apexlogistics.in', desc: 'Full operations, billing, and settings' },
  { role: 'Dispatcher / Manager', email: 'dispatcher@apexlogistics.in', desc: 'Trip dispatch, driver & fleet assignments' },
  { role: 'Driver (Mobile Interface)', email: 'driver@apexlogistics.in', desc: 'Trip workflow, odometers, live GPS sharing' },
  { role: 'Accountant / Finance', email: 'finance@apexlogistics.in', desc: 'Expense review, trip profit, CSV export' },
  { role: 'Maintenance Staff', email: 'maintenance@apexlogistics.in', desc: 'Vehicle service logs and downtime tracking' },
  { role: 'Auditor / Viewer', email: 'auditor@apexlogistics.in', desc: 'Read-only fleet and compliance reports' },
  { role: 'Platform Superadmin', email: 'superadmin@fleetora.app', desc: 'Global multi-tenant platform administration' },
];

export const Login: React.FC = () => {
  const [email, setEmail] = useState('admin@apexlogistics.in');
  const [password, setPassword] = useState('Fleetora@2026');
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
        'Authentication failed. Please verify credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Fleetora@2026');
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-teal-500/10 text-teal-400 border border-teal-500/20 mb-4 shadow-lg shadow-teal-500/5">
          <Truck className="h-8 w-8" />
        </div>
        <h2 className="text-3xl font-extrabold text-white tracking-tight">CargoFlow</h2>
        <p className="mt-1 text-sm text-teal-400 font-medium">Fleetora Transport OS — Move Smarter</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-xl px-4">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-3xl sm:px-10 border border-slate-100">
          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3.5 bg-red-50 text-red-700 text-sm rounded-xl border border-red-200">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-700">Email Address</label>
              <div className="mt-1 relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="h-5 w-5" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="block w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-sm"
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-semibold text-slate-700">Password</label>
                <Link to="/forgot-password" className="text-xs text-teal-600 hover:underline font-semibold">
                  Forgot password?
                </Link>
              </div>
              <div className="mt-1 relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-5 w-5" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="block w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-sm"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-3 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 transition focus:outline-none"
            >
              {loading ? 'Authenticating...' : 'Sign In to Dashboard'}
              <ArrowRight className="ml-2 h-4 w-4" />
            </button>
          </form>

          {/* 1-Click Role Fillers */}
          <div className="mt-8 pt-6 border-t border-slate-100">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              <span>1-Click Test Role Accounts:</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUICK_DEMO_USERS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  onClick={() => handleQuickFill(demo.email)}
                  className={`text-left p-2.5 rounded-xl border transition text-xs flex flex-col justify-between ${
                    email === demo.email
                      ? 'border-teal-500 bg-teal-50/70 text-teal-900 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="font-bold">{demo.role}</span>
                  <span className="text-[11px] text-slate-500 truncate">{demo.email}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 text-center text-sm text-slate-600">
            Need a new company fleet account?{' '}
            <Link to="/register" className="font-bold text-teal-600 hover:underline">
              Create Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
