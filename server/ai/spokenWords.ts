import { isInformatics, repairInformatics, heldBySlide } from '../../shared/informatics';
import type { LabVoice } from '../../shared/lab/voice';
import type { RoomState, VoiceAction } from '../../shared/types';
import { splitWakePhrase } from '../../shared/wakePhrase';
import { changedNodes, nodesFrom } from './exactNodes';
import { VERB } from './exactWords';
import { asksBeside, programsOn } from './besideProgram';
import { programRule } from './programs';
import { foldedWithDigits } from './spokenNumbers';
import { instantAction } from './voiceCommandEngine';
import { foldGreek } from './voiceRulesEl';

/**
 * In the live conversation the voice model hears the sound and picks a tool. In a lesson of
 * informatics what it picks is often only near («κάνε απώθηση» → delete the drawing), while the app
 * knows exactly what these sentences do. So the teacher's own words, as they were written down, are
 * looked at first.
 */

/** Tools that put something on the board or change it: for these the words decide. Slides, timers and answers are left alone. */
const ABOUT_CONTENT = new Set<string>([
  'write_on_board', 'write_program', 'write_formula', 'plot', 'organise', 'draw_diagram', 'visualise', 'write_notes', 'open_lab', 'study_function', 'build_simulation',
  'add_shape', 'add_sticky', 'edit_element', 'delete_element', 'copy_element', 'open_tool', 'arrange', 'text_lines', 'instrument', 'highlight_element', 'connect_elements',
  'set_background', 'split_board', 'make_table', 'solve_steps', 'mark_element', 'name_parts', 'set_parameter', 'run_experiment', 'similar_exercise', 'make_interactive', 'calculate', 'chance', 'as_said',
]);
export const wordsDecide = (kind: string): boolean => ABOUT_CONTENT.has(kind);

/** The last thing asked of her in what was heard, without her name, its mishearings put right. */
export function askedIn(heard: string, room: RoomState): string {
  let words = heard.trim();
  for (let split = splitWakePhrase(words); split?.command; split = splitWakePhrase(words)) words = split.command;
  return repairInformatics(words.replace(/[\s.,;!·;]+$/u, ''), heldBySlide(room)).trim();
}

/** Is this drawing a linked list or a search tree that the app draws, or changes, by itself? */
export function isNodes(action: VoiceAction, room: RoomState): boolean {
  if (action.kind !== 'draw_diagram') return false;
  const there = action.elementId ? room.pages.flatMap((p) => p.elements).find((el) => el.id === action.elementId) : undefined;
  return there ? there.kind === 'diagram' && there.spec.type === 'nodes' && Boolean(changedNodes(there.spec, action.text ?? '')) : Boolean(nodesFrom(action.text ?? ''));
}

/** The command in what was heard, when the app knows exactly what it does in a lesson of informatics. */
export function exactlySaid(heard: string, room: RoomState, pointed: { touchedId?: string; selectedIds?: string[]; lab?: LabVoice } = {}): string | null {
  if (!isInformatics(room) || room.language === 'en') return null;
  const words = askedIn(heard, room), known = knownExactly(words, room, pointed);
  if (known) return known;
  // Her name can come out as other words («δύο μήνες, σχεδίασε μια στοίβα …»): the command starts at its verb.
  const late = /^(?:[\p{L}]+[ ,]+){1,2}?(?=(?:σχεδιασε|φτιαξε|γραψε|κυκλωσε|ταξινομησε|ζωγραφισε) )/u.exec(foldGreek(words))?.[0];
  return late && !/(?:^|[ ,])(?:μην?|δεν|να|αν|οταν|πωσ|ποιοσ|τι|γιατι|και|θα|που|οπωσ)[ ,]/.test(late) ? knownExactly(words.slice(late.length), room, pointed) : null;
}
function knownExactly(words: string, room: RoomState, pointed: { touchedId?: string; selectedIds?: string[]; lab?: LabVoice }): string | null {
  // Two sentences are two commands: each has a tool call of its own.
  if (!words || words.length > 400 || /[.!;;]\s+\p{Lu}/u.test(words)) return null;
  if (programRule(words, room, pointed)) return words;
  // «Φτιάξε μια συνδεδεμένη λίστα με τα στοιχεία 10, 20, 30», «διάγραψε το 10 από τη λίστα»: drawn exactly too.
  const drawn = instantAction(words, room, pointed).action;
  return drawn && isNodes(drawn, room) ? words : null;
}

/**
 * A command heard well that she left undone («δεν ακούστηκε καθαρά»): the app can carry it out by itself. Only one said
 * with her name, that tells her to do something and changes the board: a question she answers in her own words.
 */
export function leftForTheApp(heard: string, room: RoomState, pointed: Parameters<typeof exactlySaid>[2] = {}): string | null {
  if (!splitWakePhrase(heard.trim())?.command) return null;
  const words = exactlySaid(heard, room, pointed);
  const told = words && foldGreek(words).trim();
  if (!told || !(VERB.test(`${told} `) || /^(?:γραψε|κυκλωσε|χρωματισε|ταξινομησε|βγαλε|βαλε|προσθεσε|διαγραψε|σβησε|αφαιρεσε|αδειασε|υπολογισε|λυσε|δωσε|εξηγησε|συγκρινε|ψαξε|βρεσ|αλλαξε)(?= )/.test(told))) return null;
  const { action } = instantAction(words, room, pointed);
  return action && action.kind !== 'none' && action.kind !== 'answer' ? words : null;
}

/** «Σχεδίασε μια στοίβα με 3 τα νέα»: values were said, and could not be made out. Then she asks, and draws no example with numbers of its own. */
export function valuesLost(words: string, heard: string): string | null {
  const plain = (s: string) => foldGreek(s).replace(/[\s.,;!·]+/g, ' ').trim();
  if (halfHeard(heard) || (mixed(heard) && (mixed(words) || !valuesIn(words))) || (mixed(words) && noneHeard(heard))) return ASK_VALUES;
  const drawn = /(?:^| )(στοιβα|ουρα)(?: (?:με|απο) \d+ (?:στοιχεια|θεσεισ|αριθμουσ|τιμεσ))?$/.exec(plain(words));
  if (!drawn) return null;
  const values = new RegExp(`(?:^| )${drawn[1]} με (?:τα |τισ |τουσ )?(?:στοιχεια |τιμεσ |αριθμουσ )?(.+)$`).exec(plain(heard))?.[1];
  if (!values || NOT_VALUES.test(values)) return null;
  return ASK_VALUES;
}
const ASK_VALUES = 'Δεν άκουσα καθαρά τις τιμές. Πείτε τις ξανά, μία μία.';
const NOT_VALUES = /θεσ|στοιχει|αριθμο|τιμ[εη]|τυχαι|παραδειγμ|βελ|ωθησ|εισαγωγ|εξαγωγ|πινακ|λιστα|χρωμ|διαφαν|διπλα|κατω|πανω|δεξια|αριστερα|(?:^| )(?:σε|στο|στη|στην|οπου|που|για)(?: |$)/;

/** What follows «στοίβα με …», its mishearings put right, as single values and other words. */
function valuesIn(heard: string): { all: string[]; others: string[] } | null {
  const said = /(?:^| )(?:στοιβα|ουρα) με (?:τα |τισ |τουσ )?(?:στοιχεια |τιμεσ |αριθμουσ )?(.+)$/.exec(foldedWithDigits(repairInformatics(heard)).replace(/[\s.,;!·]+/g, ' ').trim())?.[1];
  if (!said) return null;
  const all = said.split(' ').filter((w) => w !== 'και'), others = all.filter((w) => !/^(?:-?\d+|[a-zα-ω])$/.test(w));
  return { all, others };
}

/** «Ουρά με άδεια δέλτα», «στοίβα με τρία θα εννέα»: some values and words that are none. «Ουρά με 5 πελάτες» is heard well. */
function halfHeard(heard: string): boolean {
  const values = valuesIn(heard);
  if (!values || !values.others.length || values.others.length > 3 || values.others.length === values.all.length) return false;
  const said = values.all.join(' ');
  const other = (w: string) => values.others.includes(w), [first] = values.all, last = values.all[values.all.length - 1];
  // «Άουτα δέλτα θάμα»: a value among words that are none. «5 άντρες και 3 γυναίκες» is heard well.
  const among = !/^-?\d/.test(first) && values.all.slice(1, -1).some((w) => !other(w) && !/^[ηο]$/.test(w));
  return !NOT_VALUES.test(said) && (!other(last) || among) && !values.others.some((w) => VERB.test(`${w} `) || /(?:σε|ξε|ψε)$/.test(w));
}

/** «Ουρά με άδεια δίτα»: not one of its values could be made out. */
function noneHeard(heard: string): boolean {
  const values = valuesIn(heard);
  return Boolean(values && values.others.length && values.others.length === values.all.length && values.all.length <= 4 && !NOT_VALUES.test(values.all.join(' ')));
}

/** «Ουρά με 4 δέλτα» for «άλφα, βήτα, γάμα»: one number and one letter are not the values of a stack. */
function mixed(heard: string): boolean {
  const values = valuesIn(heard);
  return Boolean(values && !values.others.length && values.all.length === 2 && values.all.filter((v) => /\d/.test(v)).length === 1);
}

/** The words she passed on, unless the values written down for the same stack or queue are others: «3, 8, 9» for «τρία, επτά, εννέα». */
export function asWrittenDown(words: string, heard: string, room: RoomState): string {
  // «Με φυσαλίδα» reached her as «φθίνουσα».
  if (/φθιν/.test(foldGreek(words)) && /φυσαλιδ/.test(foldGreek(askedIn(heard, room))) && !/φθιν/.test(foldGreek(heard))) return exactlySaid(heard, room) ?? words;
  const hers = valuesIn(words), theirs = hers && !hers.others.length ? valuesIn(heard) : null;
  if (!hers || !theirs || theirs.others.length || theirs.all.join() === hers.all.join()) return words;
  // One more than was written down, and it is a value twice: «3, 9, 8, 9» for «3, 7, 9».
  const doubled = theirs.all.length >= 3 && hers.all.length > theirs.all.length && new Set(hers.all).size < hers.all.length && new Set(theirs.all).size === theirs.all.length;
  // One fewer than was written down, and the others the same: «3, 9» for «3, 7, 9».
  const dropped = theirs.all.length >= 3 && hers.all.length >= 2 && hers.all.length < theirs.all.length && hers.all.join() === theirs.all.filter((v) => hers.all.includes(v)).join();
  if (theirs.all.length !== hers.all.length && !doubled && !dropped) return words;
  return exactlySaid(heard, room) ?? words;
}

/**
 * Tools the voice model falls back on when it could not make out a sentence («βάλε μες το τόκτο» split the board).
 * They need a word of their own in what was written down; without one she asks.
 */
const NEEDS_WORD: Record<string, RegExp> = {
  start_timer: /χρονο|λεπτ|δευτερ|(?:^| )ωρα|ρολο|μετρα|μετρησ|αντιστροφ|ταιμερ|τιμερ|διαλειμμ|timer|^(?:βαλε |κανε )?(?:\d+|ενα|δυο|τρια|τεσσερα|πεντε|εξι|επτα|εφτα|οκτω|οχτω|εννεα|εννια|δεκα[α-ω]*|εικοσι|τριαντα|μισ[ηο]|τεταρτο)$/,
  set_background: /φοντ|φωτο|μαυρ|ασπρ|λευκ|πρασιν|μπλε|σκουρ|σκοτειν|ανοιχτ|φωτειν|χρωμ|τετραγων|πλεγμα|γραμμ|ριγ|τελει|κουκκιδ|κουκιδ|χαρτι|μιλιμετρ|καρε|πενταγραμμ|αξον|κιμωλ|καθαρ|background|grid/,
  split_board: /χωρι[σζ]|μερη|μερισ|στηλ|μεση|μισ|διαιρ|κομματ|τμημα|αριστερ|δεξι|split|(?:^| )(?:δυο|2|τρια|3)(?: |$)/,
  add_sticky: /κολλητ|σημειω|χαρτακ|καρτ|ποστ|στικερ|κιτριν|sticky|post/,
};
export function notAskedFor(kind: string, heard: string, room: RoomState): string | null {
  const needs = NEEDS_WORD[kind], said = foldGreek(heard).replace(/[\s.,;!·]+/g, ' ').trim();
  if (!needs || room.language === 'en' || !isInformatics(room) || !/[α-ω]{3}/.test(said) || needs.test(said)) return null;
  return 'Δεν άκουσα καθαρά τι να κάνω. Πείτε το ξανά.';
}

/**
 * She sometimes passes on a program she made up in place of the teacher's words («Για i από 1 μέχρι Ν …» for «γράψε από κάτω πώς τον
 * εμφανίζουμε»). It is written beside what is there: it replaces a program only when a change was asked for.
 */
export function ownProgram(words: string, heard: string, room: RoomState): VoiceAction | null {
  if (!isInformatics(room) || room.language === 'en' || !/\n/.test(words.trim()) || !/Τέλος_|ΤΕΛΟΣ_|Αρχή_επ|ΑΡΧΗ_ΕΠ|←|Μέχρις_ότου/u.test(words)) return null;
  const said = foldGreek(heard);
  if (/αλλαξ|διορθ|αντι |μετατρ|αντικατ|σβησ|βελτιω|ξαναγραψ|κανε το/.test(said)) return null;
  const there = room.pages.find((p) => p.id === room.currentPageId)?.elements.filter((el) => el.kind === 'text' && Boolean(el.code)).pop();
  const side = /διπλα|δεξια/.test(said) ? 'beside' as const : 'under' as const;
  return { kind: 'write_on_board', text: words.trim(), code: 'glossa', ...(there ? { near: there.id, side } : {}) };
}

const CHANGES = /αλλαξ|διορθ|αντι |μετατρ|αντικατ|σβησ|βελτιω|ξαναγραψ|κανε το|σχολι|μεσα στ|στη γραμμη/;
/** «Γράψε δίπλα πότε τη χρησιμοποιούμε» is a text beside the program: she must not write it into the program. */
export function notIntoTheProgram(step: VoiceAction, heard: string, room: RoomState): string | null {
  if (step.kind !== 'edit_element' || !step.text || !isInformatics(room) || room.language === 'en') return null;
  const words = askedIn(heard, room);
  if (!asksBeside(words) || CHANGES.test(foldGreek(words))) return null;
  const on = programsOn(room);
  return on.some((el) => el.id === step.elementId) || (!step.elementId && on.length > 0) ? words : null;
}

/** Python only when it was said: in this lesson «πρόγραμμα» is an algorithm or ΓΛΩΣΣΑ. */
export function inTheLanguageTaught(step: VoiceAction, heard: string, room: RoomState): VoiceAction {
  if (step.kind !== 'write_program' || step.program !== 'python' || !isInformatics(room) || room.language === 'en' || step.elementId) return step;
  if (/python|π[αάυύ][ιϊίΐ]?[θτ]ον/iu.test(`${heard} ${step.text ?? ''}`)) return step;
  return { ...step, program: /γλ[ωώ]σσα|glossa/iu.test(`${heard} ${step.text ?? ''}`) ? 'program' : 'algorithm' };
}
