import React, { useMemo } from 'react';
import { Dices } from 'lucide-react';
import { chances, histogram, linearSystem, progression, quadratic, readNumbers, seeded, statistics, throwOnce, vectors, type ChanceKind } from '@shared/lab/models2';
import { t as tr } from '../../i18n';
import { useAnswer, Ans, Arrow, C, Check, Choice, Drag, LabButton, LabFrame, Plot, Read, Slider, Stage, TextField, ft, num, snap as fitTo, useLab, type LabProps } from './kit';

const W = 640;
/** "3x − 2y + 5": terms with their signs, zeros left out. */
function terms(parts: Array<[number, string]>): string {
  const out = parts.filter(([k]) => k !== 0).map(([k, x], i) => `${k < 0 ? (i ? ' − ' : '−') : i ? ' + ' : ''}${Math.abs(k) === 1 && x ? '' : num(Math.abs(k))}${x}`);
  return out.join('') || '0';
}

/* ---------- Quadratic ---------- */

export const QuadraticLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { a: 1, b: -2, c: -3, sign: true });
  const f = (x: number) => v.a * x * x + v.b * x + v.c;
  const q = quadratic(v.a, v.b, v.c);
  const same = v.a > 0 ? '+' : '−', other = v.a > 0 ? '−' : '+';
  const X = (x: number) => 40 + ((x + 8) / 16) * (W - 54);
  const cuts = q.roots.filter((r) => Math.abs(r) < 8);
  const edges = [-8, ...cuts, 8];
  /** The parabola moves with its vertex and keeps its shape: α stays. */
  const moveVertex = (x: number, y: number) => {
    const b = fitTo(-2 * v.a * x, -8, 8, 0.5);
    set({ b, c: fitTo(y + (b * b) / (4 * v.a), -8, 8, 0.5) });
  };
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={440} label={tr('Parabola with its roots, vertex and sign')}>
          <Plot size={[W, 380]} x={[-8, 8]} y={[-10, 10]} xLabel="x" yLabel="y" lines={[{ f, color: C.indigo, width: 3.2 }]} marks={q.vertex ? [{ x: q.vertex[0], color: '#94a3b8' }] : []} dots={[...q.roots.map((x, i) => ({ x, y: 0, color: C.rose, label: q.roots.length > 1 ? `x${'₁₂'[i]}` : 'x₀' })), ...(q.vertex ? [{ x: q.vertex[0], y: q.vertex[1], color: C.green, label: 'K', drag: locked ? undefined : { label: tr('Vertex {name}: move it', { name: 'K' }), step: 0.5, to: moveVertex } }] : []), { x: 0, y: v.c, color: C.amber, drag: locked ? undefined : { label: tr('Where it meets the y axis: move it'), step: 0.5, to: (_x: number, y: number) => set({ c: fitTo(y, -8, 8, 0.5) }) } }]} />
          {v.sign && v.a !== 0 && (
            <g>
              <line x1={X(-8)} x2={X(8)} y1={408} y2={408} stroke={C.soft} strokeWidth={2} />
              {edges.slice(1).map((e, i) => {
                const mid = (edges[i] + e) / 2;
                const s = f(mid) > 0;
                return <text key={i} x={X(mid)} y={399} {...ft(17)} fontWeight={800} fill={s ? C.green : C.rose} textAnchor="middle">{s ? '+' : '−'}</text>;
              })}
              {cuts.map((r) => (
                <g key={r}>
                  <circle cx={X(r)} cy={408} r={4} fill={C.rose} />
                  <text x={X(r)} y={428} {...ft(12)} fontWeight={600} fill={C.ink} textAnchor="middle"><Ans>{num(r)}</Ans></text>
                </g>
              ))}
              <text x={8} y={412} {...ft(12)} fontWeight={600} fill={C.soft}>f(x)</text>
            </g>
          )}
        </Stage>
      }
      controls={
        <>
          <Slider label="α" value={v.a} min={-4} max={4} step={0.25} onChange={(a) => set({ a })} />
          <Slider label="β" value={v.b} min={-8} max={8} step={0.5} onChange={(b) => set({ b })} />
          <Slider label="γ" value={v.c} min={-8} max={8} step={0.5} onChange={(c) => set({ c })} />
          <Check label={tr('Sign of the trinomial')} value={v.sign} onChange={(sign) => set({ sign })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Formula')} tone="indigo">{terms([[v.a, 'x²'], [v.b, 'x'], [v.c, '']])}</Read>
          <Read k={tr('Discriminant Δ')}>{num(q.D)}</Read>
          <Read k={q.roots.length === 1 ? tr('Root') : tr('Roots')} tone="rose">{q.roots.length ? q.roots.map((r) => num(r)).join(' ; ') : tr('none')}</Read>
          {q.vertex && <Read k={tr('Vertex K')} tone="green">({num(q.vertex[0])} ; {num(q.vertex[1])})</Read>}
          {v.a !== 0 && q.roots.length > 0 && <Read k={tr('Sum S and product P')}>{num(-v.b / v.a)} ; {num(v.c / v.a)}</Read>}
        </>
      }
      note={
        v.a === 0
          ? tr('With α = 0 this is no longer a trinomial: the graph is a straight line.')
          : q.D < -1e-12
            ? tr('Δ < 0: no roots. The trinomial has the sign of α everywhere ({s}).', { s: same })
            : q.roots.length === 1
              ? tr('Δ = 0: one double root. The parabola touches the x axis there.')
              : tr('Δ > 0: two roots. Outside them the sign is that of α ({s}), between them the opposite ({o}).', { s: same, o: other })
      }
    />
  );
};

/* ---------- Vectors ---------- */

export const VectorsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { ax: 4, ay: 1, bx: 1, by: 3, k: 1, l: 1, show: 'sum' });
  const r = vectors(v.ax, v.ay, v.bx, v.by);
  const s = 30, cx = W / 2, cy = 210;
  const X = (x: number) => cx + x * s, Y = (y: number) => cy - y * s;
  const snap = (n: number, most: number) => Math.max(-most, Math.min(most, Math.round(n * 2) / 2));
  const arrow = (x: number, y: number, color: string, label: string, from: [number, number] = [0, 0], dash = false) => <Arrow x={X(from[0])} y={Y(from[1])} dx={x * s} dy={-y * s} color={color} label={label} width={dash ? 2 : 3.5} dash={dash} />;
  const sx = v.k * v.ax + v.l * v.bx, sy = v.k * v.ay + v.l * v.by;
  // Plain letters: the arrow above a letter is missing from many fonts.
  const A = 'α', B = 'β';
  const showSum = v.show === 'sum', showProj = v.show === 'dot' && r.proj;
  const says = r.dot === 0 ? tr('The inner product is zero: the vectors are perpendicular.') : r.det === 0 ? (r.dot > 0 ? tr('The determinant is zero: they are parallel, with the same direction.') : tr('The determinant is zero: they are parallel, with opposite directions.')) : r.dot > 0 ? tr('The inner product is positive: the angle is acute.') : tr('The inner product is negative: the angle is obtuse.');
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={420} label={tr('Two vectors on the plane')}>
          {Array.from({ length: 21 }, (_, i) => i - 10).map((i) => <line key={`x${i}`} x1={X(i)} x2={X(i)} y1={0} y2={420} stroke={i ? '#eef2f7' : '#94a3b8'} strokeWidth={i ? 1 : 1.6} />)}
          {Array.from({ length: 15 }, (_, i) => i - 7).map((i) => <line key={`y${i}`} x1={0} x2={W} y1={Y(i)} y2={Y(i)} stroke={i ? '#eef2f7' : '#94a3b8'} strokeWidth={i ? 1 : 1.6} />)}
          {[1, 5, -5].map((i) => <React.Fragment key={i}><text x={X(i)} y={cy + 15} {...ft(11)} fill={C.soft} textAnchor="middle">{num(i)}</text><text x={cx - 6} y={Y(i) + 4} {...ft(11)} fill={C.soft} textAnchor="end">{num(i)}</text></React.Fragment>)}
          {showSum && (
            <>
              {arrow(v.l * v.bx, v.l * v.by, '#fda4af', '', [v.k * v.ax, v.k * v.ay], true)}
              {arrow(v.k * v.ax, v.k * v.ay, '#a5b4fc', '', [v.l * v.bx, v.l * v.by], true)}
              {arrow(sx, sy, C.green, terms([[v.k, A], [v.l, B]]))}
            </>
          )}
          {showProj && (
            <>
              <line x1={X(v.bx)} y1={Y(v.by)} x2={X(r.proj![0])} y2={Y(r.proj![1])} stroke={C.soft} strokeWidth={1.8} strokeDasharray="5 5" />
              <line x1={X(0)} y1={Y(0)} x2={X(r.proj![0])} y2={Y(r.proj![1])} stroke={C.amber} strokeWidth={8} strokeOpacity={0.45} strokeLinecap="round" />
            </>
          )}
          {arrow(v.ax, v.ay, C.indigo, A)}
          {arrow(v.bx, v.by, C.rose, B)}
          {([['ax', 'ay', C.indigo, 'α'], ['bx', 'by', C.rose, 'β']] as const).map(([x, y, color, name]) => (
            <Drag key={name} x={X(v[x])} y={Y(v[y])} step={15} off={locked} label={tr('Tip of the vector {name}: move it', { name })} onMove={(px, py) => set({ [x]: snap((px - cx) / s, 9), [y]: snap((cy - py) / s, 6) })}>
              <circle cx={X(v[x])} cy={Y(v[y])} r={20} fill="transparent" />
              <circle cx={X(v[x])} cy={Y(v[y])} r={6} fill={color} fillOpacity={0.35} stroke={color} />
            </Drag>
          ))}
        </Stage>
      }
      controls={
        <>
          <Slider label={`${A}: x`} value={v.ax} min={-9} max={9} step={0.5} onChange={(ax) => set({ ax })} />
          <Slider label={`${A}: y`} value={v.ay} min={-6} max={6} step={0.5} onChange={(ay) => set({ ay })} />
          <Slider label={`${B}: x`} value={v.bx} min={-9} max={9} step={0.5} onChange={(bx) => set({ bx })} />
          <Slider label={`${B}: y`} value={v.by} min={-6} max={6} step={0.5} onChange={(by) => set({ by })} />
          <Choice label={tr('Show')} value={v.show as 'sum' | 'dot'} options={[{ id: 'sum', label: tr('Combination κα + λβ') }, { id: 'dot', label: tr('Projection of β on α') }]} onChange={(show) => set({ show })} />
          {showSum && <Slider label="κ" value={v.k} min={-3} max={3} step={0.5} onChange={(k) => set({ k })} />}
          {showSum && <Slider label="λ" value={v.l} min={-3} max={3} step={0.5} onChange={(l) => set({ l })} />}
        </>
      }
      readouts={
        <>
          <Read k={`|${A}| ; |${B}|`}>{num(r.A)} ; {num(r.B)}</Read>
          <Read k={tr('Angle')}>{r.angle === null ? '—' : `${num(r.angle, 1)}°`}</Read>
          <Read k={tr('Inner product')} tone="amber">{num(r.dot)}</Read>
          <Read k={tr('Determinant')}>{num(r.det)}</Read>
          {showSum && <Read k={tr('Combination')} tone="green">({num(sx)} ; {num(sy)})</Read>}
        </>
      }
      note={says}
    />
  );
};

/* ---------- Linear systems ---------- */

export const LinearSystemLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { a1: 1, b1: 1, c1: 4, a2: 1, b2: -2, c2: -2 });
  const answer = useAnswer();
  const r = linearSystem(v.a1, v.b1, v.c1, v.a2, v.b2, v.c2);
  const line = (a: number, b: number, c: number, color: string, label: string) => (b !== 0 ? { f: (x: number) => (c - a * x) / b, color, width: 3, label } : { pts: (a !== 0 ? [[c / a, -40], [c / a, 40]] : []) as Array<[number, number]>, color, width: 3, label });
  const eq = (a: number, b: number, c: number) => `${terms([[a, 'x'], [b, 'y']])} = ${num(c)}`;
  /** Each line is moved, parallel to itself, from where it meets an axis. */
  const hand = (n: 1 | 2, a: number, b: number, c: number, color: string) => {
    if (!a && !b) return [];
    const onY = b !== 0 && Math.abs(c / b) <= 7.5;
    return [{ x: onY || !a ? 0 : c / a, y: onY || !a ? c / b : 0, color, hollow: true, drag: { label: tr('Line {name}: move it', { name: n === 1 ? 'ε₁' : 'ε₂' }), step: onY || !a ? Math.abs(1 / b) : Math.abs(1 / a), to: (x: number, y: number) => set({ [n === 1 ? 'c1' : 'c2']: fitTo(onY || !a ? b * y : a * x, -12, 12) }) } }];
  };
  const hands = [...hand(1, v.a1, v.b1, v.c1, C.indigo), ...hand(2, v.a2, v.b2, v.c2, C.rose)];
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={420} label={tr('Two lines and where they meet')}>
          <Plot size={[W, 418]} x={[-12, 12]} y={[-8, 8]} xLabel="x" yLabel="y" lines={[line(v.a1, v.b1, v.c1, C.indigo, 'ε₁'), line(v.a2, v.b2, v.c2, C.rose, 'ε₂')]} dots={[...(r.kind === 'one' ? [{ x: r.x, y: r.y, color: C.green, label: answer(`(${num(r.x)} ; ${num(r.y)})`), drop: true }] : []), ...(locked ? [] : hands)]} />
        </Stage>
      }
      controls={
        <>
          <p className="font-mono text-sm font-semibold text-indigo-700">ε₁: {eq(v.a1, v.b1, v.c1)}</p>
          <Slider label="α₁" value={v.a1} min={-6} max={6} onChange={(a1) => set({ a1 })} />
          <Slider label="β₁" value={v.b1} min={-6} max={6} onChange={(b1) => set({ b1 })} />
          <Slider label="γ₁" value={v.c1} min={-12} max={12} onChange={(c1) => set({ c1 })} />
          <p className="font-mono text-sm font-semibold text-rose-700">ε₂: {eq(v.a2, v.b2, v.c2)}</p>
          <Slider label="α₂" value={v.a2} min={-6} max={6} onChange={(a2) => set({ a2 })} />
          <Slider label="β₂" value={v.b2} min={-6} max={6} onChange={(b2) => set({ b2 })} />
          <Slider label="γ₂" value={v.c2} min={-12} max={12} onChange={(c2) => set({ c2 })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Determinant D')}>{num(r.D)}</Read>
          <Read k="Dx ; Dy">{num(r.Dx)} ; {num(r.Dy)}</Read>
          <Read k={tr('Solution of the system')} tone="green">{r.kind === 'one' ? `x = ${num(r.x, 3)} ; y = ${num(r.y, 3)}` : r.kind === 'none' ? tr('none') : tr('infinitely many')}</Read>
        </>
      }
      note={r.kind === 'one' ? tr('D ≠ 0: the lines meet at one point, the only solution: x = Dx/D, y = Dy/D.') : r.kind === 'none' ? tr('D = 0 and the lines are parallel: the system is impossible.') : tr('D = 0 and both equations describe the same line: every point on it is a solution.')}
    />
  );
};

/* ---------- Progressions ---------- */

export const ProgressionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { kind: 'arithmetic', a: 2, d: 1.5, l: 1.4, n: 10, sums: false });
  const kind = v.kind === 'geometric' ? 'geometric' : 'arithmetic';
  const p = progression(kind, v.a, kind === 'arithmetic' ? v.d : v.l, v.n);
  const shown = v.sums ? p.sums : p.terms;
  const lo = Math.min(0, ...shown), hi = Math.max(0, ...shown);
  const pad = (hi - lo || 1) * 0.12;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Terms of a progression')}>
          <Plot size={[W, 398]} x={[0, v.n + 1]} y={[lo < 0 ? lo - pad : 0, hi + pad]} xLabel="ν" yLabel={v.sums ? 'Sν' : 'αν'} bars={shown.map((h, i) => ({ x: i + 0.72, w: 0.56, h, color: v.sums ? '#a7f3d0' : '#c7d2fe' }))} dots={shown.map((y, i) => ({ x: i + 1, y, color: v.sums ? C.green : C.indigo }))} marks={v.sums && p.limit !== null ? [{ y: p.limit, color: C.amber, label: `S = ${num(p.limit)}` }] : []} />
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('Progression')} value={kind} options={[{ id: 'arithmetic', label: tr('Arithmetic') }, { id: 'geometric', label: tr('Geometric') }]} onChange={(x) => set({ kind: x })} />
          <Slider label={tr('First term α₁')} value={v.a} min={-10} max={10} step={0.5} onChange={(a) => set({ a })} />
          {kind === 'arithmetic' ? <Slider label={tr('Difference ω')} value={v.d} min={-5} max={5} step={0.5} onChange={(d) => set({ d })} /> : <Slider label={tr('Ratio λ')} value={v.l} min={-2} max={2} step={0.1} onChange={(l) => l !== 0 && set({ l })} />}
          <Slider label={tr('Number of terms ν')} value={v.n} min={2} max={20} onChange={(n) => set({ n })} />
          <Check label={tr('Show the sums of the first terms')} value={v.sums} onChange={(sums) => set({ sums })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Terms')}>{p.terms.slice(0, 4).map((x) => num(x)).join(' ; ')}…</Read>
          <Read k={tr('Last term')} tone="indigo">{num(p.terms[v.n - 1])}</Read>
          <Read k={tr('Sum of them all')} tone="green">{num(p.sums[v.n - 1])}</Read>
          {p.limit !== null && <Read k={tr('Sum of infinitely many')} tone="amber">{num(p.limit)}</Read>}
        </>
      }
      note={kind === 'arithmetic' ? tr('Each term is the one before plus ω. The tops lie on a straight line.') : Math.abs(v.l) < 1 ? tr('Each term is the one before times λ. With |λ| < 1 the terms go to zero and the sum settles at α₁ / (1 − λ).') : tr('Each term is the one before times λ. With |λ| > 1 it grows faster and faster.')}
    />
  );
};

/* ---------- Statistics ---------- */

const MARKS = '12 14 15 15 16 11 9 18 13 14 14 17 10 12 15 19 13 8 14 16';
export const StatisticsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { data: MARKS, classes: 5, add: 0, times: 1 });
  const typed = useMemo(() => readNumbers(v.data), [v.data]);
  const xs = typed.map((x) => x * v.times + v.add);
  const ok = xs.length >= 2;
  const s = statistics(ok ? xs : [0, 1]);
  const h = histogram(ok ? xs : [0, 1], v.classes);
  const top = Math.max(1, ...h.bins);
  const end = h.lo + h.width * h.bins.length;
  const pad = (end - h.lo) * 0.08 || 1;
  const x: [number, number] = [h.lo - pad, end + pad];
  const X = (q: number) => 40 + ((q - x[0]) / (x[1] - x[0])) * (W - 54);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={420} label={tr('Histogram and box plot of the data')}>
          {ok ? (
            <>
              <Plot size={[W, 320]} x={x} y={[0, top * 1.15]} xLabel="x" yLabel={tr('how many')} bars={h.bins.map((n, i) => ({ x: h.lo + i * h.width, w: h.width * 0.97, h: n, color: '#a5b4fc' }))} marks={[{ x: s.mean, left: s.mean < s.median, color: C.rose, label: 'x̄' }, { x: s.median, left: s.median < s.mean, color: C.green, label: 'δ' }]} />
              <g transform="translate(0 366)">
                <path d={`M${X(s.sorted[0])} -10v20M${X(s.sorted[0])} 0H${X(s.q1)}M${X(s.q3)} 0H${X(s.sorted[s.n - 1])}M${X(s.sorted[s.n - 1])} -10v20`} stroke={C.ink} strokeWidth={2} />
                <rect x={X(s.q1)} y={-17} width={Math.max(2, X(s.q3) - X(s.q1))} height={34} fill="#e0e7ff" stroke={C.indigo} strokeWidth={2} />
                <line x1={X(s.median)} x2={X(s.median)} y1={-17} y2={17} stroke={C.green} strokeWidth={3.5} />
                <circle cx={X(s.mean)} r={4.5} fill={C.rose} />
                <text x={X(s.q1)} y={36} {...ft(12)} fill={C.ink} textAnchor="middle">Q₁</text>
                <text x={X(s.q3)} y={36} {...ft(12)} fill={C.ink} textAnchor="middle">Q₃</text>
              </g>
            </>
          ) : <text x={W / 2} y={200} {...ft(15)} fill={C.soft} textAnchor="middle">{tr('Write at least two numbers.')}</text>}
        </Stage>
      }
      controls={
        <>
          <TextField mono rows={3} max={1200} label={tr('Your data, with spaces between them')} value={v.data} ok={ok} error={tr('Write at least two numbers.')} onChange={(data) => set({ data })} />
          <Slider label={tr('Classes')} value={v.classes} min={2} max={12} onChange={(classes) => set({ classes })} />
          <Slider label={tr('Add c to all of them')} value={v.add} min={-10} max={10} step={0.5} onChange={(add) => set({ add })} />
          <Slider label={tr('Multiply all of them by c')} value={v.times} min={0.5} max={3} step={0.1} onChange={(times) => set({ times })} />
        </>
      }
      readouts={
        ok && (
          <>
            <Read k={tr('Size ν')}>{num(s.n)}</Read>
            <Read k={tr('Mean x̄')} tone="rose">{num(s.mean)}</Read>
            <Read k={tr('Median δ')} tone="green">{num(s.median)}</Read>
            <Read k={tr('Mode')}>{s.modes.length ? s.modes.slice(0, 3).map((m) => num(m)).join(' ; ') : tr('none')}</Read>
            <Read k={tr('Range R')}>{num(s.range)}</Read>
            <Read k={tr('Variance s²')}>{num(s.variance)}</Read>
            <Read k={tr('Standard deviation s')}>{num(s.sd)}</Read>
            <Read k={tr('Coefficient of variation')}>{num(s.cv * 100, 1)}%</Read>
          </>
        )
      }
      note={s.cv <= 0.1 ? tr('The coefficient of variation is at most 10%: the sample is homogeneous.') : tr('The coefficient of variation is over 10%: the sample is not homogeneous. Adding a number to all of them moves the mean but leaves s alone; multiplying changes both.')}
    />
  );
};

/* ---------- Probability ---------- */

export const ProbabilityLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { kind: 'two-dice', p: 0.3, n: 0, seed: 1, watch: 7 });
  const kind = v.kind as ChanceKind;
  const known = chances(kind, v.p);
  const yes = kind === 'coin' || kind === 'own';
  const want = yes ? 1 : known.some((c) => c.value === v.watch) ? v.watch : known[known.length - 1].value;
  const run = useMemo(() => {
    const rand = seeded(v.seed);
    const count = new Map<number, number>();
    const path: Array<[number, number]> = [];
    const last: number[] = [];
    let hits = 0;
    const every = Math.max(1, Math.floor(v.n / 300));
    for (let i = 1; i <= v.n; i++) {
      const x = throwOnce(kind, rand, v.p);
      count.set(x, (count.get(x) ?? 0) + 1);
      if (x === want) hits++;
      if (i % every === 0 || i < 20) path.push([i, hits / i]);
      if (i > v.n - 12) last.push(x);
    }
    return { count, path, hits, last };
  }, [kind, v.n, v.seed, v.p, want]);
  const p = known.find((c) => c.value === want)!.p;
  const name = (x: number) => (yes ? (kind === 'coin' ? (x ? tr('heads') : tr('tails')) : x ? tr('success') : tr('failure')) : String(x));
  const throwMore = (k: number) => set({ n: Math.min(10000, v.n + k) });
  const top = Math.max(...known.map((c) => c.p), ...known.map((c) => (v.n ? (run.count.get(c.value) ?? 0) / v.n : 0))) * 1.2;
  const step = (W - 60) / known.length;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={420} label={tr('Results of the throws against the probabilities')}>
          <g transform="translate(40 24)">
            {known.map((c, i) => {
              const f = v.n ? (run.count.get(c.value) ?? 0) / v.n : 0;
              const x = i * step + step / 2, w = Math.min(46, step * 0.62);
              return (
                <g key={c.value}>
                  <rect x={x - w / 2} width={w} y={150 - (f / top) * 150} height={(f / top) * 150} rx={3} fill={c.value === want ? C.indigo : '#a5b4fc'} />
                  <line x1={x - w / 2 - 5} x2={x + w / 2 + 5} y1={150 - (c.p / top) * 150} y2={150 - (c.p / top) * 150} stroke={C.rose} strokeWidth={3} />
                  <text x={x} y={168} {...ft(12.5)} fontWeight={600} fill={C.ink} textAnchor="middle">{name(c.value)}</text>
                </g>
              );
            })}
            <line x1={0} x2={W - 60} y1={150} y2={150} stroke="#94a3b8" />
          </g>
          <text x={44} y={16} {...ft(12)} fontWeight={600} fill={C.soft}>{run.last.length ? `${tr('Last throws:')} ${run.last.map(name).join(', ')}` : tr('No throws yet.')}</text>
          <Plot at={[0, 205]} size={[W, 213]} x={[0, Math.max(20, v.n)]} y={[0, Math.min(1, Math.max(0.2, p * 2))]} xLabel={tr('throws')} yLabel="f" lines={[{ f: () => p, color: C.rose, dash: true }, { pts: run.path, color: C.indigo, width: 2.2 }]} />
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('What to throw')} value={kind} options={[{ id: 'coin', label: tr('Coin') }, { id: 'die', label: tr('One die') }, { id: 'two-dice', label: tr('Sum of two dice') }, { id: 'own', label: tr('Your own chance') }]} onChange={(x) => set({ kind: x, n: 0 })} />
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 10, 100, 1000].map((k) => <LabButton key={k} primary={k === 100} disabled={v.n >= 10000} onClick={() => throwMore(k)}><Dices className="h-3.5 w-3.5 shrink-0" />+{k}</LabButton>)}
            <LabButton className="col-span-2" onClick={() => set({ n: 0, seed: (v.seed % 9999) + 1 })}>{tr('Start again')}</LabButton>
          </div>
          {kind === 'own' && <Slider label={tr('Probability of success')} value={v.p} min={0.05} max={0.95} step={0.05} onChange={(x) => set({ p: x })} />}
          {!yes && <Slider label={tr('Watch the result')} value={want} min={known[0].value} max={known[known.length - 1].value} onChange={(watch) => set({ watch })} />}
        </>
      }
      readouts={
        <>
          <Read k={tr('Throws ν')}>{num(v.n)}</Read>
          <Read k={tr('Times it came: {x}', { x: name(want) })}>{num(run.hits)}</Read>
          <Read k={tr('Relative frequency')} tone="indigo">{v.n ? num(run.hits / v.n, 3) : '—'}</Read>
          <Read k={tr('Probability')} tone="rose">{num(p, 3)}</Read>
        </>
      }
      note={tr('Red marks show the probabilities, bars what really came. With few throws they differ; the more throws, the closer the relative frequency comes to the probability.')}
    />
  );
};
