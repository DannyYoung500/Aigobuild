import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { OwnerBillingResponse } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ProviderLogo } from '../ProviderLogo';

function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

export function OwnerBillingView() {
  const [data, setData] = useState<OwnerBillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OwnerBillingResponse>('/api/owner/billing');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check billing provider.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Billing Administration</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Live revenue, subscriptions, payment history, failed charges, and refunds. No figures are fabricated.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {!loading && data && !data.connected && (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] p-8 sm:p-10 space-y-4">
          <div className="flex items-center gap-3">
            <ProviderLogo providerId="stripe" size={38} />
            <div>
              <h3 className="font-display text-base font-semibold">Live billing provider not connected</h3>
              <p className="text-xs text-zinc-500">Revenue, plan distribution, payments, and refunds remain inactive until connected.</p>
            </div>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
            {data.message || data.error}
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 text-xs">
            {['MRR / Revenue', 'Active subscriptions', 'Failed payments', 'Refunds'].map((label) => (
              <div key={label} className="rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-3">
                <p className="text-zinc-500">{label}</p>
                <p className="font-mono text-sm text-zinc-400 mt-1">Unavailable</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {data && data.connected && data.metrics && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
              <p className="text-xs text-zinc-500">Available balance</p>
              <p className="font-display text-xl font-semibold tabular-nums mt-1">
                {data.metrics.availableBalance[0]
                  ? formatMoney(data.metrics.availableBalance[0].amount, data.metrics.availableBalance[0].currency)
                  : '$0.00'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
              <p className="text-xs text-zinc-500">Active subscriptions</p>
              <p className="font-display text-xl font-semibold tabular-nums mt-1">{data.metrics.activeSubscriptions}</p>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
              <p className="text-xs text-zinc-500">Failed payments</p>
              <p className="font-display text-xl font-semibold tabular-nums mt-1">{data.metrics.failedPayments}</p>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
              <p className="text-xs text-zinc-500">Refunds</p>
              <p className="font-display text-xl font-semibold tabular-nums mt-1">{data.metrics.refundCount}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Subscriptions ({data.subscriptions.length})</h3>
              </div>
              {data.subscriptions.length === 0 ? (
                <p className="px-4 py-8 text-xs text-zinc-500 text-center">No subscriptions found.</p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Plan</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {data.subscriptions.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5 font-medium">{s.plan}</td>
                        <td className="px-4 py-2.5 capitalize text-zinc-500">{s.status}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatMoney(s.amount, s.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Recent payments ({data.charges.length})</h3>
              </div>
              {data.charges.length === 0 ? (
                <p className="px-4 py-8 text-xs text-zinc-500 text-center">No charges recorded.</p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Customer</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {data.charges.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 truncate max-w-[180px]">{c.email || c.id}</td>
                        <td className="px-4 py-2.5 capitalize text-zinc-500">{c.paid ? 'paid' : c.status}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatMoney(c.amount, c.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
