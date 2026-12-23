/**
 * Read-only tools Lumina can look things up with while planning. The board summary the AI always
 * gets is short; these return the detail behind it (who got question 2 wrong, what a student wrote
 * on their mini-board, what was said ten minutes ago). The server runs them and asks the AI again
 * with the results, once per sentence. Nothing here changes the class.
 */

export type VoiceLookupKind =
  | 'read_board'
  | 'find_slides'
  | 'quiz_results'
  | 'student_work'
  | 'class_status'
  | 'student'
  | 'transcript'
  | 'lesson_notes'
  | 'class_memory'
  | 'lesson_insights'
  | 'poll_results'
  | 'questions'
  | 'lesson_clock'
  | 'constants'
  | 'syllabus'
  | 'my_files'
  | 'lesson_plan'
  | 'class_mastery';

export interface VoiceLookup {
  kind: VoiceLookupKind;
  /** read_board: 1-based slide (default the open one). */
  slide?: number;
  /** find_slides, class_memory, my_files: what to look for. student: the name. */
  query?: string;
  /** transcript: how far back. */
  minutes?: number;
}

export interface VoiceLookupTool {
  kind: VoiceLookupKind;
  does: string;
  inputs?: string;
  example: string;
}

export const VOICE_LOOKUPS: VoiceLookupTool[] = [
  { kind: 'read_board', inputs: 'slide?: number', does: 'the full text of every item on a slide (formulas, notes, graphs), not just the short list', example: 'τι γράψαμε στη δεύτερη διαφάνεια;' },
  { kind: 'find_slides', inputs: 'query: string', does: 'which slides talk about something (titles and contents)', example: 'πήγαινε στη διαφάνεια με την ορμή' },
  { kind: 'quiz_results', does: 'the latest quiz: score per question, who got each one wrong, who has not answered', example: 'ποιοι έκαναν λάθος στην ερώτηση 2;' },
  { kind: 'student_work', does: 'the mini-board task: who submitted and what each student wrote', example: 'τι απάντησε η Μαρία στον μίνι πίνακα;' },
  { kind: 'class_status', does: 'attendance (here, left, waiting), who is lost, confusing spots with notes, who asked questions, who has not voted', example: 'ποιος λείπει;' },
  { kind: 'student', inputs: 'query: the name', does: 'everything about one student today: here or not, pulse, questions, quiz score, mini-board, chalk', example: 'πώς τα πάει ο Νίκος;' },
  { kind: 'transcript', inputs: 'minutes?: number', does: 'what the teacher said in the last minutes, word for word', example: 'τι είπα πριν από πέντε λεπτά για την τριβή;' },
  { kind: 'lesson_notes', does: 'the full lesson notes so far', example: 'τι έχουμε καλύψει μέχρι τώρα;' },
  { kind: 'class_memory', inputs: 'query?: string', does: 'what Lumina remembers from earlier lessons with this class (struggles, preferences)', example: 'τι δυσκόλεψε την τάξη την προηγούμενη φορά;' },
  { kind: 'poll_results', does: 'the current poll: votes per option and who chose what, who has not voted', example: 'τι ψήφισαν;' },
  { kind: 'questions', does: 'the students\' questions: open first, most up-voted first, who asked, which are answered', example: 'ποια ερώτηση έχει τις περισσότερες ψήφους;' },
  { kind: 'lesson_clock', does: 'how long the lesson has run, time left on the timer, minutes spent on each slide', example: 'πόση ώρα είμαστε σε αυτή τη διαφάνεια;' },
  { kind: 'constants', inputs: 'query?: string', does: 'values of physics/chemistry constants (g, c, G, k, e, electron mass, N_A, R, h) in SI units, for calculate', example: 'πόσο είναι η σταθερά του Coulomb;' },
  { kind: 'syllabus', inputs: 'query?: the topic or subject', does: 'what is examined (εξεταστέα ύλη) in a Λύκειο subject or whether a topic is, word for word from the Ministry\'s decision', example: 'είναι η στροφορμή μέσα στην ύλη των Πανελλαδικών;' },
  { kind: 'my_files', inputs: 'query: the words to look for', does: 'passages from the teacher\'s own uploaded files (notes, exercises, handouts), each with the file and page. Name the file and page in what you say or write from them; when nothing is found say so, never invent a passage', example: 'τι λένε οι σημειώσεις μου για την αρχή του Pascal;' },
  { kind: 'lesson_plan', does: 'the plan of this lesson: its parts, the part now, time left in it and until the bell, what is next and what there is no time for', example: 'προλαβαίνουμε το πείραμα;' },
  { kind: 'class_mastery', does: 'what each student has mastered across lessons (quizzes, homework, confusion), the weakest concepts and who struggles, and what to teach next', example: 'ποιοι δυσκολεύονται ακόμη στην ορμή;' },
  { kind: 'lesson_insights', does: 'what the class seems to find hard, likely exam points, unanswered student questions, from the lesson so far', example: 'τι δεν έχουν καταλάβει;' },
];

export const VOICE_LOOKUP_KINDS = new Set<VoiceLookupKind>(VOICE_LOOKUPS.map((l) => l.kind));

/** At most this many look-ups per sentence. */
export const MAX_VOICE_LOOKUPS = 3;

export function describeVoiceLookups(): string {
  return VOICE_LOOKUPS.map((l) => `- ${l.kind}${l.inputs ? ` {${l.inputs}}` : ''}: ${l.does} — «${l.example}»`).join('\n');
}

/** Reads the AI's {"look":[...]} request. Accepts names or {kind|tool, ...inputs}. Unknown ones are dropped. */
export function readVoiceLookups(raw: unknown): VoiceLookup[] {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  // The model sometimes varies the shape: one look-up instead of a list, a plain name, "lookup",
  // or a look-up written as a step. All of these mean the same request.
  const pick = (v: unknown): unknown[] =>
    Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\s]+/).filter(Boolean) : v && typeof v === 'object' ? [v] : [];
  let list = [...pick(src.look), ...pick(src.lookups), ...pick(src.lookup)];
  if (!list.length && Array.isArray(src.steps)) {
    list = src.steps.flatMap((st) => {
      if (!st || typeof st !== 'object') return [];
      const o = st as Record<string, unknown>;
      if (o.kind === 'look' || o.kind === 'lookup') return pick(o.look ?? o.lookups ?? o.what ?? o.query);
      return VOICE_LOOKUP_KINDS.has(String(o.kind) as VoiceLookupKind) ? [o] : [];
    });
  }
  const out: VoiceLookup[] = [];
  for (const item of list) {
    const obj = typeof item === 'string' ? { kind: item } : item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
    if (!obj) continue;
    const kind = String(obj.kind ?? obj.tool ?? '').trim() as VoiceLookupKind;
    if (!VOICE_LOOKUP_KINDS.has(kind)) continue;
    const look: VoiceLookup = { kind };
    const slide = Number(obj.slide);
    if (Number.isFinite(slide)) look.slide = Math.max(-1, Math.min(200, Math.round(slide)));
    if (typeof obj.query === 'string' && obj.query.trim()) look.query = obj.query.trim().slice(0, 120);
    else if (typeof obj.name === 'string' && obj.name.trim()) look.query = obj.name.trim().slice(0, 120);
    const minutes = Number(obj.minutes);
    if (Number.isFinite(minutes)) look.minutes = Math.max(1, Math.min(90, minutes));
    if (!out.some((o) => o.kind === look.kind && o.query === look.query && o.slide === look.slide)) out.push(look);
    if (out.length >= MAX_VOICE_LOOKUPS) break;
  }
  return out;
}
