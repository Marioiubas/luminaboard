import { parseMath, variablesIn, type Node } from './equivalence';
import { fill, plainNumber, rounded } from './numbers';
import { numberOf } from './study';
import type { StepCheck, StepLine } from './steps';

/**
 * What one line says all by itself: 16 − 12 − 24 + 1 = −21, |2α + β|² = 2|α|² + …, (2x − 3)² = 4x² − 6x + 9. Such a line is
 * right or wrong whatever stands above it, so it is judged also where the reader of the whole solution only noted it.
 */

type Lang = 'el' | 'en';
type Bad = { el: string; en: string };
const attempt = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
const num = (v: number): Node => (v < 0 ? { k: 'neg', a: num(-v) } : { k: 'num', n: BigInt(Math.round(v * 1e9)), d: 1000000000n });
const near = (a: number, b: number, by = 1e-7) => Number.isFinite(a - b) && Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));
const SUMS: Bad = { el: 'Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους.', en: 'The sums inside this line do not agree with each other.' };
const SAME: Bad = { el: 'Τα δύο μέλη δεν είναι ίσα για κάθε τιμή: το ανάπτυγμα ή η παραγοντοποίηση έχει λάθος.', en: 'The two sides are not equal for every value: the expansion or the factoring has a mistake.' };

/** Only digits and signs: nothing that could be a unit or a letter. */
const PLAIN = /^[-+−\d\s.,/·*()[\]√²³^×:{}⁄]*$/;
const value = (s: string): { n: Node; v: number } | null => {
  const t = s.replace(/−/g, '-').replace(/\[/g, '(').replace(/\]/g, ')').trim();
  if (!t || !/\d/.test(t) || !PLAIN.test(t) || /:/.test(t)) return null;
  return attempt(() => { const n = parseMath(t), v = plainNumber(n) ? numberOf(n, 0) : NaN; return Number.isFinite(v) ? { n, v } : null; });
};
/** … = 16 − 12 − 24 + 1 = −21. */
function sums(text: string): Bad | null {
  if (/[≈~]|mod|\d\s*[,;]\s+\d/.test(text)) return null;
  for (const part of text.split(/⇔|=>|⇒|<=>|->|→|\s(?:και|ή|άρα|οπότε|δηλαδή|and|or|so)\s|;|,\s+(?=\p{L})/u)) {
    if (/[<>≤≥≠]/.test(part)) continue;
    const bits = part.split('=').map((s) => value(s));
    for (let i = 1; i < bits.length; i++) {
      const [a, b] = [bits[i - 1], bits[i]];
      if (!a || !b || near(a.v, b.v)) continue;
      const shown = part.split('=')[i].trim(), left = part.split('=')[i - 1].trim();
      // One of them has to be a sum: «1, 2» lists and «λ = 2 = …» slips of the pen are left alone.
      if (!/\d\s*[-+−/·*√(²³^]|√|[²³]/.test(left) && !/\d\s*[-+−/·*√(²³^]|√|[²³]/.test(shown)) continue;
      if (rounded(a.n, b.n, shown) !== 'no' || Math.abs(a.v - b.v) <= 0.006 * Math.max(Math.abs(a.v), Math.abs(b.v)) && /\d[.,]\d/.test(shown + left)) continue;
      return SUMS;
    }
  }
  return null;
}
/** = (4 − (−2), −7 − 1), and under it = (2, −8). */
const pair = (t: string): number[] | null => {
  const m = /^\s*(?:[^=]*=)*\s*\(([^=;]*)[;,]\s+([^=;,]*)\)\s*$/.exec(t) ?? /^\s*(?:[^=]*=)*\s*\(([^=;,]*),([^=;,]*)\)\s*$/.exec(t);
  const v = m && [m[1], m[2]].map((s) => value(s));
  return v && v.every(Boolean) ? v.map((q) => q!.v) : null;
};

/** |2α + β|² = A|α|² + B·α·β + C|β|². */
function vector(text: string): Bad | null {
  const t = text.replace(/\\(?:vec|overrightarrow)\s*\{?\s*(\\?[a-zα-ω]+)\s*\}?/giu, '$1').replace(/\\cdot|\*/g, '·').replace(/−/g, '-').replace(/\^\s*\{?2\}?/g, '²').replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β').replace(/[\s$]/g, '');
  const m = /^(?:[^=|]*:)?\|(-?\d*)([a-zα-ω])([-+])(\d*)([a-zα-ω])\|²=([^=]+)/u.exec(t);
  if (!m || m[2] === m[5]) return null;
  const k = (s: string) => (s === '' ? 1 : s === '-' ? -1 : Number(s)), [a, b] = [m[2], m[5]], p = k(m[1]), q = k(m[4]) * (m[3] === '-' ? -1 : 1);
  const want = [p * p, 2 * p * q, q * q], got = [0, 0, 0];
  const rest = m[6].replace(/\((\d+)([a-zα-ω])\)²/gu, (_z, n: string, l: string) => `${Number(n) ** 2}${l}²`);
  let left = rest;
  for (const [i, form] of [`(?:\\|${a}\\|²|${a}²)`, `(?:${a}·${b}|${b}·${a}|\\(${a}·${b}\\)|\\(${b}·${a}\\)|${a}${b}|\\(${a},${b}\\))`, `(?:\\|${b}\\|²|${b}²)`].entries()) {
    left = left.replace(new RegExp(`([-+]?)((?:\\d+·)*\\d*)·?${form}`, 'gu'), (_z, s: string, n: string) => { got[i] += (s === '-' ? -1 : 1) * (n ? n.split('·').filter(Boolean).reduce((x, y) => x * Number(y), 1) : 1); return ''; });
  }
  if (left || !got.some(Boolean)) return null;
  if (want.every((w, i) => w === got[i])) return null;
  // Vectors at a right angle have no middle term.
  if (got[1] === 0 && want[0] === got[0] && want[2] === got[2]) return { el: `Λείπει ο όρος με το εσωτερικό γινόμενο ($${want[1]}\\,\\vec{α}\\cdot\\vec{β}$): μηδενίζεται μόνο αν τα διανύσματα είναι κάθετα.`, en: `The term with the dot product ($${want[1]}\\,\\vec{a}\\cdot\\vec{b}$) is missing: it is 0 only when the vectors are perpendicular.` };
  return { el: `Το ανάπτυγμα του τετραγώνου δεν είναι αυτό: οι συντελεστές πρέπει να είναι ${want.join(', ')}.`, en: `That is not the expansion of the square: the coefficients should be ${want.join(', ')}.` };
}

/** Both sides at a few values of the letters. */
function sides(text: string): { l: Node; r: Node; vs: string[]; left: string; right: string } | null {
  const s = text.replace(/^\s*(?:[^=:]*\p{L}{3,}[^=:]*:|(?:άρα|αλλά|είναι|ισχύει|και|όπου|but|so)\s+)\s*/iu, '').replace(/[.;,]\s*$/, '').split('=');
  if (s.length !== 2 || s.some((q) => !q.trim())) return null;
  return attempt(() => { const [l, r] = s.map((q) => parseMath(q)); return { l, r, vs: [...variablesIn(r, variablesIn(l))].sort(), left: s[0].trim(), right: s[1].trim() }; });
}
const TRY = [1.37, -0.83, 2.61, 4.19, -3.47];
const gaps = (e: { l: Node; r: Node; vs: string[] }, how: (a: number, b: number) => number): number[] => TRY.map((s, k) => { const by = new Map(e.vs.map((v, i) => [v, num(s + i * (0.71 + k * 0.37))])); return how(numberOf(fill(e.l, by), 0), numberOf(fill(e.r, by), 0)); }).filter(Number.isFinite);

/** x² − 4x + 3 = (x − 3)(x + 1) while an expression is being rewritten: it should hold for every x. */
function rewritten(text: string, seen: StepLine[], all: StepLine[]): Bad | null {
  const e = sides(text);
  if (!e || /[<>≤≥≠±]|∫|int|lim|log|ln/.test(text)) return null;
  // The two roots: x1² + x2² = (x1 + x2)² − x1x2.
  if (e.vs.join() === 'x1,x2' && [e.l, e.r].every((n) => attempt(() => variablesIn(n).size === 2)) && /^(?:x_?1\^?²?2?\s*\+\s*x_?2\^?²?2?|1\s*\/\s*x_?1\s*\+\s*1\s*\/\s*x_?2)$/.test(e.left.replace(/₁/g, '1').replace(/₂/g, '2'))) { const g = gaps(e, (a, b) => a - b); return g.length > 2 && g.every((z) => !near(z, 0, 1e-6)) ? SAME : null; }
  if (e.vs.length !== 1 || !/^[xyα-ω]$/.test(e.vs[0]) || ![e.l, e.r].every((n) => variablesIn(n).size === 1)) return null;
  const poly = (s: string) => /^[-+−\d\s().,/·*^²³xyα-ω{}]+$/u.test(s) && !/\/\s*\(?[^)]*[xyα-ω]/u.test(s);
  const product = (s: string) => /\)\s*(?:\(|[²³^])|(?:\d|[xyα-ω])\s*[·*]?\s*\(/u.test(s);
  if (!poly(e.left) || !poly(e.right) || product(e.left) === product(e.right)) return null;
  // Nothing is being solved: the exercise asks for an expression, a limit or an integral, or another line of this kind held for every x.
  const holds = seen.some((z) => { const q = sides(z.text); return q && q.vs.length === 1 && variablesIn(q.l).size === 1 && variablesIn(q.r).size === 1 && product(q.left) !== product(q.right) && gaps(q, (a, b) => a - b).every((v) => near(v, 0, 1e-6)); });
  if (!holds || !/lim|∫|int|παρ[άα]σταση|πράξεις|παραγοντ|απλοποι|αν[άα]πτυγμα|simplif|expand|factor/iu.test(all.map((z) => z.text).slice(0, 2).join(' '))) return null;
  const g = gaps(e, (a, b) => a - b), big = numberOf(fill(e.l, new Map([[e.vs[0], num(1e4)]])), 0) / numberOf(fill(e.r, new Map([[e.vs[0], num(1e4)]])), 0);
  return g.length > 3 && g.some((z) => !near(z, 0, 1e-6)) && Math.abs(big - 1) < 0.01 ? SAME : null;
}
/** (x² + 6x) + (y² − 8y) = 0 and then (x² + 6x + 9) + (y² − 8y + 16) = 9: what is added on the left is added on the right. */
function squares(text: string, before: string): Bad | null {
  const [a, b] = [sides(before), sides(text)];
  if (!a || !b || a.vs.join() !== 'x,y' || b.vs.join() !== 'x,y' || !/²|\^\s*\{?2/.test(text)) return null;
  const f = (e: typeof a) => gaps(e, (p, q) => p - q), [p, q] = [f(a), f(b)];
  if (p.length < 5 || q.length < 5) return null;
  const d = q.map((v, i) => v - p[i]);
  return !near(d[0], 0, 1e-6) && d.every((v) => near(v, d[0], 1e-6)) ? { el: 'Ό,τι προσθέτετε στο ένα μέλος πρέπει να προστεθεί και στο άλλο: οι σταθεροί όροι δεν ταιριάζουν.', en: 'What you add on one side must be added on the other: the constant terms do not match.' } : null;
}

/** A line that is wrong by itself, where the readers of the whole solution had only noted it. */
export function alone(c: StepCheck, lang: Lang): StepCheck {
  if (c.lines.some((l) => /\\begin|→.*\+.*→|mol|kJ/.test(l.text))) return c;
  let found = false;
  const lines: StepLine[] = [];
  const upright = c.lines.some((l) => /κ[άα]θετ|⊥|\\perp|perpendicular|ορθ[ήογό]/iu.test(l.text)), opening = c.lines.find((l) => l.status !== 'note');
  const squares_ = (l: StepLine) => { const b = maths ? vector(l.text) : null; return b && (upright || l === opening) && /Λείπει/.test(b.el) ? null : b; };
  const maths = c.lines.some((l) => /\|[^|]*[-+][^|]*\|\s*(?:²|\^)/.test(l.text));
  c.lines.forEach((l, i) => {
    const before = [...lines].reverse().find((z) => /=/.test(z.text))?.text ?? '';
    const p = pair(l.text), was = /^\s*=/.test(l.text) && i > 0 ? pair(c.lines[i - 1].text) : null;
    const bad = l.status === 'wrong' ? null
      : /^(?:note|start|unsure)$/.test(l.status) ? sums(l.text) ?? (p && was && !p.every((v, k) => near(v, was[k])) ? SUMS : null) ?? squares_(l) ?? rewritten(l.text, lines, c.lines) ?? squares(l.text, before)
        : squares_(l) ?? (l.status === 'care' ? rewritten(l.text, lines, c.lines) : null);
    if (bad) { found = true; lines.push({ line: l.line, text: l.text, status: 'wrong', say: lang === 'el' ? bad.el : bad.en }); } else lines.push(l);
  });
  if (!found) return c;
  const first = lines.find((l) => l.status === 'wrong')!.line;
  const at = lines.findIndex((l) => l.status === 'wrong');
  return { ...c, first, end: 'wrong', lines: lines.map((l, i) => (i > at && l.status === 'ok' ? { ...l, status: 'follows' } : l)) };
}
