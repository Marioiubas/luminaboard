import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { graphOf, solveMaths, type Answer } from '../shared/math/study';

/**
 * Phase 29. The reference answers were worked out by SymPy and mpmath (tests/fixtures/mathsStudio.json),
 * so the app is never compared with itself.
 */
interface Study { f: string; turns: Array<[number, number]>; bends: number[]; zeros: number[]; ends: Array<[number | string, number | string, boolean]>; lines: Array<[number | string, number, number]> }
interface Area { f: string; g: string; ends: [string, string] | null; a: number; b: number; E: number }
const REF = JSON.parse(readFileSync(new URL('./fixtures/mathsStudio.json', import.meta.url), 'utf8')) as { studies: Study[]; areas: Area[] };

const near = (a: number, b: number) => Math.abs(a - b) <= 2e-3 * (1 + Math.abs(b));
const has = (list: number[], v: number) => list.some((x) => near(x, v));
const block = (a: Answer, id: string) => a.blocks.find((b) => b.id === id);
const said = (a: Answer) => a.blocks.flatMap((b) => b.lines).join('\n');

for (const ref of REF.studies) {
  test(`study of ${ref.f}`, () => {
    const a = solveMaths({ what: 'study', f: ref.f }, 'el');
    assert.equal(a.trouble, undefined);
    for (const b of a.blocks) assert.ok(b.ok, `${b.id}: ${b.lines.join(' ')}`);
    const edges = ref.ends.filter((e) => e[2]).map((e) => Number(e[0]));

    // Extrema inside the domain, and at its closed ends.
    const ext = a.dots.filter((d) => d.kind === 'max' || d.kind === 'min');
    for (const [x, y] of ref.turns) assert.ok(ext.some((d) => near(d.x, x) && near(d.y, y)), `extremum at ${x}`);
    for (const d of ext) assert.ok(has([...ref.turns.map((t) => t[0]), ...edges], d.x), `no extremum at ${d.x}`);

    const bends = a.dots.filter((d) => d.kind === 'turn').map((d) => d.x);
    for (const x of ref.bends) assert.ok(has(bends, x), `inflection at ${x}`);
    for (const x of bends) assert.ok(has(ref.bends, x), `no inflection at ${x}`);
    const zeros = a.dots.filter((d) => d.kind === 'zero').map((d) => d.x);
    for (const x of ref.zeros) assert.ok(has(zeros, x), `zero at ${x}`);

    // Asymptotes.
    const walls = [...new Set(ref.ends.filter((e) => typeof e[0] === 'number' && typeof e[1] === 'string').map((e) => Number(e[0])))];
    const mine = a.guides.filter((g) => g.kind === 'x').map((g) => (g as { x: number }).x);
    assert.equal(mine.length, walls.length);
    for (const x of walls) assert.ok(has(mine, x), `x = ${x}`);
    const slanted = a.guides.filter((g) => g.kind === 'line') as Array<{ m: number; b: number }>;
    assert.equal(slanted.length, ref.lines.length);
    for (const [, m, b] of ref.lines) assert.ok(slanted.some((g) => near(g.m, m) && near(g.b, b)), `y = ${m}x + ${b}`);

    // Limits at the ends, as they stand in the table.
    const table = a.table!;
    assert.ok(table, 'table');
    const values = table.rows[table.rows.length - 1];
    for (const [p, l] of ref.ends) if (typeof l === 'string') {
      const i = typeof p === 'string' ? (p === 'inf' ? table.points.length - 1 : 0) : table.points.findIndex((t) => t === String(p) || t === String(Number(p)));
      assert.ok(values.at[i].includes(l === 'inf' ? '+\\infty' : '-\\infty'), `limit at ${p}: ${values.at[i]}`);
    }
  });
}

for (const ref of REF.areas) {
  test(`area of ${ref.f} and ${ref.g}`, () => {
    const a = solveMaths({ what: 'area', f: ref.f, g: ref.g, ...(ref.ends ? { from: ref.ends[0], to: ref.ends[1] } : {}) }, 'el');
    assert.ok(a.ok, a.trouble ?? said(a));
    assert.ok(near(a.fill!.from, ref.a) && near(a.fill!.to, ref.b));
    // Exact, and equal to the reference.
    assert.match(a.result!, /^E = /);
    const v = graphOf(a.result!.replace(/^E = /, '').replace(/\\sqrt\{(\w+)\}/g, 'sqrt($1)'));
    assert.ok(v && near(v(0), ref.E), `${a.result} against ${ref.E}`);
  });
}

const result = (what: 'signs' | 'tangent' | 'limit', f: string, more: object = {}) => { const a = solveMaths({ what, f, ...more }, 'el'); return a.result ?? a.trouble ?? said(a); };

test('inequalities and equations', () => {
  const plain = (s: string) => s.replace(/\\left|\\right|\\ /g, '').replace(/\s+/g, ' ').trim();
  const cases: Array<[string, string]> = [
    ['x^2-3x+2>0', 'x \\in (-\\infty,1) \\cup (2,+\\infty)'],
    ['x^2-3x+2<=0', 'x \\in [1,2]'],
    ['x^2+x+1>0', 'x \\in \\mathbb{R}'],
    ['x^2+1<0', '\\text{αδύνατη}'],
    ['(x-1)(x+2)^2/(3-x) >= 0', 'x \\in \\{-2\\} \\cup [1,3)'],
    ['x^3 > 4x', 'x \\in (-2,0) \\cup (2,+\\infty)'],
    ['1/x < 1', 'x \\in (-\\infty,0) \\cup (1,+\\infty)'],
    ['(x+1)/(x-2) ≥ 2', 'x \\in (2,5]'],
    ['ln x < 1', 'x \\in (0,e)'],
    ['e^(2x)-3e^x+2 > 0', 'x \\in (-\\infty,0) \\cup (\\ln 2,+\\infty)'],
    ['2^x > 8', 'x \\in (3,+\\infty)'],
    ['log(x) > 2', 'x \\in (100,+\\infty)'],
    ['ln(x-1) >= 0', 'x \\in [2,+\\infty)'],
    ['sqrt(x+2) > x', 'x \\in [-2,2)'],
    ['e^x >= x+1', 'x \\in \\mathbb{R}'],
    ['ln x <= x-1', 'x \\in (0,+\\infty)'],
    ['e^(2x)-3e^x+2=0', 'x = 0\\text{ή}x = \\ln 2'],
    ['ln x + x = 1', 'x = 1'],
    ['x^4-5x^2+4=0', 'x = -2\\text{ή}x = -1\\text{ή}x = 1\\text{ή}x = 2'],
    ['2ημx = 1', 'x = \\frac{\\pi}{6}\\text{ή}x = \\frac{5 \\pi}{6}'],
  ];
  for (const [f, want] of cases) assert.equal(plain(result('signs', f)), plain(want), f);
});

test('a sign table has a row for each factor and marks where the quotient does not exist', () => {
  const t = solveMaths({ what: 'signs', f: '(x-1)/(x+2) > 0' }, 'el').table!;
  assert.deepEqual(t.points, ['-\\infty', '-2', '1', '+\\infty']);
  assert.deepEqual(t.rows.map((r) => r.name), ['x - 1', 'x + 2', 'f(x)']);
  assert.deepEqual(t.rows[2].between, ['+', '-', '+']);
  assert.deepEqual(t.rows[2].at, ['', '||', '0', '']);
});

test('tangents: at a point, with a slope, from a point outside', () => {
  assert.equal(result('tangent', 'ln x', { at: 'e' }), 'y = \\frac{x}{e}');
  assert.equal(result('tangent', 'x^2', { at: '1' }), 'y = 2 x - 1');
  assert.equal(result('tangent', 'x^3-3x', { slope: '9' }), 'y = 9 x + 16,\\quad y = 9 x - 16');
  assert.equal(result('tangent', 'x^2', { point: ['0', '-1'] }), 'y = -2 x - 1,\\quad y = 2 x - 1');
  assert.equal(result('tangent', 'e^x', { point: ['0', '0'] }), 'y = x e');
  assert.equal(result('tangent', 'sqrt(x)', { at: '4' }), 'y = \\frac{1}{4} x + 1');
  // √x has no tangent at 0 that the syllabus accepts, and ln has none at −1.
  assert.match(result('tangent', 'sqrt(x)', { at: '0' }), /δεν ανήκει|δεν παραγωγίζεται/);
  assert.match(result('tangent', 'ln x', { at: '-1' }), /δεν ανήκει|δεν παραγωγίζεται/);
  assert.match(result('tangent', 'x^2', { point: ['0', '1'] }), /δεν περνά/);
});

test('limits', () => {
  const lim = (f: string, at: string) => /= (.+)$/.exec(result('limit', f, { at }))?.[1] ?? result('limit', f, { at });
  const cases: Array<[string, string, string]> = [
    ['ημx/x', '0', '1'], ['(1-συνx)/x^2', '0', '\\frac{1}{2}'], ['ημx/x', '+oo', '0'], ['(e^x-1)/x', '0', '1'], ['x ln x', '0', '0'],
    ['(x^2-1)/(x-1)', '1', '2'], ['(sqrt(x+1)-1)/x', '0', '\\frac{1}{2}'], ['sqrt(x^2+1)-x', '+oo', '0'], ['sqrt(x^2+x)-x', '+oo', '\\frac{1}{2}'],
    ['ln x/x', '+oo', '0'], ['e^x/x^3', '+oo', '+\\infty'], ['x e^x', '-oo', '0'], ['1/(x-1)', '1+', '+\\infty'], ['1/(x-1)', '1-', '-\\infty'],
    ['x^x', '0', '1'], ['(1+1/x)^x', '+oo', 'e'], ['ln(x+1)-ln x', '+oo', '0'], ['(2x^2+1)/(3x^2-x)', '-oo', '\\frac{2}{3}'],
  ];
  for (const [f, at, want] of cases) assert.equal(lim(f, at), want, `${f} → ${at}`);
  assert.match(said(solveMaths({ what: 'limit', f: '1/x', at: '0' }, 'el')), /δεν υπάρχει/);
});

test('what it cannot do is said, not guessed', () => {
  const says = (f: string) => { const a = solveMaths({ what: 'study', f }, 'el'); assert.equal(a.ok, false); return a.trouble ?? said(a); };
  assert.match(says('αx^2+1'), /γράμμα α/);
  assert.match(says('|x|-1'), /απόλυτες/i);
  assert.match(says('x^(1/3)'), /τρίτης/);
  assert.match(says('x^2 +* 3'), /διαβάσω/);
  assert.match(says('ln(-x^2-1)'), /δεν ορίζεται/);
  // An integral with no known antiderivative: a number, marked as approximate.
  const a = solveMaths({ what: 'area', f: 'e^(x^2)', from: '0', to: '1' }, 'el');
  assert.match(a.result!, /\\approx 1,463/);
  // Not continuous on the interval: no area.
  assert.match(said(solveMaths({ what: 'area', f: '1/x', from: '-1', to: '1' }, 'el')) , /δεν ορίζεται σε όλο/);
  // A hard one leaves the rest standing.
  const hard = solveMaths({ what: 'study', f: 'e^x ln x - x^3' }, 'el');
  assert.ok(block(hard, 'domain')!.ok);
});

test('on a slow device what was found stays, and the rest says that the time was over', (t) => {
  const real = Date.now;
  t.after(() => { Date.now = real; });
  // The clock jumps past the limit after so many looks at it.
  const slow = (looks: number) => { let n = 0; const t0 = real(); Date.now = () => (n++ > looks ? t0 + 60_000 : t0); };
  let kept = 0;
  for (const looks of [0, 5, 20, 60, 150, 400, 1000]) {
    slow(looks);
    const a = solveMaths({ what: 'study', f: 'x^2 e^x - 3x' }, 'el');
    if (a.trouble) { assert.match(a.trouble, /πολλή ώρα/); assert.equal(kept, 0, 'once the domain is there, it stays'); continue; }
    kept++;
    assert.ok(block(a, 'domain')!.ok);
    for (const b of a.blocks) if (!b.ok) assert.match(b.lines.join(' '), /πολλή ώρα|βεβαιότητα/);
  }
  assert.ok(kept > 2, `only ${kept} kept`);
  // Never "there is no antiderivative" because there was no time to look for it.
  let whole = 0;
  for (let looks = 0; looks < 260; looks += 3) {
    slow(looks);
    const a = solveMaths({ what: 'area', f: 'x^2 ln x', from: '3', to: '4' }, 'el');
    assert.doesNotMatch(said(a), /Δεν βρήκα αρχική/, `after ${looks}`);
    if (a.result) { whole++; assert.match(a.result, /128/); }
    else assert.match(a.trouble ?? said(a), /πολλή ώρα/);
  }
  assert.ok(whole > 0 && whole < 87, String(whole));
});

test('odd input never throws and never hangs', () => {
  const odd = ['', 'x', '5', '0', 'x-x', 'x/x', '1/0', 'x^50', '(x+1)^20', 'ln(ln x)', 'e^(e^x)', 'ημ(1/x)', 'sqrt(sqrt(x))', 'x^x', '(x^5+x^3-7x+1)/(x^4-3x+1)', 'ln x ημx', 'ημ(x^2)', 'e^(-1/x^2)', '1/(1+e^(1/x))', 'x^7-x^5+3x^2-1', 'f(x)=x^2', 'y=2x+1', 'sqrt(ln x)', 'εφx', '∞', 'x²−4', '3'.repeat(200)];
  for (const f of odd) for (const what of ['study', 'signs', 'area', 'limit', 'tangent'] as const) {
    const t = Date.now();
    const a = solveMaths({ what, f, at: '1' }, 'en');
    assert.ok(Date.now() - t < 6000, `${what} ${f} took ${Date.now() - t} ms`);
    assert.ok(a.trouble || a.blocks.length, `${what} ${f}`);
    assert.ok([...a.window.x, ...a.window.y].every(Number.isFinite), `window of ${what} ${f}`);
  }
});
