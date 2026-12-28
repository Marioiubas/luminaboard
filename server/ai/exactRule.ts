import type { RoomState, VoiceAction } from '../../shared/types';
import { organiseStep } from './organiseStep';
import { foldedWithDigits } from './spokenNumbers';

/**
 * Requests that hold everything needed to draw them exactly: numbers on the number line, a circle
 * of a given radius, an angle of so many degrees, a segment of a given length. The app draws these
 * itself, at once. One word it does not know (a centre, a tangent, a unit that matters) and the AI
 * gets the sentence instead.
 */

const LINE = /(?:πανω )?(?:σε εναν? |στον |στην |τον |την |εναν? |μια )?(?:αξονα (?:των )?(?:πραγματικων )?αριθμων|αριθμογραμμη|ευθεια (?:των )?(?:πραγματικων )?αριθμων)(?= |$)|(?:on(?:to)? )?(?:the |a )?number line(?: with)?(?= |$)/;
const VERB = /^(?:(?:μπορεισ να |θελω να |can you |please )?(?:βαλε|βαλεισ|σημειωσε|σημειωσεισ|τοποθετησε|δειξε|σχεδιασε|σχεδιασεισ|φτιαξε|φτιαξεισ|κανε|κανεισ|ζωγραφισε|γραψε|put|mark|show|plot|place|draw|make) )(?:μου |μασ |me |us )?/;
const FILLER = new Set('με και τον την το τα τουσ τισ αριθμο αριθμουσ αριθμοσ αριθμοι σημειο σημεια στο στα πανω the and number numbers point points with at'.split(' '));

const clean = (raw: string) => foldedWithDigits(raw).replace(/(\d),(?=\d)/g, '$1.').replace(/[,;!?«»"]+|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

/** «βάλε στον άξονα των αριθμών το μείον δύο και το τρία» → [-2, 3]. */
function onTheLine(t: string): number[] | null {
  if (!LINE.test(t)) return null;
  const words = t.replace(VERB, '').replace(LINE, ' ').trim().split(/\s+/);
  const out: number[] = [];
  let sign = 1;
  for (const w of words) {
    const n = /^[-−+]?\d+(?:\.\d+)?$/.test(w) ? Number(w.replace('−', '-')) : /^(?:ενα|one)$/.test(w) ? 1 : null;
    if (/^(?:μειον|πλην|minus|negative|[-−])$/.test(w)) sign = -1;
    else if (n !== null) { out.push(sign * n || 0); sign = 1; }
    else if (sign < 0 || !FILLER.has(w)) return null;
  }
  return sign > 0 && out.length && out.length <= 12 ? [...new Set(out)] : null;
}

const N = '(\\d+(?:\\.\\d+)?|ενα|one)';
const UNIT = '(?: (?:μοναδεσ|μοναδων|μοναδα|τετραγωνακια|τετραγωνα|units?|squares))?';
const SHAPES: Array<[RegExp, (n: number) => VoiceAction | null]> = [
  [new RegExp(`^(?:εναν? |a )?(?:κυκλοσ?|circle) (?:με |of |with )?(?:a )?(?:ακτινα|ακτινασ|radius)(?: ισο?ν?| ιση με| of| =)? ?${N}${UNIT}$`), (n) => (n >= 0.5 && n <= 10 ? { kind: 'instrument', tool: 'compass', units: n, draw: true } : null)],
  [new RegExp(`^(?:μια |an? )?(?:γωνια|angle) (?:με |of |with )?${N} (?:μοιρεσ|μοιρων|degrees)$`), (n) => (n > 0 && n <= 180 ? { kind: 'instrument', tool: 'protractor', degrees: n, draw: true } : null)],
  [new RegExp(`^(?:μια |ενα |a )?(?:(?:ευθυγραμμο )?τμημα|γραμμη|(?:line )?segment|line) (?:με |of |with )?(?:a )?(?:μηκοσ|μηκουσ|length)(?: of)? ${N}${UNIT}$`), (n) => (n >= 0.5 && n <= 36 ? { kind: 'instrument', tool: 'ruler', units: n, draw: true } : null)],
];

/** The same, from what a tool was given to draw: often without the verb («κύκλος με ακτίνα 3»). */
export const exactFrom = (said: string, room: RoomState) => exactRule(said, room) ?? exactRule(`draw ${said}`, room);

export function exactRule(raw: string, room: RoomState): VoiceAction | null {
  const t = clean(raw);
  const numbers = onTheLine(t);
  if (numbers) {
    // «βάλε και το πέντε στον άξονα» with one on the slide: it goes on that one.
    const there = /(?:φτιαξ|σχεδιασ|ζωγραφ|καν|draw|make|plot)/.test(t.split(' ').slice(0, 3).join(' ')) ? undefined : (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((el) => el.kind === 'diagram' && el.spec.type === 'numberline').pop();
    const step = organiseStep({ kind: 'organise', ...(there ? { elementId: there.id, add: true } : { layout: 'number_line' }), rows: numbers.map((n) => String(n).replace('-', '−').replace('.', room.language === 'en' ? '.' : ',')) }, room);
    return step.kind === 'organise' ? step : null;
  }
  if (!VERB.test(t)) return null;
  const what = t.replace(VERB, '');
  for (const [re, make] of SHAPES) {
    const m = what.match(re);
    if (m) return make(/^\d/.test(m[1]) ? Number(m[1]) : 1);
  }
  return null;
}
