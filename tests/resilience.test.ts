/** Data safety: cloud restore, retention, keep-alive, exit tickets. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import type pg from 'pg';
import { CloudSync, type CloudSyncOptions } from '../server/cloudSync';
import { buildExitTicket, exitTicketQuestion } from '../server/exitTicket';
import { applyRetention, homeworkPseudonyms } from '../server/retention';
import { OrgStore } from '../server/orgs';
import { isOriginAllowed } from '../server/security';
import { KeepAlive, PING_EVERY_MS, PONG_WAIT_MS, REST_AFTER_MS } from '../shared/keepAlive';
import { splitOptions } from '../shared/optionList';
import type { QuestionBankItem, QuizSubmission, RoomState } from '../shared/types';

/** Just enough of Postgres for the statements CloudSync sends. */
class FakeCloud {
  rows = new Map<string, { tbl: string; pk: string; data: Buffer; at: number }>();
  down = false;
  clock = 1000;
  now = () => new Date(this.clock).toISOString();
  query = async (sql: string, params: unknown[] = []) => {
    if (this.down) throw new Error('cloud unreachable');
    if (/SELECT now\(\)/.test(sql)) return { rows: [{ now: this.now() }] };
    if (/SELECT COUNT/.test(sql)) return { rows: [{ cnt: String(this.rows.size) }] };
    if (/^\s*SELECT tbl, pk, data/.test(sql)) {
      let out = [...this.rows.values()];
      if (/WHERE tbl = \$1 AND pk = \$2/.test(sql)) return { rows: out.filter((r) => r.tbl === params[0] && r.pk === params[1]) };
      const rest = [...params] as string[];
      if (/updated_at >=/.test(sql)) {
        const since = Date.parse(rest.shift()!) - 30_000;
        out = out.filter((r) => r.at >= since);
      }
      if (/\(tbl, pk\) >/.test(sql)) out = out.filter((r) => r.tbl > rest[0] || (r.tbl === rest[0] && r.pk > rest[1]));
      out.sort((a, b) => (a.tbl === b.tbl ? (a.pk < b.pk ? -1 : 1) : a.tbl < b.tbl ? -1 : 1));
      return { rows: out.slice(0, 200).map((r) => ({ ...r, at: new Date(r.at).toISOString() })) };
    }
    if (/INSERT INTO/.test(sql)) {
      for (let i = 0; i < params.length; i += 3) {
        const [tbl, pk, data] = params.slice(i, i + 3) as [string, string, Buffer];
        this.rows.set(`${tbl}|${pk}`, { tbl, pk, data, at: this.clock });
      }
    }
    if (/DELETE FROM/.test(sql)) this.rows.delete(`${params[0]}|${params[1]}`);
    return { rows: [] };
  };
  pool = () =>
    ({
      on: () => {},
      end: async () => {},
      query: this.query,
      connect: async () => {
        if (this.down) throw new Error('cloud unreachable');
        return { query: this.query, release: () => {} };
      },
    }) as unknown as pg.Pool;
}

function localDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE rooms (code TEXT PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL)');
  return db;
}
const put = (db: DatabaseSync, code: string, title: string) => db.prepare('INSERT OR REPLACE INTO rooms VALUES (?, ?)').run(code, title);
const title = (db: DatabaseSync, code: string) => (db.prepare('SELECT title FROM rooms WHERE code = ?').get(code) as { title: string } | undefined)?.title;
const quick: Omit<CloudSyncOptions, 'createPool'> = { startupBudgetMs: 0, restoreRetryMs: 10 };
const sync = (db: DatabaseSync, cloud: FakeCloud) => new CloudSync(db, { ...quick, createPool: cloud.pool });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), 'condition not reached in time');
};

async function seeded(cloud: FakeCloud, rooms: Record<string, string>): Promise<void> {
  const db = localDb();
  const s = sync(db, cloud);
  await s.start('postgres://x');
  for (const [c, t] of Object.entries(rooms)) put(db, c, t);
  await s.flush();
  await s.stop();
}

test('cloud down at startup: the restore is retried, and nothing is uploaded before it', async () => {
  const cloud = new FakeCloud();
  await seeded(cloud, { A: 'Κινηματική', B: 'Τριγωνομετρία' });
  cloud.down = true;

  const db = localDb();
  const s = sync(db, cloud);
  const arrived: string[] = [];
  s.onRowsRestored((rows) => rows.forEach((r) => arrived.push(String(r.pk[0]))));
  await s.start('postgres://x');
  assert.equal(s.restorePending, true);
  put(db, 'C', 'made while loading');
  await s.flush(50);
  assert.equal(s.getStatus().pendingChanges, 1, 'waits for the restore');

  cloud.down = false;
  await until(() => !s.restorePending);
  assert.equal(title(db, 'A'), 'Κινηματική');
  assert.deepEqual(arrived.sort(), ['A', 'B']);
  await s.flush();
  assert.equal(cloud.rows.size, 3, 'the old rows and the new one');
  assert.equal(s.getStatus().pendingChanges, 0, 'restored rows are not uploaded again');
  await s.stop();
});

test('an account made again while loading gives way to the real one', async () => {
  const cloud = new FakeCloud();
  const first = localDb();
  const s1 = sync(first, cloud);
  await s1.start('postgres://x');
  first.prepare('INSERT INTO users VALUES (?, ?)').run('u-real', 'a@school.gr');
  await s1.flush();
  await s1.stop();
  cloud.down = true;
  const db = localDb();
  const s = sync(db, cloud);
  await s.start('postgres://x');
  db.prepare('INSERT INTO users VALUES (?, ?)').run('u-new', 'a@school.gr');
  cloud.down = false;
  await until(() => !s.restorePending);
  await s.flush();
  assert.deepEqual((db.prepare('SELECT id FROM users').all() as Array<{ id: string }>).map((r) => r.id), ['u-real']);
  assert.deepEqual([...cloud.rows.values()].map((r) => r.pk), ['["u-real"]']);
  await s.stop();
});

test('a row about to be changed is first taken as the old server left it', async () => {
  const cloud = new FakeCloud();
  await seeded(cloud, { A: 'before', B: 'before' });
  const oldDb = localDb();
  const oldServer = sync(oldDb, cloud);
  await oldServer.start('postgres://x');
  const db = localDb();
  const s = sync(db, cloud);
  await s.start('postgres://x');
  put(oldDb, 'A', 'saved during the deploy');
  put(oldDb, 'B', 'saved during the deploy');
  put(oldDb, 'N', 'made during the deploy');
  await oldServer.flush();

  await s.latest('rooms', 'A');
  await s.latest('rooms', 'N');
  assert.equal(title(db, 'A'), 'saved during the deploy');
  assert.equal(title(db, 'N'), 'made during the deploy');
  assert.equal(s.getStatus().pendingChanges, 0, 'nothing goes back up');
  put(db, 'B', 'changed here');
  await s.latest('rooms', 'B');
  assert.equal(title(db, 'B'), 'changed here');
  cloud.down = true;
  await s.latest('rooms', 'A'); // no cloud: the student's answer is taken all the same
  await oldServer.stop();
  await s.stop();
});

test('waiting for the cloud copy ends, with a no, when it takes too long', async () => {
  const cloud = new FakeCloud();
  const db = localDb();
  const s = sync(db, cloud);
  await s.start('postgres://x');
  cloud.down = true;
  put(db, 'A', 'handed in');
  assert.equal(await s.whenUploaded(20), false);
  cloud.down = false;
  const waiting = s.whenUploaded(5000);
  await s.flush();
  assert.equal(await waiting, true);
  assert.equal(await s.whenUploaded(20), true, 'nothing is owed any more');
  await s.stop();
});

test('a new server takes what the old one saved late, but never over its own changes', async () => {
  const cloud = new FakeCloud();
  await seeded(cloud, { A: 'before', B: 'before', C: 'before' });
  const oldDb = localDb();
  const oldServer = sync(oldDb, cloud);
  await oldServer.start('postgres://x');
  const db = localDb();
  const s = sync(db, cloud);
  await s.start('postgres://x');

  put(db, 'B', 'new server');
  await s.flush();
  put(db, 'C', 'new server, not uploaded yet');
  cloud.clock += 500;
  put(oldDb, 'A', 'last stroke on the old server');
  put(oldDb, 'B', 'old server');
  put(oldDb, 'C', 'old server');
  await oldServer.flush();

  assert.equal(await s.catchUp(), 1);
  assert.equal(title(db, 'A'), 'last stroke on the old server');
  assert.equal(title(db, 'B'), 'new server');
  assert.equal(title(db, 'C'), 'new server, not uploaded yet');
  assert.equal(await s.catchUp(), 0, 'the same row is not taken twice');
  await oldServer.stop();
  await s.stop();
});

test('retention also replaces names on questions and names with stray spaces', () => {
  const state = {
    code: 'AAAAAA',
    language: 'el',
    students: [{ clientId: 'c1', name: 'Ελένη ', joinedAt: 1 }],
    questions: [
      { id: 'q1', authorName: 'Πέτρος', anonymous: false, text: '?' },
      { id: 'q2', authorName: 'Anonymous', anonymous: true, text: '?' },
    ],
    pages: [],
  } as unknown as RoomState;
  const out = applyRetention(state, new Map<string, Map<string, QuizSubmission>>(), 5);
  assert.equal(out.state.students[0].name, 'Μαθητής 1');
  assert.deepEqual(out.state.questions.map((q) => q.authorName), ['Μαθητής 2', 'Anonymous']);
  const rename = homeworkPseudonyms(out.names, [], 'el');
  assert.equal(rename('ελένη'), 'Μαθητής 1', 'matched like the gradebook does');
  assert.equal(rename('Μαθητής 1'), 'Μαθητής 1');
});

const bank = (over: Partial<QuestionBankItem>): QuestionBankItem => ({
  id: 'b1', courseId: null, subject: 'Φυσική', topic: 'Βολές', prompt: 'Πόσο;', type: 'mcq',
  options: ['1', '2', '3'], correctIndex: 1, sampleAnswer: '2', explanation: '', sourceKind: 'manual', createdAt: 1, ...over,
});

test('exit tickets use only questions with choices and a known answer', () => {
  assert.equal(exitTicketQuestion(bank({}))?.correctIndex, 1);
  const cut = exitTicketQuestion(bank({ options: ['a', 'b', 'c', 'd', 'e'], correctIndex: 4 }))!;
  assert.equal(cut.options[cut.correctIndex], 'e', 'a fifth option that is correct is kept');
  assert.equal(exitTicketQuestion(bank({ correctIndex: undefined, sampleAnswer: '3' }))?.correctIndex, 2);
  assert.equal(exitTicketQuestion(bank({ correctIndex: undefined, sampleAnswer: 'x' })), null, 'no guess');
  assert.equal(exitTicketQuestion(bank({ type: 'short', options: undefined })), null);
  assert.equal(buildExitTicket([bank({ options: [] })], { subject: 'Φυσική' }), null);
  assert.equal(buildExitTicket([bank({})], { subject: 'Φυσική', language: 'el' })?.title, 'Ερωτήσεις εξόδου — Φυσική');
});

test('answer options keep Greek decimals and question marks whole', () => {
  assert.deepEqual(splitOptions('Ναι, Όχι,Δεν ξέρω'), ['Ναι', 'Όχι', 'Δεν ξέρω']);
  assert.deepEqual(splitOptions('3,5 m/s, 4,5 m/s'), ['3,5 m/s', '4,5 m/s']);
  assert.deepEqual(splitOptions('1,2,3,4'), ['1', '2', '3', '4']);
  assert.deepEqual(splitOptions('0,5 | 1,5 | |x|'), ['0,5', '1,5', '|x|']);
  assert.deepEqual(splitOptions('Γιατί; Πώς;, Πότε;'), ['Γιατί; Πώς;', 'Πότε;']);
});

test('creating a school is all or nothing', () => {
  const db = new DatabaseSync(':memory:');
  const store = new OrgStore(db);
  db.exec("CREATE TRIGGER boom BEFORE INSERT ON org_members BEGIN SELECT RAISE(ABORT, 'disk'); END");
  assert.throws(() => store.create('u1', 'Λύκειο'));
  assert.equal(store.listOrgs().length, 0, 'no school without an owner');
  db.exec('DROP TRIGGER boom');
  assert.equal(store.create('u1', 'Λύκειο').role, 'owner');
});

test('keep-alive pings, notices a dead socket, and rests in a forgotten tab', () => {
  let now = 0;
  const k = new KeepAlive(() => now);
  now = PING_EVERY_MS;
  assert.equal(k.step(false), 'ping');
  now += PONG_WAIT_MS + 1;
  assert.equal(k.step(false), 'none', 'a server that never answered pings is not called dead');
  now += PING_EVERY_MS;
  assert.equal(k.step(false), 'ping');
  k.heard('pong');
  now += PING_EVERY_MS;
  assert.equal(k.step(false), 'ping');
  now += PONG_WAIT_MS + 1;
  assert.equal(k.step(false), 'dead');

  k.opened();
  now += REST_AFTER_MS;
  assert.equal(k.step(false), 'ping', 'a visible tab never rests');
  assert.equal(k.resting(true), true);
  k.used();
  assert.equal(k.resting(true), false);
});

test('an allowlist for other sites does not lock out the server’s own pages', () => {
  const before = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://app.example';
  try {
    assert.equal(isOriginAllowed('https://api.example', 'api.example'), true);
    assert.equal(isOriginAllowed('https://app.example', 'api.example'), true);
    assert.equal(isOriginAllowed('https://evil.example', 'api.example'), false);
    assert.equal(isOriginAllowed('https://api.example.evil.example', 'api.example'), false);
  } finally {
    if (before === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = before;
  }
});

test('a change counts as stored only once it is in the cloud copy', async () => {
  const cloud = new FakeCloud();
  const db = localDb();
  const s = sync(db, cloud);
  assert.equal(await s.whenUploaded(), true, 'no cloud copy: nothing to wait for');
  await s.start('postgres://x');
  assert.equal(await s.whenUploaded(), true, 'nothing pending');

  cloud.down = true;
  put(db, 'A', 'offline');
  let stored: boolean | undefined;
  void s.whenUploaded().then((ok) => (stored = ok));
  await s.flush(50);
  assert.equal(stored, undefined, 'not while the cloud is unreachable');
  cloud.down = false;
  await s.flush();
  await until(() => stored === true);
  assert.equal(cloud.rows.has('rooms|["A"]'), true);

  cloud.down = true;
  put(db, 'B', 'too late');
  const last = s.whenUploaded();
  await s.stop();
  assert.equal(await last, false, 'the server stopped first: the sender keeps it');
});
