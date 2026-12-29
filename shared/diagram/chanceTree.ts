import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, PURPLE, RED, SLATE, line, number, say, type Lang } from './exactKit';

/** A tree of what may happen, one draw after the other, with every probability as a fraction. */
export interface ChanceTreeSpec {
  type: 'tree';
  title?: string;
  of: 'coin' | 'child' | 'balls';
  /** How many balls of each colour; for a coin and a child, one of each. */
  things: Array<{ name: Thing; n: number }>;
  draws: number;
  /** The ball goes back before the next draw. */
  back?: boolean;
}
export type Thing = 'heads' | 'tails' | 'boy' | 'girl' | 'red' | 'blue' | 'green' | 'yellow' | 'white' | 'black';

const THINGS: Record<Thing, { el: [string, string]; en: [string, string]; c: string }> = {
  heads: { el: ['Κ', 'κορόνα'], en: ['H', 'heads'], c: BLUE }, tails: { el: ['Γ', 'γράμματα'], en: ['T', 'tails'], c: RED },
  boy: { el: ['Α', 'αγόρι'], en: ['B', 'boy'], c: BLUE }, girl: { el: ['Κ', 'κορίτσι'], en: ['G', 'girl'], c: PURPLE },
  red: { el: ['Κ', 'κόκκινη'], en: ['R', 'red'], c: RED }, blue: { el: ['Μ', 'μπλε'], en: ['B', 'blue'], c: BLUE }, green: { el: ['Π', 'πράσινη'], en: ['G', 'green'], c: GREEN },
  yellow: { el: ['Κι', 'κίτρινη'], en: ['Y', 'yellow'], c: '#ca8a04' }, white: { el: ['Λ', 'λευκή'], en: ['W', 'white'], c: GREY }, black: { el: ['Μα', 'μαύρη'], en: ['Bk', 'black'], c: '#0f172a' },
};
const PAIR: Record<'coin' | 'child', Thing[]> = { coin: ['heads', 'tails'], child: ['boy', 'girl'] };
const COLOURS: Thing[] = ['red', 'blue', 'green', 'yellow', 'white', 'black'];

export function sanitizeTree(o: Record<string, unknown>, title?: string): ChanceTreeSpec | null {
  const of = o.of === 'coin' || o.of === 'child' ? o.of : 'balls';
  const named = title ? { title } : {};
  if (of !== 'balls') return { type: 'tree', ...named, of, things: PAIR[of].map((name) => ({ name, n: 1 })), draws: Math.round(number(o.draws, 1, 3, 2)), back: true };
  const things: ChanceTreeSpec['things'] = [];
  for (const t of Array.isArray(o.things) ? o.things.slice(0, 6) : []) {
    const x = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>;
    if (COLOURS.includes(x.name as Thing) && !things.some((q) => q.name === x.name)) things.push({ name: x.name as Thing, n: Math.round(number(x.n, 1, 20, 1)) });
  }
  if (things.length < 2 || things.length > 3) return null;
  const draws = Math.round(number(o.draws, 1, things.length === 2 ? 3 : 2, 2));
  // Without putting back there must be as many balls as draws.
  if (o.back !== true && things.reduce((n, t) => n + t.n, 0) < draws) return null;
  return { type: 'tree', ...named, of, things, draws, ...(o.back === true ? { back: true } : {}) };
}

export interface Branch { path: Thing[]; steps: Array<[number, number]>; p: [number, number] }
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const reduced = ([a, b]: [number, number]): [number, number] => { const g = gcd(a, b) || 1; return [a / g, b / g]; };

/** Every way it can go, with the probability of each step and of the whole. */
export function branches(s: ChanceTreeSpec): Branch[] {
  const go = (left: number[], done: Branch): Branch[] => {
    if (done.path.length === s.draws) return [{ ...done, p: reduced(done.p) }];
    const all = left.reduce((a, b) => a + b, 0);
    return s.things.flatMap((t, i) => (left[i] > 0 ? go(s.back ? left : left.map((n, j) => (j === i ? n - 1 : n)), { path: [...done.path, t.name], steps: [...done.steps, [left[i], all]], p: [done.p[0] * left[i], done.p[1] * all] }) : []));
  };
  return go(s.things.map((t) => t.n), { path: [], steps: [], p: [1, 1] });
}

export function treeTitle(s: ChanceTreeSpec, lang: Lang): string {
  const el = lang === 'el', n = s.draws;
  if (s.of === 'coin') return el ? (n === 1 ? 'Ρίψη νομίσματος' : `${n === 2 ? 'Δύο' : 'Τρεις'} ρίψεις νομίσματος`) : n === 1 ? 'One coin toss' : `${n === 2 ? 'Two' : 'Three'} coin tosses`;
  if (s.of === 'child') return el ? (n === 1 ? 'Οικογένεια με ένα παιδί' : `Οικογένεια με ${n === 2 ? 'δύο' : 'τρία'} παιδιά`) : `A family with ${['one child', 'two children', 'three children'][n - 1]}`;
  const how = n === 1 ? '' : el ? (s.back ? ' με επανατοποθέτηση' : ' χωρίς επανατοποθέτηση') : s.back ? ' with replacement' : ' without replacement';
  return el ? `${n === 1 ? 'Μία μπάλα' : n === 2 ? 'Δύο μπάλες' : 'Τρεις μπάλες'}${how}` : `${n === 1 ? 'One ball' : n === 2 ? 'Two balls' : 'Three balls'}${how}`;
}

export const describeTree = (s: ChanceTreeSpec): string => `${s.of}, ${s.draws} draws${s.of === 'balls' ? `, ${s.things.map((t) => `${t.n} ${t.name}`).join(', ')}, ${s.back ? 'put back' : 'not put back'}` : ''}: ${branches(s).map((b) => `${b.path.map((t) => THINGS[t].en[0]).join('')} ${b.p[0]}/${b.p[1]}`).join(', ')}`;

export const treeParams = (s: ChanceTreeSpec): DiagramParam[] => (s.of !== 'balls' ? [] : s.things.map((t, i): DiagramParam => ({ name: `n${i + 1}`, label: THINGS[t.name].el[1], value: t.n, min: s.back ? 1 : Math.max(1, s.draws - 1), max: Math.max(10, t.n), step: 1 })));
export function setTreeParam(s: ChanceTreeSpec, name: string, value: number): ChanceTreeSpec | null {
  const i = Number(/^n([123])$/.exec(name)?.[1] ?? 0) - 1;
  return s.of === 'balls' && s.things[i] ? { ...s, things: s.things.map((t, j) => (j === i ? { ...t, n: Math.round(value) } : t)) } : null;
}

export function layoutTree(s: ChanceTreeSpec, lang: Lang): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const el = lang === 'el';
  const ways = branches(s);
  const row = 62, col = 172;
  const letter = (t: Thing) => THINGS[t][lang][0];
  const frac = ([a, b]: [number, number]) => (a === b ? '1' : `\\frac{${a}}{${b}}`);
  // A node stands in the middle of the ways that go through it.
  const yOf = (prefix: Thing[]) => { const at = ways.flatMap((w, i) => (prefix.every((t, k) => w.path[k] === t) ? [i] : [])); return ((at[0] + at[at.length - 1]) / 2) * row; };
  const seen = new Set<string>();
  const nodes: DiagramPrim[] = [];
  p.push({ t: 'dot', x: 0, y: yOf([]), r: 5, c: SLATE });
  for (const w of ways) for (let k = 0; k < s.draws; k++) {
    const here = w.path.slice(0, k + 1), key = here.join();
    if (seen.has(key)) continue;
    seen.add(key);
    const from: [number, number] = [k * col + (k ? 19 : 0), yOf(w.path.slice(0, k))], to: [number, number] = [(k + 1) * col - 19, yOf(here)];
    p.push(line(...from, ...to, { w: 2.2, c: SLATE }));
    // The fraction sits on its branch, on white.
    const [x, y] = [from[0] + (to[0] - from[0]) * 0.64, from[1] + (to[1] - from[1]) * 0.64];
    const wide = String(w.steps[k][1]).length * 10 + 11;
    nodes.push({ t: 'rect', x: x - wide / 2, y: y - 19, w: wide, h: 38, r: 4, fill: '#ffffff', c: '#ffffff', sw: 0, o: 1 }, say(x, y, `$${frac(w.steps[k])}$`, { size: 20 }));
    const c = THINGS[w.path[k]].c;
    nodes.push({ t: 'ellipse', cx: (k + 1) * col, cy: to[1], rx: 19, ry: 19, fill: '#ffffff', c, sw: 2.5, o: 1 }, say((k + 1) * col, to[1], letter(w.path[k]), { size: 18, c }));
  }
  p.push(...nodes);
  const end = s.draws * col + 62;
  ways.forEach((w, i) => {
    if (s.draws > 1) p.push(say(end, i * row, w.path.map(letter).join(el && s.things.some((t) => THINGS[t.name].el[0].length > 1) ? ' ' : ''), { size: 19 }));
    p.push(say(end + (s.draws > 1 ? 50 : -20), i * row, s.draws > 1 ? `$${w.steps.map(frac).join(' \\cdot ')} = ${frac(w.p)}$` : `$${frac(w.p)}$`, { size: 21, align: 'left', c: SLATE }));
  });
  const heads = s.of === 'child' ? (el ? ['1ο παιδί', '2ο παιδί', '3ο παιδί'] : ['1st child', '2nd child', '3rd child']) : s.of === 'coin' ? (el ? ['1η ρίψη', '2η ρίψη', '3η ρίψη'] : ['1st toss', '2nd toss', '3rd toss']) : el ? ['1η μπάλα', '2η μπάλα', '3η μπάλα'] : ['1st ball', '2nd ball', '3rd ball'];
  for (let k = 0; k < s.draws; k++) p.push(say((k + 1) * col, -46, heads[k], { size: 15, c: SLATE }));
  p.push(say(end + (s.draws > 1 ? 50 : -20), -46, el ? 'πιθανότητα' : 'probability', { size: 15, c: SLATE, align: 'left' }));
  const key = s.things.map((t) => `${THINGS[t.name][lang][0]}: ${THINGS[t.name][lang][1]}${s.of === 'balls' ? ` (${t.n})` : ''}`).join(',   ');
  p.push(say((s.draws * col + end) / 2 - 60, (ways.length - 1) * row + 52, key, { size: 16, c: SLATE }));
  return p;
}
