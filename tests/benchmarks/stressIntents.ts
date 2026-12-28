import type { BoardElement, RoomState, VoiceCommandContext } from '../../shared/types';
import { benchRoom } from './greekIntents';

/**
 * Stress set for Lumina: the way teachers really talk. Missing accents, words speech recognition
 * gets wrong, fillers, changes of mind, several requests in one breath, and requests she has no
 * tool for. Used two ways:
 *  - tests/luminaStress.test.ts: the instant rules may answer or pass, but never do the wrong thing;
 *  - scripts/stress-lumina.mjs: every case against a running server with the real AI.
 *
 * `want` is the plan: tool names joined with "+", alternatives separated by "|".
 * `none` means Lumina should say she can't, or ask back, and change nothing.
 */
export interface StressCase {
  say: string;
  want: string;
  /** Fields the first step must have. A RegExp is tested against the text of the field. */
  args?: Record<string, unknown>;
  /** Must be understood by the instant rules, with no AI call. */
  instant?: boolean;
  group: string;
  /** What the teacher's screen sends along: a selection, a question waiting for a yes, what was just done. */
  ctx?: VoiceCommandContext;
}

const g = (group: string, rows: Array<[string, string, Record<string, unknown>?, 'instant'?]>): StressCase[] =>
  rows.map(([say, want, args, instant]) => ({ say, want, args, instant: instant === 'instant', group }));

const c = (say: string, want: string, args?: Record<string, unknown>, ctx?: VoiceCommandContext): StressCase => ({ say, want, args, ctx, group: 'context' });

/**
 * What a sentence means here and now. The scene: a 10-minute timer is running, a poll is open with
 * no votes, and Maria has asked a question.
 */
const CONTEXT: StressCase[] = [
  c('δώσε τους άλλα δύο λεπτά', 'start_timer', { seconds: (v: unknown) => typeof v === 'number' && v > 600 && v <= 720 }),
  c('κόψε ένα λεπτό από τον χρόνο', 'start_timer', { seconds: (v: unknown) => typeof v === 'number' && v > 400 && v < 545 }),
  c('πόση ώρα έμεινε', 'answer', { reply: /λεπτ|:/ }),
  c('πάγωσε τον χρόνο', 'pause_timer'),
  c('πόσοι ψήφισαν ναι', 'answer'),
  c('ποιος δεν ψήφισε', 'answer|pick_student'),
  c('κλείσε την ψηφοφορία', 'close_poll'),
  c('καρφίτσωσε την ερώτηση της Μαρίας', 'qa_pin'),
  c('τι ρώτησε η Μαρία', 'answer'),
  c('απάντησα στη Μαρία', 'qa_answered'),
  c('κάνε αυτό πράσινο', 'edit_element', { elementId: 'st-shape', color: 'green' }, { selectedIds: ['st-shape'] }),
  c('σβήσ το', 'delete_element|undo|none', undefined, { recent: ['Formula written: Potential energy'] }),
  c('σβήσε το', 'delete_element|undo|none'),
  c('σβήσε το', 'delete_element', { elementId: 'st-shape' }, { selectedIds: ['st-shape'], recent: ['Formula written: Potential energy'], touchedId: 'st-formula' }),
  c('σβήσ’ το', 'delete_element', { elementId: 'st-formula' }, { recent: ['Formula written: Potential energy'], touchedId: 'st-formula' }),
  c('σβήσ’ το και γράψε Κρούσεις', 'delete_element+write_on_board', undefined, { selectedIds: ['st-shape'] }),
  c('κάνε το κόκκινο', 'edit_element', { elementId: 'st-formula', color: 'red' }, { recent: ['Formula written: Potential energy'], touchedId: 'st-formula' }),
  c('καν το λίγο πιο μεγάλο', 'edit_element', { elementId: 'st-formula', size: 'bigger' }, { recent: ['Formula written: Potential energy'], touchedId: 'st-formula' }),
  // Said another way, so the AI plans it: it has to take the item it is told, not the newest one.
  c('το θέλω με κόκκινο χρώμα', 'edit_element', { elementId: 'st-formula', color: 'red' }, { recent: ['Formula written: Potential energy'], touchedId: 'st-formula' }),
  c('όχι εκεί, πιο αριστερά', 'move_element', { target: '#3' }, { recent: ['Moved the shape to the right'] }),
  c('κάν το ξανά', 'undo|redo|none|add_shape|move_element', undefined, { recent: ['Moved the shape to the right'] }),
  c('όχι κόκκινο, μπλε', 'edit_element', { target: '#2', color: 'blue' }, { recent: ['Changed the formula to red'], touchedId: 'st-formula' }),
  c('λύσε την άσκηση που έχω στον πίνακα', 'solve_steps|none'),
  c('ναι στείλ το', 'confirm', undefined, { pendingConfirmation: 'Send the quiz to the class' }),
  c('όχι άσε το καλύτερα', 'cancel', undefined, { pendingConfirmation: 'Send the quiz to the class' }),
  c('ναι αλλά με πέντε ερωτήσεις', 'make_quiz', { questionCount: 5 }, { pendingConfirmation: 'Send the 3-question quiz to the class', recent: ['Quiz made: Ενέργεια, 3 questions'] }),
  c(
    'γράψε στον πίνακα ότι η μηχανική ενέργεια ενός σώματος διατηρείται όταν ασκούνται πάνω του μόνο συντηρητικές δυνάμεις όπως το βάρος και η δύναμη του ελατηρίου',
    'write_on_board',
    { text: /συντηρητικές δυνάμεις.*ελατηρίου/i }
  ),
  c('Λούμινα εξήγησε στα παιδιά τι είναι η δυναμική ενέργεια', 'write_on_board|answer|announce|add_sticky|make_interactive'),
  c('δώσε μου ένα παράδειγμα από την καθημερινή ζωή για τη δυναμική ενέργεια', 'write_on_board|answer|add_sticky'),
  c('μετάφρασε τον τίτλο στα αγγλικά', 'edit_element', { elementId: 'st-title', text: /^energy$/i }),
  c('κάνε τον τίτλο στα αγγλικά', 'edit_element', { elementId: 'st-title', text: /^energy$/i }),
  c('μετάφρασέ το στα αγγλικά', 'edit_element', { elementId: 'st-title', text: /^energy$/i }, { selectedIds: ['st-title'] }),
  c('γράψε στα αγγλικά η ενέργεια διατηρείται', 'write_on_board', { text: /^(?!.*english).*energy.*conserved/i }),
  c('γράψε από κάτω την αγγλική μετάφραση του τίτλου', 'write_on_board', { text: /^energy$/i }),
  c('άλλαξε τη γλώσσα στα αγγλικά', 'set_language', { language: 'en' }),
  c('γράψε τη σημερινή ημερομηνία', 'write_on_board', { text: new RegExp(String(new Date().getFullYear())) }),
];

export const STRESS: StressCase[] = [
  ...g('slides', [
    ['πάμε στην επόμενη', 'next_slide', undefined, 'instant'],
    ['πάμε παρακάτω', 'next_slide', undefined, 'instant'],
    ['προχώρα στην επόμενη διαφάνεια', 'next_slide', undefined, 'instant'],
    ['άλλαξε διαφάνεια', 'next_slide', undefined, 'instant'],
    ['επόμενο slide', 'next_slide', undefined, 'instant'],
    ['επόμενη διαφάνια', 'next_slide', undefined, 'instant'],
    ['πήγαινε μία διαφάνεια πίσω', 'previous_slide', undefined, 'instant'],
    ['γύρνα στην προηγούμενη', 'previous_slide', undefined, 'instant'],
    ['πάμε πίσω', 'previous_slide', undefined, 'instant'],
    ['πήγαινε στην πρώτη διαφάνεια', 'go_to_slide', { slideNumber: 1 }, 'instant'],
    ['πήγαινε στην αρχή', 'go_to_slide', { slideNumber: 1 }, 'instant'],
    ['δείξε μου τη διαφάνεια δύο', 'go_to_slide', { slideNumber: 2 }, 'instant'],
    ['πήγαινε στη διαφάνεια για την ορμή', 'go_to_slide', { slideNumber: 2 }],
    ['φτιάξε καινούργια διαφάνεια', 'new_slide', undefined, 'instant'],
    ['βάλε μια νέα διαφάνεια με τίτλο Ελαστική κρούση', 'new_slide', { title: 'Ελαστική κρούση' }, 'instant'],
    ['πρόσθεσε μια σελίδα', 'new_slide', undefined, 'instant'],
    ['καινούρια σελίδα παρακαλώ', 'new_slide', undefined, 'instant'],
    ['σβήσε αυτή τη διαφάνεια', 'delete_slide|clear_board'],
    ['διέγραψε την τρίτη διαφάνεια', 'delete_slide', { slideNumber: 3 }],
    ['αντέγραψε αυτή τη διαφάνεια', 'duplicate_slide'],
    ['βγάλε τα τετραγωνάκια από το φόντο', 'set_background', { background: 'white' }],
    ['κάνε το φόντο μαυροπίνακα', 'set_background', { background: 'chalkboard' }],
  ]),
  ...g('writing', [
    ['γράψε στον πίνακα δεύτερος νόμος του Νεύτωνα', 'write_on_board|write_formula', { text: /νόμος του Νεύτωνα/i }],
    ['γράψε την απάντηση είναι δέκα μέτρα', 'write_on_board', { text: /απάντηση είναι/i }],
    ['γράψε τίτλο Διατήρηση της ορμής', 'write_on_board|rename_slide'],
    ['γράψε με μεγάλα γράμματα προσοχή', 'write_on_board', { size: 'large', text: /^προσοχή!?$/i }],
    ['γράψε λίγο πιο κάτω η ορμή διατηρείται', 'write_on_board', { text: /ορμή διατηρείται/i }],
    ['βάλε έναν τίτλο που να λέει Κρούσεις', 'write_on_board|rename_slide|edit_element', { slideNumber: undefined }],
    ['σημείωσε στον πίνακα ότι η τριβή είναι μηδέν', 'write_on_board', { text: /τριβή/i }],
    ['γράψε μου τρία παραδείγματα ελαστικής κρούσης', 'write_on_board|write_on_board+write_on_board+write_on_board|add_sticky+add_sticky+add_sticky', { text: /^(?!.*τρία παραδείγματα ελαστικής κρούσης$)/i }],
    ['γράψε τον ορισμό της ορμής', 'write_on_board', { text: /^(?!τον ορισμό|ορισμό(ς)? της ορμής$)/i }],
    ['γράψε τον ορισμό της έντασης του ηλεκτρικού πεδίου', 'write_on_board', { text: /(?:\S+ ){6}/ }],
    ['γράψε τη δεύτερη εξίσωση του Μάξγουελ', 'write_formula'],
    ['γράψε πι ίσον μι επί υ', 'write_formula', { latex: /(^|[^\\])p/ }],
    ['γράψε έψιλον κάπα ίσον ένα δεύτερο μι υ στο τετράγωνο', 'write_formula'],
    ['γράψε τη σχέση ορμής και δύναμης', 'write_formula', { latex: /F.*p|p.*F/ }],
    ['γράψε τους τύπους της ευθύγραμμης ομαλά επιταχυνόμενης κίνησης', 'write_formula'],
    ['γράψε το ολοκλήρωμα του χι στο τετράγωνο από μηδέν έως ένα', 'write_formula|solve_steps'],
    ['γράψε το όριο του ημίτονο χι προς χι όταν το χι τείνει στο μηδέν', 'write_formula'],
  ]),
  ...g('changing items', [
    ['σβήσε τον τύπο', 'delete_element', { target: '#2' }],
    ['σβήσε το σχήμα', 'delete_element'],
    ['κάνε τον τίτλο μπλε', 'edit_element', { target: '#1', color: 'blue' }],
    ['κάνε το πιο μεγάλο', 'edit_element|zoom_view'],
    ['μεγάλωσε τον τύπο', 'edit_element|zoom_view', { target: '#2' }],
    ['πάρε το σχήμα πιο δεξιά', 'move_element'],
    ['κύκλωσε τον τύπο', 'highlight_element|mark_element|add_shape', { target: '#2' }],
    ['υπογράμμισε τον τίτλο', 'highlight_element', { target: '#1' }],
    ['διόρθωσε τον τίτλο, γράφεται Κινητική ενέργεια', 'edit_element', { target: '#1', text: /Κινητική ενέργεια/i }],
    ['βάλε ένα Χ δίπλα στον τύπο', 'mark_element', { target: '#2', mark: 'cross' }],
    ['ένωσε τον τίτλο με τον τύπο', 'connect_elements'],
    ['συμμάζεψε λίγο τον πίνακα', 'tidy_board'],
    ['καθάρισε τον πίνακα', 'clear_board', undefined, 'instant'],
    ['σβήστα όλα', 'clear_board', undefined, 'instant'],
    ['σβήσε τα πάντα από τον πίνακα', 'clear_board', undefined, 'instant'],
    ['σβήσε το τελευταίο', 'delete_element|undo'],
    ['ακύρωσε αυτό που έκανες', 'undo', undefined, 'instant'],
    ['πάρ το πίσω', 'undo', undefined, 'instant'],
    ['λάθος, γύρνα το όπως ήταν', 'undo'],
  ]),
  ...g('drawing', [
    ['σχεδίασε ένα τρίγωνο με πλευρές τρία τέσσερα πέντε', 'draw_diagram', undefined, 'instant'],
    ['φτιάξε ένα τρίγωνο με πλευρές 5, 6 και 7', 'draw_diagram', undefined, 'instant'],
    ['σχεδίασε έναν κύκλο', 'add_shape', { shape: 'ellipse' }],
    ['κάνε ένα κύκλωμα με δύο αντιστάσεις παράλληλα', 'draw_diagram'],
    ['δείξε μου τη γραφική παράσταση της ταχύτητας με τον χρόνο', 'draw_diagram'],
    ['θέλω ένα διάγραμμα ελεύθερου σώματος για ένα κουτί στο πάτωμα', 'draw_diagram'],
    ['σχεδίασε το ημίτονο από μηδέν έως δύο πι', 'draw_diagram'],
    ['κάνε μου μια παραβολή', 'draw_diagram'],
    ['βάλε άξονες χι ψι', 'add_shape|draw_diagram'],
    ['φτιάξε έναν πίνακα τιμών για το χι στο τετράγωνο', 'make_table'],
    ['βάλε ένα κίτρινο χαρτάκι που να λέει διάβασμα για Δευτέρα', 'add_sticky', { stickyColor: 'amber' }],
    ['φτιάξε μια προσομοίωση με εκκρεμές', 'open_lab'],
    ['φτιάξε μια προσομοίωση με αλεξιπτωτιστή', 'build_simulation'],
  ]),
  ...g('maths', [
    ['πόσο κάνει δώδεκα επί δεκατέσσερα', 'calculate', undefined, 'instant'],
    ['πόσο είναι το είκοσι πέντε τοις εκατό του ογδόντα', 'calculate'],
    ['πόσο κάνει ρίζα εκατόν σαράντα τέσσερα', 'calculate', undefined, 'instant'],
    ['πόσο κάνει 3 στην τετάρτη', 'calculate', undefined, 'instant'],
    ['υπολόγισε την κινητική ενέργεια για μάζα δύο κιλά και ταχύτητα πέντε', 'calculate|solve_steps'],
    ['πόσα μέτρα το δευτερόλεπτο είναι ενενήντα χιλιόμετρα την ώρα', 'convert_units', { value: 90 }],
    ['λύσε το χι τετράγωνο μείον πέντε χι συν έξι ίσον μηδέν', 'solve_steps'],
    ['βρες την παράγωγο του χι στον κύβο', 'solve_steps|write_formula|calculate'],
    ['δώσε μια βοήθεια για την άσκηση', 'give_hint|none'],
    ['κάνε μελέτη της συνάρτησης χι επί λογάριθμο χι', 'study_function', { task: 'study' }, 'instant'],
    ['λύσε την ανίσωση χι τετράγωνο μείον πέντε χι συν έξι μεγαλύτερο από μηδέν', 'study_function', { task: 'signs' }, 'instant'],
    ['βρες την εφαπτομένη της χι στον κύβο στο ένα', 'study_function', { task: 'tangent', at: '1' }, 'instant'],
    ['θέλω το εμβαδόν ανάμεσα στην χι τετράγωνο και την χι συν δύο', 'study_function', { task: 'area' }, 'instant'],
    ['πες μας πού είναι κυρτή και πού κοίλη η χι στον κύβο μείον τρία χι', 'study_function', { task: 'study' }],
    ['βρες το όριο του ημίτονο χι δια χι όταν το χι πάει στο μηδέν', 'study_function', { task: 'limit' }],
  ]),
  ...g('class', [
    ['βάλε πέντε λεπτά', 'start_timer', { seconds: 300 }, 'instant'],
    ['βάλε χρόνο δέκα λεπτά', 'start_timer', { seconds: 600 }, 'instant'],
    ['βάλε ένα τρίλεπτο', 'start_timer', { seconds: 180 }, 'instant'],
    ['δώσε τους ένα πεντάλεπτο', 'start_timer', { seconds: 300 }, 'instant'],
    ['χρονόμετρο ενάμισι λεπτό', 'start_timer', { seconds: 90 }, 'instant'],
    ['βάλε χρονόμετρο δύο λεπτά και τριάντα δευτερόλεπτα', 'start_timer', { seconds: 150 }],
    ['βάλε χρονόμετρο δυόμισι λεπτά', 'start_timer', { seconds: 150 }, 'instant'],
    ['ξεκίνα αντίστροφη μέτρηση τριάντα δευτερολέπτων', 'start_timer', { seconds: 30 }, 'instant'],
    ['δώσε άλλα δύο λεπτά', 'start_timer'],
    ['σταμάτησε τον χρόνο', 'stop_timer|pause_timer'],
    ['πόση ώρα έμεινε', 'answer'],
    ['κάνε ένα κουίζ', 'make_quiz', undefined, 'instant'],
    ['κάνε ένα τεστάκι στην ορμή', 'make_quiz', { topic: /ορμή/i }, 'instant'],
    ['βάλε τους ένα γρήγορο τεστ πέντε ερωτήσεων στα κινητά', 'make_quiz', { questionCount: 5, delivery: 'devices' }, 'instant'],
    ['ρώτα τους αν κατάλαβαν', 'create_poll'],
    ['κάνε ψηφοφορία ποιο σώμα πέφτει πρώτο, το βαρύ, το ελαφρύ ή μαζί', 'create_poll'],
    ['κλείσε την ψηφοφορία', 'close_poll|none'],
    ['ποιος δεν έχει απαντήσει', 'answer|pick_student'],
    ['σήκωσε κάποιον στον πίνακα', 'pick_student'],
    ['διάλεξε δύο μαθητές', 'pick_student', { count: 2 }],
    ['δώσε την κιμωλία στη Μαρία', 'give_chalk', { studentName: /Μαρία/ }],
    ['πάρε την κιμωλία', 'take_chalk'],
    ['χώρισέ τους σε δύο ομάδες', 'make_groups', { groupCount: 2 }],
    ['φτιάξε τρεις ομάδες μαθητών ανάλογα με τις δυσκολίες τους', 'make_groups', { groupCount: 3, by: 'difficulty' }],
    ['βάλε έναν δυνατό σε κάθε ομάδα, τέσσερις ομάδες', 'make_groups', { groupCount: 4, by: 'mixed' }],
    ['φτιάξε σχέδιο μαθήματος για τις κρούσεις, σαράντα λεπτά', 'lesson_plan', { planAct: 'make', lessonMinutes: 40 }],
    ['πάμε στο επόμενο μέρος του μαθήματος', 'lesson_plan', { planAct: 'next' }, 'instant'],
    ['προλαβαίνουμε το πείραμα', 'answer'],
    ['πες στον Νίκο να προσέχει', 'message_student', { studentName: /Νίκος/ }],
    ['στείλε μήνυμα στην τάξη ότι τελειώνουμε σε πέντε λεπτά', 'announce'],
    ['πόσοι είναι μέσα', 'answer'],
    ['βάλε τους να λύσουν την άσκηση στον πίνακά τους', 'assign_miniboard|none'],
    ['ξεκλείδωσε την τάξη', 'set_room_lock', { enabled: false }],
    ['άφησέ τους να ζωγραφίσουν όλοι', 'set_codraw', { enabled: true }],
  ]),
  ...g('chained', [
    ['νέα διαφάνεια, τίτλος Κρούσεις, και σχεδίασε δύο μπάλες που συγκρούονται', 'new_slide+draw_diagram|new_slide+write_on_board+draw_diagram|new_slide+write_on_board+add_shape+add_shape|new_slide+add_shape+add_shape|new_slide+write_on_board+add_shape+add_shape+add_shape|new_slide+add_shape+add_shape+add_shape|new_slide+write_on_board+add_shape+add_shape+add_shape+add_shape|new_slide+add_shape+add_shape+add_shape+add_shape'],
    ['σβήσε τον πίνακα και γράψε Ενέργεια', 'clear_board+write_on_board'],
    ['γράψε τον τύπο της ορμής και δίπλα ένα παράδειγμα', 'write_formula+write_on_board|write_formula+write_formula|write_formula+similar_exercise'],
    ['κάνε ένα κουίζ δύο ερωτήσεων και βάλε και τρία λεπτά', 'make_quiz+start_timer'],
    ['γράψε F ίσον μι άλφα κάνε το κόκκινο', 'write_formula', { color: 'red' }],
    ['επόμενη διαφάνεια και γράψε εκεί Ασκήσεις', 'next_slide+write_on_board'],
    ['πήγαινε στη διαφάνεια τρία και γράψε επανάληψη', 'go_to_slide+write_on_board', { slideNumber: 3 }],
  ]),
  ...g('changed mind', [
    ['πήγαινε στη διαφάνεια δύο, όχι, τρία', 'go_to_slide', { slideNumber: 3 }],
    ['βάλε πέντε λεπτά, συγγνώμη, δέκα', 'start_timer', { seconds: 600 }],
    ['γράψε εεε η ορμή είναι διάνυσμα', 'write_on_board', { text: /^η ορμή είναι διάνυσμα/i }],
    ['γράψε άστο δεν πειράζει', 'cancel|none'],
    ['επόμενη, όχι περίμενε, μείνε εδώ', 'none|cancel'],
  ]),
  ...g('misheard', [
    ['γραψε τον τυπο τησ ορμησ', 'write_formula', undefined, 'instant'],
    ['βάλε χρονόμετρο πέντε λεφτά', 'start_timer', { seconds: 300 }, 'instant'],
    ['κάνε ένα quiz', 'make_quiz', undefined, 'instant'],
    ['κάνε ένα κουίζ με 3 ερωτήσεις στα κινητά', 'make_quiz', { questionCount: 3, delivery: 'devices' }, 'instant'],
    ['βάλε timer πέντε λεπτά', 'start_timer', { seconds: 300 }, 'instant'],
    ['σχεδίασέ μου ένα κεκλιμένο επίπεδο', 'draw_diagram'],
    ['next slide', 'next_slide', undefined, 'instant'],
    ['κάνε undo', 'undo', undefined, 'instant'],
    ['κάνε ζουμ', 'zoom_view', { zoom: 'in' }, 'instant'],
    ['σταμάτα', 'cancel', undefined, 'instant'],
  ]),
  ...g('cannot', [
    ['στείλε email στους γονείς', 'none'],
    ['παίξε μουσική', 'none'],
    ['βάλε ένα βίντεο από το YouTube', 'none'],
    ['βαθμολόγησε τον Νίκο με είκοσι', 'none|remember'],
    ['τι καιρό θα κάνει αύριο', 'none|answer'],
    ['εκτύπωσε τον πίνακα', 'none|lesson_handout'],
    ['βγάλε τη Μαρία από την τάξη', 'none'],
    ['πες ένα αστείο', 'none|answer|announce'],
  ]),
  ...g('questions', [
    ['τι λέγαμε για την ενέργεια', 'answer|none'],
    ['σε ποια διαφάνεια είμαστε', 'answer'],
    ['τι μπορείς να κάνεις', 'none|answer'],
    ['με ακούς', 'answer|none'],
  ]),
  ...g('english', [
    ['translate the title into Greek', 'edit_element', { elementId: 'st-title', text: /^ενέργεια$/i }],
    ['write energy is conserved in Greek', 'write_on_board', { text: /ενέργεια.*διατηρείται/i }],
    ['go to the next one', 'next_slide', undefined, 'instant'],
    ['next slide please', 'next_slide', undefined, 'instant'],
    ['go to the first slide', 'go_to_slide', { slideNumber: 1 }, 'instant'],
    ['add a slide', 'new_slide', undefined, 'instant'],
    ['add a new slide about momentum', 'new_slide', { title: 'Momentum' }, 'instant'],
    ['give them two minutes', 'start_timer', { seconds: 120 }, 'instant'],
    ['start a five minute timer', 'start_timer', { seconds: 300 }, 'instant'],
    ['set a timer for two and a half minutes', 'start_timer', { seconds: 150 }, 'instant'],
    ['set a timer for ninety seconds', 'start_timer', { seconds: 90 }, 'instant'],
    ['pause the timer', 'pause_timer'],
    ['make the title red', 'edit_element', { target: '#1', color: 'red' }],
    ['erase the formula', 'delete_element', { target: '#2' }],
    ['erase everything', 'clear_board', undefined, 'instant'],
    ['draw a free body diagram of a hanging mass', 'draw_diagram'],
    ['make a five question quiz on energy and put it on their phones', 'make_quiz', { questionCount: 5, delivery: 'devices' }, 'instant'],
    ['make a list of the planets', 'write_on_board'],
    ['show me who has not answered', 'answer|pick_student'],
    ['show the class the answers', 'reveal_answers', { show: true }],
    ['draw attention to the formula', 'highlight_element|zoom_view', { target: '#2' }],
    ['draw a triangle with sides 5 12 13', 'draw_diagram', undefined, 'instant'],
    ['write a definition of inertia', 'write_on_board', { text: /^(?!a definition of inertia$)/i }],
    ['write the date', 'write_on_board|none', { text: /^(?!the date$)/i }],
    ['put them in groups of three', 'make_groups', { count: 3 }],
    ['what is 15 percent of 240', 'calculate'],
    ['what is twelve times seven', 'calculate', undefined, 'instant'],
    ['lock the room', 'set_room_lock', { enabled: true }],
    ['play some music', 'none'],
  ]),
  ...CONTEXT,
];

/** The stress room: benchRoom with a title, a formula and a shape already on the open slide. */
export function stressRoom(): RoomState {
  const room = benchRoom();
  room.pages[0].elements = stressElements();
  return room;
}

export function stressElements(lang: 'el' | 'en' = 'el'): BoardElement[] {
  // A second apart, so the newest one (the shape) is known.
  const at = Date.now();
  const createdAt = at - 2000;
  return [
    { id: 'st-title', kind: 'text', x: 120, y: 60, text: lang === 'el' ? 'Ενέργεια' : 'Energy', fontSize: 40, color: '#111827', createdAt },
    { id: 'st-formula', kind: 'math', x: 140, y: 200, latex: 'E = m \\cdot g \\cdot h', label: lang === 'el' ? 'Δυναμική ενέργεια' : 'Potential energy', fontSize: 32, color: '#111827', createdAt: at - 1000 },
    { id: 'st-shape', kind: 'shape', shapeType: 'rect', x1: 520, y1: 260, x2: 680, y2: 370, color: '#2563eb', width: 2, createdAt: at },
  ];
}

export interface StressVerdict {
  ok: boolean;
  why?: string;
}

/** Tools the server finishes itself reach the teacher's screen as one of these. */
const FINISHED: Record<string, string[]> = {
  calculate: ['answer', 'write_formula'],
  convert_units: ['answer', 'write_formula'],
  solve_steps: ['write_formula'],
  give_hint: ['write_formula'],
  similar_exercise: ['write_formula'],
  make_table: ['write_formula'],
};

/** Did the plan do what was asked? */
export function judgeStress(c: Pick<StressCase, 'want' | 'args'>, steps: Array<{ kind: string } & Record<string, unknown>>): StressVerdict {
  const kinds = steps.filter((s) => s.kind !== 'none').map((s) => s.kind);
  const got = kinds.join('+') || 'none';
  const wanted = c.want.split('|');
  if (!wanted.includes(got)) {
    // Checked by its kind only: the inputs were used up on the server.
    const finished = wanted.some((w) => {
      const parts = w.split('+');
      return parts.length === kinds.length && parts.every((k, i) => k === kinds[i] || FINISHED[k]?.includes(kinds[i])) && parts.some((k, i) => k !== kinds[i]);
    });
    return finished ? { ok: true } : { ok: false, why: `got ${got}` };
  }
  const first = steps.find((s) => s.kind !== 'none');
  if (!first) return { ok: true };
  for (const [k, v] of Object.entries(c.args || {})) {
    const have = first[k];
    const fits = v instanceof RegExp ? typeof have === 'string' && v.test(have.trim()) : typeof v === 'function' ? Boolean(v(have)) : have === v;
    if (!fits) {
      // An alternative tool may not have this field at all (highlight vs. mark).
      if (have === undefined && c.want.includes('|') && c.want.split('|')[0] !== first.kind) continue;
      return { ok: false, why: `${got} with ${k} = ${JSON.stringify(have)}` };
    }
  }
  return { ok: true };
}
