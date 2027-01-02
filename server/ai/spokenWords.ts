import { isInformatics, repairInformatics, stackOnSlide } from '../../shared/informatics';
import type { LabVoice } from '../../shared/lab/voice';
import type { RoomState, VoiceAction } from '../../shared/types';
import { splitWakePhrase } from '../../shared/wakePhrase';
import { changedNodes, nodesFrom } from './exactNodes';
import { VERB } from './exactWords';
import { programRule } from './programs';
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
  'make_table', 'solve_steps', 'mark_element', 'name_parts', 'set_parameter', 'run_experiment', 'similar_exercise', 'make_interactive', 'calculate', 'chance', 'as_said',
]);
export const wordsDecide = (kind: string): boolean => ABOUT_CONTENT.has(kind);

/** The last thing asked of her in what was heard, without her name, its mishearings put right. */
export function askedIn(heard: string, room: RoomState): string {
  let words = heard.trim();
  for (let split = splitWakePhrase(words); split?.command; split = splitWakePhrase(words)) words = split.command;
  return repairInformatics(words.replace(/[\s.,;!·;]+$/u, ''), stackOnSlide(room)).trim();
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
  const words = askedIn(heard, room);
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
  const drawn = /(?:^| )(στοιβα|ουρα)(?: (?:με|απο) \d+ (?:στοιχεια|θεσεισ|αριθμουσ|τιμεσ))?$/.exec(plain(words));
  if (!drawn) return null;
  const values = new RegExp(`(?:^| )${drawn[1]} με (?:τα |τισ |τουσ )?(?:στοιχεια |τιμεσ |αριθμουσ )?(.+)$`).exec(plain(heard))?.[1];
  if (!values || /θεσ|στοιχει|αριθμο|τιμ[εη]|τυχαι|παραδειγμ|βελ|ωθησ|εισαγωγ|εξαγωγ|πινακ|λιστα|χρωμ/.test(values)) return null;
  return 'Δεν άκουσα καθαρά τις τιμές. Πείτε τις ξανά, μία μία.';
}

/** Python only when it was said: in this lesson «πρόγραμμα» is an algorithm or ΓΛΩΣΣΑ. */
export function inTheLanguageTaught(step: VoiceAction, heard: string, room: RoomState): VoiceAction {
  if (step.kind !== 'write_program' || step.program !== 'python' || !isInformatics(room) || room.language === 'en' || step.elementId) return step;
  if (/python|π[αάυύ][ιϊίΐ]?[θτ]ον/iu.test(`${heard} ${step.text ?? ''}`)) return step;
  return { ...step, program: /γλ[ωώ]σσα|glossa/iu.test(`${heard} ${step.text ?? ''}`) ? 'program' : 'algorithm' };
}
