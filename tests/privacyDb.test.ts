/**
 * Tests that use the app's real database, in a temporary folder. Everything from server/ is
 * imported inside the tests: a static import would open the project's own data/ folder before the
 * lines below run.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HomeworkSubmission, RoomState } from '../shared/types';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-test-'));
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
after(async () => {
  (await import('../server/db')).luminaDb.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('deleting an account removes its homework, answers and recaps', async () => {
  const { luminaDb } = await import('../server/db');
  const { roomManager } = await import('../server/roomManager');
  const mine = roomManager.createRoom({ title: 'Μου', ownerUserId: 'u1' }).room;
  const other = roomManager.createRoom({ title: 'Άλλου', ownerUserId: 'u2' }).room;
  const sheet = (id: string, homeworkId: string, studentName: string, submittedAt = 1) =>
    luminaDb.saveHomeworkSubmission({ id, homeworkId, studentName, submittedAt, answers: {}, score: 1, total: 2 } as unknown as HomeworkSubmission);
  for (const [id, room] of [['h1', mine], ['h2', other]] as const) {
    luminaDb.saveHomework({ id, roomCode: room.code, createdAt: 1, questions: [] } as never);
    sheet(`s-${id}`, id, 'Ελένη');
  }

  assert.deepEqual(roomManager.deleteOwner('u1'), [mine.code]);
  assert.equal(luminaDb.getHomework('h1'), undefined);
  assert.equal(luminaDb.listHomeworkSubmissions('h1').length, 0);
  assert.equal(roomManager.getRoom(mine.code), undefined);
  assert.equal(luminaDb.listHomeworkSubmissions('h2').length, 1, 'other teachers keep theirs');

  // Retention on answer sheets: the classroom's own replacement, else the next number; recent ones stay.
  sheet('s-b', 'h2', 'Νίκος', 2);
  sheet('s-c', 'h2', 'Μαρία', 900);
  luminaDb.pseudonymizeHomework(other.code, 500, 'el', new Map([['Ελένη', 'Μαθητής 4']]));
  const names = Object.fromEntries(luminaDb.listHomeworkSubmissions('h2').map((s) => [s.id, s.studentName]));
  assert.deepEqual(names, { 's-h2': 'Μαθητής 4', 's-b': 'Μαθητής 5', 's-c': 'Μαρία' });
});

test('the gradebook keeps a name that looks like a formula as text', async () => {
  const { buildGradebookCsv } = await import('../server/ai/recapEngine');
  const room = { students: [{ clientId: 'c', name: '=HYPERLINK("x")', pulse: 'ok' }], artifacts: [] } as unknown as RoomState;
  assert.match(buildGradebookCsv(room, {}, []), /"'=HYPERLINK\(""x""\)"/);
});

test('knowing the code is not enough to delete or copy a classroom', async () => {
  const { roomManager } = await import('../server/roomManager');
  const { mayManageRoom } = await import('../server/access');
  const as = (extra: object = {}) => ({ headers: {}, ...extra }) as never;
  const owned = roomManager.createRoom({ title: 'Με ιδιοκτήτη', ownerUserId: 'u9' });
  const loose = roomManager.createRoom({ title: 'Χωρίς ιδιοκτήτη' });
  const token = { headers: { 'x-teacher-token': loose.teacherToken } };
  const before = process.env.REQUIRE_AUTH;
  try {
    process.env.REQUIRE_AUTH = 'true';
    assert.equal(mayManageRoom(as({ authUser: { id: 'u9' } }), owned.room.code), true);
    assert.equal(mayManageRoom(as({ authUser: { id: 'u8' } }), owned.room.code), false);
    assert.equal(mayManageRoom(as({ authUser: { id: 'u8' } }), loose.room.code), false, 'a signed-in stranger');
    assert.equal(mayManageRoom(as(token), loose.room.code), true);

    // No accounts: an empty old classroom can be cleaned up, one with a class in it can't.
    process.env.REQUIRE_AUTH = 'false';
    assert.equal(mayManageRoom(as(), owned.room.code), false);
    assert.equal(mayManageRoom(as(), loose.room.code), true);
    loose.room.students.push({ clientId: 'c1', name: 'Άννα', pulse: 'following', online: true, joinedAt: 1, lastActiveAt: 1 });
    assert.equal(mayManageRoom(as(), loose.room.code), false);
    assert.equal(mayManageRoom(as(token), loose.room.code), true);
  } finally {
    if (before === undefined) delete process.env.REQUIRE_AUTH;
    else process.env.REQUIRE_AUTH = before;
  }
});

test('a garbled AI answer is asked for once more, a cut-off one is not', async () => {
  const { runConfiguredJsonAI } = await import('../server/ai/providerRunner');
  const realFetch = globalThis.fetch;
  const saved = { a: process.env.ANTHROPIC_API_KEY, g: process.env.GEMINI_API_KEY };
  process.env.ANTHROPIC_API_KEY = 'test-key';
  delete process.env.GEMINI_API_KEY;
  let calls = 0;
  const answer = (texts: string[], stop = 'end_turn') => {
    calls = 0;
    globalThis.fetch = (async () => {
      const text = texts[Math.min(calls++, texts.length - 1)];
      return new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: stop, usage: {} }), { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
  };
  const ask = () => runConfiguredJsonAI({ memory: false, systemPrompt: 's', userPrompt: 'u', maxTokens: 50, fast: true, timeoutMs: 5000 });
  try {
    answer(['{"a": "he said "no" twice"}', '{"a": 1}']);
    assert.deepEqual((await ask())?.raw, { a: 1 });
    assert.equal(calls, 2);
    answer(['{"a": "he said "no" twice"}']);
    await assert.rejects(ask, /valid JSON/);
    assert.equal(calls, 2, 'once more, not for ever');
    answer(['{"a": "unfinished'], 'max_tokens');
    await assert.rejects(ask, /cut off/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
    if (saved.a === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = saved.a;
    if (saved.g !== undefined) process.env.GEMINI_API_KEY = saved.g;
  }
});

test("a student's place belongs to the browser that took it", async () => {
  const { roomManager } = await import('../server/roomManager');
  const code = roomManager.createRoom({ title: 'Θέσεις' }).room.code;
  assert.equal(roomManager.claimSeat(code, 'c1', 'secret-one'), true);
  assert.equal(roomManager.claimSeat(code, 'c1', 'secret-one'), true, 'coming back after a drop');
  assert.equal(roomManager.claimSeat(code.toLowerCase(), 'c1', 'secret-two'), false);
  assert.equal(roomManager.claimSeat(code, 'c1', undefined), false);
  assert.equal(roomManager.claimSeat(code, 'c2', undefined), true, 'a tab opened before the update');
});

test('every table is there before the cloud copy starts', async () => {
  const { luminaDb } = await import('../server/db');
  const there = new Set((luminaDb.rawHandle().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((t) => t.name));
  const root = path.join(import.meta.dirname, '../server');
  const named = (fs.readdirSync(root, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.ts'))
    .flatMap((f) => [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/CREATE TABLE IF NOT EXISTS ([a-z]\w*) \(/g)].map((m) => m[1]));
  assert.ok(named.length > 15, `${named.length}`);
  assert.deepEqual(named.filter((n) => !there.has(n)), []);
});
