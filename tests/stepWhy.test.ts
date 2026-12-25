import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSteps } from '../shared/math/steps';

const last = (t: string) => { const c = checkSteps(t, 'el'); return { ...c, l: c.lines[c.lines.length - 1] }; };

test('a value that makes a denominator 0 is never called right, however it cancels', () => {
  let bad = 0, good = 0;
  for (let a = -3; a <= 4; a++) for (let b = -2; b <= 3; b++) for (const c of [1, 2, -2]) {
    const top = `x^2${-(a + b) < 0 ? '' : '+'}${-(a + b)}x${a * b < 0 ? '' : '+'}${a * b}`, less = (v: number) => (v < 0 ? `x+${-v}` : `x-${v}`);
    const got = checkSteps(`(${top})/(${less(a)})=${c}\n${less(b)}=${c}\nx=${b + c}`, 'el');
    if (b + c === a) { bad++; assert.equal(got.end, 'wrong', `${top} / ${less(a)} = ${c}`); } else { good++; assert.equal(got.first, null, `${top} / ${less(a)} = ${c}`); }
  }
  assert.ok(bad > 15 && good > 100);
});

test('the same for an inequality, unless the restriction was written', () => {
  assert.equal(last('(x^2-4)/(x-2)>0\nx+2>0\nx>-2').end, 'wrong');
  assert.equal(last('(x^2-4)/(x-2)>0\nx+2>0\nx ∈ (-2,2)∪(2,+∞)').end, 'done');
  const kept = last('(x^2-4)/(x-2)>0\nΠρέπει x≠2\nx+2>0\nx>-2');
  assert.deepEqual([kept.first, kept.l.status], [null, 'care']);
  assert.match(kept.l.say!, /x\\ne 2/);
  // Another value was excluded, or the answer is the excluded value itself.
  assert.equal(last('(x^2-4)/(x-2)>0\nΠρέπει x≠5\nx+2>0\nx>-2').end, 'wrong');
  assert.equal(last('(x^2-1)/(x-1)=2\nΠρέπει x≠1\nx+1=2\nx=1').end, 'wrong');
});

test('what was forgotten is named, and only when it is the reason', () => {
  const slip = (t: string) => checkSteps(t, 'el').lines[1].slip ?? '';
  assert.match(slip('√(x^2)=5\nx=5'), /απόλυτη τιμή/);
  assert.match(slip('f(x)=√((x-1)^2)\nf(x)=x-1'), /απόλυτη τιμή/);
  assert.match(slip('|x-1|=3\nx-1=3'), /δύο περιπτώσεις/);
  assert.match(slip('x^2>4\nx>2'), /x<-\\sqrt/);
  assert.match(slip('x^2<9\nx<3'), /-\\sqrt\{α\}<x/);
  assert.match(slip('ln(x^2)=2\n2ln(x)=2'), /\\ln\|α\|/);
  assert.match(slip('x^2=9\nx=3'), /δύο/);
  assert.doesNotMatch(slip('√(x^2)=5\nx=4'), /απόλυτη/);
  assert.doesNotMatch(slip('|x-1|=3\nx-1=4'), /περιπτώσεις/);
});

test('numerators made equal by chance are asked about, and real reductions are not', () => {
  const second = (t: string) => checkSteps(t, 'el').lines[1].status;
  assert.equal(second('(x+1)/(x+2)=1/2\nx+1=1\nx=0'), 'care');
  for (const t of ['(x+1)/(x+2)=1/2\n2(x+1)=x+2', '(x+1)/3=2/3\nx+1=2', '(x+1)/(x+3)=2/(x+3)\nx+1=2', '2/x=2/5\nx=5']) assert.equal(second(t), 'ok', t);
});
