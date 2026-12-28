import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  Eraser,
  Pencil,
  Redo2,
  Send,
  Square,
  Undo2,
  X,
} from 'lucide-react';
import type { ScreenshotAttachment } from '../types';

export interface SelectedElementInfo {
  tag: string;
  selector: string;
  id: string;
  className: string;
  text: string;
  isLeafText?: boolean;
  src?: string;
  alt?: string;
  rect: { x: number; y: number; width: number; height: number };
  styles: {
    color: string;
    backgroundColor: string;
    fontSize: string;
    fontFamily: string;
    fontWeight?: string;
    lineHeight?: string;
    letterSpacing?: string;
    textAlign?: string;
    padding: string;
    margin?: string;
    borderRadius?: string;
    display?: string;
    flexDirection?: string;
    justifyContent?: string;
    alignItems?: string;
    gap?: string;
    objectFit?: string;
  };
}

type Tool = 'rect' | 'arrow' | 'pen';

interface Stroke {
  tool: Tool;
  points: Array<{ x: number; y: number }>;
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  if (stroke.points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = '#ef4444';
  ctx.fillStyle = '#ef4444';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const start = stroke.points[0];
  const end = stroke.points[stroke.points.length - 1];

  if (stroke.tool === 'rect') {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.10)';
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  } else if (stroke.tool === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLen = 16;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle - Math.PI / 6),
      end.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      end.x - headLen * Math.cos(angle + Math.PI / 6),
      end.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function VisualEditModal({
  screenshot,
  selectedElement,
  onSendEdit,
  onClose,
}: {
  screenshot: ScreenshotAttachment;
  selectedElement?: SelectedElementInfo | null;
  onSendEdit: (payload: {
    prompt: string;
    annotatedScreenshot: ScreenshotAttachment;
    element?: SelectedElementInfo | null;
  }) => void;
  onClose: () => void;
}) {
  const [tool, setTool] = useState<Tool>('rect');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const [draftStroke, setDraftStroke] = useState<Stroke | null>(null);
  const [instruction, setInstruction] = useState(
    selectedElement ? `Modify <${selectedElement.tag}> (${selectedElement.selector}): ` : ''
  );
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setImgEl(img);
    img.src = screenshot.dataUrl;
  }, [screenshot.dataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    canvas.width = imgEl.naturalWidth || screenshot.width;
    canvas.height = imgEl.naturalHeight || screenshot.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);

    // Highlight selected element rect softly when available
    if (selectedElement && screenshot.width > 0 && screenshot.height > 0) {
      const sx = canvas.width / screenshot.width;
      const sy = canvas.height / screenshot.height;
      ctx.save();
      ctx.strokeStyle = '#fafafa';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2.5;
      ctx.strokeRect(
        selectedElement.rect.x * sx,
        selectedElement.rect.y * sy,
        selectedElement.rect.width * sx,
        selectedElement.rect.height * sy
      );
      ctx.restore();
    }

    for (const s of strokes) drawStroke(ctx, s);
    if (draftStroke) drawStroke(ctx, draftStroke);
  }, [imgEl, strokes, draftStroke, selectedElement, screenshot.width, screenshot.height]);

  const toCanvasPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasPoint(e);
    setDraftStroke({ tool, points: [pt, pt] });
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!draftStroke) return;
    const pt = toCanvasPoint(e);
    setDraftStroke((prev) => {
      if (!prev) return null;
      if (prev.tool === 'pen') {
        return { ...prev, points: [...prev.points, pt] };
      }
      return { ...prev, points: [prev.points[0], pt] };
    });
  };

  const handlePointerUp = () => {
    if (!draftStroke) return;
    setStrokes((prev) => [...prev, draftStroke]);
    setRedoStack([]);
    setDraftStroke(null);
  };

  const handleUndo = () => {
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setStrokes((s) => [...s, last]);
      return prev.slice(0, -1);
    });
  };

  const handleSubmit = () => {
    const text = instruction.trim();
    const canvas = canvasRef.current;
    if (!text || !canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const annotatedShot: ScreenshotAttachment = {
      ...screenshot,
      id: `shot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      label: strokes.length > 0 ? `Annotated: ${screenshot.label}` : screenshot.label,
      dataUrl,
      mimeType: 'image/png',
      annotated: strokes.length > 0 || Boolean(selectedElement),
      createdAt: Date.now(),
    };
    const elementDetails = selectedElement
      ? `\n\nSelected element:\n- Tag: <${selectedElement.tag}>\n- Selector: ${selectedElement.selector}\n- Size: ${selectedElement.rect.width}×${selectedElement.rect.height}px\n- Text: "${selectedElement.text}"\n- Computed: color=${selectedElement.styles.color}, bg=${selectedElement.styles.backgroundColor}, fontSize=${selectedElement.styles.fontSize}`
      : '';
    onSendEdit({
      prompt: `${text}${elementDetails}`,
      annotatedScreenshot: annotatedShot,
      element: selectedElement,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visual edit and annotation studio"
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 aigo-fade-in"
    >
      <div className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-zinc-800 bg-[#0d0d10] text-[#fafafa] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Toolbar */}
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-sm font-semibold mr-2">Visual Edit</h3>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-900 border border-zinc-800">
              {([
                { id: 'rect', label: 'Rectangle', icon: Square },
                { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
                { id: 'pen', label: 'Highlight', icon: Pencil },
              ] as const).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTool(item.id)}
                    aria-label={item.label}
                    aria-pressed={tool === item.id}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      tool === item.id
                        ? 'bg-[#fafafa] text-[#09090b]'
                        : 'text-zinc-400 hover:text-[#fafafa]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              aria-label="Undo annotation"
              className="h-8 w-8 rounded-lg border border-zinc-800 inline-flex items-center justify-center hover:bg-zinc-800 disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              aria-label="Redo annotation"
              className="h-8 w-8 rounded-lg border border-zinc-800 inline-flex items-center justify-center hover:bg-zinc-800 disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStrokes([]);
                setRedoStack([]);
              }}
              disabled={strokes.length === 0}
              aria-label="Clear annotations"
              className="h-8 px-2.5 rounded-lg border border-zinc-800 text-xs inline-flex items-center gap-1.5 hover:bg-zinc-800 disabled:opacity-35"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close visual editor"
            className="h-8 w-8 rounded-lg border border-zinc-700 inline-flex items-center justify-center hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Annotation Canvas + Selected Element Info */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 min-h-0 overflow-auto p-4 bg-[#09090b] flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="max-w-full max-h-[62vh] rounded-xl border border-zinc-800 cursor-crosshair touch-none"
            />
          </div>

          {selectedElement && (
            <aside className="lg:w-64 border-t lg:border-t-0 lg:border-l border-zinc-800 bg-[#111113] p-4 space-y-2.5 text-xs overflow-y-auto shrink-0">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Selected element
              </p>
              <div className="space-y-1.5">
                <p className="font-mono text-zinc-100 break-all">&lt;{selectedElement.tag}&gt;</p>
                <p className="font-mono text-[11px] text-zinc-400 break-all">
                  {selectedElement.selector}
                </p>
                {selectedElement.text && (
                  <p className="text-zinc-300 line-clamp-3">&ldquo;{selectedElement.text}&rdquo;</p>
                )}
              </div>
              <div className="pt-2 border-t border-zinc-800 space-y-1 text-[11px] text-zinc-400 tabular-nums">
                <p>Size: {selectedElement.rect.width}×{selectedElement.rect.height}px</p>
                <p>Font: {selectedElement.styles.fontSize}</p>
                <p>Color: {selectedElement.styles.color}</p>
              </div>
            </aside>
          )}
        </div>

        {/* Instruction Composer */}
        <div className="px-4 py-3 border-t border-zinc-800 bg-[#111113] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && instruction.trim()) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Describe what AigoBuild should change in the marked area..."
            aria-label="Visual edit instruction"
            className="flex-1 h-10 px-3.5 rounded-xl border border-zinc-700 bg-[#09090b] text-sm text-[#fafafa] placeholder:text-zinc-500 outline-none focus:border-zinc-400"
          />
          <button
            type="button"
            disabled={!instruction.trim()}
            onClick={handleSubmit}
            className="h-10 px-4 rounded-xl bg-[#fafafa] text-[#09090b] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-zinc-200 disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Send to AI
          </button>
        </div>
      </div>
    </div>
  );
}
