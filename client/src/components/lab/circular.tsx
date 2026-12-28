import React, { useMemo } from 'react';
import { circular } from '@shared/lab/models';
import { t as tr } from '../../i18n';
import { Arrow, C, Check, Choice, Drag, Grip, LabButton, LabFrame, PlayBar, Plot, Read, Slider, Stage, V, ft, num, snap, useClock, useLab, type LabProps } from './kit';

/** A body on a string going round at a steady speed. Cut the string and it leaves along the tangent. */

const W = 640, H = 370, CX = 160, CY = 186;
const FARTHEST = 10, REACH = 128, GROWS = 0.25;

export const CircularLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { r: 4, v: 8, m: 1, curve: 'v', velocity: true, force: true, playing: false, t: 0, cut: -1 });
  const p = useMemo(() => circular(v.r, v.v, v.m), [v.r, v.v, v.m]);
  const free = v.cut >= 0;
  // Not to scale: a small circle is still seen beside a large one.
  const R = REACH * (v.r / FARTHEST) ** GROWS;
  const px = R / v.r;
  // Whatever the numbers, one turn is slow enough to follow and quick enough to wait for.
  const speed = p.period < 2 ? p.period / 2 : p.period > 7 ? p.period / 7 : 1;
  // Cut free, it stops while it can still be seen, just inside the picture.
  const left = p.at(Math.max(0, v.cut));
  const [ox, oy, dx, dy] = [CX + left.x * px, CY - left.y * px, left.vx / v.v, -left.vy / v.v];
  const way = Math.min(...[dx > 0 ? (300 - ox) / dx : (22 - ox) / dx, dy > 0 ? (H - 22 - oy) / dy : (22 - oy) / dy].filter((d) => Number.isFinite(d) && d >= 0));
  const clock = useClock(v, set, { max: free ? v.cut + way / px / v.v : undefined, speed });
  const now = p.at(clock.t, free ? v.cut : undefined);
  const x = CX + now.x * px, y = CY - now.y * px;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0, cut: -1 });
  const still = !v.playing && clock.t === 0 && !free && !locked;
  const len = 26 + 3 * v.v;
  const [tx, ty] = [now.vx / v.v, -now.vy / v.v];
  const pull = Math.min(R - 14, 26 + 22 * Math.log10(1 + p.force));
  // Marks an eighth of a turn apart in time: the arcs between them are equal, and that is what "uniform" means.
  const on = Math.min(clock.t, free ? v.cut : Infinity);
  const marks = Array.from({ length: Math.min(8, Math.floor((on / p.period) * 8 + 1e-6) + 1) }, (_, i) => p.at((i * p.period) / 8));
  const swept = Math.min(on / p.period, 0.9999) * 2 * Math.PI;
  const wedge = on >= p.period ? null : `M${CX} ${CY}L${CX + 26} ${CY}A26 26 0 ${swept > Math.PI ? 1 : 0} 0 ${CX + 26 * Math.cos(swept)} ${CY - 26 * Math.sin(swept)}Z`;
  const curve = v.curve as 'v' | 'r' | 'x';
  const span = 2.5 * p.period, from = Math.max(0, clock.t - span);
  const tip: [number, number] = [CX + R, CY - len];
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('A body going round a circle and a graph')}>
          <circle cx={CX} cy={CY} r={R} fill="none" stroke="#c7d2fe" strokeWidth={2.5} strokeDasharray="3 6" />
          {marks.map((q, i) => <circle key={i} cx={CX + q.x * px} cy={CY - q.y * px} r={4.5} fill="#fff" stroke={C.indigo} strokeOpacity={0.6} strokeWidth={1.5} />)}
          {wedge && !free && <path d={wedge} fill={C.amber} fillOpacity={0.22} stroke={C.amber} strokeWidth={1.2} />}
          {!free && <line x1={CX} y1={CY} x2={x} y2={y} stroke={C.ink} strokeWidth={2} />}
          <circle cx={CX} cy={CY} r={4} fill={C.ink} />
          {free && <path d={`M${ox} ${oy}L${x} ${y}`} stroke={C.rose} strokeWidth={2} strokeDasharray="5 5" />}
          <text x={CX} y={CY + 22} {...ft(12)} fontWeight={600} fill={C.ink} textAnchor="middle" stroke="#fff" strokeWidth={4} paintOrder="stroke">r = {num(v.r)} m</text>
          {v.force && !free && <Arrow x={x} y={y} dx={((CX - x) / R) * pull} dy={((CY - y) / R) * pull} color={C.green} label="F" shift={[tx * 13, ty * 13]} />}
          {v.velocity && <Arrow x={x} y={y} dx={tx * len} dy={ty * len} color={C.rose} label={still ? undefined : V} />}
          <Drag x={x} y={y} step={6} off={!still} label={tr('The body: move it to set the radius')} onMove={(mx, my) => change({ r: snap(FARTHEST * (Math.hypot(mx - CX, my - CY) / REACH) ** (1 / GROWS), 0.5, FARTHEST, 0.5) })}>
            <circle cx={x} cy={y} r={12} fill={C.indigo} stroke="#fff" strokeWidth={2} />
          </Drag>
          {still && v.velocity && (
            <>
              <Drag x={tip[0]} y={tip[1]} step={1.5} label={tr('The arrow: move its tip to set the speed')} onMove={(_x, my) => change({ v: snap((CY - my - 26) / 3, 0.5, 20, 0.5) })}>
                <Grip x={tip[0]} y={tip[1]} color={C.rose} />
              </Drag>
              <text x={tip[0] + 17} y={tip[1]} {...ft(12)} fontWeight={700} fill={C.rose} dominantBaseline="central">{V}</text>
            </>
          )}
          <Plot
            at={[318, 0]}
            size={[W - 318, H]}
            x={curve === 'v' ? [0, 20] : curve === 'r' ? [0, FARTHEST] : [from, from + span]}
            y={curve === 'v' ? [0, circular(v.r, 20, v.m).force * 1.08] : curve === 'r' ? [0, circular(Math.min(v.r, 2), v.v, v.m).force * 1.1] : [-v.r * 1.2, v.r * 1.2]}
            xLabel={curve === 'v' ? `${V} (m/s)` : curve === 'r' ? 'r (m)' : 't (s)'}
            yLabel={curve === 'x' ? 'x (m)' : 'F (N)'}
            lines={
              curve === 'v' ? [{ f: (q) => circular(v.r, q, v.m).force, color: C.green }]
                : curve === 'r' ? [{ f: (q) => circular(Math.max(q, 0.01), v.v, v.m).force, color: C.green }]
                  : [{ f: (q) => p.at(q, free ? v.cut : undefined).x, color: '#c7d2fe', width: 2 }, { f: (q) => p.at(q, free ? v.cut : undefined).x, to: clock.t, color: C.indigo }]
            }
            dots={[
              curve === 'v' ? { x: v.v, y: p.force, color: C.green, drop: true, drag: locked ? undefined : { label: tr('The speed: move it along the graph'), step: 0.5, to: (q) => change({ v: snap(q, 0.5, 20, 0.5) }) } }
                : curve === 'r' ? { x: v.r, y: p.force, color: C.green, drop: true, drag: locked ? undefined : { label: tr('The radius: move it along the graph'), step: 0.5, to: (q) => change({ r: snap(q, 0.5, FARTHEST, 0.5) }) } }
                  : { x: clock.t, y: now.x, color: C.indigo },
            ]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={() => set({ playing: false, t: 0, cut: -1 })} t={clock.t} />
          <Slider label={tr('Radius')} value={v.r} min={0.5} max={10} step={0.5} unit="m" onChange={(r) => change({ r })} />
          <Slider label={tr('Speed')} value={v.v} min={0.5} max={20} step={0.5} unit="m/s" onChange={(x2) => change({ v: x2 })} />
          <Slider label={tr('Mass')} value={v.m} min={0.5} max={10} step={0.5} unit="kg" onChange={(m) => change({ m })} />
          <LabButton className="w-full" disabled={free} onClick={() => set({ cut: clock.t, t: clock.t, playing: true })}>{tr('Cut the string')}</LabButton>
          <Choice label={tr('Graph of')} value={curve} options={[{ id: 'v', label: `F – ${V}` }, { id: 'r', label: 'F – r' }, { id: 'x', label: 'x – t' }]} onChange={(c) => set({ curve: c })} />
          <Check label={tr('Show the velocity')} value={v.velocity} onChange={(velocity) => set({ velocity })} />
          <Check label={tr('Show the centripetal force')} value={v.force} onChange={(force) => set({ force })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Period')} tone="indigo">{num(p.period)} s</Read>
          <Read k={tr('Frequency')}>{num(p.frequency, 3)} Hz</Read>
          <Read k={tr('Angular velocity')}>{num(p.omega)} rad/s</Read>
          <Read k={tr('Centripetal acceleration')}>{num(p.a)} m/s²</Read>
          <Read k={tr('Centripetal force')} tone="green">{num(p.force)} N</Read>
        </>
      }
      note={
        free
          ? tr('With no force towards the centre the body keeps the velocity it had: it goes straight, along the tangent.')
          : curve === 'v'
            ? tr('The speed stays the same but its direction changes all the time. Twice the speed needs four times the force.')
            : curve === 'r'
              ? tr('At the same speed, twice the radius needs half the force.')
              : tr('Seen from the side, the body goes back and forth, once in every period.')
      }
    />
  );
};
