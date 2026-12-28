import { drawingWords } from '../../shared/diagram/organise';
import { describePlan } from '../../shared/lesson/plan';
import type { BoardElement, QuizArtifact, QuizSubmission, RoomState } from '../../shared/types';
import type { VoiceLookup } from '../../shared/voiceLookups';
import { closestName, elementBox, short } from './voiceContext';
import { memoryBlockFor } from '../schoolMemory';
import { currentAIContext } from '../aiContext';
import { syllabusLookup } from './lessonPrompt';

/** The latest quiz shown in the room and what students handed in, gathered by the caller. */
export interface VoiceQuizData {
  artifact: QuizArtifact;
  submissions: QuizSubmission[];
}

export interface VoiceLookupInput {
  room: RoomState;
  quiz?: VoiceQuizData;
  /** Current poll: clientId → optionId (kept on the server only). */
  pollChoices?: Map<string, string>;
  /** Milliseconds each slide has been open (pageId → ms). */
  slideTimes?: Map<string, number>;
  /** Phase 24: the class learning picture, as text. See `learningFor`. */
  learning?: string;
  /** The teacher's own files: passages with file and page. */
  files?: (query: string) => string;
}

const MAX_RESULT = 1800;

const fold = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ');

/** One item in full: the words, the formula, what a diagram shows. */
function fullItem(el: BoardElement): string {
  switch (el.kind) {
    case 'text':
      return el.boxColor ? `sticky note: ${short(el.text, 300)}` : `text: ${short(el.text, 400)}`;
    case 'math':
      return `formula${el.label ? ` "${short(el.label, 60)}"` : ''}: $${short(el.latex, 300)}$`;
    case 'diagram': {
      const s = el.spec as unknown as Record<string, unknown>;
      const parts = [`diagram (${el.spec.type})${el.spec.title ? ` "${short(el.spec.title, 60)}"` : ''}`];
      const curves = Array.isArray(s.curves) ? (s.curves as Array<Record<string, unknown>>) : [];
      if (curves.length) parts.push(`curves: ${curves.map((c) => `${c.expr || 'points'}${c.label ? ` (${c.label})` : ''}`).join('; ')}`);
      const forces = Array.isArray(s.forces) ? (s.forces as Array<Record<string, unknown>>) : [];
      if (forces.length) parts.push(`forces: ${forces.map((f) => `${f.label} ${f.dir}`).join('; ')}`);
      if (el.request) parts.push(`asked for: "${short(el.request, 100)}"`);
      return parts.join(', ');
    }
    case 'shape':
      return `shape ${el.shapeType}`;
    case 'image':
      return el.sketch ? `sketch "${short(el.label || 'sketch', 60)}"` : `image "${short(el.label || 'picture', 60)}"`;
    case 'stroke':
      return 'handwriting';
  }
}

function readBoard(input: VoiceLookupInput, slide?: number): string {
  const { room } = input;
  const openIdx = room.pages.findIndex((p) => p.id === room.currentPageId);
  const idx = slide === undefined ? openIdx : slide === -1 ? room.pages.length - 1 : slide - 1;
  const page = room.pages[idx];
  if (!page) return `There is no slide ${slide}. The class has ${room.pages.length} slides.`;
  const items = page.elements
    .filter((el) => el.kind !== 'stroke')
    .map((el) => ({ el, box: elementBox(el) }))
    .sort((a, b) => (a.box && b.box ? (Math.abs(a.box.y - b.box.y) < 40 ? a.box.x - b.box.x : a.box.y - b.box.y) : 0));
  const strokes = page.elements.length - items.length;
  const head = `Slide ${idx + 1} "${page.title}"${idx === openIdx ? ' (open)' : ''}:`;
  if (!items.length) return `${head} ${strokes ? `only handwriting (${strokes} strokes)` : 'empty'}.`;
  return [head, ...items.map((x, i) => `${i + 1}. ${fullItem(x.el)}`), strokes ? `Plus ${strokes} handwritten strokes.` : ''].filter(Boolean).join('\n');
}

function findSlides(input: VoiceLookupInput, query = ''): string {
  const words = fold(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  if (!words.length) return 'Say what the slide is about.';
  const scored = input.room.pages
    .map((p, i) => {
      const text = fold([p.title, ...p.elements.map((el) => (el.kind === 'text' ? el.text : el.kind === 'math' ? `${el.label || ''} ${el.latex}` : el.kind === 'diagram' ? `${drawingWords(el.spec)} ${el.request || ''}` : ''))].join(' '));
      // Greek endings change («ορμή», «ορμής»): match on the start of each word.
      const score = words.reduce((n, w) => n + (text.includes(w.slice(0, Math.max(4, w.length - 2))) ? (fold(p.title).includes(w.slice(0, Math.max(4, w.length - 2))) ? 3 : 1) : 0), 0);
      return { p, i, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (!scored.length) return `No slide mentions "${query}".`;
  return scored.map((x) => `Slide ${x.i + 1} "${short(x.p.title, 50)}" (match ${x.score})`).join('\n');
}

function quizResults(input: VoiceLookupInput): string {
  const q = input.quiz;
  if (!q) return 'No quiz has been given in this lesson yet.';
  const { artifact, submissions } = q;
  const online = input.room.students.filter((s) => s.online);
  const done = new Set(submissions.map((s) => s.clientId));
  const lines = [`Quiz "${artifact.title}": ${submissions.length} answered${online.length ? ` of ${online.length} here` : ''}.`];
  if (submissions.length) {
    const avg = submissions.reduce((n, s) => n + (s.total ? s.score / s.total : 0), 0) / submissions.length;
    lines.push(`Average ${Math.round(avg * 100)}%.`);
  }
  artifact.questions.forEach((qq, i) => {
    const wrong = submissions.filter((s) => s.answers[i] !== undefined && s.answers[i] !== qq.correctIndex);
    const right = submissions.filter((s) => s.answers[i] === qq.correctIndex).length;
    const common = new Map<number, number>();
    wrong.forEach((s) => common.set(s.answers[i], (common.get(s.answers[i]) || 0) + 1));
    const top = [...common.entries()].sort((a, b) => b[1] - a[1])[0];
    lines.push(
      `Q${i + 1} "${short(qq.prompt, 80)}" (answer: ${short(qq.options[qq.correctIndex] || '', 40)}): ${right} right, ${wrong.length} wrong${
        wrong.length ? ` — ${wrong.slice(0, 15).map((s) => s.studentName).join(', ')}` : ''
      }${top ? `; most common wrong answer: ${short(qq.options[top[0]] || '', 40)}` : ''}`
    );
  });
  const missing = online.filter((s) => !done.has(s.clientId)).map((s) => s.name);
  if (missing.length) lines.push(`Not answered yet: ${missing.slice(0, 30).join(', ')}`);
  return lines.join('\n');
}

function studentWork(input: VoiceLookupInput): string {
  const { room } = input;
  if (!room.miniBoardPrompt) return 'No mini-board task is running.';
  const boards = Object.values(room.miniBoards);
  const lines = [`Mini-board task: "${short(room.miniBoardPrompt.prompt, 120)}". ${boards.filter((b) => b.submitted).length} of ${boards.length} submitted.`];
  for (const b of boards.slice(0, 40)) {
    lines.push(`- ${b.studentName}: ${b.submitted ? 'submitted' : 'working'}${b.noteText ? `, wrote "${short(b.noteText, 120)}"` : ''}${b.strokes?.length ? `, ${b.strokes.length} drawn strokes` : ''}`);
  }
  return lines.join('\n');
}

function classStatus(input: VoiceLookupInput): string {
  const { room } = input;
  const online = room.students.filter((s) => s.online);
  const left = room.students.filter((s) => !s.online);
  const lines = [`Here (${online.length}): ${online.map((s) => s.name).join(', ') || 'nobody'}.`];
  if (left.length) lines.push(`Joined earlier but not here now (${left.length}): ${left.map((s) => s.name).join(', ')}.`);
  if (room.waitingStudents.length) lines.push(`Waiting to be let in: ${room.waitingStudents.map((s) => s.name).join(', ')}.`);
  const pulse = (p: string) => online.filter((s) => s.pulse === p).map((s) => s.name);
  lines.push(`Following: ${pulse('following').length}. Lost: ${pulse('lost').join(', ') || 'none'}. Asked to slow down: ${online.filter((s) => s.pulse !== 'following' && s.pulse !== 'lost').map((s) => s.name).join(', ') || 'none'}.`);
  const pins = room.confusionPins.filter((p) => !p.resolved);
  if (pins.length) {
    const bySlide = new Map<string, number>();
    pins.forEach((p) => bySlide.set(p.pageId, (bySlide.get(p.pageId) || 0) + 1));
    lines.push(
      `Confusing spots marked: ${[...bySlide.entries()].map(([pid, n]) => `${n} on slide ${room.pages.findIndex((p) => p.id === pid) + 1}`).join(', ')}${
        pins.some((p) => p.note || p.topic) ? `. Notes: ${pins.filter((p) => p.note || p.topic).slice(0, 8).map((p) => `"${short(p.note || p.topic || '', 60)}"`).join(', ')}` : ''
      }.`
    );
  }
  const askers = new Map<string, number>();
  room.questions.filter((q) => !q.anonymous).forEach((q) => askers.set(q.authorName, (askers.get(q.authorName) || 0) + 1));
  if (askers.size) lines.push(`Asked questions: ${[...askers.entries()].map(([n, c]) => `${n} (${c})`).join(', ')}.`);
  if (room.activePoll) {
    const voted = new Set(room.activePoll.votedClientIds);
    const not = online.filter((s) => !voted.has(s.clientId)).map((s) => s.name);
    lines.push(`Poll: ${voted.size} voted${not.length ? `; not yet: ${not.join(', ')}` : ''}.`);
  }
  const quiet = online.filter((s) => !askers.has(s.name) && Date.now() - s.lastActiveAt > 10 * 60_000).map((s) => s.name);
  if (quiet.length) lines.push(`Quiet for 10+ minutes: ${quiet.slice(0, 20).join(', ')}.`);
  return lines.join('\n');
}

function student(input: VoiceLookupInput, name = ''): string {
  const { room } = input;
  const s = closestName(name, room.students);
  if (!s) return `No student called "${name}" joined this lesson.`;
  const lines = [`${s.name}: ${s.online ? 'here' : 'not here now'}, joined ${Math.round((Date.now() - s.joinedAt) / 60000)} min ago, pulse ${s.pulse}.`];
  const qs = room.questions.filter((q) => !q.anonymous && q.authorName === s.name);
  if (qs.length) lines.push(`Asked: ${qs.map((q) => `"${short(q.text, 80)}"`).join('; ')}.`);
  const sub = input.quiz?.submissions.find((x) => x.clientId === s.clientId);
  if (input.quiz) {
    if (sub) {
      const wrong = input.quiz.artifact.questions.map((q, i) => (sub.answers[i] !== q.correctIndex ? i + 1 : 0)).filter(Boolean);
      lines.push(`Quiz "${input.quiz.artifact.title}": ${sub.score}/${sub.total}${wrong.length ? `, wrong on Q${wrong.join(', Q')}` : ''}.`);
    } else lines.push(`Has not answered the quiz "${input.quiz.artifact.title}".`);
  }
  const mb = room.miniBoards[s.clientId];
  if (mb) lines.push(`Mini-board: ${mb.submitted ? 'submitted' : 'not submitted'}${mb.noteText ? `, wrote "${short(mb.noteText, 120)}"` : ''}.`);
  if (room.chalkHolderClientId === s.clientId) lines.push('Has the chalk.');
  const pins = room.confusionPins.filter((p) => p.clientId === s.clientId && !p.resolved).length;
  if (pins) lines.push(`Marked ${pins} confusing spot${pins === 1 ? '' : 's'}.`);
  return lines.join('\n');
}

function transcript(input: VoiceLookupInput, minutes = 5): string {
  const since = Date.now() - minutes * 60_000;
  const segs = input.room.transcript.filter((s) => s.timestamp >= since && s.speaker === 'teacher');
  if (!segs.length) return `Nothing was transcribed in the last ${minutes} minutes.`;
  // Newest last, trimmed from the oldest end to fit.
  const lines: string[] = [];
  let budget = MAX_RESULT - 80;
  for (const s of [...segs].reverse()) {
    const line = `[${Math.round((Date.now() - s.timestamp) / 60000)} min ago] ${s.text}`;
    if (budget - line.length < 0) break;
    budget -= line.length;
    lines.unshift(line);
  }
  return `What the teacher said in the last ${minutes} minutes (oldest first):\n${lines.join('\n')}`;
}

function lessonNotes(input: VoiceLookupInput): string {
  const sections = input.room.liveNotes?.doc.sections || [];
  if (!sections.length) return 'No lesson notes yet.';
  return sections.map((s) => `${s.heading}: ${s.points.join('; ')}${s.formulas.length ? ` [${s.formulas.join('; ')}]` : ''}`).join('\n');
}

function classMemory(query = ''): string {
  const ctx = currentAIContext();
  const block = memoryBlockFor(ctx, query || ctx?.memoryHint || 'lesson');
  return block || 'Lumina has no memory of earlier lessons for this class yet.';
}

function lessonInsights(input: VoiceLookupInput): string {
  const intel = input.room.intelligence;
  const lines: string[] = [];
  const confusion = [...intel.topicConfusion].sort((a, b) => b.confusionCount - a.confusionCount).slice(0, 5);
  if (confusion.length) lines.push(`Topics students found confusing: ${confusion.map((c) => `${c.topic} (${c.confusionCount}${c.topMisconception ? `; mistake: ${short(c.topMisconception, 70)}` : ''})`).join('; ')}`);
  const spots = intel.blindSpots.filter((b) => !b.dismissed).slice(0, 4);
  if (spots.length) lines.push(`Blind spots: ${spots.map((b) => `${short(b.title, 60)} — ${short(b.detail, 90)}`).join('; ')}`);
  const exam = intel.examSignals.slice(-4);
  if (exam.length) lines.push(`Likely exam points: ${exam.map((e) => short(e.concept, 60)).join('; ')}`);
  const open = intel.spottedQuestions.filter((q) => q.status === 'open').slice(0, 5);
  if (open.length) lines.push(`Open student questions: ${open.map((q) => `"${short(q.question, 80)}"`).join('; ')}`);
  return lines.length ? lines.join('\n') : 'No insights yet: the class has not flagged anything and the lesson is short.';
}

/** Runs the look-ups and returns them as one block for the AI, each under its own heading. */
function pollResults(input: VoiceLookupInput): string {
  const poll = input.room.activePoll;
  if (!poll) return 'No poll has been asked in this lesson.';
  const online = input.room.students.filter((s) => s.online);
  const nameOf = (id: string) => input.room.students.find((s) => s.clientId === id)?.name;
  const total = poll.options.reduce((n, o) => n + o.votes, 0);
  const lines = [`Poll "${short(poll.question, 120)}" (${poll.closed ? 'closed' : 'open'}): ${total} vote${total === 1 ? '' : 's'}.`];
  for (const o of poll.options) {
    const who = [...(input.pollChoices || new Map()).entries()].filter(([, opt]) => opt === o.id).map(([id]) => nameOf(id)).filter(Boolean);
    lines.push(`- "${short(o.label, 60)}": ${o.votes}${total ? ` (${Math.round((o.votes / total) * 100)}%)` : ''}${who.length ? ` — ${who.join(', ')}` : ''}`);
  }
  const voted = new Set(poll.votedClientIds);
  const not = online.filter((s) => !voted.has(s.clientId)).map((s) => s.name);
  if (!poll.closed) lines.push(not.length ? `Not voted yet: ${not.join(', ')}.` : 'Everyone here has voted.');
  return lines.join('\n');
}

function questionsList(input: VoiceLookupInput): string {
  const qs = input.room.questions;
  if (!qs.length) return 'No student has asked a question in this lesson.';
  const sorted = [...qs].sort((a, b) => Number(a.answered) - Number(b.answered) || b.upvotes - a.upvotes || a.createdAt - b.createdAt);
  const open = qs.filter((q) => !q.answered).length;
  const lines = [`${qs.length} question${qs.length === 1 ? '' : 's'}, ${open} not answered yet.`];
  for (const q of sorted.slice(0, 15)) {
    lines.push(`- ${q.answered ? '[answered] ' : ''}${q.pinned ? '[pinned] ' : ''}"${short(q.text, 140)}" — ${q.anonymous ? 'anonymous' : q.authorName}, ${q.upvotes} up-vote${q.upvotes === 1 ? '' : 's'}, ${Math.round((Date.now() - q.createdAt) / 60000)} min ago`);
  }
  return lines.join('\n');
}

function lessonClock(input: VoiceLookupInput): string {
  const { room } = input;
  const mins = (ms: number) => Math.max(0, Math.round(ms / 60000));
  const lines = [`The lesson has run ${mins(Date.now() - room.sessionStartedAt)} min. Open slide: ${room.pages.findIndex((p) => p.id === room.currentPageId) + 1} of ${room.pages.length}.`];
  const timer = room.classTimer;
  if (timer) {
    const left = timer.running && timer.endsAt ? Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000)) : timer.remainingSeconds;
    lines.push(`Timer "${timer.label}": ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left of ${Math.round(timer.durationSeconds / 60)} min, ${timer.running ? 'running' : 'paused'}.`);
  } else lines.push('No timer running.');
  const times = input.slideTimes;
  if (times?.size) {
    const spent = room.pages
      .map((p, i) => ({ n: i + 1, title: p.title, ms: times.get(p.id) || 0 }))
      .filter((x) => x.ms >= 30_000);
    if (spent.length) lines.push(`Time per slide: ${spent.map((x) => `${x.n} "${short(x.title || '', 30)}" ${mins(x.ms)} min`).join('; ')}.`);
  }
  return lines.join('\n');
}

const CONSTANTS: Array<{ keys: string; line: string }> = [
  { keys: 'g gravity βαρυτητα επιταχυνση', line: 'g (acceleration of gravity, Λύκειο value) = 9.81 m/s² (often 10 m/s² in exercises)' },
  { keys: 'c light φως ταχυτητα', line: 'c (speed of light) = 3.00 × 10^8 m/s' },
  { keys: 'G gravitation παγκοσμια ελξη', line: 'G (gravitational constant) = 6.67 × 10^-11 N·m²/kg²' },
  { keys: 'k coulomb ηλεκτρικη', line: 'k (Coulomb constant) = 9 × 10^9 N·m²/C²' },
  { keys: 'e charge φορτιο ηλεκτρονιου στοιχειωδες', line: 'e (elementary charge) = 1.6 × 10^-19 C' },
  { keys: 'me electron mass μαζα ηλεκτρονιου', line: 'm_e (electron mass) = 9.1 × 10^-31 kg' },
  { keys: 'mp proton mass μαζα πρωτονιου', line: 'm_p (proton mass) = 1.67 × 10^-27 kg' },
  { keys: 'na avogadro', line: 'N_A (Avogadro) = 6.02 × 10^23 mol^-1' },
  { keys: 'r gas αεριων', line: 'R (gas constant) = 8.314 J/(mol·K)' },
  { keys: 'h planck', line: 'h (Planck) = 6.63 × 10^-34 J·s' },
  { keys: 'kb boltzmann', line: 'k_B (Boltzmann) = 1.38 × 10^-23 J/K' },
  { keys: 'ε0 epsilon permittivity διηλεκτρικη', line: 'ε₀ (vacuum permittivity) = 8.85 × 10^-12 C²/(N·m²)' },
  { keys: 'μ0 mu permeability μαγνητικη', line: 'μ₀ (vacuum permeability) = 4π × 10^-7 T·m/A' },
  { keys: 'vm molar volume γραμμομοριακος ογκος stp', line: 'V_m (molar volume at STP) = 22.4 L/mol' },
  { keys: 'atm pressure πιεση ατμοσφαιρικη', line: '1 atm = 1.013 × 10^5 Pa' },
];

function constantsList(query = ''): string {
  const q = fold(query);
  const hits = q ? CONSTANTS.filter((c) => q.split(/\s+/).some((w) => w.length > 0 && fold(c.keys).split(' ').some((k) => k === w || (w.length > 2 && k.startsWith(w))))) : [];
  return (hits.length ? hits : CONSTANTS).map((c) => c.line).join('\n');
}

/** The class learning picture is read from the database, so only when somebody asks for it. */
export async function learningFor(looks: VoiceLookup[], learning?: () => Promise<string>): Promise<string | undefined> {
  if (!learning || !looks.some((l) => l.kind === 'class_mastery')) return undefined;
  return learning().catch((err: unknown) => {
    console.warn('[voice] learning report failed:', err instanceof Error ? err.message : err);
    return 'This look-up failed; say you could not check it.';
  });
}

export function runVoiceLookups(looks: VoiceLookup[], input: VoiceLookupInput): string {
  return looks
    .map((l) => {
      let body = '';
      try {
      switch (l.kind) {
        case 'read_board': body = readBoard(input, l.slide); break;
        case 'find_slides': body = findSlides(input, l.query); break;
        case 'quiz_results': body = quizResults(input); break;
        case 'student_work': body = studentWork(input); break;
        case 'class_status': body = classStatus(input); break;
        case 'student': body = student(input, l.query); break;
        case 'transcript': body = transcript(input, l.minutes); break;
        case 'lesson_notes': body = lessonNotes(input); break;
        case 'class_memory': body = classMemory(l.query); break;
        case 'lesson_insights': body = lessonInsights(input); break;
        case 'poll_results': body = pollResults(input); break;
        case 'questions': body = questionsList(input); break;
        case 'lesson_clock': body = lessonClock(input); break;
        case 'constants': body = constantsList(l.query); break;
        case 'syllabus': body = syllabusLookup(l.query, input.room.lesson); break;
        case 'my_files': body = !input.files ? 'Files are not available here.' : l.query ? input.files(l.query) || 'Nothing about this in the teacher\'s files.' : 'Say what to look for in the files (query).'; break;
        case 'lesson_plan': body = describePlan(input.room.lessonPlan, Date.now()); break;
        case 'class_mastery': body = input.learning ?? 'Mastery is not available here.'; break;
      }
      } catch (err) {
        console.warn('[voice] look-up failed', l.kind, err);
        body = 'This look-up failed; say you could not check it.';
      }
      const label = `${l.kind}${l.query ? ` "${l.query}"` : ''}${l.slide ? ` slide ${l.slide}` : ''}${l.minutes ? ` ${l.minutes} min` : ''}`;
      return `[${label}]\n${body.length > MAX_RESULT ? `${body.slice(0, MAX_RESULT)}…` : body}`;
    })
    .join('\n\n');
}
