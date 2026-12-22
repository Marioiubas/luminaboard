import { ID, SimError, compile, constant, dimsOf, isTaken, namesIn, parse, readUnit, sameDims, scalesIn, showDims, type Dims, type Node, type SimUnit } from './expr';
import { MAX, say, type SimSpec, type SweepView } from './spec';

/**
 * Checks a simulation and runs it. A spec is used only when every name is known, every formula's
 * units fit, the numbers are finite across the sliders' whole range, the solution stays the same
 * with half the step, and the model's own checks hold.
 */
type Fn = (v: Float64Array) => number;
interface Formula { node: Node; fn: Fn }

export interface SimValue { id: string; name: string; value: number; unit: string; digits?: number }

export interface SimRun {
  /** Seconds (base unit) of each kept moment. */
  t: Float64Array;
  /** All values at a kept moment. */
  at: Float64Array[];
}

const STEPS = [200, 800, 3200, 12800];
const KEEP = 400;

export class SimModel {
  readonly slot = new Map<string, number>();
  readonly unit = new Map<string, SimUnit>();
  private outputs: Array<{ slot: number; f: Formula }> = [];
  private state: Array<{ slot: number; start: Formula; rate: Formula }> = [];
  private cache = new Map<string, Formula>();
  readonly moves: boolean;
  readonly timeUnit: SimUnit;

  constructor(readonly spec: SimSpec) {
    const add = (id: string, unit: string | undefined, what: string) => {
      if (typeof id !== 'string' || !ID.test(id)) throw new SimError(`${what}: "${String(id).slice(0, 20)}" cannot be a name (letters and digits, starting with a letter)`);
      if (isTaken(id) || id === 't') throw new SimError(`${what}: the name "${id}" is taken`);
      if (this.slot.has(id)) throw new SimError(`the name "${id}" is used twice`);
      this.slot.set(id, this.slot.size);
      this.unit.set(id, this.at(what, () => readUnit(unit)));
    };
    this.slot.set('t', 0);
    this.timeUnit = this.at('time', () => readUnit(spec.time?.unit ?? 's'));
    this.unit.set('t', { factor: 1, dims: this.timeUnit.dims });
    this.moves = Boolean(spec.time);
    for (const p of spec.params) add(p.id, p.unit, 'slider');
    for (const c of spec.consts ?? []) add(c.id, c.unit, 'constant');
    if (spec.state?.length && !spec.time) throw new SimError('something changes with time, but there is no "time"');
    // Where it starts may use the sliders and constants only.
    const starts = (spec.state ?? []).map((s) => this.formula(s.start, `start of ${s.id}`));
    for (const s of spec.state ?? []) add(s.id, s.unit, 'changing quantity');
    // A result may use the ones before it.
    for (const o of spec.outputs) {
      const f = this.formula(o.expr, o.id);
      add(o.id, o.unit, 'result');
      this.fits(f, this.unit.get(o.id)!.dims, `result ${o.id}`);
      this.outputs.push({ slot: this.slot.get(o.id)!, f });
    }
    (spec.state ?? []).forEach((s, i) => {
      const dims = this.unit.get(s.id)!.dims;
      this.fits(starts[i], dims, `start of ${s.id}`);
      const rate = this.formula(s.rate, `rate of ${s.id}`);
      const per: Dims = { ...dims };
      for (const [k, p] of Object.entries(this.timeUnit.dims)) per[k] = (per[k] ?? 0) - p;
      this.fits(rate, per, `rate of ${s.id}`);
      this.state.push({ slot: this.slot.get(s.id)!, start: starts[i], rate });
    });
    for (const view of spec.views) this.checkView(view);
    for (const c of spec.checks ?? []) {
      const a = this.dims(this.formula(c.expr, 'check'));
      if (c.equals !== undefined && a) this.fits(this.formula(c.equals, 'check'), a, 'check');
    }
    const slips = this.convertedByHand();
    if (slips.length) throw new SimError(slips.slice(0, 6).join('; '));
  }

  /**
   * Formulas that turn units by hand. Every quantity is already in base units inside a formula (20 % is
   * 0.2, 5 km is 5000), so `f/100` with f in % is a hundred times too small. The units still fit and an
   * energy check still holds, so nothing else would notice.
   */
  private convertedByHand(): string[] {
    const { spec } = this;
    const out: string[] = [];
    const near = (a: number, b: number) => Math.abs(a / b - 1) < 1e-6;
    const look = (src: string, where: string, unit?: string, over?: { id: string; unit?: string }) => {
      const f = this.formula(src, where, over?.id);
      const own = readUnit(unit).factor;
      const plain = constant(f.node);
      if (plain !== null) {
        // "100" for a quantity in % is 10000 %.
        if (own !== 1 && Object.keys(readUnit(unit).dims).length === 0 && Math.abs(plain / own) >= 200) out.push(`${where}: a plain ${plain} here means ${+(plain / own).toPrecision(4)} ${unit}, as formulas are in base units. Make it a const with unit "${unit}"`);
        return;
      }
      const units: Array<[string, number]> = [...namesIn(f.node)].map((n) => [n === over?.id ? `${n} (${over.unit})` : n, n === over?.id ? readUnit(over.unit).factor : this.unit.get(n)!.factor]);
      if (unit) units.push([`the result (${unit})`, own]);
      for (const by of scalesIn(f.node)) {
        const hit = units.find(([, k]) => k !== 1 && (near(by, k) || near(by, 1 / k) || (near(k, Math.PI / 180) && by === 180)));
        if (hit) { out.push(`${where}: "${src}" converts ${hit[0]} by hand with ${by}. Leave that number out: values in formulas are already in base units (20 % is 0.2, 5 km is 5000 m) and the app turns the result into its unit. If ${by} is a real quantity, make it a const`); break; }
      }
    };
    for (const s of spec.state ?? []) { look(s.start, `start of ${s.id}`, s.unit); look(s.rate, `rate of ${s.id}`); }
    for (const o of spec.outputs) look(o.expr, `result ${o.id}`, o.unit);
    for (const view of spec.views) {
      if (view.kind === 'time') for (const c of view.curves) look(c.expr, 'graph', view.y.unit);
      else if (view.kind === 'sweep') {
        for (const c of view.curves) look(c.expr, 'curve', view.y.unit, view.over);
        for (const p of view.points ?? []) { look(p.x, 'point', view.over.unit); look(p.y, 'point', view.y.unit); }
      } else for (const it of view.items) {
        const at = it.kind === 'dot' || it.kind === 'arrow' ? [it.x, it.y] : it.kind === 'box' ? [it.x, it.y, it.w, it.h] : [it.x1, it.y1, it.x2, it.y2];
        for (const e of at) look(e, 'drawing');
      }
    }
    for (const c of spec.checks ?? []) for (const e of [c.expr, c.equals]) if (e !== undefined) look(e, 'check');
    return out;
  }

  private at<T>(where: string, f: () => T): T {
    try {
      return f();
    } catch (err) {
      if (err instanceof SimError) throw new SimError(`${where}: ${err.message}`);
      throw err;
    }
  }

  /** A formula of the names known so far (and of `extra`, a swept quantity). */
  formula(src: string, where = 'formula', extra?: string): Formula {
    const key = `${this.slot.size}|${extra ?? ''}|${src}`;
    const had = this.cache.get(key);
    if (had) return had;
    const f = this.at(where, () => {
      const node = parse(src);
      const slots = extra ? new Map(this.slot).set(extra, this.slot.size) : this.slot;
      for (const n of namesIn(node)) if (!slots.has(n)) throw new SimError(`"${n}" is not a known name here`);
      return { node, fn: compile(node, slots) };
    });
    this.cache.set(key, f);
    return f;
  }

  private dims(f: Formula, extra?: { id: string; dims: Dims }, free = false): Dims | null {
    if (free && constant(f.node) !== null) return null;
    return dimsOf(f.node, (n) => (extra && n === extra.id ? extra.dims : this.unit.get(n)!.dims), free);
  }

  private fits(f: Formula, want: Dims, where: string, extra?: { id: string; dims: Dims }, free = false) {
    this.at(where, () => {
      const got = this.dims(f, extra, free);
      if (got && !sameDims(got, want)) throw new SimError(`the formula gives ${showDims(got)}, not ${showDims(want)}`);
    });
  }

  /** An end of an axis: a bare number is in the axis's own unit, anything else is a formula. */
  private checkEdge(src: string, want: Dims, where: string) {
    const f = this.formula(src, where);
    if (constant(f.node) === null) this.fits(f, want, where);
  }
  /** That end, in the axis's unit. */
  edge(src: string, unit: string | undefined, v: Float64Array): number {
    const f = this.formula(src);
    return constant(f.node) ?? f.fn(v) / readUnit(unit).factor;
  }

  private checkView(view: SimSpec['views'][number]) {
    if (view.kind === 'time') {
      if (!this.moves) throw new SimError('a graph against time, but there is no "time"');
      const want = this.at('graph', () => readUnit(view.y.unit)).dims;
      for (const c of view.curves) this.fits(this.formula(c.expr, 'graph'), want, 'graph');
    } else if (view.kind === 'sweep') {
      const { id } = view.over;
      if (!ID.test(id) || isTaken(id) || this.slot.has(id)) throw new SimError(`graph: "${id}" needs a name of its own`);
      const over = { id, dims: this.at('graph', () => readUnit(view.over.unit)).dims };
      const y = this.at('graph', () => readUnit(view.y.unit)).dims;
      for (const e of [view.over.from, view.over.to]) this.checkEdge(e, over.dims, 'graph range');
      for (const e of [view.y.from, view.y.to]) this.checkEdge(e, y, 'graph range');
      for (const c of view.curves) this.fits(this.formula(c.expr, 'curve', id), y, 'curve', over);
      for (const p of view.points ?? []) {
        this.fits(this.formula(p.x, 'point'), over.dims, 'point');
        this.fits(this.formula(p.y, 'point'), y, 'point');
      }
      for (const a of view.areas ?? []) {
        for (const e of [a.from, a.to]) this.fits(this.formula(e, 'area'), over.dims, 'area');
        for (const e of [a.top, a.bottom]) this.fits(this.formula(e, 'area', id), y, 'area', over);
      }
    } else {
      const m: Dims = { m: 1 };
      for (const e of [...view.x, ...view.y]) this.fits(this.formula(e, 'drawing'), m, 'drawing', undefined, true);
      for (const it of view.items) {
        // An arrow may stand for a force or a speed: it only has to be a formula.
        const lengths = it.kind === 'dot' ? [it.x, it.y] : it.kind === 'box' ? [it.x, it.y, it.w, it.h] : it.kind === 'arrow' ? [it.x, it.y] : [it.x1, it.y1, it.x2, it.y2];
        // Plain numbers in a drawing are metres.
        for (const e of lengths) this.fits(this.formula(e, 'drawing'), m, 'drawing', undefined, true);
        if (it.kind === 'arrow') for (const e of [it.dx, it.dy]) this.formula(e, 'drawing');
      }
    }
  }

  /** The sliders in base units, with everything else at zero. */
  private base(settings: Record<string, number>): Float64Array {
    const v = new Float64Array(this.slot.size + 1);
    for (const p of this.spec.params) {
      const n = settings[p.id];
      v[this.slot.get(p.id)!] = Math.min(p.max, Math.max(p.min, Number.isFinite(n) ? n : p.value)) * this.unit.get(p.id)!.factor;
    }
    for (const c of this.spec.consts ?? []) v[this.slot.get(c.id)!] = c.value * this.unit.get(c.id)!.factor;
    return v;
  }

  private settle(v: Float64Array) {
    for (const o of this.outputs) v[o.slot] = o.f.fn(v);
  }

  /** What sort of quantity a formula gives, to draw arrows of one sort to one scale. */
  sortOf(expr: string): string {
    const d = this.dims(this.formula(expr));
    return d ? showDims(d) : '';
  }

  /** The end of the run, in base units of time. */
  get end(): number {
    return (this.spec.time?.max ?? 0) * this.timeUnit.factor;
  }

  /** Runs it once with `steps` equal steps (Runge–Kutta of 4th order). */
  private integrate(settings: Record<string, number>, steps: number): SimRun {
    const v = this.base(settings);
    for (const s of this.state) v[s.slot] = s.start.fn(v);
    this.settle(v);
    const n = this.state.length;
    const h = this.end / steps;
    const every = Math.max(1, Math.round(steps / KEEP));
    const at = [v.slice()];
    const t = [0];
    const y = new Float64Array(n), k = [0, 1, 2, 3].map(() => new Float64Array(n));
    const slope = (into: Float64Array) => {
      this.settle(v);
      for (let i = 0; i < n; i++) into[i] = this.state[i].rate.fn(v);
    };
    for (let step = 1; step <= steps; step++) {
      const t0 = (step - 1) * h;
      if (n) {
        for (let i = 0; i < n; i++) y[i] = v[this.state[i].slot];
        slope(k[0]);
        for (let q = 1; q < 4; q++) {
          const w = q === 3 ? h : h / 2;
          v[0] = t0 + w;
          for (let i = 0; i < n; i++) v[this.state[i].slot] = y[i] + w * k[q - 1][i];
          slope(k[q]);
        }
        for (let i = 0; i < n; i++) v[this.state[i].slot] = y[i] + (h / 6) * (k[0][i] + 2 * k[1][i] + 2 * k[2][i] + k[3][i]);
      }
      v[0] = step * h;
      if (step % every === 0 || step === steps) {
        this.settle(v);
        at.push(v.slice());
        t.push(v[0]);
      }
    }
    return { t: Float64Array.from(t), at };
  }

  /** The whole run, with as many steps as it needs. `error` is what halving the step still changes, as a part of each quantity's size. */
  run(settings: Record<string, number> = {}): SimRun & { error: number } {
    if (!this.moves) {
      const v = this.base(settings);
      this.settle(v);
      return { t: new Float64Array(1), at: [v], error: 0 };
    }
    if (!this.state.length) return { ...this.integrate(settings, KEEP), error: 0 };
    let last = this.integrate(settings, STEPS[0]);
    let error = Infinity;
    for (const steps of STEPS.slice(1)) {
      const next = this.integrate(settings, steps);
      error = this.apart(last, next);
      last = next;
      if (error < 1e-4) break;
    }
    return { ...last, error };
  }

  private apart(a: SimRun, b: SimRun): number {
    let worst = 0;
    for (const { slot } of this.state) {
      let size = 0, gap = 0;
      const step = (b.at.length - 1) / (a.at.length - 1);
      for (let i = 0; i < a.at.length; i++) {
        const q = b.at[Math.round(i * step)][slot];
        size = Math.max(size, Math.abs(q));
        gap = Math.max(gap, Math.abs(q - a.at[i][slot]));
      }
      if (!Number.isFinite(gap)) return Infinity;
      if (size > 0) worst = Math.max(worst, gap / size);
    }
    return worst;
  }

  /** All values at a moment of a run, between two kept moments if need be. */
  valuesAt(run: SimRun, seconds: number): Float64Array {
    const last = run.t.length - 1;
    if (last < 1) return run.at[0];
    const f = Math.min(last, Math.max(0, (seconds / this.end) * last));
    const i = Math.min(last - 1, Math.floor(f));
    const w = f - i;
    const v = run.at[i].slice();
    v[0] = seconds;
    for (const s of this.state) v[s.slot] = run.at[i][s.slot] * (1 - w) + run.at[i + 1][s.slot] * w;
    this.settle(v);
    return v;
  }

  /** The results to show, as numbers with their unit. */
  results(v: Float64Array, lang: 'el' | 'en'): SimValue[] {
    return this.spec.outputs.filter((o) => !o.quiet).map((o) => ({
      id: o.id,
      name: say(o.name, lang),
      value: v[this.slot.get(o.id)!] / this.unit.get(o.id)!.factor,
      unit: o.unit ?? '',
      digits: o.digits,
    }));
  }

  number(expr: string, v: Float64Array, unit?: string): number {
    return this.formula(expr).fn(v) / readUnit(unit).factor;
  }

  /** A curve of a sweep as a function of the swept quantity, both in the units of the axes. */
  curve(view: SweepView, expr: string, v: Float64Array): (x: number) => number {
    const fn = this.formula(expr, 'curve', view.over.id).fn;
    const fx = readUnit(view.over.unit).factor, fy = readUnit(view.y.unit).factor;
    const w = v.slice();
    const s = this.slot.size;
    return (x) => {
      w[s] = x * fx;
      return fn(w) / fy;
    };
  }

  /** What each check of the model gives: the largest departure, as a part of the quantity's size. */
  checks(run: SimRun, lang: 'el' | 'en'): Array<{ name: string; off: number; ok: boolean }> {
    return (this.spec.checks ?? []).map((c) => {
      const a = this.formula(c.expr).fn;
      const b = c.equals === undefined ? null : this.formula(c.equals).fn;
      const first = a(run.at[0]);
      let gap = 0, size = Math.abs(first);
      for (const v of run.at) {
        const q = a(v);
        size = Math.max(size, Math.abs(q));
        gap = Math.max(gap, Math.abs(q - (b ? b(v) : first)));
      }
      const off = gap === 0 ? 0 : gap / (size || 1);
      return { name: say(c.name, lang), off, ok: off < 2e-3 };
    });
  }

  /** Every number a view or a result needs, to see that all are finite. */
  private finite(run: SimRun): string | null {
    for (const v of [run.at[0], run.at[run.at.length >> 1], run.at[run.at.length - 1]]) {
      for (const [id, s] of this.slot) if (!Number.isFinite(v[s])) return id;
      for (const view of this.spec.views) {
        if (view.kind === 'sweep') {
          const [a, b, c, d] = [this.edge(view.over.from, view.over.unit, v), this.edge(view.over.to, view.over.unit, v), this.edge(view.y.from, view.y.unit, v), this.edge(view.y.to, view.y.unit, v)];
          if (!(a < b) || !(c < d)) return 'the range of a graph';
          for (const p of view.points ?? []) if (![p.x, p.y].every((e) => Number.isFinite(this.formula(e).fn(v)))) return `the point ${say(p.name, 'en') || p.x}`;
        } else if (view.kind === 'scene') {
          const [a, b, c, d] = [...view.x, ...view.y].map((e) => this.edge(e, 'm', v));
          if (!(a < b) || !(c < d)) return 'the size of the drawing';
        }
      }
    }
    return null;
  }

  /** What is wrong with the numbers, over the sliders' whole range. Empty when nothing is. */
  problems(): string[] {
    const { params } = this.spec;
    const tries: Array<[string, Record<string, number>]> = [['the starting values', {}]];
    for (const p of params) tries.push([`${p.id} = ${p.min}`, { [p.id]: p.min }], [`${p.id} = ${p.max}`, { [p.id]: p.max }]);
    tries.push(['all sliders at their lowest', Object.fromEntries(params.map((p) => [p.id, p.min]))], ['all sliders at their highest', Object.fromEntries(params.map((p) => [p.id, p.max]))]);
    const out: string[] = [];
    for (const [when, settings] of tries) {
      const run = this.run(settings);
      const bad = this.finite(run);
      if (bad) out.push(`with ${when}, ${bad} is not a number: change the slider's limits or the formula`);
      else if (run.error > 1e-3) out.push(`with ${when}, the motion is too fast for the time shown: a shorter time or gentler limits`);
      else for (const c of this.checks(run, 'en')) if (!c.ok) out.push(`with ${when}, the check "${c.name}" fails (off by ${(c.off * 100).toPrecision(2)}%)`);
      if (out.length >= 6) break;
    }
    return out;
  }
}

/* ---------- Reading a spec that came from outside ---------- */

type Raw = Record<string, unknown>;
const list = (v: unknown, max: number, what: string): Raw[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => !x || typeof x !== 'object')) throw new SimError(`${what} must be a list`);
  if (v.length > max) throw new SimError(`at most ${max} in ${what}`);
  return v as Raw[];
};
const text = (v: unknown, max: number): string | { el: string; en: string } => {
  const one = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const o = v as Raw | null;
  return o && typeof o === 'object' && typeof o.el === 'string' && typeof o.en === 'string' ? { el: one(o.el), en: one(o.en) } : one(typeof v === 'object' ? '' : v);
};
const str = (v: unknown, what: string): string => {
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') throw new SimError(`${what} is missing`);
  return v;
};
const number = (v: unknown, what: string): number => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1e30) throw new SimError(`${what} must be a number`);
  return n;
};
/** As the books write it: m/s², not m/s^2. */
const unitOf = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 24).replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³') : undefined);
const TONES = ['indigo', 'rose', 'green', 'amber', 'sky', 'violet', 'ink', 'soft'];
const tone = (v: unknown) => (TONES.includes(v as string) ? { tone: v as 'indigo' } : {});
const opt = <T,>(k: string, v: T | undefined | '') => (v === undefined || v === '' ? {} : { [k]: v });
const quantity = (r: Raw, what: string) => ({ id: str(r.id, `the id of a ${what}`), name: text(r.name ?? r.id, 60), ...opt('unit', unitOf(r.unit)) });

/** Copies only what a spec may contain. Throws SimError, with words that help whoever wrote it. */
export function readSpec(raw: unknown): SimSpec {
  const r = raw as Raw;
  if (!r || typeof r !== 'object' || Array.isArray(r)) throw new SimError('not a simulation');
  const params = list(r.params, MAX.params, 'params').map((p) => {
    const q = quantity(p, 'slider');
    const [min, max, value] = [number(p.min, `min of ${q.id}`), number(p.max, `max of ${q.id}`), number(p.value, `value of ${q.id}`)];
    if (!(min < max)) throw new SimError(`${q.id}: min must be less than max`);
    if (value < min || value > max) throw new SimError(`${q.id}: the value is outside its limits`);
    const step = p.step === undefined ? undefined : number(p.step, `step of ${q.id}`);
    return { ...q, value, min, max, ...(step && step > 0 && step <= max - min ? { step } : {}) };
  });
  const curves = (v: unknown) => list(v, MAX.curves, 'curves').map((c) => ({ ...opt('name', text(c.name, 50)), expr: str(c.expr, 'the formula of a curve'), ...tone(c.tone), ...(c.dash ? { dash: true } : {}) }));
  const pair = (v: unknown, what: string): [string, string] => {
    if (!Array.isArray(v) || v.length !== 2) throw new SimError(`${what} must be [from, to]`);
    return [str(v[0], what), str(v[1], what)];
  };
  const views = list(r.views, MAX.views, 'views').map((w): SimSpec['views'][number] => {
    const title = opt('title', text(w.title, 70));
    const y = (w.y ?? {}) as Raw;
    const yUnit = opt('unit', unitOf(y.unit));
    if (w.kind === 'time') return { kind: 'time', ...title, y: { name: text(y.name, 40), ...yUnit }, curves: curves(w.curves) };
    if (w.kind === 'sweep') {
      const over = (w.over ?? {}) as Raw;
      return {
        kind: 'sweep', ...title,
        over: { ...quantity(over, 'graph'), from: str(over.from, 'from of a graph'), to: str(over.to, 'to of a graph') },
        y: { name: text(y.name, 40), ...yUnit, from: str(y.from, 'from of y'), to: str(y.to, 'to of y') },
        curves: curves(w.curves),
        points: list(w.points, MAX.items, 'points').map((p) => ({ ...opt('name', text(p.name, 40)), x: str(p.x, 'x of a point'), y: str(p.y, 'y of a point'), ...tone(p.tone), ...(p.drop ? { drop: true } : {}) })),
        areas: list(w.areas, 4, 'areas').map((a) => ({ ...opt('name', text(a.name, 40)), from: str(a.from, 'from of an area'), to: str(a.to, 'to of an area'), top: str(a.top, 'top of an area'), bottom: str(a.bottom, 'bottom of an area'), ...tone(a.tone) })),
        ...(w.upright ? { upright: true } : {}),
      };
    }
    if (w.kind === 'scene') {
      return {
        kind: 'scene', ...title, x: pair(w.x, 'x of a drawing'), y: pair(w.y, 'y of a drawing'),
        items: list(w.items, MAX.items, 'items').map((it) => {
          const name = opt('name', text(it.name, 30));
          const s = (k: string) => str(it[k], `${k} of a ${String(it.kind)}`);
          switch (it.kind) {
            case 'dot': return { kind: 'dot' as const, x: s('x'), y: s('y'), ...(it.r === undefined ? {} : { r: Math.min(40, Math.max(2, number(it.r, 'r'))) }), ...tone(it.tone), ...name, ...(it.trail ? { trail: true } : {}) };
            case 'box': return { kind: 'box' as const, x: s('x'), y: s('y'), w: s('w'), h: s('h'), ...tone(it.tone), ...name };
            case 'line': case 'spring': return { kind: it.kind, x1: s('x1'), y1: s('y1'), x2: s('x2'), y2: s('y2'), ...tone(it.tone), ...(it.dash ? { dash: true } : {}) };
            case 'arrow': return { kind: 'arrow' as const, x: s('x'), y: s('y'), dx: s('dx'), dy: s('dy'), ...tone(it.tone), ...name };
            default: throw new SimError(`a drawing has no "${String(it.kind).slice(0, 20)}"`);
          }
        }),
      };
    }
    throw new SimError(`no view "${String(w.kind).slice(0, 20)}"`);
  });
  const time = r.time as Raw | undefined | null;
  const spec: SimSpec = {
    title: text(r.title, 80),
    ...opt('about', text(r.about, 300)),
    params,
    consts: list(r.consts, MAX.consts, 'consts').map((c) => ({ ...quantity(c, 'constant'), value: number(c.value, 'the value of a constant') })),
    ...(time ? { time: { max: number(time.max, 'time.max'), ...opt('unit', typeof time.unit === 'string' ? time.unit.trim() : undefined) } } : {}),
    state: list(r.state, MAX.state, 'state').map((s) => ({ ...quantity(s, 'changing quantity'), start: str(s.start, `start of ${String(s.id)}`), rate: str(s.rate, `rate of ${String(s.id)}`) })),
    outputs: list(r.outputs, MAX.outputs, 'outputs').map((o) => ({ ...quantity(o, 'result'), expr: str(o.expr, `the formula of ${String(o.id)}`), ...(o.digits === undefined ? {} : { digits: Math.min(6, Math.max(0, Math.round(number(o.digits, 'digits')))) }), ...(o.quiet ? { quiet: true } : {}) })),
    views,
    checks: list(r.checks, MAX.checks, 'checks').map((c) => ({ name: text(c.name, 60), expr: str(c.expr, 'the formula of a check'), ...(c.equals === undefined ? {} : { equals: str(c.equals, 'equals') }) })),
    ...opt('limits', text(r.limits, 300)),
  };
  if (!say(spec.title, 'el')) throw new SimError('the title is missing');
  if (spec.time && !(spec.time.max > 0)) throw new SimError('time.max must be more than 0');
  if (!spec.views.length) throw new SimError('nothing to look at: add a view');
  if (!spec.outputs.some((o) => !o.quiet)) throw new SimError('nothing to measure: add a result');
  if (JSON.stringify(spec).length > MAX.json) throw new SimError('the simulation is too large');
  return spec;
}

export type Built = { ok: true; model: SimModel } | { ok: false; problems: string[] };

/** From anything to a model that may be shown, or what is wrong with it. */
export function buildSim(raw: unknown): Built {
  try {
    const model = new SimModel(readSpec(raw));
    const problems = model.problems();
    return problems.length ? { ok: false, problems } : { ok: true, model };
  } catch (err) {
    if (err instanceof SimError) return { ok: false, problems: [err.message] };
    throw err;
  }
}
