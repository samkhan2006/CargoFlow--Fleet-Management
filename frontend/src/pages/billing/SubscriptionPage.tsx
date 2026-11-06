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
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-accent/10 text-accent border border-accent/20">
          PLANS & USAGE ENTITLEMENTS
        </span>
        <h1 className="text-3xl font-extrabold text-primary-text tracking-tight">
          Flexible Fleet Automation SaaS
        </h1>
        <p className="text-sm text-secondary-text max-w-lg mx-auto">
          Scale effortlessly from a single commercial truck to regional enterprise logistics operations.
        </p>

        {/* Sandbox Notice Banner */}
        <div className="pt-2 flex justify-center">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-medium">
            <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Sandbox Billing Mode:</strong> Instant plan switching with zero real credit card charges.
            </span>
          </div>
        </div>

        {/* Monthly / Annual Toggle */}
        <div className="pt-4 flex items-center justify-center space-x-3">
          <span className={`text-xs font-bold transition-colors ${billingCycle === 'monthly' ? 'text-primary-text' : 'text-secondary-text'}`}>
            Monthly Billing
          </span>
          <button
            onClick={() => setBillingCycle(billingCycle === 'monthly' ? 'annually' : 'monthly')}
            className="w-12 h-6 bg-surface border border-border-theme rounded-full p-0.5 transition flex items-center cursor-pointer shadow-xs"
            aria-label="Toggle billing cycle"
          >
            <div
              className={`w-4 h-4 rounded-full bg-accent transition transform ${
                billingCycle === 'annually' ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
          <span className={`text-xs font-bold transition-colors ${billingCycle === 'annually' ? 'text-primary-text' : 'text-secondary-text'}`}>
            Annual Billing <span className="text-accent font-extrabold">(Save ~17%)</span>
          </span>
        </div>
      </div>

      {/* Current Active Plan Usage Meters */}
      {subLoading ? (
        <CardSkeleton />
      ) : currentSub && (
        <div className="bg-surface rounded-3xl p-6 border border-border-theme shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border-theme">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-secondary-text">Current Plan</span>
              <div className="text-2xl font-extrabold text-primary-text flex items-center space-x-2">
                <span>{currentSub.plan.name}</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-accent/10 text-accent border border-accent/20 uppercase">
                  {currentSub.status}
                </span>
              </div>
            </div>
            <div className="text-right text-xs text-secondary-text">
              Billing Cycle: <strong className="text-primary-text capitalize">{currentSub.billing_cycle}</strong>
              <div className="mt-0.5 text-secondary-text">
                Renews on: {new Date(currentSub.end_date).toLocaleDateString()}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
            <div>
              <div className="flex justify-between text-xs font-semibold text-secondary-text mb-1">
                <span>Vehicle Fleet Limit</span>
                <span className="font-bold text-primary-text">
                  {currentSub.usage.vehicles.used} / {currentSub.usage.vehicles.limit} Trucks
                </span>
              </div>
              <div className="w-full bg-subtle h-2 rounded-full overflow-hidden border border-border-theme/40">
                <div
                  className="bg-accent h-2 rounded-full transition-all duration-500"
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
              <div className="flex justify-between text-xs font-semibold text-secondary-text mb-1">
                <span>Driver Profiles Limit</span>
                <span className="font-bold text-primary-text">
                  {currentSub.usage.drivers.used} / {currentSub.usage.drivers.limit} Drivers
                </span>
              </div>
              <div className="w-full bg-subtle h-2 rounded-full overflow-hidden border border-border-theme/40">
                <div
                  className="bg-indigo-500 h-2 rounded-full transition-all duration-500"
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
              <div className="flex justify-between text-xs font-semibold text-secondary-text mb-1">
                <span>Staff User Seats</span>
                <span className="font-bold text-primary-text">
                  {currentSub.usage.users.used} / {currentSub.usage.users.limit} Users
                </span>
              </div>
              <div className="w-full bg-subtle h-2 rounded-full overflow-hidden border border-border-theme/40">
                <div
                  className="bg-purple-500 h-2 rounded-full transition-all duration-500"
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
          {plans.filter((plan, idx, arr) => idx === arr.findIndex((p) => p.tier === plan.tier)).map((plan) => {
            const isCurrent = currentSub?.plan?.id === plan.id;
            const price = billingCycle === 'annually' ? plan.price_annually : plan.price_monthly;

            return (
              <div
                key={plan.id}
                className={`bg-surface rounded-3xl p-6 border transition flex flex-col justify-between ${
                  isCurrent
                    ? 'border-2 border-accent shadow-md bg-accent/[0.03] dark:bg-accent/[0.06]'
                    : 'border-border-theme shadow-xs hover:border-accent/40'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-lg text-primary-text">{plan.name}</h3>
                    {plan.tier === 'pro' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-accent text-white uppercase tracking-wider flex items-center space-x-1">
                        <Sparkles className="h-3 w-3" />
                        <span>POPULAR</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-3xl font-extrabold text-primary-text">
                      ₹{Number(price).toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-secondary-text font-semibold ml-1">
                      /{billingCycle === 'annually' ? 'year' : 'month'}
                    </span>
                  </div>

                  <p className="text-xs text-secondary-text min-h-[32px]">{plan.description}</p>

                  <div className="space-y-2 pt-2 border-t border-border-theme text-xs text-primary-text">
                    <div className="flex items-center space-x-2">
                      <Check className="h-4 w-4 text-accent flex-shrink-0" />
                      <span>Up to <strong>{plan.max_vehicles} Trucks</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check className="h-4 w-4 text-accent flex-shrink-0" />
                      <span>Up to <strong>{plan.max_drivers} Drivers</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check className="h-4 w-4 text-accent flex-shrink-0" />
                      <span>Up to <strong>{plan.max_users} Staff Seats</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check
                        className={`h-4 w-4 flex-shrink-0 ${
                          plan.has_live_tracking ? 'text-accent' : 'text-secondary-text/40'
                        }`}
                      />
                      <span className={plan.has_live_tracking ? '' : 'text-secondary-text/50 line-through'}>
                        Live GPS Telemetry
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Check
                        className={`h-4 w-4 flex-shrink-0 ${
                          plan.has_advanced_analytics ? 'text-accent' : 'text-secondary-text/40'
                        }`}
                      />
                      <span className={plan.has_advanced_analytics ? '' : 'text-secondary-text/50 line-through'}>
                        Advanced Financial Reports
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-6">
                  <button
                    disabled={isCurrent || upgradeMutation.isPending}
                    onClick={() => upgradeMutation.mutate(plan.tier)}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                      isCurrent
                        ? 'bg-subtle text-secondary-text cursor-not-allowed border border-border-theme'
                        : plan.tier === 'pro'
                        ? 'bg-accent hover:bg-accent/90 text-white shadow-md'
                        : 'bg-primary-text hover:opacity-90 text-surface'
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
      <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
        <div className="p-6 border-b border-border-theme flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-primary-text">Billing History & Invoices</h2>
            <p className="text-xs text-secondary-text">Verified payment receipts with idempotency audit</p>
          </div>
          <span className="text-xs text-secondary-text font-medium">Click row for tax receipt</span>
        </div>

        {invoicesLoading ? (
          <TableSkeleton rows={4} columns={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                <tr>
                  <th className="px-6 py-4">Invoice #</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Amount</th>
                  <th className="px-6 py-4">Gateway</th>
                  <th className="px-6 py-4">Transaction ID</th>
                  <th className="px-6 py-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-theme text-primary-text">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-secondary-text">
                      No billing invoices generated yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv: Invoice) => (
                    <tr
                      key={inv.id}
                      onClick={() => setSelectedInvoice(inv)}
                      className="hover:bg-subtle/50 transition cursor-pointer"
                    >
                      <td className="px-6 py-4 font-mono font-bold text-accent flex items-center space-x-1.5">
                        <Receipt className="h-3.5 w-3.5 text-secondary-text" />
                        <span>{inv.invoice_number}</span>
                      </td>
                      <td className="px-6 py-4 text-secondary-text">{new Date(inv.created_at).toLocaleDateString()}</td>
                      <td className="px-6 py-4 font-bold text-primary-text">
                        ₹{parseFloat(String(inv.amount)).toLocaleString('en-IN')}
                      </td>
                      <td className="px-6 py-4 capitalize font-medium text-secondary-text">{inv.payment_gateway}</td>
                      <td className="px-6 py-4 font-mono text-secondary-text">{inv.transaction_id || '—'}</td>
                      <td className="px-6 py-4 text-right">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 uppercase">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-surface rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-border-theme space-y-6 relative">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border-theme pb-4">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-accent/10 text-accent rounded-xl">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-primary-text">
                    Tax Invoice {selectedInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-secondary-text">CargoFlow Platform Subscription</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="p-1.5 text-secondary-text hover:text-primary-text hover:bg-subtle rounded-xl cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Receipt Summary Grid */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                <span className="text-secondary-text font-medium">Invoice Date:</span>
                <p className="font-bold text-primary-text">
                  {new Date(selectedInvoice.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                <span className="text-secondary-text font-medium">Payment Status:</span>
                <p className="font-bold text-emerald-600 dark:text-emerald-400 uppercase flex items-center space-x-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{selectedInvoice.status}</span>
                </p>
              </div>
              <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                <span className="text-secondary-text font-medium">Gateway:</span>
                <p className="font-bold text-primary-text capitalize">
                  {selectedInvoice.payment_gateway} (Sandbox)
                </p>
              </div>
              <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                <span className="text-secondary-text font-medium">Transaction ID:</span>
                <p className="font-mono font-semibold text-secondary-text truncate">
                  {selectedInvoice.transaction_id || 'DEMO-TX-001'}
                </p>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="border border-border-theme rounded-2xl overflow-hidden text-xs">
              <div className="bg-subtle px-4 py-2 font-bold text-secondary-text uppercase flex justify-between border-b border-border-theme">
                <span>Description</span>
                <span>Amount (INR)</span>
              </div>
              <div className="p-4 space-y-3 bg-surface">
                <div className="flex justify-between font-medium text-primary-text">
                  <span>Fleet Management SaaS Subscription</span>
                  <span>₹{parseFloat(String(selectedInvoice.amount)).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-secondary-text text-[11px]">
                  <span>CGST + SGST (18% inclusive)</span>
                  <span>₹{(parseFloat(String(selectedInvoice.amount)) * 0.18).toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-border-theme flex justify-between font-extrabold text-sm text-primary-text">
                  <span>Total Paid</span>
                  <span className="text-accent">
                    ₹{parseFloat(String(selectedInvoice.amount)).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-subtle hover:bg-border-theme text-primary-text transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-accent hover:bg-accent/90 text-white transition cursor-pointer"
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
