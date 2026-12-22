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
