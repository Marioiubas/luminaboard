/**
 * Phase 12: is a sentence the teacher said (without «Λούμινα») possibly meant for Lumina?
 *
 * This is the free, instant first gate. It runs in the browser on every finished sentence of a
 * live lesson. It keeps anything that *could* be an instruction for the board and drops what
 * clearly isn't (talk to a student, a plural command to the class, notebook talk). The fast AI
 * makes the real decision on what passes; this gate only keeps AI calls rare.
 */

export type OverheardWhy = 'command' | 'request' | 'lets' | 'follow';

export interface OverheardCheck {
  candidate: boolean;
  why?: OverheardWhy;
  /** Why it was dropped (for tests and the "what Lumina heard" strip). */
  dropped?: 'plural' | 'student' | 'notebook' | 'class' | 'short' | 'none';
}

/** Lowercase, no Greek accents or diaeresis, curly quotes to plain, single spaces. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/ς/g, 'σ')
    .replace(/\s+/g, ' ')
    .trim();
}

const FILLERS = new Set([
  'οκ', 'οκει', 'οκευ', 'ok', 'okay', 'λοιπον', 'τωρα', 'και', 'ετσι', 'ωραια', 'εντα', 'ενταξει', 'ε', 'εε', 'εεε',
  'μμ', 'αμ', 'λοιπο', 'λαθοσ', 'παρακαλω', 'καλα', 'καλα,', 'ορισται', 'λοιπον,', 'ωραια,', 'αρα', 'οποτε', 'μετα', 'επισησ', 'ακομα', 'ναι',
  'so', 'now', 'alright', 'right', 'and', 'then', 'ok,', 'um', 'uh', 'well', 'please', 'also', 'next,', 'great',
]);

// Singular commands to the board (accent-free). «γράψ' το» → "γραψ'".
export const EL_COMMANDS = [
  'γραψε', 'γραψ', 'ξαναγραψε', 'σχεδιασε', 'σχεδιασ', 'ζωγραφισε', 'δειξε', 'δειξ', 'σβησε', 'σβησ', 'βαλε', 'βαλ',
  'κανε', 'καν', 'φτιαξε', 'φτιαξ', 'αλλαξε', 'αλλαξ', 'πηγαινε', 'παινε', 'γυρνα', 'γυρισε', 'ξεκινα', 'ξεκινησε',
  'σταματα', 'σταματησε', 'ανοιξε', 'κλεισε', 'κλειδωσε', 'ξεκλειδωσε', 'μετακινησε', 'μεγαλωσε', 'μικρυνε',
  'προσθεσε', 'διεγραψε', 'μετονομασε', 'ρωτα', 'ρωτησε', 'μοιρασε', 'στειλε', 'δωσε', 'παρε', 'χρωματισε', 'βαψε',
  'υπογραμμισε', 'κυκλωσε', 'εμφανισε', 'κρυψε', 'αναιρεσε', 'αφαιρεσε', 'ετοιμασε', 'φερε', 'παυσε', 'συνεχισε',
  'ομαδοποιησε', 'ταξινομησε', 'τοποθετησε', 'γεμισε', 'ενωσε', 'χωρισε', 'σημειωσε', 'αφησε', 'λυσε',
  'μεταφρασε', 'πεσ', 'βγαλε', 'βγαλ', 'γραφε', 'σχεδιαζε', 'δειχνε', 'κρατα', 'κρατησε', 'δοκιμασε', 'υπολογισε', 'ζουμαρε', 'μεγενθυνε', 'μεγεθυνε', 'επαναλαβε', 'καθαρισε', 'βρεσ', 'παρ', 'προχωρα', 'ακυρωσε', 'κοψε',
  // «σβήσ' το» as speech recognition writes it, in one word.
  'σβηστο', 'σβηστα', 'σβηστη', 'καντο', 'καντα', 'καντη', 'βαλτο', 'βαλτα', 'γραψτο', 'δειξτο', 'φτιαξτο', 'παρτο',
];
// Lumina's own nouns said as a command: «επόμενη διαφάνεια», «αναίρεση», «χρονόμετρο πέντε λεπτά».
const EL_NOUN_COMMANDS = /^(?:επομεν[ηο]|προηγουμεν[ηο]|νε[αο]|καινουρια|καινουργια)\s+(?:διαφαν(?:ει|ι)α|σελιδα|slide|σλαιντ)|^παμε\s+(?:στην?\s+(?:επομενη|προηγουμενη|αρχη|τελευταια|πρωτη|διαφαν(?:ει|ι)α|σελιδα)|(?:(?:μια|δυο|τρεισ)\s+(?:διαφαν(?:ει|ι)(?:α|εσ)|σελιδ(?:α|εσ))\s+)?(?:πιο\s+)?(?:παρακατω|κατω|πισω|μπροστα))(?![\p{L}])|^(?:undo|timer|quiz)(?![\p{L}])|^αναιρεση(?![\p{L}])|^χρονομετρο(?![\p{L}])|^κουιζ(?![\p{L}])|^ψηφοφορια(?![\p{L}])/u;
const EL_LETS =
  /^(?:ασ|παμε να|θα|για να)\s+(?:γραψουμε|γραψω|σχεδιασουμε|σχεδιασω|φτιαξουμε|φτιαξω|βαλουμε|βαλω|ζωγραφισουμε|κανουμε|κανω|ανοιξουμε|σβησουμε|σβησω|περασουμε|παμε|δουμε|δειξουμε|δειξω|ξεκινησουμε)(?![\p{L}])/u;
const EL_LETS_NEEDS_BOARD = /(?<![\p{L}])(?:κανουμε|κανω|δουμε|δειξουμε|δειξω)(?![\p{L}])/u;
const EL_REQUEST = /^(?:μπορεισ|μπορει να|θελω|θα ηθελα|χρειαζομαι|θα μπορουσεσ|γινεται να|ηθελα)(?![\p{L}])/u;
const EL_PLURAL_START =
  /^(?:γραψτε|σχεδιαστε|κανετε|καντε|ανοιξτε|κλειστε|δειτε|κοιταξτε|σκεφτειτε|προσεξτε|βγαλτε|λυστε|απαντηστε|ακουστε|σημειωστε|παρτε|φτιαξτε|δωστε|πειτε|σηκωθειτε|καθιστε|μπορειτε|θελετε|ελατε|διαβαστε|αντιγραψτε|υπολογιστε|βρειτε|δοκιμαστε|συζητηστε|σβηστε|παιδια|κυριε|κυρια)(?![\p{L}])/u;
const EL_NOTEBOOK = /τετραδι|βιβλι|στο σπιτι|για αυριο|για την επομενη φορα|εργασια για/;
const BOARD_NOUNS =
  /γραφημ|γραφικ|σχημ|διαγραμμ|τυπο|εξισωσ|πινακ|διαφανει|χρονομετρ|κουιζ|τεστ|ψηφοφορι|κυκλο|τριγων|βελο|αξον|σημειωμ|αυτοκολλητ|φοντο|πλεγμ|προσομοιωσ|σκιτσο|graph|plot|chart|diagram|formula|equation|board|slide|timer|quiz|poll|circle|axes|sticky|note|background|grid|sketch|simulation|table/;

const EN_COMMANDS = new Set([
  'write', 'rewrite', 'draw', 'plot', 'graph', 'sketch', 'show', 'display', 'clear', 'erase', 'wipe', 'put', 'make',
  'add', 'create', 'insert', 'move', 'delete', 'remove', 'open', 'close', 'start', 'stop', 'pause', 'resume', 'lock',
  'unlock', 'give', 'take', 'go', 'undo', 'change', 'rename', 'color', 'colour', 'highlight', 'circle', 'underline',
  'zoom', 'label', 'set', 'launch', 'share', 'send', 'ask', 'run', 'generate', 'turn', 'bring', 'hide', 'swap',
  'switch', 'enlarge', 'shrink', 'resize', 'paint', 'fill', 'connect', 'calculate', 'translate', 'tell', 'next',
  'previous', 'new', 'duplicate', 'type', 'list', 'mark', 'group', 'sort', 'reveal', 'end', 'finish', 'replace',
]);
const EN_LETS =
  /^let'?s\s+(?:write|draw|plot|graph|sketch|put|make|add|see|look at|start|do|create|open|go|move|clear|erase|show|try)\b/;
const EN_LETS_NEEDS_BOARD = /^let'?s\s+(?:see|look at|do|try|go)\b/;
const EN_REQUEST =
  /^(?:can you|could you|would you|will you|i'?d like|i would like|i want|i need|i'?d love|we need|can we (?:have|see|get)|could we (?:have|see|get))\b/;
const EN_TO_CLASS = /\b(?:your|yourselves|notebooks?|books?|homework|everyone|everybody|guys|you all|y'all|class,|for tomorrow)\b/;
const EN_PLURAL_START = /^(?:everyone|everybody|guys|class|kids|all of you)\b/;

const YES = /^(?:ναι|ναι ναι|ναι κανε το|ναι προχωρα|ναι αμε|ναι βεβαια|βεβαια|σωστα|ακριβωσ|ok|okay|yes|yeah|yep|sure|go ahead|do it)$/;
const NO = /^(?:οχι|οχι ευχαριστω|ασ' το|ασ το|ακυρο|ακυρωσε|no|nope|cancel|never mind|don'?t)$/;

/** «ναι» / «όχι» said on its own, to answer a question Lumina has on screen. */
export function yesOrNo(text: string): 'yes' | 'no' | null {
  const t = foldText(text).replace(/[.!,;?]+/g, '').trim();
  if (YES.test(t)) return 'yes';
  if (NO.test(t)) return 'no';
  return null;
}

/**
 * A Greek singular command: the known list, or the common aorist form (-σε / -ψε / -ξε, as in
 * «κοίταξε», «σύγκρινε» is not caught, but the AI sees the rest). «γράψ' το» counts as «γράψε».
 */
function isGreekCommand(word: string): boolean {
  const w = word.replace(/[,.!:;]+$/, '');
  const base = w.replace(/'.*$/, '');
  if (EL_COMMANDS.includes(w) || EL_COMMANDS.includes(base)) return true;
  // The usual singular command shape (γράψε, δείξε, σβήσε, πρόσθεσε, ενώσε …); a past-tense
  // story verb with the same ending is left to the AI, which sees the whole sentence.
  return /^[α-ω]{3,}(?:σε|ψε|ξε)$/.test(w) && !GREEK_PAST.has(w);
}
/** Past tense with the same ending («έγραψε», «έπεσε»): a story, not an instruction. */
const GREEK_PAST = new Set(['εγραψε', 'εδειξε', 'εσβησε', 'επεσε', 'εφτασε', 'εβρεξε', 'επαιξε']);

/** First names of the students in class, so «Γιώργο, γράψε…» is read as talk to Γιώργος. */
function startsWithName(words: string[], names: string[]): boolean {
  const first = words[0]?.replace(/[,.!:;]+$/, '');
  if (!first || first.length < 3) return false;
  return names.some((full) => {
    const name = foldText(full.split(/\s+/)[0] || '');
    if (name.length < 3) return false;
    const stem = name.replace(/(?:οσ|ησ|ασ|ισ|σ|s)$/, '');
    return first === name || (stem.length >= 3 && first.startsWith(stem) && first.length <= name.length + 1);
  });
}

const MATH_TALK =
  /ισον|ισουται|παραγωγ|ολοκληρωμ|γραφικη παρασταση|γραφημα|τυποσ|τυπο|εξισωσ|ημιτον|συνημιτον|εφαπτομεν|ταχυτητα|επιταχυνσ|δυναμη|ενεργεια|equals|derivative|integral|formula|equation|graph of|slope|velocity|acceleration|=|\^/;

/**
 * Could this sentence be meant for Lumina? Cheap and generous on purpose: a command missed here
 * never reaches the AI, a lecture sentence let through only costs one fast AI call.
 */
export function overheardCandidate(text: string, opts: { students?: string[]; followAlong?: boolean } = {}): OverheardCheck {
  const folded = foldText(text).replace(/[«»"“”]/g, '');
  let words = folded.split(' ').filter(Boolean);
  // Skip fillers and openings: «οκ λοιπόν τώρα γράψε…», "ok so now draw…".
  while (words.length > 1 && FILLERS.has(words[0].replace(/[,.!]+$/, ''))) words = words.slice(1);
  // Colloquial «για δείξε…», «για γράψε…»: «για» before a command is only a softener.
  if (words.length > 1 && words[0] === 'για' && isGreekCommand(words[1])) words = words.slice(1);
  const rest = words.join(' ').replace(/^[,.!\s]+/, '');
  if (!rest || words.length === 0) return { candidate: false, dropped: 'none' };
  if (yesOrNo(rest)) return { candidate: false, dropped: 'short' };

  if (startsWithName(words, opts.students || [])) return { candidate: false, dropped: 'student' };
  if (EL_PLURAL_START.test(rest) || EN_PLURAL_START.test(rest)) return { candidate: false, dropped: 'plural' };
  const notebook = EL_NOTEBOOK.test(rest) || EN_TO_CLASS.test(rest);

  const first = words[0].replace(/[,.!:;]+$/, '');
  const firstBase = first.replace(/'.*$/, '');
  let why: OverheardWhy | undefined;
  if (isGreekCommand(first) || EL_NOUN_COMMANDS.test(rest)) why = 'command';
  else if (EN_COMMANDS.has(first) && !/^(?:go home|take (?:a|out|your)|turn to page|give me (?:a second|a moment|one sec))/.test(rest)) why = 'command';
  else if (EL_LETS.test(rest) && (!EL_LETS_NEEDS_BOARD.test(rest.split(' ').slice(0, 2).join(' ')) || BOARD_NOUNS.test(rest))) why = 'lets';
  else if (EN_LETS.test(rest) && (!EN_LETS_NEEDS_BOARD.test(rest) || BOARD_NOUNS.test(rest))) why = 'lets';
  else if (EL_REQUEST.test(rest) || EN_REQUEST.test(rest)) why = 'request';

  if (why) {
    // «γράψε το στο τετράδιο», "write it in your notebooks": that one is for the class.
    if (notebook && !BOARD_NOUNS.test(rest.replace(/τετραδι\S*|notebooks?/g, ''))) return { candidate: false, dropped: 'notebook' };
    if (why === 'request' && !BOARD_NOUNS.test(rest) && !/(?<![\p{L}])(?:να (?:γραψεισ|σχεδιασεισ|δειξεισ|βαλεισ|φτιαξεισ|σβησεισ|κανεισ|ανοιξεισ|κλεισεισ|αλλαξεισ|ξεκινησεισ|μου πεισ)|write|draw|plot|show|put|make|add|clear|open|start)(?![\p{L}])/u.test(rest)) {
      return { candidate: false, dropped: 'class' };
    }
    return { candidate: true, why };
  }
  if (opts.followAlong && !notebook && words.length >= 4 && MATH_TALK.test(rest)) return { candidate: true, why: 'follow' };
  return { candidate: false, dropped: 'class' };
}

/**
 * What of a heard stretch is lesson talk, for the notes. `acted`: Lumina carried something out on
 * these words, so the part that asked for it is left out, not noted as if it had been taught.
 */
export function lessonSpeech(text: string, acted: boolean, students: string[] = []): string {
  const all = text.trim();
  if (!acted) return all;
  const parts = all.split(/(?<=[.!;?…])\s+/).map((s) => s.trim()).filter(Boolean);
  const kept = parts.filter((s) => {
    const check = overheardCandidate(s, { students });
    return !check.candidate || check.why === 'follow';
  });
  // Nothing in it is plainly the request (it was heard badly): a short stretch was the request itself.
  if (kept.length === parts.length) return all.split(/\s+/).length <= 40 ? '' : all;
  return kept.join(' ');
}
