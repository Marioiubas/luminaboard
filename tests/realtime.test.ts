import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocketServer, type WebSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { RealtimeSession, buildRealtimeTools, readToolResult, type RealtimeHost } from '../server/ai/liveSession';
import type { RealtimeServerMessage } from '../shared/realtime';
import type { VoiceAction } from '../shared/types';

/** A stand-in for Gemini Live: records what it receives and lets the test speak for it. */
async function fakeGemini() {
  const wss = new WebSocketServer({ port: 0 });
  await new Promise<void>((r) => wss.on('listening', () => r()));
  const got: Array<Record<string, unknown>> = [];
  const conns: WebSocket[] = [];
  const urls: string[] = [];
  const waiters: Array<() => void> = [];
  wss.on('connection', (ws, req) => {
    conns.push(ws);
    urls.push(req.url || '');
    ws.on('message', (d) => {
      got.push(JSON.parse(String(d)));
      waiters.splice(0).forEach((w) => w());
    });
  });
  const url = `ws://127.0.0.1:${(wss.address() as AddressInfo).port}/live`;
  const say = (msg: unknown, i = conns.length - 1) => conns[i].send(JSON.stringify(msg));
  /** Waits until a received message matches. */
  const until = async (pred: (m: Record<string, unknown>) => boolean, ms = 3000) => {
    const end = Date.now() + ms;
    for (;;) {
      const hit = got.find(pred);
      if (hit) return hit;
      if (Date.now() > end) throw new Error('timed out waiting for upstream message');
      await new Promise<void>((r) => {
        waiters.push(r);
        setTimeout(r, 50);
      });
    }
  };
  return { wss, got, conns, urls, url, say, until, close: () => new Promise<void>((r) => wss.close(() => r())) };
}

function fakeHost(over: Partial<RealtimeHost> = {}) {
  const sent: RealtimeServerMessage[] = [];
  const waiters: Array<() => void> = [];
  let board = 'Slides (1, open = 1): 1. Forces\n#1 text "F = m·a" top-left';
  const host: RealtimeHost = {
    send: (m) => {
      sent.push(m);
      waiters.splice(0).forEach((w) => w());
    },
    boardSummary: () => ({ text: board, signature: board }),
    finishStep: async (s: VoiceAction) => [s],
    lookUp: () => 'quiz: 3 of 4 right',
    charge: () => undefined,
    language: () => 'el',
    ...over,
  };
  const until = async <T extends RealtimeServerMessage['type']>(type: T, ms = 3000, from = 0) => {
    const end = Date.now() + ms;
    for (;;) {
      const hit = sent.slice(from).find((m) => m.type === type);
      if (hit) return hit as Extract<RealtimeServerMessage, { type: T }>;
      if (Date.now() > end) throw new Error(`timed out waiting for ${type}`);
      await new Promise<void>((r) => {
        waiters.push(r);
        setTimeout(r, 50);
      });
    }
  };
  return { host, sent, until, setBoard: (b: string) => (board = b) };
}

const responses = (got: Array<Record<string, unknown>>) =>
  got
    .filter((m) => m.toolResponse)
    .flatMap((m) => (m.toolResponse as { functionResponses: Array<{ id: string; response: { status: string; summary: string }; scheduling?: string }> }).functionResponses);

test('realtime tools: every board tool in Gemini’s shape, slow ones non-blocking, plus look_up', () => {
  const tools = buildRealtimeTools();
  const by = new Map(tools.map((t) => [t.name, t]));
  assert.ok(by.has('write_on_board'));
  assert.ok(by.has('confirm') && by.has('cancel') && by.has('undo'));
  assert.ok(!by.has('none') && !by.has('answer'), 'Lumina speaks answers herself');
  assert.equal(by.get('make_quiz')?.behavior, 'NON_BLOCKING');
  assert.equal(by.get('write_on_board')?.behavior, 'BLOCKING');
  const color = by.get('write_on_board')?.parameters?.properties?.color;
  assert.equal(color?.type, 'STRING');
  assert.ok(color?.enum?.includes('red'));
  const look = by.get('look_up');
  assert.deepEqual(look?.parameters?.required, ['kind']);
  assert.ok(look?.parameters?.properties?.kind.enum?.includes('quiz_results'));
  for (const t of tools) assert.match(t.name, /^[a-z_]+$/);
});

test('realtime session: setup, board context, audio relay, results reported honestly, dependency stop', async () => {
  const g = await fakeGemini();
  const h = fakeHost();
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 400 });
  try {
    s.start();
    const setup = (await g.until((m) => Boolean(m.setup))).setup as Record<string, unknown>;
    assert.match(String(setup.model), /^models\//);
    assert.ok(JSON.stringify(setup.tools).includes('write_on_board'));
    assert.match(g.urls[0], /key=k/);
    const listens = setup.inputAudioTranscription as { languageCodes: string[]; customVocabulary: string[] };
    assert.deepEqual(listens.languageCodes, ['el-GR', 'en-US']);
    assert.ok(listens.customVocabulary.includes('Λούμινα'));
    assert.ok(setup.realtimeInputConfig, 'a pause in the middle of a command does not cut it');
    g.say({ setupComplete: {} });
    assert.equal((await h.until('rt:status', 3000, 1)).state, 'live');
    const ctx = await g.until((m) => Boolean(m.clientContent));
    assert.equal((ctx.clientContent as { turnComplete: boolean }).turnComplete, false, 'board updates never ask for a reply');
    assert.ok(JSON.stringify(ctx).includes('F = m·a'));

    s.audio('AAAA');
    const audio = await g.until((m) => Boolean(m.realtimeInput));
    assert.equal((audio.realtimeInput as { audio: { mimeType: string } }).audio.mimeType, 'audio/pcm;rate=16000');

    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, γράψε' } } });
    g.say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'BBBB', mimeType: 'audio/pcm;rate=24000' } }] } } });
    assert.equal((await h.until('rt:transcript')).text, 'Λούμινα, γράψε');
    assert.equal((await h.until('rt:audio')).data, 'BBBB');

    // Three calls in one turn: the first is done, the second fails, the third must not start.
    g.say({
      toolCall: {
        functionCalls: [
          { id: 'c1', name: 'write_on_board', args: { text: 'Νόμος 2', color: 'red' } },
          { id: 'c2', name: 'delete_element', args: { target: '#1' } },
          { id: 'c3', name: 'write_on_board', args: { text: 'μετά' } },
        ],
      },
    });
    const call1 = await h.until('rt:tool_call');
    assert.equal(call1.steps[0].kind, 'write_on_board');
    assert.equal(call1.steps[0].color, 'red');
    const from = h.sent.length;
    s.toolResult(call1.callId, { status: 'done', summary: 'Wrote it in red' });
    await g.until(() => responses(g.got).some((r) => r.id === 'c1'));
    const call2 = await h.until('rt:tool_call', 3000, from);
    s.toolResult(call2.callId, { status: 'failed', summary: 'Not confirmed', error: 'refused' });
    await g.until(() => responses(g.got).some((r) => r.id === 'c3'));
    const r = new Map(responses(g.got).map((x) => [x.id, x.response]));
    assert.equal(r.get('c1')?.status, 'done');
    assert.equal(r.get('c2')?.status, 'failed');
    assert.equal(r.get('c3')?.status, 'not_started');
    assert.equal(h.sent.filter((m) => m.type === 'rt:tool_call').length, 2, 'the third step was never sent to the board');

    // A new turn starts clean; a step with no answer in time is "running", never "done".
    g.say({ serverContent: { turnComplete: true } });
    await h.until('rt:turn_done');
    g.say({ toolCall: { functionCalls: [{ id: 'c4', name: 'next_slide' }] } });
    await g.until(() => responses(g.got).some((x) => x.id === 'c4'));
    assert.equal(new Map(responses(g.got).map((x) => [x.id, x.response])).get('c4')?.status, 'running');

    // look_up is answered on the server, with nothing sent to the board.
    g.say({ serverContent: { turnComplete: true } });
    const calls = h.sent.filter((m) => m.type === 'rt:tool_call').length;
    g.say({ toolCall: { functionCalls: [{ id: 'c5', name: 'look_up', args: { kind: 'quiz_results' } }] } });
    await g.until(() => responses(g.got).some((x) => x.id === 'c5'));
    assert.match(new Map(responses(g.got).map((x) => [x.id, x.response])).get('c5')?.summary || '', /3 of 4/);
    assert.equal(h.sent.filter((m) => m.type === 'rt:tool_call').length, calls);

    // A board change is sent once, as background.
    h.setBoard('Slides (2, open = 2): 2. Momentum');
    s.contextChanged();
    await g.until((m) => JSON.stringify(m).includes('Momentum'));

    // Barge-in reaches the screen so playback stops.
    g.say({ serverContent: { interrupted: true } });
    await h.until('rt:interrupted');
  } finally {
    s.stop();
    await g.close();
  }
});

test('realtime session: a slow tool’s late answer is scheduled for when Lumina is free', async () => {
  const g = await fakeGemini();
  const h = fakeHost();
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    g.say({ toolCall: { functionCalls: [{ id: 'q1', name: 'make_quiz', args: { topic: 'δυνάμεις' } }] } });
    const call = await h.until('rt:tool_call');
    s.toolResult(call.callId, { status: 'done', summary: 'Quiz ready' });
    await g.until(() => responses(g.got).some((x) => x.id === 'q1'));
    assert.equal(responses(g.got).find((x) => x.id === 'q1')?.scheduling, 'WHEN_IDLE');
  } finally {
    s.stop();
    await g.close();
  }
});

test('realtime session: invalid steps fail without reaching the board; cancellation is passed on', async () => {
  const g = await fakeGemini();
  const h = fakeHost();
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    g.say({ toolCall: { functionCalls: [{ id: 'x1', name: 'format_hard_drive' }] } });
    await g.until(() => responses(g.got).some((x) => x.id === 'x1'));
    assert.equal(responses(g.got).find((x) => x.id === 'x1')?.response.status, 'failed');
    assert.ok(!h.sent.some((m) => m.type === 'rt:tool_call'));
    g.say({ toolCall: { functionCalls: [{ id: 'k1', name: 'next_slide' }] } });
    const call = await h.until('rt:tool_call');
    g.say({ toolCallCancellation: { ids: ['zz', 'k1'] } });
    // The browser knows our call ids, not Gemini's: the cancel names the call it was shown.
    assert.deepEqual((await h.until('rt:tool_cancel')).callIds, [call.callId]);
  } finally {
    s.stop();
    await g.close();
  }
});

test('realtime session: GoAway moves to a new connection with the resumption handle', async () => {
  const g = await fakeGemini();
  const h = fakeHost();
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    g.say({ sessionResumptionUpdate: { resumable: true, newHandle: 'h-42' } });
    await new Promise((r) => setTimeout(r, 50));
    g.say({ goAway: { timeLeft: '10s' } });
    const second = await g.until((m) => JSON.stringify(m).includes('h-42'));
    assert.equal((second.setup as { sessionResumption: { handle: string } }).sessionResumption.handle, 'h-42');
    assert.equal(g.conns.length, 2);
    g.say({ setupComplete: {} }, 1);
    await h.until('rt:status', 3000, h.sent.findIndex((m) => m.type === 'rt:status' && m.state === 'reconnecting') + 1);
  } finally {
    s.stop();
    await g.close();
  }
});

test('realtime session: no allowance means no session; stop ends waiting calls as cancelled', async () => {
  const h = fakeHost({
    charge: () => {
      throw new Error('Daily AI allowance used up');
    },
  });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: 'ws://127.0.0.1:9' });
  s.start();
  const st = h.sent.find((m) => m.type === 'rt:status');
  assert.equal(st?.type === 'rt:status' && st.state, 'unavailable');
  assert.equal(s.isOpen, false);

  const g = await fakeGemini();
  const h2 = fakeHost();
  const s2 = new RealtimeSession(h2.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s2.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    g.say({ toolCall: { functionCalls: [{ id: 'w1', name: 'next_slide' }] } });
    await h2.until('rt:tool_call');
    s2.stop('teacher stopped');
    const last = h2.sent.filter((m) => m.type === 'rt:status').pop();
    assert.equal(last?.type === 'rt:status' && last.state, 'closed');
  } finally {
    s2.stop();
    await g.close();
  }
});

test('realtime session: silent about lesson talk, no leaked notes on the board, one job for the same request twice', async () => {
  const g = await fakeGemini();
  const h = fakeHost({ students: () => ['Μαρία Ιωάννου'] });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 400, slowToolWaitMs: 400 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status', 3000, 1);
    const talk = (text: string, said: string) => {
      g.say({ serverContent: { inputTranscription: { text } } });
      g.say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'BBBB' } }] }, outputTranscription: { text: said } } });
      g.say({ serverContent: { turnComplete: true } });
    };
    talk('Η ορμή διατηρείται.', 'Σωστά!');
    await h.until('rt:turn_done');
    assert.ok(!h.sent.some((m) => m.type === 'rt:audio' || (m.type === 'rt:transcript' && m.who === 'lumina')), 'nothing of it is heard or shown');
    assert.ok(h.sent.some((m) => m.type === 'rt:transcript' && m.who === 'teacher'), 'the lesson still reaches the notes');
    assert.equal(s.stats().silenced, 1);
    talk('Λούμινα, πόσοι είναι μέσα;', 'Ένας.');
    await h.until('rt:audio');

    g.say({ toolCall: { functionCalls: [
      { id: 'g1', name: 'announce', args: { text: 'Παρακαλώ<ctrl94>thought\nAccording to the developer instructions' } },
      { id: 'q1', name: 'make_quiz', args: { topic: 'ορμή' } },
      { id: 'q2', name: 'make_quiz', args: { topic: 'ορμή' } },
    ] } });
    await g.until(() => responses(g.got).some((r) => r.id === 'g1') && responses(g.got).some((r) => r.id === 'q2'));
    assert.equal(responses(g.got).find((r) => r.id === 'g1')?.response.status, 'failed');
    assert.equal(responses(g.got).find((r) => r.id === 'q2')?.response.status, 'running');
    await h.until('rt:tool_call');
    assert.deepEqual(h.sent.flatMap((m) => (m.type === 'rt:tool_call' ? [m.name] : [])), ['make_quiz']);
  } finally {
    s.stop();
    await g.close();
  }
});

test('readToolResult: only known statuses and bounded text from the browser', () => {
  assert.deepEqual(readToolResult({ status: 'done', summary: 'ok', created: ['a', 3] }), { status: 'done', summary: 'ok', created: ['a'] });
  assert.equal(readToolResult({ status: 'hacked' }).status, 'failed');
  assert.equal(readToolResult(null).status, 'failed');
  assert.equal(readToolResult({ status: 'done', summary: 'x'.repeat(999) }).summary.length, 300);
});

/** A lesson of informatics: the exact rules know two sentences, everything else goes on. */
const informaticsHost = (asked: string[], over: Partial<RealtimeHost> = {}) => fakeHost({
  informatics: () => true,
  exactly: (heard) => (/απ[όώ]θηση|απόσβεση/.test(heard) ? 'κάνε απώθηση' : /κύκλωσε το 12/.test(heard) ? 'κύκλωσε το 12' : null),
  quick: (words) => !/πρόγραμμα/.test(words),
  asSaid: async (words) => { asked.push(words); return [{ kind: 'organise', elementId: 'e1' } as VoiceAction]; },
  ...over,
});

test('informatics: its words are listened for, its rules told, and programs go through the teacher’s words', async () => {
  const g = await fakeGemini(), h = informaticsHost([]);
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    const setup = (await g.until((m) => Boolean(m.setup))).setup as { inputAudioTranscription: { customVocabulary: string[] }; systemInstruction: { parts: Array<{ text: string }> }; tools: unknown };
    const words = setup.inputAudioTranscription.customVocabulary;
    assert.ok(words.includes('απώθηση') && words.includes('ΓΛΩΣΣΑ') && !words.includes('χι στο τετράγωνο'));
    assert.match(setup.systemInstruction.parts[0].text, /This lesson is informatics/);
    const tools = JSON.stringify(setup.tools);
    assert.ok(tools.includes('"as_said"') && !tools.includes('"write_program"'));
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: what was said decides, not the tool picked for it, and it is done once', async () => {
  const asked: string[] = [], finished: VoiceAction[] = [];
  const g = await fakeGemini(), h = informaticsHost(asked, { finishStep: async (step) => { finished.push(step); return [step]; } });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 400 });
  const answer = async (from: number) => { const call = await h.until('rt:tool_call', 4000, from); s.toolResult(call.callId, { status: 'done', summary: 'ok' }); return call; };
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    // The words come a moment after the call.
    let from = h.sent.length;
    g.say({ toolCall: { functionCalls: [{ id: 'd1', name: 'delete_element', args: { target: '#1' } }] } });
    setTimeout(() => g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, κάνε απόσβεση.' } } }), 150);
    assert.equal((await answer(from)).steps[0].kind, 'organise');
    assert.deepEqual(asked, ['κάνε απώθηση']);
    // A second tool for the same sentence changes nothing.
    g.say({ toolCall: { functionCalls: [{ id: 'd2', name: 'edit_element', args: { target: '#1', text: 'x' } }] } });
    await g.until((m) => JSON.stringify(m).includes('"d2"'));
    assert.match(responses(g.got).find((r) => r.id === 'd2')!.response.summary, /already did everything/);
    assert.equal(finished.length, 0);
    g.say({ serverContent: { turnComplete: true } });
    // Her own reading of the words, twice in one sentence, is one command; another one is another.
    from = h.sent.length;
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, κύκλωσε το 12 και γράψε πρόγραμμα που βρίσκει το μέγιστο.' } } });
    g.say({ toolCall: { functionCalls: [{ id: 'w1', name: 'as_said', args: { words: 'κύκλωσε το 12' } }] } });
    await answer(from);
    from = h.sent.length;
    g.say({ toolCall: { functionCalls: [{ id: 'w2', name: 'as_said', args: { words: 'γράψε πρόγραμμα που βρίσκει το μέγιστο' } }] } });
    await g.until((m) => JSON.stringify(m).includes('"w2"') || asked.length > 2);
    assert.ok(asked.includes('κύκλωσε το 12'));
    g.say({ serverContent: { turnComplete: true } });
    // Slides are not content: the tool picked is the one run.
    from = h.sent.length;
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, νέα διαφάνεια.' } } });
    g.say({ toolCall: { functionCalls: [{ id: 'n1', name: 'new_slide', args: {} }] } });
    assert.equal((await answer(from)).steps[0].kind, 'new_slide');
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: a turn that ends right after its call takes none of its words away', async () => {
  const asked: string[] = [], finished: VoiceAction[] = [];
  const g = await fakeGemini(), h = informaticsHost(asked, { finishStep: async (step) => { finished.push(step); return [step]; } });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 400 });
  const quick = async (id: string, name: string, args: object, heard: string) => {
    const from = h.sent.length;
    g.say({ serverContent: { inputTranscription: { text: heard } } });
    g.say({ toolCall: { functionCalls: [{ id, name, args }] } });
    g.say({ serverContent: { turnComplete: true } });
    s.toolResult((await h.until('rt:tool_call', 4000, from)).callId, { status: 'done', summary: 'ok' });
    await g.until((m) => JSON.stringify(m).includes(`"${id}"`));
  };
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    await quick('e1', 'solve_steps', { problem: 'x' }, 'Λούμινα, κάνε απόσβεση.');
    await quick('e2', 'as_said', { words: 'βάλε κύκλο στο δώδεκα' }, 'Λούμινα, κύκλωσε το 12.');
    assert.deepEqual(asked, ['κάνε απώθηση', 'κύκλωσε το 12']);
    assert.equal(finished.length, 0);
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: handed over again in a turn of her own, a sentence is still done once; said again, it is done again', async () => {
  const asked: string[] = [];
  const g = await fakeGemini(), h = informaticsHost(asked);
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 400 });
  const call = (id: string, words: string) => g.say({ toolCall: { functionCalls: [{ id, name: 'as_said', args: { words } }] } });
  const hear = (text: string) => g.say({ serverContent: { inputTranscription: { text } } });
  const told = async (id: string) => { await g.until((m) => JSON.stringify(m).includes(`"${id}"`)); return responses(g.got).find((r) => r.id === id)!; };
  const run = async (id: string, words: string, status = 'done') => {
    const from = h.sent.length;
    call(id, words);
    s.toolResult((await h.until('rt:tool_call', 4000, from)).callId, { status, summary: 'ok' } as never);
    await told(id);
  };
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    hear('Λούμινα, κύκλωσε το 12.');
    await run('r1', 'κύκλωσε το 12');
    g.say({ serverContent: { turnComplete: true } });
    call('r2', 'κύκλωσε το 12');
    assert.match((await told('r2')).response.summary, /already did everything/);
    assert.equal((await told('r2')).scheduling, 'SILENT');
    g.say({ serverContent: { turnComplete: true } });
    // The teacher says it again: that is a new command, even when its words come after the call.
    const from = h.sent.length;
    call('r3', 'κύκλωσε το 12');
    setTimeout(() => hear('Λούμινα, κύκλωσε το 12.'), 200);
    s.toolResult((await h.until('rt:tool_call', 4000, from)).callId, { status: 'failed', summary: 'no' });
    await told('r3');
    g.say({ serverContent: { turnComplete: true } });
    // It failed, so the same words are a new try.
    await run('r4', 'κύκλωσε το 12');
    assert.equal(asked.length, 3);
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: a long program shows as being made, what is said next waits for it, and a refusal takes the card away', async () => {
  const order: string[] = [];
  const g = await fakeGemini(), h = informaticsHost([], { asSaid: async (words) => {
    if (/πρόγραμμα/.test(words)) await new Promise((r) => setTimeout(r, 1500));
    order.push(words);
    return /αδύνατο/.test(words) ? [{ kind: 'none', reply: 'no' } as VoiceAction] : [{ kind: 'organise' } as VoiceAction];
  } });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 300, slowToolWaitMs: 300 });
  const call = (id: string, words: string) => g.say({ toolCall: { functionCalls: [{ id, name: 'as_said', args: { words } }] } });
  const hear = (text: string) => g.say({ serverContent: { inputTranscription: { text } } });
  const told = (id: string) => g.until((m) => JSON.stringify(m).includes(`"${id}"`), 6000);
  const working = () => h.sent.filter((m) => m.type === 'rt:working') as Array<{ command: string; over?: boolean }>;
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    hear('Λούμινα, γράψε ένα πρόγραμμα για τις θερμοκρασίες.');
    call('w1', 'γράψε ένα πρόγραμμα για τις θερμοκρασίες');
    await new Promise((r) => setTimeout(r, 200));
    g.say({ serverContent: { turnComplete: true } });
    hear('Λούμινα, κύκλωσε το 12.');
    call('w2', 'κύκλωσε το 12');
    await told('w2');
    assert.deepEqual(order, ['γράψε ένα πρόγραμμα για τις θερμοκρασίες', 'κύκλωσε το 12']);
    assert.deepEqual(working().map((m) => [m.command, Boolean(m.over)]), [['γράψε ένα πρόγραμμα για τις θερμοκρασίες', false]]);
    g.say({ serverContent: { turnComplete: true } });
    hear('Λούμινα, γράψε ένα αδύνατο πρόγραμμα.');
    call('w3', 'γράψε ένα αδύνατο πρόγραμμα');
    await told('w3');
    assert.equal(working().at(-1)?.over, true);
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: words written down only while her own version is being made still decide, and once', async () => {
  const asked: string[] = [];
  let stopped = false;
  const g = await fakeGemini(), h = informaticsHost(asked, { finishStep: (step, signal) => new Promise((done) => {
    const made = setTimeout(() => done([step]), 2600);
    signal?.addEventListener('abort', () => { stopped = true; clearTimeout(made); done([step]); });
  }) });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 300, slowToolWaitMs: 300 });
  const call = (id: string, name: string, args: unknown) => g.say({ toolCall: { functionCalls: [{ id, name, args }] } });
  const told = (id: string) => g.until((m) => JSON.stringify(m).includes(`"${id}"`), 6000);
  const ran = () => h.sent.filter((m) => m.type === 'rt:tool_call') as Array<{ name: string; steps: VoiceAction[] }>;
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    call('l1', 'solve_steps', { text: 'the exercise' });
    // Later than she waits for before she starts.
    await new Promise((r) => setTimeout(r, 1700));
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, κύκλωσε το 12.' } } });
    await told('l1');
    assert.deepEqual(asked, ['κύκλωσε το 12']);
    assert.ok(stopped, 'her own version is given up');
    assert.deepEqual(ran().map((m) => m.steps[0].kind), ['organise']);
    call('l2', 'as_said', { words: 'κύκλωσε το 12' });
    await told('l2');
    assert.equal(ran().length, 1);
    // Words that say nothing exact leave her own version as it is.
    g.say({ serverContent: { turnComplete: true } });
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, λύσε την εξίσωση.' } } });
    call('l3', 'solve_steps', { text: 'the equation' });
    await told('l3');
    assert.deepEqual(ran().map((m) => m.steps[0].kind), ['organise', 'solve_steps']);
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: a command heard well and left undone is carried out by the app, once', async () => {
  const asked: string[] = [];
  const g = await fakeGemini(), h = informaticsHost(asked, { undone: (heard) => (/Λούμινα, κύκλωσε το 12/.test(heard) ? 'κύκλωσε το 12' : null) });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 300, slowToolWaitMs: 300 });
  const hear = (text: string) => g.say({ serverContent: { inputTranscription: { text } } });
  const talk = (text: string) => { g.say({ serverContent: { outputTranscription: { text } } }); g.say({ serverContent: { turnComplete: true } }); };
  const call = (id: string, words: string) => g.say({ toolCall: { functionCalls: [{ id, name: 'as_said', args: { words } }] } });
  const told = (id: string) => g.until((m) => JSON.stringify(m).includes(`"${id}"`), 6000);
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    hear('Λούμινα, ');
    hear('κύκλωσε το 12.');
    talk('Δεν ακούστηκε καθαρά, πες το ξανά.');
    const made = await h.until('rt:tool_call', 4000);
    assert.equal(made.steps[0].kind, 'organise');
    s.toolResult(made.callId, { status: 'done', summary: 'ok' });
    await pause(100);
    assert.ok(!responses(g.got).length, 'the model made no call, so it gets no answer to one');
    // The teacher says it again, as she asked: it is already there.
    await pause(2600);
    hear('Λούμινα, κύκλωσε το 12.');
    call('u1', 'κύκλωσε το 12');
    await told('u1');
    assert.match(responses(g.got).find((r) => r.id === 'u1')!.response.summary, /already did everything/);
    talk('Έγινε.');
    await pause(1200);
    assert.deepEqual(asked, ['κύκλωσε το 12']);
    // Lesson talk, or a question she answers herself, stays as it is.
    hear('Η στοίβα έχει μία κορυφή.');
    talk('');
    await pause(1200);
    assert.equal(asked.length, 1);
  } finally {
    s.stop();
    await g.close();
  }
});

test('informatics: a call that came to nothing and is never made again leaves its sentence to the app', async () => {
  const asked: string[] = [];
  const g = await fakeGemini(), h = informaticsHost(asked, { undone: (heard) => (/Λούμινα, κύκλωσε το 12/.test(heard) ? 'κύκλωσε το 12' : null) });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 300, slowToolWaitMs: 300 });
  const hear = (text: string) => g.say({ serverContent: { inputTranscription: { text } } });
  const talk = (text: string) => { g.say({ serverContent: { outputTranscription: { text } } }); g.say({ serverContent: { turnComplete: true } }); };
  const call = (id: string, name: string, args: object) => g.say({ toolCall: { functionCalls: [{ id, name, args }] } });
  const told = async (id: string) => { await g.until((m) => JSON.stringify(m).includes(`"${id}"`), 6000); return responses(g.got).find((r) => r.id === id)!; };
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    hear('Λούμινα, κύκλωσε το 12.');
    call('n1', 'as said', { words: 'κύκλωσε' });
    assert.equal((await told('n1')).response.status, 'failed');
    talk('Ξαναδοκιμάζω, δεν το πήρε σωστά.');
    s.toolResult((await h.until('rt:tool_call', 4000)).callId, { status: 'done', summary: 'ok' });
    // She does come back to it after all: it is there already.
    call('n2', 'as_said', { words: 'κύκλωσε το 12' });
    assert.match((await told('n2')).response.summary, /already did everything/);
    await pause(1200);
    assert.deepEqual(asked, ['κύκλωσε το 12']);
    talk('');
    // The teacher's words were to be passed on, and the call is empty or garbled: what was heard is used.
    for (const [id, args] of [['n3', {}], ['n4', { words: 'γράψε<ctrl94>thought' }]] as const) {
      await pause(2600);
      const from = h.sent.length;
      hear(`Λούμινα, γράψε μια πρόταση ${id}.`);
      call(id, 'as_said', args);
      s.toolResult((await h.until('rt:tool_call', 4000, from)).callId, { status: 'done', summary: 'ok' });
      assert.equal((await told(id)).response.status, 'done');
      talk('Έγινε.');
    }
    assert.deepEqual(asked.slice(1), ['γράψε μια πρόταση n3', 'γράψε μια πρόταση n4']);
  } finally {
    s.stop();
    await g.close();
  }
});

test('a call she reads out instead of making it is not said to the class', async () => {
  const g = await fakeGemini(), h = informaticsHost([]);
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  const said = () => h.sent.filter((m) => m.type === 'rt:transcript' && (m as { who?: string }).who === 'lumina').map((m) => (m as { text: string }).text).join('');
  const words = (text: string) => g.say({ serverContent: { outputTranscription: { text } } });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, βγάλε ένα στοιχείο.' } } });
    words('Έγινε. ασα');
    words('ΐδ{words: ');
    words('"Βγάλε ένα');
    await h.until('rt:interrupted');
    g.say({ serverContent: { turnComplete: true } });
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, τι είναι η στοίβα;' } } });
    words('Μια δομή δεδομένων.');
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(said(), 'Έγινε. ασαΜια δομή δεδομένων.');
  } finally {
    s.stop();
    await g.close();
  }
});

test('an answer in words is said and changes nothing on the board', async () => {
  const g = await fakeGemini(), h = informaticsHost([], { asSaid: async () => [{ kind: 'answer', reply: 'Υποχείλιση: η στοίβα είναι άδεια.' } as VoiceAction] });
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.say({ setupComplete: {} });
    await h.until('rt:status');
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, κάνε απώθηση.' } } });
    g.say({ toolCall: { functionCalls: [{ id: 'a1', name: 'as_said', args: { words: 'κάνε απώθηση' } }] } });
    await g.until((m) => JSON.stringify(m).includes('"a1"'));
    assert.match(responses(g.got).find((r) => r.id === 'a1')!.response.summary, /exactly this: Υποχείλιση/);
    assert.ok(!h.sent.some((m) => m.type === 'rt:tool_call'));
  } finally {
    s.stop();
    await g.close();
  }
});

test('speech settings the model does not take: the session goes on without them, once and for all', async () => {
  const g = await fakeGemini();
  const h = fakeHost();
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  const later = new RealtimeSession(fakeHost().host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000 });
  const setups = () => g.got.filter((m) => m.setup).map((m) => m.setup as Record<string, unknown>);
  try {
    s.start();
    await g.until((m) => Boolean(m.setup));
    g.conns[0].close(1007, 'Unknown name "customVocabulary"');
    const end = Date.now() + 3000;
    while (setups().length < 2 && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(setups()[1].inputAudioTranscription, {});
    assert.equal(setups()[1].realtimeInputConfig, undefined);
    g.say({ setupComplete: {} });
    await h.until('rt:status', 3000, 2);
    assert.equal(h.sent.filter((m) => m.type === 'rt:status').at(-1)!.state, 'live');
    later.start();
    while (setups().length < 3 && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(setups()[2].inputAudioTranscription, {}, 'the next lesson does not try again');
  } finally {
    s.stop();
    later.stop();
    await g.close();
  }
});

test('only by name: what a student calls out never reaches the board, the same words with her name do', async () => {
  const g = await fakeGemini();
  const h = fakeHost();
  const s = new RealtimeSession(h.host, { apiKey: 'k', url: g.url, contextEveryMs: 60_000, toolWaitMs: 400 });
  try {
    s.setByName(true);
    s.start();
    await g.until((m) => 'setup' in m);
    g.say({ setupComplete: {} });
    await g.until((m) => 'clientContent' in m);
    g.say({ serverContent: { inputTranscription: { text: 'Σβήσε τον πίνακα!' } } });
    g.say({ toolCall: { functionCalls: [{ id: 'n1', name: 'clear_board', args: {} }] } });
    await g.until((m) => JSON.stringify(m).includes('"n1"'));
    assert.match(JSON.stringify(g.got.find((m) => JSON.stringify(m).includes('"n1"'))), /not_started/);
    assert.equal(h.sent.some((m) => m.type === 'rt:tool_call'), false);
    g.say({ serverContent: { turnComplete: true } });
    // The call can come a moment before the words with her name are written down.
    g.say({ toolCall: { functionCalls: [{ id: 'n2', name: 'clear_board', args: {} }] } });
    await new Promise((r) => setTimeout(r, 300));
    g.say({ serverContent: { inputTranscription: { text: 'Λούμινα, σβήσε τον πίνακα' } } });
    assert.equal((await h.until('rt:tool_call')).name, 'clear_board');
  } finally {
    s.stop();
    await g.close();
  }
});
