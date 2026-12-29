import { changeNames, partsOf, type NamesAct } from '@shared/diagram/names';
import { Eye, EyeOff, Pause, Play, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatParam } from '@shared/diagram/params';
import type { DiagramElement } from '@shared/types';
import { getLang, t } from '../i18n';
import { liveParamsOf, sweepDiagramParam, withDiagramParam } from '../utils/livingDiagram';

const nameBtn = 'inline-flex h-7 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700';

/** About how tall the panel is, to place it. */
export function controlsHeight(element: DiagramElement): number {
  const params = liveParamsOf(element).length, parts = partsOf(element.spec, element.layout).length;
  if (!params && parts < 2) return 0;
  // Room for every number, hidden or not: the panel must not move while they are shown one by one.
  return 44 + 44 * params + (parts > 1 ? 78 + Math.ceil(parts / 7) * 34 : 0);
}

type Box = { x: number; y: number; w: number; h: number };
/** Where the panel hides least: under, beside or over the drawing, clear of its names, its toolbar and what else is in the way. In screen pixels. */
export function controlsPlace(element: DiagramElement, card: Box, board: { w: number; h: number }, inTheWay: Box[]): { left: number; top: number } {
  const w = 256, h = controlsHeight(element), s = card.w / element.layout.width;
  // A drawing with sliders changes under the hand, so its names don't count: the panel stays where it is.
  const names = liveParamsOf(element).length ? [] : partsOf(element.spec, element.layout).map((p) => ({ x: card.x + p.box.x1 * s - 6, y: card.y + p.box.y1 * s - 4, w: (p.box.x2 - p.box.x1) * s + 12, h: (p.box.y2 - p.box.y1) * s + 8 }));
  const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const xs = [card.x, card.x + card.w - w, card.x + card.w + 8, card.x - w - 8], ys = [card.y + card.h + 8, card.y, card.y + card.h - h - 8, board.h - h - 4, card.y - h - 8];
  let best = { left: 4, top: 4 }, least = Infinity;
  for (const wantedY of ys) for (const wantedX of xs) {
    const at = { x: Math.max(4, Math.min(board.w - w - 4, wantedX)), y: Math.max(4, Math.min(board.h - h - 4, wantedY)), w, h };
    const cost = shared(at, card) + [...names, ...inTheWay].reduce((sum, box) => sum + 12 * shared(at, box), 0);
    if (cost < least - 1) { least = cost; best = { left: at.x, top: at.y }; }
  }
  return best;
}

/**
 * Sliders for the numbers on a live diagram (a graph's a, b, k; a projectile's angle, υ0, g).
 * Moving one redraws the diagram for the whole class; ▶ sweeps it across its range. A drawing that
 * names its parts can hide the names behind numbers, to ask the class, and point at one of them.
 */
export function LiveDiagramControls({ element, onChange }: { element: DiagramElement; onChange: (next: DiagramElement) => void }) {
  const params = liveParamsOf(element);
  const latest = useRef(element);
  latest.current = element;
  const pending = useRef<DiagramElement | null>(null);
  const frame = useRef(0);
  const stopSweep = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const lang = getLang() === 'en' ? 'en' : 'el';

  useEffect(() => () => {
    stopSweep.current?.();
    cancelAnimationFrame(frame.current);
  }, []);

  const parts = useMemo(() => partsOf(element.spec, element.layout), [element.spec, element.layout]);
  const named = parts.length > 1;
  const hidden = parts.filter((p) => element.names?.hidden.includes(p.name));
  const change = (act: NamesAct, said = '') => {
    const out = changeNames(latest.current, act, said);
    if (out.ok) onChange({ ...latest.current, names: out.names });
  };

  if (!params.length && !named) return null;

  // At most one redraw per frame while dragging.
  const push = (next: DiagramElement) => {
    pending.current = next;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (pending.current) onChange(pending.current);
      pending.current = null;
    });
  };

  const play = (name: string, min: number, max: number) => {
    if (playing) {
      stopSweep.current?.();
      stopSweep.current = null;
      setPlaying(null);
      return;
    }
    setPlaying(name);
    stopSweep.current = sweepDiagramParam(latest.current, name, min, max, 4, onChange, () => {
      stopSweep.current = null;
      setPlaying(null);
    });
  };

  return (
    <div
      data-testid="live-diagram-controls"
      onPointerDown={(ev) => ev.stopPropagation()}
      className="w-64 space-y-2 rounded-xl border border-slate-200 bg-white/95 p-2.5 shadow-float backdrop-blur-md"
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
        <SlidersHorizontal className="h-3.5 w-3.5" />
        {t('Live diagram')}
      </div>
      {params.map((p) => (
        <div key={p.name} className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
            <span className="font-mono tabular-nums">{formatParam(p, lang)}</span>
            <button
              type="button"
              onClick={() => play(p.name, p.min, p.max)}
              disabled={Boolean(playing) && playing !== p.name}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700 disabled:opacity-40"
              title={playing === p.name ? t('Stop') : t('Sweep through its range')}
              aria-label={playing === p.name ? t('Stop') : t('Sweep through its range')}
            >
              {playing === p.name ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          </div>
          <input
            type="range"
            aria-label={p.label || p.name}
            data-param={p.name}
            min={p.min}
            max={p.max}
            step={p.step}
            value={p.value}
            disabled={Boolean(playing)}
            onChange={(ev) => {
              const next = withDiagramParam(latest.current, p.name, Number(ev.target.value));
              if (next) {
                latest.current = next;
                push(next);
              }
            }}
            className="h-1.5 w-full cursor-pointer accent-indigo-600"
          />
        </div>
      ))}
      {named && (
        <div data-testid="part-names" className={`space-y-1.5 ${params.length ? 'border-t border-slate-200 pt-2' : ''}`}>
          <div className="flex gap-1.5">
            {hidden.length < parts.length && (
              <button type="button" onClick={() => change('hide')} className={nameBtn}>
                <EyeOff className="h-3.5 w-3.5" />
                {hidden.length ? t('Hide all') : t('Hide the names')}
              </button>
            )}
            {hidden.length > 0 && (
              <button type="button" onClick={() => change('all')} className={nameBtn}>
                <Eye className="h-3.5 w-3.5" />
                {hidden.length < parts.length ? t('Show all') : t('Show every name')}
              </button>
            )}
          </div>
          {hidden.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {hidden.map((p) => (
                <button
                  key={p.n}
                  type="button"
                  onClick={() => change('reveal', String(p.n))}
                  title={t('Show name {n}', { n: p.n })}
                  aria-label={t('Show name {n}', { n: p.n })}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {p.n}
                </button>
              ))}
            </div>
          )}
          <select
            aria-label={t('Point at a part')}
            value={parts.find((p) => p.name === element.names?.lit)?.n ?? ''}
            onChange={(ev) => (ev.target.value ? change('point', ev.target.value) : onChange({ ...latest.current, names: hidden.length ? { hidden: hidden.map((p) => p.name) } : undefined }))}
            className="h-7 w-full rounded-lg border border-slate-200 bg-white px-1.5 text-xs text-slate-700"
          >
            <option value="">{t('Point at a part…')}</option>
            {parts.map((p) => (
              <option key={p.n} value={p.n}>
                {hidden.includes(p) ? t('Number {n}', { n: p.n }) : p.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
