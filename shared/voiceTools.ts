import type { VoiceAction, VoiceActionKind } from './types';

/**
 * Every tool Lumina may use when the teacher speaks. The AI prompt, the input checks on the
 * server and the tests are all built from this one list, so adding a tool here (plus its
 * executor in TeacherView) is all it takes to make an app feature voice-controllable.
 */

export type VoiceToolRisk =
  /** Runs at once and can be undone. */
  | 'safe'
  /** Reaches students' devices: waits for a yes when the teacher asked for that. */
  | 'students'
  /** Deletes or locks something: always waits for a yes. */
  | 'destructive';

export type VoiceToolGroup = 'slides' | 'board' | 'class' | 'content' | 'lumina';

type ParamType =
  | { type: 'string'; max: number }
  | { type: 'number'; min: number; max: number; integer?: boolean }
  | { type: 'boolean' }
  | { type: 'enum'; values: readonly string[] }
  | { type: 'strings'; max: number; maxItems: number; minItems?: number };

export interface VoiceToolParam {
  name: keyof VoiceAction;
  required?: boolean;
  /** Short hint for the AI. */
  hint?: string;
  spec: ParamType;
}

export interface VoiceTool {
  kind: VoiceActionKind;
  group: VoiceToolGroup;
  risk: VoiceToolRisk;
  /** What it does, for the AI. */
  does: string;
  /** A Greek example of how a teacher would ask. */
  example?: string;
  params?: VoiceToolParam[];
  /** Reply when a required input is missing. */
  missing?: string;
}

export const VOICE_COLORS = ['black', 'red', 'blue', 'green', 'orange', 'purple', 'brown', 'gray', 'white'] as const;
/** The ink each spoken colour becomes on the board. */
export const VOICE_COLOR_HEX: Record<(typeof VOICE_COLORS)[number], string> = {
  black: '#0f172a',
  red: '#dc2626',
  blue: '#2563eb',
  green: '#16a34a',
  orange: '#ea580c',
  purple: '#7c3aed',
  brown: '#92400e',
  gray: '#64748b',
  white: '#ffffff',
};
export const VOICE_POSITIONS = [
  'top-left',
  'top',
  'top-right',
  'left',
  'center',
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
] as const;
export const VOICE_SIZES = ['small', 'normal', 'large', 'bigger', 'smaller'] as const;
export const VOICE_SHAPES = ['rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow', 'double_arrow', 'axes'] as const;
export const VOICE_BACKGROUNDS = ['white', 'dots', 'grid', 'lined', 'chalkboard', 'cornell', 'split'] as const;
export const VOICE_TEMPLATES = [
  'physics-projectile',
  'math-waves',
  'biology-mitosis',
  'energy-dashboard',
  'chem-orbitals',
  'cs-sorting',
  'calc-integrals',
  'humanities-argument',
] as const;
export const VOICE_STICKY_COLORS = ['amber', 'sky', 'emerald', 'rose', 'violet'] as const;

const ENUM_ALIASES: Record<string, string[]> = {
  circle: ['ellipse'],
  oval: ['ellipse'],
  rectangle: ['rect'],
  square: ['rect'],
  box: ['rect'],
  middle: ['center'],
  centre: ['center'],
  grey: ['gray'],
  // sticky-note papers
  yellow: ['amber'],
  orange: ['amber'],
  blue: ['sky'],
  green: ['emerald'],
  red: ['rose'],
  pink: ['rose'],
  purple: ['violet'],
};

const color: VoiceToolParam = { name: 'color', spec: { type: 'enum', values: VOICE_COLORS } };
const position: VoiceToolParam = {
  name: 'position',
  hint: 'where on the slide',
  spec: { type: 'enum', values: VOICE_POSITIONS },
};
const target: VoiceToolParam = {
  name: 'target',
  required: true,
  hint: 'item ref from the board list, like "#3"',
  spec: { type: 'string', max: 8 },
};
const studentName: VoiceToolParam = { name: 'studentName', required: true, hint: 'closest name from the class list', spec: { type: 'string', max: 80 } };

export const VOICE_TOOLS: VoiceTool[] = [
  // ---------- Slides ----------
  { kind: 'next_slide', group: 'slides', risk: 'safe', does: 'go to the next slide', example: 'επόμενη διαφάνεια' },
  { kind: 'previous_slide', group: 'slides', risk: 'safe', does: 'go back one slide', example: 'πάμε πίσω' },
  {
    kind: 'go_to_slide',
    group: 'slides',
    risk: 'safe',
    does: 'open slide N (1-based; -1 = last)',
    example: 'πήγαινε στη διαφάνεια τρία',
    params: [{ name: 'slideNumber', required: true, spec: { type: 'number', min: -1, max: 500, integer: true } }],
    missing: 'Which slide number?',
  },
  {
    kind: 'new_slide',
    group: 'slides',
    risk: 'safe',
    does: 'add a new slide after this one and open it',
    example: 'νέα διαφάνεια με τίτλο Ορμή',
    params: [
      { name: 'title', spec: { type: 'string', max: 80 } },
      { name: 'background', spec: { type: 'enum', values: VOICE_BACKGROUNDS } },
    ],
  },
  {
    kind: 'rename_slide',
    group: 'slides',
    risk: 'safe',
    does: 'change the title of a slide (the open one unless slideNumber is given)',
    example: 'μετονόμασε τη διαφάνεια σε Ενέργεια',
    params: [
      { name: 'title', required: true, spec: { type: 'string', max: 80 } },
      { name: 'slideNumber', spec: { type: 'number', min: -1, max: 500, integer: true } },
    ],
    missing: 'What should the slide be called?',
  },
  {
    kind: 'delete_slide',
    group: 'slides',
    risk: 'destructive',
    does: 'delete a slide (the open one unless slideNumber is given)',
    example: 'διέγραψε αυτή τη διαφάνεια',
    params: [{ name: 'slideNumber', spec: { type: 'number', min: -1, max: 500, integer: true } }],
  },
  {
    kind: 'set_background',
    group: 'slides',
    risk: 'safe',
    does: 'change the background of the open slide (grid = τετραγωνάκια, lined = γραμμές, chalkboard = μαυροπίνακας)',
    example: 'βάλε τετραγωνάκια στο φόντο',
    params: [{ name: 'background', required: true, spec: { type: 'enum', values: VOICE_BACKGROUNDS } }],
    missing: 'Which background?',
  },
  {
    kind: 'load_template',
    group: 'slides',
    risk: 'safe',
    does: 'add ready-made interactive slides for a topic',
    example: 'φόρτωσε το πρότυπο για την οριζόντια βολή',
    params: [{ name: 'templateId', required: true, spec: { type: 'enum', values: VOICE_TEMPLATES } }],
    missing: 'Which template?',
  },

  // ---------- Writing and drawing ----------
  {
    kind: 'write_on_board',
    group: 'board',
    risk: 'safe',
    does: 'write words on the slide, cleaned of filler ("write that the mitochondria makes ATP" -> "The mitochondria makes ATP")',
    example: 'γράψε στον πίνακα ο νόμος του Νεύτωνα',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 400 } },
      color,
      { name: 'size', spec: { type: 'enum', values: ['small', 'normal', 'large'] } },
      position,
    ],
    missing: 'What should I write?',
  },
  {
    kind: 'write_formula',
    group: 'board',
    risk: 'safe',
    does:
      'write a formula, equation or law typeset. text = the formula asked for, in the teacher\'s words. latex = bare KaTeX only when sure (Greek school physics: υ speed, α acceleration, \\ημ \\συν \\εφ). label = 2-5 word name',
    example: 'γράψε τον τύπο της κινητικής ενέργειας',
    params: [
      { name: 'text', spec: { type: 'string', max: 200 } },
      { name: 'latex', spec: { type: 'string', max: 600 } },
      { name: 'label', spec: { type: 'string', max: 80 } },
      color,
      position,
    ],
  },
  {
    kind: 'draw_diagram',
    group: 'board',
    risk: 'safe',
    does:
      'draw a math/physics diagram, laid out neatly: a function graph on x–y axes (any function, its derivative, tangent lines, points, shaded area, x–t / υ–t graphs), forces, projectile, circuit, geometric figure, flowchart. Every request for a graph, plot or curve comes here, even a vague one ("a graph for derivatives"); never answer one with none. text = the teacher\'s request in their words, plus only what they point at on the board (e.g. the function written there); do not add details they did not ask for',
    example: 'σχεδίασε τη γραφική παράσταση της f(x)=x² και της παραγώγου της',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 300 } }],
    missing: 'What should I draw?',
  },
  {
    kind: 'add_shape',
    group: 'board',
    risk: 'safe',
    does: 'draw one plain shape (rect, ellipse = circle, triangle, diamond, line, arrow, double_arrow, axes) with an optional label inside',
    example: 'κάνε έναν κόκκινο κύκλο πάνω δεξιά',
    params: [
      { name: 'shape', required: true, spec: { type: 'enum', values: VOICE_SHAPES } },
      { name: 'label', spec: { type: 'string', max: 60 } },
      color,
      { name: 'size', spec: { type: 'enum', values: ['small', 'normal', 'large'] } },
      position,
    ],
    missing: 'Which shape?',
  },
  {
    kind: 'add_sticky',
    group: 'board',
    risk: 'safe',
    does: 'add a sticky note with text',
    example: 'πρόσθεσε ένα αυτοκόλλητο που λέει επανάληψη την Τρίτη',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 200 } },
      { name: 'stickyColor', spec: { type: 'enum', values: VOICE_STICKY_COLORS } },
      position,
    ],
    missing: 'What should the note say?',
  },
  {
    kind: 'edit_element',
    group: 'board',
    risk: 'safe',
    does: 'change an item already on the slide: its words (text), colour, or size (bigger/smaller/large/small)',
    example: 'κάνε τον τίτλο κόκκινο και μεγαλύτερο',
    params: [target, { name: 'text', spec: { type: 'string', max: 400 } }, color, { name: 'size', spec: { type: 'enum', values: VOICE_SIZES } }],
    missing: 'Which item should I change?',
  },
  {
    kind: 'move_element',
    group: 'board',
    risk: 'safe',
    does: 'move an item on the slide to another place',
    example: 'μετακίνησε το σχήμα δεξιά',
    params: [target, { ...position, required: true }],
    missing: 'Which item, and where to?',
  },
  {
    kind: 'delete_element',
    group: 'board',
    risk: 'safe',
    does: 'remove one item from the slide (can be undone)',
    example: 'σβήσε τη δεύτερη γραμμή',
    params: [target],
    missing: 'Which item should I remove?',
  },
  {
    kind: 'clear_board',
    group: 'board',
    risk: 'destructive',
    does: 'wipe everything off the open slide',
    example: 'σβήσε τον πίνακα',
  },
  {
    kind: 'resolve_confusion',
    group: 'board',
    risk: 'safe',
    does: 'clear the "I am confused here" marks students put on this slide, after explaining',
    example: 'καθάρισε τις σημάνσεις απορίας',
  },
  { kind: 'undo', group: 'board', risk: 'safe', does: 'take back the last thing Lumina did', example: 'αναίρεση' },

  // ---------- Running the class ----------
  {
    kind: 'make_quiz',
    group: 'class',
    risk: 'safe',
    does:
      'write a quick multiple-choice test from the lesson. delivery: "devices" = students\' phones/tablets, "screen" = projected; leave out if not said',
    example: 'κάνε ένα γρήγορο τεστ τριών ερωτήσεων στα κινητά τους',
    params: [
      { name: 'topic', spec: { type: 'string', max: 160 } },
      { name: 'questionCount', spec: { type: 'number', min: 1, max: 15, integer: true } },
      { name: 'delivery', spec: { type: 'enum', values: ['devices', 'screen'] } },
    ],
  },
  {
    kind: 'reveal_answers',
    group: 'class',
    risk: 'safe',
    does: 'show (true) or hide (false) the answers of the open quiz',
    example: 'δείξε τις σωστές απαντήσεις',
    params: [{ name: 'show', spec: { type: 'boolean' } }],
  },
  {
    kind: 'create_poll',
    group: 'class',
    risk: 'students',
    does: 'ask the class a live poll on their devices. options = 2-6 short answers (yes/no if none given)',
    example: 'κάνε ψηφοφορία: καταλάβατε; ναι, λίγο, όχι',
    params: [
      { name: 'question', required: true, spec: { type: 'string', max: 160 } },
      { name: 'options', spec: { type: 'strings', max: 60, maxItems: 6 } },
    ],
    missing: 'What should the poll ask?',
  },
  { kind: 'close_poll', group: 'class', risk: 'safe', does: 'close the open poll so no more votes come in', example: 'κλείσε την ψηφοφορία' },
  {
    kind: 'qa_pin',
    group: 'class',
    risk: 'safe',
    does: 'pin (show=true) or unpin a student question from the Q&A list so everyone sees it',
    example: 'καρφίτσωσε την ερώτηση για την τριβή',
    params: [{ name: 'target', required: true, hint: 'question ref like "q2"', spec: { type: 'string', max: 8 } }, { name: 'show', spec: { type: 'boolean' } }],
    missing: 'Which question?',
  },
  {
    kind: 'qa_answered',
    group: 'class',
    risk: 'safe',
    does: 'mark a student question as answered',
    example: 'η ερώτηση της Μαρίας απαντήθηκε',
    params: [{ name: 'target', required: true, hint: 'question ref like "q2"', spec: { type: 'string', max: 8 } }],
    missing: 'Which question?',
  },
  {
    kind: 'give_chalk',
    group: 'class',
    risk: 'students',
    does: 'let one student write on the main board',
    example: 'δώσε την κιμωλία στον Γιώργο',
    params: [studentName],
    missing: 'Which student?',
  },
  { kind: 'take_chalk', group: 'class', risk: 'safe', does: 'take the board back from the student who has it', example: 'πάρε πίσω την κιμωλία' },
  {
    kind: 'set_codraw',
    group: 'class',
    risk: 'safe',
    does: 'let all students draw on the board together (true) or stop it (false)',
    example: 'άφησε όλους να γράφουν στον πίνακα',
    params: [{ name: 'enabled', required: true, spec: { type: 'boolean' } }],
  },
  {
    kind: 'assign_miniboard',
    group: 'class',
    risk: 'students',
    does: 'give every student a small task to solve on their own mini-board',
    example: 'δώσε στους μαθητές να λύσουν την άσκηση στο δικό τους πίνακα',
    params: [{ name: 'text', required: true, hint: 'the task, in the teacher\'s words', spec: { type: 'string', max: 300 } }],
    missing: 'What should the students do?',
  },
  {
    kind: 'clear_miniboards',
    group: 'class',
    risk: 'destructive',
    does: 'end the mini-board task and wipe the students\' mini-boards',
    example: 'καθάρισε τους μικρούς πίνακες',
  },
  {
    kind: 'spotlight_student',
    group: 'class',
    risk: 'students',
    does: "show one student's mini-board work to the class",
    example: 'δείξε τη δουλειά της Ελένης',
    params: [studentName],
    missing: 'Whose work should I show?',
  },
  {
    kind: 'set_room_lock',
    group: 'class',
    risk: 'destructive',
    does: 'lock the classroom so new students wait to be let in (true), or unlock it (false)',
    example: 'κλείδωσε την τάξη',
    params: [{ name: 'enabled', required: true, spec: { type: 'boolean' } }],
  },
  {
    kind: 'set_exam_lock',
    group: 'class',
    risk: 'destructive',
    does: 'turn exam mode on (true: students lose the AI tutor and study tools) or off (false)',
    example: 'ενεργοποίησε τη λειτουργία διαγωνίσματος',
    params: [{ name: 'enabled', required: true, spec: { type: 'boolean' } }],
  },
  {
    kind: 'admit_student',
    group: 'class',
    risk: 'safe',
    does: 'let a waiting student in (enabled=true, the default) or turn them away (false); studentName "all" lets everyone in',
    example: 'άφησε τον Νίκο να μπει',
    params: [studentName, { name: 'enabled', hint: 'true = let in, false = turn away', spec: { type: 'boolean' } }],
    missing: 'Which student?',
  },
  {
    kind: 'start_timer',
    group: 'class',
    risk: 'safe',
    does: 'start a countdown timer',
    example: 'βάλε χρονόμετρο πέντε λεπτά',
    params: [{ name: 'seconds', required: true, spec: { type: 'number', min: 1, max: 10800, integer: true } }],
    missing: 'How long should the timer run?',
  },
  { kind: 'pause_timer', group: 'class', risk: 'safe', does: 'pause the running timer', example: 'πάγωσε το χρονόμετρο' },
  { kind: 'resume_timer', group: 'class', risk: 'safe', does: 'start the paused timer again', example: 'συνέχισε το χρονόμετρο' },
  { kind: 'stop_timer', group: 'class', risk: 'safe', does: 'stop and remove the timer', example: 'σταμάτα το χρονόμετρο' },

  // ---------- Lesson content ----------
  {
    kind: 'make_interactive',
    group: 'content',
    risk: 'safe',
    does: 'build an interactive simulation (interactive=animation) or a data dashboard (interactive=dashboard) from the board',
    example: 'φτιάξε μια προσομοίωση για την ελεύθερη πτώση',
    params: [
      { name: 'interactive', required: true, spec: { type: 'enum', values: ['animation', 'dashboard'] } },
      { name: 'text', hint: 'what it should show', spec: { type: 'string', max: 300 } },
    ],
  },
  { kind: 'group_stickies', group: 'content', risk: 'safe', does: 'group the sticky notes on this slide by theme', example: 'ομαδοποίησε τα αυτοκόλλητα' },
  { kind: 'lesson_handout', group: 'content', risk: 'safe', does: 'turn the board into a handout or summary sheet', example: 'φτιάξε φυλλάδιο' },
  { kind: 'open_sketch', group: 'content', risk: 'safe', does: 'open the free-hand sketch canvas', example: 'άνοιξε το σχέδιο' },
  {
    kind: 'share_with_class',
    group: 'content',
    risk: 'students',
    does: "send what is open on the teacher's screen (quiz, handout, simulation) to the students",
    example: 'στείλ\' το στην τάξη',
  },
  { kind: 'show_notes', group: 'content', risk: 'safe', does: 'open the live notes slide', example: 'δείξε τις σημειώσεις' },
  { kind: 'close', group: 'content', risk: 'safe', does: 'close whatever window is open (quiz, handout, grouping panel)', example: 'κλείσε το' },

  // ---------- Lumina ----------
  {
    kind: 'answer',
    group: 'lumina',
    risk: 'safe',
    does:
      'answer a question about the class or the lesson without changing anything ("how many students are here?", "who has not voted?", "what did we say about friction?"). reply = the answer in 1-2 short sentences, only from the class info and notes given',
    example: 'πόσοι μαθητές είναι συνδεδεμένοι;',
    params: [{ name: 'reply', required: true, spec: { type: 'string', max: 240 } }],
  },
  {
    kind: 'set_language',
    group: 'lumina',
    risk: 'safe',
    does: 'switch the lesson and listening language (el = Greek, en = English)',
    example: 'άλλαξε τη γλώσσα στα αγγλικά',
    params: [{ name: 'language', required: true, spec: { type: 'enum', values: ['el', 'en'] } }],
  },
  { kind: 'pause_listening', group: 'lumina', risk: 'safe', does: 'stop listening for now — ONLY when the teacher clearly asks', example: 'σταμάτα να ακούς' },
  { kind: 'end_live_lesson', group: 'lumina', risk: 'safe', does: 'end the live lesson — ONLY when the teacher clearly asks', example: 'τέλος μαθήματος' },
  { kind: 'confirm', group: 'lumina', risk: 'safe', does: 'answer yes to the question Lumina is waiting on', example: 'ναι, στείλ\' το' },
  { kind: 'cancel', group: 'lumina', risk: 'safe', does: 'answer no to the question Lumina is waiting on', example: 'άκυρο' },
  {
    kind: 'none',
    group: 'lumina',
    risk: 'safe',
    does: 'nothing fits, or it is not a command. reply = under 12 words, honest about what you can\'t do',
    params: [{ name: 'reply', spec: { type: 'string', max: 160 } }],
  },
];

export const VOICE_TOOL_BY_KIND = new Map<VoiceActionKind, VoiceTool>(VOICE_TOOLS.map((t) => [t.kind, t]));

/** Most steps one sentence may turn into. */
export const MAX_VOICE_STEPS = 5;

/** The tool list as the AI sees it. */
export function describeVoiceTools(): string {
  const groups: Record<VoiceToolGroup, string> = {
    slides: 'Slides',
    board: 'Writing and drawing on the open slide',
    class: 'Running the class',
    content: 'Lesson content',
    lumina: 'Lumina itself',
  };
  const lines: string[] = [];
  for (const group of Object.keys(groups) as VoiceToolGroup[]) {
    lines.push(`${groups[group]}:`);
    for (const tool of VOICE_TOOLS.filter((t) => t.group === group)) {
      const params = (tool.params || [])
        .map((p) => {
          const s = p.spec;
          const type =
            s.type === 'enum'
              ? s.values.join('|')
              : s.type === 'strings'
                ? 'string[]'
                : s.type === 'number'
                  ? 'number'
                  : s.type;
          return `${String(p.name)}${p.required ? '' : '?'}: ${type}${p.hint ? ` (${p.hint})` : ''}`;
        })
        .join(', ');
      lines.push(`- ${tool.kind}${params ? ` {${params}}` : ''}: ${tool.does}${tool.example ? ` — «${tool.example}»` : ''}`);
    }
  }
  return lines.join('\n');
}

/**
 * Checks one step against its tool's declared inputs. Unknown tools become `none`; out-of-range
 * numbers are clamped; unknown enum values and extra fields are dropped. A missing required input
 * turns the step into `none` with the tool's question.
 */
export function sanitizeVoiceStep(input: unknown): VoiceAction {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const kind = (typeof src.kind === 'string' ? src.kind : typeof src.tool === 'string' ? src.tool : '') as VoiceActionKind;
  const tool = VOICE_TOOL_BY_KIND.get(kind);
  if (!tool) return { kind: 'none', reply: 'I can’t do that from the board yet.' };
  const args = src.args && typeof src.args === 'object' ? { ...src, ...(src.args as Record<string, unknown>) } : src;
  const out: Record<string, unknown> = { kind };
  for (const p of tool.params || []) {
    const v = args[p.name as string];
    const s = p.spec;
    let value: unknown;
    if (s.type === 'string') {
      if (typeof v === 'string' && v.trim()) value = v.trim().slice(0, s.max);
      else if (typeof v === 'number') value = String(v);
    } else if (s.type === 'number') {
      const n = typeof v === 'string' ? Number(v) : v;
      if (typeof n === 'number' && Number.isFinite(n)) {
        const c = Math.max(s.min, Math.min(s.max, n));
        value = s.integer ? Math.round(c) : c;
      }
    } else if (s.type === 'boolean') {
      if (typeof v === 'boolean') value = v;
      else if (v === 'true' || v === 'false') value = v === 'true';
    } else if (s.type === 'enum') {
      const key = typeof v === 'string' ? v.trim().toLowerCase() : '';
      // The word itself first, then what it usually means for this list (yellow → an amber sticky).
      const k = [key, ...(ENUM_ALIASES[key] || [])].find((c) => s.values.includes(c));
      if (k) value = k;
    } else if (s.type === 'strings') {
      if (Array.isArray(v)) {
        const items = v
          .filter((x): x is string | number => typeof x === 'string' || typeof x === 'number')
          .map((x) => String(x).trim().slice(0, s.max))
          .filter(Boolean)
          .slice(0, s.maxItems);
        if (items.length) value = items;
      }
    }
    if (value !== undefined) out[p.name as string] = value;
    else if (p.required) return { kind: 'none', reply: tool.missing || 'I need a bit more detail for that.' };
  }
  if (kind === 'none' && !out.reply) out.reply = 'I can change slides, write, draw, run polls, timers, quizzes and more.';
  if (kind === 'reveal_answers') out.show = out.show !== false;
  if (kind === 'write_formula' && !out.text && !out.latex) return { kind: 'none', reply: 'Which formula?' };
  return out as unknown as VoiceAction;
}

/**
 * Reads the AI's plan. Accepts {"steps":[...]} (several actions), {"action":{...}} or a bare
 * action. Steps that turned into `none` are dropped when others are valid.
 */
export function sanitizeVoicePlan(input: unknown): { steps: VoiceAction[]; say?: string } {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const rawSteps = Array.isArray(src.steps) ? src.steps : src.action ? [src.action] : [src];
  const steps = rawSteps.slice(0, MAX_VOICE_STEPS).map(sanitizeVoiceStep);
  const useful = steps.filter((s) => s.kind !== 'none');
  const say = typeof src.say === 'string' && src.say.trim() ? src.say.trim().slice(0, 200) : undefined;
  if (!useful.length) return { steps: [steps[0] || { kind: 'none', reply: 'I didn’t catch a command.' }], say };
  return { steps: useful, say };
}
