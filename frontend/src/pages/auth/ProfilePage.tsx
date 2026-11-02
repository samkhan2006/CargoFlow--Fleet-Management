import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/services';
import { useToast } from '../../components/common/Toast';
import { useTranslation } from 'react-i18next';
import {
  User, Shield, Lock, Building, Calendar, Phone, Mail,
  CheckCircle2, AlertCircle, Save, LogOut, Globe, Camera, Trash2, Upload
} from 'lucide-react';
import type { SupportedLanguage } from '../../i18n';

export const ProfilePage: React.FC = () => {
  const { user, role, company, subscription, refreshMe, logout } = useAuth();
  const { t, i18n } = useTranslation(['settings', 'common', 'navigation']);
  const { success, error } = useToast();

  const [firstName, setFirstName] = useState(user?.first_name || '');
  const [lastName, setLastName] = useState(user?.last_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    (user?.preferred_language as SupportedLanguage) || (i18n.language as SupportedLanguage) || 'en'
  );
  const [profileLoading, setProfileLoading] = useState(false);

  // Avatar state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatar || null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (user?.avatar) {
      setAvatarUrl(user.avatar);
    }
  }, [user?.avatar]);

  useEffect(() => {
    if (user?.preferred_language) {
      setPreferredLanguage(user.preferred_language as SupportedLanguage);
    }
  }, [user]);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError(null);

    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Avatar image size must not exceed 5MB.');
      error('Upload Failed', 'Avatar image size must not exceed 5MB.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarError('Only JPG, PNG, and WebP image formats are supported.');
      error('Upload Failed', 'Only JPG, PNG, and WebP image formats are supported.');
      return;
    }

    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await authApi.updateProfile(formData);
      setAvatarUrl(res.avatar || URL.createObjectURL(file));
      await refreshMe();
      success('Avatar Updated', 'Profile picture updated successfully.');
    } catch (err: any) {
      const msg = err.response?.data?.avatar?.[0] || 'Failed to upload profile picture.';
      setAvatarError(msg);
      error('Upload Failed', msg);
    } finally {
      setAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUploading(true);
    try {
      await authApi.updateProfile({ remove_avatar: true });
      setAvatarUrl(null);
      await refreshMe();
      success('Avatar Removed', 'Profile picture removed successfully.');
    } catch (err: any) {
      error('Action Failed', 'Failed to remove avatar picture.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileLoading(true);
    try {
      await authApi.updateProfile({
        first_name: firstName,
        last_name: lastName,
        phone: phone,
        preferred_language: preferredLanguage,
      });
      await i18n.changeLanguage(preferredLanguage);
      localStorage.setItem('fleetora_language', preferredLanguage);
      await refreshMe();
      success('Profile updated', 'Your personal information was saved successfully.');
    } catch (err: any) {
      error(
        'Update failed',
        err.response?.data?.detail ||
        err.response?.data?.message ||
        'Failed to update profile.'
      );
    } finally {
      setProfileLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordLoading(true);
    try {
      await authApi.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      success('Password changed', 'Please use your new password next time you sign in.');
    } catch (err: any) {
      const msg =
        err.response?.data?.old_password?.[0] ||
        err.response?.data?.new_password?.[0] ||
        err.response?.data?.detail ||
        'Failed to change password. Please verify current password.';
      setPasswordError(msg);
      error('Password error', msg);
    } finally {
      setPasswordLoading(false);
    }
  };

  const getRoleBadgeColor = (r: string | null) => {
    switch (r) {
      case 'superadmin':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'company_admin':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'dispatcher':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'driver':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'accountant':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'maintenance':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Profile Header Banner */}
      <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {/* Avatar Picture with Upload Overlay */}
          <div className="relative group shrink-0">
            <div className="h-22 w-22 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-extrabold text-2xl flex items-center justify-center border-2 border-blue-500/30 shadow-lg overflow-hidden">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={user?.full_name || 'Profile'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{(user?.first_name?.[0] || user?.email?.[0] || 'U').toUpperCase()}</span>
              )}
            </div>

            {/* Hover overlay button to trigger file input */}
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleAvatarUpload}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={avatarUploading}
              className="absolute inset-0 rounded-2xl bg-slate-950/50 text-white opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-all cursor-pointer backdrop-blur-xs text-[10px] font-semibold"
              title="Upload new avatar"
            >
              <Camera className="w-5 h-5 mb-0.5" />
              <span>{avatarUploading ? 'Uploading...' : 'Change'}</span>
            </button>
          </div>

          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {user?.full_name || `${user?.first_name} ${user?.last_name}`}
              </h1>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${getRoleBadgeColor(
                  role
                )}`}
              >
                <Shield className="h-3 w-3 mr-1" />
                {role?.replace('_', ' ')}
              </span>
            </div>

            {/* Avatar controls & info */}
            <div className="flex items-center gap-2 mt-1.5">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarUploading}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{avatarUrl ? 'Update photo' : 'Upload photo'}</span>
              </button>
              {avatarUrl && (
                <>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={avatarUploading}
                    className="text-xs font-semibold text-rose-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </>
              )}
              {avatarError && (
                <span className="text-xs text-rose-600 font-medium ml-2">({avatarError})</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-y-1 gap-x-4 mt-2 text-xs text-slate-500 font-medium">
              <span className="flex items-center space-x-1">
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                <span>{user?.email}</span>
              </span>
              {company && (
                <span className="flex items-center space-x-1">
                  <Building className="h-3.5 w-3.5 text-slate-400" />
                  <span>{company.name}</span>
                </span>
              )}
              <span className="inline-flex items-center text-emerald-600 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                Verified Active Account
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={logout}
          className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-100 hover:text-rose-800 text-xs font-bold transition shadow-xs"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out Session</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile Details */}
        <div className="lg:col-span-2 space-y-6">
          {/* Edit Profile Form */}
          <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200">
            <div className="flex items-center space-x-3 pb-5 border-b border-slate-100">
              <div className="p-2.5 bg-teal-500/10 text-teal-600 rounded-xl">
                <User className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Personal Information</h3>
                <p className="text-xs text-slate-500">Update your account name and direct contact phone</p>
              </div>
            </div>

            <form onSubmit={handleUpdateProfile} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">First Name</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    className="block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    placeholder="First name"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Last Name</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                    className="block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    placeholder="Last name"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Email Address</label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="block w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-sm cursor-not-allowed"
                    title="Account email address cannot be changed directly."
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Managed through corporate SSO & invitations</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Contact Phone</label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Phone className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="block w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">{t('settings:language_preference', 'Interface Language Preference')}</label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Globe className="h-4 w-4 text-teal-600" />
                  </div>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => {
                      const newLang = e.target.value as SupportedLanguage;
                      setPreferredLanguage(newLang);
                      i18n.changeLanguage(newLang);
                      localStorage.setItem('fleetora_language', newLang);
                    }}
                    className="block w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{t('settings:language_hint', 'Select your preferred language. The entire interface will dynamically update and persist across sessions.')}</p>
              </div>

              <div className="pt-3 flex justify-end">
                <button
                  type="submit"
                  disabled={profileLoading}
                  className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 transition shadow-sm"
                >
                  <Save className="h-4 w-4" />
                  <span>{profileLoading ? 'Saving Changes...' : 'Save Profile Details'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Change Password Form */}
          <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200">
            <div className="flex items-center space-x-3 pb-5 border-b border-slate-100">
              <div className="p-2.5 bg-amber-500/10 text-amber-600 rounded-xl">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Security & Authentication</h3>
                <p className="text-xs text-slate-500">Update your account password with at least 8 characters</p>
              </div>
            </div>

            {passwordError && (
              <div className="mt-4 p-3.5 bg-rose-50 text-rose-700 text-xs rounded-xl border border-rose-200 flex items-center space-x-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Current Password</label>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Min 8 characters"
                    className="block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Confirm New Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Repeat new password"
                    className="block w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">{t('settings:language_preference', 'Interface Language Preference')}</label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Globe className="h-4 w-4 text-teal-600" />
                  </div>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => {
                      const newLang = e.target.value as SupportedLanguage;
                      setPreferredLanguage(newLang);
                      i18n.changeLanguage(newLang);
                      localStorage.setItem('fleetora_language', newLang);
                    }}
                    className="block w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{t('settings:language_hint', 'Select your preferred language. The entire interface will dynamically update and persist across sessions.')}</p>
              </div>

              <div className="pt-3 flex justify-end">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 transition shadow-sm"
                >
                  <Lock className="h-4 w-4" />
                  <span>{passwordLoading ? 'Updating Password...' : 'Change Password'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right Column: Organization & Membership Info */}
        <div className="space-y-6">
          {/* Tenant Membership Card */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200">
            <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider mb-4 flex items-center space-x-2">
              <Building className="h-4 w-4 text-teal-600" />
              <span>Company Membership</span>
            </h3>

            <div className="space-y-3.5 text-xs">
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Company Name</span>
                <span className="font-bold text-slate-800">{company?.name || 'Global CargoFlow'}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Assigned Role</span>
                <span className="font-bold text-slate-800 uppercase">{role?.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Account Status</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active Member
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Member Since</span>
                <span className="font-semibold text-slate-700 flex items-center space-x-1">
                  <Calendar className="h-3 w-3 text-slate-400" />
                  <span>
                    {user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'Active Member'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Subscription Context Card */}
          {subscription && (
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-6 shadow-md border border-slate-700">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs uppercase font-bold tracking-widest text-teal-400">Subscription Tier</span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-400/20 text-teal-300 border border-teal-400/30 uppercase">
                  {subscription.status || 'Active'}
                </span>
              </div>
              <h4 className="text-xl font-extrabold">{subscription.plan_name || 'Fleet Plan'}</h4>
              <p className="text-xs text-slate-400 mt-1">Tier: {subscription.tier?.toUpperCase()}</p>

              <div className="mt-4 pt-4 border-t border-slate-700/60 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">Vehicle Limit</span>
                  <span className="font-bold text-teal-300 text-sm">{subscription.max_vehicles} trucks</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Driver Limit</span>
                  <span className="font-bold text-teal-300 text-sm">{subscription.max_drivers} drivers</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
