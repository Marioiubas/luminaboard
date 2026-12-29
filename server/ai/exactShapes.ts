import { HAS_DIAGONALS, MEASURES, circlesMeet, lineMeets, sanitizeFigure, type FigureKind, type FigureSpec, type SetPart } from '../../shared/diagram/figures';
import { clean, leaves } from './exactWords';

/** «Σχεδίασε έναν κύλινδρο με ακτίνα 3 και ύψος 5», «δύο κύκλους που τέμνονται», "a regular hexagon with side 4": read for certain or not at all. */
const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'gu');
const has = (t: string, source: string) => w(source).test(t);
const NUM = '(\\d+(?:\\.\\d+)?)';
const UNIT = '(?: ?(?:εκατοστ(?:α|ο|ων)|ποντ(?:οι|ουσ)|μετρ(?:α|ο|ων)|χιλιοστα|cm|mm|m|centimet(?:er|re)s?|met(?:er|re)s?|μοιρ(?:εσ|ων|α)|°|degrees?))?';
const IS = '(?: (?:ισ(?:η|ο|ον|εσ) με|ισον|ειναι|να ειναι|equal to|equals|is|of|=))?';

const NAMES: Array<[FigureKind, string]> = [
  ['cylinder', '(?:ορθ(?:οσ?|ου) )?(?:κυκλικ(?:οσ?|ου) )?κυλινδρ(?:οσ?|ου)|(?:right )?(?:circular )?cylinder'],
  ['cone', '(?:ορθ(?:οσ?|ου) )?(?:κυκλικ(?:οσ?|ου) )?κων(?:οσ?|ου)|(?:right )?(?:circular )?cone'],
  ['sphere', 'σφαιρασ?|sphere'], ['cube', 'κυβ(?:οσ?|ου)|cube'],
  ['box', '(?:ορθογωνι(?:ο|ου) )?παραλληλεπιπεδ(?:ο|ου)|(?:rectangular )?(?:cuboid|prism|parallelepiped)|rectangular (?:box|solid)'],
  ['pyramid', '(?:κανονικησ? )?(?:τετραγωνικησ? )?πυραμιδασ?(?: με τετραγωνη βαση)?|(?:regular )?(?:square )?pyramid(?: with a square base)?'],
  ['parallelogram', '(?:πλαγι(?:ο|ου) )?παραλληλογραμμ(?:ο|ου)|parallelogram'], ['rhombus', 'ρομβ(?:οσ?|ου)|rhombus'],
  ['trapezium', '(?:ισοσκελ(?:εσ|ουσ) )?τραπεζι(?:ο|ου)|(?:isosceles )?trape(?:zium|zoid)'],
  ['disc', 'κυκλικ(?:οσ?|ου) δισκ(?:οσ?|ου)|circular dis[ck]'],
  ['sector', '(?:κυκλικ(?:οσ?|ου) )?τομε(?:ασ?|α)|(?:circular )?sector|sector of a circle'],
];
/** An everyday word when it stands alone: it is a plain shape then, or a rectangle nobody measured. */
const PLAIN: Array<[FigureKind, string]> = [['rectangle', 'ορθογωνι(?:ο|ου)(?: παραλληλογραμμ(?:ο|ου))?|rectangle'], ['square', 'τετραγων(?:ο|ου)|square']];
const SIDES: Array<[number, string]> = [[3, 'ισοπλευρ(?:ο|ου) τριγων(?:ο|ου)|equilateral triangle|τριγων(?:ο|ου)|triangle'], [4, 'τετραγων(?:ο|ου)|square'], [5, 'πενταγων(?:ο|ου)|pentagon'], [6, 'εξαγων(?:ο|ου)|hexagon'], [7, 'ε[πφ]ταγων(?:ο|ου)|heptagon'], [8, 'οκταγων(?:ο|ου)|octagon'], [9, 'εννι?[εα]?αγων(?:ο|ου)|nonagon'], [10, 'δεκαγων(?:ο|ου)|decagon'], [12, 'δωδεκαγων(?:ο|ου)|dodecagon']];
const IN_CIRCLE = '(?:εγγεγραμμεν(?:ο|ου)|μεσα|inscribed|inside)(?: (?:σε|in))?(?: (?:εναν?|a|the))? (?:κυκλο|circle)|(?:σε|in a|in) (?:κυκλο|circle)';

/** What each measure is called when it is said, longest first. */
const SAID: Record<string, string> = {
  radius: '(?:η )?(?:ακτινασ?(?: (?:τησ )?βασησ)?|radius|ρ|r)', height: '(?:το )?(?:υψοσ|υψουσ|height|υ|h)', side: '(?:την? |η )?(?:πλευρ(?:α|ασ)|ακμησ?|side(?: length)?|edge|α|a)', angle: '(?:την? |η )?(?:(?:οξεια |επικεντρη |acute |central )?γωνια|(?:acute |central )?angle|ω|φ|μ)',
};
const CALLED: Record<FigureKind, string[]> = {
  cylinder: [SAID.radius, SAID.height], cone: [SAID.radius, SAID.height], sphere: [SAID.radius], cube: [SAID.side],
  box: ['μηκοσ|length', 'πλατοσ|βαθοσ|width|depth', 'υψοσ|height'],
  pyramid: ['(?:πλευρα|ακμη)(?: (?:τησ )?βασησ)?|βαση|base(?: side)?|side', SAID.height],
  square: [SAID.side], rectangle: ['μηκοσ|βαση|length|base', 'πλατοσ|υψοσ|width|height'],
  parallelogram: ['βαση|base', 'πλαγια(?: πλευρα)?|slanted side', SAID.angle], rhombus: [SAID.side, SAID.angle],
  trapezium: ['(?:τη )?(?:μεγαλη βαση|(?:long(?:er)?|larger?|big) base)', '(?:τη )?(?:μικρη βαση|(?:short(?:er)?|small(?:er)?) base)', SAID.height],
  polygon: ['πλευρεσ|sides', SAID.radius], circles: ['', '', '(?:διακεντρο(?:σ|υ)?|αποσταση(?: (?:των )?κεντρων)?|distance(?: between (?:the )?cent(?:er|re)s)?|δ|d)'],
  disc: [SAID.radius], sector: [SAID.radius, SAID.angle], chord: [SAID.radius, '(?:μηκοσ )?χορδη(?:σ)?|chord(?: length)?|length|μηκοσ'], inscribed: ['(?:εγγεγραμμενη )?γωνια|(?:inscribed )?angle'], parallels: [SAID.angle],
  lines: [SAID.angle], strip: ['(?:την? |η )?(?:αποσταση|distance|δ|d)(?: (?:μεταξυ τουσ|between them))?'], angle: [SAID.angle],
  'line-circle': [SAID.radius, '(?:την? |η )?(?:αποσταση|distance|δ|d)(?: (?:απο το κεντρο|from the cent(?:er|re)))?'], tangents: [SAID.radius, '(?:την? |η )?(?:αποσταση|distance|ορ|op)(?: (?:απο το κεντρο|from the cent(?:er|re)))?'],
  thales: ['αβ|ab', 'βγ|bc', 'δε|de'], similar: ['α|a', 'β|b', 'γ|c', '(?:τον? |ο )?(?:λογο(?:σ)?(?: ομοιοτητασ?)?|ratio|scale factor|λ|k)'],
  sets: ['p ?[αa]|(?:πιθανοτητα |probability )(?:του |of )?[αa]', 'p ?[βb]|(?:πιθανοτητα |probability )(?:του |of )?[βb]', 'p ?(?:α τομη β|a and b|[αa] ?∩ ?[βb])|(?:τησ |την? |the )?(?:τομη(?:σ)?|intersection)'],
};
const MANY: Partial<Record<FigureKind, { called: string; n: number }>> = {
  box: { called: 'διαστασεισ|πλευρεσ|ακμεσ|dimensions|sides|edges', n: 3 }, rectangle: { called: 'διαστασεισ|πλευρεσ|dimensions|sides', n: 2 }, parallelogram: { called: 'πλευρεσ|sides', n: 2 },
  trapezium: { called: 'βασεισ|bases', n: 2 }, circles: { called: 'ακτινεσ|radii|radiuses', n: 2 }, similar: { called: 'πλευρεσ|sides', n: 3 },
};
const AND = '(?: ?(?:και|επι|and|by|x|×|χ|επι)? ?)';
const DIAGONALS = '(?:τισ |the |its )?(?:διαγωνι(?:ουσ|οι|εσ|ο|οσ|ων)|diagonals?)(?: του| τουσ)?';
/** The names a formula would have: «σχεδίασε κύλινδρο και γράψε τον όγκο» has a second verb and is not ours. */
const EXTRA = w('στερεο|solid|γεωμετρικο|γεωμετρια|3d|τρισδιαστατ(?:ο|οσ|η)|με|στο χωρο|κανονικ(?:ο|ου)|regular|μετρα|μετρησεισ|figure|shape');

/** The measures named in the words, taken out of them; null for one that no figure like this could have. */
function measured(kind: FigureKind, said: string): { spec: FigureSpec; rest: string; any: boolean; given: Array<'a' | 'b' | 'c' | 'angle' | 'n' | 'k'> } | null {
  let t = said, any = false;
  const keys = MEASURES[kind].of.map((m) => m.key), o: Record<string, unknown> = { kind };
  const take = (source: string) => { const m = w(source).exec(t); if (m) t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`; return m; };
  const many = MANY[kind];
  if (many) {
    const nums = Array.from({ length: many.n }, () => NUM + UNIT).join(AND), m = take(`(?:${many.called})${IS} ${nums}`) ?? (kind === 'box' || kind === 'rectangle' ? take(nums) : null);
    if (m) { any = true; for (let i = 0; i < many.n; i++) o[keys[i]] = Number(m[i + 1]); }
    else if (kind === 'circles') { const one = take(`(?:ισεσ |equal )?(?:ακτινεσ|ακτινα|radii|radius)${IS} ${NUM}${UNIT}`); if (one) { any = true; o.a = o.b = Number(one[1]); } }
  }
  const slant = kind === 'cone' ? take(`(?:γενετειρα|slant(?: height)?|λ)${IS} ${NUM}${UNIT}`) : null;
  CALLED[kind].forEach((called, i) => {
    if (!called || o[keys[i]] !== undefined) return;
    const m = take(`(?:${called})${IS} ?=? ?${NUM}${UNIT}`) ?? (kind === 'polygon' && keys[i] === 'n' ? take(`${NUM} (?:${called})`) : MEASURES[kind].of[i].unit ? take(`(?:${called} )?${NUM} ?(?:μοιρ(?:εσ|ων|α)|°|degrees?)`) : null);
    if (m) { any = true; o[keys[i]] = Number(m[1]); }
  });
  const across = ['cylinder', 'cone', 'sphere', 'disc', 'sector', 'chord'].includes(kind) && o.a === undefined ? take(`(?:διαμετρο(?:σ|υ)?|diameter)(?: (?:βασησ))?${IS} ${NUM}${UNIT}`) : null;
  if (across) { any = true; o.a = Number(across[1]) / 2; if (kind === 'chord') o.b = Number(across[1]); }
  if (kind === 'polygon' && o.a === undefined) { const m = take(`(?:${SAID.side})${IS} ${NUM}${UNIT}`); if (m) { any = true; o.side = Number(m[1]); } }
  if (slant) {
    const l = Number(slant[1]), known = o.a !== undefined ? 'a' : o.b !== undefined ? 'b' : null;
    if (!known || (o.a !== undefined && o.b !== undefined) || Number(o[known]) >= l) return null;
    o[known === 'a' ? 'b' : 'a'] = Math.sqrt(l * l - Number(o[known]) ** 2);
    any = true;
  }
  for (const m of MEASURES[kind].of) { const v = o[m.key]; if (typeof v === 'number' && (v < m.least || v > m.most)) return null; }
  if (HAS_DIAGONALS.has(kind) && take(DIAGONALS)) o.diagonals = true;
  if (typeof o.side === 'number') { const n = Number(o.n ?? 6); o.a = Number((o.side / (2 * Math.sin(Math.PI / n))).toFixed(9)); }
  const given = keys.filter((k) => o[k] !== undefined);
  if (kind === 'chord' && typeof o.b === 'number') { if (o.a === undefined) o.a = Math.max(5, o.b * 0.625); if (o.b > 2 * Number(o.a)) return null; } else if (kind === 'chord' && typeof o.a === 'number') o.b = 1.6 * o.a;
  const spec = sanitizeFigure(o);
  return spec && { spec, rest: t, any, given };
}

const TWO_CIRCLES = '(?:(?:δυο|2|two) )?(?:κυκλ(?:ουσ|οι|ων)|circles)';
const MEET: Array<['touch-in' | 'cut' | 'touch-out' | 'same' | 'inside' | 'apart', string]> = [
  ['touch-in', '(?:που |να )?(?:εφαπτονται|εφαπτομενουσ?|εφαπτομενοι|ακουμπανε|touch(?:ing)?|tangent) (?:εσωτερικα|internally|from (?:the )?inside|inside)|(?:internally|εσωτερικα) (?:tangent|touching|εφαπτομεν(?:ουσ|οι))'],
  ['touch-out', '(?:που |να |that )?(?:εφαπτονται|εφαπτομεν(?:ουσ|οι)|ακουμπανε|ακουμπουν|touch(?:ing)?|tangent)(?: (?:εξωτερικα|externally|from (?:the )?outside|outside|μεταξυ τουσ|each other))?|(?:externally|εξωτερικα) (?:tangent|touching|εφαπτομεν(?:ουσ|οι))'],
  ['cut', '(?:που |να |that )?(?:τεμνονται|τεμνομεν(?:ουσ|οι)|intersect(?:ing)?|cross(?:ing)?|overlap(?:ping)?|cut(?:ting)?)(?: (?:σε 2 σημεια|σε δυο σημεια|(?:at|in) (?:2|two) points|μεταξυ τουσ|each other))?'],
  ['same', 'ομοκεντρ(?:ουσ|οι|ων)|concentric|με (?:το )?(?:ιδιο|κοινο) κεντρο|with the same cent(?:er|re)'],
  ['inside', '(?:που (?:ειναι )?)?(?:ο )?ενασ μεσα στον αλλο(?:ν)?|one inside the other'], ['apart', '(?:που (?:ειναι )?)?(?:ο )?ενασ εξω απο τον αλλο(?:ν)?|(?:που )?δεν (?:τεμνονται|εχουν κοινα σημεια)|apart|(?:that )?(?:do not|don t) (?:meet|intersect)'],
];
/** The distance of the centres for this relation, with these radii. */
const apart = (meet: (typeof MEET)[number][0], a: number, b: number) => ({ same: 0, inside: Math.abs(a - b) / 2, 'touch-in': Math.abs(a - b), cut: (Math.abs(a - b) + a + b) / 2 + (a === b ? 0.5 : 0), 'touch-out': a + b, apart: a + b + 2 })[meet];

function circlesFrom(t: string): FigureSpec | null {
  if (!has(t, TWO_CIRCLES)) return null;
  let rest = t.replace(w(TWO_CIRCLES), ' ');
  const meet = MEET.find(([, source]) => has(rest, source));
  if (meet) rest = rest.replace(w(meet[1]), ' ');
  const m = measured('circles', rest);
  // «Δύο κύκλους» and nothing about them: not ours to guess.
  if (!m || (!meet && !m.any) || leaves(m.rest, EXTRA).length) return null;
  const distance = rest !== m.rest && has(rest, `${CALLED.circles[2]}${IS} ${NUM}`);
  const s = { ...m.spec };
  // Inside one another they cannot be of one size.
  if (meet && ['same', 'inside', 'touch-in'].includes(meet[0])) { if (!m.any) [s.a, s.b] = [4, 2]; if (s.a === s.b) return null; }
  if (meet && !distance) s.c = apart(meet[0], s.a!, s.b!);
  return !meet || circlesMeet(s) === meet[0] ? s : null;
}

const PARALLEL = '(?:(?:δυο|2|two) )?(?:παραλληλ(?:εσ|ουσ|οι|ων)(?: ευθει(?:εσ|ων))?|parallel lines|parallels)';
const CROSSED = '(?:που )?(?:(?:τισ |the )?(?:τεμνονται|τεμνει|κοβονται|τεμνομενεσ|cut|crossed|intersected)(?: (?:απο|by))?(?: (?:μια|a|an))? ?(?:τριτη|αλλη|πλαγια|third|another)?(?: ευθεια| line)?)|(?:μια |a )?(?:τεμνουσα|transversal|secant)|by a transversal';
const EIGHT = '(?:τισ |the )?(?:(?:οκτω|οχτω|8|eight) )?(?:γωνιεσ|angles)(?: (?:που )?(?:σχηματιζονται|σχηματιζουν|τουσ|τησ))?|εντοσ εναλλαξ|εντοσ (?:και )?επι τα αυτα|εντοσ εκτοσ επι τα αυτα|alternate|corresponding|interior';

const LINES = '(?:(?:δυο|2|two) )?(?:ευθειεσ|ευθειων|lines)';
const UPRIGHT = 'καθετεσ|καθετων|perpendicular(?: to each other)?|(?:που (?:ειναι )?)?καθετεσ μεταξυ τουσ';
const CROSSING = '(?:που |that )?(?:τεμνομενεσ|τεμνομενων|τεμνονται|intersect(?:ing)?|cross(?:ing)?|meet)(?: (?:καθετα|at a point|σε ενα σημειο|each other))?';
const OPPOSITE = '(?:τισ |the )?(?:κατακορυφην(?: γωνι(?:εσ|ων))?|(?:vertically )?opposite angles|vertical angles)';
/** Two lines that cross, are perpendicular or parallel; the bisector of an angle. */
function linesFrom(t: string): FigureSpec | null {
  const opposite = has(t, OPPOSITE), upright = has(t, UPRIGHT) || has(t, 'τεμνονται καθετα');
  if (opposite || (has(t, LINES) && (upright || has(t, CROSSING)) && !has(t, 'παραλληλ[εο][σιυ]+|παραλληλων|parallel|κυκλ[ο-ω]+|circles?'))) {
    const m = measured('lines', t.replace(w(OPPOSITE), ' ').replace(w(CROSSING), ' ').replace(w(UPRIGHT), ' ').replace(w(LINES), ' '));
    return m && !(upright && m.any) && !leaves(m.rest, EXTRA, w('μεταξυ|τουσ|other|each')).length ? { ...m.spec, ...(upright ? { angle: 90 } : {}) } : null;
  }
  if (has(t, PARALLEL)) {
    const m = measured('strip', t.replace(w(PARALLEL), ' '));
    return m && !leaves(m.rest, EXTRA, w('μεταξυ|τουσ')).length ? m.spec : null;
  }
  const bisector = '(?:την? |η |the |its |a )?(?:διχοτομοσ?|διχοτομου|(?:angle )?bisector)(?: τησ)?';
  if (has(t, bisector) && has(t, 'γωνιασ?|angle') && !has(t, 'τριγων(?:ο|ου)|triangle')) {
    const m = measured('angle', t.replace(w(bisector), ' '));
    return m && !leaves(m.rest, EXTRA, w('(?:μιασ |τησ |an |the )?(?:γωνι(?:α|ασ)|angle)|οξειασ?')).length ? m.spec : null;
  }
  return null;
}

const TOUCHES = '(?:που |that |which |is )*(?:εφαπτεται|εφαπτομενη(?:σ)?(?: ευθεια)?|ακουμπα(?:ει)?|touch(?:es|ing)?|tangent(?: line)?)';
const CUTS = '(?:που |that |which )*(?:τεμνει|τεμνουσα|κοβει|cuts?|cutting|intersects?|crosses|secant(?: line)?)(?: (?:σε 2 σημεια|σε δυο σημεια|(?:at|in) (?:2|two) points))?';
const MISSES = '(?:που |that |which )*(?:δεν (?:τεμνει|εχει κοινα σημεια|ακουμπα(?:ει)?)|(?:does not|doesn t) (?:meet|cut|touch|intersect)|εξω απο|outside)';
const TWO_TANGENTS = '(?:τα |the )?(?:(?:δυο|2|two) )?(?:εφαπτομενα τμηματα|εφαπτομενεσ|tangent segments|tangents|tangent lines)';
const ONE_CIRCLE = '(?:εναν? |τον |του |στον |a |the |to )*(?:κυκλ(?:οσ?|ου)|circle)';
/** A line and a circle, and the tangents from a point. */
function tangentFrom(t: string): FigureSpec | null {
  if (!has(t, ONE_CIRCLE)) return null;
  if (has(t, TWO_TANGENTS)) {
    const m = measured('tangents', t.replace(w(TWO_TANGENTS), ' ').replace(w('(?:απο |from )?(?:ενα |το |an? |the )?(?:εξωτερικο |external |outside |same |ιδιο )?(?:σημειο|point)(?: (?:εκτοσ|εξω απο|outside)(?: (?:αυτου|it))?)?'), ' ').replace(w(ONE_CIRCLE), ' '));
    // From inside the circle there is none.
    return m && !(m.given.includes('b') && m.given.includes('a') && Number(new RegExp(`(?:αποσταση|distance)[^\\d]*(\\d+(?:\\.\\d+)?)`).exec(t)?.[1] ?? Infinity) <= m.spec.a!) && !leaves(m.rest, EXTRA).length ? m.spec : null;
  }
  const line = '(?:μια |την? |η |a |the )?(?:ευθεια|line)', meet = has(t, MISSES) ? 'apart' : has(t, TOUCHES) ? 'touch' : has(t, CUTS) ? 'cut' : null;
  if (!meet && !has(t, line)) return null;
  const m = measured('line-circle', t.replace(w(MISSES), ' ').replace(w(TOUCHES), ' ').replace(w(CUTS), ' ').replace(w(line), ' ').replace(w(ONE_CIRCLE), ' '));
  if (!m || (!meet && !m.given.includes('b')) || leaves(m.rest, EXTRA, w('(?:σε |στο |at )?(?:ενα |a |one )?(?:σημειο|point)(?: (?:του|τησ|of it))?|(?:την? |η |the )?ακτινα|radius|its|στο σημειο επαφησ')).length) return null;
  const s = { ...m.spec };
  if (meet && !m.given.includes('b')) s.b = meet === 'touch' ? s.a! : meet === 'cut' ? s.a! * 0.6 : s.a! * 1.4;
  return !meet || lineMeets(s) === meet ? s : null;
}

const PARTS: Array<[SetPart, string]> = [
  ['neither', '(?:το )?(?:συμπληρωμα|complement) (?:τησ ενωσησ|of (?:the |their )?union)|(?:σε |in )?(?:κανενα απο τα (?:δυο|2)|neither(?: of (?:the )?(?:two|2))?)|(?:ουτε (?:στο )?[αa] ουτε (?:στο )?[βb]|neither a nor b)'],
  ['one', '(?:τη |την |η |the )?(?:συμμετρικη διαφορα|symmetric difference)|(?:μονο (?:στο |το )?ενα(?: απο τα (?:δυο|2))?|exactly one(?: of (?:the )?(?:two|2))?)'],
  ['union', '(?:την |τη |η |the |their )?(?:ενωση|ενωσησ|union)'], ['both', '(?:την |τη |η |τησ |the |their )?(?:τομη(?:σ)?|intersection)'],
  ['second', '(?:τη |την |η |the )?(?:διαφορα|difference)? ?(?:[βb] ?(?:-|−|μειον|πλην|minus) ?[αa])'], ['first', '(?:τη |την |η |the |their )?(?:(?:διαφορα|difference)(?: [αa] ?(?:-|−|μειον|πλην|minus) ?[βb])?|[αa] ?(?:-|−|μειον|πλην|minus) ?[βb])'],
  ['not', '(?:το |the )?(?:συμπληρωμα|complement)(?: (?:του|of) [αa])?|(?:το )?(?:συμπληρωματικο|αντιθετο)(?: ενδεχομενο)?(?: (?:του|of) [αa])?'],
];
const TWO_SETS = '(?:(?:δυο|2|two|των|τα|of|the) )*(?:συνολ(?:α|ων|ου|ο)|ενδεχομεν(?:α|ων|ου)|sets?|events?)', VENN = '(?:ενα |a |το |του )?(?:διαγραμμα(?:τοσ)? (?:του )?(?:venn|βεν|βενν)|venn(?: diagram)?|βεν)', LETTERS = '(?:το |του |στο |των )?[αa] (?:και|με|and|with)(?: (?:το|του))? [βb]|[αa](?: ?[,∪∩]| ενωση| τομη| union| intersection)? ?[βb]|[αa] ?(?:-|−|μειον|πλην|minus) ?[βb]|[βb] ?(?:-|−|μειον|πλην|minus) ?[αa]';
const LAW = '(?:τον |ο |the )?(?:προσθετικ(?:οσ?|ου) νομοσ?|addition (?:law|rule)|νομο τησ προσθεσησ)(?: (?:των |of )?(?:πιθανοτητων|probabilit(?:y|ies)))?';
function setsFrom(t: string): FigureSpec | null {
  if (has(t, LAW)) return leaves(t.replace(w(LAW), ' '), EXTRA, w(TWO_SETS), w(VENN)).length ? null : sanitizeFigure({ kind: 'sets', part: 'union', a: 0.5, b: 0.4, c: 0.2 });
  const venn = has(t, VENN);
  if (!venn && !has(t, `${TWO_SETS}|${LETTERS}`) && !has(t, '(?:συμπληρωμα|complement) (?:του|of) [αa]')) return null;
  // «Η τομή δύο συνόλων» has no number: a probability is said as one, or is less than 1.
  const m = /πιθανοτ|probab|0\.\d|(?<!\p{L})p ?[αaβb](?!\p{L})/u.test(t) ? measured('sets', t) : { rest: t, any: false, given: [], spec: { type: 'figure', kind: 'sets' } as FigureSpec };
  // Three sets, or what is in them, is the AI's.
  if (!m || has(t, 'τρια|(?<!\\.)3|three')) return null;
  const rest = m.any ? m.rest : t, found = PARTS.find(([, source]) => has(rest, source));
  if (!found && !venn && !m.any) return null;
  if (leaves((found ? rest.replace(w(found[1]), ' ') : rest).replace(w(VENN), ' ').replace(w(LETTERS), ' ').replace(w(TWO_SETS), ' '), EXTRA, w('[αaβb]|πιθανοτητ(?:α|εσ|ων)|probabilit(?:y|ies)|κενο|empty|blank')).length) return null;
  return sanitizeFigure({ kind: 'sets', ...(found ? { part: found[0] } : {}), ...(m.any ? Object.fromEntries(m.given.map((k) => [k, m.spec[k]])) : {}) });
}

const THALES = '(?:το |the )?(?:θεωρημα (?:του )?θαλη|thales(?: theorem| s theorem)?|(?:theorem of|intercept) (?:thales|theorem))', SIMILAR = '(?:(?:δυο|2|two) )?(?:ομοια τριγωνα|ομοιων τριγωνων|similar triangles|τριγωνα ομοια|(?:την )?ομοιοτητα (?:δυο |2 )?τριγωνων)';

export function figureFrom(t: string): FigureSpec | null {
  for (const [kind, source] of [['thales', THALES], ['similar', SIMILAR]] as const) {
    if (!has(t, source)) continue;
    const m = measured(kind, t.replace(w(source), ' '));
    return m && !leaves(m.rest, EXTRA).length ? m.spec : null;
  }
  const circles = circlesFrom(t);
  if (circles) return circles;
  if (has(t, PARALLEL) && has(t, CROSSED)) {
    const m = measured('parallels', t.replace(w(PARALLEL), ' ').replace(w(CROSSED), ' '));
    return m && !leaves(m.rest, EXTRA, w(EIGHT), w('μεταξυ|τουσ')).length ? m.spec : null;
  }
  const lines = linesFrom(t) ?? tangentFrom(t) ?? setsFrom(t);
  if (lines) return lines;
  if (has(t, 'εγγεγραμμενη(?:σ)?|inscribed angle') && has(t, 'γωνιασ?|angle') && !has(t, 'τριγων(?:ο|ου)|triangle')) {
    const m = measured('inscribed', t);
    return m && !leaves(m.rest, EXTRA, w('εγγεγραμμενη(?:σ)?|inscribed|(?:την? |η )?(?:αντιστοιχη )?επικεντρη(?:σ)?|central|corresponding|γωνι(?:α|ασ|εσ)|angles?|κυκλ(?:ο|ου)|circle')).length ? m.spec : null;
  }
  const whole = has(t, 'διαμετρο(?:σ|υ)?|diameter'), chord = has(t, 'χορδη(?:σ)?|chord|αποστημα');
  if ((chord || whole) && has(t, 'κυκλ(?:οσ?|ου)|circle')) {
    const m = measured('chord', t);
    if (!m || leaves(m.rest, EXTRA, w('κυκλ(?:οσ?|ου)|circle|χορδη(?:σ)?|chord|(?:το )?αποστημα(?: τησ)?|apothem|διαμετρο(?:σ|υ)?|diameter|(?:την? |η )?ακτινα|radius')).length || (whole && chord)) return null;
    return whole ? { ...m.spec, b: 2 * m.spec.a! } : m.spec;
  }
  // A regular polygon: by its name, or by how many sides.
  const poly = SIDES.find(([, source]) => has(t, source));
  const inside = has(t, IN_CIRCLE), counted = has(t, 'πολυγων(?:ο|ου)|polygon');
  if (counted || (poly && (poly[0] > 4 || inside))) {
    let rest = t.replace(w(IN_CIRCLE), ' ').replace(w('πολυγων(?:ο|ου)|polygon'), ' ');
    if (poly) rest = `${rest.replace(w(poly[1]), ' ')} ${counted ? '' : `πλευρεσ ${poly[0]}`}`;
    const m = measured('polygon', rest.replace(/\s+/g, ' ').trim());
    return m && (poly || /\d/.test(t)) && Number.isInteger(m.spec.n) && !leaves(m.rest, EXTRA, w('(?:του )?περιγεγραμμενου?(?: κυκλου?)?|(?:κεντρικη |central )?γωνια|αποστημα|apothem')).length ? m.spec : null;
  }
  for (const [kind, source] of [...NAMES, ...PLAIN]) {
    if (!has(t, source)) continue;
    const m = measured(kind, t.replace(w(source), ' '));
    if (!m || leaves(m.rest, EXTRA).length) return null;
    // «Ένα τετράγωνο» alone is a shape to put anywhere, not a figure to measure.
    return (kind === 'square' || kind === 'rectangle') && !m.any && !m.spec.diagonals ? null : m.spec;
  }
  return null;
}

// ---------------------------------------------------------------- the same figure, changed

const ASKS = w('κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|βαλε|φερε|θελω|τωρα|μπορεισ|αυτο|γινει|make|change|turn|show|put|set|it|this|now|into|be|add|προσθεσε|τουσ κυκλουσ|the circles|them|κυκλοι|κυκλουσ|circles');

/** «δείξε τις διαγώνιες», «κάνε τους κύκλους να εφάπτονται», «κάνε το με 8 πλευρές», «ακτίνα 5». */
export function changedFigure(previous: FigureSpec, said: string): FigureSpec | null {
  let t = clean(said);
  const s: FigureSpec = { ...previous };
  if (previous.kind === 'circles') { const meet = MEET.find(([, source]) => has(t, source)); if (meet) { t = t.replace(w(meet[1]), ' '); if (s.a === s.b && ['same', 'inside', 'touch-in'].includes(meet[0])) s.b = s.a! / 2; s.c = apart(meet[0], s.a!, s.b!); } }
  if (previous.kind === 'line-circle') {
    const meet = has(t, MISSES) ? 'apart' : has(t, `${TOUCHES}|εφαπτομενη`) ? 'touch' : has(t, CUTS) ? 'cut' : null;
    if (meet) { s.b = meet === 'touch' ? s.a! : meet === 'cut' ? s.a! * 0.6 : s.a! * 1.4; t = t.replace(w(MISSES), ' ').replace(w(TOUCHES), ' ').replace(w(CUTS), ' ').replace(w('(?:την? |η |the )?(?:ευθεια|line)|(?:τον |the )?(?:κυκλο|circle)|να'), ' '); }
  }
  if (previous.kind === 'lines' && has(t, UPRIGHT)) { s.angle = 90; t = t.replace(w(UPRIGHT), ' ').replace(w(`(?:τισ |the )?${LINES}`), ' '); }
  if (previous.kind === 'sets') {
    const part = PARTS.find(([, source]) => has(t, source));
    if (part && !/\d/.test(t)) { s.part = part[0]; t = t.replace(w(part[1]), ' ').replace(w(LETTERS), ' ').replace(w(TWO_SETS), ' ').replace(w('(?:του |of )?[αaβb]|τουσ|their'), ' '); }
  }
  if (HAS_DIAGONALS.has(previous.kind) && has(t, DIAGONALS)) {
    if (has(t, 'χωρισ|βγαλε|σβησε|κρυψε|without|hide|remove')) { delete s.diagonals; t = t.replace(w('χωρισ|βγαλε|σβησε|κρυψε|without|hide|remove'), ' '); } else s.diagonals = true;
    t = t.replace(w(DIAGONALS), ' ');
  }
  const m = measured(previous.kind, t);
  if (!m) return null;
  if (m.any) for (const key of m.given) s[key] = m.spec[key];
  const next = sanitizeFigure({ ...s }, previous.title);
  return next && JSON.stringify(next) !== JSON.stringify(sanitizeFigure({ ...previous }, previous.title)) && !leaves(m.rest, ASKS, EXTRA).length ? next : null;
}

