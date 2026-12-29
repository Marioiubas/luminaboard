import { HAS_DIAGONALS, MEASURES, circlesMeet, sanitizeFigure, type FigureKind, type FigureSpec } from '../../shared/diagram/figures';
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
  sector: [SAID.radius, SAID.angle], chord: [SAID.radius, '(?:μηκοσ )?χορδη(?:σ)?|chord(?: length)?|length|μηκοσ'], inscribed: ['(?:εγγεγραμμενη )?γωνια|(?:inscribed )?angle'], parallels: [SAID.angle],
};
const MANY: Partial<Record<FigureKind, { called: string; n: number }>> = {
  box: { called: 'διαστασεισ|πλευρεσ|ακμεσ|dimensions|sides|edges', n: 3 }, rectangle: { called: 'διαστασεισ|πλευρεσ|dimensions|sides', n: 2 }, parallelogram: { called: 'πλευρεσ|sides', n: 2 },
  trapezium: { called: 'βασεισ|bases', n: 2 }, circles: { called: 'ακτινεσ|radii|radiuses', n: 2 },
};
const AND = '(?: ?(?:και|επι|and|by|x|×|χ|επι)? ?)';
const DIAGONALS = '(?:τισ |the |its )?(?:διαγωνι(?:ουσ|οι|εσ|ο|οσ|ων)|diagonals?)(?: του| τουσ)?';
/** The names a formula would have: «σχεδίασε κύλινδρο και γράψε τον όγκο» has a second verb and is not ours. */
const EXTRA = w('στερεο|solid|γεωμετρικο|γεωμετρια|3d|τρισδιαστατ(?:ο|οσ|η)|με|στο χωρο|κανονικ(?:ο|ου)|regular|μετρα|μετρησεισ|figure|shape');

/** The measures named in the words, taken out of them; null for one that no figure like this could have. */
function measured(kind: FigureKind, said: string): { spec: FigureSpec; rest: string; any: boolean; given: Array<'a' | 'b' | 'c' | 'angle' | 'n'> } | null {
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
  const across = ['cylinder', 'cone', 'sphere', 'sector', 'chord'].includes(kind) && o.a === undefined ? take(`(?:διαμετρο(?:σ|υ)?|diameter)(?: (?:βασησ))?${IS} ${NUM}${UNIT}`) : null;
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

export function figureFrom(t: string): FigureSpec | null {
  const circles = circlesFrom(t);
  if (circles) return circles;
  if (has(t, PARALLEL) && has(t, CROSSED)) {
    const m = measured('parallels', t.replace(w(PARALLEL), ' ').replace(w(CROSSED), ' '));
    return m && !leaves(m.rest, EXTRA, w(EIGHT), w('μεταξυ|τουσ')).length ? m.spec : null;
  }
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

