import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREY, ORANGE, RED, SLATE, equals, line, number, plain, rad, say, touches, type Lang } from './exactKit';
import { primBounds } from './bounds';

/** Light going from one material to another: Snell's law, or total reflection past the critical angle. */
export interface RefractionSpec {
  type: 'refraction';
  title?: string;
  /** The material the light comes from, and the one it meets. */
  n1: number;
  n2: number;
  /** Of incidence, in degrees from the normal. */
  angle: number;
}

export const MATERIALS: Array<[number, string, string]> = [[1, 'αέρας', 'air'], [1.33, 'νερό', 'water'], [1.47, 'λάδι', 'oil'], [1.5, 'γυαλί', 'glass'], [2.42, 'διαμάντι', 'diamond']];
const named = (n: number, lang: Lang) => { const m = MATERIALS.find(([x]) => Math.abs(x - n) < 1e-9); return m ? m[lang === 'el' ? 1 : 2] : ''; };

export const sanitizeRefraction = (o: Record<string, unknown>, title?: string): RefractionSpec => ({ type: 'refraction', ...(title ? { title } : {}), n1: number(o.n1, 1, 3, 1), n2: number(o.n2, 1, 3, 1.33), angle: number(o.angle, 0, 89, 45) });

/** The angle of refraction, null when all the light goes back; and the critical angle, null when there is none. */
export function refractionAngles(s: RefractionSpec): { out: number | null; critical: number | null } {
  const sin = (s.n1 * Math.sin(rad(s.angle))) / s.n2, deg = (x: number) => (Math.asin(x) * 180) / Math.PI;
  return { out: sin > 1 + 1e-9 ? null : deg(Math.min(1, sin)), critical: s.n1 > s.n2 ? deg(s.n2 / s.n1) : null };
}

export const refractionTitle = (s: RefractionSpec, lang: Lang) => (refractionAngles(s).out === null ? (lang === 'el' ? 'Ολική ανάκλαση' : 'Total internal reflection') : lang === 'el' ? 'Διάθλαση του φωτός' : 'Refraction of light');
const r1 = (n: number) => String(Math.round(n * 10) / 10);
export const describeRefraction = (s: RefractionSpec) => { const a = refractionAngles(s); return `light from ${named(s.n1, 'en') || 'a material'} (n1 = ${s.n1}) to ${named(s.n2, 'en') || 'a material'} (n2 = ${s.n2}), incidence ${r1(s.angle)}°, ${a.out === null ? 'total internal reflection' : `refraction ${r1(a.out)}°`}${a.critical === null ? '' : `, critical angle ${r1(a.critical)}°`}`; };
export const refractionParams = (s: RefractionSpec): DiagramParam[] => [
  { name: 'angle', label: 'θ₁', value: s.angle, min: 0, max: 85, step: 1, unit: '°' },
  { name: 'n1', label: 'n₁', value: s.n1, min: 1, max: 2.5, step: 0.01 }, { name: 'n2', label: 'n₂', value: s.n2, min: 1, max: 2.5, step: 0.01 },
];

export function layoutRefraction(s: RefractionSpec, lang: Lang): DiagramPrim[] {
  const el = lang === 'el', d: DiagramPrim[] = [];
  const { out, critical } = refractionAngles(s);
  // The denser material lies below, so light that leaves it comes up from there.
  const up = s.n1 > s.n2 ? -1 : 1;
  const W = 250, H = 165, L = 190;
  const tint = (n: number) => (n <= 1.001 ? '#ffffff' : n < 1.4 ? '#dbeafe' : n < 2 ? '#bfdbfe' : '#93c5fd');
  const [above, below] = up > 0 ? [s.n1, s.n2] : [s.n2, s.n1];
  d.push({ t: 'rect', x: -W, y: -H, w: 2 * W, h: H, fill: tint(above), c: '#ffffff', sw: 0.5, o: 1 }, { t: 'rect', x: -W, y: 0, w: 2 * W, h: H, fill: tint(below), c: '#ffffff', sw: 0.5, o: 1 });
  d.push(line(-W, 0, W, 0, { w: 3, c: SLATE }), line(0, -H, 0, H, { w: 1.6, c: GREY, dash: true }));
  // A ray at this angle from the normal: on which side of it, and in which material.
  const end = (deg: number, side: 1 | -1, far: 1 | -1): [number, number] => { const l = Math.min(L, (W - 8) / Math.max(1e-6, Math.sin(rad(deg))), (H - 8) / Math.max(1e-6, Math.cos(rad(deg)))); return [side * l * Math.sin(rad(deg)), far * up * l * Math.cos(rad(deg))]; };
  const ray = (from: [number, number], to: [number, number], c: string, w = 3.2, dash = false) => {
    const m: [number, number] = [from[0] + (to[0] - from[0]) * 0.55, from[1] + (to[1] - from[1]) * 0.55];
    d.push(line(from[0], from[1], m[0], m[1], { c, w, arrow: 'end', ...(dash ? { dash } : {}) }), line(m[0], m[1], to[0], to[1], { c, w, ...(dash ? { dash } : {}) }));
  };
  const zero: [number, number] = [0, 0];
  const into = end(s.angle, -1, -1), back = end(s.angle, 1, -1);
  ray(into, zero, RED);
  // Some of the light always goes back; past the critical angle all of it does.
  if (out === null) ray(zero, back, RED); else if (s.angle > 0.5) ray(zero, back, ORANGE, 1.8, true);
  const on = out === null ? null : end(out, 1, 1);
  if (on) ray(zero, on, BLUE);
  // The angles, from the normal: a ray at `deg` on `side`, in the material the light comes from (-1) or goes to (1).
  const marks: Array<[number, 1 | -1, 1 | -1, string, string]> = [[s.angle, -1, -1, '\\theta_1', RED], [s.angle, 1, -1, '\\theta_1', out === null ? RED : ORANGE], ...(out === null ? [] : [[out, 1, 1, '\\theta_2', BLUE] as [number, 1 | -1, 1 | -1, string, string]])];
  for (const [deg, side, far, name, c] of marks) {
    // The letter goes where the angle is wide enough for it; an angle too narrow for one is told by the numbers below.
    const middle = Math.max(64, 21 / Math.tan(rad(Math.max(1, deg) / 2)));
    if (middle > 125) continue;
    const base = far * up > 0 ? 90 : 270, turn = side * far * up > 0 ? -deg : deg;
    const [a0, a1] = [Math.min(base, base + turn), Math.max(base, base + turn)].map(rad);
    const mid = rad(base + turn / 2);
    d.push({ t: 'arc', cx: 0, cy: 0, r: 42, a0, a1, c, w: 2 }, say(middle * Math.cos(mid), middle * Math.sin(mid), `$${name}$`, { size: 18, c }));
  }
  for (const [i, n, y] of [[1, s.n1, -up], [2, s.n2, up]] as const) {
    const name = named(n, lang);
    // In the corner no ray goes through.
    const at = ([[-1, H - 20], [-1, 20], [1, H - 20], [1, 20]] as const).map(([side, from]) => say(side * (W - 10), y * from, `${name ? `${name}, ` : ''}$n_${i} = ${plain(n, lang)}$`, { size: 17, c: SLATE, align: side < 0 ? 'left' : 'right' }));
    d.push(at.find((l) => { const o = primBounds(l); return !d.some((p) => p.t === 'line' && touches({ x1: o.x1 - 5, y1: o.y1 - 2, x2: o.x2 + 5, y2: o.y2 + 2 }, p)); }) ?? at[0]);
  }
  let y = H + 32;
  const tell = (text: string, gap = 34) => { d.push(say(0, y, text, { size: 18, c: SLATE })); y += gap; };
  const sin = el ? 'ημ' : '\\sin', at = (n: number) => `${equals(n, lang, 1)}^\\circ`;
  tell(`$n_1\\,${sin}\\theta_1 = n_2\\,${sin}\\theta_2$`);
  tell(`$\\theta_1 ${at(s.angle)}$${out === null ? '' : `,  $\\theta_2 ${at(out)}$`}${critical === null ? '' : `,  $\\theta_{crit} ${at(critical)}$`}`);
  tell(out === null ? (el ? 'Πάνω από την κρίσιμη γωνία: ολική ανάκλαση' : 'Past the critical angle: all the light goes back')
    : s.angle < 0.5 ? (el ? 'Κάθετη πρόσπτωση: δεν αλλάζει διεύθυνση' : 'Along the normal: it does not turn')
      : Math.abs(s.n1 - s.n2) < 1e-9 ? (el ? 'Ίδιος δείκτης διάθλασης: περνά ευθεία' : 'Same refractive index: it goes straight on')
        : s.n1 < s.n2 ? (el ? 'Σε πυκνότερο υλικό πλησιάζει την κάθετο' : 'Into a denser material it turns towards the normal') : el ? 'Σε αραιότερο υλικό απομακρύνεται από την κάθετο' : 'Into a rarer material it turns away from the normal');
  return d;
}
