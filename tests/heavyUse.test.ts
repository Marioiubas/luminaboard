/** Phase 43: a school is one address, and «handed in» holds whatever happens to the server next. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import express from 'express';
import { ClassExams } from '../server/exam/classStore';
import { makePaper } from '../server/exam/paper';
import { examRoutes } from '../server/exam/routes';
import { authRateLimiter, generalApiRateLimiter } from '../server/security';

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

test('an answer is confirmed only when it is in the copy that outlives the server', async () => {
  let up = true;
  const asked: string[] = [];
  const store = new ClassExams(new DatabaseSync(':memory:'));
  const paper = store.create('ROOM1', makePaper('C-2358', 11, 'Γ')!, { title: 'Φυσική', timed: true, markers: 1 })!;
  const app = express();
  app.use(express.json());
  examRoutes(app, {
    store, read: async () => null, begun: () => [], isRoomTeacher: () => false, sameSecret: (a, b) => Boolean(a) && a === b, shareTokenFrom: (q) => String(q.query.s ?? ''),
    studentIdFor: () => 'stu', seen: () => {}, aiLimit: (_q, _s, next) => next(),
    cloud: { whenUploaded: async () => up, latest: async (table, id) => void asked.push(`${table}/${id}`) },
  });
  const s = await serve(app);
  const at = (path: string) => `/api/exams/${paper.id}${path}?s=${encodeURIComponent(paper.shareToken)}`;
  const { sheetId, sheetKey, sheet } = (await s.call(at('/start'), { name: 'Άννα' })).body;
  const item = sheet.view.questions[0].items.find((i: { kind: string }) => i.kind === 'number').id as string;
  const send = async (body: unknown) => (await s.call(at(`/mine/${sheetId}`), body, { 'x-sheet-key': sheetKey })).body;

  up = false;
  const late = await send({ edits: { [item]: { v: '5', ago: 0 } } });
  assert.equal(late.kept, false, 'the page keeps it and sends it again');
  assert.equal(late.sheet.answers[item], '5');
  assert.ok(asked.includes(`exam_sheets/${sheetId}`), 'first what the server before this one saved');
  const first = await send({ handIn: true, edits: { [item]: { v: '6', ago: 0 } } });
  assert.equal(first.safe, false);
  assert.ok(first.sheet.handedAt);
  up = true;
  const again = await send({ handIn: true, edits: { [item]: { v: '7', ago: 0 } } });
  assert.equal(again.safe, true);
  assert.equal(again.sheet.handedAt, first.sheet.handedAt, 'handing in twice is handing in once');
  assert.equal(again.sheet.answers[item], '6');
  await s.stop();
});
