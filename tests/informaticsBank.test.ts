/** Computer science questions whose answers we work out ourselves: checked again another way. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runGlossa } from '../shared/lab/glossa';
import { BUGS, INFORMATICS_SINGLES, comesOut } from '../server/exam/informatics';
import { Rand } from '../server/exam/kit';

const singles = (at: string) => INFORMATICS_SINGLES.filter((s) => s.at === at);
const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

test('a program with an error does what the answer says, and the corrected one does what was meant', () => {
  assert.equal(BUGS.length, 4);
  for (const b of BUGS) for (const s of seeds) {
    const { at, code, fixed, items } = b.make(new Rand(s)), key = items[0].key;
    assert.ok(key.k === 'number');
    assert.notEqual(code, fixed);
    const bad = runGlossa(code), good = runGlossa(fixed);
    assert.equal(good.error, undefined, `${at} ${s}: ${good.error}`);
    const want = Number(good.output.join(' ').trim()), ask = items[0].item.ask;
    if (at.endsWith('5.2.3')) {
      assert.ok(bad.error, 'it leaves the array');
      const A = [...code.matchAll(/Α\[\d+\] <- (\d+)/g)].map((m) => Number(m[1]));
      assert.equal(key.v, A.length);
      assert.equal(want, A.filter((x, i) => i && x > A[i - 1]).length);
      continue;
    }
    assert.equal(bad.error, undefined);
    assert.equal(Number(bad.output.join(' ').trim()), key.v, `${at} ${s}`);
    assert.notEqual(key.v, want);
    if (at.endsWith('5.2.1')) assert.equal(want, Number(/κοστίζει (\d+) €/.exec(ask)![1]));
    if (at.endsWith('5.2.2')) assert.equal(want, /γινόμενο ([\d· ]+),/.exec(ask)![1].split('·').reduce((p, x) => p * Number(x), 1));
    if (at.endsWith('5.2.4')) assert.equal(want, 50 - Number(/τιμή <- (\d+)/.exec(code)![1]));
  }
});

test('which orders can leave a stack', () => {
  // Every order of pushes and pops, tried one by one.
  const seen = new Set<string>();
  const go = (next: number, stack: number[], out: number[]) => {
    if (out.length === 4) { seen.add(out.join()); return; }
    if (next <= 4) go(next + 1, [...stack, next], out);
    if (stack.length) go(next, stack.slice(0, -1), [...out, stack[stack.length - 1]]);
  };
  go(1, [], []);
  assert.equal(seen.size, 14);
  for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) for (let c = 1; c <= 4; c++) for (let d = 1; d <= 4; d++) if (new Set([a, b, c, d]).size === 4) assert.equal(comesOut([a, b, c, d]), seen.has([a, b, c, d].join()));
});

test('choices about expressions agree with the interpreter', () => {
  const run = (body: string[]) => runGlossa(['ΠΡΟΓΡΑΜΜΑ Έλεγχος', 'ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: α, β, χ', 'ΑΡΧΗ', ...body, 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'].join('\n'));
  const said = (body: string[]) => { const r = run(body); assert.equal(r.error, undefined, String(r.error)); return r.output.join(' ').trim(); };
  for (const s of seeds) {
    for (const at of ['2411/8.1', '2411/2.4.1', '2455/3.1.2']) {
      const m = singles(at)[0].make(new Rand(s)).items[0];
      assert.ok(m.key.k === 'choice');
      const { ask, options } = m.item, right = m.key.right;
      options!.forEach((o, i) => {
        let is: boolean;
        if (at.endsWith('8.1')) is = said([`  ΑΝ ${o} ΤΟΤΕ`, '    ΓΡΑΨΕ 1', '  ΑΛΛΙΩΣ', '    ΓΡΑΨΕ 0', '  ΤΕΛΟΣ_ΑΝ']) === '1';
        else if (at.endsWith('2.4.1')) is = said([.../εντολές: (.+?)\. Ποιες/.exec(ask)![1].split(', '), 'ΓΡΑΨΕ α, β']).split(/\s+/).join() === [...o.matchAll(/-?\d+/g)].map(String).join();
        else {
          const arms = /σειρά: (.+), ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ/.exec(ask)![1].split(/, (?=ΠΕΡΙΠΤΩΣΗ)/);
          is = said([`  χ <- ${o}`, '  ΕΠΙΛΕΞΕ χ', ...arms.flatMap((x) => [`    ${x}`, '      ΓΡΑΨΕ 0']), '    ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ', '      ΓΡΑΨΕ 1', '  ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ']) === '1';
        }
        assert.equal(is, i === right, `${at} ${s}: ${ask} ${o}`);
      });
    }
  }
});

test('the queue’s pointers and the boundary values', () => {
  for (const s of seeds) {
    const [where, left] = singles('2455/1.2.2')[0].make(new Rand(s)).items;
    // A plain list, counting only how many went in since it was last empty.
    let line: number[] = [], came = 0;
    for (const m of where.item.ask.split('σειρά:')[1].matchAll(/εισαγωγή του (\d+)|εξαγωγή/g)) {
      if (m[1]) { line.push(Number(m[1])); came++; } else { line = line.slice(1); if (!line.length) came = 0; }
    }
    assert.deepEqual(where.key, { k: 'numbers', v: [came - line.length + 1, came] });
    assert.deepEqual(left.key, { k: 'numbers', v: line });

    for (const [at, count] of [['2455/5.2.5', 6], ['2455/5.3', 8]] as const) {
      const { item, key } = singles(at).map((x) => x.make(new Rand(s)).items[0]).find((x) => x.item.kind === 'numbers')!;
      assert.ok(key.k === 'numbers' && key.v.length === count);
      const nums = [...item.ask.matchAll(/\d+/g)].map((m) => Number(m[0]));
      const kind = (x: number) => (at.endsWith('5.3') ? (x < 1 || x > nums[1] ? 'bad' : x <= nums[2] ? 'a' : x <= nums[4] ? 'b' : 'c') : x < nums[0] || x > nums[1] ? 'bad' : x >= nums[2] ? 'a' : 'b');
      const want: number[] = [];
      for (let x = -3; x < 130; x++) if (kind(x) !== kind(x + 1)) want.push(x, x + 1);
      assert.deepEqual(key.v, want, item.ask);
    }
  }
});
