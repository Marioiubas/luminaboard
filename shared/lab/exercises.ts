import { compareQuantities, parseQuantity } from '../answerCheck';
import { readNumber, sameNumber, unitsAsked } from '../exam/answers';
import { parse, namesIn, type Node } from '../sim/expr';
import { buildSim, type SimModel } from '../sim/model';
import { say, type SimSpec } from '../sim/spec';
import type { SyncedState } from '../types';
import { BANK } from './exerciseBank';
import { seeded } from './models2';

/**
 * Exercises made from the laboratory's experiments. The numbers are new each time, and the answer
 * is never written down anywhere: it is what the experiment itself works out from those settings,
 * so an exercise and its simulation cannot disagree.
 *
 * Two kinds: find a result from the given settings, or set the experiment so that something happens.
 */
export type V = Record<string, number | string | boolean>;
export type Lang = 'el' | 'en';

/** Random numbers that look like a book's: whole steps between two ends. The same seed gives the same exercise. */
export class Dice {
  private next: () => number;
  constructor(seed: number) {
    this.next = seeded(seed);
    for (let i = 0; i < 5; i++) this.next();
  }
  int(a: number, b: number): number { return a + Math.floor(this.next() * (b - a + 1)); }
  step(a: number, b: number, by: number): number { return Number((a + by * this.int(0, Math.round((b - a) / by))).toFixed(6)); }
  pick<T>(xs: readonly T[]): T { return xs[Math.floor(this.next() * xs.length)]; }
}

/** How numbers and names are written in each language. */
export class Say {
  readonly el: boolean;
  /** Speed, sine, cosine and tangent as the class writes them. */
  readonly v: string; readonly sin: string; readonly cos: string; readonly tan: string;
  constructor(readonly lang: Lang) {
    this.el = lang === 'el';
    this.v = this.el ? '\\upsilon' : 'v';
    [this.sin, this.cos, this.tan] = this.el ? ['\\operatorname{ημ}', '\\operatorname{συν}', '\\operatorname{εφ}'] : ['\\sin', '\\cos', '\\tan'];
  }
  t(el: string, en: string): string { return this.el ? el : en; }
  private write(x: number, minus: string): [string, number] {
    if (x === 0) return ['0', 0];
    let e = Math.floor(Math.log10(Math.abs(x)) + 1e-9);
    const far = e >= 6 || e < -3;
    const y = far ? x / 10 ** e : x;
    // Four figures that count, and never a long tail; whole numbers stay whole.
    const digits = far ? 2 : Math.max(0, Math.min(5, 3 - e));
    let s = String(Number(y.toFixed(Number.isInteger(y) ? 0 : digits)) + 0);
    if (!far) e = 0;
    s = s.replace('-', minus);
    return [this.el ? s.replace('.', ',') : s, e];
  }
  /** In a sentence: 12,5 or 1,8·10⁶. */
  n(x: number): string {
    const [s, e] = this.write(x, '−');
    return e ? `${s}·10${[...String(e)].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join('')}` : s;
  }
  /** In a formula. */
  m(x: number): string {
    const [s, e] = this.write(x, '-');
    const t = s.replace(',', '{,}');
    return e ? `${t === '1' ? '' : t === '-1' ? '-' : `${t} \\cdot `}10^{${e}}` : t;
  }
  /** A negative number that is not first in its product. */
  p(x: number): string { return x < 0 ? `(${this.m(x)})` : this.m(x); }
}

export interface Slip { v: number; say: string }

interface Base {
  id: string;
  lab: string;
  /** Settings of the experiment. For a goal: settings that reach it. */
  make: (r: Dice, lang: Lang) => V;
  ask: (v: V, s: Say) => string;
  how: (v: V, s: Say, value: number) => string[];
  /** The moment the solution is shown at, for an experiment that runs in time. */
  end?: (v: V) => number;
  /** How far off still counts: a share of the value (0.02 when nothing is said), or `abs` as a plain number. */
  tol?: number;
  abs?: number;
}
export interface Find extends Base {
  value: (v: V) => number;
  /** What the experiment shows at the start instead, when the answer is itself one of its settings. */
  cover?: (v: V) => V;
  /** Decimals the answer is shown with, when four figures are not how it is written (pH). */
  places?: number;
  unit?: string;
  /** What comes out of the usual mistakes, and what to say about each. */
  slips?: (v: V, s: Say) => Slip[];
}
export interface Goal extends Base {
  /** The settings the student is to choose, and where they stand at the beginning. */
  free: (v: V) => V;
  /** The ones that must stay as the exercise gives them. */
  keep: string[];
  /** What is measured in the experiment. It has to come out as with the settings of `make`. */
  tests: (v: V) => number[];
}
export type Template = Find | Goal;
export const isGoal = (t: Template): t is Goal => 'tests' in t;

export interface Exercise {
  /** What brings back the same exercise: the template and its number. */
  key: string;
  kind: 'find' | 'goal';
  /** The experiment as the exercise starts it. */
  v: V;
  /** The experiment that shows the answer. */
  solved: V;
  text: string;
  unit: string;
  answer: string;
  how: string[];
}

const near = (got: number, want: number, t: { tol?: number; abs?: number }) =>
  Math.abs(got - want) <= Math.max(t.abs ?? 0, (t.tol ?? 0.02) * Math.abs(want), 1e-9);

/* ---------- Simulations somebody described (the studio) ---------- */

const UNIT = (u: string | undefined) => (u ? `${u === '°' ? '' : ' '}${u}` : '');

/** A formula as it is written on paper, with the quantities' own names. */
function tex(n: Node, name: (id: string) => string, s: Say, up = 0): string {
  const wrap = (x: string, level: number) => (level < up ? `\\left(${x}\\right)` : x);
  if (n.k === 'num') return s.m(n.v);
  if (n.k === 'name') return name(n.v);
  if (n.k === 'neg') return wrap(`-${tex(n.a, name, s, 2)}`, 1);
  if (n.k === 'call') return `\\operatorname{${n.f}}\\left(${n.args.map((a) => tex(a, name, s)).join(';\\ ')}\\right)`;
  if (n.op === '/') return wrap(`\\dfrac{${tex(n.a, name, s)}}{${tex(n.b, name, s)}}`, 3);
  if (n.op === '^') return `{${tex(n.a, name, s, 4)}}^{${tex(n.b, name, s)}}`;
  if (n.op === '*') return wrap(`${tex(n.a, name, s, 2)} \\cdot ${tex(n.b, name, s, 2)}`, 2);
  return wrap(`${tex(n.a, name, s, 1)} ${n.op} ${tex(n.b, name, s, n.op === '-' ? 2 : 1)}`, 1);
}

/** Results of a simulation that follow from its sliders with a formula alone, so that they can be worked out on paper. */
function byFormula(m: SimModel): string[] {
  const known = new Set<string>([...m.spec.params, ...(m.spec.consts ?? [])].map((p) => p.id));
  const out: string[] = [];
  for (const o of m.spec.outputs) {
    const used = [...namesIn(parse(o.expr))];
    if (!used.every((x) => known.has(x)) || !used.length) continue;
    known.add(o.id);
    if (!o.quiet) out.push(o.id);
  }
  return out;
}

function simTemplates(raw: SimSpec): Find[] {
  const built = buildSim(raw);
  if (!built.ok) return [];
  const { model } = built, { spec } = model;
  const values = (v: V) => {
    const run = model.run(Object.fromEntries(spec.params.map((p) => [p.id, Number(v[`p_${p.id}`])])));
    return run.at[0];
  };
  const outputs = new Map(spec.outputs.map((o) => [o.id, o]));
  return byFormula(model).map((id): Find => {
    const o = outputs.get(id)!;
    // The sliders and constants it needs, through the results before it.
    const need = new Set<string>(), steps: string[] = [];
    const walk = (x: string) => {
      const q = outputs.get(x);
      if (!q) return void need.add(x);
      if (steps.includes(x)) return;
      for (const y of namesIn(parse(q.expr))) walk(y);
      steps.push(x);
    };
    walk(id);
    const given = [...spec.params, ...(spec.consts ?? [])].filter((p) => need.has(p.id));
    const number = (v: Float64Array, x: string) => v[model.slot.get(x)!] / model.unit.get(x)!.factor;
    return {
      id: `sim-${id}`, lab: 'studio', unit: o.unit ?? '',
      make: (r) => Object.fromEntries(spec.params.map((p) => {
        const by = p.step ?? (p.max - p.min) / 20;
        return [`p_${p.id}`, need.has(p.id) ? r.step(p.min, p.max, by) : p.value];
      })),
      value: (v) => number(values(v), id),
      ask: (v, s) => {
        const list = given.map((p) => `${say(p.name, s.lang)}: ${s.n(`p_${p.id}` in v ? Number(v[`p_${p.id}`]) : p.value)}${UNIT(p.unit)}`).join(' · ');
        return `${say(spec.title, s.lang)}. ${s.t('Δίνονται', 'Given')}: ${list}. ${s.t('Πόσο είναι', 'What is')}: ${say(o.name, s.lang)}${s.t(';', '?')}`;
      },
      how: (v, s) => {
        const all = values(v);
        const label = (x: string) => {
          const q = outputs.get(x) ?? given.find((p) => p.id === x);
          return x.length < 4 || !q ? `\\mathit{${x.replace(/_/g, '')}}` : `\\text{${say(q.name, s.lang)}}`;
        };
        return steps.map((x) => {
          const q = outputs.get(x)!;
          return `$${label(x)} = ${tex(parse(q.expr), label, s)} = ${s.m(number(all, x))}\\ \\text{${q.unit ?? ''}}$`;
        });
      },
    };
  });
}

const specs = new Map<string, Find[]>();
function ofStudio(state: SyncedState | undefined): Find[] {
  const text = typeof state?.spec === 'string' ? state.spec : '';
  if (!text) return [];
  let made = specs.get(text);
  if (!made) {
    try {
      made = simTemplates(JSON.parse(text) as SimSpec);
    } catch {
      made = [];
    }
    if (specs.size > 20) specs.clear();
    specs.set(text, made);
  }
  return made;
}

/* ---------- One exercise ---------- */

export function templatesOf(lab: string, state?: SyncedState): Template[] {
  return lab === 'studio' ? ofStudio(state) : BANK.filter((t) => t.lab === lab);
}

const templateOf = (key: string, lab: string, state?: SyncedState): [Template, number] | null => {
  const m = /^([a-z0-9-]{1,40}|sim-[^:]{1,20}):(\d{1,6})$/iu.exec(key);
  const t = m && templatesOf(lab, state).find((x) => x.id === m[1]);
  return t ? [t, Number(m[2])] : null;
};

/** The settings of an exercise; numbers that make no sense together are thrown again. */
function settings(t: Template, seed: number, lang: Lang): V {
  const r = new Dice(seed);
  let v: V = {};
  for (let i = 0; i < 40; i++) {
    v = t.make(r, lang);
    const all = isGoal(t) ? t.tests(v) : [t.value(v)];
    if (all.every(Number.isFinite) && (isGoal(t) || Math.abs(all[0]) > 1e-12)) return v;
  }
  return v;
}

/** The exercise a key stands for. Null when the key is not of this experiment. */
export function exercise(key: string, lab: string, lang: Lang, state?: SyncedState): Exercise | null {
  const found = templateOf(key, lab, state);
  if (!found) return null;
  const [t, seed] = found;
  const s = new Say(lang), v = settings(t, seed, lang);
  const extra: V = typeof state?.spec === 'string' && lab === 'studio' ? { spec: state.spec, ai: state.ai === true } : {};
  const given = { ...extra, ...v }, solved = t.end ? { ...given, t: t.end(v) } : given;
  if (isGoal(t)) return { key, kind: 'goal', v: { ...given, ...t.free(v) }, solved, text: t.ask(v, s), unit: '', answer: '', how: t.how(v, s, t.tests(v)[0]) };
  const value = t.value(v), round = t.places === undefined ? value : Number(value.toFixed(t.places));
  return { key, kind: 'find', v: { ...given, ...t.cover?.(v) }, solved, text: t.ask(v, s), unit: t.unit ?? '', answer: `${t.tol === 0 && Number.isInteger(value) ? String(value).replace('-', '−') : s.n(round)}${UNIT(t.unit)}`, how: t.how(v, s, value) };
}

/** Another exercise of the experiment: a different kind than `after` when there is one. `spin` is any random number. */
export function nextKey(lab: string, spin: number, after = '', state?: SyncedState): string | null {
  const list = templatesOf(lab, state);
  if (!list.length) return null;
  const at = list.findIndex((t) => after.startsWith(`${t.id}:`));
  return `${list[at < 0 ? 0 : (at + 1) % list.length].id}:${1 + (Math.abs(Math.floor(spin)) % 99999)}`;
}
/** The same exercise with other numbers. */
export const otherNumbers = (key: string, spin: number): string => `${key.replace(/:\d+$/, '')}:${1 + (Math.abs(Math.floor(spin)) % 99999)}`;

/* ---------- Marking ---------- */

export type Verdict =
  | { is: 'right' }
  /** Wrong, with what most likely went wrong when it can be told. */
  | { is: 'wrong'; say?: string }
  /** The number is there, the unit is not one of this quantity. */
  | { is: 'unit' }
  | { is: 'unread' }
  /** Goal: something that had to stay was changed. */
  | { is: 'moved' };

/** Marks a typed answer: any way of writing the number, in any unit of the same kind. */
export function markAnswer(key: string, lab: string, lang: Lang, text: string, state?: SyncedState): Verdict {
  const found = templateOf(key, lab, state);
  if (!found || isGoal(found[0])) return { is: 'unread' };
  const [t, seed] = found as [Find, number];
  const v = settings(t, seed, lang), want = t.value(v), unit = t.unit ?? '', s = new Say(lang);
  const typed = text.trim().slice(0, 80);
  if (!typed) return { is: 'unread' };
  const units = unitsAsked({ ask: '', unit });
  const got = readNumber(typed, units);
  if (got !== null) {
    if (near(got, want, t) || sameNumber(typed, want, t.tol ?? 0.02, units)) return { is: 'right' };
    // One chance in four is 25 %.
    if (unit === '%' && !typed.includes('%') && near(got * 100, want, t)) return { is: 'right' };
  }
  const q = parseQuantity(typed);
  if (q?.unit && unit) {
    const r = compareQuantities(typed, `${want} ${unit}`, t.tol ?? 0.02).verdict;
    if (r === 'correct') return { is: 'right' };
    if (r === 'wrong_unit') return { is: 'unit' };
  }
  if (got === null) return { is: q ? 'unit' : 'unread' };
  for (const slip of t.slips?.(v, s) ?? []) if (Number.isFinite(slip.v) && !near(slip.v, want, t) && near(got, slip.v, t)) return { is: 'wrong', say: slip.say };
  if (near(-got, want, t)) return { is: 'wrong', say: s.t('Ο αριθμός είναι σωστός, το πρόσημο όχι.', 'The number is right, its sign is not.') };
  const tens = Math.log10(Math.abs(got / want));
  if (t.tol !== 0 && Math.abs(tens) > 0.9 && Math.abs(tens - Math.round(tens)) < 0.005) return { is: 'wrong', say: s.t('Λείπει ή περισσεύει μια δύναμη του 10. Δείτε πάλι τις μονάδες.', 'It is off by a power of ten. Look at the units again.') };
  return { is: 'wrong' };
}

/** Marks a goal from the experiment's settings as they are now. */
export function markGoal(key: string, lab: string, lang: Lang, live: SyncedState): Verdict {
  const found = templateOf(key, lab, live);
  if (!found || !isGoal(found[0])) return { is: 'unread' };
  const t = found[0], v = settings(t, found[1], lang);
  if (t.keep.some((k) => (typeof v[k] === 'number' ? Math.abs(Number(live[k]) - (v[k] as number)) > 1e-6 : live[k] !== v[k]))) return { is: 'moved' };
  // A setting that did not come is where the exercise put it, never where the solution has it.
  const now = { ...v, ...t.free(v), ...live } as V;
  const want = t.tests(v), got = t.tests(now);
  return { is: got.every((x, i) => Number.isFinite(x) && near(x, want[i], t)) ? 'right' : 'wrong' };
}
