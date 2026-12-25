import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.tsx') ? [join(dir, f.name)] : []));

/** Where a JSX opening tag ends: the first ">" outside braces. */
function tagEnd(s: string, from: number): number {
  let depth = 0;
  for (let i = from; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (s[i] === '>' && depth === 0 && s[i - 1] !== '=') return i;
  }
  return s.length;
}

test('a button that is only a picture says what it does', () => {
  const nameless: string[] = [];
  let seen = 0;
  for (const file of files('client/src')) {
    const s = readFileSync(file, 'utf8');
    for (const m of s.matchAll(/<button\b/g)) {
      const end = tagEnd(s, m.index! + 7);
      const tag = s.slice(m.index!, end);
      const body = s.slice(end + 1, s.indexOf('</button>', end));
      if (!/^\s*<[A-Z]\w*[^<>]*\/>\s*$/.test(body)) continue;
      seen++;
      if (!/aria-label|title=/.test(tag)) nameless.push(`${file}:${s.slice(0, m.index!).split('\n').length}`);
    }
  }
  assert.ok(seen > 50, `${seen} buttons looked at`);
  assert.deepEqual(nameless, []);
});

test('a window over the page is announced as one', () => {
  const silent = files('client/src').filter((file) => {
    const s = readFileSync(file, 'utf8');
    return /className="[^"]*fixed inset-0[^"]*bg-slate-9/.test(s) && !/<Dialog\b|role="dialog"/.test(s);
  });
  assert.deepEqual(silent, []);
});
