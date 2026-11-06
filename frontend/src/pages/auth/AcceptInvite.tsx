import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { teamApi } from '../../api/services';
import type { TeamInvitation } from '../../types';
import { AlertCircle, ArrowRight, ShieldCheck, MapPin, Users } from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { CargoFlowLogo } from '../../components/common/CargoFlowLogo';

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
      <div className="min-h-screen flex items-center justify-center bg-main">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent-primary" />
      </div>
    );
  }

  if (errorMessage || !invite) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-main p-4">
        <div className="max-w-md w-full bg-surface border border-border-theme p-8 rounded-3xl text-center space-y-4 shadow-xl">
          <div className="h-12 w-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto border border-rose-500/20">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-primary-text">Invalid or Expired Invitation</h2>
          <p className="text-xs text-secondary-text leading-relaxed">{errorMessage}</p>
          <button
            onClick={() => navigate('/login')}
            className="w-full py-2.5 rounded-xl bg-accent-primary hover:opacity-90 text-white font-bold text-xs transition cursor-pointer"
          >
            Return to Login
          </button>
        </div>
      </div>
    );
  }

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

        {/* Hero Section */}
        <div className="relative z-10 my-auto py-10 lg:py-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white">
            Join the team at{' '}
            <span className="text-[#A78BFA] block sm:inline drop-shadow-sm">{invite.company_name}</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 font-normal leading-relaxed max-w-lg">
            You have been assigned the role of <strong className="text-white font-bold">{invite.role_display}</strong>. Complete your credentials to enter the operations command center.
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Authorized Role: {invite.role_display}</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Real-time GPS telematics & corridor dispatch</span>
            </div>

            <div className="flex items-center gap-3.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Tenant-isolated credentials & encrypted access</span>
            </div>
          </div>
        </div>

        {/* Bottom Trust Pill Badge */}
        <div className="relative z-10 pt-6">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#1B1728]/80 border border-[#6045E8]/30 text-xs text-[#C4B5FD] font-medium backdrop-blur-sm">
            <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
            <span>Verified Team Member Invitation • CargoFlow Secure Hub</span>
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
              Accept Team Invitation
            </h2>
            <p className="mt-1 text-sm text-secondary-text font-normal">
              Activate your account for <strong className="text-primary-text">{invite.company_name}</strong>
            </p>
          </div>

          {/* Invited Info Banner */}
          <div className="p-3.5 bg-subtle rounded-2xl border border-border-theme mb-6 flex items-center justify-between text-xs">
            <div>
              <span className="text-secondary-text block text-[11px]">Invited Email:</span>
              <p className="font-bold text-primary-text">{invite.email}</p>
            </div>
            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-nav-active-bg text-nav-active-text border border-accent-primary/20 uppercase">
              <ShieldCheck className="h-3 w-3" />
              <span>{invite.role_display}</span>
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">First Name *</label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                  placeholder="Ravi"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">Last Name *</label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                  placeholder="Kumar"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary-text mb-1">Mobile Contact Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                placeholder="+91 98765 43210"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary-text mb-1">Set Password (Min 8 Characters) *</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text focus:outline-none focus:ring-2 focus:ring-accent-primary transition"
                placeholder="••••••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-accent-primary hover:opacity-90 active:opacity-95 transition focus:outline-none cursor-pointer disabled:opacity-50 flex items-center justify-center space-x-2"
            >
              <span>{submitting ? 'Setting up Workspace...' : 'Activate Account & Join Hub'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
