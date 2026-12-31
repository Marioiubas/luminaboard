import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε Ορμή και ξεκίνα χρονόμετρο 5 λεπτά»: two requests in one breath. A rule knows one of them, and would drop the other or write it
 * on the board as words. Here only the seam is found; the planner then does both.
 */
const VERBS_EL = [
  'κανε', 'φτιαξε', 'γραψε', 'βαλε', 'δειξε', 'στειλε', 'σβησε', 'πηγαινε', 'ανοιξε', 'κλεισε', 'σχεδιασε', 'ζωγραφισε', 'προσθεσε', 'μετακινησε',
  'ξεκινα', 'ξεκινησε', 'αρχισε', 'αρχιζε', 'σταματα', 'σταματησε', 'δωσε', 'αλλαξε', 'κυκλωσε', 'υπογραμμισε', 'μαρκαρε', 'μαρκαρισε', 'πλαισιωσε',
  'φερε', 'καλυψε', 'κρυψε', 'ξεσκεπασε', 'αποκαλυψε', 'τρεξε', 'τυπωσε', 'εκτυπωσε', 'αφαιρεσε', 'βγαλε', 'παρε', 'χωρισε', 'αντιγραψε', 'μετονομασε', 'ρωτα', 'ρωτησε',
  'μεγαλωσε', 'μικρυνε', 'καθαρισε', 'μηδενισε', 'κλειδωσε', 'ξεκλειδωσε', 'μοιρασε', 'στησε', 'φορτωσε', 'εξηγησε (?:το|τα|τη|την|τον|μου|μασ|τουσ)', 'εμφανισε', 'ζουμαρε', 'παγωσε', 'βρεσ (?:μου|μασ)',
  'γραψ', 'στειλ', 'βαλ', 'σβησ', 'δειξ', 'εξηγησ',
];
const VERBS_EN = [
  'make', 'write', 'draw', 'send', 'show', 'go', 'add', 'start', 'open', 'close', 'put', 'clear', 'move', 'delete', 'give', 'take', 'remove', 'hide', 'reveal', 'underline', 'highlight',
  'erase', 'undo', 'bring', 'pull', 'stop', 'rename', 'split', 'launch', 'create', 'reset', 'unlock', 'pause', 'swap',
  // Names of things too: "effort 8 N and load 4 N", "a circuit with a battery and switch".
  '(?:change|load|run|copy|print|lock|circle|explain) (?:the|an?|it|its|this|that|them|my|up)', '(?:turn|switch) (?:on|off|to|the|it|back)',
];
const VERB = `(?:${[...VERBS_EL, ...VERBS_EN].join('|')})(?=[\\s,.!?'’]|$)`;
const AND = new RegExp(`[\\s,]\\s*(?:και|κι|and)\\s+(?:(?:μετα|υστερα|επειτα|then|also|please)\\s+)?${VERB}`, 'u');
/** «Γράψε Ορμή, ξεκίνα χρονόμετρο»: after a comma, when the sentence has already asked for something. */
const COMMA = new RegExp(`(?:^|\\s)${VERB}[^,]+,\\s*(?:please\\s+|μετα\\s+)?${VERB}`, 'u');
/** «… και ένα χρονόμετρο 5 λεπτών», "… and a poll": a thing of its own, with no verb. */
const THING = /[\s,](?:και|κι|and)\s+(?:(?:ενα|μια|εναν|αλλο ενα|αλλη μια|an?|another|one)\s+)?(?:(?:\S+\s+){0,2}?)(?:χρονομετρο|δημοσκοπηση|ψηφοφορια|κουιζ|timer|poll|quiz)(?=[\s,.!?]|$)/u;
/** What it says about the thing itself: «κουίζ με 5 ερωτήσεις και χρονόμετρο». */
const OF_ITS_OWN = /^(?:\S+\s+){0,4}?(?:χρονομετρ|κουιζ|τεστ|δημοσκοπ|ψηφοφορ|timer|quiz|test|poll)/u;

/** Where one request may end and the next begin, as the words before and after it. The first seam comes first. */
export function seams(text: string): Array<[string, string]> {
  const t = foldGreek(text);
  if (t.length !== text.length) return [];
  const re = new RegExp(`(?:\\s*[,.·;]\\s*|\\s+)(?:(?:και|κι|and|then|μετα|υστερα|επειτα|please)\\s+)+(?=${VERB})|\\s*[,.·;]\\s*(?=${VERB})`, 'gu');
  return [...t.matchAll(re)].map((m): [string, string] => [text.slice(0, m.index).trim(), text.slice(m.index + m[0].length).trim()]).filter(([a, b]) => a && b);
}

const MAKES = '(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:γραψε|σημειωσε|σχεδιασε|ζωγραφισε|φτιαξε|κανε|βαλε|προσθεσε|δειξε|write(?: down)?|draw|sketch|plot|graph|make|put|add|show|create)(?: (?:μου|μασ|τουσ|me|us))?';
const NEW_SLIDE = '(?:(?:σε|στη|στην) (?:μια )?(?:(?:αλλη )?(?:νεα|καινουρ(?:γ)?ια|καθαρη|αδεια)|αλλη) διαφανεια|(?:on|in|onto) (?:(?:a|another|its own|their own) (?:brand )?(?:new|fresh|blank|empty|clean|separate) slide|another slide|(?:its|their) own slide))';
const SLIDE_LAST = new RegExp(`^(${MAKES}\\s.*\\S)[\\s,]+${NEW_SLIDE}[\\s.!]*$`, 'u'), SLIDE_FIRST = new RegExp(`^(${MAKES}) ${NEW_SLIDE}[\\s,:]+(?=\\S)`, 'u');
/** «Γράψε Ορμή σε νέα διαφάνεια», "write on a new slide four terms …": where it goes is a request of its own, not words for the board. Gives what is left without it. */
export function forNewSlide(text: string): string | null {
  const t = foldGreek(text);
  if (t.length !== text.length) return null;
  const last = SLIDE_LAST.exec(t), first = last ? null : SLIDE_FIRST.exec(t);
  return last ? text.slice(0, last[1].length) : first ? `${text.slice(0, first[1].length)} ${text.slice(first[0].length)}` : null;
}
/** «… στην επόμενη διαφάνεια», "… on slide 3": a slide that is there already, for the planner to find. */
export const forOtherSlide = (text: string): boolean => /\s(?:στη|στην|on|to) (?:(?:the )?(?:επομενη|προηγουμενη|πρωτη|τελευταια|next|previous|first|last) (?:διαφανεια|slide)|(?:διαφανεια|slide) \d+)[\s.!]*$/u.test(foldGreek(text));

export function asksForMore(text: string): boolean {
  const t = foldGreek(text).replace(/[«»"“”]/g, ' ');
  return AND.test(t) || COMMA.test(t) || (THING.test(t) && !OF_ITS_OWN.test(t));
}
