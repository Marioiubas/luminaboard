/** Audit of 31 December: the timer keeps its state, hands are a queue, and a full network is told so. */
process.env.WS_MAX_PER_IP = '10';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { roomForStudents } from '../server/studentView';
import { roomManager } from '../server/roomManager';
import { raisedHands } from '../shared/hands';
import { NETWORK_FULL, type ServerWSMessage } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const created = () => roomManager.createRoom({ title: 'T', subject: 'M', language: 'el' });
const newRoom = () => roomManager.getRoom(created().room.code)!;
const at = (t: number, run: () => void) => {
  const real = Date.now;
  Date.now = () => t;
  try { run(); } finally { Date.now = real; }
};

test('undo gives the timer its own deadline back, not the time it had when the command was said', () => {
  const room = newRoom(), t0 = Date.now();
  at(t0, () => roomManager.setClassTimer(room.code, 'A', 120));
  const was = room.classTimer!;
  at(t0 + 6000, () => assert.equal(roomManager.adjustClassTimer(room.code, 120)!.endsAt, t0 + 240_000));
  at(t0 + 7200, () => roomManager.setClassTimer(room.code, was.label, was.durationSeconds, was.running, was));
  assert.equal(room.classTimer!.endsAt, t0 + 120_000);
  // Undone after the old deadline: the time is up, no new minute starts.
  at(t0 + 130_000, () => roomManager.setClassTimer(room.code, was.label, was.durationSeconds, was.running, was));
  assert.equal(room.classTimer!.endsAt, t0 + 120_000);
});

test('time added to a paused timer leaves it paused, with its name', () => {
  const room = newRoom(), t0 = Date.now();
  at(t0, () => roomManager.setClassTimer(room.code, 'Quiz', 120));
  at(t0 + 1000, () => roomManager.toggleClassTimer(room.code, false));
  at(t0 + 9000, () => roomManager.adjustClassTimer(room.code, 60));
  const { running, endsAt, remainingSeconds, label } = room.classTimer!;
  assert.deepEqual({ running, endsAt, remainingSeconds, label }, { running: false, endsAt: null, remainingSeconds: 179, label: 'Quiz' });
});

test('time added after the end counts from now; taking a change back does not', () => {
  const room = newRoom(), t0 = Date.now();
  at(t0, () => roomManager.setClassTimer(room.code, 'A', 10));
  at(t0 + 60_000, () => assert.equal(roomManager.adjustClassTimer(room.code, 60)!.endsAt, t0 + 120_000));
  at(t0 + 61_000, () => assert.equal(roomManager.adjustClassTimer(room.code, -60, true)!.endsAt, t0 + 60_000));
  assert.equal(roomManager.adjustClassTimer(newRoom().code, 60), undefined);
});

const say = (text: string, more: object = {}) => instantAction(text, Object.assign(stressRoom(), { language: /[α-ω]/i.test(text) ? 'el' : 'en' }, more), {}).action;

test('the timer phrases of the audit are answered at once', () => {
  for (const [text, kind, seconds] of [
    ['pause timer', 'pause_timer'], ['resume the timer', 'resume_timer'], ['κάνε παύση στο χρονόμετρο', 'pause_timer'], ['συνέχισε το χρονόμετρο', 'resume_timer'],
    ['start a timer for 1:30', 'start_timer', 90], ['start a timer for one and a half minutes', 'start_timer', 90], ['start a timer for 2 minutes and 30 seconds', 'start_timer', 150],
    ['βάλε χρονόμετρο για ενάμισι λεπτό', 'start_timer', 90], ['βάλε χρονόμετρο για 2 λεπτά και 30 δευτερόλεπτα', 'start_timer', 150],
  ] as const) {
    const a = say(text);
    assert.equal(a?.kind, kind, text);
    if (seconds) assert.equal(a?.seconds, seconds, text);
  }
});

test('more and less time, the length first or last', () => {
  const classTimer = { label: '', durationSeconds: 600, running: true, endsAt: Date.now() + 300_000, remainingSeconds: 300 };
  for (const [text, seconds] of [['δύο λεπτά ακόμα', 120], ['ενάμισι λεπτό ακόμη', 90], ['two minutes more', 120], ['ένα λεπτό λιγότερο', -60], ['add one minute', 60], ['ακόμα δύο λεπτά', 120]] as const)
    assert.deepEqual([say(text, { classTimer })?.kind, say(text, { classTimer })?.seconds], ['adjust_timer', seconds], text);
  assert.notEqual(say('δύο παραδείγματα ακόμα', { classTimer })?.kind, 'adjust_timer');
});

test('hands and the list of commands by voice', () => {
  const students = [{ clientId: 'a', name: 'Άννα', online: true, handAt: 20 }, { clientId: 'b', name: 'Νίκος', online: true, handAt: 10 }, { clientId: 'c', name: 'Ηλίας', online: false, handAt: 5 }] as never;
  assert.match(say('ποιοι έχουν σηκώσει χέρι;', { students })?.reply ?? '', /Νίκος.*Άννα/);
  assert.doesNotMatch(say('who has a hand up?', { students })?.reply ?? '', /Ηλίας/);
  assert.equal(say('who has a hand up', { students: [] })?.kind, 'answer');
  for (const text of ['pick the next raised hand', 'διάλεξε το επόμενο σηκωμένο χέρι']) assert.deepEqual([say(text, { students })?.kind, say(text, { students })?.handAct], ['raised_hands', 'next'], text);
  for (const text of ['lower all hands', 'κατέβασε όλα τα χέρια']) assert.equal(say(text, { students })?.handAct, 'lower', text);
  for (const text of ['what can I say?', 'τι μπορώ να πω;']) assert.equal(say(text)?.kind, 'show_commands', text);
});

test('hands: first come first, raising twice keeps the place, a hand comes back where it was', () => {
  const room = newRoom(), t0 = Date.now();
  for (const id of ['a', 'b', 'c']) roomManager.upsertStudent(room.code, id, id);
  ['b', 'a', 'c'].forEach((id, i) => at(t0 + i, () => roomManager.raiseHand(room.code, id, true)));
  at(t0 + 50, () => roomManager.raiseHand(room.code, 'b', true));
  const queue = () => raisedHands(room.students).map((s) => s.clientId).join('');
  assert.equal(queue(), 'bac');
  // A student learns only their own place.
  const seen = roomForStudents(room, 'a').students;
  assert.deepEqual(seen.map((s) => [s.clientId, s.handPlace]).filter((x) => x[1]), [['a', 2]]);
  assert.ok(seen.every((s) => s.clientId === 'a' || s.handAt === undefined));
  roomManager.lowerHands(room.code, 'b');
  assert.equal(queue(), 'ac');
  roomManager.restoreHands(room.code, [{ clientId: 'b', at: t0 }]);
  assert.equal(queue(), 'bac');
  roomManager.lowerHands(room.code, null);
  assert.equal(queue(), '');
});

let server: http.Server;
const open: WebSocket[] = [];
before(async () => {
  const { attachWebSocketServer } = await import('../server/wsHandler');
  server = http.createServer();
  attachWebSocketServer(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
});
after(() => {
  for (const ws of open) ws.terminate();
  roomManager.flushAllSaves();
  server.close();
  server.closeAllConnections();
});
/** Joins and says how it went: 'in', or the number the connection was closed with. */
const join = (code: string, role: string, id: string, teacherToken?: string) =>
  new Promise<{ how: 'in' | number; ws: WebSocket }>((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`);
    open.push(ws);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role, clientId: id, name: id, teacherToken })));
    ws.on('message', (d) => (JSON.parse(String(d)) as ServerWSMessage).type === 'room:state' && resolve({ how: 'in', ws }));
    ws.on('close', (n) => resolve({ how: n, ws }));
  });

test('a full network: a student is told, a teacher still comes in, a free place is used', async () => {
  const { room, teacherToken: token } = created();
  const first = await join(room.code, 'student', 's1');
  assert.equal(first.how, 'in');
  for (let i = 2; i <= 10; i++) assert.equal((await join(room.code, 'student', `s${i}`)).how, 'in');
  assert.equal((await join(room.code, 'student', 's11')).how, NETWORK_FULL);
  assert.equal((await join(room.code, 'teacher', 't1', token)).how, 'in');
  assert.notEqual((await join(room.code, 'teacher', 't2', 'wrong')).how, 'in');
  first.ws.close();
  open.filter((w) => w.readyState === WebSocket.OPEN).at(-1)!.close(); // the teacher too: two places are free
  await new Promise((r) => setTimeout(r, 150));
  assert.equal((await join(room.code, 'student', 's11')).how, 'in');
});

test("on Render the visitor is known by Cloudflare's header, elsewhere that header means nothing", async () => {
  const { getUpgradeClientIp } = await import('../server/security');
  const req = (ip: string) => ({ headers: { 'cf-connecting-ip': ip, 'x-forwarded-for': '9.9.9.9, 10.26.1.1' }, socket: { remoteAddress: '10.26.1.1' } }) as never;
  const was = process.env.RENDER;
  try {
    process.env.RENDER = 'true';
    assert.equal(getUpgradeClientIp(req('203.0.113.7')), '203.0.113.7');
    assert.notEqual(getUpgradeClientIp(req('not an address')), 'not an address');
    delete process.env.RENDER;
    assert.notEqual(getUpgradeClientIp(req('203.0.113.7')), '203.0.113.7');
  } finally {
    if (was === undefined) delete process.env.RENDER; else process.env.RENDER = was;
  }
});
