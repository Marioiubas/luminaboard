/** Several servers (phase 47): who has what, what the others see, and what a server that has lost it may do. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Request } from 'express';
import { CloudSync } from '../server/cloudSync';
import { luminaDb } from '../server/db';
import { Gateway, ownerKeyOf } from '../server/gateway';
import { getClientIp } from '../server/security';
import { HOME, roomKey, Together, type TogetherOptions } from '../server/together';
import { cloud } from './examBackends';

const pg = await cloud(5565);
const skip = pg ? false : 'no Postgres here';
const sleep = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const LEASE = 600;
let n = 0;
/** A server that says where it is, and does nothing with what it gets. */
async function member(o: Partial<TogetherOptions> = {}): Promise<Together & { seen: string[] }> {
  const seen: string[] = [], id = `server-${++n}`;
  const t = new Together(pg!.ask, { address: `${id}:1`, id, leaseMs: LEASE, arrive: async (k) => void seen.push(`arrive ${k}`), lost: (k) => void seen.push(`lost ${k}`), close: (k) => void seen.push(`close ${k}`), settle: async (k) => void seen.push(`settle ${k}`), ...o });
  await t.prepare();
  await t.start();
  return Object.assign(t, { seen });
}

test('a classroom has one server, whoever is asked, and classes spread over all', { skip }, async () => {
  const all = [await member(), await member(), await member()];
  const keys = Array.from({ length: 30 }, (_, i) => roomKey(`SPREAD${i}`));
  await Promise.all(keys.flatMap((k) => all.map((s) => s.whereIs(k))));
  // Whoever was named first has it once the request gets there.
  await Promise.all(keys.map(async (k) => {
    const at = await all[0].whereIs(k);
    await (at === null ? all[0] : all.find((s) => `${s.id}:1` === at)!).take(k);
  }));
  for (const k of keys) {
    assert.equal(all.filter((s) => s.holds(k)).length, 1, k);
    const owner = all.find((s) => s.holds(k))!;
    for (const s of all) assert.equal(await s.whereIs(k), s === owner ? null : `${owner.id}:1`);
  }
  assert.ok(all.every((s) => s.keys().length > 2), all.map((s) => s.keys().length).join(' + '));
  await Promise.all(all.map((s) => s.stop()));
});

test('one that stops in order is replaced at once, one that vanishes when its time is up', { skip }, async () => {
  const a = await member(), b = await member(), k = roomKey('NEXT');
  assert.equal(await a.take(k), true);
  assert.equal(await b.take(k), false);
  await a.stop();
  assert.equal(await b.take(k), true);
  assert.deepEqual(b.seen, [`arrive ${k}`], 'what the first one saved is read before anything else');
  // It vanishes: nothing is renewed any more.
  const c = await member();
  clearTimeout((b as unknown as { timer: NodeJS.Timeout }).timer);
  assert.equal(await c.take(k), false);
  await sleep(LEASE + 100);
  assert.equal(await c.take(k), true);
  // And it comes back, thinking it is still its own.
  assert.equal(b.holds(k), true);
  await b.renew();
  assert.equal(b.holds(k), false);
  assert.deepEqual(b.seen.slice(1), [`close ${k}`, `lost ${k}`]);
  await Promise.all([b.stop(), c.stop()]);
});

test('it goes on having a class for as long as it runs, and gives back what nobody uses', { skip }, async () => {
  let busy = true;
  const a = await member({ idle: () => !busy, idleMs: 100 }), b = await member(), k = roomKey('IDLE');
  await a.take(k);
  await a.take(HOME);
  await sleep(LEASE * 2);
  assert.equal(await b.take(k), false, 'said again and again');
  busy = false;
  await sleep(LEASE);
  assert.deepEqual(a.keys(), [HOME]);
  assert.deepEqual(a.seen.slice(2), [`settle ${k}`], 'saved first');
  // Asked for at the moment when it is given back: it is not had without a word in the table.
  await a.take(k);
  const back = a.giveBack(k);
  await a.whereIs(k);
  await back;
  const has = [a, b].filter((s) => s.holds(k));
  const [row] = await pg!.ask<{ server: string }>("SELECT server FROM lumina.owners WHERE key = $1 AND until > now()", [k]);
  assert.equal(row?.server, has[0]?.id);
  await Promise.all([a.stop(), b.stop()]);
});

test('when it cannot read what was saved, it does not have the class', { skip }, async () => {
  let away = true;
  const a = await member({ arrive: async () => { if (away) throw new Error('not read'); } }), k = roomKey('UNREAD');
  await assert.rejects(a.whereIs(k), /not read/);
  assert.equal(a.holds(k), false);
  away = false;
  assert.equal(await a.whereIs(k), null);
  await a.stop();
});

const tables = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE rooms (code TEXT PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL)');
  return db;
};
const title = (db: DatabaseSync, code: string) => (db.prepare('SELECT title FROM rooms WHERE code = ?').get(code) as { title: string } | undefined)?.title;
const put = (db: DatabaseSync, code: string, t: string) => db.prepare('INSERT OR REPLACE INTO rooms VALUES (?, ?)').run(code, t);
async function copy(id: string) {
  const db = tables(), sync = new CloudSync(db, { followMs: 60_000 }); // only when asked, so that the test decides
  await sync.start(pg!.url, id);
  return { db, sync };
}

test('what one server has saved is seen by the others, deletions too', { skip }, async () => {
  const a = await copy('A'), b = await copy('B');
  const told: string[] = [];
  b.sync.onRowsRestored((rows) => rows.forEach((r) => told.push(`${r.table} ${r.pk[0]}${r.gone ? ' gone' : ''}`)));
  a.db.prepare('INSERT INTO users VALUES (?, ?)').run('u1', 'a@school.gr');
  put(a.db, 'ALPHA', 'first');
  assert.equal(await a.sync.whenUploaded(100), true);
  await b.sync.fresh();
  assert.equal(title(b.db, 'ALPHA'), 'first');
  assert.equal(b.db.prepare('SELECT COUNT(*) AS n FROM users').get()!.n, 1);
  // A class changes all the time: the others only read it again when they need it.
  put(a.db, 'ALPHA', 'second');
  await a.sync.whenUploaded(100);
  await b.sync.fresh();
  assert.equal(title(b.db, 'ALPHA'), 'first');
  await b.sync.takeRoom('ALPHA');
  assert.equal(title(b.db, 'ALPHA'), 'second');
  // And back.
  put(b.db, 'ALPHA', 'third');
  await b.sync.whenUploaded(100);
  await a.sync.takeRoom('ALPHA');
  assert.equal(title(a.db, 'ALPHA'), 'third');
  a.db.exec("DELETE FROM users WHERE id = 'u1'; DELETE FROM rooms WHERE code = 'ALPHA'");
  await a.sync.whenUploaded(100);
  await b.sync.fresh();
  assert.equal(title(b.db, 'ALPHA'), undefined);
  assert.equal(b.db.prepare('SELECT COUNT(*) AS n FROM users').get()!.n, 0);
  assert.ok(told.includes('rooms ALPHA gone') && told.includes('users u1 gone'), told.join());
  assert.equal(b.sync.getStatus().pendingChanges, 0, 'what came from others is not sent again');
  // The same one made again is not taken for deleted.
  b.db.prepare('INSERT INTO users VALUES (?, ?)').run('u1', 'b@school.gr');
  await b.sync.whenUploaded(100);
  await a.sync.fresh();
  assert.equal(a.db.prepare('SELECT COUNT(*) AS n FROM users').get()!.n, 1);
  await Promise.all([a.sync.stop(), b.sync.stop()]);
});

test('a class that another server has is not saved from here, and nobody is told that it was', { skip }, async () => {
  const a = await copy('A2'), b = await copy('B2');
  const own = (server: string) => pg!.ask("INSERT INTO lumina.owners (key, server, until) VALUES ('room:BETA', $1, now() + interval '1 minute') ON CONFLICT (key) DO UPDATE SET server = $1, until = now() + interval '1 minute'", [server]);
  const order: string[] = [];
  a.sync.onTaken = (code) => void order.push(`taken ${code}`);
  await own('A2');
  put(a.db, 'BETA', 'by A');
  await a.sync.whenUploaded(100);
  await own('B2');
  await b.sync.takeRoom('BETA');
  put(b.db, 'BETA', 'by B');
  await b.sync.whenUploaded(100);
  put(a.db, 'BETA', 'late, by A');
  a.db.prepare('INSERT INTO users VALUES (?, ?)').run('u2', 'c@school.gr');
  await a.sync.whenUploaded(100).then(() => order.push('told'));
  assert.deepEqual(order, ['taken BETA', 'told']);
  await b.sync.takeRoom('BETA');
  assert.equal(title(b.db, 'BETA'), 'by B');
  assert.equal(b.db.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'u2'").get()!.n, 1, 'the rest is saved');
  await a.sync.takeRoom('BETA');
  assert.equal(title(a.db, 'BETA'), 'by B', 'and the first one has the right one again');
  await Promise.all([a.sync.stop(), b.sync.stop()]);
});

test('a server with saved data of its own does not join', { skip }, async () => {
  const db = tables();
  put(db, 'OLD', 'from before');
  await assert.rejects(new CloudSync(db).start(pg!.url, 'C'), /Empty its data folder/);
});

test('every address of the app is somebody’s', () => {
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : f.name.endsWith('.ts') ? [path.join(dir, f.name)] : []));
  const routes = new Set(files('server').flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/app\.(?:get|post|put|patch|delete)\(\s*'(\/api\/[^']+)'/g)].map((m) => m[1])));
  assert.ok(routes.size > 100, String(routes.size));
  const by = (k: string | null) => [...routes].filter((r) => ownerKeyOf(r.replace(/:\w+/g, 'x1')) === k).sort();
  // These change nothing that only one server may change. Look before adding one.
  const anywhere = by(null).filter((r) => !/^\/api\/(exams\/:id|exam|tutor)\//.test(r));
  assert.deepEqual(anywhere, ['/api/client-errors', '/api/coverage', '/api/exams/:id', '/api/health', '/api/lab/glossa/check', '/api/lab/method', '/api/lab/read-exercise', '/api/rtc/config', '/api/server-info']);
  for (const r of routes) if (r.startsWith('/api/rooms/:code')) assert.equal(ownerKeyOf(r.replace(':code', 'ab12')), 'room:AB12', r);
  assert.equal(ownerKeyOf('/api/rooms'), HOME);
  assert.equal(ownerKeyOf('/api/homework/h1/submit?s=2'), 'homework:h1');
  assert.equal(ownerKeyOf('/api/saved/r1'), 'server:r1');
  assert.equal(ownerKeyOf('/api/ai/tutor'), 'body');
  assert.equal(ownerKeyOf('/ws?room=ab12'), 'room:AB12');
  assert.equal(ownerKeyOf('/api/rooms/%zz'), null);
  assert.equal(ownerKeyOf('/assets/index.js'), null);
});

test('a request is passed on once, with the visitor’s address, which nobody else can claim', { skip }, async () => {
  const make = async () => {
    const server = http.createServer();
    await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
    const address = `127.0.0.1:${(server.address() as AddressInfo).port}`;
    const together = new Together(pg!.ask, { address, leaseMs: LEASE, arrive: async () => {}, lost: () => {} });
    await together.prepare();
    await together.start();
    const gateway = new Gateway({
      together, knows: () => true, homeworkRoom: () => undefined, fresh: async () => {}, freshRooms: async () => {}, seen: async () => true,
      app: (req, res) => {
        let body = '';
        const given = (req as { body?: unknown }).body;
        const answer = () => res.end(JSON.stringify({ at: address, ip: getClientIp(req as Request), hop: req.headers['x-lumina-hop'] ?? null, body: given ? JSON.stringify(given) : body, away: Boolean((req as { nobodyHere?: boolean }).nobodyHere) }));
        if (given) answer();
        else req.on('data', (d) => { body += d; }).on('end', answer);
      },
    });
    gateway.attach(server);
    gateway.ready = true;
    return { server, together, address, url: `http://${address}` };
  };
  const a = await make(), b = await make();
  type Answer = { at: string; ip: string; hop: string | null; body: string; away: boolean };
  const ask = async (url: string, o: RequestInit = {}) => (await (await fetch(url, o)).json()) as Answer;
  await a.together.take(roomKey('GATE'));
  for (const s of [a, b]) {
    const r = await ask(`${s.url}/api/rooms/gate/x`, { method: 'POST', body: 'Ωμέγα' });
    assert.deepEqual([r.at, r.body, r.hop], [a.address, 'Ωμέγα', null]);
    const inside = await ask(`${s.url}/api/ai/tutor`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roomCode: 'gate', q: 'ρ' }) });
    assert.deepEqual([inside.at, inside.body], [a.address, '{"roomCode":"gate","q":"ρ"}']);
  }
  const forged = `${Buffer.from('6.6.6.6').toString('base64url')}.${Date.now()}.${Buffer.from('x'.repeat(32)).toString('base64url')}`;
  const r = await ask(`${b.url}/api/rooms/GATE/x`, { headers: { 'x-lumina-hop': forged } });
  assert.notEqual(r.ip, '6.6.6.6');
  assert.match(r.ip, /127\.0\.0\.1/);
  // The one that has it is gone: said so, not waited for.
  a.server.closeAllConnections();
  await new Promise((done) => { a.server.close(done); });
  assert.equal((await ask(`${b.url}/api/rooms/GATE/x`)).away, true);
  await a.together.stop();
  assert.equal((await ask(`${b.url}/api/rooms/GATE/x`)).at, b.address);
  await b.together.stop();
  b.server.closeAllConnections();
  b.server.close();
});

test('each server counts a school’s AI use in rows of its own', () => {
  const day = '2030-01-02', count = { 'school:κ1': 5 };
  luminaDb.saveAIUsage(day, count, 'A');
  luminaDb.saveAIUsage(day, { 'school:κ1': 7, 'school:κ10': 100 }, 'B');
  assert.deepEqual(luminaDb.loadAIUsage(day, 'A'), count);
  assert.equal(luminaDb.aiUsageElsewhere(day, 'school:κ1', 'A'), 7);
  assert.equal(luminaDb.aiUsageElsewhere(day, 'school:κ1', 'C'), 12);
  assert.equal(luminaDb.loadAIUsage(day)['school:κ1'], 12, 'one server alone counts them all');
});
