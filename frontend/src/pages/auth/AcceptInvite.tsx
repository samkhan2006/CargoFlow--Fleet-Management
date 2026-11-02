import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { teamApi } from '../../api/services';
import type { TeamInvitation } from '../../types';
import { AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { useAuth } from '../../context/AuthContext';

export const AcceptInvite: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { success, error } = useToast();
  const { refreshMe } = useAuth();

  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<TeamInvitation | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setErrorMessage('No invitation token provided in the link.');
      setLoading(false);
      return;
    }

    teamApi
      .verifyInvite(token)
      .then((data) => {
        setInvite(data);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMessage(err.response?.data?.detail || 'This invitation link is invalid or has expired.');
        setLoading(false);
      });
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      error('Password Error', 'Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await teamApi.acceptInvite({
        token,
        first_name: firstName,
        last_name: lastName,
        phone,
        password,
      });

      // Save auth tokens
      if (res.tokens?.access) {
        localStorage.setItem('fleetora_access_token', res.tokens.access);
        if (res.tokens.refresh) {
          localStorage.setItem('fleetora_refresh_token', res.tokens.refresh);
        }
        if (res.user?.company) {
          localStorage.setItem('fleetora_active_company_id', res.user.company);
        }
        try {
          await refreshMe();
        } catch {
          success('Account Activated', 'Your account has been activated. Please log in.');
          navigate('/login', { replace: true });
          return;
        }
      }

      success('Welcome to CargoFlow!', `Account created for ${invite?.company_name || 'your company'}`);
      navigate('/', { replace: true });
    } catch (err: any) {
      error('Acceptance Failed', err.response?.data?.detail || 'Could not complete registration.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-400" />
      </div>
    );
  }

  if (errorMessage || !invite) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 p-8 rounded-3xl text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-white">Invalid or Expired Invitation</h2>
          <p className="text-xs text-slate-400 leading-relaxed">{errorMessage}</p>
          <button
            onClick={() => navigate('/login')}
            className="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs transition"
          >
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4 text-white">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center space-x-2 text-blue-400 font-extrabold text-sm tracking-wide">
            <img src="/cargoflow-icon.png" alt="CargoFlow Logo" className="h-5 w-5 object-contain" />
            <span>CargoFlow — Fleet Management</span>
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Accept Team Invitation</h1>
          <p className="text-xs text-slate-400">
            You were invited to join <strong className="text-blue-400">{invite.company_name}</strong> as{' '}
            <strong className="text-white">{invite.role_display}</strong>.
          </p>
        </div>

        {/* Invited Info Pill */}
        <div className="p-3 bg-slate-800/80 rounded-2xl border border-slate-700 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-400">Invited Email:</span>
            <p className="font-bold text-white">{invite.email}</p>
          </div>
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-500/10 text-teal-300 border border-teal-500/20">
            <ShieldCheck className="h-3 w-3" />
            <span>{invite.role_display}</span>
          </span>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-300 mb-1">First Name *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-teal-500 text-xs"
                placeholder="Ravi"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">Last Name *</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-teal-500 text-xs"
                placeholder="Kumar"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Mobile Contact Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-[#0878E8] text-xs"
              placeholder="+91 98765 43210"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Set Password (Min 8 Characters) *</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-[#0878E8] text-xs"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#0878E8] hover:bg-blue-600 text-white font-bold transition flex items-center justify-center space-x-1.5 shadow-lg shadow-blue-500/20 disabled:opacity-50 cursor-pointer"
          >
            <span>{submitting ? 'Setting up Workspace...' : 'Activate Account & Join Hub'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
