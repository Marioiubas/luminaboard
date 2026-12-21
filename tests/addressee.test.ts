import test from 'node:test';
import assert from 'node:assert/strict';
import { foldText, overheardCandidate, yesOrNo } from '../shared/addressee';
import { readAddressee } from '../server/ai/voiceCommandEngine';
import { OVERHEARD_SET, OVERHEARD_STUDENTS } from './fixtures/overheardSet';

test('the test set covers both languages and every kind of listener', () => {
  assert.ok(OVERHEARD_SET.length >= 120, `${OVERHEARD_SET.length}`);
  for (const lang of ['el', 'en'] as const) {
    for (const who of ['lumina', 'student', 'class', 'self'] as const) {
      assert.ok(OVERHEARD_SET.some((s) => s.lang === lang && s.for === who), `${lang}/${who}`);
    }
  }
});

test('pre-check: every instruction for Lumina reaches the AI', () => {
  const missed = OVERHEARD_SET.filter((s) => s.for === 'lumina' && !overheardCandidate(s.text, { students: OVERHEARD_STUDENTS }).candidate);
  assert.deepEqual(missed.map((s) => s.text), []);
});

test('pre-check: most lesson talk never costs an AI call', () => {
  const others = OVERHEARD_SET.filter((s) => s.for !== 'lumina');
  const passed = others.filter((s) => overheardCandidate(s.text, { students: OVERHEARD_STUDENTS }).candidate);
  // The AI judges what passes; the gate only has to keep calls rare.
  assert.ok(passed.length / others.length <= 0.15, passed.map((s) => s.text).join(' | '));
});

test('pre-check: talk to a named student and to the class is dropped, with the reason', () => {
  const students = ['Γιώργος Παπαδόπουλος', 'Μαρία'];
  assert.equal(overheardCandidate('Γιώργο, γράψε τη λύση', { students }).dropped, 'student');
  assert.equal(overheardCandidate('Μαρία σβήσε τον πίνακα', { students }).dropped, 'student');
  assert.equal(overheardCandidate('γράψτε τον ορισμό', { students }).dropped, 'plural');
  assert.equal(overheardCandidate('γράψε το στο τετράδιο', { students }).dropped, 'notebook');
  assert.equal(overheardCandidate('write this in your notebooks').dropped, 'notebook');
  // The same command without a name is a candidate.
  assert.equal(overheardCandidate('σβήσε τον πίνακα', { students }).candidate, true);
});

test('pre-check: openings, softeners and elided forms', () => {
  for (const t of ['οκ λοιπόν τώρα γράψε τον τύπο', 'για δείξε μου την παραβολή', 'καλά, σβήσ\' το αυτό', 'γράψ\' το με μπλε', 'ok so now draw a circle']) {
    assert.equal(overheardCandidate(t).candidate, true, t);
  }
  // A past-tense story is not a command.
  assert.equal(overheardCandidate('έγραψε ο Νεύτων τους νόμους του').candidate, false);
});

test('follow-along: maths talk passes only when it is on', () => {
  const t = 'οπότε η παράγωγος του ημίτονου είναι το συνημίτονο';
  assert.equal(overheardCandidate(t).candidate, false);
  assert.deepEqual(overheardCandidate(t, { followAlong: true }), { candidate: true, why: 'follow' });
  assert.equal(overheardCandidate('γράψτε στο τετράδιο ότι η παράγωγος είναι', { followAlong: true }).candidate, false);
});

test('yes / no on their own', () => {
  assert.equal(yesOrNo('Ναι'), 'yes');
  assert.equal(yesOrNo('ναι, κάνε το'), 'yes');
  assert.equal(yesOrNo('Όχι.'), 'no');
  assert.equal(yesOrNo('yes'), 'yes');
  assert.equal(yesOrNo('ναι αλλά όχι τώρα που μιλάμε'), null);
  assert.equal(foldText('Γράψ’ ΤΟ'), "γραψ' το");
});

test('the AI answer about who it was for is checked', () => {
  assert.deepEqual(readAddressee({ for: 'Lumina', sure: 0.92 }), { for: 'lumina', sure: 0.92 });
  assert.deepEqual(readAddressee({ for: 'student', sure: '0.7' }), { for: 'student', sure: 0.7 });
  assert.deepEqual(readAddressee({ for: 'teacher', sure: 3 }), { for: 'self', sure: 1 });
  assert.deepEqual(readAddressee(null), { for: 'self', sure: 0 });
});
