import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { documentsApi, fleetApi, complianceApi } from '../../api/services';
import {
  Truck, Users, Building, Search, Plus, X, UploadCloud, Pencil, Download,
  ShieldCheck, CheckCircle2, RotateCw, FileText, Check, XCircle, ArrowUpRight, Eye
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { Pagination } from '../../components/common/Pagination';
import { StatusBadge } from '../../components/common/Badge';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { DocumentViewerModal } from '../../components/documents/DocumentViewerModal';
import type {
  Vehicle, Driver, ExpiringDocument,
  ComplianceOverviewResponse
} from '../../types';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n';

export const DocumentsPage: React.FC = () => {
  const { t } = useTranslation(['documents', 'common']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  // Primary Tab State
  const [activeTab, setActiveTab] = useState<'overview' | 'vault'>('overview');

  // Overview Tab Sub-state
  const [overviewSearch, setOverviewSearch] = useState('');
  const [entitySubTab, setEntitySubTab] = useState<'vehicles' | 'drivers'>('vehicles');
  const [statusFilter, setStatusFilter] = useState<string>('');

  // Vault Tab State
  const [daysWindow, setDaysWindow] = useState(30);
  const [search, setSearch] = useState('');
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // Edit / Renew State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ExpiringDocument | null>(null);
  const [editDocNumber, setEditDocNumber] = useState('');
  const [editDocType, setEditDocType] = useState('');
  const [editIssueDate, setEditIssueDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);

  // Viewer Modal State
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedViewDoc, setSelectedViewDoc] = useState<{
    category: 'vehicle' | 'driver' | 'company';
    docId: string | null;
    title: string;
  }>({ category: 'vehicle', docId: null, title: '' });

  // Pagination State for Vault Table
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Form State for Document Upload
  const [targetType, setTargetType] = useState<'vehicle' | 'driver' | 'company'>('vehicle');
  const [selectedEntityId, setSelectedEntityId] = useState('');
  const [docType, setDocType] = useState('registration_rc');
  const [docTitle, setDocTitle] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);

  // Queries
  const { data: overview, isLoading: overviewLoading } = useQuery<ComplianceOverviewResponse>({
    queryKey: ['complianceOverview', overviewSearch],
    queryFn: () => complianceApi.getOverview({ search: overviewSearch }),
  });

  const { data: expiring = [], isLoading } = useQuery({
    queryKey: ['expiringDocuments', daysWindow],
    queryFn: () => documentsApi.getExpiringDocuments(daysWindow),
  });

  const { data: vehicles = [] } = useQuery<Vehicle[]>({
    queryKey: ['vehicles'],
    queryFn: fleetApi.getVehicles,
    enabled: uploadModalOpen && targetType === 'vehicle',
  });

  const { data: drivers = [] } = useQuery<Driver[]>({
    queryKey: ['drivers'],
    queryFn: () => fleetApi.getDrivers(),
    enabled: uploadModalOpen && targetType === 'driver',
  });

  // Run Compliance Check Mutation
  const runAuditMutation = useMutation({
    mutationFn: complianceApi.runChecks,
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['complianceOverview'] });
      queryClient.invalidateQueries({ queryKey: ['expiringDocuments'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      const scanned = res?.scanned || {};
      success(
        'Compliance Audit Completed',
        `Scanned ${scanned.drivers_scanned || 0} drivers & ${scanned.vehicle_docs_scanned || 0} vehicle documents. Created ${scanned.alerts_created || 0} alerts (${scanned.alerts_skipped_duplicates || 0} duplicate alerts suppressed).`
      );
    },
    onError: (err: any) => {
      error('Audit Failed', err.response?.data?.detail || 'Failed to trigger compliance checks.');
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('document_number', docNumber);
      if (issueDate) formData.append('issue_date', issueDate);
      if (expiryDate) formData.append('expiry_date', expiryDate);
      if (file) formData.append('document_file', file);

      if (targetType === 'vehicle') {
        formData.append('vehicle', selectedEntityId);
        formData.append('doc_type', docType);
        return documentsApi.uploadVehicleDocument(formData);
      } else if (targetType === 'driver') {
        formData.append('driver', selectedEntityId);
        formData.append('doc_type', docType);
        return documentsApi.uploadDriverDocument(formData);
      } else {
        formData.append('title', docTitle || docNumber || 'Corporate Document');
        formData.append('doc_type', docType);
        return documentsApi.uploadCompanyDocument(formData);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expiringDocuments'] });
      queryClient.invalidateQueries({ queryKey: ['complianceOverview'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setUploadModalOpen(false);
      resetForm();
      success('Document Uploaded', 'Document successfully archived and tracked for compliance renewals.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.document_file?.[0] || err.response?.data?.detail || err.message || 'Failed to upload document.';
      error('Upload Error', msg);
    },
  });

  const renewMutation = useMutation({
    mutationFn: async () => {
      if (!editingDoc) return;
      const formData = new FormData();
      formData.append('document_number', editDocNumber);
      formData.append('doc_type', editDocType);
      if (editExpiryDate) formData.append('expiry_date', editExpiryDate);
      if (editIssueDate && editingDoc.category !== 'driver') formData.append('issue_date', editIssueDate);
      if (editNotes && editingDoc.category !== 'driver') formData.append('notes', editNotes);
      if (editFile) formData.append('document_file', editFile);

      if (editingDoc.category === 'vehicle') {
        return documentsApi.updateVehicleDocument(editingDoc.id, formData);
      } else if (editingDoc.category === 'driver') {
        return documentsApi.updateDriverDocument(editingDoc.id, formData);
      } else {
        return documentsApi.updateCompanyDocument(editingDoc.id, formData);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expiringDocuments'] });
      queryClient.invalidateQueries({ queryKey: ['complianceOverview'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setEditModalOpen(false);
      setEditingDoc(null);
      success('Certificate Renewed', 'Document updated with new validity period.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.message || 'Failed to renew document.';
      error('Renewal Error', msg);
    },
  });

  const handleOpenEdit = (doc: ExpiringDocument) => {
    setEditingDoc(doc);
    setEditDocNumber(doc.document_number);
    setEditDocType(doc.doc_type);
    setEditExpiryDate(doc.expiry_date || '');
    setEditIssueDate('');
    setEditNotes('');
    setEditFile(null);
    setEditModalOpen(true);
  };

  const handleEditFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (selected.size > 2 * 1024 * 1024) {
        error('File Too Large', `Selected file is ${(selected.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed upload size is 2 MB.`);
        e.target.value = '';
        return;
      }
      setEditFile(selected);
    }
  };

  const resetForm = () => {
    setSelectedEntityId('');
    setDocType(targetType === 'vehicle' ? 'registration_rc' : targetType === 'driver' ? 'license' : 'incorporation');
    setDocTitle('');
    setDocNumber('');
    setIssueDate('');
    setExpiryDate('');
    setFile(null);
  };

  const handleTargetTypeChange = (newType: 'vehicle' | 'driver' | 'company') => {
    setTargetType(newType);
    setSelectedEntityId('');
    if (newType === 'vehicle') setDocType('registration_rc');
    else if (newType === 'driver') setDocType('license');
    else setDocType('incorporation');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (selected.size > 2 * 1024 * 1024) {
        error('File Too Large', `Selected file is ${(selected.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed upload size is 2 MB.`);
        e.target.value = '';
        return;
      }
      setFile(selected);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (targetType !== 'company' && !selectedEntityId) {
      error('Selection Required', `Please choose a ${targetType} to associate with this document.`);
      return;
    }
    uploadMutation.mutate();
  };

  // Vault filtering
  const filtered = expiring.filter((doc) => {
    const q = search.toLowerCase();
    return (
      doc.target.toLowerCase().includes(q) ||
      doc.doc_type.toLowerCase().includes(q) ||
      doc.document_number.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginatedDocs = filtered.slice((page - 1) * pageSize, page * pageSize);
  const expiredCount = expiring.filter((d) => d.status === 'expired').length;
  const warningCount = expiring.filter((d) => d.status === 'expiring_soon').length;

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      error('No Records', 'No statutory document records to export.');
      return;
    }
    const headers = ['Category', 'Target Entity', 'Document Type', 'Document Number', 'Expiry Date', 'Days Remaining', 'Compliance Status'];
    const rows = filtered.map(d => [
      d.category,
      `"${(d.target || '').replace(/"/g, '""')}"`,
      `"${(d.doc_type || '').replace(/"/g, '""')}"`,
      `"${(d.document_number || '').replace(/"/g, '""')}"`,
      d.expiry_date || '',
      d.days_remaining !== null ? String(d.days_remaining) : '',
      d.status.toUpperCase()
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `CargoFlow_Compliance_Documents_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('CSV Export Ready', `Exported ${filtered.length} compliance documents.`);
  };

  // Overview calculations
  const metrics = overview?.metrics || {
    total_drivers: 0,
    verified_drivers: 0,
    pending_verifications: 0,
    expired_licences: 0,
    expiring_licences: 0,
    total_vehicles: 0,
    compliant_vehicles: 0,
    vehicles_with_expired_docs: 0,
    vehicles_pending_review: 0,
    documents_expiring_30_days: 0,
    total_expired_documents: 0,
    overall_compliance_percentage: 100,
  };

  const filteredVehicles = (overview?.vehicles || []).filter((v) => {
    if (statusFilter && v.status !== statusFilter) return false;
    return true;
  });

  const filteredDrivers = (overview?.drivers || []).filter((d) => {
    if (statusFilter && d.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner / Header */}
      <PageHeader
        tag="STATUTORY COMPLIANCE & VAULT"
        title="Fleet Compliance & Statutory Vault"
        description="Automated document expiry monitoring, trip dispatch eligibility gatekeeper, and regulatory compliance audit."
        actions={
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => runAuditMutation.mutate()}
              disabled={runAuditMutation.isPending}
              leftIcon={<RotateCw className={`h-4 w-4 text-accent ${runAuditMutation.isPending ? 'animate-spin' : ''}`} />}
            >
              {runAuditMutation.isPending ? 'Auditing...' : 'Run Compliance Audit'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                resetForm();
                setUploadModalOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {t('documents:upload_document', 'Upload Document')}
            </Button>
          </div>
        }
      />

      {/* Primary Tab Navigation */}
      <div className="flex items-center space-x-2 border-b border-border-theme pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-accent text-white shadow-xs'
              : 'text-secondary-text hover:bg-subtle hover:text-primary-text'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Compliance Overview</span>
          <span className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] ${
            metrics.overall_compliance_percentage >= 90
              ? 'bg-emerald-500 text-white'
              : 'bg-amber-500 text-white'
          }`}>
            {metrics.overall_compliance_percentage}%
          </span>
        </button>

        <button
          onClick={() => setActiveTab('vault')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'vault'
              ? 'bg-accent text-white shadow-xs'
              : 'text-secondary-text hover:bg-subtle hover:text-primary-text'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Document Vault & Expiries</span>
          {warningCount + expiredCount > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/20">
              {warningCount + expiredCount}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: COMPLIANCE OVERVIEW DASHBOARD */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Compliance Health Hero Card */}
          <div className="bg-surface rounded-3xl p-6 border border-border-theme shadow-xs flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center space-x-5">
              <div className="relative flex items-center justify-center">
                <div className={`h-24 w-24 rounded-full flex items-center justify-center border-4 ${
                  metrics.overall_compliance_percentage >= 90
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : metrics.overall_compliance_percentage >= 70
                    ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                }`}>
                  <div className="text-center">
                    <span className="text-2xl font-black">{metrics.overall_compliance_percentage}%</span>
                    <span className="block text-[10px] uppercase font-bold tracking-wider opacity-75">Score</span>
                  </div>
                </div>
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-lg font-bold text-primary-text">Overall Fleet Statutory Compliance</h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    metrics.overall_compliance_percentage >= 90
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : metrics.overall_compliance_percentage >= 70
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  }`}>
                    {metrics.overall_compliance_percentage >= 90
                      ? 'COMPLIANT'
                      : metrics.overall_compliance_percentage >= 70
                      ? 'ACTION RECOMMENDED'
                      : 'NON-COMPLIANT'}
                  </span>
                </div>
                <p className="text-xs text-secondary-text mt-1 max-w-xl leading-relaxed">
                  Compliance evaluation incorporates verified driver licences, vehicle insurance, fitness certificates,
                  pollution tokens, and operational availability. Unverified or expired assets are blocked by the trip eligibility engine.
                </p>
                <div className="flex items-center space-x-4 mt-3 text-xs text-secondary-text font-medium">
                  <span className="flex items-center">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mr-1" />
                    <strong className="text-primary-text mr-1">{metrics.compliant_vehicles}</strong> of {metrics.total_vehicles} Vehicles Compliant
                  </span>
                  <span>•</span>
                  <span className="flex items-center">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mr-1" />
                    <strong className="text-primary-text mr-1">{metrics.verified_drivers}</strong> of {metrics.total_drivers} Drivers Verified
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col gap-2 w-full md:w-auto shrink-0">
              <button
                onClick={() => {
                  setEntitySubTab('drivers');
                  setStatusFilter('pending_review');
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-xs font-bold transition flex items-center justify-between space-x-3 cursor-pointer"
              >
                <span>Pending Driver Reviews</span>
                <span className="bg-amber-500/20 px-2 py-0.5 rounded-md font-mono">{metrics.pending_verifications}</span>
              </button>
              <button
                onClick={() => {
                  setEntitySubTab('vehicles');
                  setStatusFilter('non_compliant');
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/20 text-xs font-bold transition flex items-center justify-between space-x-3 cursor-pointer"
              >
                <span>Vehicles with Expired Docs</span>
                <span className="bg-rose-500/20 px-2 py-0.5 rounded-md font-mono">{metrics.vehicles_with_expired_docs}</span>
              </button>
            </div>
          </div>

          {/* KPI Metrics Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {/* Driver Licences */}
            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Total Commercial Drivers</span>
              <div className="text-2xl font-bold text-primary-text">{metrics.total_drivers}</div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">{metrics.verified_drivers} Verified & Active</div>
            </div>

            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Pending Licence Review</span>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{metrics.pending_verifications}</div>
              <div className="text-xs text-secondary-text">Awaiting admin review</div>
            </div>

            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Expired Licences</span>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">{metrics.expired_licences}</div>
              <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold">Ineligible for trips</div>
            </div>

            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Licences Due ≤ 30 Days</span>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{metrics.expiring_licences}</div>
              <div className="text-xs text-secondary-text">Upcoming renewals</div>
            </div>

            {/* Vehicle Fleet */}
            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Commercial Vehicles</span>
              <div className="text-2xl font-bold text-primary-text">{metrics.total_vehicles}</div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">{metrics.compliant_vehicles} 100% Compliant</div>
            </div>

            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Vehicles with Expired Docs</span>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">{metrics.vehicles_with_expired_docs}</div>
              <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold">Blocked from dispatch</div>
            </div>

            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Docs Expiring in 30 Days</span>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{metrics.documents_expiring_30_days}</div>
              <div className="text-xs text-secondary-text">Fleet-wide notifications sent</div>
            </div>

            <div className="p-4 bg-surface rounded-2xl border border-border-theme shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">Total Expired Documents</span>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">{metrics.total_expired_documents}</div>
              <div className="text-xs text-secondary-text">Overdue certificates</div>
            </div>
          </div>

          {/* Sub-tab & Filters Bar */}
          <div className="bg-surface p-4 rounded-2xl border border-border-theme shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="flex items-center space-x-2 w-full sm:w-auto">
              <div className="flex bg-subtle p-1 rounded-xl border border-border-theme">
                <button
                  onClick={() => {
                    setEntitySubTab('vehicles');
                    setStatusFilter('');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    entitySubTab === 'vehicles'
                      ? 'bg-surface text-primary-text shadow-xs'
                      : 'text-secondary-text hover:text-primary-text'
                  }`}
                >
                  <span className="flex items-center space-x-1.5">
                    <Truck className="h-3.5 w-3.5" />
                    <span>Vehicles ({overview?.vehicles.length || 0})</span>
                  </span>
                </button>
                <button
                  onClick={() => {
                    setEntitySubTab('drivers');
                    setStatusFilter('');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    entitySubTab === 'drivers'
                      ? 'bg-surface text-primary-text shadow-xs'
                      : 'text-secondary-text hover:text-primary-text'
                  }`}
                >
                  <span className="flex items-center space-x-1.5">
                    <Users className="h-3.5 w-3.5" />
                    <span>Commercial Drivers ({overview?.drivers.length || 0})</span>
                  </span>
                </button>
              </div>

              {/* Status Filter Buttons */}
              <div className="hidden md:flex items-center space-x-1">
                {[
                  { key: '', label: 'All' },
                  { key: 'compliant', label: 'Compliant' },
                  { key: 'expiring_soon', label: 'Expiring Soon' },
                  { key: 'pending_review', label: 'Pending Review' },
                  { key: 'non_compliant', label: 'Non-Compliant' },
                ].map((st) => (
                  <button
                    key={st.key}
                    onClick={() => setStatusFilter(st.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      statusFilter === st.key
                        ? 'bg-accent/10 text-accent border border-accent/20'
                        : 'text-secondary-text hover:bg-subtle'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-secondary-text" />
              <input
                type="text"
                value={overviewSearch}
                onChange={(e) => setOverviewSearch(e.target.value)}
                placeholder="Search registration, driver, licence..."
                className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text rounded-xl text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
              />
            </div>
          </div>

          {/* Subtab 1: Vehicles Compliance Table */}
          {entitySubTab === 'vehicles' && (
            <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                    <tr>
                      <th className="px-6 py-4">Commercial Vehicle</th>
                      <th className="px-6 py-4">Compliance Status</th>
                      <th className="px-6 py-4">Trip Eligibility</th>
                      <th className="px-6 py-4">Document Breakdown</th>
                      <th className="px-6 py-4">Issues & Audit Notes</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-theme text-primary-text">
                    {overviewLoading ? (
                      <tr>
                        <td colSpan={6} className="text-center py-10">
                          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto" />
                        </td>
                      </tr>
                    ) : filteredVehicles.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-secondary-text">
                          No vehicles match the selected filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredVehicles.map((veh) => (
                        <tr key={veh.vehicle_id} className="hover:bg-subtle/50 transition">
                          <td className="px-6 py-4">
                            <div className="flex items-center space-x-3">
                              <div className="h-9 w-9 rounded-xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center font-bold">
                                <Truck className="h-4 w-4" />
                              </div>
                              <div>
                                <span className="font-mono font-bold text-primary-text block">{veh.registration_number}</span>
                                <span className="text-[11px] text-secondary-text">{veh.make_model}</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <StatusBadge status={veh.status} />
                          </td>
                          <td className="px-6 py-4">
                            {veh.is_eligible_for_trip ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <Check className="h-3 w-3 mr-1" />
                                Trip Eligible
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                <XCircle className="h-3 w-3 mr-1" />
                                Dispatch Blocked
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center space-x-2 text-[11px]">
                              {veh.expired_docs_count > 0 && (
                                <span className="px-1.5 py-0.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold rounded">
                                  {veh.expired_docs_count} Expired
                                </span>
                              )}
                              {veh.expiring_docs_count > 0 && (
                                <span className="px-1.5 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-bold rounded">
                                  {veh.expiring_docs_count} Due Soon
                                </span>
                              )}
                              {veh.unverified_docs_count > 0 && (
                                <span className="px-1.5 py-0.5 bg-accent/10 text-accent border border-accent/20 font-bold rounded">
                                  {veh.unverified_docs_count} Pending
                                </span>
                              )}
                              {veh.expired_docs_count === 0 && veh.expiring_docs_count === 0 && veh.unverified_docs_count === 0 && (
                                <span className="text-secondary-text">
                                  {veh.total_documents > 0 ? `${veh.total_documents} Valid Documents` : 'No documents recorded'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 max-w-xs">
                            {veh.reasons && veh.reasons.length > 0 ? (
                              <div className="space-y-1">
                                {veh.reasons.map((r, i) => (
                                  <p key={i} className="text-[11px] text-primary-text line-clamp-1">
                                    • {r}
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <span className="text-secondary-text italic text-[11px]">Full operational compliance</span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setSearch(veh.registration_number);
                                setActiveTab('vault');
                              }}
                              className="inline-flex items-center px-2.5 py-1.5 bg-subtle hover:bg-border-theme text-primary-text font-bold text-xs rounded-xl transition cursor-pointer"
                            >
                              <span>View Vault</span>
                              <ArrowUpRight className="h-3 w-3 ml-1" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Subtab 2: Commercial Drivers Compliance Table */}
          {entitySubTab === 'drivers' && (
            <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                    <tr>
                      <th className="px-6 py-4">Commercial Driver</th>
                      <th className="px-6 py-4">Licence Number</th>
                      <th className="px-6 py-4">Licence Validity</th>
                      <th className="px-6 py-4">Compliance Status</th>
                      <th className="px-6 py-4">Trip Dispatch</th>
                      <th className="px-6 py-4">Audit Status & Notes</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-theme text-primary-text">
                    {overviewLoading ? (
                      <tr>
                        <td colSpan={7} className="text-center py-10">
                          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto" />
                        </td>
                      </tr>
                    ) : filteredDrivers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-8 text-secondary-text">
                          No commercial drivers match the selected filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredDrivers.map((drv) => (
                        <tr key={drv.driver_id} className="hover:bg-subtle/50 transition">
                          <td className="px-6 py-4">
                            <div className="flex items-center space-x-3">
                              <div className="h-9 w-9 rounded-xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center font-bold">
                                {drv.driver_name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <span className="font-bold text-primary-text block">{drv.driver_name}</span>
                                <span className="text-[11px] text-secondary-text">{drv.phone}</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 font-mono font-bold text-primary-text">
                            {drv.license_number || '—'}
                          </td>
                          <td className="px-6 py-4">
                            {drv.license_expiry ? (
                              <div>
                                <span className="font-semibold text-primary-text">{formatDate(drv.license_expiry)}</span>
                                {drv.days_remaining !== null && (
                                  <span className={`block text-[11px] font-bold ${
                                    drv.days_remaining < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : drv.days_remaining <= 30
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-secondary-text'
                                  }`}>
                                    {drv.days_remaining < 0
                                      ? `Expired ${Math.abs(drv.days_remaining)} days ago`
                                      : `Expires in ${drv.days_remaining} days`}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">No Expiry Recorded</span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <StatusBadge status={drv.status} />
                          </td>
                          <td className="px-6 py-4">
                            {drv.is_eligible_for_trip ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <Check className="h-3 w-3 mr-1" />
                                Trip Eligible
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                <XCircle className="h-3 w-3 mr-1" />
                                Blocked
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 max-w-xs">
                            {drv.reasons && drv.reasons.length > 0 ? (
                              <div className="space-y-1">
                                {drv.reasons.map((r, i) => (
                                  <p key={i} className="text-[11px] text-primary-text line-clamp-1">
                                    • {r}
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <span className="text-secondary-text italic text-[11px]">Licence verified and active</span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => navigate('/drivers')}
                              className="inline-flex items-center px-2.5 py-1.5 bg-subtle hover:bg-border-theme text-primary-text font-bold text-xs rounded-xl transition cursor-pointer"
                            >
                              <span>Manage Driver</span>
                              <ArrowUpRight className="h-3 w-3 ml-1" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOCUMENT VAULT & EXPIRY SCANNER */}
      {activeTab === 'vault' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-primary-text tracking-tight">Statutory Document Vault & Expiry Tracker</h2>
              <p className="text-xs text-secondary-text">Commercial permits, vehicle insurance policies, RC tokens, and driver licences.</p>
            </div>

            <div className="flex items-center space-x-3">
              <div className="flex items-center space-x-1.5">
                <span className="text-xs text-secondary-text font-semibold">Window:</span>
                <select
                  value={daysWindow}
                  onChange={(e) => {
                    setDaysWindow(parseInt(e.target.value));
                    setPage(1);
                  }}
                  className="px-3 py-1.5 bg-subtle border border-border-theme rounded-xl text-xs font-bold text-primary-text shadow-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                >
                  <option value={15}>Next 15 Days</option>
                  <option value={30}>Next 30 Days</option>
                  <option value={60}>Next 60 Days</option>
                  <option value={90}>Next 90 Days</option>
                </select>
              </div>

              <button
                onClick={handleExportCSV}
                className="inline-flex items-center px-3.5 py-2 border border-border-theme hover:bg-subtle text-primary-text font-semibold text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                <Download className="h-4 w-4 mr-1.5 text-secondary-text" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Expiry Alert Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
              <div className="text-xs font-semibold text-secondary-text uppercase">{t('documents:states.expired', 'Overdue Expired')}</div>
              <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">{expiredCount}</div>
              <div className="text-xs text-rose-600 dark:text-rose-400 mt-1 font-medium">{t('documents:states.overdue', 'Requires Immediate Renewal')}</div>
            </div>

            <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
              <div className="text-xs font-semibold text-secondary-text uppercase">{t('documents:expiring_documents', 'Due for Renewal')}</div>
              <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{warningCount}</div>
              <div className="text-xs text-secondary-text mt-1">{t('documents:states.due_soon', `Expiring within ${daysWindow} days`)}</div>
            </div>

            <div className="bg-surface p-5 rounded-2xl border border-border-theme shadow-xs">
              <div className="text-xs font-semibold text-secondary-text uppercase">{t('documents:compliance_title', 'Statutory Coverage')}</div>
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{t('documents:states.valid', 'Active Vault')}</div>
              <div className="text-xs text-secondary-text mt-1">{filtered.length} certificates monitored</div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="bg-surface p-4 rounded-2xl border border-border-theme shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search truck, driver or document..."
                className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text rounded-xl text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
              />
            </div>
          </div>

          {/* Expiring Documents Table */}
          <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                  <tr>
                    <th className="px-6 py-4">Scope</th>
                    <th className="px-6 py-4">{t('documents:associated_entity', 'Associated Entity')}</th>
                    <th className="px-6 py-4">{t('documents:document_type', 'Document Type')}</th>
                    <th className="px-6 py-4">{t('documents:document_number', 'Document Number')}</th>
                    <th className="px-6 py-4">{t('documents:expiry_date', 'Expiry Date')}</th>
                    <th className="px-6 py-4">{t('documents:days_remaining', 'Days Remaining')}</th>
                    <th className="px-6 py-4">{t('common:status', 'Status')}</th>
                    <th className="px-6 py-4 text-right">{t('common:actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-theme text-primary-text">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-10">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto" />
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-secondary-text">
                        No documents expiring within the selected window. All certificates are compliant!
                      </td>
                    </tr>
                  ) : (
                    paginatedDocs.map((doc) => (
                      <tr key={doc.id} className="hover:bg-subtle/50 transition">
                        <td className="px-6 py-4">
                          {doc.category === 'vehicle' ? (
                            <span className="inline-flex items-center text-primary-text font-bold">
                              <Truck className="h-3.5 w-3.5 mr-1 text-accent" />
                              Vehicle
                            </span>
                          ) : doc.category === 'driver' ? (
                            <span className="inline-flex items-center text-primary-text font-bold">
                              <Users className="h-3.5 w-3.5 mr-1 text-accent" />
                              Driver
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-primary-text font-bold">
                              <Building className="h-3.5 w-3.5 mr-1 text-purple-500" />
                              Company
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 font-bold text-primary-text">{doc.target}</td>
                        <td className="px-6 py-4 font-medium text-secondary-text">{doc.doc_type}</td>
                        <td className="px-6 py-4 font-mono font-bold text-primary-text">
                          {doc.document_number}
                        </td>
                        <td className="px-6 py-4 font-medium text-secondary-text">{formatDate(doc.expiry_date)}</td>
                        <td className="px-6 py-4 font-bold">
                          {doc.days_remaining !== null ? (
                            doc.days_remaining < 0 ? (
                              <span className="text-rose-600 dark:text-rose-400">Expired {Math.abs(doc.days_remaining)} days ago</span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400">{doc.days_remaining} days remaining</span>
                            )
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              doc.status === 'expired'
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                            }`}
                          >
                            {doc.status === 'expired' ? 'EXPIRED' : 'RENEWAL DUE'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              setSelectedViewDoc({
                                category: doc.category as any,
                                docId: doc.id,
                                title: `${doc.doc_type} - ${doc.target}`,
                              });
                              setViewModalOpen(true);
                            }}
                            className="inline-flex items-center px-2.5 py-1.5 bg-accent/10 hover:bg-accent/20 text-accent font-bold text-xs rounded-xl transition cursor-pointer shadow-xs mr-2"
                            title="Preview and inspect uploaded document"
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" />
                            <span>View</span>
                          </button>
                          <button
                            onClick={() => handleOpenEdit(doc)}
                            className="inline-flex items-center px-2.5 py-1.5 bg-subtle hover:bg-border-theme text-primary-text font-bold text-xs rounded-xl transition cursor-pointer shadow-xs"
                            title="Edit / Renew Statutory Document"
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1 text-accent" />
                            <span>Edit / Renew</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="border-t border-border-theme p-4">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={filtered.length}
                pageSize={pageSize}
                onPageChange={setPage}
                isLoading={isLoading}
              />
            </div>
          </div>
        </div>
      )}

      {/* Add Document Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-border-theme max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border-theme">
              <div>
                <h3 className="font-bold text-base text-primary-text">Upload Statutory Document</h3>
                <p className="text-xs text-secondary-text">Record registration, insurance, fitness certificates, or operating permits.</p>
              </div>
              <button
                onClick={() => setUploadModalOpen(false)}
                className="text-secondary-text hover:text-primary-text cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Target Entity Scope Buttons */}
              <div>
                <label className="text-xs font-bold text-secondary-text block mb-1.5">Document Scope</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange('vehicle')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer ${
                      targetType === 'vehicle'
                        ? 'bg-accent/10 border-accent text-accent ring-2 ring-accent/10'
                        : 'border-border-theme text-secondary-text hover:bg-subtle'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Vehicle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange('driver')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer ${
                      targetType === 'driver'
                        ? 'bg-accent/10 border-accent text-accent ring-2 ring-accent/10'
                        : 'border-border-theme text-secondary-text hover:bg-subtle'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Driver</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange('company')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer ${
                      targetType === 'company'
                        ? 'bg-accent/10 border-accent text-accent ring-2 ring-accent/10'
                        : 'border-border-theme text-secondary-text hover:bg-subtle'
                    }`}
                  >
                    <Building className="w-3.5 h-3.5" />
                    <span>Company</span>
                  </button>
                </div>
              </div>

              {/* Entity Selector (Vehicle or Driver) */}
              {targetType === 'vehicle' && (
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Select Vehicle</label>
                  <select
                    value={selectedEntityId}
                    onChange={(e) => setSelectedEntityId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="">Select Vehicle...</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registration_number} - {v.make} {v.model_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetType === 'driver' && (
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Select Driver</label>
                  <select
                    value={selectedEntityId}
                    onChange={(e) => setSelectedEntityId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="">Select Driver...</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} ({d.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetType === 'company' && (
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Document Title</label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    required
                    placeholder="e.g. Maharashtra Commercial Operating Permit"
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              )}

              {/* Document Type Dropdown */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-medium focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    {targetType === 'vehicle' && (
                      <>
                        <option value="registration_rc">Registration Certificate (RC)</option>
                        <option value="insurance">Commercial Insurance</option>
                        <option value="fitness">Fitness Certificate</option>
                        <option value="national_permit">National / State Permit</option>
                        <option value="pollution_puc">Pollution Control (PUC)</option>
                        <option value="road_tax">Road Tax Token</option>
                        <option value="other">Other Vehicle Document</option>
                      </>
                    )}
                    {targetType === 'driver' && (
                      <>
                        <option value="license">Driver License</option>
                        <option value="license_front">Driver License (Front Scan)</option>
                        <option value="license_back">Driver License (Back Scan)</option>
                        <option value="medical_fitness">Medical Fitness Certificate</option>
                        <option value="police_verification">Police Clearance Certificate</option>
                        <option value="id_proof">National ID (Aadhaar / Passport)</option>
                      </>
                    )}
                    {targetType === 'company' && (
                      <>
                        <option value="incorporation">Certificate of Incorporation</option>
                        <option value="gst_certificate">GST Registration Certificate</option>
                        <option value="pan_card">Company PAN Card</option>
                        <option value="trade_license">Municipal Trade License</option>
                        <option value="msme_udyam">MSME / Udyam Certificate</option>
                        <option value="insurance_policy">Corporate Liability Insurance</option>
                        <option value="other">Other Corporate Document</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Document Number</label>
                  <input
                    type="text"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    required
                    placeholder="e.g. MH-12-RC-998811"
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {/* File Attachment */}
              <div>
                <label className="text-xs font-bold text-secondary-text block mb-1">Attach Scanned File (PDF / JPEG / PNG - Max 2MB)</label>
                <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-border-theme border-dashed rounded-2xl hover:border-accent transition cursor-pointer relative bg-subtle/50">
                  <div className="space-y-1 text-center">
                    <UploadCloud className="mx-auto h-8 w-8 text-secondary-text" />
                    <div className="text-xs text-primary-text">
                      <label className="relative cursor-pointer rounded-md font-bold text-accent hover:underline">
                        <span>{file ? file.name : 'Click to select scanned certificate'}</span>
                        <input
                          type="file"
                          onChange={handleFileChange}
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <p className="text-[10px] text-secondary-text">PDF, PNG, JPG up to 2MB</p>
                  </div>
                </div>
              </div>

              <div className="flex space-x-2 pt-2 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadMutation.isPending}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {uploadMutation.isPending ? 'Uploading...' : 'Save & Track Expiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Renew Modal */}
      {editModalOpen && editingDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-border-theme max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border-theme">
              <div>
                <h3 className="font-bold text-base text-primary-text">Renew & Update Certificate</h3>
                <p className="text-xs text-secondary-text">
                  Target: <span className="font-bold text-primary-text">{editingDoc.target}</span> ({editingDoc.doc_type})
                </p>
              </div>
              <button
                onClick={() => {
                  setEditModalOpen(false);
                  setEditingDoc(null);
                }}
                className="text-secondary-text hover:text-primary-text cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-accent bg-accent/10 p-3 rounded-xl border border-accent/20 leading-relaxed">
              Updating the expiry date will resolve active compliance expiry alerts and mark this certificate compliant.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                renewMutation.mutate();
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="text-xs font-bold text-secondary-text block mb-1">Document Number</label>
                <input
                  type="text"
                  value={editDocNumber}
                  onChange={(e) => setEditDocNumber(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {editingDoc.category !== 'driver' && (
                  <div>
                    <label className="text-xs font-bold text-secondary-text block mb-1">Issue Date</label>
                    <input
                      type="date"
                      value={editIssueDate}
                      onChange={(e) => setEditIssueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                    />
                  </div>
                )}
                <div className={editingDoc.category === 'driver' ? 'col-span-2' : ''}>
                  <label className="text-xs font-bold text-secondary-text block mb-1">New Expiry Date</label>
                  <input
                    type="date"
                    value={editExpiryDate}
                    onChange={(e) => setEditExpiryDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {editingDoc.category !== 'driver' && (
                <div>
                  <label className="text-xs font-bold text-secondary-text block mb-1">Renewal Notes / Reference</label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="e.g. Policy renewed via ICICI Lombard; premium paid"
                    className="w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              )}

              {/* Replace Scanned File */}
              <div>
                <label className="text-xs font-bold text-secondary-text block mb-1">Upload Renewed Document Copy (Optional)</label>
                <div className="mt-1 flex justify-center px-6 pt-4 pb-4 border-2 border-border-theme border-dashed rounded-2xl hover:border-accent transition cursor-pointer relative bg-subtle/50">
                  <div className="space-y-1 text-center">
                    <UploadCloud className="mx-auto h-6 w-6 text-secondary-text" />
                    <div className="text-xs text-primary-text">
                      <label className="relative cursor-pointer rounded-md font-bold text-accent hover:underline">
                        <span>{editFile ? editFile.name : 'Click to upload replacement file (PDF/Image)'}</span>
                        <input
                          type="file"
                          onChange={handleEditFileChange}
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex space-x-2 pt-2 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditingDoc(null);
                  }}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={renewMutation.isPending}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {renewMutation.isPending ? 'Saving Renewal...' : 'Save & Confirm Renewal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        isOpen={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        category={selectedViewDoc.category}
        docId={selectedViewDoc.docId}
        initialTitle={selectedViewDoc.title}
      />
    </div>
  );
};
