/** Teachers read our questions: nothing is left out, an approval belongs to exact words, and only the invited count. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import express from 'express';
import type { ReviewDesk, ReviewInvite, ReviewOverview, ReviewSectionView } from '../shared/exam/review';
import { sameSecret, shareTokenFrom } from '../server/access';
import { choice, match, truth, Rand, S, type MadeQuestion } from '../server/exam/kit';
import { EXAM_BANKS, exercisesOf, inPractice } from '../server/exam/paper';
import { reviewDesk, reviewExample, reviewPaper, reviewSection, textOf } from '../server/exam/reviewDesk';
import { approvedIn, readByTeachers, reviewRoutes } from '../server/exam/reviewRoutes';
import { ReviewStore } from '../server/exam/reviewStore';
import { Receipts } from '../server/receipts';

test('every statement, question and exercise of every subject is there to be read, once', async () => {
  for (const [id, bank] of Object.entries(EXAM_BANKS)) {
    const desk = await reviewDesk(id);
    const exercises = exercisesOf(bank).filter(inPractice);
    const whole = Object.values(bank.parts).flat().filter((m) => !exercises.includes(m));
    assert.equal(desk.statements.size, bank.statements.length, `${id} statements`);
    // The same question in two lists is read once.
    const first = (make: (r: Rand) => MadeQuestion) => { const r = new Rand(11); r.paper = 1; return textOf(make(r)); };
    const makes = new Set([...desk.questions.values()].map((q) => q.make)), texts = new Set([...makes].map(first));
    for (const m of [...bank.singles, ...exercises, ...whole]) assert.ok(makes.has(m.make) || texts.has(first(m.make)), `${id} ${m.at}`);
    const ids = desk.sections.flatMap((s) => s.ids);
    assert.equal(new Set(ids).size, ids.length, id);
    assert.equal(ids.length, desk.statements.size + desk.questions.size, id);
    for (const s of desk.sections) {
      const v = reviewSection(desk, s.ref)!;
      assert.equal(v.statements.length + v.questions.length, s.ids.length);
      for (const q of v.questions) {
        assert.ok(q.example.question.items.length && q.examples >= 1, `${id} ${s.ref}`);
        // The reader sees an answer to each part: words, a reason for each line, or what a person looks for.
        for (const i of q.example.question.items) { const m = q.example.answers.find((a) => a.id === i.id)!; assert.ok(m.answer || m.why?.length || m.criteria?.length || q.example.programs?.[i.id]?.cases.every((c) => c.output.length), `${id} ${s.ref} ${i.id} ${i.kind}`); }
      }
    }
  }
});

test('the order of the options doesn’t make another question, other words do', () => {
  const of = (seed: number, o: { ask?: string; how?: string; wrong?: string } = {}): string => {
    const r = new Rand(seed), at = 'x';
    const q: MadeQuestion = { items: [
      choice(r, { at, marks: 5, ask: o.ask ?? 'Ποιο;', options: ['ναι', 'όχι', o.wrong ?? 'ίσως', 'ποτέ'], how: o.how ?? 'γιατί' }),
      match(r, { at, marks: 5, ask: 'Αντιστοιχίστε', pairs: [['α', '1'], ['β', '2']], extra: ['3'] }),
      truth(r, [S(at, true, 'μία', 'επειδή'), S(at, false, 'δύο', 'διότι')], 4, 2),
    ] };
    return textOf(q);
  };
  for (let seed = 2; seed < 12; seed++) assert.equal(of(seed), of(1));
  assert.notEqual(of(1, { ask: 'Ποιο άλλο;' }), of(1));
  assert.notEqual(of(1, { how: 'αλλιώς' }), of(1));
  assert.notEqual(of(1, { wrong: 'σπάνια' }), of(1));
});

test('a question that changes each time has examples that differ, one that doesn’t has one', async () => {
  const desk = await reviewDesk('A-2027');
  const many = [...desk.questions.values()].find((q) => q.seeds.length > 5)!, one = [...desk.questions.values()].find((q) => q.seeds.length === 1)!;
  const seen = many.seeds.map((_, i) => JSON.stringify(reviewExample(desk, many.id, i + 1, 1)!.question));
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(reviewExample(desk, many.id, seen.length + 1, 1), null);
  assert.equal(reviewExample(desk, many.id, 0, 1), null);
  assert.ok(reviewExample(desk, one.id, 1, 4)!.question.items[0].id.startsWith('4'));
  assert.equal(reviewExample(desk, 'nothing', 1, 1), null);
});

test('only questions as they are today count, and not one that somebody calls wrong', async () => {
  let at = 1000;
  const store = new ReviewStore(new DatabaseSync(':memory:'), () => ++at);
  const [a, b, c] = (await reviewDesk('C-2086')).sections[0].ids;
  const x = store.create('C-2086', 'Χ')!, y = store.create('C-2086', 'Υ')!;
  const say = { ref: 'r', about: 'q' };
  assert.equal(await readByTeachers(store, 'C-2086'), null);
  store.mark(x, a, { verdict: 'ok', ...say });
  store.mark(x, b, { verdict: 'ok', ...say });
  store.mark(x, 'changed-since', { verdict: 'ok', ...say });
  store.mark(y, a, { verdict: 'ok', ...say });
  const of = (await reviewDesk('C-2086')).statements.size + (await reviewDesk('C-2086')).questions.size;
  assert.deepEqual(await readByTeachers(store, 'C-2086'), { ok: 2, twice: 0, of, on: at });
  store.mark(y, b, { verdict: 'fix', note: 'όχι', ...say });
  store.mark(y, c, { verdict: 'fix', note: 'όχι', ...say });
  assert.equal((await readByTeachers(store, 'C-2086'))!.ok, 1);
  assert.equal(store.mark(y, b, null), null);
  assert.equal((await readByTeachers(store, 'C-2086'))!.ok, 2);
  store.setOpen(x, false);
  assert.equal((await readByTeachers(store, 'C-2086'))!.ok, 2, 'a closed link keeps what was approved');
  store.remove(x.id);
  assert.equal((await readByTeachers(store, 'C-2086'))!.ok, 1);
  assert.equal(store.marksOf(x.id).length, 0);
});

test('the owner invites, the link reads one subject, nobody else gets in', async () => {
  const before = process.env.OWNER_ACCOUNT;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { const u = req.headers['x-user']; (req as unknown as { authUser: unknown }).authUser = u ? { id: u } : null; next(); });
  const store = new ReviewStore(new DatabaseSync(':memory:'));
  reviewRoutes(app, { store, sameSecret, shareTokenFrom, receipts: new Receipts({ whenUploaded: async () => true, latest: async () => {}, takingOver: () => false }, new DatabaseSync(':memory:')) });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async <T = Record<string, unknown>>(path: string, o: { user?: string; method?: string; body?: unknown } = {}) => {
    const res = await fetch(base + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(o.user ? { 'x-user': o.user } : {}) }, ...(o.body ? { body: JSON.stringify(o.body) } : {}) });
    return { status: res.status, body: (await res.json()) as T };
  };
  try {
    delete process.env.OWNER_ACCOUNT;
    assert.equal((await call('/api/review')).status, 401);
    // Without an owner nobody gets in; whoever is signed in learns only their own id.
    assert.deepEqual((await call('/api/review', { user: 'usr-1' })).body, { error: 'Only the owner of the site can invite teachers.', account: 'usr-1' });
    process.env.OWNER_ACCOUNT = 'usr-0, usr-1';
    assert.deepEqual((await call('/api/review', { user: 'usr-2' })).body, { error: 'Only the owner of the site can invite teachers.' });
    for (const [path, method] of [['/api/review/invites', 'POST'], ['/api/review/invites/x', 'PATCH'], ['/api/review/invites/x', 'DELETE']]) assert.equal((await call(path, { method, user: 'usr-2', body: { subjectId: 'A-2027', who: 'Χ' } })).status, 403, method);
    const owner = { user: 'usr-1' };
    assert.equal((await call('/api/review/invites', { ...owner, body: { subjectId: 'Z-1', who: 'Χ' } })).status, 400);
    assert.equal((await call('/api/review/invites', { ...owner, body: { subjectId: 'A-2027', who: '  ' } })).status, 400);
    const { invite } = (await call<{ invite: ReviewInvite }>('/api/review/invites', { ...owner, body: { subjectId: 'A-2027', who: 'Μ. Κ.' } })).body;
    const s = `s=${invite.token}`;
    for (const bad of ['', '?s=', '?s=x', `?s=${invite.id}`]) assert.equal((await call(`/api/review/desk${bad}`)).status, 404, bad);
    const desk = (await call<ReviewDesk>(`/api/review/desk?${s}`)).body;
    assert.equal(desk.subjectId, 'A-2027');
    assert.ok(!JSON.stringify(desk).includes('Μ. Κ.'));
    const view = (await call<ReviewSectionView>(`/api/review/desk/section?${s}&ref=${encodeURIComponent(desk.sections[0].ref)}`)).body;
    assert.ok(view.statements.length > 0);
    // Who reads is asked once, before the first opinion.
    assert.equal((await call(`/api/review/desk/questions/${view.statements[0].id}?${s}`, { body: { verdict: 'ok' } })).status, 409);
    for (const me of [{ field: ' ', teaches: true, apart: true }, { field: 'ΠΕ03', teaches: true }, { field: 'ΠΕ03', apart: true }]) assert.equal((await call(`/api/review/desk/me?${s}`, { body: me })).status, 400);
    assert.equal((await call(`/api/review/desk/me?${s}`, { body: { field: 'ΠΕ03', teaches: true, apart: true } })).status, 200);
    assert.equal((await call<ReviewDesk>(`/api/review/desk?${s}`)).body.me?.field, 'ΠΕ03');
    const q = `/api/review/desk/questions/${view.statements[0].id}?${s}`, q2 = `/api/review/desk/questions/${view.statements[1].id}?${s}`;
    assert.equal((await call(q, { body: { verdict: 'maybe' } })).status, 400);
    assert.equal((await call(q, { body: { verdict: 'fix', note: ' ' } })).status, 400);
    assert.equal((await call(q, { body: { verdict: 'ok' } })).status, 200);
    assert.equal((await call(q2, { body: { verdict: 'fix', note: 'Λείπει το μηδέν.' } })).status, 200);
    // A question of another subject, or one that is gone, takes no opinion.
    const other = (await reviewDesk('C-2086')).sections[0].ids[0];
    assert.equal((await call(`/api/review/desk/questions/${other}?${s}`, { body: { verdict: 'ok' } })).status, 409);
    const seen = (await call<ReviewOverview>('/api/review', owner)).body;
    assert.equal(seen.subjects.length, 28);
    assert.deepEqual([seen.invites[0].ok, seen.invites[0].fix, seen.invites[0].me?.field], [1, 1, 'ΠΕ03']);
    assert.deepEqual(seen.counts.map((c) => [c.subjectId, c.ok, c.twice, c.split]), [['A-2027', 1, 0, 0]]);
    assert.deepEqual(seen.notes.map((n) => [n.who, n.note, n.changed, n.ref]), [['Μ. Κ.', 'Λείπει το μηδέν.', false, view.ref]]);
    assert.ok(seen.notes[0].about.startsWith(view.statements[1].text));
    // Their own answer first: a number that is right, one that is not, and one left out.
    const all = await reviewDesk('A-2027'), num = [...all.questions.values()].find((e) => { const p = reviewPaper(all, e.id, 1, 3)!; return Object.values(p.keys).every((k) => k.key.k === 'number'); })!;
    const p = reviewPaper(all, num.id, 1, 3)!, right = Object.fromEntries(Object.entries(p.keys).map(([k, v]) => [k, String((v.key as { v: number }).v)])), wrong = Object.fromEntries(Object.keys(right).map((k) => [k, '987654']));
    const at = `/api/review/desk/questions/${num.id}`;
    assert.equal((await call(`${at}/try?${s}`, { body: { n: 1, no: 3, said: {} } })).status, 400);
    assert.equal((await call<{ solved: string }>(`${at}/try?${s}`, { body: { n: 1, no: 3, said: right } })).body.solved, 'same');
    assert.equal((await call<{ solved: string }>(`${at}/try?${s}`, { body: { n: 1, no: 3, said: wrong } })).body.solved, 'other');
    assert.equal((await call<{ mark: { solved?: string } }>(`${at}?${s}`, { body: { verdict: 'ok', n: 1, no: 3, said: wrong } })).body.mark.solved, 'other');
    assert.deepEqual((({ solved, other }) => [solved, other])((await call<ReviewOverview>('/api/review', owner)).body.invites[0]), [1, 1]);
    // The question was corrected: its old remark is told apart, and shown to the reader where it was.
    store.mark(store.invite(invite.id)!, 'an-older-text', { verdict: 'fix', note: 'παλιά', ref: view.ref, about: 'παλιά ερώτηση' });
    assert.deepEqual((await call<ReviewOverview>('/api/review', owner)).body.notes.filter((n) => n.changed).map((n) => n.note), ['παλιά']);
    assert.deepEqual((await call<ReviewSectionView>(`/api/review/desk/section?${s}&ref=${encodeURIComponent(view.ref)}`)).body.old.map((o) => o.note), ['παλιά']);
    assert.ok(!('an-older-text' in (await call<ReviewDesk>(`/api/review/desk?${s}`)).body.mine));
    await call(`/api/review/invites/${invite.id}`, { ...owner, method: 'PATCH', body: { open: false } });
    assert.equal((await call(q, { body: { verdict: null } })).status, 409);
    assert.equal((await call<ReviewDesk>(`/api/review/desk?${s}`)).body.open, false);
    await call(`/api/review/invites/${invite.id}`, { ...owner, method: 'DELETE' });
    assert.equal((await call(`/api/review/desk?${s}`)).status, 404);
  } finally {
    if (before === undefined) delete process.env.OWNER_ACCOUNT; else process.env.OWNER_ACCOUNT = before;
    server.close();
  }
});

test('two teachers are two different people, each of whom said what they teach', async () => {
  const store = new ReviewStore(new DatabaseSync(':memory:')), say = { ref: 'r', about: 'q' };
  const [a, b] = (await reviewDesk('C-2358')).sections[0].ids;
  const on = async (id = 'C-2358') => (await readByTeachers(store, id))!;
  const one = store.setReader(store.create('C-2358', 'Μαρία Παππά')!, 'ΠΕ04');
  store.mark(one, a, { verdict: 'ok', ...say });
  assert.equal((await on()).twice, 0);
  store.mark(store.setReader(store.create('C-2358', ' μαρια  ΠΑΠΠΑ ')!, 'ΠΕ04'), a, { verdict: 'ok', ...say });
  assert.equal((await on()).twice, 0, 'the same name twice');
  const other = store.create('C-2358', 'Νίκος')!;
  store.mark(other, a, { verdict: 'ok', ...say });
  assert.equal((await on()).twice, 0, 'has not said what they teach');
  store.setReader(other, 'ΠΕ04');
  assert.deepEqual([(await on()).ok, (await on()).twice], [1, 1]);
  assert.equal((await approvedIn(store, 'C-2358')).get(a)!.people, 2);
  // The other direction sits the same examination.
  assert.equal((await on('C-2357')).twice, 1);
  // They do not agree: neither approved nor given.
  store.mark(one, b, { verdict: 'ok', ...say });
  store.mark(other, b, { verdict: 'fix', note: 'όχι', ...say });
  assert.deepEqual([(await on()).ok, (await on()).twice], [1, 1]);
});
