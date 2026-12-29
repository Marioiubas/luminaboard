import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoomState } from '../shared/types';
import { describeVoiceLookups, readVoiceLookups } from '../shared/voiceLookups';
import { sanitizeVoiceStep } from '../shared/voiceTools';
import { runVoiceLookups } from '../server/ai/voiceLookups';
import { calculate, formatNumber } from '../server/ai/voiceToolEngines';
import { buildVoiceContext, resolveVoiceStep } from '../server/ai/voiceContext';
import { interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { VOICE_COMMANDS_PROMPT } from '../server/prompts/liveLesson';

function room(language: 'el' | 'en' = 'el'): RoomState {
  const now = Date.now();
  return {
    code: 'P14', title: 'Φυσική', subject: 'Φυσική', createdAt: now, teacherConnected: true,
    pages: [
      { id: 'p1', title: 'Εισαγωγή', background: 'white', elements: [] },
      {
        id: 'p2', title: 'Εξισώσεις', background: 'grid',
        elements: [
          { id: 'e-title', kind: 'text', x: 80, y: 40, text: 'Εξισώσεις', color: '#0f172a', fontSize: 40, createdAt: now - 100 },
          { id: 'e-eq', kind: 'text', x: 80, y: 160, text: 'Λύστε: x^2 - 5x + 6 = 0', color: '#0f172a', fontSize: 28, createdAt: now },
        ],
      },
    ],
    currentPageId: 'p2', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [
      { clientId: 's1', name: 'Γιώργος', pulse: 'following', online: true, joinedAt: now, lastActiveAt: now },
      { clientId: 's2', name: 'Ελένη', pulse: 'lost', online: true, joinedAt: now, lastActiveAt: now },
      { clientId: 's3', name: 'Μαρία Κωνσταντίνου', pulse: 'following', online: true, joinedAt: now, lastActiveAt: now },
    ],
    activePoll: {
      id: 'poll1', question: 'Ποια δύναμη είναι μεγαλύτερη;', closed: false, createdAt: now, votedClientIds: ['s1', 's2'],
      options: [{ id: 'o1', label: 'Η Α', votes: 1 }, { id: 'o2', label: 'Η Β', votes: 1 }],
    },
    questions: [
      { id: 'q1', authorName: 'Ελένη', clientId: 's2', anonymous: false, text: 'Γιατί δύο λύσεις;', upvotes: 1, upvotedBy: [], answered: false, pinned: false, createdAt: now },
      { id: 'q2', authorName: 'Γιώργος', clientId: 's1', anonymous: true, text: 'Τι είναι η διακρίνουσα;', upvotes: 4, upvotedBy: [], answered: false, pinned: false, createdAt: now },
      { id: 'q3', authorName: 'Μαρία Κωνσταντίνου', clientId: 's3', anonymous: false, text: 'Παλιά ερώτηση', upvotes: 9, upvotedBy: [], answered: true, pinned: false, createdAt: now },
    ],
    pinnedWidgets: [], confusionPins: [], chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: false, transcript: [], language, sessionMode: 'live', courseId: null, locked: false, waitingStudents: [],
    coDrawEnabled: false, examLockActive: false, sessionStartedAt: now - 25 * 60000, sources: [],
    miniBoardPrompt: null, miniBoards: {}, audioParticipants: [],
    classTimer: { label: 'Άσκηση', durationSeconds: 300, remainingSeconds: 300, running: true, endsAt: now + 125_000 },
  } as unknown as RoomState;
}

test('Phase 14 look-ups are offered and read back', () => {
  for (const k of ['poll_results', 'questions', 'lesson_clock', 'constants']) assert.ok(describeVoiceLookups().includes(`- ${k}`));
  assert.deepEqual(readVoiceLookups({ look: [{ kind: 'constants', query: 'coulomb' }] }), [{ kind: 'constants', query: 'coulomb' }]);
});

test('poll_results says who chose what and who has not voted', () => {
  const out = runVoiceLookups([{ kind: 'poll_results' }], { room: room(), pollChoices: new Map([['s1', 'o1'], ['s2', 'o2']]) });
  assert.match(out, /"Η Α": 1 \(50%\) — Γιώργος/);
  assert.match(out, /"Η Β": 1 \(50%\) — Ελένη/);
  assert.match(out, /Not voted yet: Μαρία Κωνσταντίνου/);
  assert.match(runVoiceLookups([{ kind: 'poll_results' }], { room: { ...room(), activePoll: null } }), /No poll/);
});

test('questions: open first, most up-voted first, anonymous kept anonymous', () => {
  const out = runVoiceLookups([{ kind: 'questions' }], { room: room() });
  const lines = out.split('\n');
  assert.match(lines[1], /2 not answered/);
  assert.match(lines[2], /διακρίνουσα.*anonymous, 4 up-votes/);
  assert.match(lines[3], /δύο λύσεις.*Ελένη/);
  assert.match(lines[4], /\[answered\]/);
  assert.doesNotMatch(out, /Γιώργος/, 'an anonymous question never names its author');
});

test('lesson_clock: lesson length, timer left, time per slide', () => {
  const out = runVoiceLookups([{ kind: 'lesson_clock' }], { room: room(), slideTimes: new Map([['p1', 4 * 60000], ['p2', 12 * 60000]]) });
  assert.match(out, /run 25 min/);
  assert.match(out, /slide: 2 of 2/);
  assert.match(out, /Timer "Άσκηση": 2:0[45] left of 5 min, running/);
  assert.match(out, /1 "Εισαγωγή" 4 min; 2 "Εξισώσεις" 12 min/);
});

test('constants: the asked one, or the whole table', () => {
  const k = runVoiceLookups([{ kind: 'constants', query: 'coulomb' }], { room: room() });
  assert.match(k, /9 × 10\^9/);
  assert.doesNotMatch(k, /Planck/);
  assert.match(runVoiceLookups([{ kind: 'constants', query: 'g' }], { room: room() }), /9\.81/);
  assert.match(runVoiceLookups([{ kind: 'constants' }], { room: room() }), /Avogadro[\s\S]*Planck/);
});

test('calculate works the number out on the server', () => {
  assert.deepEqual(calculate({ kind: 'calculate', expr: '9.81*2.5^2' }, room('en')), { kind: 'answer', reply: '9.81 · 2.5² = 61.3125' });
  assert.equal(calculate({ kind: 'calculate', expr: '9.81*2.5^2' }, room('el')).reply, '9,81 · 2,5² = 61,3125');
  assert.equal(calculate({ kind: 'calculate', expr: '1/3' }, room('en')).reply, '1/3 ≈ 0.333333');
  assert.equal(calculate({ kind: 'calculate', expr: '9*10^9*1.6*10^(-19)' }, room('en')).reply?.endsWith('= 1.44 × 10^-9'), true);
  const board = calculate({ kind: 'calculate', expr: '0.5*2*3^2', label: 'E_k', onBoard: true }, room('el'));
  assert.equal(board.kind, 'write_formula');
  assert.match(board.latex!, /^E_k = .*= 9$/);
  assert.equal(board.label, undefined, 'the symbol stands in front of the sum');
  assert.equal(calculate({ kind: 'calculate', expr: 'x^2+1' }, room('en')).kind, 'none', 'not a function of x');
  assert.equal(calculate({ kind: 'calculate', expr: '1/0' }, room('en')).kind, 'none');
  assert.equal(calculate({ kind: 'calculate', expr: 'rm -rf' }, room('en')).kind, 'none');
  assert.deepEqual(formatNumber(6.02e23, true), { text: '6,02 × 10^23', latex: '6{,}02 \\cdot 10^{23}' });
});

test('new tools are checked and resolved', () => {
  assert.equal(sanitizeVoiceStep({ kind: 'mark_element', target: '#1', mark: 'heart' }).mark, undefined);
  assert.equal(sanitizeVoiceStep({ kind: 'zoom_view' }).kind, 'none', 'zoom needs in/out/fit/focus');
  assert.equal(sanitizeVoiceStep({ kind: 'message_student', studentName: 'Μαρία' }).kind, 'none', 'needs the message');
  const r = room();
  const ctx = buildVoiceContext(r);
  assert.equal(resolveVoiceStep({ kind: 'mark_element', target: '#2', mark: 'tick' }, r, ctx).elementId, 'e-eq');
  assert.equal(resolveVoiceStep({ kind: 'zoom_view', zoom: 'focus', target: '#1' }, r, ctx).elementId, 'e-title');
  assert.equal(resolveVoiceStep({ kind: 'zoom_view', zoom: 'in', target: '#9' }, r, ctx).kind, 'zoom_view', 'in/out ignore the target');
  const m = resolveVoiceStep({ kind: 'message_student', studentName: 'μαρια', text: 'Ανέβασε τη λύση' }, r, ctx);
  assert.equal(m.studentClientId, 's3');
  assert.equal(resolveVoiceStep({ kind: 'message_student', studentName: 'Κώστας', text: 'x' }, r, ctx).kind, 'none');
  assert.match(VOICE_COMMANDS_PROMPT, /never do arithmetic yourself/);
});

test('similar_exercise keeps the answer for the teacher; give_hint never carries one', async () => {
  setJsonAIForTests(async (p) => {
    if (p.systemPrompt.includes('ONE new practice exercise')) return { raw: { latex: '\\text{Λύστε: } x^2-7x+12=0', label: 'Άσκηση', answer: 'x = 3 ή x = 4' }, providerUsed: 'test' };
    if (p.systemPrompt.includes('ONE hint')) return { raw: { latex: '\\text{Παραγοντοποιήστε}', label: 'Υπόδειξη', answer: 'x=2' }, providerUsed: 'test' };
    return { raw: { steps: [{ kind: 'similar_exercise', text: 'x^2 - 5x + 6 = 0' }, { kind: 'give_hint', text: 'x^2 - 5x + 6 = 0' }, { kind: 'calculate', expr: '2+2' }] }, providerUsed: 'test' };
  });
  try {
    const res = await interpretVoiceCommand({ text: 'δώσε μια παρόμοια άσκηση, μια υπόδειξη και πόσο κάνει 2 και 2', room: room() });
    assert.equal(res.steps[0].kind, 'write_formula');
    assert.equal(res.steps[0].teacherNote, 'x = 3 ή x = 4');
    assert.equal(res.steps[0].label, 'Άσκηση');
    assert.equal(res.steps[1].kind, 'write_formula');
    assert.equal(res.steps[1].teacherNote, undefined);
    assert.equal(res.steps[2].kind, 'answer');
    assert.match(res.steps[2].reply!, /2\+2 = 4|2 \+ 2 = 4/);
  } finally {
    setJsonAIForTests(null);
  }
});
