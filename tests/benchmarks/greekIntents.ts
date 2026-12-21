import type { RoomState, VoiceActionKind } from '../../shared/types';

/**
 * Phase 18: what Greek Λύκειο teachers actually say to Lumina, and what each should become.
 * `instant` cases must be understood without any AI call (rules and spoken arithmetic); the rest
 * go to the planner. Used by tests/greekBench.test.ts (instant cases) and by
 * scripts/bench-greek-intents.ts (every case, against the configured AI, with timings).
 */
export interface GreekIntentCase {
  say: string;
  /** The tool(s) expected, in order. */
  kinds: VoiceActionKind[];
  /** Fields the first step must have (a subset check). */
  args?: Record<string, unknown>;
  instant?: boolean;
  /** What the case is testing, for the report. */
  why?: string;
}

export const GREEK_INTENTS: GreekIntentCase[] = [
  // Slides
  { say: 'επόμενη διαφάνεια', kinds: ['next_slide'], instant: true },
  { say: 'πήγαινε στην προηγούμενη διαφάνεια', kinds: ['previous_slide'], instant: true },
  { say: 'πήγαινε στη διαφάνεια 3', kinds: ['go_to_slide'], args: { slideNumber: 3 }, instant: true },
  { say: 'πήγαινε στην τελευταία διαφάνεια', kinds: ['go_to_slide'], args: { slideNumber: -1 }, instant: true },
  { say: 'νέα διαφάνεια', kinds: ['new_slide'], instant: true },
  { say: 'άλλαξε τον τίτλο της διαφάνειας σε Ορμή', kinds: ['rename_slide'], why: 'rename with a value' },
  // Writing and drawing
  { say: 'γράψε F = m·a', kinds: ['write_formula'], instant: true, why: 'a formula is typeset, not written as plain text' },
  { say: 'γράψε τον τύπο της κινητικής ενέργειας', kinds: ['write_formula'], instant: true },
  { say: 'γράψε με κόκκινο «Ορμή» πάνω αριστερά', kinds: ['write_on_board'], args: { color: 'red', position: 'top-left' }, why: 'colour and place words' },
  { say: 'γράψε μπλε, όχι, πράσινο: προσοχή στα πρόσημα', kinds: ['write_on_board'], args: { color: 'green' }, why: 'mid-sentence correction keeps the last colour' },
  { say: 'σχεδίασε τις δυνάμεις σε κεκλιμένο επίπεδο', kinds: ['draw_diagram'], instant: true },
  { say: 'κάνε τη γραφική παράσταση του εφ του χι ίσον χι στο τετράγωνο', kinds: ['draw_diagram'], why: 'spoken f(x)' },
  { say: 'σβήσε τον πίνακα', kinds: ['clear_board'], instant: true },
  { say: 'βάλε πλέγμα στο φόντο', kinds: ['set_background'], args: { background: 'grid' } },
  { say: 'μεγέθυνε', kinds: ['zoom_view'], instant: true },
  // Class
  { say: 'βάλε χρονόμετρο πέντε λεπτά', kinds: ['start_timer'], args: { seconds: 300 }, instant: true },
  { say: 'σταμάτα το χρονόμετρο', kinds: ['stop_timer'], instant: true },
  { say: 'φτιάξε μια ψηφοφορία ναι ή όχι', kinds: ['create_poll'] },
  { say: 'διάλεξε κάποιον τυχαία', kinds: ['pick_student'] },
  { say: 'χώρισε την τάξη σε ομάδες των τριών', kinds: ['make_groups'] },
  { say: 'κλείδωσε την τάξη', kinds: ['set_room_lock'], args: { enabled: true } },
  { say: 'πες στους μαθητές ότι έχουν δύο λεπτά', kinds: ['announce'] },
  { say: 'καθάρισε τα σήματα', kinds: ['clear_signals'], instant: true },
  { say: 'δείξε τις απαντήσεις', kinds: ['reveal_answers'], instant: true },
  // Content
  { say: 'κάνε ένα κουίζ για την ορμή', kinds: ['make_quiz'], args: { topic: 'ορμή' }, instant: true },
  { say: 'κάνε μια περίληψη του μαθήματος', kinds: ['lesson_summary'] },
  { say: 'δώσε μια υπόδειξη για την άσκηση', kinds: ['give_hint'] },
  { say: 'φτιάξε μια παρόμοια άσκηση', kinds: ['similar_exercise'] },
  { say: 'λύσε την άσκηση βήμα βήμα', kinds: ['solve_steps'] },
  { say: 'μετάτρεψε 72 χιλιόμετρα την ώρα σε μέτρα το δευτερόλεπτο', kinds: ['convert_units'] },
  { say: 'πόσο κάνει 9,81 επί 2,5', kinds: ['answer'], instant: true, why: 'spoken sum with a Greek decimal comma, answered at once' },
  // Lumina
  { say: 'αναίρεση', kinds: ['undo'], instant: true },
  { say: 'άκυρο', kinds: ['cancel'], instant: true },
  { say: 'ναι', kinds: ['confirm'], instant: true },
  { say: 'σταμάτα να ακούς', kinds: ['pause_listening'], instant: true },
  { say: 'θυμήσου ότι δυσκολεύτηκαν στα διανύσματα', kinds: ['remember'] },
  { say: 'σημείωσε ότι αυτό θα πέσει στις εξετάσεις', kinds: ['add_note'] },
  // Several things at once
  { say: 'νέα διαφάνεια και μετά γράψε τον τίτλο Ορμή', kinds: ['new_slide', 'write_on_board'], why: 'order matters' },
  { say: 'φτιάξε ένα κουίζ με τρεις ερωτήσεις για την ενέργεια και μετά βάλε χρονόμετρο δύο λεπτά', kinds: ['make_quiz', 'start_timer'] },
];

export function benchRoom(): RoomState {
  const now = Date.now();
  return {
    code: 'BENCH', title: 'Φυσική Β΄ Λυκείου', subject: 'Φυσική', createdAt: now, teacherConnected: true,
    pages: [
      { id: 'p1', title: 'Ενέργεια', background: 'white', elements: [] },
      { id: 'p2', title: 'Ορμή', background: 'white', elements: [] },
      { id: 'p3', title: 'Κρούσεις', background: 'white', elements: [] },
    ],
    currentPageId: 'p1', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [
      { clientId: 's1', name: 'Μαρία Ιωάννου', joinedAt: now, online: true },
      { clientId: 's2', name: 'Νίκος Παππάς', joinedAt: now, online: true },
      { clientId: 's3', name: 'Ελένη Δήμου', joinedAt: now, online: true },
    ],
    activePoll: null, questions: [],
    pinnedWidgets: [], confusionPins: [], chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: true, language: 'el', sessionMode: 'live', courseId: null, locked: false, waitingStudents: [],
    transcript: [], coDrawEnabled: false, examLockActive: false, sessionStartedAt: now, sources: [],
    miniBoardPrompt: null, miniBoards: {}, audioParticipants: [], classTimer: null,
  } as unknown as RoomState;
}

/** Did the plan match the case? */
export function judgeIntent(c: GreekIntentCase, steps: Array<{ kind: string } & Record<string, unknown>>): boolean {
  const kinds = steps.filter((s) => s.kind !== 'none').map((s) => s.kind);
  if (kinds.length !== c.kinds.length || kinds.some((k, i) => k !== c.kinds[i])) return false;
  for (const [k, v] of Object.entries(c.args || {})) if (steps[0][k] !== v) return false;
  return true;
}
