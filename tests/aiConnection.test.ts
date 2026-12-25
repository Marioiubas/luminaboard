/** The way to the AI provider breaks now and then: one more try, inside the same time, and never a server error. */
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { aiFailure, NO_ANSWER } from '../server/ai/failure';
import { runConfiguredJsonAI } from '../server/ai/providerRunner';

const real = globalThis.fetch, warn = console.warn;
let left: Array<(signal?: AbortSignal | null) => Response | Promise<Response>> = [], calls = 0, log = '';
beforeEach(() => {
  calls = 0; log = '';
  console.warn = (...x: unknown[]) => { log += `${x.join(' ')}\n`; };
  globalThis.fetch = (async (_to: string, init: RequestInit) => { calls += 1; return left.shift()!(init.signal); }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = real; console.warn = warn; });

const lost = (code = 'ECONNRESET') => (): Response => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); };
const page = (status: number, body: string) => () => new Response(body, { status });
const cut = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"content":')); c.error(Object.assign(new TypeError('terminated'), { cause: { code: 'UND_ERR_SOCKET' } })); } }));
const good = page(200, JSON.stringify({ content: [{ type: 'text', text: '{"reply":"ναι"}' }], candidates: [{ content: { parts: [{ text: '{"reply":"ναι"}' }] } }] }));
const ask = (provider: 'anthropic' | 'gemini', extra = {}) => runConfiguredJsonAI({ provider, anthropicKey: 'own-key', geminiKey: 'own-key', memory: false, systemPrompt: 's', userPrompt: 'u', ...extra });

for (const provider of ['anthropic', 'gemini'] as const) test(`${provider}: a lost connection, a cut reply and trouble on their side are asked once more`, async () => {
  for (const [name, first] of Object.entries({ lost: lost(), cut, page: page(502, '<html>Bad gateway</html>'), busy: page(529, '{"error":{"message":"Overloaded"}}'), short: page(200, '{"content":[') })) {
    left = [first, good]; calls = 0;
    assert.deepEqual((await ask(provider))?.raw, { reply: 'ναι' }, name);
    assert.equal(calls, 2, name);
  }
  assert.match(log, /ECONNRESET/);
  assert.match(log, /UND_ERR_SOCKET/);
});

test('twice is enough, and a person reads that Lumina did not answer', async () => {
  left = [lost('ENOTFOUND'), lost('ENOTFOUND'), good];
  const err = await ask('anthropic').then(() => null, (e: unknown) => e);
  assert.equal(calls, 2);
  assert.deepEqual(aiFailure(err, 'x'), { status: 502, error: NO_ANSWER });
  assert.match((err as Error).message, /ENOTFOUND/);
});

test('when the other provider is ready, it answers at once instead of a second try', async () => {
  left = [lost(), good];
  const r = await runConfiguredJsonAI({ provider: 'auto', anthropicKey: 'own-key', geminiKey: 'own-key', memory: false, systemPrompt: 's', userPrompt: 'u' });
  assert.match(r!.providerUsed, /Claude/);
  assert.equal(calls, 2);
});

test('what will not change is not asked again: a refused request, too many requests, a refused key', async () => {
  for (const status of [400, 401, 404, 429]) {
    left = [page(status, '{"error":{"message":"no"}}'), good]; calls = 0;
    await assert.rejects(ask('anthropic'));
    assert.equal(calls, 1, String(status));
  }
});

test('no second try without the time for it, and a cancelled request stays cancelled', async () => {
  left = [lost(), good];
  await assert.rejects(ask('anthropic', { timeoutMs: 900 }));
  assert.equal(calls, 1);

  const waits = (signal?: AbortSignal | null) => new Promise<Response>((_, no) => signal!.addEventListener('abort', () => no(signal!.reason)));
  left = [waits, good]; calls = 0;
  const awake = setTimeout(() => {}, 5000); // the timer of a signal does not keep the test alive
  const slow = await ask('anthropic', { timeoutMs: 60 }).then(() => null, (e: unknown) => e);
  clearTimeout(awake);
  assert.deepEqual([calls, aiFailure(slow).status], [1, 504]);

  // Cancelled between the two tries.
  const stop = new AbortController();
  left = [lost(), good]; calls = 0;
  setTimeout(() => stop.abort(new DOMException('Cancelled', 'AbortError')), 50);
  await assert.rejects(ask('anthropic', { signal: stop.signal }), { name: 'AbortError' });
  assert.equal(calls, 1);
});
