import { findUnit } from '../../shared/books/find';
import { bookWords } from '../../shared/books/words';
import { labsForLesson } from '../../shared/books/labs';
import { findLab } from '../../shared/lab/catalog';
import { nameWords, sameWord } from '../../shared/lab/voice';
import type { VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';

/**
 * Requests for the school book that need no AI to be understood: «φέρε τη σελίδα του βιβλίου για τις
 * κρούσεις», «άνοιξε το κεφάλαιο 5», «επόμενη παράγραφος», "bring the page about functions from the book".
 */
const DO = /^(?:(?:σε )?παρακαλω |μπορεισ να (?:μασ |μου )?|θελω (?:να (?:μασ |μου )?)?|please |can you |could you )?(?:φερε|φερεισ|ανοιξε|ανοιξεισ|δειξε|δειξεισ|βαλε|βαλεισ|τραβα|τραβηξε|βγαλε|φορτωσε|φορτωσεισ|παμε|πηγαινε|κανε|ξεκινα|ξεκιναμε|εμφανισε|γραψε|γραψεισ|ετοιμασε|open|show|bring|pull|load|put|get|go|write|start|take|give|make)(?= |$)/;
const WRITES = /^(?:\S+ ){0,3}(?:γραψε|γραψεισ|write)(?= )/;
const BOOK = /(?:^| )(?:(?:σχολικο(?:υ)? )?βιβλι(?:ο|ου|α)|(?:school |text)?book|textbook)(?= |$)/;
const NOTES = /(?:^| )(?:σημειωσεισ|σημειωση|θεωρια|notes|theory)(?= |$)/;
const EXERCISES = /(?:^| )(?:ασκησεισ|ασκηση|προβληματα|exercises?|problems?)(?= |$)/;
const PAGE = /(?:^| )(?:σελιδα|σελιδεσ|page|pages)(?= |$)/;
const PLACE = /(?:^| )(?:κεφαλαιο|κεφαλαιου|ενοτητα|ενοτητασ|παραγραφο|παραγραφου|παραγραφοσ|chapter|unit|section)(?= |$)/;
/** A question, or something said about the class. */
const ASKS = /^(?:τι|ποι\S+|ποσ\S+|πωσ|γιατι|που|ποτε|ειμαστε|εχουμε|στην? \S+ λυκειου|what|which|how|why|when|where|is|are|we|do|does)(?= )/;
const OTHER = /πειραμα|προσομοιωσ|εργαστηρι|κουιζ|τεστ|διαγωνισμα|experiment|simulation|\blab\b|quiz|\btest\b|εικονα|picture|βιντεο|video|φυλλαδιο|handout/;
const NEXT = /^(?:(?:παμε |πηγαινε |ανοιξε |φερε |δειξε |βαλε |go to |open |show |bring )(?:μασ |μου |us |me )?(?:στην? |στο |στη |την? |τη |το |to )?(?:the )?)?(?:(επομεν\S+|next)|(προηγουμεν\S+|previous)) (?:(?:ενοτητα|παραγραφο|παραγραφοσ|κεφαλαιο|section|chapter|unit)(?: (?:του|απο το|of the|in the) (?:σχολικου )?(?:βιβλιου|βιβλιο|book|textbook))?|(?:σελιδα|page) (?:του|απο το|of the|in the|from the) (?:σχολικου )?(?:βιβλιου|βιβλιο|book|textbook))$/;
const CLOSE = /^(?:κλεισε|βγαλε|μαζεψε|κρυψε|αφαιρεσε|close|hide|remove|put away) (?:το |τη |την |the )?(?:(?:σελιδα (?:του|απο το) )?(?:σχολικου |σχολικο )?(?:βιβλιου|βιβλιο)|(?:page of the )?(?:school )?(?:book|textbook)|book page)$/;

export function bookRule(text: string): VoiceAction | null {
  const question = /[;?]\s*$/.test(text);
  const t = foldGreek(text).replace(/[!;?'’«»"]+|[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 24 || OTHER.test(t)) return null;
  const turn = NEXT.exec(t);
  if (turn) return { kind: 'open_book', which: turn[1] ? 'next' : 'previous' };
  if (CLOSE.test(t)) return { kind: 'open_book', part: 'close' };
  const said = bookWords(text);
  const about = Boolean(said.topic.length || said.number);
  // «βασικές έννοιες συναρτήσεων, Α λυκείου», «σημειώσεις από το βιβλίο»: named, with no verb.
  const bare = !DO.test(t);
  if (bare && !(t.split(' ').length <= 12 && !question && !ASKS.test(t) && ((said.grade && said.topic.length) || /^(?:(?:τισ |οι |η |την? |the )?(?:σημειωσεισ|σελιδα|ασκησεισ|notes|page|exercises)|(?:το |στο |chapter |unit |section |κεφαλαιο|ενοτητα|παραγραφοσ))/.test(t)))) return null;
  const book = BOOK.test(t), notes = NOTES.test(t), page = PAGE.test(t), exercises = EXERCISES.test(t), place = PLACE.test(t);
  // «γράψε Κεφάλαιο 5» are words to write; «σελίδα 3» with no book is a slide.
  if (WRITES.test(t) && ((!notes && !exercises) || text.includes(':'))) return null;
  if (/(?:^| )(?:τιτλο\S*|επικεφαλιδα|λεξη|φραση|title|heading|word)(?= )/.test(t)) return null;
  if (!book && !(notes && about && (said.grade || place)) && !(place && about && !exercises) && !(bare && said.grade && about)) return null;
  // «άσκηση 5 σελίδα 45»: a place in the printed book, which has no address of its own.
  if (/(?:σελιδα|page) \d/.test(t) && !said.topic.length) return null;
  // «γράψε ασκήσεις για …» asks for new ones, unless they are the book's.
  if (exercises && !book) return null;
  // A topic the contents do not name: the AI may know it by another word.
  if (about) {
    const found = findUnit(text);
    if (!found.unit && !found.choices) return null;
  }
  const part: VoiceAction['part'] = exercises ? 'exercises' : page && notes ? 'both' : notes ? 'notes' : page ? 'page' : about ? 'both' : 'page';
  const length = /(?:^| )(?:συντομ\S+|λιγεσ|short|brief|quick)(?= )/.test(t) ? ('short' as const) : undefined;
  return { kind: 'open_book', part, ...(about ? { text: text.trim().replace(/[.!;]+$/, '').slice(0, 200) } : {}), ...(length ? { length } : {}) };
}

const NOTES_ON =
  /^(?:(?:σε )?παρακαλω |μπορεισ να (?:μασ |μου )?|θελω (?:να (?:μασ |μου )?)?|please |can you |could you )?(?:γραψε|γραψεισ|κανε|κανεισ|φτιαξε|φτιαξεισ|βαλε|βαλεισ|ετοιμασε|ετοιμασεισ|δωσε|write|make|put|take|prepare|give)(?: (?:μασ|μου|τουσ|us|me|them|up|down))?(?: (?:(?:λιγεσ|μερικεσ|καποιεσ|some|a few|the)|((?:πολυ |πιο |very )?(?:αναλυτικεσ|πληρεισ|καλεσ|ωραιεσ|αναλυτικοτερεσ|full|detailed|good|proper))|(συντομεσ|μικρεσ|περιληπτικεσ|short|brief|quick)))* (?:σημειωσεισ|notes) (?:(?:για|πανω σε|πανω στ\S+|σχετικα με|στ(?:ην?|ον?|ισ|ουσ|α)|about|on|for|of) )(.+)$/;
/** After these the request has another part, or a place on the board: the AI plans it. */
const MORE = /(?:^| )(?:και|and|then|μετα|υστερα) (?:μετα |then )?(?:γραψε|κανε|φτιαξε|βαλε|σχεδιασε|ζωγραφισε|δειξε|φερε|ανοιξε|βρεσ|ξεκινα|write|make|draw|show|put|bring|open|find|start|add|προσθεσε)(?= )|(?:^| )(?:δεξια|αριστερα|κατω|πανω|κεντρο|right|left|bottom|top|below|under|above|middle|slide|διαφανεια)(?= |$)/;
const IT = /^(?:αυτο|αυτα|αυτη|αυτην|αυτον|αυτεσ|εδω|(?:το|τα)$|την ενοτητα|το μαθημα|αυτην? την ενοτητα|αυτο το μαθημα|this|that|it|them|these|those|here|the (?:lesson|unit|board)|this (?:lesson|unit))(?= |$)/;

/** «γράψε σημειώσεις για τη φωτοσύνθεση»: notes to be written, never these words themselves. */
export function notesRule(text: string): VoiceAction | null {
  if (text.includes(':')) return null;
  // «Ohm's» is one word, as it is in the words that were said.
  const t = foldGreek(text).replace(/(?<=\p{L})['’](?=\p{L})/gu, '').replace(/[!;'’«»"]+|[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const m = NOTES_ON.exec(t);
  if (!m || t.split(' ').length > 24 || BOOK.test(t) || MORE.test(m[3]) || IT.test(m[3]) || /(?:σελιδα|σελιδεσ|pages?) \d/.test(t)) return null;
  // The topic in the words it was said in: as many words from the end.
  const topic = text.trim().replace(/[.!;]+$/, '').split(/\s+/).slice(-m[3].split(' ').length).join(' ');
  return { kind: 'write_notes', text: topic.slice(0, 300), ...(m[2] ? { length: 'short' as const } : {}) };
}

/** «… και πρότεινε κάτι διαδραστικό», "… and bring an experiment for it": the experiment of the unit just named. */
const AND_LAB = /[\s,]+(?:(?:και|and)\s+)?(?:(?:then|also|μετα|υστερα|επισησ)\s+)?(?:(?:να\s+)?(?:προτεινε|προτεινεισ|βρεσ|βρεισ|φερε|φερεισ|βαλε|βαλεισ|δειξε|δειξεισ|ανοιξε|ανοιξεισ|δωσε)|suggest|recommend|propose|find|bring|show|pull|open|put|give)(?:\s+(?:μασ|μου|τουσ|us|me|them|up|in|out))?\s+(?:κατι (?:διαδραστικο|να πειραξουμε|απο το εργαστηριο)|something (?:interactive|hands.?on|from the lab)|(?:(?:ενα|μια|καποιο|καποια|και|το|την?|an?|some|the)\s+)?(?:(?:σχετικο|καλο|καταλληλο|διαδραστικο|αντιστοιχο|interactive|matching|related|good|suitable|fitting)\s+)?(?:πειραμα(?:τα)?|προσομοιωση|experiments?|simulation))(?:\s+(?:για αυτο|γι αυτο|γι' αυτο|για αυτη|για την ενοτητα|που ταιριαζει|σχετικο|απο το εργαστηριο|for it|for that|for this|with it|to go with it|that fits(?: it)?|that goes with it|from the lab|on it|about it))?[\s.!;?]*$/;

/** «… και ένα πείραμα», «… μαζί με το πείραμα», "… with an experiment": the same, with no verb of its own. */
const WITH_LAB = /[\s,]+(?:και|and|plus|(?:μαζι )?με|(?:along |together )?with)\s+(?:ενα|μια|καποιο|καποια|το|την?|και το|an?|some|the)\s+(?:(?:σχετικο|αντιστοιχο|διαδραστικο|related|matching|interactive)\s+)?(?:πειραμα|προσομοιωση|experiment|simulation)(?:\s+(?:του|τησ|για αυτο|for it|to go with it|απο το εργαστηριο|from the lab))?[\s.!;?]*$/;
/** «φέρε πείραμα και σημειώσεις για την ταλάντωση» */
const LAB_FIRST = /^((?:(?:σε )?παρακαλω |please )?(?:φερε|βαλε|ανοιξε|bring|open|put|show)(?: (?:μασ|μου|us|me))?)\s+(?:ενα |το |an? |the )?(?:πειραμα|experiment|simulation|προσομοιωση)\s+(?:και|and)\s+(?=(?:\S+ )?(?:σημειωσεισ|notes)\s)/;
const BRINGS = /^((?:(?:σε )?παρακαλω |please |can you |could you |μπορεισ να (?:μασ |μου )?)?)(?:φερε|φερεισ|δειξε|ανοιξε|bring|show|get|pull|open)(?= )/;

/** Notes on a topic and the experiment that shows it. When the laboratory has none for certain, the AI plans both. */
function notesThenLab(head: string): VoiceAction[] | null {
  const verb = BRINGS.exec(foldGreek(head));
  const notes = notesRule(verb ? `${head.slice(0, verb[1].length)}${/[a-z]$/.test(verb[0]) ? 'write' : 'γράψε'}${head.slice(verb[0].length)}` : head);
  if (!notes?.text) return null;
  const lab = findLab(notes.text)?.id ?? labsForLesson(findUnit(notes.text).unit?.chapter)[0]?.id;
  return lab ? [notes, { kind: 'open_lab', lab }] : null;
}

/** «άνοιξε το κεφάλαιο για … και πρότεινε κάτι διαδραστικό»: the unit first, then an experiment that belongs to it. */
const saidBeside = (s: string): string => s.replace(/\s+(?:(?:ακριβώς )?δίπλα(?: (?:του|της|σε αυτ[όήά]|στο βιβλίο|στη σελίδα))?|next to (?:it|the (?:book|page))|beside (?:it|the (?:book|page))|alongside(?: it)?|side by side)(?![\p{L}])/iu, '');

export function bookThenLab(text: string): VoiceAction[] | null {
  const folded = foldGreek(text);
  // «… και βάλε δίπλα το πείραμα με τις κρούσεις», "… and put the collisions experiment next to it".
  for (const m of [...folded.matchAll(/,? (?:και|and) /g)].reverse()) {
    const page = bookRule(text.slice(0, m.index)), tail = text.slice(m.index + m[0].length), beside = saidBeside(tail);
    const lab = page && page.part !== 'close' && beside !== tail ? labRequest(beside) : null;
    if (page && lab) return [page, lab];
  }
  const first = LAB_FIRST.exec(folded);
  if (first) return notesThenLab(`${text.slice(0, first[1].length)} ${text.slice(first[0].length)}`);
  const at = AND_LAB.exec(folded) ?? WITH_LAB.exec(folded);
  const head = at && at.index > 0 ? text.slice(0, at.index) : '';
  const book = head ? bookRule(head) : null;
  if (book) return book.part !== 'close' ? [book, { kind: 'open_lab', lab: 'for_unit' }] : null;
  return head ? notesThenLab(head) : null;
}

/** Where the settings begin in «το κεκλιμένο επίπεδο με γωνία 30 μοίρες», "… with no friction on the Moon". */
const DETAIL = /[\s,]+(?:(?:και\s+)?(?:με|οπου|που (?:να )?(?:εχει|εχουν|ειναι))\s+(?=(?!τισ |τουσ |την |τον |το |τα )[^,]*(?:\d|μηδεν|(?<!\p{L})(?:ενα|δυο|τρια|τεσσερα|πεντε|εξι|εφτα|επτα|οχτω|οκτω|εννια|δεκα|εικοσι|τριαντα|σαραντα|πενηντα|εξηντα|εβδομηντα|ογδοντα|ενενηντα|εκατο|μιση)(?!\p{L})|ελαστικ|μεγιστ|ελαχιστ|ιδι[αεο]))|(?=χωρισ\s)|(?=(?:και |με )?(?:μηκουσ|μηκοσ|υψουσ|μαζασ|απο υψοσ|απο(?: τα)?) \d)|(?=στη σεληνη|στον αρη|στον δια|στη γη)|(?:where|with)\s+(?=(?!the )[^,]*(?:\d|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|ninety|hundred|equal|elastic|maximum|minimum)\b|no ))|(?=(?:of|from)(?: (?:a )?(?:height|length)(?: of)?)? \d)|(?=without\s)|(?=on the moon|on mars|on jupiter|on earth))/u;

/** «φέρε ένα πείραμα» with nothing named: one that belongs to the lesson's unit. */
const ANY_LAB = /^(?:(?:σε )?παρακαλω |please )?(?:φερε|βαλε|ανοιξε|δειξε|προτεινε|bring|open|show|put|suggest)(?: (?:μου|μασ|τουσ|me|us|up))?(?: (?:ενα|καποιο|κανενα|το|an?|some|the))?(?: (?:σχετικο|καταλληλο|αλλο|related|suitable|matching|other|another))? (?:πειραμα|experiment|simulation|προσομοιωση)(?: (?:απο το εργαστηριο|from the lab))?(?: (?:για|σχετικο με|που (?:ταιριαζει|πηγαινει|εχει σχεση)(?: με| σε)?|πανω σε|for|about|that (?:fits|goes with|matches))(?: (?:αυτο|αυτα|αυτη|αυτην|εδω|εδω περα|την? ενοτητα|τη|την|το μαθημα|το κεφαλαιο|την παραγραφο|this|the (?:unit|lesson|chapter|section)|this (?:unit|lesson|chapter|section)|που κανουμε|που ειμαστε)){0,3})?(?: (?:στον πινακα|on the board))?$/;

/** «ρίξε μια μπάλα από τα 45 μέτρα», "drop a stone from 80 metres": the free fall, from that height. */
const DROP = /^(?:(?:σε )?παρακαλω |μπορεισ να (?:μασ |μου )?|please |can you |could you |let'?s |ασ )?(?:ριξε|ριξεισ|ριξουμε|ασε|αφησε|αφησεισ|αφησουμε|drop|let go(?: of)?)(?: να πεσει)? (?:(?:μια|ενα|το|τη|την|an?|the|some) )?(?:(?:μικρη|βαρια|μεταλλικη|small|heavy|metal) )?(?:μπαλα|πετρα|σωμα|σφαιρα|αντικειμενο|μηλο|κερμα|ball|stone|rock|body|object|apple|coin)(?: να πεσει)? ((?:απο|from) (?:(?:υψοσ|τα|a height of|ενα κτιριο|a building(?: of)?) )?\d+(?:[.,]\d+)? ?(?:μετρα|μετρων|m|metres?|meters?)(?![\p{L}])(?: (?:στη σεληνη|στον αρη|στη γη|on the moon|on mars|on earth))?)/u;

/** «ογκομέτρηση ισχυρού οξέος»: words beside the name of the experiment, which may be one of its choices. */
const saysMore = (t: string, title: { el: string; en: string }): boolean => {
  const own = [...nameWords(title.el), ...nameWords(title.en)];
  return nameWords(t).some((w) => (w.length > 3 || /\d/.test(w)) && !/^(?:παρακαλω|φερ[εν]|ανοι|δειξ|πειραμα|προσομοιωσ|εργαστηρι|πινακα|μασ|please|bring|open|show|experiment|simulation|simulator|board|laboratory|with|from|about)/.test(w) && !own.some((o) => sameWord(o, w)));
};

/** An experiment to bring, with what was said about its settings: the board sets them when it is open. */
export function labRequest(text: string): VoiceAction | null {
  const t = foldGreek(text).replace(/[!;'’«»"]+|[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  if (ANY_LAB.test(t)) return { kind: 'open_lab', lab: 'for_unit' };
  const drop = /οριζοντι|πλαγια|horizontal|sideways|angle/.test(t) ? null : DROP.exec(t);
  if (drop) return { kind: 'open_lab', lab: 'freefall', details: drop[1] };
  const named = /πειραμα|προσομοιωσ|εργαστηρι|\b(?:experiment|simulation|simulator|lab|laboratory)\b/.test(t);
  const verb = /^(?:(?:σε )?παρακαλω |μπορεισ να (?:μασ |μου )?|θελω (?:να (?:μασ |μου )?)?|please |can you |could you )?(?:φερε|φερεισ|τραβα|τραβηξε|ανοιξε|ανοιξεισ|bring|pull|open|load)(?= )/.test(t);
  const shows = verb || /^(?:(?:σε )?παρακαλω |please )?(?:δειξε|βαλε|ξεκινα|show|start|launch|put)(?= )/.test(t);
  // «φέρε σημειώσεις για … και ένα πείραμα» asks for two things: never only the experiment.
  if (!shows || NOTES.test(t) || t.split(' ').length > 34) return null;
  const folded = foldGreek(text);
  const at = DETAIL.exec(folded);
  const head = at ? folded.slice(0, at.index) : folded;
  // «άνοιξε το εκκρεμές», "open the pendulum": nothing but the name of an experiment.
  const only = /^(?:(?:σε )?παρακαλω |please |can you |could you )?(?:ανοιξε|open|load|launch)(?: (?:μου|μασ|me|us|up))? (?:(?:το|τη|την|τον|τισ|τα|the|a|an) )?(.+)$/.exec(t)?.[1];
  if (!named && !at && only && only.split(' ').length <= 5) {
    const one = findLab(only);
    return one && one.id !== 'studio' && (!saysMore(only, one.title) || /^(?:πλαγια|οριζοντια) βολη$/.test(only)) ? { kind: 'open_lab', lab: one.id } : null;
  }
  if (!named && !(verb && at)) return null;
  if (!at && t.split(' ').length > 12) return null;
  // «ένα πείραμα με εκκρεμές μήκους 2 μέτρα»: what is after «με» names the experiment too.
  const lab = findLab(head) ?? (named && at ? findLab(folded) : null);
  if (!lab) return null;
  // The words are kept as they were said, without «με» in front.
  const from = at ? at.index + at[0].length : /^.*?(?:πειραμα|προσομοιωση|experiment (?:of|with|on)|simulation of) /.exec(folded)?.[0].length ?? 0;
  const rest = text.slice(from).trim().replace(/[.!;]+$/, '').slice(0, 240);
  const details = saysMore(foldGreek(rest), lab.title) ? rest : '';
  return { kind: 'open_lab', lab: lab.id, ...(details ? { details } : {}) };
}
