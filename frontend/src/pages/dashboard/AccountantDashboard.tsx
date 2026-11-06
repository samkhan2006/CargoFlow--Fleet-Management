import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financialApi } from '../../api/services';
import { Download, Check, X, DollarSign, TrendingUp, CreditCard, Activity, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { useTheme } from '../../context/ThemeContext';

export const AccountantDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const { isDark } = useTheme();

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

  const [isExporting, setIsExporting] = useState(false);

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

  const gridColor = isDark ? '#292438' : '#E8E4F2';
  const axisColor = isDark ? '#9691A8' : '#73718A';
  const barColor = isDark ? '#A78BFA' : '#6045E8';
  const tooltipBg = isDark ? '#15121F' : '#FFFFFF';
  const tooltipBorder = isDark ? '#292438' : '#E8E4F2';
  const tooltipTextColor = isDark ? '#F4F1FA' : '#171326';

  return (
    <div className="space-y-8">
      {/* Forma PageHeader */}
      <PageHeader
        tag="FINANCIAL LEDGER"
        title="Accounts & Operations Finance"
        description="Corridor freight revenue, operating costs, trip margins, and driver reimbursement audits."
        actions={
          <Button
            variant="secondary"
            onClick={handleExportCSV}
            isLoading={isExporting}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export Expense CSV
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Gross Revenue"
          value={`₹${analytics?.total_revenue?.toLocaleString('en-IN') || '0'}`}
          icon={<DollarSign className="h-5 w-5 text-accent-primary" />}
          badgeText="Trip freight & billing"
          badgeVariant="neutral"
        />

        <StatCard
          label="Operating Expenses"
          value={`₹${analytics?.total_expenses?.toLocaleString('en-IN') || '0'}`}
          icon={<CreditCard className="h-5 w-5 text-secondary-text" />}
          badgeText="Fuel, tolls & repairs"
          badgeVariant="neutral"
        />

        <StatCard
          label="Net Profit Margin"
          value={`${analytics?.profit_margin_percent || 0}%`}
          icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
          badgeText={`₹${analytics?.net_profit?.toLocaleString('en-IN') || '0'} net`}
          badgeVariant="success"
        />

        <StatCard
          label="Fleet Cost Per KM"
          value={`₹${analytics?.cost_per_km || 0} / km`}
          icon={<Activity className="h-5 w-5 text-accent-primary" />}
          badgeText={`${analytics?.total_distance_km?.toLocaleString('en-IN') || 0} km total`}
          badgeVariant="neutral"
        />
      </div>

      {/* Expense Categories Chart */}
      {analytics?.category_breakdown && analytics.category_breakdown.length > 0 && (
        <Card variant="default" padding="lg">
          <div className="mb-6">
            <h2 className="text-base font-bold text-primary-text tracking-tight">Cost Breakdown by Category</h2>
            <p className="text-xs text-secondary-text">Diesel fuel, FASTag tolls, allowances, and workshop maintenance</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.category_breakdown}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderRadius: '12px',
                    border: `1px solid ${tooltipBorder}`,
                    color: tooltipTextColor,
                    fontSize: '12px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.2)',
                  }}
                  itemStyle={{ color: tooltipTextColor }}
                />
                <Bar dataKey="amount" fill={barColor} radius={[8, 8, 0, 0]} name="Amount (₹)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Pending Expense Approvals Queue */}
      <Card variant="default" padding="none">
        <div className="p-6 border-b border-border-theme flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-primary-text tracking-tight">Pending Driver Reimbursement Claims</h2>
            <p className="text-xs text-secondary-text">Audit receipt details, route logs, and approve en-route reimbursement requests</p>
          </div>
          <Badge variant={pendingExpenses.length > 0 ? 'warning' : 'success'} size="sm">
            {pendingExpenses.length} Awaiting Approval
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle text-secondary-text uppercase font-bold tracking-wider text-[11px] border-b border-border-theme">
              <tr>
                <th className="px-6 py-4">Expense ID</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Vehicle & Driver</th>
                <th className="px-6 py-4">Amount (₹)</th>
                <th className="px-6 py-4">Description</th>
                <th className="px-6 py-4 text-right">Review Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-theme text-secondary-text">
              {pendingExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-secondary-text">
                    <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500 mb-2" />
                    All driver expenses have been audited and verified.
                  </td>
                </tr>
              ) : (
                pendingExpenses.map((exp: any) => (
                  <tr key={exp.id} className="hover:bg-subtle transition">
                    <td className="px-6 py-4 font-mono font-bold text-primary-text">{exp.expense_number}</td>
                    <td className="px-6 py-4 text-secondary-text font-medium">{exp.expense_date}</td>
                    <td className="px-6 py-4 font-semibold text-accent-primary">{exp.category_name}</td>
                    <td className="px-6 py-4">
                      <div className="font-mono font-bold text-primary-text">{exp.vehicle_registration || '—'}</div>
                      <div className="text-[11px] text-secondary-text">{exp.driver_name || '—'}</div>
                    </td>
                    <td className="px-6 py-4 font-extrabold text-primary-text">
                      ₹{parseFloat(exp.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-4 max-w-xs truncate text-secondary-text">
                      {exp.description || '—'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="primary"
                          size="xs"
                          onClick={() => approveMutation.mutate(exp.id)}
                          leftIcon={<Check className="h-3 w-3" />}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleReject(exp.id)}
                          leftIcon={<X className="h-3 w-3 text-rose-500" />}
                        >
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
