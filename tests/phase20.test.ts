import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocketServer, type WebSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { RealtimeSession, laneFor, type RealtimeHost } from '../server/ai/liveSession';
import type { RealtimeServerMessage } from '../shared/realtime';
import type { VoiceAction } from '../shared/types';

async function fakeGemini() {
  const wss = new WebSocketServer({ port: 0 });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const got: Array<Record<string, unknown>> = [];
  const conns: WebSocket[] = [];
  wss.on('connection', (ws) => {
    conns.push(ws);
    ws.on('message', (d) => {
      try {
        got.push(JSON.parse(String(d)));
      } catch {
        /* audio */
      }
    });
  });
  const url = `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`;
  const say = (m: unknown) => conns[conns.length - 1]?.send(JSON.stringify(m));
  const until = async (pred: (m: Record<string, unknown>) => boolean, ms = 3000) => {
    const end = Date.now() + ms;
    for (;;) {
      const hit = got.find(pred);
      if (hit) return hit;
      if (Date.now() > end) throw new Error('timed out');
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  return { url, say, until, got, close: () => new Promise<void>((r) => wss.close(() => r())) };
}

function fakeHost(over: Partial<RealtimeHost> = {}) {
  const sent: RealtimeServerMessage[] = [];
  const host: RealtimeHost = {
    send: (m) => void sent.push(m),
    boardSummary: () => ({ text: 'board', signature: 'board' }),
    finishStep: async (s: VoiceAction) => [s],
    lookUp: () => 'nothing',
    charge: () => undefined,
    language: () => 'el',
    ...over,
  };
  const until = async (pred: (m: RealtimeServerMessage) => boolean, ms = 3000) => {
    const end = Date.now() + ms;
    for (;;) {
      const hit = sent.find(pred);
      if (hit) return hit;
      if (Date.now() > end) throw new Error('timed out');
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  return { host, sent, until };
}

const responses = (got: Array<Record<string, unknown>>) =>
  got
    .filter((m) => m.toolResponse)
    .flatMap((m) => (m.toolResponse as { functionResponses: Array<{ id: string; response: { status: string } }> }).functionResponses);

test('lanes: instant reads, ordered board work, slow content in the background', () => {
  assert.equal(laneFor('look_up'), 'instant');
  assert.equal(laneFor('cancel'), 'instant');
  assert.equal(laneFor('write_on_board'), 'interactive');
  assert.equal(laneFor('next_slide'), 'interactive', 'navigation keeps its place after drawing');
  assert.equal(laneFor('make_quiz'), 'background');
});

test('a slow quiz being prepared does not hold up a board edit after it', async () => {
  const g = await fakeGemini();
  let release: () => void = () => undefined;
  const slow = new Promise<void>((r) => (release = r));
  const h = fakeHost({
    finishStep: async (s, signal) => {
      if (s.kind === 'make_quiz') {
        await Promise.race([slow, new Promise((_, rej) => signal?.addEventListener('abort', () => rej(new Error('aborted'))))]);
      }
      return [s];
    },
  });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    g.say({ toolCall: { functionCalls: [{ id: 'q', name: 'make_quiz', args: { topic: 'δυνάμεις' } }] } });
    g.say({ toolCall: { functionCalls: [{ id: 'w', name: 'write_on_board', args: { text: 'F = m·a' } }] } });
    const write = (await h.until((m) => m.type === 'rt:tool_call' && m.name === 'write_on_board')) as Extract<RealtimeServerMessage, { type: 'rt:tool_call' }>;
    assert.ok(!h.sent.some((m) => m.type === 'rt:tool_call' && m.name === 'make_quiz'), 'quiz still preparing');
    assert.equal(s.backgroundJobs, 1);
    s.toolResult(write.callId, { status: 'done', summary: 'written' });
    await g.until(() => responses(g.got).some((x) => x.id === 'w'));
    release();
    await h.until((m) => m.type === 'rt:tool_call' && m.name === 'make_quiz');
  } finally {
    s.stop();
    await g.close();
  }
});

test('cancelling a call that is still being prepared stops it before the board sees it', async () => {
  const g = await fakeGemini();
  let aborted = false;
  const h = fakeHost({
    finishStep: (s, signal) =>
      new Promise((res, rej) => {
        signal?.addEventListener('abort', () => {
          aborted = true;
          rej(new Error('aborted'));
        });
        setTimeout(() => res([s]), 2000);
      }),
  });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    g.say({ toolCall: { functionCalls: [{ id: 'q', name: 'make_quiz', args: { topic: 'x' } }] } });
    await new Promise((r) => setTimeout(r, 100));
    g.say({ toolCallCancellation: { ids: ['q'] } });
    const cancel = (await h.until((m) => m.type === 'rt:tool_cancel')) as Extract<RealtimeServerMessage, { type: 'rt:tool_cancel' }>;
    assert.equal(cancel.callIds.length, 1);
    assert.match(cancel.callIds[0], /^rt\d+$/);
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(aborted, 'preparation was aborted');
    assert.ok(!h.sent.some((m) => m.type === 'rt:tool_call'), 'nothing reached the board');
    assert.ok(!responses(g.got).some((x) => x.id === 'q'), 'Gemini is not answered for a call it dropped');
    assert.equal(s.backgroundJobs, 0);
  } finally {
    s.stop();
    await g.close();
  }
});

import { OperationTracker } from '../client/src/runtime/operations';
import { affectedBy, noteAckEffect, runWithAck } from '../server/actionAck';
import { changesBoard, type ActionAckResult } from '../shared/actionAck';

test('receipts: only the operation’s own code is tagged, never a manual edit made meanwhile', async () => {
  const ops = new OperationTracker();
  const end = ops.begin('op1');
  // The teacher drags a note while Lumina's step is open: not Lumina's change.
  assert.equal(ops.tag('board:element_add'), null);
  const a = ops.run('op1', () => ops.tag('board:element_add'));
  assert.deepEqual(a, { ackId: 'a1', operationId: 'op1' });
  // Untracked traffic is never tagged, even inside the operation.
  assert.equal(ops.run('op1', () => ops.tag('board:cursor')), null);
  // A later callback the step bound stays inside it.
  const later = ops.run('op1', () => ops.bind(() => ops.tag('board:page_add')));
  assert.equal(ops.tag('board:background'), null);
  const b = await new Promise<ReturnType<typeof ops.tag>>((r) => setTimeout(() => r(later()), 5));
  assert.equal(b?.operationId, 'op1');
  assert.deepEqual(end(), ['a1', b!.ackId]);
  // Closed: its leftover callbacks are no longer tagged.
  assert.equal(later(), null);
});

test('receipts: two operations at once keep their own changes', () => {
  const ops = new OperationTracker();
  const endA = ops.begin('A');
  const endB = ops.begin('B');
  ops.run('A', () => ops.tag('board:element_add'));
  ops.run('B', () => {
    ops.tag('board:element_add');
    ops.run('A', () => ops.tag('board:background'));
    ops.tag('board:page_add');
  });
  assert.equal(endA().length, 2);
  assert.equal(endB().length, 2);
});

test('receipts: what a change touched, and which changes move the board revision', async () => {
  assert.deepEqual(affectedBy({ type: 'board:element_add', pageId: 'p', element: { id: 'e1' } }), ['element:e1']);
  assert.deepEqual(affectedBy({ type: 'board:page_upsert', page: { id: 'p2' } }), ['page:p2']);
  assert.deepEqual(affectedBy({ type: 'poll:updated' }), ['poll']);
  assert.equal(changesBoard('board:element_add'), true);
  assert.equal(changesBoard('board:cursor'), false);
  assert.equal(changesBoard('poll:create'), false);
  const got = await new Promise<ActionAckResult>((r) =>
    runWithAck(r, () => {
      noteAckEffect(undefined, ['element:e1']);
      noteAckEffect(undefined, ['page:p1']);
    })
  );
  assert.deepEqual(got, { ok: true, applied: true, affected: ['element:e1', 'page:p1'] });
});

import { buildVoiceContext, resolveVoiceStep } from '../server/ai/voiceContext';
import { planVerdict, runOperation, type VoiceOutcome } from '../client/src/runtime/stepRunner';
import type { RoomState } from '../shared/types';

function refsRoom(code: string, elements: Array<{ id: string; y: number }>): RoomState {
  return {
    code,
    subject: 'Φυσική',
    language: 'el',
    currentPageId: 'p1',
    pages: [{ id: 'p1', title: 'Δυνάμεις', background: 'white', elements: elements.map((e) => ({ id: e.id, kind: 'text', x: 80, y: e.y, text: e.id, color: '#000', fontSize: 30, createdAt: 1 })) }],
    confusionPins: [],
    students: [],
    waitingStudents: [],
    questions: [],
    miniBoards: {},
    artifacts: [],
  } as unknown as RoomState;
}

test('stable refs: a ref keeps meaning the same item when something is drawn above it', () => {
  const r = refsRoom('P20REF', [{ id: 'a', y: 300 }, { id: 'b', y: 500 }]);
  const first = buildVoiceContext(r);
  assert.equal(first.elementRefs.get('#1'), 'a');
  assert.equal(first.elementRefs.get('#2'), 'b');
  // A new item at the very top: reading order changes, refs do not.
  r.pages[0].elements.push({ ...(r.pages[0].elements[0] as object), id: 'top', y: 20 } as never);
  const second = buildVoiceContext(r);
  assert.equal(second.elementRefs.get('#1'), 'a');
  assert.equal(second.elementRefs.get('#2'), 'b');
  assert.equal(second.elementRefs.get('#3'), 'top');
  assert.match(second.text, /#3 [^\n]*top/);
  // The AI acted on an older summary and the item has since been deleted: nothing runs.
  r.pages[0].elements = r.pages[0].elements.filter((e) => e.id !== 'b');
  const gone = resolveVoiceStep({ kind: 'delete_element', target: '#2' }, r, second);
  assert.equal(gone.kind, 'none');
  assert.match(gone.reply || '', /no longer on the board/);
  assert.equal(resolveVoiceStep({ kind: 'delete_element', target: '#1' }, r, second).elementId, 'a');
});

function fakeDeps(acks: Record<string, { ok: boolean; applied: boolean; error?: string }>, limitMs = 200) {
  const ops = new OperationTracker();
  const outcomeWaiters = new Map<string, (s: VoiceOutcome, t?: string) => void>();
  const askWaiters = new Map<string, (q: string) => void>();
  return {
    ops,
    outcomeWaiters,
    askWaiters,
    deps: {
      beginActionAcks: (id: string) => ops.begin(id),
      runInOperation: <T,>(id: string, fn: () => T) => ops.run(id, fn),
      waitForActionAcks: async (ids: string[]) => ids.map((i) => acks[i]),
      outcomeWaiters,
      askWaiters,
      limitMs,
    },
  };
}

test('step runner: a step is proven by its own receipts', async () => {
  const f = fakeDeps({ a1: { ok: true, applied: true } });
  const ok = await runOperation(f.deps, 's1', () => {
    f.ops.tag('board:element_add');
    f.outcomeWaiters.get('s1')?.('done', 'Wrote it');
  });
  assert.deepEqual([ok.status, ok.title, ok.proof], ['done', 'Wrote it', 'applied']);

  const g = fakeDeps({ a1: { ok: false, applied: false, error: 'Only the teacher can do that.' } });
  const refused = await runOperation(g.deps, 's2', () => {
    g.ops.tag('board:element_add');
    g.outcomeWaiters.get('s2')?.('done');
  });
  assert.equal(refused.proof, 'failed');
  assert.equal(refused.error, 'Only the teacher can do that.');

  const h = fakeDeps({}, 30);
  const slow = await runOperation(h.deps, 's3', () => undefined);
  assert.equal(slow.status, 'pending');
  assert.equal(h.outcomeWaiters.size, 0, 'waiters cleaned up');

  const k = fakeDeps({});
  const asked = await runOperation(k.deps, 's4', () => k.askWaiters.get('s4')?.('Send it to students?'), { allowAsk: true });
  assert.deepEqual([asked.status, asked.title], ['confirm', 'Send it to students?']);

  const m = fakeDeps({});
  const threw = await runOperation(m.deps, 's5', () => {
    throw new Error('boom');
  });
  assert.deepEqual([threw.status, threw.title], ['error', 'boom']);
});

test('plan verdict', () => {
  const o = (...s: VoiceOutcome[]) => s.map((status) => ({ status }));
  assert.equal(planVerdict(o('done', 'done'), 2, false).status, 'done');
  assert.equal(planVerdict(o('done', 'info'), 2, false).status, 'done');
  assert.deepEqual(planVerdict(o('done', 'pending'), 2, false), { status: 'partial', done: 1, pending: 1, stoppedByTeacher: false });
  assert.equal(planVerdict(o('done', 'cancelled'), 2, true).stoppedByTeacher, true);
  assert.equal(planVerdict(o('cancelled', 'cancelled'), 2, true).status, 'cancelled');
  assert.equal(planVerdict(o('error', 'cancelled'), 2, true).status, 'error');
});
