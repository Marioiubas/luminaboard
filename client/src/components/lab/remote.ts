import { fitNumber, changedNumber, foldName, pickName, type LabSetting, type LabVoice } from '@shared/lab/voice';
import { splitLabState } from '@shared/lab/widget';
import type { LabLook } from '@shared/lab/look';
import { RESULT } from '@shared/lab/look';
import type { SyncedState, VoiceAction } from '@shared/types';
import { MOST_STEPS, pickGoal, readGoal, seriesValues, writeGoal, type Goal, type Try } from '@shared/lab/explore';
import { columns, readQuantity, readTable } from '@shared/lab/measure';
import { getLang, t as tr } from '../../i18n';
import { formatNumber as num } from './numbers';

/**
 * Lumina's hands on an open experiment. Every slider, choice, switch and text field of an
 * experiment registers itself (see kit.tsx) and the tool bar offers the rest (bench.tsx), so what
 * Lumina changes goes through the same path as a teacher's finger, and reaches the class the same way.
 */

export interface LabControl extends LabSetting {
  set: (value: never) => void;
  /** A number as it is written on the screen, with its unit. */
  shown?: string;
  /** A text the experiment cannot use. */
  bad?: boolean;
}

/** What the controls inside an experiment sign up to. */
export interface LabDesk {
  controls: Map<string, { current: LabControl }>;
  play: { current: { playing: boolean; toggle: () => void; reset: () => void; at?: string } | null };
  /** Results as they are shown, in the order they appear. */
  readings: Map<string, { current: { name: string; text: string } }>;
  /** Buttons of the experiment itself ("Next generation"). */
  buttons: Map<string, { current: { name: string; off: boolean; press: () => void } }>;
  /** The settings at this moment: `onState` tells them a little later (see useLab). */
  settings?: () => SyncedState;
  /** The same, with the ones nobody has changed. */
  all?: () => SyncedState;
}
export const newDesk = (): LabDesk => ({ controls: new Map(), play: { current: null }, readings: new Map(), buttons: new Map() });

export interface LabHandle {
  readonly title: string;
  /** How the teacher arranged it, and its settings and results as lines for the board. */
  look: () => LabLook;
  summary: () => { title: string; lines: string[] } | null;
  root: () => HTMLElement | null;
  desk: LabDesk;
  bench: () => { ask: string; hidden: boolean; rate: number; rates: number[]; measures: boolean; timed: boolean; rows: number };
  /** The settings now, to come back to. */
  snapshot: () => SyncedState;
  restore: (state: SyncedState) => void;
  keep: (patch: SyncedState) => void;
  startingSettings: () => void;
  setups: () => Array<{ name: string; use: () => void }>;
  /** The number of the new row, or null when the table is full. */
  record: () => number | null;
  /** Its drawing as it is now, in its own size. Null: it has none, or the browser cannot make it. */
  picture: () => Promise<{ dataUrl: string; width: number; height: number } | null>;
}

const handles = new Map<LabHandle, number>();
let clock = 0;
/** The experiment last touched is the one Lumina means. */
export const touchLab = (h: LabHandle) => void handles.set(h, ++clock);
export const dropLab = (h: LabHandle) => {
  if (sweeping?.lab === h) stopSweep();
  handles.delete(h);
};

export const labWidgetId = (h: LabHandle): string | undefined => h.root()?.closest<HTMLElement>('[data-widget-id]')?.dataset.widgetId;

export function labOnSlide(): LabHandle | null {
  return [...handles].filter(([h]) => h.root()?.isConnected).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const pause = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
/** The experiment of this card, if it is loaded. */
export const labOf = (widgetId: string): LabHandle | undefined => [...handles.keys()].find((x) => labWidgetId(x) === widgetId);
/** Copies of an experiment, all from the beginning at the same moment. False when they have nothing to start. */
export async function startTogether(widgetIds: string[]): Promise<boolean> {
  const labs = widgetIds.map(labOf).filter((h): h is LabHandle => Boolean(h?.desk.play.current));
  if (!labs.length) return false;
  stopSweep();
  for (const h of labs) h.desk.play.current?.reset();
  await pause(120);
  for (const h of labs) if (!h.desk.play.current?.playing) h.desk.play.current?.toggle();
  return true;
}
/** The experiment of this card, once it has loaded. */
export async function labReady(widgetId: string, ms = 6000): Promise<LabHandle | null> {
  const until = Date.now() + ms;
  for (;;) {
    const h = [...handles.keys()].find((x) => labWidgetId(x) === widgetId);
    if (h?.desk.controls.size || (h && Date.now() > until - ms + 1200)) return h;
    if (Date.now() > until) return null;
    await pause(60);
  }
}

const controlsOf = (h: LabHandle) => [...h.desk.controls.values()].map((c) => c.current);

function buttonsOf(h: LabHandle): Array<{ name: string; press: () => void }> {
  const out: Array<{ name: string; press: () => void }> = [];
  for (const { current: b } of h.desk.buttons.values()) if (b.name && !b.off && !out.some((o) => o.name === b.name)) out.push({ name: b.name.slice(0, 60), press: b.press });
  return out;
}

export function describeOpenLab(h: LabHandle | null = labOnSlide()): LabVoice | undefined {
  if (!h) return undefined;
  const { hidden, measures } = h.bench();
  const play = h.desk.play.current;
  const playing = sweeping?.lab === h ? true : play ? play.playing : null;
  // While it runs they change all the time; hidden, they are nobody's to tell.
  const results = !hidden && !playing ? [...h.desk.readings.values()].filter((r) => !h.look().less.includes(RESULT + r.current.name.replace(/\s+/g, ' ').trim())).map((r): [string, string] => [r.current.name, r.current.text]) : [];
  return {
    title: h.title,
    settings: controlsOf(h).slice(0, 24).map(({ set: _set, bad: _bad, shown: _shown, ...s }) => s),
    buttons: buttonsOf(h).slice(0, 16).map((b) => b.name),
    setups: h.setups().slice(0, 12).map((s) => s.name),
    results: results.slice(0, 16),
    measures,
    hidden,
    playing,
    now: Object.fromEntries(Object.entries({ ...h.desk.all?.(), ...h.snapshot() }).filter(([k, v]) => !k.startsWith('_') && (typeof v !== 'string' || v.length <= 120))) as LabVoice['now'],
  };
}

export type LabOutcome = { done: string; detail?: string; undo?: () => void } | { info: string; detail?: string; /** It already was what was asked. */ now?: string };

const show = (c: LabSetting): string => {
  if (c.kind === 'number') return `${num(c.value as number, 3)}${c.unit ? (c.unit === '°' ? '°' : ` ${c.unit}`) : ''}`;
  if (c.kind === 'switch') return c.value ? tr('on') : tr('off');
  return String(c.value);
};
const say = (c: LabSetting): string => (c.name ? `${c.name}: ${show(c)}` : show(c));

/** Back to how it was, also when the experiment was closed in full view and opened again since. */
function undoTo(h: LabHandle): () => void {
  const state = h.snapshot();
  const widget = labWidgetId(h);
  return () => {
    stopSweep();
    const now = handles.has(h) ? h : [...handles.keys()].find((x) => labWidgetId(x) === widget);
    now?.restore(state);
  };
}

/** The same for what the tool bar keeps (table, hidden results, question, speed): the experiment itself goes on undisturbed. */
function undoBench(h: LabHandle): () => void {
  const { bench } = splitLabState(h.snapshot());
  const widget = labWidgetId(h);
  return () => (handles.has(h) ? h : [...handles.keys()].find((x) => labWidgetId(x) === widget))?.keep({ _ask: '', _hide: false, _rows: '', _rate: 1, _ex: '', _how: false, _goal: '', _axes: '', _name: '', _less: '', _bare: false, _free: false, ...bench });
}

/** The control a step is about: by its name, or by one of its choices. */
function findControl(h: LabHandle, a: VoiceAction): { c: LabControl } | LabOutcome {
  const every = controlsOf(h);
  // «στο μέγιστο» is for a number, «ναι» for a switch: a choice or a text with the same name is not meant.
  const all = every.filter((c) => (a.option?.trim() ? true : a.change || a.kind === 'animate_parameter' ? c.kind === 'number' : a.enabled !== undefined ? c.kind === 'switch' : true));
  const names = all.map((c) => c.name);
  const said = a.param?.trim() ?? '';
  if (said) {
    const exact = all.filter((c) => foldName(c.name) === foldName(said));
    if (exact.length === 1) return { c: exact[0] };
    const hit = pickName(said, names);
    if (hit && 'at' in hit) return { c: all[hit.at] };
    if (hit) return { info: tr('Which one: {names}?', { names: hit.many.map((i) => names[i]).join(', ') }) };
  }
  // A row of choices without a name, or «Σελήνη» given as the name.
  const choices = all.filter((c) => c.kind === 'choice').flatMap((c) => (c.options ?? []).map((o) => ({ c, o })));
  const want = a.option?.trim() || said;
  const hit = want ? pickName(want, choices.map((x) => x.o)) : null;
  if (hit && 'at' in hit) return { c: choices[hit.at].c };
  const listed = every.map((c) => c.name).filter(Boolean).slice(0, 8).join(', ');
  return said || want
    ? { info: tr('This experiment has no setting called “{name}”', { name: said || want }), detail: listed ? tr('It has: {names}', { names: listed }) : undefined }
    : { info: tr('Which setting of the experiment?'), detail: listed || undefined };
}
export const labHasSetting = (h: LabHandle, a: VoiceAction): boolean => 'c' in findControl(h, a);

/** set_parameter on the experiment. */
export async function setOnLab(h: LabHandle, a: VoiceAction): Promise<LabOutcome> {
  const found = findControl(h, a);
  if (!('c' in found)) return found;
  const { c } = found;
  const ref = [...h.desk.controls.values()].find((r) => r.current === c)!;
  const undo = undoTo(h);
  const before = c.value;
  stopSweep();
  touchLab(h);
  let note: string | undefined;
  let wanted: number | boolean | string = before;
  const set = (value: number | boolean | string) => {
    wanted = value;
    c.set(value as never);
  };
  if (c.kind === 'number') {
    const s = { value: c.value as number, min: c.min!, max: c.max!, step: c.step, unit: c.unit };
    const typed = a.value ?? (a.option?.trim() ? Number(a.option.replace(',', '.').replace('−', '-')) : undefined);
    const next = typeof typed === 'number' && Number.isFinite(typed) ? fitNumber(typed, s) : a.change ? changedNumber(s, a.change) : null;
    if (next === null) return { info: tr('What value should it take?'), detail: tr('{name} goes from {a} to {b}', { name: c.name, a: num(s.min, 3), b: num(s.max, 3) }) };
    if (typeof typed === 'number' && (typed > s.max || typed < s.min)) note = tr('It goes from {a} to {b}.', { a: num(s.min, 3), b: num(s.max, 3) });
    set(next);
  } else if (c.kind === 'switch') {
    const word = foldName(a.option ?? '');
    set(a.enabled ?? (word ? !/^(?:off|no|false|οχι|κλειστο|κλειστη)$/.test(word) : a.value !== undefined ? a.value !== 0 : !c.value));
  } else if (c.kind === 'choice') {
    const want = a.option?.trim() || (a.value !== undefined ? String(a.value) : a.param ?? '');
    const options = c.options ?? [];
    const exact = options.findIndex((o) => foldName(o) === foldName(want));
    const hit = exact >= 0 ? { at: exact } : pickName(want, options);
    if (!hit || !('at' in hit)) return { info: tr('Which one: {names}?', { names: options.join(', ') }) };
    set(options[hit.at]);
  } else {
    if (a.option === undefined && a.value === undefined) return { info: tr('What should I write there?') };
    set(a.option ?? String(a.value));
  }
  await pause(70);
  // On a busy computer the screen follows later: told only once it shows the change.
  for (let i = 0; i < 24 && wanted !== before && ref.current.value === before; i++) await pause(50);
  const now = ref.current;
  if (now.bad) return { done: tr('{what}. The experiment cannot use this text', { what: say(now) }), undo };
  // Changing one setting may have taken this control away with it (another kind of experiment).
  if (now.value === before) return { info: note ? `${tr('It is already {what}', { what: say(now) })}. ${note}` : tr('It is already {what}', { what: say(now) }), ...(note ? {} : { now: say(now) }) };
  return { done: note ? `${say(now)}. ${note}` : say(now), undo };
}

/* ---------- Sweeps ---------- */

let sweeping: { lab: LabHandle; timer: number } | null = null;
export function stopSweep() {
  if (sweeping) window.clearInterval(sweeping.timer);
  sweeping = null;
}

/** animate_parameter on the experiment: the class watches the slider travel. */
export function sweepOnLab(h: LabHandle, a: VoiceAction): LabOutcome {
  const found = findControl(h, a);
  if (!('c' in found)) return found;
  if (found.c.kind !== 'number') return { info: tr('Only a number can change little by little') };
  const ref = [...h.desk.controls.values()].find((r) => r.current === found.c)!;
  const { name, min, max, step, unit } = found.c as { name: string; min: number; max: number; step?: number; unit?: string };
  const lim = { min, max, step, unit };
  const from = fitNumber(a.from ?? min, lim);
  const to = fitNumber(a.to ?? max, lim);
  if (from === to) return { info: tr('What value should it take?') };
  const ms = Math.min(20, Math.max(1, a.seconds || 6)) * 1000;
  const undo = undoTo(h);
  stopSweep();
  touchLab(h);
  const began = Date.now();
  const at = () => {
    const k = Math.min(1, (Date.now() - began) / ms);
    ref.current.set(fitNumber(from + (to - from) * k, lim) as never);
    if (k === 1) stopSweep();
  };
  sweeping = { lab: h, timer: window.setInterval(at, 80) };
  at();
  return { done: tr('Animating {name} from {from} to {to}', { name, from: num(from, 3), to: num(to, 3) }), undo };
}

/* ---------- Series of measurements, and targets ---------- */

const comma = () => getLang() === 'el';
const resultsOf = (h: LabHandle) => {
  const { less } = h.look();
  return [...h.desk.readings.values()].map((r) => ({ name: r.current.name.replace(/\s+/g, ' ').trim(), text: r.current.text })).filter((r) => !less.includes(RESULT + r.name));
};
/** Sets a slider and waits until the screen shows it. */
async function setAndWait(ref: { current: LabControl }, value: number) {
  ref.current.set(value as never);
  for (let i = 0; i < 20 && Math.abs((ref.current.value as number) - value) > 1e-9; i++) await pause(25);
  await pause(90);
}
/** Brings a part of the experiment into its own card's view (its top, when none is given), never moving the page. */
function showPart(h: LabHandle, part?: Element | null) {
  const root = h.root();
  for (let el = root?.parentElement; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 4 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    const top = part ? el.scrollTop + part.getBoundingClientRect().top - el.getBoundingClientRect().top - 8 : 0;
    return el.scrollTo({ top, behavior: 'smooth' });
  }
}
let busy: LabHandle | null = null;

/** No setting was named: the first one that a result depends on. */
async function tellingSlider(h: LabHandle, refs: Array<{ current: LabControl }>, result?: string): Promise<{ current: LabControl }> {
  const texts = () => resultsOf(h).filter((r) => (!result || r.name === result) && readQuantity(r.text, comma())).map((r) => `${r.name} ${r.text}`);
  for (const r of refs) {
    const { value: was, min, max } = r.current as { value: number; min: number; max: number }, before = texts();
    await setAndWait(r, fitNumber(was + (was > (min + max) / 2 ? -1 : 1) * (max - min) * 0.3, r.current as { min: number; max: number }));
    const now = texts(), own = r.current.shown ?? '';
    await setAndWait(r, was);
    if (now.some((x) => !before.includes(x) && !x.endsWith(` ${own}`))) return r;
  }
  return refs[0];
}

/** What was measured, as rows for the board: what changed from one row to the next, at most `most` columns, those of the graph first. Null: nothing recorded. */
export function measuredTable(h: LabHandle, most = 6): string | null {
  const { _rows, _axes } = h.snapshot(), table = readTable(_rows), graph = typeof _axes === 'string' ? _axes.split('\n') : [];
  const all = columns(table, comma()), told = all.filter((c) => !c.same && c.texts.some(Boolean)), cols = [...(told.length ? told : all)].sort((a, b) => Number(graph.includes(b.name)) - Number(graph.includes(a.name))).slice(0, most);
  if (!table.rows.length || !cols.length) return null;
  const words = (s: string) => `\\text{${s.replace(/[\\{}$%#&_^~]/g, ' ').replace(/\s+/g, ' ').trim()}}`;
  const head = cols.map((c) => words(c.unit ? `${c.name} (${c.unit})` : c.name)).join(' & ');
  // The unit stands in the heading, once.
  const cell = (c: (typeof cols)[number], i: number) => words(c.unit && c.values[i] !== null ? c.texts[i].slice(0, c.texts[i].length - c.unit.length) : c.texts[i]);
  return `\\begin{array}{${cols.map(() => 'c').join('|')}} ${head} \\\\ \\hline ${table.rows.slice(0, 12).map((_, i) => cols.map((c) => cell(c, i)).join(' & ')).join(' \\\\ ')} \\end{array}`;
}

/** The table and the graph of what was recorded; with nothing recorded, the experiment measures first. */
async function measurementsOf(h: LabHandle): Promise<LabOutcome> {
  const { rows, hidden, measures } = h.bench();
  if (!measures) return { info: tr('This experiment has no measurements') };
  if (rows < 2 || hidden) return seriesOnLab(h, { kind: 'run_experiment' });
  if (!h.snapshot()._axes) {
    const cols = columns(readTable(h.snapshot()._rows), comma()).filter((c) => c.numeric && !c.same), results = resultsOf(h).map((r) => r.name);
    const y = cols.find((c) => results.includes(c.name)), x = cols.find((c) => c !== y && !results.includes(c.name));
    if (x && y) h.keep({ _axes: `${x.name}\n${y.name}` });
    await pause(80);
  }
  showPart(h, h.root()?.querySelector('[data-lab-table]'));
  return { done: tr('Your measurements are under the experiment'), detail: tr('Say “measure …” for new ones, or “write the measurements on the board”.') };
}

/** The experiment measures by itself: one setting takes several values, each a row of the table, with the graph beside it. */
export async function seriesOnLab(h: LabHandle, a: VoiceAction): Promise<LabOutcome> {
  if (busy) return { info: tr('It is already running') };
  if (!h.bench().measures) return { info: tr('This experiment has no measurements') };
  if (h.bench().hidden) return { info: tr('Show the results first') };
  const refs = [...h.desk.controls.values()].filter((r) => r.current.kind === 'number' && r.current.name);
  if (!refs.length) return { info: tr('Only a number can change little by little') };
  const asked = a.option?.trim() ? pickName(a.option, resultsOf(h).map((r) => r.name)) : null;
  const found = a.param?.trim() ? findControl(h, { ...a, kind: 'animate_parameter', option: undefined }) : { c: (await tellingSlider(h, refs, asked && 'at' in asked ? resultsOf(h)[asked.at].name : undefined)).current };
  if (!('c' in found)) return found;
  const ref = refs.find((r) => r.current === found.c);
  if (!ref) return { info: tr('Only a number can change little by little') };
  const { name, min, max, step, unit } = ref.current as { name: string; min: number; max: number; step?: number; unit?: string };
  const values = seriesValues({ min, max, step, unit }, a.from, a.to, a.value);
  if (values.length < 2) return { info: tr('What value should it take?') };
  const results = resultsOf(h), hit = a.option?.trim() ? pickName(a.option, results.map((r) => r.name)) : null;
  const was = ref.current.value as number, undoIt = undoTo(h), root = h.root(), widget = labWidgetId(h);
  stopSweep();
  touchLab(h);
  const play = h.desk.play.current;
  busy = h;
  try {
    if (play?.playing) { play.toggle(); await pause(120); }
    h.keep({ _rows: '', _axes: '', _goal: '' });
    await pause(60);
    for (const v of values) {
      // The card was closed, or the teacher took over.
      if (!h.root()?.isConnected || labWidgetId(h) !== widget) return { info: tr('The experiment was closed') };
      await setAndWait(ref, v);
      if (h.record() === null) break;
      await pause(40);
    }
    await setAndWait(ref, was);
  } finally {
    busy = null;
  }
  const cols = columns(readTable(h.snapshot()._rows), comma());
  const x = cols.find((c) => c.name.replace(/\s+/g, ' ').trim() === name.replace(/\s+/g, ' ').trim());
  const wanted = hit && 'at' in hit ? results[hit.at].name : '';
  const y = cols.find((c) => c.name === wanted && c.numeric && !c.same) ?? cols.find((c) => c.numeric && !c.same && c !== x && c.name !== 't' && results.some((r) => r.name === c.name));
  if (x && y) h.keep({ _axes: `${x.name}\n${y.name}` });
  await pause(80);
  showPart(h, root?.querySelector('[data-lab-table]'));
  if (!y) return { done: tr('Measured {n} values of: {name}', { n: values.length, name }), detail: play ? tr('No result changes with it at this moment. Start the experiment and pause it later, or change another setting.') : tr('No result changes with it.'), undo: undoIt };
  return { done: tr('Measured {n} values of: {name}', { n: values.length, name }), detail: tr('The table and the graph of “{y}” are under the experiment.', { y: y.name }), undo: undoIt };
}

/** A target for the class. With no numbers given, the settings are shuffled and one of the results on the way becomes the target. */
export async function challengeOnLab(h: LabHandle, a: VoiceAction): Promise<LabOutcome> {
  if (busy) return { info: tr('It is already running') };
  if (!h.bench().measures) return { info: tr('This experiment has no measurements') };
  const undoIt = undoTo(h);
  const refs = [...h.desk.controls.values()].filter((r) => r.current.kind === 'number' && r.current.name && !h.look().less.includes(r.current.name.replace(/\s+/g, ' ').trim()));
  const results = resultsOf(h), hit = a.option?.trim() ? pickName(a.option, results.map((r) => r.name)) : null;
  if (hit && 'many' in hit) return { info: tr('Which one: {names}?', { names: hit.many.map((i) => results[i].name).join(', ') }) };
  if (a.value !== undefined) {
    const r = hit ? results[hit.at] : results.filter((x) => readQuantity(x.text, comma())).length === 1 ? results.find((x) => readQuantity(x.text, comma()))! : null;
    if (!r) return { info: tr('Which result is the target: {names}?', { names: results.filter((x) => readQuantity(x.text, comma())).map((x) => x.name).slice(0, 6).join(', ') }) };
    const unit = readQuantity(r.text, comma())?.unit ?? '';
    const goal = { name: r.name, text: `${num(a.value, 4)}${unit ? ` ${unit}` : ''}` };
    touchLab(h);
    showPart(h);
    h.keep({ _goal: writeGoal(goal), _hide: false });
    return { done: tr('Target: {name} = {value}', { name: goal.name, value: goal.text }), detail: tr('Change the settings until you reach it.'), undo: undoIt };
  }
  if (!refs.length) return { info: tr('This experiment has no sliders to reach a target with') };
  stopSweep();
  touchLab(h);
  busy = h;
  try {
    const play = h.desk.play.current;
    if (play?.playing) { play.toggle(); await pause(120); }
    const before = readGoal(h.snapshot()._goal)?.name;
    h.keep({ _goal: '', _hide: false });
    const used = [...refs].sort(() => Math.random() - 0.5).slice(0, 3);
    const tries: Try[] = [];
    let goal: Goal | null = null;
    // The last place is where the class starts from; when it is no good, it becomes one more on the way.
    for (let i = 0; i < 12 && !goal; i++) {
      for (const r of used) {
        if (!h.root()?.isConnected) return { info: tr('The experiment was closed') };
        const { min, max, step = 1 } = r.current as { min: number; max: number; step?: number };
        // Away from the ends, where many experiments show nothing special.
        const steps = Math.max(1, Math.round((max - min) / step)), at = Math.round(steps * (0.15 + 0.7 * Math.random()));
        r.current.set(Number((min + at * step).toFixed(6)) as never);
      }
      await pause(150);
      tries.push({ results: resultsOf(h), settings: refs.map((r) => r.current.shown ?? '') });
      if (i >= 4) goal = pickGoal(tries.slice(-5), comma(), hit ? results[hit.at].name : undefined, before);
    }
    if (!goal) {
      undoIt();
      return { info: tr('No target came out of this experiment as it stands'), detail: tr('Change a setting and ask again.') };
    }
    h.keep({ _goal: writeGoal(goal) });
    showPart(h);
    return { done: tr('Target: {name} = {value}', { name: goal.name, value: goal.text }), detail: tr('Change the settings until you reach it.'), undo: undoIt };
  } finally {
    busy = null;
  }
}
export const SERIES_LENGTHS = [5, 8, MOST_STEPS];

/* ---------- Everything else ---------- */

/** run_experiment, except what changes the card itself (full view, closing). */
export async function actOnLab(h: LabHandle, a: VoiceAction): Promise<LabOutcome> {
  const undo = undoTo(h);
  const undoTools = undoBench(h);
  const bench = h.bench();
  const play = h.desk.play.current;
  touchLab(h);
  const pickFrom = (list: Array<{ name: string }>, none: string): number | LabOutcome => {
    const names = list.map((x) => x.name);
    const said = a.option?.trim() ?? '';
    const exact = names.findIndex((n) => foldName(n) === foldName(said));
    if (exact >= 0) return exact;
    const hit = said ? pickName(said, names) : null;
    if (hit && 'at' in hit) return hit.at;
    if (!names.length) return { info: none };
    return { info: tr('Which one: {names}?', { names: (hit ? hit.many.map((i) => names[i]) : names).slice(0, 8).join(', ') }) };
  };
  switch (a.act) {
    case 'start':
      if (!play) return { info: tr('This experiment has nothing to start') };
      if (play.playing) return { info: tr('It is already running') };
      showPart(h);
      play.toggle();
      return { done: tr('The experiment is running'), undo };
    case 'pause':
      if (sweeping?.lab === h) stopSweep();
      else if (!play?.playing) return { info: tr('It is not running') };
      else play.toggle();
      return { done: tr('The experiment is paused') };
    case 'restart':
      if (!play) return { info: tr('This experiment has nothing to start') };
      stopSweep();
      showPart(h);
      play.reset();
      await pause(70);
      for (let i = 0; i < 24 && h.desk.play.current?.playing; i++) await pause(50);
      h.desk.play.current?.toggle();
      return { done: tr('Running from the beginning'), undo };
    case 'record': {
      if (!bench.measures) return { info: tr('This experiment has no measurements') };
      if (bench.hidden) return { info: tr('Show the results first') };
      const n = h.record();
      return n === null ? { info: tr('The table is full. Save it or clear it first.') } : { done: tr('Measurement {n} is in the table below.', { n }), undo: undoTools };
    }
    case 'clear_measurements':
      if (!bench.rows) return { info: tr('The table is empty') };
      h.keep({ _rows: '' });
      return { done: tr('Cleared the measurements'), undo: undoTools };
    case 'hide_results':
    case 'show_results': {
      const hide = a.act === 'hide_results';
      if (!bench.measures) return { info: tr('This experiment has no measurements') };
      if (bench.hidden === hide) return { info: hide ? tr('The results are already hidden') : tr('The results are already showing') };
      h.keep({ _hide: hide });
      return { done: hide ? tr('The results are hidden') : tr('The results are showing'), undo: undoTools };
    }
    case 'starting_settings':
      stopSweep();
      h.startingSettings();
      await pause(70);
      return { done: tr('Back to the starting settings'), undo };
    case 'setup': {
      const list = h.setups();
      const i = pickFrom(list, tr('This experiment has no ready set-ups'));
      if (typeof i !== 'number') return i;
      stopSweep();
      list[i].use();
      await pause(70);
      return { done: tr('Set-up: {name}', { name: list[i].name }), undo };
    }
    case 'question': {
      const ask = a.option?.trim() ?? '';
      if (!ask) return { info: tr('What should I ask the class?') };
      h.keep({ _ask: ask.slice(0, 300) });
      return { done: tr('Asked above the experiment: {text}', { text: ask.slice(0, 300) }), undo: undoTools };
    }
    case 'speed': {
      if (!bench.timed) return { info: tr('This experiment has nothing to start') };
      const i = bench.rates.indexOf(bench.rate);
      const want = a.value ?? (a.change === 'more' || a.change === 'double' ? bench.rates[Math.min(i + 1, bench.rates.length - 1)] : 0.5);
      const rate = bench.rates.reduce((x, y) => (Math.abs(y - want) < Math.abs(x - want) ? y : x));
      h.keep({ _rate: rate });
      return { done: tr('Speed of the experiment: ×{n}', { n: num(rate) }), undo: undoTools };
    }
    case 'show_measurements':
      return measurementsOf(h);
    case 'measure_series':
      return seriesOnLab(h, a);
    case 'challenge':
      return challengeOnLab(h, a);
    case 'end_challenge':
      if (!h.snapshot()._goal) return { info: tr('There is no target now') };
      h.keep({ _goal: '' });
      return { done: tr('The target is gone'), undo: undoTools };
    case 'only_picture':
    case 'show_controls': {
      const bare = a.act === 'only_picture';
      if (h.look().bare === bare) return { info: bare ? tr('Only the picture shows already') : tr('The controls are already showing') };
      h.keep({ _bare: bare });
      return { done: bare ? tr('Only the picture shows') : tr('The controls are back'), undo: undoTools };
    }
    case 'students_own_copy':
    case 'students_follow': {
      const free = a.act === 'students_own_copy';
      if (h.look().free === free) return { info: free ? tr('Each student already has their own copy') : tr('The students already follow you') };
      h.keep({ _free: free });
      return { done: free ? tr('Each student now works on their own copy') : tr('The students follow your settings again'), undo: undoTools };
    }
    case 'press': {
      const list = buttonsOf(h);
      const i = pickFrom(list, tr('This experiment has no buttons'));
      if (typeof i !== 'number') return i;
      list[i].press();
      return { done: tr('Pressed “{name}”', { name: list[i].name }), undo };
    }
    default:
      return { info: tr('What should I do with the experiment?') };
  }
}

