/** What teachers said of a question decides whether it is given: wrong ones wait, and a paper can be made of approved ones only. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { gate } from '../server/exam/allowed';
import { EXAM_BANKS, examParts, isScope, makePaper, makeWork, type ExamPaperMade } from '../server/exam/paper';
import { printOf } from '../server/exam/print';
import { exampleOf, reviewDesk, type Desk } from '../server/exam/reviewDesk';
import { approvedIn, readByTeachers } from '../server/exam/reviewRoutes';
import { ReviewStore } from '../server/exam/reviewStore';

const about = { ref: 'r', about: 'q' };
const fix = { verdict: 'fix' as const, note: 'λάθος', ...about };
const open = () => {
  const store = new ReviewStore(new DatabaseSync(':memory:'));
  return { store, g: gate(store, async (id) => new Set((await approvedIn(store, id)).keys())), of: (id: string) => store.create(id, 'Χ')! };
};
const asks = (p: ExamPaperMade | null) => p?.view.questions.flatMap((q) => q.items.map((i) => i.ask)) ?? [];
const lines = (p: ExamPaperMade | null) => p?.view.questions.flatMap((q) => q.items.flatMap((i) => i.statements ?? [])) ?? [];
const scopes = (id: string) => (isScope(id, 'full') ? ['full'] : examParts(id));

test('a statement called wrong is in no paper, practice or group work, and comes back when the remark is answered', async () => {
  const { store, g, of } = open();
  const desk = await reviewDesk('C-2358'), s = [...desk.statements.values()][3], me = of('C-2358');
  const papers = (rule: Awaited<ReturnType<typeof g.given>>) => Array.from({ length: 60 }, (_, i) => [makePaper('C-2358', i + 1, 'Α', rule), makePaper('C-2358', i + 1, s.ref, rule), makeWork('C-2358', i + 1, s.ref, 'base', rule)]).flat();
  assert.equal(await g.given('C-2358'), null, 'nothing is held back: papers are made as ever');
  assert.ok(papers(null).some((p) => lines(p).includes(s.text)));
  store.mark(me, s.id, fix);
  const held = papers(await g.given('C-2358'));
  assert.ok(held.every((p) => p && !lines(p).includes(s.text)));
  assert.ok(papers(await g.given('C-2357')).every((p) => !lines(p).includes(s.text)), 'the other direction has the same question');
  assert.ok(store.clear(me.id, s.id, true));
  assert.equal(await g.given('C-2358'), null, 'the owner has read the remark and doesn’t agree');
  assert.ok(store.clear(me.id, s.id, false));
  assert.ok(await g.given('C-2358'));
  store.mark(me, s.id, null);
  assert.equal(await g.given('C-2358'), null);
  assert.equal(store.clear(me.id, s.id, true), null);
  store.mark(me, 'words-of-last-month', fix);
  assert.equal(await g.given('C-2358'), null, 'the question was corrected since');
});

/** Words long enough to belong to one question. */
const own = (desk: Desk, id: string): string[] => { const e = desk.questions.get(id)!; return [...new Set(e.seeds.slice(0, 6).flatMap((n) => exampleOf(e, n).items.flatMap((m) => (m.item.kind === 'match' || m.item.kind === 'truth' ? [] : [m.item.ask]))))].filter((a) => a.length > 60); };

for (const half of [0, 1]) test(`a question called wrong is found inside a whole paper too (${half + 1} of 2)`, async () => {
  let checked = 0;
  for (const id of Object.keys(EXAM_BANKS).filter((_, i) => i % 2 === half)) {
    const { store, g, of } = open();
    const desk = await reviewDesk(id);
    const at = scopes(id), before = Array.from({ length: 8 }, (_, i) => at.flatMap((s) => asks(makePaper(id, i + 1, s)))).flat();
    // Those that would be in these papers.
    const some = [...desk.questions.values()].filter((e) => !e.whole && own(desk, e.id).some((a) => before.includes(a))).slice(0, 5);
    if (!some.length) continue;
    const me = of(id);
    for (const e of some) store.mark(me, e.id, fix);
    const rule = await g.given(id), gone = new Set(some.flatMap((e) => own(desk, e.id)));
    for (let seed = 1; seed <= 8; seed++) for (const s of at) for (const a of asks(makePaper(id, seed, s, rule))) assert.ok(!gone.has(a), `${id} ${seed}: ${a.slice(0, 80)}`);
    for (const e of some) if (!e.ref.startsWith('paper:')) for (let seed = 1; seed <= 8; seed++) for (const a of asks(makePaper(id, seed, e.ref, rule))) assert.ok(!gone.has(a), `${id} ${e.ref}: ${a.slice(0, 80)}`);
    checked += some.length;
  }
  assert.ok(checked > 30, String(checked));
});

test('a remark on one example of a whole Θέμα holds back what was in it, not every other', async () => {
  const { store, g, of } = open();
  const desk = await reviewDesk('C-2358'), e = [...desk.questions.values()].find((q) => q.ref === 'paper:Α')!;
  const shown = exampleOf(e, e.seeds[4]).items.flatMap((m) => m.item.statements ?? [m.item.ask]);
  store.mark(of('C-2358'), e.id, { ...fix, n: 5 });
  const rule = await g.given('C-2358');
  let made = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const p = makePaper('C-2358', seed, 'Α', rule);
    if (!p) continue;
    made++;
    for (const t of [...lines(p), ...asks(p)]) assert.ok(!shown.includes(t) || /^Χαρακτηρίστε|^Να χαρακτηρίσετε/.test(t), t);
  }
  assert.ok(made > 30, `${made} of 40 papers can still be made`);
});

test('a paper of approved questions only', async () => {
  const { store, g, of } = open();
  const id = 'C-2358', desk = await reviewDesk(id), me = of(id);
  assert.equal(makePaper(id, 1, 'Α', await g.approved(id)), null, 'nothing is approved');
  const ref = desk.sections.find((s) => s.ids.filter((q) => desk.statements.has(q)).length > 2)!.ref;
  const mine = desk.sections.find((s) => s.ref === ref)!.ids.filter((q) => desk.statements.has(q)).slice(0, 3);
  for (const q of mine) store.mark(me, q, { verdict: 'ok', ...about, print: await printOf(desk, q)! });
  const words = mine.map((q) => desk.statements.get(q)!.text);
  const p = makePaper(id, 7, ref, await g.approved(id));
  assert.deepEqual(lines(p).sort(), [...words].sort());
  assert.equal(p!.view.questions.length, 1);
  assert.equal(makePaper(id, 1, 'Α', await g.approved(id)), null, 'a whole Θέμα needs all its parts approved');
  // With everything approved the paper is the one it would be anyway.
  for (const q of [...desk.statements.keys(), ...desk.questions.keys()]) store.mark(me, q, { verdict: 'ok', ...about });
  for (const s of scopes(id)) assert.equal(makePaper(id, 9, s, await g.approved(id))?.view.rev, makePaper(id, 9, s)!.view.rev);
  // One word of another teacher, and it is out.
  store.mark(store.create('C-2357', 'Υ')!, mine[0], fix);
  assert.ok(!lines(makePaper(id, 7, ref, await g.approved(id))).includes(words[0]));
});

test('an approval stands for more than the examples on the page', async () => {
  const { store, of } = open();
  const id = 'A-2027', desk = await reviewDesk(id), me = of(id), e = [...desk.questions.values()].find((q) => !q.whole && q.seeds.length > 5)!;
  const print = await printOf(desk, e.id)!;
  assert.equal(printOf(desk, 'nothing'), undefined);
  store.mark(me, e.id, { verdict: 'ok', ...about, print });
  assert.equal((await readByTeachers(store, id))!.ok, 1);
  // Made, marked or placed otherwise than when it was approved.
  store.mark(me, e.id, { verdict: 'ok', ...about, print: `${print}x` });
  assert.equal(await readByTeachers(store, id), null);
  // The same examples on the page, one other answer far behind them.
  const later: Desk = { ...desk, questions: new Map([[e.id, { ...e, make: (r) => { const q = e.make(r); return ++calls === 40 ? { ...q, items: q.items.map((m) => ({ ...m, answer: 'άλλο' })) } : q; } }]]) };
  let calls = 0;
  assert.notEqual(await printOf(later, e.id), print);
});
