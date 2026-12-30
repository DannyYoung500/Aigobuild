import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Database,
  Image as ImageIcon,
  Layers,
  Loader2,
  PackagePlus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CreditPolicyRules,
  CreditPolicyStatus,
  CreditSpendingOrder,
  HostingPricingModel,
} from '../../billingTypes';
import { apiRequest } from '../../services/apiClient';
import { RichSelect } from '../RichSelect';

function StatusBadge({ status }: { status: CreditPolicyStatus }) {
  const styles =
    status === 'agreed'
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
      : status === 'proposed'
      ? 'border-violet-500/35 bg-violet-500/10 text-violet-300'
      : 'border-zinc-600 bg-zinc-800/80 text-zinc-300';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-medium uppercase tracking-[0.12em] ${styles}`}
    >
      {status}
    </span>
  );
}

function StatusSelect({
  value,
  onChange,
  ariaLabel,
}: {
  value: CreditPolicyStatus;
  onChange: (next: CreditPolicyStatus) => void;
  ariaLabel: string;
}) {
  return (
    <RichSelect
      ariaLabel={ariaLabel}
      value={value}
      onChange={(val) => onChange(val as CreditPolicyStatus)}
      size="xs"
      align="right"
      triggerClassName="border-zinc-700 bg-[#09090b] text-zinc-200 min-w-[104px]"
      options={[
        { value: 'agreed', label: 'AGREED', statusDot: 'online' },
        { value: 'proposed', label: 'PROPOSED', statusDot: 'muted' },
        { value: 'pending', label: 'PENDING', statusDot: 'offline' },
      ]}
    />
  );
}

function NumberField({
  label,
  value,
  onChange,
  hint,
  min = 0,
  max = 10000,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  hint?: string;
  min?: number;
  max?: number;
}) {
  return (
    <label className="space-y-1 text-xs block">
      <span className="text-zinc-400 block">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
        className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono tabular-nums text-[#fafafa] focus:outline-none focus:border-violet-500"
      />
      {hint && <span className="text-[11px] text-zinc-500 block">{hint}</span>}
    </label>
  );
}

function parseModelList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function OwnerCreditRulesPanel({ onSeeded }: { onSeeded?: () => void }) {
  const [policy, setPolicy] = useState<CreditPolicyRules | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seedingPlans, setSeedingPlans] = useState(false);
  const [seedingPacks, setSeedingPacks] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [freeModelsText, setFreeModelsText] = useState('');
  const [standardModelsText, setStandardModelsText] = useState('');
  const [advancedModelsText, setAdvancedModelsText] = useState('');

  const showFeedback = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => setFeedback((cur) => (cur?.text === text ? null : cur)), 6000);
  };

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ creditPolicy: CreditPolicyRules }>('/api/owner/billing/credit-rules');
      setPolicy(res.creditPolicy);
      setFreeModelsText(res.creditPolicy.modelTiers.freeModels.join(', '));
      setStandardModelsText(res.creditPolicy.modelTiers.standardModels.join(', '));
      setAdvancedModelsText(res.creditPolicy.modelTiers.advancedModels.join(', '));
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Unable to load credit policy rules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleSave = async () => {
    if (!policy) return;
    setSaving(true);
    try {
      const payload = {
        ...policy,
        modelTiers: {
          ...policy.modelTiers,
          freeModels: parseModelList(freeModelsText),
          standardModels: parseModelList(standardModelsText),
          advancedModels: parseModelList(advancedModelsText),
        },
      };
      const res = await apiRequest<{ creditPolicy: CreditPolicyRules }>('/api/owner/billing/credit-rules', {
        method: 'PATCH',
        body: payload,
      });
      setPolicy(res.creditPolicy);
      setFreeModelsText(res.creditPolicy.modelTiers.freeModels.join(', '));
      setStandardModelsText(res.creditPolicy.modelTiers.standardModels.join(', '));
      setAdvancedModelsText(res.creditPolicy.modelTiers.advancedModels.join(', '));
      showFeedback('ok', 'Credit rules saved. Live estimates and reservations now use these values.');
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Unable to save credit rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDraftPlans = async () => {
    setSeedingPlans(true);
    try {
      const res = await apiRequest<{ addedCount: number }>('/api/owner/billing/plans/seed-spec-drafts', {
        method: 'POST',
      });
      showFeedback(
        'ok',
        res.addedCount > 0
          ? `Loaded ${res.addedCount} spec plan(s) as unpublished drafts. Review pricing and margins before publishing.`
          : 'All spec draft plan slugs already exist — no live plans were overwritten.'
      );
      onSeeded?.();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Unable to load spec draft plans.');
    } finally {
      setSeedingPlans(false);
    }
  };

  const handleSeedDraftPacks = async () => {
    setSeedingPacks(true);
    try {
      const res = await apiRequest<{ addedCount: number }>('/api/owner/billing/credit-packages/seed-spec-drafts', {
        method: 'POST',
      });
      showFeedback(
        'ok',
        res.addedCount > 0
          ? `Loaded ${res.addedCount} proposed credit pack(s) as inactive drafts.`
          : 'All proposed credit packs already exist — no live packs were overwritten.'
      );
      onSeeded?.();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Unable to load proposed credit packs.');
    } finally {
      setSeedingPacks(false);
    }
  };

  if (loading && !policy) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-[#111113] p-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
        Loading credit policy rules…
      </div>
    );
  }

  if (!policy) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-[#111113] p-8 text-center text-xs text-zinc-400 space-y-3">
        <p>Credit policy rules could not be loaded.</p>
        <button
          type="button"
          onClick={() => void loadRules()}
          className="px-3.5 py-2 rounded-lg border border-zinc-700 text-zinc-200 hover:border-zinc-500"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Draft Seeders */}
      <div className="rounded-xl border border-zinc-800 bg-[#111113] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[#fafafa]">
              Credits, Pricing &amp; Platform Cost Rules
            </h3>
            <StatusBadge status="agreed" />
            <StatusBadge status="proposed" />
            <StatusBadge status="pending" />
          </div>
          <p className="text-xs text-zinc-400 max-w-2xl">
            Every rate below is server-authoritative and owner-editable. Proposed prices stay unpublished drafts until you explicitly validate margins and publish.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seedingPlans}
            onClick={() => void handleSeedDraftPlans()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 bg-[#09090b] text-xs font-medium text-zinc-200 hover:border-violet-500/60 disabled:opacity-50"
          >
            {seedingPlans ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5 text-violet-400" />}
            Load Spec Draft Plans
          </button>
          <button
            type="button"
            disabled={seedingPacks}
            onClick={() => void handleSeedDraftPacks()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 bg-[#09090b] text-xs font-medium text-zinc-200 hover:border-violet-500/60 disabled:opacity-50"
          >
            {seedingPacks ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PackagePlus className="w-3.5 h-3.5 text-violet-400" />}
            Load Proposed Credit Packs
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadRules()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-100 hover:border-zinc-600"
            aria-label="Reload credit rules"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Credit Rules
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
            feedback.kind === 'err'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.kind === 'ok' && <Check className="w-3.5 h-3.5 shrink-0" />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss feedback">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. Core Operations: Build / Edit / Chat / Fix Error */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Build Pricing */}
        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-[#fafafa]">Build Pricing (Hybrid)</h4>
                <StatusBadge status={policy.build.status} />
                <StatusBadge status={policy.build.pricingStatus} />
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                Pre-AI platform failures release reservations. After retry fails, approved build credits are charged.
              </p>
            </div>
            <StatusSelect
              ariaLabel="Build pricing status"
              value={policy.build.pricingStatus}
              onChange={(pricingStatus) => setPolicy({ ...policy, build: { ...policy.build, pricingStatus } })}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <NumberField
              label="Simple"
              value={policy.build.simple}
              onChange={(simple) => setPolicy({ ...policy, build: { ...policy.build, simple } })}
            />
            <NumberField
              label="Standard"
              value={policy.build.standard}
              onChange={(standard) => setPolicy({ ...policy, build: { ...policy.build, standard } })}
            />
            <NumberField
              label="Complex"
              value={policy.build.complex}
              onChange={(complex) => setPolicy({ ...policy, build: { ...policy.build, complex } })}
            />
            <NumberField
              label="Major Rebuild"
              value={policy.build.majorRebuild}
              onChange={(majorRebuild) => setPolicy({ ...policy, build: { ...policy.build, majorRebuild } })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-800/80 text-xs">
            <NumberField
              label="Included Free Retries"
              value={policy.build.includedRetries}
              max={5}
              onChange={(includedRetries) => setPolicy({ ...policy, build: { ...policy.build, includedRetries } })}
            />
            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policy.build.chargeOnFailedAttemptAfterRetry}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      build: { ...policy.build, chargeOnFailedAttemptAfterRetry: e.target.checked },
                    })
                  }
                />
                <span>Charge approved credits if final AI attempt fails</span>
              </label>
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policy.build.requireApprovalAboveBase}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      build: { ...policy.build, requireApprovalAboveBase: e.target.checked },
                    })
                  }
                />
                <span>Require approval above base scope</span>
              </label>
            </div>
          </div>
        </section>

        {/* Edit Pricing */}
        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-[#fafafa]">Edit Pricing (Hybrid)</h4>
                <StatusBadge status={policy.edit.status} />
                <StatusBadge status={policy.edit.pricingStatus} />
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                Failed edit charging defaults off until confirmed separately from full builds.
              </p>
            </div>
            <StatusSelect
              ariaLabel="Edit pricing status"
              value={policy.edit.pricingStatus}
              onChange={(pricingStatus) => setPolicy({ ...policy, edit: { ...policy.edit, pricingStatus } })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <NumberField
              label="Small Edit"
              value={policy.edit.small}
              onChange={(small) => setPolicy({ ...policy, edit: { ...policy.edit, small } })}
            />
            <NumberField
              label="Medium Edit"
              value={policy.edit.medium}
              onChange={(medium) => setPolicy({ ...policy, edit: { ...policy.edit, medium } })}
            />
            <NumberField
              label="Major Edit"
              value={policy.edit.major}
              onChange={(major) => setPolicy({ ...policy, edit: { ...policy.edit, major } })}
            />
          </div>
          <div className="space-y-2 pt-2 border-t border-zinc-800/80 text-xs">
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.edit.requireApprovalAboveBase}
                onChange={(e) =>
                  setPolicy({ ...policy, edit: { ...policy.edit, requireApprovalAboveBase: e.target.checked } })
                }
              />
              <span>Require customer approval above base edit cost</span>
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.edit.chargeFailedEdit}
                onChange={(e) =>
                  setPolicy({ ...policy, edit: { ...policy.edit, chargeFailedEdit: e.target.checked } })
                }
              />
              <span>Charge failed edit attempts (pending final decision)</span>
            </label>
          </div>
        </section>

        {/* AI Chat Pricing */}
        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-[#fafafa]">AI Chat Pricing (Per Completed Response)</h4>
                <StatusBadge status={policy.chat.status} />
                <StatusBadge status={policy.chat.pricingStatus} />
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                No double charge for internal retries. Agent tasks pause for explicit customer approval.
              </p>
            </div>
            <StatusSelect
              ariaLabel="Chat pricing status"
              value={policy.chat.pricingStatus}
              onChange={(pricingStatus) => setPolicy({ ...policy, chat: { ...policy.chat, pricingStatus } })}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <NumberField
              label="Simple"
              value={policy.chat.simple}
              onChange={(simple) => setPolicy({ ...policy, chat: { ...policy.chat, simple } })}
            />
            <NumberField
              label="Technical"
              value={policy.chat.technical}
              onChange={(technical) => setPolicy({ ...policy, chat: { ...policy.chat, technical } })}
            />
            <NumberField
              label="Explain"
              value={policy.chat.codeExplanation}
              onChange={(codeExplanation) => setPolicy({ ...policy, chat: { ...policy.chat, codeExplanation } })}
            />
            <NumberField
              label="Complex Code"
              value={policy.chat.complexCode}
              onChange={(complexCode) => setPolicy({ ...policy, chat: { ...policy.chat, complexCode } })}
            />
            <NumberField
              label="Large Analysis"
              value={policy.chat.largeAnalysis}
              onChange={(largeAnalysis) => setPolicy({ ...policy, chat: { ...policy.chat, largeAnalysis } })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 pt-2 border-t border-zinc-800/80 cursor-pointer">
            <input
              type="checkbox"
              checked={policy.chat.requireApprovalForAgent}
              onChange={(e) =>
                setPolicy({ ...policy, chat: { ...policy.chat, requireApprovalForAgent: e.target.checked } })
              }
            />
            <span>Require separate approval for advanced AI agent tasks</span>
          </label>
        </section>

        {/* Fix Error Pricing */}
        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-[#fafafa]">Fix Error Pricing &amp; Retries</h4>
                <StatusBadge status={policy.fixError.status} />
                <StatusBadge status={policy.fixError.pricingStatus} />
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                Includes 1 free automatic retry; charges approved credits only if final AI attempt fails.
              </p>
            </div>
            <StatusSelect
              ariaLabel="Fix error pricing status"
              value={policy.fixError.pricingStatus}
              onChange={(pricingStatus) => setPolicy({ ...policy, fixError: { ...policy.fixError, pricingStatus } })}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <NumberField
              label="Small Error"
              value={policy.fixError.small}
              onChange={(small) => setPolicy({ ...policy, fixError: { ...policy.fixError, small } })}
            />
            <NumberField
              label="Medium Error"
              value={policy.fixError.medium}
              onChange={(medium) => setPolicy({ ...policy, fixError: { ...policy.fixError, medium } })}
            />
            <NumberField
              label="Complex Error"
              value={policy.fixError.complex}
              onChange={(complex) => setPolicy({ ...policy, fixError: { ...policy.fixError, complex } })}
            />
            <NumberField
              label="Free Retries"
              value={policy.fixError.includedRetries}
              max={5}
              onChange={(includedRetries) => setPolicy({ ...policy, fixError: { ...policy.fixError, includedRetries } })}
            />
          </div>
          <div className="space-y-2 pt-2 border-t border-zinc-800/80 text-xs">
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.fixError.chargeOnFailedAttemptAfterRetry}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    fixError: { ...policy.fixError, chargeOnFailedAttemptAfterRetry: e.target.checked },
                  })
                }
              />
              <span>Charge approved credits if final AI fix attempt fails</span>
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.fixError.requireApprovalForMultiple}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    fixError: { ...policy.fixError, requireApprovalForMultiple: e.target.checked },
                  })
                }
              />
              <span>Estimate separately for multiple interconnected errors</span>
            </label>
          </div>
        </section>
      </div>

      {/* 2. AI Image Studio & AI Video Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-violet-400" />
              <h4 className="text-sm font-semibold text-[#fafafa]">AI Image Studio</h4>
              <StatusBadge status={policy.imageStudio.status} />
              <StatusBadge status={policy.imageStudio.pricingStatus} />
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.imageStudio.releaseOnFailure}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    imageStudio: { ...policy.imageStudio, releaseOnFailure: e.target.checked },
                  })
                }
              />
              Release on failure
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <NumberField
              label="Standard"
              value={policy.imageStudio.standard}
              onChange={(standard) => setPolicy({ ...policy, imageStudio: { ...policy.imageStudio, standard } })}
            />
            <NumberField
              label="High Quality"
              value={policy.imageStudio.highQuality}
              onChange={(highQuality) => setPolicy({ ...policy, imageStudio: { ...policy.imageStudio, highQuality } })}
            />
            <NumberField
              label="Premium"
              value={policy.imageStudio.premium}
              onChange={(premium) => setPolicy({ ...policy, imageStudio: { ...policy.imageStudio, premium } })}
            />
            <NumberField
              label="Upscale Add-on (+)"
              value={policy.imageStudio.upscaleAddon}
              onChange={(upscaleAddon) => setPolicy({ ...policy, imageStudio: { ...policy.imageStudio, upscaleAddon } })}
            />
            <NumberField
              label="Variation"
              value={policy.imageStudio.variation}
              onChange={(variation) => setPolicy({ ...policy, imageStudio: { ...policy.imageStudio, variation } })}
            />
            <NumberField
              label="BG Removal"
              value={policy.imageStudio.backgroundRemoval}
              onChange={(backgroundRemoval) =>
                setPolicy({ ...policy, imageStudio: { ...policy.imageStudio, backgroundRemoval } })
              }
            />
          </div>
          {policy.imageStudio.bundles.length > 0 && (
            <div className="rounded-lg border border-zinc-800/90 bg-[#09090b] overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-zinc-500 border-b border-zinc-800">
                  <tr>
                    <th className="px-3 py-2 font-medium">Proposed Bundle</th>
                    <th className="px-3 py-2 font-medium text-right">Images</th>
                    <th className="px-3 py-2 font-medium text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {policy.imageStudio.bundles.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 text-zinc-200">{b.name}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-400">{b.quantity}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-violet-300">{b.priceCredits} cr</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-violet-400" />
              <h4 className="text-sm font-semibold text-[#fafafa]">AI Video Studio</h4>
              <StatusBadge status={policy.videoStudio.status} />
              <StatusBadge status={policy.videoStudio.pricingStatus} />
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.videoStudio.releaseOnFailure}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    videoStudio: { ...policy.videoStudio, releaseOnFailure: e.target.checked },
                  })
                }
              />
              Release on failure
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <NumberField
              label="Basic · 5s"
              value={policy.videoStudio.basic5s}
              onChange={(basic5s) => setPolicy({ ...policy, videoStudio: { ...policy.videoStudio, basic5s } })}
            />
            <NumberField
              label="Basic · 10s"
              value={policy.videoStudio.basic10s}
              onChange={(basic10s) => setPolicy({ ...policy, videoStudio: { ...policy.videoStudio, basic10s } })}
            />
            <NumberField
              label="Standard · 5s"
              value={policy.videoStudio.standard5s}
              onChange={(standard5s) => setPolicy({ ...policy, videoStudio: { ...policy.videoStudio, standard5s } })}
            />
            <NumberField
              label="Standard · 10s"
              value={policy.videoStudio.standard10s}
              onChange={(standard10s) => setPolicy({ ...policy, videoStudio: { ...policy.videoStudio, standard10s } })}
            />
            <NumberField
              label="Premium · 5s"
              value={policy.videoStudio.premium5s}
              onChange={(premium5s) => setPolicy({ ...policy, videoStudio: { ...policy.videoStudio, premium5s } })}
            />
            <NumberField
              label="Premium · 10s"
              value={policy.videoStudio.premium10s}
              onChange={(premium10s) => setPolicy({ ...policy, videoStudio: { ...policy.videoStudio, premium10s } })}
            />
          </div>
          {policy.videoStudio.bundles.length > 0 && (
            <div className="rounded-lg border border-zinc-800/90 bg-[#09090b] overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-zinc-500 border-b border-zinc-800">
                  <tr>
                    <th className="px-3 py-2 font-medium">Proposed Bundle</th>
                    <th className="px-3 py-2 font-medium">Use</th>
                    <th className="px-3 py-2 font-medium text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {policy.videoStudio.bundles.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 text-zinc-200">{b.name}</td>
                      <td className="px-3 py-2 text-zinc-400">{b.intendedUse}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-violet-300">{b.credits} cr</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 3. Wallet Buckets, Model Tiers, Badge & Hosting */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-violet-400" />
              <h4 className="text-sm font-semibold text-[#fafafa]">Wallet Buckets &amp; Rollover</h4>
              <StatusBadge status={policy.wallet.status} />
            </div>
            <StatusSelect
              ariaLabel="Wallet policy status"
              value={policy.wallet.status}
              onChange={(status) => setPolicy({ ...policy, wallet: { ...policy.wallet, status } })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-400 block">Spending Order</span>
              <RichSelect
                ariaLabel="Credit spending order"
                value={policy.wallet.spendingOrder}
                onChange={(val) =>
                  setPolicy({
                    ...policy,
                    wallet: { ...policy.wallet, spendingOrder: val as CreditSpendingOrder },
                  })
                }
                size="md"
                triggerClassName="w-full border-zinc-700 bg-[#09090b] text-[#fafafa]"
                menuClassName="min-w-full"
                options={[
                  { value: 'subscription_first', label: 'Subscription credits first', description: 'Default monthly bucket priority' },
                  { value: 'purchased_first', label: 'Purchased credits first', description: 'Use top-up packs first' },
                  { value: 'expiring_soonest', label: 'Expiring soonest', description: 'Expiry-aware allocation' },
                ]}
              />
            </label>
            <NumberField
              label="Paid Rollover Months"
              value={policy.wallet.paidRolloverMonths}
              max={24}
              onChange={(paidRolloverMonths) =>
                setPolicy({ ...policy, wallet: { ...policy.wallet, paidRolloverMonths } })
              }
            />
            <label className="space-y-1">
              <span className="text-zinc-400 block">Purchased Credit Expiry (days, blank = pending)</span>
              <input
                type="number"
                min={1}
                max={3650}
                value={policy.wallet.purchasedCreditExpiryDays ?? ''}
                placeholder="No expiry set"
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    wallet: {
                      ...policy.wallet,
                      purchasedCreditExpiryDays: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono tabular-nums text-[#fafafa]"
              />
            </label>
            <NumberField
              label="Low-Credit Notice (%)"
              value={policy.wallet.lowCreditWarningPercent}
              min={5}
              max={99}
              onChange={(lowCreditWarningPercent) =>
                setPolicy({ ...policy, wallet: { ...policy.wallet, lowCreditWarningPercent } })
              }
            />
          </div>
          <div className="flex flex-wrap gap-4 pt-2 border-t border-zinc-800/80 text-xs">
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.wallet.separateBucketsEnabled}
                onChange={(e) =>
                  setPolicy({ ...policy, wallet: { ...policy.wallet, separateBucketsEnabled: e.target.checked } })
                }
              />
              <span>Track subscription &amp; purchased buckets separately</span>
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.wallet.freeRolloverAllowed}
                onChange={(e) =>
                  setPolicy({ ...policy, wallet: { ...policy.wallet, freeRolloverAllowed: e.target.checked } })
                }
              />
              <span>Allow Free plan rollover</span>
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-[#fafafa]">AI Model Tier Access</h4>
            <StatusBadge status="agreed" />
          </div>
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-zinc-400">Free tier models (comma-separated)</span>
              <input
                type="text"
                value={freeModelsText}
                onChange={(e) => setFreeModelsText(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-zinc-400">Standard tier models (Starter+)</span>
              <input
                type="text"
                value={standardModelsText}
                onChange={(e) => setStandardModelsText(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-zinc-400">Advanced tier models (Pro/Business+)</span>
              <input
                type="text"
                value={advancedModelsText}
                onChange={(e) => setAdvancedModelsText(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-zinc-100"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 pt-2 border-t border-zinc-800/80 cursor-pointer">
            <input
              type="checkbox"
              checked={policy.modelTiers.noSilentPaidFallbackForFree}
              onChange={(e) =>
                setPolicy({
                  ...policy,
                  modelTiers: { ...policy.modelTiers, noSilentPaidFallbackForFree: e.target.checked },
                })
              }
            />
            <span>Enforce strict block: no silent paid-model fallback for Free plans</span>
          </label>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h4 className="text-sm font-semibold text-[#fafafa]">Published-Site Badge (Server-Side)</h4>
              <StatusBadge status={policy.publishedBadge.status} />
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">
            Injected server-side into index.html during publish whenever the customer&apos;s plan requires a badge. Pro &amp; Business can remove it.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-400 block">Badge Text</span>
              <input
                type="text"
                value={policy.publishedBadge.text}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    publishedBadge: { ...policy.publishedBadge, text: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 text-zinc-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400 block">Corner Position</span>
              <RichSelect
                ariaLabel="Published badge corner position"
                value={policy.publishedBadge.position}
                onChange={(val) =>
                  setPolicy({
                    ...policy,
                    publishedBadge: {
                      ...policy.publishedBadge,
                      position: val as 'bottom-right' | 'bottom-left',
                    },
                  })
                }
                size="md"
                triggerClassName="w-full border-zinc-700 bg-[#09090b] text-zinc-100"
                options={[
                  { value: 'bottom-right', label: 'Bottom right' },
                  { value: 'bottom-left', label: 'Bottom left' },
                ]}
              />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-zinc-400 block">Destination URL</span>
              <input
                type="url"
                value={policy.publishedBadge.linkUrl}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    publishedBadge: { ...policy.publishedBadge, linkUrl: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-zinc-100"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 pt-2 border-t border-zinc-800/80 cursor-pointer">
            <input
              type="checkbox"
              checked={policy.publishedBadge.trackClickAnalytics}
              onChange={(e) =>
                setPolicy({
                  ...policy,
                  publishedBadge: { ...policy.publishedBadge, trackClickAnalytics: e.target.checked },
                })
              }
            />
            <span>Track badge click-to-signup analytics (proposed)</span>
          </label>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-zinc-400" />
              <h4 className="text-sm font-semibold text-[#fafafa]">Hosting &amp; Deployment Pricing</h4>
              <StatusBadge status={policy.hosting.status} />
            </div>
            <RichSelect
              ariaLabel="Hosting pricing status"
              value={policy.hosting.status}
              onChange={(val) =>
                setPolicy({
                  ...policy,
                  hosting: { ...policy.hosting, status: val as 'pending' | 'agreed' },
                })
              }
              size="xs"
              align="right"
              triggerClassName="border-zinc-700 bg-[#09090b] text-zinc-200 min-w-[100px]"
              options={[
                { value: 'pending', label: 'PENDING', statusDot: 'offline' },
                { value: 'agreed', label: 'AGREED', statusDot: 'online' },
              ]}
            />
          </div>
          <p className="text-[11px] text-zinc-500">
            Hosting and infrastructure costs remain strictly separate from AI credit balances until a final model is selected.
          </p>
          <label className="block space-y-1 text-xs">
            <span className="text-zinc-400">Pricing Model Candidate</span>
            <RichSelect
              ariaLabel="Pricing model candidate"
              value={policy.hosting.selectedModel}
              onChange={(val) =>
                setPolicy({
                  ...policy,
                  hosting: { ...policy.hosting, selectedModel: val as HostingPricingModel },
                })
              }
              size="md"
              triggerClassName="w-full border-zinc-700 bg-[#09090b] text-zinc-100"
              menuClassName="min-w-full"
              options={[
                { value: 'hybrid', label: 'Hybrid allowance + overages', description: 'Recommended infrastructure model' },
                { value: 'included_with_overage', label: 'Included in plan + overages', description: 'Bundled base quota' },
                { value: 'separate_subscription', label: 'Separate hosting subscription', description: 'Independent billing plan' },
                { value: 'pay_as_you_go', label: 'Pay as you go', description: 'Storage, bandwidth, compute' },
              ]}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-zinc-400">Decision Notes</span>
            <textarea
              rows={3}
              value={policy.hosting.notes}
              onChange={(e) =>
                setPolicy({ ...policy, hosting: { ...policy.hosting, notes: e.target.value } })
              }
              placeholder="Record quotas, overage rates, custom-domain decisions…"
              className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 text-zinc-100"
            />
          </label>
        </section>
      </div>
    </div>
  );
}
