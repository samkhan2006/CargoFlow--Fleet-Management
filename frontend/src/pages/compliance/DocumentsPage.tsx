import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { documentsApi, fleetApi } from '../../api/services';
import { Truck, Users, Building, Search, Plus, X, UploadCloud } from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import type { Vehicle, Driver } from '../../types';

export const DocumentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [daysWindow, setDaysWindow] = useState(30);
  const [search, setSearch] = useState('');
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // Form State
  const [targetType, setTargetType] = useState<'vehicle' | 'driver' | 'company'>('vehicle');
  const [selectedEntityId, setSelectedEntityId] = useState('');
  const [docType, setDocType] = useState('registration_rc');
  const [docTitle, setDocTitle] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);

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
      setUploadModalOpen(false);
      resetForm();
      success('Document Uploaded', 'Document successfully archived and tracked for compliance renewals.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.document_file?.[0] || err.response?.data?.detail || err.message || 'Failed to upload document.';
      error('Upload Error', msg);
    },
  });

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
      // Enforce 2 MB limit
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

  const filtered = expiring.filter((doc) => {
    const q = search.toLowerCase();
    return (
      doc.target.toLowerCase().includes(q) ||
      doc.doc_type.toLowerCase().includes(q) ||
      doc.document_number.toLowerCase().includes(q)
    );
  });

  const expiredCount = expiring.filter((d) => d.status === 'expired').length;
  const warningCount = expiring.filter((d) => d.status === 'expiring_soon').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Compliance & Document Expiries</h1>
          <p className="text-sm text-slate-500">Commercial permits, vehicle insurance, RC tokens, and driver licenses.</p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5">
            <span className="text-xs text-slate-500 font-semibold">Window:</span>
            <select
              value={daysWindow}
              onChange={(e) => setDaysWindow(parseInt(e.target.value))}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 shadow-xs"
            >
              <option value={15}>Next 15 Days</option>
              <option value={30}>Next 30 Days</option>
              <option value={60}>Next 60 Days</option>
              <option value={90}>Next 90 Days</option>
            </select>
          </div>

          <button
            onClick={() => {
              resetForm();
              setUploadModalOpen(true);
            }}
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add Document
          </button>
        </div>
      </div>

      {/* Expiry Alert Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Documents Expired</div>
          <div className="text-2xl font-extrabold text-red-600 mt-1">{expiredCount} Non-Compliant</div>
          <div className="text-xs text-red-500 mt-1 font-medium">Critical: Vehicles may face RTO penalties</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Expiring in &lt;{daysWindow} Days</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{warningCount} Renewals Pending</div>
          <div className="text-xs text-slate-400 mt-1">Requires renewal processing</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Fleet Statutory Audit</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">Active Tracker</div>
          <div className="text-xs text-slate-400 mt-1">Automatic alert notifications enabled</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search truck, driver or document..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* Expiring Documents Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Scope</th>
                <th className="px-6 py-4">Vehicle / Driver / Entity</th>
                <th className="px-6 py-4">Document Type</th>
                <th className="px-6 py-4">Document Number</th>
                <th className="px-6 py-4">Expiry Date</th>
                <th className="px-6 py-4">Time Left</th>
                <th className="px-6 py-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No documents expiring within the selected window. All certificates are compliant!
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-4">
                      {doc.category === 'vehicle' ? (
                        <span className="inline-flex items-center text-slate-700 font-bold">
                          <Truck className="h-3.5 w-3.5 mr-1 text-teal-600" />
                          Vehicle
                        </span>
                      ) : doc.category === 'driver' ? (
                        <span className="inline-flex items-center text-slate-700 font-bold">
                          <Users className="h-3.5 w-3.5 mr-1 text-blue-600" />
                          Driver
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-slate-700 font-bold">
                          <Building className="h-3.5 w-3.5 mr-1 text-purple-600" />
                          Company
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">{doc.target}</td>
                    <td className="px-6 py-4 font-medium text-slate-700">{doc.doc_type}</td>
                    <td className="px-6 py-4 font-mono font-bold text-slate-600">
                      {doc.document_number}
                    </td>
                    <td className="px-6 py-4 font-medium">{doc.expiry_date}</td>
                    <td className="px-6 py-4 font-bold">
                      {doc.days_remaining !== null ? (
                        doc.days_remaining < 0 ? (
                          <span className="text-red-600">Expired {Math.abs(doc.days_remaining)} days ago</span>
                        ) : (
                          <span className="text-amber-600">{doc.days_remaining} days remaining</span>
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          doc.status === 'expired'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {doc.status === 'expired' ? 'EXPIRED' : 'RENEWAL DUE'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Document Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">Upload Statutory Document</h3>
                <p className="text-xs text-slate-500">Record registration, insurance, fitness certificates, or operating permits.</p>
              </div>
              <button
                onClick={() => setUploadModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Target Entity Scope Buttons */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">Document Scope</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange('vehicle')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition ${
                      targetType === 'vehicle'
                        ? 'bg-teal-50 border-teal-500 text-teal-800 ring-2 ring-teal-500/10'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Vehicle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange('driver')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition ${
                      targetType === 'driver'
                        ? 'bg-teal-50 border-teal-500 text-teal-800 ring-2 ring-teal-500/10'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Driver</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange('company')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition ${
                      targetType === 'company'
                        ? 'bg-teal-50 border-teal-500 text-teal-800 ring-2 ring-teal-500/10'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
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
                  <label className="text-xs font-bold text-slate-700 block mb-1">Select Vehicle</label>
                  <select
                    value={selectedEntityId}
                    onChange={(e) => setSelectedEntityId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                  <label className="text-xs font-bold text-slate-700 block mb-1">Select Driver</label>
                  <select
                    value={selectedEntityId}
                    onChange={(e) => setSelectedEntityId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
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
                  <label className="text-xs font-bold text-slate-700 block mb-1">Document Title</label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    required
                    placeholder="e.g. Maharashtra Commercial Operating Permit"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              )}

              {/* Document Type Dropdown */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                  >
                    {targetType === 'vehicle' && (
                      <>
                        <option value="registration_rc">Registration Certificate (RC)</option>
                        <option value="insurance">Commercial Insurance</option>
                        <option value="fitness">Fitness Certificate</option>
                        <option value="national_permit">National / State Permit</option>
                        <option value="pollution_puc">Pollution Certificate (PUC)</option>
                        <option value="road_tax">Road Tax Token</option>
                        <option value="other">Other Document</option>
                      </>
                    )}
                    {targetType === 'driver' && (
                      <>
                        <option value="license">Commercial Driving License</option>
                        <option value="medical_fitness">Medical Fitness Certificate</option>
                        <option value="police_verification">Police Verification Clearance</option>
                        <option value="id_proof">National ID (Aadhaar / Passport)</option>
                      </>
                    )}
                    {targetType === 'company' && (
                      <>
                        <option value="incorporation">Certificate of Incorporation</option>
                        <option value="gst_certificate">GST Registration Certificate</option>
                        <option value="pan_card">Company PAN Card</option>
                        <option value="trade_license">Municipal Trade License</option>
                        <option value="insurance_policy">Corporate Liability Insurance</option>
                        <option value="other">Other Statutory Document</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Document Number</label>
                  <input
                    type="text"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value.toUpperCase())}
                    required
                    placeholder="e.g. MH-12-RC-88123"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Issue Date & Expiry Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-amber-700"
                  />
                </div>
              </div>

              {/* File Attachment with 2 MB Limit */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Upload Scanned Document (Max 2 MB, PDF / JPG / PNG)
                </label>
                <div className="mt-1 flex justify-center px-4 pt-4 pb-4 border-2 border-slate-200 border-dashed rounded-2xl hover:border-teal-400 transition bg-slate-50/50">
                  <div className="space-y-1 text-center">
                    <UploadCloud className="mx-auto h-7 w-7 text-slate-400" />
                    <div className="flex text-xs text-slate-600 justify-center">
                      <label className="relative cursor-pointer bg-transparent rounded-md font-bold text-teal-600 hover:text-teal-500">
                        <span>Browse local file</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    {file ? (
                      <p className="text-[11px] font-bold text-teal-700 mt-1">
                        {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-400">PDF, PNG, JPG up to 2MB</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadMutation.isPending}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {uploadMutation.isPending ? 'Uploading...' : 'Save & Archive Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
