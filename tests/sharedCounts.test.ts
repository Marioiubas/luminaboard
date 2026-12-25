/** Limits on requests when several servers run, counted in a real Postgres. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import express from 'express';
import { generalApiRateLimiter, shareCounts } from '../server/security';
import { SharedCounts } from '../server/sharedCounts';
import { cloud } from './examBackends';

const db = await cloud(5564);
const skip = db ? false : 'no Postgres on this machine';
after(() => shareCounts(null));
const server = (secret = 's') => new SharedCounts(db!.ask, () => secret, 3000);

test('three servers at the same moment let through as many as one', { skip }, async () => {
  const all = [server(), server(), server()];
  await Promise.all(all.map((s) => s.take('warm', 1, 1000)));
  const hits = await Promise.all(Array.from({ length: 45 }, (_, i) => all[i % 3].take('user:1', 10, 60_000)));
  assert.equal(hits.filter((h) => h!.allowed).length, 10);
  assert.ok(hits.every((h) => h!.resetAt > Date.now() && h!.resetAt <= Date.now() + 60_500));
  assert.equal((await all[0].take('user:2', 10, 60_000))!.remaining, 9, 'somebody else has their own');
  assert.equal(await all[1].seen('user:2'), 1);
  assert.equal(await all[1].seen('nobody'), 0);
});
test('a window ends, and what is kept names nobody', { skip }, async () => {
  const s = server();
  await s.take('ip:10.1.2.3', 1, 150);
  assert.equal((await s.take('ip:10.1.2.3', 1, 150))!.allowed, false);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await s.take('ip:10.1.2.3', 1, 150))!.allowed, true);
  assert.doesNotMatch(JSON.stringify(await db!.ask('SELECT * FROM lumina.request_counts', [])), /10\.1\.2\.3|user/);
});
test('requests at another server count here; without the database this server counts alone', { skip }, async () => {
  const before = process.env.API_RATE_LIMIT_PER_MIN;
  process.env.API_RATE_LIMIT_PER_MIN = '20';
  const app = express();
  app.use('/api', generalApiRateLimiter);
  app.get('/api/x', (_q, r) => void r.json({}));
  const http = app.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const get = async () => fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}/api/x`);
  const other = server();
  for (let i = 0; i < 18; i++) await other.take('api:ip:127.0.0.1', 20, 60_000);
  shareCounts(server());
  const seen = [await get(), await get(), await get()].map((r) => r.status);
  assert.deepEqual(seen, [200, 200, 429]);
  let asked = 0;
  shareCounts(new SharedCounts(() => { asked += 1; return new Promise(() => {}); }, () => 's', 50));
  const at = Date.now();
  assert.deepEqual([(await get()).status, (await get()).status, (await get()).status], [200, 200, 200]);
  assert.ok(Date.now() - at < 1000 && asked === 1, 'only one of them waited');
  http.close();
  if (before === undefined) delete process.env.API_RATE_LIMIT_PER_MIN; else process.env.API_RATE_LIMIT_PER_MIN = before;
});
