import type { VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε αριστερά Θεωρία», "write hello on the right": the sentence without its place, and the place. The rest is read as
 * any other command, so «γράψε δεξιά την προπαίδεια του 7» works too. «Δεξιά του κύκλου» is a place next to something: not this.
 */
const VERB = '(?:γραψε|γραψτε|γραψεισ|σημειωσε|βαλε|φτιαξε|δειξε|write|put|make)(?: (?:μου|μασ|τουσ|me|us))?';
const PLACE = `(?:(?:στα |στο |στην |στη )?(?:(πανω|επανω|κατω) (?:και )?(?:στα |στο )?)?(δεξια|αριστερα|δεξι μεροσ|αριστερο μεροσ|δεξια στηλη|αριστερη στηλη|δεξια πλευρα|αριστερη πλευρα|δεξια γωνια|αριστερη γωνια)|(?:στο |στη )(κεντρο|μεση|πανω μεροσ|κατω μεροσ)|(?:(?:on|in|at|to) the )(?:(top|bottom)[ -])?(left|right|middle|cent(?:er|re)|top|bottom)(?: (?:side|corner|column|part|half))?)`;
const FRONT = new RegExp(`^(${VERB}) ${PLACE}(?: του πινακα| τησ διαφανειασ| of the (?:board|slide))?\\s*[:,]?\\s+(?=\\S)`, 'u');
const BACK = new RegExp(`\\s*,?\\s${PLACE}(?: του πινακα| τησ διαφανειασ| of the (?:board|slide))?[.!]?$`, 'u');
/** What comes after a place that is not one: «δεξιά του», «δεξιά από», «αριστερά και δεξιά». */
const NEXT_TO = /^(?:και|ή|η |του|τησ|των|τουσ|απο|σε|στο|στη|στην|στον|and|or|of|from|next)(?!\p{L})/u;

const placeOf = (g: Array<string | undefined>): VoiceAction['position'] => {
  const [up, side, mid, topEn, sideEn] = g;
  const row = up ? (up === 'κατω' ? 'bottom' : 'top') : topEn;
  if (side) { const col = /^δεξ/.test(side) ? 'right' : 'left'; return (row ? `${row}-${col}` : col) as VoiceAction['position']; }
  if (mid) return /πανω/.test(mid) ? 'top' : /κατω/.test(mid) ? 'bottom' : 'center';
  if (!sideEn) return undefined;
  if (/^(?:middle|cent)/.test(sideEn)) return row ? (row as VoiceAction['position']) : 'center';
  return (row && /left|right/.test(sideEn) ? `${row}-${sideEn}` : sideEn) as VoiceAction['position'];
};

/** The place at the end of what was said (folded), and where it starts: «… κάτω δεξιά», "… in the middle". */
export function placeSaidLast(folded: string): { at: number; position: NonNullable<VoiceAction['position']> } | null {
  const last = BACK.exec(folded), position = last && placeOf(last.slice(1));
  return last && position ? { at: last.index, position } : null;
}

/** «Το φως πηγαίνει δεξιά», "the ball moves to the left": the place belongs to the sentence that is dictated. */
const SAYS = /(?:ει|εται|αται|ειται|ουν|ουνε|ονται|ουνται|σε|ψε|ξε|ω)$|(?<!\p{L})(?:προσ|τα|στα|is|are|was|goes|go|moves?|turns?|stays?|sits?|stands?|lies)$/u;

export function placedWriting(text: string): { plain: string; position: VoiceAction['position']; atEnd: boolean } | null {
  const said = text.trim().replace(/^(?:(?:λούμινα|lumina)[, ]+)/i, ''), folded = foldGreek(said);
  if (folded.length !== said.length) return null;
  const front = FRONT.exec(folded);
  if (front) {
    const rest = said.slice(front[0].length);
    if (NEXT_TO.test(folded.slice(front[0].length))) return null;
    const position = placeOf(front.slice(2));
    return position ? { plain: `${said.slice(0, front[1].length)} ${rest}`, position, atEnd: false } : null;
  }
  const back = new RegExp(`^${VERB} `, 'u').test(folded) ? BACK.exec(folded) : null, position = back && placeOf(back.slice(1));
  if (!back || !position) return null;
  const plain = said.slice(0, back.index), start = folded.slice(0, back.index);
  // Two words at least: the verb and what to write. A second place in it is for the AI.
  return /\S\s+\S/.test(plain) && !BACK.test(start) && !/(?:και|and|,)$/.test(start) && !SAYS.test(start) ? { plain, position, atEnd: true } : null;
}
