import React, { useRef } from 'react';
import { X } from 'lucide-react';
import type { BoardElement, Point } from '@shared/types';
import { getLang, t } from '../i18n';
import { along, angleTo, drawnWith, keepOn, PROTRACTOR_RADIUS, snapAngle, snapSize, turn, UNIT, type Instrument } from '../utils/instruments';

interface Props {
  instrument: Instrument;
  scale: number;
  ink: { color: string; width: number };
  toBoard: (clientX: number, clientY: number) => Point;
  onChange: (next: Instrument | null) => void;
  onDraw: (elements: BoardElement[]) => void;
}

const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', getLang() === 'el' ? ',' : '.');
const RULER_HEIGHT = 74;
const EDGE = '#475569';

/** A round grip that is dragged, or moved with the arrow keys. */
const Grip: React.FC<{ at: Point; label: string; value: number; min: number; max: number; text: string; color?: string; onDrag: (p: Point) => void; onStep: (by: number) => void; toBoard: Props['toBoard'] }> = ({
  at, label, value, min, max, text, color = '#4f46e5', onDrag, onStep, toBoard,
}) => (
  <circle
    cx={at.x}
    cy={at.y}
    r={15}
    fill="#fff"
    stroke={color}
    strokeWidth={5}
    tabIndex={0}
    role="slider"
    aria-label={label}
    aria-valuenow={value}
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuetext={text}
    className="pointer-events-auto cursor-grab focus-visible:outline-none focus-visible:[stroke:#0f172a] active:cursor-grabbing"
    onPointerDown={(e) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={(e) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      e.stopPropagation();
      onDrag(toBoard(e.clientX, e.clientY));
    }}
    onPointerUp={(e) => e.stopPropagation()}
    onKeyDown={(e) => {
      const by = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      onStep(e.shiftKey ? by * 5 : by);
    }}
  >
    <title>{label}</title>
  </circle>
);

/** The ruler, the protractor or the compass, on top of the teacher's board. */
export const InstrumentLayer: React.FC<Props> = ({ instrument: it, scale, ink, toBoard, onChange, onDraw }) => {
  const dragFrom = useRef<{ start: Point; it: Instrument } | null>(null);
  const at = { x: it.x, y: it.y };
  const set = (patch: Partial<Instrument>) => onChange(keepOn({ ...it, ...patch }));
  /** What the body does when dragged: it moves. */
  const body = {
    onPointerDown: (e: React.PointerEvent<SVGElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragFrom.current = { start: toBoard(e.clientX, e.clientY), it };
    },
    onPointerMove: (e: React.PointerEvent<SVGElement>) => {
      const from = dragFrom.current;
      if (!from || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      e.stopPropagation();
      const p = toBoard(e.clientX, e.clientY);
      onChange(keepOn({ ...from.it, x: from.it.x + p.x - from.start.x, y: from.it.y + p.y - from.start.y }));
    },
    onPointerUp: (e: React.PointerEvent<SVGElement>) => {
      e.stopPropagation();
      dragFrom.current = null;
    },
    className: 'pointer-events-auto cursor-move',
  };
  const turned = `rotate(${-it.angle} ${it.x} ${it.y})`;

  let drawing: React.ReactNode;
  let readout: string;
  let bar: Point;
  let buttons: Array<{ label: string; what?: 'arc' }>;

  if (it.kind === 'ruler') {
    const length = it.size * UNIT;
    const marks = Array.from({ length: Math.floor(it.size * 10) + 1 }, (_, i) => i);
    const end = along(at, it.angle, length);
    readout = t('Length {n} · turned {angle}°', { n: num(it.size), angle: it.angle > 180 ? it.angle - 360 : it.angle });
    bar = along(along(at, it.angle, length / 2), it.angle - 90, RULER_HEIGHT + 34);
    buttons = [{ label: t('Draw the line') }];
    drawing = (
      <>
        <g transform={turned}>
          <rect x={it.x - 16} y={it.y} width={length + 32} height={RULER_HEIGHT} rx={6} fill="rgba(254,243,199,.82)" stroke={EDGE} strokeWidth={1.5} pointerEvents="none" />
          {/* The strip by the edge stays free for the pen. */}
          <rect x={it.x - 16} y={it.y + 24} width={length + 32} height={RULER_HEIGHT - 24} fill="transparent" {...body} />
          {marks.map((i) => (
            <line key={i} x1={it.x + (i * UNIT) / 10} x2={it.x + (i * UNIT) / 10} y1={it.y} y2={it.y + (i % 10 === 0 ? 20 : i % 5 === 0 ? 14 : 8)} stroke={EDGE} strokeWidth={i % 10 === 0 ? 2 : 1} />
          ))}
          {marks.filter((i) => i % 10 === 0).map((i) => (
            <text key={i} x={it.x + (i * UNIT) / 10} y={it.y + 41} textAnchor="middle" fontSize={17} fontWeight={600} fill="#1e293b" className="select-none">{i / 10}</text>
          ))}
        </g>
        <Grip at={along(end, it.angle - 90, RULER_HEIGHT - 20)} label={t('Turn the ruler')} value={it.angle} min={0} max={359} text={`${it.angle}°`} toBoard={toBoard}
          onDrag={(p) => {
            // The grip is under the end of the edge: turning is measured from where it hangs.
            const hang = (Math.atan2(RULER_HEIGHT - 20, length) * 180) / Math.PI;
            set({ angle: snapAngle(angleTo(at, p) + hang) });
          }}
          onStep={(by) => set({ angle: turn(it.angle + by) })} />
      </>
    );
  } else if (it.kind === 'protractor') {
    const R = PROTRACTOR_RADIUS;
    readout = t('Angle {n}°', { n: it.arm });
    bar = along(at, it.angle - 90, 46);
    buttons = [{ label: t('Draw the angle') }];
    const arm = along(at, it.angle + it.arm, R + 34);
    drawing = (
      <>
        <g transform={turned}>
          <path d={`M ${it.x - R} ${it.y} A ${R} ${R} 0 0 1 ${it.x + R} ${it.y} Z`} fill="rgba(224,242,254,.78)" stroke={EDGE} strokeWidth={1.5} {...body} />
          {Array.from({ length: 181 }, (_, d) => d).map((d) => {
            const base = { x: it.x, y: it.y };
            const [a, b] = [along(base, d, R), along(base, d, R - (d % 10 === 0 ? 20 : d % 5 === 0 ? 14 : 8))];
            return <line key={d} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={EDGE} strokeWidth={d % 10 === 0 ? 1.8 : 0.8} pointerEvents="none" />;
          })}
          {Array.from({ length: 19 }, (_, i) => i * 10).map((d) => {
            const p = along({ x: it.x, y: it.y }, d, R - 33);
            return <text key={d} x={p.x} y={p.y} transform={`rotate(${90 - d} ${p.x} ${p.y})`} textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight={600} fill="#1e293b" pointerEvents="none" className="select-none">{d}</text>;
          })}
          <circle cx={it.x} cy={it.y} r={5} fill={EDGE} pointerEvents="none" />
        </g>
        <line x1={it.x} y1={it.y} x2={arm.x} y2={arm.y} stroke="#e11d48" strokeWidth={3} pointerEvents="none" />
        <Grip at={arm} label={t('Angle')} color="#e11d48" value={it.arm} min={0} max={180} text={`${it.arm}°`} toBoard={toBoard}
          onDrag={(p) => {
            const a = snapAngle(angleTo(at, p) - it.angle);
            set({ arm: a > 270 ? 0 : Math.min(180, a) });
          }}
          onStep={(by) => set({ arm: Math.max(0, Math.min(180, it.arm + by)) })} />
        <Grip at={along(at, it.angle, R + 34)} label={t('Turn the protractor')} value={it.angle} min={0} max={359} text={`${it.angle}°`} toBoard={toBoard}
          onDrag={(p) => set({ angle: snapAngle(angleTo(at, p)) })} onStep={(by) => set({ angle: turn(it.angle + by) })} />
      </>
    );
  } else {
    const r = it.size * UNIT;
    const tip = along(at, it.angle, r);
    // Two legs that meet above the middle of the opening.
    const top = { x: (it.x + tip.x) / 2, y: (it.y + tip.y) / 2 - Math.max(120, r * 0.9) };
    readout = t('Radius {n}', { n: num(it.size) });
    // Clear of the circle it draws: below it, or above the legs when there is no room below.
    bar = { x: it.x, y: it.y + r + 44 <= 870 ? it.y + r + 44 : Math.min(top.y, it.y - r) - 44 };
    buttons = [{ label: t('Draw the circle') }, { label: t('Draw an arc'), what: 'arc' }];
    drawing = (
      <>
        <circle cx={it.x} cy={it.y} r={r} fill="none" stroke="#6366f1" strokeWidth={2} strokeDasharray="8 7" pointerEvents="none" />
        <line x1={it.x} y1={it.y} x2={tip.x} y2={tip.y} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 5" pointerEvents="none" />
        <path d={`M ${it.x} ${it.y} L ${top.x} ${top.y} L ${tip.x} ${tip.y}`} fill="none" stroke="#64748b" strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" opacity={0.75} {...body} />
        <circle cx={top.x} cy={top.y} r={11} fill="#334155" pointerEvents="none" />
        <circle cx={it.x} cy={it.y} r={20} fill="rgba(99,102,241,.12)" stroke="#4f46e5" strokeWidth={2} {...body} />
        <circle cx={it.x} cy={it.y} r={4} fill="#4f46e5" pointerEvents="none" />
        <Grip at={tip} label={t('Open the compass')} color="#e11d48" value={it.size} min={0.5} max={10} text={num(it.size)} toBoard={toBoard}
          onDrag={(p) => set({ angle: snapAngle(angleTo(at, p)), size: Math.max(0.5, Math.min(10, snapSize(Math.hypot(p.x - it.x, p.y - it.y) / UNIT))) })}
          onStep={(by) => set({ size: Math.max(0.5, Math.min(10, it.size + by / 2)) })} />
      </>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-[35]" data-testid={`instrument-${it.kind}`}>
      <svg width={1600 * scale} height={900 * scale} viewBox="0 0 1600 900" className="absolute left-0 top-0 overflow-visible">
        {drawing}
      </svg>
      <div
        style={{ left: Math.max(130, Math.min(1470, bar.x)) * scale, top: Math.max(30, Math.min(860, bar.y)) * scale }}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 py-1 pl-3 pr-1 text-xs font-semibold text-slate-800 shadow-float backdrop-blur"
      >
        <span aria-live="polite" className="tabular-nums">{readout}</span>
        {buttons.map((b) => (
          <button key={b.label} type="button" onClick={() => onDraw(drawnWith(it, ink, b.what))} className="ml-1 h-7 rounded-lg bg-indigo-600 px-2.5 text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1">
            {b.label}
          </button>
        ))}
        <button type="button" onClick={() => onChange(null)} aria-label={t('Put it away')} title={t('Put it away')} className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
