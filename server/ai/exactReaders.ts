import type { ConicSpec } from '../../shared/diagram/conics';
import type { ChanceTreeSpec, Thing } from '../../shared/diagram/chanceTree';
import type { LensSpec } from '../../shared/diagram/lens';
import { compileExpression } from '../../shared/diagram/expr';
import { VERB, clean, leaves } from './exactWords';
import { foldedWithDigits } from './spokenNumbers';

/**
 * «Σχεδίασε τον κύκλο με κέντρο (1,2) και ακτίνα 3», «την έλλειψη x²/25 + y²/9 = 1», "a converging lens
 * with focal length 10 and the object at 30", «το δέντρο πιθανοτήτων για δύο ρίψεις νομίσματος»: read
 * for certain or not at all.
 */

const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?!\\p{L})`, 'gu');
const has = (t: string, source: string) => w(source).test(t);

// ---------------------------------------------------------------- conics

const KIND: Array<[ConicSpec['kind'], string]> = [
  ['circle', 'κυκλ(?:οσ?|ου)|circle'], ['ellipse', 'ελλειψη(?:σ)?|ελλειψεωσ|ellipse'], ['parabola', 'παραβολη(?:σ)?|parabola'], ['hyperbola', 'υπερβολη(?:σ)?|hyperbola'],
];
const NUM = '[-+]? ?\\d+(?:[.,]\\d+)?';
const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
/** «(1,2)», «1, 2», «1 και -2», «0,5 ; 3»: a comma between two digits parts the two numbers of a point. */
const POINT = new RegExp(`\\(? ?(-? ?\\d+(?:\\.\\d+)?) ?(?:,|;|και|and| ) ?(-? ?\\d+(?:\\.\\d+)?) ?\\)?`);
const ORIGIN = '(?:την |το |στην |at )?(?:αρχη(?: των αξονων)?|(?:the )?origin)';

const spoken = (said: string) => ` ${foldedWithDigits(said)} `.replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/[«»"“”:!?]|\.(?!\d)/g, ' ')
  .replace(/(?<=(?:μειον|πλην) )(?:ενα|μια)(?!\p{L})|(?<=(?:minus|negative) )one(?!\p{L})/gu, '1').replace(/(?:(?<=\d|ενα|μια|one) )?(?:κομμα|comma) (?:(?:ενα|μια|one)(?!\p{L}))?/gu, (m) => (/(?:ενα|μια|one)$/.test(m) ? ',1' : ',')).replace(/(?<!\p{L})(?:ενα|μια|one),/gu, '1,')
  .replace(w('μειον|πλην|minus|negative'), '-').replace(/- (?=\d)/g, '-').replace(/\s+/g, ' ').trim();

/** The two sides of an equation of x and y in plain signs; null when a word is left in it. */
function sidesOf(words: string): [string, string] | null {
  const s = words.replace(w('χι|χ'), 'x').replace(w('ψι|ψ|υψιλον'), 'y')
    .replace(w('στο τετραγωνο|τετραγωνο|squared'), '^2').replace(w('δια|προσ|over|divided by'), '/').replace(w('συν|και|plus'), '+')
    .replace(w('επι|times'), '*').replace(w('ισον(?: με)?|ισο με|ισουται με|equals|is equal to'), '=').replace(/(\d),(\d)/g, '$1.$2').replace(/\s*(\^2)/g, '$1').trim();
  const sides = s.split('=').map((q) => q.trim());
  return sides.length === 2 && sides.every((q) => q && /^[\dxy+\-*/^(). ]+$/.test(q)) ? [sides[0], sides[1]] : null;
}

/** Ax² + Cy² + Dx + Ey + F = 0, found by trying points; which curve that is, if it is one of ours. */
export function conicOf(left: string, right: string): Omit<ConicSpec, 'type' | 'title'> | null {
  let at: (x: number, y: number) => number;
  try {
    const both = { y: 0 };
    const f = compileExpression(`(${left})-(${right})`, both);
    at = (x, y) => { both.y = y; return f(x); };
  } catch { return null; }
  const F = at(0, 0);
  const [A, D] = [(at(1, 0) + at(-1, 0)) / 2 - F, (at(1, 0) - at(-1, 0)) / 2];
  const [C, E] = [(at(0, 1) + at(0, -1)) / 2 - F, (at(0, 1) - at(0, -1)) / 2];
  const root = (n: number) => { const r = Math.sqrt(n), k = Math.round(r * 1e6) / 1e6; return Math.abs(r - k) < 1e-9 ? k : r; };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-7 * (1 + Math.abs(a) + Math.abs(b));
  for (const [x, y] of [[2, 3], [-3, 1.5], [0.5, -4], [7, 7]]) if (!near(at(x, y), A * x * x + C * y * y + D * x + E * y + F)) return null;
  const none = (n: number) => Math.abs(n) < 1e-9;
  const flat = { x: 0, y: 0, b: 0 };
  if (!none(A) && near(A, C)) {
    const [x, y] = [-D / (2 * A), -E / (2 * A)], r2 = x * x + y * y - F / A;
    return r2 > 1e-9 ? { kind: 'circle', a: root(r2), b: 0, x: x || 0, y: y || 0 } : null;
  }
  if (!none(A) && !none(C) && none(D) && none(E) && !none(F)) {
    const [p, q] = [-F / A, -F / C];
    if (p > 0 && q > 0) return { kind: 'ellipse', ...flat, a: root(Math.max(p, q)), b: root(Math.min(p, q)), ...(q > p ? { vertical: true } : {}) };
    if (p < 0 && q < 0) return null;
    return { kind: 'hyperbola', ...flat, a: root(Math.max(p, q)), b: root(-Math.min(p, q)), ...(q > 0 ? { vertical: true } : {}) };
  }
  if (!none(F)) return null;
  if (none(A) && !none(C) && none(E) && !none(D)) return { kind: 'parabola', ...flat, a: -D / C / 2 };
  if (none(C) && !none(A) && none(D) && !none(E)) return { kind: 'parabola', ...flat, a: -E / A / 2, vertical: true };
  return null;
}

const fits = (c: Omit<ConicSpec, 'type' | 'title'>) => Math.abs(c.a) >= 0.1 && Math.abs(c.a) <= 50 && (!c.b || (c.b >= 0.1 && c.b <= 50)) && Math.abs(c.x) <= 50 && Math.abs(c.y) <= 50;
const ASIDE = w('εξισωση(?:σ)?|equation|εχει|has|whose|καρτεσιαν\\p{L}*|κωνικη(?:σ)?(?: τομη(?:σ)?)?|γραφικη παρασταση|εστιεσ|foci|focus|its|τησ|αξονεσ συντεταγμενων|ασυμπτωτ(?:εσ|η|ων)|asymptotes?|διευθετουσα|directrix|εστια|κορυφ(?:εσ|η)|vertex|vertices|centred|centered|semi');

export function conicFrom(raw: string): ConicSpec | null {
  let t = `${spoken(raw)} `.replace(VERB, '').replace(/(?: (?:στον πινακα|στη διαφανεια|on the board|on the slide))+ $/, '').trim();
  const named = KIND.find(([, source]) => has(t, source));
  if (!named || KIND.filter(([, source]) => has(t, source)).length > 1 || /τριγωνομετρικ|unit circle|trigonometric/.test(t)) return null;
  const kind = named[0];
  const make = (c: Omit<ConicSpec, 'type' | 'title'>): ConicSpec | null => (c.kind === kind && fits(c) ? { type: 'conic', ...c } : null);
  t = t.replace(w(named[1]), ' ').replace(/\s+/g, ' ').trim();

  if (/=|(?<!\p{L})(?:ισον|ισο με|ισουται|equals|equal)(?!\p{L})/u.test(t) && /(?<!\p{L})(?:x|χι|χ)(?!\p{L})/u.test(t) && /(?<!\p{L})(?:y|ψι|ψ)(?!\p{L})/u.test(t)) {
    const sides = sidesOf(t.replace(/^(?:(?:τον|την|τη|τησ|του|ενα|εναν|μια|the|a|an|με|with|που|εχει|has|of|για|for|κωνικη|τομη|εξισωση|equation) )+/u, ''));
    // «y = …» is the graph of a function.
    if (!sides || sides.some((q) => q === 'y')) return null;
    const c = conicOf(...sides);
    return c && make(c);
  }

  let x = 0, y = 0;
  const take = (re: RegExp) => { const m = re.exec(t); if (m) t = t.replace(m[0], ' '); return m; };
  const vertical = Boolean(take(/(?<!\p{L})(?:(?:με )?(?:τισ )?(?:εστιεσ |εστια |foci )?(?:στον|πανω στον|on the|along the|along) (?:αξονα )?(?:y'?y?|των y)(?: axis|-axis)?|κατακορυφ(?:η|ο)|vertical)(?!\p{L})/u));
  const number = (names: string) => { const m = take(new RegExp(`(?<![\\p{L}\\d])(?:${names}) ?(?:=|ισον?(?: με)?|of|equal to|is|ειναι)? ?(${NUM})(?!\\d)`, 'u')); return m && num(m[1]); };
  const two = (names: string) => { const m = take(new RegExp(`(?<!\\p{L})(?:${names}) ?(?:=|of|μηκουσ|με μηκοσ|μηκη)? ?(\\d+(?:\\.\\d+)?) ?(?:,|και|and|επι|by) ?(\\d+(?:\\.\\d+)?)`, 'u')); return m && ([Number(m[1]), Number(m[2])] as const); };
  // A number nobody asked about («κορυφή (2,2)») is not ours to drop.
  const done = () => !/\d/.test(t) && !leaves(t.replace(/[(),;]/g, ' '), ASIDE).length;
  // «στον άξονα χ» is where they stand anyway.
  if (!vertical) take(/(?<!\p{L})(?:(?:με )?(?:τισ )?(?:εστιεσ |εστια |foci )?(?:στον|πανω στον|on the|along the|along) (?:αξονα )?(?:x'?x?|χ'?χ?|των x)(?: axis|-axis)?|οριζοντια|horizontal)(?!\p{L})/u);
  if (kind === 'circle') {
    // Without a centre it is a circle to draw anywhere: the compass does that.
    const origin = take(new RegExp(`(?<!\\p{L})(?:(?:με )?κεντρο|(?:with )?cent(?:re|er)(?:ed|d)?(?: at| on)?) ${ORIGIN}(?!\\p{L})`, 'u'));
    if (!origin) {
      t = t.replace(/(?<=κεντρο (?:το |στο )?(?:σημειο )?(?:[kκo] ?)?\(?)(?:ενα|μια)(?!\p{L})/u, '1').replace(/(?<=(?:centre|center|centred|centered|centre at|center at) \(?)one(?!\p{L})/u, '1').replace(/(?<=κεντρο [^α]*?\d ?(?:,|και)? ?)(?:ενα)(?= )/u, '1');
      const c = take(new RegExp(`(?<!\\p{L})(?:κεντρο|κεντρου|cent(?:re|er)(?:ed|d)?|at|στο)(?: at| on| =| is)?(?: (?:το|στο|the))?(?: (?:σημειο|point))?(?: ?[kκocο](?= ?\\(| -?\\d))? ?${POINT.source}`, 'u'));
      if (!c) return null;
      [x, y] = [num(c[1]), num(c[2])];
    }
    const a = number('(?:ακτινα(?:σ)?|radius)(?: [ρr](?= ?=))?|ρ|r');
    return a && a > 0 && done() ? make({ kind, a, b: 0, x, y }) : null;
  }
  if (kind === 'parabola') {
    const f = take(new RegExp(`(?<!\\p{L})(?:εστια|focus)(?: at)?(?: (?:το|στο|the))?(?: (?:σημειο|point))?(?: ?[eε])? ?${POINT.source}`, 'u'));
    if (f) { const [u, v] = [num(f[1]), num(f[2])]; return (u === 0) !== (v === 0) && done() ? make({ kind, a: 2 * (u || v), b: 0, x, y, ...(v ? { vertical: true } : {}) }) : null; }
    const d = take(new RegExp(`(?<!\\p{L})(?:διευθετουσα|directrix)(?: (?:την|the|δ))? ?(x|χι|χ|y|ψι|ψ) ?(?:=|ισον) ?(${NUM})`, 'u'));
    if (d) return num(d[2]) && done() ? make({ kind, a: -2 * num(d[2]), b: 0, x, y, ...(/[yψ]/.test(d[1]) ? { vertical: true } : {}) }) : null;
    const p = number('p|π|παραμετρο');
    // Bare «παραβολή» is the graph of a function; with its focus or directrix it is this one.
    if (p === null) return has(t, 'εστια|διευθετουσα|focus|directrix') && done() ? make({ kind, a: 2, b: 0, x, y, ...(vertical ? { vertical: true } : {}) }) : null;
    return p && done() ? make({ kind, a: p, b: 0, x, y, ...(vertical ? { vertical: true } : {}) }) : null;
  }
  const even = kind === 'hyperbola' && take(/(?<!\p{L})(?:ισοσκελησ?|rectangular|equilateral)(?!\p{L})/u);
  const half = two('ημιαξονεσ|semi[- ]?axes'), whole = half ? null : two('αξονεσ|axes');
  // The two axes named one by one, and an ellipse or hyperbola of which only the foci are said.
  const long = number('(?:μεγαλο(?:σ|υ)?|major) (?:αξονα(?:σ)?|axis)'), small = long === null ? null : number('(?:μικρο(?:σ|υ)?|minor) (?:αξονα(?:σ)?|axis)');
  if (long !== null) return small && long > 0 && small > 0 && kind === 'ellipse' && done() ? make({ kind, a: Math.max(long, small) / 2, b: Math.min(long, small) / 2, x, y, ...(vertical ? { vertical: true } : {}) }) : null;
  const foci = take(new RegExp(`(?<!\\p{L})(?:εστιεσ|foci)(?: at)?(?: (?:τα|στα|the))?(?: (?:σημεια|points))?(?: ?[eε]'?)? ?${POINT.source} ?(?:και|and|,) ?(?:[eε]'? ?)?${POINT.source}`, 'u'));
  if (foci) {
    const [u, v, u2, v2] = foci.slice(1, 5).map(num), c = Math.abs(u || v);
    if (!c || (u && v) || u2 !== -u || v2 !== -v || !done()) return null;
    const [a, b] = kind === 'ellipse' ? [c * 1.25, c * 0.75] : [c * 0.6, c * 0.8];
    return make({ kind, a, b, x, y, ...(v ? { vertical: true } : {}) });
  }
  const a = half?.[0] ?? (whole ? whole[0] / 2 : number('α|a|άλφα|αλφα')), b = half?.[1] ?? (whole ? whole[1] / 2 : number('β|b|βητα'));
  if (!done() || (a === null) !== (b === null) || (a !== null && (a <= 0 || b! <= 0))) return null;
  const [p, q] = a === null ? (kind === 'ellipse' ? [5, 3] : even ? [3, 3] : [3, 2]) : [a, b!];
  if (even && p !== q) return null;
  // «α = 3, β = 5» of an ellipse: the longer one is on y'y.
  const up = kind === 'ellipse' && q > p ? !vertical : vertical;
  return make({ kind, a: kind === 'ellipse' ? Math.max(p, q) : p, b: kind === 'ellipse' ? Math.min(p, q) : q, x, y, ...(up ? { vertical: true } : {}) });
}

// ---------------------------------------------------------------- the lens

const CM = '(?: ?(?:cm|εκατοστ(?:α|ο|ων)|ποντουσ|ποντοι|centimet(?:re|er)s?))?';
export const FOCAL = new RegExp(`(?<!\\p{L})(?:εστιακη(?:σ)? αποσταση(?:σ)?|focal length|f) ?(?:=|ισον|ιση με|of|is)? ?(\\d+(?:\\.\\d+)?)${CM}(?![\\p{L}\\d])`, 'u');
export const OBJECT = new RegExp(`(?<!\\p{L})(?:(?:το |ενα |the |an )?(?:αντικειμενο|object)(?: (?:σε|στα|στο|to|να ειναι|ειναι|at|is|placed|that|απεχει|αποσταση(?: απο το φακο)?|distance|a|of))*|p ?=?) ?(\\d+(?:\\.\\d+)?)${CM}(?: (?:απο (?:τον|το) φακο|μακρια|away|from (?:the|it)(?: lens)?|in front of (?:the|it)(?: lens)?|μπροστα(?: (?:απο|στον) (?:τον |το )?φακο)?))?(?![\\p{L}\\d])`, 'u');
const LENS = 'φακ(?:οσ?|ου)|lens';
export const RAYS = w('πορεια|ακτιν(?:ων|εσ)|φωτ(?:οσ|εινεσ)|ειδωλ(?:ο|ου)|αντικειμεν(?:ο|ου)|σχηματιζει|σχηματιζεται|σχηματισμο(?:σ|υ)?|δημιουργει|πωσ|λεπτο(?:σ|υ)?|κυρι(?:εσ|ων)|rays?|light|image|object|forms?|forming|formation|makes?|making|how|thin|principal|through|optics|οπτικη(?:σ)?|αποσταση|cm|makes|its|has|εχει|glass|ray|περνανε|περνουν|διερχονται|αναμεσα|between|εστια(?:σ)?|εστιασ|focus|focal point|κοντα|closer|than|μεσα|inside|πιο|απ');
/** «πιο κοντά από την εστία», "inside the focal length". */
export const WITHIN = '(?:πιο κοντα|μεσα|αναμεσα)[^,]* εστια(?:σ)?|(?:closer|nearer) than the (?:focus|focal point)|(?:inside|within) the focal length|between the focus and';

export function lensFrom(t: string): LensSpec | null {
  if (!has(t, LENS)) return null;
  const converging = has(t, 'συγκλιν(?:ων|οντα|οντοσ)|συγκεντρωτικ(?:οσ?|ου)|κυρτ(?:οσ?|ου)|converging|convex|μεγεθυντικ(?:οσ?|ου)|magnifying');
  const diverging = has(t, 'αποκλιν(?:ων|οντα|οντοσ)|αποκεντρωτικ(?:οσ?|ου)|κοιλ(?:οσ?|ου)|diverging|concave');
  if (converging && diverging) return null;
  const virtual = has(t, `${WITHIN}|μεγεθυντικ(?:οσ?|ου)|magnifying|φανταστικ(?:ο|ου)|virtual`), real = has(t, 'πραγματικ(?:ο|ου)|real');
  let rest = t.replace(w(`${LENS}|συγκλιν\\p{L}*|συγκεντρωτικ\\p{L}*|κυρτ(?:οσ?|ου)|converging|convex|μεγεθυντικ\\p{L}*|magnifying|αποκλιν\\p{L}*|αποκεντρωτικ\\p{L}*|κοιλ(?:οσ?|ου)|diverging|concave|φανταστικ(?:ο|ου)|virtual|πραγματικ(?:ο|ου)|real`), ' φακο ').replace(/\s+/g, ' ');
  const f = FOCAL.exec(rest); if (f) rest = rest.replace(f[0], ' ');
  const p = OBJECT.exec(rest); if (p) rest = rest.replace(p[0], ' ');
  if (/\d/.test(rest) || leaves(rest.replace(/φακο/g, ' '), RAYS).length) return null;
  const F = f ? Number(f[1]) : p ? Math.max(1, Math.round((Number(p[1]) * (virtual ? 5 : 2)) / 3)) : 10;
  const P = p ? Number(p[1]) : Math.max(1, Math.round(F * (virtual && !diverging ? 0.6 : 1.5)));
  if (F < 1 || F > 100 || P < 1 || P > 200 || (diverging && real) || (real && P <= F) || (virtual && !diverging && P >= F)) return null;
  return { type: 'lens', kind: diverging ? 'diverging' : 'converging', f: F, p: P };
}

// ---------------------------------------------------------------- the tree of probabilities

const TREE = 'δεν[τδ]ρο(?:διαγραμμα|διαγραμματοσ|υ)?|δεν[τδ]ρικο διαγραμμα|(?:probability |tree )?tree(?: diagram)?';
const COLOUR: Array<[Thing, string]> = [['red', 'κοκκιν(?:εσ|η|ων|α|ο)|red'], ['blue', 'μπλε|blue'], ['green', 'πρασιν(?:εσ|η|ων|α|ο)|green'], ['yellow', 'κιτριν(?:εσ|η|ων|α|ο)|yellow'], ['white', '(?:λευκ|ασπρ)(?:εσ|η|ων|α|ο)|white'], ['black', 'μαυρ(?:εσ|η|ων|α|ο)|black']];
const BACK = '(?:με|with) (?:επανατοποθετηση|επαναθεση|replacement)|(?:που |and |και )?(?:τη(?:ν)? |τισ )?(?:ξαναβαζουμε|επιστρεφει|επανατοποθετουμε|put(?:ting)? (?:it |them )?back)(?: μεσα)?';
const NOT_BACK = '(?:χωρισ|διχωσ|without) (?:επανατοποθετηση|επαναθεση|replacement|putting (?:it |them )?back)|ταυτοχρονα|μαζι|together|at once';
const count = (s: string | undefined) => (s === undefined ? null : /^\d/.test(s) ? Number(s) : 1);
const N = '(\\d{1,2}|μιασ?|ενα|ενοσ|ενασ|one|a)';

export function chanceTreeFrom(t: string): ChanceTreeSpec | null {
  if (!has(t, TREE)) return null;
  let rest = t.replace(w(TREE), ' ').replace(/\s+/g, ' ');
  const take = (source: string) => { const m = w(source).exec(rest); if (m) rest = rest.replace(m[0], ' '); return m; };
  const chance = Boolean(take('πιθανοτητ(?:ων|εσ|ασ)|probabilit(?:y|ies)'));
  // A tree with balls on it is a tree: this one is a diagram of chances.
  const sure = chance || has(t, 'δεν[τδ]ροδιαγραμμα(?:τοσ)?|δεν[τδ]ρικο διαγραμμα|tree diagram') || has(t, `${BACK}|${NOT_BACK}|ριψ(?:η|εισ|εων)|toss(?:es|ing)?|flip(?:s|ping)?`);
  if (!sure) return null;
  const known = w('ριψ(?:η|εισ|ησ|εων)|ριχν(?:ω|ουμε)|στριβουμε|φορεσ|φορα|πειραμα(?:τοσ)?|τυχη(?:σ)?|διαδοχικ(?:εσ|α|ων)|toss(?:es|ing)?|flip(?:s|ping)?|throws?|times|twice|experiment|when|we|you|μπαλ(?:εσ|α|ων)|σφαιρ(?:εσ|α|ων)|βολ(?:ουσ|οι|ων)|κουτι|καλπη|σακουλα|δοχειο|εχει|εχουμε|περιεχει|balls?|marbles?|bag|box|urn|has|holds|contains?|containing|παιρνουμε|τραβαμε|τραβηξουμε|παρουμε|βγαλουμε|αν|if|βγαζουμε|εξαγουμε|επιλεγουμε|draw(?:s|ing)?|tak(?:e|ing)|pick(?:ing)?|διαλεγουμε|μια|μιασ|ενοσ|one|by|after|αλλη|μετα|την|παιδι(?:α|ων|ου)?|child(?:ren)?|kids?|family|οικογενεια(?:σ)?|αγορι(?:α)?|κοριτσι(?:α)?|boys?|girls?|or|η|from|σχεδιασε|φτιαξε|κανε|draw|κορωνα|κορονα|γραμματα|heads|tails|χρωμα|random|τυχαια');
  const coin = take('νομισμα(?:τοσ|τα|των)?|κερμα(?:τοσ|τα|των)?|coins?');
  if (coin || (has(rest, 'παιδι(?:α|ων)?|child(?:ren)?|kids?') && !COLOUR.some(([, c]) => has(rest, c)))) {
    // «δύο νομίσματα», «τρεις ρίψεις», «τρεις φορές», "tossed twice".
    const times = has(rest, 'twice') ? 2 : count(new RegExp(`(?<![\\p{L}\\d])${N} (?:ριψ|φορ|παιδι|toss|flip|throw|times|child|kids|διαδοχικ)`, 'u').exec(rest)?.[1]) ?? count(new RegExp(`(?<![\\p{L}\\d])${N} ?(?:νομισμα|κερμα|(?:\\p{L}+ )?coin)`, 'u').exec(t)?.[1]) ?? 2;
    if (times < 1 || times > 3 || leaves(rest.replace(/(?<!\d)\d(?!\d)/, ' '), known).length) return null;
    return coin
      ? { type: 'tree', of: 'coin', things: [{ name: 'heads', n: 1 }, { name: 'tails', n: 1 }], draws: times, back: true }
      : { type: 'tree', of: 'child', things: [{ name: 'boy', n: 1 }, { name: 'girl', n: 1 }], draws: times, back: true };
  }
  const things: ChanceTreeSpec['things'] = [];
  for (const [name, source] of COLOUR) { const m = take(`${N} (?:μπαλ(?:εσ|α) |σφαιρ(?:εσ|α) )?(?:${source})`); if (m) things.push({ name, n: count(m[1])! }); }
  if (things.length < 2 || things.length > 3 || things.some((x) => x.n < 1 || x.n > 20)) return null;
  const apart = take(NOT_BACK), back = !apart && take(BACK);
  const m = take(`(?:παιρνουμε|παρουμε|τραβηξουμε|βγαλουμε|τραβαμε|βγαζουμε|εξαγουμε|επιλεγουμε|διαλεγουμε|draw(?:ing)?|tak(?:e|ing)|pick(?:ing)?)(?: (?:διαδοχικα|τυχαια|απο αυτεσ|we))* ${N}|${N} (?:μπαλ(?:εσ|α)|σφαιρ(?:εσ|α)|balls|φορεσ|times|διαδοχικ(?:εσ|α))(?= |$)(?! (?:κοκκιν|μπλε))`);
  const draws = m ? count(m[1] ?? m[2])! : 2;
  if (draws < 1 || draws > (things.length === 2 ? 3 : 2) || leaves(rest, known).length) return null;
  // In the order they were said.
  const order = (x: Thing) => t.search(w(COLOUR.find(([n]) => n === x)![1]));
  things.sort((a, b) => order(a.name) - order(b.name));
  return !back && things.reduce((n, x) => n + x.n, 0) < draws ? null : { type: 'tree', of: 'balls', things, draws, ...(back ? { back: true } : {}) };
}

// ---------------------------------------------------------------- the same drawing, changed

const ASKS = w('κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|βαλε|φερε|πηγαινε|μετακινησε|θελω|τωρα|μπορεισ|make|change|turn|show|put|set|move|it|this|now|into|be|ιση|ισο|ισον|equal|τιμη|value');

/** «κάνε την ακτίνα 5», «φέρε το αντικείμενο στα 5 εκατοστά», «κάνε τρεις ρίψεις»: one number of the drawing that is there. */
export function changedMore(previous: ConicSpec | LensSpec | ChanceTreeSpec, said: string): ConicSpec | LensSpec | ChanceTreeSpec | null {
  let t = previous.type === 'conic' ? spoken(said) : clean(said);
  const take = (re: RegExp) => { const m = re.exec(t); if (m) t = t.replace(m[0], ' '); return m; };
  const only = (...known: RegExp[]) => !leaves(t.replace(/[(),;=]/g, ' '), ASKS, ...known).length;
  if (previous.type === 'lens') {
    const next = { ...previous };
    if (take(/(?<!\p{L})(?:(?:σε |into )?(?:αποκλιν(?:ων|οντα)|diverging|concave)(?: φακο| lens)?)(?!\p{L})/u)) next.kind = 'diverging';
    else if (take(/(?<!\p{L})(?:(?:σε |into )?(?:συγκλιν(?:ων|οντα)|converging|convex)(?: φακο| lens)?)(?!\p{L})/u)) next.kind = 'converging';
    const f = take(FOCAL), p = take(OBJECT);
    if (f) next.f = Number(f[1]);
    if (p) next.p = Number(p[1]);
    if (!f && !p && take(/(?<!\p{L})(?:αντικειμενο|object) (?:πανω )?(?:στην εστια|at the foc(?:us|al point))(?!\p{L})/u)) next.p = next.f;
    return JSON.stringify(next) !== JSON.stringify(previous) && only() && next.f >= 1 && next.f <= 100 && next.p >= 1 && next.p <= 200 ? next : null;
  }
  if (previous.type === 'tree') {
    const next: ChanceTreeSpec = { ...previous, things: previous.things.map((x) => ({ ...x })) };
    if (previous.of === 'balls') {
      const w1 = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'u');
      if (take(w1(NOT_BACK))) delete next.back; else if (take(w1(BACK))) next.back = true;
      for (const x of next.things) { const c = COLOUR.find(([n]) => n === x.name)![1]; const m = take(new RegExp(`(?<![\\p{L}\\d])(?:(\\d{1,2}) (?:${c})|(?:${c}) (?:μπαλεσ |balls )?(?:να ειναι |σε |to )?(\\d{1,2}))(?![\\p{L}\\d])`, 'u')); if (m) x.n = Number(m[1] ?? m[2]); }
    }
    const m = take(new RegExp(`(?<![\\p{L}\\d])${N} (?:ριψεισ|ριψη|φορεσ|παιδια|μπαλεσ|σφαιρεσ|toss(?:es)?|flips?|times|children|balls|draws)(?!\\p{L})`, 'u'));
    if (m) next.draws = count(m[1])!;
    const most = next.things.length === 2 ? 3 : 2;
    if (JSON.stringify(next) === JSON.stringify(previous) || !only(w('μπαλεσ|σφαιρεσ|balls|νομισματοσ|coin')) || next.draws < 1 || next.draws > most) return null;
    return next.things.every((x) => x.n >= 1 && x.n <= 20) && (next.back || next.things.reduce((n, x) => n + x.n, 0) >= next.draws) ? next : null;
  }
  const next = { ...previous };
  const value = (names: string) => { const m = take(new RegExp(`(?<![\\p{L}\\d])(?:${names}) ?(?:=|ισον?(?: με)?|ιση με|να ειναι|σε|στο|to|of|be|is)? ?(${NUM})(?![\\d])`, 'u')); return m && num(m[1]); };
  if (previous.kind === 'circle') {
    const origin = take(new RegExp(`(?<!\\p{L})(?:κεντρο|cent(?:re|er)) (?:to )?${ORIGIN}(?!\\p{L})`, 'u'));
    const c = origin ? null : take(new RegExp(`(?<!\\p{L})(?:κεντρο|cent(?:re|er))(?: (?:το|στο|to|at|σε|στα))?(?: (?:σημειο|point))? ?${POINT.source}`, 'u'));
    if (origin) [next.x, next.y] = [0, 0];
    if (c) [next.x, next.y] = [num(c[1]), num(c[2])];
    next.a = value('ακτινα|radius|ρ|r') ?? next.a;
  } else if (previous.kind === 'parabola') next.a = value('p|π|παραμετρο') ?? next.a;
  else {
    next.a = value('α|a|αλφα|μεγαλο ημιαξονα') ?? next.a;
    next.b = value('β|b|βητα|μικρο ημιαξονα') ?? next.b;
    if (previous.kind === 'ellipse' && next.b > next.a) return null;
  }
  return JSON.stringify(next) !== JSON.stringify(previous) && only() && fits(next) && (previous.kind === 'parabola' || next.a > 0) ? next : null;
}
