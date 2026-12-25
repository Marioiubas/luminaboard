/** After a failure people read our own words, never the browser's English ones. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { notOk, said } from '../client/src/utils/said';

test('the browser’s own words are not shown, ours are', () => {
  const screen = 'Could not build the handout.';
  // Chrome, Firefox, Safari, and Chrome when the reply is cut.
  for (const m of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed', 'network error']) assert.match(said(new TypeError(m), screen), /^(No connection to the server|Δεν υπάρχει σύνδεση με τον διακομιστή)/, m);
  let html: unknown;
  try { JSON.parse('<html>Bad gateway'); } catch (e) { html = e; }
  const pdf = Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' });
  for (const e of [html, new TypeError('x is undefined'), new DOMException('The source image could not be decoded.', 'EncodingError'), pdf, new Error(''), 'text', undefined]) assert.equal(said(e, screen), screen);
  assert.equal(said(new Error('Nothing typed yet.'), screen), 'Nothing typed yet.');
});

test('no screen shows the message of an error as it came', () => {
  const found: string[] = [];
  for (const f of fs.readdirSync('client/src/components', { recursive: true }) as string[]) {
    if (!f.endsWith('.tsx')) continue;
    fs.readFileSync(`client/src/components/${f}`, 'utf8').split('\n').forEach((l, n) => { if (/instanceof Error \? \w+\.message/.test(l) && !l.includes('detail:')) found.push(`${f}:${n + 1}`); });
  }
  assert.deepEqual(found, [], 'use said(err, …) of client/src/utils/said.ts');
});

test('a busy server has not said no', () => {
  for (const s of [429, 500, 502, 503, 504]) assert.match(notOk(s, 'Not found.'), /right now|αυτή τη στιγμή/, String(s));
  for (const s of [400, 401, 403, 404, 410]) assert.equal(notOk(s, 'Not found.'), 'Not found.');
});
