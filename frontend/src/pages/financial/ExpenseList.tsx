import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financialApi, fleetApi } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import type { Expense, Vehicle } from '../../types';
import { Plus, Download, Search, X } from 'lucide-react';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatDate } from '../../i18n';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';

export const ExpenseList: React.FC = () => {
  const { t } = useTranslation(['expenses', 'common']);
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const handleExportCSV = async () => {
    try {
      setIsExporting(true);
      await financialApi.exportExpensesCSV();
    } catch {
      error('Export Error', 'Failed to export expenses CSV. Please ensure you are authenticated.');
    } finally {
      setIsExporting(false);
    }
  };

  const [formData, setFormData] = useState({
    category: '',
    vehicle: '',
    amount: '',
    liters_fuel: '',
    expense_date: new Date().toISOString().split('T')[0],
    payment_method: 'fuel_card',
    description: '',
  });

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['expenses', statusFilter],
    queryFn: () => financialApi.getExpenses(statusFilter ? { status: statusFilter } : {}),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: financialApi.getCategories,
  });

  const { data: vehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: fleetApi.getVehicles,
  });

  const createMutation = useMutation({
    mutationFn: financialApi.createExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      setModalOpen(false);
      setFormData({
        category: '',
        vehicle: '',
        amount: '',
        liters_fuel: '',
        expense_date: new Date().toISOString().split('T')[0],
        payment_method: 'fuel_card',
        description: '',
      });
      success('Expense Recorded', 'Expense ledger entry logged successfully.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.response?.data?.detail || (err.response?.data && typeof err.response.data === 'object' ? Object.values(err.response.data).flat().join(' ') : 'Failed to submit expense.');
      error('Failed to submit expense', msg);
    },
  });

  const approveMutation = useMutation({
    mutationFn: financialApi.approveExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      success('Expense Approved', 'Expense item confirmed and approved for settlement.');
    },
    onError: (err: any) => {
      error('Approval failed', err.response?.data?.detail || 'Unauthorized or validation error.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financialApi.rejectExpense(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      success('Expense Rejected', 'Expense marked as rejected.');
    },
    onError: (err: any) => {
      error('Rejection failed', err.response?.data?.detail || 'Unauthorized or validation error.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      category: formData.category,
      amount: formData.amount,
      expense_date: formData.expense_date,
      payment_method: formData.payment_method,
      description: formData.description,
    };
    if (formData.vehicle) payload.vehicle = formData.vehicle;
    if (formData.liters_fuel) payload.liters_fuel = formData.liters_fuel;
    createMutation.mutate(payload);
  };

  const handleReject = (id: string) => {
    const reason = window.prompt('Rejection reason:');
    if (reason) rejectMutation.mutate({ id, reason });
  };

  const filteredExpenses = expenses.filter((e: Expense) => {
    const q = search.toLowerCase();
    return (
      e.expense_number.toLowerCase().includes(q) ||
      e.category_name.toLowerCase().includes(q) ||
      (e.vehicle_registration && e.vehicle_registration.toLowerCase().includes(q)) ||
      (e.driver_name && e.driver_name.toLowerCase().includes(q))
    );
  });

  const totalPages = Math.ceil(filteredExpenses.length / pageSize) || 1;
  const paginatedExpenses = filteredExpenses.slice((page - 1) * pageSize, page * pageSize);

  const canApprove = role === 'company_admin' || role === 'accountant' || role === 'superadmin';

  return (
    <div className="space-y-8">
      {/* Forma PageHeader */}
      <PageHeader
        tag="FINANCIAL LEDGER"
        title={t('expenses:expenses_title', 'Financials & Expenses')}
        description={t('expenses:expenses_subtitle', 'Corridor operating expenses, fuel logs, driver advances, and statutory toll disbursements.')}
        actions={
          <div className="flex items-center space-x-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              isLoading={isExporting}
              leftIcon={<Download className="h-4 w-4" />}
            >
              {isExporting ? t('common:loading') : t('common:export_csv')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setModalOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {t('expenses:log_expense', 'Log Expense')}
            </Button>
          </div>
        }
      />

      {/* Filter and Search */}
      <div className="bg-surface p-4 rounded-2xl border border-border-theme shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search expense, vehicle, driver..."
            className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text rounded-xl text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-auto px-3 py-2 bg-subtle border border-border-theme rounded-xl text-xs font-medium text-primary-text focus:ring-2 focus:ring-accent focus:outline-hidden"
        >
          <option value="">All Statuses</option>
          <option value="submitted">Submitted (Pending)</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="reimbursed">Reimbursed</option>
        </select>
      </div>

      {/* Expenses Table */}
      <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
              <tr>
                <th className="px-6 py-4">Expense ID</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Vehicle & Driver</th>
                <th className="px-6 py-4">Amount (₹)</th>
                <th className="px-6 py-4">Status</th>
                {canApprove && <th className="px-6 py-4 text-right">Approval</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-theme text-primary-text">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto" />
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-secondary-text">
                    No expense records found.
                  </td>
                </tr>
              ) : (
                paginatedExpenses.map((exp: Expense) => (
                  <tr key={exp.id} className="hover:bg-subtle/50 transition">
                    <td className="px-6 py-4 font-mono font-bold text-primary-text">{exp.expense_number}</td>
                    <td className="px-6 py-4 text-secondary-text">{formatDate(exp.expense_date)}</td>
                    <td className="px-6 py-4 font-semibold text-accent">
                      <div>{exp.category_name}</div>
                      {exp.liters_fuel && (
                        <div className="text-[11px] font-normal text-secondary-text font-mono">
                          {exp.liters_fuel} L Fuel
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-mono font-medium text-primary-text">{exp.vehicle_registration || '—'}</div>
                      <div className="text-[11px] text-secondary-text">{exp.driver_name || '—'}</div>
                    </td>
                    <td className="px-6 py-4 font-bold text-primary-text">
                      {formatCurrency(exp.amount)}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          exp.status === 'approved'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : exp.status === 'submitted'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                            : exp.status === 'rejected'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                            : 'bg-subtle text-secondary-text border border-border-theme'
                        }`}
                      >
                        {exp.status_display}
                      </span>
                    </td>
                    {canApprove && (
                      <td className="px-6 py-4 text-right space-x-2">
                        {exp.status === 'submitted' ? (
                          <>
                            <button
                              onClick={() => approveMutation.mutate(exp.id)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleReject(exp.id)}
                              className="px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-bold transition border border-rose-500/20 cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-secondary-text">Processed</span>
                        )}
                      </td>
                    )}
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
            totalCount={filteredExpenses.length}
            pageSize={pageSize}
            onPageChange={setPage}
            isLoading={isLoading}
          />
        </div>
      </div>

      {/* Add Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-border-theme">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <h3 className="font-bold text-base text-primary-text">Record Fleet Expense</h3>
              <button onClick={() => setModalOpen(false)} className="text-secondary-text hover:text-primary-text cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form className="space-y-3" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    required
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="">Select Category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-secondary-text">Vehicle</label>
                  <select
                    value={formData.vehicle}
                    onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="">Optional Vehicle...</option>
                    {vehicles.map((v: Vehicle) => (
                      <option key={v.id} value={v.id}>
                        {v.registration_number}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Amount (₹ INR)</label>
                  <input
                    type="number"
                    required
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="e.g. 5000"
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono font-bold focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Fuel Liters (If Diesel)</label>
                  <input
                    type="text"
                    value={formData.liters_fuel}
                    onChange={(e) => setFormData({ ...formData, liters_fuel: e.target.value })}
                    placeholder="e.g. 50"
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs font-mono focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-secondary-text">Date</label>
                  <input
                    type="date"
                    required
                    value={formData.expense_date}
                    onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary-text">Payment Method</label>
                  <select
                    value={formData.payment_method}
                    onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                  >
                    <option value="fuel_card">Fleet Fuel Card</option>
                    <option value="upi">UPI / FASTag</option>
                    <option value="cash">Cash In Hand</option>
                    <option value="bank_transfer">Bank Wire</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-secondary-text">Description / Vendor</label>
                <input
                  type="text"
                  placeholder="e.g. IOCL highway fueling Surat bypass"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 rounded-xl border border-border-theme bg-subtle text-primary-text text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
                />
              </div>

              <div className="flex space-x-2 pt-2 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-border-theme rounded-xl text-xs font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent/90 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {createMutation.isPending ? 'Saving...' : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
