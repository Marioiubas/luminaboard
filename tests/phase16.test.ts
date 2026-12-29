import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoomState } from '../shared/types';
import { interpretVoiceCommand, VOICE_COMMAND_BUDGET_MS } from '../server/ai/voiceCommandEngine';
import { runConfiguredJsonAI as runJsonAI, setJsonAIForTests } from '../server/ai/providerRunner';
import { combineSignals, isAbortError, withAbortSignal } from '../server/ai/abortScope';
import { VOICE_SERVER_DEADLINE_MS } from '../server/wsHandler';
import { MAX_VOICE_COMMAND_CHARS } from '../shared/voiceTools';

function room(): RoomState {
  const now = Date.now();
  return {
    code: 'P16', title: 'Φυσική', subject: 'Φυσική', createdAt: now, teacherConnected: true,
    pages: [{ id: 'p1', title: 'Ενέργεια', background: 'white', elements: [] }],
    currentPageId: 'p1', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [], activePoll: null, questions: [],
    pinnedWidgets: [], confusionPins: [], chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: true, language: 'el', sessionMode: 'live', courseId: null, locked: false, waitingStudents: [],
    transcript: [], coDrawEnabled: false, examLockActive: false, sessionStartedAt: now, sources: [],
    miniBoardPrompt: null, miniBoards: {}, audioParticipants: [], classTimer: null,
  } as unknown as RoomState;
}

const ASK = 'φτιάξε ένα κουίζ με τρεις ερωτήσεις για την ενέργεια και μετά γράψε τον τίτλο με κόκκινο';

test('stopping a command stops the AI call it is waiting on', async () => {
  let sawSignal = false;
  setJsonAIForTests((p) =>
    new Promise((_resolve, reject) => {
      // Stands in for a slow provider: it only ends when it is told to stop.
      sawSignal = Boolean(p.signal);
      p.signal?.addEventListener('abort', () => reject(p.signal?.reason), { once: true });
    })
  );
  try {
    const ctl = new AbortController();
    // From the moment it is stopped: the first command of a process also loads the rules, which takes a while on a busy machine.
    let stopped = Infinity;
    const pending = withAbortSignal(ctl.signal, () => interpretVoiceCommand({ text: ASK, room: room() }));
    setTimeout(() => { stopped = Date.now(); ctl.abort(new DOMException('Cancelled', 'AbortError')); }, 30);
    await assert.rejects(pending, (err: unknown) => isAbortError(err));
    assert.ok(sawSignal, 'the AI call was given the command’s signal');
    assert.ok(Number.isFinite(stopped), 'it was waiting until then');
    assert.ok(Date.now() - stopped < 1000, 'it stopped at once, not when the provider gave up');
  } finally {
    setJsonAIForTests(null);
  }
});

test('a command already stopped makes no AI call at all', async () => {
  let calls = 0;
  setJsonAIForTests(async () => {
    calls++;
    return { raw: { steps: [] }, providerUsed: 'test' };
  });
  try {
    const ctl = new AbortController();
    ctl.abort(new DOMException('Cancelled', 'AbortError'));
    await assert.rejects(withAbortSignal(ctl.signal, () => runJsonAI({ systemPrompt: 's', userPrompt: 'u' })), (e: unknown) => isAbortError(e));
    assert.equal(calls, 0);
  } finally {
    setJsonAIForTests(null);
  }
});

test('the planner is held to the command budget', async () => {
  const timeouts: number[] = [];
  setJsonAIForTests(async (p) => {
    timeouts.push(p.timeoutMs || 0);
    return { raw: { steps: [{ kind: 'next_slide' }] }, providerUsed: 'test' };
  });
  try {
    await interpretVoiceCommand({ text: ASK, room: room() });
    assert.ok(timeouts.length >= 1);
    for (const t of timeouts) assert.ok(t > 0 && t <= 9000, `planner timeout ${t}`);
    assert.ok(VOICE_SERVER_DEADLINE_MS > VOICE_COMMAND_BUDGET_MS);
    assert.ok(VOICE_SERVER_DEADLINE_MS < 18000, 'the server gives up before the teacher’s screen does');
  } finally {
    setJsonAIForTests(null);
  }
});

test('a plan with a part Lumina cannot do keeps it, marked not done', async () => {
  setJsonAIForTests(async () => ({
    raw: { steps: [{ kind: 'next_slide' }, { kind: 'fly_to_the_moon' }, { kind: 'previous_slide' }], say: 'Εντάξει' },
    providerUsed: 'test',
  }));
  try {
    const res = await interpretVoiceCommand({ text: ASK, room: room() });
    assert.deepEqual(res.steps.map((s) => s.kind), ['next_slide', 'none', 'previous_slide']);
    assert.equal(res.steps[1].failed, true);
    assert.ok(res.steps[1].reply, 'the failed part says why');
    assert.equal(res.steps[0].failed, undefined);
  } finally {
    setJsonAIForTests(null);
  }
});

test('signals combine: a timeout alone, a cancel alone, or both', async () => {
  assert.equal(combineSignals(undefined, 0), undefined);
  const timed = combineSignals(undefined, 20)!;
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(timed.aborted);
  assert.ok(isAbortError(timed.reason));
  const ctl = new AbortController();
  const both = combineSignals(ctl.signal, 60_000)!;
  ctl.abort(new DOMException('Cancelled', 'AbortError'));
  assert.ok(both.aborted);
  assert.ok(MAX_VOICE_COMMAND_CHARS >= 1000, 'long spoken commands are not cut at 300 characters any more');
});

test('the teacher’s selection and a busy slide are both seen', async () => {
  const { buildVoiceContext } = await import('../server/ai/voiceContext');
  const r = room();
  const now = Date.now();
  r.pages[0].elements = Array.from({ length: 60 }, (_, i) => ({
    id: `e${i}`, kind: 'text', x: 40 + (i % 6) * 300, y: 40 + Math.floor(i / 6) * 90, text: `Σημείωση ${i}`, color: '#0f172a', fontSize: 24, createdAt: now + i, authorId: 't',
  })) as unknown as RoomState['pages'][0]['elements'];
  const ctx = buildVoiceContext(r, { selectedIds: ['e7'] });
  assert.match(ctx.text, /#60 /, 'all 60 items are listed (it used to stop at 30)');
  assert.match(ctx.text, /Σημείωση 7.*\(SELECTED\)/);
  assert.match(ctx.text, /The teacher has selected #\d+: "this", "that", "it" mean it/);
});
