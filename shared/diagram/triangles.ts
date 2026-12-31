import type { GeometrySpec } from './types';

const OTHER_THINGS =
  /γωνι|μοιρ|°|κυκλ|υψ[οη]|διαμεσ|διχοτομ|εμβαδ|περιμετρ|ομοι|τετραγων(?!ικ)|angle|degree|circ|altitude|height|median|bisector|area|perimeter|similar|square/;

/**
 * «ένα τρίγωνο με πλευρές 3, 4, 5», "a 3-4-5 triangle": the three sides, or null when the request
 * is about anything more than that. `folded` is lower case, without accents, number words as digits.
 */
export function triangleSides(said: string): [number, number, number] | null {
  if (!/τριγων|triangle/.test(said)) return null;
  const known = sidesOfKind(said);
  if (known) return known;
  // The right angle of its name is no angle to draw; three sides that do not make one are for the AI.
  const right = KINDS.right.test(said), sides = sidesSaid(said.replace(KINDS.right, ' '));
  if (!sides || !right) return sides;
  const [a, b, c] = [...sides].sort((x, y) => x - y);
  return Math.abs(a * a + b * b - c * c) <= 1e-3 * c * c ? sides : null;
}

const N = String.raw`(\d+(?:[.,]\d+)?)(?: ?(?:cm|m|εκατοστα|μετρα))?(?![\p{L}\d])`, AND = '(?: και| and|,)? ';
const KINDS = { right: /(?<!\p{L})(?:ορθογωνι(?:ο|ου)|right(?:[- ]angled?)?)(?!\p{L})/u, equal: /(?<!\p{L})(?:ισοπλευρ(?:ο|ου)|equilateral)(?!\p{L})/u };
const LEGS = new RegExp(`(?:(?:καθετ(?:εσ|ων)(?: πλευρ(?:εσ|ων))?|πλευρεσ καθετεσ)(?: ισεσ με)?|(?:perpendicular sides|legs)(?: of)?)(?: =| μηκουσ)? ${N}${AND}${N}`, 'u');
const LEG = '(?:(?:μια |την |τη )?(?:καθετη(?: πλευρα)?|πλευρα)|(?:one |a |the )?(?:other )?(?:leg|side))(?: of| =| ιση με)? ', LONG = '(?:υποτεινουσα|hypotenuse)(?: of| =| ιση με)? ';
const HYP = [new RegExp(`${LONG}${N}${AND}${LEG}${N}`, 'u'), new RegExp(`${LEG}${N}${AND}${LONG}${N}`, 'u')];
const ONE = new RegExp(`(?:πλευρα(?:σ)?|πλευρεσ|sides?)(?: of| =| μηκουσ)? ${N}`, 'u');
const FILL = /(?<!\p{L})(?:lumina|λουμινα|σχεδιασ(?:ε|εισ)|ζωγραφισε|φτιαξε|κανε|draw|sketch|make|μου|μασ|me|us|ενα|ενοσ|an?|the|το|του|με|που|εχει|with|that|has|of|and|και|τριγων(?:ο|ου)|triangles?|στον πινακα|on the board)(?!\p{L})/gu;

/** «Ορθογώνιο τρίγωνο με κάθετες 6 και 8», "with hypotenuse 13 and one leg 5", «ισόπλευρο με πλευρά 4»: the third side follows. */
function sidesOfKind(folded: string): [number, number, number] | null {
  const n = (s: string) => Number(s.replace(',', '.'));
  const more = (m: RegExpExecArray, kind: RegExp) => /[\p{L}\d]/u.test(folded.replace(m[0], ' ').replace(kind, ' ').replace(FILL, ' '));
  const made = (sides: number[]): [number, number, number] | null => (sides.every((x) => x > 0 && x <= 10_000) ? [sides[0], sides[1], sides[2]] : null);
  if (KINDS.right.test(folded)) {
    const legs = LEGS.exec(folded);
    if (legs) return more(legs, KINDS.right) ? null : made([n(legs[1]), n(legs[2]), Math.hypot(n(legs[1]), n(legs[2]))]);
    const first = HYP[0].exec(folded), m = first ?? HYP[1].exec(folded);
    if (!m || more(m, KINDS.right)) return null;
    const [long, leg] = first ? [n(m[1]), n(m[2])] : [n(m[2]), n(m[1])];
    return long > leg ? made([leg, Math.sqrt(long * long - leg * leg), long]) : null;
  }
  const one = KINDS.equal.test(folded) ? ONE.exec(folded) : null;
  return one && !more(one, KINDS.equal) ? made([n(one[1]), n(one[1]), n(one[1])]) : null;
}

/** A side as it is written: 13, 3,61 or, when only its square is whole, the root itself. */
export function sideWritten(x: number, el: boolean): string {
  const square = Math.round(x * x);
  if (Math.abs(Math.round(x * 1000) / 1000 - x) > 1e-9 && Math.abs(x * x - square) < 1e-9 * square && square < 1e6) {
    let out = Math.floor(Math.sqrt(square));
    while (square % (out * out)) out--;
    return `$${out > 1 ? out : ''}\\sqrt{${square / (out * out)}}$`;
  }
  const s = String(Math.round(x * 100) / 100);
  return el ? s.replace('.', ',') : s;
}

function sidesSaid(folded: string): [number, number, number] | null {
  const rest = folded.replace(/triangles?/g, ' ');
  if (OTHER_THINGS.test(rest)) return null;
  // «3,4,5» is three numbers; «2,5» on its own is a decimal.
  const apart = rest.replace(/\d+(?:\s*,\s*\d+){2,}/g, (m) => m.replace(/,/g, ' '));
  const found = apart.match(/\d+(?:[.,]\d+)?/g) || [];
  if (found.length !== 3) return null;
  if (!/πλευρ|side/.test(rest) && !/\d\s*[-–,x]\s*\d+\s*[-–,x]\s*\d/.test(rest)) return null;
  const n = found.map((x) => Number(x.replace(',', '.')));
  return n.every((x) => x > 0 && x <= 10_000) ? [n[0], n[1], n[2]] : null;
}

/** Can these three lengths close into a triangle? */
export function isTriangle([a, b, c]: [number, number, number]): boolean {
  const longest = Math.max(a, b, c);
  return a + b + c - longest > longest * (1 + 1e-9);
}

/** The triangle drawn to scale: right-angled ones stand on a leg, the rest on their longest side. */
export function triangleSpec(sides: [number, number, number], lang: 'el' | 'en'): GeometrySpec {
  const el = lang === 'el';
  const [A, B, C] = el ? ['Α', 'Β', 'Γ'] : ['A', 'B', 'C'];
  const [s, m, l] = [...sides].sort((x, y) => x - y);
  const right = Math.abs(s * s + m * m - l * l) <= 1e-3 * l * l;
  const say = (x: number) => sideWritten(x, el), equal = l - s < 1e-9 * l;
  // Right: the right angle at A, the legs along the axes. Otherwise B–C is the base, A above it.
  const x = (m * m + l * l - s * s) / (2 * l);
  const at = right ? { a: [0, 0], b: [m, 0], c: [0, s] } : { a: [x, Math.sqrt(Math.max(0, m * m - x * x))], b: [0, 0], c: [l, 0] };
  const point = (name: string, [px, py]: number[]) => ({ name, x: px, y: py });
  return {
    type: 'geometry',
    title: el ? (right ? 'Ορθογώνιο τρίγωνο' : equal ? 'Ισόπλευρο τρίγωνο' : 'Τρίγωνο') : right ? 'Right triangle' : equal ? 'Equilateral triangle' : 'Triangle',
    points: [point(A, at.a), point(B, at.b), point(C, at.c)],
    polygons: [{ points: [A, B, C] }],
    segments: [
      { from: A, to: B, label: say(m) },
      { from: A, to: C, label: say(s) },
      { from: B, to: C, label: say(l) },
    ],
    angles: right ? [{ at: A, from: B, to: C, right: true }] : [],
  };
}
