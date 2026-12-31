import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { outcome } from '../shared/math/evidence';
import { checkSteps } from '../shared/math/steps';

/** A function and its derivative typed with no exercise above them (shared/math/derived.ts). */
const of = (...lines: string[]) => checkSteps(lines.join('\n'));
const right = (...lines: string[]) => { const c = of(...lines); assert.equal(c.first, null, JSON.stringify(c.lines)); assert.ok(c.lines.slice(1).every((l) => /^(?:ok|start)$/.test(l.status)), JSON.stringify(c.lines)); };
const wrong = (line: number, ...lines: string[]) => { const c = of(...lines); assert.equal(c.first, line, JSON.stringify(c.lines)); return c.lines[line - 1]; };

test('every letter but the variable is a fixed number', () => {
  right('f(x) = x² − αx + 1', "f'(x) = 2x − α");
  wrong(2, 'f(x) = x² − αx + 1', "f'(x) = 2x − x");
  right('f(x) = α²x + α³', "f'(x) = α²");
  wrong(2, 'f(x) = α²x + α³', "f'(x) = 2αx + 3α²");
  right('f(x) = ημ(ωx)', "f'(x) = ωσυν(ωx)");
  wrong(2, 'f(x) = ημ(ωx)', "f'(x) = συν(ωx)");
  right('P(t) = αt² + βt', "P'(t) = 2αt + β");
  right('y = x² − αx + 1', "y' = 2x − α");
  wrong(3, 'f(x) = x³ + λx² − 5', "f'(x) = 3x² + 2λx", "f''(x) = 6x + 2");
});

test('one line is a whole answer', () => {
  assert.equal(outcome(of("(x² − 3x + 1)' = 2x − 3")).is, 'one');
  assert.equal(outcome(of("(x² − 3x + 1)' = 2x + 3")).is, 'wrong');
  assert.equal(outcome(of('x² = 4')).is, 'short');
});

test('what is done with the derivative is held against it', () => {
  right('f(x) = x² − αx + 1', "f'(x) = 2x − α", "f'(x) = 0 ⇔ x = α/2");
  wrong(3, 'f(x) = x² − αx + 1', "f'(x) = 2x − α", "f'(x) = 0 ⇔ x = α");
  right('f(x) = συνx', "f'(x) = −ημx", "f'(x) = 0 ⇔ ημx = 0 ⇔ x = κπ, κ∈Ζ");
  wrong(4, 'f(x) = x³ − 3x + μ', "f'(x) = 3x² − 3", "f'(x) = 0 ⇔ x = 1 ή x = −1", 'f γνησίως αύξουσα στο [−1, 1]');
  right('f(x) = x³ − 3x + μ', "f'(x) = 3x² − 3", "f'(x) = 0 ⇔ x = 1 ή x = −1", 'f γνησίως φθίνουσα στο [−1, 1]');
  wrong(3, 'f(x) = x³ + αx² + 3x', "f'(x) = 3x² + 2αx + 3", 'Δ = 4α² − 12');
  right('f(x) = x³ + αx² + 3x', "f'(x) = 3x² + 2αx + 3", 'Δ = 4α² − 36');
  const tangent = ['f(x) = x² + κ', "f'(x) = 2x", "f(1) = 1 + κ , f'(1) = 2"];
  right(...tangent, 'ε: y − (1+κ) = 2(x − 1)');
  right(...tangent, 'ε: y = 2x + κ − 1');
  wrong(4, ...tangent, 'ε: y = 2x + κ + 1');
});

test('functions without a formula, and several on one page', () => {
  right('g(x) = x²·f(x)', "g'(x) = 2x·f(x) + x²·f'(x)");
  wrong(2, 'h(x) = x²·f(x)', "h'(x) = 2x·f'(x)");
  wrong(2, 'g(x) = f(αx+β)', "g'(x) = f'(αx+β)");
  right('f(x)=αx, g(x)=βx²', "f'(x)=α, g'(x)=2βx", "(f+g)'(x)=α+2βx", "(f·g)'(x)=3αβx²");
});

test('pieces, given values and motion', () => {
  wrong(3, 'f(x) = |x − c|', "για x>c: f'(x) = 1", "για x<c: f'(x) = 1");
  wrong(4, 'f(x) = { x², αν x≤1 ; 3x−2, αν x>1 }', "f'(x) = 2x, αν x<1", "f'(x) = 3, αν x>1", "f'(1) = 2·1 = 2");
  right('h(x) = x²·f(x)', "h'(x) = 2x·f(x) + x²·f'(x)", "f(1) = 2 και f'(1) = 3", "h'(1) = 2·2 + 3 = 7");
  wrong(4, 'h(x) = x²·f(x)', "h'(x) = 2x·f(x) + x²·f'(x)", "f(1) = 2 και f'(1) = 3", "h'(1) = 2·2·3 = 12");
  wrong(3, 'x(t) = t³ − 3bt²', 'υ(t) = 3t² − 6bt', 'α(t) = 6t − 6');
  // Under the same letter another function may follow; a rewriting has to be equal.
  wrong(2, 'f(x) = (x+a)²', 'f(x) = x² + a²', "f'(x) = 2x");
  right('f(x)=ημx+συνx, x∈[0,π]', "f'(x)=συνx−ημx", "f'(x)=0 ⇔ εφx=1 ⇔ x=π/4");
  // Known from an unknown value: nobody can say.
  assert.equal(of('g(x) = x·f(x)', "g'(x) = f(x) + x·f'(x)", "f'(1) = 3", "g'(1) = 5").first, null);
});

/** Written and checked by others; each half was measured once before it was opened (docs/roadmap-lykeio.md, phase 49). */
interface Item { id: string; kind: 'right' | 'wrong'; line?: number; text: string }
const ALL: Item[] = JSON.parse(readFileSync(new URL('./fixtures/bare-derivatives.json', import.meta.url), 'utf8'));
test('no right page is called wrong, and most mistakes are found', () => {
  const read = ALL.map((q) => ({ q, c: checkSteps(q.text) }));
  assert.deepEqual(read.filter(({ q, c }) => q.kind === 'right' && c.first !== null).map(({ q }) => q.id), []);
  const bad = read.filter(({ q }) => q.kind === 'wrong'), found = bad.filter(({ q, c }) => c.first === q.line);
  assert.ok(found.length >= 0.8 * bad.length, `${found.length} of ${bad.length}`);
  assert.deepEqual(bad.filter(({ c }) => outcome(c).is === 'done').map(({ q }) => q.id), []);
});

test('short pages of 31 December: f²(x), d/dx (…), numbers, υ = x\', the tangent, a relation for f', () => {
  // «0 | page»: right. «2 | page»: the mistake is on line 2. Lines are split by « // ».
  const all = readFileSync(new URL('./fixtures/bare-derivatives-short.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);
  const off: string[] = [];
  for (const row of all) {
    const [at, page] = [Number(row.split(' | ')[0]), row.slice(row.indexOf(' | ') + 3)], c = checkSteps(page.split(' // ').join('\n'), 'el');
    if (at === 0 ? c.first !== null : c.first !== at) off.push(page);
  }
  // Only a caution so far: two pieces of |x − 2| on one line.
  assert.deepEqual(off, ["f(x) = |x-2| // f'(x) = 1 για x>2 και f'(x) = 1 για x<2"]);
});
