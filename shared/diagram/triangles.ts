import type { GeometrySpec } from './types';

const OTHER_THINGS =
  /γωνι|μοιρ|°|κυκλ|υψ[οη]|διαμεσ|διχοτομ|εμβαδ|περιμετρ|ομοι|τετραγων(?!ικ)|angle|degree|circ|altitude|height|median|bisector|area|perimeter|similar|square/;

/**
 * «ένα τρίγωνο με πλευρές 3, 4, 5», "a 3-4-5 triangle": the three sides, or null when the request
 * is about anything more than that. `folded` is lower case, without accents, number words as digits.
 */
export function triangleSides(folded: string): [number, number, number] | null {
  if (!/τριγων|triangle/.test(folded)) return null;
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
  const say = (x: number) => (el ? String(x).replace('.', ',') : String(x));
  // Right: the right angle at A, the legs along the axes. Otherwise B–C is the base, A above it.
  const x = (m * m + l * l - s * s) / (2 * l);
  const at = right ? { a: [0, 0], b: [m, 0], c: [0, s] } : { a: [x, Math.sqrt(Math.max(0, m * m - x * x))], b: [0, 0], c: [l, 0] };
  const point = (name: string, [px, py]: number[]) => ({ name, x: px, y: py });
  return {
    type: 'geometry',
    title: el ? (right ? 'Ορθογώνιο τρίγωνο' : 'Τρίγωνο') : right ? 'Right triangle' : 'Triangle',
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
