/** Who AI requests are counted for: a class behind one school address, a visitor, an account. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { contextForRequest, resetAIUsageForTests, setAIUsageStore, getAIUsage } from '../server/aiContext';
import { failAI } from '../server/ai/failure';
import { runConfiguredJsonAI } from '../server/ai/providerRunner';
import { aiRateLimiter, setAIContextResolver } from '../server/security';

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.post('/ask', aiRateLimiter, async (req, res) => {
  try {
    for (let i = 0; i < (req.body.calls ?? 1); i += 1) await runConfiguredJsonAI({ systemPrompt: '', userPrompt: '', memory: false, fast: true, geminiKey: req.body.geminiKey, anthropicKey: req.body.anthropicKey });
    res.json({ ok: true });
  } catch (err) { failAI(res, 'test', err); }
});
let server: http.Server, url = '';
const real = globalThis.fetch, env = { ...process.env };
/** The keys the providers were asked with. */
let asked: string[] = [];
before(async () => {
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'site', AI_RATE_LIMIT_PER_MIN: '10', AI_DAILY_QUOTA_PER_IP: '3', AI_DAILY_UNITS_PER_SCHOOL: '40' });
  delete process.env.GEMINI_API_KEY;
  setAIUsageStore({ load: () => ({}), save: () => undefined });
  resetAIUsageForTests();
  setAIContextResolver((req) => contextForRequest(req, req.ip ?? '', req.body.room ? { code: req.body.room, ownerUserId: req.body.room === 'NOBODY' ? null : 'teacher' } : undefined));
  globalThis.fetch = (async (to: string, init: RequestInit) => {
    if (String(to).startsWith('http://127')) return real(to, init);
    const h = init.headers as Record<string, string>;
    if (String(to).includes('googleapis')) { asked.push('gemini'); return Response.json({ error: { message: 'boom' } }, { status: 500 }); }
    asked.push(h.Authorization.replace('Bearer ', ''));
    return Response.json({ content: [{ type: 'text', text: '{"a":1}' }] });
  }) as typeof fetch;
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/ask`;
});
after(() => { globalThis.fetch = real; process.env = env; server.close(); });
const ask = async (ip: string, body: object = {}) => {
  const r = await real(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });
  return { status: r.status, error: ((await r.json()) as { error?: string }).error };
};

test('a class is counted by itself, not by the address of its school', async () => {
  const ip = '10.0.0.1';
  for (let i = 0; i < 3; i += 1) assert.equal((await ask(ip)).status, 200);
  const shut = await ask(ip);
  assert.equal(shut.status, 429);
  assert.match(shut.error!, /used up for this connection/);
  // Same address: two classes with a teacher's account, each with its own allowance, four times as large.
  for (const room of ['AAA', 'BBB']) for (let i = 0; i < 6; i += 1) assert.equal((await ask(ip, { room })).status, 200, room);
  // A classroom of nobody gives nothing more.
  assert.equal((await ask(ip, { room: 'NOBODY' })).status, 429);
});

test('its allowance ends too, and the school of its teacher pays', async () => {
  const before = getAIUsage('user:teacher', '').used;
  let last = { status: 0, error: '' as string | undefined };
  for (let i = 0; i < 13; i += 1) last = await ask(`10.0.1.${i}`, { room: 'CCC' });
  assert.equal(last.status, 429);
  assert.match(last.error!, /This class has used/);
  assert.equal(getAIUsage('user:teacher', '').used - before, 12);
});

test('a key that does not work does not lead to calls that nobody counts', async () => {
  const ip = '10.0.0.2';
  asked = [];
  for (let i = 0; i < 3; i += 1) assert.equal((await ask(ip, { geminiKey: 'made up' })).status, 200);
  assert.deepEqual(asked.slice(0, 2), ['gemini', 'site']);
  assert.equal((await ask(ip, { geminiKey: 'made up' })).status, 429);
  assert.equal((await ask(ip)).status, 429);
  // Their own key that is used costs the site nothing.
  asked = [];
  assert.equal((await ask(ip, { anthropicKey: 'theirs' })).status, 200);
  assert.deepEqual(asked, ['theirs']);
});

test('one request is counted once, however many calls it needs', async () => {
  const ip = '10.0.0.3';
  for (let i = 0; i < 3; i += 1) assert.equal((await ask(ip, { calls: 3 })).status, 200);
  assert.equal((await ask(ip)).status, 429);
});
