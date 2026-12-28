/**
 * The teacher's sketch canvas, docked beside the board. Students see it live while
 * "Live for students" is on. Lumina can draw into it, and the finished sketch can be
 * placed on the board as a picture (double-click the picture to edit it again).
 */
import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ImagePlus, Loader2, Maximize2, Minimize2, Radio, Sparkles, X } from 'lucide-react';
import type { DiagramLayout, DiagramSpec } from '@shared/types';
import { diagramToSketch } from '@shared/diagram/toExcalidraw';
import { t } from '../../i18n';
import type { SketchCanvasHandle } from './SketchCanvas';
import { said } from '../../utils/said';

const SketchCanvas = lazy(() => import('./SketchCanvas'));

export interface SketchPanelHandle {
  /** Draws a laid-out diagram into the middle of the sketch, as editable parts. */
  insertDiagram(layout: DiagramLayout): boolean;
}

interface Props {
  lang: 'el' | 'en';
  live: boolean;
  initialElements: unknown[];
  subject: string;
  roomCode: string;
  /** Set when the sketch was reopened from a picture on the board. */
  editingImage: boolean;
  onLiveChange: (live: boolean) => void;
  onElementsChange: (elements: unknown[]) => void;
  onPlace: (png: { dataUrl: string; width: number; height: number }, elements: unknown[]) => void;
  onClose: () => void;
  onNotice: (text: string) => void;
}

export const SketchPanel = forwardRef<SketchPanelHandle, Props>(function SketchPanel(
  { lang, live, initialElements, subject, roomCode, editingImage, onLiveChange, onElementsChange, onPlace, onClose, onNotice },
  ref
) {
  const canvasRef = useRef<SketchCanvasHandle>(null);
  const [expanded, setExpanded] = useState(false);
  const [ask, setAsk] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [ready, setReady] = useState(false);
  const [initial] = useState(initialElements);

  const insert = (layout: DiagramLayout): boolean => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const parts = diagramToSketch(layout, { style: 'sketch', groupId: `lumina-${Math.random().toString(36).slice(2, 9)}` });
    return canvas.insertSkeletons(parts, { width: layout.width, height: layout.height }) > 0;
  };

  useImperativeHandle(ref, () => ({ insertDiagram: insert }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && expanded) setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const askLumina = async () => {
    const request = ask.trim();
    if (!request || asking) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch('/api/ai/diagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request, subject, roomCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        spec?: DiagramSpec | null;
        layout?: DiagramLayout | null;
        reply?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || t('Couldn’t draw the diagram.'));
      if (data.layout && insert(data.layout)) {
        setAsk('');
      } else {
        setAskError(data.reply || t('Couldn’t draw the diagram.'));
      }
    } catch (err) {
      setAskError(said(err, t('Couldn’t draw the diagram.')));
    } finally {
      setAsking(false);
    }
  };

  const place = async () => {
    const canvas = canvasRef.current;
    if (!canvas || placing) return;
    const elements = canvas.getElements();
    if (!elements.length) {
      onNotice(t('Draw something first.'));
      return;
    }
    setPlacing(true);
    try {
      const png = await canvas.exportPng(1600);
      if (png) onPlace(png, elements);
    } catch {
      onNotice(t('Couldn’t make a picture of the sketch.'));
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div
      className={`absolute inset-y-0 right-0 z-[45] flex flex-col border-l border-slate-200 bg-white shadow-2xl ${
        expanded ? 'left-0' : 'w-full sm:w-[min(760px,62%)]'
      }`}
      data-testid="sketch-panel"
      role="region"
      aria-label={t('Sketch')}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <span className="text-sm font-semibold text-slate-800">{editingImage ? t('Editing a sketch from the board') : t('Sketch')}</span>
        <button
          type="button"
          onClick={() => onLiveChange(!live)}
          aria-pressed={live}
          data-testid="sketch-live"
          title={live ? t('Students see this sketch as you draw. Click to hide it from them.') : t('Only you see this sketch. Click to show it to students live.')}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
            live ? 'bg-rose-100 text-rose-700 ring-1 ring-rose-300' : 'bg-slate-200 text-slate-600'
          }`}
        >
          <Radio className={`h-3.5 w-3.5 ${live ? 'animate-pulse' : ''}`} />
          {live ? t('Live for students') : t('Only you')}
        </button>

        <form
          className="flex min-w-[200px] flex-1 items-center gap-1 max-sm:order-2"
          onSubmit={(e) => {
            e.preventDefault();
            void askLumina();
          }}
        >
          <input
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            placeholder={t('Ask Lumina to draw…')}
            title={t('Ask Lumina to draw… e.g. forces on a box on an incline')}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="sketch-ask"
            disabled={!ready}
          />
          <button
            type="submit"
            disabled={!ask.trim() || asking || !ready}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            data-testid="sketch-ask-go"
          >
            {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {t('Draw')}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void place()}
          disabled={placing || !ready}
          className="inline-flex items-center gap-1 rounded-lg border max-sm:order-3 border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
          data-testid="sketch-place"
          title={t('Put a picture of this sketch on the board. Double-click the picture later to edit it.')}
        >
          {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          <span className="max-sm:sr-only">{editingImage ? t('Update on board') : t('Place on board')}</span>
        </button>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="max-sm:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
          title={expanded ? t('Shrink') : t('Full width')}
          aria-label={expanded ? t('Shrink') : t('Full width')}
        >
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 max-sm:ml-auto text-slate-500 hover:bg-slate-200"
          title={t('Close sketch (the drawing is kept)')}
          aria-label={t('Close sketch')}
          data-testid="sketch-close"
        >
          <X className="h-4 w-4" />
        </button>
        {askError && <p className="w-full text-xs text-rose-600">{askError}</p>}
      </div>
      <div className="relative min-h-0 flex-1" data-testid="sketch-canvas">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('Opening the sketch…')}
            </div>
          }
        >
          <SketchCanvas
            ref={canvasRef}
            lang={lang}
            initialElements={initial}
            onElementsChange={onElementsChange}
            onReady={() => setReady(true)}
          />
        </Suspense>
      </div>
    </div>
  );
});
