import React, { useMemo } from 'react';
import { freeFall, pendulum } from '@shared/lab/models';
import { t as tr } from '../../i18n';
import { Arrow, C, Check, Choice, Drag, Grip, LabFrame, PLANETS, PlayBar, Plot, Read, Slider, Stage, V, ft, num, snap, useClock, useHeld, useLab, type LabProps, type Planet } from './kit';

/** Two experiments with nothing but weight: a body that falls, and one that swings on a string. */

const W = 640;
const gOf = (planet: string): number => PLANETS.find((p) => p.id === planet)?.g ?? 10;
const PlanetChoice: React.FC<{ value: string; onChange: (p: Planet) => void }> = ({ value, onChange }) => (
  <Choice value={value as Planet} options={PLANETS.map((q) => ({ id: q.id, label: `${q.label} · g=${num(q.g, 1)}` }))} onChange={onChange} />
);

/* ---------- Free fall ---------- */

export const FreeFallLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { h: 45, v0: 0, m: 1, planet: 'earth', curve: 'y', marks: true, vectors: true, twin: false, playing: false, t: 0 });
  const g = gOf(v.planet);
  const p = useMemo(() => freeFall(v.h, v.v0, g, v.m), [v.h, v.v0, g, v.m]);
  const clock = useClock(v, set, { max: p.flight, speed: p.flight > 8 ? p.flight / 6 : 1, still: p.flight === 0 });
  const t = clock.t;
  const now = p.at(t);
  const H = 360, ground = H - 30, axis = 52, body = 122, second = 178;
  const fit = useHeld((ground - 34) / Math.max(p.top, 1));
  const s = fit.now;
  const Y = (y: number) => ground - y * s;
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((q) => q * s > 30) ?? 200;
  // Where it was every so often: the gaps grow, and that is the whole lesson.
  const beat = [0.1, 0.2, 0.5, 1, 2, 5].find((q) => p.flight / q <= 6.01) ?? 10;
  const past = Array.from({ length: Math.floor(t / beat + 1e-6) + 1 }, (_, i) => i * beat).filter((q) => t - q > beat * 0.12);
  let last = -Infinity;
  const named = past.filter((q) => { const y = Y(p.at(q).y); const free = Math.abs(y - last) > 15 && y < ground - 7; if (free) last = y; return free; });
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const still = !v.playing && t === 0 && !locked;
  const k = 58 / Math.max(p.impact, 1);
  const curve = v.curve as 'y' | 'v' | 'e';
  const end = Math.max(p.flight, 0.5);
  const fast = Math.max(p.impact, Math.abs(v.v0), 1);
  const at = (q: 'y' | 'v' | 'U' | 'K') => (x: number) => p.at(x)[q];
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('A falling body and its graph')}>
          <rect x={axis} y={ground} width={226 - axis} height={H - ground} fill="#ecfdf5" />
          <line x1={axis} x2={226} y1={ground} y2={ground} stroke={C.green} strokeWidth={2} />
          <line x1={axis} x2={axis} y1={ground} y2={12} stroke={C.soft} strokeWidth={1.5} />
          {Array.from({ length: Math.floor((ground - 26) / (step * s)) + 1 }, (_, i) => i * step).map((y) => (
            <g key={y}>
              <line x1={axis - 5} x2={axis} y1={Y(y)} y2={Y(y)} stroke={C.soft} strokeWidth={1.5} />
              <text x={axis - 9} y={Y(y)} {...ft(11)} fill={C.soft} textAnchor="end" dominantBaseline="central">{num(y)}</text>
            </g>
          ))}
          <text x={axis + 7} y={17} {...ft(11.5)} fontWeight={600} fill={C.ink}>y (m)</text>
          {v.marks && past.map((q) => <circle key={q} cx={body} cy={Y(p.at(q).y)} r={7} fill="none" stroke={C.indigo} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="3 2" />)}
          {v.marks && !v.twin && named.map((q) => <text key={q} x={body + 16} y={Y(p.at(q).y)} {...ft(11)} fill={C.soft} dominantBaseline="central">{num(q, 1)} s</text>)}
          {v.twin && (
            <>
              <circle cx={second} cy={Y(now.y) - 3} r={15} fill={C.amber} stroke="#fff" strokeWidth={2} />
              <text x={second} y={Y(now.y) - 3} {...ft(11)} fontWeight={700} fill={C.ink} textAnchor="middle" dominantBaseline="central">10m</text>
            </>
          )}
          {v.vectors && !still && <Arrow x={body - 16} y={Y(now.y)} dx={0} dy={-now.v * k} color={C.rose} label={V} shift={[-1, 0]} />}
          <Drag x={body} y={Y(now.y)} step={s} off={!still} label={tr('The body: move it to set the height')} onPick={fit.hold} onDrop={fit.drop} onMove={(_x, y) => change({ h: snap((ground - y) / s, 0, 200) })}>
            <circle cx={body} cy={Y(now.y)} r={10} fill={C.indigo} stroke="#fff" strokeWidth={2} />
            {v.twin && <text x={body} y={Y(now.y)} {...ft(10)} fontWeight={700} fill="#fff" textAnchor="middle" dominantBaseline="central">m</text>}
          </Drag>
          {still && !v.twin && (
            <>
              <line x1={body + 46} x2={body + 46} y1={Y(v.h)} y2={Y(v.h) - v.v0 * 2.4} stroke={C.rose} strokeWidth={2.5} />
              <line x1={body + 14} x2={body + 54} y1={Y(v.h)} y2={Y(v.h)} stroke={C.soft} strokeDasharray="3 3" />
              <Drag x={body + 46} y={Y(v.h) - v.v0 * 2.4} step={2.4} label={tr('Initial speed: move it up or down')} onPick={fit.hold} onDrop={fit.drop} onMove={(_x, y) => change({ v0: snap((Y(v.h) - y) / 2.4, -20, 20) })}>
                <Grip x={body + 46} y={Y(v.h) - v.v0 * 2.4} color={C.rose} />
              </Drag>
              <text x={body + 60} y={Y(v.h) - v.v0 * 2.4} {...ft(12)} fontWeight={700} fill={C.rose} dominantBaseline="central">{V}₀</text>
            </>
          )}
          <Plot
            at={[228, 0]}
            size={[W - 228, H]}
            x={[0, end]}
            y={curve === 'y' ? [0, Math.max(p.top, 1) * 1.12] : curve === 'v' ? [-fast * 1.12, Math.max(v.v0, 0) * 1.2 + fast * 0.12] : [0, Math.max(p.energy, 1) * 1.15]}
            xLabel="t (s)"
            yLabel={{ y: 'y (m)', v: `${V} (m/s)`, e: 'J' }[curve]}
            lines={
              curve === 'e'
                ? [{ f: at('U'), to: t, color: C.amber, label: tr('potential U') }, { f: at('K'), to: t, color: C.sky, label: tr('kinetic K') }, { f: (x) => p.at(x).U + p.at(x).K, to: t, color: C.green, label: tr('total E') }]
                : [{ f: at(curve), to: p.flight, color: '#c7d2fe', width: 2 }, { f: at(curve), to: t, color: curve === 'y' ? C.indigo : C.rose }]
            }
            dots={curve === 'e' ? [] : [{ x: t, y: now[curve], color: curve === 'y' ? C.indigo : C.rose, drag: locked || v.playing || p.flight === 0 ? undefined : { label: tr('The moment: move it along the graph'), step: 0.1, to: (q) => set({ t: snap(q, 0, p.flight, 0.05) }) } }]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={t} />
          <Slider label={tr('Height')} value={v.h} min={0} max={200} unit="m" onChange={(h) => change({ h })} />
          <Slider label={tr('Initial speed (upwards +)')} value={v.v0} min={-20} max={20} unit="m/s" onChange={(v0) => change({ v0 })} />
          <Slider label={tr('Mass')} value={v.m} min={0.5} max={10} step={0.5} unit="kg" onChange={(m) => change({ m })} />
          <PlanetChoice value={v.planet} onChange={(planet) => change({ planet })} />
          <Choice label={tr('Graph of')} value={curve} options={[{ id: 'y', label: 'y' }, { id: 'v', label: V }, { id: 'e', label: tr('energies') }]} onChange={(c) => set({ curve: c })} />
          <Check label={tr('Mark where it was')} value={v.marks} onChange={(marks) => set({ marks })} />
          <Check label={tr('Show the velocity')} value={v.vectors} onChange={(vectors) => set({ vectors })} />
          <Check label={tr('A second body, ten times heavier')} value={v.twin} onChange={(twin) => change({ twin })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Time to the ground')} tone="indigo">{num(p.flight)} s</Read>
          <Read k={tr('Speed at the ground')}>{num(p.impact)} m/s</Read>
          <Read k={tr('Height now')}>{num(now.y)} m</Read>
          <Read k={tr('Speed now')} tone="rose">{num(Math.abs(now.v))} m/s</Read>
          {curve === 'e' && <Read k={tr('Total energy')} tone="green">{num(p.energy, 1)} J</Read>}
        </>
      }
      note={
        p.flight === 0
          ? tr('It is on the ground: give it a height, or a speed upwards.')
          : v.twin
            ? tr('With no air the mass plays no part: both bodies reach the ground together.')
            : v.v0 > 0
              ? tr('At the highest point the speed is zero for a moment. The acceleration is still g, downwards.')
              : tr('Every second its speed grows by {g} m/s, so in each second it covers more metres than in the one before.', { g: num(g, 1) })
      }
    />
  );
};

/* ---------- The simple pendulum ---------- */

const LONGEST = 5, REACH = 200, GROWS = 0.35;

export const PendulumLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { L: 1, a: 20, m: 1, planet: 'earth', curve: 'a', forces: true, playing: false, t: 0 });
  const g = gOf(v.planet);
  const p = useMemo(() => pendulum(v.L, v.a, g, v.m), [v.L, v.a, g, v.m]);
  const clock = useClock(v, set, {});
  const now = p.at(clock.t);
  const H = 420, px = W / 2, py = 20;
  // Not to scale: a short one is still seen beside a long one.
  const R = REACH * (v.L / LONGEST) ** GROWS;
  const spot = (deg: number, r = R): [number, number] => { const q = (deg * Math.PI) / 180; return [px + r * Math.sin(q), py + r * Math.cos(q)]; };
  const [x, y] = spot(now.angle);
  const [ux, uy] = [(px - x) / R, (py - y) / R];
  const arc = Array.from({ length: 41 }, (_, i) => spot(-v.a + (2 * v.a * i) / 40)).map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join('');
  const span = Math.min(12, Math.max(3, p.period * 3));
  const from = Math.max(0, clock.t - span);
  const curve = v.curve as 'a' | 'v' | 'e';
  const lim = (curve === 'a' ? v.a : curve === 'v' ? p.fastest : p.energy) * 1.18;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const still = !v.playing && clock.t === 0 && !locked;
  const w = 40;
  const more = (p.period / p.small - 1) * 100;
  const pull = (mx: number, my: number) => {
    const [dx, dy] = [Math.abs(mx - px), my - py];
    change({ L: snap(LONGEST * (Math.hypot(dx, dy) / REACH) ** (1 / GROWS), 0.2, LONGEST, 0.1), a: snap((Math.atan2(dx, Math.max(0, dy)) * 180) / Math.PI, 2, 80) });
  };
  const at = (q: 'angle' | 'v' | 'U' | 'K') => (t: number) => p.at(t)[q];
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('A pendulum and its graph')}>
          <rect x={px - 60} y={py - 12} width={120} height={10} fill={C.soft} />
          <line x1={px} x2={px} y1={py} y2={py + R + 26} stroke={C.green} strokeDasharray="4 4" />
          <path d={arc} fill="none" stroke="#c7d2fe" strokeWidth={2.5} strokeDasharray="3 6" />
          <line x1={px} y1={py} x2={x} y2={y} stroke={C.ink} strokeWidth={2} />
          <circle cx={px} cy={py} r={3.5} fill={C.ink} />
          <text x={px + (x - px) * 0.4 + (now.angle >= 0 ? 12 : -12)} y={py + (y - py) * 0.4} {...ft(12)} fontWeight={600} fill={C.ink} textAnchor={now.angle >= 0 ? 'start' : 'end'} stroke="#fff" strokeWidth={4} paintOrder="stroke">L = {num(v.L)} m</text>
          {v.forces && (
            <>
              <Arrow x={x} y={y} dx={0} dy={w} color={C.amber} label="w" />
              <Arrow x={x} y={y} dx={(ux * w * now.tension) / (v.m * g)} dy={(uy * w * now.tension) / (v.m * g)} color={C.violet} label="T" shift={[now.angle >= 0 ? -15 : 15, 0]} />
            </>
          )}
          <Drag x={x} y={y} step={6} off={!still} label={tr('The body: pull it aside to set the angle and the length')} onMove={pull}>
            <circle cx={x} cy={y} r={13} fill={C.indigo} stroke="#fff" strokeWidth={2} />
          </Drag>
          {still && <text x={x + 20} y={y + 5} {...ft(12)} fontWeight={700} fill={C.indigo} stroke="#fff" strokeWidth={4} paintOrder="stroke">{num(v.a)}°</text>}
          <Plot
            at={[0, 254]}
            size={[W, H - 254]}
            x={[from, from + span]}
            y={curve === 'e' ? [0, lim] : [-lim, lim]}
            xLabel="t (s)"
            yLabel={{ a: 'θ (°)', v: `${V} (m/s)`, e: 'J' }[curve]}
            lines={
              curve === 'e'
                ? [{ f: at('U'), to: clock.t, color: C.amber, label: tr('potential U') }, { f: at('K'), to: clock.t, color: C.sky, label: tr('kinetic K') }, { f: (t) => p.at(t).U + p.at(t).K, to: clock.t, color: C.green, label: tr('total E') }]
                : [{ f: at(curve === 'a' ? 'angle' : 'v'), color: '#c7d2fe', width: 2 }, { f: at(curve === 'a' ? 'angle' : 'v'), to: clock.t, color: curve === 'a' ? C.indigo : C.rose }]
            }
            dots={curve === 'e' ? [] : [{ x: clock.t, y: curve === 'a' ? now.angle : now.v, color: curve === 'a' ? C.indigo : C.rose }]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Slider label={tr('Length of the string')} value={v.L} min={0.2} max={5} step={0.1} unit="m" onChange={(L) => change({ L })} />
          <Slider label={tr('Starting angle')} value={v.a} min={2} max={80} unit="°" onChange={(a) => change({ a })} />
          <Slider label={tr('Mass')} value={v.m} min={0.5} max={10} step={0.5} unit="kg" onChange={(m) => change({ m })} />
          <PlanetChoice value={v.planet} onChange={(planet) => change({ planet })} />
          <Choice label={tr('Graph of')} value={curve} options={[{ id: 'a', label: 'θ' }, { id: 'v', label: V }, { id: 'e', label: tr('energies') }]} onChange={(c) => set({ curve: c })} />
          <Check label={tr('Show the forces')} value={v.forces} onChange={(forces) => set({ forces })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Period')} tone="indigo">{num(p.period)} s</Read>
          <Read k={tr('Formula 2π√(L/g)')}>{num(p.small)} s</Read>
          <Read k={tr('Angle now')}>{num(now.angle, 1)}°</Read>
          <Read k={tr('Speed now')} tone="rose">{num(Math.abs(now.v))} m/s</Read>
          <Read k={tr('Pull of the string')}>{num(now.tension)} N</Read>
        </>
      }
      note={
        more < 0.3
          ? tr('For small angles the period is 2π√(L/g): it depends on the length and on g, not on the mass.')
          : tr('At {a}° the real period is {x}% longer than the formula, which holds for small angles only.', { a: num(v.a), x: num(more, 1) })
      }
    />
  );
};
