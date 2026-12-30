import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Camera, Check as CheckIcon, ChevronDown, ClipboardPen, Download, Eye, EyeOff, Gauge, LineChart, Link2, MessageSquareText, PencilLine, Plus, RotateCcw, SlidersHorizontal, Table2, Target, Trash2, Undo2, Wand2, X } from 'lucide-react';
import { GOAL_EXERCISES, LABS_WITH_EXERCISES } from '@shared/lab/exerciseLabs';
import { SETUPS, type Setup } from '@shared/lab/setups';
import { nearGoal, readGoal, type Goal } from '@shared/lab/explore';
import { addRow, columns, fitLine, readTable, toCsv, writeTable, type Table } from '@shared/lab/measure';
import { LOOK_KEYS, RESULT, lookOf } from '@shared/lab/look';
import { splitLabState, writeLabLink } from '@shared/lab/widget';
import type { SyncedState } from '@shared/types';
import { getLang, t as tr } from '../../i18n';
import { SERIES_LENGTHS, challengeOnLab, dropLab, newDesk, seriesOnLab, stopSweep, touchLab, type LabDesk, type LabHandle, type LabOutcome } from './remote';
import { ArrangePanel } from './ArrangePanel';
import { Bench, C, LabButton, Plot, Stage, nameOf, num, type LabProps } from './kit';

/**
 * The tool bar every experiment gets: ready and saved set-ups, results hidden until the class has
 * guessed, slow motion, a sentence for the class, a table of measurements with its graph, a picture
 * and a link. What it sets travels with the experiment's own settings, so the class sees it too.
 */
const ExercisePanel = lazy(() => import('./ExercisePanel'));
const lang = getLang() === 'el' ? 'el' : 'en';
const comma = lang === 'el';
const RATES = [0.25, 0.5, 1, 2];

type Panel = 'setups' | 'ask' | 'arrange' | 'series' | null;
interface Saved { name: string; v: SyncedState }

const savedKey = (id: string) => `lumina.lab.setups.${id}`;
function readSaved(id: string): Saved[] {
  try {
    const list = JSON.parse(localStorage.getItem(savedKey(id)) || '[]') as unknown;
    return Array.isArray(list) ? (list as Saved[]).filter((s) => s && typeof s.name === 'string' && s.v && typeof s.v === 'object').slice(0, 20) : [];
  } catch {
    return [];
  }
}

function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** The picture of the experiment as a PNG, twice its drawn size. */
async function picture(svg: SVGSVGElement): Promise<HTMLCanvasElement | null> {
  const box = svg.viewBox.baseVal;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(box.width * 2));
  copy.setAttribute('height', String(box.height * 2));
  copy.style.fontFamily = 'Inter, "Segoe UI", Roboto, Arial, sans-serif';
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = box.width * 2;
  canvas.height = box.height * 2;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const tool = (on: boolean) =>
  `inline-flex h-8 min-w-7 flex-shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
    on ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 hover:bg-slate-100'
  }`;

/** The measurements, and a graph of any one against any other. */
const Measurements: React.FC<{ table: Table; onChange?: (t: Table) => void; title: string; axes: string; onAxes?: (axes: string) => void }> = ({ table, onChange, title, axes: kept, onAxes }) => {
  const cols = useMemo(() => columns(table, comma), [table]);
  // The teacher's choice of axes reaches the class; a student who only looks may still pick their own.
  const [mine, setMine] = useState<{ from: string; axes: [string, string] } | null>(null);
  const [kx = '', ky = ''] = kept.split('\n');
  const axes: [string, string] = mine && mine.from === kept ? mine.axes : [kx, ky];
  const setAxes = (next: [string, string]) => (onAxes ? onAxes(next.join('\n')) : setMine({ from: kept, axes: next }));
  const [line, setLine] = useState(false);
  // What stayed the same is said once, under the table.
  const shown = table.rows.length > 1 ? cols.filter((c) => !c.same) : cols;
  const fixed = table.rows.length > 1 ? cols.filter((c) => c.same && c.texts[0]) : [];
  const numeric = cols.filter((c) => c.numeric && !c.same);
  const x = numeric.find((c) => c.name === axes[0]) ?? numeric[0];
  const y = numeric.find((c) => c.name === axes[1]) ?? numeric.find((c) => c !== x && c.name !== 't') ?? numeric[1];
  const points = x && y ? x.values.map((v, i) => [v, y.values[i]] as [number | null, number | null]).filter((p): p is [number, number] => p[0] !== null && p[1] !== null) : [];
  const range = (vs: number[]): [number, number] => {
    const lo = Math.min(0, ...vs), hi = Math.max(0, ...vs);
    const pad = (hi - lo || 1) * 0.08;
    return [lo < 0 ? lo - pad : 0, hi > 0 ? hi + pad : 0];
  };
  const best = line ? fitLine(points) : null;
  const pick = (i: 0 | 1, now?: string) => (
    <label className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-700">
      {i ? 'y' : 'x'}
      <select value={now} onChange={(e) => setAxes(i ? [x!.name, e.target.value] : [e.target.value, y!.name])} className="h-8 min-w-0 max-w-[190px] rounded-lg border border-slate-200 bg-white px-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
        {numeric.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
      </select>
    </label>
  );
  return (
    <section className="space-y-3 border-t border-slate-200 p-3" data-lab-table>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold text-slate-900">{tr('Measurements')}</h3>
        <LabButton onClick={() => download(`${title}.csv`, new Blob([toCsv(table, comma)], { type: 'text/csv;charset=utf-8' }))}><Download className="h-3.5 w-3.5" />{tr('For a spreadsheet')}</LabButton>
        {onChange && <LabButton onClick={() => onChange({ cols: [], rows: [] })}><Trash2 className="h-3.5 w-3.5" />{tr('Clear the table')}</LabButton>}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 max-w-full flex-1 basis-[300px] overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="border-b border-slate-300 py-1.5 pr-2 text-left font-medium text-slate-500">{tr('No.')}</th>
                {shown.map((c) => <th key={c.name} className="border-b border-slate-300 px-2 py-1.5 text-right font-semibold text-slate-800">{c.name}{c.unit && <span className="font-normal text-slate-500"> ({c.unit})</span>}</th>)}
                {onChange && <th className="border-b border-slate-300" />}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((_, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1 pr-2 text-slate-500">{i + 1}</td>
                  {shown.map((c) => <td key={c.name} className="px-2 py-1 text-right font-mono tabular-nums text-slate-900">{c.values[i] !== null ? num(c.values[i]!, 4) : c.texts[i]}</td>)}
                  {onChange && (
                    <td className="w-8 text-right">
                      <button type="button" aria-label={tr('Delete measurement {n}', { n: i + 1 })} onClick={() => onChange({ ...table, rows: table.rows.filter((__, k) => k !== i) })} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"><X className="h-3.5 w-3.5" /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {fixed.length > 0 && <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{tr('The same in all:')} {fixed.map((c) => `${c.name} ${c.texts[0]}`).join(' · ')}</p>}
        </div>
        {x && y && points.length > 1 && (
          <div className="order-first min-w-0 flex-1 basis-[300px] space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {pick(1, y.name)}
              {pick(0, x.name)}
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700"><input type="checkbox" checked={line} onChange={(e) => setLine(e.target.checked)} className="h-4 w-4 accent-indigo-600" />{tr('Best straight line')}</label>
            </div>
            <Stage w={440} h={270} label={tr('Graph of the measurements')}>
              <Plot size={[440, 268]} x={range(points.map((p) => p[0]))} y={range(points.map((p) => p[1]))} xLabel={`${x.name}${x.unit ? ` (${x.unit})` : ''}`} yLabel={`${y.name}${y.unit ? ` (${y.unit})` : ''}`} lines={best ? [{ f: (q) => best.at0 + best.slope * q, color: C.amber, width: 2 }] : []} dots={points.map((p) => ({ x: p[0], y: p[1], color: C.indigo }))} />
            </Stage>
            {best && <p className="text-xs text-slate-700">{tr('Slope {m}, meets the y axis at {b}. Fit r² = {r}.', { m: num(best.slope, 4), b: num(best.at0, 4), r: num(best.r2, 3) })}</p>}
          </div>
        )}
      </div>
    </section>
  );
};

/** The target, and how far the experiment is from it at this moment. */
const GoalBar: React.FC<{ goal: Goal; read: () => string | undefined; onEnd?: () => void; onNew?: () => void }> = ({ goal, read, onEnd, onNew }) => {
  const [now, setNow] = useState<string | undefined>(undefined);
  const look = useRef(read);
  look.current = read;
  useEffect(() => {
    setNow(look.current());
    const timer = window.setInterval(() => setNow(look.current()), 200);
    return () => window.clearInterval(timer);
  }, []);
  const near = nearGoal(goal, now, comma);
  const met = near === 'met';
  const words = { met: tr('You reached it!'), close: tr('Very close'), more: tr('It has to grow'), less: tr('It has to get smaller'), unknown: '' }[near];
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-2 ${met ? 'border-emerald-200 bg-emerald-50' : 'border-sky-200 bg-sky-50'}`} data-lab-goal={near}>
      {met ? <CheckIcon aria-hidden className="h-4 w-4 flex-shrink-0 text-emerald-700" /> : <Target aria-hidden className="h-4 w-4 flex-shrink-0 text-sky-700" />}
      <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-slate-900">
        {tr('Target: {name} = {value}', { name: goal.name, value: goal.text })}
        {now && <span className="font-normal text-slate-700"> · {tr('now {value}', { value: now })}</span>}
      </p>
      <span role="status" className={`text-xs font-semibold ${met ? 'text-emerald-800' : 'text-sky-900'}`}>{words}</span>
      {onNew && <LabButton quiet onClick={onNew}>{tr('Another target')}</LabButton>}
      {onEnd && <button type="button" onClick={onEnd} aria-label={tr('Remove the target')} title={tr('Remove the target')} className="rounded-lg p-1.5 text-slate-500 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><X className="h-3.5 w-3.5" /></button>}
    </div>
  );
};

/** Which setting changes, from where to where, in how many steps. */
const SeriesForm: React.FC<{ settings: Array<{ name: string; min: number; max: number; unit?: string }>; busy: boolean; onRun: (s: { param: string; from: number; to: number; value: number }) => void }> = ({ settings, busy, onRun }) => {
  const [name, setName] = useState(settings[0]?.name ?? '');
  const s = settings.find((x) => x.name === name) ?? settings[0];
  const [ends, setEnds] = useState<[string, string]>(['', '']);
  const [n, setN] = useState(8);
  if (!s) return null;
  const read = (v: string, or: number) => (v.trim() && Number.isFinite(Number(v.replace(',', '.'))) ? Number(v.replace(',', '.')) : or);
  const field = 'h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500';
  const label = 'flex flex-col gap-1 text-[11px] font-medium text-slate-600';
  return (
    <form onSubmit={(e) => { e.preventDefault(); onRun({ param: s.name, from: read(ends[0], s.min), to: read(ends[1], s.max), value: n }); }} className="flex flex-wrap items-end gap-2 border-b border-slate-200 bg-slate-50 p-3" data-lab-series>
      <label className={`${label} min-w-0 flex-1 basis-40`}>{tr('What changes')}
        <select value={s.name} onChange={(e) => { setName(e.target.value); setEnds(['', '']); }} className={field}>{settings.map((x) => <option key={x.name}>{x.name}</option>)}</select>
      </label>
      {([0, 1] as const).map((i) => (
        <label key={i} className={label}>{i ? tr('to') : tr('from')}{s.unit ? ` (${s.unit})` : ''}
          <input inputMode="decimal" value={ends[i]} placeholder={num(i ? s.max : s.min)} onChange={(e) => setEnds(i ? [ends[0], e.target.value] : [e.target.value, ends[1]])} className={`${field} w-20`} />
        </label>
      ))}
      <label className={label}>{tr('Measurements')}
        <select value={n} onChange={(e) => setN(Number(e.target.value))} className={field}>{SERIES_LENGTHS.map((x) => <option key={x}>{x}</option>)}</select>
      </label>
      <LabButton primary type="submit" disabled={busy}><LineChart className="h-3.5 w-3.5" />{busy ? tr('Measuring…') : tr('Measure')}</LabButton>
    </form>
  );
};

type BenchProps = LabProps & { id: string; title: string; Screen: React.ComponentType<LabProps>; loading: React.ReactNode };

/** How far a student got with setting the experiment themselves, while it moves between the board and the full view. */
const ownWork = new Map<string, SyncedState>();

/**
 * A student who follows sees the teacher's settings. One exception: when the class is asked to set
 * the experiment itself, each student gets their own copy to work on, until the solution is shown.
 */
export const LabBench: React.FC<BenchProps> = (props) => {
  const [again, setAgain] = useState(0);
  const ex = props.following && props.state?._how !== true && typeof props.state?._ex === 'string' ? props.state._ex : '';
  const goal = Boolean(ex) && GOAL_EXERCISES.has(ex.split(':')[0]);
  // The teacher lets each student try it: the settings are their own, the arrangement stays the teacher's.
  const free = !goal && !ex && Boolean(props.following) && lookOf(props.state).free;
  if (!goal && !free) return <BenchBody key="class" {...props} />;
  const mine = `${props.place ?? props.id} ${goal ? ex : 'own'}`;
  return (
    <BenchBody
      key={`${mine} ${again}`}
      {...props}
      lead={free ? props.state : undefined}
      onTeachers={() => {
        ownWork.delete(mine);
        setAgain(again + 1);
      }}
      following={false}
      working
      state={ownWork.get(mine) ?? props.state}
      onState={(s) => {
        if (ownWork.size > 20) ownWork.clear();
        ownWork.set(mine, s);
      }}
    />
  );
};

interface Working {
  working?: boolean;
  /** What the teacher has now, when a student works on a copy of their own. */
  lead?: SyncedState;
  onTeachers?: () => void;
}
const BenchBody: React.FC<BenchProps & Working> = ({ id, title, Screen, loading, state, onState, following, klass, working, lead, onTeachers }) => {
  const incoming = splitLabState(state);
  const [epoch, setEpoch] = useState(0);
  const now = useRef(epoch);
  now.current = epoch;
  const start = useRef(incoming.own);
  const own = useRef(incoming.own);
  const [kept, setKept] = useState(incoming.bench);
  const keptRef = useRef(kept);
  keptRef.current = kept;
  const [panel, setPanel] = useState<Panel>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved[]>(() => readSaved(id));
  const [name, setName] = useState('');
  const [uses, setUses] = useState({ time: false, readings: false, sliders: false });
  const root = useRef<HTMLDivElement>(null);
  const out = useRef(onState);
  out.current = onState;

  // A student who follows: whatever the teacher has. Left alone, they go on from there.
  if (following) {
    start.current = incoming.own;
    own.current = incoming.own;
  }
  const was = useRef(following);
  const last = useRef(incoming.bench);
  if (following) last.current = incoming.bench;
  useEffect(() => {
    if (was.current && !following) {
      keptRef.current = last.current;
      setKept(last.current);
      out.current?.({ ...own.current, ...last.current });
    }
    was.current = following;
  }, [following]);
  const bench = useMemo(() => {
    if (following) return incoming.bench;
    if (!lead) return kept;
    const out: SyncedState = { ...kept };
    for (const k of LOOK_KEYS) {
      if (lead[k] === undefined) delete out[k];
      else out[k] = lead[k];
    }
    return out;
  }, [following, incoming.bench, kept, lead]);
  const look = lookOf(bench);
  // Out of the picture-only view the tool bar comes back as it was at first, without an open panel.
  useEffect(() => {
    if (look.bare) setPanel(null);
  }, [look.bare]);
  const lessText = look.less.join('\n');
  const less = useMemo(() => new Set(lessText.split('\n').filter(Boolean)), [lessText]);

  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), 3500);
    return () => window.clearTimeout(timer);
  }, [said]);

  const emit = () => out.current?.({ ...own.current, ...keptRef.current });
  const keep = (patch: SyncedState) => {
    const next = { ...keptRef.current, ...patch };
    for (const k of Object.keys(next)) if (next[k] === '' || next[k] === false || (k === '_rate' && next[k] === 1)) delete next[k];
    keptRef.current = next;
    setKept(next);
    emit();
  };
  const fromScreen = useCallback((next: SyncedState) => {
    // The screen being replaced sends its last settings as it leaves: those are not wanted any more.
    if (now.current !== epoch) return;
    own.current = splitLabState(next).own;
    out.current?.({ ...own.current, ...keptRef.current });
  }, [epoch]);
  /** Starts the experiment again with these settings. */
  const apply = (v: SyncedState, ask = '', more: SyncedState = {}) => {
    start.current = v;
    own.current = v;
    now.current = epoch + 1;
    setEpoch(epoch + 1);
    keep({ _ask: ask, _hide: Boolean(ask), _ex: '', _how: false, _goal: '', ...more });
    setPanel(null);
  };

  const hidden = bench._hide === true;
  const rate = RATES.includes(bench._rate as number) ? (bench._rate as number) : 1;
  const ask = typeof bench._ask === 'string' ? bench._ask.slice(0, 300) : '';
  const ex = typeof bench._ex === 'string' ? bench._ex : '';
  const table = useMemo(() => readTable(bench._rows), [bench._rows]);
  const goal = useMemo(() => readGoal(bench._goal), [bench._goal]);
  const [measuring, setMeasuring] = useState(false);
  const onUse = useCallback((what: 'time' | 'readings' | 'sliders') => setUses((u) => (u[what] ? u : { ...u, [what]: true })), []);
  const [desk] = useState<LabDesk>(newDesk);
  const bare = look.bare;
  const context = useMemo(() => ({ hidden, rate, onUse, desk, bare, less }), [hidden, rate, onUse, desk, bare, less]);
  /** The results the class may see. */
  const readings = () => [...desk.readings.values()].map((r) => r.current).filter((r) => !less.has(RESULT + nameOf(r)));

  /** The number of the new row; null when there is no room for it. */
  const record = (): number | null => {
    const row: Array<[string, string]> = [];
    for (const { current: c } of desk.controls.values()) if (c.kind === 'number') row.push([c.name, c.shown ?? String(c.value)]);
    const at = desk.play.current?.at;
    if (at) row.push(['t', at]);
    for (const r of readings()) row.push([r.name, r.text]);
    if (!row.length) return null;
    const next = addRow(table, row);
    if (!next) {
      setSaid(tr('The table is full. Save it or clear it first.'));
      return null;
    }
    keep({ _rows: writeTable(next) });
    setSaid(tr('Measurement {n} is in the table below.', { n: next.rows.length }));
    return next.rows.length;
  };
  /** The settings and results as they stand, for the board. */
  const summary = (): { title: string; lines: string[] } | null => {
    const settings = [...desk.controls.values()].map(({ current: c }) => (c.kind === 'number' ? `${c.name} = ${c.shown ?? num(c.value as number)}` : c.kind === 'switch' || !String(c.value).trim() ? '' : c.name ? `${c.name}: ${c.value}` : String(c.value))).filter(Boolean);
    const lines = [...(settings.length ? [settings.join(', ')] : []), ...(hidden ? [] : readings().map((r) => `${r.name}: ${r.text}`))];
    return lines.length ? { title: look.title || title, lines } : null;
  };
  const writeResults = () => {
    const s = summary();
    if (s) klass?.write?.(s.title, s.lines);
    setSaid(s ? tr('Written on the board.') : tr('There is nothing to write yet.'));
  };
  const drawn = async () => {
    const svg = root.current?.querySelector<SVGSVGElement>('[data-lab-frame] svg[role=img]');
    return svg ? picture(svg).catch(() => null) : null;
  };
  const takePicture = async () => {
    const canvas = await drawn(), png = canvas && (await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png')));
    if (!png) return setSaid(tr('The picture could not be made.'));
    download(`${title}.png`, png);
    setSaid(tr('The picture was saved to your downloads.'));
  };
  const copyLink = async () => {
    const s = writeLabLink({ ...own.current, ...keptRef.current });
    if (s === null) return setSaid(tr('These settings are too long for a link.'));
    const url = `${window.location.origin}/?view=lab&id=${encodeURIComponent(id)}${s === 'e30' ? '' : `&s=${s}`}`;
    try {
      await navigator.clipboard.writeText(url);
      setSaid(tr('Link copied. It opens the experiment exactly like this.'));
    } catch {
      window.prompt(tr('Copy link'), url);
    }
  };
  const store = (list: Saved[]) => {
    setSaved(list);
    try {
      localStorage.setItem(savedKey(id), JSON.stringify(list));
    } catch {
      setSaid(tr('This browser does not keep set-ups.'));
    }
  };
  const save = () => {
    const label = name.trim().slice(0, 60);
    if (!label) return;
    const v = { ...own.current };
    if ('playing' in v) v.playing = false;
    if ('t' in v) v.t = 0;
    store([...saved.filter((s) => s.name !== label), { name: label, v }].slice(-20));
    setName('');
    setSaid(tr('Saved on this device: {name}', { name: label }));
  };

  const ready: Setup[] = SETUPS[id] ?? [];

  /** Back to the start; a simulation Lumina built stays, with its own starting values. */
  const toStart = () => apply(typeof own.current.spec === 'string' ? { spec: own.current.spec, ai: own.current.ai === true } : {});

  /** How the experiment stood before the exercise: the teacher may want those numbers in it. */
  const before = useRef<SyncedState | null>(null);

  /** An exercise of this experiment, with numbers of its own. */
  const startExercise = async () => {
    const m = await import('@shared/lab/exercises');
    const key = m.nextKey(id, Math.floor(Math.random() * 99999), '', own.current);
    const e = key && m.exercise(key, id, lang, own.current);
    before.current = { ...own.current };
    if (e) apply({ ...e.v }, '', { _hide: true, _ex: e.key });
    else setSaid(tr('Describe a simulation first: its exercises come from its own formulas.'));
  };

  // What Lumina can do here when the teacher asks by voice.
  const live = useRef<Omit<LabHandle, 'title' | 'root' | 'desk'>>(null!);
  live.current = {
    summary,
    look: () => look,
    bench: () => ({ ask, hidden, rate, rates: RATES, measures: uses.readings, timed: uses.time, rows: table.rows.length }),
    // `own` hears of a change a moment later: a copy made at once had the setting before it.
    snapshot: () => ({ ...own.current, ...splitLabState(desk.settings?.()).own, ...keptRef.current }),
    restore: (all) => {
      const back = splitLabState(all);
      start.current = back.own;
      own.current = back.own;
      keptRef.current = back.bench;
      setKept(back.bench);
      now.current = epoch + 1;
      setEpoch(epoch + 1);
      emit();
    },
    keep,
    startingSettings: () => toStart(),
    setups: () => [...ready.map((s) => ({ name: s[lang], use: () => apply({ ...s.v }, s.ask?.[lang]) })), ...saved.map((s) => ({ name: s.name, use: () => apply({ ...s.v }) }))],
    record,
    picture: async () => { const c = await drawn(); return c && { dataUrl: c.toDataURL('image/png'), width: c.width / 2, height: c.height / 2 }; },
  };
  const handle = useRef<LabHandle | null>(null);
  useEffect(() => {
    if (following) return;
    const h: LabHandle = {
      get title() { return live.current.look().title || title; },
      summary: () => live.current.summary(),
      look: () => live.current.look(),
      desk,
      root: () => root.current,
      bench: () => live.current.bench(),
      snapshot: () => live.current.snapshot(),
      restore: (s) => live.current.restore(s),
      keep: (p) => live.current.keep(p),
      startingSettings: () => live.current.startingSettings(),
      setups: () => live.current.setups(),
      record: () => live.current.record(),
      picture: () => live.current.picture(),
    };
    handle.current = h;
    touchLab(h);
    return () => {
      handle.current = null;
      dropLab(h);
    };
  }, [following, title, desk]);
  const byHand = () => {
    if (!handle.current) return;
    stopSweep();
    touchLab(handle.current);
  };
  /** The tool bar's own series and targets go the same way as Lumina's. */
  const run = async (job: (h: LabHandle) => Promise<LabOutcome>) => {
    if (!handle.current || measuring) return;
    setMeasuring(true);
    const out = await job(handle.current).finally(() => setMeasuring(false));
    setSaid([('done' in out ? out.done : out.info), out.detail].filter(Boolean).join('. '));
  };
  const toggle = (p: Exclude<Panel, null>) => setPanel(panel === p ? null : p);
  const item = 'flex w-full items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
  return (
    <div ref={root} data-lab-bench onPointerDownCapture={byHand}>
      {lead && (
        <div className="flex flex-wrap items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-3 py-1.5" data-lab-own>
          <p className="min-w-0 flex-1 text-xs font-medium text-emerald-950">{tr('This is your own copy: change what you like.')}</p>
          <LabButton quiet onClick={onTeachers}><Undo2 className="h-3.5 w-3.5" />{tr('Your teacher’s settings')}</LabButton>
        </div>
      )}
      {!following && !(bare && klass) && (
        <div role="toolbar" aria-label={tr('Experiment tools')} className="lab-tools flex flex-wrap items-center border-b border-slate-200 px-1 py-1">
          {!working && <button type="button" aria-expanded={panel === 'setups'} onClick={() => toggle('setups')} className={tool(panel === 'setups')}><SlidersHorizontal className="h-3.5 w-3.5" />{tr('Set-ups')}</button>}
          {uses.readings && <button type="button" onClick={() => record()} disabled={hidden} title={hidden ? tr('Show the results first') : tr('Writes the settings and results in a table')} className={`${tool(false)} disabled:opacity-40`}><Table2 className="h-3.5 w-3.5" />{tr('Record')}</button>}
          {uses.readings && uses.sliders && <button type="button" aria-expanded={panel === 'series'} onClick={() => toggle('series')} disabled={hidden} title={hidden ? tr('Show the results first') : tr('The experiment measures by itself while one setting changes')} className={`${tool(panel === 'series')} disabled:opacity-40`}><LineChart className="h-3.5 w-3.5" />{tr('Series')}</button>}
          {uses.readings && !lead && <button type="button" aria-pressed={hidden} aria-label={hidden ? tr('Show results') : tr('Hide results')} title={hidden ? tr('Show results') : tr('Hide results')} onClick={() => keep({ _hide: !hidden })} className={tool(hidden)}>{hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}<span className="lab-spare">{hidden ? tr('Show') : tr('Hide')}</span></button>}
          {!working && <button type="button" aria-expanded={panel === 'ask'} onClick={() => toggle('ask')} className={tool(panel === 'ask')}><MessageSquareText className="h-3.5 w-3.5" />{tr('Question')}</button>}
          {!working && (LABS_WITH_EXERCISES.has(id) || id === 'studio') && <button type="button" aria-pressed={Boolean(ex)} onClick={() => (ex ? toStart() : void startExercise())} title={tr('An exercise with new numbers; the experiment works out the answer')} className={tool(Boolean(ex))}><PencilLine className="h-3.5 w-3.5" />{tr('Exercise')}</button>}
          {uses.readings && uses.sliders && !working && <button type="button" aria-pressed={Boolean(goal)} disabled={measuring} onClick={() => (goal ? keep({ _goal: '' }) : void run((h) => challengeOnLab(h, { kind: 'run_experiment', act: 'challenge' })))} title={tr('A result to reach by changing the settings')} className={`${tool(Boolean(goal))} disabled:opacity-40`}><Target className="h-3.5 w-3.5" />{tr('Target')}</button>}
          {uses.time && (
            <label className={tool(rate !== 1)}>
              <Gauge className="h-3.5 w-3.5" />
              <span className="sr-only">{tr('Speed of the experiment')}</span>
              <select value={rate} onChange={(e) => keep({ _rate: Number(e.target.value) })} style={{ width: `${num(rate).length + 1.6}ch` }} className="cursor-pointer appearance-none bg-transparent font-semibold focus:outline-none">
                {RATES.map((r) => <option key={r} value={r}>×{num(r)}</option>)}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none -ml-1 h-3 w-3" />
            </label>
          )}
          {!working && <button type="button" aria-expanded={panel === 'arrange'} onClick={() => toggle('arrange')} title={tr('Customise')} className={tool(panel === 'arrange')}><Wand2 className="h-3.5 w-3.5" /><span className="lab-spare">{tr('Customise')}</span></button>}
          {/* Together: on a narrow card they go to the next row as one group. */}
          <span className="ml-auto flex">
          {!working && klass?.write && <button type="button" onClick={writeResults} aria-label={tr('Write settings and results on the board')} title={tr('Write settings and results on the board')} className={tool(false)}><ClipboardPen className="h-3.5 w-3.5" /></button>}
          {!working && <button type="button" onClick={() => toStart()} aria-label={tr('Starting settings')} title={tr('Starting settings')} className={tool(false)}><RotateCcw className="h-3.5 w-3.5" /></button>}
          <button type="button" onClick={() => void takePicture()} aria-label={tr('Save the picture')} title={tr('Save the picture')} className={tool(false)}><Camera className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => void copyLink()} aria-label={tr('Copy a link with these settings')} title={tr('Copy a link with these settings')} className={tool(false)}><Link2 className="h-3.5 w-3.5" /></button>
          </span>
        </div>
      )}
      <p role="status" className={said ? 'border-b border-emerald-100 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900' : 'sr-only'}>{said}</p>
      {!following && panel === 'setups' && (
        <div className="space-y-3 border-b border-slate-200 bg-slate-50 p-3" data-lab-setups>
          {ready.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {ready.map((s, i) => (
                <button key={i} type="button" onClick={() => apply({ ...s.v }, s.ask?.[lang])} className={item}>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900">{s[lang]}</span>
                    {s.ask && <span className="mt-0.5 block text-[11px] leading-snug text-slate-600">{s.ask[lang]}</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
          {saved.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {saved.map((s) => (
                <div key={s.name} className="flex items-center gap-1">
                  <button type="button" onClick={() => apply({ ...s.v })} className={item}><Bookmark className="h-3.5 w-3.5 flex-shrink-0 text-indigo-600" /><span className="min-w-0 truncate text-xs font-semibold text-slate-900">{s.name}</span></button>
                  <button type="button" aria-label={tr('Delete the set-up {name}', { name: s.name })} onClick={() => store(saved.filter((q) => q !== s))} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-wrap items-center gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={tr('Name for the settings you have now')} aria-label={tr('Name for the settings you have now')} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <LabButton type="submit" disabled={!name.trim()}><Plus className="h-3.5 w-3.5" />{tr('Save set-up')}</LabButton>
          </form>
        </div>
      )}
      {!following && !(bare && klass) && panel === 'arrange' && (
        <ArrangePanel
          look={look}
          title={title}
          settings={[...desk.controls.values()].map((c) => nameOf(c.current)).filter(Boolean)}
          results={[...desk.readings.values()].map((r) => nameOf(r.current)).filter(Boolean)}
          klass={Boolean(klass)}
          onChange={keep}
          onDone={() => setPanel(null)}
        />
      )}
      {!following && panel === 'series' && !hidden && (
        <SeriesForm
          settings={[...desk.controls.values()].map((c) => c.current).filter((c) => c.kind === 'number' && c.name).map((c) => ({ name: c.name, min: c.min!, max: c.max!, unit: c.unit }))}
          busy={measuring}
          onRun={(s) => void run((h) => seriesOnLab(h, { kind: 'run_experiment', act: 'measure_series', ...s })).then(() => setPanel(null))}
        />
      )}
      {!following && panel === 'ask' && (
        <form onSubmit={(e) => { e.preventDefault(); setPanel(null); }} className="flex items-start gap-2 border-b border-slate-200 bg-slate-50 p-3">
          <textarea autoFocus rows={2} maxLength={300} value={ask} onChange={(e) => keep({ _ask: e.target.value })} placeholder={tr('What should the class guess or find? It shows above the experiment.')} aria-label={tr('Question for the class')} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <LabButton primary type="submit"><CheckIcon className="h-3.5 w-3.5" />{tr('Done')}</LabButton>
        </form>
      )}
      {ex && (
        <Suspense fallback={null}>
          <ExercisePanel
            lab={id}
            exKey={ex}
            live={() => (following ? incoming.own : { ...own.current, ...splitLabState(desk.settings?.()).own })}
            leads={!following && !working}
            shown={bench._how === true}
            onShown={(on) => keep({ _how: on })}
            onStart={(key, v) => apply({ ...v }, '', { _hide: true, _ex: key })}
            onShow={(v) => apply({ ...v }, '', { _ex: ex, _how: !working })}
            onClose={() => toStart()}
            onAgain={!following ? (v) => apply({ ...v }, '', { _hide: true, _ex: ex }) : undefined}
            klass={klass}
            before={() => before.current}
          />
        </Suspense>
      )}
      {(ask.trim() || (hidden && !ex)) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-3 py-2" data-lab-ask>
          <p className="min-w-0 flex-1 whitespace-pre-line text-sm font-medium leading-snug text-amber-950">{ask.trim() || tr('The results are hidden. What do you expect?')}</p>
          {hidden && !following && !lead && <LabButton onClick={() => keep({ _hide: false })}><Eye className="h-3.5 w-3.5" />{tr('Show results')}</LabButton>}
        </div>
      )}
      {goal && !ex && (
        <GoalBar
          key={bench._goal as string}
          goal={goal}
          read={() => (hidden ? undefined : readings().find((r) => r.name.replace(/\s+/g, ' ').trim() === goal.name)?.text)}
          onEnd={following || lead ? undefined : () => keep({ _goal: '' })}
          onNew={following || lead ? undefined : () => void run((h) => challengeOnLab(h, { kind: 'run_experiment', act: 'challenge' }))}
        />
      )}
      <Bench.Provider value={context}>
        <Suspense fallback={loading}>
          <Screen key={epoch} state={following ? incoming.own : start.current} onState={fromScreen} following={following} klass={klass} />
        </Suspense>
      </Bench.Provider>
      {table.rows.length > 0 && !bare && <Measurements table={table} title={look.title || title} axes={typeof bench._axes === 'string' ? bench._axes : ''} onAxes={following ? undefined : (v) => keep({ _axes: v })} onChange={following ? undefined : (next) => keep({ _rows: writeTable(next) })} />}
    </div>
  );
};
