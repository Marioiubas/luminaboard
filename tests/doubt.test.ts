import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { statements } from '../shared/math/doubt';
import { hand } from '../shared/math/hand';
import { markAnswer } from '../shared/answerCheck';
import { compareMath } from '../shared/math/equivalence';
import { checkSteps } from '../shared/math/steps';

/** Two more sets of whole solutions, each scored once before it was opened (see docs/tutor.md). */
const { right, wrong } = JSON.parse(readFileSync(new URL('./fixtures/doubt.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (t: string) => checkSteps(t, 'el').first;
const status = (t: string, line: number) => checkSteps(t, 'el').lines.filter((l) => l.line === line).map((l) => l.status);

test('a right solution is not called wrong', () => {
  assert.deepEqual(right.filter((t) => first(t) !== null), []);
});
test('the mistakes that were found stay found, on their own line', () => {
  assert.deepEqual(wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('a mistake that is certain stays red, whatever stands around it', () => {
  for (const [t, n] of [
    // A sum that does not come out.
    ['Αριθμητική πρόοδος με α1 = 4 και ω = 3. Να βρείτε τον α20.\nα20 = α1 + 19ω\n=4+19*3=4+54=58', 3],
    ['Να βρείτε τη μέση τιμή των 8, 10, 11, 15, 16\nx̄ = (8 + 10 + 11 + 15 + 16)/5 = 65/5 = 13', 2],
    // «No solution», where every number is one.
    ['Να λυθεί η ανίσωση x² - 2x + 5 > 0\nΔ = 4 - 20 = -16 < 0\nΆρα η ανίσωση είναι αδύνατη, δεν έχει καμία λύση', 3],
    // Half of the solutions of a trigonometric equation.
    ['Να λυθεί η εξίσωση 2συνx - 1 = 0\nσυνx = 1/2 = συν(π/3)\nσυνx = συν(π/3) ⇔ x = 2κπ + π/3, κ∈ℤ\nγια κ=0 παίρνουμε x = π/3', 3],
    // A value that was let in and never turned away.
    ['Να λυθεί η εξίσωση x²/(x-3) = 9/(x-3)\nΠρέπει x-3≠0 δηλαδή x≠3\nx² = 9\nx² - 9 = 0 => (x-3)(x+3) = 0\nx = 3 ή x = -3\nδεκτές και οι δύο, άρα η εξίσωση έχει λύσεις τις 3 και -3', 5],
  ] as Array<[string, number]>) assert.equal(first(t), n, t);
});

test('how many things a line says', () => {
  for (const [t, n] of [['x = 3', 1], ['= x√(9 + 1/x)', 1], ['Άρα x = 3', 1], ['x = 2 ή x = −2', 1], ['για x<1: f(x) = 2', 1], ['x² = 4 ⇔ x = 2 ή x = −2', 3], ['α = 6, β = −3', 1], ['2κ − κ = 4 + 1 ⇔ κ = 5', 1], ['f\'(x) = 2x, οπότε η f είναι γνησίως αύξουσα', 3]] as Array<[string, number]>) assert.equal(statements(t), n, t);
});

test('ways of writing that were read as something else', () => {
  assert.match(hand('ρίζα(2x+3) = x'), /√\(2x\+3\)/u);
  assert.equal(hand('q\n(-0,6)*(-0,8)=0,48').split('\n')[1], '(-0,6)*(-0,8)=0,48');
  for (const [t, n] of [
    // The domain of f, not D·f.
    ['f(x)=(2x+1)/(x-1)\nDf=R-{1}\nf\'(x)=(2(x-1)-(2x+1))/(x-1)^2=-3/(x-1)^2', null],
    // A division, and the product of two vectors.
    ['Αριθμητική πρόοδος με 2α1 = 6\nα1 = 6 : 2 = 3', null], ['Αριθμητική πρόοδος με 2α1 = 6\nα1 = 6 : 2 = 4', 2],
    ['α=(k,2), β=(-3,3). Για ποιο k είναι κάθετα;\n(k,2)*(-3,3)=-3k+6=0\nk=2\nπχ k=2: (2,2)*(-3,3)=-6+6=0', null],
    // The task after its equation.
    ['3^(x+1)+3^(x-1)=30 , να βρεθει το x\n3^x(3+1/3)=30\n3^x=9\nx=2', null], ['3^(x+1)+3^(x-1)=30 , να βρεθει το x\n3^x(3+1/3)=30\n3^x=9\nx=3', 4],
    // 2^x = 4 does not say x = 4; far out, 4^x, 6^x and 9^x are all nearly 0.
    ['Να λυθεί η εξίσωση 2^(x+1)+2^x=12\n2^x(2+1)=12\n2^x=4\nx=2', null],
    ['Να λύσετε την εξίσωση 2·4^x − 5·6^x + 3·9^x = 0\n2·(4/9)^x − 5·(2/3)^x + 3 = 0\nΘέτω ω = (2/3)^x > 0, οπότε 2ω² − 5ω + 3 = 0', null],
    // E(α) is an area, not e·α.
    ['Έστω f(x) = 1/x² και α > 1. Να βρείτε το α ώστε E(α) = 3/4\nE(α) = ∫₁^α 1/x² dx = 1 − 1/α\nE(α) = 3/4 ⇔ 1/α = 1/4 ⇔ α = 4', null],
  ] as Array<[string, number | null]>) assert.equal(first(t), n, t);
});

test('a line that says several things and leads nowhere is asked about', () => {
  const t = right.find((s) => status(s, 1).length && checkSteps(s, 'el').lines.some((l) => l.status === 'care' && /Δεν βλέπω πώς|Κάτι εδώ δεν/.test(l.say ?? '')));
  assert.ok(t); const c = checkSteps(t, 'el'); assert.equal(c.first, null); assert.equal(c.end === 'done', false);
});

test('a value the exercise shuts out is not an answer', () => {
  const start = 'Να βρείτε κ > 0 ώστε ∫₀^κ (2x + 3)dx = 10.\n[x² + 3x]₀^κ = κ² + 3κ\nκ² + 3κ − 10 = 0, Δ = 9 + 40 = 49\n';
  assert.equal(checkSteps(`${start}κ = (−3 ± 7)/2, άρα οι τιμές που ζητάμε είναι κ = 2 και κ = −5`).first, 4);
  for (const end of ['κ = 2 ή κ = −5, που απορρίπτεται', 'κ = 2 ή κ = −5\nΆρα κ = 2']) assert.equal(checkSteps(start + end).first, null, end);
  assert.equal(checkSteps(`${start.replace('κ > 0', 'κ')}κ = 2 ή κ = −5`).first, null);
});

test('roots with an index and logarithms with a low base, however they are typed', () => {
  for (const [a, b, want] of [
    ['\\sqrt[3]{8}', '2', 'equal'], ['\\sqrt[3]{x^2}', 'x^{2/3}', 'equal'], ['\\sqrt[3]2', '2^{1/3}', 'equal'], ['\\sqrt[3]{2}', '2\\sqrt{3}', 'different'],
    ['\\sqrt[4]{4}\\cdot\\sqrt{8}', '4', 'equal'], ['∛8', '2', 'equal'], ['³√27', '3', 'equal'], ['x³√4', '2x^3', 'equal'], ['\\sqrt[3]{\\frac{8}{27}}', '2/3', 'equal'],
    ['\\log_28', '3', 'equal'], ['\\log_{2}8', '3', 'equal'], ['\\log_{10}100', '2', 'equal'], ['\\log_23\\cdot\\log_38', '3', 'equal'], ['log_2(8)', '3', 'equal'], ['\\log_28', '4', 'different'],
  ] as const) assert.equal(compareMath(a, b).verdict, want, `${a} | ${b}`);
});

test('found on the last unseen set', () => {
  const A = 'Δίνεται $A(x)=|x-1|+|x-5|$. α) Να γράψετε το $A(x)$ χωρίς απόλυτες τιμές. β) Να λύσετε την εξίσωση $A(x)=6$.\nΑν $x<1$: $A=1-x+5-x=6-2x$.\nΑν $1\\le x\\le5$: $A=x-1+5-x=4$.\nΑν $x>5$: $A=x-1+x-5=';
  const Y = 'Έστω Μ(x1,y1) σημείο της υπερβολής x^2/4 - y^2 = 1.\na=2, b=1 άρα ασύμπτωτες y = x/2 και y = -x/2\nδηλαδή x-2y=0 και ';
  for (const [t, n] of [
    [`${A}2x-6$.`, null], [`${A}2x-4$.`, 4], [`${Y}x+2y=0`, null],
    ['$\\Gamma=\\log_23\\cdot\\log_38$\nγ) $\\log_38=\\frac{\\log_28}{\\log_23}=\\frac{3}{\\log_23}$, άρα $\\Gamma=3$', null],
    ['$A=\\sqrt[3]{2}\\cdot\\sqrt[6]{16}$ και $B=A^2$.\n$A=2^{\\frac{1}{3}}\\cdot2^{\\frac{4}{6}}=2$', null],
    // f(x) = 0 at the end of a product does not say what f is.
    ["$f'(x)e^{-x^2}-2xe^{-x^2}f(x)=0$\nΓια $x=0$: $c=f(0)\\cdot1=1$", null],
  ] as Array<[string, number | null]>) assert.equal(first(t), n, t);
  // Half a line, or nothing but signs: read without falling over.
  for (const t of ['= και y = -x/2\nδηλαδή x-2y=0 και =', '=\n=', '= =\nx=2']) assert.ok(checkSteps(t).lines.length, t);
  assert.equal(statements('Άρα $\\theta=60°$, δηλαδή $\\theta=\\pi/3$'), 1);
});

test('running out of time never calls a right line wrong', () => {
  const now = Date.now, texts = [
    'Λυσε |x-1| + |x-4| = 5\nαν x<1: 1-x+4-x=5 -> -2x=0 -> x=0 δεκτη\nαν 1<=x<=4: x-1+4-x=5 -> 3=5 αδυνατο\nαν x>4: x-1+x-4=5 -> 2x=10 -> x=5 δεκτη\nλυσεις 0 και 5',
    'Να υπολογίσετε το ∫₂³ 1/(x² − 1) dx.\nΨάχνω A, B με 1/(x² − 1) = A/(x − 1) + B/(x + 1), δηλαδή 1 = A(x + 1) + B(x − 1).\nx = 1: A = 1/2. x = −1: B = −1/2.\n∫₂³ 1/(x² − 1) dx = ½[ln|x − 1| − ln|x + 1|]₂³\n= ½(ln2 − ln4 − ln1 + ln3) = ½ln(3/2)',
  ];
  // A phone that stands still for six seconds, once, at one moment or another.
  let asked = 0, at = Infinity, add = 0;
  Date.now = () => { if (++asked === at) add += 6000; return now() + add; };
  try {
    for (const t of texts) {
      at = Infinity; asked = 0; checkSteps(t); const all = asked;
      for (let k = 1; k <= all; k += Math.ceil(all / 7)) { asked = 0; at = k; assert.deepEqual(checkSteps(t).lines.filter((l) => l.status === 'wrong' || l.status === 'care'), [], `${k} of ${all}: ${t}`); }
    }
    // A mistake that is seen for what it is stays a mistake.
    const bad = 'Να λυθεί η εξίσωση x² − 5x + 6 = 0\nΔ = 25 − 24 = 2\nx = 3 ή x = 2'; at = Infinity; asked = 0; checkSteps(bad); at = asked - 1; asked = 0; assert.equal(checkSteps(bad).first, 2);
  } finally { Date.now = now; }
});

test('a root or a logarithm as an answer is worked out, not looked up as a word', () => {
  const points = (answer: string, sampleAnswer: string) => markAnswer(answer, { sampleAnswer }).points;
  for (const [a, b, n] of [['\\sqrt[3]{2}', '2^{1/3}', 1], ['∛2', '\\sqrt[3]{2}', 1], ['2\\sqrt{3}', '\\sqrt[3]{2}', 0], ['\\frac{1}{2}', '\\frac{2}{4}', 1], ['\\log_28', '\\log_216', 0], ['\\ln 8', '3\\ln 2', 1]] as const) assert.equal(points(a, b), n, `${a} | ${b}`);
});
