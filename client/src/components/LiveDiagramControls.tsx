import { Pause, Play, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatParam } from '@shared/diagram/params';
import type { DiagramElement } from '@shared/types';
import { getLang, t } from '../i18n';
import { liveParamsOf, sweepDiagramParam, withDiagramParam } from '../utils/livingDiagram';

/**
 * Sliders for the numbers on a live diagram (a graph's a, b, k; a projectile's angle, υ0, g).
 * Moving one redraws the diagram for the whole class; ▶ sweeps it across its range.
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

  if (!params.length) return null;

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
    </div>
  );
}
