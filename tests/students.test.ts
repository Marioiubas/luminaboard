import assert from 'node:assert/strict';
import { test } from 'node:test';
import { luminaDb, studentStore } from '../server/db';
import { gradeHomeworkSubmission, buildGradebookCsv } from '../server/ai/recapEngine';
import { classLearningReport } from '../server/learningReport';
import { roomManager } from '../server/roomManager';
import { memberScope, studentIdFor } from '../server/students';
import { roomForStudents } from '../server/studentView';
import { foldName, newStudentCode, readStudentCode, showStudentCode } from '../shared/studentCode';
import type { HomeworkAssignment, QuizArtifact } from '../shared/types';

/** Second review: students are people, not names. */
const quiz = (id: string) =>
  ({ id, kind: 'quiz', title: 'Κινηματική', revealed: false, createdAt: Date.now(), questions: [0, 1, 2].map((i) => ({ id: `${id}-${i}`, prompt: 'ταχύτητα', topic: 'Κινηματική', type: 'mcq', options: ['α', 'β'], correctIndex: 0, explanation: '' })) }) as unknown as QuizArtifact;
const right = [0, 0, 0];
const wrong = [1, 1, 1];
const lesson = (courseId: string | null, quizId: string, title = 'Μάθημα') => {
  const { room } = roomManager.createRoom({ title, courseId } as never);
  roomManager.getRoom(room.code)!.artifacts.push(quiz(quizId));
  return room;
};
const id = () => studentIdFor(newStudentCode())!;
const report = async (code: string) => Object.fromEntries((await classLearningReport(code))!.students.map((s) => [s.student, s]));

test('student codes: easy to copy, strict to read, never stored', () => {
  const code = newStudentCode();
  assert.match(showStudentCode(code), /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  assert.equal(readStudentCode(` ${showStudentCode(code).toLowerCase()} `), code);
  assert.equal(readStudentCode('OIL0-0000-0000'), '011000000000');
  for (const bad of ['', 'ABC', 'ABCD-EFGH-JKM!', null, 5, 'A'.repeat(50)]) assert.equal(readStudentCode(bad), '');
  assert.match(studentIdFor(code)!, /^stu-[0-9a-f]{24}$/);
  assert.equal(studentIdFor(code), studentIdFor(showStudentCode(code)));
  assert.equal(studentIdFor('nonsense'), undefined);
  assert.equal(foldName(' Γιώργος  ΠΑΠΑΣ'), foldName('γιωργοσ παπας'));
});

test('two students with one name are two, one student on two devices is one', async () => {
  const a = lesson('course-1', 'q1');
  const b = lesson('course-1', 'q2');
  const [maria1, maria2] = [id(), id()];
  roomManager.upsertStudent(a.code, 'c1', 'Μαρία', maria1);
  // The later one gets the «(2)»; within one millisecond nobody is later.
  for (const t = Date.now(); Date.now() === t; );
  roomManager.upsertStudent(a.code, 'c2', 'Μαρία', maria2);
  roomManager.submitQuiz(a.code, 'q1', 'c1', 'Μαρία', right);
  roomManager.submitQuiz(a.code, 'q1', 'c2', 'Μαρία', wrong);
  // The first one next day, on another device, with her name written differently.
  roomManager.upsertStudent(b.code, 'c9', 'μαρια', maria1);
  roomManager.submitQuiz(b.code, 'q2', 'c9', 'μαρια', right);

  const r = (await classLearningReport(b.code))!;
  assert.equal(r.students.length, 2);
  const first = r.students.find((s) => s.id === maria1)!;
  const second = r.students.find((s) => s.id === maria2)!;
  assert.ok(first.overall! > 0.75 && second.overall! < 0.3, JSON.stringify(r.students));
  assert.notEqual(first.student, second.student, 'the teacher can tell them apart');
  assert.match(second.student, /\(2\)$/);

  // Classmates never get these ids.
  assert.equal(JSON.stringify(roomForStudents(roomManager.getRoom(a.code)!, 'c1')).includes('stu-'), false);
  // Membership is per course: another course does not know them.
  assert.equal(studentStore.members(memberScope(roomManager.getRoom(a.code)!)).length, 2);
  assert.equal(studentStore.members('course:other').length, 0);
});

test('records with only a name go to the one member who has it, and to nobody when several do', async () => {
  const a = lesson('course-2', 'q3');
  const anna = id();
  roomManager.upsertStudent(a.code, 'old', 'Άννα');
  roomManager.submitQuiz(a.code, 'q3', 'old', 'Άννα', right);
  roomManager.upsertStudent(a.code, 'new', 'Αννα', anna);
  assert.deepEqual(Object.values(await report(a.code)).map((s) => s.id), [anna], 'last month’s answers follow her');

  roomManager.upsertStudent(a.code, 'new2', 'Άννα', id());
  const left = Object.values(await report(a.code));
  assert.equal(left.length, 1);
  assert.equal(left[0].id, undefined);
  assert.match(left[0].student, /άγνωστο ποιος/);
});

test('the teacher can say two entries are one student, and take it back', async () => {
  const a = lesson(null, 'q4');
  const [x, y, z] = [id(), id(), id()];
  const scope = memberScope(roomManager.getRoom(a.code)!);
  for (const [cid, name, sid, ans] of [['c1', 'Νίκος', x, right], ['c2', 'Νικόλας', y, wrong], ['c3', 'Ελένη', z, right]] as const) {
    roomManager.upsertStudent(a.code, cid, name, sid);
    roomManager.submitQuiz(a.code, 'q4', cid, name, [...ans]);
  }
  assert.equal(studentStore.setSame(scope, y, x), true);
  const r = await report(a.code);
  assert.deepEqual(Object.keys(r).sort(), ['Ελένη', 'Νίκος']);
  assert.deepEqual(r['Νίκος'].includes, [{ id: y, name: 'Νικόλας' }]);
  assert.equal(studentStore.setSame(scope, x, y), false, 'not in a circle');
  assert.equal(studentStore.setSame(scope, x, id()), false, 'only with a member');
  assert.equal(studentStore.setSame(scope, x, z), true);
  assert.deepEqual(Object.keys(await report(a.code)), ['Ελένη'], 'the ones joined before follow');
  studentStore.setSame(scope, x, null);
  studentStore.setSame(scope, y, null);
  assert.equal(Object.keys(await report(a.code)).length, 3);
});

test('the gradebook gives each namesake their own homework', () => {
  const { room } = roomManager.createRoom({ title: 'Βαθμοί' });
  const [k1, k2] = [id(), id()];
  roomManager.upsertStudent(room.code, 'c1', 'Κώστας', k1);
  roomManager.upsertStudent(room.code, 'c1b', 'Κώστας', k1);
  roomManager.upsertStudent(room.code, 'c2', 'Κώστας', k2);
  roomManager.upsertStudent(room.code, 'c3', 'Ζωή');
  const hw = { id: 'hw-ns', roomCode: room.code, title: 'Ε', createdAt: 1, questions: [{ id: 'a', prompt: 'p', topic: 't', type: 'mcq', options: ['1', '2'], correctIndex: 1, sampleAnswer: '', hint: '' }] } as unknown as HomeworkAssignment;
  luminaDb.saveHomework(hw);
  const subs = [gradeHomeworkSubmission(hw, 'Κώστας', { a: 1 }, k2), gradeHomeworkSubmission(hw, 'Κώστας', { a: 0 }), gradeHomeworkSubmission(hw, 'ζωή', { a: 1 })];
  const lines = buildGradebookCsv(roomManager.getRoom(room.code)!, {}, subs).split('\n').slice(1);
  assert.equal(lines.length, 3, 'one line per person');
  assert.match(lines[0], /Κώστας.*Not submitted/, 'the sheet with only a name is not guessed');
  assert.match(lines[1], /Κώστας.*1\/1/);
  assert.match(lines[2], /Ζωή.*1\/1/);
});

test('retention: namesakes stay two people, ids and membership go, cleaned lessons do not mix', async () => {
  const a = lesson('course-3', 'q5', 'Δευτέρα');
  const b = lesson('course-3', 'q6', 'Τρίτη');
  const [p1, p2] = [id(), id()];
  roomManager.upsertStudent(a.code, 'c1', 'Πέτρος', p1);
  roomManager.upsertStudent(a.code, 'c2', 'Πέτρος', p2);
  roomManager.submitQuiz(a.code, 'q5', 'c1', 'Πέτρος', right);
  roomManager.submitQuiz(a.code, 'q5', 'c2', 'Πέτρος', wrong);
  roomManager.upsertStudent(b.code, 'c7', 'Ρένα', id());
  roomManager.submitQuiz(b.code, 'q6', 'c7', 'Ρένα', right);
  const hw = { id: 'hw-ret', roomCode: a.code, title: 'Ε', createdAt: 1, questions: [] } as unknown as HomeworkAssignment;
  luminaDb.saveHomework(hw);
  luminaDb.saveHomeworkSubmission({ id: 'sub-ret', homeworkId: 'hw-ret', studentId: p2, studentName: 'Πέτρος', answers: {}, score: 0, total: 0, submittedAt: 1 });

  const out = roomManager.applyRetention(a.code, Date.now());
  luminaDb.pseudonymizeHomework(a.code, Date.now(), 'el', out.names, out.ids);
  roomManager.applyRetention(b.code, Date.now());
  const cleaned = roomManager.getRoom(a.code)!;
  assert.deepEqual(cleaned.students.map((s) => s.name), ['Μαθητής 1', 'Μαθητής 2']);
  assert.equal(JSON.stringify([cleaned, roomManager.getQuizSubmissions(a.code, 'q5')]).includes('stu-'), false);
  const sheet = luminaDb.listHomeworkSubmissions('hw-ret')[0];
  assert.deepEqual([sheet.studentName, sheet.studentId], ['Μαθητής 2', undefined]);
  studentStore.forget('course:course-3', Date.now() + 1);
  assert.equal(studentStore.members('course:course-3').length, 0);
  assert.deepEqual(Object.keys(await report(a.code)).sort(), ['Μαθητής 1 · Δευτέρα', 'Μαθητής 1 · Τρίτη', 'Μαθητής 2 · Δευτέρα']);
});
