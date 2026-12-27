import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { EARTH, METALS, SOLIDS, carnot, doppler, field, fieldLines, generator, inMagneticField, motion, orbit, orbitPath, photoelectric, rolling, type Charge, type SolidId } from '@shared/lab/models2';
import { t as tr } from '../../i18n';
import { Ans, Arrow, Bars, C, Check, Choice, Drag, LabButton, LabFrame, PlayBar, Plot, Read, Slider, Stage, V, ft, num, snap, useClock, useHeld, useLab, type LabProps } from './kit';

const W = 640;

/* ---------- Straight-line motion ---------- */

export const MotionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { x0: 0, v0: 8, a: -2, T: 8, area: true, playing: false, t: 0 });
  const m = motion(v.x0, v.v0, v.a);
  const clock = useClock(v, set, { max: v.T });
  const t = clock.t;
  const xs = Array.from({ length: 81 }, (_, i) => m.x((v.T * i) / 80));
  const fit = useHeld<[number, number]>([Math.min(0, ...xs), Math.max(0, ...xs, Math.min(0, ...xs) + 1)]);
  const [lo, hi] = fit.now;
  const X = (x: number) => 40 + ((x - lo) / (hi - lo)) * (W - 90);
  const vs = [m.v(0), m.v(v.T), 0];
  const span = (a: number, b: number): [number, number] => [a - (b - a || 1) * 0.08, b + (b - a || 1) * 0.1];
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((q) => (q / (hi - lo)) * (W - 90) > 50) ?? 500;
  const now = m.v(t);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('A car on a straight road, with its graphs')}>
          <line x1={10} x2={W - 10} y1={96} y2={96} stroke={C.soft} strokeWidth={3} />
          {Array.from({ length: Math.floor(hi / step) - Math.ceil(lo / step) + 1 }, (_, i) => (Math.ceil(lo / step) + i) * step).map((x) => (
            <g key={x}>
              <line x1={X(x)} x2={X(x)} y1={96} y2={103} stroke={C.soft} strokeWidth={2} />
              <text x={X(x)} y={118} {...ft(11)} fill={C.soft} textAnchor="middle">{num(x)}</text>
            </g>
          ))}
          <text x={W - 8} y={86} {...ft(11.5)} fontWeight={600} fill={C.ink} textAnchor="end">x (m)</text>
          <Drag x={X(m.x(t))} y={82} step={(W - 90) / (hi - lo)} off={locked || v.playing || t > 0} label={tr('The car: move where it starts')} onPick={fit.hold} onDrop={fit.drop} onMove={(x) => change({ x0: snap(lo + ((x - 40) / (W - 90)) * (hi - lo), -50, 50) })}>
            <g transform={`translate(${X(m.x(t))} 82)`}>
              <path d="M-24 4V-6Q-24 -9 -20 -9H-12L-7 -18H9L16 -9H21Q25 -9 25 -5V4Z" fill={C.indigo} />
              <circle cx={-13} cy={6} r={7} fill={C.ink} />
              <circle cx={14} cy={6} r={7} fill={C.ink} />
            </g>
          </Drag>
          <Arrow x={X(m.x(t))} y={50} dx={(now / Math.max(1, ...vs.map(Math.abs))) * 80} dy={0} color={C.rose} label={V} />
          <Plot at={[0, 134]} size={[W / 2, 262]} x={[0, v.T]} y={span(lo, hi)} xLabel="t (s)" yLabel="x (m)" lines={[{ f: m.x, color: C.indigo }]} dots={[{ x: t, y: m.x(t), color: C.indigo, drag: locked || v.playing ? undefined : { label: tr('The moment: move it along the graph'), step: 0.5, to: (q) => set({ t: snap(q, 0, v.T, 0.1) }) } }]} />
          <Plot at={[W / 2, 134]} size={[W / 2, 262]} x={[0, v.T]} y={span(Math.min(...vs), Math.max(...vs, 1))} xLabel="t (s)" yLabel={`${V} (m/s)`} lines={[{ f: m.v, color: C.rose }]} area={v.area && t > 0 ? { f: m.v, from: 0, to: t, color: C.rose } : undefined} dots={[{ x: t, y: now, color: C.rose }]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={t} />
          <Slider label={tr('Starting position x₀')} value={v.x0} min={-50} max={50} unit="m" onChange={(x0) => change({ x0 })} />
          <Slider label={tr('Starting speed')} value={v.v0} min={-20} max={20} step={0.5} unit="m/s" onChange={(v0) => change({ v0 })} />
          <Slider label={tr('Acceleration')} value={v.a} min={-5} max={5} step={0.1} unit="m/s²" onChange={(a) => change({ a })} />
          <Slider label={tr('How long')} value={v.T} min={2} max={20} unit="s" onChange={(T) => change({ T })} />
          <Check label={tr('Area under the speed graph')} value={v.area} onChange={(area) => set({ area })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Position')} tone="indigo">{num(m.x(t))} m</Read>
          <Read k={tr('Speed now')} tone="rose">{num(now)} m/s</Read>
          <Read k={tr('Displacement Δx')}>{num(m.x(t) - v.x0)} m</Read>
          <Read k={tr('Distance covered')}>{num(m.path(t))} m</Read>
        </>
      }
      note={
        v.a === 0
          ? tr('No acceleration: the speed is constant and the position graph is a straight line.')
          : m.turn && m.turn < v.T
            ? tr('At {t} s it stops for a moment and turns back. From then on the distance is greater than the displacement.', { t: num(m.turn) })
            : tr('The area between the speed graph and the time axis is the displacement.')
      }
    />
  );
};

/* ---------- Satellites ---------- */

const ROUND = 10;
export const OrbitLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { h: 400, v: 7.7, ring: true, playing: false, t: 0 });
  const o = orbit(v.h, v.v);
  const path = useMemo(() => orbitPath(v.h, v.v), [v.h, v.v]);
  const clock = useClock(v, set, { max: ROUND * (path.pts.length / 900) });
  const at = Math.min(path.pts.length - 1, Math.round((clock.t / ROUND) * 900));
  const p = path.pts[at];
  const seen = path.pts.filter(([x, y]) => Math.hypot(x, y) < 12);
  const box = { l: Math.min(-1.15, ...seen.map((q) => q[0])), r: Math.max(1.15, ...seen.map((q) => q[0])), b: Math.min(-1.15, ...seen.map((q) => q[1])), t: Math.max(1.15, ...seen.map((q) => q[1])) };
  const H = 400;
  const s = Math.min((W - 60) / (box.r - box.l), (H - 60) / (box.t - box.b));
  const X = (x: number) => W / 2 + (x - (box.l + box.r) / 2) * s;
  const Y = (y: number) => H / 2 - (y - (box.t + box.b) / 2) * s;
  const line = (pts: Array<[number, number]>) => pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1).map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const r = Math.hypot(...p) * EARTH.R;
  const speed = Math.sqrt(Math.max(0, (v.v * 1000) ** 2 - 2 * EARTH.GM * (1 / o.r0 - 1 / r))) / 1000;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const next = path.pts[Math.min(path.pts.length - 1, at + 4)], back = path.pts[Math.max(0, at - 4)];
  const dir = [next[0] - back[0], next[1] - back[1]], dl = Math.hypot(dir[0], dir[1]) || 1;
  const says = { falls: tr('It falls back to the Earth.'), circle: tr('A circular orbit: gravity is exactly the centripetal force.'), ellipse: tr('An elliptical orbit: slow far away, fast near the Earth.'), escapes: tr('It never comes back: the speed is above the escape speed.') };
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('A satellite thrown sideways above the Earth')} className="!bg-slate-950">
          {v.ring && <circle cx={X(0)} cy={Y(0)} r={(o.r0 / EARTH.R) * s} fill="none" stroke="#475569" strokeDasharray="4 6" />}
          <circle cx={X(0)} cy={Y(0)} r={s} fill="#1d4ed8" stroke="#93c5fd" strokeWidth={2} />
          <path d={line(path.pts)} fill="none" stroke="#fbbf24" strokeOpacity={0.35} strokeWidth={2} />
          <path d={line(path.pts.slice(0, at + 1))} fill="none" stroke="#fbbf24" strokeWidth={2.5} />
          <Arrow x={X(p[0])} y={Y(p[1])} dx={(dir[0] / dl) * (14 + speed * 5)} dy={(-dir[1] / dl) * (14 + speed * 5)} color="#fb7185" />
          <Arrow x={X(p[0])} y={Y(p[1])} dx={(-p[0] / Math.hypot(...p)) * 34} dy={(p[1] / Math.hypot(...p)) * 34} color="#4ade80" />
          <circle cx={X(p[0])} cy={Y(p[1])} r={6} fill="#fff" />
          <text x={12} y={22} {...ft(12)} fontWeight={600} fill="#fb7185">{V}</text>
          <text x={30} y={22} {...ft(12)} fontWeight={600} fill="#4ade80">F</text>
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <Slider label={tr('Height above the ground')} value={v.h} min={200} max={36000} step={100} unit="km" onChange={(h) => change({ h })} />
          <Slider label={tr('Speed it is thrown with')} value={v.v} min={1} max={12} step={0.05} unit="km/s" onChange={(x) => change({ v: x })} />
          <LabButton className="w-full" onClick={() => change({ v: Number(o.circular.toFixed(3)) })}>{tr('Make it a circle')}</LabButton>
          <Check label={tr('Show the circle for comparison')} value={v.ring} onChange={(ring) => set({ ring })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Speed for a circle')} tone="indigo">{num(o.circular)} km/s</Read>
          <Read k={tr('Escape speed')}>{num(o.escape)} km/s</Read>
          <Read k={tr('Period')}>{o.kind === 'falls' || !Number.isFinite(o.period) ? '—' : o.period < 36000 ? `${num(o.period / 60, 0)} min` : `${num(o.period / 3600, 1)} h`}</Read>
          <Read k={tr('Height now')}>{num((r - EARTH.R) / 1000, 0)} km</Read>
          <Read k={tr('Speed now')} tone="rose">{num(speed)} km/s</Read>
        </>
      }
      note={says[o.kind]}
    />
  );
};

/* ---------- Electric field ---------- */

const readCharges = (s: string): Charge[] => s.split(';').map((q) => q.split(',').map(Number)).filter((q) => q.length === 3 && q.every(Number.isFinite) && q[2] !== 0).slice(0, 6).map(([x, y, q]) => ({ x, y, q }));
const writeCharges = (cs: Charge[]) => cs.map((c) => [c.x, c.y, c.q].join(',')).join(';');
const small = (n: number) => '₀₁₂₃₄₅₆₇₈₉'[n];

export const ChargesLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { set: '20,20,2;44,20,-2', lines: true, px: 32, py: 9, pick: 0 });
  const charges = readCharges(v.set);
  const at = Math.min(charges.length - 1, Math.max(0, v.pick));
  const lines = useMemo(() => (v.lines && charges.length ? fieldLines(charges, 64, 40, 14) : []), [v.set, v.lines]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = field(charges, v.px, v.py);
  const len = f.E > 0 ? Math.min(110, 26 + 16 * Math.log10(1 + f.E / 1e4) * 2.2) : 0;
  const put = (i: number, patch: Partial<Charge>) => set({ set: writeCharges(charges.map((c, k) => (k === i ? { ...c, ...patch } : c))), pick: i });
  const grid = (x: number, most: number) => Math.round(Math.min(most - 1.5, Math.max(1.5, x / 10)) * 2) / 2;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Electric field of point charges')}>
          {lines.map((l, i) => {
            const mid = l[Math.floor(l.length * 0.45)], after = l[Math.min(l.length - 1, Math.floor(l.length * 0.45) + 2)];
            const a = Math.atan2(after[1] - mid[1], after[0] - mid[0]) * (180 / Math.PI);
            return (
              <g key={i}>
                <path d={l.filter((_, k) => k % 3 === 0 || k === l.length - 1).map(([x, y], k) => `${k ? 'L' : 'M'}${(x * 10).toFixed(1)} ${(y * 10).toFixed(1)}`).join('')} fill="none" stroke="#94a3b8" strokeWidth={1.5} />
                <path d="M6 0L-4 5V-5Z" fill="#64748b" transform={`translate(${mid[0] * 10} ${mid[1] * 10}) rotate(${a})`} />
              </g>
            );
          })}
          {charges.map((c, i) => (
            <Drag key={i} x={c.x * 10} y={c.y * 10} off={locked} label={tr('Charge {n}: move it', { n: i + 1 })} onPick={() => set({ pick: i })} onMove={(x, y) => put(i, { x: grid(x, 64), y: grid(y, 40) })}>
              <circle cx={c.x * 10} cy={c.y * 10} r={24} fill="transparent" />
              <circle cx={c.x * 10} cy={c.y * 10} r={12 + Math.abs(c.q) * 1.4} fill={c.q > 0 ? C.rose : C.sky} stroke={i === at ? C.ink : '#fff'} strokeWidth={2.5} />
              <text x={c.x * 10} y={c.y * 10 + 1} {...ft(17)} fontWeight={800} fill="#fff" textAnchor="middle" dominantBaseline="central">{c.q > 0 ? '+' : '−'}</text>
              <text x={c.x * 10} y={c.y * 10 + 34} {...ft(12)} fontWeight={700} fill={C.ink} textAnchor="middle" stroke="#fff" strokeWidth={4} paintOrder="stroke">Q{small(i + 1)} = {num(c.q, 1)} μC</text>
            </Drag>
          ))}
          <Drag x={v.px * 10} y={v.py * 10} off={locked} label={tr('Point P: move it')} onMove={(x, y) => set({ px: grid(x, 64), py: grid(y, 40) })}>
            <circle cx={v.px * 10} cy={v.py * 10} r={22} fill="transparent" />
            {f.E > 0 && <Arrow x={v.px * 10} y={v.py * 10} dx={(f.ex / f.E) * len} dy={(f.ey / f.E) * len} color={C.green} label="E" width={3.5} />}
            <circle cx={v.px * 10} cy={v.py * 10} r={6} fill={C.green} stroke="#fff" strokeWidth={2} />
            <text x={v.px * 10 - 12} y={v.py * 10 - 10} {...ft(13)} fontWeight={700} fill={C.green} stroke="#fff" strokeWidth={4} paintOrder="stroke" textAnchor="middle">P</text>
          </Drag>
        </Stage>
      }
      controls={
        <>
          {charges.length > 0 && (
            <>
              <Choice label={tr('Charge')} value={String(at)} options={charges.map((_, i) => ({ id: String(i), label: `Q${small(i + 1)}` }))} onChange={(i) => set({ pick: Number(i) })} />
              <Slider label={`Q${small(at + 1)}`} value={charges[at].q} min={-5} max={5} step={0.5} unit="μC" onChange={(q) => q !== 0 && put(at, { q })} />
            </>
          )}
          <div className="flex gap-1.5">
            <LabButton className="flex-1" disabled={charges.length >= 6} onClick={() => set({ set: writeCharges([...charges, { x: 12 + ((charges.length * 11) % 44), y: 31, q: 1 }]), pick: charges.length })}><Plus className="h-3.5 w-3.5" />{tr('Charge')}</LabButton>
            <LabButton aria-label={tr('Remove this charge')} title={tr('Remove this charge')} disabled={charges.length < 2} onClick={() => set({ set: writeCharges(charges.filter((_, i) => i !== at)), pick: Math.max(0, at - 1) })}><Trash2 className="h-3.5 w-3.5" /></LabButton>
          </div>
          <Check label={tr('Field lines')} value={v.lines} onChange={(on) => set({ lines: on })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Field strength at P')} tone="green">{num(f.E, 0)} N/C</Read>
          <Read k={tr('Potential at P')}>{num(f.V, 0)} V</Read>
          <Read k={tr('Force on 1 μC at P')}>{num(f.E * 1e-6, 3)} N</Read>
        </>
      }
      note={tr('Drag the charges and the point P. Lines leave positive charges and end on negative ones; where they are dense the field is strong. The picture is 64 cm wide.')}
    />
  );
};

/* ---------- Charge in a magnetic field ---------- */

export const MagneticLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { plus: true, into: true, q: 2, m: 4, v: 100, B: 0.5, playing: false, t: 0 });
  const r = inMagneticField(v.q, v.m, v.v, v.B);
  const px = 150;
  const H = 380;
  const up = v.plus === v.into;
  const R = r.radius * px;
  const start = { x: W / 2, y: up ? H - 36 : 36 };
  const slow = 0.01;
  // One full turn, or until it has left the picture.
  const clock = useClock(v, set, { max: Math.min(12, (r.period / slow) * 1.02) });
  const at = (s: number) => {
    const a = (v.v * s * slow) / r.radius;
    return { x: start.x + R * Math.sin(a), y: start.y + (up ? -1 : 1) * R * (1 - Math.cos(a)), a };
  };
  const p = at(clock.t);
  const pts = Array.from({ length: 121 }, (_, i) => at((clock.t * i) / 120));
  const dx = Math.cos(p.a), dy = (up ? -1 : 1) * Math.sin(p.a);
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('A charge moving in a magnetic field')}>
          {Array.from({ length: 11 }, (_, i) => Array.from({ length: 6 }, (__, k) => {
            const x = 40 + i * 56, y = 34 + k * 62;
            return v.into
              ? <path key={`${i}-${k}`} d={`M${x - 5} ${y - 5}L${x + 5} ${y + 5}M${x + 5} ${y - 5}L${x - 5} ${y + 5}`} stroke="#c4b5fd" strokeWidth={2} />
              : <circle key={`${i}-${k}`} cx={x} cy={y} r={3.2} fill="#c4b5fd" />;
          }))}
          <circle cx={start.x} cy={start.y + (up ? -R : R)} r={R} fill="none" stroke="#c7d2fe" strokeWidth={2} strokeDasharray="4 6" />
          <path d={pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('')} fill="none" stroke={C.indigo} strokeWidth={3} />
          <Arrow x={p.x} y={p.y} dx={dx * (30 + v.v / 4)} dy={dy * (30 + v.v / 4)} color={C.rose} label={V} />
          <Arrow x={p.x} y={p.y} dx={(up ? dy : -dy) * 50} dy={(up ? -dx : dx) * 50} color={C.green} label="F" />
          <circle cx={p.x} cy={p.y} r={11} fill={v.plus ? C.rose : C.sky} stroke="#fff" strokeWidth={2} />
          <text x={p.x} y={p.y + 1} {...ft(15)} fontWeight={800} fill="#fff" textAnchor="middle" dominantBaseline="central">{v.plus ? '+' : '−'}</text>
          <path d={`M20 ${H - 14}h75M20 ${H - 19}v10M95 ${H - 19}v10`} stroke={C.ink} strokeWidth={2} />
          <text x={104} y={H - 9} {...ft(12)} fill={C.ink}>0{V === 'υ' ? ',' : '.'}5 m</text>
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t * slow * 1000} unit="ms" />
          <Choice label={tr('Charge')} value={v.plus ? '+' : '-'} options={[{ id: '+', label: tr('Positive') }, { id: '-', label: tr('Negative') }]} onChange={(x) => change({ plus: x === '+' })} />
          <Choice label={tr('Field')} value={v.into ? 'in' : 'out'} options={[{ id: 'in', label: tr('Into the page') }, { id: 'out', label: tr('Out of the page') }]} onChange={(x) => change({ into: x === 'in' })} />
          <Slider label={tr('Field strength B')} value={v.B} min={0.1} max={2} step={0.05} unit="T" onChange={(B) => change({ B })} />
          <Slider label={tr('Speed')} value={v.v} min={20} max={300} step={5} unit="m/s" onChange={(x) => change({ v: x })} />
          <Slider label={tr('Size of the charge')} value={v.q} min={0.5} max={10} step={0.5} unit="μC" onChange={(q) => change({ q })} />
          <Slider label={tr('Mass')} value={v.m} min={1} max={10} step={0.5} unit="μg" onChange={(m) => change({ m })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Radius')} tone="indigo">{num(r.radius, 3)} m</Read>
          <Read k={tr('Period')}>{num(r.period * 1000)} ms</Read>
          <Read k={tr('Magnetic force')} tone="green">{num(r.force * 1000, 3)} mN</Read>
        </>
      }
      note={tr('The force is always at right angles to the velocity: it turns the charge but never changes its speed. The period does not depend on the speed.')}
    />
  );
};

/* ---------- Turning coil ---------- */

export const InductionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { N: 100, B: 0.5, A: 200, f: 0.5, R: 10, playing: true, t: 0 });
  const g = generator(v.N, v.B, v.A, v.f, v.R);
  const clock = useClock(v, set);
  const t = clock.t;
  const from = Math.max(0, t - 4);
  const win: [number, number] = [from, from + 5];
  const a = g.w * t;
  const L = 74;
  const top = Math.max(1e-9, g.V) * 1.15;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('A coil turning in a magnetic field, with its voltage')}>
          <rect x={8} y={96} width={40} height={150} rx={6} fill={C.rose} />
          <rect x={222} y={96} width={40} height={150} rx={6} fill={C.sky} />
          <text x={28} y={176} {...ft(18)} fontWeight={800} fill="#fff" textAnchor="middle">N</text>
          <text x={242} y={176} {...ft(18)} fontWeight={800} fill="#fff" textAnchor="middle">S</text>
          {[116, 146, 176, 206, 230].map((y) => <Arrow key={y} x={54} y={y} dx={160} dy={0} color="#ddd6fe" width={2} />)}
          {/* The coil from its end: at t = 0 its face looks along the field. */}
          <g transform={`translate(135 171) rotate(${(a * 180) / Math.PI})`}>
            <line y1={-L} y2={L} stroke={C.amber} strokeWidth={8} strokeLinecap="round" />
            <circle cy={-L} r={9} fill={C.amber} stroke="#fff" strokeWidth={2} />
            <circle cy={L} r={9} fill="#fff" stroke={C.amber} strokeWidth={4} />
          </g>
          <text x={135} y={282} {...ft(12.5)} fontWeight={600} fill={C.ink} textAnchor="middle">{tr('angle {deg}°', { deg: num(((a * 180) / Math.PI) % 360, 0) })}</text>
          <circle cx={135} cy={330} r={24} fill={`rgba(250,204,21,${Math.min(1, (g.v(t) / 12) ** 2).toFixed(2)})`} stroke={C.ink} strokeWidth={2.5} />
          <path d="M118 313L152 347M152 313L118 347" stroke={C.ink} strokeWidth={2} />
          <Plot at={[275, 0]} size={[365, 195]} x={win} y={[-g.flux * 1.15 * 1000, g.flux * 1.15 * 1000]} xLabel="t (s)" yLabel="Φ (mWb)" lines={[{ f: (q) => (q <= t ? g.phi(q) * 1000 : NaN), color: C.violet }]} dots={[{ x: t, y: g.phi(t) * 1000, color: C.violet }]} />
          <Plot at={[275, 200]} size={[365, 195]} x={win} y={[-top, top]} xLabel="t (s)" yLabel={`${V} (V)`} lines={[{ f: (q) => (q <= t ? g.v(q) : NaN), color: C.rose }]} dots={[{ x: t, y: g.v(t), color: C.rose }]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={t} />
          <Slider label={tr('Turns a second')} value={v.f} min={0.1} max={3} step={0.1} unit="Hz" onChange={(f) => set({ f, t: 0 })} />
          <Slider label={tr('Windings N')} value={v.N} min={10} max={400} step={10} onChange={(N) => set({ N })} />
          <Slider label={tr('Field strength B')} value={v.B} min={0.1} max={1.5} step={0.05} unit="T" onChange={(B) => set({ B })} />
          <Slider label={tr('Area of the coil')} value={v.A} min={50} max={500} step={10} unit="cm²" onChange={(A) => set({ A })} />
          <Slider label={tr('Resistance')} value={v.R} min={1} max={50} unit="Ω" onChange={(R) => set({ R })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Greatest voltage V')} tone="rose">{num(g.V)} V</Read>
          <Read k={tr('Effective voltage')}>{num(g.Vrms)} V</Read>
          <Read k={tr('Effective current')}>{num(g.Irms)} A</Read>
          <Read k={tr('Average power')}>{num(g.P)} W</Read>
        </>
      }
      note={tr('The voltage is greatest when the flux passes through zero, because that is when it changes fastest. Turning twice as fast doubles the voltage as well.')}
    />
  );
};

/* ---------- Rolling ---------- */

const BODIES: Array<{ id: SolidId; label: string; color: string }> = [
  { id: 'sphere', label: tr('Ball'), color: C.indigo },
  { id: 'disc', label: tr('Disc'), color: C.green },
  { id: 'ring', label: tr('Ring'), color: C.rose },
];

export const RollingLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { angle: 12, L: 5, body: 'sphere', playing: false, t: 0 });
  const runs = BODIES.map((b) => ({ ...b, ...rolling(SOLIDS[b.id], v.angle, v.L) }));
  const clock = useClock(v, set, { max: Math.max(...runs.map((r) => r.time)) });
  const one = runs.find((r) => r.id === v.body) ?? runs[0];
  const H = 400;
  const a = (v.angle * Math.PI) / 180;
  const len = Math.min(430, (H - 215) / Math.sin(a));
  const rad = 19;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('A ball, a disc and a ring roll down')}>
          {runs.map((b, i) => {
            const x0 = 125, y0 = 62 + i * 66;
            const s = Math.min(1, (clock.t / b.time) ** 2);
            const cx = x0 + s * len * Math.cos(a) + rad * Math.sin(a), cy = y0 + s * len * Math.sin(a) - rad * Math.cos(a);
            const turn = ((s * v.L) / 0.25) * (180 / Math.PI);
            return (
              <g key={b.id}>
                <line x1={x0 - 20 * Math.cos(a)} y1={y0 - 20 * Math.sin(a)} x2={x0 + len * Math.cos(a)} y2={y0 + len * Math.sin(a)} stroke={C.line} strokeWidth={5} strokeLinecap="round" />
                <g transform={`translate(${cx} ${cy}) rotate(${turn})`}>
                  <circle r={rad} fill={b.id === 'ring' ? '#fff' : b.id === 'disc' ? '#d1fae5' : '#c7d2fe'} stroke={b.color} strokeWidth={b.id === 'ring' ? 6 : 2.5} />
                  <line x2={rad - 3} stroke={b.color} strokeWidth={3} strokeLinecap="round" />
                </g>
                <text x={8} y={y0 - 24} {...ft(12.5)} fontWeight={700} fill={b.color}>{b.label}</text>
                {s >= 1 && <text x={cx + 26} y={cy - 6} {...ft(12.5)} fontWeight={700} fill={b.color} stroke="#fff" strokeWidth={4} paintOrder="stroke"><Ans>{num(b.time)} s</Ans></text>}
              </g>
            );
          })}
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Slider label={tr('Angle of the slope')} value={v.angle} min={3} max={35} unit="°" onChange={(angle) => change({ angle })} />
          <Slider label={tr('Length of the slope')} value={v.L} min={1} max={10} step={0.5} unit="m" onChange={(L) => change({ L })} />
          <Choice label={tr('Numbers for')} value={v.body} options={BODIES.map((b) => ({ id: b.id as string, label: b.label }))} onChange={(body) => set({ body })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Moment of inertia')}>{{ sphere: '2/5', disc: '1/2', ring: '1' }[one.id]} · m·R²</Read>
          <Read k={tr('Acceleration')} tone="indigo">{num(one.a)} m/s²</Read>
          <Read k={tr('Time to the bottom')}>{num(one.time)} s</Read>
          <Read k={tr('Speed at the bottom')} tone="rose">{num(one.speed)} m/s</Read>
          <Read k={tr('Energy that goes into turning')}>{num(one.turningShare * 100, 0)}%</Read>
          <Read k={tr('Friction needed (least μ)')}>{num(one.minFriction)}</Read>
        </>
      }
      note={tr('Mass and radius make no difference. What counts is how the mass is spread: the further from the axis, the more energy goes into turning and the later it arrives.')}
    />
  );
};

/* ---------- Photoelectric effect ---------- */

/** About the colour of light of this wavelength; violet stands for ultraviolet. */
function colourOf(nm: number): string {
  const hue = nm < 400 ? 275 : nm < 440 ? 275 - (nm - 400) * 0.75 : nm < 490 ? 245 - (nm - 440) * 1.1 : nm < 510 ? 190 - (nm - 490) * 2.5 : nm < 580 ? 140 - (nm - 510) * 1.14 : nm < 645 ? 60 - (nm - 580) * 0.92 : 0;
  return `hsl(${Math.max(0, hue)} 85% 52%)`;
}

export const PhotoelectricLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { l: 400, I: 5, metal: 'na', U: 0, graph: 'k', playing: true, t: 0 });
  const metal = METALS.find((m) => m.id === v.metal) ?? METALS[1];
  const p = photoelectric(v.l, metal.work);
  const reach = !p.out ? 0 : v.U >= 0 ? 1 : Math.max(0, 1 + v.U / p.stop);
  const current = v.I * 2 * reach;
  const clock = useClock(v, set);
  const colour = colourOf(v.l);
  const n = p.out ? Math.round(2 + v.I * 1.6) : 0;
  const f = 3e5 / v.l;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Light falls on a metal and pulls electrons out')}>
          <rect x={26} y={52} width={290} height={150} rx={60} fill="#f8fafc" stroke={C.line} strokeWidth={3} />
          {Array.from({ length: Math.ceil(v.I) }, (_, i) => (
            <path key={i} d={`M${150 + i * 9} 4L${66} ${92 + (i * 72) / Math.max(1, Math.ceil(v.I) - 1 || 1)}`} stroke={colour} strokeWidth={4} strokeOpacity={0.45} />
          ))}
          <rect x={56} y={80} width={12} height={94} rx={3} fill={C.soft} />
          <rect x={276} y={80} width={8} height={94} rx={3} fill={C.soft} />
          <text x={51} y={132} {...ft(12)} fontWeight={700} fill={C.ink} textAnchor="end">{metal.symbol}</text>
          {Array.from({ length: n }, (_, i) => {
            const u = (clock.t * (0.35 + 0.28 * Math.sqrt(p.K)) + i * 0.618) % 1;
            // Held back by a negative voltage: they turn round before the other plate.
            const far = v.U >= 0 || (i % 10) / 10 < reach ? u : 0.9 * Math.min(1, reach + 0.25) * 4 * u * (1 - u);
            return <circle key={i} cx={74 + far * 196} cy={88 + ((i * 37) % 78)} r={4.5} fill={C.sky} />;
          })}
          <path d="M62 174V262H146M194 262H280V174" fill="none" stroke={C.ink} strokeWidth={2.5} />
          <circle cx={170} cy={262} r={24} fill="#fff" stroke={C.ink} strokeWidth={2.5} />
          <text x={170} y={263} {...ft(12.5)} fontWeight={700} fill={C.rose} textAnchor="middle" dominantBaseline="central"><Ans>{num(current, 1)}</Ans></text>
          <text x={170} y={302} {...ft(12)} fill={C.soft} textAnchor="middle">μA</text>
          <text x={26} y={344} {...ft(12.5)} fontWeight={600} fill={C.ink}>{v.l < 400 ? tr('ultraviolet') : tr('visible light')}</text>
          <rect x={26} y={354} width={290} height={20} rx={6} fill={colour} />
          {v.graph === 'k' ? (
            <Plot at={[330, 0]} size={[310, 398]} x={[0, 2000]} y={[-6, 6]} xLabel="f (THz)" yLabel="K (eV)" lines={[{ f: (q) => 0.004136 * q - metal.work, color: C.line, dash: true }, { f: (q) => 0.004136 * q - metal.work, from: metal.work / 0.004136, color: C.indigo }]} marks={[{ x: metal.work / 0.004136, color: C.amber, label: 'f₀' }]} dots={[{ x: f, y: p.out ? p.K : 0, color: C.rose, drop: p.out }]} />
          ) : (
            <Plot at={[330, 0]} size={[310, 398]} x={[-5, 5]} y={[0, 22]} xLabel="V (V)" yLabel="I (μA)" lines={[{ f: (q) => (!p.out ? 0 : v.I * 2 * (q >= 0 ? 1 : Math.max(0, 1 + q / p.stop))), color: C.indigo }]} dots={[{ x: v.U, y: current, color: C.rose, drop: true }]} />
          )}
        </Stage>
      }
      controls={
        <>
          <Slider label={tr('Wavelength λ')} value={v.l} min={150} max={700} step={5} unit="nm" onChange={(l) => set({ l })} />
          <Slider label={tr('Brightness of the light')} value={v.I} min={1} max={10} onChange={(I) => set({ I })} />
          <Slider label={tr('Voltage between the plates')} value={v.U} min={-5} max={5} step={0.1} unit="V" onChange={(U) => set({ U })} />
          <Choice label={tr('Metal')} value={v.metal} options={METALS.map((m) => ({ id: m.id as string, label: `${m.symbol} · ${num(m.work, 1)} eV` }))} onChange={(x) => set({ metal: x })} />
          <Choice label={tr('Graph')} value={v.graph as 'k' | 'i'} options={[{ id: 'k', label: tr('Energy – frequency') }, { id: 'i', label: tr('Current – voltage') }]} onChange={(graph) => set({ graph })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Energy of a photon')}>{num(p.photon)} eV</Read>
          <Read k={tr('Greatest kinetic energy')} tone="indigo">{num(p.K)} eV</Read>
          <Read k={tr('Stopping voltage')}>{p.out ? `${num(p.stop)} V` : '—'}</Read>
          <Read k={tr('Longest wavelength that works')}>{num(p.limit, 0)} nm</Read>
          <Read k={tr('Current')} tone="rose">{num(current, 1)} μA</Read>
        </>
      }
      note={p.out ? tr('Brighter light pulls out more electrons, but not faster ones. Only a shorter wavelength gives them more energy.') : tr('No electrons come out, however bright the light: each photon has less energy than the metal needs.')}
    />
  );
};

/* ---------- Doppler ---------- */

export const DopplerLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { f: 500, vs: 100, vo: 0, playing: false, t: 0 });
  const k = 110 / 340;
  const from = 150;
  const clock = useClock(v, set, { max: v.vs > 0 ? Math.min(14, 330 / (v.vs * k)) : 10 });
  const t = clock.t;
  const every = 0.28;
  // It was already sounding before the start, so the picture is never empty.
  const before = 24, n = before + Math.floor(t / every) + 1;
  const ahead = doppler(v.f, v.vs, v.vo), behind = doppler(v.f, -v.vs, 0);
  const x = from + v.vs * k * t;
  const ear = (cx: number, color: string, label: string) => (
    <g transform={`translate(${cx} 185)`}>
      <circle r={13} fill="#fff" stroke={color} strokeWidth={3} />
      <path d="M-4 4Q-7 -7 1 -7Q8 -6 4 1Q1 4 1 7" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <text y={36} {...ft(13)} fontWeight={700} fill={color} textAnchor="middle" stroke="#fff" strokeWidth={4} paintOrder="stroke"><Ans>{label}</Ans></text>
    </g>
  );
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={370} label={tr('Sound waves of a source that moves')}>
          {Array.from({ length: n }, (_, i) => {
            const born = (i - before) * every, r = (t - born) * 340 * k;
            return r < 700 ? <circle key={i} cx={from + v.vs * k * born} cy={185} r={r} fill="none" stroke={C.sky} strokeWidth={2} strokeOpacity={Math.max(0.12, 0.8 - r / 600)} /> : null;
          })}
          <Arrow x={x} y={150} dx={v.vs * 0.3} dy={0} color={C.rose} label={`${V}ₛ`} />
          <circle cx={x} cy={185} r={12} fill={C.rose} stroke="#fff" strokeWidth={2} />
          <text x={x} y={186} {...ft(13)} fontWeight={800} fill="#fff" textAnchor="middle" dominantBaseline="central">S</text>
          {ear(40, C.green, `${num(behind, 0)} Hz`)}
          {ear(590 - v.vo * k * t * (v.vo > 0 ? 0.3 : 0.1), C.indigo, `${num(ahead, 0)} Hz`)}
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <Slider label={tr('Frequency of the source')} value={v.f} min={100} max={2000} step={10} unit="Hz" onChange={(f) => change({ f })} />
          <Slider label={tr('Speed of the source')} value={v.vs} min={0} max={300} step={2} unit="m/s" onChange={(vs) => change({ vs })} />
          <Slider label={tr('Listener ahead moves towards it')} value={v.vo} min={-100} max={100} step={2} unit="m/s" onChange={(vo) => change({ vo })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Heard ahead')} tone="indigo">{num(ahead, 1)} Hz</Read>
          <Read k={tr('Heard behind')} tone="green">{num(behind, 1)} Hz</Read>
          <Read k={tr('Wavelength ahead')}>{num((340 - v.vs) / v.f, 3)} m</Read>
          <Read k={tr('Wavelength behind')}>{num((340 + v.vs) / v.f, 3)} m</Read>
        </>
      }
      note={tr('Ahead of the source the waves are squeezed together, so the sound is higher; behind it they are spread out, so it is lower. The sound travels at 340 m/s either way.')}
    />
  );
};

/* ---------- Carnot engine ---------- */

export const CarnotLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { Th: 600, Tc: 300, ratio: 2.5, n: 1, playing: false, t: 0 });
  const Va = 10;
  const c = carnot(v.n, v.Th, v.Tc, Va, v.ratio);
  const clock = useClock(v, set, { max: 8 });
  const leg = Math.min(3, Math.floor(clock.t / 2)), s = clock.t / 2 - leg;
  const legs: Array<{ from: number; to: number; p: (x: number) => number; color: string; says: string }> = [
    { from: Va, to: c.Vb, p: (x) => c.p(v.Th, x), color: C.rose, says: tr('AB: isothermal expansion. It takes in the heat Qh.') },
    { from: c.Vb, to: c.Vc, p: (x) => c.adiabat(x, c.Vb, v.Th), color: C.amber, says: tr('BC: adiabatic expansion. It cools down.') },
    { from: c.Vc, to: c.Vd, p: (x) => c.p(v.Tc, x), color: C.sky, says: tr('CD: isothermal compression. It gives away the heat Qc.') },
    { from: c.Vd, to: Va, p: (x) => c.adiabat(x, Va, v.Th), color: C.violet, says: tr('DA: adiabatic compression. It warms up again.') },
  ];
  const L = legs[leg];
  const x = L.from + (L.to - L.from) * s;
  const top = c.p(v.Th, Va) * 1.12;
  const right = c.Vc * 1.08;
  const pts = (l: (typeof legs)[number], to = 1): Array<[number, number]> => Array.from({ length: 41 }, (_, i) => l.from + ((l.to - l.from) * to * i) / 40).map((q) => [q, l.p(q)]);
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Carnot cycle on a pressure–volume graph')}>
          <Plot
            size={[430, 398]}
            x={[0, right]}
            y={[0, top]}
            xLabel="V (L)"
            yLabel="p (bar)"
            lines={legs.map((l) => ({ pts: pts(l), color: l.color, width: 3 }))}
            dots={[{ x: Va, y: c.p(v.Th, Va), color: C.ink, label: 'A' }, { x: c.Vb, y: c.p(v.Th, c.Vb), color: C.ink, label: 'B' }, { x: c.Vc, y: c.p(v.Tc, c.Vc), color: C.ink, label: V === 'υ' ? 'Γ' : 'C' }, { x: c.Vd, y: c.p(v.Tc, c.Vd), color: C.ink, label: V === 'υ' ? 'Δ' : 'D' }, { x, y: L.p(x), color: C.green }]}
          />
          <text x={630} y={24} {...ft(11.5)} fontWeight={600} fill={C.ink} textAnchor="end">kJ</text>
          <Bars at={[450, 50]} size={[180, 280]} max={c.Qh} items={[{ label: 'Qh', value: c.Qh, color: C.rose, text: num(c.Qh / 1000) }, { label: 'W', value: c.W, color: C.green, text: num(c.W / 1000) }, { label: '|Qc|', value: c.Qc, color: C.sky, text: num(c.Qc / 1000) }]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <Slider label={tr('Hot temperature Th')} value={v.Th} min={350} max={900} step={10} unit="K" onChange={(Th) => change({ Th })} />
          <Slider label={tr('Cold temperature Tc')} value={v.Tc} min={200} max={340} step={5} unit="K" onChange={(Tc) => change({ Tc })} />
          <Slider label={tr('How many times it expands, A to B')} value={v.ratio} min={1.2} max={4} step={0.1} onChange={(ratio) => change({ ratio })} />
          <Slider label={tr('Amount of gas')} value={v.n} min={0.5} max={3} step={0.5} unit="mol" onChange={(n) => change({ n })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Efficiency')} tone="indigo">{num(c.e * 100, 1)}%</Read>
          <Read k={tr('Heat taken in Qh')} tone="rose">{num(c.Qh, 0)} J</Read>
          <Read k={tr('Work W')} tone="green">{num(c.W, 0)} J</Read>
          <Read k={tr('Heat given away |Qc|')} tone="sky">{num(c.Qc, 0)} J</Read>
        </>
      }
      note={clock.t > 0 && clock.t < 8 ? L.says : tr('The area inside the cycle is the work. The efficiency depends only on the two temperatures: e = 1 − Tc/Th.')}
    />
  );
};
