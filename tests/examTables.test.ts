/** Class papers written straight to a real Postgres: several servers, lost answers, a database that goes away. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ClassExams, MAX_SHEETS } from '../server/exam/classStore';
import { CloudTables, DatabaseAway, LocalTables, type ExamTables } from '../server/exam/classTables';
import { makePaper } from '../server/exam/paper';
import type { Direct } from '../server/photos';
import { cloud } from './examBackends';

const db = await cloud(5562);
const skip = db ? false : 'no Postgres on this machine';
const made = makePaper('C-2358', 11, 'Γ')!;
const numbers = Object.keys(made.keys).filter((id) => made.keys[id].key.k !== 'truth' && made.keys[id].key.k !== 'choice');
const all = Object.keys(made.keys);
const exams = (t: ExamTables) => new ClassExams(() => t);
const give = async (store: ClassExams, room: string, o: { auto?: boolean } = {}) => (await store.paper((await store.create(room, made, { title: 'Φυσική', timed: true, markers: 2, ...o }))!.id))!;

test('two servers at the same moment: every answer stays, and handing in ends the writing', { skip }, async () => {
  const [a, b] = [exams(db!.server()), exams(db!.server())];
  const p = await give(a, 'TWO');
  const r = await a.start(p, 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const id = r.sheet.id;
  assert.ok(numbers.length >= 1 && all.length >= 4);
  const kept = await Promise.all(all.map((item, i) => (i % 2 ? a : b).keep(p, id, undefined, { [item]: { v: made.keys[item].key.k === 'truth' ? [0] : made.keys[item].key.k === 'choice' ? 0 : `v${i}`, ago: 0 } })));
  assert.ok(kept.every((k) => k.kept));
  assert.equal(Object.keys((await a.handIn(p, id, undefined, {}))!.answers).length, all.length, 'nobody wrote over anybody');
  assert.equal((await b.keep(p, id, undefined, { [all[0]]: { v: 'late', ago: 0 } })).kept, false, 'the other server knows at once');
  // Three markers' worth of marks at the same moment, and a decision on the paper from each server.
  const by = Object.fromEntries((await b.desk(p, 1)).sheets[0].result.marks.map((m) => [m.id, 0]));
  await Promise.all([a.mark(p, 1, id, { by, done: true }), b.mark(p, 2, id, { by, done: true }), a.update(p.id, { open: false }), b.update(p.id, { released: true })]);
  const now = (await a.list('TWO'))[0];
  assert.deepEqual([now.open, now.released, now.sheets[0].final.state], [false, true, 'done']);
});

test('one student on two servers has one sheet; a class starts at once and nobody shares a number', { skip }, async () => {
  const [a, b] = [exams(db!.server()), exams(db!.server())];
  const p = await give(a, 'START');
  const same = await Promise.all(Array.from({ length: 6 }, (_, i) => (i % 2 ? a : b).start(p, 'Άννα', 'stu-a')));
  assert.equal(new Set(same.map((x) => ('sheet' in x ? x.sheet.id : ''))).size, 1);
  const many = await Promise.all(Array.from({ length: 60 }, (_, i) => (i % 2 ? a : b).start(p, `Μ${i}`, `stu-${i}`)));
  assert.ok(many.every((x) => 'sheet' in x));
  const sheets = (await b.list('START'))[0].sheets;
  assert.deepEqual([sheets.length, new Set(sheets.map((s) => s.no)).size], [61, 61]);
  assert.ok(MAX_SHEETS >= 61);
  await a.remove(p.id);
  assert.deepEqual(await b.start(p, 'Νίκος', 'stu-n'), { error: 'closed' }, 'the paper is gone');
  assert.equal((await b.keep(p, sheets[0].id, {})).sheet, undefined);
  assert.deepEqual(await db!.ask('SELECT 1 FROM lumina.exam_sheets WHERE paper_id = $1', [p.id]), []);
});

test('an answer of the database that is lost on the way changes nothing', { skip }, async () => {
  let lose = 0;
  const flaky: Direct = async (sql, params) => {
    const rows = await db!.ask(sql, params);
    if (/^(?:INSERT|UPDATE|SELECT lumina\.add)/.test(sql) && lose-- > 0) throw Object.assign(new Error('Connection terminated unexpectedly'), { code: 'ECONNRESET' });
    return rows as never;
  };
  const store = exams(new CloudTables(flaky));
  lose = 1;
  const p = await give(store, 'LOST');
  assert.equal((await store.list('LOST')).length, 1);
  lose = 1;
  const r = await store.start(p, 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  lose = 1;
  assert.equal((await store.keep(p, r.sheet.id, undefined, { [numbers[0]]: { v: 'a\u0000β', ago: 0 } })).kept, true);
  lose = 1;
  const handed = (await store.handIn(p, r.sheet.id, undefined, {}))!;
  const [s] = (await store.list('LOST'))[0].sheets;
  assert.equal(s.handedAt, handed.handedAt, 'handed in once');
  assert.equal(handed.answers[numbers[0]], 'a\u0000β');
});

test('a name or a link that Postgres does not take is no error', { skip }, async () => {
  const store = exams(db!.server());
  const p = await give(store, 'ODD');
  const r = await store.start(p, 'Μα\0ρία \ud800', 'stu-1');
  assert.ok('sheet' in r);
  assert.equal(await store.paper('no\0such'), undefined);
  assert.equal(await store.byKey(p, 'no\0such', 'x', () => true), undefined);
  assert.equal((await store.list('ODD'))[0].sheets.length, 1);
});

test('what is known already is not read again', { skip }, async () => {
  let bytes = 0;
  const store = exams(new CloudTables(async (sql, params) => {
    const rows = await db!.ask(sql, params);
    bytes += JSON.stringify(rows).length;
    return rows as never;
  }));
  const p = await give(store, 'BYTES');
  const r = await store.start(p, 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const save = async (v: string) => { const row = (await store.paper(p.id))!; await store.byKey(row, r.sheet.id, r.sheet.key, (x, y) => x === y); await store.keep(row, r.sheet.id, undefined, { [numbers[0]]: { v, ago: 0 } }); };
  await save('α'.repeat(5000));
  bytes = 0;
  await save('β'.repeat(5000));
  assert.ok(bytes < 1500, `${bytes} bytes for one save`);
  // Another server's change is seen all the same.
  await exams(db!.server()).keep(p, r.sheet.id, undefined, { [numbers[0]]: { v: 'γ', ago: 0 } });
  assert.equal((await store.byKey(p, r.sheet.id, r.sheet.key, () => true))!.answers[numbers[0]], 'γ');
});

test('a classroom has a limit, for papers and for group work apart', { skip }, async () => {
  const t = db!.server();
  const row = await give(exams(t), 'LIMIT');
  assert.equal(await t.addPaper({ ...row, id: 'l2' }, 1), false);
  assert.equal(await t.addPaper({ ...row, id: 'l3', auto: true }, 1), true);
  assert.equal(await t.addPaper({ ...row, id: 'l4', auto: true }, 1), false);
  assert.equal((await t.papers(['LIMIT'])).length, 2);
});

test('the limit holds when two servers add at the same moment', { skip }, async () => {
  const [a, b] = [db!.server(), db!.server()];
  const row = await give(exams(a), 'RUSH');
  await b.papers(['RUSH']);
  const added = await Promise.all(Array.from({ length: 24 }, (_, i) => (i % 2 ? a : b).addPaper({ ...row, id: `rush-${i}` }, 5)));
  assert.equal(added.filter(Boolean).length, 4);
  assert.equal((await a.papers(['RUSH'])).length, 5);
  assert.equal(await a.addPaper(row, 5), true, 'the same paper sent once more is there');
});

test('papers of this server’s own file move whole, once, and leave nothing behind', { skip }, async () => {
  const old = new LocalTables(new DatabaseSync(':memory:'));
  let at = 1_000_000_000_000;
  const before = new ClassExams(() => old, () => (at += 1000));
  const p = await give(before, 'MOVE');
  for (const n of ['Μαρία', 'Νίκος']) { const r = await before.start(p, n, `stu-${n}`); assert.ok('sheet' in r); await before.handIn(p, r.sheet.id, {}); }
  const was = await before.list('MOVE');
  const t = db!.server(old);
  assert.equal(await t.moveOld(), 1);
  assert.deepEqual(await exams(t).list('MOVE'), was);
  assert.deepEqual(old.all(), { papers: [], sheets: [] });
  assert.equal(await t.moveOld(), 0);
});

test('while the database is away nothing is confirmed, and it goes on when it is back', { skip }, async () => {
  const t = db!.server(undefined, 600);
  const store = exams(t);
  const p = await give(store, 'AWAY');
  const r = await store.start(p, 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const write = (v: string, s = store) => s.keep(p, r.sheet.id, undefined, { [numbers[0]]: { v, ago: 0 } });
  await write('1');
  db!.stop();
  await assert.rejects(write('2'), DatabaseAway);
  // Somebody more patient does not notice.
  const patient = write('3', exams(db!.server(undefined, 20_000)));
  await new Promise((ok) => setTimeout(ok, 300));
  db!.start();
  assert.equal((await patient).kept, true);
  assert.equal((await store.byKey(p, r.sheet.id, r.sheet.key, () => true))!.answers[numbers[0]], '3');
});
