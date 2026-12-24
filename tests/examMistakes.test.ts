/**
 * Phase 40: what a wrong answer is told.
 *
 * Every mistake a question names is given to the marker as a student would type it: it must be marked
 * wrong and get exactly the sentence written for it. A sentence that never comes, or that comes with a
 * right answer, is worse than none.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { compileExpression, evaluateExpression } from '../client/src/utils/calcEngine';
import { formula, num, Rand, set, span, type Key, type MadeQuestion } from '../server/exam/kit';
import { EXAM_BANKS, exercisesOf, markPaper, oneQuestion } from '../server/exam/paper';
import { textOf } from '../server/exam/reviewDesk';
import { readNumber, readSet, sameNumber, sameSet } from '../shared/exam/answers';
import { commonMistakes } from '../shared/exam/mistakes';
import { formulaSlip, notation, numberSlip, numbersSlip, setSlip } from '../shared/exam/slips';
import type { ExamAnswers, ExamResult } from '../shared/exam/types';

const close = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('numbers are read as the class writes them', () => {
  for (const [text, v] of [['½', 0.5], ['1 1/2', 1.5], ['ρίζα 3', Math.sqrt(3)], ['∛8', 2], ['40%', 0.4], ['3:4', 0.75], ['≈ 2,5', 2.5], ['ημ30°', 0.5], ['2·10^-3', 0.002]] as Array<[string, number]>) close(readNumber(text), v);
  assert.equal(sameNumber('ημ30', 0.5), true, 'thirty of something in a sine is degrees');
  assert.equal(sameNumber('2,72', Math.E), true);
  assert.equal(sameNumber('0,02', 0.021, 0.01), true);
  assert.equal(sameNumber('0,02', 0.021, 0.01, [], [0.02]), false, 'not a rounding when a usual mistake gives exactly this');
});

test('sets are read as the class writes them', () => {
  const ALL = [-Infinity, Infinity] as const;
  for (const [text, want] of [
    ['R*', [[ALL[0], 0, false, false], [0, ALL[1], false, false]]], ['x ≠ 1 και x ≠ 2', [[ALL[0], 1, false, false], [1, 2, false, false], [2, ALL[1], false, false]]],
    ['x > 1 και x < 3', [[1, 3, false, false]]], ['x < 1 ή x > 3', [[ALL[0], 1, false, false], [3, ALL[1], false, false]]], ['αδύνατη', []], ['για κάθε x', [[ALL[0], ALL[1], false, false]]],
  ] as Array<[string, Array<[number, number, boolean, boolean]>]>) assert.equal(sameSet(text, want), true, text);
  assert.equal(readSet('κάτι άλλο'), null);
});

test('what is said comes from the two answers', () => {
  const n = (text: string, v: number, unit?: string) => numberSlip(text, { v, tol: 0.01 }, unit, unit ? [unit] : []);
  assert.match(n('-4,5', 4.5)!, /πρόσημα/);
  assert.match(n('45', 0.045)!, /1\.000 φορές μεγαλύτερη/);
  assert.match(n('0,4', 40, '%')!, /επί 100/);
  assert.match(n('27', 300, 'K')!, /Κέλβιν/);
  assert.match(n('72', 20, 'm/s')!, /3,6/);
  assert.equal(n('17,3', 4.5), null, 'nothing is invented');
  assert.equal(n('6', 3), null, 'the double of a small whole number says nothing');
  const s = (text: string, v: Array<[number, number, boolean, boolean]>) => setSlip(text, { v, loose: false });
  assert.match(s('[1, 3]', [[1, 3, false, false]])!, /αγκύλες/);
  assert.match(s('(-∞, 1) ∪ (3, +∞)', [[1, 3, true, true]])!, /έξω/);
  assert.match(formulaSlip('-2x', { src: '2*x' })!, /αντίθετη/);
  assert.match(formulaSlip('2x+1', { src: '2*x' })!, /σταθερό/);
  assert.match(numbersSlip([3, 2, 1], [1, 2, 3])!, /σειρά/);
});

test('a right answer keeps its marks and hears how the school writes it', () => {
  assert.equal(sameSet('[0, +∞]', [[0, Infinity, true, false]]), true);
  assert.match(notation('set', '[0, +∞]')!, /∞/);
  assert.equal(notation('set', '[0, +∞)'), null);
  assert.equal(notation('number', '2,5'), null);
});

test('a slip that gives the right answer this time is left out', () => {
  const k = num({ at: 'x', marks: 1, ask: '', v: 4, slips: [[4, 'α'], [2, 'β'], [2, 'γ'], [Infinity, 'δ']] }).key as Extract<Key, { k: 'number' }>;
  assert.deepEqual(k.slips, [[2, 'β']]);
});

test('mistakes named by a formula and a set are recognised however they are written', () => {
  const f = formula({ at: 'x', marks: 1, ask: '', src: '3*x^2', tex: '3x^2', slips: [['3*x', 'Λείπει το τετράγωνο.']] }).key as Extract<Key, { k: 'formula' }>;
  assert.equal(formulaSlip('x+2x', f), 'Λείπει το τετράγωνο.');
  const g = set({ at: 'x', marks: 1, ask: '', v: [[2, Infinity, false, false]], slips: [[[[0, Infinity, false, false]], 'Το πεδίο ορισμού.']] }).key as Extract<Key, { k: 'set' }>;
  assert.equal(setSlip('x > 0', g), 'Το πεδίο ορισμού.');
});

/** As a student types it: seven digits, a decimal comma. */
const typed = (v: number): string => {
  const a = Math.abs(v);
  if (!a || (a >= 1e-3 && a < 1e7)) return String(Number(v.toPrecision(7))).replace('.', ',');
  const e = Math.floor(Math.log10(a));
  return `${String(Number((v / 10 ** e).toPrecision(7))).replace('.', ',')}*10^${e < 0 ? `(${e})` : e}`;
};
const SUBJECTS = Object.keys(EXAM_BANKS).filter((id, i, all) => all.findIndex((x) => EXAM_BANKS[x] === EXAM_BANKS[id]) === i);

test('every named mistake is marked wrong and told its own sentence, never before handing in', () => {
  const wrong: string[] = [];
  let tried = 0;
  for (const id of SUBJECTS) {
    const bank = EXAM_BANKS[id];
    const makes = [...bank.singles.map((s) => s.make), ...new Set([...exercisesOf(bank), ...Object.values(bank.parts).flat()].map((m) => m.make))];
    for (const make of makes) for (let n = 1; n <= 4; n++) {
      const r = new Rand(n * 8 + 3);
      r.paper = n;
      const p = oneQuestion(id, make(r) as MadeQuestion, n, 1);
      if (!p) continue;
      const seen = JSON.stringify(p.view);
      for (const item of p.view.questions[0].items) {
        const key = p.keys[item.id].key;
        if (!('slips' in key) || !key.slips?.length) continue;
        const cases: Array<[ExamAnswers[string], string]> = key.k === 'number' ? key.slips.map(([v, say]) => [typed(v), say]) : key.k === 'formula' ? key.slips.map(([src, say]) => [src, say])
          : key.k === 'choice' ? key.slips.flatMap((say, i): Array<[number, string]> => (say && i !== key.right ? [[i, say]] : []))
          : key.k === 'set' ? key.slips.map(([v, say]) => [v.map(span).join(' ∪ ').replace(/\{,\}/g, ',').replace(/\\infty/g, '∞').replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2') || '∅', say]) : [];
        for (const [said, say] of cases) {
          tried++;
          const m = markPaper(p, { [item.id]: said }).marks.find((x) => x.id === item.id)!;
          if (m.state !== 'wrong' || m.slip !== say) wrong.push(`${id} ${item.ask.slice(0, 60)}: ${said} → ${m.state} «${m.slip ?? ''}», not «${say}»`);
          if (/undefined|NaN|\[object/.test(say)) wrong.push(`${id}: ${say}`);
          if (seen.includes(JSON.stringify(say).slice(1, -1))) wrong.push(`${id}: the student sees «${say}» while writing`);
        }
      }
    }
  }
  assert.deepEqual(wrong.slice(0, 10), []);
  assert.ok(tried > 5000, `only ${tried} tried`);
});

test('what a student is told is part of what a teacher approves', () => {
  const q = (say: string): MadeQuestion => ({ items: [num({ at: 'x', marks: 1, ask: 'α', v: 4, slips: [[2, say]] })] });
  assert.notEqual(textOf(q('ένα')), textOf(q('δύο')));
});

test('the teacher sees what several students did alike', () => {
  const p = oneQuestion('C-2358', { items: [
    num({ at: '5131/4.1', marks: 5, ask: 'Πόσο;', v: 4, slips: [[2, 'Ξεχάστηκε το 2.']] }),
    { item: { at: '5131/4.1', marks: 5, ask: 'Ποιο;', kind: 'choice', options: ['α', 'β', 'γ'] }, key: { k: 'choice', right: 0 }, answer: 'α' },
    { item: { at: ['5131/4.1', '5131/4.1'], marks: 4, ask: 'Σωστό ή λάθος;', kind: 'truth', statements: ['ένα', 'δύο'] }, key: { k: 'truth', right: [true, false], why: ['', ''] }, answer: '' },
  ] }, 1, 1)!;
  const ids = p.view.questions[0].items.map((i) => i.id);
  const sheet = (...said: Array<ExamAnswers[string]>) => { const answers = Object.fromEntries(ids.map((id, i) => [id, said[i]])) as ExamAnswers; return { answers, result: markPaper(p, answers) as ExamResult }; };
  const all = commonMistakes(p.view.questions, [sheet('2', 1, [1, 1]), sheet('2,0', 1, [1, 0]), sheet('4', 2, [1, 1]), sheet('4', 0, [1, 1])]);
  assert.deepEqual(all.map((m) => [m.item, m.kind, m.text, m.n, m.of]), [[ids[2], 'line', 'δύο', 3, 4], [ids[0], 'slip', 'Ξεχάστηκε το 2.', 2, 4], [ids[1], 'chose', 'β', 2, 4]]);
});

test('the calculators know ημ, συν, εφ and the decimal comma', () => {
  const v = (expr: string) => { const r = evaluateExpression(expr, {}, { angleMode: 'deg' }); assert.ok(r.ok, expr); return r.value; };
  close(v('2ημ(30) + 1,5'), 2.5);
  close(v('συν(60)'), 0.5);
  close(v('τοξημ(0,5)'), 30);
  close(v('max(2,5)'), 5);
  const f = compileExpression('χ^2 + εφ(x)', { variables: ['x'] });
  assert.ok(f.ok);
});
