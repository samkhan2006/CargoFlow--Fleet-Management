import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { subscriptionsApi } from '../../api/services';
import type { Invoice } from '../../types';
import {
  Check, ArrowRight, CheckCircle2, ShieldCheck,
  Receipt, Printer, X, Sparkles
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { CardSkeleton, TableSkeleton } from '../../components/common/Skeleton';

export const SubscriptionPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annually'>('monthly');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const { data: plans = [], isLoading: plansLoading } = useQuery({
    queryKey: ['subscriptionPlans'],
    queryFn: subscriptionsApi.getPlans,
  });

  const { data: currentSub, isLoading: subLoading } = useQuery({
    queryKey: ['currentSubscription'],
    queryFn: subscriptionsApi.getCurrentSubscription,
  });

  const { data: invoices = [], isLoading: invoicesLoading } = useQuery({
    queryKey: ['invoices'],
    queryFn: subscriptionsApi.getInvoices,
  });

  const upgradeMutation = useMutation({
    mutationFn: (tier: string) =>
      subscriptionsApi.upgradeSubscription({
        plan_tier: tier,
        billing_cycle: billingCycle,
        gateway: 'sandbox',
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['currentSubscription'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      addToast('success', data.message || 'Subscription successfully updated in Sandbox Mode.');
    },
    onError: (err: any) => {
      addToast('error', err.response?.data?.detail || 'Failed to update subscription tier.');
    },
  });

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="text-center space-y-2">
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200">
          PLANS & USAGE ENTITLEMENTS
        </span>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Flexible Fleet Automation SaaS
        </h1>
        <p className="text-sm text-slate-500 max-w-lg mx-auto">
          Scale effortlessly from a single commercial truck to regional enterprise logistics operations.
        </p>

        {/* Sandbox Notice Banner */}
        <div className="pt-2 flex justify-center">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
            <ShieldCheck className="h-4 w-4 text-amber-600" />
            <span>
              <strong>Sandbox Billing Mode:</strong> Instant plan switching with zero real credit card charges.
            </span>
          </div>
        </div>

        {/* Monthly / Annual Toggle */}
        <div className="pt-4 flex items-center justify-center space-x-3">
          <span className={`text-xs font-bold ${billingCycle === 'monthly' ? 'text-slate-900' : 'text-slate-400'}`}>
            Monthly Billing
          </span>
          <button
            onClick={() => setBillingCycle(billingCycle === 'monthly' ? 'annually' : 'monthly')}
            className="w-12 h-6 bg-slate-900 rounded-full p-1 transition flex items-center"
            aria-label="Toggle billing cycle"
          >
            <div
              className={`w-4 h-4 rounded-full bg-blue-500 transition transform ${
                billingCycle === 'annually' ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
          <span className={`text-xs font-bold ${billingCycle === 'annually' ? 'text-slate-900' : 'text-slate-400'}`}>
            Annual Billing <span className="text-blue-600 font-extrabold">(Save ~17%)</span>
          </span>
        </div>
      </div>

      {/* Current Active Plan Usage Meters */}
      {subLoading ? (
        <CardSkeleton />
      ) : currentSub && (
        <div className="bg-white rounded-3xl p-6 border-2 border-slate-900 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Current Plan</span>
              <div className="text-2xl font-extrabold text-slate-900 flex items-center space-x-2">
                <span>{currentSub.plan.name}</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                  {currentSub.status}
                </span>
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              Billing Cycle: <strong className="text-slate-900 capitalize">{currentSub.billing_cycle}</strong>
              <div className="mt-0.5 text-slate-400">
                Renews on: {new Date(currentSub.end_date).toLocaleDateString()}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Vehicle Fleet Limit</span>
                <span className="font-bold">
                  {currentSub.usage.vehicles.used} / {currentSub.usage.vehicles.limit} Trucks
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      (currentSub.usage.vehicles.used / (currentSub.usage.vehicles.limit || 1)) * 100,
                      100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Driver Profiles Limit</span>
                <span className="font-bold">
                  {currentSub.usage.drivers.used} / {currentSub.usage.drivers.limit} Drivers
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-2 rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      (currentSub.usage.drivers.used / (currentSub.usage.drivers.limit || 1)) * 100,
                      100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Staff User Seats</span>
                <span className="font-bold">
                  {currentSub.usage.users.used} / {currentSub.usage.users.limit} Users
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-purple-600 h-2 rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      (currentSub.usage.users.used / (currentSub.usage.users.limit || 1)) * 100,
                      100
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Plan Tiers Comparison Cards */}
      {plansLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <CardSkeleton /><CardSkeleton /><CardSkeleton /><CardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {plans.map((plan) => {
            const isCurrent = currentSub?.plan?.id === plan.id;
            const price = billingCycle === 'annually' ? plan.price_annually : plan.price_monthly;

            return (
              <div
                key={plan.id}
                className={`bg-white rounded-3xl p-6 border transition flex flex-col justify-between ${
                  isCurrent
                    ? 'border-2 border-blue-600 shadow-lg'
                    : 'border-slate-200/80 shadow-xs hover:border-slate-300'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-lg text-slate-900">{plan.name}</h3>
                    {plan.tier === 'pro' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white uppercase tracking-wider flex items-center space-x-1">
                        <Sparkles className="h-3 w-3" />
                        <span>POPULAR</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-3xl font-extrabold text-slate-900">
                      ₹{Number(price).toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold ml-1">
                      /{billingCycle === 'annually' ? 'year' : 'month'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 min-h-[32px]">{plan.description}</p>

                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-700">
                    <div className="flex items-center space-x-2">
                      <Check className="h-4 w-4 text-blue-600 flex-shrink-0" />
                      <span>Up to <strong>{plan.max_vehicles} Trucks</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check className="h-4 w-4 text-blue-600 flex-shrink-0" />
                      <span>Up to <strong>{plan.max_drivers} Drivers</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check className="h-4 w-4 text-blue-600 flex-shrink-0" />
                      <span>Up to <strong>{plan.max_users} Staff Seats</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check
                        className={`h-4 w-4 flex-shrink-0 ${
                          plan.has_live_tracking ? 'text-blue-600' : 'text-slate-300'
                        }`}
                      />
                      <span className={plan.has_live_tracking ? '' : 'text-slate-400 line-through'}>
                        Live GPS Telemetry
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check
                        className={`h-4 w-4 flex-shrink-0 ${
                          plan.has_advanced_analytics ? 'text-blue-600' : 'text-slate-300'
                        }`}
                      />
                      <span className={plan.has_advanced_analytics ? '' : 'text-slate-400 line-through'}>
                        Advanced Financial Reports
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-6">
                  <button
                    disabled={isCurrent || upgradeMutation.isPending}
                    onClick={() => upgradeMutation.mutate(plan.tier)}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 ${
                      isCurrent
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : plan.tier === 'pro'
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {isCurrent ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Active Plan</span>
                      </>
                    ) : (
                      <>
                        <span>{upgradeMutation.isPending ? 'Activating...' : `Select ${plan.name}`}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Invoices and Billing History */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Billing History & Invoices</h2>
            <p className="text-xs text-slate-500">Verified payment receipts with idempotency audit</p>
          </div>
          <span className="text-xs text-slate-400 font-medium">Click row for tax receipt</span>
        </div>

        {invoicesLoading ? (
          <TableSkeleton rows={4} columns={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
                <tr>
                  <th className="px-6 py-4">Invoice #</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Amount</th>
                  <th className="px-6 py-4">Gateway</th>
                  <th className="px-6 py-4">Transaction ID</th>
                  <th className="px-6 py-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-slate-400">
                      No billing invoices generated yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv: Invoice) => (
                    <tr
                      key={inv.id}
                      onClick={() => setSelectedInvoice(inv)}
                      className="hover:bg-slate-50/70 transition cursor-pointer"
                    >
                      <td className="px-6 py-4 font-mono font-bold text-teal-700 flex items-center space-x-1.5">
                        <Receipt className="h-3.5 w-3.5 text-slate-400" />
                        <span>{inv.invoice_number}</span>
                      </td>
                      <td className="px-6 py-4">{new Date(inv.created_at).toLocaleDateString()}</td>
                      <td className="px-6 py-4 font-bold text-slate-900">
                        ₹{parseFloat(String(inv.amount)).toLocaleString('en-IN')}
                      </td>
                      <td className="px-6 py-4 capitalize font-medium">{inv.payment_gateway}</td>
                      <td className="px-6 py-4 font-mono text-slate-400">{inv.transaction_id || '—'}</td>
                      <td className="px-6 py-4 text-right">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invoice Detail Receipt Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-6 relative">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-teal-50 text-teal-700 rounded-xl">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Tax Invoice {selectedInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-slate-400">CargoFlow Platform Subscription</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Receipt Summary Grid */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Invoice Date:</span>
                <p className="font-bold text-slate-800">
                  {new Date(selectedInvoice.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Payment Status:</span>
                <p className="font-bold text-emerald-600 uppercase flex items-center space-x-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{selectedInvoice.status}</span>
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Gateway:</span>
                <p className="font-bold text-slate-800 capitalize">
                  {selectedInvoice.payment_gateway} (Sandbox)
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Transaction ID:</span>
                <p className="font-mono font-semibold text-slate-700 truncate">
                  {selectedInvoice.transaction_id || 'DEMO-TX-001'}
                </p>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="border border-slate-100 rounded-2xl overflow-hidden text-xs">
              <div className="bg-slate-50 px-4 py-2 font-bold text-slate-500 uppercase flex justify-between">
                <span>Description</span>
                <span>Amount (INR)</span>
              </div>
              <div className="p-4 space-y-3">
                <div className="flex justify-between font-medium text-slate-700">
                  <span>Fleet Management SaaS Subscription</span>
                  <span>₹{parseFloat(String(selectedInvoice.amount)).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-slate-400 text-[11px]">
                  <span>CGST + SGST (18% inclusive)</span>
                  <span>₹{(parseFloat(String(selectedInvoice.amount)) * 0.18).toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex justify-between font-extrabold text-sm text-slate-900">
                  <span>Total Paid</span>
                  <span className="text-teal-700">
                    ₹{parseFloat(String(selectedInvoice.amount)).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition flex items-center space-x-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};