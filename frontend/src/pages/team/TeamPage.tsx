import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { teamApi } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import type { TeamMember, TeamInvitation } from '../../types';
import {
  Users, UserPlus, Building2, Mail, CheckCircle2,
  XCircle, Clock, Copy, Trash2, Save, Phone, MapPin
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { TableSkeleton, CardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Pagination } from '../../components/common/Pagination';
import { SubscriptionLimitModal, type SubscriptionLimitData } from '../../components/common/SubscriptionLimitModal';
import { useTranslation } from 'react-i18next';

const ROLE_OPTIONS = [
  { value: 'dispatcher', label: 'Manager / Dispatcher', desc: 'Schedules trips, manages fleet dispatch and monitoring' },
  { value: 'driver', label: 'Commercial Driver', desc: 'Executes assigned trips, logs odometers, reports POD' },
  { value: 'accountant', label: 'Accountant / Finance', desc: 'Reviews and approves trip expenses, views financial ledgers' },
  { value: 'maintenance', label: 'Maintenance Specialist', desc: 'Manages workshop repair orders, downtime, service schedules' },
  { value: 'viewer', label: 'Auditor / Viewer', desc: 'Read-only access for compliance audits and inspection reports' },
  { value: 'company_admin', label: 'Company Administrator', desc: 'Full administrative access to company settings and users' },
];

export const TeamPage: React.FC = () => {
  const { t } = useTranslation(['team', 'common']);
  const queryClient = useQueryClient();
  const { refreshMe } = useAuth();
  const { success, error, info } = useToast();

  const [activeTab, setActiveTab] = useState<'members' | 'invitations' | 'profile'>('members');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('dispatcher');
  const [memberPage, setMemberPage] = useState(1);
  const [invitePage, setInvitePage] = useState(1);
  const pageSize = 10;

  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitModalData, setLimitModalData] = useState<SubscriptionLimitData | null>(null);

  // Company Profile form & logo state
  const [companyForm, setCompanyForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    tax_id: '',
  });
  const [companyLogoUrl, setCompanyLogoUrl] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Queries
  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ['teamMembers'],
    queryFn: teamApi.getMembers,
  });

  const { data: invitations = [], isLoading: invitesLoading } = useQuery({
    queryKey: ['teamInvitations'],
    queryFn: teamApi.getInvitations,
  });

  const { isLoading: companyLoading } = useQuery({
    queryKey: ['companyProfile'],
    queryFn: async () => {
      const data = await teamApi.getCompanyProfile();
      if (!profileLoaded && data) {
        setCompanyForm({
          name: data.name || '',
          phone: data.phone || '',
          email: data.email || '',
          address: data.address || '',
          city: data.city || '',
          tax_id: data.tax_id || '',
        });
        if (data.logo) {
          setCompanyLogoUrl(data.logo);
        }
        setProfileLoaded(true);
      }
      return data;
    },
  });

  // Mutations
  const inviteMutation = useMutation({
    mutationFn: () => teamApi.inviteMember({ email: inviteEmail, role: inviteRole }),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['teamInvitations'] });
      setInviteModalOpen(false);
      setInviteEmail('');
      success('Invitation Sent', data.message || `Invitation created for ${inviteEmail}`);
    },
    onError: (err: any) => {
      if (err.response?.data?.code === 'SUBSCRIPTION_LIMIT_REACHED') {
        setInviteModalOpen(false);
        setLimitModalData(err.response.data.data);
        setLimitModalOpen(true);
        return;
      }
      error('Invitation Failed', err.response?.data?.errors?.email?.[0] || err.response?.data?.message || err.response?.data?.detail || 'Could not send invitation.');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (membershipId: string) => teamApi.toggleMemberStatus(membershipId),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['teamMembers'] });
      info('Status Updated', data.message);
    },
    onError: (err: any) => {
      error('Action Denied', err.response?.data?.detail || 'Failed to update member status.');
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ membershipId, role }: { membershipId: string; role: string }) =>
      teamApi.updateMemberRole(membershipId, role),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['teamMembers'] });
      success('Role Assigned', data.message || 'Team member role updated successfully.');
    },
    onError: (err: any) => {
      error('Role Update Failed', err.response?.data?.detail || 'Failed to update member role.');
    },
  });

  const cancelInviteMutation = useMutation({
    mutationFn: (id: string) => teamApi.cancelInvitation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teamInvitations'] });
      info('Cancelled', 'Invitation has been revoked.');
    },
    onError: (err: any) => {
      error('Error', err.response?.data?.detail || 'Failed to cancel invitation.');
    },
  });

  const updateCompanyMutation = useMutation({
    mutationFn: (data: any) => teamApi.updateCompanyProfile(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companyProfile'] });
      success('Profile Saved', 'Company settings updated successfully.');
    },
    onError: (err: any) => {
      error('Update Failed', err.response?.data?.detail || 'Failed to save company settings.');
    },
  });

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);

    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Logo image size must not exceed 5MB.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLogoError('Only JPG, PNG, and WebP image formats are supported.');
      return;
    }

    setLogoUploading(true);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const res = await teamApi.updateCompanyProfile(formData);
      setCompanyLogoUrl(res.logo || URL.createObjectURL(file));
      queryClient.invalidateQueries({ queryKey: ['companyProfile'] });
      await refreshMe();
      success('Logo Updated', 'Company logo uploaded and saved successfully.');
    } catch (err: any) {
      setLogoError(err.response?.data?.logo?.[0] || 'Failed to upload company logo.');
      error('Upload Failed', err.response?.data?.logo?.[0] || 'Failed to upload company logo.');
    } finally {
      setLogoUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setLogoUploading(true);
    try {
      await teamApi.updateCompanyProfile({ remove_logo: true });
      setCompanyLogoUrl(null);
      queryClient.invalidateQueries({ queryKey: ['companyProfile'] });
      await refreshMe();
      success('Logo Removed', 'Company logo removed successfully.');
    } catch (err: any) {
      error('Removal Failed', 'Failed to remove company logo.');
    } finally {
      setLogoUploading(false);
    }
  };

  const copyInviteLink = (token: string) => {
    const origin = window.location.origin;
    const url = `${origin}/accept-invite?token=${token}`;
    navigator.clipboard.writeText(url);
    success('Copied to Clipboard', 'Single-use invitation link ready to send to your team member.');
  };

  const memberList = Array.isArray(members) ? members : [];
  const inviteList = Array.isArray(invitations) ? invitations : [];

  const memberTotalPages = Math.ceil(memberList.length / pageSize) || 1;
  const paginatedMembers = memberList.slice((memberPage - 1) * pageSize, memberPage * pageSize);

  const inviteTotalPages = Math.ceil(inviteList.length / pageSize) || 1;
  const paginatedInvites = inviteList.slice((invitePage - 1) * pageSize, invitePage * pageSize);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-1">
            <span>{t('team:team_title')}</span>
            <span>/</span>
            <span className="text-slate-700">{t('team:team_title')}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('team:team_title')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('team:team_subtitle')}
          </p>
        </div>

        <button
          onClick={() => setInviteModalOpen(true)}
          className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm transition self-start sm:self-auto cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          <span>{t('team:invite_member')}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-slate-200 text-xs font-bold">
        <button
          onClick={() => setActiveTab('members')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 ${
            activeTab === 'members'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>{t('team:active_members')} ({memberList.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('invitations')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 ${
            activeTab === 'invitations'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Mail className="h-4 w-4" />
          <span>{t('team:pending_invitations')} ({inviteList.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 ${
            activeTab === 'profile'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Company Settings</span>
        </button>
      </div>

      {/* Tab 1: Team Members */}
      {activeTab === 'members' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Registered Team Members</h2>
              <p className="text-xs text-slate-500">Authorized operators and roles within your company tenant</p>
            </div>
            <span className="text-xs text-slate-400 font-medium">{memberList.length} members</span>
          </div>

          {membersLoading ? (
            <TableSkeleton rows={4} columns={5} />
          ) : memberList.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Users}
                title="No team members added yet"
                description="Invite dispatchers, drivers, or accountants to collaborate on your transport hub."
                actionText="Invite Member"
                onAction={() => setInviteModalOpen(true)}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">User</th>
                    <th className="px-6 py-4">Role</th>
                    <th className="px-6 py-4">Phone</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {paginatedMembers.map((m: TeamMember) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {m.avatar ? (
                            <img
                              src={m.avatar}
                              alt={m.full_name || m.email}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                              {(m.first_name?.[0] || m.email[0]).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-slate-900">{m.full_name || m.email}</div>
                            <div className="text-slate-400 text-[11px]">{m.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <select
                          value={m.role}
                          onChange={(e) => updateRoleMutation.mutate({ membershipId: m.id, role: e.target.value })}
                          disabled={!m.is_active || updateRoleMutation.isPending}
                          className="px-2.5 py-1 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 cursor-pointer focus:ring-2 focus:ring-teal-500 transition"
                          title="Assign or change member role"
                        >
                          {ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-600">{m.phone || '—'}</td>
                      <td className="px-6 py-4">
                        {m.is_active ? (
                          <span className="inline-flex items-center space-x-1 text-emerald-700 font-bold text-[11px]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1 text-slate-400 font-bold text-[11px]">
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Deactivated</span>
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => toggleStatusMutation.mutate(m.id)}
                          disabled={toggleStatusMutation.isPending}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition border cursor-pointer ${
                            m.is_active
                              ? 'bg-white hover:bg-rose-50 text-rose-600 border-rose-200'
                              : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {m.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            currentPage={memberPage}
            totalPages={memberTotalPages}
            totalCount={memberList.length}
            pageSize={pageSize}
            onPageChange={setMemberPage}
            isLoading={membersLoading}
          />
        </div>
      )}

      {/* Tab 2: Invitations */}
      {activeTab === 'invitations' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Pending Secure Invitations</h2>
              <p className="text-xs text-slate-500">Invitations are single-use and expire automatically after 7 days</p>
            </div>
            <button
              onClick={() => setInviteModalOpen(true)}
              className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline cursor-pointer"
            >
              + New Invite
            </button>
          </div>

          {invitesLoading ? (
            <TableSkeleton rows={3} columns={5} />
          ) : invitations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No pending invitations. All invited members have either joined or expired.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Recipient</th>
                    <th className="px-6 py-4">Assigned Role</th>
                    <th className="px-6 py-4">Expires On</th>
                    <th className="px-6 py-4">Invite Link</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {paginatedInvites.map((inv: TeamInvitation) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-6 py-4 font-bold text-slate-900 flex items-center space-x-1.5">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        <span>{inv.email}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                          {inv.role_display}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-500 flex items-center space-x-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span>{new Date(inv.expires_at).toLocaleDateString()}</span>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          onClick={() => copyInviteLink(inv.token)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy Link</span>
                        </button>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => cancelInviteMutation.mutate(inv.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                          title="Revoke invitation"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            currentPage={invitePage}
            totalPages={inviteTotalPages}
            totalCount={inviteList.length}
            pageSize={pageSize}
            onPageChange={setInvitePage}
            isLoading={invitesLoading}
          />
        </div>
      )}

      {/* Tab 3: Company Settings */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 max-w-3xl">
          <div className="border-b border-slate-100 pb-4 mb-6">
            <h2 className="text-base font-bold text-slate-900">Transport Hub Company Profile</h2>
            <p className="text-xs text-slate-500">
              Statutory company registration information used on trip manifests and invoice receipts.
            </p>
          </div>

          {/* Company Brand Logo Section */}
          <div className="mb-6 p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-xs shrink-0">
                {companyLogoUrl ? (
                  <img src={companyLogoUrl} alt="Company Logo" className="w-full h-full object-contain p-1.5" />
                ) : (
                  <Building2 className="w-8 h-8 text-slate-300" />
                )}
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Company Brand Logo</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Displayed on manifests, public customer portals, and app navigation. Max 5MB (PNG, JPG, WebP).
                </p>
                {logoError && <p className="text-xs text-rose-600 font-medium mt-1">{logoError}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleLogoUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={logoUploading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {logoUploading ? 'Uploading...' : companyLogoUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {companyLogoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  disabled={logoUploading}
                  className="px-3 py-2 border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-600 rounded-xl font-bold text-xs transition cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {companyLoading ? (
            <CardSkeleton />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateCompanyMutation.mutate(companyForm);
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Company Registered Name *</label>
                  <input
                    type="text"
                    required
                    value={companyForm.name}
                    onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">GST / Tax Identification Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 27AAAAA0000A1Z5"
                    value={companyForm.tax_id}
                    onChange={(e) => setCompanyForm({ ...companyForm, tax_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs uppercase"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Corporate Phone Contact</label>
                  <div className="relative">
                    <Phone className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={companyForm.phone}
                      onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Official Contact Email</label>
                  <div className="relative">
                    <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      value={companyForm.email}
                      onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Operational City / Hub</label>
                  <div className="relative">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={companyForm.city}
                      onChange={(e) => setCompanyForm({ ...companyForm, city: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">HQ / Depot Full Address</label>
                <textarea
                  rows={3}
                  value={companyForm.address}
                  onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs"
                  placeholder="Street, Industrial Area, State, Pin Code"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={updateCompanyMutation.isPending}
                  className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition shadow-xs cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{updateCompanyMutation.isPending ? 'Saving...' : 'Save Company Profile'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Modal: Invite Member */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-teal-50 text-teal-700 rounded-xl">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Invite Team Member</h3>
                  <p className="text-xs text-slate-400">Generate a 7-day secure access invitation</p>
                </div>
              </div>
              <button
                onClick={() => setInviteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                inviteMutation.mutate();
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="colleague@yourcompany.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Permitted Role *</label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {ROLE_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={`p-3 rounded-2xl border cursor-pointer block transition ${
                        inviteRole === opt.value
                          ? 'bg-teal-50/60 border-teal-500 shadow-xs'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{opt.label}</span>
                        <input
                          type="radio"
                          name="inviteRole"
                          value={opt.value}
                          checked={inviteRole === opt.value}
                          onChange={(e) => setInviteRole(e.target.value)}
                          className="text-teal-600 focus:ring-teal-500"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteMutation.isPending || !inviteEmail}
                  className="px-5 py-2 rounded-xl font-bold bg-teal-600 hover:bg-teal-700 text-white transition shadow-sm disabled:opacity-50"
                >
                  {inviteMutation.isPending ? 'Sending...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subscription Limit Upgrade Modal */}
      <SubscriptionLimitModal
        isOpen={limitModalOpen}
        onClose={() => setLimitModalOpen(false)}
        limitData={limitModalData}
      />
    </div>
  );
};
