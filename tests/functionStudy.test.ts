import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { methodTalk, tellsStep } from '../server/ai/methodTalk';
import { askOf, lettersOf, STUDY_START, type StudySettings } from '../shared/math/ask';
import { lettersIn, readLetters, withLetters, writeLetters } from '../shared/math/letters';
import { METHOD, methodOf } from '../shared/math/method';
import { solveMaths, type Ask, type Block } from '../shared/math/study';
import { checkTry, SHAPE, type Want } from '../shared/math/tries';

afterEach(() => setJsonAIForTests(null));
const settings = (o: Partial<StudySettings>): StudySettings => ({ ...STUDY_START, ...o });
const solve = (o: Partial<StudySettings>) => {
  const ask = askOf(settings(o));
  assert.equal(typeof ask, 'object', String(ask));
  return solveMaths(ask as Ask, 'el');
};
const block = (o: Partial<StudySettings>, id: string): Block => {
  const b = solve(o).blocks.find((x) => x.id === id);
  assert.ok(b, `${id} of ${o.f}`);
  return b;
};
/** What a question of a step says to an answer. */
const say = (o: Partial<StudySettings>, id: string, text: string) => {
  const t = block(o, id).tries?.[0];
  assert.ok(t, `${id} of ${o.f} asks nothing`);
  return checkTry(t.want, text, lettersOf(settings(o)));
};

const MANY: Array<Partial<StudySettings>> = [
  { f: 'x ln x' }, { f: 'x^3-3x' }, { f: '(x^2-3)/(x-2)' }, { f: 'e^(-x)' }, { f: 'x e^x' }, { f: 'sqrt(4-x^2)' }, { f: '1/x' }, { f: 'ημx + συνx' }, { f: 'ln(x)/x' }, { f: 'x^4' },
  { mode: 'signs', f: 'x^2-5x+6 > 0' }, { mode: 'signs', f: 'x^2 = 4' }, { mode: 'signs', f: '(x-1)/(x+2) <= 0' },
  { mode: 'tangent', f: 'x^3', at: '1' }, { mode: 'tangent', f: 'x^2', how: 'slope', slope: '4' }, { mode: 'tangent', f: 'x^2', how: 'through', px: '0', py: '-1' },
  { mode: 'area', f: 'x+2', g: 'x^2' }, { mode: 'area', f: 'x^2-1', from: '0', to: '2' },
  { mode: 'limit', f: '(e^x-1)/x', to: '0' }, { mode: 'limit', f: '(x^2+1)/(2x^2-x)', to: '+∞' }, { mode: 'limit', f: '1/x', to: '0' },
];

test('every step that is worked out has its method, and every method belongs to a step', () => {
  const seen = new Set<string>();
  for (const o of MANY) for (const b of solve(o).blocks) {
    seen.add(b.id);
    if (b.ok && b.id !== 'result') assert.ok(methodOf(b.id), `no method for ${b.id} (${o.f})`);
  }
  for (const id of Object.keys(METHOD)) assert.ok(seen.has(id), `a method for ${id}, which no step here has`);
  assert.equal(methodOf('constructor'), undefined);
  for (const m of Object.values(METHOD)) for (const two of [m.why, ...m.do, ...(m.write ? [m.write] : []), m.slip]) {
    assert.ok(two[0] && two[1]);
    assert.match(two[0], /[α-ω]/);
    assert.equal((two[0].match(/\$/g) || []).length % 2, 0, two[0]);
  }
});

test('the questions of a step can be answered, and nonsense is never right', () => {
  let asked = 0;
  for (const o of MANY) for (const b of solve(o).blocks) for (const t of b.tries ?? []) {
    asked += 1;
    assert.ok(t.q.length > 5);
    assert.notEqual(SHAPE[t.want.kind], undefined);
    if (t.want.kind === 'value' && Number.isFinite(t.want.v)) assert.equal(checkTry(t.want, String(t.want.v)), 'right', `${o.f} ${b.id}`);
    if (t.want.kind === 'choice') assert.ok(t.want.options[t.want.id]);
    if (t.want.kind === 'points') assert.equal(checkTry(t.want, t.want.at.length ? t.want.at.join(' ; ') : 'καμία'), 'right', `${o.f} ${b.id}`);
    assert.notEqual(checkTry(t.want, '12345,678'), 'right');
    assert.equal(checkTry(t.want, '   '), 'unread');
  }
  assert.ok(asked > 40, String(asked));
});

test('answers count however they are written', () => {
  const f = { f: 'x ln x' };
  for (const a of ['(0, +∞)', '(0,+oo)', '( 0 ; +∞ )', 'x > 0', 'Α = (0, +∞)']) assert.equal(say(f, 'domain', a), 'right', a);
  assert.equal(say(f, 'domain', '[0, +∞)'), 'ends');
  assert.equal(say(f, 'domain', 'ℝ'), 'wrong');
  const q = { f: '(x^2-3)/(x-2)' };
  for (const a of ['(-∞, 2) ∪ (2, +∞)', 'ℝ - {2}', 'R-{2}', 'x ≠ 2']) assert.equal(say(q, 'domain', a), 'right', a);
  assert.equal(say(q, 'domain', '(-∞, 2)'), 'more');
});

test('decimals, fractions, roots and lists', () => {
  const at = (v: number[]): Want => ({ kind: 'points', at: v });
  assert.equal(checkTry(at([1 / 3]), '1/3'), 'right');
  assert.equal(checkTry(at([1 / 3]), '0,33'), 'right');
  assert.equal(checkTry(at([1 / 3]), '0,3'), 'wrong', 'one decimal is too few to tell');
  assert.equal(checkTry(at([Math.SQRT2, -Math.SQRT2]), 'x = -√2 ή x = √2'), 'right');
  assert.equal(checkTry(at([Math.SQRT2, -Math.SQRT2]), '√2'), 'more');
  assert.equal(checkTry(at([1, 2.5]), '1 ; 2,5'), 'right');
  assert.equal(checkTry(at([1, 2]), '1, 2'), 'right');
  assert.equal(checkTry(at([1, 2]), '1, 2, 3'), 'wrong');
  assert.equal(checkTry(at([]), 'καμία'), 'right');
  assert.equal(checkTry(at([1]), 'καμία'), 'wrong');
  const line: Want = { kind: 'line', lines: [{ m: 3, b: -2 }, { x: 2 }] };
  assert.equal(checkTry(line, 'y = 3x - 2'), 'right');
  assert.equal(checkTry(line, 'x = 2'), 'right');
  assert.equal(checkTry(line, 'y = 3x'), 'wrong');
  assert.equal(checkTry(line, '3x - 2'), 'unread');
});

test('letters: found, given values, and an answer may keep the letter', () => {
  assert.deepEqual(lettersIn('x^2 - 2κx + λ'), ['κ', 'λ']);
  assert.deepEqual(lettersIn('f(x) = a x + 1'), ['a']);
  assert.deepEqual(lettersIn('x^2 - κ > 0', true), ['κ']);
  assert.deepEqual(lettersIn('e^x + π'), []);
  assert.deepEqual(lettersIn('ημ('), []);
  assert.deepEqual(readLetters(writeLetters({ κ: 2, λ: -1.5 })), { κ: 2, λ: -1.5 });
  assert.deepEqual(readLetters('κ=9999;λ=x'), { κ: 20 });
  assert.equal(withLetters('x^2', {}), 'x^2');
  const k = { f: 'x^2 - 2κx', letters: 'κ=3' };
  assert.deepEqual(lettersOf(settings(k)), { κ: 3 });
  assert.deepEqual(lettersOf(settings({ f: 'x^2 - 2κx' })), { κ: 1 }, 'a new letter starts at 1');
  assert.match(solve(k).blocks.flatMap((b) => b.lines).join(' '), /-9/);
  const want: Want = { kind: 'value', v: 3 };
  assert.equal(checkTry(want, 'κ', { κ: 3 }), 'right');
  assert.equal(checkTry(want, 'κ', {}), 'unread');
});

const CUBE = settings({ mode: 'tangent', f: 'x^3', at: '1' });
/** The step of the tangent that asks for a formula or a line, and what it wants. */
const wanted = () => {
  const blocks = solve(CUBE).blocks;
  const step = blocks.findIndex((x) => x.tries?.some((t) => t.want.kind === 'curve' || t.want.kind === 'line'));
  return { step, block: blocks[step], answer: blocks[step].tries!.some((t) => t.want.kind === 'curve') ? '3x^2' : 'y = 3x - 2' };
};

test('a reply that holds the answer of the step is recognised', () => {
  const { block: b, answer } = wanted();
  assert.ok(tellsStep(`Είναι $${answer}$.`, b, {}), answer);
  assert.ok(!tellsStep('Ξεκινήστε από την εξίσωση $f(x) = 0$.', b, {}));
});

test('Lumina explains a step: no lines while somebody still tries, and a give-away is asked again', async () => {
  const { step, answer } = wanted();
  const told = `Είναι $${answer}$.`, hint = 'Ποιος κανόνας παραγωγίζει δύναμη;';
  const prompts: string[] = [];
  let replies = [told, hint];
  setJsonAIForTests(async (o) => { prompts.push(o.userPrompt); return { raw: { reply: replies.shift()! }, providerUsed: 'test' }; });
  assert.deepEqual(await methodTalk({ settings: CUBE, step, ask: 'Πώς ξεκινάω;', trying: true, lang: 'el' }), { reply: hint });
  assert.equal(prompts.length, 2);
  assert.ok(!prompts[0].includes('OUR LINES'));
  replies = [told, told];
  assert.deepEqual(await methodTalk({ settings: CUBE, step, ask: 'Πες μου', trying: true, lang: 'el' }).then((r) => ('reply' in r && /^Ξεκινήστε από εδώ\. /.test(r.reply) && !tellsStep(r.reply, wanted().block, {}) ? 'the method of the book' : r)), 'the method of the book');
  replies = [told];
  assert.ok('reply' in (await methodTalk({ settings: CUBE, step, ask: 'Γιατί;', trying: false, lang: 'el' })));
  assert.ok(prompts.at(-1)!.includes('OUR LINES'));
  assert.deepEqual(await methodTalk({ settings: CUBE, step: 19, ask: 'Γιατί;', trying: false, lang: 'el' }), { problem: 'step' });
  assert.deepEqual(await methodTalk({ settings: { f: 7, mode: {} }, step: 15, ask: 'x', trying: false, lang: 'el' }), { problem: 'step' });
  setJsonAIForTests(async () => null);
  assert.deepEqual(await methodTalk({ settings: CUBE, step, ask: 'Γιατί;', trying: false, lang: 'el' }), { problem: 'none' });
});
