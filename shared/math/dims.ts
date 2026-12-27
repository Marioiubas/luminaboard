import { chains, givens, level, numeral } from './formula';
import type { Sheet } from './common';

/**
 * Whether the units of a formula can come out at all. «B = μ₀NI» has no length in it and is no magnetic field, «K = ½mυ»
 * is a momentum, «V = n/V_m» is no volume. No law has to be known for this: only what each letter can be. A letter that
 * can be several things (T a period, a temperature or a force) is tried as each of them, and the line is wrong only when
 * nothing fits. One product or quotient of two letters or more is looked at, never a sum, and never a line with numbers
 * of the exercise in it: in «h = 5t²» the 5 has units of its own.
 */
type Dim = readonly [kg: number, m: number, s: number, A: number, K: number, mol: number];
const D = (kg = 0, m = 0, s = 0, A = 0, K = 0, mol = 0): Dim => [kg, m, s, A, K, mol];
const ONE = D(), KG = D(1), LEN = D(0, 1), SEC = D(0, 0, 1), SPEED = D(0, 1, -1), ACC = D(0, 1, -2), FORCE = D(1, 1, -2), JOULE = D(1, 2, -2), WATT = D(1, 2, -3), PASCAL = D(1, -1, -2), CHARGE = D(0, 0, 1, 1), VOLT = D(1, 2, -3, -1), AMPERE = D(0, 0, 0, 1), OHM = D(1, 2, -3, -2), FIELD = D(1, 1, -3, -1), TESLA = D(1, 0, -2, -1), FARAD = D(-1, -2, 4, 2), KELVIN = D(0, 0, 0, 0, 1), HERTZ = D(0, 0, -1), VOLUME = D(0, 3), AREA = D(0, 2), MOLE = D(0, 0, 0, 0, 0, 1), SPRING = D(1, 0, -2), DENSITY = D(1, -3), PUSH = D(1, 1, -1), INERTIA = D(1, 2), SPIN = D(1, 2, -1), WEBER = D(1, 2, -2, -1), HENRY = D(1, 2, -2, -2), MOLAR = D(0, -3, 0, 0, 0, 1), GRAMS = D(1, 0, 0, 0, 0, -1);
/** Everything a letter stands for in the school books. A letter that is not here makes the line unreadable. */
const CAN: Record<string, readonly Dim[]> = {
  m: [KG], M: [KG, FORCE, JOULE, GRAMS], v: [SPEED, VOLT, HERTZ, D(0, -3, -1, 0, 0, 1)], a: [ACC, LEN, ONE, D(0, 0, -2)], g: [ACC], t: [SEC], s: [LEN], x: [LEN, MOLAR], h: [LEN, SPIN], H: [LEN], d: [LEN], r: [LEN, OHM], R: [LEN, OHM, D(1, 2, -2, 0, -1, -1)], l: [LEN], ℓ: [LEN], λ: [LEN],
  F: [FORCE], N: [FORCE, ONE], w: [FORCE], T: [SEC, KELVIN, FORCE], μ: [ONE], k: [SPRING, D(1, 3, -4, -2), D(1, 2, -2, 0, -1), HERTZ, ONE], D: [SPRING], K: [JOULE, MOLAR], U: [JOULE], E: [JOULE, FIELD, VOLT], W: [JOULE, WATT], Q: [JOULE, CHARGE, D(0, 3, -1)], q: [CHARGE, JOULE], V: [VOLUME, VOLT, SPEED, D(0, 2, -2)], I: [AMPERE, INERTIA, D(1, 0, -3)], i: [AMPERE], C: [FARAD, MOLAR], c: [SPEED, D(0, 2, -2, 0, -1), MOLAR], B: [TESLA, FORCE], Φ: [WEBER], S: [AREA, LEN], A: [AREA, LEN, FORCE], f: [HERTZ], ω: [HERTZ], P: [WATT, PASCAL, PUSH], p: [PASCAL, PUSH], ρ: [DENSITY, D(1, 3, -3, -2)], n: [MOLE, D(0, -1), ONE], G: [D(-1, 3, -2)], L: [LEN, SPIN, HENRY], Π: [D(0, 3, -1), PASCAL], μ0: [D(1, 1, -2, -2)], ε0: [D(-1, -3, 4, 2)], Mr: [GRAMS], Vm: [D(0, 3, 0, 0, 0, -1)], NA: [D(0, 0, 0, 0, 0, -1)], Ar: [GRAMS],
};
/** What the exercise itself says a letter is. */
const GIVEN: Record<string, Dim> = { m: KG, l: LEN, t: SEC, v: SPEED, a: ACC, F: FORCE, E: JOULE, P: WATT, V: VOLT, I: AMPERE, R: OHM, q: CHARGE, B: TESLA, f: HERTZ, k: SPRING, n: MOLE, p: PASCAL, vol: VOLUME, S: AREA, ρ: DENSITY, C: FARAD, field: FIELD, ω: HERTZ, T: KELVIN };
const NAME = /^(μ0|ε0|Mr|Vm|NA|Ar|\p{L})(?:max|min|ολ|αρχ|τελ|πρ|μετ|ορ|κ|k|c|εν|επ|εξ|ελ|τρ|γων|cm|rms|[xyzLl]|[ABΓΔ]{1,2}|\d)?'*$/u;
const LETTER = /^(?:(?:μ0|ε0|Mr|Vm|NA|Ar|\p{L})(?:max|min|cm|γων|ολ|αρχ|τελ|πρ|μετ|ορ|εν|επ|κ|\d)?'?)(?=$|[^\p{Ll}\d]|\p{L})/u;
const POINT = /^[\p{Ll}VKUEFTN][ABΓΔ]{1,2}'?(?=$|[*/^)])/u;
interface Part { can: readonly Dim[]; power: number }
interface Product { parts: Part[]; letters: Set<string>; root: boolean }
/** One product: its letters with their powers, or null when something else is there. `tight`: 1/2gt² is 1/(2gt²); `point`: r_A is one letter. */
function product(side: string, tight: boolean, point: boolean, what: (n: string) => readonly Dim[] | null): Product | null {
  const whole = side.replace(/\s+/g, '').replace(/μ_?(?:s|σ|στ|κ|k|ολ)(?![\p{Ll}])/gu, 'μ').replace(/^-/, ''), under = /^√\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/.exec(whole), s = under ? under[1] : whole, parts: Part[] = [], letters = new Set<string>();
  let i = 0;
  const power = (): number => { const p = /^\^(?:\((-?\d)\)|(\d))/.exec(s.slice(i)); if (!p) return 1; i += p[0].length; return Number(p[1] ?? p[2]); };
  const walk = (inside: boolean, up: number): boolean => {
    let by = up;
    const next = () => { if (!tight) by = up; };
    while (i < s.length) {
      const c = s[i], rest = s.slice(i);
      if (c === ')') { if (!inside) return false; i++; return true; }
      if (c === '*') { i++; by = up; continue; }
      if (c === '/') { i++; by = -up; continue; }
      if (c === '(') { i++; const from = parts.length; if (!walk(true, by)) return false; const p = power(); for (let k = from; k < parts.length; k++) parts[k].power *= p; next(); continue; }
      if (c === 'π') { i++; continue; }
      const num = /^\d+(?:\.\d+)?/.exec(rest), turn = /^(?:sin|cos|tan)(?:\([^()]*\)|ωt|\d*[φθωa])/u.exec(rest);
      if (num) { if (![1, 2, 3, 4, 8].includes(Number(num[0]))) return false; i += num[0].length; next(); continue; }
      if (turn) { i += turn[0].length; next(); continue; }
      const n = (point ? POINT.exec(rest) : null) ?? LETTER.exec(rest), can = n ? what(n[0]) : null;
      if (!n || !can) return false;
      i += n[0].length; letters.add(n[0]);
      parts.push({ can, power: by * power() });
      next();
    }
    return !inside;
  };
  return walk(false, 1) && parts.length ? { parts, letters, root: Boolean(under) } : null;
}
/** Every unit the product can have. */
function units(parts: Part[]): Set<string> | null {
  let all: number[][] = [[0, 0, 0, 0, 0, 0]];
  for (const p of parts) { all = all.flatMap((a) => p.can.map((d) => a.map((x, k) => x + p.power * d[k]))); if (all.length > 4000) return null; }
  return new Set(all.map((a) => a.map((x) => x + 0).join()));
}

/** Units are for physics: in geometry R, α, λ, E are only letters. */
const PHYSICS = /(?<!\p{L})(?:σωμα|μαζα|δυναμ|ταχυτητ|επιταχυνσ|τριβ|ελατηρι|ταλαντ|αατ|κρουσ|συγκρου|ορμη|φορτι|πυκνωτ|αντιστασ|αντιστατ|ρευμα|ταση|τασης|μαγνητ|πεδι|δορυφορ|βαρυτ|βαρος|αεριο|θερμοκρασ|θερμοτητ|φωτονι|φωτοηλ|ηλεκτρ|στροφορμ|ροπη|ροπων|φλεβ|πιεση|κιβωτι|βλημα|σφαιριδι|πλανητ|σωληνοειδ|πηνι|αγωγ|κυμα|κυματ|hz|ρευστ|εκτοξευ)/u, MATHS = /ριζες\s+τ|προοδο|τριγων|ευθεια(?:ς)?\s+(?:ε|παραλληλη|που)|ελλειψ|παραβολ|υπερβολ|εξαγωνο|μεσοκαθετ|ασυμπτωτ|τοπο|παραγωγισιμ|ολοκληρωμα|εξισωση\s+x|τομεα/u;

export function dims({ raw, q, lines, put }: Sheet): void {
  if (!PHYSICS.test(q) || MATHS.test(q) || /αναλογ|λογο|ποσες\s+φορες|πιθανοτ|συναρτησ/.test(q)) return;
  const known = new Map<string, Dim | null>();
  for (const g of givens(raw)) if (g.name) { const d = GIVEN[g.kind]; known.set(g.name, known.has(g.name) || !d ? null : d); }
  const what = (n: string): readonly Dim[] | null => {
    const base = NAME.exec(n)?.[1], can = base ? CAN[base] : undefined, g = known.get(n);
    return can ? (g && can.some((d) => d.join() === g.join()) ? [g] : can) : null;
  };
  for (const l of lines) for (const c of chains(level(l.t))) {
    const left = NAME.test(c.name) ? what(c.name) : null;
    if (!left || !/^(?:.*(?:[:,;(]|[\p{Ll}]{2,}))?$/u.test(c.sides[0].trim().slice(0, -c.name.length).trim())) continue;
    // Dx, Dt typed for Δx, Δt; words left between two formulas.
    if (/^D[a-z]/.test(c.name)) continue;
    for (const side of c.sides.slice(1)) {
      if (/(?:^|[^\p{L}])(?!sin|cos|tan|max|min|αρχ|τελ|μετ|γων|τρ)[\p{Ll}]{3,}/u.test(side) || /D[a-z]/.test(side)) break;
      // Once numbers are in, what is left are units; F_L is one letter with an index; k_μ = 10⁻⁷ has units nobody writes.
      if (/\d[\d.]*(?:\*10\^\(?-?\d+\)?)?\s*\p{L}+\s*(?:\/|\*|\s)\s*\p{L}/u.test(side) && /^\s*-?\d/.test(side) && numeral(side.replace(/\p{L}.*$/u, '')) || numeral(side)) break;
      if (/F[Llεκ]|√(?!\()|sqrt|log|ln|kμ|kM/.test(side)) continue;
      const ways = [[true, true], [true, false], [false, true], [false, false]].map(([tight, point]) => product(side, tight, point, what)), can = ways.map((p) => (p ? units(p.parts) : null));
      if (!can.every(Boolean) || ways.some((p) => p!.letters.size < 2)) continue;
      if (left.some((d) => can.some((u, k) => u!.has(d.map((x) => (ways[k]!.root ? 2 * x : x) + 0).join())))) break;
      const name = c.name.replace(/^v/, 'υ').replace(/^a(?!\p{L})/u, 'α');
      put(l.i, [`Οι μονάδες δεν βγαίνουν: το δεξί μέλος δεν μπορεί να είναι $${name}$. Κάτι λείπει από τον τύπο ή μπήκε σε λάθος θέση.`, `The units do not come out: the right side cannot be $${name}$. Something is missing from the formula or stands in the wrong place.`]);
      break;
    }
  }
}
