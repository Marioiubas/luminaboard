import type { DiagramElement, RoomState, VoiceAction } from '../../shared/types';
import { readCurve } from '../../shared/diagram/plot';
import { foldedWithDigits } from './spokenNumbers';
import { spokenFormula, spokenPoint } from './spokenFormula';

/**
 * «Σχεδίασε την χι τετράγωνο στους ίδιους άξονες», "draw an x and y axis": plots that can be read
 * for certain are drawn at once, without the AI. Anything less clear is left to it.
 */

const VERB = /^(?:(?:lumina|λουμινα) )?(?:(?:σε )?παρακαλω |please |(?:can|could) you (?:please )?|μπορεισ να )?(?:σχεδιασε|σχεδιασεισ|ζωγραφισε|κανε|κανεισ|φτιαξε|φτιαξεισ|βαλε|βαλεισ|δειξε|προσθεσε|προσθεσεισ|draw|plot|graph|sketch|add|put|show|make)(?: μου| μασ| τουσ| me| us)?(?: (?:στον πινακα|on the board))? /u;
const PLACE = '(?:πανω )?(?:στουσ|στον|στο|στα|στη|στην|σε|on|onto|to|in|into|over)(?: (?:αυτουσ|αυτον|αυτο|αυτα|ιδιουσ|ιδιο|ιδια|υπαρχον|υπαρχοντεσ|the|that|this|those|these|same|existing|current|previous|first|x|y|χι|ψι|και|and|τουσ|το|τα|ηδη|προηγουμενο|προηγουμενουσ|πρωτο|ενα))* (?:αξονεσ|αξονα|γραφημα|διαγραμμα|γραφικη παρασταση|συστημα(?: αξονων| συντεταγμενων)?|graph|axes|axis|plot|diagram|coordinate system|one)';
const ON_IT = `${PLACE}(?: (?:που|that|which|you|i|we) .*)?`;
/** «στο ίδιο γράφημα την …», said first. */
const LEADING = new RegExp(`^(?:(?:και|also) )?${PLACE} (?:και |also )?(?=(?:την|τη|το|μια|ενα|the|a|an|y|f|ψι|ψ) )`, 'u');
const TAIL = new RegExp(`[ ,]*(?:${ON_IT}|(?:πανω )?(?:σε αυτ(?:ο|ουσ|α)|εκει|ακριβωσ εκει|(?:on|to) (?:it|them|there)|there|as well|too|επισησ)|in the same (?:axes|graph))$`, 'u');
const HEAD = /^(?:(?:και|also|now|τωρα|επισησ) )*(?:(?:τη|την|το|τον|τισ|τα|μια|ενα|εναν|the|a|an) )?(?:(?:γραφικη παρασταση|γραφημα|καμπυλη|παραβολη|ευθεια|graph|curve|plot|line|parabola)(?: (?:τησ|του|of|for|με εξισωση|with equation))?(?: the)? )?(?:(?:συναρτηση(?:σ)?|function|εξισωση(?:σ)?|equation) )?(?:(?:την|τη|το) )?/u;
const AXES = /^(?:(?:τουσ|ενα|εναν|τον|το|μια|the|a|an|some|empty|blank|κενουσ|αδειουσ|new|νεουσ|just|μονο) )*(?:(?:x|χι|χ)(?: ?(?:και|and|,|-)? ?)(?:y|ψι|ψ|υψιλον)[ -]*)?(?:(?:ορθοκανονικο|ορθογωνιο|καρτεσιανο|cartesian) )*(?:αξονεσ|αξονα|συστημα(?: συντεταγμενων| αξονων)|axes|axis|coordinate (?:system|axes|plane))(?: (?:(?:των |του |με |with |for )?(?:x|χι|χ)(?: ?(?:και|and|,|-) ?)(?:των |του )?(?:y|ψι|ψ|υψιλον)|συντεταγμενων))?$/u;
const FRESH = /(?<!\p{L})(?:νεο|νεουσ|καινουργιο|καινουργιουσ|ξεχωριστ\p{L}*|αλλο|αλλουσ|new|separate|another) (?:γραφημα|αξονεσ|διαγραμμα|συστημα|graph|axes|plot)|separately|ξεχωριστα/u;

export const meansExisting = (said: string): boolean => {
  const t = foldedWithDigits(said).replace(/[.;!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
  return !FRESH.test(t) && (new RegExp(`(?<!\\p{L})${ON_IT}`, 'u').test(t) || /(?<!\p{L})(?:existing|υπαρχον|υπαρχοντεσ|ιδιουσ αξονεσ|ιδιο γραφημα)(?!\p{L})/u.test(t));
};

/** The graphs on the open slide, the one pointed at or last touched at the end. */
export function graphsOnSlide(room: RoomState, pointed: { selectedIds?: string[]; touchedId?: string } = {}): DiagramElement[] {
  const page = room.pages.find((p) => p.id === room.currentPageId);
  const all = (page?.elements || []).filter((el): el is DiagramElement => el.kind === 'diagram').sort((a, b) => a.createdAt - b.createdAt);
  const rank = (el: DiagramElement) => (pointed.selectedIds?.includes(el.id) ? 2 : el.id === pointed.touchedId ? 1 : 0);
  return all.sort((a, b) => rank(a) - rank(b));
}

/** «μια ευθεία που την ακουμπάει μόνο στο σημείο με x ίσο με 2»: where a line touches the curve. */
export function touchPoint(said: string): string | null {
  const t = foldedWithDigits(said).replace(/[.;!?]+$/, '').replace(/\s+/g, ' ').trim();
  const m = /(?<!\p{L})(?:ακουμπ|αγγιζ|εφαπτ|touch|tangent)\p{L}*(?: .*?)? (?:στο|οταν|για|at|where|when)(?: (?:το|the|σημειο|point|οπου|where|με|with))*(?: (?:x|χι|χ))?(?: (?:ισον?|ειναι|=|equals|equal|is))?(?: (?:με|to))? (\S+(?: \S+){0,3})$/u.exec(t);
  const at = m && spokenPoint(m[1]);
  return at && !/oo/.test(at) ? at : null;
}

/** The AI worked such a line out by itself, and wrongly: the app draws the tangent of the curve that is there. */
export function tangentNotGuessed(step: VoiceAction, said: string, room: RoomState): VoiceAction {
  if (step.kind !== 'plot' || step.at || step.functions?.length !== 1 || /(?<!\p{L})(?:y|ψι|ψ)(?!\p{L})/u.test(foldedWithDigits(said))) return step;
  const at = touchPoint(said), line = readCurve(step.functions[0]);
  if (!at || !line || line.kind !== 'curve' || line.curve.implicit || /x\s*(?:\^|\*\*)|x\s*\*?\s*x|\/\s*\(?[^)]*x|[a-z]{2,}|\|/i.test(line.curve.expr ?? 'x^2')) return step;
  if (!graphsOnSlide(room).some((el) => el.spec.type === 'graph' && el.spec.curves.length > 0)) return step;
  const { functions: _guessed, ...rest } = step;
  return { ...rest, at };
}

/** What to plot, from the words after «σχεδίασε» / "draw". Null when it is not a plot that can be read for certain. */
export function plotFrom(said: string, hasGraph = false): VoiceAction | null {
  let t = foldedWithDigits(said).replace(/[.;!?]+$/, '').replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').trim();
  const fresh = FRESH.test(t);
  if (AXES.test(t)) return { kind: 'plot', ...(fresh || /(?<!\p{L})(?:new|νεουσ)(?!\p{L})/u.test(t) ? { fresh: true } : {}) };
  t = t.replace(TAIL, '').replace(/ (?:in|on|σε|στο|στουσ) (?:a |an |ενα |μια )?(?:new|separate|another|νεο|νεουσ|καινουργιο|καινουργιουσ|αλλο|αλλουσ|ξεχωριστ\p{L}*) (?:γραφημα|αξονεσ|διαγραμμα|graph|axes|plot)$/u, '').trim();
  if (hasGraph) {
    const tangent = /^(?:(?:την|τη|μια|the|a) )?(?:εφαπτομενη|tangent(?: line)?)(?: (?:τησ|του|to it|to the (?:curve|graph)))?(?: γραφικησ παραστασησ| καμπυλησ)? (?:στο|στο σημειο|για|οταν|at|where|when)(?: (?:το|the point|σημειο))?(?: (?:με|with))?(?: ?(?:x|χι|χ)(?: ?0)?(?: ισον| =| is| equals)?)? (.+)$/u.exec(t);
    const at = tangent && spokenPoint(tangent[1]);
    if (at && !/oo/.test(at)) return { kind: 'plot', at };
    if (/^(?:στο ιδιο(?: γραφημα)? |on the same (?:graph |axes )?)?(?:(?:και|also|and) )?(?:μια|την|a|the) (?:straight )?(?:ευθεια|γραμμη|line) (?:που|that|which) /u.test(t)) {
      const touch = touchPoint(t);
      if (touch) return { kind: 'plot', at: touch };
    }
    if (/^(?:(?:και|also) )?(?:την |τη |the |its )?(?:παραγωγο|derivative)(?: (?:τησ|του|of it))?$/u.test(t)) return { kind: 'plot', derivative: true };
  }
  // «a x plus b»: the letter a, not the article.
  if (/ (?:plus|minus|\+|-) (?:b|c)(?! ?\p{L})/u.test(t)) t = t.replace(/(?<!\p{L})a x(?!\p{L})/u, 'ax');
  t = t.replace(LEADING, '');
  const line = /^(?:(?:και|also|την|τη|μια|the|a|κατακορυφη|vertical) )*(?:ευθεια|line) /u.test(t);
  t = t.replace(HEAD, '').trim();
  // "x squared and 2x": two curves, when each side can be read for certain by itself.
  const sides = t.split(/, | (?:και|and) /u).map((p) => p.replace(/^(?:και|and) /u, '').trim());
  if (sides.length > 1 && sides.length <= 4) {
    const each = sides.map((p) => (/^(?:(?:την|τη|the) )?(?:x|χι|χ)$/u.test(p) ? { functions: ['y = x'] } : plotFrom(p)));
    return each.every((p) => p?.functions?.length === 1) ? { kind: 'plot', functions: each.flatMap((p) => p!.functions!), ...(fresh ? { fresh: true } : {}) } : null;
  }
  // «με» starts a condition: that is for the AI.
  if (!t || /(?<!\p{L})(?:και|and|με|with|where|οπου|απο|from|για|for|which|που|that)(?!\p{L})/u.test(t)) return null;
  const named = /^(?:y|ψι|ψ|f|g|εφ|φ)(?!\p{L}{2})/u.test(t);
  const expr = spokenFormula(t.replace(/(?<!\p{L})(?:ψι|ψ)(?!\p{L})/gu, 'y'));
  // «Show the next one», "draw the exit": an x inside a word is not the variable.
  if (expr && (expr.match(/[a-z]{3,}/gi) ?? []).some((w) => !/^(?:(?:arc)?(?:sin|cos|tan|cot)h?|exp|sqrt|cbrt|abs|log|ln|sec|csc|pi|frac|cdot|left|right|[a-e]x|x+)+$/i.test(w))) return null;
  if (!expr || /[<>]/.test(expr) || !/x/.test(expr) || (expr === 'x' && !named)) return null;
  const read = readCurve(expr);
  // «την ευθεία χ ίσον 2»: a vertical line. Without the word, x = 2 may be a place on the graph.
  if (read?.kind === 'line' && line) return { kind: 'plot', functions: [expr], ...(fresh ? { fresh: true } : {}) };
  if (!read || read.kind !== 'curve') return null;
  const drawn = read.curve.implicit ? expr : `y = ${expr.replace(/^y=/, '')}`;
  if (!readCurve(drawn)) return null;
  return { kind: 'plot', functions: [drawn], ...(fresh ? { fresh: true } : {}) };
}

export function plotRule(raw: string, room: RoomState, pointed: { selectedIds?: string[]; touchedId?: string } = {}): VoiceAction | null {
  const t = foldedWithDigits(raw).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const verb = VERB.exec(`${t} `);
  if (!verb) return null;
  const graphs = graphsOnSlide(room, pointed).filter((el) => el.spec.type === 'graph');
  return plotFrom(foldedWithDigits(raw).replace(/\s+/g, ' ').trim().slice(verb[0].length), graphs.some((el) => el.spec.type === 'graph' && el.spec.curves.length > 0));
}
