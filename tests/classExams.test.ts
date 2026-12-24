/** Papers given to a class: sheets, two markers and a third, who sees what, privacy. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finalMark, itemMarks } from '../shared/exam/marking';
import { ClassExams } from '../server/exam/classStore';
import { makePaper } from '../server/exam/paper';
import { cloud, local } from './examBackends';

const same = (a: string, b: string) => a === b;
const MIN = 60_000;
let rooms = 0;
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

const db = await cloud(5561);
for (const [where, open] of [['file', local], ...(db ? [['Postgres', () => db.server()] as const] : [])] as const) {
async function setup(scope = 'Γ', markers: 1 | 2 = 2) {
  const tables = open(), room = `ROOM${++rooms}`;
  let at = 1_000_000_000_000;
  const store = new ClassExams(() => tables, () => at);
  const made = makePaper('C-2086', 31, scope)!;
  const id = (await store.create(room, made, { title: 'Οικονομία', timed: true, markers }))!.id;
  return { store, room, made, id, paper: async () => (await store.paper(id))!, view: async () => (await store.list(room))[0], pass: (ms: number) => { at += ms; } };
}

test(`${where}: a student writes, comes back and hands in once`, async () => {
  const { store, made, paper, pass } = await setup();
  const r = await store.start(await paper(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const s = r.sheet;
  assert.ok(s.no >= 100 && s.no <= 999);
  // Another device, the same person: the same sheet.
  const again = await store.start(await paper(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in again && again.sheet.id === s.id);
  const other = await store.start(await paper(), 'Μαρία', 'stu-2');
  assert.ok('sheet' in other && other.sheet.id !== s.id);
  const item = made.view.questions[0].items.find((i) => i.kind === 'number')!;
  assert.equal((await store.keep(await paper(), s.id, { [item.id]: '5', nonsense: 'x', __proto__: { a: 1 } })).kept, true);
  const kept = (await store.byKey(await paper(), s.id, s.key, same))!;
  assert.deepEqual(kept.answers, { [item.id]: '5' });
  assert.equal(await store.byKey(await paper(), s.id, 'wrong', same), undefined);
  const mine = store.mine(await paper(), kept);
  assert.equal(mine.endsAt, mine.startedAt + 45 * MIN);
  // The number of the paper leads to its answers on the practice page.
  assert.equal(mine.view.seed, 0);
  assert.doesNotMatch(JSON.stringify(mine), /"key"|"keys"|"how"|"answer"|"result"/);
  pass(44 * MIN);
  const handed = (await store.handIn(await paper(), kept.id, { [item.id]: '7' }))!;
  assert.equal(handed.lateBy, undefined);
  assert.equal((await store.handIn(await paper(), handed.id, { [item.id]: '9' }))!.answers[item.id], '7');
  assert.equal((await store.keep(await paper(), handed.id, { [item.id]: '9' })).kept, false);
});

test(`${where}: late is taken and said; what is written after the time does not replace what was there`, async () => {
  const { store, made, paper, pass, view } = await setup();
  const r = await store.start(await paper(), 'Νίκος');
  assert.ok('sheet' in r);
  const item = made.view.questions[0].items.find((i) => i.kind === 'number')!.id;
  await store.keep(await paper(), r.sheet.id, { [item]: '1' });
  pass(60 * MIN);
  await store.keep(await paper(), r.sheet.id, { [item]: '2' });
  assert.equal((await store.byKey(await paper(), r.sheet.id, r.sheet.key, same))!.answers[item], '1');
  await store.collect(await paper(), r.sheet.id);
  assert.equal((await view()).sheets[0].lateBy, 15);
  const at = (await view()).sheets[0].handedAt;
  await store.collect(await paper(), r.sheet.id);
  assert.equal((await view()).sheets[0].handedAt, at, 'only once');
  await store.update((await paper()).id, { open: false });
  assert.deepEqual(await store.start(await paper(), 'Άννα'), { error: 'closed' });
});

test(`${where}: the second marker sees neither names nor the first one’s marks; the third only where needed`, async () => {
  const { store, made, paper, view } = await setup();
  for (const n of ['Μαρία', 'Νίκος']) { const r = await store.start(await paper(), n); assert.ok('sheet' in r); await store.handIn(await paper(), r.sheet.id, {}); }
  const [a, b] = (await view()).sheets;
  assert.ok(await store.mark(await paper(), 1, a.id, { by: full(made), done: true }));
  const second = await store.desk(await paper(), 2);
  assert.doesNotMatch(JSON.stringify(second), /Μαρία|Νίκος/);
  assert.equal(second.sheets.find((s) => s.id === a.id)!.mine.done, false);
  assert.deepEqual(second.sheets.map((s) => s.no), [...second.sheets.map((s) => s.no)].sort((x, y) => x - y));
  assert.equal((await store.desk(await paper(), 1)).sheets.length, 2);
  assert.equal((await store.desk(await paper(), 3)).sheets.length, 0);
  assert.equal(await store.mark(await paper(), 3, a.id, { by: full(made), done: true }), null, 'no third marker yet');
  await store.mark(await paper(), 2, a.id, { by: full(made, 10), done: true });
  assert.equal((await view()).sheets[0].final.state, 'third');
  assert.deepEqual((await store.desk(await paper(), 3)).sheets.map((s) => s.id), [a.id]);
  assert.ok(await store.mark(await paper(), 3, a.id, { by: full(made, 5), done: true }));
  assert.equal((await view()).sheets[0].final.mark, 18);
  assert.equal((await store.desk(await paper(), 3)).sheets.length, 1, 'the third marker can still see what they marked');
  // Marks out of bounds, or not for everything.
  const id = Object.keys(full(made))[0];
  for (const by of [{ [id]: 99 }, { [id]: -1 }, { [id]: '5' }, { [id]: NaN }]) assert.equal(await store.mark(await paper(), 1, b.id, { by }), null);
  assert.equal(await store.mark(await paper(), 1, b.id, { by: {}, done: true }), null);
  assert.deepEqual((await store.mark(await paper(), 1, b.id, { by: { [id]: 1.005, other: 4 } }))!.by, { [id]: 1 });
});

test(`${where}: a student sees marks only when they are given and finished`, async () => {
  const { store, made, paper, view } = await setup('Δ', 1);
  const r = await store.start(await paper(), 'Μαρία');
  assert.ok('sheet' in r);
  await store.handIn(await paper(), r.sheet.id, {});
  const mine = async () => store.mine(await paper(), (await store.byKey(await paper(), r.sheet.id, r.sheet.key, same))!);
  await store.mark(await paper(), 1, (await view()).sheets[0].id, { by: full(made, 5), done: true });
  assert.equal((await mine()).marked, undefined);
  await store.update((await paper()).id, { released: true });
  assert.equal((await mine()).marked!.mark, 16);
  assert.equal(Object.values((await mine()).marked!.marks).reduce((a, v) => a + v, 0), 20);
});

test(`${where}: names go with the retention, export has no links, deleting leaves nothing`, async () => {
  const { store, room, paper, view, pass } = await setup();
  for (const n of ['Μαρία', 'Νίκος']) { const r = await store.start(await paper(), n, `stu-${n}`); assert.ok('sheet' in r); await store.handIn(await paper(), r.sheet.id, {}); }
  const out = JSON.stringify(await store.export([room]));
  assert.match(out, /Μαρία/);
  assert.ok(!out.includes((await paper()).shareToken) && !out.includes((await paper()).markerTokens[2]));
  pass(100 * 86_400_000);
  assert.equal(await store.pseudonymize(room, Date.now() + 1e13, 'el', new Map([['Μαρία', 'Μαθητής 4']]), new Map()), 2);
  assert.deepEqual((await view()).sheets.map((s) => s.name).sort(), ['Μαθητής 4', 'Μαθητής 5']);
  assert.equal(await store.pseudonymize(room, Date.now() + 1e13, 'el', new Map(), new Map()), 0);
  const id = (await paper()).id;
  await store.removeRooms([room]);
  assert.equal(await store.paper(id), undefined);
  assert.deepEqual(await store.list(room), []);
});

test(`${where}: two devices: for each question the answer written last stays`, async () => {
  const { store, made, paper, pass } = await setup();
  const r = await store.start(await paper(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  const now = async () => (await store.byKey(await paper(), r.sheet.id, r.sheet.key, same))!;
  const [a, b] = made.view.questions[0].items.filter((i) => i.kind === 'number' || i.kind === 'formula').map((i) => i.id);
  assert.ok(a && b);
  const send = async (edits: unknown) => await store.keep(await paper(), (await now()).id, undefined, edits);
  await send({ [a]: { v: '1', ago: 0 } });
  pass(5 * MIN);
  // The other device changes one answer. What the first wrote stays.
  await send({ [b]: { v: '2', ago: 1000 } });
  assert.deepEqual((await now()).answers, { [a]: '1', [b]: '2' });
  pass(MIN);
  // The first was offline: what it wrote six minutes ago for b is older; an answer of now is newer.
  await send({ [b]: { v: 'old', ago: 5 * MIN }, [a]: { v: '3', ago: 0 } });
  assert.deepEqual((await now()).answers, { [a]: '3', [b]: '2' });
  // Rubbish changes nothing, and nobody writes in the future.
  for (const e of [{ [a]: null }, { [a]: 'x' }, { [a]: {} }, { nonsense: { v: '9', ago: 0 } }, [], { __proto__: { [a]: { v: '9', ago: 0 } } }]) await send(e);
  assert.deepEqual((await now()).answers, { [a]: '3', [b]: '2' });
  await send({ [a]: { v: '4', ago: -1e12 } });
  pass(1000);
  await send({ [a]: { v: '5', ago: 0 } });
  // Clearing an answer is an answer.
  await send({ [b]: { v: '', ago: 0 } });
  const handed = (await store.handIn(await paper(), (await now()).id, undefined, { [b]: { v: 'older', ago: MIN } }))!;
  assert.deepEqual(handed.answers, { [a]: '5', [b]: '' });
  assert.equal((await store.keep(await paper(), (await now()).id, undefined, { [a]: { v: '6', ago: 0 } })).kept, false);
});

test(`${where}: after the time an answer is not kept, and says so, until it is handed in late`, async () => {
  const { store, made, paper, pass } = await setup();
  const r = await store.start(await paper(), 'Νίκος');
  assert.ok('sheet' in r);
  const id = made.view.questions[0].items.find((i) => i.kind === 'number')!.id;
  pass(60 * MIN);
  assert.equal((await store.keep(await paper(), r.sheet.id, undefined, { [id]: { v: '7', ago: 0 } })).kept, false);
  const handed = (await store.handIn(await paper(), r.sheet.id, undefined, { [id]: { v: '7', ago: 0 } }))!;
  assert.deepEqual([handed.answers[id], handed.lateBy], ['7', 15]);
});

test(`${where}: a marker’s other mark changes the class’s sections too`, async () => {
  const { store, room, paper, view } = await setup('Α', 1);
  const r = await store.start(await paper(), 'Μαρία');
  assert.ok('sheet' in r);
  const p = (await paper()).made;
  const right = Object.fromEntries(Object.entries(p.keys).flatMap(([id, k]) => (k.key.k === 'truth' ? [[id, k.key.right.map(Number)]] : k.key.k === 'choice' ? [[id, k.key.right]] : [])));
  await store.handIn(await paper(), r.sheet.id, right);
  const by = Object.fromEntries(p.view.questions.flatMap((q) => q.items).map((i) => [i.id, i.marks]));
  const many = p.view.questions.flatMap((q) => q.items).find((i) => Array.isArray(i.at))!;
  await store.mark(await paper(), 1, (await view()).sheets[0].id, { by: { ...by, [many.id]: many.marks - 5 }, done: true });
  const got = (await store.sectionsOf(room))[0].sections.reduce((a, s) => a + s.got, 0);
  assert.ok(Math.abs(got - (p.view.marks - 5)) < 0.1, `${got}`);
});
}
