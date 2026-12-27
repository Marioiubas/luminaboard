import { chains, givens, level, numeral, tokens, value, type Given } from './formula';
import { LAWS, lawLetters, lawRight, SLOW, FASTER, type Law } from './laws';
import type { Say } from './lines';
import { attempt } from './truth';

/**
 * The laws once more, with the numbers already put in. «K = ½·2·6 = 6 J» has no letters to compare, but the 2 and the 6
 * are the mass and the speed of the exercise, and K of a mass and a speed is ½mυ². A sum is judged only when every number
 * in it is a quantity that is given (or was found in a line above), or belongs to the law itself, and together they are
 * all that one law asks for. When some law gives what the student wrote, nothing is said.
 */
interface Known { raw: number; si: number; kind: string; name: string }
const FIXED: ReadonlyArray<Known> = [...[10, 9.8, 9.81].map((v) => ({ raw: v, si: v, kind: 'g', name: 'g' })), { raw: 9e9, si: 9e9, kind: 'ke', name: 'k' }, { raw: 22.4, si: 22.4, kind: 'Vm', name: 'Vm' }, ...[8.314, 8.31, 0.082].map((v) => ({ raw: v, si: v, kind: 'Rg', name: 'R' })), { raw: 3e8, si: 3e8, kind: 'light', name: 'c' }];
/** What a letter of a law can be, as `givens` names it. */
const KINDS: Record<string, string> = {
  v: 'v', v0: 'v', v1: 'v', vx: 'v', vy: 'v', a: 'a', t: 't', T: 't F T', m: 'm', M: 'm', m1: 'm', m2: 'm', h: 'l', H: 'l', s: 'l', x: 'l', l: 'l', L: 'l', r: 'l R', d: 'l', A: 'l S', R: 'R l Rg', g: 'g', F: 'F', N: 'F #', w: 'F', μ: 'μ', k: 'k ke', D: 'k', I: 'I J', i: 'I', ω: 'ω', f: 'f', λ: 'l', V: 'V vol',
  E: 'V E', q: 'q', Q: 'q E', q1: 'q', q2: 'q', C: 'C', B: 'B', S: 'S', p: 'p mv', P: 'P p', n: 'n', c: 'c light', Mr: 'Mr', Vm: 'Vm', W: 'E', Qh: 'E', Δθ: 'T', ΔT: 'T', Tc: 'T', Th: 'T', K: 'E', U: 'E', ΔU: 'E', ρ: 'ρ', Φ: 'Φ', Δt: 't', Δv: 'v', Δx: 'l', ΔV: 'vol', Ka: 'Ka', Kb: 'Ka', J: 'E', τ: 'E', ΣF: 'F', vmax: 'v',
};
const LEFT: Record<string, string> = { ...KINDS, 'v': 'v' };
const LITERAL = /(?<![\p{L}\d.^_])(?:(\d+(?:\.\d+)?)\s*\*\s*)?10\s*\^\s*\(?\s*(-?\d+)\s*\)?|(?<![\p{L}\d._^]|\^\s*\(?-?)\d+(?:\.\d+)?/gu;
const literals = (s: string): number[] => [...s.matchAll(LITERAL)].map((m) => (m[2] !== undefined ? Number(m[1] ?? 1) * 10 ** Number(m[2]) : Number(m[0])));
const eq = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-300);
const own = LAWS.map((l) => [...l.by.replace(/\p{L}+\d?/gu, ' ').replace(/\^\s*\d/g, ' ').matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])));
const head = (l: Law) => l.name.replace(/\(\?.*$/u, '').split('|')[0].replace(/\[.*$/u, '');
const tidyKind = (k: Given): string => (/^ω/.test(k.name) || /rad/.test(k.unit) ? 'ω' : /^μ$/.test(k.name) ? 'μ' : /^g(?:0|o|')?$/.test(k.name) ? 'g' : /^Mr$/.test(k.name) ? 'Mr' : /^K[ab]$/.test(k.name) ? 'Ka' : k.kind);

interface Fit { law: Law; j: number; got: Record<string, Known & { lit: number }> }
/** Every way to read the numbers as the quantities of the law. `free`: the letter left unknown. */
function fits(j: number, nums: number[], known: Known[], free: string | null, withLeft: boolean, only: string | null): Fit[] {
  const law = LAWS[j], letters = [...lawLetters[j].filter((z) => z !== free), ...(withLeft ? ['='] : [])], out: Fit[] = [];
  const go = (i: number, left: number[], got: Fit['got']) => {
    if (out.length > 12) return;
    if (i === letters.length) {
      const spare = [1, 2, 0.5, ...own[j]];
      if (left.every((x) => spare.some((y) => eq(x, y)))) out.push({ law, j, got });
      return;
    }
    const kinds = (LEFT[letters[i] === '=' ? head(law) : letters[i]] ?? '').split(' ');
    for (const k of known) {
      if (!kinds.includes(k.kind) || Object.values(got).some((g) => g === k as unknown)) continue;
      // Two masses, two charges: each number is used for one of them.
      if (Object.values(got).some((g) => g.name === k.name && g.raw === k.raw && g.kind === k.kind && k.name)) continue;
      for (const lit of new Set([k.raw, k.si, ...(k.kind === 'vol' ? [k.si * 1000] : [])])) {
        const at = left.findIndex((x) => eq(x, lit));
        if (at >= 0) go(i + 1, left.filter((_, n) => n !== at), { ...got, [letters[i]]: { ...k, lit } });
      }
    }
  };
  if (only === null || letters.length) go(0, nums, {});
  return out;
}
const allowed = (l: Law, q: string): boolean => (l.when === SLOW || l.not === SLOW ? true : !(l.when && !l.when.test(q) || l.not?.test(q)));

export function plugged(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), good = new Set<number>(), q = raw[0].normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase();
  const gs = givens(raw[0]);
  if (!gs.some((g) => g.kind)) return { bad, good };
  const known: Known[] = [...gs.map((g) => ({ raw: g.raw, si: g.si, kind: tidyKind(g), name: g.name })).filter((g) => g.kind), ...FIXED];
  for (const m of level(raw[0]).matchAll(/(\d+)\s*(?:πληρεις\s+|πλήρεις\s+)?(?:στροφ|περιστροφ|ταλαντώσ|ταλαντωσ|φορές|φορες|σπείρες|σπειρες|αιωρήσ|αιωρησ)/gu)) known.push({ raw: Number(m[1]), si: Number(m[1]), kind: '#', name: '' });
  // Two bodies that move as one.
  const ms = gs.filter((g) => g.kind === 'm');
  if (ms.length === 2) known.push({ raw: ms[0].raw + ms[1].raw, si: ms[0].si + ms[1].si, kind: 'm', name: 'm1+m2' });
  const many = (k: string) => new Set(gs.filter((g) => tidyKind(g) === k).map((g) => g.si)).size > 1;
  /** The number 2 may be the mass or the speed: then it cannot be told what stands where. */
  const clear = (f: Fit) => Object.values(f.got).every((g) => new Set(known.filter((z) => !FIXED.includes(z) && (eq(z.raw, g.lit) || eq(z.si, g.lit))).map((z) => z.kind)).size <= 1);
  // «φ = 60°»: a ½ in a sum may be its cosine.
  const angled = /°(?!\s*c)|γωνι|ημφ|συνφ|ημθ|συνθ|κεκλιμ/u.test(q);
  const say = (l: Law): Say => [`Με αυτά τα μεγέθη ο τύπος είναι $${l.tex}$. Βάλτε ξανά τους αριθμούς της άσκησης στη θέση τους.`, `With these quantities the formula is $${l.tex}$. Put the numbers of the exercise in their places again.`];
  const units: Say = ['Οι αριθμοί μπήκαν σε μονάδες που δεν ταιριάζουν μεταξύ τους. Μετατρέψτε πρώτα όλα τα μεγέθη στο S.I.', 'The numbers are in units that do not go together. First change every quantity to SI.'];
  /** The formula the student wrote for a quantity: a law of the table, or some other. Then the numbers belong to it. */
  const formulas = new Map<string, number[]>();
  raw.forEach((t, i) => {
    if (!i) return;
    // 90 km/h is 25 m/s: divided by 3,6.
    const km = /(\d+(?:[.,]\d+)?)\s*(?:km\/h\s*=\s*\1)?\s*[·*×]\s*3[.,]6(?!\d)/u.exec(t);
    if (km && gs.some((g) => g.unit === 'km/h' && eq(g.raw, Number(km[1].replace(',', '.'))))) bad.set(i, ['Από km/h σε m/s **διαιρούμε** με το 3,6: $90\\text{ km/h}=25\\text{ m/s}$. Πολλαπλασιάζουμε μόνο από m/s σε km/h.', 'From km/h to m/s we **divide** by 3.6: $90\\text{ km/h}=25\\text{ m/s}$. We multiply only from m/s to km/h.']);
    const line = level(t), skip = /(?<!\p{L})(?:αν|έστω|εστω|δεν|όχι|οχι|αντί|αντι)(?!\p{L})/iu.test(t);
    let sure = 0, seen = 0;
    for (const c of chains(line)) {
      seen++;
      const name = c.name.replace(/\^2$/, ''), power = c.name.endsWith('^2') ? 2 : 1, end = numeral(c.sides[c.sides.length - 1]);
      let state: 'good' | 'bad' | '' = '';
      for (const s of c.sides.slice(1)) if (name && !numeral(s) && /\p{L}/u.test(s)) formulas.set(name, LAWS.flatMap((l, j) => { const tk = l.is.test(name) ? tokens(s, lawLetters[j]) : null; return tk && tk.used.size === lawLetters[j].length ? [j] : []; }));
      const written = formulas.get(name);
      if (!skip && name && !bad.has(i)) for (const s of c.sides.slice(1)) {
        const v = numeral(s), nums = literals(s.replace(/\s*\p{L}[^\d()]*$/u, ''));
        if (!v || nums.length < 2 || nums.length > 9 || /[<>]/.test(s) || state === 'bad') continue;
        const all = LAWS.flatMap((l, j) => (l.is.test(name) && allowed(l, q) && !/sin|cos/.test(l.by) ? attempt(() => fits(j, nums, known, null, false, name)) ?? [] : [])).filter((f) => !written || written.includes(f.j));
        if (!all.length) continue;
        const ok = all.filter((f) => { const w = value(lawRight[f.j], Object.fromEntries(Object.entries(f.got).map(([z, g]) => [z, g.lit])), true) ** power; return [v.raw, v.tight].some((x) => Math.abs(Math.abs(x) - Math.abs(w)) <= 1e-7 * Math.abs(w)); });
        if (!ok.length) { const l = all.find((f) => !f.law.quiet); if (l && !angled && all.every(clear) && !gate(l, all)) { bad.set(i, say(l.law)); state = 'bad'; } continue; }
        // The formula is right. Are the units?
        const f = ok[0], inSI = Object.values(f.got).every((g) => eq(g.lit, g.si) || g.kind === 'vol' && f.got.c !== undefined && eq(g.lit, g.si * 1000) || g.kind === 'Mr');
        if (inSI) { if (!Object.values(f.got).some((g) => many(g.kind))) state = 'good'; continue; }
        const kinds = Object.values(f.got).map((g) => g.kind);
        if (new Set(ok.map((f) => Object.values(f.got).reduce((s, g) => s * g.si, 1).toPrecision(6))).size === 1 && end?.unit && !kinds.some((k) => /^(?:vol|p|c|Rg|E|n|Mr|T|Vm)$/.test(k)) && !/^k|^c|^m[A-Zms]|^h$|^min$|μ|n[A-Z]/.test(end.unit)) {
          const w = value(lawRight[f.j], Object.fromEntries(Object.entries(f.got).map(([z, g]) => [z, g.si])), true) ** power;
          if (Math.abs(end.si - w) > 0.05 * Math.abs(w)) { bad.set(i, units); state = 'bad'; }
        }
      }
      if (state === 'good' && end && c.sides.slice(1).map((s) => numeral(s)).every((v) => !v || Math.abs(Math.abs(v.si) - Math.abs(end.si)) <= 0.02 * Math.abs(end.si) || Math.abs(Math.abs(v.raw) - Math.abs(end.raw)) <= 0.02 * Math.abs(end.raw))) sure++;
      // 45 = 10·t²: one letter is still unknown.
      if (!skip && !state && c.sides.length === 2) {
        const [a, b] = c.sides, only = [...new Set((a + ' ' + b).match(/(?<!\p{L})(?:Δ?[vtahsxlrRFTNmIfωλ])(?:_?\d)?(?![\p{L}'])/gu) ?? [])];
        const nums = [...literals(a), ...literals(b)];
        if (only.length === 1 && nums.length >= 2 && nums.length <= 7) {
          const u = only[0].replace(/_?\d$/, ''), ta = tokens(a, [only[0]]), tb = tokens(b, [only[0]]);
          const differs = (x: number) => (ta && tb ? [true, false].map((k) => { const [p, r] = [value(ta.list, { [only[0]]: x }, k), value(tb.list, { [only[0]]: x }, k)]; return Math.abs(p - r) / Math.max(1e-300, Math.abs(p), Math.abs(r)); }) : [NaN]);
          const found: Array<{ l: Law; ok: boolean; sure: boolean }> = [];
          if (ta && tb && !/^\S+$/.test(a.trim().replace(/^\d.*$/, ' x '))) LAWS.forEach((l, j) => {
            if (!allowed(l, q) || /sin|cos/.test(l.by)) return;
            for (const z of lawLetters[j].filter((y) => y.replace(/\d$/, '') === u || y === u || (KINDS[y] ?? '').split(' ')[0] === (KINDS[u] ?? '?').split(' ')[0] && /^[lshHxdrR]$/.test(y) && /^[lshHxdrR]$/.test(u))) for (const f of attempt(() => fits(j, nums, known, z, true, null)) ?? []) {
              // 0,8 = 5t²: with t², only a law that has t² too.
              if (new RegExp(`${only[0]}\\s*\\)?\\s*\\^`, 'u').test(a + ' ' + b) !== new RegExp(`(?<!\\p{L})${z}\\^`, 'u').test(l.by) && /\^/.test(a + b)) continue;
              const env = Object.fromEntries(Object.entries(f.got).map(([y, g]) => [y, g.lit])), aim = f.got['='].lit, at = (x: number) => value(lawRight[j], { ...env, [z]: x }, true) - aim;
              let lo = 1e-6, root = NaN;
              for (let x = 1e-6 * 1.7; x < 1e9 && Number.isNaN(root); lo = x, x *= 1.7) if (at(lo) * at(x) <= 0) { let [p, r] = [lo, x]; for (let n = 0; n < 80; n++) { const m = (p + r) / 2; if (at(p) * at(m) <= 0) r = m; else p = m; } root = (p + r) / 2; }
              if (Number.isFinite(root)) found.push({ l, ok: differs(root).some((d) => d < 1e-6), sure: clear(f) });
            }
          });
          if (found.length && !found.some((f) => f.ok) && !angled && found.every((f) => f.sure)) { const f = found.find((y) => !y.l.quiet); if (f) bad.set(i, say(f.l)); } else if (found.some((f) => f.ok)) sure++;
        }
      }
      // What the line found is known below.
      if (name && end && c.rels.length && state !== 'bad') {
        const g = givens(`${name}=${c.sides[c.sides.length - 1]}`)[0], kind = g ? tidyKind(g) || (LEFT[name.replace(/(?:\d|ολ|αρχ|τελ|max|min|x|y|κ)$/u, '')] ?? '').split(' ')[0] : '';
        // υ² = 9 says that υ is 3.
        if (kind && (power === 1 || end.raw >= 0)) known.unshift({ raw: end.raw ** (1 / power), si: end.si ** (1 / power), kind, name });
      }
    }
    if (seen && sure === seen && !bad.has(i)) good.add(i);
  });
  return { bad, good };
}
/** Whether it speeds up or slows down is not said: then only the size of the sum could be judged, and nothing is said. */
const gate = (l: Fit, all: Fit[]): boolean => l.law.when === SLOW || l.law.not === SLOW || all.some((f) => f.law.when === SLOW || f.law.not === SLOW);
export { FASTER };
