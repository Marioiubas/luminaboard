import React, { useMemo, useRef, useState } from 'react';
import { circuit, collide, idealGas, incline, oscillator, projectile, refraction, waves } from '@shared/lab/models';
import { t as tr } from '../../i18n';
import { Ans, Arrow, Bars, C, FN, Check, Choice, Drag, Grip, LabFrame, PlayBar, Plot, Read, Slider, Stage, V, num, snap, useClock, useAnswer, useFrames, useHeld, useLab, type LabProps, ft } from './kit';

const W = 640;

/* ---------- Projectiles ---------- */

const PLANETS = [
  { id: 'earth', g: 10, label: tr('Earth') },
  { id: 'moon', g: 1.6, label: tr('Moon') },
  { id: 'mars', g: 3.7, label: tr('Mars') },
] as const;

export const ProjectileLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { v0: 15, angle: 0, h: 20, planet: 'earth', vectors: true, twin: false, playing: false, t: 0 });
  const g = PLANETS.find((p) => p.id === v.planet)?.g ?? 10;
  const p = useMemo(() => projectile({ v0: v.v0, angle: v.angle, h: v.h, g }), [v.v0, v.angle, v.h, g]);
  const twin = v.twin ? projectile({ v0: v.v0, angle: 90 - v.angle, h: v.h, g }) : null;
  const clock = useClock(v, set, { max: p.flight, speed: p.flight > 8 ? p.flight / 6 : 1 });
  const now = p.at(clock.t);
  const H = 360;
  const left = 46;
  const ground = H - 34;
  const fit = useHeld(Math.min((W - left - 40) / Math.max(p.range, twin?.range ?? 0, 1), (ground - 34) / Math.max(p.top, twin?.top ?? 0, 1)));
  const s = fit.now;
  const X = (x: number) => left + x * s;
  const Y = (y: number) => ground - y * s;
  const curve = (q: typeof p, to: number) => Array.from({ length: 81 }, (_, i) => q.at((to * i) / 80)).map((d, i) => `${i ? 'L' : 'M'}${X(d.x).toFixed(1)} ${Y(d.y).toFixed(1)}`).join('');
  const k = 60 / Math.max(v.v0, 1);
  // Along an axis the velocity is its own component: one arrow is enough.
  const turned = Math.abs(now.vx * k) >= 6 && Math.abs(now.vy * k) >= 6;
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((q) => q * s > 46) ?? 2000;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  // Before it is thrown: a handle whose direction is the angle and whose distance is the speed.
  const rad = (v.angle * Math.PI) / 180;
  const reach = 44 + v.v0 * 2.6;
  const grip = { x: X(0) + reach * Math.cos(rad), y: Y(v.h) - reach * Math.sin(rad) };
  const aim = (x: number, y: number) => {
    const dx = x - X(0), dy = Y(v.h) - y;
    change({ v0: snap((Math.hypot(dx, dy) - 44) / 2.6, 1, 50), angle: snap((Math.atan2(dy, Math.max(0, dx)) * 180) / Math.PI, 0, 85) });
  };
  const still = !v.playing && clock.t === 0 && !locked;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('Path of the throw')}>
          <rect x={0} y={ground} width={W} height={H - ground} fill="#ecfdf5" />
          <line x1={0} x2={W} y1={ground} y2={ground} stroke={C.green} strokeWidth={2} />
          {Array.from({ length: Math.floor((W - left - 20) / (step * s)) + 1 }, (_, i) => (
            <text key={i} x={X(i * step)} y={ground + 17} {...ft(11)} fill={C.soft} textAnchor="middle">{num(i * step)}</text>
          ))}
          <text x={W - 8} y={ground - 7} {...ft(11.5)} fontWeight={600} fill={C.ink} textAnchor="end">x (m)</text>
          {v.h > 0 && (
            <g>
              <rect x={left - 26} y={Y(v.h) + 8} width={26} height={Math.max(0, v.h * s - 8)} fill="#e2e8f0" />
              <text x={left - 13} y={(Y(v.h) + ground) / 2} {...ft(12)} fontWeight={700} fill={C.ink} textAnchor="middle">h</text>
            </g>
          )}
          {twin && <path d={curve(twin, twin.flight)} fill="none" stroke={C.amber} strokeWidth={2} strokeDasharray="6 5" />}
          <path d={curve(p, p.flight)} fill="none" stroke="#c7d2fe" strokeWidth={2.5} strokeDasharray="3 6" />
          <path d={curve(p, clock.t)} fill="none" stroke={C.indigo} strokeWidth={3} strokeLinecap="round" />
          {v.vectors && (
            <>
              {turned && <Arrow x={X(now.x)} y={Y(now.y)} dx={now.vx * k} dy={0} color={C.sky} label={`${V}ₓ`} />}
              {turned && <Arrow x={X(now.x)} y={Y(now.y)} dx={0} dy={-now.vy * k} color={C.green} label={`${V}ᵧ`} />}
              <Arrow x={X(now.x)} y={Y(now.y)} dx={now.vx * k} dy={-now.vy * k} color={C.rose} label={still ? '' : V} />
            </>
          )}
          <circle cx={X(now.x)} cy={Y(now.y)} r={9} fill={C.indigo} stroke="#fff" strokeWidth={2} />
          {still && (
            <>
              <Drag x={left - 13} y={Y(v.h)} step={s} label={tr('Height of the throw: move it')} onPick={fit.hold} onDrop={fit.drop} onMove={(_x, y) => change({ h: snap((ground - y) / s, 0, 80) })}>
                <Grip x={left - 13} y={Y(v.h)} color={C.soft} />
              </Drag>
              <line x1={X(0)} y1={Y(v.h)} x2={grip.x} y2={grip.y} stroke={C.rose} strokeWidth={1.5} strokeDasharray="4 4" />
              <Drag x={grip.x} y={grip.y} step={5} label={tr('Speed and angle of the throw: move them')} onPick={fit.hold} onDrop={fit.drop} onMove={aim}>
                <Grip x={grip.x} y={grip.y} color={C.rose} />
              </Drag>
              {v.vectors && !fit.held && <text x={grip.x + 15} y={grip.y - 11} {...ft(14)} fontWeight={700} fill={C.rose} stroke="#fff" strokeWidth={4} paintOrder="stroke">{V}</text>}
              {fit.held && <text x={grip.x + 16} y={grip.y - 14} {...ft(13)} fontWeight={700} fill={C.rose} stroke="#fff" strokeWidth={4} paintOrder="stroke">{num(v.v0)} m/s, {num(v.angle)}°, h = {num(v.h)} m</text>}
            </>
          )}
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Slider label={tr('Initial speed')} value={v.v0} min={1} max={50} unit="m/s" onChange={(v0) => change({ v0 })} />
          <Slider label={tr('Angle')} value={v.angle} min={0} max={85} unit="°" onChange={(angle) => change({ angle })} />
          <Slider label={tr('Height')} value={v.h} min={0} max={80} unit="m" onChange={(h) => change({ h })} />
          <Choice value={v.planet as (typeof PLANETS)[number]['id']} options={PLANETS.map((q) => ({ id: q.id, label: `${q.label} · g=${num(q.g, 1)}` }))} onChange={(planet) => change({ planet })} />
          <Check label={tr('Show the velocities')} value={v.vectors} onChange={(vectors) => set({ vectors })} />
          <Check label={tr('Compare with angle 90° − θ')} value={v.twin} onChange={(on) => set({ twin: on })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Flight time')}>{num(p.flight)} s</Read>
          <Read k={tr('Range')} tone="indigo">{num(p.range)} m</Read>
          <Read k={tr('Highest point')}>{num(p.top)} m</Read>
          <Read k={tr('Speed now')} tone="rose">{num(Math.hypot(now.vx, now.vy))} m/s</Read>
        </>
      }
      note={v.angle === 0 ? tr('Horizontal throw: the horizontal velocity never changes, the vertical one grows like a free fall.') : tr('At the highest point only the horizontal velocity is left.')}
    />
  );
};

/* ---------- Slope ---------- */

export const InclineLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { m: 2, angle: 20, mus: 0.5, muk: 0.4, parts: true, playing: false, t: 0 });
  const r = incline(v.m, v.angle, v.mus, v.muk);
  const H = 340;
  const L = 470;
  const a = (v.angle * Math.PI) / 180;
  const foot = { x: 560, y: H - 36 };
  const len = Math.min(L, (H - 90) / Math.max(0.01, Math.sin(a)), 500);
  const top = { x: foot.x - len * Math.cos(a), y: foot.y - len * Math.sin(a) };
  const metres = 6;
  const startAt = 0.28;
  const slideMax = r.slides ? Math.sqrt((2 * metres * (0.9 - startAt)) / r.a) : 5;
  const clock = useClock(v, set, { max: slideMax });
  const along = startAt + (r.a * clock.t * clock.t) / 2 / metres;
  const size = 30 + v.m * 2;
  // Centre of the body: on the slope, half its height above it.
  const cx = top.x + (foot.x - top.x) * along + (size / 2) * Math.sin(a);
  const cy = top.y + (foot.y - top.y) * along - (size / 2) * Math.cos(a);
  const k = 110 / r.w;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('Body on a slope with its forces')}>
          <path d={`M${top.x} ${top.y}L${foot.x} ${foot.y}H${top.x}Z`} fill="#f1f5f9" stroke={C.soft} strokeWidth={2} strokeLinejoin="round" />
          <path d={`M${foot.x - 54} ${foot.y}A54 54 0 0 1 ${foot.x - 54 * Math.cos(a)} ${foot.y - 54 * Math.sin(a)}`} fill="none" stroke={C.amber} strokeWidth={2} />
          <text x={foot.x - 72} y={foot.y - 9} {...ft(13)} fontWeight={700} fill={C.amber} textAnchor="end">{v.angle}°</text>
          {!locked && (
            <Drag x={top.x} y={top.y} step={6} label={tr('Top of the slope: move it')} onMove={(x, y) => change({ angle: snap((Math.atan2(foot.y - y, foot.x - x) * 180) / Math.PI, 5, 60) })}>
              <Grip x={top.x} y={top.y} color={C.amber} />
            </Drag>
          )}
          <rect x={cx - size / 2} y={cy - size / 2} width={size} height={size} rx={4} fill="#c7d2fe" stroke={C.indigo} strokeWidth={2} transform={`rotate(${v.angle} ${cx} ${cy})`} />
          <Arrow x={cx} y={cy} dx={0} dy={r.w * k} color={C.ink} label="B" />
          <Arrow x={cx} y={cy} dx={r.normal * k * Math.sin(a)} dy={-r.normal * k * Math.cos(a)} color={C.green} label="N" />
          <Arrow x={cx} y={cy} dx={-r.friction * k * Math.cos(a)} dy={-r.friction * k * Math.sin(a)} color={C.rose} label="T" />
          {v.parts && (
            <>
              <Arrow x={cx} y={cy} dx={r.along * k * Math.cos(a)} dy={r.along * k * Math.sin(a)} color={C.sky} label="Bₓ" dash />
              <Arrow x={cx} y={cy} dx={-r.normal * k * Math.sin(a)} dy={r.normal * k * Math.cos(a)} color={C.violet} label="Bᵧ" dash />
            </>
          )}
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Slider label={tr('Mass')} value={v.m} min={0.5} max={10} step={0.5} unit="kg" onChange={(m) => change({ m })} />
          <Slider label={tr('Angle of the slope')} value={v.angle} min={5} max={60} unit="°" onChange={(angle) => change({ angle })} />
          <Slider label={tr('Static friction coefficient')} value={v.mus} min={0} max={1.2} step={0.05} onChange={(mus) => change({ mus, muk: Math.min(v.muk, mus) })} />
          <Slider label={tr('Kinetic friction coefficient')} value={v.muk} min={0} max={1.2} step={0.05} onChange={(muk) => change({ muk, mus: Math.max(v.mus, muk) })} />
          <Check label={tr('Split the weight')} value={v.parts} onChange={(parts) => set({ parts })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Weight B')}>{num(r.w)} N</Read>
          <Read k={tr('Normal force N')} tone="green">{num(r.normal)} N</Read>
          <Read k={tr('Friction T')} tone="rose">{num(r.friction)} N</Read>
          <Read k={tr('Greatest static friction')}>{num(r.maxStatic)} N</Read>
          <Read k={tr('Acceleration')} tone="indigo">{num(r.a)} m/s²</Read>
        </>
      }
      note={
        r.slides
          ? tr('It slides: the pull along the slope is greater than the greatest static friction.')
          : tr('It stays still: static friction equals the pull along the slope. It starts to slide above {deg}°.', { deg: num(r.critical, 1) })
      }
    />
  );
};

/* ---------- Circuit ---------- */

/** The point a share s (0–1) along a line of points. */
function along(pts: Array<[number, number]>, s: number): [number, number] {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = s * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) return [pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * left) / seg[i], pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * left) / seg[i]];
    left -= seg[i];
  }
  return pts[pts.length - 1];
}

const Resistor: React.FC<{ x: number; y: number; label: string; r: number; i: number; u: number }> = ({ x, y, label, r, i, u }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x={-56} y={-15} width={112} height={30} fill="#fff" stroke={C.ink} strokeWidth={2.5} />
    <text y={1} {...ft(13)} fontWeight={700} textAnchor="middle" dominantBaseline="central" fill={C.ink}>{label} = {num(r)} Ω</text>
    <text y={-23} {...ft(13)} fontWeight={700} textAnchor="middle" fill={C.sky}><Ans>{num(i)} A</Ans></text>
    <text y={36} {...ft(13)} fontWeight={700} textAnchor="middle" fill={C.rose}><Ans>{num(u)} V</Ans></text>
  </g>
);

export const CircuitLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { E: 12, r: 1, r1: 6, r2: 3, parallel: false, on: true });
  const c = circuit(v.E, v.r, v.r1, v.r2, v.parallel);
  const phase = useRef([0, 0, 0]);
  const [, draw] = useState(0);
  useFrames((dt) => {
    const move = (i: number, I: number, length: number) => (phase.current[i] = (phase.current[i] + (dt * I * 26) / length) % 1);
    move(0, c.I, 1000);
    move(1, c.i1, 1000);
    move(2, c.i2, 1000);
    draw((n) => n + 1);
  }, v.on);
  const L = 90, R = 550, B = 290;
  const flow = (pts: Array<[number, number]>, ph: number, n: number) => Array.from({ length: n }, (_, i) => along(pts, 1 - ((i / n + ph * 6) % 1)));
  const y1 = 130, y2 = 230;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={350} label={tr('Electric circuit')}>
          <g fill="none" stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round">
            {v.parallel ? (
              <>
                <path d={`M260 ${(y1 + y2) / 2}H${L}V${B + 10}H${R}V${(y1 + y2) / 2}H500`} />
                <path d={`M500 ${y1}H260V${y2}H500Z`} />
              </>
            ) : (
              <path d={`M${L} ${y1}H${R}V${B + 10}H${L}Z`} />
            )}
          </g>
          {v.on &&
            (v.parallel
              ? [
                  ...flow([[500, (y1 + y2) / 2], [R, (y1 + y2) / 2], [R, B + 10], [L, B + 10], [L, (y1 + y2) / 2], [260, (y1 + y2) / 2]].reverse() as Array<[number, number]>, phase.current[0], 20),
                  ...flow([[260, (y1 + y2) / 2], [260, y1], [500, y1], [500, (y1 + y2) / 2]].reverse() as Array<[number, number]>, phase.current[1] * 2.5, 8),
                  ...flow([[260, (y1 + y2) / 2], [260, y2], [500, y2], [500, (y1 + y2) / 2]].reverse() as Array<[number, number]>, phase.current[2] * 2.5, 8),
                ]
              : flow([[L, y1], [R, y1], [R, B + 10], [L, B + 10], [L, y1]].reverse() as Array<[number, number]>, phase.current[0], 26)
            ).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4} fill={C.amber} />)}
          {/* Source */}
          <g transform={`translate(320 ${B + 10})`}>
            <rect x={-60} y={-22} width={120} height={44} fill="#fff" />
            <line x1={-60} x2={-8} y1={0} y2={0} stroke={C.ink} strokeWidth={2.5} />
            <line x1={-8} x2={-8} y1={-20} y2={20} stroke={C.ink} strokeWidth={2.5} />
            <line x1={4} x2={4} y1={-11} y2={11} stroke={C.ink} strokeWidth={5} />
            <line x1={4} x2={60} y1={0} y2={0} stroke={C.ink} strokeWidth={2.5} />
            <text x={-22} y={-10} {...ft(15)} fontWeight={700} fill={C.rose} textAnchor="middle">+</text>
            <text x={18} y={-10} {...ft(15)} fontWeight={700} fill={C.sky} textAnchor="middle">−</text>
            <text y={40} {...ft(13)} fontWeight={700} textAnchor="middle" fill={C.ink}>E = {num(v.E)} V, r = {num(v.r, 1)} Ω</text>
          </g>
          {v.parallel ? (
            <>
              <Resistor x={380} y={y1} label="R₁" r={v.r1} i={c.i1} u={c.v1} />
              <Resistor x={380} y={y2} label="R₂" r={v.r2} i={c.i2} u={c.v2} />
            </>
          ) : (
            <>
              <Resistor x={220} y={y1} label="R₁" r={v.r1} i={c.i1} u={c.v1} />
              <Resistor x={420} y={y1} label="R₂" r={v.r2} i={c.i2} u={c.v2} />
            </>
          )}
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('Connection')} value={v.parallel ? 'p' : 's'} options={[{ id: 's', label: tr('In series') }, { id: 'p', label: tr('In parallel') }]} onChange={(x) => set({ parallel: x === 'p' })} />
          <Slider label={tr('Source voltage E')} value={v.E} min={1} max={24} unit="V" onChange={(E) => set({ E })} />
          <Slider label={tr('Internal resistance r')} value={v.r} min={0} max={5} step={0.5} unit="Ω" onChange={(r) => set({ r })} />
          <Slider label="R₁" value={v.r1} min={1} max={30} unit="Ω" onChange={(r1) => set({ r1 })} />
          <Slider label="R₂" value={v.r2} min={1} max={30} unit="Ω" onChange={(r2) => set({ r2 })} />
          <Check label={tr('Show the current moving')} value={v.on} onChange={(on) => set({ on })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Equivalent resistance')}>{num(c.outer)} Ω</Read>
          <Read k={tr('Total current')} tone="sky">{num(c.I)} A</Read>
          <Read k={tr('Voltage at the source')} tone="rose">{num(c.V)} V</Read>
          <Read k={tr('Power on R₁')}>{num(c.p1)} W</Read>
          <Read k={tr('Power on R₂')}>{num(c.p2)} W</Read>
        </>
      }
      note={v.parallel ? tr('In parallel both resistors have the same voltage; the current splits.') : tr('In series the same current passes through both; the voltage splits.')}
    />
  );
};

/* ---------- Ideal gas ---------- */

const GASES = [{ id: 'he', m: 4, label: 'He' }, { id: 'n2', m: 28, label: 'N₂' }, { id: 'co2', m: 44, label: 'CO₂' }] as const;

export const GasLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { n: 1, T: 300, V: 25, gas: 'n2', change: 'iso-t' });
  const M = GASES.find((q) => q.id === v.gas)?.m ?? 28;
  // At constant pressure (1 atm) the volume follows the temperature.
  const vol = v.change === 'iso-p' ? v.n * 0.082 * v.T : v.V;
  const g = idealGas(v.n, v.T, vol, M);
  const H = 340;
  const box = { x: 40, w: 200, bottom: H - 30 };
  const height = Math.min(270, 40 + vol * 4.6);
  const count = Math.round(v.n * 28);
  const parts = useRef<Array<{ x: number; y: number; a: number }>>([]);
  const [, draw] = useState(0);
  while (parts.current.length < 90) parts.current.push({ x: Math.random(), y: Math.random(), a: Math.random() * Math.PI * 2 });
  const speed = g.rms * 0.35;
  useFrames((dt) => {
    for (const p of parts.current) {
      p.x += (Math.cos(p.a) * speed * dt) / (box.w - 12);
      p.y += (Math.sin(p.a) * speed * dt) / (height - 12);
      if (p.x < 0 || p.x > 1) {
        p.a = Math.PI - p.a;
        p.x = Math.min(1, Math.max(0, p.x));
      }
      if (p.y < 0 || p.y > 1) {
        p.a = -p.a;
        p.y = Math.min(1, Math.max(0, p.y));
      }
    }
    draw((n) => n + 1);
  });
  const topY = box.bottom - height;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('Gas in a container with a piston')}>
          <rect x={box.x} y={topY} width={box.w} height={height} fill={`rgba(225,29,72,${Math.max(0, (v.T - 300) / 1100).toFixed(3)})`} />
          <path d={`M${box.x} 20V${box.bottom}H${box.x + box.w}V20`} fill="none" stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
          <rect x={box.x + 3} y={topY - 14} width={box.w - 6} height={14} fill={C.soft} />
          <rect x={box.x + box.w / 2 - 6} y={6} width={12} height={Math.max(0, topY - 20)} fill="#94a3b8" />
          {parts.current.slice(0, count).map((p, i) => <circle key={i} cx={box.x + 6 + p.x * (box.w - 12)} cy={topY + 6 + p.y * (height - 12)} r={M > 20 ? 4.5 : 3.2} fill={C.indigo} />)}
          <Plot
            at={[270, 10]}
            size={[360, H - 20]}
            x={[0, 60]}
            y={[0, 4]}
            xLabel="V (L)"
            yLabel="p (atm)"
            lines={
              v.change === 'iso-t'
                ? [{ f: (x) => (x > 0 ? (v.n * 0.082 * v.T) / x : NaN), color: C.indigo, label: tr('isothermal') }]
                : v.change === 'iso-v'
                  ? [{ pts: [[vol, 0], [vol, 4]], color: C.green, label: tr('constant volume') }]
                  : [{ pts: [[0, 1], [60, 1]], color: C.amber, label: tr('constant pressure') }]
            }
            dots={[{ x: vol, y: g.p, color: C.rose, drop: true }]}
          />
        </Stage>
      }
      controls={
        <>
          <Choice
            label={tr('What stays constant')}
            value={v.change as 'iso-t' | 'iso-v' | 'iso-p'}
            options={[{ id: 'iso-t', label: tr('Temperature') }, { id: 'iso-v', label: tr('Volume') }, { id: 'iso-p', label: tr('Pressure') }]}
            onChange={(change) => set({ change })}
          />
          {v.change !== 'iso-v' && v.change !== 'iso-p' && <Slider label={tr('Volume')} value={v.V} min={8} max={50} unit="L" onChange={(x) => set({ V: x })} />}
          {v.change !== 'iso-t' && <Slider label={tr('Temperature')} value={v.T} min={150} max={600} step={10} unit="K" onChange={(T) => set({ T })} />}
          <Slider label={tr('Amount of gas')} value={v.n} min={0.5} max={1.2} step={0.1} unit="mol" onChange={(n) => set({ n })} />
          <Choice label={tr('Gas')} value={v.gas as (typeof GASES)[number]['id']} options={GASES.map((q) => ({ id: q.id, label: q.label }))} onChange={(gas) => set({ gas })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Pressure')} tone="rose">{num(g.p)} atm</Read>
          <Read k={tr('Volume')}>{num(vol, 1)} L</Read>
          <Read k={tr('Temperature')}>{num(v.T)} K · {num(v.T - 273)} °C</Read>
          <Read k={tr('Speed of the molecules (rms)')} tone="indigo">{num(g.rms, 0)} m/s</Read>
          <Read k={tr('Mean kinetic energy')}>{num(g.kinetic)} J</Read>
        </>
      }
      note={tr('pV = nRT. The mean kinetic energy depends only on the temperature; at the same temperature light molecules move faster.')}
    />
  );
};

/* ---------- Collisions ---------- */

export const CollisionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { m1: 2, m2: 1, u1: 4, u2: -1, e: 1, playing: false, t: 0 });
  const r = collide(v.m1, v.u1, v.m2, v.u2, v.e);
  const answer = useAnswer();
  const meet = v.u1 > v.u2;
  const clock = useClock(v, set, { max: 4 });
  const H = 360;
  const track = 130;
  const size = (m: number) => (m <= 6 ? 34 + m * 7 : 76 + (m - 6) * 3);
  // Fast bodies get shorter arrows and a wider track. The measure stays while an arrow is held, or it would run from the hand.
  const measure = useHeld(Math.min(1, 5 / Math.max(Math.abs(v.u1), Math.abs(v.u2), 1)));
  const s1 = size(v.m1);
  const s2 = size(v.m2);
  const k = 23 * measure.now;
  const long = 16 * measure.now;
  const dt = clock.t - 2;
  const hit = meet && dt >= 0;
  // While its arrow is held a body stays where it was: it would move away from the hand.
  const at1 = useHeld(W / 2 - s1 / 2 + (hit ? r.v1 : v.u1) * dt * k);
  const at2 = useHeld(W / 2 + s2 / 2 + (hit ? r.v2 : v.u2) * dt * k);
  const x1 = at1.now, x2 = at2.now;
  const still = !v.playing && clock.t === 0 && !locked;
  const kind = v.e === 1 ? 'elastic' : v.e === 0 ? 'plastic' : 'part';
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const body = (x: number, s: number, m: number, vel: number, color: string, soft: string, hand: { label: string; held: ReturnType<typeof useHeld>; to: (u: number) => void }) => (
    <g>
      <rect x={x - s / 2} y={track - s} width={s} height={s} rx={6} fill={soft} stroke={color} strokeWidth={2.5} />
      <text x={x} y={track - s / 2} {...ft(13)} fontWeight={700} fill={color} textAnchor="middle" dominantBaseline="central">{num(m, 1)} kg</text>
      <Arrow x={x} y={track - s - 14} dx={vel * long} dy={0} color={color} label={hit ? answer(num(vel, 1)) : num(vel, 1)} shift={[0, still ? -22 : -13]} />
      {still && (
        <Drag x={x + vel * long} y={track - s - 14} step={Math.max(8, long / 2)} label={hand.label} onPick={() => { hand.held.hold(); measure.hold(); }} onDrop={() => { hand.held.drop(); measure.drop(); }} onMove={(px) => hand.to(snap((px - x) / long, -20, 20, 0.5))}>
          <Grip x={x + vel * long} y={track - s - 14} color={color} />
        </Drag>
      )}
    </g>
  );
  const pMax = Math.max(1, ...[v.m1 * v.u1, v.m2 * v.u2, v.m1 * r.v1, v.m2 * r.v2, r.momentum].map(Math.abs)) * 1.25;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('Two bodies on a smooth track')}>
          <line x1={0} x2={W} y1={track} y2={track} stroke={C.soft} strokeWidth={3} />
          {body(x1, s1, v.m1, hit ? r.v1 : v.u1, C.indigo, '#e0e7ff', { label: tr('Velocity of body {n}: move its arrow', { n: 1 }), held: at1, to: (u1) => change({ u1 }) })}
          {body(x2, s2, v.m2, hit ? r.v2 : v.u2, C.amber, '#fef3c7', { label: tr('Velocity of body {n}: move its arrow', { n: 2 }), held: at2, to: (u2) => change({ u2 }) })}
          <text x={16} y={166} {...ft(12)} fontWeight={700} fill={C.ink}>{tr('Momentum (kg·m/s)')}</text>
          <Bars at={[10, 188]} size={[310, 122]} max={pMax} items={[
            { label: tr('1, before'), value: v.m1 * v.u1, color: '#a5b4fc' },
            { label: tr('2, before'), value: v.m2 * v.u2, color: '#fcd34d' },
            { label: tr('1, after'), value: meet ? v.m1 * r.v1 : v.m1 * v.u1, color: C.indigo },
            { label: tr('2, after'), value: meet ? v.m2 * r.v2 : v.m2 * v.u2, color: C.amber },
            { label: tr('Total'), value: r.momentum, color: C.green },
          ]} />
          <text x={350} y={166} {...ft(12)} fontWeight={700} fill={C.ink}>{tr('Kinetic energy (J)')}</text>
          <Bars at={[350, 204]} size={[270, 106]} max={Math.max(1, r.before) * 1.1} items={[
            { label: tr('Before'), value: r.before, color: C.sky },
            { label: tr('After'), value: meet ? r.after : r.before, color: C.green },
            { label: tr('Loss'), value: meet ? r.lost : 0, color: C.rose },
          ]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Choice label={tr('Kind of collision')} value={kind} options={[{ id: 'elastic', label: tr('Elastic') }, { id: 'part', label: tr('Inelastic') }, { id: 'plastic', label: tr('Stick together') }]} onChange={(x) => change({ e: x === 'elastic' ? 1 : x === 'plastic' ? 0 : 0.5 })} />
          <Slider label={tr('Mass 1')} value={v.m1} min={0.5} max={10} step={0.5} unit="kg" onChange={(m1) => change({ m1 })} />
          <Slider label={tr('Velocity 1')} value={v.u1} min={-20} max={20} step={0.5} unit="m/s" onChange={(u1) => change({ u1 })} />
          <Slider label={tr('Mass 2')} value={v.m2} min={0.5} max={10} step={0.5} unit="kg" onChange={(m2) => change({ m2 })} />
          <Slider label={tr('Velocity 2')} value={v.u2} min={-20} max={20} step={0.5} unit="m/s" onChange={(u2) => change({ u2 })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Velocity 1 after')} tone="indigo">{meet ? num(r.v1) : num(v.u1)} m/s</Read>
          <Read k={tr('Velocity 2 after')} tone="amber">{meet ? num(r.v2) : num(v.u2)} m/s</Read>
          <Read k={tr('Total momentum')} tone="green">{num(r.momentum)} kg·m/s</Read>
          <Read k={tr('Energy lost')} tone="rose">{meet ? num(r.lost) : 0} J</Read>
        </>
      }
      note={meet ? tr('The total momentum is the same before and after, whatever the collision. The kinetic energy is the same only when it is elastic.') : tr('With these velocities the bodies never meet. Give body 1 the greater velocity.')}
    />
  );
};

/* ---------- Oscillations ---------- */

type Curve = 'x' | 'v' | 'a' | 'e';

export const OscillationLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { D: 40, m: 1, b: 0, A: 0.2, curve: 'x', playing: false, t: 0 });
  const o = useMemo(() => oscillator(v.D, v.m, v.b, v.A), [v.D, v.m, v.b, v.A]);
  const clock = useClock(v, set, {});
  const s = o.at(clock.t);
  const span = Math.max(3, Math.min(8, o.period * 4));
  const from = Math.max(0, clock.t - span);
  const H = 360;
  const k = 700;
  const mid = 380;
  const bx = mid + s.x * k;
  const y = 74;
  const coil = Array.from({ length: 25 }, (_, i) => {
    const px = 40 + ((bx - 26 - 40) * i) / 24;
    return `${i ? 'L' : 'M'}${px.toFixed(1)} ${i === 0 || i === 24 ? y : y + (i % 2 ? -13 : 13)}`;
  }).join('');
  const w0 = Math.sqrt(v.D / v.m);
  const curve = v.curve as Curve;
  const max = curve === 'x' ? v.A : curve === 'v' ? v.A * w0 : curve === 'a' ? v.A * w0 * w0 : o.energy0;
  const lim = Math.max(max * 1.15, 1e-6);
  const pick = (q: 'x' | 'v' | 'a' | 'U' | 'K') => (t: number) => o.at(t)[q];
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('Body on a spring and its graph')}>
          <rect x={26} y={34} width={14} height={76} fill={C.soft} />
          <line x1={26} x2={620} y1={110} y2={110} stroke={C.soft} strokeWidth={3} />
          <path d={coil} fill="none" stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
          <line x1={mid} x2={mid} y1={26} y2={122} stroke={C.green} strokeDasharray="4 4" />
          <text x={mid} y={20} {...ft(12)} fontWeight={600} fill={C.green} textAnchor="middle">{tr('equilibrium, x = 0')}</text>
          {!v.playing && clock.t === 0 && !locked && <text x={bx + 34} y={y + 26} {...ft(12)} fontWeight={600} fill={C.soft}>↔</text>}
          <Drag x={bx} y={y} step={35} off={locked} label={tr('The body: pull it to set the amplitude')} onMove={(x) => change({ A: snap(Math.abs(x - mid) / k, 0.05, 0.3, 0.05) })}>
            <rect x={bx - 26} y={y - 30} width={52} height={66} rx={5} fill="#c7d2fe" stroke={C.indigo} strokeWidth={2.5} />
            <text x={bx} y={y + 3} {...ft(13)} fontWeight={700} fill={C.indigo} textAnchor="middle" dominantBaseline="central">{num(v.m, 1)} kg</text>
          </Drag>
          <Arrow x={bx} y={y - 40} dx={(s.v / (v.A * w0)) * 60} dy={0} color={C.rose} label={V} shift={[0, -1]} />
          <Plot
            at={[0, 126]}
            size={[W, 230]}
            x={[from, from + span]}
            y={curve === 'e' ? [0, lim] : [-lim, lim]}
            xLabel="t (s)"
            yLabel={{ x: 'x (m)', v: `${V} (m/s)`, a: 'a (m/s²)', e: 'J' }[curve]}
            lines={
              curve === 'e'
                ? [{ f: pick('U'), to: clock.t, color: C.amber, label: tr('potential U') }, { f: pick('K'), to: clock.t, color: C.sky, label: tr('kinetic K') }, { f: (t) => o.at(t).U + o.at(t).K, to: clock.t, color: C.green, label: tr('total E') }]
                : [
                    { f: pick(curve), color: '#c7d2fe', width: 2 },
                    { f: pick(curve), to: clock.t, color: { x: C.indigo, v: C.rose, a: C.violet }[curve] },
                    ...(curve === 'x' && v.b > 0 ? [{ f: (t: number) => o.at(t).envelope, color: C.soft, dash: true, width: 1.5 }, { f: (t: number) => -o.at(t).envelope, color: C.soft, dash: true, width: 1.5 }] : []),
                  ]
            }
            dots={curve === 'e' ? [] : [{ x: clock.t, y: s[curve], color: { x: C.indigo, v: C.rose, a: C.violet }[curve] }]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Choice label={tr('Graph of')} value={curve} options={[{ id: 'x', label: 'x' }, { id: 'v', label: V }, { id: 'a', label: 'a' }, { id: 'e', label: tr('energies') }]} onChange={(c) => set({ curve: c })} />
          <Slider label={tr('Spring constant')} value={v.D} min={10} max={200} step={5} unit="N/m" onChange={(D) => change({ D })} />
          <Slider label={tr('Mass')} value={v.m} min={0.5} max={5} step={0.5} unit="kg" onChange={(m) => change({ m })} />
          <Slider label={tr('Amplitude')} value={v.A} min={0.05} max={0.3} step={0.05} unit="m" onChange={(A) => change({ A })} />
          <Slider label={tr('Damping constant b')} value={v.b} min={0} max={2} step={0.1} unit="kg/s" onChange={(b) => change({ b })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Period')} tone="indigo">{num(o.period)} s</Read>
          <Read k="x">{num(s.x, 3)} m</Read>
          <Read k={V} tone="rose">{num(s.v)} m/s</Read>
          <Read k={tr('Total energy')} tone="green">{num(s.U + s.K, 3)} J</Read>
        </>
      }
      note={v.b > 0 ? tr('With damping the amplitude falls exponentially and energy leaves the system. The period barely changes.') : tr('Without damping the total energy stays the same. The period does not depend on the amplitude.')}
    />
  );
};

/* ---------- Waves ---------- */

export const WavesLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { A: 0.1, f: 0.5, L: 2, mode: 'one', parts: true, playing: true, t: 0 });
  const w = waves(v.A, v.f, v.L);
  const clock = useClock(v, set, {});
  const both = v.mode === 'two';
  const length = 6;
  const nodes = w.nodes(length);
  const sum = (x: number) => w.standing(x, clock.t);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={330} label={tr('Snapshot of the wave on a string')}>
          <Plot
            size={[W, 326]}
            x={[0, length]}
            y={[-0.45, 0.45]}
            xLabel="x (m)"
            yLabel="y (m)"
            lines={
              both
                ? [
                    ...(v.parts ? [{ f: (x: number) => w.right(x, clock.t), color: C.sky, dash: true, width: 1.8, label: tr('wave to the right') }, { f: (x: number) => w.left(x, clock.t), color: C.amber, dash: true, width: 1.8, label: tr('wave to the left') }] : []),
                    { f: sum, color: C.indigo, width: 3.5, label: tr('their sum') },
                  ]
                : [{ f: (x) => w.right(x, clock.t), color: C.indigo, width: 3.5 }]
            }
            dots={both ? nodes.map((x) => ({ x, y: 0, color: C.rose })) : [{ x: 1, y: w.right(1, clock.t), color: C.rose, label: tr('one point of the string') }]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Choice value={v.mode as 'one' | 'two'} options={[{ id: 'one', label: tr('Travelling wave') }, { id: 'two', label: tr('Standing wave') }]} onChange={(mode) => set({ mode })} />
          <Slider label={tr('Amplitude')} value={v.A} min={0.05} max={0.2} step={0.01} unit="m" onChange={(A) => set({ A })} />
          <Slider label={tr('Frequency')} value={v.f} min={0.1} max={2} step={0.1} unit="Hz" onChange={(f) => set({ f })} />
          <Slider label={tr('Wavelength')} value={v.L} min={1} max={6} step={0.5} unit="m" onChange={(L) => set({ L })} />
          {both && <Check label={tr('Show the two waves')} value={v.parts} onChange={(parts) => set({ parts })} />}
        </>
      }
      readouts={
        <>
          <Read k={tr('Wave speed')} tone="indigo">{num(w.speed)} m/s</Read>
          <Read k={tr('Period')}>{num(1 / v.f)} s</Read>
          {both && <Read k={tr('Nodes at x =')} tone="rose">{nodes.slice(0, 4).map((x) => num(x)).join(' · ')} m</Read>}
          {both && <Read k={tr('Distance between nodes')}>{num(v.L / 2)} m</Read>}
        </>
      }
      note={both ? tr('Two equal waves in opposite directions make a standing wave: the red points (nodes) never move, half a wavelength apart.') : tr('The wave moves on, the red point only goes up and down. Speed = wavelength × frequency.')}
    />
  );
};

/* ---------- Refraction ---------- */

const MEDIA = [
  { id: 'air', n: 1, label: tr('Air'), fill: '#f8fafc' },
  { id: 'water', n: 1.33, label: tr('Water'), fill: '#dbeafe' },
  { id: 'glass', n: 1.5, label: tr('Glass'), fill: '#d1fae5' },
  { id: 'diamond', n: 2.42, label: tr('Diamond'), fill: '#ede9fe' },
] as const;
type Medium = (typeof MEDIA)[number]['id'];

export const RefractionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { from: 'air', to: 'glass', angle: 45 });
  const a = MEDIA.find((m) => m.id === v.from) ?? MEDIA[0];
  const b = MEDIA.find((m) => m.id === v.to) ?? MEDIA[2];
  const r = refraction(a.n, b.n, v.angle);
  const H = 380;
  const cx = W / 2;
  const cy = H / 2;
  const L = 170;
  const rad = (d: number) => (d * Math.PI) / 180;
  const inX = Math.sin(rad(v.angle)) * L;
  const inY = Math.cos(rad(v.angle)) * L;
  const arc = (from: number, to: number, R: number) => {
    const p = (d: number) => `${cx + R * Math.sin(rad(d))} ${cy - R * Math.cos(rad(d))}`;
    return `M${p(from)}A${R} ${R} 0 0 ${to > from ? 1 : 0} ${p(to)}`;
  };
  const opts = MEDIA.map((m) => ({ id: m.id as Medium, label: `${m.label} ${num(m.n)}` }));
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage
          w={W}
          h={H}
          label={tr('Ray at the boundary of two materials')}
          onPointer={locked ? undefined : (x, y) => y < cy - 4 && set({ angle: Math.min(89, Math.max(0, Math.round((Math.atan2(Math.abs(cx - x), cy - y) * 180) / Math.PI))) })}
        >
          <rect width={W} height={cy} fill={a.fill} />
          <rect y={cy} width={W} height={cy} fill={b.fill} />
          <line x1={0} x2={W} y1={cy} y2={cy} stroke={C.soft} strokeWidth={2} />
          <line x1={cx} x2={cx} y1={14} y2={H - 14} stroke={C.soft} strokeDasharray="6 6" />
          <text x={14} y={24} {...ft(13)} fontWeight={700} fill={C.ink}>{a.label}, n₁ = {num(a.n)}</text>
          <text x={14} y={H - 14} {...ft(13)} fontWeight={700} fill={C.ink}>{b.label}, n₂ = {num(b.n)}</text>
          <Arrow x={cx - inX} y={cy - inY} dx={inX * 0.55} dy={inY * 0.55} color={C.rose} width={4} />
          <line x1={cx - inX} y1={cy - inY} x2={cx} y2={cy} stroke={C.rose} strokeWidth={4} strokeLinecap="round" />
          <g opacity={r.total ? 1 : 0.35}>
            <line x1={cx} y1={cy} x2={cx + inX} y2={cy - inY} stroke={C.rose} strokeWidth={r.total ? 4 : 2.5} strokeLinecap="round" />
          </g>
          {r.out !== null && (
            <>
              <line x1={cx} y1={cy} x2={cx + Math.sin(rad(r.out)) * L} y2={cy + Math.cos(rad(r.out)) * L} stroke={C.rose} strokeWidth={4} strokeLinecap="round" />
              <path d={arc(180, 180 - r.out, 62)} fill="none" stroke={C.indigo} strokeWidth={2} />
              <text x={cx + 82 * Math.sin(rad(r.out / 2))} y={cy + 84 * Math.cos(rad(r.out / 2))} {...ft(13)} fontWeight={700} fill={C.indigo} textAnchor="middle" dominantBaseline="central"><Ans>{num(r.out, 1)}°</Ans></text>
            </>
          )}
          <path d={arc(0, -v.angle, 62)} fill="none" stroke={C.amber} strokeWidth={2} />
          <text x={cx - 84 * Math.sin(rad(v.angle / 2))} y={cy - 82 * Math.cos(rad(v.angle / 2))} {...ft(13)} fontWeight={700} fill={C.amber} textAnchor="middle" dominantBaseline="central">{v.angle}°</text>
        </Stage>
      }
      controls={
        <>
          <Slider label={tr('Angle of incidence')} value={v.angle} min={0} max={89} unit="°" onChange={(angle) => set({ angle })} />
          <Choice label={tr('The ray comes from')} value={v.from as Medium} options={opts} onChange={(from) => set({ from })} />
          <Choice label={tr('and goes to')} value={v.to as Medium} options={opts} onChange={(to) => set({ to })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Angle of refraction')} tone="indigo">{r.out === null ? tr('none') : `${num(r.out, 1)}°`}</Read>
          <Read k={tr('Critical angle')} tone="rose">{r.critical === null ? tr('does not exist') : `${num(r.critical, 1)}°`}</Read>
          <Read k={`n₁·${FN.sin}θ₁`}>{num(a.n * Math.sin(rad(v.angle)), 3)}</Read>
        </>
      }
      note={
        r.total
          ? tr('Total reflection: the angle is greater than the critical angle, so no light gets through.')
          : a.n > b.n
            ? tr('Going to a material with a smaller index the ray bends away from the normal. Increase the angle to reach total reflection.')
            : tr('Going to a material with a greater index the ray bends towards the normal. Drag on the picture to move the ray.')
      }
    />
  );
};
