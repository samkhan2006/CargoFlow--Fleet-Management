import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { documentsApi } from '../../api/services';
import { Truck, Users, Building, Search } from 'lucide-react';

export const DocumentsPage: React.FC = () => {
  const [daysWindow, setDaysWindow] = useState(30);
  const [search, setSearch] = useState('');

  const { data: expiring = [], isLoading } = useQuery({
    queryKey: ['expiringDocuments', daysWindow],
    queryFn: () => documentsApi.getExpiringDocuments(daysWindow),
  });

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

        <div className="flex items-center space-x-2">
          <span className="text-xs text-slate-500 font-semibold">Scan Window:</span>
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
    </div>
  );
};
