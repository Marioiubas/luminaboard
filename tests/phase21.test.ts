import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocketServer, type WebSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { RealtimeSession, type RealtimeHost } from '../server/ai/liveSession';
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


import { AudioGate, LatencyTrace } from '../shared/audioFlow';
import { perceivedChange } from '../shared/actionAck';

test('audio gate: drops while the link is backed up, resumes once it drains to half', () => {
  const g = new AudioGate(1000);
  assert.equal(g.allow(0), true);
  assert.equal(g.allow(900), true);
  assert.equal(g.allow(1500), false);
  assert.equal(g.allow(800), false, 'still above half: keep dropping (no stutter at the edge)');
  assert.equal(g.allow(400), true);
  assert.equal(g.allow(Number.POSITIVE_INFINITY), false, 'socket down: dropped, not queued');
  assert.deepEqual(g.snapshot, { sent: 3, dropped: 3, droppingFor: 1 });
});

test('latency trace: p50/p95 per span, bounded', () => {
  const t = new LatencyTrace(10);
  for (let i = 1; i <= 20; i++) t.add('x', i * 10);
  t.add('x', -5);
  t.add('x', Number.NaN);
  const s = t.summary().x;
  assert.equal(s.n, 10);
  assert.equal(s.p50, 160);
  assert.equal(s.p95, 200);
});

test('perceived changes: board edits and class state, not pointers or audio', () => {
  for (const t of ['board:element_add', 'board:stroke_end', 'room:state', 'presence:update', 'poll:updated']) assert.equal(perceivedChange(t), true, t);
  for (const t of ['board:cursor', 'board:stroke_point', 'rt:audio', 'action:ack', 'listener:transcript', 'live:notes_updated']) assert.equal(perceivedChange(t), false, t);
});

test('realtime: Lumina’s voice is dropped while the teacher’s link is backed up; numbers are kept', async () => {
  const g = await fakeGemini();
  let backlog = 0;
  const h = fakeHost({ buffered: () => backlog });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until((m) => m.type === 'rt:status' && m.state === 'live');
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, γράψε' } } });
    g.say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'AAAA' } }] } } });
    await h.until((m) => m.type === 'rt:audio');
    backlog = 10_000_000;
    g.say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'BBBB' } }] } } });
    g.say({ toolCall: { functionCalls: [{ id: 'w', name: 'write_on_board', args: { text: 'x' } }] } });
    await h.until((m) => m.type === 'rt:tool_call');
    assert.equal(h.sent.filter((m) => m.type === 'rt:audio').length, 1, 'second chunk dropped');
    const st = s.stats();
    assert.equal(st.audioDown.dropped, 1);
    assert.equal(st.toolCalls, 1);
    assert.ok(st.latency.speech_to_reply_audio && st.latency.speech_to_tool_call);
  } finally {
    s.stop();
    await g.close();
  }
});

test('realtime: a burst of room changes sends Lumina one board update', async () => {
  const g = await fakeGemini();
  let board = 'one';
  const h = fakeHost({ boardSummary: () => ({ text: board, signature: board }) });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  const updates = () => g.got.filter((m) => JSON.stringify(m).includes('[Board update')).length;
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await g.until(() => updates() === 1);
    board = 'two';
    for (let i = 0; i < 5; i++) s.roomChanged(40);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(updates(), 2);
    s.roomChanged(20); // nothing changed: nothing sent
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(updates(), 2);
    // A screen that took the session back hears its state again and gets a fresh summary.
    s.announce();
    await h.until((m) => m.type === 'rt:status' && m.state === 'live');
    await g.until(() => updates() === 3);
  } finally {
    s.stop();
    await g.close();
  }
});
