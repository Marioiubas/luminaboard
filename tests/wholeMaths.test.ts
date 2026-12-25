import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSteps } from '../shared/math/steps';

const read = (name: string) => readFileSync(new URL(`./fixtures/${name}.txt`, import.meta.url), 'utf8').split(/^# /m).slice(1).map((b) => { const [head, ...lines] = b.trim().split('\n'); return { head, lines }; });
const RIGHT = read('maths-solutions');
const of = (...lines: string[]) => checkSteps(lines.join('\n')).lines.map((l) => l.status).join(' ');

test('a right solution of maths has no wrong line', () => {
  let sure = 0, all = 0;
  for (const { head, lines } of RIGHT) {
    const got = checkSteps(lines.join('\n'));
    assert.equal(got.first, null, `${head}: ${JSON.stringify(got.lines.find((l) => l.status === 'wrong'))}`);
    all += got.lines.length;
    sure += got.lines.filter((l) => l.status !== 'unsure').length;
  }
  assert.ok(RIGHT.length >= 60 && sure / all > 0.95, `${sure} of ${all} lines read with certainty`);
});

test('the one mistake of a maths solution is found on its line', () => {
  const blocks = read('maths-mistakes');
  let found = 0, early = 0;
  for (const { head, lines } of blocks) {
    const [, n] = head.split('|').map((s) => s.trim()), got = checkSteps(lines.join('\n'));
    if (got.first === Number(n) || (got.first === null && got.lines.some((l) => l.line === Number(n) && l.status === 'care'))) found++;
    else if (got.first !== null) early++;
  }
  assert.ok(blocks.length >= 40 && found / blocks.length >= 0.9 && early <= 1, `${found} found, ${early} on another line, of ${blocks.length}`);
});

test('two equations on two lines are one system', () => {
  assert.doesNotMatch(of('x + y = 0,5', '32x + 46y = 19,5', 'x = 0,5 - y', '16 - 32y + 46y = 19,5', '14y = 3,5', 'y = 0,25 mol', 'x = 0,25 mol'), /wrong/);
  assert.match(of('x + y = 5', 'x - y = 1', '2x = 6', 'x = 3', 'y = 1'), /wrong$/);
});

test('the end of a domain is a root only where the function has a value', () => {
  assert.doesNotMatch(of('x^2ln(x)-x^2=0', 'x^2(ln(x)-1)=0', 'ln(x)=1', 'x=e'), /wrong/);
});

test('broken maths never stops the check, and it ends in time', () => {
  let seed = 11;
  const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const bits = ['=', '(', ')', '^', '/', '·', '[', ']', '{', '}', '\\frac', '_', '²', ' ', '≤', '|', ',', '-', '∞', '√', "'", '\\int', '\\lim', 'ή', 'x', '0'];
  for (let k = 0; k < 250; k++) {
    const b = [...RIGHT[r(RIGHT.length)].lines], i = r(b.length), at = r(b[i].length + 1);
    b[i] = b[i].slice(0, at) + bits[r(bits.length)] + b[i].slice(at + r(3));
    if (r(4) === 0) b.splice(r(b.length), 1);
    if (r(5) === 0) b.push(...RIGHT[r(RIGHT.length)].lines.slice(0, 3));
    const t = Date.now(), got = checkSteps(b.join('\n'));
    assert.ok(Array.isArray(got.lines), b.join('\n'));
    assert.ok(Date.now() - t < 9000, `${Date.now() - t} ms: ${b.join(' | ')}`);
  }
});
