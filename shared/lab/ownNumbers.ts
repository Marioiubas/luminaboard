import type { SyncedState } from '../types';
import { wordOf } from './exerciseBank';
import { MOST_KEY, Say, exercise, findTemplate, isGoal, limitsOf, markAnswer, sampled, templatesOf, withOwn, writeKey, type Exercise, type Lang, type Template, type V } from './exercises';
import { isWhole, rangeOf } from './ranges';

/**
 * The teacher's own numbers in an exercise. Nobody lists which number of a text belongs to which
 * setting: a setting is moved, the text is written again, and the number that moved with it is the
 * one. So the text, the experiment, the answer and the solution always speak of the same numbers.
 */
export interface Piece {
  text: string;
  /** What `changeNumber` takes, when this piece can be written anew. */
  k?: string;
  words?: boolean;
}
export type Changed = { key: string } | { say: string };

const NUMBER = /(?<![\p{L}\d⁻])[−-]?\d+(?:[.,]\d+)?(?:·10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)?/gu;
interface Token { text: string; at: number }
const tokens = (text: string): Token[] => [...text.matchAll(NUMBER)].map((m) => ({ text: m[0], at: m.index }));
const skeleton = (text: string) => text.replace(NUMBER, '#');
const SMALL = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function numberOf(text: string): number {
  const [, a, e] = /^([−-]?[\d.,]+)(?:·10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))?$/.exec(text) ?? [];
  if (!a) return NaN;
  const power = e ? Number([...e].map((c) => (c === '⁻' ? '-' : SMALL.indexOf(c))).join('')) : 0;
  return Number(a.replace('−', '-').replace(',', '.')) * 10 ** power;
}

interface Link { k: string; token: number; /** The text shows the setting itself, or its opposite. */ sign?: 1 | -1 }

/** Which number of the text belongs to which setting. */
function links(t: Template, key: string, lab: string, lang: Lang, state?: SyncedState): { text: string; list: Link[]; v: V } | null {
  const found = findTemplate(key, lab, state), v = found && withOwn(t, found.seed, found.own, lang);
  if (!found || !v || typeof v === 'string') return null;
  const s = new Say(lang), text = t.ask(v, s), base = tokens(text), shape = skeleton(text);
  const hidden = new Set(isGoal(t) ? [] : Object.keys(t.cover?.(v) ?? {}));
  const list: Link[] = [];
  for (const k of [...Object.keys(t.inside ?? {}), ...Object.keys(v)]) {
    const inside = t.inside?.[k], x = inside ? inside.get(v) : v[k], lim = typeof x === 'number' ? limitsOf(t, k) : undefined;
    if (typeof x !== 'number' || !lim || hidden.has(k)) continue;
    const step = isWhole(lab, k) ? Math.max(1, lim[2]) : lim[2];
    const moved: Array<{ x: number; out: Token[] }> = [];
    // Next to where it stands; or else the values the exercise itself gives it.
    const others = new Set([1, -1, 2, -2, 3, -3, 5, -5, 8, -8].map((d) => Number((x + d * step).toFixed(6))));
    if (!inside) for (const q of sampled(t)) others.add(Number(q[k]));
    others.delete(x);
    for (const y of [...others].slice(0, 30)) {
      const w = withOwn(t, found.seed, { ...found.own, [k]: String(y) }, lang, true);
      if (typeof w === 'string') continue;
      const other = t.ask(w, s);
      if (skeleton(other) === shape) moved.push({ x: y, out: tokens(other) });
      if (moved.length === 4) break;
    }
    if (moved.length < 2) continue;
    const changed = base.map((_, i) => i).filter((i) => moved.some((m) => m.out[i].text !== base[i].text));
    const same = changed.flatMap((i) => ([1, -1] as const).filter((q) => base[i].text === s.n(q * x) && moved.every((m) => m.out[i].text === s.n(q * m.x))).map((sign): Link => ({ k, token: i, sign })));
    if (same.length) list.push(same[0]);
    // Shown some other way (°C for K, a period for a frequency): one number, that follows the setting.
    else if (changed.length === 1 && !isWhole(lab, k)) list.push({ k, token: changed[0] });
  }
  // A number belongs to one setting: to the one it shows, before one it only follows.
  const taken = new Set<number>();
  return { text, v, list: list.sort((a, b) => Number(!a.sign) - Number(!b.sign)).filter((l) => !taken.has(l.token) && taken.add(l.token)) };
}

/** The text of an exercise in pieces: what can be written anew carries a `k`. */
export function piecesOf(key: string, lab: string, lang: Lang, state?: SyncedState): Piece[] {
  const found = findTemplate(key, lab, state), l = found && links(found.t, key, lab, lang, state);
  if (!found || !l) return [];
  const s = new Say(lang), spots: Array<{ from: number; to: number; k: string; words?: boolean }> = [];
  for (const k of Object.keys(l.v)) {
    const word = wordOf(lab, k), shown = word && typeof l.v[k] === 'string' ? word.show(String(l.v[k]), s) : '';
    const at = shown ? l.text.indexOf(shown) : -1;
    if (at >= 0) spots.push({ from: at, to: at + shown.length, k, words: true });
  }
  const all = tokens(l.text);
  for (const x of l.list) {
    const q = all[x.token];
    if (!spots.some((p) => q.at < p.to && q.at + q.text.length > p.from)) spots.push({ from: q.at, to: q.at + q.text.length, k: x.k });
  }
  const out: Piece[] = [];
  let at = 0;
  for (const p of spots.sort((a, b) => a.from - b.from)) {
    if (p.from > at) out.push({ text: l.text.slice(at, p.from) });
    out.push({ text: l.text.slice(p.from, p.to), k: p.k, ...(p.words ? { words: true } : {}) });
    at = p.to;
  }
  if (at < l.text.length) out.push({ text: l.text.slice(at) });
  return out;
}

/** A number as people type it: 12,5 or -3 or 1/2. */
function typedNumber(typed: string): number {
  const t = typed.trim().replace(/\s/g, '').replace(/[−–]/g, '-').replace(',', '.');
  const m = /^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(t);
  return m ? Number(m[1]) / Number(m[2]) : /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

/** Only an exercise that holds together goes to the class: whole text and solution, and its own answer marked right. */
function sound(key: string, lab: string, lang: Lang, state?: SyncedState): Changed {
  const s = new Say(lang), e = exercise(key, lab, lang, state);
  const bad = !e || key.length > MOST_KEY || /NaN|undefined|Infinity|∞|null|\[object/.test([e.text, e.answer, ...e.how].join('\n')) || !e.how.length || (e.kind === 'find' && markAnswer(key, lab, lang, e.answer, state).is !== 'right');
  return bad ? { say: s.t('Με αυτούς τους αριθμούς η άσκηση δεν βγαίνει. Δοκιμάστε άλλους.', 'The exercise does not work out with these numbers. Try others.') } : { key };
}

/** The same exercise with one of its numbers written anew. */
export function changeNumber(key: string, lab: string, lang: Lang, k: string, typed: string, state?: SyncedState): Changed {
  const found = findTemplate(key, lab, state), s = new Say(lang);
  if (!found) return { say: s.t('Η άσκηση δεν βρέθηκε.', 'The exercise was not found.') };
  const { t, seed, own } = found;
  const settle = (value: string): Changed => {
    const next = { ...own, [k]: value }, v = withOwn(t, seed, next, lang);
    return typeof v === 'string' ? { say: v } : sound(writeKey(t.id, seed, next), lab, lang, state);
  };
  const word = wordOf(lab, k);
  if (word) {
    const read = word.read(typed);
    return read === null ? { say: `${s.t('Γράψτε', 'Write')} ${word.hint[s.el ? 0 : 1]}.` } : settle(read);
  }
  const x = typedNumber(typed), l = links(t, key, lab, lang, state), link = l?.list.find((q) => q.k === k);
  if (!Number.isFinite(x) || !l || !link) return { say: s.t('Γράψτε έναν αριθμό, π.χ. 12,5.', 'Write a number, for example 12.5.') };
  if (link.sign) return settle(String(Number((link.sign * x).toPrecision(12))));
  // The setting whose text shows this number, found between two values of the slider.
  const lim = limitsOf(t, k)!;
  const shown = (y: number): number => {
    const v = withOwn(t, seed, { ...own, [k]: String(y) }, lang);
    if (typeof v === 'string') return NaN;
    const text = t.ask(v, s);
    return skeleton(text) === skeleton(l.text) ? numberOf(tokens(text)[link.token].text) : NaN;
  };
  const grid = Array.from({ length: 81 }, (_, i) => lim[0] + ((lim[1] - lim[0]) * i) / 80).map((y) => [y, shown(y)] as const).filter(([, z]) => Number.isFinite(z));
  const low = Math.min(...grid.map(([, z]) => z)), high = Math.max(...grid.map(([, z]) => z));
  const i = grid.findIndex(([, z], j) => j > 0 && (z - x) * (grid[j - 1][1] - x) <= 0);
  if (i < 0) return { say: s.t(`Εδώ ταιριάζει αριθμός από ${s.n(low)} ως ${s.n(high)}.`, `A number from ${s.n(low)} to ${s.n(high)} fits here.`) };
  const close = (y: number) => { const z = shown(y); return Number.isFinite(z) && Math.abs(z - x) <= Math.max(1e-9, Math.abs(x) * 2e-4); };
  const up = grid[i][1] >= grid[i - 1][1];
  let [a, b] = [grid[i - 1][0], grid[i][0]];
  for (let n = 0; n < 60 && b - a > 1e-10; n++) {
    const m = (a + b) / 2;
    if (shown(m) < x === up) a = m;
    else b = m;
  }
  // The roundest value that still shows what was typed.
  for (let d = 0; d <= 9; d++) for (const y of [a, b, grid[i - 1][0], grid[i][0]]) {
    const r = Number(y.toFixed(d));
    if (close(r)) return settle(String(r));
  }
  return { say: s.t(`Εδώ ταιριάζει αριθμός από ${s.n(low)} ως ${s.n(high)}.`, `A number from ${s.n(low)} to ${s.n(high)} fits here.`) };
}

/** The exercise with the numbers the experiment has now; if it cannot have them, another of the same experiment that can. */
export function numbersFrom(live: SyncedState, key: string, lab: string, lang: Lang): Changed {
  const own = numbersInto(live, key, lab, lang);
  if ('key' in own) return own;
  for (const e of allOf(lab, lang, findTemplate(key, lab, live)?.seed ?? 1, live)) {
    const other = numbersInto(live, e.key, lab, lang);
    if ('key' in other) return other;
  }
  const s = new Say(lang);
  return { say: s.t('Με τους αριθμούς που έχει τώρα το πείραμα δεν βγαίνει άσκηση. Αλλάξτε τους ρυθμιστές και δοκιμάστε ξανά.', 'The numbers the experiment has now make no exercise. Move the sliders and try again.') };
}
function numbersInto(live: SyncedState, key: string, lab: string, lang: Lang): Changed {
  const found = findTemplate(key, lab, live), s = new Say(lang);
  if (!found) return { say: s.t('Η άσκηση δεν βρέθηκε.', 'The exercise was not found.') };
  const { t, seed } = found, base = withOwn(t, seed, {}, lang) as V;
  const hidden = new Set(isGoal(t) ? [] : Object.keys(t.cover?.(base) ?? {}));
  const own: Record<string, string> = {};
  for (const [k, inside] of Object.entries(t.inside ?? {})) {
    try {
      const x = inside.get({ ...base, ...live } as V);
      if (Number.isFinite(x)) own[k] = String(x);
    } catch { /* fewer charges than the exercise has */ }
  }
  for (const [k, was] of Object.entries(base)) {
    const x = live[k];
    if (hidden.has(k) || x === undefined || typeof x !== typeof was || k === 't' || k === 'playing') continue;
    if (typeof x === 'number' && (t.ranges?.[k] ?? rangeOf(lab, k))) own[k] = String(x);
    else if (typeof x === 'boolean') own[k] = x ? '1' : '0';
    else if (typeof x === 'string' && !t.inside) own[k] = wordOf(lab, k)?.read(x) ?? x;
  }
  // A setting that changes nothing of the exercise is left out, so that it can neither refuse it nor lengthen its address.
  const same = (a: V | string, b: V | string) => typeof a !== 'string' && typeof b !== 'string' && t.ask(a, s) === t.ask(b, s) && String(isGoal(t) ? t.tests(a) : t.value(a)) === String(isGoal(t) ? t.tests(b) : t.value(b));
  for (const k of Object.keys(own)) if (String(was(base, k)) === own[k]) delete own[k];
  let v = withOwn(t, seed, own, lang);
  for (const k of Object.keys(own)) {
    const { [k]: _, ...rest } = own, w = withOwn(t, seed, rest, lang);
    if (same(v, w) || (typeof v === 'string' && typeof w !== 'string' && !matters(t, k, base, s))) {
      delete own[k];
      v = w;
    }
  }
  if (typeof v === 'string') return { say: v };
  return sound(writeKey(t.id, seed, own), lab, lang, live);
}
const was = (v: V, k: string): V[string] => (typeof v[k] === 'boolean' ? (v[k] ? '1' : '0') : v[k]);
/** Whether the text speaks of a setting at all. */
function matters(t: Template, k: string, v: V, s: Say): boolean {
  const lim = typeof v[k] === 'number' ? limitsOf(t, k) : undefined;
  return !lim || [lim[0], lim[1], (lim[0] + lim[1]) / 2].some((x) => t.ask({ ...v, [k]: x }, s) !== t.ask(v, s));
}

/** Every exercise of an experiment, with numbers of its own, to choose from. */
export const allOf = (lab: string, lang: Lang, seed: number, state?: SyncedState): Exercise[] =>
  templatesOf(lab, state).flatMap((t) => exercise(`${t.id}:${1 + (Math.abs(Math.floor(seed)) % 99999)}`, lab, lang, state) ?? []);

/* ---------- An exercise from elsewhere, in one of ours ---------- */

/** One exercise of an experiment as a form to fill in: `{v0=14}` where a number goes, and the switches it has. */
export interface Form { id: string; text: string; choices: Record<string, string[]> }
/** A form shows every number its exercise can have: with some seeds one of them is only words («είναι ακίνητο»). */
const FORM_SEEDS = [3, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const formKeys = new Map<string, string>();
function formKey(t: Template, lab: string, lang: Lang, state?: SyncedState): string {
  const name = `${lab}|${t.id}|${lang}`, had = state ? undefined : formKeys.get(name);
  if (had) return had;
  const all = FORM_SEEDS.map((n) => ({ key: `${t.id}:${n}`, n: new Set(piecesOf(`${t.id}:${n}`, lab, lang, state).flatMap((p) => p.k ?? [])).size }));
  const best = all.reduce((a, b) => (b.n > a.n ? b : a)).key;
  if (!state) formKeys.set(name, best);
  return best;
}
export function formsOf(lab: string, lang: Lang, state?: SyncedState): Form[] {
  return templatesOf(lab, state).map((t) => {
    const choices: Record<string, string[]> = {}, seen = sampled(t);
    for (const [k, x] of Object.entries(seen[0] ?? {})) {
      if (typeof x === 'number' || wordOf(lab, k) || k === 'playing') continue;
      const all = [...new Set(seen.map((v) => v[k]))];
      if (all.length > 1 && all.length <= 20) choices[k] = all.map(String);
    }
    return { id: t.id, text: piecesOf(formKey(t, lab, lang, state), lab, lang, state).map((p) => (p.k ? `{${p.k}=${p.text}}` : p.text)).join(''), choices };
  });
}

/** `check`: numbers our text says and the pasted one does not. */
export type FilledIn = { key: string; check: string[] } | { say: string };

/** One of our exercises with the values of another; `source` is the text they were read from. */
export function fillIn(id: string, lab: string, lang: Lang, values: Record<string, string>, source: string, state?: SyncedState): FilledIn {
  const t = templatesOf(lab, state).find((x) => x.id === id), s = new Say(lang);
  if (!t) return { say: s.t('Η άσκηση δεν βρέθηκε.', 'The exercise was not found.') };
  let key = formKey(t, lab, lang, state);
  const { choices } = formsOf(lab, lang, state).find((f) => f.id === id)!;
  const left = new Map(Object.entries(values).map(([k, v]) => [k, v.trim()]));
  let why = '';
  // In any order that works: a number may only fit once another one has changed.
  for (let round = 0; left.size && round < 8; round++) {
    let moved = false;
    for (const [k, v] of left) {
      if (!v || (!choices[k] && !piecesOf(key, lab, lang, state).some((p) => p.k === k))) {
        if (round > 1 || !v) {
          left.delete(k);
          // A number this text has no room for would change the exercise without a word.
          const now = findTemplate(key, lab, state), at = now && withOwn(now.t, now.seed, now.own, lang), x = v ? typedNumber(v) : NaN;
          if (Number.isFinite(x) && at && typeof at !== 'string' && typeof at[k] === 'number' && Math.abs(Math.abs(at[k] as number) - Math.abs(x)) > 1e-9) return { say: s.t(`Ο αριθμός ${s.n(x)} δεν έχει θέση στη δική μας άσκηση.`, `Our exercise has no place for the number ${s.n(x)}.`) };
        }
        continue;
      }
      const f = findTemplate(key, lab, state)!;
      const c: Changed = choices[k] ? (choices[k].includes(v) ? sound(writeKey(id, f.seed, { ...f.own, [k]: v === 'true' ? '1' : v === 'false' ? '0' : v }), lab, lang, state) : { say: '' }) : changeNumber(key, lab, lang, k, v, state);
      if ('say' in c) {
        why = /δέχεται εδώ|Εδώ ταιριάζει|takes from|fits here/.test(c.say) ? `${v.replace('.', s.el ? ',' : '.')}: ${c.say}` : c.say || why;
        continue;
      }
      key = c.key;
      left.delete(k);
      moved = true;
    }
    if (!moved && round > 1) break;
  }
  if (left.size && why) return { say: why };
  const there = new Set(tokens(source.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')).map((x) => Math.abs(numberOf(x.text))));
  const check = piecesOf(key, lab, lang, state).filter((p) => p.k && !p.words && ![...there].some((x) => Math.abs(x - Math.abs(numberOf(p.text))) < 1e-9)).map((p) => p.text);
  return { key, check };
}
