import { closes, setTriangleParam, sidesOf, type TriangleLines, type TriangleSpec } from '../../shared/diagram/triangleLines';
import type { DiagramSpec } from '../../shared/diagram/types';
import { VERB, leaves } from './exactWords';
import { foldedWithDigits } from './spokenNumbers';

/**
 * «Σχεδίασε τον εγγεγραμμένο κύκλο ενός τριγώνου», «ένα ορθογώνιο τρίγωνο με το ύψος του», "a triangle
 * with sides 5, 6, 7 and its medians", and more lines on the triangle that is there. Read for certain or not at all.
 */
const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'gu');
const has = (t: string, source: string) => w(source).test(t);

const TRIANGLE = 'τριγων(?:ο|ου|α|ων)|triangles?';
type Kind = 'right' | 'equilateral' | 'isosceles' | 'obtuse' | 'acute' | 'scalene';
const KINDS: Array<[Kind, string]> = [
  ['right', 'ορθογωνι(?:ο|ου)|right(?:[- ]angled)?'], ['equilateral', 'ισοπλευρ(?:ο|ου)|equilateral'], ['isosceles', 'ισοσκελ(?:εσ|ουσ)|isosceles'],
  ['obtuse', 'αμβλυγωνι(?:ο|ου)|obtuse(?:[- ]angled)?'], ['acute', 'οξυγωνι(?:ο|ου)|acute(?:[- ]angled)?'], ['scalene', 'σκαλην(?:ο|ου)|scalene'],
];
/** BC, CA, AB: BC is the base and, in a right triangle, the hypotenuse. */
const SIDES: Record<Kind, [number, number, number]> = { right: [5, 4, 3], equilateral: [6, 6, 6], isosceles: [6, 5, 5], obtuse: [5, 9, 6], acute: [14, 15, 13], scalene: [14, 15, 13] };

const IN = 'εγγεγραμμεν\\p{L}*', OUT = 'περιγεγραμμεν\\p{L}*', ROUND = 'κυκλ(?:οσ?|ου|οι|ουσ)';
const TO = '(?:που (?:ειναι )?|(?:that|which) is )?', INTO = '(?:σε|στον|μεσα σε|μεσα στον|γυρω απο) (?:εναν? |τον )?';
/** The first that fits takes its words away, so the adjective goes with what it stands next to. */
const LINES: Array<[TriangleLines, string]> = [
  ['circumcircle', `(?<=(?:${TRIANGLE})(?: αβγ| abc)? )${TO}(?:${IN} ${INTO}${ROUND}|inscribed (?:in|inside) (?:a|the) circle)`],
  ['incircle', `(?<=(?:${TRIANGLE})(?: αβγ| abc)? )${TO}(?:${OUT} ${INTO}${ROUND}|circumscribed (?:about|around) (?:a|the) circle)`],
  ['incircle', `${IN}(?= και (?:τον )?${OUT} ${ROUND})|inscribed(?= and (?:the )?circumscribed circles?)`],
  ['circumcircle', `${OUT}(?= και (?:τον )?${IN} ${ROUND})|circumscribed(?= and (?:the )?inscribed circles?)`],
  ['incircle', `${IN} ${ROUND}|${ROUND} ${TO}${IN}|inscribed circles?|circle ${TO}inscribed|incircle|incent(?:re|er)|εγκεντρο(?:υ)?`],
  ['circumcircle', `${OUT} ${ROUND}|${ROUND} ${TO}${OUT}|circumscribed circles?|circle ${TO}circumscribed|circumcircle|circumcent(?:re|er)|περικεντρο(?:υ)?`],
  ['perpendiculars', 'μεσοκαθετ(?:οι|ουσ|ων|εσ|οσ?|ου|η)|perpendicular bisectors?'],
  ['medians', 'διαμεσ(?:οι|ουσ|ων|εσ)|medians|centroid|βαρυκεντρο(?:υ)?'], ['altitudes', 'υψη|υψων|altitudes|heights|orthocent(?:re|er)|ορθοκεντρο(?:υ)?'], ['bisectors', 'διχοτομ(?:οι|ουσ|ων)|(?:angle )?bisectors'],
  ['median', 'διαμεσ(?:οσ?|ου)(?: αδ| ad| μ_?α)?|median'], ['altitude', 'υψ(?:οσ|ουσ)(?: αδ| ad| υ_?α)?|altitude|height'], ['bisector', 'διχοτομ(?:οσ?|ου)(?: αδ| ad)?|(?:angle )?bisector'],
];
const WORDS = w('αβγ|abc|πλευρ(?:εσ|α|ασ|ων)|sides?|γωνι(?:α|ασ|εσ|ων)|angles?|κορυφη(?:σ)?(?: α)?|vertex(?: a)?|τρεισ|3|three|all|ολα|ολεσ|ολουσ|σημειο|σημεια|point|τομη(?:σ)?|τεμνονται|intersection|meet|where|οπου|κεντρο|centre|center|ακτινα|radius|μαζι|together|circle|κυκλο|μεσα|inside|υποτεινουσα(?:σ|ν)?|hypotenuse|ορθη(?:σ|ν)?|right|στο α|at a|ad|αδ|βαση(?:σ|ν)?|base|προσ|onto|from|down|drawn|dropped|αντιστοιχει|αντιστοιχο|φερουμε|αγεται|corner|foot|perpendicular|opposite|απεναντι|cm|εκατοστα|μηκη|lengths?|ενωνεται|τουσ|του');

const tidy = (said: string) => ` ${foldedWithDigits(said)} `.replace(/\d+(?:\.\d+)?(?: ?[,–-] ?\d+(?:\.\d+)?){2,}/g, (m) => m.replace(/[,–-]/g, ' ')).replace(/(\d),(?=\d)/g, '$1.')
  .replace(/[;!?«»"“”():,]+|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

interface Read { show: TriangleLines[]; kind: Kind | null; sides: [number, number, number] | null; rest: string }
const NUM = '(\\d+(?:\\.\\d+)?)', CM = '(?: ?(?:cm|εκατοστα))?', AND = ' ?(?:και |and )?';

function readWords(said: string): Read | null {
  let t = tidy(said);
  const take = (source: string) => { const m = w(source).exec(t); if (m) t = t.replace(w(source), ' ').replace(/\s+/g, ' '); return m; };
  const show: TriangleLines[] = [];
  for (const [line, source] of LINES) if (take(source) && !show.includes(line)) show.push(line);
  const kinds = KINDS.filter(([, source]) => take(source)).map(([k]) => k);
  if (kinds.length > 1) return null;
  const kind = kinds[0] ?? null;
  let sides: Read['sides'] = null;
  const named = new RegExp(`(?<!\\p{L})(?:α|a) ?=? ?${NUM}${CM}${AND}(?:β|b) ?=? ?${NUM}${CM}${AND}(?:γ|c) ?=? ?${NUM}${CM}`, 'u').exec(t);
  const three = named ?? new RegExp(`(?<![\\p{L}\\d.])${NUM}${CM}${AND}${NUM}${CM}${AND}${NUM}${CM}(?![\\p{L}\\d])`, 'u').exec(t);
  const legs = kind === 'right' && !three ? new RegExp(`καθετ(?:εσ|ων)(?: πλευρ(?:εσ|ων))? ${NUM}${CM}${AND}${NUM}${CM}|legs ${NUM}${AND}${NUM}`, 'u').exec(t) : null;
  const one = kind === 'equilateral' && !three ? new RegExp(`(?:πλευρα(?:σ)?|side) ${NUM}${CM}`, 'u').exec(t) : null;
  if (three) {
    const n = [1, 2, 3].map((i) => Number(three[i]));
    // Without names the longest is the base.
    if (!named) n.unshift(...n.splice(n.indexOf(Math.max(...n)), 1));
    sides = [n[0], n[1], n[2]];
  } else if (legs) {
    const [b, c] = [Number(legs[1] ?? legs[3]), Number(legs[2] ?? legs[4])];
    sides = [Math.round(Math.hypot(b, c) * 1000) / 1000, b, c];
  } else if (one) sides = [Number(one[1]), Number(one[1]), Number(one[1])];
  const said3 = three ?? legs ?? one;
  if (said3) t = t.replace(said3[0], ' ');
  return { show, kind, sides, rest: t.replace(/\s+/g, ' ').trim() };
}

const fitsKind = (kind: Kind | null, [a, b, c]: [number, number, number]) => {
  const [x, y, z] = [a, b, c].sort((p, q) => p - q), turn = x * x + y * y - z * z, none = 2e-3 * z * z;
  return kind === null || (kind === 'right' ? Math.abs(turn) <= none : kind === 'equilateral' ? x === z : kind === 'isosceles' ? x === y || y === z : kind === 'obtuse' ? turn < -none : kind === 'acute' ? turn > none : x !== y && y !== z);
};

/** A triangle with at least one of its lines; one without any is drawn by the older rule. */
export function triangleFrom(said: string): TriangleSpec | null {
  const t = foldedWithDigits(said).replace(VERB, '').replace(/(?: (?:στον πινακα|στη διαφανεια|on the board|on the slide))+[.!]?$/, '');
  if (!has(t, TRIANGLE)) return null;
  const read = readWords(t);
  if (!read?.show.length || leaves(read.rest, w(TRIANGLE), WORDS).length || /\d/.test(read.rest.replace(w('3'), ' '))) return null;
  const [a, b, c] = read.sides ?? SIDES[read.kind ?? 'acute'];
  return closes(a, b, c) && fitsKind(read.kind, [a, b, c]) ? { type: 'triangle', a, b, c, show: read.show.slice(0, 4) } : null;
}

/** Three sides said together with lines to draw, that no triangle has: worth a word, not a drawing. */
export function sidesThatNeverClose(said: string): [number, number, number] | null {
  const t = foldedWithDigits(said);
  const read = has(t, TRIANGLE) ? readWords(t) : null;
  return read?.show.length && read.sides && Math.max(...read.sides) * 2 >= read.sides[0] + read.sides[1] + read.sides[2] ? read.sides : null;
}

const WHOLE: Partial<Record<TriangleLines, TriangleLines>> = { median: 'medians', altitude: 'altitudes', bisector: 'bisectors' };
const ANOTHER = new RegExp(`(?<!\\p{L})(?:ενα|ενοσ|αλλο|αλλου|νεο|νεου|καινουργιο|a|an|another|new) (?:\\p{L}+ )?(?:${TRIANGLE})`, 'u');
const ASKS = w('σχεδιασ(?:ε|εισ|ουμε)|ζωγραφισε|φτιαξε|κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|βαλε|φερε|προσθεσε|γραψε|θελω|τωρα|επισησ|ακομα|ακομη|αυτο|αυτου|μπορεισ|draw|add|show|make|change|turn|put|now|also|too|as|well|it|this|into|be|ιση|ισο|equal|τιμη|στο ιδιο|same|σχημα');
const LESS = 'βγαλε|σβησε|κρυψε|αφαιρεσε|remove|hide|take|away|erase|delete|χωρισ|without', ONLY = 'μονο|only|just|αντι|instead';

/** «Δείξε και τα ύψη», «μόνο τις διαμέσους», «κάνε το ισόπλευρο», «κάνε την πλευρά α 8»: the triangle that is there, changed. */
export function changedTriangle(previous: TriangleSpec, said: string): TriangleSpec | null {
  // "Make it a right triangle" is about this one; «φτιάξε ένα τρίγωνο …» is not.
  if (ANOTHER.test(tidy(said).replace(/^.*?(?<!\p{L})(?:(?:κανε|αλλαξε|μετατρεψε) (?:το|αυτο)|(?:make|turn|change) (?:it|this|that))(?: σε| into| to)?(?= )/u, '').replace(/^ (?:ενα|a|an) /, ' '))) return null;
  const read = readWords(said);
  if (!read) return null;
  let t = read.rest;
  const next: TriangleSpec = { ...previous, show: [...previous.show] };
  const less = has(t, LESS), only = has(t, ONLY);
  if (read.show.length) {
    if (less) next.show = next.show.filter((s) => !read.show.some((x) => x === s || WHOLE[x] === s || WHOLE[s] === x));
    else {
      if (only) next.show = [];
      for (const x of read.show) if (!next.show.includes(x) && !(WHOLE[x] && next.show.includes(WHOLE[x]!))) next.show = [...next.show.filter((s) => WHOLE[s] !== x), x];
    }
    if (next.show.length > 4) return null;
  } else if (less) return null;
  const side = new RegExp(`(?<![\\p{L}\\d])(?:(?:πλευρα|side) )?(α|a|βγ|bc|β|b|γα|αγ|ca|ac|γ|c|αβ|ab) ?(?:=|ιση με|ισον|να ειναι|σε|to|equal to|be|is)? ?${NUM}${CM}(?![\\p{L}\\d])`, 'u').exec(t);
  if (side) {
    const one = setTriangleParam(next, /^(?:α|a|βγ|bc)$/.test(side[1]) ? 'a' : /^(?:β|b|γα|αγ|ca|ac)$/.test(side[1]) ? 'b' : 'c', Number(side[2]));
    if (!one) return null;
    next.a = one.a; next.b = one.b; next.c = one.c;
    t = t.replace(side[0], ' ');
  }
  if (read.sides) [next.a, next.b, next.c] = read.sides;
  else if (read.kind && !side && !fitsKind(read.kind, [next.a, next.b, next.c])) [next.a, next.b, next.c] = SIDES[read.kind];
  if (!closes(next.a, next.b, next.c) || !fitsKind(read.kind, [next.a, next.b, next.c]) || JSON.stringify(next) === JSON.stringify(previous)) return null;
  return leaves(t.replace(/=/g, ' '), w(TRIANGLE), WORDS, ASKS, w(LESS), w(ONLY)).length || /\d/.test(t.replace(w('3'), ' ')) ? null : next;
}

/** The triangle on the slide as one that can take lines; null when what is there is something else. */
export function asTriangle(spec: DiagramSpec): TriangleSpec | null {
  if (spec.type === 'triangle') return spec;
  const sides = spec.type === 'geometry' ? sidesOf(spec) : null;
  return sides && { type: 'triangle', a: sides[0], b: sides[1], c: sides[2], show: [] };
}

/** «του τριγώνου», "to the triangle": the one that is there. */
const THERE = new RegExp(`(?<!\\p{L})(?:του|στο|αυτου|the|this|that) (?:ιδιου |ιδιο |same )?(?:${TRIANGLE})`, 'u');

/**
 * «Σχεδίασε τα ύψη του τριγώνου», «φέρε και τις διαμέσους», with a triangle on the slide: lines for that one,
 * not a new one. `words`: what a tool was given, which begins with no verb.
 */
export function addsToTriangle(spec: DiagramSpec, said: string, words = false): TriangleSpec | null {
  const there = asTriangle(spec), t = tidy(said).replace(/^(?:(?:lumina|λουμινα|παρακαλω|please|τωρα|now|και|and) )+/, '');
  if (!there || (has(t, TRIANGLE) && !THERE.test(t)) || (!words && !/^(?:(?:μπορεισ να|can you|θελω να) )?(?:(?:μονο|only) |σχεδιασ|ζωγραφισ|φτιαξ|κανε|δειξ|βαλε|φερε|προσθεσ|βγαλε|κρυψε|σβησε|αφαιρεσε|draw|add|show|put|remove|hide)/.test(t))) return null;
  const read = readWords(said);
  return read?.show.length && !read.sides && !read.kind ? changedTriangle(there, said) : null;
}
