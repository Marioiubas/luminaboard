import { GlossaError, parseGlossa, runGlossa, type Expr, type GlossaResult, type Stmt, type Unit } from '../../shared/lab/glossa';
import type { GlossaKey } from '../../shared/exam/review';
import { glossaTask, type GlossaMark, type GlossaUse } from '../../shared/lab/glossaTasks';

/**
 * Marks a program in ΓΛΩΣΣΑ. It is run on values the student does not see, next to a solution of
 * ours, and what both write is compared. No AI is involved.
 */
type Note = { el: string; en: string };
export interface JudgeCase { input: string[]; note: Note }
interface Secret { solution: string; cases: JudgeCase[]; more: (r: Rng) => string[] }
type Rng = { int: (a: number, b: number) => number; pick: <T>(xs: T[]) => T; many: (n: number, a: number, b: number) => string[] };

function rng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a: number, b: number) => a + Math.floor(next() * (b - a + 1));
  return { int, pick: (xs) => xs[int(0, xs.length - 1)], many: (n, a, b) => Array.from({ length: n }, () => String(int(a, b))) };
}

const c = (el: string, en: string, ...input: Array<string | number>): JudgeCase => ({ note: { el, en }, input: input.map(String) });
const main = (name: string, vars: string, body: string) => `ΠΡΟΓΡΑΜΜΑ ${name}\nΜΕΤΑΒΛΗΤΕΣ\n${vars}\nΑΡΧΗ\n${body}\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;
const readArray = (a: string, n: number) => `ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ ${n}\nΔΙΑΒΑΣΕ ${a}[i]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\n`;
const NAMES = ['Άννα', 'Νίκος', 'Ελένη', 'Πέτρος', 'Σοφία', 'Γιώργος', 'Δέσποινα', 'Μιχάλης', 'Ιωάννα', 'Στέλιος'];

const SECRETS: Record<string, Secret> = {
  vat: {
    solution: main('Λ', 'ΠΡΑΓΜΑΤΙΚΕΣ: τ\nΑΚΕΡΑΙΕΣ: ν', 'ΔΙΑΒΑΣΕ τ, ν\nΓΡΑΨΕ τ * ν * 1.24'),
    cases: [c('τιμή με δεκαδικά', 'a price with decimals', '2.5', 4), c('κανένα τεμάχιο', 'no pieces', 8, 0)],
    more: (r) => [String(r.int(1, 999) / 10), String(r.int(1, 30))],
  },
  clock: {
    solution: main('Δ', 'ΑΚΕΡΑΙΕΣ: δ', 'ΔΙΑΒΑΣΕ δ\nΓΡΑΨΕ δ DIV 3600, δ MOD 3600 DIV 60, δ MOD 60'),
    cases: [c('λιγότερο από ένα λεπτό', 'less than a minute', 59), c('ακριβώς μία ώρα', 'exactly one hour', 3600), c('μηδέν', 'zero', 0)],
    more: (r) => [String(r.int(61, 90000))],
  },
  pass: {
    solution: main('Β', 'ΠΡΑΓΜΑΤΙΚΕΣ: α, β', "ΔΙΑΒΑΣΕ α, β\nΑΝ (α + β) / 2 >= 10 ΤΟΤΕ\nΓΡΑΨΕ 'ΠΕΡΝΑ'\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'ΔΕΝ ΠΕΡΝΑ'\nΤΕΛΟΣ_ΑΝ"),
    cases: [c('μέσος όρος ακριβώς 10', 'an average of exactly 10', 8, 12), c('λίγο κάτω από το 10', 'just under 10', '9.5', '10.4'), c('ο ένας βαθμός κάτω από 10', 'one mark under 10', 5, 18)],
    more: (r) => [String(r.int(0, 40) / 2), String(r.int(0, 40) / 2)],
  },
  water: {
    solution: main('Ν', 'ΠΡΑΓΜΑΤΙΚΕΣ: κ', 'ΔΙΑΒΑΣΕ κ\nΑΝ κ <= 10 ΤΟΤΕ\nΓΡΑΨΕ κ * 0.5\nΑΛΛΙΩΣ_ΑΝ κ <= 30 ΤΟΤΕ\nΓΡΑΨΕ 5 + (κ - 10) * 0.8\nΑΛΛΙΩΣ\nΓΡΑΨΕ 21 + (κ - 30) * 1.2\nΤΕΛΟΣ_ΑΝ'),
    cases: [c('μόνο η πρώτη κλίμακα', 'only the first step', 6), c('ακριβώς 10 κυβικά', 'exactly 10', 10), c('ακριβώς 30 κυβικά', 'exactly 30', 30), c('και η τρίτη κλίμακα', 'the third step too', 42), c('καθόλου νερό', 'no water', 0)],
    more: (r) => [String(r.int(1, 1200) / 20)],
  },
  season: {
    solution: main('Ε', 'ΑΚΕΡΑΙΕΣ: μ', "ΔΙΑΒΑΣΕ μ\nΕΠΙΛΕΞΕ μ\nΠΕΡΙΠΤΩΣΗ 12, 1, 2\nΓΡΑΨΕ 'ΧΕΙΜΩΝΑΣ'\nΠΕΡΙΠΤΩΣΗ 3..5\nΓΡΑΨΕ 'ΑΝΟΙΞΗ'\nΠΕΡΙΠΤΩΣΗ 6..8\nΓΡΑΨΕ 'ΚΑΛΟΚΑΙΡΙ'\nΠΕΡΙΠΤΩΣΗ 9..11\nΓΡΑΨΕ 'ΦΘΙΝΟΠΩΡΟ'\nΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ\nΓΡΑΨΕ 'ΛΑΘΟΣ'\nΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ"),
    cases: [c('Δεκέμβριος', 'December', 12), c('Ιανουάριος', 'January', 1), c('τέλος εποχής', 'the end of a season', 8), c('αρχή εποχής', 'the start of a season', 9), c('μήνας που δεν υπάρχει', 'a month that does not exist', 13), c('μηδέν', 'zero', 0)],
    more: (r) => [String(r.int(2, 11))],
  },
  mean: {
    solution: main('Μ', 'ΠΡΑΓΜΑΤΙΚΕΣ: χ, σ\nΑΚΕΡΑΙΕΣ: ν', "σ <- 0\nν <- 0\nΔΙΑΒΑΣΕ χ\nΟΣΟ χ <> 0 ΕΠΑΝΑΛΑΒΕ\nσ <- σ + χ\nν <- ν + 1\nΔΙΑΒΑΣΕ χ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΑΝ ν = 0 ΤΟΤΕ\nΓΡΑΨΕ 'ΚΑΝΕΝΑΣ'\nΑΛΛΙΩΣ\nΓΡΑΨΕ ν, σ / ν\nΤΕΛΟΣ_ΑΝ"),
    cases: [c('δίνεται αμέσως 0', '0 straight away', 0), c('μόνο ένας αριθμός', 'only one number', 7, 0), c('μέσος όρος με δεκαδικά', 'an average with decimals', 1, 2, 0)],
    more: (r) => [...r.many(r.int(3, 9), 1, 20), '0'],
  },
  digits: {
    solution: main('Ψ', 'ΑΚΕΡΑΙΕΣ: ν, σ', 'ΔΙΑΒΑΣΕ ν\nσ <- 0\nΟΣΟ ν > 0 ΕΠΑΝΑΛΑΒΕ\nσ <- σ + ν MOD 10\nν <- ν DIV 10\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ σ'),
    cases: [c('ένα ψηφίο', 'one digit', 7), c('μηδέν', 'zero', 0), c('μηδενικά στο τέλος', 'zeros at the end', 9000), c('πολλά ψηφία', 'many digits', 98765432)],
    more: (r) => [String(r.int(10, 999999))],
  },
  valid: {
    solution: main('Ε', 'ΑΚΕΡΑΙΕΣ: β, λ', 'λ <- -1\nΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ\nΔΙΑΒΑΣΕ β\nλ <- λ + 1\nΜΕΧΡΙΣ_ΟΤΟΥ β >= 0 ΚΑΙ β <= 20\nΓΡΑΨΕ β, λ'),
    cases: [c('σωστός με την πρώτη', 'valid the first time', 14), c('ο μικρότερος έγκυρος', 'the smallest valid mark', -1, 0), c('ο μεγαλύτερος έγκυρος', 'the largest valid mark', 21, 20)],
    more: (r) => [...Array.from({ length: r.int(1, 5) }, () => String(r.pick([-1, 1]) * r.int(21, 60))), String(r.int(1, 19))],
  },
  rewrite: {
    solution: main('Μ', 'ΑΚΕΡΑΙΕΣ: α, β, i, σ', 'ΔΙΑΒΑΣΕ α, β\nσ <- 0\ni <- β\nΟΣΟ i >= α ΕΠΑΝΑΛΑΒΕ\nΓΡΑΨΕ i\nσ <- σ + i\ni <- i - 2\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ σ'),
    cases: [c('καμία επανάληψη', 'no repetition at all', 5, 2), c('ακριβώς μία επανάληψη', 'exactly one repetition', 4, 4), c('το βήμα προσπερνά το α', 'the step jumps over α', 2, 9)],
    more: (r) => { const a = r.int(-8, 8); return [String(a), String(a + r.int(1, 14))]; },
  },
  max: {
    solution: main('Μ', 'ΑΚΕΡΑΙΕΣ: Α[8], i, θ', `${readArray('Α', 8)}θ <- 1\nΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 8\nΑΝ Α[i] > Α[θ] ΤΟΤΕ\nθ <- i\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ Α[θ], θ`),
    cases: [c('όλοι αρνητικοί', 'all negative', -5, -9, -3, -8, -7, -4, -6, -10), c('το μέγιστο στην αρχή', 'the largest comes first', 30, 1, 2, 3, 4, 5, 6, 7), c('το μέγιστο στο τέλος', 'the largest comes last', 1, 2, 3, 4, 5, 6, 7, 30), c('όλοι ίσοι', 'all equal', 6, 6, 6, 6, 6, 6, 6, 6)],
    more: (r) => r.many(8, -50, 50),
  },
  above: {
    solution: main('Θ', 'ΠΡΑΓΜΑΤΙΚΕΣ: Θ[7], σ\nΑΚΕΡΑΙΕΣ: i, π', `${readArray('Θ', 7)}σ <- 0\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 7\nσ <- σ + Θ[i]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nσ <- σ / 7\nπ <- 0\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 7\nΑΝ Θ[i] > σ ΤΟΤΕ\nπ <- π + 1\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ σ, π`),
    cases: [c('όλες ίσες', 'all equal', 12, 12, 12, 12, 12, 12, 12), c('κάτω από το μηδέν', 'below zero', -3, -1, -2, 0, -5, -4, -6), c('μία πολύ ζεστή ημέρα', 'one very hot day', 10, 10, 10, 10, 10, 10, 38)],
    more: (r) => Array.from({ length: 7 }, () => String(r.int(-80, 380) / 10)),
  },
  find: {
    solution: main('Α', 'ΧΑΡΑΚΤΗΡΕΣ: ΟΝ[6], κ\nΑΚΕΡΑΙΕΣ: i, θ', `${readArray('ΟΝ', 6)}ΔΙΑΒΑΣΕ κ\nθ <- 0\ni <- 1\nΟΣΟ i <= 6 ΚΑΙ θ = 0 ΕΠΑΝΑΛΑΒΕ\nΑΝ ΟΝ[i] = κ ΤΟΤΕ\nθ <- i\nΤΕΛΟΣ_ΑΝ\ni <- i + 1\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΑΝ θ > 0 ΤΟΤΕ\nΓΡΑΨΕ θ\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'ΔΕΝ ΥΠΑΡΧΕΙ'\nΤΕΛΟΣ_ΑΝ`),
    cases: [c('δεν υπάρχει', 'not there', ...NAMES.slice(0, 6), 'Θωμάς'), c('υπάρχει δύο φορές', 'there twice', 'Άννα', 'Νίκος', 'Άννα', 'Νίκος', 'Εύα', 'Εύα', 'Νίκος'), c('στην τελευταία θέση', 'in the last position', ...NAMES.slice(0, 6), 'Γιώργος'), c('στην πρώτη θέση', 'in the first position', ...NAMES.slice(0, 6), 'Άννα')],
    more: (r) => { const from = r.int(0, 4); const n = NAMES.slice(from, from + 6); return [...n, r.pick(n)]; },
  },
  sort: {
    solution: main('Τ', 'ΑΚΕΡΑΙΕΣ: Α[6], i, j, β', `${readArray('Α', 6)}ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 6\nΓΙΑ j ΑΠΟ 6 ΜΕΧΡΙ i ΜΕ_ΒΗΜΑ -1\nΑΝ Α[j-1] < Α[j] ΤΟΤΕ\nβ <- Α[j-1]\nΑ[j-1] <- Α[j]\nΑ[j] <- β\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 6\nΓΡΑΨΕ Α[i]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ`),
    cases: [c('ήδη ταξινομημένος ανάποδα', 'sorted the other way', 1, 2, 3, 4, 5, 6), c('με ίσες τιμές', 'with equal values', 4, 4, 1, 9, 1, 4), c('με αρνητικούς', 'with negative numbers', -3, 0, -7, 5, 2, -1)],
    more: (r) => r.many(6, -99, 99),
  },
  names: {
    solution: main('Ν', 'ΧΑΡΑΚΤΗΡΕΣ: ΟΝ[5]\nΠΡΑΓΜΑΤΙΚΕΣ: ΕΠ[5]\nΑΚΕΡΑΙΕΣ: i, θ', 'ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 5\nΔΙΑΒΑΣΕ ΟΝ[i], ΕΠ[i]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nθ <- 1\nΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 5\nΑΝ ΕΠ[i] > ΕΠ[θ] ΤΟΤΕ\nθ <- i\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ ΟΝ[θ]'),
    cases: [c('νικητής ο πρώτος', 'the first one wins', 'Άννα', 8, 'Νίκος', 7, 'Εύα', 6, 'Ηλίας', 5, 'Ρένα', 4), c('νικητής ο τελευταίος', 'the last one wins', 'Άννα', 4, 'Νίκος', 5, 'Εύα', 6, 'Ηλίας', 7, 'Ρένα', 8)],
    more: (r) => { const best = r.int(0, 4); return NAMES.slice(0, 5).flatMap((n, i) => [n, String(i === best ? 9 : r.int(500, 890) / 100)]); },
  },
  rows: {
    solution: main('Γ', 'ΑΚΕΡΑΙΕΣ: Α[3,4], i, j, σ, μ, θ', 'ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 3\nΓΙΑ j ΑΠΟ 1 ΜΕΧΡΙ 4\nΔΙΑΒΑΣΕ Α[i,j]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nθ <- 0\nμ <- 0\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 3\nσ <- 0\nΓΙΑ j ΑΠΟ 1 ΜΕΧΡΙ 4\nσ <- σ + Α[i,j]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ σ\nΑΝ θ = 0 Η σ > μ ΤΟΤΕ\nμ <- σ\nθ <- i\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ θ'),
    cases: [c('όλα αρνητικά', 'all negative', -1, -2, -3, -4, -5, -6, -7, -8, -9, -9, -9, -9), c('μεγαλύτερη η τελευταία', 'the last one is largest', 0, 0, 0, 1, 2, 2, 2, 2, 5, 5, 5, 5)],
    more: (r) => { const best = r.int(0, 2); return [0, 1, 2].flatMap((i) => r.many(4, i === best ? 40 : -20, i === best ? 60 : 30)); },
  },
  stack: {
    solution: main('Σ', 'ΑΚΕΡΑΙΕΣ: Σ[20], κ, χ', "κ <- 0\nΔΙΑΒΑΣΕ χ\nΟΣΟ χ <> 0 ΕΠΑΝΑΛΑΒΕ\nΑΝ χ > 0 ΤΟΤΕ\nκ <- κ + 1\nΣ[κ] <- χ\nΑΛΛΙΩΣ_ΑΝ κ = 0 ΤΟΤΕ\nΓΡΑΨΕ 'ΑΔΕΙΑ'\nΑΛΛΙΩΣ\nΓΡΑΨΕ Σ[κ]\nκ <- κ - 1\nΤΕΛΟΣ_ΑΝ\nΔΙΑΒΑΣΕ χ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ"),
    cases: [c('απώθηση από άδεια στοίβα', 'popping an empty stack', -1, 4, -1, 0), c('γεμίζει και αδειάζει', 'fills up and empties', 1, 2, 3, -1, -1, -1, 0), c('ώθηση μετά το άδειασμα', 'pushing after it emptied', 6, -1, -1, 7, -1, 0)],
    more: (r) => [...Array.from({ length: 14 }, () => String(r.int(0, 9) < 5 ? r.int(1, 90) : -1)), '-1', '0'],
  },
  gcd: {
    solution: `${main('Δ', 'ΑΚΕΡΑΙΕΣ: α, β', 'ΔΙΑΒΑΣΕ α, β\nΓΡΑΨΕ ΜΚΔ(α, β)')}\nΣΥΝΑΡΤΗΣΗ ΜΚΔ(χ, ψ): ΑΚΕΡΑΙΑ\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: χ, ψ, υ\nΑΡΧΗ\nΟΣΟ ψ <> 0 ΕΠΑΝΑΛΑΒΕ\nυ <- χ MOD ψ\nχ <- ψ\nψ <- υ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΜΚΔ <- χ\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ`,
    cases: [c('ο ένας διαιρεί τον άλλον', 'one divides the other', 7, 42), c('πρώτοι μεταξύ τους', 'nothing in common', 35, 64), c('ίσοι αριθμοί', 'equal numbers', 15, 15), c('ο πρώτος μεγαλύτερος', 'the first is larger', 84, 36)],
    more: (r) => { const g = r.int(2, 12); return [String(g * r.int(1, 25)), String(g * r.int(1, 25))]; },
  },
  minmax: {
    solution: `${main('Α', 'ΑΚΕΡΑΙΕΣ: Α[5], i, μ, λ', `${readArray('Α', 5)}ΚΑΛΕΣΕ Ακρα(Α, μ, λ)\nΓΡΑΨΕ μ, λ`)}\nΔΙΑΔΙΚΑΣΙΑ Ακρα(Π, ε, μ)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Π[5], ε, μ, i\nΑΡΧΗ\nε <- Π[1]\nμ <- Π[1]\nΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 5\nΑΝ Π[i] < ε ΤΟΤΕ\nε <- Π[i]\nΤΕΛΟΣ_ΑΝ\nΑΝ Π[i] > μ ΤΟΤΕ\nμ <- Π[i]\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`,
    cases: [c('όλοι θετικοί', 'all positive', 8, 3, 5, 9, 4), c('όλοι αρνητικοί', 'all negative', -8, -3, -5, -9, -4), c('όλοι ίσοι', 'all equal', 2, 2, 2, 2, 2)],
    more: (r) => r.many(5, -99, 99),
  },
};

export const judgeSecrets = SECRETS;

/** Every set of values for a task: the example, the corners, then ones made for this try. */
export function judgeCases(id: string, seed: number): JudgeCase[] {
  const t = glossaTask(id)!;
  const s = SECRETS[id];
  const r = rng(seed);
  return [
    { input: t.sample.input, note: { el: 'το παράδειγμα', en: 'the example' } },
    ...s.cases,
    ...Array.from({ length: 4 }, () => ({ input: s.more(r), note: { el: 'τυχαίες τιμές', en: 'random values' } })),
  ];
}

/* ---------- Comparing what was written ---------- */

const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^\p{L}\p{N}.\-+]+/gu, ' ').trim();
const asNumber = (s: string): number | null => (/^[-+]?\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : null);

/** The program's answer without its decoration: «Μέσος όρος:» in front of a value is not part of it. */
function answer(res: GlossaResult, words: string[]): string[] {
  const out: string[] = [];
  for (const line of res.written) {
    for (const p of line) {
      const f = flat(p.v);
      if (!p.literal) out.push(p.v);
      else {
        // The longest first: «ΔΕΝ ΠΕΡΝΑ» also contains «ΠΕΡΝΑ».
        const w = words.find((x) => ` ${f} `.includes(` ${x} `));
        if (w) out.push(w);
      }
    }
  }
  return out;
}

const same = (a: string, b: string): boolean => {
  const x = asNumber(a);
  const y = asNumber(b);
  if (x !== null && y !== null) return Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y));
  return flat(a) === flat(b);
};

/* ---------- What a program is made of ---------- */

export function glossaUses(units: Unit[]): Set<GlossaUse> {
  const out = new Set<GlossaUse>();
  const called = new Set<string>();
  const expr = (e: Expr): void => {
    if (e.k === 'call') { called.add(e.name); e.args.forEach(expr); }
    else if (e.k === 'un') expr(e.a);
    else if (e.k === 'bin') { expr(e.a); expr(e.b); }
    else if (e.k === 'var') { if (e.index.length) out.add('array'); e.index.forEach(expr); }
  };
  const walk = (body: Stmt[]): void => {
    for (const s of body) {
      switch (s.k) {
        case 'set': expr(s.to); expr(s.e); break;
        case 'read': s.to.forEach(expr); break;
        case 'write': s.e.forEach(expr); break;
        case 'if': s.arms.forEach((a) => { if (a.c) expr(a.c); walk(a.body); }); break;
        case 'select': out.add('select'); expr(s.e); s.arms.forEach((a) => { a.tests?.forEach((t) => { expr(t.a); if (t.b) expr(t.b); }); walk(a.body); }); break;
        case 'while': out.add('while'); expr(s.c); walk(s.body); break;
        case 'until': out.add('until'); expr(s.c); walk(s.body); break;
        case 'for': out.add('for'); expr(s.from); expr(s.to); if (s.by) expr(s.by); walk(s.body); break;
        case 'call': called.add(s.name); s.args.forEach(expr); break;
      }
    }
  };
  units.forEach((u) => walk(u.body));
  for (const u of units) if (u.kind !== 'program' && called.has(u.name)) out.add(u.kind);
  return out;
}

const wordsOf = (solution: string): string[] => [...new Set([...solution.matchAll(/'([^']*)'/g)].map((m) => flat(m[1])))].filter(Boolean).sort((a, b) => b.length - a.length);

/** Lines moved in under what they belong to, as the book prints them. */
function indented(code: string): string {
  let deep = 0;
  return code.split('\n').map((l) => {
    const word = l.trim();
    const inner = /^(ΑΛΛΙΩΣ|ΠΕΡΙΠΤΩΣΗ|ΑΡΧΗ$|ΜΕΤΑΒΛΗΤΕΣ|ΣΤΑΘΕΡΕΣ)/.test(word);
    if (/^(ΤΕΛΟΣ_|ΜΕΧΡΙΣ_ΟΤΟΥ)/.test(word) || inner) deep = Math.max(0, deep - 1);
    const out = '  '.repeat(deep) + word;
    if (/^(ΠΡΟΓΡΑΜΜΑ|ΔΙΑΔΙΚΑΣΙΑ|ΣΥΝΑΡΤΗΣΗ|ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ|ΕΠΙΛΕΞΕ|ΟΣΟ|ΓΙΑ)/.test(word) || (/^ΑΝ/.test(word) && /ΤΟΤΕ$/.test(word)) || inner) deep++;
    return out;
  }).join('\n');
}
/** Our solution and the values we chose, with what it writes: for a teacher who checks the question, never for a student. */
export function glossaKey(id: string): GlossaKey | null {
  const task = glossaTask(id), secret = Object.hasOwn(SECRETS, id) ? SECRETS[id] : undefined;
  if (!task || !secret) return null;
  return { solution: indented(secret.solution), cases: [{ note: { el: 'το παράδειγμα της εκφώνησης', en: 'the example in the question' }, input: task.sample.input }, ...secret.cases].map((c) => ({ note: c.note, input: c.input, output: runGlossa(secret.solution, c.input).output })) };
}

/** null when there is no such task. */
export function judgeGlossa(id: string, code: string, seed = Date.now() % 1e9): GlossaMark | null {
  const task = glossaTask(id);
  const secret = SECRETS[id];
  if (!task || !secret) return null;
  const all = judgeCases(id, seed);
  const mark: GlossaMark = { ok: false, passed: 0, total: all.length, cases: [] };
  let uses: Set<GlossaUse>;
  try {
    uses = glossaUses(parseGlossa(code));
  } catch (err) {
    if (err instanceof GlossaError) return { ...mark, problem: { kind: 'syntax', line: err.line, message: err.message } };
    if (err instanceof RangeError) return { ...mark, problem: { kind: 'runtime' } };
    throw err;
  }
  const words = wordsOf(secret.solution);
  for (const [i, one] of all.entries()) {
    const right = answer(runGlossa(secret.solution, one.input), words);
    const got = runGlossa(code, one.input);
    const wrote = answer(got, words);
    let problem: GlossaMark['problem'];
    if (got.error) problem = { kind: got.error.endless ? 'endless' : 'runtime', line: got.error.line, message: got.error.message };
    else if (got.needsInput) problem = { kind: 'input' };
    else {
      const k = right.findIndex((x, n) => n >= wrote.length || !same(x, wrote[n]));
      if (k >= 0) problem = { kind: k >= wrote.length ? 'missing' : 'wrong' };
      else if (wrote.length > right.length) problem = { kind: 'extra' };
      if (problem && got.taken < one.input.length) problem.unread = one.input.length - got.taken;
    }
    mark.cases.push({ ok: !problem, hidden: i > 0, note: one.note });
    if (!problem) mark.passed++;
    else {
      mark.problem ??= { ...problem, note: one.note, ...(i === 0 ? { wrote: got.output.slice(0, 20), expected: task.sample.output } : {}) };
      // It would only run into the same thing every time.
      if (problem.kind === 'endless') break;
    }
  }
  // The right answer in a way the question does not allow.
  if (!mark.problem) {
    const must = task.must?.find((u) => !uses.has(u));
    const not = task.mustNot?.find((u) => uses.has(u));
    if (must) mark.problem = { kind: 'must', use: must };
    else if (not) mark.problem = { kind: 'mustNot', use: not };
  }
  mark.ok = !mark.problem;
  return mark;
}
