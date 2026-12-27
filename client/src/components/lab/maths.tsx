import React, { useMemo } from 'react';
import { conic, integral, riemann, slope, type ConicKind, type Fn, type SumKind } from '@shared/lab/models';
import { compileExpression } from '@shared/diagram/expr';
import { t as tr } from '../../i18n';
import { C, FN, Check, Choice, LabFrame, PlayBar, Plot, Read, Slider, Stage, Drag, Grip, num, snap, useClock, useLab, type LabProps, ft, plotPad, Press } from './kit';

const W = 640;

/** A function the class types itself, e.g. x^2 - 3x. Null while it can't be read. */
function useFunction(text: string): Fn | null {
  return useMemo(() => {
    try {
      const f = compileExpression(text);
      return (x: number) => {
        try {
          return f(x);
        } catch {
          return NaN;
        }
      };
    } catch {
      return null;
    }
  }, [text]);
}

/** A y-range that shows the curve without letting an asymptote flatten it. */
function fitY(f: Fn, a: number, b: number): [number, number] {
  const ys: number[] = [];
  for (let i = 0; i <= 200; i++) {
    const y = f(a + ((b - a) * i) / 200);
    if (Number.isFinite(y)) ys.push(y);
  }
  if (!ys.length) return [-5, 5];
  ys.sort((p, q) => p - q);
  const lo = Math.min(0, ys[Math.floor(ys.length * 0.08)]);
  const hi = Math.max(0, ys[Math.floor(ys.length * 0.92)]);
  const pad = Math.max(0.5, (hi - lo) * 0.15);
  return [lo - pad, hi + pad];
}

const FunctionInput: React.FC<{ value: string; ok: boolean; examples: string[]; onChange: (s: string) => void }> = ({ value, ok, examples, onChange }) => (
  <div>
    <label className="block text-xs font-medium text-slate-700">
      f(x) =
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 80))}
        spellCheck={false}
        autoCapitalize="off"
        aria-invalid={!ok}
        className={`mt-1 h-9 w-full rounded-lg border bg-white px-2.5 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${ok ? 'border-slate-200' : 'border-rose-400'}`}
      />
    </label>
    {!ok && <p className="mt-1 text-[11px] text-rose-700">{tr('I can’t read this function. Try x^2 - 3x or sin(x).')}</p>}
    <div className="mt-1.5 flex flex-wrap gap-1">
      {examples.map((e) => (
        <Press key={e} type="button" onClick={() => onChange(e)} className="rounded-md bg-slate-100 px-1.5 py-1 font-mono text-[11px] text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">{e}</Press>
      ))}
    </div>
  </div>
);

/* ---------- Derivative ---------- */

export const DerivativeLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { f: 'x^3 - 3x', x0: 1.5, h: 1.2, secant: true, prime: false });
  const f = useFunction(v.f);
  const g = f ?? (() => NaN);
  const x: [number, number] = [-4, 4];
  const y = useMemo(() => fitY(g, x[0], x[1]), [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const y0 = g(v.x0);
  const m = slope(g, v.x0);
  const y1 = g(v.x0 + v.h);
  const sec = (y1 - y0) / v.h;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={390} label={tr('Curve with its secant and tangent')} onPointer={locked ? undefined : (px, _y, k) => set({ x0: Math.round(Math.min(4, Math.max(-4, x[0] + ((px - plotPad(k).l) / (W - 14 - plotPad(k).l)) * 8)) * 20) / 20 })}>
          <Plot
            size={[W, 388]}
            x={x}
            y={y}
            xLabel="x"
            yLabel="y"
            lines={[
              { f: g, color: C.indigo, width: 3, label: 'f' },
              ...(v.prime ? [{ f: (q: number) => slope(g, q), color: C.green, dash: true, label: 'f ′' }] : []),
              ...(v.secant && Number.isFinite(sec) ? [{ f: (q: number) => y0 + sec * (q - v.x0), color: C.amber, width: 2, label: tr('secant') }] : []),
              ...(Number.isFinite(m) ? [{ f: (q: number) => y0 + m * (q - v.x0), color: C.rose, width: 2.5, label: tr('tangent') }] : []),
            ]}
            dots={[
              { x: v.x0, y: y0, color: C.rose, label: 'M', drag: locked ? undefined : { label: tr('Point {name}: move it', { name: 'M' }), step: 0.1, to: (q) => set({ x0: snap(q, -4, 4, 0.05) }) } },
              ...(v.secant ? [{ x: v.x0 + v.h, y: y1, color: C.amber, label: 'N', drag: locked ? undefined : { label: tr('Point {name}: move it', { name: 'N' }), step: 0.1, to: (q: number) => set({ h: snap(q - v.x0, -2, 2, 0.01) }) } }] : []),
              ...(v.prime ? [{ x: v.x0, y: m, color: C.green }] : []),
            ]}
          />
        </Stage>
      }
      controls={
        <>
          <FunctionInput value={v.f} ok={Boolean(f)} examples={['x^2', 'x^3 - 3x', `${FN.sin}(x)`, 'e^x', 'ln(x)', '1/x', 'abs(x)']} onChange={(s) => set({ f: s })} />
          <Slider label="x₀" value={v.x0} min={-4} max={4} step={0.05} onChange={(x0) => set({ x0 })} />
          <Slider label="h" value={v.h} min={-2} max={2} step={0.01} onChange={(h) => set({ h })} />
          <Check label={tr('Show the secant')} value={v.secant} onChange={(secant) => set({ secant })} />
          <Check label={tr('Draw the graph of f ′')} value={v.prime} onChange={(prime) => set({ prime })} />
        </>
      }
      readouts={
        <>
          <Read k="f(x₀)">{num(y0, 3)}</Read>
          <Read k={tr('Slope of the secant')} tone="amber">{Number.isFinite(sec) ? num(sec, 3) : tr('not defined')}</Read>
          <Read k="f ′(x₀)" tone="rose">{Number.isFinite(m) ? num(m, 3) : tr('does not exist')}</Read>
        </>
      }
      note={
        Number.isFinite(y0) && !Number.isFinite(m)
          ? tr('The function has no derivative at this point: the slope from the left and from the right differ.')
          : tr('Bring h close to 0: the secant MN turns into the tangent and its slope becomes the derivative. Drag on the graph to move the point.')
      }
    />
  );
};

/* ---------- Integral ---------- */

export const IntegralLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { f: 'x^2 / 4 + 1', a: 0, b: 4, n: 8, kind: 'left' });
  const f = useFunction(v.f);
  const g = f ?? (() => NaN);
  const a = Math.min(v.a, v.b);
  const b = Math.max(v.a, v.b);
  const s = riemann(g, a, b, v.n, v.kind as SumKind);
  const exact = b > a ? integral(g, a, b) : 0;
  const x: [number, number] = [-1, 7];
  const y = useMemo(() => fitY(g, x[0], x[1]), [f]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={380} label={tr('Area under a curve with rectangles')}>
          <Plot
            size={[W, 378]}
            x={x}
            y={y}
            xLabel="x"
            yLabel="y"
            bars={b > a ? s.bars.filter((q) => Number.isFinite(q.h)).map((q) => ({ x: q.x, w: s.dx, h: q.h, color: C.amber })) : []}
            area={b > a ? { f: g, from: a, to: b, color: C.indigo } : undefined}
            lines={[{ f: g, color: C.indigo, width: 3, label: 'f' }]}
            marks={[{ x: a, color: C.rose, label: 'α' }, { x: b, color: C.rose, label: 'β' }]}
            dots={locked ? [] : (['a', 'b'] as const).map((e) => ({ x: v[e], y: 0, color: C.rose, drag: { label: tr('End {name}: move it', { name: v[e] === a && (e === 'a' || v.a !== v.b) ? 'α' : 'β' }), step: 0.5, to: (q: number) => set({ [e]: snap(q, 0, 6, 0.5) }) } }))}
          />
        </Stage>
      }
      controls={
        <>
          <FunctionInput value={v.f} ok={Boolean(f)} examples={['x^2 / 4 + 1', 'x', `${FN.sin}(x)`, 'e^(-x)', '4 - x']} onChange={(q) => set({ f: q })} />
          <Slider label="α" value={v.a} min={0} max={6} step={0.5} onChange={(q) => set({ a: q })} />
          <Slider label="β" value={v.b} min={0} max={6} step={0.5} onChange={(q) => set({ b: q })} />
          <Slider label={tr('Number of rectangles')} value={v.n} min={1} max={100} onChange={(n) => set({ n })} />
          <Choice label={tr('Height taken at')} value={v.kind as SumKind} options={[{ id: 'left', label: tr('left end') }, { id: 'mid', label: tr('middle') }, { id: 'right', label: tr('right end') }]} onChange={(kind) => set({ kind })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Sum of the rectangles')} tone="amber">{b > a ? num(s.sum, 4) : '0'}</Read>
          <Read k={tr('Integral from α to β')} tone="indigo">{num(exact, 4)}</Read>
          <Read k={tr('Difference')} tone="rose">{num(Math.abs(exact - (b > a ? s.sum : 0)), 4)}</Read>
        </>
      }
      note={tr('More and thinner rectangles bring the sum to the integral. Where the curve is under the axis, the area counts as negative.')}
    />
  );
};

/* ---------- Unit circle ---------- */

const EXACT: Record<number, [string, string, string]> = {
  0: ['0', '1', '0'], 30: ['1/2', '√3/2', '√3/3'], 45: ['√2/2', '√2/2', '1'], 60: ['√3/2', '1/2', '√3'], 90: ['1', '0', '—'],
};

/** Exact sin, cos and tan of the angles in the school table, in any quadrant. */
function exact(deg: number): [string, string, string] | null {
  const d = ((deg % 360) + 360) % 360;
  const base = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
  const e = EXACT[base];
  if (!e) return null;
  const s = d > 180 && d < 360;
  const c = d > 90 && d < 270;
  const sign = (neg: boolean, x: string) => (neg && x !== '0' && x !== '—' ? `−${x}` : x);
  return [sign(s, e[0]), sign(c, e[1]), sign(s !== c, e[2])];
}

export const UnitCircleLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { deg: 30, tan: false, playing: false, t: 0 });
  const clock = useClock(v, set, { max: 360, speed: 40 });
  const deg = v.playing || v.t > 0 ? Math.round(clock.t) : v.deg;
  const a = (deg * Math.PI) / 180;
  const R = 120;
  const cx = 160;
  const cy = 185;
  const px = cx + R * Math.cos(a);
  const py = cy - R * Math.sin(a);
  const e = exact(deg);
  const quad = deg % 90 === 0 ? '—' : ['1', '2', '3', '4'][Math.floor((((deg % 360) + 360) % 360) / 90)];
  const move = (d: number) => set({ deg: d, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage
          w={W}
          h={370}
          label={tr('Unit circle and the graphs of sine and cosine')}
          onPointer={locked ? undefined : (x, y) => x < 310 && move(Math.round(((((Math.atan2(cy - y, x - cx) * 180) / Math.PI) % 360) + 360) % 360))}
        >
          <line x1={18} x2={302} y1={cy} y2={cy} stroke="#94a3b8" />
          <line x1={cx} x2={cx} y1={42} y2={328} stroke="#94a3b8" />
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={C.ink} strokeWidth={2} />
          <path d={`M${cx} ${cy}L${cx + 34} ${cy}A34 34 0 ${deg > 180 ? 1 : 0} 0 ${cx + 34 * Math.cos(a)} ${cy - 34 * Math.sin(a)}Z`} fill={C.amber} fillOpacity={0.25} />
          {v.tan && Math.abs(Math.cos(a)) > 0.02 && (
            <g>
              <line x1={cx + R} x2={cx + R} y1={20} y2={350} stroke={C.violet} strokeDasharray="4 4" />
              <line x1={cx} y1={cy} x2={cx + R} y2={cy - R * Math.tan(a)} stroke={C.violet} strokeWidth={1.5} />
              <line x1={cx + R} x2={cx + R} y1={cy} y2={Math.max(-20, Math.min(400, cy - R * Math.tan(a)))} stroke={C.violet} strokeWidth={4} />
            </g>
          )}
          <line x1={cx} y1={cy} x2={px} y2={py} stroke={C.ink} strokeWidth={2.5} />
          <line x1={px} x2={px} y1={cy} y2={py} stroke={C.rose} strokeWidth={4} />
          <line x1={cx} x2={px} y1={cy} y2={cy} stroke={C.sky} strokeWidth={4} />
          <circle cx={px} cy={py} r={7} fill={C.amber} stroke="#fff" strokeWidth={2} />
          <Plot
            at={[312, 40]}
            size={[326, 290]}
            x={[0, 360]}
            y={[-1.5, 1.5]}
            xLabel={tr('angle (°)')}
            lines={[
              { f: (d) => Math.sin((d * Math.PI) / 180), color: C.rose, label: FN.sin },
              { f: (d) => Math.cos((d * Math.PI) / 180), color: C.sky, label: FN.cos },
              ...(v.tan ? [{ f: (d: number) => Math.tan((d * Math.PI) / 180), color: C.violet, width: 1.8, label: FN.tan }] : []),
            ]}
            dots={[{ x: deg, y: Math.sin(a), color: C.rose }, { x: deg, y: Math.cos(a), color: C.sky }]}
            marks={[{ x: deg, color: C.amber }]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={() => move(0)} />
          <Slider label={tr('Angle')} value={deg} min={0} max={360} unit="°" onChange={move} />
          <Choice label={tr('Angles of the table')} value={String(deg)} options={[30, 45, 60, 90, 120, 150, 180, 270].map((d) => ({ id: String(d), label: `${d}°` }))} onChange={(d) => move(Number(d))} />
          <Check label={tr('Show the tangent')} value={v.tan} onChange={(tan) => set({ tan })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Radians')}>{num(a, 3)}</Read>
          <Read k={FN.sin} tone="rose">{e ? `${e[0]} = ` : ''}{num(Math.sin(a), 3)}</Read>
          <Read k={FN.cos} tone="sky">{e ? `${e[1]} = ` : ''}{num(Math.cos(a), 3)}</Read>
          <Read k={FN.tan} tone="violet">{deg % 180 === 90 ? tr('not defined') : `${e ? `${e[2]} = ` : ''}${num(Math.tan(a), 3)}`}</Read>
          <Read k={tr('Quadrant')}>{quad}</Read>
        </>
      }
      note={tr('Red is the sine (height of the point), blue the cosine. Drag the point around the circle.')}
    />
  );
};

/* ---------- Transformations ---------- */

const BASES: Array<{ id: string; label: string; f: Fn; show: (x: string) => string }> = [
  { id: 'sq', label: 'x²', f: (x) => x * x, show: (x) => `${x}²` },
  { id: 'cu', label: 'x³', f: (x) => x ** 3, show: (x) => `${x}³` },
  { id: 'abs', label: '|x|', f: Math.abs, show: (x) => `|${x.replace(/^\((.*)\)$/, '$1')}|` },
  { id: 'root', label: '√x', f: (x) => (x < 0 ? NaN : Math.sqrt(x)), show: (x) => `√${x}` },
  { id: 'inv', label: '1/x', f: (x) => (x === 0 ? NaN : 1 / x), show: (x) => `1/${x}` },
  { id: 'sin', label: FN.sin + ' x', f: Math.sin, show: (x) => `${FN.sin} ${x}` },
  { id: 'exp', label: 'eˣ', f: Math.exp, show: (x) => `e^${x}` },
  { id: 'ln', label: 'ln x', f: (x) => (x <= 0 ? NaN : Math.log(x)), show: (x) => `ln ${x}` },
];

export const TransformLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { base: 'sq', a: 1, b: 1, c: 2, d: 1 });
  const q = BASES.find((x) => x.id === v.base) ?? BASES[0];
  const g = (x: number) => v.a * q.f(v.b * (x - v.c)) + v.d;
  const n = (x: number) => num(Math.abs(x), 1);
  const shifted = v.c === 0 ? 'x' : `(x ${v.c > 0 ? '−' : '+'} ${n(v.c)})`;
  const inside = v.b === 1 ? shifted : v.b === -1 ? `(−${shifted})` : `(${v.b < 0 ? '−' : ''}${n(v.b)}${shifted})`;
  const formula = `g(x) = ${v.a === 1 ? '' : v.a === -1 ? '−' : `${v.a < 0 ? '−' : ''}${n(v.a)}·`}${q.show(inside)}${v.d ? ` ${v.d > 0 ? '+' : '−'} ${n(v.d)}` : ''}`;
  const says = [
    v.c !== 0 && (v.c > 0 ? tr('moves right by {n}', { n: n(v.c) }) : tr('moves left by {n}', { n: n(v.c) })),
    v.d !== 0 && (v.d > 0 ? tr('moves up by {n}', { n: n(v.d) }) : tr('moves down by {n}', { n: n(v.d) })),
    v.a < 0 && tr('is reflected in the x axis'),
    v.b < 0 && tr('is reflected in the y axis'),
    Math.abs(v.a) > 1 && tr('stretches vertically ×{n}', { n: n(v.a) }),
    Math.abs(v.a) < 1 && v.a !== 0 && tr('is squeezed vertically ×{n}', { n: n(v.a) }),
    Math.abs(v.b) > 1 && tr('is squeezed horizontally ÷{n}', { n: n(v.b) }),
    Math.abs(v.b) < 1 && v.b !== 0 && tr('stretches horizontally ÷{n}', { n: n(v.b) }),
  ].filter(Boolean);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('A function and its transformation')}>
          <Plot size={[W, 398]} x={[-8, 8]} y={[-5, 5]} xLabel="x" yLabel="y" lines={[{ f: q.f, color: '#94a3b8', dash: true, label: `f(x) = ${q.label}` }, { f: g, color: C.indigo, width: 3.2, label: formula }]} dots={locked ? [] : [{ x: v.c, y: v.d, color: C.rose, hollow: true, drag: { label: tr('The graph: move it'), step: 0.5, to: (x, y) => set({ c: snap(x, -5, 5, 0.5), d: snap(y, -4, 4, 0.5) }) } }]} />
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('Starting function')} value={v.base} options={BASES.map((x) => ({ id: x.id, label: x.label }))} onChange={(base) => set({ base })} />
          <Slider label={tr('α (vertical)')} value={v.a} min={-3} max={3} step={0.5} onChange={(a) => set({ a })} />
          <Slider label={tr('β (horizontal)')} value={v.b} min={-3} max={3} step={0.5} onChange={(b) => set({ b })} />
          <Slider label={tr('γ (left – right)')} value={v.c} min={-5} max={5} step={0.5} onChange={(c) => set({ c })} />
          <Slider label={tr('δ (up – down)')} value={v.d} min={-4} max={4} step={0.5} onChange={(d) => set({ d })} />
        </>
      }
      note={says.length ? `${tr('The graph of f')} ${says.join(', ')}.` : tr('g is the same as f. Move a slider.')}
    />
  );
};

/* ---------- Conic sections ---------- */

/** Where on the slider the point of the curve nearest to the hand is. */
function conicAt(kind: ConicKind, a: number, b: number, x: number, y: number): number {
  const share = (n: number) => Math.min(100, Math.max(0, Math.round(n * 100)));
  if (kind === 'parabola') return share((y / 6.4 + 1) / 2);
  if (kind === 'hyperbola') {
    const half = Math.min(49, Math.max(0, Math.round((Math.asinh(y / b) / 1.3 + 1) * 25)));
    return half + (x < 0 ? 0 : 50);
  }
  const th = Math.atan2(kind === 'circle' ? y : (y * a) / b, x) / (2 * Math.PI);
  return share(th < 0 ? th + 1 : th);
}

export const ConicsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { kind: 'ellipse', a: 5, b: 3, p: 4, at: 15 });
  const kind = v.kind as ConicKind;
  const a = v.a;
  const b = kind === 'ellipse' ? Math.min(v.b, v.a) : v.b;
  const k = conic(kind, kind === 'parabola' ? v.p : a, b);
  const th = (v.at / 100) * 2 * Math.PI;
  const s = 28;
  const cx = kind === 'parabola' ? 180 : W / 2;
  const cy = 200;
  const X = (x: number) => cx + x * s;
  const Y = (y: number) => cy - y * s;
  // The moving point.
  const u = (v.at / 100) * 2 - 1;
  const M: [number, number] =
    kind === 'circle' ? [a * Math.cos(th), a * Math.sin(th)]
      : kind === 'ellipse' ? [a * Math.cos(th), b * Math.sin(th)]
        : kind === 'parabola' ? [(u * 6.4) ** 2 / (2 * v.p), u * 6.4]
          : [(v.at < 50 ? -1 : 1) * a * Math.cosh((((v.at % 50) / 50) * 2 - 1) * 1.3), b * Math.sinh((((v.at % 50) / 50) * 2 - 1) * 1.3)];
  const line = (f: (q: number) => [number, number], from: number, to: number) => Array.from({ length: 121 }, (_, i) => f(from + ((to - from) * i) / 120)).map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const F1: [number, number] = [k.c, 0];
  const F2: [number, number] = [-k.c, 0];
  const d1 = Math.hypot(M[0] - F1[0], M[1] - F1[1]);
  const d2 = Math.hypot(M[0] - F2[0], M[1] - F2[1]);
  const sq = (n: number) => num(n * n, 2);
  const eq = { circle: `x² + y² = ${sq(a)}`, ellipse: `x²/${sq(a)} + y²/${sq(b)} = 1`, parabola: `y² = ${num(2 * v.p, 1)}x`, hyperbola: `x²/${sq(a)} − y²/${sq(b)} = 1` }[kind];
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Conic section with its foci')}>
          {Array.from({ length: 24 }, (_, i) => <line key={`x${i}`} x1={(cx % s) + i * s} x2={(cx % s) + i * s} y1={0} y2={400} stroke={C.grid} />)}
          {Array.from({ length: 15 }, (_, i) => <line key={`y${i}`} y1={(cy % s) + i * s} y2={(cy % s) + i * s} x1={0} x2={W} stroke={C.grid} />)}
          <line x1={0} x2={W} y1={cy} y2={cy} stroke="#94a3b8" strokeWidth={1.4} />
          <line x1={cx} x2={cx} y1={0} y2={400} stroke="#94a3b8" strokeWidth={1.4} />
          {kind === 'hyperbola' && (
            <g stroke={C.soft} strokeDasharray="6 5">
              <line x1={X(-12)} y1={Y((-12 * b) / a)} x2={X(12)} y2={Y((12 * b) / a)} />
              <line x1={X(-12)} y1={Y((12 * b) / a)} x2={X(12)} y2={Y((-12 * b) / a)} />
            </g>
          )}
          {kind === 'parabola' && <line x1={X(-v.p / 2)} x2={X(-v.p / 2)} y1={0} y2={400} stroke={C.green} strokeWidth={2} strokeDasharray="6 5" />}
          <g fill="none" stroke={C.indigo} strokeWidth={3}>
            {kind === 'circle' && <circle cx={cx} cy={cy} r={a * s} />}
            {kind === 'ellipse' && <ellipse cx={cx} cy={cy} rx={a * s} ry={b * s} />}
            {kind === 'parabola' && <path d={line((y) => [(y * y) / (2 * v.p), y], -7.4, 7.4)} />}
            {kind === 'hyperbola' && (
              <>
                <path d={line((q) => [a * Math.cosh(q), b * Math.sinh(q)], -2.6, 2.6)} />
                <path d={line((q) => [-a * Math.cosh(q), b * Math.sinh(q)], -2.6, 2.6)} />
              </>
            )}
          </g>
          {kind === 'parabola' && <line x1={X(-v.p / 2)} y1={Y(M[1])} x2={X(M[0])} y2={Y(M[1])} stroke={C.green} strokeWidth={2.5} />}
          <line x1={X(F1[0])} y1={Y(0)} x2={X(M[0])} y2={Y(M[1])} stroke={C.rose} strokeWidth={2.5} />
          {(kind === 'ellipse' || kind === 'hyperbola') && <line x1={X(F2[0])} y1={Y(0)} x2={X(M[0])} y2={Y(M[1])} stroke={C.amber} strokeWidth={2.5} />}
          {[...(kind === 'circle' ? [[0, 'O']] : kind === 'parabola' ? [[F1[0], 'E']] : [[F1[0], 'E'], [F2[0], 'E′']])].map(([x, l]) => (
            <g key={l}>
              <circle cx={X(Number(x))} cy={cy} r={5} fill={C.ink} />
              <text x={X(Number(x))} y={cy + 20} {...ft(14)} fontWeight={700} fill={C.ink} textAnchor="middle">{l}</text>
            </g>
          ))}
          {!locked && kind !== 'parabola' && (
            <Drag x={X(a)} y={cy} step={s / 2} label={tr('End {name}: move it', { name: kind === 'circle' ? 'ρ' : 'α' })} onMove={(x) => set({ a: snap((x - cx) / s, 1, 6, 0.5) })}>
              <Grip x={X(a)} y={cy} color={C.indigo} />
            </Drag>
          )}
          {!locked && (kind === 'ellipse' || kind === 'hyperbola') && (
            <Drag x={cx} y={Y(b)} step={s / 2} label={tr('End {name}: move it', { name: 'β' })} onMove={(_x, y) => set({ b: snap((cy - y) / s, 1, kind === 'ellipse' ? v.a : 6, 0.5) })}>
              <Grip x={cx} y={Y(b)} color={C.indigo} />
            </Drag>
          )}
          {!locked && kind === 'parabola' && (
            <Drag x={X(F1[0])} y={cy} step={s / 4} label={tr('The focus: move it')} onMove={(x) => set({ p: snap(((x - cx) / s) * 2, 1, 8, 0.5) })}>
              <Grip x={X(F1[0])} y={cy} color={C.ink} />
            </Drag>
          )}
          <Drag x={X(M[0])} y={Y(M[1])} off={locked} step={14} label={tr('Point {name}: move it', { name: 'M' })} onMove={(px, py) => set({ at: conicAt(kind, a, b, (px - cx) / s, (cy - py) / s) })}>
            {locked ? <circle cx={X(M[0])} cy={Y(M[1])} r={7} fill={C.rose} stroke="#fff" strokeWidth={2} /> : <Grip x={X(M[0])} y={Y(M[1])} color={C.rose} />}
          </Drag>
          <text x={X(M[0]) + 10} y={Y(M[1]) - 12} {...ft(14)} fontWeight={700} fill={C.rose} stroke="#fff" strokeWidth={4} paintOrder="stroke">M</text>
          <text x={16} y={26} {...ft(16)} fontWeight={700} fill={C.indigo} stroke="#fff" strokeWidth={4} paintOrder="stroke">{eq}</text>
        </Stage>
      }
      controls={
        <>
          <Choice value={kind} options={[{ id: 'circle', label: tr('Circle') }, { id: 'ellipse', label: tr('Ellipse') }, { id: 'parabola', label: tr('Parabola') }, { id: 'hyperbola', label: tr('Hyperbola') }]} onChange={(x) => set({ kind: x })} />
          {kind !== 'parabola' && <Slider label={kind === 'circle' ? 'ρ' : 'α'} value={v.a} min={1} max={6} step={0.5} onChange={(x) => set({ a: x })} />}
          {(kind === 'ellipse' || kind === 'hyperbola') && <Slider label="β" value={b} min={1} max={kind === 'ellipse' ? v.a : 6} step={0.5} onChange={(x) => set({ b: x })} />}
          {kind === 'parabola' && <Slider label="p" value={v.p} min={1} max={8} step={0.5} onChange={(p) => set({ p })} />}
          <Slider label={tr('Move the point M')} value={v.at} min={0} max={100} show=" " onChange={(at) => set({ at })} />
        </>
      }
      readouts={
        <>
          {kind !== 'circle' && <Read k={tr('Eccentricity ε')} tone="indigo">{num(k.e, 3)}</Read>}
          {kind === 'circle' && <Read k={tr('Distance OM')} tone="rose">{num(d1)}</Read>}
          {kind === 'ellipse' && <Read k="ME + ME′" tone="rose">{num(d1)} + {num(d2)} = {num(d1 + d2)}</Read>}
          {kind === 'hyperbola' && <Read k="|ME − ME′|" tone="rose">{num(Math.abs(d1 - d2))}</Read>}
          {kind === 'parabola' && <Read k={tr('ME and distance from the directrix')} tone="rose">{num(d1)} = {num(M[0] + v.p / 2)}</Read>}
          {(kind === 'ellipse' || kind === 'hyperbola') && <Read k={tr('Focal distance 2γ')}>{num(2 * k.c)}</Read>}
        </>
      }
      note={{
        circle: tr('Every point is at the same distance from the centre.'),
        ellipse: tr('Wherever M goes, the sum of its distances from the two foci stays 2α.'),
        parabola: tr('Every point is as far from the focus as from the directrix (the green line).'),
        hyperbola: tr('Wherever M goes, the difference of its distances from the two foci stays 2α.'),
      }[kind]}
    />
  );
};

