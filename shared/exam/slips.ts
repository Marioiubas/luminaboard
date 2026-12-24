/**
 * What probably went wrong in a wrong answer.
 *
 * First the mistakes the question itself names: each comes with the answer it leads to, worked out
 * from the question's own numbers. Then what can be seen from the two answers alone: the opposite
 * sign, a power of ten, a square bracket in place of a round one. What is said there is always true
 * of the two answers; only the reason is a guess, and is worded as one.
 */
import { parseMath, variablesIn } from '../math/equivalence';
import { numberOf } from '../math/study';
import { inDegrees, joined, nearEnd, readNumber, readSet, sameFormula, sameNumber, sameSet, wholeSet, type Span } from './answers';

/** The answer a mistake leads to, and what to say to whoever gives it. */
export type Slip<T> = [gives: T, say: string];

const near = (a: number, b: number, tol = 0) => Math.abs(a - b) <= Math.max(1e-9, Math.max(tol, 0.005) * Math.abs(b));

/** Slips that tell something: a finite answer, unlike the right one and unlike the slips before. */
export function usable(slips: Slip<number>[] | undefined, right: number, tol = 0): Slip<number>[] {
  const out: Slip<number>[] = [];
  for (const s of slips ?? []) if (Number.isFinite(s[0]) && !near(s[0], right, 2 * tol) && !out.some((o) => near(s[0], o[0], tol))) out.push(s);
  return out;
}

const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const times = (k: number) => (k <= 4 ? String(10 ** k).replace(/(\d)(?=(\d{3})+$)/g, '$1.') : `10${[...String(k)].map((d) => UP[Number(d)]).join('')}`);
const shown = (v: number) => String(Number(v.toFixed(4)) + 0).replace('.', ',').replace('-', '−');

function plainNumber(got: number, want: number, unit: string | undefined, decimals: boolean): string | null {
  if (!Number.isFinite(got) || !Number.isFinite(want)) return got === -want ? 'Το πρόσημο είναι αντίθετο.' : null;
  if (want !== 0 && near(got, -want)) return 'Βρήκατε τον αντίθετο αριθμό: ελέγξτε τα πρόσημα.';
  if (unit && /^(?:K|°C)$/.test(unit) && near(Math.abs(got - want), 273, 0.002)) return 'Μπερδεύτηκαν οι βαθμοί Κελσίου με τα Κέλβιν: διαφέρουν κατά 273.';
  if (want === 0 || got === 0) return null;
  const q = got / want;
  const power = Math.round(Math.log10(Math.abs(q)));
  if (power !== 0 && near(q, 10 ** power)) {
    if (unit === '%' && power === -2) return 'Γράψατε το ποσοστό ως δεκαδικό αριθμό: θέλει ακόμη επί 100.';
    return `Η απάντησή σας είναι ${times(Math.abs(power))} φορές ${power > 0 ? 'μεγαλύτερη' : 'μικρότερη'} από τη σωστή: ελέγξτε ${unit ? 'τις μετατροπές μονάδων και ' : ''}τις δυνάμεις του 10.`;
  }
  if (unit && /m\/s|km\/h/.test(unit) && (near(q, 3.6) || near(q, 1 / 3.6))) return 'Λείπει η μετατροπή ανάμεσα σε m/s και km/h: 1 m/s = 3,6 km/h.';
  if (unit && /^(?:s|min|h|λεπτά|ώρες|m\/s|W|A)$/.test(unit) && (near(q, 60) || near(q, 1 / 60) || near(q, 3600) || near(q, 1 / 3600))) return 'Ελέγξτε τη μετατροπή του χρόνου: 1 h = 60 min = 3600 s.';
  // Among small whole numbers everything is the double or the square of something.
  const small = !unit && Number.isInteger(got) && Number.isInteger(want) && Math.abs(want) <= 12;
  if (!small) {
    if (near(q, 2)) return 'Βρήκατε το διπλάσιο από το σωστό: ίσως ξεχάστηκε ένα ½ ή κάτι μετρήθηκε δύο φορές.';
    if (near(q, 0.5)) return 'Βρήκατε το μισό από το σωστό: ίσως μπήκε ένα ½ που δεν χρειάζεται ή ξεχάστηκε ένα 2.';
    if (want > 0 && got > 0 && !near(want, 1, 0.05)) {
      if (near(got, want * want)) return 'Βρήκατε το τετράγωνο του σωστού: ίσως ξεχάστηκε η ρίζα στο τέλος.';
      if (near(got * got, want)) return 'Βρήκατε τη ρίζα του σωστού: ίσως μπήκε ρίζα που δεν χρειάζεται ή ξεχάστηκε ένα τετράγωνο.';
      if (near(got * want, 1)) return 'Βρήκατε τον αντίστροφο αριθμό: η διαίρεση έγινε ανάποδα.';
    }
  }
  if (Math.abs(q - 1) <= 0.03 && (decimals || !Number.isInteger(want))) return 'Είστε πολύ κοντά: ίσως στρογγυλέψατε νωρίς. Κρατήστε περισσότερα δεκαδικά στις ενδιάμεσες πράξεις.';
  return null;
}

export function numberSlip(text: string, key: { v: number; tol: number; slips?: Slip<number>[] }, unit: string | undefined, units: string[]): string | null {
  const got = readNumber(text, units);
  if (got === null) return null;
  const named = key.slips?.find((s) => sameNumber(text, s[0], Math.max(key.tol, 0.005), units));
  return named?.[1] ?? plainNumber(got, key.v, unit, /[.,]\d/.test(text));
}

/* ---------- Sets ---------- */

const same = (a: Span[], b: Span[]) => a.length === b.length && a.every((s, i) => nearEnd(s[0], b[i][0]) && nearEnd(s[1], b[i][1]));
/** What a set leaves out, without a word about the ends. */
const rest = (set: Span[]): Span[] => {
  const out: Span[] = [];
  let from = -Infinity;
  for (const s of set) { if (s[0] > from) out.push([from, s[0], false, false]); from = Math.max(from, s[1]); }
  if (from < Infinity) out.push([from, Infinity, false, false]);
  return out;
};
/** Pieces that touch are one. */
const merged = (set: Span[]): Span[] => joined(set.map((s) => [s[0], s[1], true, true] as Span));

export function setSlip(text: string, key: { v: Span[]; loose: boolean; slips?: Slip<Span[]>[] }): string | null {
  const got = readSet(text);
  if (!got) return null;
  const named = key.slips?.find((s) => sameSet(text, s[0], key.loose));
  if (named) return named[1];
  const want = wholeSet(key.v);
  if (!want.length) return got.length ? 'Καμία τιμή δεν ικανοποιεί αυτό που ζητείται: δοκιμάστε έναν αριθμό από το σύνολο που γράψατε.' : null;
  if (!got.length) return 'Υπάρχουν τιμές που το ικανοποιούν: δοκιμάστε έναν αριθμό από τη σωστή απάντηση.';
  if (!key.loose && same(got, want)) return 'Τα άκρα είναι σωστά, οι αγκύλες όχι: γράφουμε «[» ή «]» όταν το άκρο ανήκει στο σύνολο και παρένθεση όταν δεν ανήκει.';
  if (got.length < want.length && same(merged(got), merged(want))) {
    const inner = want.slice(1).map((s) => s[0]).filter((x) => !got.some((g) => nearEnd(g[0], x)));
    return key.loose ? `Τα διαστήματα γράφονται χωριστά: στο ${inner.map(shown).join(' και στο ')} διακόπτονται.` : `Έπρεπε να εξαιρεθεί το ${inner.map(shown).join(' και το ')}.`;
  }
  if (got.length > want.length && same(merged(got), merged(want))) return 'Εξαιρέσατε σημείο που ανήκει στο σύνολο.';
  if (same(got, rest(want))) return 'Βρήκατε ακριβώς όσα έπρεπε να μείνουν έξω: κάπου άλλαξε η φορά της ανίσωσης ή ένα πρόσημο.';
  if (same(got, want.map((s): Span => [-s[1], -s[0], false, false]).reverse())) return 'Τα άκρα βγήκαν με αντίθετο πρόσημο.';
  const inside = (a: Span[], b: Span[]) => a.every((s) => b.some((t) => same([s], [t])));
  if (inside(got, want)) return 'Σωστό ως εδώ, αλλά λείπει ένα κομμάτι της απάντησης.';
  if (inside(want, got)) return 'Η σωστή απάντηση είναι μέσα σε αυτό που γράψατε, αλλά γράψατε και κάτι που δεν ισχύει.';
  return null;
}

/* ---------- Formulas ---------- */

const AT = [0.37, 0.71, 1.3, 1.9, 2.6, 3.7];

export function formulaSlip(text: string, key: { src: string; slips?: Slip<string>[] }): string | null {
  const named = key.slips?.find((s) => sameFormula(text, s[0]).same === true);
  if (named) return named[1];
  if (sameFormula(text, `-(${key.src})`).same === true) return 'Βρήκατε την αντίθετη παράσταση: ελέγξτε τα πρόσημα.';
  try {
    const said = text.normalize('NFC').split('=').pop()!.replace(/χ/g, 'x').replace(/[−–]/g, '-');
    const a = parseMath(said), b = parseMath(key.src);
    const names = new Set([...variablesIn(a), ...variablesIn(b)]);
    if (names.size !== 1) return null;
    const pairs = AT.map((x) => [numberOf(a, x), numberOf(b, x)]).filter((p) => p.every(Number.isFinite));
    if (pairs.length < 4) return null;
    const gap = pairs[0][0] - pairs[0][1];
    if (pairs.every(([p, q]) => near(p - q, gap, 1e-6))) return 'Διαφέρει από τη σωστή μόνο κατά έναν σταθερό αριθμό: ελέγξτε τον σταθερό όρο.';
    const by = pairs[0][0] / pairs[0][1];
    if (by && Number.isFinite(by) && pairs.every(([p, q]) => near(p / q, by, 1e-6))) return `Είναι η σωστή παράσταση πολλαπλασιασμένη με ${shown(by)}: ελέγξτε τους συντελεστές.`;
  } catch { /* Not an expression we can work out. */ }
  return null;
}

/* ---------- Several numbers ---------- */

export function numbersSlip(got: number[], want: number[]): string | null {
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b).join(' ');
  if (sorted(got) === sorted(want)) return 'Οι αριθμοί είναι σωστοί, αλλά όχι με τη σειρά που ζητείται.';
  if (got.length < want.length && got.every((g, i) => g === want[i])) return `Σωστά ως εδώ, αλλά λείπουν ${want.length - got.length === 1 ? 'ένας αριθμός' : `${want.length - got.length} αριθμοί`}.`;
  if (got.length > want.length && want.every((w, i) => w === got[i])) return 'Γράψατε περισσότερους αριθμούς από όσους χρειάζονται.';
  const first = got.findIndex((g, i) => g !== want[i]);
  return first > 0 ? `Σωστά ως τον ${first}ο αριθμό: το λάθος είναι στον επόμενο.` : null;
}

/* ---------- Right, but not written so at school ---------- */

const common = (a: number, b: number): number => (b ? common(b, a % b) : a);

/** The marks stay; the next examiner may be stricter. */
export function notation(kind: 'number' | 'set', text: string, units: string[] = []): string | null {
  if (kind === 'set') {
    const odd = new Set<'infinity' | 'and'>();
    readSet(text, odd);
    if (odd.has('infinity')) return 'Στο άπειρο η παρένθεση μένει πάντα ανοικτή: γράφουμε +∞) και (−∞, ποτέ αγκύλη.';
    if (odd.has('and')) return 'Κανένας αριθμός δεν ικανοποιεί και τις δύο ανισώσεις μαζί: ανάμεσά τους γράφουμε «ή», όχι «και».';
    return null;
  }
  const degrees = inDegrees(text);
  if (degrees && readNumber(text, units) !== readNumber(degrees, units)) return 'Στις μοίρες γράφουμε και το σύμβολο: ημ30°. Χωρίς αυτό εννοούνται ακτίνια.';
  const f = /^(?:[\p{L}₀-₉0-9]{1,6}\s*=\s*)?[-−]?\s*(\d{1,6})\s*\/\s*(\d{1,6})$/u.exec(text.trim());
  const by = f ? common(Number(f[1]), Number(f[2])) : 1;
  if (f && by > 1) { const [a, b] = [Number(f[1]) / by, Number(f[2]) / by]; return `Το κλάσμα απλοποιείται: ${/^[^\d]*[-−]/.test(text) ? '−' : ''}${b === 1 ? a : `${a}/${b}`}.`; }
  return null;
}
