import { compareMath, parseMath, variablesIn, type Node } from './equivalence';
import { plainNumber } from './numbers';
import type { StepCheck, StepLine } from './steps';
import { attempt, differ, whereOf, write, type Claim } from './truth';
import { numberOf } from './study';

/**
 * What was forgotten, once a line is known to be wrong: the absolute value of a root or a logarithm, the second case
 * of |x| = a, the other side of x² > a. It is said only when making that one slip on the line before gives exactly
 * the line that was written. It never decides whether a line is wrong.
 */
type Read = (s: string) => Claim[] | null;
type Forgot = { n: Node; el: string; en: string };

const N = (v: bigint): Node => ({ k: 'num', n: v, d: 1n });
const even = (n: Node): bigint | null => (n.k === 'num' && n.d === 1n && n.n > 0n && n.n % 2n === 0n ? n.n : null);
const base = (n: Node): Node | null => (n.k === 'bin' && n.op === '^' && n.b.k === 'num' && n.b.n === 2n && n.b.d === 1n ? n.a : null);

/** Every tree with one absolute value forgotten in it. */
function forgets(n: Node): Forgot[] {
  const out: Forgot[] = [];
  if (n.k === 'fn') {
    const u = n.name === 'sqrt' ? base(n.a) : null;
    if (u) out.push({ n: u, el: 'Η ρίζα ενός τετραγώνου είναι η απόλυτη τιμή: $\\sqrt{α^2}=|α|$, και όχι $α$.', en: 'The root of a square is the absolute value: $\\sqrt{a^2}=|a|$, not $a$.' });
    if (n.name === 'abs') out.push({ n: n.a, el: 'Είναι $|α|=α$ μόνο όταν $α\\ge0$. Όταν $α<0$, είναι $|α|=-α$: χρειάζονται και οι δύο περιπτώσεις.', en: '$|a|=a$ only when $a\\ge0$. When $a<0$, $|a|=-a$: both cases are needed.' });
    if ((n.name === 'ln' || n.name === 'log') && n.a.k === 'bin' && n.a.op === '^' && even(n.a.b)) out.push({ n: { k: 'bin', op: '*', a: n.a.b, b: { ...n, a: n.a.a } }, el: 'Με άρτιο εκθέτη μένει η απόλυτη τιμή: $\\ln α^2=2\\ln|α|$.', en: 'With an even exponent the absolute value stays: $\\ln a^2=2\\ln|a|$.' });
  }
  if (n.k === 'neg' || n.k === 'fn') for (const s of forgets(n.a)) out.push({ ...s, n: { ...n, a: s.n } });
  if (n.k === 'bin') {
    for (const s of forgets(n.a)) out.push({ ...s, n: { ...n, a: s.n } });
    for (const s of forgets(n.b)) out.push({ ...s, n: { ...n, b: s.n } });
  }
  return out;
}

const same = (a: Claim[], b: Claim[], x: string): boolean => {
  const [p, q] = [whereOf(a, x), whereOf(b, x)];
  if (!p || !q) return false;
  const d = differ(p, q);
  return d.lost === null && d.extra === null;
};
const one = (s: string): Node | null => attempt(() => parseMath(s));

function reason(above: string, text: string, read: Read): [string, string] | null {
  const [was, now] = [read(above), read(text)];
  if (!was || !now || was.length !== 1 || was[0].sides.length !== 2 || !now.length || now.some((c) => c.sides.length !== 2)) return null;
  const [l, r] = was[0].sides.map(one), rel = was[0].rels[0];
  if (!l || !r) return null;
  // f(x) = √((x − 1)²) and then f(x) = x − 1: two forms of one function.
  const named = /^\s*(?:y|\p{L}\s*\(\s*x\s*\))\s*$/u;
  if (named.test(was[0].sides[0]) && now.length === 1 && now[0].sides[0].replace(/\s/g, '') === was[0].sides[0].replace(/\s/g, '')) {
    const hit = forgets(r).slice(0, 12).find((s) => attempt(() => compareMath(write(s.n), now[0].sides[1]).verdict) === 'equal');
    return hit ? [hit.el, hit.en] : null;
  }
  const names = new Set([...was, ...now].flatMap((c) => c.sides).flatMap((s) => [...(attempt(() => variablesIn(parseMath(s))) ?? ['?', '!'])]));
  if (names.size !== 1) return null;
  const x = [...names][0];
  for (const s of [...forgets(l).map((s) => ({ ...s, sides: [write(s.n), was[0].sides[1]] })), ...forgets(r).map((s) => ({ ...s, sides: [was[0].sides[0], write(s.n)] }))].slice(0, 12))
    if (same([{ sides: s.sides, rels: [rel] }], now, x)) return [s.el, s.en];
  // x² > 4, and then x > 2 (or x < ±2).
  const u = base(l);
  if (u && rel !== '=' && plainNumber(r) && numberOf(r, 0) > 0) {
    const root = `sqrt(${write(r)})`, great = rel[0] === '>';
    const tries: Claim[][] = [[{ sides: [write(u), root], rels: [rel] }], [{ sides: [write(u), root], rels: [rel] }, { sides: [write(u), `-${root}`], rels: [rel] }]];
    if (tries.some((t) => same(t, now, x))) return great
      ? ['Από το $x^2>α$ με $α>0$ παίρνουμε $x<-\\sqrt{α}$ ή $x>\\sqrt{α}$.', 'From $x^2>a$ with $a>0$ we get $x<-\\sqrt{a}$ or $x>\\sqrt{a}$.']
      : ['Από το $x^2<α$ με $α>0$ παίρνουμε $-\\sqrt{α}<x<\\sqrt{α}$.', 'From $x^2<a$ with $a>0$ we get $-\\sqrt{a}<x<\\sqrt{a}$.'];
  }
  return null;
}

/** (x+1)/(x+2) = 1/2 and then x + 1 = 1: the numerators were made equal although the denominators differ. */
function byChance(above: string, text: string, read: Read): boolean {
  const [was, now] = [read(above), read(text)];
  if (was?.length !== 1 || now?.length !== 1 || [was[0], now[0]].some((c) => c.sides.length !== 2 || c.rels[0] !== '=')) return false;
  const [l, r] = was[0].sides.map(one), [p, q] = now[0].sides.map(one);
  if (!l || !r || !p || !q || l.k !== 'bin' || r.k !== 'bin' || l.op !== '/' || r.op !== '/') return false;
  return write(l.a) === write(p) && write(r.a) === write(q) && attempt(() => compareMath(write(l.b), write(r.b)).verdict) === 'different';
}

const NOT = /(?<![\p{L}\d])(\p{L})\s*(?:≠|\\neq?|!=)\s*(-?\d[\d.,/]*)/gu;
const UNBOUND = /^(?:Λείπουν οι περιορισμοί|The restrictions are missing|Κάποια από αυτές|One of these values)/;
/** «x ≠ 2» was written at the top and left out of the answer. The two together are right, so nothing is wrong. */
function written(c: StepCheck, i: number, read: Read): string | null {
  const l = c.lines[i], first = c.lines.find((q) => q.status === 'start');
  if (!first || !UNBOUND.test(l.say ?? '')) return null;
  const given = c.lines.slice(0, i).filter((q) => q.status === 'note').flatMap((q) => [...q.text.matchAll(NOT)]);
  const [was, now] = [read(first.text), read(l.text)];
  if (!given.length || !was || !now) return null;
  const x = given[0][1], [p, q] = [whereOf(was, x), whereOf(now, x)];
  if (!p || !q || given.some((m) => m[1] !== x)) return null;
  const out = given.map((m) => numberOf(parseMath(m[2].replace(/[.,]$/, '')), 0));
  const d = differ(p, { at: (v) => q.at(v) && !out.some((o) => Math.abs(o - v) < 1e-6), edges: [...q.edges, ...out], wavy: q.wavy });
  // An answer that is nothing but the forbidden value is still a mistake.
  if (d.lost !== null || d.extra !== null || now.every((k) => k.rels.every((z) => z === '='))) return null;
  return [...new Set(given.map((m) => `${x}\\ne ${m[2].replace(/[.,]$/, '')}`))].join(',\\ ');
}

const TWO =/^(?:Από το \$x\^2=α\$|From \$x\^2=a\$)/;
export function explained(c: StepCheck, lang: 'el' | 'en', read: Read): StepCheck {
  const pick = (p: [string, string]) => p[lang === 'el' ? 0 : 1];
  const at = c.lines.findIndex((l) => l.status === 'wrong'), alone = c.lines.filter((l) => l.status === 'wrong').length === 1;
  const left = at >= 0 && alone ? attempt(() => written(c, at, read)) : null;
  if (left) return { ...c, first: null, end: 'done', lines: c.lines.map((l, i): StepLine => (i !== at ? l : { line: l.line, text: l.text, status: 'care', say: pick([`Ισχύει μαζί με τον περιορισμό που γράψατε: βάλτε και το $${left}$ στην απάντηση.`, `This holds together with the restriction you wrote: put $${left}$ in the answer too.`]) })) };
  let above: string | null = null;
  const lines = c.lines.map((l): StepLine => {
    const before = above;
    if (l.status !== 'note') above = l.text;
    if (!before) return l;
    // «Two solutions of x² = a» was also said of ln x² = 2, where it is not the reason.
    if (l.status === 'wrong' && (!l.slip || TWO.test(l.slip))) {
      const why = attempt(() => reason(before, l.text, read));
      return why ? { ...l, slip: pick(why) } : l;
    }
    if (l.status === 'ok' && !l.say && attempt(() => byChance(before, l.text, read)))
      return { ...l, status: 'care', say: pick(['Βγαίνει σωστό, αλλά κατά τύχη: οι αριθμητές είναι ίσοι μόνο όταν είναι ίσοι και οι παρονομαστές. Κάντε χιαστί.', 'It comes out right, but by chance: the numerators are equal only when the denominators are too. Multiply crosswise.']) };
    return l;
  });
  return { ...c, lines };
}
