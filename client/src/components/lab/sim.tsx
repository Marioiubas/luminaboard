import React, { useContext, useMemo } from 'react';
import { buildSim, type SimModel, type SimRun } from '@shared/sim/model';
import { say, type SceneView, type SimSpec, type SimTone, type SimView, type SweepView, type TimeView } from '@shared/sim/spec';
import { getLang, t as tr } from '../../i18n';
import { Arrow, C, LabFrame, PlayBar, Plot, Read, Slider, Stage, TextScale, ft, num, useClock, useLab, type ClockValues, type LabProps, type PlotLine } from './kit';

/**
 * The screen of any simulation written as data (shared/sim): sliders, what moves, graphs and results
 * all come from its description. The economics experiments and whatever Lumina builds use it.
 */
const lang = getLang() === 'el' ? 'el' : 'en';
const W = 560;
const CYCLE: SimTone[] = ['indigo', 'rose', 'green', 'amber', 'violet'];
const color = (tone: SimTone | undefined, i = 0) => C[tone ?? CYCLE[i % CYCLE.length]];
const axis = (name: SimSpec['title'], unit?: string) => (unit ? `${say(name, lang)} (${unit})` : say(name, lang));

/** Decimals that show about four significant digits. */
const places = (n: number) => (n === 0 || !Number.isFinite(n) ? 0 : Math.min(6, Math.max(0, 3 - Math.floor(Math.log10(Math.abs(n))))));
const niceStep = (span: number) => {
  const raw = span / 100;
  const ten = 10 ** Math.floor(Math.log10(raw));
  return Number(([1, 2, 5, 10].find((k) => k * ten >= raw * 0.999)! * ten).toPrecision(3));
};

interface Now { model: SimModel; run: SimRun; v: Float64Array; size: [number, number]; y: number }

const TimeGraph: React.FC<Now & { view: TimeView }> = ({ model, run, v, view, size, y: top }) => {
  const f = model.timeUnit.factor;
  const { lines, range } = useMemo(() => {
    const lines: PlotLine[] = view.curves.map((c, i) => ({
      pts: run.at.map((at, k) => [run.t[k] / f, model.number(c.expr, at, view.y.unit)] as [number, number]),
      color: color(c.tone, i), dash: c.dash, label: say(c.name, lang) || undefined,
    }));
    const all = lines.flatMap((l) => l.pts!.map((p) => p[1])).filter(Number.isFinite);
    let lo = Math.min(...all), hi = Math.max(...all);
    // Zero belongs on the axis unless everything happens far from it.
    if (lo > 0 && lo < (hi - lo) * 2) lo = 0;
    if (hi < 0 && -hi < (hi - lo) * 2) hi = 0;
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
    return { lines, range: [lo === 0 ? 0 : lo - pad, hi === 0 ? 0 : hi + pad] as [number, number] };
  }, [model, run, view, f]);
  const now = v[0] / f;
  return (
    <Plot
      at={[0, top]} size={size} x={[0, model.spec.time!.max]} y={range} xLabel={`t (${model.spec.time!.unit ?? 's'})`} yLabel={axis(view.y.name, view.y.unit)}
      lines={lines}
      dots={view.curves.map((c, i) => ({ x: now, y: model.number(c.expr, v, view.y.unit), color: color(c.tone, i) }))}
    />
  );
};

const SweepGraph: React.FC<Now & { view: SweepView }> = ({ model, v, view, size, y: top }) => {
  const { over, y } = view;
  const xs: [number, number] = [model.edge(over.from, over.unit, v), model.edge(over.to, over.unit, v)];
  const ys: [number, number] = [model.edge(y.from, y.unit, v), model.edge(y.to, y.unit, v)];
  const flip = Boolean(view.upright);
  const put = (a: number, b: number): [number, number] => (flip ? [b, a] : [a, b]);
  const grid = (from: number, to: number, n = 240) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  const lines: PlotLine[] = view.curves.map((c, i) => {
    const f = model.curve(view, c.expr, v);
    const look = { color: color(c.tone, i), dash: c.dash, label: say(c.name, lang) || undefined };
    return flip ? { ...look, pts: grid(...xs).map((q) => put(q, f(q))) } : { ...look, f };
  });
  const fills = (view.areas ?? []).map((a, i) => {
    const from = model.number(a.from, v, over.unit), to = model.number(a.to, v, over.unit);
    if (!(to > from)) return { pts: [], color: color(a.tone, i + 2) };
    const hi = model.curve(view, a.top, v), lo = model.curve(view, a.bottom, v);
    const at = grid(from, to, 60);
    return { pts: [...at.map((q) => put(q, hi(q))), ...at.reverse().map((q) => put(q, lo(q)))].filter((p) => p.every(Number.isFinite)), color: color(a.tone, i + 2), label: say(a.name, lang) || undefined };
  });
  const [nx, ny] = [axis(over.name, over.unit), axis(y.name, y.unit)];
  return (
    <Plot
      at={[0, top]} size={size} x={flip ? ys : xs} y={flip ? xs : ys} xLabel={flip ? ny : nx} yLabel={flip ? nx : ny}
      lines={lines} fills={fills}
      dots={(view.points ?? []).map((p, i) => {
        const [a, b] = put(model.number(p.x, v, over.unit), model.number(p.y, v, y.unit));
        return { x: a, y: b, color: color(p.tone, i + 1), label: say(p.name, lang) || undefined, drop: p.drop };
      })}
    />
  );
};

const spring = (x1: number, y1: number, x2: number, y2: number): string => {
  const n = 11, len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  let d = `M${x1} ${y1}`;
  for (let i = 1; i < n; i++) {
    const at = (len * i) / n, off = i === 1 || i === n - 1 ? 0 : i % 2 ? 8 : -8;
    d += `L${(x1 + ux * at - uy * off).toFixed(1)} ${(y1 + uy * at + ux * off).toFixed(1)}`;
  }
  return `${d}L${x2} ${y2}`;
};

const Scene: React.FC<Now & { view: SceneView; first: SimRun }> = ({ model, run, v, view, size: [w, h], y: top, first }) => {
  const k = useContext(TextScale);
  const [x0, x1, y0, y1] = [...view.x, ...view.y].map((e) => model.edge(e, 'm', v));
  // The same scale both ways: a circle stays a circle.
  const s = Math.min((w - 24) / (x1 - x0), (h - 24) / (y1 - y0));
  const X = (m: number) => w / 2 + (m - (x0 + x1) / 2) * s;
  const Y = (m: number) => top + h / 2 - (m - (y0 + y1) / 2) * s;
  const at = (e: string, q = v) => model.number(e, q, 'm');
  // Arrows of one sort (forces, speeds) share a scale, set by the starting values, so that a slider makes them longer.
  const scale = useMemo(() => {
    const longest = new Map<string, number>();
    for (const it of view.items) {
      if (it.kind !== 'arrow') continue;
      const sort = model.sortOf(it.dx) || model.sortOf(it.dy);
      for (const q of first.at) longest.set(sort, Math.max(longest.get(sort) ?? 0, Math.hypot(model.number(it.dx, q), model.number(it.dy, q))));
    }
    return (it: { dx: string; dy: string }) => 90 / (longest.get(model.sortOf(it.dx) || model.sortOf(it.dy)) || 1);
  }, [model, view, first]);
  const name = (text: string, x: number, y: number, fill: string) => <text x={x} y={y} {...ft(12)} fontWeight={700} textAnchor="middle" fill={fill} stroke="#fff" strokeWidth={4} paintOrder="stroke">{text}</text>;
  return (
    <g data-scene>
      {view.items.map((it, i) => {
        const c = color(it.tone ?? (it.kind === 'line' || it.kind === 'spring' ? 'soft' : undefined), i);
        const label = 'name' in it ? say(it.name, lang) : '';
        switch (it.kind) {
          case 'dot': {
            const r = it.r ?? 10;
            const px = X(at(it.x)), py = Y(at(it.y));
            const past = it.trail ? run.at.filter((q) => q[0] <= v[0]) : [];
            return (
              <g key={i}>
                {past.length > 1 && <path d={`M${past.map((q) => `${X(at(it.x, q)).toFixed(1)} ${Y(at(it.y, q)).toFixed(1)}`).join('L')}`} fill="none" stroke={c} strokeOpacity={0.45} strokeWidth={2} />}
                <circle cx={px} cy={py} r={r} fill={c} stroke="#fff" strokeWidth={2} />
                {label && name(label, px, py - r - 7 * k, c)}
              </g>
            );
          }
          case 'box': {
            const bw = Math.abs(at(it.w)) * s, bh = Math.abs(at(it.h)) * s;
            const px = X(at(it.x)), py = Y(at(it.y));
            return (
              <g key={i}>
                <rect x={px - bw / 2} y={py - bh / 2} width={bw} height={bh} rx={Math.min(6, bw / 8, bh / 8)} fill={c} fillOpacity={0.16} stroke={c} strokeWidth={2} />
                {label && name(label, px, py + 4, c)}
              </g>
            );
          }
          case 'line': return <line key={i} x1={X(at(it.x1))} y1={Y(at(it.y1))} x2={X(at(it.x2))} y2={Y(at(it.y2))} stroke={c} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={it.dash ? '6 5' : undefined} />;
          case 'spring': return <path key={i} d={spring(X(at(it.x1)), Y(at(it.y1)), X(at(it.x2)), Y(at(it.y2)))} fill="none" stroke={c} strokeWidth={2} strokeLinejoin="round" />;
          case 'arrow': {
            let dx = model.number(it.dx, v) * scale(it), dy = model.number(it.dy, v) * scale(it);
            const len = Math.hypot(dx, dy);
            if (len > 200) [dx, dy] = [(dx / len) * 200, (dy / len) * 200];
            return len > 1 ? <Arrow key={i} x={X(at(it.x))} y={Y(at(it.y))} dx={dx} dy={-dy} color={c} label={label || undefined} /> : null;
          }
        }
      })}
    </g>
  );
};

/** The formulas, so that a teacher can see what is behind the picture. */
const Formulas: React.FC<{ model: SimModel }> = ({ model: { spec } }) => {
  const line = (left: string, right: string, key: string) => <li key={key}><span className="font-mono">{left} = {right}</span></li>;
  return (
    <details data-sim-formulas>
      <summary className="cursor-pointer font-medium text-slate-700">{tr('The formulas behind it')}</summary>
      <ul className="mt-1 space-y-0.5 break-words text-[11px]">
        {(spec.consts ?? []).map((c) => line(c.id, `${num(c.value, 6)}${c.unit ? ` ${c.unit}` : ''} (${say(c.name, lang)})`, c.id))}
        {(spec.state ?? []).flatMap((s) => [line(`d${s.id}/dt`, s.rate, s.id), line(`${s.id}(0)`, s.start, `${s.id}0`)])}
        {spec.outputs.filter((o) => !o.quiet).map((o) => <li key={o.id}>{say(o.name, lang)}: <span className="font-mono">{o.id} = {o.expr}</span></li>)}
      </ul>
    </details>
  );
};

export interface SimScreenProps {
  model: SimModel;
  values: Record<string, number>;
  onValue: (id: string, n: number) => void;
  clock: ClockValues;
  setClock: (p: { playing?: boolean; t?: number }) => void;
  locked?: boolean;
  /** Say what it is: the experiment's own name does not. */
  title?: boolean;
  /** Above the sliders. */
  children?: React.ReactNode;
}

export const SimScreen: React.FC<SimScreenProps> = ({ model, values, onValue, clock: v, setClock, locked, title, children }) => {
  const { spec } = model;
  const first = useMemo(() => model.run(), [model]);
  const key = spec.params.map((p) => values[p.id]).join();
  const run = useMemo(() => model.run(values), [model, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const max = spec.time?.max ?? 1;
  // A few seconds pass as they are; hours or milliseconds are played in about ten seconds.
  const real = model.moves && model.timeUnit.factor === 1 && max >= 2 && max <= 30;
  const clock = useClock(v, setClock, { max, speed: real ? 1 : max / 10, still: !model.moves });
  const now = model.valuesAt(run, clock.t * model.timeUnit.factor);
  const off = useMemo(() => (run.error > 1e-3 ? null : model.checks(run, lang)), [model, run]);
  const each = spec.views.length === 1 ? 390 : spec.views.length === 2 ? 215 : 165;
  const show = (view: SimView, i: number) => {
    const p = { model, run, v: now, size: [W, each - 2] as [number, number], y: i * each };
    return view.kind === 'time' ? <TimeGraph key={i} {...p} view={view} /> : view.kind === 'sweep' ? <SweepGraph key={i} {...p} view={view} /> : <Scene key={i} {...p} view={view} first={first} />;
  };
  return (
    <LabFrame
      locked={locked}
      stage={
        <>
          {title && <h3 className="text-sm font-semibold text-slate-900" data-sim-title>{say(spec.title, lang)}</h3>}
          <Stage w={W} h={each * spec.views.length} label={say(spec.title, lang)}>{spec.views.map(show)}</Stage>
        </>
      }
      controls={
        <>
          {children}
          {model.moves && <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} unit={spec.time!.unit ?? 's'} />}
          {spec.params.map((p) => <Slider key={p.id} label={say(p.name, lang)} value={values[p.id]} min={p.min} max={p.max} step={p.step ?? niceStep(p.max - p.min)} unit={p.unit} onChange={(n) => onValue(p.id, n)} />)}
        </>
      }
      readouts={model.results(now, lang).map((r) => <Read key={r.id} k={r.name}>{num(r.value, r.digits ?? places(r.value))}{r.unit && Number.isFinite(r.value) ? `\u00a0${r.unit}` : ''}</Read>)}
      note={
        <span className="block space-y-1.5">
          {spec.limits && <span className="block">{say(spec.limits, lang)}</span>}
          {off === null && <span className="block font-medium text-rose-700">{tr('With these settings it moves too fast to be worked out exactly. Bring a slider back.')}</span>}
          {off?.map((c) => <span key={c.name} className={`block ${c.ok ? '' : 'font-medium text-rose-700'}`} data-sim-check={c.ok}>{c.ok ? tr('Checked: {what}', { what: c.name }) : tr('Does not hold with these settings: {what}', { what: c.name })}</span>)}
          <Formulas model={model} />
        </span>
      }
    />
  );
};

/** An experiment of the laboratory from its description. */
export function simLab(spec: SimSpec): React.FC<LabProps> {
  const built = buildSim(spec);
  if (!built.ok) throw new Error(`${say(spec.title, 'en')}: ${built.problems.join('; ')}`);
  const { model } = built;
  const start = Object.fromEntries(spec.params.map((p) => [`p_${p.id}`, p.value])) as Record<string, number>;
  const SimLab: React.FC<LabProps> = (props) => {
    const { v, set, locked } = useLab<ClockValues>(props, { ...start, playing: false, t: 0 });
    const values = Object.fromEntries(spec.params.map((p) => [p.id, Number(v[`p_${p.id}`])]));
    return <SimScreen model={model} values={values} onValue={(id, n) => set({ [`p_${id}`]: n } as unknown as Partial<typeof v>)} clock={v as unknown as ClockValues} setClock={(p) => set(p as Partial<typeof v>)} locked={locked} />;
  };
  return SimLab;
}
