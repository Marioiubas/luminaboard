/** Phase 43: a school is one address, and «handed in» holds whatever happens to the server next. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import express from 'express';
import { ClassExams } from '../server/exam/classStore';
import { DatabaseAway } from '../server/exam/classTables';
import { makePaper } from '../server/exam/paper';
import { examRoutes } from '../server/exam/routes';
import { Receipts, receiptRoutes } from '../server/receipts';
import { answerRequestErrors, forwardAsyncErrors } from '../server/requestErrors';
import { authRateLimiter, generalApiRateLimiter } from '../server/security';
import { local } from './examBackends';

async function serve(app: express.Express) {
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    call: async (path: string, body?: unknown, headers: Record<string, string> = {}) => {
      const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: res.status, body: await res.json() };
    },
    stop: () => new Promise((r) => server.close(r)),
  };
}
const count = async (n: number, what: () => Promise<{ status: number }>) => {
  const got: Record<number, number> = {};
  for (let i = 0; i < n; i++) { const { status } = await what(); got[status] = (got[status] ?? 0) + 1; }
  return got;
};

test('a school that opens the same paper from one address is not turned away', async () => {
  const app = express();
  app.use('/api', generalApiRateLimiter);
  app.use('/api', (_q, r) => void r.json({}));
  const s = await serve(app);
  for (const path of ['/api/exams/x/about', '/api/exams/x/mine/y', '/api/homework/x']) assert.deepEqual(await count(300, () => s.call(path)), { 200: 300 }, path);
  assert.deepEqual(await count(300, () => s.call('/api/exams/x/start', {})), { 200: 300 });
  // Everything else keeps its limit, also what only looks alike.
  assert.deepEqual(await count(200, () => s.call('/api/exams/x/marking')), { 200: 180, 429: 20 });
  await s.stop();
});

test('a staff room can sign in; guessing cannot go on', async () => {
  const app = express();
  app.use(express.json());
  app.post('/login', authRateLimiter, (q, r) => void r.status(q.body.ok ? 200 : 401).json({}));
  const s = await serve(app);
  assert.deepEqual(await count(60, () => s.call('/login', { ok: true })), { 200: 60 });
  assert.deepEqual(await count(30, () => s.call('/login', { ok: false })), { 401: 20, 429: 10 });
  assert.equal((await s.call('/login', { ok: true })).status, 429);
  await s.stop();
});

test('an answer is confirmed only when it is written where it stays', async () => {
  let up = true;
  const tables = local();
  const store = new ClassExams(() => { if (up) return tables; throw new DatabaseAway('not here now'); });
  const paper = (await store.create('ROOM1', makePaper('C-2358', 11, 'Γ')!, { title: 'Φυσική', timed: true, markers: 1 }))!;
  const app = express();
  app.use(express.json());
  forwardAsyncErrors(app);
  examRoutes(app, {
    store, read: async () => null, begun: () => [], isRoomTeacher: (q) => q.headers['x-teacher'] === '1', sameSecret: (a, b) => Boolean(a) && a === b, shareTokenFrom: (q) => String(q.query.s ?? ''),
    studentIdFor: () => 'stu', seen: () => {}, aiLimit: (_q, _s, next) => next(),
    gate: { given: async () => null, approved: async () => { throw new Error('not here'); } },
  });
  app.use(answerRequestErrors);
  const s = await serve(app);
  const at = (path: string) => `/api/exams/${paper.id}${path}?s=${encodeURIComponent(paper.shareToken)}`;
  const { sheetId, sheetKey, sheet, safe } = (await s.call(at('/start'), { name: 'Άννα' })).body;
  assert.equal(safe, true);
  const item = sheet.view.questions[0].items.find((i: { kind: string }) => i.kind === 'number').id as string;
  const send = (body: unknown) => s.call(at(`/mine/${sheetId}`), body, { 'x-sheet-key': sheetKey });
  const teacher = { 'x-teacher': '1' };

  up = false;
  const log = console.error;
  console.error = () => {};
  // 503: the pages keep what was written and send it again.
  assert.equal((await s.call(at('/start'), { name: 'Άννα' })).status, 503);
  assert.equal((await send({ edits: { [item]: { v: '5', ago: 0 } } })).status, 503);
  assert.equal((await send({ handIn: true, edits: { [item]: { v: '6', ago: 0 } } })).status, 503);
  assert.equal((await s.call('/api/rooms/ROOM1/exams', { subject: 'C-2358', seed: 5, scope: 'Γ' }, teacher)).status, 503);
  console.error = log;
  up = true;
  assert.equal((await s.call(at('/start'), { name: 'Άννα' })).body.sheetId, sheetId, 'the same sheet');
  assert.equal((await send({ edits: { [item]: { v: '5', ago: 0 } } })).body.kept, true);
  const first = (await send({ handIn: true, edits: { [item]: { v: '6', ago: 0 } } })).body;
  const again = (await send({ handIn: true, edits: { [item]: { v: '7', ago: 0 } } })).body;
  assert.equal(again.safe, true);
  assert.equal(again.sheet.handedAt, first.sheet.handedAt, 'handing in twice is handing in once');
  assert.equal(again.sheet.answers[item], '6');
  const marks = Object.fromEntries((await s.call(`/api/exams/${paper.id}/marking`, undefined, teacher)).body.sheets[0].result.marks.map((m: { id: string }) => [m.id, 1]));
  for (const [path, body] of [[`/api/exams/${paper.id}/marking/${sheetId}`, { by: marks, done: true }], [`/api/exams/${paper.id}/sheets/${sheetId}/collect`, {}], ['/api/rooms/ROOM1/exams', { subject: 'C-2358', seed: 5, scope: 'Γ' }]] as const) {
    const r = await s.call(path, body, teacher);
    assert.ok(r.status < 300 && r.body.safe === true, path);
  }
  await s.stop();
});

test('a receipt is good until the copy is there, also at the server that comes next', async () => {
  let up = false, taking = false;
  const cloud = { whenUploaded: async () => up, latest: async () => {}, takingOver: () => taking };
  const shared = new DatabaseSync(':memory:'); // stands for the copy that both servers see
  const old = new Receipts(cloud, shared, 'old');
  const { receipt } = await old.saved();
  assert.equal(receipt, 'old');
  assert.equal(await old.state(receipt!, 0), 'waiting');
  up = true;
  assert.deepEqual(await old.saved(), { safe: true });
  assert.equal(await old.state(receipt!), 'safe');

  const next = new Receipts(cloud, shared, 'next');
  taking = true;
  assert.equal(await next.state(receipt!, 0), 'waiting', 'the old server may still be copying');
  taking = false;
  assert.equal(await next.state(receipt!), 'unknown', 'it stopped without a word');
  up = false;
  assert.equal(await old.end(), false, 'it says nothing while something is missing');
  assert.equal(await next.state(receipt!), 'unknown');
  up = true;
  assert.equal(await old.end(), true);
  assert.equal(await next.state(receipt!), 'safe');

  const app = express();
  receiptRoutes(app, next);
  const s = await serve(app);
  assert.deepEqual((await s.call('/api/saved/next')).body, { state: 'safe' });
  assert.deepEqual((await s.call('/api/saved/other')).body, { state: 'unknown' });
  await s.stop();
});
