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
