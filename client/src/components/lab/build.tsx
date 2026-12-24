import React, { useMemo, useRef, useState } from 'react';
import { Pencil, RotateCw, Trash2 } from 'lucide-react';
import { readCircuit, solveCircuit, writeCircuit, type Part, type PartKind } from '@shared/lab/models2';
import { compileExpression } from '@shared/diagram/expr';
import { defaultParam, freeLetters, readParams, writeParams, type Param } from '@shared/lab/custom';
import { t as tr } from '../../i18n';
import { useAnswer, C, Check, Choice, FN, LabButton, LabFrame, PlayBar, Plot, Read, Slider, Stage, TextField, ft, num, useClock, useFrames, useLab, type LabProps } from './kit';

/** Experiments the class builds itself: a circuit, or any formula with its own sliders. */
const W = 640;

/* ---------- Circuit builder ---------- */

const COLS = 8, ROWS = 5, GAP = 76, LEFT = 54, TOP = 38;
const PARTS: Array<{ id: PartKind; label: string; value: number }> = [
  { id: 'wire', label: tr('Wire'), value: 0 },
  { id: 'battery', label: tr('Source'), value: 12 },
  { id: 'resistor', label: tr('Resistor'), value: 6 },
  { id: 'lamp', label: tr('Lamp'), value: 4 },
  { id: 'switch', label: tr('Switch'), value: 0 },
  { id: 'ammeter', label: tr('Ammeter'), value: 0 },
  { id: 'voltmeter', label: tr('Voltmeter'), value: 0 },
];
export const FIRST_CIRCUIT = 'b 1,3 1,2 12 1;w 1,2 1,1 0;s 1,1 2,1 0 0;w 2,1 3,1 0;r 3,1 4,1 6;w 4,1 5,1 0;w 5,1 5,2 0;l 5,2 5,3 4;w 5,3 4,3 0;a 4,3 3,3 0;w 3,3 2,3 0;w 2,3 1,3 0';
const place = (k: string): [number, number] => {
  const [x, y] = k.split(',').map(Number);
  return [LEFT + x * GAP, TOP + y * GAP];
};

const PartPicture: React.FC<{ p: Part; I: number; U: number; name: string; picked: boolean; hidden?: boolean }> = ({ p, I, U, name, picked }) => {
  const [x1, y1] = place(p.a), [x2, y2] = place(p.b);
  const upright = x1 === x2;
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const glow = p.kind === 'lamp' ? Math.min(1, (I * I * p.value) / 12) : 0;
  const pen = { stroke: picked ? C.indigo : C.ink, strokeWidth: picked ? 3.5 : 2.5 };
  const answer = useAnswer();
  const text = p.kind === 'resistor' || p.kind === 'lamp' ? `${num(p.value, 1)} Ω` : p.kind === 'battery' ? `${num(p.value, 1)} V` : p.kind === 'ammeter' ? answer(`${num(Math.abs(I))} A`) : p.kind === 'voltmeter' ? answer(`${num(Math.abs(U))} V`) : '';
  const strong = p.kind === 'ammeter' ? C.sky : p.kind === 'voltmeter' ? C.rose : C.ink;
  return (
    <g>
      <g transform={`translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${angle})`} {...pen} fill="none">
        {glow > 0.01 && <circle r={18 + glow * 16} fill="#fde047" fillOpacity={0.25 + glow * 0.6} stroke="none" />}
        {p.kind === 'wire' && <path d={`M${-GAP / 2} 0H${GAP / 2}`} />}
        {p.kind === 'resistor' && <><path d={`M${-GAP / 2} 0H-22M22 0H${GAP / 2}`} /><rect x={-22} y={-9} width={44} height={18} fill="#fff" /></>}
        {p.kind === 'lamp' && <><path d={`M${-GAP / 2} 0H-15M15 0H${GAP / 2}`} /><circle r={15} fill={glow > 0.01 ? `rgba(253,224,71,${0.3 + glow * 0.7})` : '#fff'} /><path d="M-10.5 -10.5L10.5 10.5M10.5 -10.5L-10.5 10.5" /></>}
        {p.kind === 'battery' && <><path d={`M${-GAP / 2} 0H-5M5 0H${GAP / 2}`} /><path d="M-5 -10V10" strokeWidth={6} /><path d="M5 -18V18" /></>}
        {p.kind === 'switch' && <><path d={`M${-GAP / 2} 0H-18M18 0H${GAP / 2}`} /><path d={p.open ? 'M-18 0L12 -19' : 'M-18 0H18'} /><circle cx={-18} r={3.5} fill={pen.stroke} /><circle cx={18} r={3.5} fill={pen.stroke} /></>}
        {(p.kind === 'ammeter' || p.kind === 'voltmeter') && <><path d={`M${-GAP / 2} 0H-16M16 0H${GAP / 2}`} /><circle r={16} fill="#fff" stroke={picked ? C.indigo : strong} /></>}
      </g>
      {(p.kind === 'ammeter' || p.kind === 'voltmeter') && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 1} fontSize={16} fontWeight={800} fill={strong} textAnchor="middle" dominantBaseline="central">{p.kind === 'ammeter' ? 'A' : 'V'}</text>}
      {p.kind === 'battery' && <text x={x2 + (x1 - x2) * 0.3 + (upright ? -13 : 0)} y={y2 + (y1 - y2) * 0.3 + (upright ? 0 : -10)} fontSize={15} fontWeight={800} fill={C.rose} textAnchor="middle" dominantBaseline="central">+</text>}
      {text && <text x={(x1 + x2) / 2 + (upright ? 23 : 0)} y={(y1 + y2) / 2 + (upright ? 1 : -23)} {...ft(12.5)} fontWeight={700} fill={strong} textAnchor={upright ? 'start' : 'middle'} dominantBaseline={upright ? 'central' : undefined} stroke="#fff" strokeWidth={4} paintOrder="stroke">{name ? `${name} ` : ''}{text}</text>}
    </g>
  );
};

export const CircuitBuilderLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { parts: FIRST_CIRCUIT, flow: true });
  const parts = useMemo(() => readCircuit(v.parts), [v.parts]);
  const solved = useMemo(() => solveCircuit(parts), [parts]);
  const [tool, setTool] = useState<PartKind | 'pick'>('pick');
  const [first, setFirst] = useState<string | null>(null);
  const [aim, setAim] = useState<[number, number] | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const down = useRef<string | null>(null);
  const phase = useRef<Record<number, number>>({});
  const [, draw] = useState(0);
  const short = solved.problem === 'short';
  useFrames((dt) => {
    for (const p of parts) phase.current[p.id] = ((phase.current[p.id] ?? 0) + dt * Math.max(-3, Math.min(3, solved.current[p.id] * 0.55)) + 3) % 1;
    draw((n) => n + 1);
  }, v.flow && !short);
  const names = useMemo(() => {
    const count: Record<string, number> = {};
    return parts.map((p) => {
      const letter = { resistor: 'R', lamp: tr('L'), ammeter: 'A', voltmeter: 'V', battery: 'E', wire: '', switch: '' }[p.kind];
      if (!letter) return '';
      count[letter] = (count[letter] ?? 0) + 1;
      return `${letter}${'₀₁₂₃₄₅₆₇₈₉'[count[letter]] ?? count[letter]}`;
    });
  }, [parts]);
  const now = picked === null ? undefined : parts[picked];
  const save = (next: Part[]) => set({ parts: writeCircuit(next) });
  const same = (p: Part, a: string, b: string) => (p.a === a && p.b === b) || (p.a === b && p.b === a);
  const volts = (p: Part) => (solved.volts[p.a] ?? 0) - (solved.volts[p.b] ?? 0);

  /** Puts the chosen part on the line a–b: one part a step, wires for the rest of the way. */
  const join = (a: string, b: string) => {
    if (tool === 'pick') return;
    const [ax, ay] = a.split(',').map(Number), [bx, by] = b.split(',').map(Number);
    if ((ax !== bx && ay !== by) || a === b) return;
    const n = Math.abs(bx - ax) + Math.abs(by - ay);
    const sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
    const next = [...parts];
    const steps = Array.from({ length: n }, (_, i) => [`${ax + sx * i},${ay + sy * i}`, `${ax + sx * (i + 1)},${ay + sy * (i + 1)}`]);
    setFull(false);
    // A voltmeter drawn over a part means "across it": it goes round the part, on the side with room.
    if (tool === 'voltmeter' && steps.some(([p, q]) => parts.some((x) => x.kind !== 'wire' && same(x, p, q)))) {
      const used = new Set(parts.flatMap((x) => [x.a, x.b]));
      const side = [-1, 1].find((d) => Array.from({ length: n + 1 }, (_, i) => [ax + sx * i + (sx ? 0 : d), ay + sy * i + (sx ? d : 0)]).every(([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !used.has(`${x},${y}`)));
      if (!side) { setFull(true); return; }
      const off = (key: string) => { const [x, y] = key.split(',').map(Number); return `${x + (sx ? 0 : side)},${y + (sx ? side : 0)}`; };
      const wire = (p: string, q: string): Part => ({ id: 0, kind: 'wire', a: p, b: q, value: 0 });
      const loop = [wire(a, off(a)), ...steps.map(([p, q], i) => ({ ...wire(off(p), off(q)), ...(i === Math.floor((n - 1) / 2) ? { kind: 'voltmeter' as const } : {}) })), wire(off(b), b)];
      if (parts.length + loop.length <= 60) save([...parts, ...loop]);
      return;
    }
    for (let i = 0; i < n; i++) {
      const p = `${ax + sx * i},${ay + sy * i}`, q = `${ax + sx * (i + 1)},${ay + sy * (i + 1)}`;
      const kind = tool === 'wire' || i !== Math.floor((n - 1) / 2) ? 'wire' : tool;
      const old = next.findIndex((x) => same(x, p, q));
      // A wire drawn over a part leaves the part alone.
      if (old >= 0 && kind === 'wire' && next[old].kind !== 'wire') continue;
      const made: Part = { id: 0, kind, a: p, b: q, value: PARTS.find((x) => x.id === kind)!.value, ...(kind === 'battery' ? { r: 1 } : {}) };
      if (old >= 0) next[old] = made;
      else next.push(made);
    }
    if (next.length <= 60) save(next);
  };
  const near = (e: React.PointerEvent<SVGElement>): { key: string; x: number; y: number; far: number } | null => {
    const m = (e.currentTarget.ownerSVGElement ?? (e.currentTarget as unknown as SVGSVGElement)).getScreenCTM()?.inverse();
    if (!m) return null;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    const cx = Math.min(COLS - 1, Math.max(0, Math.round((q.x - LEFT) / GAP))), cy = Math.min(ROWS - 1, Math.max(0, Math.round((q.y - TOP) / GAP)));
    return { key: `${cx},${cy}`, x: q.x, y: q.y, far: Math.hypot(q.x - LEFT - cx * GAP, q.y - TOP - cy * GAP) };
  };
  const tap = (key: string) => {
    if (first && first !== key) {
      join(first, key);
      setFirst(null);
    } else setFirst(first === key ? null : key);
  };
  const putting = tool !== 'pick' && !locked;
  const patch = (q: Partial<Part>) => now && save(parts.map((p) => (p === now ? { ...p, ...q } : p)));
  const meters = parts.map((p, i) => ({ p, i })).filter(({ p }) => p.kind === 'ammeter' || p.kind === 'voltmeter');
  const sources = parts.map((p, i) => ({ p, i })).filter(({ p }) => p.kind === 'battery');
  const pickedLabel = now ? PARTS.find((x) => x.id === now.kind)!.label : '';
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={384} label={tr('The circuit you build')} className={putting ? 'cursor-crosshair' : ''}>
          {parts.map((p, i) => (
            <g
              key={i}
              role={locked ? undefined : 'button'}
              tabIndex={locked || putting ? undefined : 0}
              aria-label={`${PARTS.find((x) => x.id === p.kind)!.label} ${names[i]}`.trim()}
              onClick={() => !locked && !putting && (p.kind === 'switch' && picked === i ? patch({ open: !p.open }) : setPicked(i))}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setPicked(i))}
              className={locked || putting ? undefined : 'cursor-pointer focus:outline-none focus-visible:[filter:drop-shadow(0_0_3px_#4f46e5)]'}
            >
              <line x1={place(p.a)[0]} y1={place(p.a)[1]} x2={place(p.b)[0]} y2={place(p.b)[1]} stroke="transparent" strokeWidth={34} />
              <PartPicture p={p} I={short ? 0 : solved.current[p.id]} U={volts(p)} name={names[i]} picked={picked === i && !putting && !locked} />
            </g>
          ))}
          {v.flow && !short && parts.flatMap((p) => {
            const I = solved.current[p.id];
            if (Math.abs(I) < 1e-3 || p.kind === 'voltmeter') return [];
            const [x1, y1] = place(p.a), [x2, y2] = place(p.b);
            return [0, 0.5].map((o) => {
              const s = ((phase.current[p.id] ?? 0) + o) % 1;
              return <circle key={`${p.id}-${o}`} cx={x1 + (x2 - x1) * s} cy={y1 + (y2 - y1) * s} r={3.6} fill={C.amber} pointerEvents="none" />;
            });
          })}
          {!locked && Array.from({ length: COLS * ROWS }, (_, i) => {
            const key = `${i % COLS},${Math.floor(i / COLS)}`;
            const [x, y] = place(key);
            return <circle key={key} cx={x} cy={y} r={first === key ? 8 : putting ? 4.5 : 2.5} fill={first === key ? C.indigo : putting ? '#94a3b8' : C.line} pointerEvents="none" />;
          })}
          {first && aim && <line x1={place(first)[0]} y1={place(first)[1]} x2={aim[0]} y2={aim[1]} stroke={C.indigo} strokeWidth={3} strokeDasharray="6 5" pointerEvents="none" />}
          {putting && (
            <rect
              width={W}
              height={384}
              fill="transparent"
              className="touch-none"
              onPointerDown={(e) => {
                const n = near(e);
                if (!n || n.far > 34) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                down.current = n.key;
                if (!first) setFirst(n.key);
              }}
              onPointerMove={(e) => {
                const n = near(e);
                if (n && first) setAim([n.x, n.y]);
              }}
              onPointerUp={(e) => {
                const n = near(e);
                const from = down.current;
                down.current = null;
                setAim(null);
                if (!n || !from) return;
                if (n.key !== from) {
                  join(from, n.key);
                  setFirst(null);
                } else if (first && first !== n.key) tap(n.key);
              }}
            />
          )}
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('What to put on the board')} value={tool} options={[{ id: 'pick' as const, label: tr('Pick') }, ...PARTS]} onChange={(x) => { setTool(x); setFull(false); setFirst(null); setPicked(null); }} />
          <p role="status" className="text-[11px] leading-snug text-slate-600">{full ? tr('There is no free row beside this part for the voltmeter.') : tool === 'pick' ? tr('Tap a part to change or remove it.') : tool === 'voltmeter' ? tr('Draw it over a part: it goes round it by itself.') : tr('Drag from one dot to another, or tap the two dots.')}</p>
          {now && !putting && (
            <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/50 p-2.5">
              <p className="text-xs font-semibold text-indigo-900">{pickedLabel} {names[picked!]}</p>
              {(now.kind === 'resistor' || now.kind === 'lamp') && <Slider label={tr('Resistance')} value={now.value} min={0.5} max={100} step={0.5} unit="Ω" onChange={(value) => patch({ value })} />}
              {now.kind === 'battery' && (
                <>
                  <Slider label={tr('Source voltage E')} value={now.value} min={1} max={48} step={0.5} unit="V" onChange={(value) => patch({ value })} />
                  <Slider label={tr('Internal resistance r')} value={now.r ?? 0} min={0} max={5} step={0.1} unit="Ω" onChange={(r) => patch({ r })} />
                </>
              )}
              {now.kind === 'switch' && <Check label={tr('Switch closed')} value={!now.open} onChange={(on) => patch({ open: !on })} />}
              <div className="flex gap-1.5">
                {now.kind === 'battery' && <LabButton className="flex-1" onClick={() => patch({ a: now.b, b: now.a })}><RotateCw className="h-3.5 w-3.5" />{tr('Turn round')}</LabButton>}
                <LabButton className="flex-1" onClick={() => { save(parts.filter((p) => p !== now)); setPicked(null); }}><Trash2 className="h-3.5 w-3.5" />{tr('Remove')}</LabButton>
              </div>
            </div>
          )}
          <Check label={tr('Show the current moving')} value={v.flow} onChange={(flow) => set({ flow })} />
          <LabButton className="w-full" disabled={!parts.length} onClick={() => { save([]); setPicked(null); setTool('battery'); }}>{tr('Empty the board')}</LabButton>
        </>
      }
      readouts={
        <>
          {sources.slice(0, 3).map(({ p, i }) => <Read key={i} k={tr('Current from {name}', { name: names[i] })} tone="sky">{short ? '—' : `${num(solved.current[p.id])} A`}</Read>)}
          {meters.slice(0, 6).map(({ p, i }) => <Read key={i} k={names[i]} tone={p.kind === 'ammeter' ? 'sky' : 'rose'}>{short ? '—' : p.kind === 'ammeter' ? `${num(Math.abs(solved.current[p.id]))} A` : `${num(Math.abs(volts(p)))} V`}</Read>)}
          {now && (now.kind === 'resistor' || now.kind === 'lamp') && !short && (
            <>
              <Read k={tr('Current through {name}', { name: names[picked!] })}>{num(Math.abs(solved.current[now.id]))} A</Read>
              <Read k={tr('Voltage across {name}', { name: names[picked!] })}>{num(Math.abs(volts(now)))} V</Read>
              <Read k={tr('Power on {name}', { name: names[picked!] })}>{num(solved.current[now.id] ** 2 * now.value)} W</Read>
            </>
          )}
        </>
      }
      note={
        short
          ? tr('Short circuit! A wire joins the two poles of the source directly. In a real circuit it would get dangerously hot.')
          : !sources.length
            ? tr('There is no source yet. Put one, then join its two poles with wires and parts.')
            : sources.every(({ p }) => Math.abs(solved.current[p.id]) < 1e-3)
              ? tr('No current flows: the circuit is open somewhere.')
              : tr('An ammeter goes in the path of the current. A voltmeter goes across a part, from one end to the other.')
      }
    />
  );
};

/* ---------- Your own experiment ---------- */

const compile = (text: string, params: Param[]) => {
  try {
    const f = compileExpression(text, Object.fromEntries(params.map((p) => [p.name, p.value])));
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
};

/** A range that shows the curve without letting one very steep place flatten the rest. */
function fit(ys: number[]): [number, number] {
  const s = ys.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return [-5, 5];
  const lo = Math.min(0, s[Math.floor(s.length * 0.03)]), hi = Math.max(0, s[Math.floor(s.length * 0.97)]);
  const pad = Math.max(1e-6, (hi - lo) * 0.1) || 1;
  return hi - lo < 1e-9 ? [-1, 1] : [lo - pad, hi + pad];
}

export const CustomLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { mode: 'graph', f: `a*${FN.sin}(w*x) + c`, g: '', p: 'a,2,0,5;w,1,0,5;c,0,-3,3', xl: 'x', yl: 'y', from: 0, to: 10, x: 3, playing: false, t: 0 });
  const [limits, setLimits] = useState(false);
  const moving = v.mode === 'move';
  const params = useMemo(() => {
    const known = readParams(v.p);
    const letters = freeLetters(`${v.f} ${v.g}`).slice(0, 6);
    return letters.map((name) => known.find((p) => p.name === name) ?? defaultParam(name));
  }, [v.f, v.g, v.p]);
  const f = useMemo(() => compile(v.f, params), [v.f, params]);
  const g = useMemo(() => (v.g.trim() ? compile(v.g, params) : null), [v.g, params]);
  const from = v.from, to = v.to > v.from ? v.to : v.from + 1;
  const clock = useClock(v, set, { max: to - from, speed: Math.max(0.05, (to - from) / 8) });
  const t = moving || v.playing || v.t > 0 ? from + clock.t : Math.min(to, Math.max(from, v.x));
  const F = f ?? (() => NaN), G = g ?? (() => NaN);
  const N = 300;
  const grid = useMemo(() => Array.from({ length: N + 1 }, (_, i) => from + ((to - from) * i) / N), [from, to]);
  const fs = useMemo(() => grid.map(F), [grid, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const gs = useMemo(() => grid.map(G), [grid, g]); // eslint-disable-line react-hooks/exhaustive-deps
  const h = Math.max(1e-6, (to - from) * 1e-5);
  const slope = (q: (x: number) => number) => (q(t + h) - q(t - h)) / (2 * h);
  const keepParams = (next: Param[]) => set({ p: writeParams(next) });
  const change = (one: Param, q: Partial<Param>) => keepParams(params.map((p) => (p === one ? { ...p, ...q } : p)));
  const edge = (label: string, value: number, onChange: (n: number) => void) => (
    <label className="flex min-w-0 flex-1 items-center gap-1 text-[11px] text-slate-600">
      {label}
      <input type="number" value={value} step="any" onChange={(e) => e.target.value !== '' && Number.isFinite(Number(e.target.value)) && onChange(Math.max(-1e6, Math.min(1e6, Number(e.target.value))))} className="h-7 w-full min-w-0 rounded-md border border-slate-200 bg-white px-1.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
    </label>
  );
  // On a path the two axes share one scale, so that a circle looks like one.
  const path = useMemo(() => {
    const [x0, x1] = fit(fs), [y0, y1] = fit(gs);
    const k = Math.max((x1 - x0) / (W - 54), (y1 - y0) / (400 - 42));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { x: [cx - (k * (W - 54)) / 2, cx + (k * (W - 54)) / 2] as [number, number], y: [cy - (k * 358) / 2, cy + (k * 358) / 2] as [number, number] };
  }, [fs, gs]);
  const y = useMemo(() => fit([...fs, ...(g ? gs : [])]), [fs, gs, g]);
  const past = grid.filter((q) => q <= t);
  const bad = tr('I can’t read this. Write it like a*x^2 + b or {sin}(w*x).', { sin: FN.sin });
  const label = (s: string, other: string) => s.trim().slice(0, 24) || other;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Your own experiment')}>
          {moving ? (
            <Plot size={[W, 398]} x={path.x} y={path.y} xLabel={label(v.xl, 'x')} yLabel={label(v.yl, 'y')} lines={[{ pts: grid.map((_, i) => [fs[i], gs[i]]), color: '#c7d2fe', width: 2 }, { pts: [...past.map((q): [number, number] => [F(q), G(q)]), [F(t), G(t)]], color: C.indigo, width: 3 }]} dots={[{ x: F(t), y: G(t), color: C.rose }]} />
          ) : (
            <Plot size={[W, 398]} x={[from, to]} y={y} xLabel={label(v.xl, 'x')} yLabel={label(v.yl, 'y')} lines={[{ f: F, color: C.indigo, width: 3, label: g ? 'f' : undefined }, ...(g ? [{ f: G, color: C.amber, label: 'g' }] : [])]} dots={[{ x: t, y: F(t), color: C.rose, drop: true }, ...(g ? [{ x: t, y: G(t), color: C.amber }] : [])]} />
          )}
        </Stage>
      }
      controls={
        <>
          <Choice value={v.mode as 'graph' | 'move'} options={[{ id: 'graph', label: tr('Graph') }, { id: 'move', label: tr('Motion on a plane') }]} onChange={(mode) => set({ mode, playing: false, t: 0, ...(mode === 'move' && !v.g.trim() ? { f: `a*${FN.cos}(w*t)`, g: `b*${FN.sin}(w*t)`, p: 'a,3,0,5;w,1,0,5;b,2,0,5' } : {}) })} />
          <TextField mono label={moving ? 'x(t) =' : 'f(x) ='} value={v.f} ok={Boolean(f)} error={bad} max={120} onChange={(s) => set({ f: s })} />
          <TextField mono label={moving ? 'y(t) =' : tr('g(x) =, if you want a second one')} value={v.g} ok={Boolean(g) || (!moving && !v.g.trim())} error={bad} max={120} onChange={(s) => set({ g: s })} />
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          {!moving && !v.playing && v.t === 0 && <Slider label={label(v.xl, 'x')} value={t} min={from} max={to} step={Number(((to - from) / 200).toPrecision(1))} digits={2} onChange={(x) => set({ x })} />}
          {params.map((p) => (
            <div key={p.name} className="space-y-1">
              <Slider label={p.name} value={p.value} min={p.min} max={p.max} step={Number(((p.max - p.min) / 100).toPrecision(1)) || 0.1} digits={2} onChange={(value) => change(p, { value })} />
              {limits && <div className="flex gap-2">{edge(tr('from'), p.min, (min) => min < p.max && change(p, { min, value: Math.max(min, p.value) }))}{edge(tr('to'), p.max, (max) => max > p.min && change(p, { max, value: Math.min(max, p.value) }))}</div>}
            </div>
          ))}
          <LabButton className="w-full" aria-expanded={limits} onClick={() => setLimits(!limits)}><Pencil className="h-3.5 w-3.5" />{limits ? tr('Done') : tr('Names and limits')}</LabButton>
          {limits && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex gap-2">{edge(moving ? tr('t from') : tr('x from'), v.from, (n) => n < v.to && set({ from: n, t: 0, playing: false }))}{edge(tr('to'), v.to, (n) => n > v.from && set({ to: n, t: 0, playing: false }))}</div>
              <TextField label={tr('Name of the horizontal axis')} value={v.xl} max={24} onChange={(xl) => set({ xl })} />
              <TextField label={tr('Name of the vertical axis')} value={v.yl} max={24} onChange={(yl) => set({ yl })} />
            </div>
          )}
        </>
      }
      readouts={
        moving ? (
          <>
            <Read k="t">{num(t)}</Read>
            <Read k={label(v.xl, 'x')} tone="indigo">{num(F(t), 3)}</Read>
            <Read k={label(v.yl, 'y')} tone="indigo">{num(G(t), 3)}</Read>
            <Read k={tr('Speed now')} tone="rose">{num(Math.hypot(slope(F), slope(G)), 3)}</Read>
          </>
        ) : (
          <>
            <Read k={label(v.xl, 'x')}>{num(t, 3)}</Read>
            <Read k={label(v.yl, 'y')} tone="rose">{num(F(t), 3)}</Read>
            <Read k={tr('Slope there')}>{num(slope(F), 3)}</Read>
            {g && <Read k="g(x)" tone="amber">{num(G(t), 3)}</Read>}
          </>
        )
      }
      note={tr('Write any formula. Every letter that is not {x} becomes a slider: a, b, k, w… Use * for times, ^ for powers, and {sin}, {cos}, {tan}, sqrt, exp, ln, log.', { x: moving ? 't' : 'x', sin: FN.sin, cos: FN.cos, tan: FN.tan })}
    />
  );
};
