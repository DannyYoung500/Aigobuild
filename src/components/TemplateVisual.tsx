import { useState } from 'react';
import type { TemplateItem } from '../types';

export function TemplateVisual({
  template,
  className = 'w-full aspect-[4/3]',
}: {
  template: TemplateItem;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (template.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-zinc-900 ${className}`}>
        <img
          src={template.imageUrl}
          alt={template.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-center p-6 ${className}`}
      aria-label={`${template.name} layout schematic`}
    >
      <svg viewBox="0 0 280 180" className="w-full h-full text-zinc-400 dark:text-zinc-600" fill="none">
        <rect x="8" y="8" width="264" height="164" rx="8" stroke="currentColor" strokeWidth="1" />
        <line x1="8" y1="30" x2="272" y2="30" stroke="currentColor" strokeWidth="1" />
        <circle cx="22" cy="19" r="3" fill="currentColor" />
        <circle cx="34" cy="19" r="3" fill="currentColor" opacity="0.5" />
        {template.schematic === 'editorial' && (
          <>
            <rect x="64" y="64" width="152" height="14" rx="3" fill="currentColor" opacity="0.7" />
            <rect x="84" y="88" width="112" height="6" rx="2" fill="currentColor" opacity="0.35" />
            <rect x="92" y="114" width="96" height="22" rx="4" stroke="currentColor" strokeWidth="1" />
          </>
        )}
        {template.schematic === 'console' && (
          <>
            <rect x="24" y="46" width="232" height="84" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="38" y="62" width="120" height="5" rx="2" fill="currentColor" opacity="0.5" />
            <rect x="38" y="76" width="170" height="5" rx="2" fill="currentColor" opacity="0.35" />
            <rect x="38" y="90" width="94" height="5" rx="2" fill="currentColor" opacity="0.45" />
            <rect x="38" y="104" width="144" height="5" rx="2" fill="currentColor" opacity="0.3" />
          </>
        )}
        {template.schematic === 'grid' && (
          <>
            <rect x="24" y="48" width="70" height="50" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="105" y="48" width="70" height="50" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="186" y="48" width="70" height="50" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="24" y="110" width="70" height="44" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="105" y="110" width="70" height="44" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="186" y="110" width="70" height="44" rx="4" stroke="currentColor" strokeWidth="1" />
          </>
        )}
        {(template.schematic === 'split' || template.schematic === 'columns' || template.schematic === 'catalog') && (
          <>
            <rect x="20" y="44" width="60" height="112" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="92" y="44" width="168" height="48" rx="4" stroke="currentColor" strokeWidth="1" />
            <rect x="92" y="104" width="168" height="52" rx="4" stroke="currentColor" strokeWidth="1" />
          </>
        )}
      </svg>
    </div>
  );
}
