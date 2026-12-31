import type { StickyColor, VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';

/** «Βάλε ένα κίτρινο αυτοκόλλητο που λέει Εργασία», "write Homework on a sticky note": without the AI, in the teacher's own words. */
export const PAPER: Array<[string, StickyColor]> = [['κιτριν\\p{L}*|πορτοκαλι|yellow|orange|amber', 'amber'], ['γαλαζι\\p{L}*|μπλε|blue|sky', 'sky'], ['πρασιν\\p{L}*|green', 'emerald'], ['κοκκιν\\p{L}*|ροζ|pink|red|rose', 'rose'], ['μωβ|μοβ|βιολετι|purple|violet', 'violet']];
const HUE = PAPER.map(([w]) => w).join('|'), NOTE = '(?:αυτοκολλητο(?:\\s+(?:χαρτακι|σημειωμα))?|χαρτακι|σημειωμα|post-?it|sticky(?:[\\s-]+note)?|note)';
const A_NOTE = `(?:(?:ενα|καινουργιο|νεο|a|another|new|the)\\s+)*(?:(${HUE})\\s+)?(?:sticky\\s+)?${NOTE}(?:\\s+(${HUE}))?`;
const POLITE = '(?:(?:λουμινα|lumina|παρακαλω|please)[,\\s]+)*';
const SAYS = '(?:\\s*:\\s*|\\s+(?:(?:που\\s+(?:να\\s+)?(?:λεει|γραφει|εχει\\s+(?:το\\s+κειμενο|τη\\s+λεξη))|με\\s+(?:το\\s+κειμενο|τη\\s+λεξη|τη\\s+φραση|τα\\s+λογια)|και\\s+γραψε(?:\\s+(?:μεσα|πανω))?|(?:that|which)\\s+(?:says|reads)|saying|reading|with\\s+the\\s+(?:text|words?))\\s*:?\\s+))';
/** The note first, then its words. */
const NOTE_SAYS = new RegExp(`^${POLITE}(?:βαλε|βαλτε|προσθεσε|κολλησε|φτιαξε|κανε|γραψε|add|put|stick|make|create|write)\\s+(?:(?:μου|μασ|me|us|up)\\s+)?${A_NOTE}${SAYS}(\\S.*)$`, 'u');
const WRITE_ON = new RegExp(`^${POLITE}(?:γραψε|σημειωσε|write)\\s+(?:(?:μου|μασ)\\s+)?(?:σε|πανω\\s+σε|on|in)\\s+${A_NOTE}(?:\\s*:\\s*|\\s+)(\\S.*)$`, 'u');
const ON_NOTE = new RegExp(`^${POLITE}(?:γραψε|βαλε|σημειωσε|write|put)\\s+(\\S.*?)\\s+(?:σε|πανω\\s+σε|on|in)\\s+${A_NOTE}$`, 'u');
/** With only «με»: a name for what the AI should think of begins with an article or a number. */
const NOTE_WITH = new RegExp(`^${POLITE}(?:βαλε|προσθεσε|κολλησε|add|put|stick)\\s+${A_NOTE}\\s+(?:με|with)\\s+(?!(?:το|τον?|την?|τισ|τα|τουσ|εναν?|μια|the|an?|some|μερικ\\p{L}*|\\d|δυο|τρ(?:ια|εισ)|τεσσερ|πεντε|two|three|four|five|κατι|something|what|ο,?τι)(?!\\p{L}))(\\S.*)$`, 'u');

export const aboutSticky = (folded: string): boolean => new RegExp(`(?<!\\p{L})(?:αυτοκολλητ\\p{L}*|χαρτακι\\p{L}*|post-?its?|stick(?:y|ies))(?!\\p{L})|^${POLITE}(?:γραψε|σημειωσε)\\s+(?:σε|στο)\\s+(?:ενα\\s+)?σημειωμα(?!\\p{L})`, 'u').test(folded);

/** All the notes of the slide: «ανακάτεψε τα αυτοκόλλητα», "turn the sticky notes into a list". */
const NOTES = '(?:ολα\\s+|all\\s+(?:of\\s+)?)?(?:(?:τα|the|these|αυτα\\s+τα)\\s+)?(?:αυτοκολλητα(?:\\s+χαρτακια)?|χαρτακια|sticky[\\s-]+notes|stickies|post-?its)';
const ALL_NOTES: Array<[VoiceAction['how'], RegExp]> = ([
  ['shuffle', `(?:ανακατεψε|ανακατωσε|μπερδεψε|shuffle|jumble|mix)\\s+(?:up\\s+)?${NOTES}(?:\\s+up)?`],
  ['sort', `(?:ταξινομησε|βαλε|sort|order|put|arrange)\\s+${NOTES}\\s+(?:αλφαβητικα|(?:σε|με)\\s+αλφαβητικη\\s+σειρα|alphabetically|in(?:to)?\\s+alphabetical\\s+order)`],
  ['tidy', `(?:τακτοποιησε|στοιχισε|ευθυγραμμισε|συμμαζεψε|tidy|line|straighten|align|arrange|neaten)\\s+(?:up\\s+)?${NOTES}(?:\\s+(?:up|σε\\s+σειρ(?:α|εσ)|in\\s+(?:rows|order|a\\s+row)|neatly))?`],
  ['tidy', `(?:βαλε|put)\\s+${NOTES}\\s+(?:σε\\s+(?:σειρ(?:α|εσ)|ταξη)|στη\\s+σειρα|in\\s+(?:rows|order|a\\s+row))`],
  ['list', `(?:κανε|μαζεψε|ενωσε|μετατρεψε|γυρισε|βαλε|turn|make|put|gather|collect|merge|combine)\\s+${NOTES}\\s+(?:back\\s+)?(?:(?:σε|in|into)\\s+)?(?:(?:μια|ενα|a|one)\\s+)?(?:λιστα|κειμενο|list|text)(?:\\s+(?:ξανα|παλι|again))?`],
  ['pick', `(?:διαλεξε|επιλεξε|παρε|pick|choose|select)\\s+(?:ενα|a|one)\\s+(?:τυχαιο\\s+|random\\s+)?${NOTE}(?:\\s+(?:στην\\s+τυχη|τυχαια|at\\s+random|randomly))?`],
  ['cover', `(?:καλυψε|κρυψε|σκεπασε|cover|hide)\\s+(?:up\\s+)?${NOTES}(?:\\s+(?:up|ενα\\s+(?:προσ\\s+)?ενα|one\\s+by\\s+one))?`],
  ['show', `(?:δειξε|ξεσκεπασε|αποκαλυψε|εμφανισε|show|uncover|reveal)\\s+(?:(?:μασ|μου|us|me)\\s+)?${NOTES}(?:\\s+(?:ξανα|παλι|again))?`],
  ['count', `(?:ποσα\\s+(?:αυτοκολλητα|χαρτακια)\\s+(?:εχουμε|εχω|εχει|υπαρχουν|ειναι|βαλαμε)|(?:μετρα|μετρησε|count)\\s+${NOTES}|how\\s+many\\s+(?:sticky[\\s-]+notes|stickies|post-?its)(?:\\s+(?:are\\s+there|(?:do|have)\\s+we(?:\\s+(?:have|got))?))?)(?:\\s+(?:εδω|here|(?:πανω\\s+)?(?:στον\\s+πινακα|στη\\s+διαφανεια)|(?:ο|η)\\s+(?:πινακασ|διαφανεια)|on\\s+(?:the|this)\\s+(?:board|slide)))?`],
  ['remove', `(?:σβησε|διαγραψε|αφαιρεσε|βγαλε|delete|remove|erase|clear)\\s+${NOTES}`],
] as Array<[VoiceAction['how'], string]>).map(([how, r]) => [how, new RegExp(`^${POLITE}${r}(?:\\s+(?:παρακαλω|please))?$`, 'u')]);
const NOTES_COLOR = new RegExp(`^${POLITE}(?:κανε|βαψε|χρωματισε|make|colou?r|turn|paint)\\s+${NOTES}\\s+(${HUE})$`, 'u');

export function allNotesRule(raw: string): VoiceAction | null {
  const folded = foldGreek(raw.trim()).replace(/[.!;?]+$/, ''), hue = NOTES_COLOR.exec(folded)?.[1];
  if (hue) return { kind: 'sticky_notes', how: 'color', stickyColor: PAPER.find(([w]) => new RegExp(`^(?:${w})$`, 'u').test(hue))![1] };
  const how = ALL_NOTES.find(([, r]) => r.test(folded))?.[0];
  return how ? { kind: 'sticky_notes', how } : null;
}

export function stickyRule(raw: string, wantsContent: (said: string) => boolean): VoiceAction | null {
  const said = raw.trim().replace(/[.!;]+$/, ''), folded = foldGreek(said);
  if (folded.length !== said.length || !/αυτοκολλητο|χαρτακι|σημειωμα|sticky|post-?it|note/.test(folded)) return null;
  const note = NOTE_SAYS.exec(folded), literal = Boolean(note), m = note ?? WRITE_ON.exec(folded) ?? NOTE_WITH.exec(folded), end = m ? null : ON_NOTE.exec(folded);
  if (!m && !end) return null;
  const at = m ? said.length - m[3].length : folded.indexOf(end![1], end!.index + end![0].indexOf(end![1]));
  const text = said.slice(at, m ? undefined : at + end![1].length).replace(/^[«"“'\s]+|[»"”'\s]+$/g, ''), hue = (m ? m[1] ?? m[2] : end![2] ?? end![3]) ?? '';
  // "Write the definition of momentum on a note" asks for words to be found, and «it» points at something.
  if (!text || text.length > 200 || /^(?:το|τα|αυτο|αυτα|it|this|that|them|these)$/.test(foldGreek(text)) || (!literal && wantsContent(text))) return null;
  const paper = PAPER.find(([w]) => hue && new RegExp(`^(?:${w})$`, 'u').test(hue))?.[1];
  return { kind: 'add_sticky', text: text[0].toUpperCase() + text.slice(1), ...(paper ? { stickyColor: paper } : {}) };
}
