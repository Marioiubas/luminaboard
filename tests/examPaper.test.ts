/** Exam papers: form, sections, what is hidden, marking. Whether the answers are true is in examTruth.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS, examFormOf, examPaperOf } from '../shared/curriculum/index';
import { readNumber, readNumbers, readSet, sameFormula, sameNumber, sameSet, unitsAsked } from '../shared/exam/answers';
import { examPlace } from '../shared/exam/places';
import { EXAM_SUBJECTS, type ExamAnswers } from '../shared/exam/types';
import { EXAM_BANKS, examSections, isScope, makePaper, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { Rand, span } from '../server/exam/kit';
import { judgeSecrets } from '../server/lab/glossaJudge';

const SCHOOL = ['A-2027', 'B-2049', 'B-2052', 'C-5308', 'A-2028', 'B-2050', 'A-2032', 'B-2056', 'A-2033', 'B-2040', 'A-2024', 'B-2044', 'C-2068', 'B-5302', 'A-2019', 'B-2039', 'A-2029', 'B-2053'];
/** The school subjects whose parts are not four of 25. */
const OWN_MARKS: Record<string, number[]> = { 'B-5302': [20, 30, 30, 20], 'A-2019': [30, 30, 30, 10], 'B-2039': [50, 50], 'A-2029': [35, 30, 20, 15], 'B-2053': [35, 30, 20, 15] };
/** Three hours inside the school too. */
const LONG = ['A-2029', 'B-2053'];
const SCIENCE = ['A-2032', 'B-2056', 'A-2033', 'B-2040'];
const SUBJECTS = ['C-2355', 'C-2358', 'C-2086', 'C-2079', 'C-2360', 'C-2064', ...SCHOOL];
const partsOf = (s: string) => examPaperOf(s)!.parts.map((x) => x.id);
const plainTeX = (s: string) => s.replace(/\{,\}/g, ',').replace(/\\infty/g, '∞').replace(/\$/g, '');

test('no wrong number passes: the tolerance is a share of the answer, and small', () => {
  for (const s of EXAM_SUBJECTS) for (let seed = 1; seed <= 60; seed++) {
    const p = makePaper(s, seed)!, said: ExamAnswers = {};
    for (const q of p.view.questions) for (const i of q.items) {
      const { key } = p.keys[i.id];
      if (key.k !== 'number') continue;
      assert.ok(key.tol <= 0.05, `${s} ${seed} ${i.ask}: ${key.tol}`);
      if (Number.isFinite(key.v)) said[i.id] = String(key.v * 1.2 + (key.v < 0 ? -1 : 1));
    }
    for (const m of markPaper(p, said).marks) if (m.id in said) assert.equal(m.got, 0, `${s} ${seed} ${m.id}: ${said[m.id]} for ${m.answer}`);
  }
});

test('a unit of two parts is read however its dot is typed', () => {
  for (const x of ['12 kg·m/s', '12 kg m/s', '12kg.m/s', '12 kg*m/s', '12 Kgm/s', '12']) assert.equal(readNumber(x, ['kg·m/s']), 12, x);
  for (const x of ['12 kg', '12 m/s', '12 N']) assert.equal(readNumber(x, ['kg·m/s']), null, x);
  assert.equal(readNumber('3.5 m/s', ['m/s']), 3.5);
});

/** What a student who knows everything writes. */
function rightAnswers(p: ExamPaperMade): ExamAnswers {
  const out: ExamAnswers = {};
  for (const q of p.view.questions) for (const i of q.items) {
    const { key } = p.keys[i.id];
    if (key.k === 'choice') out[i.id] = key.right;
    else if (key.k === 'truth') out[i.id] = key.right.map(Number);
    else if (key.k === 'match') out[i.id] = key.right;
    else if (key.k === 'number') out[i.id] = String(Number(key.v.toPrecision(8))).replace('.', ',');
    else if (key.k === 'numbers') out[i.id] = key.v.join(' ');
    else if (key.k === 'formula') out[i.id] = key.src;
    else if (key.k === 'set') out[i.id] = key.v.map((s) => plainTeX(span(s)).replace(', ', '; ')).join(' ∪ ') || '∅';
    else if (key.k === 'words') out[i.id] = key.want.map((w) => w[0]).join('\n');
    else if (key.k === 'code') out[i.id] = judgeSecrets[i.task!.id].solution;
  }
  return out;
}

test('every paper has the official form: four parts of 25, or as its form says, 180 minutes, or 120 inside the school', () => {
  for (const s of SUBJECTS) for (let seed = 1; seed <= 150; seed++) {
    const p = makePaper(s, seed)!;
    assert.ok(p, `${s} ${seed}`);
    assert.equal(p.view.minutes, SCHOOL.includes(s) && !LONG.includes(s) ? 120 : 180);
    assert.equal(p.view.minutes, examFormOf(s)!.minutes);
    assert.equal(p.view.marks, 100);
    assert.deepEqual(p.view.questions.map((q) => q.id), SCHOOL.includes(s) ? ['1', '2', '3', '4'].slice(0, OWN_MARKS[s]?.length ?? 4) : ['Α', 'Β', 'Γ', 'Δ']);
    for (const [n, q] of p.view.questions.entries()) {
      const marks = OWN_MARKS[s]?.[n] ?? 25;
      assert.equal(examPaperOf(s)!.parts[n].marks, marks, `${s} ${q.id}`);
      assert.equal(q.marks, marks, `${s} ${seed} ${q.id}`);
      assert.equal(q.items.reduce((a, i) => a + i.marks, 0), marks, `${s} ${seed} ${q.id}`);
    }
    const ids = p.view.questions.flatMap((q) => q.items.map((i) => i.id));
    assert.equal(new Set(ids).size, ids.length, `${s} ${seed} ${ids}`);
    for (const i of p.view.questions.flatMap((q) => q.items)) {
      const { key } = p.keys[i.id];
      if (key.k === 'written') assert.equal(key.criteria.reduce((a, c) => a + c.marks, 0), i.marks, `${s} ${i.ask}`);
      if (i.options) assert.equal(new Set(i.options).size, i.options.length, `${s} ${seed} ${i.options}`);
      assert.doesNotMatch(JSON.stringify([i, p.keys[i.id]]), /NaN(?!O)|undefined|Infinity\$|\$\$|\\frac\{\}|- -|\+ -/, `${s} ${seed} ${i.ask}`);
    }
  }
  const items = (s: string, part: string) => makePaper(s, 3, part)!.view.questions[0].items.map((i) => i.marks);
  assert.deepEqual(items('C-2355', 'Α'), [6, 5, 1, 3, 10]);
  assert.deepEqual(items('C-2358', 'Α'), [5, 5, 5, 5, 5]);
  assert.deepEqual(items('C-2358', 'Β'), [2, 6, 2, 6, 2, 7]);
  assert.deepEqual(items('C-2086', 'Α'), [15, 5, 5]);
  assert.deepEqual(items('C-2360', 'Α'), [5, 5, 5, 5, 5]);
  assert.deepEqual(items('C-2360', 'Β'), [6, 2, 4, 2, 4, 2, 5]);
  assert.deepEqual(items('C-2064', 'Α'), [5, 5, 5, 5, 5]);
  assert.deepEqual(items('C-2064', 'Β'), [6, 5, 7, 7]);
  // Five closed questions for 10 marks and one proof for 15; in the sciences five closed ones of 5, then 12 and 13: ΥΑ 102474/Δ2/2021.
  for (const s of SCHOOL) assert.deepEqual(items(s, '1'), SCIENCE.includes(s) ? [5, 5, 5, 5, 5] : s === 'B-2039' ? [5, 5, 10, 10, 10, 5, 5] : LONG.includes(s) ? [10, 10, 15] : OWN_MARKS[s] ? [OWN_MARKS[s][0]] : [10, 15], s);
  for (const s of SCIENCE) assert.deepEqual(makePaper(s, 3, '2')!.view.questions[0].items.map((i) => i.marks), [4, 8, 4, 9], s);
});

test('everything asked is in this year’s decision', () => {
  assert.deepEqual(EXAM_SUBJECTS, Object.keys(EXAM_BANKS));
  for (const [s, bank] of Object.entries(EXAM_BANKS)) {
    assert.ok(examPaperOf(s), s);
    const refs = [...bank.statements.map((x) => x.at), ...bank.singles.map((x) => x.at), ...Object.values(bank.parts).flat().flatMap((m) => m.at)];
    for (const ref of new Set(refs)) assert.ok(examPlace(s, ref), `${s}: ${ref} is not named by the decision`);
    for (const p of partsOf(s)) for (const m of bank.parts[p as keyof typeof bank.parts] ?? []) for (let seed = 1; seed <= 40; seed++) {
      for (const i of makePaper(s, seed, p)!.view.questions[0].items) for (const at of [i.at].flat()) assert.ok(examPlace(s, at), at);
      assert.equal(m.marks, examPaperOf(s)!.parts.find((x) => x.id === p)!.marks);
    }
  }
  assert.equal(examPlace('C-2355', '2433/2.6')?.title, 'Συνέπειες του Θεωρήματος Μέσης Τιμής');
  // 2.1 is not 2.10, and what was left out stays out.
  assert.notEqual(examPlace('C-2355', '2433/2.1')?.title, examPlace('C-2355', '2433/2.10')?.title);
  assert.equal(examPlace('C-2355', '2433/3.2'), null);
  assert.equal(examPlace('C-2358', '2408/3.1'), null, 'fluids');
  assert.ok(SYLLABUS.entries.length);
});

test('an exercise says exactly which sections it asks about', () => {
  for (const s of SUBJECTS) for (const m of Object.values(EXAM_BANKS[s].parts).flat()) {
    const real = new Set<string>();
    for (let i = 1; i <= 1200; i++) m.make(new Rand(i)).items.flatMap((x) => x.item.at).forEach((at) => real.add(at));
    assert.deepEqual([...real].sort(), [...m.at].sort(), m.id);
  }
});

test('the paper a student gets does not hold the answers', () => {
  for (const s of SUBJECTS) for (let seed = 1; seed <= 20; seed++) {
    const p = makePaper(s, seed)!;
    const allowed = new Set(['id', 'marks', 'at', 'ask', 'kind', 'options', 'statements', 'left', 'right', 'unit', 'label', 'task', 'intro', 'table', 'family', 'chart', 'fields', 'typed', 'greek']), drawn = new Set(['x', 'y', 'lines', 'xTicks', 'yTicks', 'marks']);
    for (const i of p.view.questions.flatMap((q) => q.items)) {
      for (const k of Object.keys(i)) assert.ok(allowed.has(k), k);
      for (const k of Object.keys(i.chart ?? {})) assert.ok(drawn.has(k), `chart: ${k}`);
      if (i.right) assert.ok(Array.isArray(i.right) && i.right.every((x) => typeof x === 'string'));
    }
  }
});

test('the right answers are marked right, and only a person marks what is written', () => {
  for (const s of SUBJECTS) for (let seed = 1; seed <= (s === 'C-2079' ? 12 : 120); seed++) {
    const p = makePaper(s, seed)!;
    const res = markPaper(p, rightAnswers(p));
    for (const m of res.marks) {
      const item = p.view.questions.flatMap((q) => q.items).find((i) => i.id === m.id)!;
      if (item.kind === 'written') assert.equal(m.state, 'hand');
      else assert.equal(m.state, 'right', `${s} ${seed} ${m.id}: ${item.ask} — ${JSON.stringify(rightAnswers(p)[m.id])} / ${m.answer}`);
    }
    assert.equal(res.got + res.hand, 100, `${s} ${seed}`);
  }
});

test('what we print as the answer is itself accepted', () => {
  for (const s of SUBJECTS) for (let seed = 1; seed <= 80; seed++) {
    const p = makePaper(s, seed)!;
    const said: ExamAnswers = {};
    const items = p.view.questions.flatMap((q) => q.items).filter((i) => ['number', 'formula'].includes(i.kind));
    for (const i of items) said[i.id] = plainTeX(p.keys[i.id].answer);
    const res = markPaper(p, said);
    for (const i of items) assert.equal(res.marks.find((m) => m.id === i.id)!.state, 'right', `${s} ${seed} ${i.id} ${said[i.id]}`);
  }
});

test('a unit is read however it is typed, and another unit is not', () => {
  for (const [said, unit] of [['4 λεπτά', 'λεπτά'], ['4 λεπτα', 'λεπτά'], ['4λεπτά', 'λεπτά'], ['4 ευρω', 'ευρώ'], ['4 €', 'ευρώ'], ['4 ευρώ', '€'], ['4 χιλ. ευρώ', 'χιλ. €'], ['4 m2', 'm²'], ['4 M/S', 'm/s'], ['4', 'm']]) assert.equal(sameNumber(said, 4, 0, [unit]), true, `${said} for ${unit}`);
  for (const [said, unit] of [['4 ώρες', 'λεπτά'], ['4 km', 'm'], ['4 m', 'm²']]) assert.equal(sameNumber(said, 4, 0, [unit]), null, `${said} for ${unit}`);
});

test('wrong, empty and unreadable answers', () => {
  for (const s of SUBJECTS) for (let seed = 1; seed <= 30; seed++) {
    const p = makePaper(s, seed)!;
    const blank = markPaper(p, {});
    assert.equal(blank.got, 0);
    assert.ok(blank.marks.every((m) => m.state === 'blank' || m.state === 'hand'));
    const wrong: ExamAnswers = {};
    for (const i of p.view.questions.flatMap((q) => q.items)) {
      const { key } = p.keys[i.id];
      if (key.k === 'choice') wrong[i.id] = (key.right + 1) % i.options!.length;
      else if (key.k === 'truth') wrong[i.id] = key.right.map((x) => Number(!x));
      else if (key.k === 'number') wrong[i.id] = String(key.v + Math.abs(key.v) * 0.2 + 1);
      else if (key.k === 'numbers') wrong[i.id] = [key.v[0] + 1, ...key.v.slice(1)].join(' ');
      else if (key.k === 'formula') wrong[i.id] = `${key.src}+1`;
      else if (key.k === 'set') wrong[i.id] = '(1000, 1001)';
      else if (key.k === 'code') wrong[i.id] = 'ΠΡΟΓΡΑΜΜΑ Χ\nΑΡΧΗ\n  ΓΡΑΨΕ 1\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ';
    }
    const res = markPaper(p, wrong);
    for (const m of res.marks) if (m.state !== 'hand' && m.state !== 'blank') assert.equal(m.got, 0, `${s} ${seed} ${m.id} ${wrong[m.id]}`);
  }
  const p = makePaper('C-2086', 5, 'Δ')!;
  const first = p.view.questions[0].items[0].id;
  assert.deepEqual(markPaper(p, { [first]: 'δεν ξέρω' }).marks[0].note, 'unread');
  assert.equal(markPaper(p, { [first]: 'δεν ξέρω' }).marks[0].state, 'hand');
  // Nothing sent from outside may break the marking.
  for (const bad of [null, {}, [], true, [null, 'x'], { toString: 1 }] as unknown[]) for (const s of SUBJECTS) {
    const q = makePaper(s, 9)!;
    const all = Object.fromEntries(Object.keys(q.keys).map((k) => [k, bad]));
    assert.equal(markPaper(q, all as ExamAnswers).got, 0);
  }
});

test('part of the marks', () => {
  const p = makePaper('C-2079', 2, 'Β')!;
  const id = 'Β1';
  const v = (p.keys[id].key as { v: number[] }).v;
  const mark = (xs: number[]) => markPaper(p, { [id]: xs.join(' ') }).marks.find((m) => m.id === id)!;
  assert.equal(mark(v).got, 10);
  const half = mark(v.slice(0, 5));
  assert.equal(half.state, 'part');
  assert.ok(half.got > 0 && half.got < 10);
  assert.ok(mark([...v, 7]).got < 10, 'one number too many');
  const a = makePaper('C-2355', 2, 'Α')!;
  const key = a.keys['Α4'].key as { right: boolean[] };
  const said = key.right.map(Number); said[0] = 1 - said[0];
  const m = markPaper(a, { 'Α4': said }).marks.find((x) => x.id === 'Α4')!;
  assert.deepEqual([m.got, m.state, m.lines], [8, 'part', [false, true, true, true, true]]);
});

test('the same number gives the same paper; a part alone is the part in the whole', () => {
  for (const s of SUBJECTS) {
    assert.deepEqual(makePaper(s, 77), makePaper(s, 77));
    assert.notEqual(makePaper(s, 77)!.view.rev, makePaper(s, 78)!.view.rev);
    const n = Math.min(2, partsOf(s).length - 1);
    assert.deepEqual(makePaper(s, 77, partsOf(s)[n])!.view.questions[0], makePaper(s, 77)!.view.questions[n]);
    assert.equal(makePaper(s, 77, partsOf(s)[n])!.view.minutes, OWN_MARKS[s] ? OWN_MARKS[s][n] * (LONG.includes(s) ? 1.8 : 1.2) : SCHOOL.includes(s) ? 30 : 45);
  }
  // Different numbers give different papers, not three of them in turn.
  for (const s of SUBJECTS) assert.ok(new Set(Array.from({ length: 40 }, (_, i) => makePaper(s, i + 1)!.view.rev)).size === 40);
  assert.equal(makePaper('A-2026', 1), null, 'the exam is listed under its first book, A-2029');
  assert.equal(makePaper('B-2049', 1, 'Β'), null, 'its parts are 1 to 4');
  assert.equal(makePaper('C-2355', 1, '2'), null);
  assert.equal(makePaper('C-2355', 0), null);
  assert.equal(makePaper('C-2355', 1.5), null);
  assert.equal(makePaper('C-2355', 1, '2433/3.2'), null);
});

test('practice on one section keeps to it', () => {
  for (const s of SUBJECTS) for (const at of examSections(s)) {
    assert.ok(isScope(s, at.ref));
    assert.ok(at.title.length > 2 && !/\(χωρίς|\(εκτός/.test(at.title), at.title);
    for (let seed = 1; seed <= 6; seed++) {
      const p = makePaper(s, seed, at.ref);
      assert.ok(p, `${s} ${at.ref}`);
      for (const q of p.view.questions) assert.ok(q.items.some((i) => [i.at].flat().includes(at.ref)), `${s} ${at.ref} ${q.id}`);
      assert.ok(p.view.minutes >= 5);
      const res = markPaper(p, rightAnswers(p));
      assert.equal(res.got + res.hand, p.view.marks, `${s} ${at.ref} ${seed} ${JSON.stringify(res.marks.filter((m) => m.state !== 'right' && m.state !== 'hand'))}`);
    }
  }
  assert.equal(isScope('C-2355', '2433/3.2'), false);
});

test('a unit that the question asks for in words may be written after the number, and no other', () => {
  const reads = (ask: string, said: string, unit?: string) => readNumber(said, unitsAsked({ ask, unit }));
  for (const said of ['90', '90°', '90 μοίρες', '90 μοιρες', '90 Μοίρες']) assert.equal(reads('Πόσες μοίρες είναι η γωνία;', said), 90, said);
  for (const said of ['12 cm²', '12 cm^2', '12cm2', '12 τετραγωνικά εκατοστά', '12 εκ²']) assert.equal(reads('Να βρείτε το εμβαδόν, σε τετραγωνικά εκατοστά.', said), 12, said);
  for (const said of ['4,5 m', '4,5 μ.', '4,5 μέτρα']) assert.equal(reads('Σε πόσα μέτρα απόσταση είναι;', said), 4.5, said);
  assert.equal(reads('Πόσα μέτρα είναι το μήκος;', '2√3 m'), 2 * Math.sqrt(3));
  // Another unit is not taken for the one asked: nobody marks it wrong or right by machine.
  for (const [ask, said] of [['Πόσα εκατοστά είναι;', '4 m'], ['Πόσα χιλιόμετρα είναι;', '4 m'], ['Πόσα μέτρα είναι;', '4 km'], ['Πόσα μέτρα είναι;', '4 cm'], ['Πόσα τετραγωνικά μέτρα είναι;', '4 m'], ['Σε 5 μέτρα απόσταση, πόσα εκατοστά είναι;', '4 m'], ['Να βρείτε το x.', '4 m']]) assert.equal(reads(ask, said), null, `${ask} ${said}`);
  assert.deepEqual(readNumbers('30°, 45°, 105°', unitsAsked({ ask: 'Να τις βρείτε σε μοίρες.' })), [30, 45, 105]);
  assert.deepEqual(readNumbers('30 μοίρες 45 μοίρες', unitsAsked({ ask: 'Να τις βρείτε σε μοίρες.' })), [30, 45]);
  assert.equal(reads('Να βρείτε την ταχύτητα.', '12 m/s', 'm/s'), 12);
});

test('reading numbers and intervals the way students write them', () => {
  for (const [t, v] of [['3/2', 1.5], ['0,75', 0.75], ['x = -3', -3], ['√3/2', Math.sqrt(3) / 2], ['2π', 2 * Math.PI], ['ln2', Math.LN2], ['e^2', Math.E ** 2], ['e + 0,5', Math.E + 0.5], ['−4', -4], ['1/e', 1 / Math.E]] as const) {
    const got = readNumber(t);
    assert.ok(got !== null && Math.abs(got - v) < 1e-9, `${t} → ${got}`);
  }
  assert.equal(readNumber('12 m/s', ['m/s']), 12);
  assert.equal(readNumber('περίπου τρία'), null);
  assert.equal(readNumber('x+1'), null);
  assert.equal(sameNumber('0,33', 1 / 3), true);
  assert.equal(sameNumber('0,3', 1 / 3), false);
  assert.equal(sameNumber('2,72', Math.E), true);
  assert.equal(sameNumber('3', Math.E), false);
  // Small numbers: two decimals are not enough.
  for (const x of ['10^-5', '10^(-5)', '10⁻⁵', '0,00001', '1·10^-5', '1x10^-5', '1 x 10^(-5)', '1e-5']) assert.equal(sameNumber(x, 1e-5, 0.01), true, x);
  for (const x of ['0,00', '0,01', '0', '10^-4', '10^5']) assert.equal(sameNumber(x, 1e-5, 0.01), false, x);
  assert.equal(sameNumber('0,03', 0.0327), false);
  assert.deepEqual(readNumbers('3, 5, 7'), [3, 5, 7]);
  assert.deepEqual(readNumbers('3 5\n7'), [3, 5, 7]);
  assert.deepEqual(readNumbers('3,5,7'), [3, 5, 7]);
  assert.deepEqual(readSet('(-∞, 1] ∪ [3, +∞)'), [[-Infinity, 1, false, true], [3, Infinity, true, false]]);
  assert.deepEqual(readSet('x > 2'), [[2, Infinity, false, false]]);
  assert.deepEqual(readSet('1 < x <= 3'), [[1, 3, false, true]]);
  assert.deepEqual(readSet('R - {1}'), [[-Infinity, 1, false, false], [1, Infinity, false, false]]);
  assert.deepEqual(readSet('(-0,5; 2)'), [[-0.5, 2, false, false]]);
  assert.equal(sameSet('[1, 3]', [[1, 3, false, false]], false), false);
  assert.equal(sameSet('[1, 3]', [[1, 3, false, false]], true), true);
  assert.equal(readSet('όλα'), null);
  // A Greek keyboard, and other letters than x.
  assert.deepEqual(readSet('χ > 2'), [[2, Infinity, false, false]]);
  assert.deepEqual(readSet('-1 < λ < 3'), [[-1, 3, false, false]]);
  assert.deepEqual(readSet('λ ∈ (-1; 3)'), [[-1, 3, false, false]]);
  for (const [t, want] of [['χ+2', 'x+2'], ['f(χ) = 3χ^2', '3*x^2'], ['3ημχ', '3*sin(x)'], ['5v-9', '5*ν-9'], ['\\frac{1}{\\lambda+2}', '1/(λ+2)'], ['Χ+2', 'x+2']] as const) assert.equal(sameFormula(t, want).same, true, t);
  assert.equal(sameFormula('χ+3', 'x+2').same, false);
});

test('a paper that was stored and read again gives the same marks, also for intervals that go to infinity', () => {
  let open = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const p = makePaper('C-2355', seed)!, stored = JSON.parse(JSON.stringify(p)) as ExamPaperMade;
    const answers: ExamAnswers = {};
    for (const [id, { key }] of Object.entries(p.keys)) if (key.k === 'set') {
      answers[id] = plainTeX(key.v.map(span).join(' ∪ '));
      if (key.v.flat().some((x) => x === Infinity || x === -Infinity)) open++;
    }
    const res = markPaper(p, answers);
    for (const id of Object.keys(answers)) { const m = res.marks.find((x) => x.id === id)!; assert.equal(m.got, m.max, `${seed} ${id} ${answers[id]}`); }
    assert.deepEqual(markPaper(stored, answers), res);
  }
  assert.ok(open > 20);
});

test('nothing finite is near infinity', () => {
  const inf = Infinity;
  for (const [said, want] of [['5', inf], ['0', -inf], ['+∞', -inf], ['-∞', inf], ['+∞', 5]] as const) assert.equal(sameNumber(said, want, 0.02), false, `${said} for ${want}`);
  assert.equal(sameNumber('+∞', inf), true);
  for (const [said, want] of [['(1, 5)', [1, inf]], ['(1, 100)', [1, inf]], ['(-7, 3)', [-inf, 3]], ['(-∞, 3)', [-7, 3]], ['(1, +∞)', [-inf, inf]]] as const) for (const loose of [false, true]) assert.equal(sameSet(said, [[want[0], want[1], false, false]], loose), false, said);
  assert.equal(sameSet('(1, +∞)', [[1, inf, false, false]], false), true);
  // As it comes back from the database.
  assert.equal(sameSet('(1, 5)', JSON.parse(JSON.stringify([[1, inf, false, false]])), false), false);
});

test('thousands with a dot, the way Greek books write them', () => {
  for (const [said, want, units] of [['40.000', 40000, []], ['40.000 kJ', 40000, ['kJ']], ['x = 4.096', 4096, []], ['1.870', 1870, []], ['1.000.000', 1e6, []], ['-12.500', -12500, []], ['40.000,5', 40000.5, []]] as Array<[string, number, string[]]>) assert.equal(sameNumber(said, want, 0, units), true, said);
  assert.equal(readNumber('1.000.000'), 1e6);
  assert.equal(readNumber('40.000,5'), 40000.5);
  // A dot is still a decimal point where the answer is small.
  for (const [said, want] of [['1.870', 1.87], ['4.096', 4.096], ['40.000', 40], ['0.125', 0.125]] as Array<[string, number]>) assert.equal(sameNumber(said, want), true, said);
  for (const [said, want] of [['40.000', 4000], ['4.000', 40000], ['40.00', 4000], ['0.125', 125], ['1.500', 1501]] as Array<[string, number]>) assert.equal(sameNumber(said, want), false, said);
});
