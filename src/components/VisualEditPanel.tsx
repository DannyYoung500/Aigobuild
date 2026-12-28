import { useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { SelectedElementInfo } from './VisualEditModal';
import {
  isTransparentColor,
  parsePxNumber,
  rgbToHex,
  type ElementStylePatch,
  type VisualElementEdit,
} from '../utils/visualEdits';

type PanelTab = 'content' | 'style' | 'layout';

const FONT_WEIGHTS = [
  { value: '400', label: 'Normal' },
  { value: '500', label: 'Medium' },
  { value: '600', label: 'Semibold' },
  { value: '700', label: 'Bold' },
];

const FONT_FAMILIES = [
  { value: '', label: 'Inherit' },
  { value: 'system-ui, -apple-system, sans-serif', label: 'System Sans' },
  { value: 'Inter, system-ui, sans-serif', label: 'Inter' },
  { value: 'Georgia, serif', label: 'Serif' },
  { value: 'ui-monospace, SFMono-Regular, monospace', label: 'Monospace' },
];

const DISPLAY_OPTIONS = ['block', 'flex', 'inline-flex', 'grid', 'inline-block', 'none'];
const FLEX_DIR_OPTIONS = ['row', 'column', 'row-reverse', 'column-reverse'];
const JUSTIFY_OPTIONS = ['flex-start', 'center', 'flex-end', 'space-between', 'space-around'];
const ALIGN_OPTIONS = ['stretch', 'flex-start', 'center', 'flex-end'];
const OBJECT_FIT_OPTIONS = ['cover', 'contain', 'fill', 'scale-down', 'none'];

export function VisualEditPanel({
  element,
  hasSavedOverride,
  onLivePatch,
  onApply,
  onResetOverride,
  onAskAi,
  onClose,
}: {
  element: SelectedElementInfo;
  hasSavedOverride: boolean;
  onLivePatch: (patch: {
    selector: string;
    text?: string;
    src?: string;
    alt?: string;
    styles: ElementStylePatch;
  }) => void;
  onApply: (edit: VisualElementEdit) => void;
  onResetOverride: (selector: string) => void;
  onAskAi: (element: SelectedElementInfo) => void;
  onClose: () => void;
}) {
  const isImage = element.tag.toLowerCase() === 'img';
  const [tab, setTab] = useState<PanelTab>('content');

  const initialColor = useMemo(() => rgbToHex(element.styles.color), [element.styles.color]);
  const initialBgTransparent = useMemo(
    () => isTransparentColor(element.styles.backgroundColor),
    [element.styles.backgroundColor]
  );
  const initialBg = useMemo(
    () => (initialBgTransparent ? '' : rgbToHex(element.styles.backgroundColor)),
    [element.styles.backgroundColor, initialBgTransparent]
  );
  const initialFontSize = useMemo(
    () => String(Math.round(parsePxNumber(element.styles.fontSize, 16))),
    [element.styles.fontSize]
  );
  const initialWeight = useMemo(() => {
    const raw = element.styles.fontWeight || '400';
    return ['400', '500', '600', '700'].includes(raw) ? raw : '400';
  }, [element.styles.fontWeight]);
  const initialAlign = useMemo(() => {
    const raw = (element.styles.textAlign || 'left').toLowerCase();
    return raw === 'center' || raw === 'right' ? raw : 'left';
  }, [element.styles.textAlign]);
  const initialRadius = useMemo(
    () => String(Math.max(0, Math.round(parsePxNumber(element.styles.borderRadius, 0)))),
    [element.styles.borderRadius]
  );

  // Content state
  const [text, setText] = useState(element.text);
  const [imgSrc, setImgSrc] = useState(element.src || '');
  const [imgAlt, setImgAlt] = useState(element.alt || '');
  const [objectFit, setObjectFit] = useState(element.styles.objectFit || 'cover');

  // Style state
  const [color, setColor] = useState(initialColor);
  const [backgroundColor, setBackgroundColor] = useState(initialBg);
  const [fontSize, setFontSize] = useState(initialFontSize);
  const [fontWeight, setFontWeight] = useState(initialWeight);
  const [fontFamily, setFontFamily] = useState('');
  const [lineHeight, setLineHeight] = useState(element.styles.lineHeight || '');
  const [letterSpacing, setLetterSpacing] = useState(element.styles.letterSpacing || '');
  const [textAlign, setTextAlign] = useState(initialAlign);
  const [padding, setPadding] = useState(element.styles.padding || '0px');
  const [margin, setMargin] = useState(element.styles.margin || '0px');
  const [borderRadius, setBorderRadius] = useState(initialRadius);

  // Layout state
  const [display, setDisplay] = useState(element.styles.display || 'block');
  const [flexDirection, setFlexDirection] = useState(element.styles.flexDirection || 'row');
  const [justifyContent, setJustifyContent] = useState(element.styles.justifyContent || 'flex-start');
  const [alignItems, setAlignItems] = useState(element.styles.alignItems || 'stretch');
  const [gap, setGap] = useState(element.styles.gap || '0px');

  const [dirtyStyles, setDirtyStyles] = useState<ElementStylePatch>({});
  const textDirty = !isImage && element.isLeafText !== false && text.trim() !== element.text.trim();
  const imgSrcDirty = isImage && imgSrc.trim() !== (element.src || '').trim();
  const imgAltDirty = isImage && imgAlt.trim() !== (element.alt || '').trim();
  const hasChanges = textDirty || imgSrcDirty || imgAltDirty || Object.keys(dirtyStyles).length > 0;

  const updateStyle = (key: keyof ElementStylePatch, value: string) => {
    setDirtyStyles((prev) => ({ ...prev, [key]: value }));
    onLivePatch({ selector: element.selector, styles: { [key]: value } });
  };

  const handleTextChange = (nextText: string) => {
    setText(nextText);
    if (element.isLeafText !== false) {
      onLivePatch({ selector: element.selector, text: nextText, styles: {} });
    }
  };

  const handleImgChange = (nextSrc: string, nextAlt: string) => {
    setImgSrc(nextSrc);
    setImgAlt(nextAlt);
    onLivePatch({ selector: element.selector, src: nextSrc, alt: nextAlt, styles: {} });
  };

  const handleApply = () => {
    onApply({
      selector: element.selector,
      tag: element.tag,
      id: element.id || undefined,
      originalText: element.text,
      newText: textDirty ? text : undefined,
      isLeafText: element.isLeafText,
      originalSrc: isImage ? element.src : undefined,
      newSrc: imgSrcDirty ? imgSrc : undefined,
      newAlt: imgAltDirty ? imgAlt : undefined,
      styles: dirtyStyles,
    });
  };

  return (
    <aside
      aria-label="Design Canvas element inspector"
      className="w-72 max-w-[92vw] h-full border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] flex flex-col shrink-0 z-20"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[#09090b] dark:text-[#fafafa]">
              &lt;{element.tag}&gt;
            </span>
            <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
              {element.rect.width}×{element.rect.height}
            </span>
          </div>
          <p className="text-[10px] font-mono text-zinc-500 truncate mt-1" title={element.selector}>
            {element.selector}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Design Canvas inspector"
          className="p-1 rounded-md text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Inspector sections" className="grid grid-cols-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        {(['content', 'style', 'layout'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`h-8 text-[11px] font-medium capitalize border-b-2 transition-colors ${
              tab === t
                ? 'border-[#09090b] dark:border-[#fafafa] text-[#09090b] dark:text-[#fafafa]'
                : 'border-transparent text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {tab === 'content' && (
          <>
            {isImage ? (
              <section className="space-y-3">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  <ImageIcon className="w-3 h-3" />
                  Image source
                </div>
                <label className="space-y-1 block">
                  <span className="text-[11px] text-zinc-500">Image URL or relative path</span>
                  <input
                    type="text"
                    value={imgSrc}
                    onChange={(e) => handleImgChange(e.target.value, imgAlt)}
                    placeholder="https://... or ./hero.png"
                    className="w-full h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[11px] text-zinc-500">Alt description</span>
                  <input
                    type="text"
                    value={imgAlt}
                    onChange={(e) => handleImgChange(imgSrc, e.target.value)}
                    placeholder="Describe this image"
                    className="w-full h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[11px] text-zinc-500">Object fit</span>
                  <select
                    value={objectFit}
                    onChange={(e) => {
                      setObjectFit(e.target.value);
                      updateStyle('objectFit', e.target.value);
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                  >
                    {OBJECT_FIT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
              </section>
            ) : (
              <section className="space-y-2">
                <label htmlFor="ve-text" className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Text content
                </label>
                {element.isLeafText === false ? (
                  <p className="text-[11px] text-zinc-500 leading-relaxed bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2.5">
                    This container holds nested elements. Click an inner heading, paragraph, link, or button to edit text directly.
                  </p>
                ) : (
                  <textarea
                    id="ve-text"
                    rows={4}
                    value={text}
                    onChange={(e) => handleTextChange(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs focus:outline-none focus:border-zinc-500 resize-y"
                  />
                )}
              </section>
            )}

            <section className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-900">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Quick colors</p>
              <label className="space-y-1 block">
                <span className="text-[11px] text-zinc-500">Text color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Text color picker"
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      updateStyle('color', e.target.value);
                    }}
                    className="h-8 w-9 rounded border border-zinc-200 dark:border-zinc-800 bg-transparent cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      if (/^#[0-9a-f]{3,6}$/i.test(e.target.value.trim())) {
                        updateStyle('color', e.target.value.trim());
                      }
                    }}
                    className="flex-1 h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </div>
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] text-zinc-500">Background</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Background color picker"
                    value={backgroundColor || '#ffffff'}
                    onChange={(e) => {
                      setBackgroundColor(e.target.value);
                      updateStyle('backgroundColor', e.target.value);
                    }}
                    className="h-8 w-9 rounded border border-zinc-200 dark:border-zinc-800 bg-transparent cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={backgroundColor}
                    placeholder="transparent"
                    onChange={(e) => {
                      setBackgroundColor(e.target.value);
                      const val = e.target.value.trim();
                      if (val === 'transparent' || /^#[0-9a-f]{3,6}$/i.test(val)) {
                        updateStyle('backgroundColor', val);
                      }
                    }}
                    className="flex-1 h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </div>
              </label>
            </section>
          </>
        )}

        {tab === 'style' && (
          <>
            <section className="space-y-2.5">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Typography</p>
              <label className="space-y-1 block">
                <span className="text-[11px] text-zinc-500">Font family</span>
                <select
                  value={fontFamily}
                  onChange={(e) => {
                    setFontFamily(e.target.value);
                    if (e.target.value) updateStyle('fontFamily', e.target.value);
                  }}
                  className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs"
                >
                  {FONT_FAMILIES.map((f) => (
                    <option key={f.label} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Size (px)</span>
                  <input
                    type="number"
                    min={8}
                    max={144}
                    value={fontSize}
                    onChange={(e) => {
                      setFontSize(e.target.value);
                      if (e.target.value) updateStyle('fontSize', `${e.target.value}px`);
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Weight</span>
                  <select
                    value={fontWeight}
                    onChange={(e) => {
                      setFontWeight(e.target.value);
                      updateStyle('fontWeight', e.target.value);
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs"
                  >
                    {FONT_WEIGHTS.map((w) => (
                      <option key={w.value} value={w.value}>{w.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Line height</span>
                  <input
                    type="text"
                    value={lineHeight}
                    placeholder="1.5"
                    onChange={(e) => {
                      setLineHeight(e.target.value);
                      if (e.target.value.trim()) updateStyle('lineHeight', e.target.value.trim());
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Tracking</span>
                  <input
                    type="text"
                    value={letterSpacing}
                    placeholder="-0.02em"
                    onChange={(e) => {
                      setLetterSpacing(e.target.value);
                      if (e.target.value.trim()) updateStyle('letterSpacing', e.target.value.trim());
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </label>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-zinc-500 block">Align</span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  {([
                    { id: 'left', icon: AlignLeft, label: 'Align left' },
                    { id: 'center', icon: AlignCenter, label: 'Align center' },
                    { id: 'right', icon: AlignRight, label: 'Align right' },
                  ] as const).map((a) => {
                    const Icon = a.icon;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-label={a.label}
                        aria-pressed={textAlign === a.id}
                        onClick={() => {
                          setTextAlign(a.id);
                          updateStyle('textAlign', a.id);
                        }}
                        className={`h-7 rounded flex items-center justify-center transition-colors ${
                          textAlign === a.id
                            ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                            : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-900">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Radius</p>
              <label className="space-y-1 block">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>Border radius</span>
                  <span className="font-mono tabular-nums">{borderRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={64}
                  value={Math.min(64, Number(borderRadius) || 0)}
                  onChange={(e) => {
                    setBorderRadius(e.target.value);
                    updateStyle('borderRadius', `${e.target.value}px`);
                  }}
                  className="w-full accent-[#09090b] dark:accent-[#fafafa]"
                />
              </label>
            </section>
          </>
        )}

        {tab === 'layout' && (
          <>
            <section className="space-y-2.5">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Spacing</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Padding</span>
                  <input
                    type="text"
                    value={padding}
                    onChange={(e) => {
                      setPadding(e.target.value);
                      if (e.target.value.trim()) updateStyle('padding', e.target.value.trim());
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Margin</span>
                  <input
                    type="text"
                    value={margin}
                    onChange={(e) => {
                      setMargin(e.target.value);
                      if (e.target.value.trim()) updateStyle('margin', e.target.value.trim());
                    }}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                  />
                </label>
              </div>
            </section>

            <section className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-900">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Display & Flex</p>
              <label className="space-y-1 block">
                <span className="text-[11px] text-zinc-500">Display</span>
                <select
                  value={display}
                  onChange={(e) => {
                    setDisplay(e.target.value);
                    updateStyle('display', e.target.value);
                  }}
                  className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                >
                  {DISPLAY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </label>

              {(display === 'flex' || display === 'inline-flex' || display === 'grid') && (
                <>
                  {display !== 'grid' && (
                    <label className="space-y-1 block">
                      <span className="text-[11px] text-zinc-500">Direction</span>
                      <select
                        value={flexDirection}
                        onChange={(e) => {
                          setFlexDirection(e.target.value);
                          updateStyle('flexDirection', e.target.value);
                        }}
                        className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                      >
                        {FLEX_DIR_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-zinc-500">Justify content</span>
                    <select
                      value={justifyContent}
                      onChange={(e) => {
                        setJustifyContent(e.target.value);
                        updateStyle('justifyContent', e.target.value);
                      }}
                      className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                    >
                      {JUSTIFY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-zinc-500">Align items</span>
                    <select
                      value={alignItems}
                      onChange={(e) => {
                        setAlignItems(e.target.value);
                        updateStyle('alignItems', e.target.value);
                      }}
                      className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                    >
                      {ALIGN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-zinc-500">Gap</span>
                    <input
                      type="text"
                      value={gap}
                      placeholder="16px"
                      onChange={(e) => {
                        setGap(e.target.value);
                        if (e.target.value.trim()) updateStyle('gap', e.target.value.trim());
                      }}
                      className="w-full h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono"
                    />
                  </label>
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* Footer actions */}
      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2 shrink-0 bg-zinc-50/70 dark:bg-[#0b0b0e]">
        <button
          type="button"
          onClick={handleApply}
          disabled={!hasChanges}
          className="w-full h-9 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 transition-opacity"
        >
          <Check className="w-3.5 h-3.5" />
          Apply to code (0 AI calls)
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAskAi(element)}
            className="flex-1 h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <Sparkles className="w-3 h-3" />
            Ask AI / annotate
          </button>
          {hasSavedOverride && (
            <button
              type="button"
              onClick={() => onResetOverride(element.selector)}
              title="Reset saved visual overrides"
              aria-label="Reset saved visual overrides"
              className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
