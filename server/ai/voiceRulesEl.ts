import { studyRule } from './spokenFormula';
import { findLab } from '../../shared/lab/catalog';
import type { QuizDelivery, VoiceAction } from '../../shared/types';
import { digitsForNumberWords } from './spokenNumbers';
import { formulaFromTheSlide } from './aboutTheSlide';

/**
 * Instant matches for the commands Greek teachers use most ("Λούμινα, επόμενη διαφάνεια").
 * Speech recognition is inconsistent with accents and final sigma, so every rule runs on a folded
 * copy of the text: lower case, no accents or diaeresis, ς written as σ. The folded copy keeps the
 * same character positions as the original, so text to write on the board is cut from the original
 * with its accents intact.
 */

/** True when the text has Greek letters in it. */
export function hasGreek(text: string): boolean {
  return /[\u0370-\u03ff\u1f00-\u1fff]/.test(text);
}

/** Lower case, no accents, ς → σ, one character for one character. */
export function foldGreek(text: string): string {
  let out = '';
  for (const ch of text) {
    let c = ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (c === 'ς') c = 'σ';
    // Keep positions aligned with the original (a character never turns into two).
    out += c.length === ch.length ? c : ch;
  }
  return out;
}

const NUMBER_WORDS_EL: Record<string, number> = {
  ενα: 1, ενασ: 1, μια: 1, μιαν: 1, μισο: 0.5, μιση: 0.5, εναμισι: 1.5, εναμιση: 1.5,
  δυο: 2, τρια: 3, τρεισ: 3, τριων: 3, τεσσερα: 4, τεσσερισ: 4, τεσσαρων: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7,
  οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, εντεκα: 11, δωδεκα: 12, δεκαπεντε: 15,
  εικοσι: 20, τριαντα: 30, σαραντα: 40, πενηντα: 50, εξηντα: 60,
  πρωτη: 1, πρωτο: 1, δευτερη: 2, δευτερο: 2, τριτη: 3, τριτο: 3, τεταρτη: 4, τεταρτο: 4,
  πεμπτη: 5, πεμπτο: 5, εκτη: 6, εβδομη: 7, ογδοη: 8, ενατη: 9, δεκατη: 10, τελευταια: -1, τελευταιο: -1,
};

function toNumberEl(word: string | undefined): number | null {
  if (!word) return null;
  const w = word.trim().replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w);
  return w in NUMBER_WORDS_EL ? NUMBER_WORDS_EL[w] : null;
}

const NUM_EL =
  '(\\d+(?:[.,]\\d+)?|ενα|ενασ|μια|μιαν|μισο|μιση|εναμισι|εναμιση|δυο|τριων|τρια|τρεισ|τεσσαρων|τεσσερα|τεσσερισ|πεντε|εξι|επτα|εφτα|οκτω|οχτω|εννεα|εννια|δεκαπεντε|δεκα|εντεκα|δωδεκα|εικοσι|τριαντα|σαραντα|πενηντα|εξηντα)';
const ORD_EL = '(πρωτη|δευτερη|τριτη|τεταρτη|πεμπτη|εκτη|εβδομη|ογδοη|ενατη|δεκατη|τελευταια)';
const SLIDE = '(?:διαφανεια|σελιδα|διαφανεια νουμερο|σελιδα νουμερο)';
/** What speech recognition makes of the board's own words, and the English ones teachers mix in. */
const SAME_WORD: Array<[RegExp, string]> = [
  [/(?<!\p{L})(?:διαφανια|διαφανειασ? διαφανεια|διαφανιεσ|slide|σλαιντ|σλαιντσ)(?!\p{L})/gu, 'διαφανεια'],
  [/(?<!\p{L})(επομεν|προηγουμεν)ο διαφανεια/gu, '$1η διαφανεια'],
  [/(?<!\p{L})(?:quiz|κουιζακι)(?!\p{L})/gu, 'κουιζ'],
  [/(?<!\p{L})(?:test|τεστακι)(?!\p{L})/gu, 'τεστ'],
  [/(?<!\p{L})(?:timer|ταιμερ|χρονο(?= (?:για )?\S+ (?:λεπτ|δευτερ)))(?!\p{L})/gu, 'χρονομετρο'],
  [/(?<!\p{L})(\S+) λεφτα(?!\p{L})/gu, '$1 λεπτα'],
  [/(?<!\p{L})(?:ενα )?διλεπτο(?!\p{L})/gu, 'δυο λεπτα'],
  [/(?<!\p{L})(?:ενα )?τριλεπτο(?!\p{L})/gu, 'τρια λεπτα'],
  [/(?<!\p{L})(?:ενα )?πενταλεπτο(?!\p{L})/gu, 'πεντε λεπτα'],
  [/(?<!\p{L})(?:ενα )?δεκαλεπτο(?!\p{L})/gu, 'δεκα λεπτα'],
  [/(?<!\p{L})(?:ενα )?τεταρτο(?= χρονομετρο|$)/gu, 'δεκαπεντε λεπτα'],
];
const TO = '(?:στη|στην|στο|στον|σε|για|στα|στισ|στουσ)';

/** Polite openings and endings the rules can ignore. */
function stripPolite(t: string): string {
  let prev = '';
  let s = t;
  while (s !== prev) {
    prev = s;
    s = s
      .replace(/^(σε παρακαλω|παρακαλω|μπορεισ να|μπορειτε να|θελω να|θελω|λοιπον|τωρα|και|ελα|ε|εμ|αμ|ας|για)\s+/, '')
      .replace(/\s+(σε παρακαλω|παρακαλω|τωρα)$/, '');
  }
  return s.trim();
}

/** The folded command with punctuation removed and spaces collapsed. */
export function normalizeGreekCommand(raw: string): string {
  let t = foldGreek(raw)
    .replace(/[“”"«»'’]/g, ' ')
    .replace(/[.!?,;:·;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [re, to] of SAME_WORD) t = t.replace(re, to);
  return stripPolite(t);
}

const DEVICES_EL =
  /\s*(?:και )?(?:στειλε(?: το)?|βαλε(?: το)?|στειλτο|στειλ το)? ?(?:στα|στισ|σε) ?(?:κινητα|συσκευεσ|ταμπλετ|τηλεφωνα|λαπτοπ|υπολογιστεσ|οθονεσ των μαθητων|συσκευεσ των μαθητων|κινητα τουσ|συσκευεσ τουσ)(?: τουσ| των μαθητων)?$/;
const SCREEN_EL = /\s*(?:και )?(?:δειξε(?: το)?|βαλε(?: το)?)? ?(?:στην|στον|σε) (?:οθονη|πινακα|προβολεα|προτζεκτορα|διαδραστικο)$/;

export function splitDeliveryEl(t: string): { rest: string; delivery?: QuizDelivery } {
  if (DEVICES_EL.test(t)) return { rest: t.replace(DEVICES_EL, '').trim(), delivery: 'devices' };
  if (SCREEN_EL.test(t)) return { rest: t.replace(SCREEN_EL, '').trim(), delivery: 'screen' };
  return { rest: t };
}

function capitalize(s: string): string {
  // «v = s/t»: a letter of a formula stays as it is.
  if (/^\p{L}[₀-₉0-9]?\s*(?:[=<>≤≥(^²³]|equals\b)/u.test(s)) return s;
  return /^(?:[a-z]|[b-df-hj-np-tv-xz]{2,3})$/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1);
}

/** "την ελεύθερη πτώση" → "ελεύθερη πτώση" (titles and topics read better without the article). */
function dropArticle(s: string): string {
  return s.replace(/^(?:την|τη|το|τον|τα|τισ|τις|τουσ|τους|του|της|η|ο|οι)\s+/i, '').trim();
}

/** Capitalize prose, but leave formulas alone ("υ = υ₀ + α·t" stays lower case). */
function capitalizeProse(s: string): string {
  return /^(?:\p{L}{2,}|[ηο]\s+\p{L}{3,})/u.test(s) ? capitalize(s) : s;
}

/** A short request that names a ready experiment opens it: it is tested. Anything with details of its own is built. */
export function simulationOf(folded: string, asSaid: string): VoiceAction | null {
  const text = asSaid.trim().replace(/[.;!]+$/, '').slice(0, 500);
  if (!text) return null;
  const lab = folded.trim().split(/\s+/).length <= 5 ? findLab(folded) : null;
  return lab && lab.id !== 'studio' ? { kind: 'open_lab', lab: lab.id } : { kind: 'build_simulation', text };
}

/**
 * «Γράψε τον ορισμό της ορμής», «γράψε μου τρία παραδείγματα», «γράψε τη σημερινή ημερομηνία»: the
 * teacher wants Lumina to come up with it, not to copy the request onto the board.
 */
const ASKS_FOR_CONTENT_EL =
  /^(?:(?:μου|μασ|τουσ)\s|(?:(?:τον|το|την|τη|τα|τισ|τουσ|ενα|εναν|μια|μερικα|μερικεσ|καποια|καποιεσ|δυο|τρια|τρεισ|τεσσερα|τεσσερισ|πεντε|\d+)\s+)?(?:\S+(?:α|εσ|η|ο|ουσ)\s+)?(?:ορισμ\S*|παραδειγμα\S*|λιστα|βηματα|ημερομηνια|ιδιοτητεσ|χαρακτηριστικα|διαφορεσ|ομοιοτητεσ|μοναδα|μοναδεσ|πλεονεκτηματα|μειονεκτηματα|στοχουσ|περιληψη|συνοψη|αποδειξη|ερωτησεισ|ασκηση|ασκησεισ|προτασ\S*|εξηγηση|συμπερασμα|συμπερασματα|εφαρμογεσ|λυση|απαντηση)(?![\p{L}]))/u;

/** «τρία ολοκληρώματα», «μερικά δύσκολα όρια», «τους τρεις νόμους του …»: so many of a kind of thing, for Lumina to think of. */
const SO_MANY_EL =
  /^(?:τον|την?|το|τουσ|τισ|τα|εναν?|μια|δυο|τρ(?:ια|εισ)|τεσσερ(?:α|ισ)|πεντε|εξι|ε[φπ]τα|ο[χκ]τω|εννεα|εννια|δεκα|\d+|μερικ(?:α|εσ|ουσ)|καποι(?:α|εσ|ουσ|ο|ον)|λιγ(?:α|εσ|ουσ)|αλλ(?:α|εσ|ουσ|ο|η|ον))\s+(?:\S+\s+){0,2}?(?:προβλημα(?:τα)?|θεμα(?:τα)?|ολοκληρωμα(?:τα)?|ορι[οα]|παραγωγ(?:ο|ουσ)|εξισωσ(?:η|εισ)|ανισωσ(?:η|εισ)|συναρτησ(?:η|εισ)|πραξεισ|κλασμα(?:τα)?|νομο(?:υσ)?|αρχεσ|αξιωμα(?:τα)?|θεωρημα(?:τα)?|κανον(?:α|εσ)|αντιδρασ(?:η|εισ)|ενωσεισ|στοιχεια|ρημα(?:τα)?|λεξεισ|φρασεισ|ερωτησ(?:η|εισ)|λογουσ|αιτι(?:α|εσ)|συνεπειεσ|τροπουσ|ειδη|σταδια|φασεισ|ιδεεσ|συμβουλεσ)(?![\p{L}])(?!\s*:|\s+(?:ειναι|εχει|εχουν|ηταν|πρεπει|μπορει|μπορουν|θα|δεν)(?![\p{L}]))/u;
/**
 * «έναν διάλογο ανάμεσα σε δύο φίλους», «τη σημασία της εντροπίας», «τα κύρια σημεία του κειμένου»: a
 * thing named and nothing said about it. «Ο νόμος του Ohm» is a heading and stays as it is.
 */
const A_THING_EL = /^(?:(?:εναν?|μια|μερικ(?:α|εσ|ουσ)|λιγ(?:α|εσ|ουσ)|τον|την?|τουσ|τισ)\s+\S|(?:το|τα)\s+(?:\S+\s+){1,3}(?:του|τησ|των|για|αναμεσα|μεταξυ)\s)/u;
/** «το όριο είναι άπειρο», «ένα σώμα κινείται ευθύγραμμα»: a sentence, dictated. */
const A_SENTENCE_EL = /(?:^|\s)(?:ειναι|ηταν|εχ(?:ει|ουν|ουμε)|πρεπει|μπορ(?:ει|ουν|ουμε)|θα|δεν|μην?|ισουται|σημαινει|\S{3,}(?:εται|ονται|αται|ειται|ουνται|ωνται))(?![\p{L}])/u;
/** «πέντε όρους της οικονομίας», «έξι πλανήτες»: so many of anything, but no amount («5 κιλά νερό») and no list of its own («δύο μήλα και τρία αχλάδια»). */
const COUNTED_EL = /^(?:δυο|τρ(?:ια|εισ)|τεσσερ(?:α|ισ)|πεντε|εξι|ε[φπ]τα|ο[χκ]τω|εννεα|εννια|δεκα|δωδεκα|[2-9]|1[0-2]|20)\s+(?!(?:div|mod|(?:ιανουαρ|φεβρουαρ|μαρτ|απριλ|ιουν|ιουλ|σεπτεμβρ|οκτωβρ|νοεμβρ|δεκεμβρ)ιου|μαιου|αυγουστου|φορεσ|στο|στη|στην|στον|επι|συν|πλην|δια|προσ|στα|στισ|τοισ|και|η|το|του|τησ|των|βαθμ(?:οι|ουσ|ων)|μοιρ(?:εσ|ων)|κιλ(?:α|ων)|γραμμαρια|τονοι|(?:χιλι|εκατ)οστα|χιλιομετρα|μετρα|λιτρα|δευτερολεπτα|λεπτα|ωρ(?:εσ|ων)|(?:η)?μερ(?:εσ|ων)|εβδομαδεσ|μηνεσ|χρονια|ετη|βολτ|αμπερ|ωμ|νιουτον|τζαουλ|βατ|mol|μολ|ευρω)(?![\p{L}]))[\p{L}-]{3,}(?!.*(?:(?<!\d)\d{1,3}(?!\d)|[:=+]|,\s|(?<![\p{L}])(?:και|κι|των|απο) (?:ενα|εναν|μια|δυο|τρ(?:ια|εισ)|τεσσερ(?:α|ισ)|πεντε|εξι)(?![\p{L}])))/u;
/** What they are for, or that the answers stay out: said about something Lumina makes. */
const TO_WORK_ON_EL =
  /(?:^|\s)(?:(?:για|ωσ|σαν)\s+(?:εξασκηση|ασκηση|ασκησεισ|το σπιτι)|χωρισ\s+(?:(?:τισ|τη|την)\s+)?(?:απαντησ|λυσ)(?:η|εισ)|να\s+(?:τ(?:ο|α|ισ|ην?|ον|ουσ)\s+)?(?:λυσουν|υπολογισουν|βρουν|λυσουμε))(?![\p{L}])/u;
const MORE_OF_IT_EL = /^(?:αλλ(?:ο|η|ον) (?:ενα|μια|εναν|τοσ|τετοι)|ακομα? (?:ενα|μια|εναν|δυο|τρια)|κατι (?:για|σχετικ|σαν|παρομοιο)|το ιδιο|τα ιδια)/u;
/** «ασκήσεις 3 και 4 σελίδα 45»: homework, copied as it is said. */
const HOMEWORK_EL = /^(?:ασκησ(?:η|εισ)|ερωτησ(?:η|εισ)|προβλημα(?:τα)?)\s+\d|(?:^|\s)σελιδ(?:α|εσ)\s+\d/u;
/** «… αναλυτικά», «… βήμα βήμα», «0,75 σαν κλάσμα», «Σωστό ή Λάθος με πέντε ερωτήσεις»: something to be done, not words to copy. */
const TO_BE_DONE_EL = /\s(?:αναλυτικα|βημα (?:προσ )?βημα)$|\s(?:σαν|ωσ|σε)\s+(?:κλασμα|δεκαδικο|ποσοστο)$|^σωστο\s*(?:η|\/|-)\s*λαθοσ\s+(?:με|για|σε|πανω)\s/u;
/** «Τα υπέρ και τα κατά της πυρηνικής ενέργειας», «τρία υπέρ και τρία κατά». */
const PROS_CONS_EL = /^(?:(?:τα|δυο|τρια|τεσσερα|πεντε|μερικα|καποια|[2-9])\s+)?υπερ\s+(?:και|κι)\s+(?:(?:τα|δυο|τρια|τεσσερα|πεντε|μερικα|καποια|[2-9])\s+)?κατα(?![\p{L}])/u;
const wantsContentEl = (body: string) => !HOMEWORK_EL.test(body) && [PROS_CONS_EL, TO_BE_DONE_EL, ASKS_FOR_CONTENT_EL, SO_MANY_EL, TO_WORK_ON_EL, MORE_OF_IT_EL].some((r) => r.test(body));
/** Probably a request, but «ένα σώμα πέφτει από ψηλά» is not: the AI decides, and without it the words are copied. */
export const maybeWantsContentEl = (said: string) => {
  const body = foldGreek(said);
  if (/^(?:τα (?:φωνηεντα|συμφωνα)|το (?:σημερινο )?προγραμμα)$/.test(body)) return true;
  // «Γράψε για τους πλανήτες»: about them, not these words.
  if (/^(?:για|σχετικα με|αναφορικα με) \S/.test(body) && !HOMEWORK_EL.test(body) && !/^για (?:αυριο|σημερα|το σπιτι|την? (?:δευτερα|τριτη|τεταρτη|πεμπτη|παρασκευη))/.test(body)) return true;
  // «ποια είναι τα σημεία τομής»: the answer may be wanted, not the question.
  if (/^(?:τι|ποι(?:οσ|α|ο|οι|εσ|ουσ|ον|αν)|που|ποτε|γιατι|πωσ|ποσ(?:ο|α|οσ|η|οι|εσ))\s/.test(body)) return true;
  if (COUNTED_EL.test(body)) { const thing = body.split(/\sπου\s/)[0]; if (!A_SENTENCE_EL.test(thing) && !/[\p{L}]{3,}(?:ουν|ουνε|ει|ησαν|αν)(?![\p{L}])/u.test(thing)) return true; }
  return !HOMEWORK_EL.test(body) && A_THING_EL.test(body) && !A_SENTENCE_EL.test(body);
};

/** «… με τίτλο Επανάληψη στην αρχή», "… called Revision at the end": where the slide goes, not its title. */
export const SLIDE_WHERE = / (?:στην αρχη|στο τελοσ|(?:πριν|μετα)(?: απο)? τη(?:ν)? (?:διαφανεια )?(?:πρωτη|δευτερη|τριτη|τεταρτη|πεμπτη|τελευταια|\d+)(?: διαφανεια)?|(?:at|to) the (?:end|start|beginning|front)|(?:after|before) (?:this(?: one)?|slide \d+|the (?:first|second|third|fourth|fifth|last) (?:slide|one)))$/u;

export function matchGreekVoiceRule(raw: string): VoiceAction | null {
  const t = normalizeGreekCommand(raw);
  const said = matchGreek(t, raw);
  if (said) return said;
  // «βάλε δυόμισι λεπτά»: once more with the number words as digits.
  const digits = digitsForNumberWords(t);
  return digits === t ? null : matchGreek(digits, raw);
}

function matchGreek(t: string, raw: string): VoiceAction | null {
  if (!t) return { kind: 'none', reply: 'Say a command after “Lumina”.' };

  if (/^(ναι|ναι ναι|εντα[ξκ]ει|επιβεβαιωση|επιβεβαιωνω|προχωρα|προχωρησε|σωστα|στειλε το|στειλτο|στειλ το|ναι στειλε το|ναι στειλτο|κανε το|οκ|ok|ενταξει στειλε το|μοιρασε το)$/.test(t)) {
    return { kind: 'confirm' };
  }
  if (/^(οχι|ακυρο|ακυρωση|ακυρωσε( το)?|ασ ?το|ασε το|ασ το|ξεχνα το|μη|μην( το κανεισ)?|σταματα|σταματα αυτο|σταματα το)$/.test(t)) return { kind: 'cancel' };

  if (/^(σβησε|καθαρισε|αδειασε|καθαρο)( ολο| ολοκληρο)?( τον| το| τη| την)? (πινακα|πινακα ολο|διαφανεια|σελιδα)( ολο| ολοκληρο)?$|^(σβησε|καθαρισε|σβηστα|σβησ τα|βγαλε|αφαιρεσε|διαγραψε) (τα )?(παντα|ολα)( απο τον πινακα| απο τη διαφανεια)?$/.test(t)) {
    return { kind: 'clear_board' };
  }
  if (/^(κανε )?(undo|αναιρεση)$|^(ακυρωσε|αναιρεσε|παρε πισω) (αυτο|ο τι|οτι|το τελευταιο)( που)? ?(εκανεσ|εγραψεσ|εβαλεσ|σχεδιασεσ)?( τωρα| μολισ)?$|^(αναιρεσε( το| αυτο)?|παρ(ε|τ)? ?το πισω|γυρνα ενα βημα πισω)$/.test(t)) return { kind: 'undo' };
  if (/^(κανε )?(redo|επαναληψη( τησ)? αναιρεσησ|ακυρωση( τησ)? αναιρεσησ)$|^(ξανακανε|ξαναφερε|επαναφερε|ξαναβαλε) (το|αυτο)( που)?( μολισ)? ?(αναιρεσεσ|αναιρεσα|εσβησεσ|πηρεσ πισω)?$/.test(t)) return { kind: 'redo' };

  if (new RegExp(`^((πηγαινε|παμε|προχωρα|γυρνα) ${TO} )?(την )?επομενη( ${SLIDE})?$|^επομενο$|^μπροστα$|^(παμε |πηγαινε |προχωρα )?(παρακατω|μπροστα|στο επομενο)$|^αλλαξε( τη)? διαφανεια$|^προχωρα( μια)?( ${SLIDE})?( μπροστα)?$`).test(t)) {
    return { kind: 'next_slide' };
  }
  if (new RegExp(`^((πηγαινε|παμε|γυρνα) ${TO} )?(την )?προηγουμενη( ${SLIDE})?$|^(γυρνα |παμε |πηγαινε )?πισω( (?:μια|μιαν) ${SLIDE})?$|^(?:γυρνα|παμε|πηγαινε) (?:μια|μιαν) ${SLIDE} πισω$|^προηγουμενο$`).test(t)) {
    return { kind: 'previous_slide' };
  }
  if (new RegExp(`^(?:πηγαινε|παμε|γυρνα)(?: πισω)? στην αρχη(?: του μαθηματοσ| των διαφανειων)?$`).test(t)) return { kind: 'go_to_slide', slideNumber: 1 };
  if (new RegExp(`^(?:πηγαινε|παμε) στο τελοσ(?: των διαφανειων)?$`).test(t)) return { kind: 'go_to_slide', slideNumber: -1 };
  const ordinal = t.match(new RegExp(`^(?:(?:πηγαινε|παμε|γυρνα|δειξε|ανοιξε|δειξε μου) )?(?:${TO} )?(?:την |τη )?${ORD_EL} ${SLIDE}$`));
  if (ordinal) {
    const n = toNumberEl(ordinal[1]);
    if (n) return { kind: 'go_to_slide', slideNumber: n };
  }
  const goTo = t.match(new RegExp(`^(?:(?:πηγαινε|παμε|γυρνα|δειξε|ανοιξε|δειξε μου|αλλαξε) )?(?:${TO} )?(?:την |τη )?${SLIDE} (?:αριθμοσ |νουμερο )?${NUM_EL}$`));
  if (goTo) {
    const n = toNumberEl(goTo[1]);
    if (n && n >= 1) return { kind: 'go_to_slide', slideNumber: Math.round(n) };
  }

  if (new RegExp(`^(?:προσθεσε|φτιαξε|δημιουργησε|ανοιξε|βαλε) (?:αλλη )?(?:μια|μιαν) (?:αλλη |ακομα |ακομη )?${SLIDE}(?: ακομα| ακομη)?$|^(?:πηγαινε|παμε|πηγαινε μασ|αλλαξε|γυρνα) (?:σε|στη|στην) (?:μια )?(?:νεα|καινουργια|καινουρια|καθαρη|αδεια|λευκη) ${SLIDE}$`).test(t)) return { kind: 'new_slide' };
  const newSlide = t.match(
    new RegExp(`^(?:(?:φτιαξε|προσθεσε|ανοιξε|δημιουργησε|βαλε|κανε|θελω|δωσ μου|δωσε μου) )?(?:μια |μιαν )?(?:νεα|καινουρια|καινουργια|κενη|αδεια) ${SLIDE}(?: (?:με τιτλο|που λεγεται|με ονομα|για|σχετικα με|για το|για την|για τα|για τισ) (.+))?$`)
  );
  if (newSlide) {
    if (SLIDE_WHERE.test(t)) return null;
    const titleFolded = newSlide[1];
    if (titleFolded) {
      // Recover accents and capitals from the original words.
      return { kind: 'new_slide', title: capitalize(dropArticle(recoverOriginal(raw, titleFolded) || titleFolded)).slice(0, 80) };
    }
    return { kind: 'new_slide' };
  }

  if (/^(σταματα|σταματησε|ακυρωσε|μηδενισε|σβησε|κλεισε|τελειωσε) (το )?χρονομετρο$|^σταματα την αντιστροφη μετρηση$/.test(t)) {
    return { kind: 'stop_timer' };
  }
  const both = t.match(
    new RegExp(`^(?:(?:βαλε τουσ|βαλε|ξεκινα|ξεκινησε|δωσε τουσ|δωσε) )?(?:ενα )?(?:(?:χρονομετρο|αντιστροφη μετρηση) )?(?:για )?${NUM_EL} λεπτ(?:α|ο|ων) (?:και )?${NUM_EL} δευτερολεπτ(?:α|ο|ων)$`)
  );
  if (both) {
    const min = toNumberEl(both[1]);
    const sec = toNumberEl(both[2]);
    if (min !== null && sec !== null) return { kind: 'start_timer', seconds: Math.min(Math.round(min * 60 + sec), 3 * 3600) };
  }
  const timer =
    t.match(new RegExp(`^(?:(?:βαλε τουσ|βαλε μασ|βαλε|ξεκινα|ξεκινησε|δωσε τουσ|δωσε μασ|δωσε) )?(?:ενα )?(?:χρονομετρο|αντιστροφη μετρηση) (?:για |στα |σε )?${NUM_EL} (λεπτα|λεπτο|λεπτων|δευτερολεπτα|δευτερολεπτο|δευτερολεπτων)$`)) ||
    t.match(new RegExp(`^(?:(?:βαλε τουσ|βαλε μασ|βαλε|ξεκινα|ξεκινησε|δωσε τουσ|δωσε μασ|δωσε) )?(?:ενα )?(?:χρονομετρο |αντιστροφη μετρηση )?${NUM_EL} (λεπτα|λεπτο|λεπτων|δευτερολεπτα|δευτερολεπτο|δευτερολεπτων)(?: χρονομετρο| αντιστροφη μετρηση)?$`)) ||
    t.match(new RegExp(`^(?:(?:βαλε|ξεκινα|ξεκινησε) )?(?:ενα )?χρονομετρο ${NUM_EL} (λεπτων|δευτερολεπτων)$`));
  if (timer) {
    const n = toNumberEl(timer[1]);
    if (n && n > 0) {
      const seconds = Math.round(/^δευτερ/.test(timer[2]) ? n : n * 60);
      return { kind: 'start_timer', seconds: Math.min(seconds, 3 * 3600) };
    }
  }

  if (/^(σταματα|παψε|κλεισε) (να ακουσ|να ακουεισ|την ακροαση|την ηχογραφηση|το μικροφωνο)( για λιγο)?$|^παυση( ακροασησ)?$|^σιγαση$/.test(t)) {
    return { kind: 'pause_listening' };
  }
  if (/^(τελοσ|τελειωσε|τερματισε|κλεισε|σταματα) (το |του )?(ζωντανο |ζωντανου )?(μαθημα|μαθηματοσ|μαθηματοσ για σημερα)$|^τελοσ μαθηματοσ$/.test(t)) {
    return { kind: 'end_live_lesson' };
  }

  if (/^(δειξε|ανοιξε|πηγαινε στισ|παμε στισ|δειξε μου)( τισ)? (ζωντανεσ )?σημειωσεισ$|^σημειωσεισ$/.test(t)) return { kind: 'show_notes' };
  if (/^(κλεισε|κρυψε|βγεσ απο)( (το|αυτο|αυτα|το κουιζ|το τεστ|το φυλλαδιο|το παραθυρο|τα αποτελεσματα))?$/.test(t)) return { kind: 'close' };

  if (/^(ομαδοποιησε|οργανωσε|ταξινομησε|χωρισε|μαζεψε)( σε ομαδεσ)? (τα |τισ |ολα τα |ολεσ τισ )?(αυτοκολλητα|αυτοκολλητεσ σημειωσεισ|σημειωσεισ|ιδεεσ|χαρτακια|post it)( σε ομαδεσ)?$/.test(t)) {
    return { kind: 'group_stickies' };
  }
  if (/^((φτιαξε|δημιουργησε|κανε|ετοιμασε|γραψε) )?(ενα )?(φυλλαδιο|φυλλο εργασιασ|handout)( μαθηματοσ| του μαθηματοσ| για το μαθημα)?$/.test(t)) {
    return { kind: 'lesson_handout' };
  }

  if (/^(στειλε|μοιρασε|βαλε|στειλ|στειλτο)( το| αυτο| το κουιζ| το τεστ)? (στην ταξη|στουσ μαθητεσ|σε ολουσ|στα παιδια|στα κινητα( τουσ)?|στισ συσκευεσ( τουσ)?|στα ταμπλετ)$/.test(t)) {
    return { kind: 'share_with_class' };
  }
  if (/^(δειξε|αποκαλυψε|πεσ τουσ|δωσε)( τουσ)? (τισ )?(σωστεσ )?(απαντησεισ|λυσεισ)$/.test(t)) return { kind: 'reveal_answers', show: true };
  if (/^(κρυψε|καλυψε) (τισ )?(σωστεσ )?(απαντησεισ|λυσεισ)$/.test(t)) return { kind: 'reveal_answers', show: false };
  // Phase 15: the simple forms of the Phase 14 tools run without the planner.
  if (/^(ζουμ|ζουμαρε|ζουμαρισε|κανε ζουμ|μεγεθυνε|μεγαλωσε)( λιγο)?( (μεσα|μπροστα))?( στον πινακα| στη διαφανεια)?$/.test(t)) return { kind: 'zoom_view', zoom: 'in' };
  if (/^(ζουμ αουτ|σμικρυνε|μικρυνε|απομακρυνε|κανε ζουμ (εξω|αουτ)|ζουμ (εξω|πισω))( λιγο)?$/.test(t)) return { kind: 'zoom_view', zoom: 'out' };
  if (/^(δειξε|δειξε μου|δειξε μασ|κανε ζουμ σε) (ολο|ολοκληρο) τον πινακα$|^(δειξε|δειξε μου|δειξε μασ) τον πινακα (ολο|ολοκληρο)$/.test(t)) return { kind: 'zoom_view', zoom: 'fit' };
  if (/^(δειξε|δειξε μου|δειξε μασ|φερε)( ολη| ολοκληρη)? (τη|την) (διαφανεια|σελιδα)( ολη| ολοκληρη)?$|^(ολη|ολοκληρη) (η|τη|την) (διαφανεια|σελιδα)$|^(επαναφορα|κανονικο) ζουμ$/.test(t)) return { kind: 'zoom_view', zoom: 'fit' };
  if (/^(καθαρισε|μηδενισε|σβησε|επαναφερε|ξεκαθαρισε)( ολα)? τα (σηματα|σημαδια)( των μαθητων| τουσ| ολων)?$/.test(t)) return { kind: 'clear_signals' };

  const { rest: quizText, delivery } = splitDeliveryEl(t);
  const quiz = quizText.match(
    new RegExp(
      `^(?:(?:κανε τουσ|κανε μασ|κανε|φτιαξε μου|φτιαξε|βαλε τουσ|βαλε|δωσε τουσ|δωσε|ετοιμασε|ξεκινα|ξεκινησε|θελω|παμε) )?(?:ενα |μια )?(?:γρηγορο |συντομο |μικρο |συντομη |γρηγορη |μικρη )?(κουιζ|τεστ|διαγωνισμα|ερωτησεισ|ασκηση|αξιολογηση)(?: (?:με |απο |των |για )?${NUM_EL} (?:γρηγορεσ |συντομεσ )?ερωτησε(?:ισ|ων))?(?: (?:για|πανω σε|σχετικα με|στο|στην|στα|στισ|με θεμα) (.+))?$`
    )
  );
  const countFirst = quizText.match(
    new RegExp(`^(?:(?:κανε τουσ|κανε|φτιαξε|βαλε τουσ|βαλε|δωσε τουσ|δωσε|ετοιμασε) )?(?:ενα |μια )?(?:γρηγορο |συντομο |μικρο )?(?:κουιζ |τεστ )?${NUM_EL} ερωτησε(?:ισ|ων)(?: (?:για|πανω σε|σχετικα με|στο|στην|με θεμα) (.+))?$`)
  );
  if (quiz || countFirst) {
    const action: VoiceAction = { kind: 'make_quiz' };
    if (delivery) action.delivery = delivery;
    const n = toNumberEl(quiz ? quiz[2] : countFirst?.[1]);
    if (n && n >= 1) action.questionCount = Math.min(15, Math.round(n));
    const topicFolded = (quiz ? quiz[3] : countFirst?.[2])?.trim();
    if (topicFolded && !/^(αυτο|αυτα|σημερα|το σημερινο|το μαθημα|το σημερινο μαθημα|οσα (καναμε|ειπαμε))$/.test(topicFolded)) {
      const topic = recoverOriginal(raw, topicFolded);
      // The words can't be found in what was said (a number turned into digits): the planner reads it whole.
      if (!topic) return null;
      action.topic = dropArticle(topic).slice(0, 160);
    }
    return action;
  }

  // "Γράψε τον τύπο της κινητικής ενέργειας" / "Δείξε την εξίσωση κίνησης": a typeset formula.
  const folded = foldGreek(raw);
  const formula = folded.match(
    /^\s*(?:(?:σε )?παρακαλω\s+)?(?:γραψε|δειξε|βαλε|δωσε)(?:\s+(?:μου|μασ|τουσ))?(?:\s+(?:στον|στο) πινακα)?\s+(?:ολουσ |ολεσ )?(?:τον |το |την |τη |τουσ |τισ |ενα |μια |εναν )?((?:(?:πρωτ|δευτερ|τριτ|τεταρτ)\S+\s+)?(?:τυπο|τυπουσ|εξισωση|εξισωσεισ|σχεση|σχεσεισ|νομο|νομουσ|ταυτοτητα))(?:\s+(?:του|τησ|των|για|που δινει)(?:\s+(?:το|τη|την|τον|τα|τουσ|τισ))?)?[\s:,-]+/
  );
  if (formula) {
    // "the formula of X" is asked for as X; "the RELATION of X and Y", "the SECOND equation of X"
    // or "the formulaS of X" would be another request without that word.
    const start = /^(?:τυπο|εξισωση|ταυτοτητα)$/.test(formula[1]) ? formula[0].length : formula.index! + formula[0].indexOf(formula[1]);
    let what = raw.slice(start).trim().replace(/^["“«]|["”»]$/g, '');
    what = what.replace(/\s+(?:στον|στο) πίνακα\.?$/i, '').replace(/[.;!]+$/, '').trim();
    // «Γράψε τον τύπο από κάτω»: which one, the slide says.
    if (/^(?:(?:εδω|εκει|ακριβωσ) )?(?:απο|απο κατω|απο πανω|κατω|πανω|διπλα|κατω απο (?:αυτ\S+|το\S* \S+)|διπλα (?:σε αυτ\S+|στ\S+ \S+)|εδω|παλι|ξανα)$/.test(foldGreek(what)) || (what && formulaFromTheSlide(foldGreek(what)))) return null;
    // «Βάλε τον τύπο σε πλαίσιο», with no formula there: not the name of one.
    if (what && !/(?:^| )(?:μεσα )?σε (?:εναν? )?(?:\S+ )?(?:πλαισιο|κουτι|κουτακι|κυκλο)$/.test(foldGreek(what))) return { kind: 'write_formula', text: what.slice(0, 200) };
  }
  // «Γράψε το ολοκλήρωμα του χι…», «το όριο…», «την παράγωγο…»: maths to typeset, not words to copy.
  const maths = folded.match(
    /^\s*(?:(?:σε )?παρακαλω\s+)?(?:γραψε|δειξε)(?:\s+(?:μου|μασ|τουσ))?(?:\s+(?:στον|στο) πινακα)?\s+(?=(?:το |την |τη |τον |ενα )?(?:ολοκληρωμα|οριο|παραγωγο|αθροισμα|κλασμα|λογαριθμο|τετραγωνικη ριζα)(?![\p{L}]))/u
  );
  if (maths && !TO_WORK_ON_EL.test(folded)) return { kind: 'write_formula', text: raw.slice(maths[0].length).trim().replace(/[.;!]+$/, '').slice(0, 200) };

  // «Κάνε μελέτη της χι επί λογάριθμο χι», «λύσε την ανίσωση …»: when the formula can be read for certain.
  const study = studyRule(raw);
  if (study) return study;

  // «Άνοιξε το πείραμα με τις κρούσεις», «δείξε την προσομοίωση της ταλάντωσης»: from the laboratory.
  if (/^\s*(?:(?:σε )?παρακαλω\s+)?(?:ανοιξε|δειξε|βαλε|φερε|ξεκινα)(?![α-ω])/.test(folded) && /πειραμα|προσομοιωσ|εργαστηρι/.test(folded) && folded.split(/\s+/).length <= 12) {
    const lab = findLab(folded);
    if (lab) return { kind: 'open_lab', lab: lab.id };
  }

  // «Φτιάξε μια προσομοίωση για …»: a ready experiment when it is one, else a new one.
  const sim = folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:φτιαξε|κανε|δημιουργησε|κατασκευασε)(?:\s+(?:μου|μασ))?\s+(?:(?:μια|τη|την)\s+)?(?:νεα\s+|καινουργια\s+)?προσομοιωση\s+/);
  if (sim) return simulationOf(folded.slice(sim[0].length), raw.slice(sim[0].length));

  // "Σχεδίασε ένα διάγραμμα δυνάμεων…" / "Κάνε τη γραφική παράσταση της y = x²": a laid-out diagram.
  const draw =
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:σχεδιασε|ζωγραφισε|σχεδιαστε)(?:\s+(?:μου|μασ))?(?:\s+(?:στον|στο) πινακα)?\s+/) ||
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:κανε|φτιαξε|δειξε)(?:\s+(?:μου|μασ))?(?:\s+(?:στον|στο) πινακα)?\s+(?=(?:(?:ενα|μια|το|τη|την)\s+)?(?:διαγραμμα|σχημα|σχεδιο|γραφικη|κυκλωμα|τριγωνο με πλευρ))/);
  if (draw) {
    const what = raw.slice(draw[0].length).trim().replace(/[.!]+$/, '').trim();
    if (what) return { kind: 'draw_diagram', text: what.slice(0, 300) };
  }

  // "Γράψε στον πίνακα: ..." / "Γράψε ...": the text keeps its accents.
  const write =
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:γραψε|βαλε|προσθεσε)\s+(?:αυτο\s+|το\s+)?(?:στον|στο|στη|στην)\s+(?:πινακα|διαφανεια)[\s:,-]+/) ||
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?γραψε(?:\s+(?:(?:απο\s+)?κατω(?:\s+απο\s+(?:αυτο|(?:το\s+)?(?:γραφημα|σχημα|διαγραμμα|σχεδιο)))?|στον πινακα))?[\s:,-]+/);
  // "Γράψε στον πίνακα πόσο κάνει …" is a sum (calculate), and a hint / similar exercise is its own tool: leave those to the planner.
  if (write && /^\s*(?:ποσο\s+(?:κανει|ειναι|βγαινει)|υπολογισε|το\s+αποτελεσμα|μια\s+(?:υποδειξη|παρομοια)|παρομοια\s+ασκηση|υποδειξη)/.test(folded.slice(write[0].length))) return null;
  if (write) {
    const body = folded.slice(write[0].length).trim();
    if (/^(?:ασ ?το|ασε(?: το)?|ακυρο|τιποτα|δεν πειραζει|ξεχνα το)(?![\p{L}])/u.test(body)) return { kind: 'cancel' };
    if (wantsContentEl(body)) return null;
    const text = capitalizeProse(raw.slice(write[0].length).trim().replace(/^(?:(?:ε{2,}|εμ+|μμ+|ε)[\s,.…]+)+/i, '').replace(/^["“«]|["”»]$/g, '').replace(/^(?:ότι|πως)\s+/i, '').replace(/^(?:(?:ένα|έναν|τον|το)\s+)?(?:τίτλος|τίτλο|τιτλο|επικεφαλίδα)[\s:,-]+/i, ''));
    // «γράψε πιο καθαρά» is how, not what.
    if (text && !/^(στον|στο) πίνακα$|^(?:λίγο |κάπως )?πιο \S+[;.!]?$/iu.test(text)) return { kind: 'write_on_board', text: text.slice(0, 400) };
  }

  return null;
}

/** The words of the original text whose folded form is `foldedWords` (keeps accents and capitals). */
function recoverOriginal(raw: string, foldedWords: string): string | null {
  // Same positions as `raw`; punctuation becomes spaces so the words can be found.
  const folded = foldGreek(raw).replace(/[“”"«»'’.!?,;:·;]/g, ' ');
  const words = foldedWords.split(' ').filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return null;
  let last: RegExpExecArray | null = null;
  const re = new RegExp(words.join('\\s+'), 'g');
  for (let m = re.exec(folded); m; m = re.exec(folded)) last = m;
  if (!last) return null;
  return raw.slice(last.index, last.index + last[0].length).trim();
}
