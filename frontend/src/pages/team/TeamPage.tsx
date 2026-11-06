import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { teamApi } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import type { TeamMember, TeamInvitation } from '../../types';
import {
  Users, UserPlus, Building2, Mail, CheckCircle2,
  XCircle, Clock, Copy, Trash2, Save, Phone, MapPin, X,
  Search, Filter, AlertTriangle, RefreshCw, Shield
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { TableSkeleton, CardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { SubscriptionLimitModal, type SubscriptionLimitData } from '../../components/common/SubscriptionLimitModal';
import { UserAvatar } from '../../components/common/UserAvatar';
import { CompanyLogo } from '../../components/common/CompanyLogo';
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
  const { user, role, refreshMe } = useAuth();
  const { success, error, info } = useToast();

  const [activeTab, setActiveTab] = useState<'members' | 'invitations' | 'profile'>('members');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('dispatcher');
  const [memberPage, setMemberPage] = useState(1);
  const [invitePage, setInvitePage] = useState(1);
  const pageSize = 10;

  // Search and Role Filter
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState('all');

  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitModalData, setLimitModalData] = useState<SubscriptionLimitData | null>(null);

  // Permitted roles for inviting (Managers cannot invite Company Admin or Superadmin)
  const canInvite = role === 'company_admin' || role === 'dispatcher' || role === 'superadmin';
  const permittedInviteRoles = role === 'dispatcher'
    ? ROLE_OPTIONS.filter((r) => r.value !== 'company_admin')
    : ROLE_OPTIONS;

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
  const {
    data: members = [],
    isLoading: membersLoading,
    isError: membersError,
    error: membersErrorData,
    refetch: refetchMembers,
  } = useQuery({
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
      const respData = err.response?.data;
      const limitCode = respData?.code || respData?.errors?.code;
      const limitData = respData?.data || respData?.errors?.data;
      if (limitCode === 'SUBSCRIPTION_LIMIT_REACHED') {
        setInviteModalOpen(false);
        setLimitModalData(limitData);
        setLimitModalOpen(true);
        return;
      }
      error('Invitation Failed', respData?.errors?.email?.[0] || respData?.message || respData?.detail || 'Could not send invitation.');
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

  const filteredMembers = memberList.filter((m: TeamMember) => {
    const q = memberSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.full_name?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q) ||
      (m.phone && m.phone.toLowerCase().includes(q));
    const matchesRole = memberRoleFilter === 'all' || m.role === memberRoleFilter;
    return matchesSearch && matchesRole;
  });

  const memberTotalPages = Math.ceil(filteredMembers.length / pageSize) || 1;
  const paginatedMembers = filteredMembers.slice((memberPage - 1) * pageSize, memberPage * pageSize);

  const inviteTotalPages = Math.ceil(inviteList.length / pageSize) || 1;
  const paginatedInvites = inviteList.slice((invitePage - 1) * pageSize, invitePage * pageSize);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageHeader
        tag="ACCESS GOVERNANCE & ORGANIZATION"
        title={t('team:team_title')}
        description={t('team:team_subtitle')}
        actions={
          canInvite ? (
            <Button
              variant="primary"
              onClick={() => setInviteModalOpen(true)}
              leftIcon={<UserPlus className="h-4 w-4" />}
            >
              {t('team:invite_member')}
            </Button>
          ) : undefined
        }
      />

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-border-theme text-xs font-bold">
        <button
          onClick={() => setActiveTab('members')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'members'
              ? 'border-accent text-accent'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>{t('team:active_members')} ({memberList.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('invitations')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'invitations'
              ? 'border-accent text-accent'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          <Mail className="h-4 w-4" />
          <span>{t('team:pending_invitations')} ({inviteList.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'profile'
              ? 'border-accent text-accent'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Company Settings</span>
        </button>
      </div>

      {/* Tab 1: Team Members */}
      {activeTab === 'members' && (
        <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
          <div className="p-6 border-b border-border-theme flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-primary-text">Registered Team Members</h2>
              <p className="text-xs text-secondary-text">Authorized operators and roles within your company tenant</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-secondary-text font-medium bg-subtle px-3 py-1 rounded-xl border border-border-theme">
                {filteredMembers.length} of {memberList.length} members
              </span>
            </div>
          </div>

          {/* Search & Filters Bar */}
          <div className="p-4 border-b border-border-theme bg-subtle/40 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-3 text-secondary-text" />
              <input
                type="text"
                placeholder="Search by name, email, or phone..."
                value={memberSearch}
                onChange={(e) => {
                  setMemberSearch(e.target.value);
                  setMemberPage(1);
                }}
                className="w-full pl-9 pr-3.5 py-2 bg-surface border border-border-theme text-primary-text rounded-xl text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-secondary-text font-semibold">
                <Filter className="w-3.5 h-3.5" />
                <span>Role:</span>
              </div>
              <select
                value={memberRoleFilter}
                onChange={(e) => {
                  setMemberRoleFilter(e.target.value);
                  setMemberPage(1);
                }}
                className="px-3 py-2 bg-surface border border-border-theme text-primary-text rounded-xl text-xs font-semibold focus:ring-2 focus:ring-accent focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Roles</option>
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {membersError ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-primary-text">Failed to load team members</h3>
              <p className="text-xs text-secondary-text max-w-sm mx-auto">
                {(membersErrorData as any)?.response?.data?.detail || 'An error occurred while fetching company members.'}
              </p>
              <div className="pt-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => refetchMembers()}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Retry
                </Button>
              </div>
            </div>
          ) : membersLoading ? (
            <TableSkeleton rows={4} columns={7} />
          ) : filteredMembers.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Users}
                title={memberSearch || memberRoleFilter !== 'all' ? "No matching team members found" : "No team members added yet"}
                description={memberSearch || memberRoleFilter !== 'all' ? "Try adjusting your search criteria or clearing filters." : "Invite dispatchers, drivers, or accountants to collaborate on your transport hub."}
                actionText={canInvite ? "Invite Member" : undefined}
                onAction={canInvite ? () => setInviteModalOpen(true) : undefined}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                  <tr>
                    <th className="px-6 py-4">User</th>
                    <th className="px-6 py-4">Role</th>
                    <th className="px-6 py-4">Phone</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Joined Date</th>
                    <th className="px-6 py-4">Last Login</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-theme text-primary-text">
                  {paginatedMembers.map((m: TeamMember) => {
                    const isTargetAdmin = m.role === 'company_admin' || m.role === 'superadmin';
                    const isSelf = m.user_id === user?.id;
                    const canModifyTarget = (role === 'company_admin' || role === 'superadmin') || (!isTargetAdmin && role === 'dispatcher');

                    return (
                      <tr key={m.id} className="hover:bg-subtle/50 transition">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              avatar={m.avatar}
                              name={m.full_name || m.first_name}
                              email={m.email}
                              size="sm"
                              className="border border-border-theme"
                            />
                            <div>
                              <div className="font-bold text-primary-text flex items-center gap-1.5">
                                <span>{m.full_name || m.email}</span>
                                {isSelf && (
                                  <span className="text-[10px] bg-accent/10 text-accent px-1.5 py-0.5 rounded-full font-bold">You</span>
                                )}
                              </div>
                              <div className="text-secondary-text text-[11px]">{m.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {isTargetAdmin && role === 'dispatcher' ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-subtle text-secondary-text border border-border-theme">
                              <Shield className="w-3 h-3 text-accent" />
                              <span>{m.role_display}</span>
                            </span>
                          ) : (
                            <select
                              value={m.role}
                              onChange={(e) => updateRoleMutation.mutate({ membershipId: m.id, role: e.target.value })}
                              disabled={!m.is_active || updateRoleMutation.isPending || isSelf || !canModifyTarget}
                              className="px-2.5 py-1 rounded-xl text-xs font-bold bg-accent/10 text-accent border border-accent/20 cursor-pointer focus:ring-2 focus:ring-accent transition focus:outline-hidden disabled:opacity-60 disabled:cursor-not-allowed"
                              title={isSelf ? "You cannot modify your own administrative role" : "Assign or change member role"}
                            >
                              {ROLE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="px-6 py-4 font-mono text-secondary-text">{m.phone || '—'}</td>
                        <td className="px-6 py-4">
                          {m.is_active ? (
                            <span className="inline-flex items-center space-x-1 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 text-secondary-text font-bold text-[11px]">
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Deactivated</span>
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-secondary-text font-mono text-[11px]">
                          {m.joined_at ? new Date(m.joined_at).toLocaleDateString() : '—'}
                        </td>
                        <td className="px-6 py-4 text-secondary-text font-mono text-[11px]">
                          {m.last_login ? (
                            new Date(m.last_login).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
                          ) : (
                            <span className="text-secondary-text/60 italic">Never</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => toggleStatusMutation.mutate(m.id)}
                            disabled={toggleStatusMutation.isPending || isSelf || !canModifyTarget}
                            title={
                              isSelf
                                ? "You cannot deactivate your own account"
                                : !canModifyTarget
                                ? "Managers cannot modify status of Administrators"
                                : m.is_active
                                ? "Deactivate member"
                                : "Activate member"
                            }
                            className={`px-3 py-1 rounded-xl text-xs font-bold transition border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              m.is_active
                                ? 'bg-surface hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-border-theme hover:border-rose-500/30'
                                : 'bg-surface hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-border-theme hover:border-emerald-500/30'
                            }`}
                          >
                            {m.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-border-theme p-4">
            <Pagination
              currentPage={memberPage}
              totalPages={memberTotalPages}
              totalCount={filteredMembers.length}
              pageSize={pageSize}
              onPageChange={setMemberPage}
              isLoading={membersLoading}
            />
          </div>
        </div>
      )}

      {/* Tab 2: Invitations */}
      {activeTab === 'invitations' && (
        <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
          <div className="p-6 border-b border-border-theme flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-primary-text">Pending Secure Invitations</h2>
              <p className="text-xs text-secondary-text">Invitations are single-use and expire automatically after 7 days</p>
            </div>
            <button
              onClick={() => setInviteModalOpen(true)}
              className="text-xs font-bold text-accent hover:underline cursor-pointer"
            >
              + New Invite
            </button>
          </div>

          {invitesLoading ? (
            <TableSkeleton rows={3} columns={5} />
          ) : invitations.length === 0 ? (
            <div className="p-8 text-center text-xs text-secondary-text">
              No pending invitations. All invited members have either joined or expired.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                  <tr>
                    <th className="px-6 py-4">Recipient</th>
                    <th className="px-6 py-4">Assigned Role</th>
                    <th className="px-6 py-4">Expires On</th>
                    <th className="px-6 py-4">Invite Link</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-theme text-primary-text">
                  {paginatedInvites.map((inv: TeamInvitation) => (
                    <tr key={inv.id} className="hover:bg-subtle/50 transition">
                      <td className="px-6 py-4 font-bold text-primary-text flex items-center space-x-1.5">
                        <Mail className="h-3.5 w-3.5 text-secondary-text" />
                        <span>{inv.email}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/10 text-accent border border-accent/20">
                          {inv.role_display}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-secondary-text flex items-center space-x-1">
                        <Clock className="h-3.5 w-3.5 text-secondary-text" />
                        <span>{new Date(inv.expires_at).toLocaleDateString()}</span>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          onClick={() => copyInviteLink(inv.token)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-subtle hover:bg-border-theme text-primary-text transition cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy Link</span>
                        </button>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => cancelInviteMutation.mutate(inv.id)}
                          className="p-1 text-secondary-text hover:text-rose-500 transition cursor-pointer"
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
          <div className="border-t border-border-theme p-4">
            <Pagination
              currentPage={invitePage}
              totalPages={inviteTotalPages}
              totalCount={inviteList.length}
              pageSize={pageSize}
              onPageChange={setInvitePage}
              isLoading={invitesLoading}
            />
          </div>
        </div>
      )}

      {/* Tab 3: Company Settings */}
      {activeTab === 'profile' && (
        <div className="bg-surface rounded-3xl border border-border-theme shadow-xs p-6 max-w-3xl">
          <div className="border-b border-border-theme pb-4 mb-6">
            <h2 className="text-base font-bold text-primary-text">Transport Hub Company Profile</h2>
            <p className="text-xs text-secondary-text">
              Statutory company registration information used on trip manifests and invoice receipts.
            </p>
          </div>

          {/* Company Brand Logo Section */}
          <div className="mb-6 p-5 rounded-2xl bg-subtle border border-border-theme flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-2xl bg-surface border border-border-theme flex items-center justify-center overflow-hidden shadow-xs shrink-0">
                <CompanyLogo
                  logo={companyLogoUrl}
                  name={companyForm.name}
                  size="xl"
                  className="w-full h-full border-0 bg-transparent"
                  imgClassName="w-full h-full p-1.5"
                />
              </div>
              <div>
                <h3 className="font-bold text-primary-text text-sm">Company Brand Logo</h3>
                <p className="text-xs text-secondary-text mt-0.5">
                  Displayed on manifests, public customer portals, and app navigation. Max 5MB (PNG, JPG, WebP).
                </p>
                {logoError && <p className="text-xs text-rose-500 font-medium mt-1">{logoError}</p>}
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
                className="px-4 py-2 bg-accent hover:bg-accent/90 text-white rounded-xl font-bold text-xs transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {logoUploading ? 'Uploading...' : companyLogoUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {companyLogoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  disabled={logoUploading}
                  className="px-3 py-2 border border-border-theme hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 text-secondary-text rounded-xl font-bold text-xs transition cursor-pointer"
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
                  <label className="block font-bold text-secondary-text mb-1">Company Registered Name *</label>
                  <input
                    type="text"
                    required
                    value={companyForm.name}
                    onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-secondary-text mb-1">GST / Tax Identification Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 27AAAAA0000A1Z5"
                    value={companyForm.tax_id}
                    onChange={(e) => setCompanyForm({ ...companyForm, tax_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs uppercase focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-secondary-text mb-1">Corporate Phone Contact</label>
                  <div className="relative">
                    <Phone className="h-3.5 w-3.5 text-secondary-text absolute left-3 top-3" />
                    <input
                      type="text"
                      value={companyForm.phone}
                      onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-secondary-text mb-1">Official Contact Email</label>
                  <div className="relative">
                    <Mail className="h-3.5 w-3.5 text-secondary-text absolute left-3 top-3" />
                    <input
                      type="email"
                      value={companyForm.email}
                      onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-secondary-text mb-1">Operational City / Hub</label>
                  <div className="relative">
                    <MapPin className="h-3.5 w-3.5 text-secondary-text absolute left-3 top-3" />
                    <input
                      type="text"
                      value={companyForm.city}
                      onChange={(e) => setCompanyForm({ ...companyForm, city: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">HQ / Depot Full Address</label>
                <textarea
                  rows={3}
                  value={companyForm.address}
                  onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  placeholder="Street, Industrial Area, State, Pin Code"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={updateCompanyMutation.isPending}
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                >
                  Save Company Profile
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Modal: Invite Member */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-theme space-y-5">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-accent/10 text-accent rounded-xl">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-primary-text">Invite Team Member</h3>
                  <p className="text-xs text-secondary-text">Generate a 7-day secure access invitation</p>
                </div>
              </div>
              <button
                onClick={() => setInviteModalOpen(false)}
                className="text-secondary-text hover:text-primary-text p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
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
                <label className="block font-bold text-secondary-text mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="colleague@yourcompany.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">Permitted Role *</label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {permittedInviteRoles.map((opt) => (
                    <label
                      key={opt.value}
                      className={`p-3 rounded-2xl border cursor-pointer block transition ${
                        inviteRole === opt.value
                          ? 'bg-accent/10 border-accent shadow-xs'
                          : 'bg-subtle border-border-theme hover:bg-border-theme/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-primary-text">{opt.label}</span>
                        <input
                          type="radio"
                          name="inviteRole"
                          value={opt.value}
                          checked={inviteRole === opt.value}
                          onChange={(e) => setInviteRole(e.target.value)}
                          className="text-accent focus:ring-accent"
                        />
                      </div>
                      <p className="text-[11px] text-secondary-text mt-0.5">{opt.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-border-theme">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setInviteModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={inviteMutation.isPending}
                  disabled={!inviteEmail}
                >
                  Send Invitation
                </Button>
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
