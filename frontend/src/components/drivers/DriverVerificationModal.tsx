import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { driversApi } from '../../api/services';
import type { Driver, DriverDocumentItem } from '../../types';
import { useToast } from '../common/Toast';
import { StatusBadge } from '../common/Badge';
import { getMediaUrl } from '../../utils/media';
import {
  ShieldCheck, AlertTriangle, XCircle, CheckCircle2,
  FileText, ExternalLink, Calendar, Phone, Award,
  AlertOctagon, X, Eye, AlertCircle
} from 'lucide-react';

interface DriverVerificationModalProps {
  driver: Driver | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (updatedDriver: Driver) => void;
}

type ActionTab = 'approve' | 'reject' | 'correction';

export const DriverVerificationModal: React.FC<DriverVerificationModalProps> = ({
  driver,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [activeTab, setActiveTab] = useState<ActionTab>('approve');
  const [rejectionReason, setRejectionReason] = useState('');
  const [correctionMessage, setCorrectionMessage] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const resetForm = () => {
    setRejectionReason('');
    setCorrectionMessage('');
    setFieldError(null);
    setActiveTab('approve');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  // 1. Approve Mutation
  const approveMutation = useMutation({
    mutationFn: () => {
      if (!driver) throw new Error('No driver selected');
      return driversApi.verifyDriverLicence(driver.id);
    },
    onSuccess: (updatedDriver: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      queryClient.invalidateQueries({ queryKey: ['driver', driver?.id] });
      success(
        'Licence Verified',
        `Commercial licence for ${driver?.full_name} has been approved. The driver is now eligible for trip assignments.`
      );
      if (onSuccess) onSuccess(updatedDriver);
      handleClose();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.message || 'Failed to verify driver licence.';
      error('Verification Failed', msg);
    },
  });

  // 2. Reject Mutation
  const rejectMutation = useMutation({
    mutationFn: (reason: string) => {
      if (!driver) throw new Error('No driver selected');
      return driversApi.rejectDriverLicence(driver.id, reason);
    },
    onSuccess: (updatedDriver: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      queryClient.invalidateQueries({ queryKey: ['driver', driver?.id] });
      success(
        'Licence Rejected',
        `Commercial licence for ${driver?.full_name} was marked as rejected.`
      );
      if (onSuccess) onSuccess(updatedDriver);
      handleClose();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.reason?.[0] || err.response?.data?.detail || err.message || 'Failed to reject driver licence.';
      error('Rejection Failed', msg);
    },
  });

  // 3. Request Correction Mutation
  const correctionMutation = useMutation({
    mutationFn: (message: string) => {
      if (!driver) throw new Error('No driver selected');
      return driversApi.requestDriverCorrection(driver.id, message);
    },
    onSuccess: (updatedDriver: Driver) => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      queryClient.invalidateQueries({ queryKey: ['driver', driver?.id] });
      success(
        'Correction Requested',
        `Correction notice sent for ${driver?.full_name}. The licence record requires resubmission.`
      );
      if (onSuccess) onSuccess(updatedDriver);
      handleClose();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message?.[0] || err.response?.data?.detail || err.message || 'Failed to request correction.';
      error('Action Failed', msg);
    },
  });

  if (!isOpen || !driver) return null;

  const isPendingAction =
    approveMutation.isPending || rejectMutation.isPending || correctionMutation.isPending;

  const expiryDate = driver.license_expiry ? new Date(driver.license_expiry) : null;
  const isExpired = expiryDate ? expiryDate.getTime() < Date.now() : false;
  const isExpiringSoon = expiryDate ? !isExpired && (expiryDate.getTime() - Date.now()) / (1000 * 3600 * 24) < 30 : false;

  // Filter documents related to driver licence
  const licenceDocs = (driver.documents || []).filter(
    (d: DriverDocumentItem) =>
      d.doc_type === 'license' || d.doc_type === 'license_front' || d.doc_type === 'license_back'
  );
  const otherDocs = (driver.documents || []).filter(
    (d: DriverDocumentItem) =>
      d.doc_type !== 'license' && d.doc_type !== 'license_front' && d.doc_type !== 'license_back'
  );

  const handleApprove = () => {
    approveMutation.mutate();
  };

  const handleReject = () => {
    setFieldError(null);
    if (!rejectionReason.trim()) {
      setFieldError('Please specify the reason for rejecting this licence.');
      return;
    }
    rejectMutation.mutate(rejectionReason.trim());
  };

  const handleCorrection = () => {
    setFieldError(null);
    if (!correctionMessage.trim()) {
      setFieldError('Please specify what corrections or documents are required from the driver.');
      return;
    }
    correctionMutation.mutate(correctionMessage.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-slate-800 to-[#0B1528] text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-tight">Driver Licence Verification</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Review statutory commercial driving credentials for <span className="text-white font-semibold">{driver.full_name}</span>
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isPendingAction}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Driver Status Banner */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-xs shrink-0">
                {driver.first_name?.[0]}{driver.last_name?.[0]}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm">{driver.full_name}</h3>
                  <StatusBadge
                    status={driver.verification_status || driver.status}
                    label={driver.verification_status_display || driver.status_display}
                  />
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3 text-slate-400" />
                    {driver.phone}
                  </span>
                  <span>•</span>
                  <span>{driver.experience_years} Years Exp.</span>
                  <span>•</span>
                  <span>{driver.total_trips_completed} Trips Done</span>
                </div>
              </div>
            </div>

            {driver.verified_by && (
              <div className="text-right text-[11px] text-slate-500 hidden sm:block">
                <span className="block text-slate-400 uppercase font-semibold text-[10px]">Last Reviewed By</span>
                <span className="font-semibold text-slate-700">{driver.verified_by}</span>
              </div>
            )}
          </div>

          {/* Active Rejection or Correction Banner */}
          {driver.rejection_reason && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-3">
              <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block text-rose-800 text-[11px] uppercase tracking-wide">
                  Current Licence Rejection
                </span>
                <p className="mt-0.5 text-rose-700 font-medium">{driver.rejection_reason}</p>
                {driver.verified_at && (
                  <span className="text-[10px] text-rose-500 block mt-1">
                    Rejected on {new Date(driver.verified_at).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          )}

          {driver.correction_message && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block text-amber-800 text-[11px] uppercase tracking-wide">
                  Pending Resubmission Request
                </span>
                <p className="mt-0.5 text-amber-700 font-medium">{driver.correction_message}</p>
                {driver.verified_at && (
                  <span className="text-[10px] text-amber-500 block mt-1">
                    Requested on {new Date(driver.verified_at).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Statutory Licence Information Box */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-4 h-4 text-blue-600" />
              <span>Statutory Licence Credentials</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Licence Number</span>
                <span className="font-mono font-bold text-slate-900 text-sm tracking-wide">
                  {driver.license_number || 'NOT REGISTERED'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Endorsement Category</span>
                <span className="font-bold text-slate-800 text-sm">
                  {driver.license_category_display || driver.license_category}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Licence Expiry</span>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  <span className={`font-bold text-sm ${isExpired ? 'text-rose-600' : isExpiringSoon ? 'text-amber-600' : 'text-slate-800'}`}>
                    {expiryDate ? expiryDate.toLocaleDateString('en-IN', { dateStyle: 'medium' }) : 'No Expiry Recorded'}
                  </span>
                  {isExpired && <span className="text-[10px] px-1.5 py-0.5 bg-rose-100 text-rose-700 font-bold rounded">EXPIRED</span>}
                  {isExpiringSoon && <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 font-bold rounded">EXPIRING SOON</span>}
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Emergency Contact</span>
                <span className="font-semibold text-slate-800 text-sm">
                  {driver.emergency_contact || 'None registered'}
                </span>
              </div>
            </div>
          </div>

          {/* Uploaded Licence Documents (Front & Back) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Uploaded Licence Documents ({licenceDocs.length})</span>
              </h4>
              <span className="text-[11px] text-slate-400 font-medium">Front & Back Scans</span>
            </div>

            {licenceDocs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {licenceDocs.map((doc: DriverDocumentItem) => {
                  const fileUrl = getMediaUrl(doc.document_file);
                  const isImage = fileUrl && (fileUrl.match(/\.(jpeg|jpg|png|webp)($|\?)/i) || fileUrl.includes('image'));

                  return (
                    <div
                      key={doc.id}
                      className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 transition flex flex-col justify-between space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-slate-900 block">{doc.doc_type_display}</span>
                          <span className="text-[11px] font-mono text-slate-500">Doc No: {doc.document_number}</span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${doc.is_verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                          {doc.is_verified ? 'Verified' : 'Pending'}
                        </span>
                      </div>

                      {/* Document Preview / File Link */}
                      {fileUrl ? (
                        <div>
                          {isImage ? (
                            <div className="relative group rounded-xl overflow-hidden border border-slate-200 bg-white h-32 flex items-center justify-center">
                              <img
                                src={fileUrl}
                                alt={doc.doc_type_display}
                                className="w-full h-full object-contain p-1"
                              />
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="absolute inset-0 bg-slate-950/40 text-white opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1.5 text-xs font-bold"
                              >
                                <Eye className="w-4 h-4" />
                                <span>View Full</span>
                              </a>
                            </div>
                          ) : (
                            <a
                              href={fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-blue-600 hover:text-blue-700 text-xs font-bold transition shadow-2xs"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open Document (PDF)</span>
                            </a>
                          )}
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[11px] text-slate-400">
                          File record attached without uploaded media file.
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200/60">
                        <span>Expiry: {doc.expiry_date ? new Date(doc.expiry_date).toLocaleDateString() : 'N/A'}</span>
                        <span>Added: {doc.created_at ? new Date(doc.created_at).toLocaleDateString() : 'N/A'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                <FileText className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                <p className="font-semibold text-slate-700">No licence documents uploaded</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  The driver has not uploaded digital scans of their licence front/back yet.
                  You can verify based on physical paperwork, or request correction to have them upload copies.
                </p>
              </div>
            )}

            {/* Other compliance documents if available */}
            {otherDocs.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                  Other Uploaded Compliance Records ({otherDocs.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {otherDocs.map((doc: DriverDocumentItem) => (
                    <span key={doc.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium">
                      <FileText className="w-3 h-3 text-slate-400" />
                      {doc.doc_type_display}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Action Decision Section */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">Verification Decision</span>
              <span className="text-[11px] text-slate-500">Select an administrative action</span>
            </div>

            {/* Decision Tabs */}
            <div className="grid grid-cols-3 gap-2 p-1 bg-slate-200/60 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => { setActiveTab('approve'); setFieldError(null); }}
                className={`py-2 px-3 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'approve'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('reject'); setFieldError(null); }}
                className={`py-2 px-3 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'reject'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('correction'); setFieldError(null); }}
                className={`py-2 px-3 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'correction'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Correction</span>
              </button>
            </div>

            {/* Error Message */}
            {fieldError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{fieldError}</span>
              </div>
            )}

            {/* Tab 1: Approve Confirmation */}
            {activeTab === 'approve' && (
              <div className="space-y-3 p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs text-emerald-900">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-bold text-emerald-950">Approve Commercial Licence</h5>
                    <p className="mt-0.5 text-emerald-800 leading-relaxed">
                      Confirming will mark <strong className="font-semibold">{driver.full_name}</strong>'s licence credentials as verified.
                      The driver will immediately become available for commercial trip dispatch and driver tracking.
                    </p>
                    <p className="mt-2 text-[11px] text-emerald-700">
                      • Audit record will register your administrator identity and timestamp.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Reject Form */}
            {activeTab === 'reject' && (
              <div className="space-y-3 p-4 bg-rose-50/60 rounded-xl border border-rose-200 text-xs">
                <div>
                  <label className="block font-bold text-rose-950 mb-1">
                    Rejection Reason *
                  </label>
                  <p className="text-[11px] text-rose-700 mb-2">
                    Specify why the driving licence or documents were rejected. This reason will be logged and visible to dispatchers.
                  </p>
                  <textarea
                    rows={3}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="e.g. Expired commercial badge endorsement, unreadable licence copy, or category mismatch with heavy commercial transport."
                    className="w-full p-3 rounded-xl bg-white border border-rose-300 focus:outline-hidden focus:ring-2 focus:ring-rose-500 text-xs text-slate-800 placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}

            {/* Tab 3: Request Correction Form */}
            {activeTab === 'correction' && (
              <div className="space-y-3 p-4 bg-amber-50/60 rounded-xl border border-amber-200 text-xs">
                <div>
                  <label className="block font-bold text-amber-950 mb-1">
                    Required Corrections / Instructions *
                  </label>
                  <p className="text-[11px] text-amber-700 mb-2">
                    Explain what the driver must fix or re-upload before approval.
                  </p>
                  <textarea
                    rows={3}
                    value={correctionMessage}
                    onChange={(e) => setCorrectionMessage(e.target.value)}
                    placeholder="e.g. Please re-upload a clear photograph of the back of your driving licence showing the heavy vehicle endorsement stamp."
                    className="w-full p-3 rounded-xl bg-white border border-amber-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs text-slate-800 placeholder:text-slate-400"
                  />
                  {/* Quick Suggestions */}
                  <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] font-bold text-amber-800">Quick suggestions:</span>
                    <button
                      type="button"
                      onClick={() => setCorrectionMessage('Please re-upload a clear photograph of the back of your driving licence.')}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                    >
                      Missing back scan
                    </button>
                    <button
                      type="button"
                      onClick={() => setCorrectionMessage('The uploaded document is blurred or unreadable. Please upload a high-resolution scan.')}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                    >
                      Image blurred
                    </button>
                    <button
                      type="button"
                      onClick={() => setCorrectionMessage('Licence expiry date in profile does not match the valid expiry shown on the document.')}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                    >
                      Expiry date mismatch
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={handleClose}
            disabled={isPendingAction}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-white rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          {activeTab === 'approve' && (
            <button
              type="button"
              onClick={handleApprove}
              disabled={isPendingAction}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{approveMutation.isPending ? 'Verifying...' : 'Approve Licence'}</span>
            </button>
          )}

          {activeTab === 'reject' && (
            <button
              type="button"
              onClick={handleReject}
              disabled={isPendingAction}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              <span>{rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}</span>
            </button>
          )}

          {activeTab === 'correction' && (
            <button
              type="button"
              onClick={handleCorrection}
              disabled={isPendingAction}
              className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{correctionMutation.isPending ? 'Submitting...' : 'Request Correction'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
