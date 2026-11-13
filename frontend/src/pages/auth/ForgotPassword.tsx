import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authApi } from '../../api/services';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { CargoFlowLogo } from '../../components/common/CargoFlowLogo';
import { KeyRound, Mail, Lock, CheckCircle2, ShieldCheck } from 'lucide-react';

export const ForgotPassword: React.FC = () => {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authApi.requestOtp({ email, purpose: 'password_reset' });
      setMessage(res.message || `Verification code dispatched to ${email}. Check your inbox.`);
      setStep('reset');
    } catch (err: any) {
      setError(err.response?.data?.message || err.response?.data?.detail || 'Failed to request reset OTP. Check email.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await authApi.resetPassword({ email, otp_code: otpCode, new_password: newPassword });
      alert('Password reset successfully! You can now log in.');
      navigate('/login');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to reset password. Check OTP.');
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

        {/* Hero Section */}
        <div className="relative z-10 my-auto py-10 lg:py-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white">
            Secure recovery for your{' '}
            <span className="text-[#A78BFA] block sm:inline">fleet cockpit</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 font-normal leading-relaxed max-w-lg">
            Multi-factor authenticated credentials reset protected by time-based cryptographic verification tokens.
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Instant single-use OTP verification</span>
            </div>
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-[#6045E8]/15 text-[#A78BFA] border border-[#6045E8]/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-200">Argon2-grade password protection</span>
            </div>
          </div>
        </div>

        {/* Bottom Trust Badge */}
        <div className="relative z-10 pt-6">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#1B1728]/80 border border-[#6045E8]/30 text-xs text-[#C4B5FD] font-medium backdrop-blur-sm">
            <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
            <span>Zero-Trust Enterprise Account Security Guarantee</span>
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

          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-black text-primary-text tracking-tight">
              Reset Account Password
            </h2>
            <p className="mt-1 text-sm text-secondary-text font-normal">
              {step === 'request' ? 'Enter your email to receive a 6-digit OTP' : 'Enter verification code and choose a new password'}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs sm:text-sm rounded-xl font-medium animate-in fade-in duration-200">
              {error}
            </div>
          )}

          {message && (
            <div className="mb-5 p-3.5 bg-nav-active-bg border border-accent-primary/30 text-accent-primary text-xs sm:text-sm rounded-xl font-medium flex items-center space-x-2">
              <CheckCircle2 className="h-5 w-5 text-accent-primary shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {step === 'request' ? (
            <form className="space-y-5" onSubmit={handleRequestOtp}>
              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1.5">Registered Email</label>
                <div className="relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-secondary-text">
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="name@company.com"
                    className="block w-full pl-10 pr-4 py-3 rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text text-sm focus:outline-none focus:ring-2 focus:ring-accent-primary focus:border-transparent transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-accent-primary hover:opacity-90 active:opacity-95 transition cursor-pointer disabled:opacity-50 mt-2"
              >
                {loading ? 'Sending OTP...' : 'Send Verification OTP'}
              </button>
            </form>
          ) : (
            <form className="space-y-4" onSubmit={handleResetPassword}>
              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  required
                  placeholder="123456"
                  className="block w-full px-4 py-3 rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text text-sm font-mono tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-accent-primary focus:border-transparent transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary-text mb-1">New Password</label>
                <div className="relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-secondary-text">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="New password (min 8 chars)"
                    className="block w-full pl-10 pr-4 py-3 rounded-xl border border-border-theme bg-surface placeholder-secondary-text/50 text-primary-text text-sm focus:outline-none focus:ring-2 focus:ring-accent-primary focus:border-transparent transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-accent-primary hover:opacity-90 active:opacity-95 transition cursor-pointer disabled:opacity-50 mt-2"
              >
                {loading ? 'Resetting Password...' : 'Save New Password'}
              </button>
            </form>
          )}

          <div className="mt-8 text-center text-xs text-secondary-text font-normal">
            Remember password?{' '}
            <Link to="/login" className="font-semibold text-accent-primary hover:underline">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
