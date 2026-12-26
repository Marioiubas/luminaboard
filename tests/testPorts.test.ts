import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

/** Tests run side by side: two that ask for the same database port fail on the day they meet. */
test('every test database has a port of its own', () => {
  const by = new Map<string, string[]>();
  for (const folder of ['../e2e/', '../tests/']) for (const name of readdirSync(new URL(folder, import.meta.url))) {
    if (!/\.(?:cjs|mjs|ts)$/.test(name)) continue;
    for (const m of readFileSync(new URL(folder + name, import.meta.url), 'utf8').matchAll(/await (?:postgres|cloud)\((\d{4})\)/g)) by.set(m[1], [...by.get(m[1]) ?? [], name]);
  }
  assert.ok(by.size >= 10, `${by.size} found`);
  assert.deepEqual([...by].filter(([, names]) => names.length > 1), []);
});
