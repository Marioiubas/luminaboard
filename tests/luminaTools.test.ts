import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuizArtifact, RoomState } from '../shared/types';
import { describeVoiceLookups, readVoiceLookups, VOICE_LOOKUPS, MAX_VOICE_LOOKUPS } from '../shared/voiceLookups';
import { sanitizeVoicePlan, sanitizeVoiceStep } from '../shared/voiceTools';
import { runVoiceLookups, type VoiceQuizData } from '../server/ai/voiceLookups';
import { makeGroups, makeTable, pickStudents } from '../server/ai/voiceToolEngines';
import { buildVoiceContext, resolveVoiceStep } from '../server/ai/voiceContext';
import { interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { OVERHEARD_RULES, VOICE_COMMANDS_PROMPT } from '../server/prompts/liveLesson';

function room(): RoomState {
  const now = Date.now();
  return {
    code: 'ABC', title: 'Μαθηματικά', subject: 'Μαθηματικά', createdAt: now, teacherConnected: true,
    pages: [
      { id: 'p1', title: 'Εισαγωγή', background: 'white', elements: [{ id: 'i1', kind: 'text', x: 80, y: 40, text: 'Καλώς ήρθατε', color: '#0f172a', fontSize: 40, createdAt: now }] },
      {
        id: 'p2', title: 'Παράγωγοι', background: 'grid',
        elements: [
          { id: 'e-title', kind: 'text', x: 80, y: 40, text: 'Παράγωγοι', color: '#0f172a', fontSize: 40, createdAt: now - 100 },
          { id: 'e-math', kind: 'math', x: 80, y: 160, latex: "f'(x) = 2x", label: 'Παράγωγος', color: '#0f172a', fontSize: 36, createdAt: now - 50 },
          { id: 'e-eq', kind: 'text', x: 80, y: 260, text: 'Λύστε: x^2 - 5x + 6 = 0', color: '#0f172a', fontSize: 28, createdAt: now },
        ],
      },
      { id: 'p3', title: 'Ορμή', background: 'white', elements: [{ id: 'm1', kind: 'math', x: 80, y: 100, latex: 'p = m υ', color: '#0f172a', fontSize: 36, createdAt: now }] },
    ],
    currentPageId: 'p2', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [
      { clientId: 's1', name: 'Γιώργος Παπαδόπουλος', pulse: 'following', online: true, joinedAt: now - 600000, lastActiveAt: now },
      { clientId: 's2', name: 'Ελένη', pulse: 'lost', online: true, joinedAt: now - 600000, lastActiveAt: now },
      { clientId: 's3', name: 'Μαρία Κωνσταντίνου', pulse: 'following', online: true, joinedAt: now - 600000, lastActiveAt: now },
      { clientId: 's4', name: 'Νίκος', pulse: 'following', online: true, joinedAt: now - 600000, lastActiveAt: now },
      { clientId: 's5', name: 'Δημήτρης', pulse: 'following', online: false, joinedAt: now - 900000, lastActiveAt: now - 700000 },
    ],
    activePoll: null,
    questions: [{ id: 'qq1', authorName: 'Ελένη', clientId: 's2', anonymous: false, text: 'Τι είναι η κλίση;', upvotes: 2, upvotedBy: [], answered: false, pinned: false, createdAt: now }],
    pinnedWidgets: [], confusionPins: [{ id: 'c1', pageId: 'p2', x: 1, y: 1, clientId: 's2', note: 'η παράγωγος του x^2', createdAt: now, resolved: false }],
    chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: false,
    transcript: [
      { id: 't1', timestamp: now - 20 * 60000, speaker: 'teacher', text: 'Παλιά πρόταση', pageId: 'p1', tags: [] },
      { id: 't2', timestamp: now - 2 * 60000, speaker: 'teacher', text: 'Η παράγωγος είναι η κλίση της εφαπτομένης', pageId: 'p2', tags: [] },
    ],
    intelligence: {
      updatedAt: now, providerUsed: 'x', backgroundNotes: [], examSignals: [{ id: 'x1', quote: '', concept: 'κανόνας δύναμης', importance: 'high', timestamp: now }],
      spottedQuestions: [], blindSpots: [], studentClarifications: [],
      topicConfusion: [{ topic: 'εφαπτομένη', confusionCount: 3, resolvedCount: 0, topMisconception: 'συγχέουν κλίση με τιμή', clarificationNote: '' }],
    },
    liveNotes: { enabled: true, doc: { title: 'Παράγωγοι', sections: [{ id: 'n1', heading: 'Ορισμός', points: ['Η παράγωγος είναι η κλίση'], formulas: ["f'(x)=2x"] }] }, pageIds: [], writing: false, updatedAt: now, providerUsed: null, lastError: null, lastLatencyMs: null, processedUntil: 0 },
    language: 'el', sessionMode: 'live', courseId: null, locked: false, waitingStudents: [],
    coDrawEnabled: false, examLockActive: false, sessionStartedAt: now, sources: [],
    miniBoardPrompt: { id: 'mb', prompt: 'Βρείτε την παράγωγο του x^3', assignedAt: now },
    miniBoards: {
      s1: { clientId: 's1', studentName: 'Γιώργος Παπαδόπουλος', thumbnailDataUrl: '', strokes: [], noteText: '3x^2', submitted: true, updatedAt: now },
      s3: { clientId: 's3', studentName: 'Μαρία Κωνσταντίνου', thumbnailDataUrl: '', strokes: [], noteText: 'x^2', submitted: true, updatedAt: now },
    },
    audioParticipants: [], classTimer: null,
  } as RoomState;
}

const QUIZ: QuizArtifact = {
  id: 'qz', kind: 'quiz', title: 'Παράγωγοι', createdAt: Date.now(), providerUsed: 'x', liveOnStudents: true, sourceSummary: '', revealed: false,
  questions: [
    { id: 'a', prompt: 'Παράγωγος του x^2;', type: 'mcq', options: ['2x', 'x', 'x^2', '2'], correctIndex: 0, explanation: '' },
    { id: 'b', prompt: 'Παράγωγος σταθεράς;', type: 'mcq', options: ['1', '0', 'x', 'c'], correctIndex: 1, explanation: '' },
  ],
};
const quiz = (): VoiceQuizData => ({
  artifact: QUIZ,
  submissions: [
    { clientId: 's1', studentName: 'Γιώργος Παπαδόπουλος', answers: [0, 1], score: 2, total: 2, submittedAt: 1 },
    { clientId: 's2', studentName: 'Ελένη', answers: [1, 0], score: 0, total: 2, submittedAt: 2 },
    { clientId: 's3', studentName: 'Μαρία Κωνσταντίνου', answers: [0, 0], score: 1, total: 2, submittedAt: 3 },
  ],
});

test('look-ups are described to the AI and read back safely', () => {
  for (const l of VOICE_LOOKUPS) assert.ok(VOICE_COMMANDS_PROMPT.includes(`- ${l.kind}`), `${l.kind} is in the prompt`);
  assert.ok(describeVoiceLookups().includes('quiz_results'));
  assert.ok(OVERHEARD_RULES.includes('"look"'));
  const looks = readVoiceLookups({ look: ['quiz_results', { kind: 'student', name: 'Μαρία' }, { tool: 'read_board', slide: '3' }, 'hack_server', 'lesson_notes'] });
  assert.deepEqual(looks.map((l) => l.kind), ['quiz_results', 'student', 'read_board']);
  assert.equal(looks.length, MAX_VOICE_LOOKUPS);
  assert.equal(looks[1].query, 'Μαρία');
  assert.equal(looks[2].slide, 3);
  assert.deepEqual(readVoiceLookups({ steps: [] }), []);
  assert.deepEqual(readVoiceLookups(null), []);
});

test('each look-up returns the detail behind the summary', () => {
  const r = room();
  const out = (kind: Parameters<typeof runVoiceLookups>[0][0]) => runVoiceLookups([kind], { room: r, quiz: quiz() });
  assert.match(out({ kind: 'read_board' }), /formula "Παράγωγος": \$f'\(x\) = 2x\$/);
  assert.match(out({ kind: 'read_board', slide: 3 }), /Slide 3 "Ορμή"[\s\S]*p = m υ/);
  assert.match(out({ kind: 'read_board', slide: 9 }), /There is no slide 9/);
  assert.match(out({ kind: 'find_slides', query: 'ορμής' }), /^\[find_slides "ορμής"\]\nSlide 3 "Ορμή"/);
  const q = out({ kind: 'quiz_results' });
  assert.match(q, /3 answered of 4 here/);
  assert.match(q, /Q1 .*2 right, 1 wrong — Ελένη/);
  assert.match(q, /Q2 .*1 right, 2 wrong — Ελένη, Μαρία Κωνσταντίνου/);
  assert.match(q, /Not answered yet: Νίκος/);
  assert.match(out({ kind: 'student_work' }), /Μαρία Κωνσταντίνου: submitted, wrote "x\^2"/);
  // A mini-board saved with text only (no strokes) must not break the look-up (seen live).
  const textOnly = room();
  (textOnly.miniBoards.s3 as { strokes?: unknown }).strokes = undefined;
  assert.match(runVoiceLookups([{ kind: 'student_work' }], { room: textOnly }), /Μαρία Κωνσταντίνου: submitted, wrote "x\^2"/);
  const cls = out({ kind: 'class_status' });
  assert.match(cls, /Here \(4\)/);
  assert.match(cls, /not here now \(1\): Δημήτρης/);
  assert.match(cls, /Lost: Ελένη/);
  assert.match(cls, /1 on slide 2. Notes: "η παράγωγος του x\^2"/);
  const st = out({ kind: 'student', query: 'Μαρία' });
  assert.match(st, /Μαρία Κωνσταντίνου: here/);
  assert.match(st, /1\/2, wrong on Q2/);
  assert.match(st, /Mini-board: submitted, wrote "x\^2"/);
  assert.match(out({ kind: 'student', query: 'Κατερίνα' }), /No student called/);
  const tr = out({ kind: 'transcript', minutes: 5 });
  assert.match(tr, /κλίση της εφαπτομένης/);
  assert.doesNotMatch(tr, /Παλιά πρόταση/);
  assert.match(out({ kind: 'lesson_notes' }), /Ορισμός: Η παράγωγος είναι η κλίση/);
  assert.match(out({ kind: 'class_memory' }), /no memory/);
  assert.match(out({ kind: 'lesson_insights' }), /εφαπτομένη \(3; mistake: συγχέουν/);
  assert.match(runVoiceLookups([{ kind: 'quiz_results' }], { room: r }), /No quiz/);
});

test('new write tools are checked like the others', () => {
  assert.deepEqual(sanitizeVoiceStep({ kind: 'pick_student', who: 'lost', count: 40 }), { kind: 'pick_student', who: 'lost', count: 10 });
  assert.equal(sanitizeVoiceStep({ kind: 'connect_elements', target: '#1' }).kind, 'none');
  assert.deepEqual(sanitizeVoiceStep({ kind: 'set_pen', pen: 'eraser', color: 'red' }), { kind: 'set_pen', pen: 'eraser', color: 'red' });
  assert.equal(sanitizeVoiceStep({ kind: 'set_pen', pen: 'laser' }).pen, undefined);
  assert.equal(sanitizeVoiceStep({ kind: 'announce' }).kind, 'none');
  assert.equal(sanitizeVoiceStep({ kind: 'make_table', expr: 'x^2', from: -5000 }).from, -1000);
  assert.equal(sanitizeVoicePlan({ steps: [{ kind: 'tidy_board' }, { kind: 'duplicate_slide' }] }).steps.length, 2);
});

test('highlight and connect resolve both items', () => {
  const r = room();
  const ctx = buildVoiceContext(r);
  assert.equal(resolveVoiceStep({ kind: 'highlight_element', target: '#2' }, r, ctx).elementId, 'e-math');
  const c = resolveVoiceStep({ kind: 'connect_elements', target: '#1', toTarget: '3' }, r, ctx);
  assert.equal(c.elementId, 'e-title');
  assert.equal(c.toElementId, 'e-eq');
  assert.equal(resolveVoiceStep({ kind: 'connect_elements', target: '#1', toTarget: '#1' }, r, ctx).kind, 'none');
});

test('pick_student and make_groups use the real class list', () => {
  const r = room();
  let seed = 0.42;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280 / 233280), seed);
  const any = pickStudents({ kind: 'pick_student' }, r, undefined, rnd);
  assert.equal(any.names?.length, 1);
  assert.ok(['Γιώργος Παπαδόπουλος', 'Ελένη', 'Μαρία Κωνσταντίνου', 'Νίκος'].includes(any.names![0]), 'never someone who left');
  assert.deepEqual(pickStudents({ kind: 'pick_student', who: 'lost' }, r).names, ['Ελένη']);
  assert.deepEqual(pickStudents({ kind: 'pick_student', who: 'not_answered' }, r, quiz()).names, ['Νίκος']);
  assert.deepEqual(pickStudents({ kind: 'pick_student', who: 'wrong_answer', count: 5 }, r, quiz()).names?.sort(), ['Ελένη', 'Μαρία Κωνσταντίνου'].sort());
  assert.equal(pickStudents({ kind: 'pick_student', who: 'wrong_answer' }, r).kind, 'none');
  assert.ok(!pickStudents({ kind: 'pick_student', who: 'quiet', count: 10 }, r).names?.includes('Ελένη'), 'Ελένη asked a question');
  const g = makeGroups({ kind: 'make_groups', count: 2 }, r, rnd);
  assert.equal(g.groups?.length, 2);
  assert.equal(g.groups!.flat().length, 4);
  assert.equal(new Set(g.groups!.flat()).size, 4);
  assert.equal(makeGroups({ kind: 'make_groups', groupCount: 3 }, r).groups?.length, 3);
  assert.equal(makeGroups({ kind: 'make_groups' }, { ...r, students: r.students.slice(0, 1) }).kind, 'none');
});

test('make_table computes exact values', () => {
  const t = makeTable({ kind: 'make_table', expr: 'x^2', from: -2, to: 2 }, room());
  assert.equal(t.kind, 'write_formula');
  assert.match(t.latex!, /x & -2 & -1 & 0 & 1 & 2 \\\\ \\hline f\(x\) & 4 & 1 & 0 & 1 & 4/);
  assert.match(t.label!, /Πίνακας τιμών/);
  const half = makeTable({ kind: 'make_table', expr: 'x/2', from: 0, to: 1, step: 0.5 }, room());
  assert.match(half.latex!, /0\{,\}25/, 'Greek decimal comma');
  const wide = makeTable({ kind: 'make_table', expr: 'x', from: 0, to: 100, step: 1 }, room());
  assert.ok((wide.latex!.match(/&/g) || []).length <= 22, 'at most 11 columns');
  assert.equal(makeTable({ kind: 'make_table', expr: 'rm -rf' }, room()).kind, 'none');
});

test('the planner looks things up once, then plans with the results', async () => {
  const calls: string[] = [];
  setJsonAIForTests(async (p) => {
    calls.push(p.userPrompt);
    if (calls.length === 1) return { raw: { look: [{ kind: 'quiz_results' }] }, providerUsed: 'test' };
    return { raw: { steps: [{ kind: 'pick_student', who: 'wrong_answer', count: 1 }, { kind: 'answer', reply: 'Η Ελένη και η Μαρία έκαναν λάθος.' }] }, providerUsed: 'test' };
  });
  try {
    const res = await interpretVoiceCommand({ text: 'ποιοι έκαναν λάθος στο τεστ και διάλεξε έναν', room: room(), quiz: quiz() });
    assert.equal(calls.length, 2);
    assert.match(calls[1], /Look-up results:\n\[quiz_results\]/);
    assert.match(calls[1], /Q2 .*Ελένη, Μαρία Κωνσταντίνου/);
    assert.deepEqual(res.looked, ['quiz_results']);
    assert.equal(res.steps[0].kind, 'pick_student');
    assert.ok(['Ελένη', 'Μαρία Κωνσταντίνου'].includes(res.steps[0].names![0]));
    assert.equal(res.steps[1].kind, 'answer');
  } finally {
    setJsonAIForTests(null);
  }
});

test('heard without the name: no look-up unless it was for Lumina', async () => {
  let n = 0;
  setJsonAIForTests(async () => {
    n++;
    return { raw: { for: 'class', sure: 0.9, look: ['class_status'], steps: [] }, providerUsed: 'test' };
  });
  try {
    const res = await interpretVoiceCommand({ text: 'ποιος λείπει σήμερα', room: room(), overheard: true });
    assert.equal(n, 1);
    assert.equal(res.addressee?.for, 'class');
    assert.equal(res.looked, undefined);
  } finally {
    setJsonAIForTests(null);
  }
  n = 0;
  setJsonAIForTests(async () => {
    n++;
    return n === 1
      ? { raw: { for: 'lumina', sure: 0.9, look: ['find_slides'] }, providerUsed: 'test' }
      : { raw: { steps: [{ kind: 'go_to_slide', slideNumber: 3 }] }, providerUsed: 'test' };
  });
  try {
    const res = await interpretVoiceCommand({ text: 'πήγαινε στη διαφάνεια με την ορμή', room: room(), overheard: true });
    assert.equal(n, 2);
    assert.deepEqual(res.addressee, { for: 'lumina', sure: 0.9 }, 'kept from the first answer');
    assert.equal(res.steps[0].kind, 'go_to_slide');
  } finally {
    setJsonAIForTests(null);
  }
});

test('remember never stores a student name; solve_steps becomes a formula', async () => {
  setJsonAIForTests(async (p) => {
    if (p.systemPrompt.includes('You write the worked solution')) return { raw: { latex: 'x^2-5x+6&=0 \\\\ (x-2)(x-3)&=0 \\\\ x=2 &\\text{ ή } x=3', label: 'Λύση' }, providerUsed: 'test' };
    return { raw: { steps: [{ kind: 'remember', text: 'Η Ελένη δυσκολεύεται με την κλίση' }, { kind: 'solve_steps', text: 'Δύο αριθμοί έχουν άθροισμα 5 και γινόμενο 6. Ποιοι είναι;' }] }, providerUsed: 'test' };
  });
  try {
    const res = await interpretVoiceCommand({ text: 'θυμήσου ότι δυσκολεύονται και λύσε την εξίσωση', room: room() });
    assert.equal(res.steps[0].kind, 'remember');
    assert.doesNotMatch(res.steps[0].text!, /Ελένη/);
    assert.equal(res.steps[1].kind, 'write_formula');
    assert.match(res.steps[1].latex!, /\(x-2\)\(x-3\)/);
    assert.equal(res.steps[1].label, 'Λύση');
  } finally {
    setJsonAIForTests(null);
  }
});
