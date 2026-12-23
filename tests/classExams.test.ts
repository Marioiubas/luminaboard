/** Papers given to a class: sheets, two markers and a third, who sees what, privacy. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { finalMark, itemMarks } from '../shared/exam/marking';
import { ClassExams } from '../server/exam/classStore';
import { makePaper } from '../server/exam/paper';

const same = (a: string, b: string) => a === b;
const MIN = 60_000;
function setup(scope = 'Γ', markers: 1 | 2 = 2) {
  let at = 1_000_000_000_000;
  const store = new ClassExams(new DatabaseSync(':memory:'), () => at);
  const made = makePaper('C-2086', 31, scope)!;
  const id = store.create('ROOM1', made, { title: 'Οικονομία', timed: true, markers })!.id;
  return { store, made, id, paper: () => store.paper(id)!, view: () => store.list('ROOM1')[0], pass: (ms: number) => { at += ms; } };
}
const full = (made: ReturnType<typeof makePaper>, less = 0) => {
  const by: Record<string, number> = {};
  for (const i of made!.view.questions.flatMap((q) => q.items)) { const off = Math.min(less, i.marks); by[i.id] = i.marks - off; less -= off; }
  return by;
};

test('the rule of the two markers', () => {
  const m = (v: number, done = true) => ({ by: { a: v }, done });
  assert.deepEqual(finalMark({ 1: m(80) }, 100, 1), { state: 'done', mark: 16, used: [1] });
  assert.equal(finalMark({ 1: m(80) }, 100, 2).state, 'open');
  assert.equal(finalMark({ 1: m(80), 2: m(70, false) }, 100, 2).state, 'open');
  assert.deepEqual(finalMark({ 1: m(80), 2: m(68) }, 100, 2), { state: 'done', mark: 14.8, used: [1, 2] });
  assert.equal(finalMark({ 1: m(80), 2: m(67.9) }, 100, 2).state, 'third');
  assert.deepEqual(finalMark({ 1: m(80), 2: m(60), 3: m(70) }, 100, 2), { state: 'done', mark: 15, used: [1, 3] });
  assert.deepEqual(finalMark({ 1: m(50), 2: m(80), 3: m(70) }, 100, 2), { state: 'done', mark: 15, used: [2, 3] });
  // One part of a paper: the limit in proportion, 3 of 25.
  assert.equal(finalMark({ 1: m(20), 2: m(17) }, 25, 2).state, 'done');
  assert.equal(finalMark({ 1: m(20), 2: m(16.9) }, 25, 2).state, 'third');
  // Thirds do not make a difference where there is none.
  assert.equal(finalMark({ 1: { by: { a: 10.1, b: 1.9 }, done: true }, 2: { by: { a: 0 }, done: true } }, 100, 2).state, 'done');
  assert.deepEqual(itemMarks({ 1: { by: { a: 4, b: 2 }, done: true }, 3: { by: { a: 3, b: 2 }, done: true } }, [1, 3]), { a: 3.5, b: 2 });
});

test('a student writes, comes back and hands in once', () => {
  const { store, made, paper, pass } = setup();
  const r = store.start(paper(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const s = r.sheet;
  assert.ok(s.no >= 100 && s.no <= 999);
  // Another device, the same person: the same sheet.
  const again = store.start(paper(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in again && again.sheet.id === s.id);
  const other = store.start(paper(), 'Μαρία', 'stu-2');
  assert.ok('sheet' in other && other.sheet.id !== s.id);
  const item = made.view.questions[0].items.find((i) => i.kind === 'number')!;
  assert.equal(store.keep(paper(), s, { [item.id]: '5', nonsense: 'x', __proto__: { a: 1 } }), true);
  const kept = store.byKey(paper(), s.id, s.key, same)!;
  assert.deepEqual(kept.answers, { [item.id]: '5' });
  assert.equal(store.byKey(paper(), s.id, 'wrong', same), undefined);
  const mine = store.mine(paper(), kept);
  assert.equal(mine.endsAt, mine.startedAt + 45 * MIN);
  // The number of the paper leads to its answers on the practice page.
  assert.equal(mine.view.seed, 0);
  assert.doesNotMatch(JSON.stringify(mine), /"key"|"keys"|"how"|"answer"|"result"/);
  pass(44 * MIN);
  const handed = store.handIn(paper(), kept, { [item.id]: '7' });
  assert.equal(handed.lateBy, undefined);
  assert.equal(store.handIn(paper(), handed, { [item.id]: '9' }).answers[item.id], '7');
  assert.equal(store.keep(paper(), handed, { [item.id]: '9' }), false);
});

test('late is taken and said; what is written after the time does not replace what was there', () => {
  const { store, made, paper, pass, view } = setup();
  const r = store.start(paper(), 'Νίκος');
  assert.ok('sheet' in r);
  const item = made.view.questions[0].items.find((i) => i.kind === 'number')!.id;
  store.keep(paper(), r.sheet, { [item]: '1' });
  pass(60 * MIN);
  store.keep(paper(), store.byKey(paper(), r.sheet.id, r.sheet.key, same)!, { [item]: '2' });
  assert.equal(store.byKey(paper(), r.sheet.id, r.sheet.key, same)!.answers[item], '1');
  assert.equal(store.collect(paper(), r.sheet.id), true);
  assert.equal(view().sheets[0].lateBy, 15);
  assert.equal(store.collect(paper(), r.sheet.id), false);
  store.update(paper().id, { open: false });
  assert.deepEqual(store.start(paper(), 'Άννα'), { error: 'closed' });
});

test('the second marker sees neither names nor the first one’s marks; the third only where needed', () => {
  const { store, made, paper, view } = setup();
  for (const n of ['Μαρία', 'Νίκος']) { const r = store.start(paper(), n); assert.ok('sheet' in r); store.handIn(paper(), r.sheet, {}); }
  const [a, b] = view().sheets;
  assert.ok(store.mark(paper(), 1, a.id, { by: full(made), done: true }));
  const second = store.desk(paper(), 2);
  assert.doesNotMatch(JSON.stringify(second), /Μαρία|Νίκος/);
  assert.equal(second.sheets.find((s) => s.id === a.id)!.mine.done, false);
  assert.deepEqual(second.sheets.map((s) => s.no), [...second.sheets.map((s) => s.no)].sort((x, y) => x - y));
  assert.equal(store.desk(paper(), 1).sheets.length, 2);
  assert.equal(store.desk(paper(), 3).sheets.length, 0);
  assert.equal(store.mark(paper(), 3, a.id, { by: full(made), done: true }), null, 'no third marker yet');
  store.mark(paper(), 2, a.id, { by: full(made, 10), done: true });
  assert.equal(view().sheets[0].final.state, 'third');
  assert.deepEqual(store.desk(paper(), 3).sheets.map((s) => s.id), [a.id]);
  assert.ok(store.mark(paper(), 3, a.id, { by: full(made, 5), done: true }));
  assert.equal(view().sheets[0].final.mark, 18);
  assert.equal(store.desk(paper(), 3).sheets.length, 1, 'the third marker can still see what they marked');
  // Marks out of bounds, or not for everything.
  const id = Object.keys(full(made))[0];
  for (const by of [{ [id]: 99 }, { [id]: -1 }, { [id]: '5' }, { [id]: NaN }]) assert.equal(store.mark(paper(), 1, b.id, { by }), null);
  assert.equal(store.mark(paper(), 1, b.id, { by: {}, done: true }), null);
  assert.deepEqual(store.mark(paper(), 1, b.id, { by: { [id]: 1.005, other: 4 } })!.by, { [id]: 1 });
});

test('a student sees marks only when they are given and finished', () => {
  const { store, made, paper, view } = setup('Δ', 1);
  const r = store.start(paper(), 'Μαρία');
  assert.ok('sheet' in r);
  store.handIn(paper(), r.sheet, {});
  const mine = () => store.mine(paper(), store.byKey(paper(), r.sheet.id, r.sheet.key, same)!);
  store.mark(paper(), 1, view().sheets[0].id, { by: full(made, 5), done: true });
  assert.equal(mine().marked, undefined);
  store.update(paper().id, { released: true });
  assert.equal(mine().marked!.mark, 16);
  assert.equal(Object.values(mine().marked!.marks).reduce((a, v) => a + v, 0), 20);
});

test('names go with the retention, export has no links, deleting leaves nothing', () => {
  const { store, paper, view, pass } = setup();
  for (const n of ['Μαρία', 'Νίκος']) { const r = store.start(paper(), n, `stu-${n}`); assert.ok('sheet' in r); store.handIn(paper(), r.sheet, {}); }
  const out = JSON.stringify(store.export(['ROOM1']));
  assert.match(out, /Μαρία/);
  assert.ok(!out.includes(paper().shareToken) && !out.includes(paper().markerTokens[2]));
  pass(100 * 86_400_000);
  assert.equal(store.pseudonymize('ROOM1', Date.now() + 1e13, 'el', new Map([['Μαρία', 'Μαθητής 4']]), new Map()), 2);
  assert.deepEqual(view().sheets.map((s) => s.name).sort(), ['Μαθητής 4', 'Μαθητής 5']);
  assert.equal(store.pseudonymize('ROOM1', Date.now() + 1e13, 'el', new Map(), new Map()), 0);
  const id = paper().id;
  store.removeRooms(['ROOM1']);
  assert.equal(store.paper(id), undefined);
  assert.deepEqual(store.list('ROOM1'), []);
});

test('two devices: for each question the answer written last stays', () => {
  const { store, made, paper, pass } = setup();
  const r = store.start(paper(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const now = () => store.byKey(paper(), r.sheet.id, r.sheet.key, same)!;
  const [a, b] = made.view.questions[0].items.filter((i) => i.kind === 'number' || i.kind === 'formula').map((i) => i.id);
  assert.ok(a && b);
  const send = (edits: unknown) => store.keep(paper(), now(), undefined, edits);
  send({ [a]: { v: '1', ago: 0 } });
  pass(5 * MIN);
  // The other device changes one answer. What the first wrote stays.
  send({ [b]: { v: '2', ago: 1000 } });
  assert.deepEqual(now().answers, { [a]: '1', [b]: '2' });
  pass(MIN);
  // The first was offline: what it wrote six minutes ago for b is older; an answer of now is newer.
  send({ [b]: { v: 'old', ago: 5 * MIN }, [a]: { v: '3', ago: 0 } });
  assert.deepEqual(now().answers, { [a]: '3', [b]: '2' });
  // Rubbish changes nothing, and nobody writes in the future.
  for (const e of [{ [a]: null }, { [a]: 'x' }, { [a]: {} }, { nonsense: { v: '9', ago: 0 } }, [], { __proto__: { [a]: { v: '9', ago: 0 } } }]) send(e);
  assert.deepEqual(now().answers, { [a]: '3', [b]: '2' });
  send({ [a]: { v: '4', ago: -1e12 } });
  pass(1000);
  send({ [a]: { v: '5', ago: 0 } });
  // Clearing an answer is an answer.
  send({ [b]: { v: '', ago: 0 } });
  const handed = store.handIn(paper(), now(), undefined, { [b]: { v: 'older', ago: MIN } });
  assert.deepEqual(handed.answers, { [a]: '5', [b]: '' });
  assert.equal(store.keep(paper(), now(), undefined, { [a]: { v: '6', ago: 0 } }), false);
});

test('after the time an answer is not kept, and says so, until it is handed in late', () => {
  const { store, made, paper, pass } = setup();
  const r = store.start(paper(), 'Νίκος');
  assert.ok('sheet' in r);
  const id = made.view.questions[0].items.find((i) => i.kind === 'number')!.id;
  pass(60 * MIN);
  assert.equal(store.keep(paper(), r.sheet, undefined, { [id]: { v: '7', ago: 0 } }), false);
  const handed = store.handIn(paper(), store.again(r.sheet), undefined, { [id]: { v: '7', ago: 0 } });
  assert.deepEqual([handed.answers[id], handed.lateBy], ['7', 15]);
});

test('a marker’s other mark changes the class’s sections too', () => {
  const { store, paper, view } = (() => { const s = setup('Α', 1); return s; })();
  const r = store.start(paper(), 'Μαρία');
  assert.ok('sheet' in r);
  const p = paper().made;
  const right = Object.fromEntries(Object.entries(p.keys).flatMap(([id, k]) => (k.key.k === 'truth' ? [[id, k.key.right.map(Number)]] : k.key.k === 'choice' ? [[id, k.key.right]] : [])));
  store.handIn(paper(), r.sheet, right);
  const by = Object.fromEntries(p.view.questions.flatMap((q) => q.items).map((i) => [i.id, i.marks]));
  const many = p.view.questions.flatMap((q) => q.items).find((i) => Array.isArray(i.at))!;
  store.mark(paper(), 1, view().sheets[0].id, { by: { ...by, [many.id]: many.marks - 5 }, done: true });
  const got = store.sectionsOf('ROOM1')[0].sections.reduce((a, s) => a + s.got, 0);
  assert.ok(Math.abs(got - (p.view.marks - 5)) < 0.1, `${got}`);
});
