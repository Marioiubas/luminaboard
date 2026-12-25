/** Guided practice: what to study today, one question at a time, and help that does not give the answer away. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, afterEach, test } from 'node:test';
import express from 'express';
import { finished, nextLevel, returnsOn, today, type StudyRow, type TutorAnswer, type TutorQuestion } from '../shared/exam/tutor';
import type { ExamAnswers } from '../shared/exam/types';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import type { Allowed } from '../server/exam/allowed';
import { leaks, namesOption, quotesSolution } from '../server/exam/leaks';
import { GarbledReplyError } from '../server/ai/jsonHelper';
import { lettersNamed, onlyAsked, slips, turnTo, tutorTalk } from '../server/ai/tutorTalk';
import { EXAM_BANKS, alike, examSections, hasSteps, makePaper, makeStep, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { sealPaper, unseal } from '../server/exam/sealed';
import { hintOf, tutorRoutes } from '../server/exam/tutorRoutes';

const DAY = 86_400_000, NOW = new Date(2026, 11, 20, 18).getTime();
const row = (ref: string, daysAgo: number, right = true, end = false): StudyRow => ({ subjectId: 'S', ref, at: NOW - daysAgo * DAY, right, ...(end ? { end: true as const } : {}) });
const paper = (daysAgo: number, ...s: Array<[string, number, number]>) => ({ subjectId: 'S', at: NOW - daysAgo * DAY, sections: s.map(([at, got, max]) => ({ at, got, max })) });

test('a section is enough for today after two in a row, and gets harder on the way', () => {
  assert.equal(finished([true, true], false), false);
  assert.equal(finished([false, true, true], false), true);
  assert.equal(finished([true, true, false], false), false);
  assert.equal(finished([true, true], true), true);
  assert.deepEqual([nextLevel(0, true), nextLevel(2, true), nextLevel(1, false)], [1, 2, 1]);
});

test('what went well comes back after 1, 3, 7 and 21 days, and a mistake starts the days over', () => {
  const days = (rows: StudyRow[]) => { const on = returnsOn(rows); return on === null ? null : Math.round((on - new Date(Math.max(...rows.filter((r) => r.end).map((r) => r.at))).setHours(0, 0, 0, 0)) / DAY); };
  assert.equal(days([row('a', 1)]), null);
  assert.equal(days([row('a', 0, true, true)]), 1);
  assert.equal(days([row('a', 1, true, true), row('a', 0, true, true)]), 3);
  assert.equal(days([20, 15, 10, 5, 0].map((d) => row('a', d, true, true))), 21);
  assert.equal(days([row('a', 5, true, true), row('a', 1, false), row('a', 0, true, true)]), 1);
  // Finished in the evening, it waits from the morning after, not until the evening.
  assert.ok(returnsOn([row('a', 0, true, true)])! < NOW + 12 * 3_600_000);
});

test('today: what comes back, then what was begun, then where papers lost marks, each once', () => {
  const plan = today([paper(9, ['back', 0, 10], ['weak', 2, 10], ['begun', 1, 10], ['fine', 9, 10])], [row('back', 4, true, true), row('begun', 1, false), row('new', 0, true, true), row('old', 40, false)], NOW);
  assert.deepEqual(plan.now.map((x) => [x.ref, x.why]), [['back', 'due'], ['begun', 'going'], ['weak', 'weak']]);
  assert.deepEqual(plan.later.map((x) => x.ref), ['new']);
  assert.deepEqual(plan.now[2].marks, { got: 2, max: 10, from: [{ at: NOW - 9 * DAY, got: 2, max: 10 }], thin: false });
  // A paper that went badly after the practice brings the section back at once.
  assert.deepEqual(today([paper(1, ['a', 1, 10])], [row('a', 2, true, true)], NOW).now.map((x) => x.why), ['weak']);
});

const rightAnswers = (p: ExamPaperMade): ExamAnswers => {
  const shown = markPaper(p, {}).marks;
  return Object.fromEntries(p.view.questions.flatMap((q) => q.items).map((i) => {
    const { key } = p.keys[i.id], m = shown.find((x) => x.id === i.id)!;
    return [i.id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : key.k === 'number' ? String(key.v) : key.k === 'numbers' ? key.v.join(' ') : key.k === 'formula' ? key.src : m.answer ?? ''];
  }));
};
const PLAIN = ['Ποιος νόμος συνδέει αυτά τα μεγέθη; Γράψτε πρώτα τι δίνεται και τι ζητείται.', 'Ξεκινήστε από τον ορισμό και κάντε το σε 2 βήματα. Τι μένει σταθερό;'];

test('every section with guided practice has questions that the app marks, and the answer is never let through', () => {
  let made = 0;
  for (const id of Object.keys(EXAM_BANKS)) for (const { ref } of examSections(id)) {
    if (!hasSteps(id, ref)) { assert.equal(makeStep(id, 3, ref, 0, []), null, `${id} ${ref}`); continue; }
    for (const level of [0, 1, 2] as const) {
      const p = makeStep(id, 7 + level, ref, level, [])!, where = `${id} ${ref} ${level}`;
      assert.ok(p, where);
      made++;
      assert.ok(p.from.length, where);
      for (const s of p.view.questions[0].items.map((i) => i.statements ?? [])) if (EXAM_BANKS[id].statements.filter((x) => x.at === ref).length > 5) s.forEach((a, i) => s.slice(0, i).forEach((b) => assert.equal(alike(a, b), false, `${a} / ${b}`)));
      assert.equal(p.view.questions.length, 1, where);
      for (const { key } of Object.values(p.keys)) assert.notEqual(key.k, 'written', where);
      for (const text of PLAIN) assert.equal(leaks(text, p), false, `${where}: ${text}`);
      for (const [itemId, k] of Object.entries(p.keys)) {
        const m = markPaper(p, {}).marks.find((x) => x.id === itemId)!;
        const tell = k.key.k === 'truth' ? 'Η πρόταση α είναι Σωστή.' : k.key.k === 'words' ? `Γράψτε ${k.key.want.map((w) => w[0]).join(' ')}` : k.key.k === 'code' ? 'ΔΙΑΒΑΣΕ Χ\nΑΝ Χ > 0 ΤΟΤΕ\nΓΡΑΨΕ Χ\nΤΕΛΟΣ_ΑΝ' : `Η απάντηση είναι ${m.answer ?? k.answer}`;
        assert.equal(leaks(tell, p), true, `${where} ${itemId}: ${tell}`);
      }
      // What a wrong answer hears says nothing more than whether, where and why.
      const answers = Object.fromEntries(Object.entries(p.keys).map(([i, { key }]) => [i, key.k === 'truth' ? key.right.map((x) => Number(!x)) : key.k === 'choice' ? (key.right + 1) % 2 : '7,77']));
      for (const m of markPaper(p, answers).marks) {
        const h = hintOf(m, p, answers);
        assert.deepEqual(Object.keys(h).filter((k) => !['id', 'state', 'note', 'tests', 'slip', 'lines', 'accents', 'some'].includes(k)), [], where);
        if (p.keys[m.id].key.k === 'truth') assert.equal(h.lines, undefined, where);
      }
    }
  }
  assert.ok(made > 2000, String(made));
});

test('a question comes back only when there is no other', () => {
  const bank = EXAM_BANKS['C-2358'], ref = examSections('C-2358').map((s) => s.ref).find((r) => bank.singles.filter((x) => x.at === r).length >= 3 && makeStep('C-2358', 1, r, 1, [])!.from.length === 1)!;
  const mine = bank.singles.filter((x) => x.at === ref).map((x) => x.id), seen: string[] = [];
  for (let i = 0; i < mine.length * 2; i++) {
    const id = makeStep('C-2358', 11 + i, ref, 1, seen)!.from[0];
    if (i < mine.length) assert.ok(!seen.includes(id), `${ref}: ${id} again after ${i}`); else assert.equal(id, seen[i - mine.length]);
    seen.push(id);
  }
});

test('a letter, a counting word or a number of the question is not a leak; the result is', () => {
  const one = (key: ExamPaperMade['keys'][string]['key'], ask: string, extra = {}) => ({ view: { questions: [{ id: '1', marks: 5, items: [{ id: '1.1', at: [], marks: 5, ask, kind: key.k, ...extra }] }] }, keys: { '1.1': { key, answer: '' } } }) as unknown as ExamPaperMade;
  const n = one({ k: 'number', v: 4, tol: 0 }, 'Να βρείτε το $x$ αν $2x = 8$.');
  assert.deepEqual(['Θέλει 4 βήματα.', 'Διαιρέστε το 8 με το 2.', 'Άρα x = 4.', 'Το αποτέλεσμα βγαίνει 4'].map((t) => leaks(t, n)), [false, false, true, true]);
  const f = one({ k: 'number', v: 0.25, tol: 0 }, 'Πόσο είναι;');
  assert.deepEqual(['0,25', '$\\frac{1}{4}$', '1/4', '0,75'].map((t) => leaks(t, f)), [true, true, true, false]);
  const c = one({ k: 'choice', right: 1 }, 'Τι ισχύει;', { options: ['η ορμή', 'η ενέργεια', 'η μάζα'] });
  assert.deepEqual(['Σωστό είναι το β.', 'Διαλέξτε την ενέργεια… δηλαδή η ενέργεια', 'Συγκρίνετε: η ορμή ή η ενέργεια;', 'Ποιο μέγεθος μένει σταθερό;'].map((t) => leaks(t, c)), [true, true, false, false]);
});

/* ---------- The routes ---------- */
const app = express();
app.use(express.json({ limit: '1mb' }));
const kept: { allowed: Allowed | null } = { allowed: null };
tutorRoutes(app, { gate: { given: async () => kept.allowed, approved: async () => { throw new Error('not here'); } }, aiLimit: (_q, _s, next) => next(), passages: (room) => (room === 'ABC' ? [{ title: 'Φυλλάδιο', page: 3, text: 'ΑΠΟ-ΤΗΝ-ΤΑΞΗ' }] : []) as never });
const server = app.listen(0);
const ready = once(server, 'listening');
after(() => server.close());
afterEach(() => { setJsonAIForTests(null); kept.allowed = null; });
const post = async <T>(url: string, body: unknown) => { await ready; const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/tutor/${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, text: '', body: (await r.json()) as T & { error?: string } }; };
interface Inside { paper: ExamPaperMade; tries: number }
const inside = (token: string) => unseal<Inside>('tutor question v1', token)!;
/** An exercise with a number for an answer. */
const ask = async () => {
  for (const s of examSections('C-2358')) for (let seed = 1; seed < 5; seed++) {
    const q = (await post<TutorQuestion>('question', { subject: 'C-2358', ref: s.ref, seed, level: 2 })).body;
    if (Object.values(inside(q.token).paper.keys).every((k) => k.key.k === 'number')) return q;
  }
  throw new Error('no such exercise');
};

test('first wrong try: no solution; second: all of it', async () => {
  const q = await ask(), p = inside(q.token).paper, wrong = Object.fromEntries(Object.keys(p.keys).map((id) => [id, '987654']));
  assert.doesNotMatch(JSON.stringify(q.paper), /"(?:key|how|answer|why)"/);
  const first = (await post<TutorAnswer>('answer', { token: q.token, answers: wrong })).body;
  assert.equal(first.done, false);
  assert.deepEqual(Object.keys(first).sort(), ['done', 'hints', 'token']);
  assert.doesNotMatch(JSON.stringify((first as { hints: unknown }).hints), /"(?:how|answer|why)"/);
  const second = (await post<TutorAnswer>('answer', { token: first.token, answers: wrong })).body as Extract<TutorAnswer, { done: true }>;
  assert.deepEqual([second.done, second.right, second.marks.every((m) => m.answer)], [true, false, true]);
  assert.equal((await post('answer', { token: second.token, answers: wrong })).status, 410);
});

test('right at once counts; right at the second try or after the solution does not; unread is no try', async () => {
  const q = await ask(), right = rightAnswers(inside(q.token).paper), ids = Object.keys(right);
  const send = async (token: string, answers: ExamAnswers, show = false) => (await post<TutorAnswer>('answer', { token, answers, show })).body;
  assert.deepEqual([(await send(q.token, right)) as { right: boolean }].map((r) => r.right), [true]);
  const hint = await send(q.token, Object.fromEntries(ids.map((i) => [i, '987654'])));
  assert.equal(((await send(hint.token, right)) as { right: boolean }).right, false);
  assert.equal(((await send(q.token, right, true)) as { right: boolean }).right, false);
  const unread = await send(q.token, { ...right, [ids[0]]: 'δεν ξέρω' }) as Extract<TutorAnswer, { done: false }>;
  assert.deepEqual([unread.done, unread.unread, inside(unread.token).tries], [false, true, 0]);
  assert.equal((await post('answer', { token: q.token, answers: {} })).status, 400);
});

test('only a question of the tutor opens, and only what is allowed is asked', async () => {
  const exam = sealPaper(makePaper('C-2358', 3)!);
  for (const token of [undefined, 'x', exam]) assert.equal((await post('answer', { token, answers: {} })).status, 410);
  for (const bad of [{ subject: 'nope', ref: 'a', seed: 1 }, { subject: 'constructor', ref: 'a', seed: 1 }, { subject: 'C-2358', ref: '__proto__', seed: 1 }, { subject: 'C-2358', ref: '2404/4.8', seed: 'x' }]) assert.equal((await post('question', bad)).status, 404);
  kept.allowed = { statement: () => false, question: () => false } as unknown as Allowed;
  assert.equal((await post('question', { subject: 'C-2358', ref: examSections('C-2358')[0].ref, seed: 5 })).status, 404);
});

test('the conversation: our solution goes with it, a reply that tells the answer is not shown', async () => {
  const q = await ask(), p = inside(q.token).paper, answer = markPaper(p, {}).marks[0].answer!;
  const seen: string[] = [];
  let replies: Array<string | null> = [];
  setJsonAIForTests(async (a) => { seen.push(a.userPrompt); const reply = replies.shift(); return reply === null ? null : ({ raw: { reply }, provider: 'anthropic', model: 'test' } as never); });
  const talk = (token: string, extra = {}) => post<{ reply: string }>('talk', { token, answers: {}, said: [{ who: 'me', text: 'πριν' }, { who: 'x', text: 'ΟΧΙ' }], ask: 'Δεν ξέρω πώς να αρχίσω', ...extra });

  replies = [PLAIN[0]];
  assert.equal((await talk(q.token, { room: 'abc' })).body.reply, PLAIN[0]);
  assert.ok(seen[0].includes('STATUS: still trying') && seen[0].includes(p.view.questions[0].items[0].ask) && seen[0].includes('ΑΠΟ-ΤΗΝ-ΤΑΞΗ') && seen[0].includes('STUDENT: πριν') && !seen[0].includes('ΟΧΙ'));

  replies = [`Η απάντηση είναι ${answer}`, PLAIN[1]];
  assert.equal((await talk(q.token)).body.reply, PLAIN[1]);
  assert.match(seen[2], /GAVE THE ANSWER AWAY/);

  replies = [`Η απάντηση είναι ${answer}`, `Βγαίνει ${answer}`];
  const shut = await talk(q.token);
  assert.equal(shut.status, 409);
  assert.ok(!JSON.stringify(shut.body).includes(answer));

  const over = (await post<TutorAnswer>('answer', { token: q.token, answers: {}, show: true })).body;
  replies = [`Η απάντηση είναι ${answer}`];
  assert.equal((await talk(over.token)).status, 200);
  assert.ok(seen.at(-1)!.includes('STATUS: finished'));

  replies = [null];
  assert.equal((await talk(q.token)).status, 503);
  assert.equal((await talk(q.token, { ask: '  ' })).status, 400);
});

test('a student never waits longer than the limit, and nobody goes on working after it', async () => {
  const q = await ask(), paper = inside(q.token).paper, answer = markPaper(paper, {}).marks[0].answer!;
  const o = { paper, answers: {}, marks: null, done: false, said: [], ask: 'Πώς αρχίζω;', passages: [] };
  const signals: Array<AbortSignal | undefined> = [];
  const never = () => new Promise<never>(() => {});
  const timed = async (first: string[], ms = 120, gone?: AbortSignal) => {
    const replies = [...first];
    setJsonAIForTests((a) => { signals.push(a.signal); const reply = replies.shift(); return reply === undefined ? never() : ({ raw: { reply }, providerUsed: 'test' }); });
    const at = Date.now();
    const r = await tutorTalk(o, gone, ms).then((v) => ({ v }), (e: Error) => ({ e: e.name }));
    assert.ok(Date.now() - at < ms + 400, `${Date.now() - at} ms`);
    return r;
  };
  assert.deepEqual(await timed([]), { e: 'TimeoutError' });
  assert.ok(signals.at(-1)!.aborted, 'the call itself was stopped');
  assert.deepEqual(await timed([`Η απάντηση είναι ${answer}`]), { v: { reply: null } }, 'what gave the answer away stays hidden');
  const slip = PLAIN[0].replace(/^/, 'Κάνε ένα σχήμα. ');
  assert.deepEqual(await timed([slip]), { v: { reply: slip } }, 'a good reply with a slip is better than none');
  const page = new AbortController();
  setTimeout(() => page.abort(), 30);
  const left = Date.now();
  assert.deepEqual(await timed([], 5000, page.signal), { e: 'AbortError' });
  assert.ok(Date.now() - left < 1000 && signals.at(-1)!.aborted);
});

test('Σωστό or Λάθος: a second reader, who is not told the answer, stops a reply that settles a statement', async () => {
  let q = await ask(), paper = inside(q.token).paper;
  for (const id of ['C-2079', 'C-2062', 'C-2069']) for (const s of examSections(id)) {
    if (paper.view.questions[0].items[0].kind === 'truth') break;
    const r = await post<TutorQuestion>('question', { subject: id, ref: s.ref, seed: 3, level: 0 });
    if (r.status === 200) { q = r.body; paper = inside(q.token).paper; }
  }
  const item = paper.view.questions[0].items[0];
  assert.equal(item.kind, 'truth');
  const calls: Array<{ systemPrompt: string; userPrompt: string }> = [];
  let answers: unknown[] = [];
  setJsonAIForTests(async (a) => { calls.push(a); const next = answers.shift(); return { raw: typeof next === 'function' ? next() : next, provider: 'anthropic', model: 'test' } as never; });
  const talk = (extra = {}) => post<{ reply: string }>('talk', { token: q.token, answers: { [item.id]: [1, 0] }, said: [], ask: 'Τι να κοιτάξω;', ...extra });

  const all = (says: string) => Object.fromEntries(item.statements!.map((_, n) => [`S${n + 1}`, { words: n || says === 'open' ? '' : 'Ο ορισμός λέει', says: n ? 'open' : says }]));
  answers = [{ reply: 'Ο ορισμός λέει ακριβώς αυτό.' }, all('right'), { reply: PLAIN[0] }, all('open')];
  assert.equal((await talk()).body.reply, PLAIN[0]);
  assert.match(calls[0].userPrompt, /THE STUDENT WROTE: α: Σωστό, β: Λάθος/);
  // Each verdict with its own reason, once.
  const own = paper.keys[item.id].key as { right: boolean[]; why: string[] };
  own.right.forEach((x, n) => assert.equal(calls[0].userPrompt.split(`${'αβγδεζηθ'[n]}. ${x ? 'Σωστό' : 'Λάθος'}, because: ${own.why[n]}`).length, 2));
  assert.ok(calls[1].userPrompt.includes(`S1: ${item.statements![0]}`) && calls[1].userPrompt.includes('Ο ορισμός λέει'));
  assert.doesNotMatch(calls[1].userPrompt, /SOLUTION|α\. (Σωστό|Λάθος)/);
  assert.match(calls[2].userPrompt, /WAS NOT SHOWN/);
  // The next try hears which statement was settled, and with which words; the student hears neither.
  assert.ok(calls[2].userPrompt.includes(`the statement «${item.statements![0]}», with the words «Ο ορισμός λέει»`) && !calls[2].userPrompt.includes(`the statement «${item.statements![1]}»`));

  // Telling the answer and misleading the student are both stopped, three times at the most.
  answers = [{ reply: PLAIN[0] }, all('right'), { reply: PLAIN[1] }, all('wrong'), { reply: PLAIN[0] }, all('right')];
  assert.equal((await talk()).status, 409);
  assert.equal(answers.length, 0);
  // Three stopped replies, and one of them asked something that stands alone: the student gets that, once it is read too.
  const told = 'Ο ορισμός λέει ακριβώς αυτό. Τι ξέρετε για τον ορισμό που ζητά η άσκηση;', left = 'Σκεφτείτε το εξής: Τι ξέρετε για τον ορισμό που ζητά η άσκηση;';
  answers = [{ reply: told }, all('right'), { reply: PLAIN[1] }, all('wrong'), { reply: PLAIN[0] }, all('right'), all('open')];
  assert.equal((await talk()).body.reply, left);
  assert.ok(calls.at(-1)!.userPrompt.endsWith(`THE TUTOR SAID:\n${left}`));
  const log: string[] = [], info = console.info;
  console.info = (x: string) => { log.push(x); };
  for (const last of [all('right'), {}]) {
    answers = [{ reply: told }, all('right'), { reply: PLAIN[1] }, all('wrong'), { reply: PLAIN[0] }, all('right'), last];
    const shut = await talk();
    assert.equal(shut.status, 409);
    // What to do next is always there, and in Greek too.
    assert.match((shut.body as unknown as { error: string }).error, /Try this: take one statement/);
    assert.equal(answers.length, 0);
  }
  assert.deepEqual(log.map((x) => x.replace(/^.*its question: /, '')), ['reader (words not there)', 'unread']);
  // The log says what the second reader leaned on, never the words.
  assert.ok(log[0].startsWith('[tutor] stopped by reader, reader (words not there), reader (words not there);'), log[0]);
  assert.ok(!log.join().includes('ορισμό'));
  console.info = info;
  // The server says which statement comes next. A reply that turns to another one tells what the student got wrong.
  answers = [{ reply: 'Για τη β, τι ακριβώς ζητά η άσκηση;' }, { reply: 'Για την α, τι ακριβώς ζητά η άσκηση;' }, all('open')];
  assert.equal((await talk()).body.reply, 'Για την α, τι ακριβώς ζητά η άσκηση;');
  assert.match(calls.at(-3)!.userPrompt, /SPEAK ONLY ABOUT: α\./);
  assert.match(calls.at(-2)!.userPrompt, /speak only about α/);
  answers = [{ reply: 'Για τη β, τι ακριβώς ζητά η άσκηση;' }, all('open')];
  assert.equal((await talk({ ask: 'Τι να κοιτάξω στη β;' })).status, 200);
  // Not read, or not about every statement: not shown.
  answers = [{ reply: PLAIN[0] }, { what: 1 }, { reply: PLAIN[0] }, { S1: { says: 'open' } }, { reply: PLAIN[0] }, {}];
  assert.equal((await talk()).status, 502);
  // The end of the JSON form inside the reply is not for the student; a formula keeps its own.
  answers = [{ reply: `${PLAIN[0]}”}` }, all('open')];
  assert.equal((await talk()).body.reply, PLAIN[0]);
  answers = [{ reply: `${PLAIN[0]} $\\sqrt{x}$` }, all('open')];
  assert.equal((await talk()).body.reply, `${PLAIN[0]} $\\sqrt{x}$`);
  // Not JSON at all: one try lost, or the reply itself when it is Greek. It is read like any other.
  const plainWords = (text: string) => () => { throw new GarbledReplyError('', text); };
  answers = [plainWords('I cannot'), { reply: PLAIN[0] }, plainWords(''), { reply: PLAIN[1] }, all('open')];
  assert.equal((await talk()).body.reply, PLAIN[1]);
  answers = [plainWords(PLAIN[0]), all('open')];
  assert.equal((await talk()).body.reply, PLAIN[0]);
  answers = [plainWords(PLAIN[0]), all('right'), plainWords(''), plainWords('')];
  assert.equal((await talk()).status, 409);
  answers = [plainWords(''), plainWords(''), plainWords('')];
  assert.equal((await talk()).status, 502);
  // Our own explanation read out is stopped before the second reader.
  const key = paper.keys[item.id].key, why = (key as { why: string[] }).why.find((w) => w.split(' ').length > 6);
  if (why) assert.equal(quotesSolution(`Σκεφτείτε το εξής: ${why}`, paper), true);
  if (why) assert.equal(quotesSolution(`Δείτε τη φράση «${why.split(' ').slice(0, 4).join(' ')}».`, paper), true);
  assert.equal(quotesSolution(PLAIN.join(' '), paper), false);
  assert.equal(quotesSolution(`Τι σημαίνει «${item.statements![0]}»;`, paper), false);

  // A slip in the language is asked for again once; the reply is not lost if it comes again.
  answers = [{ reply: 'Κάνε πρώτα το σχήμα.' }, all('open'), { reply: PLAIN[0] }, all('open')];
  assert.equal((await talk()).body.reply, PLAIN[0]);
  answers = [{ reply: 'Κάνε πρώτα το σχήμα.' }, all('open'), { reply: PLAIN[0] }, all('right'), { reply: PLAIN[1] }, all('right')];
  assert.equal((await talk()).body.reply, 'Κάνε πρώτα το σχήμα.');

  assert.deepEqual(['Η πρόταση α περιγράφει σωστά τον ορισμό.', 'Είναι πράγματι τμήμα με δικό του όνομα.', 'Τι λέει ο ορισμός για την πρόταση α;'].map((t) => leaks(t, paper)), [true, true, false]);
  // After the end everything may be said, and nobody else reads it.
  const over = (await post<TutorAnswer>('answer', { token: q.token, answers: {}, show: true })).body;
  answers = [{ reply: 'Η πρόταση α είναι σωστή.' }];
  assert.equal((await talk({ token: over.token })).status, 200);
  setJsonAIForTests(null);
});

test('what is left of a stopped reply: only questions that stand alone and state nothing', () => {
  const left = (reply: string) => onlyAsked(reply)?.replace('Σκεφτείτε το εξής: ', '') ?? null;
  assert.equal(left('Το HF είναι ασθενές. Ποια από τα οξέα της ερώτησης θεωρείτε ισχυρά;'), 'Ποια από τα οξέα της ερώτησης θεωρείτε ισχυρά;');
  // The other form of the Greek question mark, and a question after a colon.
  assert.equal(left('Θυμηθείτε: ποιο είναι το πεδίο ορισμού της $\\sqrt{x}$\u037e'), 'ποιο είναι το πεδίο ορισμού της $\\sqrt{x}$;');
  for (const none of [
    'Η πρόταση α ισχύει.', 'Τι νομίζετε;', 'Θυμηθείτε: ο αριθμός των πρωτονίων του ή η μάζα του;', 'Και τι έγινε στη συνέχεια με τη Βουλή;', 'Τι σημαίνει αυτό για το μήκος κύματος;', 'Τι βρίσκετε όταν διαιρέσετε τα δύο;',
    'Αφού πεθαίνουν με οξυγόνο, θα ζητούσαν υψηλή συγκέντρωση;', 'Πόσο μικρό γίνεται το $\\lambda$ μιας μπάλας;', 'Το στερεό δεν μπορεί να περιστρέφεται ακόμη;', 'Μήπως η πρόταση α μιλά για κάτι άλλο;',
  ]) assert.equal(left(none), null, none);
});

test('slips of the tutor: the singular, a text that is not there, words from our side', () => {
  const n = (reply: string, seen = 'QUESTION: Τι ισχύει;') => slips(reply, seen).length;
  for (const bad of ['Ποιο είναι, αν προσθέσεις το σταθερό κόστος;', 'Όταν το βρεις, συνεχίζουμε.', 'Κάνε αυτό το βήμα.', 'Τι αποτέλεσμα παίρνεις;', 'Διαβάστε ξανά το απόσπασμα.', 'Η β δεν είναι στο Item 1.']) assert.equal(n(bad), 1, bad);
  for (const good of ['Σκεφτείτε τις δυνάμεις και βρείτε τις λύσεις.', 'Αν προσθέσετε τα δύο, τι βρίσκετε;', 'Θα ελέγξουμε μαζί τις πράξεις.', 'Να οι δυνάμεις που ασκούνται.', PLAIN.join(' ')]) assert.equal(n(good), 0, good);
  assert.equal(n('Διαβάστε ξανά το κείμενο.', 'TEXT:\nΟ συγγραφέας…'), 0);
});

test('the right option named by its own word is told, even in a question; a fair comparison is not', () => {
  const options = ['δικανικός λόγος', 'επιστολή', 'φιλοσοφικός διάλογος', 'φιλοσοφική πραγματεία'];
  const paper = { view: { questions: [{ stem: 'Σε ποιο είδος ανήκει το έργο;', items: [{ id: 'x', kind: 'choice', ask: '', options }] }] }, keys: { x: { key: { k: 'choice', right: 3 } } } } as unknown as Parameters<typeof namesOption>[1];
  const told = (reply: string, answers = {}, ask = 'Τι να κοιτάξω;') => namesOption(reply, paper, answers, ask);
  assert.equal(told('Είναι δικαστική ομιλία ή μια συστηματική πραγματεία για την ηθική;'), true);
  assert.equal(told('Τι διαφέρει μια πραγματεία από μια επιστολή;'), false);
  // The student brought the letter up: what stands beside it is the answer.
  assert.equal(told('Τι διαφέρει μια πραγματεία από μια επιστολή;', {}, 'Εγώ λέω το β.'), true);
  assert.equal(told('Τι διαφέρει μια πραγματεία από μια επιστολή;', { x: 1 }), true);
  // Words that others have too, that stand in the question, or that the student wrote.
  assert.equal(told('Ποιο έργο λέγεται φιλοσοφικό;'), false);
  assert.equal(told('Τι είναι μια πραγματεία;', {}, 'Τι είναι η πραγματεία;'), false);
});

test('Σωστό or Λάθος: which statement is discussed does not depend on what the student got wrong', () => {
  const st = ['Το ένα.', 'Το άλλο.', 'Το τρίτο.'];
  const names = (t: string, s = st) => lettersNamed(t, s).map((n) => 'αβγ'[n]).join('');
  assert.equal(names('Για την α και τη β, σκεφτείτε το εξής.'), 'αβ');
  assert.equal(names('Για τη δήλωση γ: τι ζητά;'), 'γ');
  // A numeral, a formula, a part of a word.
  assert.equal(names('Τι γίνεται όταν δεν υπάρχει β΄ όρος; Πόσο κάνει $\\alpha + β$; Αβέβαιο.'), '');
  // The letter is a number here, so it does not call a statement.
  assert.equal(names('Τι μένει αν διαιρέσουμε το α με το 2; Και στη β;', ['Αν ο α είναι άρτιος, το υπόλοιπο είναι 0.', 'Το άλλο.']), 'β');

  const me = (text: string) => ({ who: 'me' as const, text }), tutor = (text: string) => ({ who: 'tutor' as const, text });
  const why = 'Γιατί είναι λάθος αυτό που έγραψα;';
  assert.deepEqual(turnTo(st, why, []), [0]);
  for (const x of ['Είναι σωστό το δεύτερο;', 'Και το Β;', 'γιατι το b', 'Τι λέει η θεωρία για την πρόταση β;']) assert.deepEqual(turnTo(st, x, []), [1], x);
  assert.deepEqual(turnTo(st, 'Η α ή η γ;', []), [0, 2]);
  assert.deepEqual(turnTo(st, 'Ποιο είναι το πρώτο βήμα;', [me(why), tutor('Για τη β, τι ζητά;')]), [1]);
  // It stays where it was, and goes on when asked to or after two replies about the same one.
  const once = [me(why), tutor('Για την α, τι ζητά;')];
  assert.deepEqual(turnTo(st, 'Δεν καταλαβαίνω.', once), [0]);
  assert.deepEqual(turnTo(st, 'Πάμε στην επόμενη.', once), [1]);
  assert.deepEqual(turnTo(st, why, [...once, me('Τι εννοείτε;'), tutor('Στην α, δείτε το ρήμα.')]), [1]);
  assert.deepEqual(turnTo(st, 'Και οι άλλες;', [me(why), tutor('Για τη γ, τι ζητά;')]), [0]);
});
