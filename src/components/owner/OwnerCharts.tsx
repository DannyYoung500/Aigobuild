import { useState } from 'react';
import type { DailySeriesPoint } from '../../ownerTypes';

export function MonochromeAreaChart({
  data,
  height = 176,
  primaryLabel = 'Count',
  secondaryLabel,
  emptyMessage = 'No recorded events in this date window.',
}: {
  data: DailySeriesPoint[];
  height?: number;
  primaryLabel?: string;
  secondaryLabel?: string;
  emptyMessage?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const totalPrimary = data.reduce((s, d) => s + d.count, 0);
  const totalSecondary = data.reduce((s, d) => s + (d.secondaryCount ?? 0), 0);

  if (data.length === 0 || (totalPrimary === 0 && totalSecondary === 0)) {
    return (
      <div
        style={{ height }}
        className="w-full rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center text-center px-4"
      >
        <p className="text-xs text-zinc-500">{emptyMessage}</p>
        <p className="text-[11px] text-zinc-400 dark:text-zinc-600 mt-1">
          Charts populate strictly from recorded database events.
        </p>
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => d.count + (secondaryLabel ? d.secondaryCount ?? 0 : 0))
  );
  const width = 640;
  const padX = 28;
  const padTop = 16;
  const padBottom = 26;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const points = data.map((d, idx) => {
    const x = padX + (data.length === 1 ? chartW / 2 : (idx / (data.length - 1)) * chartW);
    const y = padTop + chartH - (d.count / maxVal) * chartH;
    const secY = secondaryLabel
      ? padTop + chartH - ((d.secondaryCount ?? 0) / maxVal) * chartH
      : null;
    return { x, y, secY, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`;

  const secLinePath = secondaryLabel
    ? points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${(p.secY ?? padTop + chartH).toFixed(1)}`)
        .join(' ')
    : null;

  const gridLevels = [0, 0.5, 1];
  const labelIndexes =
    data.length <= 7
      ? data.map((_, i) => i)
      : [0, Math.floor((data.length - 1) / 2), data.length - 1];

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <div className="flex items-center justify-between gap-2 mb-2 text-[11px] text-zinc-500">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-[2px] bg-[#09090b] dark:bg-[#fafafa] inline-block" />
            <span>{primaryLabel}</span>
            <span className="font-mono tabular-nums text-[#09090b] dark:text-[#fafafa]">
              {totalPrimary.toLocaleString()}
            </span>
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-[2px] bg-zinc-400 dark:bg-zinc-500 inline-block" />
              <span>{secondaryLabel}</span>
              <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                {totalSecondary.toLocaleString()}
              </span>
            </span>
          )}
        </div>
        {activePoint && (
          <span className="font-mono tabular-nums text-[#09090b] dark:text-[#fafafa]">
            {activePoint.label} · {activePoint.count}
            {secondaryLabel ? ` / ${activePoint.secondaryCount ?? 0}` : ''}
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label={`${primaryLabel} trend chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="aigo-mono-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridLevels.map((lvl) => {
          const y = padTop + chartH - lvl * chartH;
          const val = Math.round(lvl * maxVal);
          return (
            <g key={lvl}>
              <line
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={lvl === 0 ? 0.18 : 0.08}
                strokeWidth="1"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-zinc-400 dark:fill-zinc-600 text-[9px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#aigo-mono-area)" className="text-[#09090b] dark:text-[#fafafa]" />
        <path
          d={linePath}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="text-[#09090b] dark:text-[#fafafa]"
        />
        {secLinePath && (
          <path
            d={secLinePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            className="text-zinc-400 dark:text-zinc-500"
          />
        )}

        {labelIndexes.map((idx) => {
          const p = points[idx];
          if (!p) return null;
          return (
            <text
              key={idx}
              x={p.x}
              y={height - 6}
              textAnchor={idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle'}
              className="fill-zinc-400 dark:fill-zinc-500 text-[9.5px] font-mono"
            >
              {p.label}
            </text>
          );
        })}

        {points.map((p, idx) => (
          <g key={p.date}>
            <rect
              x={p.x - Math.max(8, chartW / Math.max(1, data.length) / 2)}
              y={padTop}
              width={Math.max(16, chartW / Math.max(1, data.length))}
              height={chartH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
            {hoverIdx === idx && (
              <>
                <line
                  x1={p.x}
                  x2={p.x}
                  y1={padTop}
                  y2={padTop + chartH}
                  stroke="currentColor"
                  strokeOpacity="0.22"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="3.5"
                  className="fill-[#09090b] dark:fill-[#fafafa]"
                />
              </>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function MonochromeBarChart({
  data,
  height = 160,
  emptyMessage = 'No data available yet.',
}: {
  data: DailySeriesPoint[];
  height?: number;
  emptyMessage?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);

  if (data.length === 0 || total === 0) {
    return (
      <div
        style={{ height }}
        className="w-full rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-center px-4"
      >
        <p className="text-xs text-zinc-500">{emptyMessage}</p>
      </div>
    );
  }

  const active = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-zinc-500 min-h-[16px]">
        <span className="font-mono tabular-nums">{total.toLocaleString()} total</span>
        {active && (
          <span className="font-mono tabular-nums text-[#09090b] dark:text-[#fafafa]">
            {active.label} · {active.count}
          </span>
        )}
      </div>
      <div
        style={{ height }}
        className="flex items-end gap-[3px] pt-2 pb-1 border-b border-zinc-200 dark:border-zinc-800"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {data.map((d, idx) => {
          const pct = Math.max(d.count > 0 ? 6 : 2, (d.count / maxVal) * 100);
          return (
            <button
              key={d.date}
              type="button"
              onMouseEnter={() => setHoverIdx(idx)}
              onFocus={() => setHoverIdx(idx)}
              aria-label={`${d.label}: ${d.count}`}
              className="flex-1 h-full flex items-end group focus:outline-none"
            >
              <span
                style={{ height: `${pct}%` }}
                className={`w-full rounded-t-[2px] transition-opacity ${
                  d.count > 0
                    ? 'bg-[#09090b] dark:bg-[#fafafa] group-hover:opacity-75'
                    : 'bg-zinc-200 dark:bg-zinc-800/70'
                }`}
              />
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 dark:text-zinc-500">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}
