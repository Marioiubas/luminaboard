import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, PenLine, PenTool, Shapes, Sparkles, X } from 'lucide-react';
import { getLang, t } from '../i18n';
import type { DiagramElement, DiagramLayout, DiagramSpec, DiagramStyle } from '@shared/types';
import { layoutDiagram } from '@shared/diagram/layout';
import { isOrganised } from '@shared/diagram/organise';
import { isExact } from '@shared/diagram/exact';
import { DIAGRAM_PRESETS } from '@shared/diagram/presets';
import { drawBoardElement, preloadMathImages } from '../utils/canvasRenderer';
import { said } from '../utils/said';

export interface DiagramDraft {
  spec: DiagramSpec;
  layout: DiagramLayout;
  style: DiagramStyle;
  /** Scale from layout units to board pixels. */
  scale: number;
  request?: string;
}

interface Props {
  /** Set when changing a diagram already on the board. */
  initial?: DiagramElement;
  subject?: string;
  roomCode?: string;
  onSave: (draft: DiagramDraft) => void;
  /** Opens the diagram in the sketch canvas as separate parts to edit by hand. */
  onEditInSketch?: (layout: DiagramLayout) => void;
  onClose: () => void;
}

const SIZES: Array<{ label: string; value: number }> = [
  { label: 'S', value: 0.75 },
  { label: 'M', value: 1 },
  { label: 'L', value: 1.3 },
];

const PHYSICS = ['incline', 'floor', 'hanging', 'horizontal-launch', 'oblique-launch', 'v-t', 'series', 'parallel', 'resultant', 'components'];
const CHEMISTRY = ['atom', 'ions', 'water', 'propanol'];

/** Draws the draft the way the board will, into a preview canvas. */
export function DiagramPreview({ draft }: { draft: DiagramDraft | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setTick] = useState(0);
  const el = useMemo<DiagramElement | null>(() => {
    if (!draft) return null;
    return {
      id: 'diagram-preview',
      kind: 'diagram',
      x: 16,
      y: 16,
      width: draft.layout.width,
      height: draft.layout.height,
      style: draft.style,
      color: '#1e293b',
      spec: draft.spec,
      layout: draft.layout,
      createdAt: 0,
    };
  }, [draft]);

  useEffect(() => {
    if (el) void preloadMathImages([el]).then(() => setTick((n) => n + 1));
  }, [el]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !el) return;
    const dpr = window.devicePixelRatio || 1;
    const w = el.width + 32;
    const h = el.height + 32;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.aspectRatio = `${w} / ${h}`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawBoardElement(ctx, el, { onImageLoad: () => setTick((n) => n + 1) });
  });

  if (!el) return <span className="text-sm text-slate-500">{t('Pick a ready-made diagram or describe one.')}</span>;
  return <canvas ref={ref} data-testid="diagram-preview" className="h-auto max-h-[46vh] w-auto max-w-full" />;
}

export function DiagramModal({ initial, subject, roomCode, onSave, onEditInSketch, onClose }: Props) {
  const lang = getLang() === 'el' ? 'el' : 'en';
  const [describe, setDescribe] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [style, setStyle] = useState<DiagramStyle>(initial?.style ?? 'sketch');
  const [scale, setScale] = useState(() =>
    initial ? Math.round((initial.width / Math.max(1, initial.layout.width)) * 100) / 100 : 1
  );
  const [current, setCurrent] = useState<{ spec: DiagramSpec; layout: DiagramLayout; request?: string } | null>(
    initial ? { spec: initial.spec, layout: initial.layout, request: initial.request } : null
  );
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const draft: DiagramDraft | null = current ? { ...current, style, scale } : null;

  const usePreset = (id: string) => {
    const preset = DIAGRAM_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    const spec = preset.spec(lang);
    setCurrent({ spec, layout: layoutDiagram(spec, { lang }), request: preset.name[lang] });
    setNote(null);
  };

  const askAI = async () => {
    const request = describe.trim();
    if (!request || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/ai/diagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request, subject, roomCode, previous: current?.spec }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        spec?: DiagramSpec | null;
        layout?: DiagramLayout | null;
        reply?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || t('Couldn’t draw the diagram.'));
      if (data.spec && data.layout) {
        setCurrent({ spec: data.spec, layout: data.layout, request: current ? current.request : request });
        if (isOrganised(data.spec)) setStyle('clean');
        setDescribe('');
      } else {
        setNote(data.reply || t('Couldn’t draw the diagram.'));
      }
    } catch (e) {
      setNote(said(e, t('Couldn’t draw the diagram.')));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (draft) onSave(draft);
  };

  const chip = (id: string) => {
    const preset = DIAGRAM_PRESETS.find((p) => p.id === id);
    if (!preset) return null;
    return (
      <button
        key={id}
        type="button"
        onClick={() => usePreset(id)}
        className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
      >
        {preset.name[lang]}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Diagram')}
        className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
          <Shapes className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">{initial ? t('Change diagram') : t('Diagram')}</h2>
          <span className="text-xs text-slate-500 max-sm:hidden">{t('Lumina lays it out neatly; you can change it in words')}</span>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex gap-2">
            <input
              ref={input}
              value={describe}
              onChange={(e) => setDescribe(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void askAI();
                }
              }}
              placeholder={
                current
                  ? t('Change it: “make the angle 45°”, “add friction”')
                  : t('Describe it: “free-body diagram of a box on a 30° incline”')
              }
              aria-label={t('Describe the diagram')}
              className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="button"
              onClick={() => void askAI()}
              disabled={!describe.trim() || busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {current ? t('Change it') : t('Draw it')}
            </button>
          </div>
          {note && (
            <p role="status" className="text-xs text-amber-700">
              {note}
            </p>
          )}

          <div
            aria-label={t('Preview')}
            className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-xl border border-indigo-100 bg-slate-50 p-3"
          >
            <DiagramPreview draft={draft} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={t('Style')}>
              {(
                [
                  ['sketch', t('Hand-drawn')],
                  ['clean', t('Clean')],
                ] as const
              ).map(([value, name]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={style === value}
                  onClick={() => setStyle(value)}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-semibold ${style === value ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}`}
                >
                  {value === 'sketch' && <PenTool className="h-3 w-3" />}
                  {name}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={t('Size')}>
              {SIZES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  role="radio"
                  aria-checked={Math.abs(scale - s.value) < 0.01}
                  onClick={() => setScale(s.value)}
                  className={`h-7 w-8 rounded-md text-xs font-semibold ${Math.abs(scale - s.value) < 0.01 ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('Ready-made, no AI needed')}</p>
            <div className="flex flex-wrap gap-1.5">
              <span className="mr-1 self-center text-xs font-semibold text-slate-600">{t('Physics')}</span>
              {PHYSICS.map(chip)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="mr-1 self-center text-xs font-semibold text-slate-600">{t('Chemistry')}</span>
              {CHEMISTRY.map(chip)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="mr-1 self-center text-xs font-semibold text-slate-600">{t('Math')}</span>
              {DIAGRAM_PRESETS.filter((p) => !PHYSICS.includes(p.id) && !CHEMISTRY.includes(p.id)).map((p) => chip(p.id))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">{t('Double-click a diagram on the board to change it.')}</span>
          {onEditInSketch && (
            <button
              type="button"
              onClick={() => draft && onEditInSketch(draft.layout)}
              disabled={!draft}
              data-testid="diagram-to-sketch"
              title={t('Break the diagram into parts you can move, recolour and draw over, in the sketch canvas.')}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <PenLine className="h-4 w-4" />
              {t('Edit freely in sketch')}
            </button>
          )}
          <button type="button" onClick={onClose} className="h-9 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            {t('Cancel')}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!draft}
            className="h-9 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {initial ? t('Update diagram') : t('Add to board')}
          </button>
        </div>
      </div>
    </div>
  );
}
