import { atomsOf, molarMass } from '../lab/chem';
import { chains, level, numeral } from './formula';
import { gauss } from './truth';
import type { Say } from './lines';

/**
 * Exercises of chemistry: what the formulas and the equation of the reaction fix. How many moles react with how many, the
 * powers in Kc, the mass of a mole, the charge the oxidation numbers add up to, ΔΗ of a reaction turned round or put
 * together from others, pH from [H₃O⁺] and not from [OH⁻], and the concentration after two solutions are mixed.
 */
type Side = Array<{ k: number; x: string }>;
interface Reaction { left: Side; right: Side; both: boolean; at: number; end: number }
const LOOK: Record<string, string> = { Η: 'H', Ο: 'O', Ν: 'N', Κ: 'K', Α: 'A', Β: 'B', Ι: 'I', Ρ: 'P', Μ: 'M', Τ: 'T', Ζ: 'Z' };
const SPECIES = String.raw`(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+`;
/** Small digits and Greek capitals inside formulas as they are typed on a keyboard. */
const typed = (t: string) => t.normalize('NFC').replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).replace(/(?<=\d)⁻([⁰¹²³⁴-⁹]+)/gu, (_m, n: string) => `^-${n.normalize('NFKC')}`).replace(/[⁰¹²³⁴-⁹]*[⁺⁻]/gu, (m) => m.normalize('NFKC').replace('−', '-')).replace(/[−–]/g, '-').replace(/[·×⋅]/g, '*').replace(/½/g, '1/2').replace(/=>/g, '⇒').replace(/(?<=\d),(?=\d)/g, '.').replace(/[ΗΟΝΚΑΒΙΡΜΤΖ](?=[A-Za-z\d()]|\b|$|[^\p{L}])/gu, (c) => LOOK[c]);
const atoms = (x: string): Record<string, number> | null => { try { return atomsOf(x); } catch { return null; } };
const side = (s: string): Side | null => { const out = s.split(/\s\+\s|\+(?=\s*(?:\d+(?:[./]\d+)?)?\s*[A-Z(])/).map((z) => new RegExp(String.raw`^\s*(\d+(?:[./]\d+)?)?\s*\*?\s*(${SPECIES})\s*(?:\((?:s|g|l|aq)\))?\s*$`).exec(z)); return out.every(Boolean) ? out.map((m) => ({ k: m![1] ? m![1].split('/').map(Number).reduce((a, b) => a / b) : 1, x: m![2] })) : null; };
/** The equations of the text that balance. */
function reactions(t: string): Reaction[] {
  const PART = String.raw`(?:\d+(?:[./]\d+)?\s*)?${SPECIES}(?:\((?:s|g|l|aq)\))?`, SIDE = String.raw`${PART}(?:\s*\+\s*${PART})*`, out: Reaction[] = [];
  for (const m of t.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[(])(${SIDE})\s*(→|⟶|->|=>|⇌|⇄|⇆|<->|<=>)\s*(${SIDE})(?![\p{Ll}\]])`, 'gu'))) {
    const [l, r] = [side(m[1]), side(m[3])];
    if (!l || !r) continue;
    const sum = (s: Side, by: number, into: Record<string, number>) => { for (const { k, x } of s) for (const [e, n] of Object.entries(atoms(x) ?? { '?': NaN })) into[e] = (into[e] ?? 0) + by * k * n; return into; };
    if (Object.values(sum(r, -1, sum(l, 1, {}))).every((v) => Math.abs(v) < 1e-9)) out.push({ left: l, right: r, both: !/^(?:→|⟶|->|=>)$/.test(m[2]), at: m.index!, end: m.index! + m[0].length });
  }
  return out;
}
const ACID: Record<string, number> = { HCl: 1, HBr: 1, HI: 1, HNO3: 1, HClO4: 1 }, BASE: Record<string, number> = { NaOH: 1, KOH: 1, LiOH: 1, 'Ca(OH)2': 2, 'Ba(OH)2': 2 };
const near = (a: number, b: number, by = 0.03) => Math.abs(a - b) <= by * Math.max(1e-30, Math.abs(b));
/** Mistakes of a unit are another matter: 0,01 and 10. */
const tens = (a: number, b: number) => a > 0 && b > 0 && Math.abs(Math.log10(a / b) - Math.round(Math.log10(a / b))) < 0.012;

const HESS: Say = ['Νόμος του Hess: όταν μια αντίδραση **αντιστρέφεται**, η ΔΗ αλλάζει πρόσημο, και όταν πολλαπλασιάζεται με αριθμό, πολλαπλασιάζεται και η ΔΗ.', 'Hess’s law: when a reaction is **turned round** its ΔH changes sign, and when it is multiplied by a number so is its ΔH.'];

export function matter(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), good = new Set<number>(), ts = raw.map(typed), q = ts[0], b = q.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase(), put = (i: number, s: Say) => { if (!bad.has(i)) bad.set(i, s); };
  const known = [...new Set([...q.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[])${SPECIES}(?![\p{Ll}])`, 'gu'))].map((m) => m[0]).filter((x) => /\d|[A-Z][a-z]?[A-Z]/.test(x) && atoms(x) && !Number.isNaN(molarMass(x))))];
  const given = reactions(q), all = ts.flatMap((t, i) => reactions(t).map((r) => ({ ...r, i }))), own = all.filter((r) => !(r.i && given.length)), R = own.length === 1 || own.length && own.every((r) => JSON.stringify([r.left, r.right]) === JSON.stringify([own[0].left, own[0].right])) ? own[0] : null;
  if (!known.length && !all.length && !/ph|\[oh|\[h|(?<!\p{L})k[abc](?!\p{L})|οξειδωσ/u.test(b)) return { bad, good };
  const steps = ts.map((t, i) => ({ t, i, cs: i ? chains(level(raw[i])) : [], no: /(?<!\p{L})(?:αν|έστω|εστω|δεν|όχι|οχι|αντί|αντι)(?!\p{L})/iu.test(t) })).slice(1).filter((s) => !s.no);

  // The mass of a mole.
  const mass: Record<string, number> = {};
  for (const m of q.matchAll(/(?<!\p{L})(?:Ar\s*:?\s*\(?)?([A-Z][a-z]?)\)?\s*[=:]\s*(\d+(?:\.\d+)?)(?![\d.]|\s*(?:g|m|k|M|L|J|°|\*))/gu)) mass[m[1]] = Number(m[2]);
  const Mr = (x: string) => { const a = atoms(x); return a ? Object.entries(a).reduce((s, [e, n]) => s + n * (mass[e] ?? molarMass(e)), 0) : NaN; };
  for (const { t, i } of steps) for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L}|[*/]\s?)Mr\s*(?:\(\s*(${SPECIES})\s*\)|(?=\s*=))\s*=\s*([^;,→⇒]+?)(?=\s*(?:$|[;,→⇒]|\s\p{L}{2,}))`, 'gu'))) {
    const x = m[1] ?? (known.length === 1 && !/^[A-Z][a-z]?\d$/.test(known[0]) && /\p{Ll}{4,}/u.test(b) && !/[νn]/.test(m[2]) && !/τυπο|αλκ[αειο]ν|αλκιν|αλκοολ|οργανικ|αγνωστ|υδρογονανθρακ|διαλυμ|διαλυτ|ενωσ/.test(b) ? known[0] : null), v = x ? m[2].split('=').map((z) => numeral(level(z))?.raw ?? NaN).filter(Number.isFinite) : [], w = x ? Mr(x) : NaN;
    if (v.length && Number.isFinite(w) && v.some((z) => Math.abs(z - w) > 0.7)) put(i, [`Η $M_r$ του ${x} δεν είναι αυτή: μετρήστε ξανά πόσα άτομα από κάθε στοιχείο έχει ο τύπος, μαζί με τους δείκτες.`, `This is not the $M_r$ of ${x}: count again how many atoms of each element the formula has, with its small numbers.`]);
    else if (v.length && Number.isFinite(w)) good.add(i);
  }

  if (R) {
    const k = new Map([...R.left, ...R.right].map((z) => [z.x, z.k]));
    // n(H₂SO₄) = n(NaOH), where the equation has 1 and 2.
    for (const { t, i } of steps) for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L})n\s*\(?\s*(${SPECIES})\)?\s*=\s*(?:(\d+(?:[./]\d+)?|\(\d+/\d+\))\s*\*?\s*)?n\s*\(?\s*(${SPECIES})\)?\s*(?:/\s*(\d+(?:\.\d+)?))?(?=\s*(?:$|[=;,.→⇒]|\s\p{L}))`, 'gu'))) {
      const [x, y] = [k.get(m[1]), k.get(m[3])], f = (m[2] ? m[2].replace(/[()]/g, '').split('/').map(Number).reduce((a, c) => a / c) : 1) / Number(m[4] ?? 1);
      if (x && y && !near(f, x / y, 1e-6)) put(i, [`Η αναλογία των mol είναι όσο οι συντελεστές της εξίσωσης: ${x} mol ${m[1]} για κάθε ${y} mol ${m[3]}.`, `The moles go as the numbers in the equation: ${x} mol ${m[1]} for every ${y} mol ${m[3]}.`]);
    }
    // Kc: products above, reactants below, each to the power of its number.
    for (const { t, i } of steps) for (const m of t.matchAll(/(?<!\p{L})K_?c?\s*=\s*([^=;→⇒]*\[[^=;→⇒]*)/gu)) {
      const powers = new Map<string, number>(), [up, ...down] = m[1].split('/');
      if (down.length > 1 || /[-+]\s*\[|\]\s*[-+]/.test(m[1])) continue;
      for (const [part, by] of [[up, 1], [down[0] ?? '', -1]] as const) for (const z of part.matchAll(new RegExp(String.raw`\[\s*(${SPECIES})\s*\]\s*(?:\^?\s*\(?(\d)\)?|([²³⁴]))?`, 'gu'))) powers.set(z[1], (powers.get(z[1]) ?? 0) + by * Number(z[2] ?? z[3]?.normalize('NFKC') ?? 1));
      const want = new Map([...R.left.map((z) => [z.x, -z.k] as const), ...R.right.map((z) => [z.x, z.k] as const)]), names = [...powers.keys()];
      if (!names.length || !names.every((z) => want.has(z)) || names.length < want.size - 1) continue;
      if (names.some((z) => !near(powers.get(z)!, want.get(z)!, 1e-6))) put(i, ['Στην $K_c$ μπαίνουν τα προϊόντα επάνω και τα αντιδρώντα κάτω, και κάθε συγκέντρωση έχει **εκθέτη τον συντελεστή** της στην εξίσωση.', 'In $K_c$ the products go above and the reactants below, each concentration **to the power of its number** in the equation.']);
    }
    // Two amounts given: the one that runs out decides.
    const have = new Map([...q.matchAll(new RegExp(String.raw`(\d+(?:\.\d+)?)\s*mol\s+(?:αερίου\s+|αεριου\s+)?(${SPECIES})(?![\p{Ll}])`, 'gu'))].map((m) => [m[2], Number(m[1])]));
    if (!R.both && R.left.length > 1 && R.left.every((z) => have.has(z.x)) && have.size === R.left.length && !/αποδοσ|ισορροπ|περισσεια/.test(b)) {
      const x = Math.min(...R.left.map((z) => have.get(z.x)! / z.k));
      for (const { t, i } of steps) for (const p of R.right) for (const m of t.matchAll(new RegExp(String.raw`(?:(?:σχηματ[ίι]ζ|παρ[άα]γ|προκ[ύυ]πτ|δ[ίι]ν)\p{L}*\s+[^=;,.\d]{0,12}|n\s*\(\s*${p.x.replace(/[()]/g, '\\$&')}\s*\)\s*=\s*(?:[^=;,]*=\s*)*)(\d+(?:\.\d+)?)\s*mol(?:\s+${p.x.replace(/[()]/g, '\\$&')}(?![A-Za-z\d]))?`, 'gu'))) {
        if (!m[0].includes(p.x)) continue;
        if (!near(Number(m[1]), x * p.k)) put(i, ['Τα δύο αντιδρώντα δεν είναι στην αναλογία της εξίσωσης: πρώτα βρείτε ποιο **τελειώνει** και μετά υπολογίστε με αυτό τα προϊόντα.', 'The two reactants are not in the ratio of the equation: first find which one **runs out**, and work out the products from it.']); else good.add(i);
      }
    }
  }

  if (R) {
    const k = new Map([...R.left, ...R.right].map((z) => [z.x, z.k])), left = new Set(R.left.map((z) => z.x)), esc = (x: string) => x.replace(/[()]/g, '\\$&');
    // n(Fe₂O₃) = 0,5 mol, n(Fe) = 0,5 mol: one amount after another, where the equation has 1 and 2.
    const n = new Map<string, number>(), limited = R.left.filter((z) => new RegExp(String.raw`\d\s*(?:mol|g|kg|L|mL)\s+(?:\p{L}+\s+)?${esc(z.x)}(?![A-Za-z\d])`, 'u').test(q)).length > 1;
    let both = false;
    if (!R.both && !limited && !/αποδοσ|περισσεια|αρχικ|αναμ/.test(b)) for (const { t, i } of steps) for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L})n\s*\(?\s*(${SPECIES})\)?\s*=\s*([^;,→⇒]*?\d)\s*(?:mol)?(?=\s*(?:$|[;,→⇒]|\.(?!\d)|\s\p{L}))`, 'gu'))) {
      const v = m[2].split('=').map((z) => numeral(level(z))?.raw ?? NaN).pop()!, x = k.get(m[1]);
      if (both || !x || !Number.isFinite(v) || n.has(m[1])) continue;
      const from = [...n].find(([z]) => z !== m[1]);
      // n(Zn) = 13/65 and n(HCl) = 0,5·1: each from its own data, and nothing said yet of how they react.
      const work = m[2].split('=')[0], nums = (work.match(/\d+(?:[.,]\d+)?/g) ?? []).map((z) => Number(z.replace(',', '.')));
      if (from && left.has(m[1]) && left.has(from[0]) && /[*·/]/.test(work) && nums.length > 1 && !nums.some((z) => near(z, from[1], 1e-6))) { both = true; break; }
      if (from) { if (!near(v, from[1] * x / k.get(from[0])!, 0.03)) { put(i, [`Η αναλογία των mol είναι όσο οι συντελεστές της εξίσωσης: ${x} mol ${m[1]} για κάθε ${k.get(from[0])} mol ${from[0]}.`, `The moles go as the numbers in the equation: ${x} mol ${m[1]} for every ${k.get(from[0])} mol ${from[0]}.`]); continue; } good.add(i); }
      n.set(m[1], v);
    }
    // Kc from moles, in a vessel that is not of 1 L.
    const vessel = [...q.matchAll(/(\d+(?:\.\d+)?)\s*(L|mL)(?![\p{L}\d/])/gu)].map((m) => Number(m[1]) * (m[2] === 'L' ? 1 : 1e-3)), dn = R.right.reduce((s, z) => s + z.k, 0) - R.left.reduce((s, z) => s + z.k, 0);
    if (vessel.length === 1 && Math.abs(vessel[0] - 1) > 1e-9 && dn && !/\((?:s|l)\)/.test(q)) for (const { i } of steps) {
      const amount = new Map<string, number>();
      for (const s of steps.filter((z) => z.i < i)) for (const m of s.t.matchAll(new RegExp(String.raw`(?:n\s*\(?\s*)?(${SPECIES})\)?\s*[:=]?\s*(?:[^\s,;]*=\s*)?(\d+(?:\.\d+)?)\s*mol(?![/\p{L}])`, 'gu'))) if (k.has(m[1])) amount.set(m[1], Number(m[2]));
      if (amount.size !== k.size) continue;
      for (const m of ts[i].matchAll(/(?<!\p{L})K_?c\s*=\s*([^;→⇒]+)/gu)) {
        const v = m[1].split(/[=≈]/).map((z) => numeral(level(z))?.raw ?? NaN).filter(Number.isFinite), raw_ = [...amount].reduce((s, [x, a]) => s * a ** ((left.has(x) ? -1 : 1) * k.get(x)!), 1), w = raw_ / vessel[0] ** dn;
        if (v.length && v.every((z) => near(z, raw_, 0.02)) && !near(raw_, w, 0.05)) put(i, ['Στην $K_c$ μπαίνουν **συγκεντρώσεις**, όχι mol: διαιρέστε κάθε ποσότητα με τον όγκο του δοχείου.', '$K_c$ takes **concentrations**, not moles: divide each amount by the volume of the vessel.']); else if (v.some((z) => near(z, w, 0.03))) good.add(i);
      }
    }
    // The rate of the reaction: the change of a concentration over the time and over its number.
    for (const { t, i } of steps) {
      const m = new RegExp(String.raw`(?<!\p{L})[υvu]_?\p{L}*\s*=\s*-?\s*(?:\(?\s*(1)\s*/\s*(\d)\s*\)?\s*\*?\s*)?(?:\(\s*)?-?\s*[ΔD]\s*\[\s*(${SPECIES})\s*\]\s*(?:\)\s*)?/\s*(?:\(?\s*(\d)\s*\*?\s*)?[ΔD]?t`, 'u').exec(t);
      if (m && k.has(m[3]) && Number(m[2] ?? m[4] ?? 1) !== k.get(m[3]) && !/υ_?\(|ρυθμ/u.test(t) && !new RegExp(String.raw`(?:κατανάλωσ|παραγωγ|σχηματισμ|μεταβολ)`, 'u').test(t)) put(i, [`Η ταχύτητα της αντίδρασης διαιρείται και με τον **συντελεστή** του ${m[3]}: $υ=\\frac{1}{${k.get(m[3])}}\\frac{|Δ[\\text{${m[3]}}]|}{Δt}$.`, `The rate of the reaction is also divided by the **number** of ${m[3]} in the equation: $\\frac{1}{${k.get(m[3])}}\\frac{|Δ[\\text{${m[3]}}]|}{Δt}$.`]);
    }
  }

  // Amounts in a vessel: 2SO₂ + O₂ ⇌ 2SO₃, SO₂: 4 − 2 and O₂: 3 − 1.
  if (R) {
    const k = new Map([...R.left.map((z) => [z.x, -z.k] as const), ...R.right.map((z) => [z.x, z.k] as const)]), start = new Map([...q.matchAll(new RegExp(String.raw`(\d+(?:\.\d+)?)\s*mol\s+(?:\p{L}{3,}\s+)?(${SPECIES})(?![\p{Ll}])`, 'gu'))].map((m) => [m[2], Number(m[1])]));
    // The one that runs out is found by dividing by the numbers of the equation.
    const both = R.left.filter((z) => start.has(z.x));
    if (both.length === 2 && R.left.length === 2) {
      const [u, w] = both.map((z) => start.get(z.x)! / z.k), least = u < w ? both[0].x : both[1].x;
      for (const { t, i } of steps) { const m = [...new Set([...t.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[])${SPECIES}(?![\p{Ll}])`, 'gu'))].map((z) => z[0]))].filter((x) => both.some((z) => z.x === x)); if (m.length === 1 && Math.abs(u - w) > 1e-9 && m[0] !== least && /ελλειμ|περιοριστικ|αντιδρ[άα]\s+(?:όλο|πλήρως)|καταναλών\p{L}*\s+(?:όλο|πλήρως)/u.test(t) && !/περίσσ/u.test(t)) put(i, ['Ποιο τελειώνει πρώτο φαίνεται όταν τα mol **διαιρεθούν με τους συντελεστές** της εξίσωσης: το μικρότερο πηλίκο.', 'Which one runs out first shows when the moles are **divided by the numbers** of the equation: the smaller quotient.']); }
    }
    let extent = NaN;
    for (const { t, i } of steps) for (const m of t.matchAll(new RegExp(String.raw`(?:n\s*\(?\s*)?(?<![\p{L}\d\[])(${SPECIES})\)?\s*[:=]\s*(\d+(?:\.\d+)?)\s*([-+])\s*(\d+(?:\.\d+)?)(?!\s*[*/\d.\p{L}]*x)(?=\s*(?:=|mol|$|[,;]))`, 'gu'))) {
      const c = k.get(m[1]); if (!c || start.get(m[1]) !== Number(m[2])) continue;
      const e = (m[3] === '-' ? -1 : 1) * Number(m[4]) / c;
      if (Number.isNaN(extent)) extent = e; else if (!near(e, extent, 0.01)) put(i, ['Οι ποσότητες που αντιδρούν και παράγονται είναι ανάλογες με τους **συντελεστές** της εξίσωσης, όχι ίσες.', 'The amounts that react and form go as the **numbers** in the equation; they are not equal.']);
    }
  }
  // ΔΗ from the enthalpies of formation.
  const main = given.length === 1 ? given[0] : null;
  if (main && /ΔH_?f|σχηματισμ/u.test(q)) {
    const f = new Map([...q.slice(main.end).matchAll(new RegExp(String.raw`(?<!Mr\s*\(?\s*)(${SPECIES})(?:\((?:s|g|l|aq)\))?\s*\)?\s*[=:]\s*([-+]?\s*\d+(?:\.\d+)?)`, 'gu'))].map((m) => [m[1], Number(m[2].replace(/\s/g, ''))])), free = (x: string) => /^(?:[A-Z][a-z]?|[A-Z][a-z]?2|O3?|P4|S8)$/.test(x);
    if (f.size && [...main.left, ...main.right].every((z) => f.has(z.x) || free(z.x))) {
      const w = main.right.reduce((s, z) => s + z.k * (f.get(z.x) ?? 0), 0) - main.left.reduce((s, z) => s + z.k * (f.get(z.x) ?? 0), 0);
      for (const { cs: chain, i } of steps) for (const c of chain) if (/^ΔH(?:°|0|ο|o)?$/u.test(c.name)) { const v = c.sides.slice(1).map((z) => numeral(z.replace(/\[/g, '(').replace(/\]/g, ')'))?.raw ?? NaN).filter(Number.isFinite); if (v.length && v.every((z) => !near(z, w, 0.01))) put(i, ['Από τις ενθαλπίες σχηματισμού: $ΔH=ΣΔH_f(\\text{προϊόντων})-ΣΔH_f(\\text{αντιδρώντων})$, κάθε μία **επί τον συντελεστή** της.', 'From the enthalpies of formation: $ΔH=ΣΔH_f(\\text{products})-ΣΔH_f(\\text{reactants})$, each **times its number** in the equation.']); else if (v.length) good.add(i); }
    }
  }
  // The water gets warmer: heat was given out.
  const warm = /θερμοκρασια\s+(?:του\s+\p{L}+\s+)?(?:ανεβαιν|αυξαν|ανερχ)/u.test(b), cool = /θερμοκρασια\s+(?:του\s+\p{L}+\s+)?(?:πεφτ|μειων|κατεβαιν|ελαττων)/u.test(b);
  if (warm !== cool && /διαλυ|εξουδετερ|αντιδρ|καυσ/.test(b)) for (const { t, i, cs: chain } of steps) {
    const d = chain.filter((c) => /^ΔH/.test(c.name)).map((c) => numeral(c.sides[c.sides.length - 1])?.raw).find((x) => x !== undefined && x !== 0);
    if (d !== undefined && (d > 0) === warm || (warm ? /ενδ[όο]θερμ/ : /εξ[ώω]θερμ/).test(t)) put(i, warm ? ['Η θερμοκρασία **ανέβηκε**: εκλύθηκε θερμότητα, η αντίδραση είναι εξώθερμη και $ΔH<0$.', 'The temperature **rose**: heat was given out, so the reaction is exothermic and $ΔH<0$.'] : ['Η θερμοκρασία **έπεσε**: απορροφήθηκε θερμότητα, η αντίδραση είναι ενδόθερμη και $ΔH>0$.', 'The temperature **fell**: heat was taken in, so the reaction is endothermic and $ΔH>0$.']);
  }

  // ΔΗ of a reaction that is made from others.
  const heats = given.map((r, i) => { const m = /^[^;]*?ΔH[^=]{0,8}=\s*([-+]?\s*\d+(?:\.\d+)?)/u.exec(q.slice(r.end, given[i + 1]?.at ?? q.length)); return { ...r, h: m ? Number(m[1].replace(/\s/g, '')) : NaN }; }), target = heats.filter((r) => Number.isNaN(r.h)), base = heats.filter((r) => Number.isFinite(r.h));
  // Turned round, with the ΔΗ it had before.
  const code = (s: Side) => s.map((z) => `${z.x}`).sort().join('+');
  for (const { t, i, cs } of steps) for (const r of reactions(t)) { const was = base.find((z) => code(z.left) === code(r.right) && code(z.right) === code(r.left)), v = cs.filter((c) => /^ΔH/.test(c.name)).map((c) => numeral(c.sides[c.sides.length - 1])?.raw ?? NaN)[0], k = was ? r.left[0].k / (was.right.find((z) => z.x === r.left[0].x)?.k ?? NaN) : NaN; if (was && reactions(t).length === 1 && near(v, was.h * k, 1e-6)) put(i, ['Όταν μια αντίδραση **αντιστρέφεται**, η ΔΗ αλλάζει **πρόσημο**.', 'When a reaction is **turned round**, its ΔH changes **sign**.']); }
  if (target.length === 1 && base.length) {
    const vec = (r: Reaction) => { const v: Record<string, number> = {}; for (const z of r.left) v[z.x] = (v[z.x] ?? 0) - z.k; for (const z of r.right) v[z.x] = (v[z.x] ?? 0) + z.k; return v; }, T = vec(target[0]), bs = base.map(vec), names = [...new Set([T, ...bs].flatMap((v) => Object.keys(v)))];
    // Least squares: the combination, when there is one.
    const cs = gauss(bs.map((u) => [...bs.map((v) => names.reduce((s, z) => s + (u[z] ?? 0) * (v[z] ?? 0), 0)), names.reduce((s, z) => s + (u[z] ?? 0) * (T[z] ?? 0), 0)]));
    if (cs && cs.every(Number.isFinite) && names.every((z) => Math.abs(bs.reduce((s, v, j) => s + cs[j] * (v[z] ?? 0), 0) - (T[z] ?? 0)) < 1e-6)) {
      const h = base.reduce((s, r, j) => s + cs[j] * r.h, 0);
      // ΔΗ = ΔΗ₁ + 2ΔΗ₂ + ΔΗ₃: the mistake is there already in the letters.
      const named = Object.fromEntries([...level(q).matchAll(/ΔH_?(\d)\s*=\s*([-+]?\s*\d+(?:\.\d+)?)/gu)].map((m) => [`ΔH${m[1]}`, Number(m[2].replace(/\s/g, ''))]));
      for (const s of steps) for (const c of s.cs) if (/^ΔH(?:ολ|x)?$/u.test(c.name)) for (const z of c.sides.slice(1)) { if (!/ΔH\d/u.test(z)) continue; const v = numeral(z, named)?.raw; if (v !== undefined && !near(v, h, 0.01)) put(s.i, HESS); }
      const last = [...steps].reverse().find((s) => s.cs.some((c) => /^ΔH(?:ολ|x|3)?$/u.test(c.name)));
      if (last) for (const c of last.cs) { const v = /^ΔH/.test(c.name) ? numeral(c.sides[c.sides.length - 1]) : null; if (v) { if (!near(v.raw, h, 0.01) && /→|->/.test(last.t) && heats.some((r) => [0.5, 1, 1.5, 2, 3].some((k) => near(Math.abs(v.raw), Math.abs(k * r.h), 0.001)))) continue; if (!near(v.raw, h, 0.01)) put(last.i, HESS); else good.add(last.i); } }
    }
  }

  // Oxidation numbers: O is −2 and H is +1, and together they give the charge.
  if (/οξειδωσ/.test(b)) for (const { t, i } of steps) {
    const m = new RegExp(String.raw`^\s*(?:\p{L}{2,}\s+)*(?:[α-ω]\)\s*)?(${SPECIES})(?:\^?\(?(\d?)([+-])\)?)?\s*:\s*(.+)$`, 'u').exec(t), a = m ? atoms(m[1]) : null;
    if (!m || !a) continue;
    const rest = Object.keys(a).filter((e) => e !== 'O' && e !== 'H'), eq = /^([^=]*(?<!\p{L})[xy](?!\p{L})[^=]*)=\s*([-+]?\s*\d+)/u.exec(m[4]);
    if (rest.length !== 1 || !eq || a.O && a.H && /O2$/.test(m[1])) continue;
    const charge = m[3] ? Number(m[2] || 1) * (m[3] === '+' ? 1 : -1) : 0, true_ = (charge + 2 * (a.O ?? 0) - (a.H ?? 0)) / a[rest[0]], f = (x: number) => numeral(level(eq[1].replace(/(?<=\d)\s*(?=[xy])/g, '*').replace(/(?<!\p{L})[xy](?!\p{L})/u, `(${x})`).replace(/\(\s*\+/g, '(')))?.raw ?? NaN, right = Number(eq[2].replace(/\s/g, ''));
    if (Number.isFinite(f(0)) && Math.abs(f(true_) - right) > 1e-6) put(i, [`Οι αριθμοί οξείδωσης όλων των ατόμων έχουν άθροισμα το **φορτίο**: εδώ ${charge > 0 ? '+' : ''}${charge}. Μετρήστε και πόσα άτομα έχει κάθε στοιχείο.`, `The oxidation numbers of all the atoms add up to the **charge**: here ${charge > 0 ? '+' : ''}${charge}. Count also how many atoms of each element there are.`]);
    else if (Number.isFinite(f(0))) good.add(i);
  }

  // Solutions. `h`, `oh`: what the exercise fixes, when it does.
  let h = NaN, oh = NaN, say: Say | null = null;
  const conc = [...q.matchAll(/(\d+(?:\.\d+)?|10\^?-?\d+)\s*(?:M(?![\p{L}\d])|mol\/L)/gu)], V = [...q.matchAll(/(\d+(?:\.\d+)?)\s*(mL|ml|L)(?![\p{L}\d/])/gu)].map((m) => Number(m[1]) * (m[2] === 'L' ? 1 : 1e-3)), solutes = [...q.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[])(${Object.keys({ ...ACID, ...BASE }).map((z) => z.replace(/[()]/g, '\\$&')).join('|')})(?![A-Za-z\d(])`, 'gu'))].map((m) => m[1]);
  const K = /(?<!\p{L})K_?([ab])\s*(?:\([^)]*\)\s*)?=\s*([^\s;,]+)/u.exec(q), kv = K ? numeral(level(K[2]))?.raw ?? NaN : NaN, cs = conc.map((m) => numeral(level(m[1]))?.raw ?? NaN);
  if (cs.length === 2 && V.length === 2 && solutes.length === 2 && /αναμ[ιε]|αναμειγν|προσθετ|προστιθ/.test(b)) {
    const net = [0, 1].reduce((s, j) => s + cs[j] * V[j] * (ACID[solutes[j]] ?? -(BASE[solutes[j]] ?? NaN)), 0) / (V[0] + V[1]);
    if (ACID[solutes[0]] !== undefined !== (ACID[solutes[1]] !== undefined) && Math.abs(net) > 1e-9) { if (net > 0) h = net; else oh = -net; say = ['Μετά την ανάμειξη ο όγκος είναι το **άθροισμα** των δύο όγκων, και μένει μόνο ό,τι περισσεύει από την εξουδετέρωση.', 'After mixing the volume is the **sum** of the two, and only what is left over from the neutralisation remains.']; }
  } else if (K && cs.length === 1 && kv > 0 && kv / cs[0] < 0.02 && !V.length && !solutes.length && !/ρυθμιστ|αλατ|ποσο\s+πρεπει|κοινο|(?:κοο|coo)(?:na|k)|nh4/.test(b)) {
    if (K[1] === 'a') h = Math.sqrt(kv * cs[0]); else oh = Math.sqrt(kv * cs[0]);
    say = K[1] === 'a' ? ['Σε ασθενές οξύ $K_a=\\frac{x^2}{c}$, άρα $[H_3O^+]=x=\\sqrt{K_ac}$: χρειάζεται η **ρίζα**.', 'For a weak acid $K_a=\\frac{x^2}{c}$, so $[H_3O^+]=x=\\sqrt{K_ac}$: the **square root** is needed.'] : ['Σε ασθενή βάση $K_b=\\frac{x^2}{c}$, άρα $[OH^-]=x=\\sqrt{K_bc}$, και μετά $pH=14-pOH$.', 'For a weak base $K_b=\\frac{x^2}{c}$, so $[OH^-]=x=\\sqrt{K_bc}$, and then $pH=14-pOH$.'];
  }
  // A strong acid or base alone in water.
  if (!say && cs.length === 1 && solutes.length >= 1 && new Set(solutes).size === 1 && !K && V.length <= 1 && !/αναμ|προσθετ|προστιθ|αραιω|ογκομετρ|εξουδετερ|ρυθμιστ|αλατ|ασθεν/.test(b)) {
    if (ACID[solutes[0]]) h = cs[0]; else oh = cs[0] * BASE[solutes[0]];
    say = BASE[solutes[0]] === 2 ? [`Κάθε mol ${solutes[0]} δίνει **2** mol OH⁻: $[OH^-]=2c$.`, `Each mole of ${solutes[0]} gives **2** moles of OH⁻: $[OH^-]=2c$.`] : ['Το διάλυμα είναι ισχυρό και διίσταται πλήρως: η $[H_3O^+]$ ή η $[OH^-]$ είναι ίση με τη συγκέντρωση.', 'It is strong and splits up completely: $[H_3O^+]$ or $[OH^-]$ equals the concentration.'];
  }
  // pH of a buffer.
  const pk = /pK_?a?\s*=\s*(\d+(?:\.\d+)?)/.exec(q), pKa = pk ? Number(pk[1]) : K?.[1] === 'a' && kv > 0 ? -Math.log10(kv) : NaN;
  if (/ρυθμιστ/.test(b) && Number.isFinite(pKa) && cs.length === 2 && V.length <= 1 && !/προσθετ|προστιθ|αναμ/.test(b)) {
    const salt = conc.map((m) => /(?:Na|K|Li)(?![\p{Ll}])/u.test((q.slice(Math.max(0, m.index! - 22), m.index!).match(/[A-Z][\w()]*(?=[^A-Z]*$)/) ?? [''])[0]) ? 1 : 0);
    if (salt[0] !== salt[1]) { const c_ = cs[salt.indexOf(1)], a_ = cs[salt.indexOf(0)]; h = 10 ** -(pKa + Math.log10(c_ / a_)); say = ['Εξίσωση Henderson–Hasselbalch: $pH=pK_a+\\log\\frac{c_{βάσης}}{c_{οξέος}}$, με τη **βάση** (το άλας) επάνω.', 'Henderson–Hasselbalch: $pH=pK_a+\\log\\frac{c_{base}}{c_{acid}}$, with the **base** (the salt) above.']; }
  }
  // Water added, or two solutions of the same substance mixed.
  const names = [...new Set(known.filter((x) => x !== 'H2O'))], water = /νερ[οό]/.test(b), upTo = /μεχρι|τελικο(?:ς|υ)?\s+ογκο|ωστε\s+ο\s+ογκος/.test(b), mixed = names.length === 1 && V.length === 2 && (cs.length === 2 && /αναμ/.test(b) || cs.length === 1 && (water || /αραιω/.test(b))) && !/πρεπει|ποσ\p{L}*\s+(?:ml|l|νερ|ογκ)/u.test(b);
  if (mixed || !names.length && V.length === 2 && cs.length === 1 && water && /προσθετ|προστιθ/.test(b)) {
    const away = /εξατμι|αφαιρ|συμπυκν|βρασ/.test(b), total = away ? cs.length === 1 && Math.max(...V) - Math.min(...V) || NaN : upTo && cs.length === 1 ? Math.max(...V) : V[0] + V[1], c_ = cs.length === 2 ? (cs[0] * V[0] + cs[1] * V[1]) / total : cs[0] * (upTo ? Math.min(...V) : V[0]) / total;
    // 0,8·100 = C₂·300, and 300 is only the water.
    if (cs.length === 1 && !upTo && !away && near(V[0] + V[1], total)) for (const { t, i } of steps) { const m = /=\s*[cC]_?(?:2|τελ|')\s*\*?\s*(\d+(?:\.\d+)?)\s*(?:mL|ml|L)?(?=\s*(?:$|[;,⇒→]|=>))/u.exec(level(t)), v = m ? Number(m[1]) : NaN; if ([V[1], V[1] * 1e3].some((z) => near(v, z, 1e-6))) put(i, ['Στην αραίωση τα mol μένουν ίδια: $c_1V_1=c_2V_2$, όπου $V_2$ ο **τελικός** όγκος, δηλαδή του διαλύματος μαζί με το νερό.', 'In a dilution the moles stay: $c_1V_1=c_2V_2$, where $V_2$ is the **final** volume, solution and water together.']); }
    if (Number.isFinite(c_)) for (const { cs: chain, i } of steps) for (const c of chain) if (/^[cC](?:2|τελ|'|3|ολ)$/u.test(c.name) || cs.length === 2 && /^[cC]$/.test(c.name)) { const v = c.sides.slice(1).map((z) => numeral(z)).filter(Boolean); if (v.length && !v.some((z) => near(z!.raw, c_, 0.03) || near(z!.tight, c_, 0.03))) put(i, cs.length === 2 ? ['Στην ανάμειξη προστίθενται τα **mol**, όχι οι συγκεντρώσεις: $c=\\frac{c_1V_1+c_2V_2}{V_1+V_2}$.', 'When solutions are mixed the **moles** add, not the concentrations: $c=\\frac{c_1V_1+c_2V_2}{V_1+V_2}$.'] : ['Στην αραίωση τα mol μένουν ίδια: $c_1V_1=c_2V_2$, όπου $V_2$ ο **τελικός** όγκος, δηλαδή του διαλύματος μαζί με το νερό.', 'In a dilution the moles stay: $c_1V_1=c_2V_2$, where $V_2$ is the **final** volume, solution and water together.']); else if (v.length) good.add(i); }
  }
  // How much water: what the final volume has more than the first.
  if (cs.length === 2 && V.length === 1 && cs[0] > cs[1] && /ποσ\p{L}*\s+(?:\p{L}+\s+){0,2}?νερ|νερο[^.;]{0,30}(?:προσθε|πρεπει)/u.test(b)) {
    const all_ = V[0] * cs[0] / cs[1];
    for (const { t, i } of steps) { const m = /[Ππ]ροσθ[έε]\p{L}*\s+(?:ακόμη\s+|ακόμα\s+)?(\d+(?:\.\d+)?)\s*(mL|ml|L)(?!\p{L})|(?:V_?\{?(?:νερ\p{L}*|H2O)\}?|νερ[όο])\s*[=:]\s*(\d+(?:\.\d+)?)\s*(mL|ml|L)/u.exec(t); if (m && near(Number(m[1] ?? m[3]) * ((m[2] ?? m[4]) === 'L' ? 1 : 1e-3), all_, 1e-3)) put(i, ['Αυτός είναι ο **τελικός** όγκος του διαλύματος. Το νερό που προστίθεται είναι η διαφορά $V_2-V_1$.', 'This is the **final** volume of the solution. The water added is the difference $V_2-V_1$.']); }
  }
  // pH goes up when an acid is diluted.
  const ph0 = /pH\s*=\s*(\d+(?:\.\d+)?)/.exec(q);
  if (ph0 && /αραιω/.test(b) && V.length === 2 && solutes.length && new Set(solutes).size === 1) {
    const f = Math.max(...V) / Math.min(...V), acid = Boolean(ACID[solutes[0]]), p = Number(ph0[1]);
    if (upTo || /σε\s+(?:τελικο\s+)?ογκο/.test(b)) { const now = acid ? p + Math.log10(f) : p - Math.log10(f); for (const { cs: chain, i } of steps) for (const c of chain) { const v = numeral(c.sides[c.sides.length - 1]); if (v && (/^[cC](?:2|τελ|')$/u.test(c.name) && !near(v.raw, acid ? 10 ** -now : 10 ** (now - 14), 0.06) || /^pH(?:'|2|τελ)?$/u.test(c.name) && !near(v.raw, now, 0.02) && !near(v.raw, p, 0.001))) put(i, ['Με την αραίωση η συγκέντρωση **μικραίνει** όσες φορές μεγαλώνει ο όγκος: το pH ενός οξέος ανεβαίνει, μιας βάσης κατεβαίνει, πάντα προς το 7.', 'Diluting makes the concentration **smaller** as many times as the volume grows: the pH of an acid rises, of a base falls, always towards 7.']); } }
  }
  if (Number.isFinite(h)) oh = 1e-14 / h; else if (Number.isFinite(oh)) h = 1e-14 / oh;
  const fixed = Number.isFinite(h);
  for (const { t, i } of steps) {
    const at = (re: string) => { const m = new RegExp(String.raw`${re}\s*=\s*([^;→⇒]+?)(?=\s*(?:$|[;→⇒]|,\s|=>|\s(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη)\s|\s\(?\p{L}{3,}|\.\s))`, 'u').exec(t); if (!m) return NaN; const v = m[1].split('=').map((z) => numeral(level(z.replace(/\s*(?:M|mol\/L)\s*\.?$/, '')))?.raw ?? NaN); return v[v.length - 1]; };
    const H = at(String.raw`(?<!log\s*\(?\s*)\[\s*H_?3?O?\^?\+\s*\]`), O = at(String.raw`(?<!log\s*\(?\s*)\[\s*OH\^?-\s*\]`);
    if (fixed && Number.isFinite(H) && !near(H, h, 0.06) && !tens(H, h) || fixed && Number.isFinite(O) && !near(O, oh, 0.06) && !tens(O, oh)) { put(i, say!); continue; }
    // The root forgotten is a power of ten away.
    if (fixed && K && (Number.isFinite(H) && Math.abs(Math.log10(H / h)) > 0.9 || Number.isFinite(O) && Math.abs(Math.log10(O / oh)) > 0.9)) { put(i, say!); continue; }
    // After the dilution the first [H₃O⁺] is of the past.
    if (!fixed && /αραι|προσθετ|προσθεσ|αναμ|μεχρι|εξουδετ|ογκομετρ|διαλυουμε|διαβιβ/.test(b) && /(?<!\p{L})(?:μετ[άα]|τελικ[άαόο])(?!\p{L})|(?<!\p{L})[cC][₂2'′τ]|αρα[ίι]ω|ανάμ[ειί]|εξουδετ[έε]ρ/iu.test(t)) { h = NaN; oh = NaN; }
    if (!fixed) { if (Number.isFinite(H)) { h = H; oh = NaN; } if (Number.isFinite(O)) { oh = O; h = NaN; } }
    const p = at(String.raw`(?<!\p{L})pH`), want = h > 0 ? -Math.log10(h) : oh > 0 ? 14 + Math.log10(oh) : NaN;
    if (Number.isFinite(p) && Number.isFinite(want)) {
      if (Math.abs(p - want) > 0.12) put(i, fixed && say && Math.abs(p - (14 - want)) > 0.12 ? say : ['Το pH βγαίνει από την $[H_3O^+]$: $pH=-\\log[H_3O^+]$. Από την $[OH^-]$ βγαίνει το **pOH**, και μετά $pH=14-pOH$.', 'pH comes from $[H_3O^+]$: $pH=-\\log[H_3O^+]$. $[OH^-]$ gives **pOH**, and then $pH=14-pOH$.']); else good.add(i);
    }
  }
  return { bad, good };
}
