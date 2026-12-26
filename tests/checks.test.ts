/** Before and after: two versions alike, shared out, paired up, and nothing said that chance could give. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkChange, type CheckPair } from '../shared/learning/check';
import { ClassExams } from '../server/exam/classStore';
import { checksFrom, describeChecks } from '../server/exam/checks';
import { EXAM_BANKS, chapterRefs, examSections, hasPair, makePair, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { Roster } from '../server/students';
import { cloud, local } from './examBackends';

const rightOf = (made: ExamPaperMade) => Object.fromEntries(Object.entries(made.keys).map(([id, { key }]) => [id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'number' ? String(key.v) : key.k === 'formula' ? key.src : key.k === 'numbers' ? key.v.join(' ') : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : '']));
const statements = (p: ExamPaperMade) => p.view.questions.flatMap((q) => q.items.flatMap((i) => i.statements ?? []));

test('the two versions are alike and never the same', () => {
  let pairs = 0;
  for (const id of Object.keys(EXAM_BANKS)) {
    const sections = examSections(id);
    const chapters = [...new Map(sections.map((s) => [`${s.bookId}|${s.chapterTitle}`, chapterRefs(id, s.ref)])).values()];
    for (const refs of [...chapters, ...sections.slice(0, 6).map((s) => [s.ref])]) {
      const p = makePair(id, 41, refs);
      if (!p) continue;
      pairs++;
      const [a, b] = p, where = `${id} ${refs[0]}`;
      const form = (x: ExamPaperMade) => x.view.questions.map((q) => q.items.map((i) => [i.id, i.kind, i.marks, i.statements?.length]));
      assert.deepEqual(form(a), form(b), where);
      assert.equal(a.view.marks, b.view.marks, where);
      // One version never asks the same thing twice with other numbers.
      const asks = a.view.questions.map((q) => [...new Set(q.items.map((i) => `${q.stem ?? ''}|${i.ask}|${i.kind === 'choice' ? i.options : i.statements ?? ''}`.replace(/[-−\d.,{}]+/g, '#')))]).flat();
      assert.equal(new Set(asks).size, asks.length, where);
      // Nobody meets the same statement twice, and a whole question is never the same in both.
      assert.ok(!statements(a).some((s) => statements(b).includes(s)), where);
      a.view.questions.forEach((q, i) => assert.notDeepEqual([q, q.items.map((x) => a.keys[x.id].key)], [b.view.questions[i], b.view.questions[i].items.map((x) => b.keys[x.id].key)], where));
      assert.ok(Object.values({ ...a.keys, ...b.keys }).every((k) => k.key.k !== 'written'), `${where}: the app marks all of it`);
    }
  }
  assert.ok(pairs > 150, String(pairs));
  assert.deepEqual(makePair('C-2355', 41, chapterRefs('C-2355', '2433/2.6')), makePair('C-2355', 41, chapterRefs('C-2355', '2433/2.6')), 'the same number, the same tests');
  assert.equal(makePair('C-2355', 0, ['2433/2.6']), null);
  assert.equal(makePair('__proto__', 1, ['2433/2.6']), null);
  assert.equal(makePair('C-2355', 1, ['nowhere']), null);
  assert.equal(hasPair('C-2355', chapterRefs('C-2355', '2433/2.6')), true);
});

const pair = (first: 1 | 2, before: number, after: number, i = 0): CheckPair => ({ student: `Μ${i}`, first, before, after });
test('what the numbers allow to be said', () => {
  assert.equal(checkChange([]), null);
  // Everybody better, but too few.
  assert.equal(checkChange([pair(1, 0.2, 0.9), pair(1, 0.1, 0.8), pair(1, 0.2, 0.7), pair(2, 0.3, 0.9)])!.verdict, 'few');
  const clear = checkChange([1, 2, 1, 2, 1, 2, 1, 2].map((f, i) => pair(f as 1 | 2, 0.3 + i / 50, 0.6 + (i % 3) / 20, i)))!;
  assert.equal(clear.verdict, 'up');
  assert.ok(clear.low! > 0 && clear.low! < clear.change && clear.change < clear.high!);
  assert.deepEqual([clear.up, clear.same, clear.down], [8, 0, 0]);
  // The second version is 40 points harder and nobody learned anything: half seem to fall, half to rise.
  const harder = checkChange(Array.from({ length: 20 }, (_, i) => (i % 2 ? pair(1, 0.8, 0.4 + (i % 5) / 100, i) : pair(2, 0.4, 0.8 - (i % 5) / 100, i))))!;
  assert.ok(Math.abs(harder.change) < 0.03, String(harder.change));
  assert.notEqual(harder.verdict, 'up');
  assert.equal(checkChange(Array.from({ length: 8 }, (_, i) => pair(((i % 2) + 1) as 1 | 2, 0.5, 0.5, i)))!.verdict, 'unclear');
});

test('without a change it rarely says there is one, also when one version is harder', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let up = 0, down = 0, found = 0;
  const RUNS = 2000, worth = [2, 2, 2, 2, 2, 3, 3, 4], full = worth.reduce((a, b) => a + b);
  const write = (p: number) => worth.reduce((n, m) => n + (rnd() < p ? m : 0), 0) / full;
  for (let k = 0; k < RUNS; k++) {
    const some = (gain: number) => Array.from({ length: 20 }, (_, i) => { const own = 0.3 + 0.3 * rnd(), first = ((i % 2) + 1) as 1 | 2, less = (v: number) => (v === 2 ? 0.2 : 0); return pair(first, write(own - less(first)), write(own + gain - less(3 - first)), i); });
    const none = checkChange(some(0))!.verdict;
    if (none === 'up') up++;
    if (none === 'down') down++;
    if (checkChange(some(0.25))!.verdict === 'up') found++;
  }
  assert.ok(up / RUNS < 0.04 && down / RUNS < 0.04, `${up} ${down}`);
  assert.ok(found / RUNS > 0.9, String(found));
});

const db = await cloud(5563);
let rooms = 0;
for (const [where, open] of [['file', local], ...(db ? [['Postgres', () => db.server()] as const] : [])] as const) {
  const made = makePair('C-2358', 7, chapterRefs('C-2358', '2404/4.1'))!;
  const setup = async () => {
    const tables = open(), room = `CHECK${++rooms}${where}`;
    const store = new ClassExams(() => tables);
    assert.equal(await store.addCheck(room, made, { title: 'Κεφάλαιο 4', about: 'Κρούσεις', refs: ['2404/4.1'] }), true);
    const papers = async (codes = [room]) => store.checkPapers(codes);
    const link = async (round: 1 | 2, codes = [room]) => (await papers(codes)).find((w) => w.paper.check!.round === round && w.paper.check!.version === 1)!.paper;
    const write = async (round: 1 | 2, name: string, id: string | undefined, share: 'all' | 'none', codes = [room]) => {
      const r = await store.start(await link(round, codes), name, id);
      assert.ok('sheet' in r);
      await store.handIn(r.paper, r.sheet.id, share === 'all' ? rightOf(r.paper.made) : {});
      return r.paper.check!.version;
    };
    const checks = async (codes = [room], members: Array<{ id: string; name: string }> = []) => checksFrom(await papers(codes), new Roster(members.map((m) => ({ studentId: m.id, name: m.name, joinedAt: 1, lastSeenAt: 1, sameAs: null })), [], 'el'), codes.map((code) => ({ code, title: code })));
    return { store, room, papers, link, write, checks };
  };

  test(`${where}: half the class gets each version, and the other one after`, async () => {
    const { store, room, papers, link, write, checks } = await setup();
    assert.equal((await store.list(room)).length, 0, 'not among the papers one by one');
    const names = Array.from({ length: 10 }, (_, i) => `Μαθητής Α${i}`);
    // All at the same moment.
    const first = await Promise.all(names.map((n, i) => write(1, n, i % 2 ? `stu-${i}` : undefined, 'none')));
    assert.equal(first.filter((v) => v === 1).length, 5);
    // The same student on another device goes on with the same sheet.
    const again = await store.start(await link(1), names[1], 'stu-1');
    assert.ok('sheet' in again && again.sheet.handedAt && again.paper.check!.version === first[1]);
    const before = (await papers()).map((w) => w.paper);
    assert.equal(await store.addAfter(room, before), true);
    assert.equal(await store.addAfter(room, before), true, 'pressed twice');
    assert.equal((await papers()).length, 4);
    assert.ok((await papers()).every((w) => w.paper.open === (w.paper.check!.round === 2)));
    const late = await store.start(await link(1), 'Αργοπορημένος');
    assert.deepEqual(late, { error: 'closed' });
    const second = await Promise.all(names.map((n, i) => write(2, n, i % 2 ? `stu-${i}` : undefined, 'all')));
    second.forEach((v, i) => assert.equal(v, 3 - first[i]));
    await write(2, 'Καινούριος', undefined, 'all');
    const [c] = await checks();
    assert.equal(c.change!.n, 10);
    assert.deepEqual([c.change!.before, c.change!.after, c.change!.verdict], [0, 1, 'up']);
    assert.deepEqual([c.onlyBefore, c.onlyAfter], [[], ['Καινούριος']]);
    assert.deepEqual(c.rounds.map((r) => [r.round, r.handed, r.waiting]), [[1, 10, 0], [2, 11, 0]]);
    assert.match(describeChecks([c]), /mean 0 before and 100 after, out of 100, 10 students.*got better/);
    // The marks count for the class picture too.
    assert.ok((await store.sectionsOf(room)).length === 21);
  });

  test(`${where}: the pairs outlive the names, and namesakes are never mixed up`, async () => {
    const { store, room, papers, write, checks } = await setup();
    const later = `${room}B`;
    const people = [['Μαρία', 'stu-a'], ['Μαρία', 'stu-b'], ['Νίκος', 'stu-c'], ['Άννα', undefined], ['Ελένη', 'stu-e'], ['Κώστας', 'stu-f']] as const;
    const first: number[] = [];
    for (const [n, id] of people) first.push(await write(1, n, id, 'none'));
    await store.addAfter(later, (await papers()).map((w) => w.paper));
    const both = [room, later];
    for (const [i, [n, id]] of people.entries()) if (i < 5) assert.equal(await write(2, n, id, 'all', both), 3 - first[i], n);
    // On a new device: the version not written yet, but whose sheet it was is for the teacher to say.
    assert.equal(await write(2, 'Κώστας', 'stu-new', 'all', both), 3 - first[5]);
    let [c] = await checks(both, [{ id: 'stu-f', name: 'Κώστας' }, { id: 'stu-new', name: 'Κώστας' }]);
    assert.equal(c.pairs.length, 5);
    assert.equal(c.onlyBefore.length + c.onlyAfter.length, 2);
    for (const code of both) await store.pseudonymize(code, Date.now() + 1000, 'el', new Map(), new Map());
    [c] = await checks(both);
    assert.ok(c.pairs.length >= 5 && !JSON.stringify(c).includes('Μαρία'));
    // The first round alone is no comparison; without it there is nothing.
    await store.removeRooms([room]);
    assert.deepEqual(await checks(both), []);
  });
}

test('a classroom with too many papers: the first test goes on', async () => {
  const tables = local(), store = new ClassExams(() => tables), made = makePair('C-2358', 7, chapterRefs('C-2358', '2404/4.1'))!;
  const about = { title: 'Μαγνητικό πεδίο', about: 'Μαγνητικό πεδίο', refs: ['2404/4.1'] };
  let given = 0;
  while (given < 500 && (await store.addCheck('FULL', made, about))) given++;
  assert.ok(given > 5 && given < 500, String(given));
  const all = await store.checkPapers(['FULL']);
  assert.equal(all.length, given * 2, 'never half a test');
  const first = all.map((w) => w.paper).filter((p) => p.check!.id === all[0].paper.check!.id);
  assert.equal(await store.addAfter('FULL', first), false);
  assert.ok((await store.checkPapers(['FULL'])).every((w) => w.paper.open && w.paper.check!.round === 1));
});

test('every right answer of both versions is marked right', () => {
  for (const p of makePair('C-2358', 7, chapterRefs('C-2358', '2404/4.1'))!) {
    const r = markPaper(p, rightOf(p));
    assert.equal(r.got, r.max, JSON.stringify(r.marks.filter((m) => m.state !== 'right').map((m) => m.id)));
  }
});
