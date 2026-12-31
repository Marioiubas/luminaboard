import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardElement, RoomState } from '../shared/types';
import { inkKey } from '../shared/ink';
import { handwritingFor, parseHandwriting, readHandwriting, setHandwritingForTests, writingWait } from '../server/ai/handwritingReader';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { PROMPT_VERSIONS } from '../server/prompts';

const stroke = (id: string, x: number, y: number): BoardElement =>
  ({ id, kind: 'stroke', tool: 'pen', points: [{ x, y }, { x: x + 120, y: y + 10 }], color: '#0f172a', width: 3, opacity: 1, createdAt: 1 }) as unknown as BoardElement;

function room(elements: BoardElement[]): RoomState {
  const now = Date.now();
  return {
    code: 'P17', title: 'Φυσική', subject: 'Φυσική', createdAt: now, teacherConnected: true,
    pages: [{ id: 'p1', title: 'Δυνάμεις', background: 'white', elements }],
    currentPageId: 'p1', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [], activePoll: null, questions: [],
    pinnedWidgets: [], confusionPins: [], chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: true, language: 'el', sessionMode: 'live', courseId: null, locked: false, waitingStudents: [],
    transcript: [], coDrawEnabled: false, examLockActive: false, sessionStartedAt: now, sources: [],
    miniBoardPrompt: null, miniBoards: {}, audioParticipants: [], classTimer: null,
  } as unknown as RoomState;
}

test('the ink fingerprint changes when ink is added or rubbed out, not when typed items change', () => {
  const a = [stroke('s1', 50, 50), stroke('s2', 60, 90)];
  const typed = { id: 't1', kind: 'text', x: 0, y: 0, text: 'x', color: '#000', fontSize: 20, createdAt: 1 } as unknown as BoardElement;
  assert.equal(inkKey([]), '');
  assert.equal(inkKey(a), inkKey([...a, typed]));
  assert.notEqual(inkKey(a), inkKey([...a, stroke('s3', 70, 120)]));
  assert.notEqual(inkKey(a), inkKey([a[0], stroke('s9', 60, 90)]));
});

test('a reading is cleaned: known places only, short text, at most 20 items', () => {
  const items = parseHandwriting({
    items: [
      { where: 'Top-Left', text: '  $F = m\\cdot a$  ' },
      { where: 'somewhere odd', text: 'ΣF = 0 (?)' },
      { where: 'top', text: '' },
      ...Array.from({ length: 30 }, (_, i) => ({ where: 'bottom', text: `γραμμή ${i}` })),
    ],
  });
  assert.deepEqual(items[0], { where: 'top-left', text: '$F = m\\cdot a$' });
  assert.equal(items[1].where, 'center');
  assert.equal(items.length, 20);
  assert.deepEqual(parseHandwriting({}), []);
});

test('Lumina sees what the handwriting says, and knows when the reading is older than the ink', () => {
  const r = room([stroke('s1', 60, 60), stroke('s2', 80, 80)]);
  const none = buildVoiceContext(r).text;
  assert.match(none, /Its words are not known yet/);
  const fresh = buildVoiceContext(r, { handwriting: { items: [{ where: 'top-left', text: '$x^2 - 5x + 6 = 0$' }], stale: false } }).text;
  assert.match(fresh, /It reads \(from a picture of the slide; may be imperfect\): \[top-left\] \$x\^2 - 5x \+ 6 = 0\$/);
  const old = buildVoiceContext(r, { handwriting: { items: [{ where: 'top-left', text: 'F' }], stale: true } }).text;
  assert.match(old, /taken before the latest strokes/);
  const blank = buildVoiceContext(r, { handwriting: { items: [], stale: false } }).text;
  assert.match(blank, /showed no readable writing/);
});

test('a picture is read once per ink, and a command said meanwhile waits for it', async () => {
  let calls = 0;
  let sawImage = '';
  setJsonAIForTests(async (p) => {
    calls++;
    sawImage = p.imageBase64 || '';
    await new Promise((r) => setTimeout(r, 120));
    return { raw: { items: [{ where: 'center', text: 'Ορμή $p = m\\cdot v$' }] }, providerUsed: 'test' };
  });
  try {
    const img = 'data:image/png;base64,AAAA';
    const first = readHandwriting('R1', 'p1', 'k1', img);
    const again = readHandwriting('R1', 'p1', 'k1', img);
    const seen = await handwritingFor('R1', 'p1', 'k1', 2000);
    assert.equal(calls, 1, 'the same ink is read once');
    assert.equal(sawImage, img);
    assert.deepEqual(seen, { items: [{ where: 'center', text: 'Ορμή $p = m\\cdot v$' }], stale: false });
    await first; await again;
    await readHandwriting('R1', 'p1', 'k1', img);
    assert.equal(calls, 1, 'already read: no new call');
    assert.equal((await handwritingFor('R1', 'p1', 'k2', 0))?.stale, true, 'more ink since: marked older');
    assert.equal(await handwritingFor('R1', 'p1', '', 0), undefined, 'no ink: nothing to say');
  } finally {
    setJsonAIForTests(null);
    setHandwritingForTests('R1', 'p1', null);
  }
});

test('the planner is given the handwriting it reads', async () => {
  let prompt = '';
  setJsonAIForTests(async (p) => {
    prompt = p.userPrompt;
    return { raw: { steps: [{ kind: 'write_formula', latex: 'x = 2' }] }, providerUsed: 'test' };
  });
  try {
    await interpretVoiceCommand({
      text: 'λύσε την εξίσωση που έγραψα',
      room: room([stroke('s1', 60, 60)]),
      handwriting: { items: [{ where: 'top-left', text: '$x^2 - 4 = 0$' }], stale: false },
    });
    assert.match(prompt, /\[top-left\] \$x\^2 - 4 = 0\$/);
    assert.equal(PROMPT_VERSIONS.handwriting, 'handwriting@2026-12-21.1');
  } finally {
    setJsonAIForTests(null);
  }
});

test('a question about the writing waits for its reading, an instant command never does', async () => {
  const pen = [stroke('s1', 60, 60)], typed = [...pen, { id: 't', kind: 'text', x: 0, y: 0, text: 'Ορμή' } as never];
  for (const said of ['πόσο κάνει αυτό που έγραψα;', 'λύσε αυτή την εξίσωση', 'solve what I just wrote', 'how much is this?', 'διάβασε τα χειρόγραφα']) assert.equal(writingWait(said, typed), 5000, said);
  assert.equal(writingWait('λύσε την εξίσωση', pen), 4000, 'nothing else on the slide it could mean');
  assert.equal(writingWait('γράψε έναν τίτλο', typed), 2000);
  assert.equal(writingWait('άρα η ταχύτητα αυξάνεται', typed, true), 0, 'lesson talk waits for nothing');
  let asked = 0;
  const handwriting = async () => { asked++; return { items: [{ where: 'top-left', text: '27+35=' }], stale: false }; };
  let prompt = '';
  setJsonAIForTests(async (p) => { prompt = p.userPrompt; return { raw: { steps: [{ kind: 'answer', reply: '62' }] }, providerUsed: 'test' }; });
  try {
    await interpretVoiceCommand({ text: 'νέα διαφάνεια', room: room(pen), handwriting });
    assert.equal(asked, 0);
    await interpretVoiceCommand({ text: 'πόσο κάνει αυτό που έγραψα στον πίνακα', room: room(pen), handwriting });
    assert.equal(asked, 1);
    assert.match(prompt, /27\+35=/);
  } finally {
    setJsonAIForTests(null);
  }
});
