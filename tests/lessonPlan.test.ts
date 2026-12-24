/** Phase 34: groups by difficulty, their work, class papers as evidence, and the plan that keeps time. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftGroups, groupsForStudent, workLevelFor, type GroupStudent } from '../shared/learning/groups';
import type { MasteryLevel } from '../shared/learning/mastery';
import { describePlan, makePlan, moveEnd, nextPart, planClock, plannedMinutes, readPlan, spread, startPlan, stopPlan, toPart } from '../shared/lesson/plan';
import { ClassExams } from '../server/exam/classStore';
import { local } from './examBackends';
import { EXAM_BANKS, examSections, makeWork } from '../server/exam/paper';
import { classExams } from '../server/exam/store';
import { giveGroups, moveStudent, proposeGroups, sectionFor, workSubject } from '../server/groups';
import { classLearningReport } from '../server/learningReport';
import { actOnPlan, cleanPlan, draftPlan } from '../server/lessonPlan';
import { matchVoiceRule } from '../server/ai/voiceCommandEngine';
import { makeGroups } from '../server/ai/voiceToolEngines';
import { roomManager } from '../server/roomManager';
import { roomForStudents, studentSafeMessage } from '../server/studentView';
import type { RoomState } from '../shared/types';

const MIN = 60_000, T0 = 1_800_000_000_000;
const concept = (id: string, level: MasteryLevel, mastery: number) => ({ conceptId: id, name: id, level, mastery, evidence: level === 'unknown' ? 0.3 : 3, lastAt: T0 }) as unknown as GroupStudent['concepts'][number];
const kid = (id: string, ...concepts: GroupStudent['concepts']): GroupStudent => ({ id, name: `Μ-${id}`, concepts, overall: concepts.length ? concepts.reduce((s, c) => s + c.mastery, 0) / concepts.length : null });
const seeded = (s = 7) => () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
const everyone = (gs: ReturnType<typeof draftGroups>) => gs.flatMap((g) => g.students.map((x) => x.id)).sort();

test('groups on one topic: by level, unknown said to be unknown, nobody lost or doubled', () => {
  const s = [kid('a', concept('x', 'struggling', 0.2)), kid('b', concept('x', 'struggling', 0.3)), kid('c', concept('x', 'developing', 0.6)), kid('d', concept('x', 'secure', 0.9)), kid('e'), kid('f', concept('x', 'unknown', 0.1))];
  const gs = draftGroups(s, { conceptId: 'x', random: seeded() });
  assert.deepEqual(everyone(gs), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.deepEqual(gs.find((g) => g.level === 'struggling')!.students.map((x) => x.id).sort(), ['a', 'b']);
  assert.deepEqual(gs.find((g) => g.level === 'unknown')!.students.map((x) => x.id).sort(), ['e', 'f']);
  assert.equal(workLevelFor('unknown'), 'middle', 'not known is not weak');
  for (const count of [1, 2, 3, 4, 5, 6, 9]) {
    const n = draftGroups(s, { conceptId: 'x', count, random: seeded(count) });
    assert.equal(n.length, Math.min(count, 6), `${count} groups`);
    assert.deepEqual(everyone(n), ['a', 'b', 'c', 'd', 'e', 'f']);
    assert.ok(n.every((g) => g.students.length));
  }
  assert.deepEqual(draftGroups([], { count: 3 }), []);
});

test('groups without a topic: those who find the same thing hard together', () => {
  const s = [kid('a', concept('x', 'struggling', 0.2)), kid('b', concept('x', 'developing', 0.6), concept('y', 'struggling', 0.1)), kid('c', concept('x', 'struggling', 0.4)), kid('d', concept('y', 'struggling', 0.3)), kid('e', concept('x', 'secure', 0.95)), kid('f')];
  const gs = draftGroups(s, { random: seeded() });
  assert.deepEqual(gs.find((g) => g.conceptId === 'x')!.students.map((q) => q.id).sort(), ['a', 'b', 'c']);
  assert.deepEqual(gs.find((g) => g.conceptId === 'y')!.students.map((q) => q.id), ['d']);
  assert.deepEqual(gs.find((g) => g.level === 'secure')!.students.map((q) => q.id), ['e']);
  assert.deepEqual(gs.find((g) => g.level === 'unknown')!.students.map((q) => q.id), ['f']);
  const three = draftGroups(s, { count: 3, random: seeded(3) });
  assert.equal(three.length, 3);
  assert.deepEqual(everyone(three), ['a', 'b', 'c', 'd', 'e', 'f']);
  // Big groups do not work together: nobody asked for a number, so none is above five.
  const many = Array.from({ length: 23 }, (_, i) => kid(`s${i}`, concept('x', 'struggling', 0.2)));
  assert.ok(draftGroups(many, { random: seeded() }).every((g) => g.students.length <= 5));
});

test('mixed groups share out the strong and the weak', () => {
  const s = Array.from({ length: 12 }, (_, i) => kid(`k${i}`, concept('x', i < 4 ? 'secure' : i < 8 ? 'developing' : 'struggling', 0.95 - i * 0.07)));
  const gs = draftGroups(s, { conceptId: 'x', count: 4, mixed: true, random: seeded() });
  assert.equal(gs.length, 4);
  for (const g of gs) {
    assert.equal(g.students.length, 3);
    assert.equal(g.level, 'mixed');
    assert.equal(g.students.filter((q) => Number(q.id.slice(1)) < 4).length, 1, 'one who knows it in each');
  }
});

test('work for a group: only what the app marks, from that section, for every section we have', () => {
  let none = 0, all = 0, thin = 0;
  for (const subject of Object.keys(EXAM_BANKS)) for (const s of examSections(subject)) for (const level of ['base', 'middle', 'hard'] as const) {
    all++;
    const w = makeWork(subject, 12, s.ref, level);
    if (!w) { none++; continue; }
    const items = w.view.questions.flatMap((q) => q.items);
    assert.ok(items.length, `${subject} ${s.ref} ${level}`);
    assert.ok(items.every((i) => i.kind !== 'written'), `${subject} ${s.ref} ${level}: nothing waits for a person`);
    assert.equal(w.view.marks, items.reduce((t, i) => t + i.marks, 0));
    assert.ok(w.section);
    if (w.view.marks < 8) thin++;
  }
  assert.ok(thin / all < 0.05, `${thin} of ${all} are thin`);
  assert.ok(none / all < 0.1, `${none} of ${all} have nothing`);
  assert.equal(makeWork('C-2355', 3, 'no-such', 'base'), null);
  assert.equal(makeWork('toString', 3, '1', 'base'), null);
});

test('a group’s work is marked and given back at once, and counts as evidence', async () => {
  let at = T0;
  const tables = local();
  const store = new ClassExams(() => tables, () => at);
  const ref = examSections('C-2360')[0].ref;
  const made = makeWork('C-2360', 5, ref, 'base')!;
  const p = (await store.create('ROOM1', made, { title: 'Ομάδα 1', timed: false, markers: 1, auto: true }))!;
  assert.equal(p.auto, true);
  const row = (await store.paper(p.id))!;
  const s = await store.start(row, 'Άννα', 'st-1');
  assert.ok('sheet' in s);
  at += 5 * MIN;
  const done = (await store.handIn(row, s.sheet.id, {}))!;
  assert.equal((await store.view(row)).sheets[0].final.state, 'done');
  assert.equal(store.mine(row, done).marked!.mark, 0, 'the student sees it without waiting');
  const [e] = await store.sectionsOf('ROOM1');
  assert.equal(e.name, 'Άννα');
  assert.ok(e.sections.some((x) => x.at === ref) && e.sections.every((x) => x.got === 0 && x.max > 0));
  assert.deepEqual(await store.sectionsOf('ROOM2'), []);
});

test('in a lesson: propose, give, a student sees only their own group and no reason', async () => {
  const { room } = roomManager.createRoom({ title: 'Ορμή', subject: 'Φυσική' });
  const state = roomManager.getRoom(room.code)! as RoomState;
  for (const [i, name] of ['Άννα', 'Βασίλης', 'Γιώργος', 'Δήμητρα'].entries()) state.students.push({ clientId: `c${i}`, name, online: true, studentId: `st${i}`, joinedAt: T0, lastActiveAt: T0 } as unknown as RoomState['students'][number]);
  assert.equal(workSubject({ subject: 'Φυσική' } as RoomState), workSubject(state));
  assert.equal(workSubject({ subject: 'Φυσική', lesson: { grade: 'A', subjectId: 'A-1' } } as unknown as RoomState), null, 'another class’s lesson has no exam exercises');
  const subject = workSubject(state)!;
  assert.ok(EXAM_BANKS[subject]);
  const d = (await proposeGroups(room.code, { count: 2 }))!;
  assert.equal(d.groups.length, 2);
  assert.ok(d.groups.every((g) => g.level === 'unknown'));
  const ref = examSections(subject)[0].ref;
  const given = (await giveGroups(state, [
    { members: ['c0', 'c1', 'nobody'], level: 'struggling', topic: 'Ορμή', note: '  Σκεφτείτε  μαζί ', work: { subjectId: subject, ref, level: 'base' } },
    { members: ['c1', 'c2'], level: 'secure', work: { subjectId: subject, ref: 'none', level: 'hard' } },
    { members: [] },
  ], classExams, 4))!;
  assert.deepEqual(given.groups.map((g) => g.members.map((m) => m.name)), [['Άννα', 'Βασίλης'], ['Γιώργος']], 'nobody is in two groups');
  assert.ok(given.groups[0].work && !given.groups[1].work);
  assert.equal(given.groups[0].note, 'Σκεφτείτε μαζί');
  assert.equal(await giveGroups(state, [{ members: ['ghost'] }], classExams), null);
  assert.equal(await giveGroups(state, 'x', classExams), null);
  roomManager.setGroups(room.code, given);

  const seen = roomForStudents(state, 'c0').groups!;
  assert.equal(seen.groups.length, 1);
  assert.deepEqual(Object.keys(seen.groups[0]).sort(), ['members', 'no', 'note', 'work']);
  assert.ok(!JSON.stringify(seen).includes('struggling') && !JSON.stringify(seen).includes('st1'));
  assert.equal(roomForStudents(state, 'c3').groups, null);
  const msg = studentSafeMessage({ type: 'groups:updated', groups: given }, state, 'c2') as { groups: typeof given };
  assert.deepEqual(msg.groups.groups.map((g) => g.no), [2]);
  // Back from another device: the same student id, a new connection.
  assert.equal(groupsForStudent(given, 'new', 'st0')!.groups[0].no, 1);

  const moved = moveStudent(state, 'c3', 2)!;
  assert.deepEqual(moved.groups[1].members.map((m) => m.name), ['Γιώργος', 'Δήμητρα']);
  assert.equal(moveStudent(state, 'c3', 9), null);

  // What Άννα hands in shows in the class picture.
  const w = given.groups[0].work!;
  const row = (await classExams.paper(w.paperId))!;
  const s = await classExams.start(row, 'Άννα', 'st0');
  assert.ok('sheet' in s);
  await classExams.handIn(row, s.sheet.id, {});
  const anna = (await classLearningReport(room.code))!.students.find((x) => x.student === 'Άννα');
  assert.ok(anna && anna.concepts.length, 'the paper is evidence');
});

test('a topic finds its section of the book', () => {
  const subject = Object.keys(EXAM_BANKS).find((id) => sectionFor(id, 'm.derivative'))!;
  assert.ok(subject);
  assert.equal(sectionFor(subject, 'no-such'), null);
});

/* ---------- The plan ---------- */

test('a first plan adds up to the lesson, whatever its length', () => {
  for (let m = 10; m <= 120; m++) for (const lab of [undefined, { id: 'collision', title: 'Κρούσεις' }]) {
    const p = makePlan({ topic: 'Κρούσεις', minutes: m, lab, lang: 'el' }, 'x');
    assert.equal(plannedMinutes(p), m, `${m} minutes`);
    assert.ok(p.parts.every((x) => x.minutes >= 1));
    assert.ok(p.parts.some((x) => x.kind === 'teach'));
  }
  const p = makePlan({ topic: 'Κρούσεις', recall: { name: 'Ορμή', students: 9 } }, 'x');
  assert.match(p.parts[0].title, /Ορμή/);
  assert.equal(p.parts[0].optional, false, 'a gap most of them have is not optional');
});

test('sharing out the minutes: as planned, then optional parts go, then everything shrinks', () => {
  const p = makePlan({ topic: 'Κρούσεις', minutes: 45, lab: { id: 'collision', title: 'Κρούσεις' } }, 'x');
  assert.equal(Object.values(spread(p.parts, 60)).reduce((a, b) => a + b, 0), 45, 'time to spare is not filled');
  for (let left = 7; left <= 45; left++) {
    const g = spread(p.parts, left);
    assert.equal(Object.values(g).reduce((a, b) => a + b, 0), left, `${left} minutes`);
    assert.ok(p.parts.filter((x) => !x.optional).every((x) => x.id in g), 'what is not optional stays');
  }
  assert.ok(!(p.parts.find((x) => x.kind === 'example')!.id in spread(p.parts, 28)));
});

test('the clock: late, on to the next, what no longer fits, back again, another bell', () => {
  const p0 = makePlan({ topic: 'Κρούσεις', minutes: 45, lab: { id: 'collision', title: 'Κρούσεις' } }, 'x');
  let p = startPlan(p0, T0);
  let c = planClock(p, T0 + 6 * MIN)!;
  assert.equal(c.part!.kind, 'recall');
  assert.equal(c.partLeft, -60, 'one minute over');
  assert.equal(c.lessonLeft, 39 * 60);
  assert.equal(c.short, 1);
  p = nextPart(p, T0 + 20 * MIN);
  assert.equal(p.run!.spent.p1, 20 * 60);
  c = planClock(p, T0 + 20 * MIN)!;
  assert.equal(c.part!.kind, 'teach');
  assert.equal(Object.values(p.run!.gives).reduce((a, b) => a + b, 0), 25);
  assert.ok(c.out.length > 0 && c.out.every((x) => x.optional), 'said openly');
  assert.match(describePlan(p, T0 + 20 * MIN), /left out, no time/);
  // The teacher wants the one that was left out.
  const wanted = c.out[0];
  const q = toPart(p, T0 + 21 * MIN, wanted.id);
  assert.equal(planClock(q, T0 + 21 * MIN)!.part!.id, wanted.id);
  assert.equal(toPart(q, T0 + 22 * MIN).run!.at, p.run!.at === q.run!.at ? 0 : p0.parts.findIndex((x) => x.id === Object.keys(q.run!.spent).at(-1)));
  // A later bell brings it back.
  const later = moveEnd(p, T0 + 20 * MIN, T0 + 65 * MIN);
  assert.equal(planClock(later, T0 + 20 * MIN)!.out.length, 0);
  // To the end.
  let e = p;
  for (let i = 0; i < 10; i++) e = nextPart(e, T0 + (22 + i) * MIN);
  assert.equal(planClock(e, T0 + 40 * MIN)!.part, null);
  assert.equal(nextPart(e, T0 + 41 * MIN), e);
  assert.equal(stopPlan(e).run, undefined);
  // Started late: the bell does not wait.
  const short = startPlan(p0, T0, T0 + 20 * MIN);
  assert.equal(Object.values(short.run!.gives).reduce((a, b) => a + b, 0), 20);
});

test('what the screen sends is checked; the plan never reaches students', async () => {
  assert.equal(cleanPlan(null), null);
  assert.equal(cleanPlan({ parts: [{ kind: 'dance', title: 'x', minutes: 5 }] }), null);
  const p = cleanPlan({ id: 'a', title: ' Ορμή ', minutes: 9999, run: { at: 3 }, parts: [{ kind: 'lab', title: 'Πείραμα', minutes: 5.4, lab: 'rm -rf' }, { kind: 'teach', title: '', minutes: 5 }, { kind: 'teach', title: 'Θ', minutes: -2 }, { kind: 'lab', title: 'Κ', minutes: 7, lab: 'collision', optional: true }] })!;
  assert.deepEqual(p, { id: 'a', title: 'Ορμή', minutes: 120, parts: [{ id: 'p1', kind: 'lab', title: 'Πείραμα', minutes: 5, optional: false }, { id: 'p2', kind: 'lab', title: 'Κ', minutes: 7, optional: true, lab: 'collision' }] });
  assert.equal(readPlan({ parts: Array(40).fill({ kind: 'teach', title: 'a', minutes: 1 }) }, () => true)!.parts.length, 12);

  const { room } = roomManager.createRoom({ title: 'Κρούσεις', subject: 'Φυσική' });
  const state = roomManager.getRoom(room.code)!;
  const d = await draftPlan(state, { minutes: 45 });
  assert.ok(d.parts.some((x) => x.lab === 'collision'), 'our experiment on it');
  roomManager.setLessonPlan(room.code, d);
  assert.equal(roomForStudents(state, 'c0').lessonPlan, null);
  assert.equal(studentSafeMessage({ type: 'plan:updated', plan: d }, state, 'c0'), null);
  assert.equal(actOnPlan(null, { act: 'start' }), undefined);
  assert.equal(actOnPlan(d, { act: 'next' }), undefined, 'not started');
  assert.equal(actOnPlan(d, { act: 'clear' }), null);
  assert.equal(actOnPlan(d, { act: 'start', endsAt: NaN }, T0)!.run!.endsAt, T0 + 45 * MIN);
});

test('Lumina: the plan is not a drawing, and groups by difficulty wait for the teacher', () => {
  assert.deepEqual(matchVoiceRule('Φτιάξε σχέδιο μαθήματος για την Ορμή.'), { kind: 'lesson_plan', planAct: 'make', topic: 'Ορμή' });
  assert.deepEqual(matchVoiceRule('φτιάξε ένα σχέδιο μαθήματος'), { kind: 'lesson_plan', planAct: 'make' });
  assert.equal(matchVoiceRule('φτιάξε σχέδιο μαθήματος για την ορμή, σαράντα λεπτά'), null, 'the planner reads the minutes');
  for (const [say, act] of [['πάμε στο επόμενο μέρος', 'next'], ['Επόμενο μέρος του μαθήματος', 'next'], ['go to the next part of the lesson', 'next'], ['προηγούμενο μέρος', 'back'], ['ξεκίνα το σχέδιο', 'start'], ['σταμάτησε το σχέδιο μαθήματος', 'stop']]) assert.equal(matchVoiceRule(say)?.planAct, act, say);
  assert.equal(matchVoiceRule('φτιάξε σχέδιο με τις δυνάμεις σε κεκλιμένο')?.kind, 'draw_diagram');
  assert.equal(matchVoiceRule('επόμενη διαφάνεια')?.kind, 'next_slide');
  const students = Array.from({ length: 9 }, (_, i) => ({ clientId: `c${i}`, name: `Μ${i}`, online: true }));
  const g = makeGroups({ kind: 'make_groups', by: 'difficulty', count: 3 }, { students } as unknown as RoomState);
  assert.equal(g.groupCount, 3);
  assert.equal(g.groups, undefined, 'nothing goes on the board by itself');
});
