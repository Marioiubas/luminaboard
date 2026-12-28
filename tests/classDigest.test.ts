import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEndOfClassDigest } from '../server/ai/listenerEngine';
import type { QuizAggregatedResults, RoomState } from '../shared/types';

const room = (more: Record<string, unknown> = {}) =>
  ({
    code: 'AAAAAA', title: 'Μάθημα', subject: 'Φυσική', language: 'el', currentPageId: 'p1',
    pages: [{ id: 'p1', title: 'Ορμή', elements: [{ id: 'e1', type: 'text', text: 'p = mυ' }] }],
    artifacts: [], confusionPins: [], transcript: [], students: [], questions: [], snapshots: [],
    intelligence: { updatedAt: 0, examSignals: [], blindSpots: [], topicConfusion: [] },
    ...more,
  }) as unknown as RoomState;
const quiz = (id: string, prompt: string) => ({ id, kind: 'quiz', title: `Κουίζ ${id}`, questions: [{ prompt, correctIndex: 0, options: ['α', 'β'] }] });
const got = (right: number, all: number) => ({ totalResponses: all, averageScore: right / all, questionStats: [{ counts: [right, all - right] }] }) as unknown as QuizAggregatedResults;

test('a lesson in which nothing was said is not told what it stressed for the exam', () => {
  const d = buildEndOfClassDigest(room(), {});
  assert.deepEqual(d.nextClassWarmups, ['Αρχίστε το επόμενο μάθημα με δύο γρήγορες ερωτήσεις στα βασικά: Φυσική.']);
  assert.doesNotMatch(JSON.stringify(d), /τονίσατε|p = mυ[^"]*εξετάσ/);
});

test('the warm-up is on the question most of the class got wrong, not on the first quiz', () => {
  const d = buildEndOfClassDigest(room({ artifacts: [quiz('a', 'Εύκολη'), quiz('b', 'Δύσκολη')] }), { a: got(10, 10), b: got(3, 10) });
  assert.match(d.nextClassWarmups[0], /«Δύσκολη» \(το βρήκε το 30% της τάξης\)/);
  const fine = buildEndOfClassDigest(room({ artifacts: [quiz('a', 'Εύκολη')] }), { a: got(10, 10) });
  assert.doesNotMatch(fine.nextClassWarmups.join(' '), /Εύκολη/);
});

test('what a Greek teacher stresses is noticed, and everything is said in Greek', () => {
  const say = (text: string, speaker = 'teacher') => ({ id: text, text, speaker, tags: [], timestamp: 1 });
  const d = buildEndOfClassDigest(
    room({
      transcript: [say('Προσοχή, αυτό πέφτει στις πανελλήνιες'), say('Ανοίξτε τα βιβλία'), say('Γιατί είναι αρνητικό;', 'student')],
      confusionPins: [{ id: 'x', pageId: 'p1', resolved: false }],
      students: [{ name: 'Άννα', online: true, pulse: 'lost' }],
      artifacts: [quiz('a', 'Ερώτηση')],
    }),
    { a: got(2, 10) }
  );
  const all = JSON.stringify(d);
  assert.match(all, /τονίσατε για τις εξετάσεις: «Προσοχή, αυτό πέφτει στις πανελλήνιες»/);
  assert.doesNotMatch(all, /Ανοίξτε τα βιβλία[^"]*»\./);
  const { blindSpots, topicConfusion } = d.intelligence;
  const words = [...d.nextClassWarmups, ...blindSpots.flatMap((b) => [b.title, b.detail]), ...topicConfusion.flatMap((c) => [c.topMisconception, c.clarificationNote])];
  assert.ok(words.length > 4);
  for (const w of words) assert.match(w, /[α-ωΑ-Ω]{3}/, w);
});
