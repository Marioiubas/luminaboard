import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Minus, Plus, RotateCcw } from 'lucide-react';
import { t as tr, tn, decimal, getLang, locale } from '../../i18n';

/** What is written on the coin: H/T, or Κ/Γ for «κορόνα» and «γράμματα». */
const coinLetter = (side: 0 | 1) => (getLang() === 'el' ? 'ΚΓ' : 'HT')[side];

type Mode = 'coin' | 'd6' | 'two-dice' | 'spinner';

interface Outcome {
  /** Short axis label, e.g. "H", "7", "Rose". */
  short: string;
  /** Full label, e.g. "Heads", "Sum 7". */
  label: string;
  color: string;
  prob: number;
}

interface Trial {
  outcome: number;
  dice?: [number, number];
  /** Spinner needle angle in degrees, clockwise from 12 o'clock. */
  angle?: number;
}

interface SimState {
  counts: number[];
  total: number;
  /** Trials that happened before the convergence window. */
  windowStart: number;
  /** Outcome counts at the start of the convergence window. */
  windowStartCounts: number[];
  /** Outcome indices inside the window (at most WINDOW entries). */
  windowSeq: number[];
}

interface Size {
  width: number;
  height: number;
}

const WINDOW = 1000;
const WIDE_LAYOUT_PX = 540;
const INDIGO = '#4f46e5';
const INK = '#0f172a';
const MUTED_INK = '#475569';
const GRID = '#e2e8f0';
const TICK_FONT = 'ui-monospace, SFMono-Regular, Menlo, monospace';

const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'coin', label: tr('Coin flip') },
  { id: 'd6', label: tr('Single die (d6)') },
  { id: 'two-dice', label: tr('Sum of two dice') },
  { id: 'spinner', label: tr('Custom spinner') },
];

const SECTORS = [
  { name: tr('Indigo'), color: '#4f46e5' },
  { name: tr('Rose'), color: '#e11d48' },
  { name: tr('Emerald'), color: '#047857' },
  { name: tr('Amber'), color: '#d97706' },
  { name: tr('Sky'), color: '#0284c7' },
  { name: tr('Violet'), color: '#7c3aed' },
];

const RUN_SIZES = [1, 10, 100, 1000];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const randInt = (n: number) => Math.floor(Math.random() * n);
const fmtInt = (n: number) => n.toLocaleString(locale());
const fmtPct = (p: number) => `${decimal((p * 100).toFixed(1))}%`;

function buildOutcomes(mode: Mode, weights: number[]): Outcome[] {
  switch (mode) {
    case 'coin':
      return [
        { short: coinLetter(0), label: tr('Heads'), color: INDIGO, prob: 0.5 },
        { short: coinLetter(1), label: tr('Tails'), color: INDIGO, prob: 0.5 },
      ];
    case 'd6':
      return [1, 2, 3, 4, 5, 6].map((f) => ({ short: String(f), label: tr('Face {f}', { f }), color: INDIGO, prob: 1 / 6 }));
    case 'two-dice':
      return Array.from({ length: 11 }, (_, i) => {
        const s = i + 2;
        return { short: String(s), label: tr('Sum {s}', { s }), color: INDIGO, prob: (6 - Math.abs(s - 7)) / 36 };
      });
    case 'spinner': {
      const total = weights.reduce((a, b) => a + b, 0);
      return weights.map((w, i) => ({
        short: SECTORS[i].name,
        label: tr('{colour} sector', { colour: SECTORS[i].name }),
        color: SECTORS[i].color,
        prob: total > 0 ? w / total : 0,
      }));
    }
  }
}

function sampleTrial(mode: Mode, weights: number[]): Trial {
  switch (mode) {
    case 'coin':
      return { outcome: Math.random() < 0.5 ? 0 : 1 };
    case 'd6':
      return { outcome: randInt(6) };
    case 'two-dice': {
      const a = randInt(6) + 1;
      const b = randInt(6) + 1;
      return { outcome: a + b - 2, dice: [a, b] };
    }
    case 'spinner': {
      // Uniform angle; the sector it lands in is automatically weighted by sector size.
      const total = weights.reduce((x, y) => x + y, 0);
      const angle = Math.random() * 360;
      const target = (angle / 360) * total;
      let acc = 0;
      for (let i = 0; i < weights.length; i++) {
        acc += weights[i];
        if (target < acc) return { outcome: i, angle };
      }
      let lastNonZero = weights.length - 1;
      while (lastNonZero > 0 && weights[lastNonZero] <= 0) lastNonZero--;
      return { outcome: lastNonZero, angle };
    }
  }
}

function emptySim(n: number): SimState {
  return {
    counts: new Array(n).fill(0),
    total: 0,
    windowStart: 0,
    windowStartCounts: new Array(n).fill(0),
    windowSeq: [],
  };
}

function defaultTrack(mode: Mode): number {
  if (mode === 'two-dice') return 5; // sum 7
  if (mode === 'd6') return 5; // face 6
  return 0;
}

function niceCeil(value: number): { max: number; step: number } {
  const raw = Math.max(value, 0.02) / 4;
  const exp = Math.floor(Math.log10(raw));
  const base = raw / 10 ** exp;
  const nice = base <= 1 ? 1 : base <= 2 ? 2 : base <= 2.5 ? 2.5 : base <= 5 ? 5 : 10;
  const step = nice * 10 ** exp;
  return { max: Math.min(1, Math.ceil(value / step - 1e-9) * step), step };
}

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function useElementSize<T extends HTMLElement>(): [React.RefObject<T>, Size] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const width = Math.round(el.clientWidth);
      const height = Math.round(el.clientHeight);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

/* ---------- Small visuals ---------- */

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

const DieFace: React.FC<{ value: number; dim?: boolean }> = ({ value, dim }) => (
  <svg viewBox="0 0 40 40" className={`h-10 w-10 flex-shrink-0 ${dim ? 'opacity-60' : ''}`} aria-hidden="true">
    <rect x={1.5} y={1.5} width={37} height={37} rx={8} fill="#ffffff" stroke={INK} strokeWidth={1.5} />
    {(PIPS[value] ?? []).map(([c, r], i) => (
      <circle key={i} cx={c * 10} cy={r * 10} r={3.4} fill={INK} />
    ))}
  </svg>
);

function sectorPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number) => {
    const rad = (a * Math.PI) / 180;
    return `${(cx + r * Math.sin(rad)).toFixed(2)} ${(cy - r * Math.cos(rad)).toFixed(2)}`;
  };
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${p(a0)} A ${r} ${r} 0 ${large} 1 ${p(a1)} Z`;
}

const SpinnerDial: React.FC<{ weights: number[]; rotation: number; transitionMs: number }> = ({
  weights,
  rotation,
  transitionMs,
}) => {
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return (
    <svg viewBox="0 0 56 56" className="h-12 w-12 flex-shrink-0" aria-hidden="true">
      {total > 0 &&
        weights.map((w, i) => {
          const a0 = (acc / total) * 360;
          acc += w;
          const a1 = (acc / total) * 360;
          if (w <= 0) return null;
          if (a1 - a0 >= 359.999) {
            return <circle key={i} cx={28} cy={28} r={25} fill={SECTORS[i].color} />;
          }
          return (
            <path
              key={i}
              d={sectorPath(28, 28, 25, a0, a1)}
              fill={SECTORS[i].color}
              stroke="#ffffff"
              strokeWidth={1}
            />
          );
        })}
      <circle cx={28} cy={28} r={25} fill="none" stroke={INK} strokeWidth={1.25} />
      <g
        style={{
          transform: `rotate(${rotation}deg)`,
          transformOrigin: '28px 28px',
          transition: transitionMs > 0 ? `transform ${transitionMs}ms cubic-bezier(0.15, 0.85, 0.25, 1)` : 'none',
        }}
      >
        <line x1={28} y1={28} x2={28} y2={7} stroke="#ffffff" strokeWidth={4.5} strokeLinecap="round" />
        <line x1={28} y1={28} x2={28} y2={7} stroke={INK} strokeWidth={2.25} strokeLinecap="round" />
      </g>
      <circle cx={28} cy={28} r={3.5} fill={INK} stroke="#ffffff" strokeWidth={1.25} />
    </svg>
  );
};

/* ---------- Charts ---------- */

const FrequencyChart: React.FC<{
  outcomes: Outcome[];
  counts: number[];
  total: number;
  xTitle: string;
}> = ({ outcomes, counts, total, xTitle }) => {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const { width: w, height: h } = size;
  const m = { left: 40, right: 8, top: 10, bottom: 44 };
  const pw = Math.max(1, w - m.left - m.right);
  const ph = Math.max(1, h - m.top - m.bottom);

  const observed = outcomes.map((_, i) => (total > 0 ? (counts[i] ?? 0) / total : 0));
  const peak = Math.max(...observed, ...outcomes.map((o) => o.prob), 0.05);
  const { max: yMax, step } = niceCeil(peak * 1.1);
  const yTicks: number[] = [];
  for (let k = 0; k * step <= yMax + 1e-9 && yTicks.length < 12; k++) yTicks.push(k * step);
  const toY = (v: number) => m.top + ph - (v / yMax) * ph;
  const slot = pw / outcomes.length;
  const barW = Math.max(2, Math.min(slot * 0.58, 56));
  const markW = Math.max(6, Math.min(slot * 0.82, 72));
  const showCounts = slot >= 22;
  const pctDecimals = step * 100 < 1 ? 1 : 0;

  return (
    <div ref={ref} className="relative min-h-0 flex-1">
      {w > 0 && h > 0 && (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={tr('Bar chart of observed relative frequency against theoretical probability after {v} trials', { v: fmtInt(total) })}
        >
          <g shapeRendering="crispEdges">
            {yTicks.map((t) => (
              <line key={t} x1={m.left} x2={m.left + pw} y1={toY(t)} y2={toY(t)} stroke={GRID} />
            ))}
            <line x1={m.left} x2={m.left + pw} y1={toY(0)} y2={toY(0)} stroke={MUTED_INK} />
          </g>
          <g fontFamily={TICK_FONT} fontSize={10} fill={MUTED_INK}>
            {yTicks.map((t) => (
              <text key={t} x={m.left - 5} y={toY(t) + 3.5} textAnchor="end">
                {decimal((t * 100).toFixed(pctDecimals))}%
              </text>
            ))}
          </g>
          <text
            x={11}
            y={m.top + ph / 2}
            transform={`rotate(-90 11 ${m.top + ph / 2})`}
            textAnchor="middle"
            fontSize={10}
            fontWeight={600}
            fill={MUTED_INK}
          >
            {tr('Relative frequency')}
          </text>

          {outcomes.map((o, i) => {
            const cx = m.left + slot * (i + 0.5);
            const obsY = toY(observed[i]);
            const theoY = toY(o.prob);
            return (
              <g key={`${o.short}-${i}`}>
                <title>
                  {tr('{label}: observed {v} ({v2} of {v3}), theoretical {v4}', { label: o.label, v: fmtPct(observed[i]), v2: fmtInt(counts[i] ?? 0), v3: fmtInt(total), v4: fmtPct(o.prob) })}
                </title>
                <rect x={cx - slot / 2} y={m.top} width={slot} height={ph} fill="transparent" />
                {total > 0 && (
                  <rect
                    x={cx - barW / 2}
                    y={obsY}
                    width={barW}
                    height={Math.max(0, toY(0) - obsY)}
                    rx={Math.min(3, barW / 4)}
                    fill={o.color}
                  />
                )}
                <line x1={cx - markW / 2} x2={cx + markW / 2} y1={theoY} y2={theoY} stroke="#ffffff" strokeWidth={4.5} strokeLinecap="round" />
                <line x1={cx - markW / 2} x2={cx + markW / 2} y1={theoY} y2={theoY} stroke={INK} strokeWidth={2} strokeDasharray="5 3" />
                <text
                  x={cx}
                  y={m.top + ph + 13}
                  textAnchor="middle"
                  fontSize={slot < 30 && o.short.length > 2 ? 8 : 10}
                  fontWeight={600}
                  fill={INK}
                >
                  {slot < 34 && o.short.length > 3 ? o.short.slice(0, 3) : o.short}
                </text>
                {showCounts && (
                  <text x={cx} y={m.top + ph + 25} textAnchor="middle" fontSize={9} fontFamily={TICK_FONT} fill={MUTED_INK}>
                    {fmtInt(counts[i] ?? 0)}
                  </text>
                )}
              </g>
            );
          })}
          <text x={m.left + pw / 2} y={h - 4} textAnchor="middle" fontSize={10} fontWeight={600} fill={MUTED_INK}>
            {xTitle}
            {showCounts ? tr(' (count below)') : ''}
          </text>
        </svg>
      )}
    </div>
  );
};

const ConvergenceChart: React.FC<{
  sim: SimState;
  track: number;
  prob: number;
  color: string;
}> = ({ sim, track, prob, color }) => {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const { width: w, height: h } = size;
  const m = { left: 40, right: 10, top: 6, bottom: 16 };
  const pw = Math.max(1, w - m.left - m.right);
  const ph = Math.max(1, h - m.top - m.bottom);

  const series = useMemo(() => {
    const pts: number[] = [];
    let running = sim.windowStartCounts[track] ?? 0;
    for (let i = 0; i < sim.windowSeq.length; i++) {
      if (sim.windowSeq[i] === track) running++;
      pts.push(running / (sim.windowStart + i + 1));
    }
    return pts;
  }, [sim, track]);

  const peak = series.reduce((mx, v) => (v > mx ? v : mx), Math.max(prob * 1.5, 0.05));
  const { max: yMax } = niceCeil(Math.min(1, peak * 1.05));
  const toY = (v: number) => m.top + ph - (clamp(v, 0, yMax) / yMax) * ph;
  const n = series.length;
  const toX = (i: number) => m.left + (n <= 1 ? pw : (i / (n - 1)) * pw);

  let d = '';
  for (let i = 0; i < n; i++) d += `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)} ${toY(series[i]).toFixed(1)}`;

  const firstTrial = sim.windowStart + 1;
  const lastTrial = sim.windowStart + n;

  return (
    <div ref={ref} className="relative min-h-0 flex-1">
      {w > 0 && h > 0 && (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={
            n === 0
              ? tr('Convergence chart: no trials yet')
              : tr('Running proportion after {v} trials is {v2}; theoretical {v3}', { v: fmtInt(lastTrial), v2: fmtPct(series[n - 1]), v3: fmtPct(prob) })
          }
        >
          <g shapeRendering="crispEdges">
            {[0, yMax / 2, yMax].map((t) => (
              <line key={t} x1={m.left} x2={m.left + pw} y1={toY(t)} y2={toY(t)} stroke={GRID} />
            ))}
          </g>
          <g fontFamily={TICK_FONT} fontSize={9} fill={MUTED_INK}>
            {[0, yMax / 2, yMax].map((t) => (
              <text key={t} x={m.left - 5} y={toY(t) + 3} textAnchor="end">
                {decimal((t * 100).toFixed(yMax * 50 < 10 ? 1 : 0))}%
              </text>
            ))}
            {n > 0 && (
              <>
                <text x={m.left} y={h - 3} textAnchor="start">
                  {tr('trial')}{' '}{fmtInt(firstTrial)}
                </text>
                <text x={m.left + pw} y={h - 3} textAnchor="end">
                  {fmtInt(lastTrial)}
                </text>
              </>
            )}
          </g>
          <line
            x1={m.left}
            x2={m.left + pw}
            y1={toY(prob)}
            y2={toY(prob)}
            stroke={INK}
            strokeWidth={1.5}
            strokeDasharray="5 3"
          />
          {n === 1 && <circle cx={toX(0)} cy={toY(series[0])} r={3} fill={color} />}
          {n > 1 && <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />}
          {n === 0 && (
            <text x={m.left + pw / 2} y={m.top + ph / 2 - 4} textAnchor="middle" fontSize={10} fill={MUTED_INK}>
              {tr('Run trials to watch the proportion settle')}
            </text>
          )}
        </svg>
      )}
    </div>
  );
};

/* ---------- Widget ---------- */

export const ProbabilityLabWidget: React.FC = () => {
  const ids = useId();
  const reducedMotion = usePrefersReducedMotion();
  const [mode, setMode] = useState<Mode>('coin');
  const [weights, setWeights] = useState<number[]>([3, 2, 2, 1]);
  const outcomes = useMemo(() => buildOutcomes(mode, weights), [mode, weights]);
  const [sim, setSim] = useState<SimState>(() => emptySim(2));
  const [track, setTrack] = useState(0);
  const [display, setDisplay] = useState<{ trial: Trial; tumbling: boolean } | null>(null);
  const [needle, setNeedle] = useState({ rotation: 0, ms: 0 });
  const [running, setRunning] = useState(false);
  const timers = useRef<number[]>([]);
  const [rootRef, rootSize] = useElementSize<HTMLDivElement>();
  const isWide = rootSize.width >= WIDE_LAYOUT_PX;

  const weightTotal = weights.reduce((a, b) => a + b, 0);
  const canRun = mode !== 'spinner' || weightTotal > 0;
  const safeTrack = clamp(track, 0, outcomes.length - 1);
  const simOk = sim.counts.length === outcomes.length;
  const counts = simOk ? sim.counts : new Array(outcomes.length).fill(0);
  const total = simOk ? sim.total : 0;

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const schedule = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const resetSim = (n: number) => {
    clearTimers();
    setRunning(false);
    setSim(emptySim(n));
    setDisplay(null);
  };

  const applyTrials = (trials: Trial[]) =>
    setSim((prev) => {
      const counts2 = prev.counts.slice();
      for (const t of trials) counts2[t.outcome] = (counts2[t.outcome] ?? 0) + 1;
      let seq = prev.windowSeq.concat(trials.map((t) => t.outcome));
      let windowStart = prev.windowStart;
      let startCounts = prev.windowStartCounts;
      if (seq.length > WINDOW) {
        const drop = seq.length - WINDOW;
        startCounts = startCounts.slice();
        for (let i = 0; i < drop; i++) startCounts[seq[i]] = (startCounts[seq[i]] ?? 0) + 1;
        windowStart += drop;
        seq = seq.slice(drop);
      }
      return {
        counts: counts2,
        total: prev.total + trials.length,
        windowStart,
        windowStartCounts: startCounts,
        windowSeq: seq,
      };
    });

  const pointNeedle = (angle: number, turns: number, ms: number) =>
    setNeedle((prev) => {
      const current = ((prev.rotation % 360) + 360) % 360;
      const delta = (angle - current + 360) % 360;
      return { rotation: prev.rotation + turns * 360 + delta, ms: reducedMotion ? 0 : ms };
    });

  const showTrial = (t: Trial, tumbling = false) => setDisplay({ trial: t, tumbling });

  const run = (n: number) => {
    if (running || !canRun) return;
    const trials = Array.from({ length: n }, () => sampleTrial(mode, weights));
    const last = trials[trials.length - 1];
    const animate = !reducedMotion && n <= 10;

    if (!animate) {
      applyTrials(trials);
      showTrial(last);
      if (last.angle !== undefined) pointNeedle(last.angle, 0, 0);
      return;
    }

    setRunning(true);
    if (n === 1) {
      if (mode === 'spinner' && last.angle !== undefined) {
        setDisplay((prev) => ({ trial: prev?.trial ?? last, tumbling: true }));
        pointNeedle(last.angle, 2, 900);
        schedule(() => {
          showTrial(last);
          applyTrials([last]);
          setRunning(false);
        }, 920);
      } else {
        for (let i = 0; i < 5; i++) schedule(() => showTrial(sampleTrial(mode, weights), true), i * 70);
        schedule(() => {
          showTrial(last);
          applyTrials([last]);
          setRunning(false);
        }, 360);
      }
      return;
    }

    trials.forEach((t, i) => {
      schedule(() => {
        showTrial(t);
        if (t.angle !== undefined) pointNeedle(t.angle, 0, 100);
        applyTrials([t]);
        if (i === trials.length - 1) setRunning(false);
      }, 60 + i * 110);
    });
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setTrack(defaultTrack(next));
    resetSim(buildOutcomes(next, weights).length);
  };

  const changeWeights = (next: number[]) => {
    setWeights(next);
    setTrack((t) => clamp(t, 0, next.length - 1));
    resetSim(next.length);
  };

  const tracked = outcomes[safeTrack];
  const observedTracked = total > 0 ? (counts[safeTrack] ?? 0) / total : null;
  const xTitle =
    mode === 'coin' ? tr('Outcome') : mode === 'd6' ? tr('Face') : mode === 'two-dice' ? tr('Sum of two dice') : tr('Sector');

  const lastTrial = display?.trial ?? null;
  const lastText = (() => {
    if (!lastTrial) return tr('No trials yet');
    const o = outcomes[lastTrial.outcome];
    if (!o) return '';
    if (mode === 'two-dice' && lastTrial.dice) return `${lastTrial.dice[0]} + ${lastTrial.dice[1]} = ${lastTrial.outcome + 2}`;
    return o.label;
  })();

  const lastVisual = (() => {
    if (mode === 'spinner') {
      return <SpinnerDial weights={weights} rotation={needle.rotation} transitionMs={needle.ms} />;
    }
    if (!lastTrial) {
      return (
        <div
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-500"
          aria-hidden="true"
        >
          ?
        </div>
      );
    }
    const dim = display?.tumbling ?? false;
    if (mode === 'coin') {
      return (
        <div
          aria-hidden="true"
          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border-2 border-amber-600 bg-amber-50 text-sm font-bold text-amber-800 ${
            dim ? 'opacity-60' : ''
          }`}
        >
          {lastTrial.outcome === 0 ? coinLetter(0) : coinLetter(1)}
        </div>
      );
    }
    if (mode === 'd6') return <DieFace value={lastTrial.outcome + 1} dim={dim} />;
    if (lastTrial.dice) {
      return (
        <div className="flex flex-shrink-0 items-center gap-1">
          <DieFace value={lastTrial.dice[0]} dim={dim} />
          <DieFace value={lastTrial.dice[1]} dim={dim} />
        </div>
      );
    }
    return null;
  })();

  const controls = (
    <div className="flex flex-shrink-0 flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <select
          aria-label={tr('Experiment')}
          value={mode}
          onChange={(e) => changeMode(e.target.value as Mode)}
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
        >
          {MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => resetSim(outcomes.length)}
          className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-600 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {tr('Reset')}
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={tr('Run trials')}>
        {RUN_SIZES.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => run(n)}
            disabled={running || !canRun}
            aria-label={tn(n, 'Run {count} trial', 'Run {count} trials', { count: fmtInt(n) })}
            className="h-8 rounded-lg bg-indigo-600 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            ×{fmtInt(n)}
          </button>
        ))}
      </div>

      {mode === 'spinner' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Sector weights')}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => changeWeights(weights.slice(0, -1))}
                disabled={weights.length <= 3}
                aria-label={tr('Remove last sector')}
                title={tr('Remove sector')}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 transition-colors hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => changeWeights([...weights, 1])}
                disabled={weights.length >= SECTORS.length}
                aria-label={tr('Add a sector')}
                title={tr('Add sector')}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 transition-colors hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-1.5">
            {weights.map((w, i) => {
              const inputId = `${ids}-w${i}`;
              return (
                <div key={i} className="flex items-center gap-1.5">
                  <label htmlFor={inputId} className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-slate-700">
                    <span aria-hidden="true" className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: SECTORS[i].color }} />
                    <span className="truncate">{SECTORS[i].name}</span>
                  </label>
                  <input
                    id={inputId}
                    type="number"
                    min={0}
                    max={99}
                    step={1}
                    value={w}
                    onChange={(e) => {
                      const v = clamp(Math.round(Number(e.target.value) || 0), 0, 99);
                      changeWeights(weights.map((x, j) => (j === i ? v : x)));
                    }}
                    className="h-7 w-12 flex-shrink-0 rounded-md border border-slate-300 bg-white px-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
          {weightTotal > 0 ? (
            <p className="mt-1.5 text-[11px] text-slate-500">{tr('Changing weights resets the trials.')}</p>
          ) : (
            <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
              {tr('Give at least one sector a weight above 0.')}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        {lastVisual}
        <div className="min-w-[88px] flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Last result')}</div>
          <div
            className="text-xs font-semibold leading-tight text-slate-900"
            aria-live={running ? 'off' : 'polite'}
            aria-atomic="true"
          >
            {display?.tumbling ? (mode === 'spinner' ? tr('Spinning…') : tr('Rolling…')) : lastText}
          </div>
        </div>
        <div className="ml-auto flex-shrink-0 text-right">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Trials')}</div>
          <div className="font-mono text-base font-bold tabular-nums text-slate-900">{fmtInt(total)}</div>
        </div>
      </div>
    </div>
  );

  const frequencyPanel = (
    <div className="flex min-h-[170px] flex-1 flex-col rounded-xl border border-slate-200 bg-white p-2">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Observed vs theoretical')}</span>
        <span className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-sm"
              style={{
                background:
                  mode === 'spinner'
                    ? `linear-gradient(90deg, ${outcomes.map((o) => o.color).join(', ')})`
                    : INDIGO,
              }}
            />
            {tr('Observed')}
          </span>
          <span className="inline-flex items-center gap-1">
            <svg aria-hidden="true" viewBox="0 0 16 4" className="h-1 w-4">
              <line x1={0} x2={16} y1={2} y2={2} stroke={INK} strokeWidth={2} strokeDasharray="5 3" />
            </svg>
            {tr('Theoretical')}
          </span>
        </span>
      </div>
      <FrequencyChart outcomes={outcomes} counts={counts} total={total} xTitle={xTitle} />
      <table className="sr-only">
        <caption>{tr('Outcome counts')}</caption>
        <thead>
          <tr>
            <th scope="col">{tr('Outcome')}</th>
            <th scope="col">{tr('Count')}</th>
            <th scope="col">{tr('Observed')}</th>
            <th scope="col">{tr('Theoretical')}</th>
          </tr>
        </thead>
        <tbody>
          {outcomes.map((o, i) => (
            <tr key={`${o.short}-${i}`}>
              <th scope="row">{o.label}</th>
              <td>{counts[i] ?? 0}</td>
              <td>{total > 0 ? fmtPct((counts[i] ?? 0) / total) : '—'}</td>
              <td>{fmtPct(o.prob)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const convergencePanel = (
    <div className="flex h-[130px] flex-shrink-0 flex-col rounded-xl border border-slate-200 bg-white p-2">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <label htmlFor={`${ids}-track`} className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {tr('Law of large numbers')}
        </label>
        <div className="flex min-w-0 items-center gap-1.5">
          <select
            id={`${ids}-track`}
            value={safeTrack}
            onChange={(e) => setTrack(Number(e.target.value))}
            className="h-7 min-w-0 rounded-md border border-slate-300 bg-slate-50 px-1.5 text-[11px] font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
          >
            {outcomes.map((o, i) => (
              <option key={`${o.short}-${i}`} value={i}>
                {tr('Track:')}{' '}{o.label}
              </option>
            ))}
          </select>
          <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-700">
            {observedTracked === null ? '—' : decimal(observedTracked.toFixed(3))}
            <span className="text-slate-500"> vs </span>
            {tracked ? decimal(tracked.prob.toFixed(3)) : '—'}
          </span>
        </div>
      </div>
      <ConvergenceChart sim={simOk ? sim : emptySim(outcomes.length)} track={safeTrack} prob={tracked?.prob ?? 0} color={tracked?.color ?? INDIGO} />
    </div>
  );

  return (
    <div ref={rootRef} className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      {isWide ? (
        <div className="flex min-h-0 flex-1 gap-2.5">
          <div
            className={`flex flex-shrink-0 flex-col overflow-y-auto custom-scrollbar pr-0.5 ${
              rootSize.width < 720 ? 'w-56' : 'w-64'
            }`}
          >
            {controls}
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
            {frequencyPanel}
            {convergencePanel}
          </div>
        </div>
      ) : (
        <>
          {controls}
          {frequencyPanel}
          {convergencePanel}
        </>
      )}
    </div>
  );
};
