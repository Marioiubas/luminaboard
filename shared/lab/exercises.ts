import { compareQuantities, parseQuantity } from '../answerCheck';
import { readNumber, sameNumber, unitsAsked } from '../exam/answers';
import { parse, namesIn, type Node } from '../sim/expr';
import { buildSim, type SimModel } from '../sim/model';
import { say, type SimSpec } from '../sim/spec';
import type { SyncedState } from '../types';
import { BANK, wordOf } from './exerciseBank';
import { seeded } from './models2';
import { isWhole, rangeOf, type Range } from './ranges';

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

/** A number the experiment keeps inside a text of its own. */
export interface Inside { range: Range; get: (v: V) => number; set: (v: V, x: number) => V }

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
  /** After the teacher changed a number: the settings that hang on it, put right. A sentence when the exercise has no meaning any more. */
  fit?: (v: V, s: Say) => V | string;
  inside?: Record<string, Inside>;
  /** The sliders, for a simulation somebody described. */
  ranges?: Record<string, Range>;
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
      ranges: Object.fromEntries(spec.params.map((p) => [`p_${p.id}`, [p.min, p.max, p.step ?? (p.max - p.min) / 20] as const])),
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

/** The teacher's own values, as they stand in a key. */
export type Own = Record<string, string>;
export interface Found { t: Template; seed: number; own: Own }

/** `motion-stop:12`, or with values of the teacher's own `motion-stop:12~v0=17,a=-4`. */
export function findTemplate(key: string, lab: string, state?: SyncedState): Found | null {
  const m = key.length <= MOST_KEY ? /^([a-z0-9-]{1,40}|sim-[^:]{1,20}):(\d{1,6})(?:~(.+))?$/iu.exec(key) : null;
  const t = m && templatesOf(lab, state).find((x) => x.id === m[1]);
  if (!m || !t) return null;
  const own = Object.create(null) as Own;
  for (const part of m[3]?.split(',') ?? []) {
    const at = part.indexOf('=');
    if (at < 1) return null;
    try {
      own[part.slice(0, at)] = decodeURIComponent(part.slice(at + 1));
    } catch {
      return null;
    }
  }
  return { t, seed: Number(m[2]), own };
}
export const MOST_KEY = 700;
export const writeKey = (id: string, seed: number, own: Own): string => {
  const list = Object.entries(own).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join(',');
  return `${id}:${seed}${list ? `~${list}` : ''}`;
};

/* ---------- The teacher's own values ---------- */

const samples = new WeakMap<Template, V[]>();
/** Many settings of an exercise, to tell which values belong to it. */
export function sampled(t: Template): V[] {
  let all = samples.get(t);
  if (!all) samples.set(t, (all = Array.from({ length: 120 }, (_, i) => settings(t, 1 + i * 811, 'el'))));
  return all;
}
/** How far a number of an exercise may go: as far as the experiment's slider, on the side of zero its text speaks of. */
export function limitsOf(t: Template, k: string): Range | undefined {
  const inside = t.inside?.[k], range = inside?.range ?? t.ranges?.[k] ?? rangeOf(t.lab, k);
  if (!range) return undefined;
  if (t.ranges) return range;
  const seen = sampled(t).map((v) => (inside ? inside.get(v) : Number(v[k])));
  const low = Math.min(...seen), high = Math.max(...seen), [min, max, step] = range;
  return [low > 0 ? Math.max(min, Math.min(step, low)) : low === 0 ? Math.max(min, 0) : min, high < 0 ? Math.min(max, Math.max(-step, high)) : high === 0 ? Math.min(max, 0) : max, step];
}
const within = (x: number, [min, max]: Range) => Number.isFinite(x) && x >= min - 1e-9 && x <= max + 1e-9;

/** Whether the slider can be put where the goal is reached. */
function reachable(t: Goal, v: V): boolean {
  const free = Object.keys(t.free(v)).filter((k) => typeof v[k] === 'number');
  const ranges = free.map((k) => rangeOf(t.lab, k));
  const near = free.map((k, i) => (ranges[i] ? Number((ranges[i]![0] + Math.round((Number(v[k]) - ranges[i]![0]) / ranges[i]![2]) * ranges[i]![2]).toFixed(6)) : Number(v[k])));
  if (!near.every((x, i) => !ranges[i] || within(x, ranges[i]!))) return false;
  return reached(t, { ...v, ...Object.fromEntries(free.map((k, i) => [k, near[i]])) }, v);
}
const reached = (t: Goal, now: V, v: V): boolean => {
  const want = t.tests(v), got = t.tests(now);
  return got.every((x, i) => Number.isFinite(x) && near(x, want[i], t));
};

/** Where a goal starts: never already there. */
function startOf(t: Goal, v: V): V {
  const free = t.free(v);
  if (!reached(t, { ...v, ...free }, v)) return free;
  for (const [k, x] of Object.entries(free)) {
    const r = typeof x === 'number' ? (t.ranges?.[k] ?? rangeOf(t.lab, k)) : undefined;
    for (const y of r ? [r[0], r[1]] : []) if (!reached(t, { ...v, ...free, [k]: y }, v)) return { ...free, [k]: y };
  }
  return free;
}

/**
 * The settings with the teacher's own values in them, or what is wrong with these values. `loose`
 * leaves out whether the exercise can be solved: enough to see how its text would be written.
 */
export function withOwn(t: Template, seed: number, own: Own, lang: Lang, loose = false): V | string {
  const s = new Say(lang), base = settings(t, seed, lang);
  if (!Object.keys(own).length) return base;
  const odd = s.t('Αυτή η τιμή δεν ταιριάζει στην άσκηση.', 'That value does not fit this exercise.');
  let v: V = { ...base };
  for (const [k, raw] of Object.entries(own)) {
    const inside = t.inside?.[k], was = inside ? 0 : base[k];
    if (typeof was === 'number') {
      const x = raw.trim() ? Number(raw) : NaN, lim = limitsOf(t, k);
      if (!lim || !Number.isFinite(x)) return odd;
      if (!within(x, lim)) return s.t(`Το πείραμα δέχεται εδώ από ${s.n(lim[0])} ως ${s.n(lim[1])}.`, `The experiment takes from ${s.n(lim[0])} to ${s.n(lim[1])} here.`);
      if (isWhole(t.lab, k) && !Number.isInteger(x)) return s.t('Εδώ χρειάζεται ακέραιος αριθμός.', 'This has to be a whole number.');
      v = inside ? inside.set(v, x) : { ...v, [k]: x };
    } else if (typeof was === 'boolean') {
      if (raw !== '1' && raw !== '0') return odd;
      v = { ...v, [k]: raw === '1' };
    } else if (typeof was === 'string') {
      const word = wordOf(t.lab, k);
      if (word ? word.read(raw) !== raw : !sampled(t).some((q) => q[k] === raw)) return word ? `${s.t('Γράψτε', 'Write')} ${word.hint[s.el ? 0 : 1]}.` : odd;
      v = { ...v, [k]: raw };
    } else return odd;
  }
  const done = t.fit ? t.fit(v, s) : v;
  if (typeof done === 'string' || loose) return done;
  // What hangs on the new values has to stay inside the experiment too.
  for (const [k, x] of Object.entries(done)) {
    const r = typeof x === 'number' && x !== base[k] ? (t.ranges?.[k] ?? rangeOf(t.lab, k)) : undefined;
    if (r && !within(x as number, r)) return s.t('Με αυτούς τους αριθμούς η άσκηση βγαίνει έξω από τα όρια του πειράματος.', 'With these numbers the exercise goes beyond what the experiment can show.');
  }
  if (!isGoal(t)) {
    const y = t.value(done);
    return Number.isFinite(y) && Math.abs(y) > 1e-9 ? done : s.t('Με αυτούς τους αριθμούς η άσκηση δεν έχει απάντηση, ή η απάντηση είναι μηδέν.', 'With these numbers the exercise has no answer, or the answer is zero.');
  }
  if (!t.tests(done).every(Number.isFinite)) return s.t('Με αυτούς τους αριθμούς ο στόχος δεν επιτυγχάνεται.', 'With these numbers the goal cannot be reached.');
  if (reached(t, { ...done, ...startOf(t, done) }, done)) return s.t('Με αυτούς τους αριθμούς ο στόχος έχει ήδη επιτευχθεί στην αρχή.', 'With these numbers the goal is already reached at the start.');
  return reachable(t, done) ? done : s.t('Με αυτούς τους αριθμούς ο στόχος πέφτει σε τιμή που ο ρυθμιστής του πειράματος δεν μπορεί να πάρει.', 'With these numbers the goal falls on a value the experiment’s slider cannot take.');
}
const ownOf = (f: Found, lang: Lang): V | null => {
  const v = withOwn(f.t, f.seed, f.own, lang);
  return typeof v === 'string' ? null : v;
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
  const found = findTemplate(key, lab, state), v = found && ownOf(found, lang);
  if (!found || !v) return null;
  const { t } = found, s = new Say(lang);
  const extra: V = typeof state?.spec === 'string' && lab === 'studio' ? { spec: state.spec, ai: state.ai === true } : {};
  const given = { ...extra, ...v }, solved = t.end ? { ...given, t: t.end(v) } : given;
  if (isGoal(t)) return { key, kind: 'goal', v: { ...given, ...startOf(t, v) }, solved, text: t.ask(v, s), unit: '', answer: '', how: t.how(v, s, t.tests(v)[0]) };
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
export const otherNumbers = (key: string, spin: number): string => `${key.replace(/:\d+(~.*)?$/, '')}:${1 + (Math.abs(Math.floor(spin)) % 99999)}`;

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
  const found = findTemplate(key, lab, state), v = found && ownOf(found, lang);
  if (!found || !v || isGoal(found.t)) return { is: 'unread' };
  const t = found.t, want = t.value(v), unit = t.unit ?? '', s = new Say(lang);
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
  const found = findTemplate(key, lab, live), v = found && ownOf(found, lang);
  if (!found || !v || !isGoal(found.t)) return { is: 'unread' };
  const { t } = found;
  if (t.keep.some((k) => (typeof v[k] === 'number' ? Math.abs(Number(live[k]) - (v[k] as number)) > 1e-6 : live[k] !== v[k]))) return { is: 'moved' };
  // A setting that did not come is where the exercise put it, never where the solution has it.
  const now = { ...v, ...startOf(t, v), ...live } as V;
  return { is: reached(t, now, v) ? 'right' : 'wrong' };
}
