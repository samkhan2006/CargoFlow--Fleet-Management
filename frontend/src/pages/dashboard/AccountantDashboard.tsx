import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financialApi } from '../../api/services';
import { Download, Check, X } from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';

export const AccountantDashboard: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: analytics } = useQuery({
    queryKey: ['financialAnalytics'],
    queryFn: financialApi.getAnalytics,
  });

  const { data: pendingExpenses = [] } = useQuery({
    queryKey: ['expenses', 'submitted'],
    queryFn: () => financialApi.getExpenses({ status: 'submitted' }),
  });

  const approveMutation = useMutation({
    mutationFn: financialApi.approveExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['financialAnalytics'] });
      alert('Expense approved successfully.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financialApi.rejectExpense(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['financialAnalytics'] });
      alert('Expense rejected.');
    },
  });

  const [isExporting, setIsExporting] = React.useState(false);

  const handleExportCSV = async () => {
    try {
      setIsExporting(true);
      await financialApi.exportExpensesCSV();
    } catch {
      alert('Failed to export expenses CSV. Please verify authentication.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleReject = (id: string) => {
    const reason = prompt('Please enter rejection reason:');
    if (reason) {
      rejectMutation.mutate({ id, reason });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Financial & Accounts Ledger</h1>
          <p className="text-sm text-slate-500">Trip profitability, operating costs, and driver expense approvals.</p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleExportCSV}
            disabled={isExporting}
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4 mr-1.5" />
            {isExporting ? 'Exporting...' : 'Export Expense CSV'}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Gross Revenue</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            ₹{analytics?.total_revenue?.toLocaleString('en-IN') || '0'}
          </div>
          <div className="text-xs text-slate-400 mt-1">All trip freights & invoices</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Operating Expenses</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            ₹{analytics?.total_expenses?.toLocaleString('en-IN') || '0'}
          </div>
          <div className="text-xs text-slate-400 mt-1">Fuel, tolls, repairs & allowance</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Net Profit Margin</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {analytics?.profit_margin_percent || 0}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Net: <span className="font-bold text-slate-800">₹{analytics?.net_profit?.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">Fleet Cost Per KM</div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">
            ₹{analytics?.cost_per_km || 0} / km
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Over {analytics?.total_distance_km?.toLocaleString('en-IN')} total km
          </div>
        </div>
      </div>

      {/* Expense Categories Chart */}
      {analytics?.category_breakdown && analytics.category_breakdown.length > 0 && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-1">Cost Breakdown by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Diesel fuel, FASTag tolls, allowances, and workshop maintenance</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.category_breakdown}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="amount" fill="#ef4444" radius={[8, 8, 0, 0]} name="Amount (₹)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Pending Expense Approvals Queue */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Pending Driver Expense Approvals</h2>
            <p className="text-xs text-slate-500">Review, verify and approve en-route reimbursement requests</p>
          </div>
          <span className="px-3 py-1 bg-amber-50 text-amber-800 text-xs font-bold rounded-full border border-amber-200">
            {pendingExpenses.length} Awaiting Approval
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">Expense ID</th>
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Category</th>
                <th className="px-6 py-3.5">Vehicle & Driver</th>
                <th className="px-6 py-3.5">Amount (₹)</th>
                <th className="px-6 py-3.5">Notes</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {pendingExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No pending expense approvals! All submitted claims have been processed.
                  </td>
                </tr>
              ) : (
                pendingExpenses.map((exp: any) => (
                  <tr key={exp.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-4 font-mono font-bold text-slate-900">{exp.expense_number}</td>
                    <td className="px-6 py-4">{exp.expense_date}</td>
                    <td className="px-6 py-4 font-semibold text-teal-700">{exp.category_name}</td>
                    <td className="px-6 py-4">
                      <div className="font-mono">{exp.vehicle_registration || '—'}</div>
                      <div className="text-[11px] text-slate-400">{exp.driver_name || '—'}</div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      ₹{parseFloat(exp.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-4 max-w-xs truncate text-slate-500">
                      {exp.description || '—'}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => approveMutation.mutate(exp.id)}
                        className="inline-flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs"
                      >
                        <Check className="h-3.5 w-3.5 mr-1" />
                        Approve
                      </button>
                      <button
                        onClick={() => handleReject(exp.id)}
                        className="inline-flex items-center px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-bold transition border border-red-200"
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Reject
                      </button>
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
