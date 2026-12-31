import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoomState, VoiceActionKind } from '../shared/types';
import { describeVoiceTools, sanitizeVoicePlan, sanitizeVoiceStep, VOICE_TOOLS, MAX_VOICE_STEPS } from '../shared/voiceTools';
import { buildVoiceContext, closestName, colorName, placeName, resolveVoiceStep } from '../server/ai/voiceContext';
import { needsPlanner } from '../server/ai/voiceCommandEngine';
import { VOICE_COMMANDS_PROMPT } from '../server/prompts/liveLesson';

// Every action kind the app knows must be a tool, and the other way round.
const ALL_KINDS: Record<VoiceActionKind, true> = {
  write_program: true, open_lab: true, open_book: true, build_simulation: true, study_function: true, run_experiment: true,
  rename_slide: true, delete_slide: true, set_background: true, load_template: true, add_shape: true, add_sticky: true,
  edit_element: true, move_element: true, delete_element: true, resolve_confusion: true, create_poll: true, close_poll: true,
  qa_pin: true, qa_answered: true, give_chalk: true, take_chalk: true, set_codraw: true, assign_miniboard: true,
  clear_miniboards: true, set_room_lock: true, set_exam_lock: true, admit_student: true, pause_timer: true, resume_timer: true,
  make_interactive: true, open_sketch: true, answer: true, set_language: true, next_slide: true, previous_slide: true,
  go_to_slide: true, new_slide: true, write_on_board: true, write_formula: true, draw_diagram: true, plot: true, visualise: true, write_notes: true, make_quiz: true,
  group_stickies: true, lesson_handout: true, start_timer: true, stop_timer: true, spotlight_student: true,
  share_with_class: true, show_notes: true, reveal_answers: true, close: true, undo: true, clear_board: true,
  pause_listening: true, end_live_lesson: true, confirm: true, cancel: true, none: true,
  pick_student: true, make_groups: true, lesson_plan: true, make_table: true, solve_steps: true, highlight_element: true, connect_elements: true,
  tidy_board: true, duplicate_slide: true, set_pen: true, remember: true, add_note: true, announce: true,
  adjust_timer: true, raised_hands: true, show_commands: true,
  calculate: true, similar_exercise: true, give_hint: true, message_student: true, clear_signals: true, zoom_view: true, mark_element: true,
  convert_units: true, lesson_summary: true,
  set_parameter: true, animate_parameter: true, name_parts: true,
  organise: true, cover: true, uncover: true, copy_element: true, move_to_slide: true, chance: true, open_tool: true, redo: true, arrange: true, text_lines: true, sticky_notes: true, split_board: true, move_slide: true, scoreboard: true, instrument: true,
};

test('the tool list covers every action exactly once', () => {
  const kinds = VOICE_TOOLS.map((t) => t.kind);
  assert.equal(new Set(kinds).size, kinds.length, 'no duplicates');
  assert.deepEqual([...kinds].sort(), Object.keys(ALL_KINDS).sort());
  for (const tool of VOICE_TOOLS) assert.ok(VOICE_COMMANDS_PROMPT.includes(`- ${tool.kind}`), `${tool.kind} is in the prompt`);
  assert.ok(describeVoiceTools().includes('add_shape {shape: rect|ellipse'));
});

test('each step is checked against its tool', () => {
  assert.deepEqual(sanitizeVoiceStep({ kind: 'add_shape', shape: 'circle', color: 'Red', position: 'top-right', bogus: 1 }), {
    kind: 'add_shape',
    shape: 'ellipse',
    color: 'red',
    position: 'top-right',
  });
  assert.deepEqual(sanitizeVoiceStep({ kind: 'add_shape', shape: 'star' }), { kind: 'none', reply: 'Which shape?' });
  assert.deepEqual(sanitizeVoiceStep({ kind: 'start_timer', seconds: '999999' }), { kind: 'start_timer', seconds: 10800 });
  assert.deepEqual(sanitizeVoiceStep({ kind: 'create_poll', question: 'Καταλάβατε;', options: ['Ναι', 'Λίγο', 3, '', 'Όχι'] }), {
    kind: 'create_poll',
    question: 'Καταλάβατε;',
    options: ['Ναι', 'Λίγο', '3', 'Όχι'],
  });
  assert.equal(sanitizeVoiceStep({ kind: 'launch_rockets' }).kind, 'none');
  assert.equal(sanitizeVoiceStep({ kind: 'edit_element', color: 'red' }).kind, 'none', 'needs a target');
  assert.deepEqual(sanitizeVoiceStep({ tool: 'set_codraw', args: { enabled: 'true' } }), { kind: 'set_codraw', enabled: true });
  assert.deepEqual(sanitizeVoiceStep({ kind: 'reveal_answers' }), { kind: 'reveal_answers', show: true });
  assert.equal(sanitizeVoiceStep({ kind: 'write_on_board', text: 'x'.repeat(900) }).text?.length, 700);
});

test('a plan keeps every step it was given, marks parts it cannot do, and says when it was cut short', () => {
  const plan = sanitizeVoicePlan({
    steps: [
      { kind: 'write_on_board', text: 'Ενέργεια', color: 'red' },
      { kind: 'nonsense' },
      { kind: 'make_quiz', questionCount: 3, delivery: 'devices' },
      ...Array(MAX_VOICE_STEPS).fill({ kind: 'next_slide' }),
    ],
    say: 'Εντάξει',
  });
  // MAX_VOICE_STEPS kept (the unknown one stays, marked failed) + one "say the rest again" note.
  assert.equal(plan.steps.length, MAX_VOICE_STEPS + 1);
  assert.equal(plan.steps[0].color, 'red');
  assert.equal(plan.steps[1].kind, 'none');
  assert.equal(plan.steps[1].failed, true, 'a part that cannot be done is shown as not done, never dropped');
  assert.equal(plan.steps[2].failed, undefined);
  const last = plan.steps[plan.steps.length - 1];
  assert.equal(last.failed, true);
  assert.match(last.reply || '', new RegExp(`first ${MAX_VOICE_STEPS} steps`));
  assert.equal(plan.say, 'Εντάξει');
  assert.deepEqual(sanitizeVoicePlan({ action: { kind: 'undo' } }).steps, [{ kind: 'undo' }]);
  const nothing = sanitizeVoicePlan({ steps: [{ kind: 'nope' }] });
  assert.equal(nothing.steps.length, 1);
  assert.equal(nothing.steps[0].kind, 'none');
  assert.equal(nothing.steps[0].failed, undefined, 'a plain "I can’t do that" is an answer, not a failed step');
});

function room(): RoomState {
  const now = Date.now();
  return {
    code: 'ABC', title: 'Φυσική', subject: 'Φυσική', createdAt: now, teacherConnected: true,
    pages: [
      { id: 'p1', title: 'Εισαγωγή', background: 'white', elements: [] },
      {
        id: 'p2',
        title: 'Νόμοι Νεύτωνα',
        background: 'grid',
        elements: [
          { id: 'e-body', kind: 'text', x: 100, y: 300, text: 'Η δύναμη αλλάζει την κίνηση', color: '#0f172a', fontSize: 28, createdAt: now - 50 },
          { id: 'e-title', kind: 'text', x: 80, y: 40, text: 'Δεύτερος νόμος', color: '#dc2626', fontSize: 40, createdAt: now - 100 },
          { id: 'e-shape', kind: 'shape', shapeType: 'ellipse', x1: 1300, y1: 700, x2: 1450, y2: 820, color: '#2563eb', width: 3, createdAt: now },
          { id: 'e-ink', kind: 'stroke', tool: 'pen', points: [{ x: 5, y: 5 }, { x: 9, y: 9 }], color: '#000000', width: 3, opacity: 1, createdAt: now },
        ],
      },
    ],
    currentPageId: 'p2', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [
      { clientId: 's1', name: 'Γιώργος Παπαδόπουλος', pulse: 'following', online: true, joinedAt: now, lastActiveAt: now },
      { clientId: 's2', name: 'Ελένη', pulse: 'lost', online: true, joinedAt: now, lastActiveAt: now },
    ],
    activePoll: {
      id: 'poll1', question: 'Καταλάβατε;', closed: false, createdAt: now, votedClientIds: ['s1'],
      options: [{ id: 'o1', label: 'Ναι', votes: 1 }, { id: 'o2', label: 'Όχι', votes: 0 }],
    },
    questions: [
      { id: 'qq1', authorName: 'Ελένη', clientId: 's2', anonymous: false, text: 'Τι είναι η τριβή;', upvotes: 2, upvotedBy: [], answered: false, pinned: false, createdAt: now },
    ],
    pinnedWidgets: [], confusionPins: [], chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: false, transcript: [], intelligence: {} as RoomState['intelligence'],
    liveNotes: { enabled: true, doc: { title: 'Νόμοι', sections: [{ id: 'n1', heading: 'Τριβή', points: ['Η τριβή αντιστέκεται στην κίνηση'], formulas: ['T = μN'] }] }, pageIds: [], writing: false, updatedAt: now, providerUsed: null, lastError: null, lastLatencyMs: null, processedUntil: 0 },
    language: 'el', sessionMode: 'live', courseId: null, locked: false,
    waitingStudents: [{ clientId: 'w1', name: 'Νίκος', requestedAt: now }],
    coDrawEnabled: false, examLockActive: false, sessionStartedAt: now, sources: [], miniBoardPrompt: null, miniBoards: {}, audioParticipants: [],
    classTimer: null,
  } as RoomState;
}

test('Lumina sees the open slide in reading order with refs', () => {
  const r = room();
  const ctx = buildVoiceContext(r, { recent: ['Wrote it on the board'] });
  assert.match(ctx.text, /#1 text "Δεύτερος νόμος" red 40px at top-left/);
  assert.match(ctx.text, /#2 text "Η δύναμη αλλάζει την κίνηση" black 28px at left/);
  assert.match(ctx.text, /#3 shape ellipse blue at bottom-right \(newest\)/);
  assert.match(ctx.text, /Handwriting \(1 pen strokes\): 1 at top-left/);
  assert.match(ctx.text, /Open slide background: grid/);
  assert.match(ctx.text, /Not voted: Ελένη/);
  assert.match(ctx.text, /Students signalling trouble: Ελένη \(lost\)/);
  assert.match(ctx.text, /Waiting to be let in: Νίκος/);
  assert.match(ctx.text, /q1 "Τι είναι η τριβή;" by Ελένη/);
  assert.match(ctx.text, /Lesson notes so far: Τριβή: Η τριβή αντιστέκεται στην κίνηση \[T = μN\]/);
  assert.match(ctx.text, /Lumina just did .*"Wrote it on the board"/);
  assert.equal(ctx.elementRefs.get('#1'), 'e-title');
  assert.equal(ctx.questionRefs.get('q1'), 'qq1');
  assert.ok(ctx.text.length < 2500, `summary stays small (${ctx.text.length})`);
});

test('refs and names turn into real ids, or into a clear "none"', () => {
  const r = room();
  const ctx = buildVoiceContext(r);
  assert.equal(resolveVoiceStep({ kind: 'edit_element', target: '1', color: 'blue' }, r, ctx).elementId, 'e-title');
  assert.equal(resolveVoiceStep({ kind: 'delete_element', target: '#9' }, r, ctx).kind, 'none');
  assert.equal(resolveVoiceStep({ kind: 'qa_answered', target: 'q1' }, r, ctx).questionId, 'qq1');
  const chalk = resolveVoiceStep({ kind: 'give_chalk', studentName: 'Γιώργο' }, r, ctx);
  assert.equal(chalk.studentClientId, 's1');
  assert.equal(resolveVoiceStep({ kind: 'give_chalk', studentName: 'Κατερίνα' }, r, ctx).kind, 'none');
  assert.equal(resolveVoiceStep({ kind: 'admit_student', studentName: 'Νικο' }, r, ctx).studentClientId, 'w1');
  assert.equal(resolveVoiceStep({ kind: 'admit_student', studentName: 'όλους' }, r, ctx).studentName, 'all');
});

test('helpers: names, colours, places', () => {
  assert.equal(closestName('ελενη', [{ name: 'Ελένη' }, { name: 'Ελευθερία' }])?.name, 'Ελένη');
  assert.equal(closestName('xyz', [{ name: 'Ελένη' }]), null);
  assert.equal(colorName('#e11d48'), 'red');
  assert.equal(colorName('#1d4ed8'), 'blue');
  assert.equal(placeName({ x: 700, y: 400, w: 200, h: 100 }), 'center');
  assert.equal(placeName({ x: 1400, y: 20, w: 100, h: 40 }), 'top-right');
});

test('sentences with several commands skip the instant rules', () => {
  assert.equal(needsPlanner('γράψε ενέργεια και μετά κάνε κουίζ'), true);
  assert.equal(needsPlanner('γράψε τον νόμο, και φτιάξε ένα τεστ'), true);
  assert.equal(needsPlanner('write energy and then make a quiz'), true);
  assert.equal(needsPlanner('write energy and make a quiz'), true);
  assert.equal(needsPlanner('γράψε ότι η μάζα και η ενέργεια είναι ισοδύναμες'), false);
  assert.equal(needsPlanner('επόμενη διαφάνεια'), false);
});

test('enum aliases fit the list they are used in', () => {
  const sticky = sanitizeVoiceStep({ kind: 'add_sticky', text: 'x', stickyColor: 'yellow' });
  assert.equal(sticky.stickyColor, 'amber');
  const pen = sanitizeVoiceStep({ kind: 'write_on_board', text: 'x', color: 'blue' });
  assert.equal(pen.color, 'blue');
  const blueNote = sanitizeVoiceStep({ kind: 'add_sticky', text: 'x', stickyColor: 'blue' });
  assert.equal(blueNote.stickyColor, 'sky');
  assert.equal(sanitizeVoiceStep({ kind: 'add_shape', shape: 'circle' }).shape, 'ellipse');
});

test('a plain shape goes to the planner, a real diagram keeps its rule', async () => {
  const { ruleNeedsPlanner } = await import('../server/ai/voiceCommandEngine');
  assert.equal(ruleNeedsPlanner('draw a circle bottom right labelled Earth', 'draw_diagram'), true);
  assert.equal(ruleNeedsPlanner('σχεδίασε έναν κόκκινο κύκλο', 'draw_diagram'), true);
  assert.equal(ruleNeedsPlanner('draw a triangle', 'draw_diagram'), true);
  assert.equal(ruleNeedsPlanner('draw a circle with its radius and a tangent', 'draw_diagram'), false);
  assert.equal(ruleNeedsPlanner('draw the forces on a box on an incline', 'draw_diagram'), false);
  assert.equal(ruleNeedsPlanner('σχεδίασε κύκλο με εγγεγραμμένη γωνία', 'draw_diagram'), false);
  assert.equal(ruleNeedsPlanner('write energy is conserved', 'write_on_board'), false);
  assert.equal(ruleNeedsPlanner('write energy is conserved in red', 'write_on_board'), true);
});

test('spoken function names become f(x), the tangent εφ stays', async () => {
  const { spokenFunctionNames } = await import('../server/ai/voiceCommandEngine');
  assert.equal(spokenFunctionNames('σχεδίασε την εφ του χι ίσον χι στο τετράγωνο'), 'σχεδίασε την f(x) ίσον χι στο τετράγωνο');
  assert.equal(spokenFunctionNames('γράψε την εφ τόνος του χι'), 'γράψε την f′(x)');
  assert.equal(spokenFunctionNames('η γκι του τι'), 'η g(t)');
  assert.equal(spokenFunctionNames('σχεδίασε την εφ χι'), 'σχεδίασε την εφ χι');
  assert.equal(spokenFunctionNames('η εφαπτομένη του κύκλου'), 'η εφαπτομένη του κύκλου');
});
