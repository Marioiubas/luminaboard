import { variablesIn } from './equivalence';
import { ofFamily, trueAlone } from './calm';
import { chains, givens, level, numeral, UNIT } from './formula';
import { close, parse } from './lines';
import { measured } from './measured';
import { faultsOf } from './rules';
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
const SAME = /^(?:Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης|This equation is not the same as)/;
const GONE = /^(?:Χάθηκε λύση|A solution was lost|Απορρίφθηκε μια τιμή|A value was rejected)/;
/** Two inequalities solved one after the other: «1η: …», «2η: …». */
const BOTH = /κοιν[έεήη]|συναλ[ήη]θ/iu;
const PART = /^\s*(?:[α-ωa-h]|στ|[ivx]{1,4}|\d)\s*[).]\s/u;

/** The marks that say only «it does not come out», and not which rule was broken. */
const PLAIN_NO = { test: (s: string) => [SUMS, UNEQUAL, FOLLOWS, OTHER].some((r) => r.test(s)) };

const same = (a: number, b: number, rough: boolean) => Math.abs(a - b) <= (rough ? 0.015 : 1e-6) * Math.max(Math.abs(a), Math.abs(b), 1e-300);
const PLAIN = new RegExp(String.raw`(?<=[\d)π%]\s*)${UNIT}\s*[.,]?\s*$`, 'u');
/** A side with no letters but its unit: «3g/(2L)» is not three grams. */
const number = (s: string) => !/\p{L}/u.test(s.replace(PLAIN, '').replace(/\([^()]*\p{L}{3}[^()]*\)\s*$/u, '').replace(/sqrt|(?<!\p{L})π(?!\p{L})/gu, '')) && /\d/.test(s);
/** «1,5·3,33 = 5 N»: 3,33 stands for 10/3, and the result is written with the digits it has. */
const thirds = (from: string, to: string, a: number, b: number) => /\d\.\d*(?:33|66|67)(?!\d)/.test(from) && Math.abs(a - b) <= 0.004 * Math.abs(b) && Math.abs(a - b) <= 0.5 * 10 ** -(/\.(\d+)/.exec(to)?.[1].length ?? 0);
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
      if (!as.some((x) => bs.some((y) => same(x, y, rough))) && !thirds(a.s, b.s, a.v!.raw, b.v!.raw)) return false;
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

/** What a line is about: «n_αλκ» in «n_αλκ = 2·0,025». Empty when it goes on from the line above («= 12»). */
const about = (t: string) => { const c = chains(level(t.replace(/^\s*(?:δηλαδ[ήη]|[άα]ρα|οπ[όο]τε|τελικ[άα]|[έε]τσι)\s*:?\s+/iu, ''))); return c.length === 1 && !/ημ|συν|εφ|sin|cos|tan/.test(c[0].sides[0]) && /^\p{L}[\p{L}\d_{}()'’]*$/u.test(c[0].sides[0].replace(/\s/g, '')) ? c[0].sides[0].replace(/[\s{}()_]/g, '') : ''; };
/** «ΑΒ = (3−1, 5−2) = (2, 3)»: a comma between two numbers of a vector, and no decimal. */
function pairs(t: string): boolean {
  const all = [...t.matchAll(/\(([^(),;]+)[,;]([^(),;]+)\)/gu)].map((m) => [m[1], m[2]].map((s) => { const n = parse(s); return n && !variablesIn(n).size ? at(n, {}) : NaN; }));
  return /\)\s*=\s*\(/.test(t) && all.length > 1 && all.every((p) => p.every((v, k) => Number.isFinite(v) && close(v, all[0][k], 1e-6)));
}
/** «λ = f/υ = 680/340» after «υ = λf», «Μ(x) = (x² + 10x + 400)/x = x + 10 + 400»: the line does not hold by itself, or turns a formula above the wrong way. */
function broken(t: string, raw: string[]): boolean {
  const c = chains(level(t));
  if (c.length !== 1) return false;
  const ns = c[0].sides.map((s) => attempt(() => parse(s)));
  const letters = (n: ReturnType<typeof parse> | undefined) => (n ? [...variablesIn(n)] : []);
  const same2 = (p: number, s: number) => close(p, s, 1e-6);
  const spot = (ls: string[], k: number) => Object.fromEntries(ls.map((v, j) => [v, 1.3 + 0.71 * j + 0.37 * k]));
  // Two neighbours with the same letters and other values.
  for (let i = 1; i + 1 < ns.length; i++) { const [p, s] = [ns[i], ns[i + 1]], ls = letters(p); if (p && s && ls.length && ls.join() === letters(s).join() && [0, 1, 2].every((k) => { const w = spot(ls, k), a = at(p, w), b = at(s, w); return Number.isFinite(a) && Number.isFinite(b) && !same2(a, b); })) return true; }
  // The formula above, solved for this letter.
  const own = c[0].sides[0].trim(), right = ns[1];
  if (!right || !letters(right).length || !/^\p{L}\d?$/u.test(own)) return false;
  return raw.some((z) => z !== t && chains(level(z)).some((d) => {
    const [l, r] = d.sides.length === 2 ? d.sides.map((s, k) => attempt(() => parse(k ? s : s.replace(/^.*\p{L}{3,}\s+/u, '')))) : [null, null];
    if (!l || !r) return false;
    const all = new Set([...letters(l), ...letters(r)]), ls = letters(right);
    if (!all.has(own) || all.size !== ls.length + 1 || !ls.every((v) => all.has(v))) return false;
    return [0, 1, 2].every((k) => { const w = spot(ls, k), full = { ...w, [own]: at(right, w) }, a = at(l, full), b = at(r, full); return Number.isFinite(a) && Number.isFinite(b) && !same2(a, b); });
  }));
}
/** A word in front that only says «so». */
const SO = /^\s*(?:[άα]ρα|οπ[όο]τε|επομ[έε]νως|συνεπ[ώω]ς|τ[όο]τε|[έε]τσι|[έε]χουμε|ε[ίι]ναι|so|hence|then)\s*,?\s+(?=\S)/iu;

/** The first line asks for something. */
const ASKS = /[;?]|(?<!\p{L})(?:να|νδο|βρ(?:ε[ίι]τε|ες|ε[ίι]ς|εθ)\p{L}*|λ[ύυ](?:στε|σετε|σε|θε\p{L}*)|υπολογ[ίι]σ\p{L}*|δε[ίι]ξτε|αποδε[ίι]ξ\p{L}*|απλοποι[ήη]σ\p{L}*|μελετ[ήη]σ\p{L}*|π[όο]σ\p{L}*|ποι[αάοόεέ]\p{L}*|τι|δ[ίι]ν(?:εται|ονται|ω|ουν)|solve|find|show|prove|given)(?!\p{L})/iu;
/** «Περιορισμός: x ≠ 3», «Για x ≠ 0 ισχύει |ημ(1/x)| ≤ 1», «ημ²x + συν²x = 1»: nothing is being solved yet, so nothing has to follow from it. */
function remark(t: string): boolean {
  const s = t.replace(/\$/g, '').replace(/\\(?:left|right|,|;)/g, ''), eqs = s.replace(/≠|≤|≥|<=|>=|\\(?:neq?|leq?|geq?)(?![a-z])/g, ' ');
  if (!/=/.test(eqs)) return /≠|πρ[έε]πει|περιορισμ|ορ[ίι]ζ|ισχ[ύυ]|δι[άα]φορο|\p{L}{3,}.*\p{L}{3,}/iu.test(s.replace(/\\[a-z]+/gi, ' ').replace(/≤|≥|<=|>=/g, ' ')) || /:\s*$/.test(s);
  return attempt(() => {
    const c = s.replace(/^.*?(?:ισχ[ύυ]ει|επειδ[ήη]|[έε]χουμε|ε[ίι]ναι)\s+/iu, '').split(/,\s|\s(?:[άα]ρα|οπ[όο]τε|και|για)\s/iu)[0].split('=');
    const ns = c.map((z) => parse(z.trim()));
    if (c.length !== 2 || !ns[0] || !ns[1]) return false;
    const ls = [...new Set(ns.flatMap((n) => [...variablesIn(n!)]))];
    return ls.length > 0 && [0.37, 1.9, -2.3, 4.1].every((v) => { const w = Object.fromEntries(ls.map((x, j) => [x, v + 0.31 * j])), [a, b] = ns.map((n) => at(n!, w)); return Number.isFinite(a) && Number.isFinite(b) && close(a, b, 1e-7); });
  }) ?? false;
}
/** «2·6 + 1·(−3) = (2+1)V → 9 = 3V → V = 3 m/s»: with V a letter, every equation of the line holds for the value it ends with. */
function solved(t: string, letter: string): boolean {
  const end = [...t.matchAll(new RegExp(`(?<![\\p{L}\\d])${letter}\\s*=\\s*(?:[^=⇒→⇔,;]*=\\s*)?([+-]?\\d+(?:[.,]\\d+)?)`, 'gu'))].pop();
  if (!end) return true;
  const v = Number(end[1].replace(',', '.'));
  return t.split(/⇒|→|=>|⇔|,\s|\s(?:[άα]ρα|οπ[όο]τε)\s/iu).filter((p) => /=/.test(p)).every((p) => {
    const ns = p.replace(/^[^:=]*:\s*/u, '').replace(/\s(?:m\/s|km\/h)\b.*$/u, '').split('=').map((s) => parse(s.trim().replace(/^\+/, '')));
    const vs = ns.map((n) => (n && [...variablesIn(n)].every((x) => x === letter) ? at(n, { [letter]: v }) : NaN));
    return vs.length > 1 && vs.every((x) => Number.isFinite(x) && Math.abs(x - vs[0]) <= 0.01 * Math.max(1, Math.abs(vs[0])));
  });
}
/** υ = ½·υ(Α) for 2Α + Β → 3Γ: the number in front is the one of the equation. */
function shared(raw: string[], was: string, is: string, t: string, above: string): boolean {
  const eq = raw.find((z) => /→|⇌|->|⇄/.test(z)), last = (z: string) => { const c = chains(level(z)).pop(); return c ? numeral(c.sides[c.sides.length - 1])?.raw ?? NaN : NaN; };
  const k = (x: string) => { if (!x) return 1; const m = eq && new RegExp(`(?<![\\p{L}\\d])(\\d*)\\s*${x.slice(1, -1).replace(/[^\p{L}\d]/gu, '\\$&')}(?![\\p{L}\\d])`, 'u').exec(eq.replace(/\((?:g|s|l|aq)\)/g, ' ')); return m ? Number(m[1] || 1) : NaN; };
  return Math.abs(last(t) / last(above) - k(is) / k(was)) <= 0.02 * k(is) / k(was);
}
/** «θ = 120° = 2π/3», after sums that hold. */
function turned(t: string): boolean {
  const parts = t.split(/⇒|=>|⇔|\s(?:[άα]ρα|οπ[όο]τε)\s/iu);
  if (!parts.some((p) => /°\s*=\s*[^=]*π/.test(p))) return false;
  return parts.every((p) => {
    const vs = p.split('=').map((s) => { const d = /^\s*(-?\d+(?:[.,]\d+)?)\s*°\s*$/.exec(s); if (d) return Number(d[1].replace(',', '.')) * Math.PI / 180; const n = parse(s.trim()); return n && !variablesIn(n).size ? at(n, {}) : null; }).filter((v) => v !== null) as number[];
    return vs.length > 1 && vs.every((v) => close(v, vs[0], 1e-6));
  });
}
/** «20/25·100 = 80%», «27/40,5·100% ≈ 66,7%». */
function percent(t: string): boolean {
  if (!/\d\s*%/.test(t)) return false;
  const c = chains(level(t.replace(/\\?%/g, ''))).pop(), vs = c?.sides.filter((z) => !/\p{L}/u.test(z)).map((z) => { const n = parse(z); return n ? at(n, {}) : NaN; }) ?? [];
  return vs.length > 1 && vs.every((v) => Number.isFinite(v) && Math.abs(v - vs[0]) <= 0.002 * Math.abs(vs[0]));
}
/** `run`: the whole check, for a part on its own. */
export function again(check: StepCheck, text: string, run: (t: string) => StepCheck, lang: 'el' | 'en' = 'el'): StepCheck {
  const raw = text.trim().split('\n');
  const physics = measured(text);
  const faults = new Map(faultsOf(text));
  let now = check;
  for (let n = 0; n < 6 && now.first !== null && now.first > 1; n++) {
    const i = now.first, bad = now.lines.filter((l) => l.line === i && l.status === 'wrong'), t = raw[i - 1];
    if (!t || !bad.length) return now;
    const env = Object.fromEntries(givens(raw[0]).filter((g) => g.name).map((g) => [g.name, g.si])), right = attempt(() => agrees(t) || agrees(t.replace(/(?<=[\d)])\s*π(?:²|\^\{?2\}?)/g, '·10').replace(/π(?:²|\^\{?2\}?)/g, '10'))) ?? null;
    // Another part of the exercise: checked on its own.
    if (PART.test(t) && i > 2 && bad.every((l) => OTHER.test(l.say ?? ''))) {
      const own = run([raw[0].replace(/=/g, ' '), ...raw.slice(i - 1)].join('\n'));
      if (own.first === 2) return now;
      const lines = [...now.lines.filter((l) => l.line < i), ...own.lines.filter((l) => l.line > 1).map((l) => ({ ...l, line: l.line + i - 2 }))];
      now = { ...now, lines, first: own.first === null ? null : own.first + i - 2, end: own.end };
      continue;
    }
    // The exercise is not there: a restriction, a remark or part α) stands in its place, and the work starts after it.
    if (!ASKS.test(raw[0]) && !/^\s*\$?\s*(?:=|[άα]ρα\s)/iu.test(t) && !/\\(?:lim|int)(?![a-z])/.test(raw[i - 2]) && bad.every((l) => [OTHER, UNEQUAL, FOLLOWS, LOST, SAME].some((r) => r.test(l.say ?? ''))) && (i === 2 && PART.test(raw[0]) && PART.test(t) && !/^\s*\$?\(?\d/.test(t) || attempt(() => raw.slice(0, i - 1).every(remark))) && !/^[^=(]*[²³^][^=]*=\s*\([^=()]*\)\s*[·*]?\s*\([^=()]*\)\s*$/.test(t)) {
      let own = run(raw.slice(i - 1).join('\n'));
      // «ii) |x − 2| > 5 ⇒ −5 < x − 2 < 5», «Α = √((x − 2)²) + x = x − 2 + x»: the slip is inside the line itself.
      const turns = t.replace(/^\s*[\p{L}\d]{1,3}\)\s*/u, '').split(/⇒|=>|⇔/), sides = turns.length === 1 ? t.split('=') : [];
      if (own.first === 1 || turns.length > 1 && run(turns.join('\n')).first !== null || sides.length > 2 && run(sides.slice(1).map((z, k) => (k ? `= ${z}` : z)).join('\n')).first !== null) return now;
      // The value that is turned away because of the restriction, which this part does not see.
      if (own.first !== null && own.lines.every((l) => l.status !== 'wrong' || GONE.test(l.say ?? '')) && /[<>≠≤≥]|δι[άα]φορο/u.test(raw[i - 2])) own = { ...own, first: null, end: 'unknown', lines: own.lines.map((l): StepLine => (l.status === 'wrong' || l.status === 'follows' ? { line: l.line, text: l.text, status: 'note' } : l)) };
      now = { ...now, lines: [...now.lines.filter((l) => l.line < i), ...own.lines.map((l) => ({ ...l, line: l.line + i - 1 }))], first: own.first === null ? null : own.first + i - 1, end: own.end };
      continue;
    }
    // The same line without its «άρα»: a word cannot make a right step wrong.
    if (SO.test(t) && bad.every((l) => PLAIN_NO.test(l.say ?? ''))) {
      const own = run(raw.map((z, k) => (k && k < i ? z.replace(SO, '') : z)).join('\n'));
      if (own.first === null || own.first > i) { now = { ...own, lines: own.lines.map((l) => (l.line <= i && l.text === raw[l.line - 1].replace(SO, '').trim() ? { ...l, text: raw[l.line - 1].trim() } : l)) }; continue; }
    }
    const q = raw[0], early = raw.slice(1, i - 1).some((z) => /πρ[έε]πει|περιορισμ|(?<!\p{L})D\s*=/iu.test(z) && /[<>≤≥]/.test(z)), ends = i === raw.length;
    // The answer written out once more at the end.
    const once = raw.slice(0, i - 1).findIndex((z, k) => k > 0 && z.trim() === t.trim());
    const free = (l: StepLine) => {
      const say = l.say ?? '';
      if (once > 0 && !now.lines.some((z) => z.line === once + 1 && z.status === 'wrong')) return true;
      // «Πρέπει x − 1 > 0, δηλαδή x > 1»: where it is defined, and nothing is solved yet.
      if (LIMITS.test(say)) return i === 2 && ends && (t.match(/[<>≠≤≥]/g) ?? []).length > 1 || /πρ[έε]πει|ορ[ίι]ζεται|εκτ[όο]ς/iu.test(t) || new RegExp(String.raw`x\s*[<>≠≤≥]\s*[-−]?\d+\s+και\s`, 'u').test(t) || early && ends && !/(?<!\p{L})(?:[άα]ρα|τελικ[άα]|λ[ύυ]σ)/iu.test(t) && run(`${raw[i - 2]}\n${t}`).lines[1]?.status === 'ok';
      if (ONECASE.test(say)) return ends && /(?:και\s+)?οι\s+δ[ύυ]ο|περ[ίι]πτωση|^\s*αν\s/iu.test(t);
      // «x ≠ 3» first, then «x = 3», then «αδύνατη».
      if (GONE.test(say) && /αδ[ύυ]νατ|απορρ[ίι]πτ|μηδεν[ίι]ζ|καμ[ίι]α\s+λ[ύυ]ση/iu.test(t)) {
        const vs = [...(raw[i - 2] ?? '').matchAll(/(?<!\p{L})[xyt]\s*=\s*([-−]?\d+(?:[.,/]\d+)?)/gu)].map((m) => m[1].replace('−', '-')), out = raw.slice(0, i - 2).filter((z) => /≠|δι[άα]φορο/iu.test(z)).join(' ').replace(/−/g, '-'), away = vs.filter((v) => new RegExp(`(?<![\\d.,-])${v.replace(/[.]/g, '\\.')}(?![\\d])`).test(out)), said = /απορρ[ίι]πτονται|αδ[ύυ]νατ|καμ[ίι]α/iu.test(t) ? vs : vs.filter((v) => new RegExp(`(?<![\\d.,-])${v}(?!\\d)`).test(t.replace(/−/g, '-')));
        if (said.length && said.every((v) => away.includes(v))) return true;
      }
      if (LOST.test(say)) return ends && /(?<!\p{L})x(?:_?1|₁)\s*=/u.test(t) && !/x(?:_?2|₂)/u.test(t);
      if (LETTER.test(say)) return ends && !/(?<![<>≤≥])=/.test(l.text) && /[<>≤≥]/.test(l.text);
      if (BOTH.test(q) && OTHER.test(say)) return /^\s*(?:\d\s*η|[α-γ]΄?\s*\)|\(\d\))/u.test(t);
      // «10 = 4V» with V the speed asked for, and not four volts.
      const volt = SUMS.test(say) ? /(?<=\d)([VTANWCJ])(?![\p{L}\d])/u.exec(t)?.[1] : null;
      if (volt && raw.some((z, k) => k && new RegExp(k === i - 1 ? `(?:⇒|→|=>|⇔|[άα]ρα|,)\\s*${volt}\\s*=\\s*[+-]?\\d` : `(?<![\\p{L}\\d])${volt}\\s*=|\\)\\s*${volt}(?!\\p{L})`, 'u').test(z)) && attempt(() => solved(t, volt))) return true;
      // «2eV/m» with e the charge of the electron, and not 2,718.
      if (SUMS.test(say) && env.e > 0 && env.e < 1e-15) { const c = chains(level(t)); if (c.length === 1 && c[0].sides.some((z) => /(?<![\p{L}])e/u.test(z))) { const rest = c[0].sides.filter((z) => !/(?<![\p{L}])e/u.test(z)).map((z) => numeral(z, env)).filter(Boolean); return rest.every((z) => Math.abs(z!.raw - rest[0]!.raw) <= 0.02 * Math.abs(rest[0]!.raw)); } }
      if (SUMS.test(say) && attempt(() => pairs(t) || trueAlone(t) || percent(t) || turned(t))) return true;
      // «κ = 1: x = 0,3» after «x = (2κ + 1)·0,1».
      if (PLAIN_NO.test(say) && attempt(() => ofFamily(raw, i))) return true;
      // √(2g·0,8) = 4 with g = 10 in the exercise; «x = 2 ή x² + x − 3 = 0» after «P(x) = … = (x − 2)(x² + x − 3)».
      if (SUMS.test(say) && physics && attempt(() => { const c = chains(level(t)), known = Object.keys(env).filter((k) => /^\p{L}$/u.test(k)), put = (z: string) => known.reduce((y, k) => y.replace(new RegExp(`(?<!\\p{L})${k}(?![\\p{L}\\d'])`, 'gu'), `*(${env[k]})`), z).replace(/(^|[-+*/(√])\s*\*/g, '$1'); if (c.length !== 1) return false; const sides = c[0].sides.slice(1), last = sides.length - 1; if (last < 1 || put(sides[0]) === sides[0]) return false; const vs = sides.map((z, k) => numeral(k < last ? put(z) : z)); return vs.every((v) => v && same(v.raw, vs[last]!.raw, false)); })) return true;
      if (OTHER.test(say) && attempt(() => { const c = chains(level(raw[i - 2]))[0]; return c !== undefined && /^\s*(?:[α-ω]\)\s*)?\p{L}\s*\(\s*x\s*\)\s*$/u.test(c.name) && c.sides.length > 1 && run(`${c.sides[c.sides.length - 1]} = 0\n${t}`).first === null; })) return true;
      if (SUMS.test(say)) return right === true && physics && !/(?<!\p{L})\p{L}'*\s*\(\s*-?\d/u.test(t);
      // n(αλκ) after n(H₂), the area of the sector after the length of the arc: another quantity, which owes nothing to that one.
      if ((UNEQUAL.test(say) || FOLLOWS.test(say)) && right !== false && !/^\s*=/.test(t) && !broken(t, raw)) { const [a, b] = [about(t), about(raw[i - 2])], within = (x: string, z: string) => level(z).split('=').slice(1).join('=').replace(/\s/g, '').includes(x); if (a && b && within(b, t) && within(a, raw[i - 2])) return false; if (a && b && a !== b && a[0] !== b[0] || a && b && a !== b && /\p{L}{2,}/u.test(a.slice(1))) return true; }
      // υ(Α) = 0,02 M/s and then υ = ½·υ(Α): the rate of the reaction after that of one substance.
      if (FOLLOWS.test(say) && right !== false) { const [a, b] = [level(raw[i - 2]), level(t)].map((z) => /^\s*(\p{L})\s*(\([^()=]{1,8}\))?\s*=/u.exec(z)); if (a && b && a[1] === b[1] && (a[2] ?? '') !== (b[2] ?? '') && t.split('=')[1]?.replace(/\s/g, '').includes(`${(a[2] ? raw[i - 2] : t).trim()[0]}${a[2] ?? ''}`) && shared(raw, a[2] ?? '', b[2] ?? '', t, raw[i - 2])) return true; }
      // εφ45° = υy/υx = 1 ⇒ υy = υx.
      if (FOLLOWS.test(say)) { const m = /=\s*([^=/⇒,]+?)\s*\/\s*([^=/⇒,]+?)\s*=\s*1\s*(?:,|⇒|=>|→|⇔|[άα]ρα|οπ[όο]τε)+\s*([^=]+?)\s*=\s*([^=]+?)\s*(?:$|=|,)/iu.exec(t.replace(/\$/g, '')); if (m && (m[1] === m[3] && m[2] === m[4] || m[1] === m[4] && m[2] === m[3])) return true; }
      // An equation set up from «τα παιδιά είναι 120 − ε» is no new form of that.
      if (UNEQUAL.test(say) && !/^\s*[=≈]/.test(t) && /^\s*=/.test(l.text) && /[=]/.test(t) && /\p{L}{3,}\s+(?:ε[ίι]ναι|=)\s+[^=]*$/u.test(raw[i - 2] ?? '') && !/=/.test(raw[i - 2])) return true;
      if (UNEQUAL.test(say)) { const last = i > 2 || !/\p{L}{4,}/u.test(raw[0]) ? chains(level(raw[i - 2])).pop() : null, v = last && !((env.m > 0 || /^\s*[TNFBW]/.test(last.name) && /μ[άα]ζ/iu.test(raw[0])) && /^\s*[\d./]*\s*\*?\s*mg\s*$/.test(last.sides[last.sides.length - 1])) ? numeral(last.sides[last.sides.length - 1], env) : null; const n = last && parse(last.sides[last.sides.length - 1]); if (physics && right !== false && !v && !(n && !variablesIn(n).size && Number.isFinite(at(n, {})))) return true; }
      // ΔΗ = +283 kJ, and then ΔΗ = −393,5 + 283: the number above goes into a new sum.
      if (UNEQUAL.test(say) && physics && right === true) { const [a, b] = [chains(level(raw[i - 2])).pop(), chains(level(t)).pop()], v = a && numeral(a.sides[a.sides.length - 1])?.raw, ns = (b?.sides[1]?.match(/\d+(?:\.\d+)?/g) ?? []).map(Number); if (v && b && b.sides.length > 2 && a!.name === b.name && ns.length > 1 && ns.some((z) => same(z, Math.abs(v), false))) return true; }
      if (UNEQUAL.test(say) && right === true && !ASKS.test(raw[0])) { const [a, b] = [chains(level(raw[i - 2])).pop(), chains(level(t)).pop()]; if (a && b && a.name && a.name === b.name && /\p{L}/u.test(a.sides[a.sides.length - 1]) && !numeral(a.sides[a.sides.length - 1])) return true; }
      // ΒΓ² = 5² + 8² − 2·5·8·συν60° and ΒΓ² = 49: one name, one number.
      if (FOLLOWS.test(say) && right === true) { const [p, c] = [chains(level(raw[i - 2])), chains(level(t))], v = p.length === 1 && c.length === 1 && p[0].name === c[0].name ? numeral(p[0].sides[p[0].sides.length - 1]) : null, w = v && numeral(c[0].sides[c[0].sides.length - 1]); if (v && w && same(v.raw, w.raw, false)) return true; }
      return FOLLOWS.test(say) && (attempt(() => comes(raw[i - 2], t.split(/⇒|=>|⇔|→/).pop()!) || comes(t.split(/⇒|=>|⇔|→/).slice(0, -1).join(' ; '), t.split(/⇒|=>|⇔|→/).pop()!)) ?? false);
    };
    if (!bad.every(free)) return now;
    // The sums hold after all, and yet the law is wrong: T = ω/2π.
    if (faults.has(i - 1)) return { ...now, lines: now.lines.map((l) => (l.line === i && l.status === 'wrong' ? { line: l.line, text: l.text, status: 'wrong', say: faults.get(i - 1)![lang === 'el' ? 0 : 1] } : l)) };
    const lines = now.lines.map((l): StepLine => (l.line === i && l.status === 'wrong' ? { line: l.line, text: l.text, status: 'note' } : l.status === 'follows' ? { line: l.line, text: l.text, status: 'note' } : l)), first = lines.find((l) => l.status === 'wrong')?.line ?? null;
    now = { ...now, lines, first, end: first === null ? 'unknown' : now.end };
  }
  return now;
}
