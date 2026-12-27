import { chains, givens, level, numeral } from './formula';
import { parse } from './lines';
import { lawsOf } from './rules';
import type { StepCheck, StepLine } from './steps';
import { at, attempt } from './truth';

/**
 * Cautions that make sense for a number x and not for a quantity of physics or chemistry. A speed found from υ² = 16 is
 * 4 m/s, and no student writes why it is not −4; a concentration x between 0 and 1 loses nothing when the root of both
 * sides is taken; and the units of «h = 20 m, υ₀ = 15 m/s, g = 10 m/s²» are those of three quantities, not of one.
 */
const REACTS = /→|⇌|⇄|(?<![\p{L}])(?:Ka|Kb|Kc|pH)(?!\p{L})/u;
const POSITIVE = /^(?:Κρατήθηκε μόνο η θετική|Only the positive value)/, UNIT = /^(?:Η μονάδα |The unit )/, CARRIED = /^(?:Πιο πάνω βρήκατε|Above you found|You found)/, WHOLE = /^(?:Σωστό μόνο με στρογγυλοποίηση|Right only when rounded)/, LOST = /^(?:Εδώ χάνονται λύσεις|Solutions of the line)/;
/** The first line is the exercise, with the quantities it gives. */
export const measured = (text: string): boolean => { const q = text.trim().split('\n')[0]; return givens(q).filter((g) => g.kind).length > 0 || REACTS.test(q.replace(/(?<!\p{L})(?:x|t|h|u|ν|n)(?:_?0|₀)?\s*(?:→|->)/gu, ' ')) || /(?<!\p{L})S\.?\s?I\.?(?!\p{L})/u.test(q); };
/** «F = 40 N, για x = 4 m»: the N stands beside F and not beside x. */
const beside = (l: StepLine): boolean => { const n = /\$([^$]+)\$/.exec(l.say ?? '')?.[1]?.trim(), u = /^(?:Η μονάδα|The unit) (\S+)/.exec(l.say ?? '')?.[1]; if (!n || !u) return true; if (/^\p{L}{4,}$/u.test(n)) return false; const parts = l.text.split(/,\s|[;:⇒→]|=>|\s(?:και|άρα|αρα|για|οπότε|με|σε|στα|στο)\s/u).filter((p) => p.trim().replace(/^(?:για|στο|στη|στην|στον|σε|όταν|οταν)\s+/iu, '').startsWith(n)); return !parts.length || parts.some((p) => p.includes(u)); };
const told = (q: string) => /(?<!\p{L})(?:να|βρ(?:είτε|ειτε|ες|εθ)\p{L}*|υπολογ\p{L}*|π[όο]σ\p{L}*|ποι\p{L}*|τι|δ[ίι]ν\p{L}*)(?!\p{L})|[;?]/iu.test(q);

/** The exercise is not a line of the solution: nothing in it is wrong. Before the rules, so that they see the real first mistake. */
export function exercise(check: StepCheck, text: string): StepCheck {
  if (!text.trim().includes('\n') || !measured(text) || !told(text.trim().split('\n')[0]) ) return check;
  // «x = 2 m σε t = 2/20 s»: m is the metre, and there is no equation in m.
  const metre = (l: StepLine) => l.status === 'wrong' && /(?:δοκιμάστε|try) \$[^$]*(?<!\p{L})[mskgNJ](?!\p{L})\s*=/u.test(l.say ?? '') && /\d\s*[mskgNJ](?!\p{L})/u.test(l.text);
  if (check.lines.some((l) => l.line === check.first && metre(l))) { const lines = check.lines.map((l): StepLine => (metre(l) ? { line: l.line, text: l.text, status: 'unsure' } : l.status === 'follows' ? { line: l.line, text: l.text, status: 'note' } : l)), first = lines.find((l) => l.status === 'wrong')?.line ?? null; return exercise({ ...check, lines, first, end: first === null ? 'unknown' : check.end }, text); }
  if (!check.lines.some((l) => l.line === 1 && /^(?:wrong|care)$/.test(l.status))) return check;
  const lines = check.lines.map((l): StepLine => (l.line === 1 && /^(?:wrong|care)$/.test(l.status) ? { line: 1, text: l.text, status: 'note' } : check.first === 1 && l.status === 'follows' ? { line: l.line, text: l.text, status: 'note' } : l));
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...check, lines, first, end: first === null && check.end === 'wrong' ? 'unknown' : check.end };
}

const sides = (t: string) => { const s = level(t).replace(/^.*:\s*/u, '').split('='); return s.length === 2 ? s.map((z) => parse(z)) : null; };
/** «64 = (2x)²/(1−x)²» and then «8 = 2x/(1−x)»: the root of both sides. */
const rooted = (above: string, now: string): boolean => {
  const [a, b] = [sides(above), sides(now)];
  if (!a?.every(Boolean) || !b?.every(Boolean)) return false;
  let seen = 0;
  for (let k = 1; k < 24; k++) { const x = 0.037 * k + 0.011, [p, q, r, s] = [...a, ...b].map((n) => at(n!, { x })), z = (p / q) / (r / s) ** 2; if (![p, q, r, s].every(Number.isFinite)) continue; if (Math.abs(z - 1) > 1e-8) return false; seen++; }
  return seen > 8;
};
export function quantities(check: StepCheck, text: string): StepCheck {
  // An angle in degrees that is found from its cosine has no second value to write.
  const turned = check.lines.some((l) => l.status === 'care' && POSITIVE.test(l.say ?? '') && /\d\s*°\s*\.?\s*$/.test(l.text)) ? { ...check, lines: check.lines.map((l): StepLine => (l.status === 'care' && POSITIVE.test(l.say ?? '') && /\d\s*°\s*\.?\s*$/.test(l.text) ? { line: l.line, text: l.text, status: 'note' } : l)) } : check;
  if (turned !== check) return quantities(turned, text);
  if (!check.lines.some((l) => l.status === 'care') || !measured(text)) return check;
  const good = lawsOf(text.trim()), raw = text.trim().split('\n');
  const lines = check.lines.map((l): StepLine => {
    if (l.status !== 'care' || !l.say) return l;
    const ok = { line: l.line, text: l.text, status: 'ok' as const };
    if (POSITIVE.test(l.say) && (!/^\s*x\s*[=≈]/.test(level(l.text)) || REACTS.test(raw[0]))) return ok;
    if (CARRIED.test(l.say) && good.has(l.line - 1)) return ok;
    // p₂V₂ − p₁V₁: a product that was found in one piece.
    const name = CARRIED.test(l.say) ? /\$([\p{L}\d]+)=/u.exec(l.say)?.[1] : null;
    if (name && new RegExp(`${name}(?=\\p{L})|(?<=\\p{L}\\d?)${name}`, 'u').test(level(raw.slice(1, l.line).join('\n')))) return { ...ok, status: 'note' };
    if (CARRIED.test(l.say) && attempt(() => { const c = chains(level(l.text)).pop(), end = c && numeral(c.sides[c.sides.length - 1]), before = raw.slice(1, l.line - 1); return Boolean(end && c.name && before.some((t) => chains(level(t)).some((z) => z.name === c.name && [end.raw, end.si].some((v) => Math.abs((numeral(z.sides[z.sides.length - 1])?.raw ?? NaN) - v) <= 1e-6 * Math.abs(v)))) || before.some((t) => { const n = /^\s*\d[^=]*=\s*(\d+(?:[.,]\d+)?)\s*[^\d\s=]/u.exec(t); return n && new RegExp(`(?<![\\d.,])${n[1].replace('.', '\\.')}(?![\\d.,]*\\d)`).test(l.text); })); })) return ok;
    if (WHOLE.test(l.say) && (/≈|≃|~/.test(l.text) || attempt(() => { const c = chains(level(l.text)).pop(), v = c?.sides.slice(1).map((z) => numeral(z)?.raw ?? NaN) ?? []; return v.length > 1 && v.every((z) => Math.abs(z - v[0]) <= 0.005 * Math.abs(v[0])); }))) return ok;
    // H2 = 3υ = 0,06 M/s: the substance, not a quantity with a unit of its own.
    if (UNIT.test(l.say) && REACTS.test(raw[0]) && /\$(?:[A-Z][a-z]?\d*)+\$/.test(l.say) && /\$[^$]*(?:\d|[A-Z][a-z]?[A-Z])[^$]*\$/.test(l.say)) return { ...ok, status: 'note' };
    // −10⁻⁶·(−180 + 60): the number found above is there.
    if (CARRIED.test(l.say)) { const v = /=\s*(-?\d+(?:[.,]\d+)?)\$/.exec(l.say)?.[1].replace(',', '.'); if (v && v.startsWith('-') && level(l.text).replace(/\s/g, '').includes(`(${v}`)) return { ...ok, status: 'note' }; }
    if (UNIT.test(l.say) && !beside(l)) return { ...ok, status: 'note' };
    if (UNIT.test(l.say) && l.line === 1 && raw.length > 1) return { ...ok, status: 'note' };
    if (LOST.test(l.say) && l.line > 1 && attempt(() => { const now = raw[l.line - 1].split(/⇒|=>|⇔|→/); return now.length > 1 ? now.slice(1).some((z, k) => rooted(now[k], z)) : rooted(raw[l.line - 2], raw[l.line - 1]); })) return ok;
    return l;
  });
  return lines.some((l, i) => l !== check.lines[i]) ? { ...check, lines } : check;
}
