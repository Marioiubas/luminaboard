import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSteps } from '../shared/math/steps';
import { outcome } from '../shared/math/evidence';

/** The conditions of a theorem, false converses, cases, and what a sentence says about a function. */
const of = (...lines: string[]) => checkSteps(lines.join('\n'));
const at = (line: number, status: string, says: RegExp, ...lines: string[]) => {
  const c = of(...lines), l = c.lines.filter((q) => q.line === line).pop();
  assert.equal(l?.status, status, `${lines[line - 1]}: ${JSON.stringify(c.lines)}`);
  assert.match(l?.say ?? l?.slip ?? '', says);
  if (status === 'wrong') assert.equal(c.first, line);
};
const fine = (...lines: string[]) => { const c = of(...lines); assert.equal(c.first, null, JSON.stringify(c.lines)); assert.notEqual(outcome(c).is, 'wrong'); assert.notEqual(outcome(c).is, 'care', JSON.stringify(c.lines)); };

test('Bolzano: a function with a hole, values of the same sign, a condition never written', () => {
  at(3, 'wrong', /δεν ορίζεται στο \$x=0\$/, 'f(x)=1/x', 'f(-1)=-1<0, f(1)=1>0', 'Από Θ. Bolzano υπάρχει ξ στο (-1,1) με f(ξ)=0');
  at(3, 'wrong', /ίδιο πρόσημο/, 'f(x)=x²+1', 'f συνεχής στο [0,2]', 'Από Θ. Bolzano στο [0,2] υπάρχει ρίζα');
  at(3, 'care', /συνεχής/, 'f(x)=x³+x-1', 'f(0)=-1<0, f(1)=1>0', 'Από Θ. Bolzano υπάρχει ρίζα στο (0,1)');
  fine('f(x)=x³+x-1', 'f συνεχής στο [0,1] ως πολυωνυμική', 'f(0)=-1<0, f(1)=1>0', 'Από Θ. Bolzano υπάρχει ρίζα στο (0,1)');
});

test('Rolle and the mean value theorem: a corner, unequal ends, a letter for the interval', () => {
  at(3, 'wrong', /παραγωγίσιμη/, 'f(x)=|x|', 'f συνεχής στο [-1,1] και f(-1)=f(1)=1', 'Από Θ. Rolle υπάρχει ξ στο (-1,1) με f\'(ξ)=0');
  at(3, 'wrong', /ίσες τιμές/, 'f(x)=x²', 'f συνεχής στο [0,1], παραγωγίσιμη στο (0,1)', 'Από Θ. Rolle στο [0,1] υπάρχει ξ με f\'(ξ)=0');
  fine('f(x)=2x-συνx', 'f παραγωγίσιμη στο ℝ, άρα και συνεχής', 'f(0)=-1<0 και f(π/2)=π>0, από Θ. Bolzano έχει ρίζα στο (0,π/2)', 'Έστω δύο ρίζες ρ1<ρ2. Από Θ. Rolle στο [ρ1,ρ2] υπάρχει ξ με f\'(ξ)=0');
});

test('false converses: Bolzano, Fermat at an end, De L’Hospital', () => {
  at(3, 'wrong', /δεν λέει/, 'f(x)=(x-1)², στο [0,2]', 'f(0)=1, f(2)=1, άρα f(0)·f(2)>0', 'Δεν ισχύει το Θ. Bolzano, άρα δεν υπάρχει ρίζα στο (0,2)');
  at(2, 'wrong', /εσωτερικό/, 'Η f(x)=e^x-αx, x∈[0,1], έχει μέγιστο στο x=1', 'Από Θ. Fermat είναι f\'(1)=0');
  at(2, 'wrong', /De L’Hospital/, 'lim_{x→1} (x²+1)/(x+1)', 'από De L\'Hospital =lim_{x→1} (2x)/1=2');
});

test('continuity, the values taken, extrema', () => {
  at(1, 'wrong', /συνεχής/, 'f(x)=1/(x-1) συνεχής στο [0,3]');
  at(3, 'wrong', /-1/, 'f(x)=x²-2x, x∈[0,3]', 'f(0)=0, f(3)=3', 'Άρα f([0,3])=[0,3]');
  at(3, 'wrong', /ακρότατο/, 'f(x)=2|x-3|+x', 'για x>3 f\'(x)=3, για x<3 f\'(x)=-1', 'Η f δεν έχει ακρότατα');
  at(2, 'wrong', /ορίζεται|ένωσ|διάστημα/, 'f(x)=1/x', 'Η f είναι γνησίως φθίνουσα στο (-∞,0)∪(0,+∞)');
});

test('limits from the two sides', () => {
  at(1, 'wrong', /αριστερά/, 'lim_{x→2} (x+1)/(x-2)=+∞');
  at(3, 'wrong', /αριστερά είναι \$0\$/, 'f(x)=e^(1/x)', 'u=1/x', 'οπότε lim_{x→0} e^(1/x)=lim_{u→+∞} e^u=+∞');
  fine('Υπάρχει το lim_{x→3} |x-3|/(x²-9) ;', 'x→3+: |x-3|=x-3, άρα (x-3)/((x-3)(x+3))=1/(x+3) → 1/6', 'x→3-: |x-3|=-(x-3), άρα -1/(x+3) → -1/6', 'Άρα το όριο στο 3 δεν υπάρχει');
});

test('integrals: across a hole, and an area with two signs', () => {
  at(2, 'wrong', /δεν ορίζεται/, 'I=∫_{-1}^{2} dx/x', 'I=[ln|x|]_{-1}^{2}=ln2');
  at(2, 'wrong', /εμβαδόν/, 'Εμβαδόν της f(x)=x³-x με τον x\'x από -1 έως 1', 'Ε=∫_{-1}^1 (x³-x)dx=0');
  fine('Εμβαδόν της f(x)=x³-x με τον x\'x από -1 έως 1', 'Στο [-1,0] f(x)≥0, στο [0,1] f(x)≤0', 'Ε=∫_{-1}^1 |f(x)|dx=∫_{-1}^0 (x³-x)dx-∫_0^1 (x³-x)dx');
});

test('cases: written in many ways, and the answer they end in', () => {
  for (const [a, b] of [['Περίπτωση 1: x≥3. Τότε', 'Περίπτωση 2: x<3. Τότε'], ['• x≥3:', '• x<3:'], ['α) Αν x≥3,', 'β) Αν x<3,'], ['Για x≥3 είναι', 'Για x<3 είναι']]) {
    fine('|x-3|=2x', `${a} x-3=2x ⇔ x=-3, απορρίπτεται`, `${b} 3-x=2x ⇔ x=1, δεκτή`, 'Άρα x=1');
    at(4, 'wrong', /δεν επαληθεύει/, '|x-3|=2x', `${a} x-3=2x ⇔ x=-3`, `${b} 3-x=2x ⇔ x=1`, 'Άρα x=1 ή x=-3');
  }
  fine('√(2x-1)>x-2', 'Ορίζεται για x≥1/2', 'α) 1/2≤x<2: ισχύει', 'β) x≥2: 2x-1>(x-2)² ⇔ x²-6x+5<0 ⇔ 1<x<5', 'άρα 2≤x<5', 'Από α), β): x∈[1/2,5)');
  fine('Για το lim_{x→-∞} (√(4x²+1)+x)/(x-1)', 'Για x<0: √(4x²+1)=|x|√(4+1/x²)=-x√(4+1/x²)');
});

test('an inequality multiplied by something of unknown sign, or squared', () => {
  at(2, 'wrong', /./, 'x/(x-1)≥2', 'x≥2(x-1)', 'x≤2');
  fine('(x+1)/(x-2)>3', 'Αν x>2: x+1>3x-6 ⇔ x<7/2, άρα 2<x<7/2', 'Αν x<2: x+1<3x-6 ⇔ x>7/2, αδύνατο', 'Λύσεις: x∈(2,7/2)');
});

test('the first mistake is the line that is marked wrong', () => {
  const c = of('√(x+3)=x-3', 'x+3=(x-3)²', 'x²-7x+6=0', 'x=1 ή x=6');
  assert.equal(c.end, 'wrong');
  assert.equal(c.lines.find((l) => l.line === c.first)?.status, 'wrong');
  assert.deepEqual(c.lines.filter((l) => l.status === 'wrong').map((l) => l.line), [c.first]);
});

test('a function with a parameter after the printed minus is read whole', () => {
  for (const [f, d] of [['x² − αx + α', '2x − α'], ['x² - λx + 1', '2x - λ'], ['e^x − αx − 1', 'e^x − α'], ['ln x − αx', '1/x − α']]) for (const n of ['f', 'g'])
    assert.equal(of(`${n}(x) = ${f}`, `${n}'(x) = ${d}`).first, null, `${n}(x) = ${f}`);
  const c = of('Ε(x) = 10x − x²', "Ε'(x) = 10 − 2x, Ε'(x) = 0 ⇔ x = 5");
  assert.deepEqual([c.first, c.end], [null, 'done']);
  assert.equal(of('Ε(x) = 10x − x²', "Ε'(x) = 10 − 2x, Ε'(x) = 0 ⇔ x = 4").first, 2);
});

test('an equation with no answer does not hand its place to the line under it', () => {
  assert.equal(of('(x^2-1)/(x-1)=2', 'x+1=2', 'x=1').end, 'wrong');
  assert.equal(of('Να λυθούν οι |x − 3| ≤ 2 και |x + 1| > 4 και να βρεθούν οι κοινές λύσεις', '|x − 3| ≤ 2 ⇔ 1 ≤ x ≤ 5', '|x + 1| > 4 ⇔ x < −5 ή x > 3', 'Κοινές λύσεις: 3 < x ≤ 5').first, null);
});

test('a difference of two functions, values worked out, and a value that is taken', () => {
  const h = ['Δίνονται οι f(x)=e^x και g(x)=3-x. Νδο οι C_f, C_g έχουν κοινό σημείο', 'Θεωρώ την h(x)=f(x)-g(x)=e^x+x-3, x∈ℝ', 'h συνεχής στο [0,1] ως άθροισμα συνεχών', 'h(0)=1+0-3=-2<0, h(1)=e+1-3=e-2>0 οπότε h(0)·h(1)<0', 'Θ. Bolzano ⇒ υπάρχει x0∈(0,1): h(x0)=0'];
  assert.equal(of(...h).first, null);
  assert.ok(!of(...h).lines.some((l) => l.status === 'care'));
  const between = (v: string) => of('f(x) = x² − 4x + 5, x ∈ [0, 3]', 'Η f είναι συνεχής στο [0, 3]', 'f(0) = 5 και f(3) = 2', `Από το Θ.Ε.Τ. δεν υπάρχει x₀ ∈ [0, 3] με f(x₀) = ${v}`).first;
  assert.deepEqual([between('1,5'), between('0,5')], [4, null]);
});

test('small digits on an integral, and one integral with two values', () => {
  assert.equal(of('Εμβαδόν της f(x) = x² − 1 από x = 0 έως x = 2', 'E = ∫₀² f(x) dx = ∫₀² (x² − 1) dx', '= [x³/3 − x]₀² = 2/3').first, 2);
  const parts = (sign: string, end: string) => of('I = ∫₀^(π/2) x·ημx dx', `I = [−x·συνx]₀^(π/2) ${sign} ∫₀^(π/2) συνx dx`, `I = 0 ${sign} 1 = ${end}`).first;
  assert.deepEqual([parts('−', '−1'), parts('+', '1')], [2, null]);
});

interface Item { id: string; text: string; kind: 'right' | 'wrong' | 'unstated'; line: number | null }
const ALL: Item[] = JSON.parse(readFileSync(new URL('./fixtures/theorem-solutions.json', import.meta.url), 'utf8'));
for (const part of [0, 1, 2, 3]) test(`no right solution of the ${ALL.length} is called wrong, most mistakes are found (${part + 1}/4)`, () => {
  const mine = ALL.filter((_, i) => i % 4 === part), read = mine.map((q) => ({ q, c: checkSteps(q.text) }));
  assert.deepEqual(read.filter(({ q, c }) => q.kind === 'right' && c.first !== null).map(({ q }) => q.id), []);
  const wrong = read.filter(({ q }) => q.kind === 'wrong'), found = wrong.filter(({ c }) => c.first !== null);
  assert.ok(found.length >= 0.7 * wrong.length, `${found.length} of ${wrong.length}`);
  for (const { q, c } of read) if (c.first !== null) assert.equal(c.lines.find((l) => l.line === c.first && l.status === 'wrong') !== undefined, true, q.id);
});
