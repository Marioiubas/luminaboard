/** Phase 45: a lesson ready to teach. Its numbers, its questions, what reaches students, what changed. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { BoardElement, QuizArtifact, QuizSubmission, RoomState } from '../shared/types';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../shared/types';
import { labById } from '../shared/lab/catalog';
import { sanitizeSyncState } from '../shared/lab/widget';
import { LESSON_TITLES } from '../shared/lesson/ready';
import { plannedMinutes } from '../shared/lesson/plan';
import { gate } from '../server/exam/allowed';
import { ReviewStore } from '../server/exam/reviewStore';
import { examSections, makePaper } from '../server/exam/paper';
import { ECONOMICS } from '../shared/sim/economics';
import { reviewDesk, reviewPaper } from '../server/exam/reviewDesk';
import { actOnPlan, cleanPlan } from '../server/lessonPlan';
import { crash, EXAMPLE, RUNS } from '../server/lessons/collisions';
import { CORNER, SLOPES } from '../server/lessons/derivative';
import { EXAMPLE as FLASK, mixture, STATES } from '../server/lessons/equilibrium';
import { EXAMPLE as SHOP, GUESSES, LAST, percent, RUNS as MARKETS, sell } from '../server/lessons/elasticity';
import { AFTER, EXAMPLE as HALVING, go, RUNS as PROGRAMS, table } from '../server/lessons/loops';
import { AGAIN, born, daughtersIll, PLANTS, RUNS as CROSSES, share, sonsIll } from '../server/lessons/mendel';
import { average, EXAMPLE as COIL, GUESSES as FLUX, LAST as BIG, RUNS as COILS, spin } from '../server/lessons/induction';
import { area, F as LINE, G as DIP, LAST as AREAS, P, read as sums, RUNS as SUMS, UNDER, WAVE } from '../server/lessons/integral';
import { EARLY, EXAMPLE as ACID, LAST as VINEGAR, ORANGE_ENDS, RUNS as ACIDS, titrate, volumeAt } from '../server/lessons/titration';
import { blackPrice, EXAMPLE as CEILING, GUESS as CAPPED, LAST as TRADES, RUNS as PRICES, trade } from '../server/lessons/market';
import { COUNT, EXAMPLE as STRANDS, GENE, LAST as STOPPED, read as peptide, readings, RUNS as GENES, seen as PEPTIDES } from '../server/lessons/gene';
import { ARRAYS, bubble, PASS, ranked, RUNS as SORTS, swap, SWAPS } from '../server/lessons/sorting';
import { EXAMPLE as CLIFF, fly, GUESSES as DROPS, HOME as AT_HOME, LAST as LEVEL, RUNS as THROWS } from '../server/lessons/projectile';
import { EXAMPLE as GARDEN, GUESSES as TRIES, LAST as LATER, MORE, read as trinomial, RUNS as CURVES, signs, value } from '../server/lessons/quadratic';
import { ASKED, EXAMPLE as PRAISE, RUNS as TURNED, SHOWN, TENSES as TIMES, verb as latinVerb } from '../server/lessons/latinPassive';
import { equivalenceVolume, express, integral, mutationKind, sortSteps, titrationPh } from '../shared/lab/models';
import { nitrogenQ, slope } from '../shared/lab/models';
import { LESSONS, lessonById, lessonChange, lessonInfo, lessonQuiz, openLesson, questionsOf, quizIdOf } from '../server/lessons';
import { roomForStudents, studentSafeMessage } from '../server/studentView';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const every = LESSONS.map((l) => [l, openLesson(l, 'plan-one')] as const);

test('each lesson fits its time, its sections exist and its experiment is ours', () => {
  for (const [l, { pages, plan }] of every) {
    assert.equal(plannedMinutes(plan), l.minutes);
    assert.ok(LESSON_TITLES[l.id], `${l.id} has a title for its readers`);
    for (const s of l.subjectIds) for (const ref of [l.ref, ...questionsOf(l).map((q) => q.at)]) assert.ok(examSections(s).some((x) => x.ref === ref), `${ref} is in ${s}`);
    for (const p of l.parts) {
      assert.ok(p.say.length, `${p.key} tells the teacher what to do`);
      if (p.lab) assert.ok(labById(p.lab));
      for (const r of p.runs ?? []) assert.deepEqual(sanitizeSyncState(r.v), r.v);
    }
    assert.equal(new Set(l.parts.map((p) => p.key)).size, l.parts.length);
    assert.equal(pages.length, l.parts.filter((p) => p.page).length);
  }
  const ids = LESSONS.flatMap(questionsOf).map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('everything drawn is on the board, and each element has its own id', () => {
  const xy = (e: BoardElement): number[][] => (e.kind === 'shape' ? [[e.x1, e.y1], [e.x2, e.y2]] : e.kind === 'text' || e.kind === 'math' ? [[e.x, e.y]] : e.kind === 'stroke' ? e.points.map((p) => [p.x, p.y]) : []);
  for (const [, { pages }] of every) {
    const ids = pages.flatMap((p) => p.elements.map((e) => e.id));
    assert.equal(new Set(ids).size, ids.length);
    for (const p of pages) for (const e of p.elements) for (const [x, y] of xy(e)) assert.ok(x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT - 20, `${p.title}: ${x}, ${y}`);
  }
});

test('collisions: the answers are what the experiment gives', () => {
  const [a, b, c, d] = RUNS.map((r) => crash(r.v));
  near(a.v1, 0); near(a.v2, 4);
  near(b.v1, 1); near(b.v2, 3);
  near(c.v1, -2); near(c.v2, 2);
  near(d.v1, 2); near(d.v2, 2); near(d.before, 8); near(d.after, 4);
  for (const r of [a, b, c]) near(r.lost, 0);
  const x = crash(EXAMPLE);
  near(x.v1, 2); near(x.before, 36); near(x.after, 12); near(x.lost, 24);
  // The questions after the lesson.
  const like = crash({ m1: 1, m2: 1, u1: 6, u2: 0, e: 1 }), big = crash({ m1: 4, m2: 1, u1: 5, u2: 0, e: 1 }), stick = crash({ m1: 2, m2: 1, u1: 3, u2: 0, e: 0 });
  near(like.v1, 0); near(like.v2, 6); near(big.v2, 8); near(stick.v1, 2); near(stick.before, 9); near(stick.after, 6);
  const right = Object.fromEntries(questionsOf(lessonById('collisions')!).map((q) => [q.id, q.options[0]]));
  assert.match(right['lesson-collisions-2'], /^3 m\/s$/);
  assert.match(right['lesson-collisions-4'], /^0 και 6 m\/s$/);
  assert.match(right['lesson-collisions-5'], /^8 m\/s$/);
  assert.match(right['lesson-collisions-6'], /2 m\/s και χάνονται 3 J/);
});

const rightOf = (id: string) => Object.fromEntries(questionsOf(lessonById(id)!).map((q) => [q.id, q.options[0]]));

test('derivative: the slopes the class sees, and the answers', () => {
  SLOPES.forEach((s) => near(Math.round(s.m * 1e9) / 1e9, 2 + s.h));
  assert.deepEqual(CORNER.map((s) => s.m), [1, -1]);
  assert.ok(Number.isNaN(slope(Math.abs, 0)));
  assert.ok(Math.abs(slope((x) => x * x, 3) - 6) < 1e-6 && Math.abs(slope((x) => x * x, -1) + 2) < 1e-6);
  const right = rightOf('derivative'), f = (x: number) => x * x + 1;
  assert.equal(right['lesson-derivative-1'], String((9 - 1) / (3 - 1)));
  assert.equal(right['lesson-derivative-4'], String((f(2) - f(0)) / 2));
  assert.match(right['lesson-derivative-5'], /^6,/);
});

test('equilibrium: each change goes where the lesson says, and never all the way back', () => {
  const [start, half, hot, more] = STATES.map((s) => mixture(s.v));
  // Half the volume: fewer moles of NO₂, yet more of it in each litre.
  assert.ok(half.no2 < start.no2 && half.no2 / 5 > start.no2 / 10);
  assert.ok(hot.no2 > start.no2 && hot.k > start.k);
  // A mole was added: more than before, less than right after.
  assert.ok(more.no2 > start.no2 && more.no2 < start.no2 + 1);
  assert.ok(half.k === start.k && more.k === start.k);
  near(nitrogenQ(FLASK.n2o4, FLASK.no2, FLASK.V), 0.1); near(nitrogenQ(FLASK.n2o4, FLASK.no2, FLASK.after), 0.2);
});

test('every idea is asked twice, and the right answers are not always in the same place', () => {
  for (const [l, { plan }] of every) {
    const [first, last] = l.parts.filter((p) => p.quiz).map((p) => p.quiz!.questions);
    assert.deepEqual(first.map((q) => q.pair), last.map((q) => q.pair));
    for (const q of questionsOf(l)) assert.equal(new Set(q.options).size, 4, q.id);
    const quizzes = [1, 2, 3, 4].flatMap((i) => { const p = openLesson(l, `class-${i}`).plan; return l.parts.flatMap((x) => lessonQuiz(p, x.key, null)?.questions ?? []); });
    assert.ok(new Set(quizzes.map((q) => q.correctIndex)).size === 4, l.id);
    assert.ok(plan.parts.length);
  }
});

test('the notes and settings of a part come from the server, whatever a browser sends', () => {
  const { plan } = openLesson(LESSONS[0], 'plan-two');
  const back = cleanPlan({ ...plan, source: { subjectId: 'X', ref: 'y' }, parts: plan.parts.map((p) => ({ ...p, say: ['<b>άλλο</b>'], runs: [], quiz: false })) })!;
  assert.deepEqual(back.parts, plan.parts);
  assert.deepEqual(back.source, plan.source);
  // A lesson or part that does not exist adds nothing.
  const odd = cleanPlan({ ...plan, ready: 'nothing' })!;
  assert.ok(!odd.ready && !odd.source && odd.parts.every((p) => !p.say && !p.ready && !p.quiz));
  const part = cleanPlan({ ...plan, parts: [{ ...plan.parts[0], ready: 'nothing' }] })!;
  assert.ok(!part.parts[0].say && !part.parts[0].ready);
  // It runs like any other plan and keeps what each part has.
  const on = actOnPlan(plan, { type: 'plan:act', act: 'start' })!;
  assert.deepEqual(on.parts, plan.parts);
});

test('opening it again uses the slides that are still there', () => {
  const l = LESSONS[0], first = openLesson(l, 'plan-a'), gone = first.pages[0].id;
  const board = first.pages.filter((p) => p.id !== gone), again = openLesson(l, 'plan-b', first.plan, board);
  assert.equal(again.pages.length, 1);
  assert.deepEqual(again.plan.parts.slice(1).map((p) => p.page), first.plan.parts.slice(1).map((p) => p.page));
  assert.notEqual(quizIdOf(again.plan.id, 'predict'), quizIdOf(first.plan.id, 'predict'));
});

test('the slides are found again when their plan was deleted, those from before the change of names too', () => {
  for (const l of LESSONS) {
    const { pages } = openLesson(l, 'aaaaaaaa-1');
    const again = openLesson(l, 'bbbbbbbb-2', null, pages);
    assert.equal(again.pages.length, 0, l.id);
    assert.deepEqual(again.plan.parts.flatMap((p) => p.page ?? []), pages.map((p) => p.id));
    const older = pages.map((p) => ({ ...p, id: p.id.replace(`-${l.id}-`, '-') }));
    assert.equal(openLesson(l, 'cccccccc-3', null, older).pages.length, 0, `${l.id}, older names`);
    // Another lesson has parts of the same name: its slides are its own.
    for (const other of LESSONS) if (other !== l) for (const board of [pages, older]) assert.equal(openLesson(other, 'dddddddd-4', null, board).pages.length, openLesson(other, 'e').pages.length);
  }
});

test('students get the questions without answers, and never the plan', () => {
  const { plan } = openLesson(LESSONS[0], 'plan-three');
  const quiz = lessonQuiz(plan, 'predict', null)!;
  assert.equal(quiz.questions.length, 3);
  for (const q of quiz.questions) assert.equal(q.options[q.correctIndex], questionsOf(LESSONS[0]).find((x) => x.id === q.id)!.options[0]);
  assert.deepEqual(lessonQuiz(plan, 'predict', null)!.questions, quiz.questions);
  assert.ok(new Set(LESSONS[0].parts.flatMap((p) => lessonQuiz(plan, p.key, null)?.questions.map((q) => q.correctIndex) ?? [])).size > 1, 'the right answer is not always in the same place');
  const room = { code: 'X', artifacts: [quiz], lessonPlan: plan, students: [], pages: [] } as unknown as RoomState;
  const seen = JSON.stringify([roomForStudents(room, 'me'), studentSafeMessage({ type: 'ai:artifact_published', artifact: quiz, activeArtifactId: quiz.id }, room, 'me'), studentSafeMessage({ type: 'plan:updated', plan }, room, 'me')]);
  for (const q of quiz.questions) assert.ok(!seen.includes(q.explanation));
  assert.ok(!seen.includes(plan.parts[0].say![0]));
  assert.equal(lessonQuiz(plan, 'explain', null), null);
});

test('a teacher can read its questions and hold one back', async () => {
  const l = LESSONS[0], desk = await reviewDesk('C-2358');
  const ids = desk.sections.find((s) => s.ref === `lesson:${l.id}`)!.ids;
  assert.equal(ids.length, questionsOf(l).length);
  const { plan } = openLesson(l, 'plan-four');
  const paper = reviewPaper(desk, ids[0], 1, 1);
  assert.ok(JSON.stringify(paper).includes(questionsOf(l)[0].ask.slice(0, 30)));
  const store = new ReviewStore(new DatabaseSync(':memory:')), me = store.create('C-2358', 'Χ')!, g = gate(store, async () => new Set());
  const wrong = (id: string) => store.mark(me, id, { verdict: 'fix', note: 'λάθος', ref: `lesson:${l.id}`, about: 'x', n: 1 });
  wrong(ids[0]);
  const rule = await g.given('C-2358');
  assert.deepEqual(lessonQuiz(plan, 'predict', rule)!.questions.map((q) => q.id), ['lesson-collisions-2', 'lesson-collisions-3']);
  ids.forEach(wrong);
  const none = await g.given('C-2358');
  assert.equal(lessonQuiz(plan, 'predict', none), null);
  // Papers do not take from it.
  for (let seed = 1; seed < 15; seed++) assert.ok(!JSON.stringify(makePaper('C-2358', seed)).includes('lesson-collisions'));
});

test('what changed counts those who answered both times, once each', () => {
  const l = LESSONS[0], { plan } = openLesson(l, 'plan-five');
  const before = lessonQuiz(plan, 'predict', null)!, after = lessonQuiz(plan, 'after', null)!;
  const say = (quiz: QuizArtifact, who: string, right: boolean[]): QuizSubmission => ({ clientId: `c-${who}-${quiz.id}`, studentId: who, studentName: who, answers: quiz.questions.map((q, i) => (right[i] === undefined ? -1 : right[i] ? q.correctIndex : (q.correctIndex + 1) % 4)), score: 0, total: 3, submittedAt: 1 });
  const subs: Record<string, QuizSubmission[]> = {
    [before.id]: [say(before, 'α', [false, false, true]), say(before, 'β', [true, false]), say(before, 'γ', [true, true, true])],
    [after.id]: [say(after, 'α', [true, false, true]), say(after, 'β', [true, true, true]), say(after, 'δ', [true, true, true])],
  };
  const get = (list: QuizArtifact[]) => lessonChange(plan, (id) => list.find((q) => q.id === id), (id) => subs[id] ?? [])!;
  assert.deepEqual(get([before, after]).ideas.map((i) => [i.students, i.before, i.after]), [[2, 1, 2], [2, 0, 1], [1, 1, 1]]);
  assert.deepEqual(get([before]).ideas, []);
  assert.equal(lessonChange(null, () => undefined, () => []), null);
  assert.ok(!JSON.stringify(lessonInfo(l)).includes('correct'));
});

test('elasticity: spending follows whichever changes by more, on the numbers of the experiment', () => {
  const seen = MARKETS.map((r) => sell(r.v));
  assert.deepEqual(seen.map((s) => [s.S1, s.S2].map(Math.round)), [[100, 160], [160, 100], [100, 160], [175, 175]]);
  seen.forEach((s, i) => { const { P1, P2 } = MARKETS[i].v; assert.equal(Math.sign(Math.round(s.S2 - s.S1)) + 0, Math.sign(Math.round((P2 - P1) * (1 + s.Ea) * 100)) + 0); });
  const [up, down] = GUESSES.map((v) => ({ v, s: sell(v) }));
  near(percent(up.v.P1, up.v.P2), 25); near(percent(up.s.Q1, up.s.Q2), -12.5); assert.ok(up.s.S2 > up.s.S1);
  near(percent(down.v.P1, down.v.P2), -10); near(percent(down.s.Q1, down.s.Q2), 50); assert.ok(down.s.S2 > down.s.S1);
  const shop = sell(SHOP), last = sell(LAST);
  near(shop.E1, -2); near(shop.S1, 250); near(shop.S2, 270); near(last.E1, -0.25); near(last.E2, -2);
  assert.equal(rightOf('elasticity')['lesson-elasticity-6'], '-0,25 στα 3 € και -2 στα 10 €');
});

test('mendel: the shares of the squares, and the families the notes promise', () => {
  near(share('Aa', 'Aa'), 1 / 4); near(share('Aa', 'aa'), 1 / 2); near(share('AA', 'aY'), 0); near(share('Aa', 'AY'), 1 / 4);
  near(sonsIll('Aa', 'AY'), 1 / 2); near(daughtersIll('Aa', 'AY'), 0); near(sonsIll('Aa', 'aY'), 1 / 2);
  assert.deepEqual([born('Aa', 'Aa', CROSSES[0].v.seed, 4), born('Aa', 'Aa', AGAIN, 4), born('Aa', 'Aa', AGAIN, 104), PLANTS.white], [0, 3, 24, 51]);
  const right = rightOf('mendel');
  assert.match(right['lesson-mendel-1'], /^1\/4:/); assert.match(right['lesson-mendel-4'], /^1\/2:/); assert.match(right['lesson-mendel-6'], /^1\/2:/);
});

test('loops: every answer is what the program does when it runs', () => {
  const seen = PROGRAMS.map((r) => go(r.code)), right = rightOf('loops');
  assert.deepEqual(seen.map((s) => [s.times, s.out[0]]), [[3, '13'], [0, '20'], [1, '24'], [3, '9'], [3, '15']]);
  [seen[1], seen[0], seen[4], ...AFTER.map(go)].forEach((s, i) => assert.equal(right[`lesson-loops-${i + 1}`].split(':')[0], s.out[0]));
  const halves = go(HALVING);
  assert.deepEqual([halves.out[0], halves.checks, halves.times, table().map((r) => r.a).join(' ').trim()], ['4', 5, 4, '50 25 12 6']);
});

test('induction: the voltage follows how fast the flux changes, on the numbers of the experiment', () => {
  const [top, zero, turn, fast, more] = COILS.map((r) => spin(r.v));
  near(top.phi, 10); near(top.v, 0); near(zero.phi, 0); near(zero.v, zero.V); near(turn.phi, 10);
  assert.deepEqual([zero.V, fast.V, more.V].map((v) => v.toFixed(2)), ['3.14', '6.28', '6.28']);
  near(fast.most, 10); near(more.most, 10);
  // Trial Γ: positive while the flux falls, negative while it rises.
  for (let t = 0.05; t < 2; t += 0.1) { const now = spin({ ...COILS[2].v, t }), next = spin({ ...COILS[2].v, t: t + 0.001 }); assert.equal(Math.sign(now.v), -Math.sign(next.phi - now.phi)); }
  assert.deepEqual(FLUX.map((v) => Math.round(v * 1e9) / 1e9), [2, 4]); near(average(COIL.N, spin(COIL).most / 1000, 0, COIL.t), 2); near(BIG, 80);
  const right = rightOf('induction');
  assert.equal(right['lesson-induction-2'], '4 V'); assert.equal(right['lesson-induction-5'], '80 V');
});

test('integral: with its sign, and the area without it', () => {
  const about = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} is not ${b}`);
  const seen = SUMS.map((r) => ({ ...sums(r.v), area: area(LINE, r.v.a, r.v.b, [4]) }));
  [[10, 8, 8], [8.2, 8, 8], [-1.95, -2, 2], [6.45, 6, 10], [0.2, 0, 4]].forEach(([sum, exact, all], i) => { near(seen[i].sum, sum); near(seen[i].exact, exact); near(seen[i].area, all); });
  about(integral(UNDER, 1, 4), -5); about(integral(WAVE, 0, P), 7); about(integral(WAVE, P, 5), -3);
  near(integral(DIP, 0, 1), 4 / 3); near(integral(DIP, 1, 3), -4 / 3); near(area(DIP, 0, 3, [1, 3]), 8 / 3); near(integral(LINE, 0, 8), 0);
  const { under, both } = AREAS;
  near(integral(under.f, under.a, under.b), -4); near(area(under.f, under.a, under.b, under.roots), 4);
  near(integral(both.f, both.a, both.b), 3); near(integral(both.f, 1, 3), 4); near(area(both.f, both.a, both.b, both.roots), 5);
  const right = rightOf('integral');
  assert.equal(right['lesson-integral-1'], '−5'); assert.equal(right['lesson-integral-4'], 'Ολοκλήρωμα −4, εμβαδόν 4'); assert.equal(right['lesson-integral-5'], '5');
});

test('titration: the volume comes from the moles, the pH from what is left', () => {
  const [strong, weak, early, dense] = ACIDS.map((r) => titrate(r.v));
  near(strong.ve, 25); near(weak.ve, 25); near(dense.ve, 30);
  assert.ok(Math.abs(strong.pHe - 7) < 1e-6 && weak.pHe > 8.3 && weak.pHe < 10 && dense.pHe > 8.3 && dense.pHe < 10);
  // Methyl orange has changed by 10 mL, and had already before a third of what is needed; phenolphthalein has not started.
  assert.ok(early.pH > ORANGE_ENDS && early.pH < 8.3 && EARLY.vb < 25 / 3 && EARLY.c < 0.1 / 3);
  assert.ok(volumeAt({ ...ACIDS[2].v, pka: 4.76 }, ORANGE_ENDS) < 25 / 3);
  const half = titrate({ ...ACIDS[1].v, vb: weak.ve / 2 }).pH;
  assert.ok(Math.abs(half - 4.8) < 0.01);
  near(equivalenceVolume(ACID), 37.5); assert.ok(Math.abs(titrationPh(ACID, 37.5) - 9) < 0.01); near(equivalenceVolume(VINEGAR), 30);
  assert.match(rightOf('titration')['lesson-titration-4'], /^30 mL:/);
});

test('the trials of the three stay inside the sliders of their experiments', () => {
  const inside = (v: Record<string, unknown>, limits: Record<string, [number, number, number]>) => {
    for (const [k, [min, max, step]] of Object.entries(limits)) { const x = v[k] as number; assert.ok(x >= min && x <= max && Math.abs((x - min) / step - Math.round((x - min) / step)) < 1e-6, `${k} = ${x}`); }
  };
  COILS.forEach((r) => inside(r.v, { f: [0.1, 3, 0.1], N: [10, 400, 10], B: [0.1, 1.5, 0.05], A: [50, 500, 10], R: [1, 50, 1] }));
  SUMS.forEach((r) => inside(r.v, { a: [0, 6, 0.5], b: [0, 6, 0.5], n: [1, 100, 1] }));
  ACIDS.forEach((r) => inside({ ...r.v }, { vb: [0, 50, 0.1], ca: [0.05, 0.18, 0.01], pka: [3, 8, 0.1] }));
});

test('market: what is sold is the smaller of the two, and a limit on the wrong side changes nothing', () => {
  const [free, more, low, high] = PRICES.map((r) => trade(r.v));
  for (const s of [free, low, high]) { near(s.P0, 10); near(s.Q0, 80); }
  near(free.extra, 18); near(more.short, 20); near(more.Pe, 12); near(more.Qe, 90);
  assert.deepEqual([low.QD, low.QS, low.short, high.QD, high.QS, high.extra].map((x) => Math.round(x * 1e9) / 1e9), [96, 60, 36, 64, 100, 36]);
  const guess = trade(CAPPED), shop = trade(CEILING), up = trade(TRADES.shift), cap = trade(TRADES.ceiling);
  assert.deepEqual([guess.P0, guess.Q0, guess.QD, guess.QS, guess.short], [10, 90, 110, 70, 40]);
  assert.deepEqual([shop.P0, shop.Q0, shop.QD, shop.QS, shop.short, blackPrice(CEILING)], [14, 90, 110, 70, 40, 18]);
  near(up.P0, 10); near(up.Q0, 60); near(up.Pe, 14); near(up.Qe, 72); near(up.QD, 90); near(TRADES.shift.a - TRADES.shift.b * up.Pe, 48);
  assert.deepEqual([cap.P0, cap.Q0, cap.QD, cap.QS, cap.short], [15, 75, 100, 60, 40]);
  const right = rightOf('market');
  assert.match(right['lesson-market-2'], /^70:/); assert.equal(right['lesson-market-4'], '14 € και 72 μονάδες'); assert.equal(right['lesson-market-5'], 'Πωλούνται 60, έλλειμμα 40');
});

test('gene: the peptides the class sees, and only one way to read the example', () => {
  assert.deepEqual(PEPTIDES.map((s) => [s.acids, s.kind]), [[6, 'none'], [6, 'silent'], [6, 'missense'], [3, 'nonsense'], [6, 'outside']]);
  assert.equal(PEPTIDES[0].names, 'Met – Glu – Leu – Trp – Lys – Gly'); assert.equal(PEPTIDES[2].names, 'Met – Val – Leu – Trp – Lys – Gly');
  // Each trial changes the base its question names.
  for (const r of GENES) { assert.match(r.gene, /^[ACGT]{12,30}$/); assert.deepEqual([...GENE].flatMap((b, i) => (b === r.gene[i] ? [] : [i + 1])), r.at ? [r.at] : []); if (r.at) assert.match(r.ask, new RegExp(`${r.at}η`)); }
  assert.deepEqual([COUNT.before, COUNT.after, STOPPED.gene, STOPPED.changed].map((s) => [s.length, peptide(s).acids, express(s).stopped]), [[19, 4, true], [22, 5, true], [27, 8, true], [27, 4, true]]);
  assert.equal(mutationKind(STOPPED.gene, STOPPED.changed), 'nonsense');
  assert.deepEqual(readings(STRANDS.upper, STRANDS.lower), [false, false, false, true]);
  assert.deepEqual([peptide(STRANDS.coding).names, peptide(STRANDS.coding).acids], ['Met – Pro – Phe – Glu – Val', 5]);
  const right = rightOf('gene');
  assert.equal(right['lesson-gene-1'], `5΄-${express('ATGCCAGAA').mrna.match(/.{3}/g)!.join(' ')}-3΄`); assert.equal(express(right['lesson-gene-4'].replace(/[^ACGT]/g, '')).mrna, 'AUGGGUCAC');
  assert.match(right['lesson-gene-2'], /^4:/); assert.match(right['lesson-gene-5'], /^5:/); assert.match(right['lesson-gene-6'], /^4:/);
});

test('sorting: passes, comparisons and swaps are the experiment’s, the commands are run', () => {
  assert.deepEqual(ARRAYS[0], [50, 90, 40, 41, 19]);
  assert.deepEqual(ARRAYS.map((a) => { const s = bubble(a); return [s.compares, s.moves]; }), [[10, 8], [10, 0], [10, 10], [45, 20]]);
  // Every pass puts the smallest of the rest in its place; the last one leaves the array in order.
  for (const a of [...ARRAYS, PASS.before, PASS.after]) { const up = [...a].sort((x, y) => x - y); bubble(a).passes.forEach((p, i) => { assert.deepEqual(p.a.slice(0, i + 1), up.slice(0, i + 1)); assert.equal(p.compares, ((i + 1) * (2 * a.length - i - 2)) / 2); }); assert.deepEqual(bubble(a).passes.at(-1)!.a, up); }
  const right = rightOf('sorting');
  assert.equal(right['lesson-sorting-1'], bubble(PASS.before).passes[0].a.join(', ')); assert.equal(right['lesson-sorting-4'], bubble(PASS.after).passes[0].a.join(', '));
  const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
  assert.equal(parseInt(right['lesson-sorting-2'], 10), sortSteps(upTo(6), 'bubble').at(-1)!.compares);
  assert.deepEqual([upTo(8), upTo(8).reverse()].map((a) => [bubble(a).compares, bubble(a).moves]), [[28, 0], [28, 28]]);
  assert.deepEqual([SWAPS.before, SWAPS.after, SWAPS.right].map(swap), [['3', '3'], ['4', '4'], ['3', '8']]);
  assert.deepEqual([1, 2, 3, 4].map((i) => ranked(i).map((x) => `${x.name} ${x.grade}`).join(' ')), ['Άννα 14 Νίκος 18 Ελένη 16 Πέτρος 19', 'Πέτρος 19 Άννα 14 Νίκος 18 Ελένη 16', 'Πέτρος 19 Νίκος 18 Άννα 14 Ελένη 16', 'Πέτρος 19 Νίκος 18 Ελένη 16 Άννα 14']);
});

test('the trials of the last three stay inside the sliders of their experiments', () => {
  const inside = (x: number, [min, max, step]: number[]) => assert.ok(x >= min && x <= max && Math.abs((x - min) / step - Math.round((x - min) / step)) < 1e-6, `${x} in ${min}–${max}`);
  for (const r of PRICES) for (const p of ECONOMICS.market.params) inside(r.v[p.id as keyof typeof r.v], [p.min, p.max, p.step!]);
  for (const r of SORTS) { inside(r.v.n, [4, 16, 1]); inside(r.v.speed, [1, 20, 1]); inside(r.v.seed, [1, 997, 1]); }
});

test('projectile: the time comes from the height, the distance from both, the speed from Pythagoras', () => {
  const seen = THROWS.map((r) => fly(r.v)), [a, b, c, d] = seen;
  assert.deepEqual(seen.map((s) => [s.time, s.range].map((x) => Math.round(x * 1e6) / 1e6)), [[2, 20], [2, 40], [4, 40], [2, 30]]);
  near(a.time, b.time); near(c.time, 2 * a.time); near(c.range, 2 * a.range); near(d.speed, 25);
  // Stopped after a second: the level part has not changed, the other is g·t.
  const half = fly(THROWS[3].v, THROWS[3].v.t);
  near(half.vx, 15); near(half.vy, 10); assert.ok(half.speed < d.speed);
  const cliff = fly(CLIFF), home = fly(AT_HOME);
  [cliff.time, cliff.range, cliff.vy, cliff.speed].forEach((x, i) => near(x, [3, 120, 30, 50][i]));
  [home.time, home.range, home.speed].forEach((x, i) => near(x, [4, 120, 50][i]));
  near(fly(DROPS[1]).range, 2 * fly(DROPS[0]).range); assert.equal(DROPS[1].h, 4 * DROPS[0].h);
  near(fly(LEVEL.slow).time, 3); near(fly(LEVEL.fast).time, 3);
  const part = fly(LEVEL.part, LEVEL.part.t);
  near(part.vx, 12); near(part.vy, 5); assert.ok(LEVEL.part.t < fly(LEVEL.part).time, 'still in the air');
  near(fly(LEVEL.far).range, 3 * fly(LEVEL.near).range); assert.equal(LEVEL.far.h, 9 * LEVEL.near.h);
  const right = rightOf('projectile');
  assert.match(right['lesson-projectile-3'], /^20 m:/);
  assert.match(right['lesson-projectile-4'], /σε 3 s$/);
  assert.match(right['lesson-projectile-5'], /^Οριζόντια 12 m\/s, κατακόρυφη 5 m\/s$/);
  assert.match(right['lesson-projectile-6'], /^45 m:/);
});

test('quadratic: the signs in each interval, and what each answer says of any x', () => {
  assert.deepEqual(CURVES.map((r) => signs(r.v).join('')), ['+−+', '−+−', '++', '+', '−']);
  assert.deepEqual(CURVES.map((r) => trinomial(r.v).D), [16, 16, 0, -8, -8]);
  assert.deepEqual([CURVES[0], CURVES[1], CURVES[2]].map((r) => trinomial(r.v).roots.map((x) => x + 0)), [[-1, 3], [-1, 3], [1]]);
  // Every quarter from −12 to 12, the roots with them.
  const all = (is: (x: number) => boolean, says: (x: number) => boolean) => { for (let i = -48; i <= 48; i++) assert.equal(is(i / 4), says(i / 4), String(i / 4)); };
  const right = rightOf('quadratic');
  all((x) => value(TRIES.roots, x) > 0, (x) => x < -3 || x > 3); assert.equal(right['lesson-quadratic-1'], 'x < −3 ή x > 3');
  all((x) => value(TRIES.minus, x) > 0, (x) => 1 < x && x < 3); assert.equal(right['lesson-quadratic-2'], '1 < x < 3');
  all((x) => value(TRIES.none, x) > 0, () => true); assert.equal(trinomial(TRIES.none).D, -3);
  all((x) => value(LATER.roots, x) >= 0, (x) => x <= -4 || x >= 2); assert.equal(right['lesson-quadratic-4'], 'x ≤ −4 ή x ≥ 2'); assert.equal(trinomial(LATER.roots).D, 36);
  all((x) => value(LATER.minus, x) < 0, (x) => x < -2 || x > 3); assert.equal(right['lesson-quadratic-5'], 'x < −2 ή x > 3');
  const [always, touches, two, never] = LATER.always;
  all((x) => value(always, x) < 0, () => true); assert.equal(trinomial(always).D, -16);
  assert.equal(value(touches, 1), 0); assert.ok(value(two, 0) < 0); all((x) => value(never, x) < 0, () => false);
  // The garden, and the inequalities of the notes.
  assert.equal(GARDEN.v.b, GARDEN.half); assert.equal(-GARDEN.v.c, GARDEN.least);
  all((x) => x * (GARDEN.half - x) >= GARDEN.least, (x) => 1 <= x && x <= 5);
  assert.deepEqual([trinomial(GARDEN.v).D, trinomial(GARDEN.v).vertex], [16, [3, 4]]);
  const says: Array<[(y: number) => boolean, (x: number) => boolean]> = [[(y) => y > 0, (x) => x < 1 || x > 4], [(y) => y >= 0, (x) => x >= -2 && x <= 2], [(y) => y > 0, () => true], [(y) => y <= 0, (x) => x >= 0.5 && x <= 2], [(y) => y < 0, (x) => x !== 3], [(y) => y < 0, () => false]];
  MORE.forEach((v, i) => all((x) => says[i][0](value(v, x)), says[i][1]));
});

test('latin-passive: the sentences of the experiment, of the slides and of the questions agree with the tables', () => {
  assert.deepEqual(TURNED.map((r) => `${r.turn.from} ${r.turn.want[0]}`), [
    'Amicus puellas iuvat. Puellae ab amico iuvantur.', 'Milites urbem defenderunt. Urbs a militibus defensa est.',
    'Duces castra moverant. Castra a ducibus mota erant.', 'Legati a consule accepti sunt. Consul legatos accepit.']);
  assert.equal(SHOWN.active.join(' '), 'Hostes urbem deleverunt'); assert.equal(SHOWN.passive.join(' '), 'Urbs ab hostibus deleta est');
  assert.equal(PRAISE.passive.join(' '), 'Boni milites ab imperatore laudati sunt');
  assert.deepEqual(TIMES.map((t) => `${t.act} ${t.pass}`), ['delent deletur', 'delebant delebatur', 'delebunt delebitur', 'deleverunt deleta est', 'deleverant deleta erat', 'deleverint deleta erit']);
  assert.deepEqual([ASKED.before.who, ASKED.before.what, ASKED.after.who, ASKED.after.what], ['ab hostibus', 'bello', 'a consule', 'metu']);
  // The wrong answers are other forms of the same verb, never the right one spelled in another way.
  const [scribo, mitto] = ['scribo', 'mitto'].map((v) => (t: Parameters<typeof latinVerb>[1], voice: 'act' | 'pass', k: 0 | 1) => latinVerb(v, t, voice, k));
  const options = Object.fromEntries(questionsOf(lessonById('latin-passive')!).map((q) => [q.id, q.options]));
  assert.deepEqual(options['lesson-latin-passive-2'], [scribo('pres', 'pass', 1), scribo('pres', 'pass', 0), scribo('pres', 'act', 1), scribo('fut', 'pass', 1)]);
  assert.deepEqual(options['lesson-latin-passive-5'], [mitto('pres', 'pass', 0), mitto('pres', 'pass', 1), mitto('pres', 'act', 0), mitto('fut', 'pass', 0)]);
  assert.deepEqual(options['lesson-latin-passive-3'], (['perf', 'pres', 'plup', 'impf'] as const).map((t) => `Urbs ab hostibus ${latinVerb('deleo', t, 'pass', 0, 'f')}.`));
  assert.deepEqual(options['lesson-latin-passive-6'], (['perf', 'pres', 'plup', 'impf'] as const).map((t) => `Rex exercitum ${latinVerb('duco', t, 'act', 0)}.`));
  assert.equal(latinVerb('duco', 'perf', 'pass', 0, 'm'), 'ductus est'); assert.equal(latinVerb('moveo', 'pres', 'pass', 1), 'moventur');
});

test('the trials of projectile and quadratic stay inside the sliders of their experiments', () => {
  const inside = (x: number, [min, max, step]: number[]) => assert.ok(x >= min && x <= max && Math.abs((x - min) / step - Math.round((x - min) / step)) < 1e-6, `${x} in ${min}–${max}`);
  for (const v of [...THROWS.map((r) => r.v), CLIFF, AT_HOME]) { inside(v.v0, [1, 50, 1]); inside(v.h, [0, 80, 1]); }
  for (const v of [...CURVES.map((r) => r.v), GARDEN.v]) { inside(v.a, [-4, 4, 0.25]); inside(v.b, [-8, 8, 0.5]); inside(v.c, [-8, 8, 0.5]); }
});
