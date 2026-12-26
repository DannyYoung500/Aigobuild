import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  requireReason = false,
  reasonPlaceholder = 'Provide an audit reason for this action',
  requireMatchText,
  requireMatchLabel,
  busy = false,
  error,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  requireMatchText?: string;
  requireMatchLabel?: string;
  busy?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (payload: { reason: string; matchText: string }) => void;
}) {
  const [reason, setReason] = useState('');
  const [matchText, setMatchText] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setMatchText('');
    }
  }, [open]);

  if (!open) return null;

  const reasonOk = !requireReason || reason.trim().length >= 3;
  const matchOk =
    !requireMatchText ||
    matchText.trim().toLowerCase() === requireMatchText.trim().toLowerCase();
  const canSubmit = reasonOk && matchOk && !busy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-confirm-title"
    >
      <button
        type="button"
        aria-label="Close confirmation dialog"
        onClick={onCancel}
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-zinc-700 dark:text-zinc-300" />
            <div>
              <h2 id="owner-confirm-title" className="font-display text-sm font-semibold text-[#09090b] dark:text-[#fafafa]">
                {title}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {requireReason && (
          <div className="space-y-1.5">
            <label htmlFor="owner-confirm-reason" className="text-xs font-medium block">
              Audit reason
            </label>
            <textarea
              id="owner-confirm-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs focus:outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
            />
          </div>
        )}

        {requireMatchText && (
          <div className="space-y-1.5">
            <label htmlFor="owner-confirm-match" className="text-xs font-medium block">
              {requireMatchLabel || `Type "${requireMatchText}" to confirm`}
            </label>
            <input
              id="owner-confirm-match"
              type="text"
              value={matchText}
              onChange={(e) => setMatchText(e.target.value)}
              placeholder={requireMatchText}
              className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono focus:outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
            />
          </div>
        )}

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => onConfirm({ reason: reason.trim(), matchText: matchText.trim() })}
            className={`h-9 px-4 rounded-lg text-xs font-semibold transition-opacity disabled:opacity-40 ${
              destructive
                ? 'bg-zinc-900 dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border border-red-500/60'
                : 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
            }`}
          >
            {busy ? 'Applying…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
