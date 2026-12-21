import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchConcept, prerequisiteChain, resolveConcept } from '../shared/learning/concepts';
import { buildClassReport, buildStudyPlan, estimateMastery, type LearningEvidence } from '../shared/learning/mastery';
import { roomEvidence, studySpaceEvidence, topicFor } from '../server/learningEvidence';
import type { RoomState, StudySpace } from '../shared/types';
import { readVoiceLookups, VOICE_LOOKUP_KINDS } from '../shared/voiceLookups';

const NOW = Date.UTC(2026, 11, 21, 12);
const ev = (student: string, topic: string, score: number, daysAgo = 0, weight = 1): LearningEvidence => ({
  student, topic, score, weight, at: NOW - daysAgo * 86400000, source: 'quiz',
});

test('topics match concepts in Greek and English, accents and case ignored', () => {
  assert.equal(matchConcept('Οριζόντια βολή')?.id, 'p.projectile');
  assert.equal(matchConcept('ΟΡΜΗ ΣΩΜΑΤΟΣ')?.id, 'p.momentum');
  assert.equal(matchConcept('Δεύτερος νόμος του Νεύτωνα')?.id, 'p.newton');
  assert.equal(matchConcept('δυναμική ενέργεια')?.id, 'p.energy', 'longest alias wins over «δυναμ»');
  assert.equal(matchConcept('Derivatives of polynomials')?.id, 'm.derivative');
  assert.equal(matchConcept('Θεωρία συνόλων'), null, '«ορια» needs a word start');
  const own = resolveConcept('Φωτοσύνθεση');
  assert.equal(own.onMap, false);
  assert.match(own.id, /^t\./);
  assert.deepEqual(prerequisiteChain('p.collisions').slice(0, 2), ['p.momentum', 'p.conservation']);
});

test('mastery: evidence adds up, old evidence fades, little evidence is "unknown"', () => {
  const m = estimateMastery([ev('A', 'Ορμή', 1), ev('A', 'Ορμή', 1), ev('A', 'Ορμή', 1), ev('A', 'Ορμή', 0)], NOW);
  assert.equal(m[0].conceptId, 'p.momentum');
  assert.ok(m[0].mastery > 0.6 && m[0].mastery < 0.75, String(m[0].mastery));
  assert.equal(m[0].level, 'developing');
  const once = estimateMastery([ev('A', 'Ορμή', 0, 0, 0.5)], NOW);
  assert.equal(once[0].level, 'unknown');
  // A month-old failure counts half as much as today's success.
  const mixed = estimateMastery([ev('A', 'Τριβή', 0, 30, 4), ev('A', 'Τριβή', 1, 0, 4)], NOW);
  assert.ok(mixed[0].mastery > 0.55, String(mixed[0].mastery));
});

test('class report: who struggles, and a weak prerequisite is suggested first', () => {
  const evidence: LearningEvidence[] = [];
  for (const s of ['Άννα', 'Βασίλης', 'Γιώργος']) {
    for (let i = 0; i < 3; i += 1) evidence.push(ev(s, 'Κρούσεις', 0));
    for (let i = 0; i < 3; i += 1) evidence.push(ev(s, 'Ορμή', s === 'Άννα' ? 1 : 0));
  }
  for (const s of ['Άννα', 'Βασίλης', 'Γιώργος', 'Δήμητρα']) for (let i = 0; i < 3; i += 1) evidence.push(ev(s, 'Νόμοι του Νεύτωνα', 1));
  evidence.push(...[0, 1, 2].map(() => ev('Δήμητρα', 'Κρούσεις', 1)));
  const r = buildClassReport(evidence, { now: NOW, lang: 'el' });
  const coll = r.concepts.find((c) => c.conceptId === 'p.collisions')!;
  assert.deepEqual(coll.struggling.sort(), ['Άννα', 'Βασίλης', 'Γιώργος']);
  assert.deepEqual(coll.secure, ['Δήμητρα']);
  assert.equal(r.moves[0].kind, 'prerequisite');
  assert.equal(r.moves[0].conceptId, 'p.momentum');
  assert.match(r.moves[0].reason, /Ορμή/);
  const stretch = r.moves.find((m) => m.kind === 'stretch');
  assert.ok(stretch, 'secure Newton suggests a next concept');
  assert.equal(r.students.length, 4);
  const en = buildClassReport(evidence, { now: NOW, lang: 'en' });
  assert.match(en.moves[0].title, /^Revisit Momentum/);
});

test('study plan: prerequisite first, learn → practise next day → check three days later, within budget', () => {
  const mastery = estimateMastery(
    [ev('A', 'Κρούσεις', 0), ev('A', 'Κρούσεις', 0), ev('A', 'Ορμή', 0), ev('A', 'Ορμή', 1), ev('A', 'Ορμή', 0), ev('A', 'Παράγωγος', 1), ev('A', 'Παράγωγος', 1), ev('A', 'Παράγωγος', 1)],
    NOW
  );
  const plan = buildStudyPlan(mastery, { days: 7, minutesPerDay: 30, dueFlashcards: 12, now: NOW, lang: 'el' });
  assert.equal(plan.days.length, 7);
  assert.deepEqual(plan.focus.map((f) => f.conceptId), ['p.momentum', 'p.collisions']);
  assert.equal(plan.days[0].date, '2026-12-21');
  assert.equal(plan.days[0].tasks[0].kind, 'flashcards');
  const flat = plan.days.flatMap((d, i) => d.tasks.map((t) => ({ ...t, day: i })));
  const at = (kind: string, id: string) => flat.find((t) => t.kind === kind && t.conceptId === id)?.day ?? -1;
  assert.ok(at('learn', 'p.momentum') <= at('learn', 'p.collisions'));
  assert.equal(at('practice', 'p.momentum'), at('learn', 'p.momentum') + 1);
  assert.equal(at('check', 'p.momentum'), at('learn', 'p.momentum') + 3);
  for (const d of plan.days) assert.ok(d.minutes <= 30, `day ${d.day} ${d.minutes} min`);
  assert.ok(!flat.some((t) => t.conceptId === 'm.derivative'), 'secure concepts are left out');
  assert.ok(plan.days.every((d) => d.tasks.length > 0));
});

test('evidence from a room: quiz answers by topic, homework marks, confusion pins', () => {
  const room = {
    code: 'ABC', title: 'Φυσική', students: [{ clientId: 'c1', name: 'Μαρία' }, { clientId: 'c2', name: 'Νίκος' }],
    pages: [{ id: 'p1', title: 'Οριζόντια βολή' }],
    artifacts: [{ id: 'q1', kind: 'quiz', title: 'Γρήγορο τεστ', sourceSummary: '', createdAt: NOW, questions: [
      { id: 'a', prompt: 'Τι είναι η ορμή;', topic: 'Ορμή', options: ['x', 'y'], correctIndex: 1 },
      { id: 'b', prompt: 'Ποια είναι η μονάδα της κινητικής ενέργειας;', options: ['x', 'y'], correctIndex: 0 },
    ] }],
    confusionPins: [{ id: 'z', pageId: 'p1', clientId: 'c2', x: 0, y: 0, createdAt: NOW, resolved: false }],
  } as unknown as RoomState;
  const out = roomEvidence({
    room,
    quizSubmissions: { q1: [{ clientId: 'c1', studentName: 'Μαρία', answers: [1, 1], score: 1, total: 2, submittedAt: NOW }] },
    homework: [{
      assignment: { id: 'h', title: 'Εργασία', questions: [{ id: 'h1', prompt: 'Βρες το βεληνεκές', topic: 'Οριζόντια βολή', type: 'short', sampleAnswer: '', hint: '' }] } as never,
      submissions: [{ id: 's', homeworkId: 'h', studentName: 'Νίκος', answers: { h1: '40 m' }, score: 1, total: 2, submittedAt: NOW, marks: { h1: { points: 1, max: 2, kind: 'numeric' } } }],
    }],
  });
  assert.deepEqual(out.map((e) => [e.student, e.source, e.score]), [
    ['Μαρία', 'quiz', 1], ['Μαρία', 'quiz', 0], ['Νίκος', 'homework', 0.5], ['Νίκος', 'confusion', 0.2],
  ]);
  assert.equal(out[1].topic, 'Ποια είναι η μονάδα της κινητικής ενέργειας;', 'a question with no topic uses its own words when they name a concept');
  assert.equal(matchConcept(out[1].topic)?.id, 'p.energy');
  assert.equal(out[3].topic, 'Οριζόντια βολή', 'a pin uses its slide title');
  assert.equal(topicFor('', 'κάτι άσχετο', 'Τριβή'), 'Τριβή');
});

test('evidence from a study space: practice answers, gaps and flashcards', () => {
  const space = {
    studentName: 'Μαρία',
    assessments: [{ title: 'Τεστ', questions: [{ id: 'q', topic: 'Παράγωγοι', prompt: '' }], attempts: [{ questionFeedback: { q: { correct: false, feedback: '' } }, submittedAt: NOW }] }],
    gaps: [{ topic: 'Όρια', description: '', status: 'open', createdAt: NOW }],
    flashcards: [{ topic: 'Παράγωγοι', front: 'x', confidence: 'easy', lastReviewedAt: NOW }, { topic: 'x', front: 'y', confidence: 'new' }],
  } as unknown as StudySpace;
  const out = studySpaceEvidence(space);
  assert.deepEqual(out.map((e) => [e.source, e.score]), [['practice', 0], ['gap', 0.25], ['flashcard', 0.95]]);
});

test('Lumina can look up class mastery', () => {
  assert.ok(VOICE_LOOKUP_KINDS.has('class_mastery'));
  assert.deepEqual(readVoiceLookups({ look: ['class_mastery'] }).map((l) => l.kind), ['class_mastery']);
});

test('lesson replay: one clock for snapshots and speech, chapters per slide, captions near the moment', async () => {
  const { buildReplay, frameAt, replayClock } = await import('../shared/learning/replay');
  const T0 = NOW;
  const snap = (id: string, page: string, s: number, auto = true) => ({ id, pageId: page, pageTitle: page, label: page, timestamp: T0 + s * 1000, thumbnailDataUrl: '', background: 'white', elements: [], auto }) as never;
  const say = (s: number, text: string) => ({ id: `t${s}`, timestamp: T0 + s * 1000, speaker: 'teacher', text, pageId: 'x', tags: [] }) as never;
  const r = buildReplay([snap('b', 'Ορμή', 300), snap('a', 'Εισαγωγή', 60), snap('c', 'Ορμή', 400)], [say(10, 'Καλημέρα'), say(305, 'Η ορμή είναι p = m υ'), say(900, ' ')], T0);
  assert.ok(r);
  assert.equal(r.start, T0);
  assert.equal(r.end, T0 + 400_000);
  assert.deepEqual(r.chapters.map((c) => c.title), ['Εισαγωγή', 'Ορμή']);
  assert.equal(frameAt(r, T0 + 30_000).snapshot, null);
  assert.equal(frameAt(r, T0 + 310_000).snapshot?.id, 'b');
  assert.deepEqual(frameAt(r, T0 + 310_000).captions.map((c) => c.text), ['Η ορμή είναι p = m υ']);
  assert.equal(frameAt(r, T0 + 340_000).captions.length, 0);
  assert.equal(replayClock(r, T0 + 305_000), '5:05');
  assert.equal(buildReplay([], []), null);
});
