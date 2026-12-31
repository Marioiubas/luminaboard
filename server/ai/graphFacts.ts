import type { RoomState, VoiceAction } from '../../shared/types';
import { richTextToUnicode } from '../../shared/latexUnicode';
import { graphOf, solveMaths, type Answer } from '../../shared/math/study';
import { tex } from '../../shared/diagram/plot';
import { graphsOnSlide } from './plotRule';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε την κορυφή», «γράψε πού τέμνει τον άξονα x», "write the domain": a fact about the curve of the graph on the slide.
 * The app's own exact study of the function answers, at once; what it does not know is left to the AI.
 */
type Fact = 'vertex' | 'axis' | 'zeros' | 'cross' | 'crossY' | 'extrema' | 'max' | 'min' | 'domain' | 'range' | 'monotony' | 'turns' | 'asymptotes';

const VERB = /^(?:(?:λουμινα|lumina)[, ]+)?(?:(?:σε )?παρακαλω |please |can you |could you |μπορεισ να )?(?:γραψε|γραψεισ|σημειωσε|write|note)(?: (?:μασ|μου|us|me|down))? /;
const OF = '(?: (?:τησ (?:συναρτησησ|παραβολησ|καμπυλησ|γραφικησ παραστασησ)|του γραφηματοσ|(?:of|in|on) the (?:function|parabola|curve|graph)|η (?:συναρτηση|παραβολη|καμπυλη|γραφικη παρασταση)|το γραφημα))?';
const HAS = '(?:που (?:εχει|βρισκεται|βρισκονται|ειναι) |where (?:it has |are |is |its )|where the (?:graph|curve|parabola|function) has )?', THE = '(?:την |τη |τισ |τα |το |τον |η |οι |ο |the |its |a )', LOCAL = '(?:τοπικα |τοπικο |ολικα |ολικο |local |global )?';
const AXIS = (el: string, en: string, flat: string) => `(?:τον |the )?(?:αξονα (?:των )?(?:${el})(?:'? ?(?:${el}))?|(?:${el})'?(?:${el})|${flat}|(?:${en})[ -]?axis)`;
const CUTS = "(?:που (?:τεμνει|κοβει|συνανταει|συναντα)(?: (?:το γραφημα|η (?:γραφικη παρασταση|καμπυλη|παραβολη|συναρτηση)))?|(?:τα |το )?σημει[αο] (?:τομησ|που (?:τεμνει|κοβει))(?: με)?|where (?:it|the (?:graph|curve|parabola|function)) (?:crosses|cuts|meets|intersects|hits))";
const SAID: Array<[Fact, string]> = [
  ['vertex', `${HAS}${THE}(?:κορυφη|vertex)`],
  ['axis', `${THE}(?:αξονα συμμετριασ|axis of symmetry|(?:equation of the )?axis of symmetry|εξισωση του αξονα συμμετριασ)`],
  ['zeros', `(?:${THE}(?:ριζεσ|ριζα|roots?|zeros?)|που μηδενιζεται|where it is zero)`],
  ['cross', `(?:${CUTS} ${AXIS('x|χ', 'x', 'οριζοντιο αξονα')}|${THE}x[ -]intercepts?)`],
  ['crossY', `(?:${CUTS} ${AXIS('y|υ|ψ', 'y', 'κατακορυφο αξονα')}|${THE}y[ -]intercept)`],
  ['extrema', `${HAS}(?:${THE})?${LOCAL}(?:ακροτατα|extrema|turning points)`],
  ['max', `${HAS}(?:${THE})?${LOCAL}(?:μεγιστο|maximum)`],
  ['min', `${HAS}(?:${THE})?${LOCAL}(?:ελαχιστο|minimum)`],
  ['domain', `${THE}(?:πεδιο ορισμου|domain)`],
  ['range', `${THE}(?:συνολο τιμων|range)`],
  ['monotony', `(?:${THE}(?:μονοτονια|monotonicity)|που ειναι (?:γνησιωσ )?(?:αυξουσα|φθινουσα)(?: και (?:που )?(?:ειναι )?(?:γνησιωσ )?(?:αυξουσα|φθινουσα))?|where it (?:is )?(?:increases|decreases|increasing|decreasing)(?: (?:and|or) (?:where it (?:is )?)?(?:increases|decreases|increasing|decreasing))?)`],
  ['turns', `${HAS}(?:${THE})?(?:σημεια καμπησ|σημειο καμπησ|inflection points?)`],
  ['asymptotes', `${HAS}(?:${THE})?(?:ασυμπτωτεσ|ασυμπτωτη|asymptotes?)`],
];
const RULES = SAID.map(([fact, said]) => [fact, new RegExp(`^${said}${OF}[.!]?$`, 'u')] as const);

/** What was asked for, or null. */
export function factAsked(text: string): Fact | null {
  const t = foldGreek(text.trim()).replace(/[’΄´`]/g, "'").replace(/\s+/g, ' '), verb = VERB.exec(t);
  return (verb && RULES.find(([, rule]) => rule.test(t.slice(verb[0].length)))?.[0]) || null;
}

const lines = (a: Answer, id: string): string[] => { const b = a.blocks.find((x) => x.id === id); return b?.ok ? b.lines : []; };
const last = (all: string[], has: RegExp): string | undefined => all.filter((l) => has.test(l)).pop();
/** «$\left(2,\ -1\right)$» → «(2, −1)» */
const plain = (tex: string): string => richTextToUnicode(`$${tex.replace(/\\left|\\right/g, '').replace(/\\ /g, ' ')}$`).replace(/(?<![\p{L}\d)])-(?=[\d√(\p{L}∞])/gu, '−').replace(/ - /g, ' − ').replace(/\((√\d+)\)(?=\/)/g, '$1').replace(/\s+/g, ' ').trim();

/** The fact in one short text, in the language of the lesson. Null: not known for certain. */
export function factOf(fact: Fact, expr: string, el: boolean): string | null {
  // A periodic curve is studied on [0, 2π] only: not the whole of what is drawn.
  if (/sin|cos|tan|cot|ημ|συν|εφ|σφ/.test(expr) || !/x/.test(expr)) return null;
  let a: Answer;
  try { a = solveMaths({ what: 'study', f: expr }, el ? 'el' : 'en'); } catch { return null; }
  if (!a.ok) return null;
  const dots = (kind: string) => a.dots.filter((d) => d.kind === kind).map((d) => plain(d.label));
  const tidy = (l: string) => l.replace(/\*\*/g, '').replace(/\$([^$]+)\$/g, (_m, x: string) => plain(x));
  const zeros = lines(a, 'zeros'), turning = lines(a, 'monotony');
  const parabola = a.dots.filter((d) => d.kind === 'min' || d.kind === 'max');
  switch (fact) {
    case 'vertex': case 'axis': {
      if (!/x\^2(?!\d)|\(.*x.*\)\^2|x²/.test(expr.replace(/\s/g, '')) || parabola.length !== 1 || !isQuadratic(expr)) return null;
      const at = plain(parabola[0].label);
      return fact === 'vertex' ? `${el ? 'Κορυφή' : 'Vertex'}: ${at}` : `${el ? 'Άξονας συμμετρίας' : 'Axis of symmetry'}: x = ${at.slice(1).split(', ')[0]}`;
    }
    case 'zeros': case 'cross': {
      if (!zeros.length) return null;
      const all = dots('zero').concat(dots('touch'));
      if (!all.length) return zeros.some((l) => /Δεν τέμνει τον \$x'x|does not (?:meet|cut|cross)[^$]*\$x\$/i.test(l)) ? (el ? (fact === 'zeros' ? 'Δεν έχει πραγματικές ρίζες' : "Δεν τέμνει τον άξονα x'x") : fact === 'zeros' ? 'It has no real roots' : 'It does not cross the x axis') : null;
      const met = all.map((v) => `(${v}, 0)`).join(', ');
      // The curve comes down to the axis and goes back to the same side.
      const f = graphOf(expr), touches = (x: number) => { const [l, r] = [f?.(x - 1e-3) ?? NaN, f?.(x + 1e-3) ?? NaN]; return l * r > 0; };
      const roots = a.dots.filter((d) => d.kind === 'zero' || d.kind === 'touch'), touching = roots.filter((d) => touches(d.x)).length;
      if (fact === 'cross' && touching) return touching < roots.length ? `${el ? "Κοινά σημεία με τον άξονα x'x" : 'Points on the x axis'}: ${met}` : `${el ? "Εφάπτεται στον άξονα x'x" : 'It touches the x axis'} ${el ? (all.length > 1 ? 'στα' : 'στο') : 'at'} ${met}`;
      if (fact === 'cross') return `${el ? "Τέμνει τον άξονα x'x" : 'It crosses the x axis'} ${el ? (all.length > 1 ? 'στα' : 'στο') : 'at'} ${met}`;
      return `${el ? (all.length > 1 ? 'Ρίζες' : 'Ρίζα') : all.length > 1 ? 'Roots' : 'Root'}: ${all.map((v) => `x = ${v}`).join(', ')}`;
    }
    case 'crossY': {
      const l = last(zeros, /\$y'y\$|\$y\$/), at = l && /: \$([^$]+)\$/.exec(l);
      return at ? `${el ? "Τέμνει τον άξονα y'y στο" : 'It crosses the y axis at'} ${plain(at[1])}` : null;
    }
    case 'extrema': case 'max': case 'min': {
      if (!turning.length) return null;
      const some = [...(fact === 'min' ? [] : dots('max').map((p) => `${el ? 'Τοπικό μέγιστο' : 'Local maximum'}: ${p}`)), ...(fact === 'max' ? [] : dots('min').map((p) => `${el ? 'Τοπικό ελάχιστο' : 'Local minimum'}: ${p}`))];
      return some.length ? some.join('\n') : el ? (fact === 'extrema' ? 'Δεν έχει ακρότατα' : fact === 'max' ? 'Δεν έχει μέγιστο' : 'Δεν έχει ελάχιστο') : fact === 'extrema' ? 'It has no extrema' : fact === 'max' ? 'It has no maximum' : 'It has no minimum';
    }
    case 'domain': { const l = last(lines(a, 'domain'), /D_f =/); return l ? `${el ? 'Πεδίο ορισμού' : 'Domain'}: ${tidy(l).replace(/^D[^=]*=\s*/, '')}` : null; }
    case 'range': {
      const all = lines(a, 'range').filter((l) => /^\$f\\left\(|^\$f\(D_f\)/.test(l)), whole = last(all, /f\(D_f\)/) ?? (all.length === 1 ? all[0] : undefined);
      return whole ? `${el ? 'Σύνολο τιμών' : 'Range'}: ${tidy(whole).split(' = ').pop()!.replace(/^\(−∞, \+∞\)$/, 'R')}` : null;
    }
    case 'monotony': {
      const parts = turning.map((l) => /\*\*([^*]+)\*\*[^$]*\$([^$]+)\$\s*$/.exec(l)).filter((m): m is RegExpExecArray => Boolean(m));
      return parts.length ? parts.map((m) => `${m[1][0].toUpperCase()}${m[1].slice(1)} ${el ? 'στο' : 'on'} ${plain(m[2])}`).join('\n') : null;
    }
    case 'turns': {
      if (!lines(a, 'convexity').length) return null;
      const all = dots('turn');
      return all.length ? `${el ? (all.length > 1 ? 'Σημεία καμπής' : 'Σημείο καμπής') : all.length > 1 ? 'Inflection points' : 'Inflection point'}: ${all.join(', ')}` : el ? 'Δεν έχει σημεία καμπής' : 'It has no inflection points';
    }
    case 'asymptotes': {
      const all = lines(a, 'asymptotes');
      if (!all.length || /γραφική παράσταση|graph/i.test(all[0])) return null;
      const some = [...new Set(all.map((l) => /^(Κατακόρυφη|Οριζόντια|Πλάγια|Vertical|Horizontal|Oblique|Slant)[^:]*: \$([^$]+)\$$/.exec(l)).filter((m): m is RegExpExecArray => Boolean(m)).map((m) => `${m[1]}${el ? ' ασύμπτωτη' : ' asymptote'}: ${plain(m[2])}`))];
      return some.length ? some.join('\n') : el ? 'Δεν έχει ασύμπτωτες' : 'It has no asymptotes';
    }
  }
}

/** Second differences that never change: a parabola, however it is written. */
function isQuadratic(expr: string): boolean {
  const a = solveMaths({ what: 'study', f: expr }, 'en'), l = lines(a, 'convexity')[0] ?? '';
  return /^\$f''\(x\) = -?(?:\\frac\{)?\d+(?:\}\{\d+\})?\$$/.test(l);
}

/** The words to write, beside the graph. Undefined: no such request; null: the AI has to look. */
export function graphFact(text: string, room: RoomState, pointed: { selectedIds?: string[]; touchedId?: string } = {}): VoiceAction | null | undefined {
  const fact = factAsked(text);
  if (!fact) return undefined;
  const graph = graphsOnSlide(room, pointed).filter((g) => g.spec.type === 'graph').pop();
  if (!graph || graph.spec.type !== 'graph') return undefined;
  const curves = (graph.spec.curves ?? []).filter((c) => !c.tangent && !c.deriv), el = room.language !== 'en';
  if (!curves.length || curves.length > 3 || curves.some((c) => !c.expr || c.implicit || c.from !== undefined || c.to !== undefined)) return null;
  const facts = curves.map((c) => ({ name: `y = ${plain(tex(c.expr!)).replace(/(?<=[^\s(=]) ?([+−-]) ?/g, (_m, s: string) => ' ' + (s === '+' ? s : '−') + ' ').replace(/ \(/g, '(')}`, said: factOf(fact, c.expr!, el) }));
  // Only the parabola has a vertex, whatever line is drawn with it. Of anything else, each curve gets its own answer under its name.
  const known = fact === 'vertex' || fact === 'axis' ? facts.filter((f) => f.said) : facts;
  if (!known.length || known.some((f) => !f.said)) return null;
  const said = known.length === 1 ? known[0].said! : known.map((f) => `${f.name}:\n${f.said}`).join('\n');
  return said ? { kind: 'write_on_board', text: said, near: graph.id, side: 'beside' } : null;
}
