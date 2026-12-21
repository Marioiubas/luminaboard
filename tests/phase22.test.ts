import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswer, compareQuantities, equivalentExpressions, gradeWithRubric, markAnswer, parseQuantity, sanitizeRubric } from '../shared/answerCheck';
import { questionForStudent } from '../server/access';

test('quantities: Greek decimal comma, powers of ten, superscripts', () => {
  assert.equal(parseQuantity('9,81 m/s²')?.value, 9.81);
  assert.ok(Math.abs((parseQuantity('3 × 10⁸ m/s')?.value ?? 0) - 3e8) < 1);
  assert.ok(Math.abs((parseQuantity('3·10^8 m/s')?.value ?? 0) - 3e8) < 1);
});

test('quantities: unit conversion and dimensional analysis', () => {
  assert.equal(compareQuantities('72 km/h', '20 m/s').verdict, 'correct');
  assert.equal(compareQuantities('20 m', '20 m/s').verdict, 'wrong_unit');
  assert.equal(compareQuantities('20', '20 m/s').verdict, 'missing_unit');
  assert.equal(compareQuantities('25 m/s', '20 m/s').verdict, 'wrong_value');
  assert.equal(compareQuantities('2 kN', '2000 N').verdict, 'correct');
});

test('symbolic equivalence: expressions, equations, LaTeX, Greek trig', () => {
  assert.equal(equivalentExpressions('2(x+1)', '2x+2'), true);
  assert.equal(equivalentExpressions('x^2-1', '(x-1)(x+1)'), true);
  assert.equal(equivalentExpressions('x^2+1', '(x+1)^2'), false);
  assert.equal(equivalentExpressions('2y=4x+2', 'y=2x+1'), true);
  assert.equal(equivalentExpressions('F=ma', 'a=F/m'), true);
  assert.equal(equivalentExpressions('F=ma', 'a=F*m'), false);
  assert.equal(equivalentExpressions('\\frac{1}{2}mv^2', 'm v^2/2'), true);
  assert.equal(equivalentExpressions('ημ^2x+συν^2x', '1'), true);
  assert.equal(equivalentExpressions('2ημxσυνx', 'ημ(2x)'), true);
});

test('checkAnswer: numbers inside sentences, partial credit for a missing unit', () => {
  assert.equal(checkAnswer('Η ταχύτητα είναι 72 km/h', '20 m/s').verdict, 'full');
  const m = checkAnswer('20', '20 m/s', 2);
  assert.equal(m.verdict, 'partial');
  assert.equal(m.points, 1);
  assert.match(m.reason || '', /unit/);
  assert.equal(checkAnswer('v = 2x+2', '2(x+1)').verdict, 'full');
  assert.equal(checkAnswer('', '20 m/s').verdict, 'blank');
});

test('a numeric reference never falls into symbolic checking', () => {
  // Words only, against a quantity: marked by key words, not «wrong formula».
  const m = checkAnswer('δεν ξέρω', '20 m/s');
  assert.notEqual(m.kind, 'symbolic');
});

test('rubric grading: criteria met by words or by an equivalent formula', () => {
  const rubric = sanitizeRubric([
    { describe: "names Newton's second law", points: 1, anyOf: ['δεύτερος νόμος Νεύτωνα', "Newton's second law"] },
    { describe: 'gives the formula', points: 1, anyOf: ['F = m a'] },
    { bad: true },
  ])!;
  assert.equal(rubric.length, 2);
  const both = gradeWithRubric('Από τον δεύτερο νόμο του Νεύτωνα: a = F/m', rubric);
  assert.deepEqual(both.met.sort(), ['c1', 'c2']);
  const one = gradeWithRubric('Από τον δεύτερο νόμο του Νεύτωνα', rubric);
  assert.deepEqual(one.missed, ['c2']);
  const mark = markAnswer('Από τον δεύτερο νόμο του Νεύτωνα', { sampleAnswer: '', rubric }, 1);
  assert.equal(mark.verdict, 'partial');
  assert.equal(mark.points, 0.5);
});

test('markAnswer prefers the exact answer, then the model answer key words', () => {
  const q = { answer: '20 m/s', sampleAnswer: 'Η ταχύτητα είναι 20 m/s γιατί διανύει 20 μέτρα κάθε δευτερόλεπτο', topic: 'κινηματική' };
  assert.equal(markAnswer('72 km/h', q).verdict, 'full');
  assert.equal(markAnswer('30 m/s', q).verdict, 'none');
});

test('students never receive the exact answer or rubric before handing in', () => {
  const q = questionForStudent({ id: 'q', prompt: 'p', topic: 't', type: 'short', sampleAnswer: 's', hint: 'h', answer: '20 m/s', rubric: [{ id: 'c1', describe: 'd', points: 1, anyOf: ['x'] }] });
  assert.equal(q.answer, undefined);
  assert.equal(q.rubric, undefined);
  assert.equal(q.sampleAnswer, '');
});
