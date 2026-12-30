import { useState } from 'react';
import { Columns2, Download, Paperclip, X } from 'lucide-react';
import type { ScreenshotAttachment } from '../types';
import { triggerScreenshotDownload } from '../services/screenshotService';
import { buildScreenshotFilename, formatBytes } from '../utils/screenshotUtils';
import { RichSelect } from './RichSelect';

export function ScreenshotViewerModal({
  screenshot,
  compareWith,
  allScreenshots,
  projectName,
  onAttachToChat,
  onClose,
}: {
  screenshot: ScreenshotAttachment;
  compareWith?: ScreenshotAttachment | null;
  allScreenshots?: ScreenshotAttachment[];
  projectName: string;
  onAttachToChat?: (shot: ScreenshotAttachment) => void;
  onClose: () => void;
}) {
  const others = (allScreenshots ?? []).filter((s) => s.id !== screenshot.id && s.dataUrl);
  const [compareId, setCompareId] = useState<string>(compareWith?.id ?? '');
  const [sliderPos, setSliderPos] = useState(50);

  const selectedBefore = compareId
    ? others.find((s) => s.id === compareId) ?? compareWith ?? null
    : null;

  const handleDownload = () => {
    triggerScreenshotDownload(
      screenshot.dataUrl,
      buildScreenshotFilename(
        projectName,
        screenshot.viewport,
        screenshot.createdAt,
        Boolean(screenshot.annotated)
      )
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Screenshot: ${screenshot.label}`}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 aigo-fade-in"
    >
      <div className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-zinc-800 bg-[#0d0d10] text-[#fafafa] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-800 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold truncate">{screenshot.label}</h3>
            <p className="text-[11px] text-zinc-400 tabular-nums">
              {screenshot.viewport} · {screenshot.width}×{screenshot.height} ·{' '}
              {formatBytes(screenshot.sizeBytes)}
              {screenshot.storageBackend === 'supabase' ? ' · Supabase Storage' : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {others.length > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Columns2 className="w-3.5 h-3.5 shrink-0" />
                <RichSelect
                  ariaLabel="Compare with previous screenshot"
                  value={compareId}
                  onChange={setCompareId}
                  size="xs"
                  align="right"
                  triggerClassName="border-zinc-700 bg-zinc-900 text-zinc-100"
                  menuClassName="min-w-[200px]"
                  options={[
                    { value: '', label: 'Single view' },
                    ...others.map((s) => ({
                      value: s.id,
                      label: `Compare: ${s.label}`,
                    })),
                  ]}
                />
              </div>
            )}

            {onAttachToChat && (
              <button
                type="button"
                onClick={() => {
                  onAttachToChat(screenshot);
                  onClose();
                }}
                className="h-8 px-3 rounded-lg border border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-800 whitespace-nowrap"
              >
                <Paperclip className="w-3.5 h-3.5" />
                Attach
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="h-8 px-3 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-200 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close screenshot viewer"
              className="h-8 w-8 rounded-lg border border-zinc-700 inline-flex items-center justify-center hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Image / Before-After comparison body */}
        <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex items-center justify-center bg-[#09090b]">
          {selectedBefore ? (
            <div className="w-full max-w-4xl space-y-3">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Before: {selectedBefore.label}</span>
                <span>After: {screenshot.label}</span>
              </div>
              <div className="relative rounded-xl border border-zinc-800 overflow-hidden bg-zinc-950 select-none">
                <img
                  src={screenshot.dataUrl}
                  alt={`After: ${screenshot.label}`}
                  className="w-full block"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src={selectedBefore.dataUrl}
                    alt={`Before: ${selectedBefore.label}`}
                    className="w-full block"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="w-full accent-white cursor-ew-resize"
              />
            </div>
          ) : (
            <img
              src={screenshot.dataUrl}
              alt={screenshot.label}
              className="max-w-full max-h-[74vh] rounded-xl border border-zinc-800 object-contain shadow-2xl"
            />
          )}
        </div>
      </div>
    </div>
  );
}
