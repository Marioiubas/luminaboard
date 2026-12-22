import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswer, equivalentExpressions, markAnswer } from '../shared/answerCheck';
import { compareMath } from '../shared/math/equivalence';

/** Second review: rigorous equivalence and final-answer marking. Every pair is tried both ways round. */
const PAIRS: Array<[string, string, string]> = [
  ['sqrt(x^2)','x','different'],
  ['sqrt(x^2)','abs(x)','equal/same'],
  ['√(x²)','|x|','equal/same'],
  ['ln(x^2)','2ln(x)','equal/region'],
  ['x^2/x','x','equal/points'],
  ['(x^2-1)/(x-1)','x+1','equal/points'],
  ['y^2=x^2','y=x','different'],
  ['x^2=4','x=2','different'],
  ['x^2=4','x=2 ή x=-2','equal'],
  ['x=±2','x^2=4','equal'],
  ['x*y=0','x=0','different'],
  ['sin(x)^2+cos(x)^2','1','equal/same'],
  ['ημ²x+συν²x','1','equal/same'],
  ['F=m*a','a=F/m','equal'],
  ['F=ma','a=F*m','different'],
  ['sqrt(x)','x^(1/2)','equal/same'],
  ['x','x+0.0000001','different'],
  ['ln(-x^2-1)','ln(-x^2-1)','inconclusive'],
  ['v=sqrt(2gh)','v^2=2gh','equal'],
  ['T=2π√(L/g)','T=2π√L/√g','equal'],
  ['G*M*m/r^2','G*m^2/r^2','different'],
  ['G*M*m/r^2','G m M/r²','equal/same'],
  ['v=v0+at','v=at+v_0','equal'],
  ['v=v0+at','v=at','different'],
  ['v = v_{0} + a t','t=(v-v0)/a','equal'],
  ['(x-1)^2=0','x=1','equal'],
  ['x^2+1=0','x^2+2=0','inconclusive'],
  ['\\frac{1}{2}mv^2','m v^2/2','equal/same'],
  ['2ημxσυνx','ημ(2x)','equal/same'],
  ['ημ2x','2ημxσυνx','equal/same'],
  ['x^2+1','(x+1)^2','different'],
  ['2y=4x+2','y=2x+1','equal'],
  ['f(x)=sqrt(x^2)','y=x','different'],
  ['f(x)=2x+1','f(x)=1+2x','equal'],
  ['1/3','0.333','different'],
  ['2','2','equal/same'],
  ['E=mc^2','m=E/c^2','equal'],
  ['x^3','x*x*x','equal/same'],
  ['(a+b)^3','a^3+3a^2b+3ab^2+b^3','equal/same'],
  ['e^(ln x)','x','equal/region'],
  ['1/(x-2)','(x+2)/(x^2-4)','equal/points'],
  ['tan(x)','sin(x)/cos(x)','equal/same'],
  ['x^2-5x+6=0','x=2 or x=3','equal'],
  ['x^2-5x+6=0','x=2','different'],
  ['x+','x','inconclusive'],
  ['x=2y+1','y=(x-1)/2','equal'],
  ['P=V*I','P=I^2*R','different'],
  ['log(100)','2','equal/same'],
  ['sqrt(8)','2sqrt(2)','equal/same'],
  ['v^2=v0^2+2as','v=√(v0²+2as)','equal'],
  ['10^(-3)','0.001','equal/same'],
  ['x=4^(1/2)','x=2','equal'],
  ['(-x)^2','x^2','equal/same'],
  ['-x^2','x^2','different'],
  ['λ=c/f','f=c/λ','equal'],
  ['x(x-1)=0','x=0','different'],
  ['sqrt(x)^2','x','equal/region'],
  ['e^x*e^y','e^(x+y)','equal/same'],
  ['x^2+y^2=1','y=sqrt(1-x^2)','different'],
];

test('equivalence: same, different, or honestly inconclusive, on the whole real line', () => {
  for (const [a, b, want] of PAIRS) {
    for (const [p, q] of [[a, b], [b, a]]) {
      const r = compareMath(p, q);
      assert.equal(want.includes('/') ? `${r.verdict}/${r.domain}` : r.verdict, want, `${p}  vs  ${q}`);
    }
  }
});

test('equivalence: a counterexample is given, and algebra without functions is settled exactly', () => {
  const r = compareMath('sqrt(x^2)', 'x');
  assert.ok((r.example?.x ?? 0) < 0, 'they differ for a negative x');
  assert.equal(compareMath('(a+b)^2', 'a^2+2ab+b^2').proof, 'exact');
  assert.equal(compareMath('ημ^2x+συν^2x', '1').proof, 'sampled');
  assert.equal(compareMath('sqrt(v^2)', 'v').assumed, 'positive');
  assert.equal(compareMath('sqrt(v^2)', 'v', { assume: 'real' }).verdict, 'different');
  assert.equal(equivalentExpressions('ln(x^2)', '2ln(x)'), null === null ? false : false);
  assert.equal(equivalentExpressions('x+', 'x'), null);
});

const v = '20 m/s';
const ANSWERS: Array<[string, string, string]> = [
  ['Δεν είναι 20 m/s, είναι 30 m/s',v,'none'],
  ['20 m/s ή 30 m/s',v,'unchecked'],
  ['v = 20 m/s',v,'full'],
  ['v0 = 20 m/s άρα v = 45 m/s',v,'none'],
  ['Αρχικά βρήκα 30 m/s αλλά η σωστή απάντηση είναι 20 m/s',v,'full'],
  ['Αρχικά βρήκα 20 m/s αλλά τελικά είναι 30 m/s',v,'none'],
  ['5*4 = 20 m/s',v,'full'],
  ['v = 5·4 = 20 m/s',v,'full'],
  ['s = 100 m, t = 5 s, v = 20 m/s',v,'full'],
  ['v = 20 m/s = 72 km/h',v,'full'],
  ['20 m/s σε 5 s',v,'full'],
  ['20',v,'partial'],
  ['20 m',v,'partial'],
  ['Η ταχύτητα είναι 72 km/h',v,'full'],
  ['20 μέτρα ανά δευτερόλεπτο',v,'full'],
  ['v0 = 0 m/s, v = 20 m/s',v,'full'],
  ['v = 100 m / 5 s = 20 m/s',v,'full'],
  ['v=s/t=100/5=20m/s',v,'full'],
  ['είναι 30 m/s και όχι 20 m/s',v,'none'],
  ['είναι 20 m/s και όχι 30 m/s',v,'full'],
  ['20 m/s is wrong, it is 30 m/s',v,'none'],
  ['v = 20 m/s, v = 30 m/s',v,'unchecked'],
  ['30 m/s, 40 m/s',v,'none'],
  ['F=10 N, m=2 kg, a=5 m/s²','5 m/s²','full'],
  ['F = 10 N m = 2 kg άρα a = 5 m/s^2','5 m/s²','full'],
  ['a = F/m = 10/2 = 5 m/s²','5 m/s^2','full'],
  ['x = 20 ... τελικά 25','20','none'],
  ['x=4','4','full'],
  ['είναι 4 και τέλος','4','full'],
  ['4','4','full'],
  ['η απάντηση στην ερώτηση 3 είναι 4','4','full'],
  ['7-3=4','4','full'],
  ['7-3 = 4','4','full'],
  ['-4','-4','full'],
  ['x = -4','-4','full'],
  ['−4','4','none'],
  ['3·10^8 m/s','300000000 m/s','full'],
  ['c = 3 × 10⁸ m/s','3·10^8 m/s','full'],
  ['1.000 m','1 km','full'],
  ['9,81 m/s²','9.81 m/s^2','full'],
  ['The answer is 20 m/s because it covers 100 m in 5 s',v,'full'],
  ['First I got 20 m/s. So the answer is 25 m/s',v,'none'],
  ['50%','0.5','full'],
  ['0,5','50%','full'],
  ['50','50%','partial'],
  ['1.000','1','full'],
  ['μηδέν','0 m/s','partial'],
  ['είκοσι m/s',v,'full'],
  ['v = 20 m/s επειδή 100 m : 5 s',v,'full'],
  ['20 m/s - 5 m/s = 15 m/s',v,'none'],
  ['από 20 m/s σε 30 m/s',v,'unchecked'],
  ['20±1 m/s',v,'full'],
  ['5','x+1','none'],
  ['P = 20 W και E = 100 J','100 J','full'],
  ['η ταχύτητα είναι 20 και η επιτάχυνση 5',v,'unchecked'],
  ['30°','30°','full'],
  ['H2O έχει 18 g/mol','18 g/mol','full'],
  ['x1 = 2, x2 = 4','4','full'],
  ['20 m/s⇒ 30 m/s',v,'none'],
  ['1) 20 m/s',v,'full'],
  ['περίπου 20,1 m/s',v,'full'],
  ['20 m/s ή 72 km/h',v,'full'],
  ['t = 5 s v = 20 m/s',v,'full'],
  ['θα είναι 20 m/s ή ίσως 25 m/s, άρα 20 m/s',v,'full'],
  ['άρα 20 m/s ή 25 m/s',v,'unchecked'],
  ['5 F = 10 N','10 N','full'],
  ['2 kg * 5 m/s² = 10 N','10 N','full'],
  ['δεν ξέρω',v,'none'],
  ['v = 2x+2','2(x+1)','full'],
  ['x','sqrt(x^2)','none'],
  ['|x|','√(x²)','full'],
  ['2ln x','ln(x^2)','partial'],
  ['x','x^2/x','full'],
  ['x=2','x^2=4','none'],
  ['x=2 ή x=-2','x^2=4','full'],
  ['2x+1','y=2x+1','full'],
  ['v = at = 2t','v=2t','full'],
  ['x++','x+1','unchecked'],
  ['a = F/m','F = m a','full'],
  ['8:4=2','2','full'],
  ['20m/s.',v,'full'],
  ['(20 m/s)',v,'full'],
  ['«20 m/s»',v,'full'],
];

test('numeric answers: what the student concludes is marked, contradictions go to the teacher', () => {
  for (const [answer, reference, want] of ANSWERS) {
    const m = checkAnswer(answer, reference);
    assert.equal(m.verdict, want, `${answer}  (expected ${reference}): ${m.reason ?? ''}`);
    if (want === 'unchecked') {
      assert.equal(m.review, true, answer);
      assert.equal(m.points, 0, answer);
    }
  }
});

test('an answer without a number does not pass a numeric question on its key words', () => {
  const q = { answer: v, sampleAnswer: 'Η ταχύτητα είναι 20 m/s γιατί διανύει 100 μέτρα', topic: 'κινηματική' };
  assert.equal(markAnswer('Η ταχύτητα είναι σταθερή και διανύει μέτρα', q).verdict, 'none');
});
