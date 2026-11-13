import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { documentsApi } from '../../api/services';
import type { DocumentMetadata } from '../../types';
import {
  FileText, X, Download, ExternalLink, ShieldCheck,
  AlertTriangle, ZoomIn, ZoomOut, RotateCcw, Clock,
  Calendar, File, Copy, Check
} from 'lucide-react';
import { Button } from '../common/Button';

export interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  category: 'vehicle' | 'driver' | 'company';
  docId: string | null;
  initialTitle?: string;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  onClose,
  category,
  docId,
  initialTitle,
}) => {
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);

  const {
    data: metadata,
    isLoading,
    isError,
    error: queryError,
    refetch,
  } = useQuery<DocumentMetadata>({
    queryKey: ['documentMetadata', category, docId],
    queryFn: () => (docId ? documentsApi.getDocumentMetadata(category, docId) : Promise.reject('No ID')),
    enabled: isOpen && !!docId,
  });

  if (!isOpen || !docId) return null;

  const handleCopyNumber = (num: string) => {
    if (!num) return;
    navigator.clipboard.writeText(num);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isPdf =
    metadata?.mime_type === 'application/pdf' ||
    metadata?.file_name?.toLowerCase().endsWith('.pdf');

  const isImage =
    metadata?.mime_type?.startsWith('image/') ||
    ['.jpg', '.jpeg', '.png', '.webp', '.svg'].some((ext) =>
      metadata?.file_name?.toLowerCase().endsWith(ext)
    );

  const streamUrl = metadata?.stream_url || `/api/v1/documents/stream/${category}/${docId}/`;
  const downloadUrl = metadata?.download_url || `${streamUrl}?download=1`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-surface rounded-3xl w-full max-w-5xl h-[92vh] max-h-[900px] flex flex-col shadow-2xl border border-border-theme overflow-hidden">
        {/* Top Header */}
        <div className="p-4 sm:px-6 sm:py-3.5 border-b border-border-theme flex items-center justify-between bg-subtle/50 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2 rounded-xl bg-accent/10 text-accent shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-primary-text truncate">
                {metadata?.title || initialTitle || 'Document Viewer'}
              </h3>
              <p className="text-[11px] text-secondary-text truncate">
                {metadata?.target_name ? `${metadata.target_name} • ` : ''}
                {metadata?.doc_type_display || category.toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {metadata?.has_file && !metadata?.file_missing && (
              <>
                {isImage && (
                  <div className="hidden sm:flex items-center space-x-1 bg-surface border border-border-theme rounded-xl p-1 mr-2">
                    <button
                      onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                      className="p-1 text-secondary-text hover:text-primary-text rounded-lg hover:bg-subtle transition cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <span className="text-[10px] font-mono font-bold px-1 text-secondary-text">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                      className="p-1 text-secondary-text hover:text-primary-text rounded-lg hover:bg-subtle transition cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setZoom(1)}
                      className="p-1 text-secondary-text hover:text-primary-text rounded-lg hover:bg-subtle transition cursor-pointer"
                      title="Reset Fit"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <a
                  href={streamUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 text-secondary-text hover:text-primary-text hover:bg-surface rounded-xl border border-transparent hover:border-border-theme transition cursor-pointer"
                  title="Open in new window"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>

                <a
                  href={downloadUrl}
                  download={metadata.file_name || 'document'}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-accent hover:opacity-90 text-white shadow-xs transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>
              </>
            )}

            <button
              onClick={onClose}
              className="p-2 text-secondary-text hover:text-primary-text hover:bg-surface rounded-xl border border-transparent hover:border-border-theme transition cursor-pointer ml-1"
              aria-label="Close viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Main Document Preview Pane */}
          <div className="flex-1 bg-main flex items-center justify-center p-3 sm:p-6 overflow-auto relative">
            {isLoading ? (
              <div className="text-center space-y-3">
                <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-secondary-text font-medium">Loading document and validating tenant permissions...</p>
              </div>
            ) : isError ? (
              <div className="text-center space-y-3 p-6 max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-primary-text">Document Access Error</h4>
                <p className="text-xs text-secondary-text">
                  {(queryError as any)?.response?.data?.detail || 'Unable to retrieve document. Verify that you have permissions for this file.'}
                </p>
                <Button variant="primary" size="sm" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            ) : metadata?.file_missing ? (
              <div className="text-center space-y-3 p-6 max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-primary-text">File Missing from Storage</h4>
                <p className="text-xs text-secondary-text">
                  The document metadata exists, but the uploaded binary file is no longer present on the server storage.
                </p>
              </div>
            ) : !metadata?.has_file ? (
              <div className="text-center space-y-3 p-6 max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-subtle text-secondary-text border border-border-theme flex items-center justify-center mx-auto">
                  <File className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-primary-text">No File Uploaded</h4>
                <p className="text-xs text-secondary-text">
                  This document record was created without an attached scan or PDF file.
                </p>
              </div>
            ) : isPdf ? (
              <iframe
                src={`${streamUrl}#toolbar=1&navpanes=0`}
                title={metadata?.title || 'PDF Document'}
                className="w-full h-full rounded-2xl border border-border-theme bg-white shadow-inner"
              />
            ) : isImage ? (
              <div className="w-full h-full flex items-center justify-center overflow-auto p-4">
                <img
                  src={streamUrl}
                  alt={metadata?.title || 'Document Image'}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                  className="max-w-full max-h-[70vh] object-contain rounded-xl shadow-lg transition-transform duration-150 select-none bg-surface border border-border-theme"
                />
              </div>
            ) : (
              <div className="text-center space-y-4 p-6 max-w-sm">
                <div className="w-14 h-14 rounded-2xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center mx-auto">
                  <FileText className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-primary-text">{metadata?.file_name}</h4>
                  <p className="text-xs text-secondary-text mt-1">
                    Preview is not available inline for format <strong>{metadata?.mime_type || 'binary'}</strong>.
                  </p>
                </div>
                <a
                  href={downloadUrl}
                  download={metadata?.file_name || 'document'}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 bg-accent hover:opacity-90 text-white rounded-xl text-xs font-bold shadow-xs transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download File</span>
                </a>
              </div>
            )}
          </div>

          {/* Right Metadata Inspector Sidebar */}
          <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-border-theme bg-surface p-5 flex flex-col justify-between shrink-0 overflow-y-auto">
            <div className="space-y-5">
              <div>
                <span className="text-[10px] font-bold text-secondary-text uppercase tracking-wider block">
                  Document Classification
                </span>
                <h4 className="text-sm font-black text-primary-text mt-0.5">
                  {metadata?.doc_type_display || 'General Record'}
                </h4>
                <div className="mt-2 flex items-center gap-1.5">
                  {metadata?.is_verified ? (
                    <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Verified Document</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      <Clock className="w-3 h-3" />
                      <span>Pending Verification</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Document Number */}
              <div className="bg-subtle p-3 rounded-2xl border border-border-theme">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-secondary-text uppercase tracking-wider">
                    Registration / Certificate #
                  </span>
                  {metadata?.document_number && (
                    <button
                      onClick={() => handleCopyNumber(metadata.document_number)}
                      className="text-secondary-text hover:text-accent p-0.5 transition cursor-pointer"
                      title="Copy document number"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    </button>
                  )}
                </div>
                <p className="text-xs font-mono font-bold text-primary-text mt-1 break-all">
                  {metadata?.document_number || '—'}
                </p>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-subtle p-3 rounded-2xl border border-border-theme">
                  <span className="text-[10px] font-bold text-secondary-text uppercase tracking-wider flex items-center space-x-1">
                    <Calendar className="w-3 h-3" />
                    <span>Issued</span>
                  </span>
                  <p className="font-semibold text-primary-text mt-1">
                    {metadata?.issue_date ? new Date(metadata.issue_date).toLocaleDateString() : '—'}
                  </p>
                </div>

                <div className="bg-subtle p-3 rounded-2xl border border-border-theme">
                  <span className="text-[10px] font-bold text-secondary-text uppercase tracking-wider flex items-center space-x-1">
                    <Clock className="w-3 h-3" />
                    <span>Expires</span>
                  </span>
                  <p className={`font-semibold mt-1 ${
                    metadata?.expiry_date && new Date(metadata.expiry_date) < new Date()
                      ? 'text-rose-600 dark:text-rose-400 font-bold'
                      : 'text-primary-text'
                  }`}>
                    {metadata?.expiry_date ? new Date(metadata.expiry_date).toLocaleDateString() : 'Lifetime / No Expiry'}
                  </p>
                </div>
              </div>

              {/* Target Entity */}
              <div className="text-xs space-y-1">
                <span className="text-[10px] font-bold text-secondary-text uppercase tracking-wider block">
                  Associated Entity
                </span>
                <p className="font-semibold text-primary-text">
                  {metadata?.target_name || 'Fleet Entity'}
                </p>
              </div>

              {/* Notes */}
              {metadata?.notes && (
                <div className="text-xs space-y-1">
                  <span className="text-[10px] font-bold text-secondary-text uppercase tracking-wider block">
                    Notes & Remarks
                  </span>
                  <p className="text-secondary-text bg-subtle p-2.5 rounded-xl border border-border-theme text-[11px] leading-relaxed">
                    {metadata.notes}
                  </p>
                </div>
              )}

              {/* Technical File Metadata */}
              <div className="pt-3 border-t border-border-theme text-[11px] text-secondary-text space-y-1">
                <div className="flex justify-between">
                  <span>File Name:</span>
                  <span className="font-mono text-primary-text truncate max-w-[150px]">{metadata?.file_name || 'None'}</span>
                </div>
                <div className="flex justify-between">
                  <span>File Type:</span>
                  <span className="font-mono text-primary-text">{metadata?.mime_type || 'Unknown'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Uploaded At:</span>
                  <span className="text-primary-text">
                    {metadata?.created_at ? new Date(metadata.created_at).toLocaleDateString() : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border-theme">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={onClose}
              >
                Close Viewer
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
