import { variablesIn } from './equivalence';
import { chains, givens, level, numeral, UNIT } from './formula';
import { close, parse } from './lines';
import { measured } from './measured';
import type { StepCheck, StepLine } from './steps';
import { at, attempt } from './truth';

/**
 * A red mark is looked at twice. The engines that say «the sums do not agree» read e as 2,718…, π as a name, 80% as
 * 0,8 and km/h as letters when the line around them is unusual. Here the numbers are worked out once more by a second
 * reader that knows units: when every number of the line agrees, the mark is taken back. The same for a formula that
 * does follow from the line above, and for part β) of an exercise, which starts afresh and owes nothing to part α).
 */
const SUMS = /^(?:Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους|The sums inside this line do not agree with each other|Οι δύο αριθμοί δεν είναι ίσοι|These? two numbers|The two numbers)/;
const UNEQUAL = /^(?:Αυτή η γραμμή δεν είναι ίση με την προηγούμενη|This line is not equal to the one before)/;
const FOLLOWS = /^(?:Αυτός ο τύπος δεν προκύπτει|This formula does not follow)/;
const OTHER = /^(?:Αυτή η γραμμή δεν προκύπτει από την προηγούμενη|This line does not follow from the one before)/;
/** What an answer says of an inequality or equation that is still being solved. */
const LIMITS = /^(?:Λείπουν οι περιορισμοί|The restrictions are missing|Δεν είναι οι λύσεις της αρχικής ανίσωσης|These are not the solutions of the inequality)/;
const ONECASE = /^(?:Δεν έχει τις ίδιες λύσεις με την αρχική ανίσωση|It does not have the same solutions as the inequality)/;
const LOST = /^(?:Χάθηκε λύση: η προηγ|A solution was lost)/;
const LETTER = /^(?:Η νέα εξίσωση δεν είναι η αρχική|The new equation is not the first one)/;
/** Two inequalities solved one after the other: «1η: …», «2η: …». */
const BOTH = /κοιν[έεήη]|συναλ[ήη]θ/iu;
const PART = /^\s*(?:[α-ωa-h]|στ|[ivx]{1,4}|\d)\s*[).]\s/u;

const same = (a: number, b: number, rough: boolean) => Math.abs(a - b) <= (rough ? 0.015 : 1e-6) * Math.max(Math.abs(a), Math.abs(b), 1e-300);
const PLAIN = new RegExp(String.raw`(?<=[\d)π%]\s*)${UNIT}\s*[.,]?\s*$`, 'u');
/** A side with no letters but its unit: «3g/(2L)» is not three grams. */
const number = (s: string) => !/\p{L}/u.test(s.replace(PLAIN, '').replace(/\([^()]*\p{L}{3}[^()]*\)\s*$/u, '').replace(/sqrt|(?<!\p{L})π(?!\p{L})/gu, '')) && /\d/.test(s);
/** Every chain of the line: its numbers are one and the same. Null when there is nothing to compare. */
function agrees(t: string): boolean | null {
  let seen = false;
  for (const c of chains(level(t))) {
    const vs = c.sides.map((s, i) => ({ v: number(s) ? numeral(s) : null, s, i })).filter((z) => z.v);
    if (c.sides.some((s) => number(s) && !numeral(s))) return false;
    if (vs.length < 2) continue;
    seen = true;
    for (let k = 1; k < vs.length; k++) {
      const [a, b] = [vs[k - 1], vs[k]], rough = c.rels.slice(a.i, b.i).some((r) => r !== '=') || /\d[.]\d/.test(b.s) && !/\d[.]\d{4}/.test(b.s) && c.rels.some((r) => r !== '=');
      const as = [a.v!.raw, a.v!.si, a.v!.tight], bs = [b.v!.raw, b.v!.si, b.v!.tight, ...(/%\s*$/.test(b.s) ? [b.v!.raw * 100] : [])];
      if (!as.some((x) => bs.some((y) => same(x, y, rough)))) return false;
    }
  }
  return seen ? true : null;
}
/** «υy = υ₀» out of «εφ45° = υy/υ₀ = 1»: put in, some two sides of the line above become equal, and they were not before. */
function comes(above: string, now: string): boolean {
  // υy is one letter here, and so is υ₀.
  const one = new Map<string, string>(), plain = (s: string) => level(s).replace(/(?<!\p{L})(\p{L}(?:[xy](?!\p{L})|\d+))/gu, (m) => { if (!one.has(m)) one.set(m, 'hjkmnpqrsuwz'[one.size % 12]); return one.get(m)!; });
  const c = chains(plain(now)), up = chains(plain(above));
  if (c.length !== 1 || c[0].sides.length < 2) return false;
  const [l, r] = c[0].sides.slice(0, 2).map((s) => parse(s));
  if (!l || !r) return false;
  const name = [...variablesIn(l)];
  if (name.length !== 1 || variablesIn(r).has(name[0]) || !/^\p{L}[\p{L}\d]*$/u.test(c[0].sides[0].trim())) return false;
  return up.some((u) => {
    const ns = u.sides.map((s) => parse(s));
    return ns.some((p, i) => ns.slice(i + 1).some((q) => {
      if (!p || !q || ![p, q].some((n) => variablesIn(n).has(name[0]))) return false;
      const vars = [...new Set([p, q, r].flatMap((n) => [...variablesIn(n)]))].filter((v) => v !== name[0]);
      let was = 0, seen = 0;
      for (let k = 1; k < 7; k++) { const e: Record<string, number> = Object.fromEntries(vars.map((v, j) => [v, 0.7 + ((k * 0.618 + j * 0.377) % 1) * 2])), v = at(r, e); if (!close(at(p, { ...e, [name[0]]: v }), at(q, { ...e, [name[0]]: v }), 1e-9)) return false; seen++; if (!close(at(p, { ...e, [name[0]]: v * 1.3 + 0.1 }), at(q, { ...e, [name[0]]: v * 1.3 + 0.1 }), 1e-9)) was++; }
      return seen > 4 && was > 4;
    }));
  });
}

/** `run`: the whole check, for a part on its own. */
export function again(check: StepCheck, text: string, run: (t: string) => StepCheck): StepCheck {
  const raw = text.trim().split('\n');
  const physics = measured(text);
  let now = check;
  for (let n = 0; n < 6 && now.first !== null && now.first > 1; n++) {
    const i = now.first, bad = now.lines.filter((l) => l.line === i && l.status === 'wrong'), t = raw[i - 1];
    if (!t || !bad.length) return now;
    const env = Object.fromEntries(givens(raw[0]).filter((g) => g.name).map((g) => [g.name, g.si])), right = attempt(() => agrees(t)) ?? null;
    // Another part of the exercise: checked on its own.
    if (PART.test(t) && i > 2 && bad.every((l) => OTHER.test(l.say ?? ''))) {
      const own = run([raw[0].replace(/=/g, ' '), ...raw.slice(i - 1)].join('\n'));
      if (own.first === 2) return now;
      const lines = [...now.lines.filter((l) => l.line < i), ...own.lines.filter((l) => l.line > 1).map((l) => ({ ...l, line: l.line + i - 2 }))];
      now = { ...now, lines, first: own.first === null ? null : own.first + i - 2, end: own.end };
      continue;
    }
    const q = raw[0], early = raw.slice(1, i - 1).some((z) => /πρ[έε]πει|περιορισμ|(?<!\p{L})D\s*=/iu.test(z) && /[<>≤≥]/.test(z)), ends = i === raw.length;
    const free = (l: StepLine) => {
      const say = l.say ?? '';
      // «Πρέπει x − 1 > 0, δηλαδή x > 1»: where it is defined, and nothing is solved yet.
      if (LIMITS.test(say)) return i === 2 && ends && (t.match(/[<>≠≤≥]/g) ?? []).length > 1 || /πρ[έε]πει|ορ[ίι]ζεται|εκτ[όο]ς/iu.test(t) || new RegExp(String.raw`x\s*[<>≠≤≥]\s*[-−]?\d+\s+και\s`, 'u').test(t) || early && ends && !/(?<!\p{L})(?:[άα]ρα|τελικ[άα]|λ[ύυ]σ)/iu.test(t) && run(`${raw[i - 2]}\n${t}`).lines[1]?.status === 'ok';
      if (ONECASE.test(say)) return ends && /(?:και\s+)?οι\s+δ[ύυ]ο|περ[ίι]πτωση|^\s*αν\s/iu.test(t);
      if (LOST.test(say)) return ends && /(?<!\p{L})x(?:_?1|₁)\s*=/u.test(t) && !/x(?:_?2|₂)/u.test(t);
      if (LETTER.test(say)) return ends && !/(?<![<>≤≥])=/.test(l.text) && /[<>≤≥]/.test(l.text);
      if (BOTH.test(q) && OTHER.test(say)) return /^\s*(?:\d\s*η|[α-γ]΄?\s*\)|\(\d\))/u.test(t);
      // «10 = 4V» with V the speed asked for, and not four volts.
      const volt = SUMS.test(say) ? /(?<=\d)([VTANWCJ])(?![\p{L}\d])/u.exec(t)?.[1] : null;
      if (volt && raw.some((z, k) => k && k !== i - 1 && new RegExp(`(?<![\\p{L}\\d])${volt}\\s*=|\\)\\s*${volt}(?!\\p{L})`, 'u').test(z))) return true;
      // «2eV/m» with e the charge of the electron, and not 2,718.
      if (SUMS.test(say) && env.e > 0 && env.e < 1e-15) { const c = chains(level(t)); if (c.length === 1 && c[0].sides.some((z) => /(?<![\p{L}])e/u.test(z))) { const rest = c[0].sides.filter((z) => !/(?<![\p{L}])e/u.test(z)).map((z) => numeral(z, env)).filter(Boolean); return rest.every((z) => Math.abs(z!.raw - rest[0]!.raw) <= 0.02 * Math.abs(rest[0]!.raw)); } }
      if (SUMS.test(say)) return right === true && physics && !/(?<!\p{L})\p{L}'*\s*\(\s*-?\d/u.test(t);
      // An equation set up from «τα παιδιά είναι 120 − ε» is no new form of that.
      if (UNEQUAL.test(say) && !/^\s*[=≈]/.test(t) && /^\s*=/.test(l.text) && /[=]/.test(t) && /\p{L}{3,}\s+(?:ε[ίι]ναι|=)\s+[^=]*$/u.test(raw[i - 2] ?? '') && !/=/.test(raw[i - 2])) return true;
      if (UNEQUAL.test(say)) { const last = i > 2 || !/\p{L}{4,}/u.test(raw[0]) ? chains(level(raw[i - 2])).pop() : null, v = last ? numeral(last.sides[last.sides.length - 1], env) : null; const n = last && parse(last.sides[last.sides.length - 1]); return physics && right !== false && !v && !(n && !variablesIn(n).size && Number.isFinite(at(n, {}))); }
      // ΒΓ² = 5² + 8² − 2·5·8·συν60° and ΒΓ² = 49: one name, one number.
      if (FOLLOWS.test(say) && right === true) { const [p, c] = [chains(level(raw[i - 2])), chains(level(t))], v = p.length === 1 && c.length === 1 && p[0].name === c[0].name ? numeral(p[0].sides[p[0].sides.length - 1]) : null, w = v && numeral(c[0].sides[c[0].sides.length - 1]); if (v && w && same(v.raw, w.raw, false)) return true; }
      return FOLLOWS.test(say) && (attempt(() => comes(raw[i - 2], t.split(/⇒|=>|⇔|→/).pop()!) || comes(t.split(/⇒|=>|⇔|→/).slice(0, -1).join(' ; '), t.split(/⇒|=>|⇔|→/).pop()!)) ?? false);
    };
    if (!bad.every(free)) return now;
    const lines = now.lines.map((l): StepLine => (l.line === i && l.status === 'wrong' ? { line: l.line, text: l.text, status: 'note' } : l.status === 'follows' ? { line: l.line, text: l.text, status: 'note' } : l)), first = lines.find((l) => l.status === 'wrong')?.line ?? null;
    now = { ...now, lines, first, end: first === null ? 'unknown' : now.end };
  }
  return now;
}
