/** The trial in schools: goals that don't move, whole classes and never one student, and no conclusion from two lessons. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { difference, MEASURES, resultsOf, RULES, type PilotDesk, type PilotOverview, type PilotReport, type Targets } from '../shared/pilot';

// The classrooms open the app's database: never the project's own.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-pilot-'));
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
after(async () => {
  (await import('../server/db')).luminaDb.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const GOALS = Object.fromEntries(MEASURES.map((m) => [m, RULES[m].target])) as Targets;
const report = (o: Partial<PilotReport> = {}): PilotReport => ({ id: 'r', at: 1, stopped: false, lost: 0, again: 'yes', students: 10, answered: 9, ideas: { asked: 30, before: 10, after: 20 }, ...o });
const of = (rows: PilotReport[]) => Object.fromEntries(resultsOf(rows, GOALS).map((r) => [r.measure, r]));

test('nothing is concluded from too few lessons', () => {
  for (const r of resultsOf([], GOALS)) assert.deepEqual([r.value, r.met], [null, null]);
  const two = of([report(), report()]);
  assert.equal(two.clean.value, 100);
  assert.deepEqual([two.clean.met, two.lost.met, two.again.met, two.answered.met, two.better.met], [null, null, null, null, null]);
  assert.equal(two.lessons.met, false);
});

test('each number is counted over the lessons that have it', () => {
  const r = of([
    report({ lost: 0 }), report({ lost: 2, again: 'changes' }), report({ lost: 30, stopped: true, again: 'no' }),
    // Without questions and without a ready lesson it says nothing about those two.
    report({ lost: 4, answered: undefined, ideas: undefined }),
  ]);
  assert.deepEqual([r.lessons.value, r.clean.value, r.lost.value, r.again.value], [4, 75, 3, 50]);
  assert.deepEqual([r.clean.met, r.lost.met, r.again.met], [false, true, false]);
  assert.deepEqual([r.answered.of, r.answered.value, r.answered.met], [3, 90, true]);
  assert.deepEqual([r.better.of, r.better.value, r.better.met], [3, 33, true]);
  // A big class weighs more than a small one.
  assert.equal(of([report({ students: 30, answered: 0 }), report({ students: 10, answered: 10 })]).answered.value, 25);
  assert.equal(of([report({ ideas: { asked: 10, before: 8, after: 5 } })]).better.value, -30);
});

test('two classes: how much more the one went up', () => {
  const c = (before: number, after_: number) => ({ n: 12, before, after: after_ });
  assert.equal(difference({ with: c(40, 62.5), without: c(45, 60), sameTeacher: true, at: 1 }), 7.5);
  assert.equal(difference({ with: c(50, 50), without: c(40, 60), sameTeacher: true, at: 1 }), -20);
});

test('what a classroom says of its lesson: counts, only of today, and only of five or more', async () => {
  const { numbersOf, lessonOf, LESSON_SPAN } = await import('../server/pilot/numbers');
  const { LESSONS, lessonQuiz, openLesson } = await import('../server/lessons/index');
  const now = Date.parse('2026-12-24T18:00:00Z'), lesson = LESSONS[0], { plan } = openLesson(lesson, 'p');
  const quizzes = lesson.parts.flatMap((p) => { const q = lessonQuiz(plan, p.key, null); return q ? [{ ...q, createdAt: now - 1000 }] : []; });
  const pupil = (i: number, o = {}) => ({ clientId: `c${i}`, studentId: `s${i}`, name: `Μαθητής ${i}`, pulse: 'following' as const, online: false, joinedAt: now - 5000, lastActiveAt: now - 1000, ...o });
  // Before the teaching everybody is wrong, after it everybody is right.
  const answersOf = (n: number) => (id: string) => { const q = quizzes.find((x) => x.id === id)!, first = q === quizzes[0]; return Array.from({ length: n }, (_, i) => ({ clientId: `c${i}`, studentId: `s${i}`, studentName: 'Άννα', answers: q.questions.map((x) => (first ? (x.correctIndex + 1) % 4 : x.correctIndex)), score: 0, total: 3, submittedAt: now })) as never[]; };
  const room = (n: number, startedAt = now - 40 * 60_000) => ({ code: 'ABCDEF', students: [...Array.from({ length: n }, (_, i) => pupil(i)), pupil(99, { lastActiveAt: now - LESSON_SPAN - 1 })], artifacts: quizzes, lessonPlan: { ...plan, run: { at: 6, startedAt, endsAt: now } } }) as never;
  assert.deepEqual(numbersOf(room(6), answersOf(6), now), { students: 6, answered: 6, ready: lesson.id, ideas: { asked: 18, before: 0, after: 18 } });
  assert.deepEqual(numbersOf(room(4), answersOf(4), now), { students: 4, ready: lesson.id });
  assert.deepEqual(numbersOf(room(6, now - LESSON_SPAN - 1), () => [], now), { students: 6, answered: 0 });
  assert.equal(JSON.stringify(numbersOf(room(6), answersOf(6), now)).includes('Άννα'), false);
  // The same lesson reported twice is one lesson; tomorrow's is another.
  assert.equal(lessonOf(room(6), now), `ABCDEF:${plan.id}`);
  assert.notEqual(lessonOf({ code: 'ABCDEF' }, now), lessonOf({ code: 'ABCDEF' }, now + 24 * 3600_000));
});

test('from the invitation to the result', async () => {
  const { pilotRoutes } = await import('../server/pilot/routes');
  const { PilotStore } = await import('../server/pilot/store');
  const { roomManager } = await import('../server/roomManager');
  const { isRoomTeacher } = await import('../server/access');
  const { Receipts } = await import('../server/receipts');
  const db = new DatabaseSync(':memory:'), app = express();
  app.use(express.json());
  app.use((req, _res, next) => { const u = req.headers['x-user']; (req as unknown as { authUser: unknown }).authUser = u ? { id: u } : null; next(); });
  pilotRoutes(app, { store: new PilotStore(db), isRoomTeacher, receipts: new Receipts({ whenUploaded: async () => true, latest: async () => {}, takingOver: () => false }, new DatabaseSync(':memory:')) });
  const server = app.listen(0), base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async <T = Record<string, unknown>>(url: string, o: { user?: string; method?: string; body?: unknown; teacher?: string } = {}) => {
    const res = await fetch(base + url, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(o.user ? { 'x-user': o.user } : {}), ...(o.teacher ? { 'x-teacher-token': o.teacher } : {}) }, ...(o.body ? { body: JSON.stringify(o.body) } : {}) });
    return { status: res.status, body: (await res.json()) as T };
  };
  const was = process.env.OWNER_ACCOUNT;
  try {
    process.env.OWNER_ACCOUNT = 'usr-1';
    for (const [url, method] of [['/api/pilot', 'GET'], ['/api/pilot/sites', 'POST'], ['/api/pilot/sites/x', 'PATCH'], ['/api/pilot/sites/x', 'DELETE']]) {
      assert.equal((await call(url, { method })).status, 401);
      assert.equal((await call(url, { method, user: 'usr-2' })).status, 403);
    }
    const make = (o = {}) => call('/api/pilot/sites', { user: 'usr-1', body: { name: 'Φροντιστήριο Α', weeks: 4, targets: GOALS, ...o } });
    for (const bad of [{ name: ' ' }, { weeks: 0 }, { targets: { ...GOALS, clean: 101 } }, { targets: { lessons: 4 } }, { targets: { ...GOALS, lost: null } }]) assert.equal((await make(bad)).status, 400);
    assert.equal((await make()).status, 201);
    const owned = async () => (await call<PilotOverview>('/api/pilot', { user: 'usr-1' })).body;
    const { token, site } = (await owned()).sites[0], s = `?s=${token}`;

    assert.equal((await call('/api/pilot/desk?s=wrong')).status, 404);
    const desk = await call<PilotDesk>(`/api/pilot/desk${s}`);
    assert.equal(JSON.stringify(desk.body).includes(token), false, 'the page does not repeat its key');

    const { room, teacherToken } = roomManager.createRoom({ title: 'Φυσική' }), url = `/api/rooms/${room.code}/pilot-report`;
    const said = { pilot: token, stopped: false, lost: 2, again: 'yes', note: '  Ωραία  ' };
    const send = (o = {}) => call<{ error?: string }>(url, { teacher: teacherToken, body: { ...said, ...o } });
    assert.equal((await send()).status, 409, 'not before the goals are agreed');
    assert.equal((await call(`/api/pilot/desk/agree${s}`, { body: { who: 'Μ. Π.', role: 'Διευθυντής' } })).status, 400, 'nor before the parents know');
    assert.equal((await call(`/api/pilot/desk/agree${s}`, { body: { who: 'Μ. Π.', role: 'Διευθυντής', informed: true } })).status, 200);
    await call(`/api/pilot/desk/agree${s}`, { body: { who: 'Άλλος', role: 'Άλλο', informed: true } });
    assert.equal((await owned()).sites[0].site.agreed!.who, 'Μ. Π.', 'agreed once');

    assert.equal((await call(url, { body: said })).status, 403, 'only from its own classroom');
    assert.equal((await send({ pilot: 'wrong' })).status, 404);
    for (const bad of [{ stopped: 'no' }, { lost: -1 }, { lost: '2' }, { again: 'maybe' }]) assert.equal((await send(bad)).status, 400);
    assert.deepEqual((await call(url, { teacher: teacherToken, body: { pilot: token, look: true } })).body, { numbers: { students: 0 }, school: 'Φροντιστήριο Α' });
    assert.equal((await owned()).sites[0].reports.length, 0, 'looking sends nothing');
    assert.equal((await send()).status, 201);
    assert.equal((await send({ lost: 5 })).status, 201);
    const [r, ...rest] = (await owned()).sites[0].reports;
    assert.deepEqual([rest.length, r.lost, r.note], [0, 5, 'Ωραία'], 'sent again, it takes the place of the first');
    assert.equal(JSON.stringify(db.prepare('SELECT * FROM pilot_reports').all()).includes(room.code), false, 'the code opens the classroom, so it is not kept');

    const c = { n: 12, before: 40, after: 60 };
    assert.equal((await call(`/api/pilot/desk/compare${s}`, { body: { with: c, without: { ...c, n: 4 } } })).status, 400);
    assert.equal((await call(`/api/pilot/desk/compare${s}`, { body: { with: c, without: { ...c, after: 50 }, sameTeacher: true } })).status, 200);
    assert.equal(difference((await owned()).sites[0].site.compare!), 10);

    // Whatever else is sent, the goals stay as they were agreed.
    await call(`/api/pilot/sites/${site.id}`, { user: 'usr-1', method: 'PATCH', body: { open: false, targets: { ...GOALS, lessons: 1 } } });
    assert.deepEqual((await owned()).sites[0].site.targets, GOALS);
    assert.equal((await send()).status, 409, 'closed');
    assert.equal((await call(`/api/pilot/desk${s}`)).status, 200, 'and can still be read');
    await call(`/api/pilot/sites/${site.id}`, { user: 'usr-1', method: 'DELETE' });
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM pilot_reports').get() as { n: number }).n, 0);
  } finally {
    if (was === undefined) delete process.env.OWNER_ACCOUNT; else process.env.OWNER_ACCOUNT = was;
    server.close();
  }
});
