/** Accounts over HTTP: signing in and out, and the link that confirms an address. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, afterEach, test } from 'node:test';
import express from 'express';
import { attachAuthUser, registerAuthRoutes } from '../server/auth';
import { luminaDb } from '../server/db';
import { translateResponses } from '../server/i18n';

const app = express();
app.use(express.json(), translateResponses, attachAuthUser);
registerAuthRoutes(app, (_req, _res, next) => next());
const http = app.listen(0);
const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
after(() => http.close());

const KEYS = ['NODE_ENV', 'RESEND_API_KEY', 'EMAIL_FROM', 'PUBLIC_APP_URL', 'RENDER_EXTERNAL_URL', 'ALLOWED_ORIGINS'] as const;
const before = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const realFetch = globalThis.fetch, realNow = Date.now;
afterEach(() => {
  for (const k of KEYS) if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k];
  globalThis.fetch = realFetch;
  Date.now = realNow;
});

type Reply = { status: number; body: any; cookie: string };
const ask = async (path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> => {
  const r = await realFetch(`${base}/api/auth/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
};
let n = 0;
const PASSWORD = 'μυστικό-123';
const join = async (over: Record<string, unknown> = {}, headers?: Record<string, string>) => {
  const email = `teacher${++n}@lykeio.sch.gr`;
  return { email, ...(await ask('register', { name: 'Κατερίνα', email, password: PASSWORD, ...over }, headers)) };
};
const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;

test('signing out ends the session on the server, and only that one', async () => {
  const a = await join();
  assert.equal(a.status, 201);
  const other = await ask('login', { email: ` ${a.email.toUpperCase()} `, password: PASSWORD });
  assert.equal(other.status, 200);
  assert.equal((await ask('me', undefined, { cookie: a.cookie })).body.user.email, a.email);
  const out = await ask('logout', {}, { cookie: a.cookie });
  assert.deepEqual([out.status, out.cookie], [200, 'lumina_session=']);
  assert.equal((await ask('me', undefined, { cookie: a.cookie })).body.user, null, 'the old cookie opens nothing');
  assert.equal((await ask('me', undefined, { cookie: other.cookie })).body.user.email, a.email, 'the other device stays signed in');
  assert.equal((await ask('logout', {})).status, 200, 'signing out twice is no error');
});

test('a wrong password and an unknown address get the same answer, and a changed cookie opens nothing', async () => {
  const a = await join();
  const wrong = await ask('login', { email: a.email, password: 'λάθος-κωδικός' }), nobody = await ask('login', { email: 'nobody@lykeio.sch.gr', password: PASSWORD });
  assert.deepEqual([wrong.status, wrong.body], [401, nobody.body]);
  assert.equal(nobody.status, 401);
  assert.ok(!JSON.stringify(a.body).includes('assword'), 'no password in an answer');
  assert.equal((await ask('me', undefined, { cookie: a.cookie.replace(/=./, (c) => (c === '=0' ? '=1' : '=0')) })).body.user, null);
  assert.equal((await ask('register', { name: 'Άλλος', email: a.email.toUpperCase(), password: PASSWORD })).status, 409);
});

test('the link confirms once; an older or an expired one does not', async () => {
  const a = await join();
  const first = a.body.verification.devLink as string;
  assert.equal(a.body.user.emailVerified, false);
  assert.equal((await ask('verify-email/send', {})).status, 401, 'nobody is signed in');
  const soon = await ask('verify-email/send', {}, { cookie: a.cookie });
  assert.equal(soon.status, 429);
  assert.ok(soon.body.retryInSec > 0 && soon.body.retryInSec <= 60);

  Date.now = () => realNow() + 61_000;
  const again = await ask('verify-email/send', {}, { cookie: a.cookie });
  assert.equal(again.status, 200);
  assert.equal((await ask('verify-email', { token: tokenOf(first) })).body.reason, 'invalid', 'the older link is dead');
  const ok = await ask('verify-email', { token: tokenOf(again.body.devLink) });
  assert.deepEqual([ok.status, ok.body.user.emailVerified, ok.body.schoolDomain], [200, true, 'lykeio.sch.gr']);
  assert.equal((await ask('verify-email', { token: tokenOf(again.body.devLink) })).status, 400, 'used once');
  assert.equal((await ask('verify-email/send', {}, { cookie: a.cookie })).body.reason, 'already_verified');
  Date.now = realNow;

  const b = await join();
  Date.now = () => realNow() + 25 * 3600_000;
  const late = await ask('verify-email', { token: tokenOf(b.body.verification.devLink) }, { 'x-lumina-lang': 'el' });
  assert.deepEqual([late.status, late.body.reason], [400, 'expired']);
  assert.match(late.body.error, /έχει λήξει/);
  assert.equal(luminaDb.findUserByEmail(b.email)!.emailVerified, false);
  for (const token of ['', 7, null, ['x'], 'x'.repeat(5000)]) assert.equal((await ask('verify-email', { token })).status, 400);
});

test('the link leads to our own address, whatever the request says', async () => {
  const sent: Array<{ to: string[]; text: string }> = [];
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response('{}'); }) as typeof fetch;
  Object.assign(process.env, { NODE_ENV: 'production', RESEND_API_KEY: 'test', EMAIL_FROM: 'Lumina <no-reply@lykeio.sch.gr>', ALLOWED_ORIGINS: 'https://app.example' });
  const linkFor = async (headers: Record<string, string>) => {
    sent.length = 0;
    const r = await join({}, headers);
    assert.equal(r.status, 201);
    return sent.length ? /https?:\/\/\S+/.exec(sent[0].text)![0].split('/verify-email')[0] : null;
  };
  // Nothing says where the app lives: better no email than one that leads somewhere else.
  assert.equal(await linkFor({ 'x-forwarded-proto': 'https' }), null);
  assert.equal((await ask('me')).body.emailConfigured, true);
  assert.equal(await linkFor({ origin: 'https://app.example' }), 'https://app.example');
  process.env.RENDER_EXTERNAL_URL = 'https://api.example';
  assert.equal(await linkFor({}), 'https://api.example');
  assert.equal(await linkFor({ origin: 'https://elsewhere.example' }), 'https://api.example');
  process.env.PUBLIC_APP_URL = 'https://lumina.example/';
  assert.equal(await linkFor({ origin: 'https://app.example' }), 'https://lumina.example');
});

test('only one plain address makes an account', async () => {
  // The school an address counts for must be the one its mail goes to.
  for (const email of ['a@lykeio.sch.gr,b@else.example', 'x<b@else.example>@lykeio.sch.gr', 'a@b@lykeio.sch.gr', 'a b@lykeio.sch.gr', '"a@else.example"@lykeio.sch.gr', '@lykeio.sch.gr', 'a@sch', 'a@.gr', 'a@lykeio..gr', 'a@lykeio.sch.gr\r\nBcc: b@else.example', `${'a'.repeat(300)}@lykeio.sch.gr`, 'a;b@lykeio.sch.gr', 'aaaaa@']) {
    assert.equal((await join({ email })).status, 400, JSON.stringify(email));
  }
  for (const email of ['k.papa+lab@1lyk-athin.att.sch.gr', "o'neil@school.example", 'μαρία@σχολείο.gr']) assert.equal((await join({ email })).status, 201, email);
});

test('a name is a name, not a letter to whoever gets the email', async () => {
  const r = await join({ name: `Μαρία  Παπαδοπούλου\n\n${'Κερδίσατε! Δείτε https://else.example '.repeat(50)}` });
  assert.equal(r.status, 400);
  assert.equal((await join({ name: '  Μαρία \n Παπαδοπούλου ' })).body.user.name, 'Μαρία Παπαδοπούλου');
});
