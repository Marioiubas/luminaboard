import { figureParamNamed } from './figures';
import { modelParamNamed } from './models';
import { statsParamNamed } from './stats';
import { exactParams, isExact, setExactParam } from './exact';
import type { DiagramParam, DiagramSpec, GraphSpec, ProjectileSpec } from './types';

/**
 * Living diagrams: the numbers a teacher can change on a drawn diagram (sliders, or by voice),
 * and the diagram after a change. Graph curves may use letters besides x ("a*x^2 + b"); a
 * projectile has its launch speed, angle, height and gravity.
 */

const KNOWN = ['arcsin', 'arccos', 'arctan', 'sqrt', 'cbrt', 'sin', 'cos', 'tan', 'cot', 'exp', 'abs', 'log', 'ln', 'pi', 'ημ', 'συν', 'εφ', 'σφ', 'π'];
const RESERVED = new Set(['x', 'y', 't', 'e', 'π']);

export function isParamName(name: string): boolean {
  return /^[a-zα-ω]$/.test(name) && !RESERVED.has(name);
}

/** Letters an expression uses besides x, y, t, e and function names ("a*x^2+b*sin(kx)" → a, b, k). */
export function freeLetters(expr: string): string[] {
  const found = new Set<string>();
  for (const word of expr.toLowerCase().match(/[a-zα-ωάέήίόύώ]+/g) || []) {
    let rest = word;
    while (rest) {
      const name = KNOWN.find((k) => rest.startsWith(k));
      if (name) rest = rest.slice(name.length);
      else {
        if (isParamName(rest[0])) found.add(rest[0]);
        rest = rest.slice(1);
      }
    }
  }
  return [...found].sort();
}

const PROJECTILE_DEFAULT = { v0: 20, height: 20, g: 9.81 };

function projectileParams(spec: ProjectileSpec): DiagramParam[] {
  const out: DiagramParam[] = [];
  if (spec.launch === 'angled') out.push({ name: 'angle', label: 'θ', value: spec.angle ?? 45, min: 10, max: 80, step: 1, unit: '°' });
  out.push({ name: 'v0', label: 'υ₀', value: spec.v0 ?? PROJECTILE_DEFAULT.v0, min: 1, max: 60, step: 0.5, unit: 'm/s' });
  if (spec.launch === 'horizontal') out.push({ name: 'height', label: 'h', value: spec.height ?? PROJECTILE_DEFAULT.height, min: 1, max: 120, step: 0.5, unit: 'm' });
  out.push({ name: 'g', label: 'g', value: spec.g ?? PROJECTILE_DEFAULT.g, min: 1, max: 25, step: 0.01, unit: 'm/s²' });
  return out;
}

function graphParams(spec: GraphSpec): DiagramParam[] {
  const declared = spec.params || [];
  const used = new Set(spec.curves.flatMap((c) => (c.expr ? freeLetters(c.expr) : [])));
  const out = declared.filter((p) => used.has(p.name) || !spec.curves.some((c) => c.expr));
  for (const name of used) if (!out.some((p) => p.name === name)) out.push({ name, value: 1, min: -5, max: 5, step: 0.1 });
  return out.slice(0, 4);
}

/** The numbers on a diagram that can be changed live; empty when there are none. */
export function diagramParams(spec: DiagramSpec): DiagramParam[] {
  if (spec.type === 'graph') return graphParams(spec);
  if (spec.type === 'projectile') return projectileParams(spec);
  if (isExact(spec)) return exactParams(spec);
  return [];
}

/** The values a graph's curves are drawn with. */
export function graphParamValues(spec: GraphSpec): Record<string, number> {
  return Object.fromEntries(graphParams(spec).map((p) => [p.name, p.value]));
}

/** Finds a parameter by what the teacher called it: «a», «θ», «γωνία», «ταχύτητα», «g», «βαρύτητα». */
export function resolveParamName(spec: DiagramSpec, said: string): string | null {
  const params = diagramParams(spec);
  const s = said.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!s) return params.length === 1 ? params[0].name : null;
  const direct = params.find((p) => p.name === s || (p.label || '').toLowerCase() === s);
  if (direct) return direct.name;
  const aliases: Record<string, RegExp> = {
    angle: /^(θ|φ|theta|phi|γωνια|angle)/,
    v0: /^(υ0|υ₀|v0|v₀|u0|ταχυτητα|αρχικη ταχυτητα|speed|velocity|initial)/,
    height: /^(h|υψος|height|ύψος)/,
    z: /^(z|ατομικ|πρωτονι|atomic|proton)/,
    a: /^(?:f_?1|υ_?1|v_?1|α$|πρωτη|first|δυναμη$|force$|(?:το )?μετρο|size)/,
    b: /^(?:f_?2|υ_?2|v_?2|β$|δευτερη|second)/,
    f: /^(?:εστιακη|focal)/,
    p: /^(?:αποσταση|αντικειμενο|object|distance)/,
    g: /^(g|βαρυτητα|επιταχυνση βαρυτητας|gravity)/,
  };
  // On these the letters are other things: the sides of a triangle, a speed, a mass.
  if (spec.type === 'triangle') return ({ α: 'a', a: 'a', αλφα: 'a', βγ: 'a', bc: 'a', β: 'b', b: 'b', βητα: 'b', αγ: 'b', γα: 'b', ca: 'b', ac: 'b', γ: 'c', c: 'c', γαμμα: 'c', γαμα: 'c', αβ: 'c', ab: 'c' } as Record<string, string>)[s.replace(/^(?:(?:η |την |the )?(?:πλευρα|side) )/, '')] ?? null;
  if (spec.type === 'circular') return /^(?:ακτινα|radius)/.test(s) ? 'r' : /^(?:ταχυτητα|speed|velocity|υ$|v$)/.test(s) ? 'v' : /^(?:μαζα|mass)/.test(s) && spec.m ? 'm' : null;
  if (spec.type === 'pulley') return /^(?:m_?1|m₁|(?:η |την |the )?(?:πρωτη|first) (?:μαζα|mass))/.test(s) ? 'm1' : /^(?:m_?2|m₂|(?:η |την |the )?(?:δευτερη|second) (?:μαζα|mass))/.test(s) ? 'm2' : null;
  if (spec.type === 'refraction') return /^(?:γωνια|angle|θ)/.test(s) ? 'angle' : /^(?:n_?1|n₁)/.test(s) ? 'n1' : /^(?:n_?2|n₂|(?:refractive )?index|δεικτης|δεικτησ)/.test(s) ? 'n2' : null;
  if (spec.type === 'field') return /^(?:q_?1|q₁|(?:το |the )?(?:πρωτο|αριστερο|first|left)|φορτιο$|charge$)/.test(s) ? 'q1' : /^(?:q_?2|q₂|(?:το |the )?(?:δευτερο|δεξι|second|right))/.test(s) && spec.q2 !== undefined ? 'q2' : null;
  if (spec.type === 'figure') return figureParamNamed(spec, s);
  if (spec.type === 'model') return modelParamNamed(spec, s);
  if (spec.type === 'stats') return statsParamNamed(spec, s);
  // On a circle and a parabola «a» has another name.
  if (spec.type === 'conic' && /^(?:ακτινα|radius|r$|ρ$|παραμετροσ|παραμετρος|parameter|p$)/.test(s)) return 'a';
  if (spec.type === 'tree') return params.find((p) => (p.label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 4) === s.slice(0, 4))?.name ?? null;
  for (const p of params) if (aliases[p.name]?.test(s)) return p.name;
  return null;
}

/** The diagram with one parameter changed (clamped to its range); null when it has no such parameter. */
export function setDiagramParam(spec: DiagramSpec, name: string, value: number): DiagramSpec | null {
  if (!Number.isFinite(value)) return null;
  const param = diagramParams(spec).find((p) => p.name === name);
  if (!param) return null;
  const v = Math.min(param.most ?? param.max, Math.max(param.least ?? param.min, value));
  if (spec.type === 'projectile') {
    const next: ProjectileSpec = { ...spec, [name]: v };
    // Any number makes the drawing quantitative; fill in the rest so it stays consistent.
    next.v0 ??= PROJECTILE_DEFAULT.v0;
    if (next.launch === 'horizontal') next.height ??= PROJECTILE_DEFAULT.height;
    next.g ??= PROJECTILE_DEFAULT.g;
    return next;
  }
  if (isExact(spec)) return setExactParam(spec, name, v);
  if (spec.type === 'graph') {
    const params = graphParams(spec).map((p) => (p.name === name ? { ...p, value: v } : p));
    return { ...spec, params };
  }
  return null;
}

/** The value a slider reads, for messages ("a = 2,5"). */
export function formatParam(p: DiagramParam, lang: 'el' | 'en' = 'el'): string {
  const decimals = p.step >= 1 ? 0 : p.step >= 0.1 ? 1 : 2;
  const n = p.value.toFixed(decimals);
  return `${p.label || p.name} = ${lang === 'el' ? n.replace('.', ',') : n}${p.unit ? (p.unit === '°' ? '°' : ` ${p.unit}`) : ''}`;
}
