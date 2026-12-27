/** When the provider refuses the key of the site, it is said so, and not that Lumina did not answer. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AIKeyRejectedError, checkSiteKey, generateWithAnthropic } from '../server/ai/anthropicClient';
import { getEnvAIStatus } from '../server/ai/providerRunner';
import { translate } from '../server/i18n';

const realFetch = globalThis.fetch, realKey = process.env.ANTHROPIC_API_KEY, realError = console.error;
afterEach(() => { globalThis.fetch = realFetch; console.error = realError; if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = realKey; });
const answer = (status: number, body: unknown) => { globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as typeof fetch; };
const refused = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } };
const ask = (apiKey: string) => generateWithAnthropic({ apiKey, model: 'm', systemPrompt: 's', userPrompt: 'u' });

test('a refused key is known at the start and forgotten when one works', async () => {
  const said: string[] = [];
  console.error = (t: string) => { said.push(t); };
  process.env.ANTHROPIC_API_KEY = 'key-of-the-site';
  answer(401, refused);
  await assert.rejects(checkSiteKey(), AIKeyRejectedError);
  assert.equal(getEnvAIStatus().anthropicKeyRejected, true);
  await assert.rejects(ask('key-of-the-site'), /key of this site is not accepted/);
  assert.equal(said.length, 1, 'said once in the log');
  assert.ok(!said[0].includes('key-of-the-site'));
  assert.match(translate('el', 'Your AI key is not accepted. Check it in the AI settings.'), /κλειδί/);
  answer(200, { content: [{ type: 'text', text: '{"a":1}' }] });
  assert.deepEqual(await ask('key-of-the-site'), { a: 1 });
  assert.equal(getEnvAIStatus().anthropicKeyRejected, undefined);
});

test('a teacher’s own key that is refused says nothing about the site', async () => {
  process.env.ANTHROPIC_API_KEY = 'key-of-the-site';
  answer(401, refused);
  await assert.rejects(ask('mine'), /Your AI key is not accepted/);
  assert.equal(getEnvAIStatus().anthropicKeyRejected, undefined);
});

test('a declined request is told apart from an empty reply, and half a reply is not read', async () => {
  const ask = () => generateWithAnthropic({ apiKey: 'k', model: 'claude-haiku-5-5', systemPrompt: 's', userPrompt: 'u' });
  answer(200, { content: [{ type: 'text', text: '{"fits":"yes"}' }], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'reasoning_extraction' } });
  await assert.rejects(ask(), /declined the request \(reasoning_extraction\)/);
  answer(200, { content: [], stop_reason: 'end_turn' });
  await assert.rejects(ask(), /empty response \(end_turn\)/);
});
