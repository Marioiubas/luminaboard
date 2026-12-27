/**
 * A caution is a question to the student: «these restrictions are needed at the end», «is this quantity positive?».
 * Where the solution has already answered it, asking again is a false alarm. This runs last, only takes cautions back,
 * and only when nothing in the solution is wrong.
 */
import { parseMath, variablesIn } from './equivalence';
import type { Tools } from './fair';
import type { StepCheck, StepLine } from './steps';
import { at, attempt, differ, whereOf, type Where } from './truth';

const ENDS = /Επιτρέπεται \(π\.χ\. ύψωση|That can happen \(squaring|χρειάζονται οι περιορισμοί στο τέλος|the restrictions are needed at the end/;
const POSITIVE = /^(?:Κρατήθηκε μόνο η θετική|Only the positive value was kept)/;
/** A value that should have been turned away, or one that was: right, if the solution says so. */
const KEPT = /^(?:Κάποια από αυτές τις τιμές δεν επαληθεύει|Some of these values do not satisfy|Η τιμή .{1,40} δεν επαληθεύει την αρχική|The value .{1,40} does not satisfy|Λείπουν οι περιορισμοί: η απάντηση|The restrictions are missing)/;
const LOST = /^(?:Χάθηκε λύση|A solution was lost)/;
const TURNED = /^(?:Άλλαξε το πρόσημο ενός όρου|The sign of a term changed)/;
const FRONT = /^(?:Τα γράμματα ταιριάζουν με τους προηγούμενους|The letters fit the formulas before)/;
const P = String.raw`(?<!\p{L})`;
/** A value that is turned away, in the words students use. */
const NO = new RegExp(String.raw`απορρ[ίι]πτ|αποκλε[ίι]|${P}(?:δεν|δε)\s+(?:ε[ίι]ναι\s+)?(?:δεκτ|αν[ήη]κ|επαληθε|ισχ[ύυ]|ικανοποι|γ[ίι]νεται|κ[άα]νει|λ[ύυ]ση|ρ[ίι]ζα|μπορε)|${P}μη\s+δεκτ|${P}εκτ[όο]ς(?!\p{L})|${P}[όο]χι(?!\p{L})|[άα]τοπο|αδ[ύυ]νατ|≠|reject|not\s+(?:valid|accept|a solution|a root)`, 'iu');
/** «Δεκτή μόνο η x = 9», «μοναδική λύση». */
const ONLY = new RegExp(String.raw`${P}μ[όο]νο\s+(?:(?:το|η|την|τη|για|οι|τα|τις)\s+|x\s*=)|δεκτ[όοήη]\s+μ[όο]ν|${P}μοναδικ[ήη]\s+(?:δεκτ[ήη]\s+)?(?:λ[ύυ]ση|ρ[ίι]ζα)|${P}only(?!\p{L})`, 'iu');
const BECAUSE = new RegExp(String.raw`${P}(?:αφο[ύυ]|επειδ[ήη]|γιατ[ίι]|δι[όο]τι|λ[όο]γω|since|because)(?!\p{L}).*(?:[<>≤≥]|θετικ|αρνητικ|περιορισμ)`, 'iu');
/** Quantities that are positive by what they are. */
const LENGTHS = /πλευρ|μ[ήη]κ(?:ος|ους|η)(?!\p{L})|πλ[άα]τ(?:ος|ους)|[ύυ]ψ(?:ος|ους)(?!\p{L})|ακμ[ήη]|ακτ[ίι]ν|δι[άα]μετρ|περ[ίι]μετρ|ορθογ[ώω]νι|τρ[ίι]γων|εμβαδ|triangle|rectangle|radius|length|side(?!\p{L})/iu;
const CONIC = /[έεΈ]λλειψ|υπερβολ|ημι[άα]ξον|[άα]ξον\p{L}*\s|κ[ύυ]κλ|ellipse|hyperbola|circle/iu;
const VECTORS = /\\vec|\\overrightarrow|δι[άα]ν[ύυ]σμ|εσωτερικ[όο]\p{L}*\s+γιν[όο]μ|vector|→\s*\p{L}\s*·/iu;
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

export function settled(check: StepCheck, text: string, { read, tidy, lang }: Tools): StepCheck {
  if (check.first !== null ? !check.lines.some((l) => l.status === 'wrong' && l.line === check.first && (KEPT.test(l.say ?? '') || LOST.test(l.say ?? ''))) : !check.lines.some((l) => l.status === 'care' && [ENDS, POSITIVE, FRONT, TURNED].some((r) => r.test(l.say ?? '')))) return check;
  const raw = text.split('\n'), rows = raw.map((t) => tidy(t));
  const parse = (s: string) => attempt(() => parseMath(s));
  /** «Υψώνω στο τετράγωνο: 2x + 7 = (x + 2)²»: what stands after the words. */
  const claimsOf = (t0: string) => { const t = t0.replace(/,?\s*(?:όπου\s+)?[κkνnλ]\s*∈.*$/u, ''), own = read(t)?.any ?? []; return own.length || !/\p{L}{3,}[^:=]*:/u.test(t) ? own : read(t.replace(/^[^:=]*:\s*/u, ''))?.any ?? []; };
  const lettersOf = (t: string) => [...new Set(claimsOf(t).flatMap((c) => c.sides).flatMap((s) => { const n = parse(s); return n ? [...variablesIn(n)] : ['?']; }))];
  /** «άρα x ∈ [4/3, 6] ∪ {8}». */
  const zone = (t: string, letter: string): Where | null => {
    const m = new RegExp(String.raw`${P}${letter}\s*∈\s*([(\[{].*[)\]}])\s*\.?\s*$`, 'u').exec(t), parts = m?.[1].match(/[(\[{][^()[\]{}]*(?:\([^()]*\)[^()[\]{}]*)*[)\]}]/g);
    if (!parts) return null;
    const num = (s: string) => { if (/∞/.test(s)) return /-/.test(s) ? -Infinity : Infinity; const n = parse(s.trim()); return n && !variablesIn(n).size ? at(n, {}) : NaN; };
    const zs = parts.map((p) => ({ p, v: p.slice(1, -1).split(/;|,(?!\d)|,(?=\s)|(?<!\d),|,(?=\d+$)/).map(num) }));
    if (zs.some((z) => z.v.some(Number.isNaN) || !z.p.startsWith('{') && z.v.length !== 2)) return null;
    return { at: (x) => zs.some(({ p, v }) => (p.startsWith('{') ? v.some((q) => close(q, x)) : (p[0] === '[' ? x >= v[0] - 1e-9 : x > v[0] + 1e-9) && (p.endsWith(']') ? x <= v[1] + 1e-9 : x < v[1] - 1e-9))), edges: zs.flatMap((z) => z.v.filter(Number.isFinite)), wavy: false };
  };
  const setOf = (t: string, letter: string): Where | null => { const z = /∈/.test(t) ? attempt(() => zone(t, letter)) : null; if (z) return z; const c = claimsOf(t); return c.length ? attempt(() => whereOf(c, letter)) : null; };
  const same = (a: Where, b: Where) => { const d = differ(a, b); return d.lost === null && d.extra === null; };

  /** The numbers a line speaks of, each side of a sum on its own: «x = (11 + 7)/2 = 9», «το −4», «x = 3: √9 = 3». */
  const speaksOf = (t: string, v: number): boolean => {
    const whole = (t.match(/(?<![\p{L}\d_^.,/)])[-−]?\s*(?:\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|e\^\(?-?\d+\)?|√\d+)(?![\d(^]|[.,]\d)/gu) ?? []);
    const sums = t.split(/[=:;⇔]|\s(?:ή|η|or|και|and)\s|,\s/u).map((s) => s.replace(/\p{L}{3,}.*$/u, '').trim()).filter(Boolean);
    return [...whole, ...sums].some((s) => { const n = parse(s.replace(/−/g, '-').replace(/\.$/, '')); if (!n || variablesIn(n).size) return false; const w = attempt(() => whereOf([{ sides: ['x', s.replace(/−/g, '-').replace(/\.$/, '')], rels: ['='] }], 'x')); return Boolean(w?.edges.some((z) => close(z, v))); });
  };
  const start = check.lines.find((l) => l.status === 'start') ?? null;

  /** True for every value: 4ˣ = (2ˣ)² is a rule, and 4 + 9 = 13 a check. */
  const always = (t: string, letter: string) => { const w = setOf(t, letter); return Boolean(w && [-7.3, -2.1, -0.37, 0.41, 1.7, 3.3, 9.6].every((x) => w.at(x))); };

  const extraGone = (l: StepLine, i: number): boolean => {
    if (!start) return false;
    const names = lettersOf(start.text);
    if (names.length !== 1 || names[0] === '?') return false;
    const letter = names[0], truth = setOf(start.text, letter), here = setOf(l.text, letter) ?? (/\p{L}{4,}[^=]*:/u.test(l.text) ? setOf(l.text.slice(l.text.indexOf(':') + 1), letter) : null);
    if (always(l.text, letter)) return true;
    if (!truth) return false;
    // «για x = 2: 4 + 9 = 13, άρα το 2 είναι ρίζα»: a root found by trying.
    const tried = new RegExp(String.raw`${P}${letter}\s*=\s*(-?[\d.,/]+)\s*(?::|,|\s(?:έχω|έχουμε|είναι|ειναι|δίνει))`, 'u').exec(tidy(l.text)), at = tried ? parse(tried[1]) : null;
    if (at && truth.edges.some((x) => truth.at(x) && speaksOf(tried![1], x))) return true;
    if (!here) return false;
    const more = here.edges.filter((x) => here.at(x) && !truth.at(x));
    if (!more.length && differ(truth, here).extra === null) return true;
    const later = rows.slice(l.line - (check.lines[i + 1]?.line === l.line ? 1 : 0)), said = raw.slice(l.line);
    if (!later.length) return false;
    // What the solution ends with: the last line that says what x is.
    const answers = [...check.lines.slice(i + 1).map((z) => tidy(z.text)), ...later].map((t) => setOf(t, letter)).filter((w): w is Where => Boolean(w));
    const right = answers.some((w) => same(w, truth));
    if (here.wavy || truth.wavy) return right && later.some((t) => NO.test(t));
    // 3x ≥ 4 is one of two conditions: together they came to the right answer.
    if (!more.length || /[<>≤≥]/.test(tidy(l.text)) && more.length === here.edges.filter((x) => here.at(x)).length) return right && /[<>≤≥]/.test(tidy(l.text));
    const conditions = [...rows.slice(0, l.line), ...later].flatMap((t) => [...t.matchAll(/([^\s;:,<>≤≥=⇔]*)\s*(<=|>=|[<>≤≥])\s*(-?[\d.,/√]+)/gu)]).flatMap((m) => (m[1] === letter ? [setOf(`${letter} ${m[2]} ${m[3]}`, letter)] : [])).filter((w): w is Where => Boolean(w));
    return more.every((e) => {
      const about = later.map((t, k) => ({ t, no: NO.test(t) || NO.test(said[k] ?? '') })).filter((z) => speaksOf(z.t, e));
      if (about.some((z) => z.no)) return true;
      const roots = truth.edges.filter((x) => truth.at(x)), ends = later.some((t) => roots.length > 0 && roots.every((x) => speaksOf(t, x)) && !speaksOf(t, e) && (ONLY.test(t) || BECAUSE.test(t)));
      if (ends) return true;
      return right && (!about.length || conditions.some((w) => !w.at(e)));
    });
  };

  const positive = (l: StepLine): boolean => {
    const m = /(?:^|[\s,;(])(\|[^|]+\||\(\p{Lu}{2}\)|\\?\p{L}+(?:_?\{?\d\}?|[₀-₉])?)\s*=\s*(?:[^=⇔]+=\s*)?([^=]+?)[\s.;]*$/u.exec(tidy(l.text)), all = raw.join('\n'), task = raw[0] ?? '';
    if (/θετικ|positive/iu.test(all) || /δεκτ|απορρ/iu.test(raw[l.line - 1] ?? '')) return true;
    if (/^\s*s(?:_?\{?\p{L}\}?)?\s*[=≈]/u.test(l.text) && /διακ[ύυ]μανσ|απ[όο]κλισ|μεταβολ[ήη]ς|x̄|μεταβλητ|variance|deviation/iu.test(all)) return true;
    if (!m) return false;
    const name = m[1].replace(/^\\/, ''), v = parse(m[2].replace(/\s+(?:m|s|cm|μ|m\/s|sec)$/u, ''));
    // A length: |α|, (ΑΒ), ΑΒ.
    if (/^\||^\(|^\p{Lu}{2}$/u.test(name)) return true;
    if (new RegExp(String.raw`${P}${name.replace(/[{}]/g, '')}\s*(?:>|≥|>=)\s*0`, 'u').test(all)) return true;
    if (/^(?:ρ|R|r|d|rho)$/.test(name) || /^t(?:_?\{?\d\}?|[₀-₉])?$/.test(name) && /χρ[όο]ν|στιγμ|m\/s|δευτερ|time|second/iu.test(all)) return true;
    if (/^(?:α|β|γ|a|b|c|alpha|beta|gamma|p)$/.test(name) && CONIC.test(all)) return true;
    if (name === 'σ' && /διακ[ύυ]μανσ|απ[όο]κλισ|μεταβολ[ήη]ς|variance|deviation/iu.test(all)) return true;
    if (LENGTHS.test(task) && !/^(?:λ|κ|μ|m|k)$/.test(name)) return true;
    // One root only, and it is this one: nothing was left out.
    const x = v && !variablesIn(v).size ? attempt(() => whereOf([{ sides: [name, m[2]], rels: ['='] }], name))?.edges[0] : undefined;
    if (x === undefined) return false;
    return rows.slice(0, l.line).flatMap((t) => t.split(/⇔|:\s/)).some((t) => { if (lettersOf(t).join() !== name || new RegExp(String.raw`^\s*(?:\p{L}{2,}\s+)*${name}\s*=\s*[^=]+$`, 'u').test(t)) return false; const w = setOf(t, name); return Boolean(w && w.edges.some((e) => w.at(e) && close(e, x)) && !w.edges.some((e) => w.at(e) && !close(e, x))); });
  };

  /** «Για x = −0,5 ο x − 1 είναι αρνητικός, άρα x = 4»: turned away on the same line, and for a reason that holds. */
  const turnedAway = (l: StepLine): boolean => {
    const t = (rows[l.line - 1] ?? '').replace(/−/g, '-'), m = /(?:για|όταν|οταν|αν|for|if)\s+(?:το\s+)?(\p{L})\s*=\s*(-?\d+(?:[.,/]\d+)?)\s*[,:]?\s*(?:(?:ο|η|το|οι|έχουμε|εχουμε|είναι|ειναι)\s+)?(?:(?:όρος|ορος|αριθμός|αριθμος|πλευρά|πλευρα|ρίζα|ριζα)\s+)?([^=<>]*?\p{L}[^=<>]*?)\s*(?:(?:είναι|ειναι|γίνεται|γινεται|βγαίνει|βγαινει|is)\s+)?(?:αρνητικ|negative|<\s*0)/iu.exec(t);
    if (!m) return false;
    const e = parse(m[3].trim()), v = parse(m[2]);
    return Boolean(e && v && [...variablesIn(e)].join() === m[1] && at(e, { [m[1]]: at(v, {}) }) < 0) && /θετικ|πλευρ|μ[ήη]κ|λογ[άα]ριθμ|ln|log|√|ρ[ίι]ζα|positive/iu.test(raw.slice(0, l.line - 1).join('\n'));
  };
  if (check.first !== null) {
    const i = check.lines.findIndex((l) => l.status === 'wrong'), l = check.lines[i], say = l.say ?? '';
    if (!(KEPT.test(say) ? attempt(() => extraGone(l, i)) : LOST.test(say) && attempt(() => turnedAway(l)))) return check;
    // The mistake was no mistake: what came after it is right by itself.
    const lines = check.lines.map((z, k): StepLine => (k === i || z.status === 'follows' ? { line: z.line, text: z.text, status: 'ok' } : z)), first = lines.find((z) => z.status === 'wrong')?.line ?? null;
    return settled({ ...check, lines, first, end: first !== null ? 'wrong' : lines.some((z) => z.status === 'unsure') ? 'unknown' : 'done' }, text, { read, tidy, lang });
  }
  const unsure = lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.';
  const lines = check.lines.map((l, i): StepLine => {
    const say = l.say ?? '';
    if (l.status !== 'care') return l;
    // A proof that √2 + √5 is irrational looks for no solutions.
    if (ENDS.test(say) && /[άα]ρρητ|irrational/iu.test(raw[0] ?? '') && /[άα]τοπ|contradiction/iu.test(text)) return { line: l.line, text: l.text, status: 'ok' };
    // 4y = 4(x + 2) is a line, and no force that turned.
    if (TURNED.test(say) && /ευθε[ίι]|εφαπτομ|παραβολ|κ[ύυ]κλ|[έε]λλειψ|υπερβολ/iu.test(raw[0] ?? '') && /x/.test(l.text) && /y/.test(l.text)) return { line: l.line, text: l.text, status: 'unsure', say: unsure };
    // |6 − 8 − 8|/5 = 10/5: the size of a number, and nothing turned.
    if (TURNED.test(say) && !/\p{L}/u.test(l.text) && [raw[l.line - 1], raw[l.line - 2]].some((t) => /\|[-−+\d.,\s·*()]+\|/.test(t ?? ''))) return { line: l.line, text: l.text, status: 'ok' };
    if (ENDS.test(say) && attempt(() => extraGone(l, i)) || POSITIVE.test(say) && attempt(() => positive(l))) return { line: l.line, text: l.text, status: 'ok' };
    // α·β is a number that depends on the angle: the letters say nothing about what stands in front of them.
    if (FRONT.test(say) && (VECTORS.test(text) || /γων[ίι]α\s*(?:των\s*)?\(?\s*\\?\p{L}+\s*,/iu.test(text))) return { line: l.line, text: l.text, status: 'unsure', say: unsure };
    return l;
  });
  if (lines.every((l, i) => l === check.lines[i])) return check;
  return { ...check, lines, end: check.end === 'done' && lines.some((l) => l.status === 'unsure') ? 'unknown' : check.end };
}
