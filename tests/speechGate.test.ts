/** Lumina's voice in class: heard when she was spoken to or did something, silent otherwise. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { SpeechGate, spokenToLumina, type Reply } from '../server/ai/speechGate';

const STUDENTS = ['Μαρία Ιωάννου', 'Νίκος Παππάς'];
function gate() {
  const out: string[] = [];
  let at = 1_000_000;
  const g = new SpeechGate((r: Reply) => out.push(r.kind === 'words' ? r.text : r.data), () => STUDENTS, () => at);
  return { g, out, wait: (ms: number) => (at += ms), words: (text: string) => g.reply({ kind: 'words', text }), audio: (data = '♪') => g.reply({ kind: 'audio', data }) };
}

test('sentences for Lumina and sentences for the class', () => {
  for (const t of ['Λούμινα, πόσοι είναι μέσα;', 'Λόμι να γράψε τον τύπο', 'γράψε τον τύπο της ορμής', 'Η ορμή διατηρείται. Σβήσε τον πίνακα.', 'μπορείς να γράψεις τον τύπο;', 'Lumina, next slide', 'όχι'])
    assert.equal(spokenToLumina(t, STUDENTS), true, t);
  for (const t of [
    'Μπράβο, πολύ σωστά, η ορμή διατηρείται.', 'Όταν κλείσει ο διακόπτης, το κύκλωμα διαρρέεται από ρεύμα.', 'Τι πρόσημο έχει η παράγωγος εκεί;', 'Ποιος δεν έφερε εργασία σήμερα;',
    'Μαρία, γράψε τη λύση στον πίνακα', 'Γράψτε το στο τετράδιο', 'Ο συνάδελφος με ρώτησε πώς βάζω χρονόμετρο με τη Λούμινα.', 'Μη μιλάτε όλοι μαζί γιατί μπερδεύεται η Lumina.', '',
  ]) assert.equal(spokenToLumina(t, STUDENTS), false, t);
});

test('a comment on the lesson is never heard, an answer is', () => {
  const { g, out, wait, words, audio } = gate();
  g.heard('Μπράβο, η ορμή ');
  g.heard('διατηρείται.');
  audio();
  words('Σωστά!');
  g.turnDone();
  assert.deepEqual(out, []);
  assert.equal(g.silenced, 1);
  wait(5000);
  g.heard('Λούμινα, πόσοι είναι μέσα;');
  audio();
  words('Τέσσερις.');
  g.turnDone();
  assert.deepEqual(out, ['♪', 'Τέσσερις.']);
  // The next lesson sentence is judged on its own.
  wait(1000);
  g.heard('Η τριβή είναι μηδέν.');
  audio();
  g.turnDone();
  assert.equal(out.length, 2);
});

test('her reply may start before the words it answers are recognised', () => {
  const { g, out, wait, audio } = gate();
  audio('1');
  audio('2');
  assert.deepEqual(out, []);
  wait(300);
  g.heard('Λούμινα, τι ώρα είναι;');
  assert.deepEqual(out, ['1', '2']);
  g.turnDone();
  // Even after her turn is over; but not when the words turn out to be the lesson.
  wait(4000);
  audio('3');
  g.turnDone();
  wait(500);
  g.heard('Λούμινα, πες μας');
  assert.deepEqual(out, ['1', '2', '3']);
  g.turnDone();
  wait(4000);
  audio('4');
  g.turnDone();
  wait(500);
  g.heard('Το σώμα κινείται.');
  g.turnDone();
  assert.deepEqual(out, ['1', '2', '3']);
});

test('she reports what she did, asks, and hears the answer', () => {
  const { g, out, wait, words } = gate();
  g.heard('πάμε να το δούμε αυτό');
  words('Μια στιγμή. ');
  assert.deepEqual(out, []);
  g.acted();
  assert.deepEqual(out, ['Μια στιγμή. ']);
  g.turnDone();
  wait(3000);
  g.reported();
  words('Έτοιμο το κουίζ. Να το στείλω;');
  g.turnDone();
  assert.equal(out.length, 2);
  wait(3000);
  g.heard('σε όλους εκτός από τον Νίκο');
  words('Εντάξει.');
  g.turnDone();
  assert.equal(out.length, 3, 'the answer to her question needs no name');
  wait(3000);
  g.heard('Συνεχίζουμε με την άσκηση');
  words('Ωραία!');
  g.turnDone();
  assert.equal(out.length, 3);
});

test('only her name: the next words are for her; an old report does not open the door for ever', () => {
  const { g, out, wait, words } = gate();
  g.heard('Λούμινα');
  g.turnDone();
  wait(3000);
  g.heard('πόσοι ψήφισαν ναι;');
  words('Τρεις.');
  g.turnDone();
  assert.deepEqual(out, ['Τρεις.']);
  g.reported();
  wait(60_000);
  g.heard('Η τάση είναι ανάλογη του ρεύματος.');
  words('Νόμος του Ohm.');
  g.turnDone();
  assert.equal(out.length, 1);
  g.heard('Κάτι άλλο για το μάθημα');
  words('Να ');
  g.interrupted();
  g.turnDone();
  assert.equal(out.length, 1);
});

test('when the teacher talks over her, only the new words decide whether she is heard', () => {
  const { g, out, wait, words, audio } = gate();
  g.heard('Λούμινα, γράψε τον νόμο με κόκκινο');
  audio();
  words('Το γράφω.');
  g.interrupted();
  wait(300);
  g.heard('Σήμερα θα δούμε τον δεύτερο νόμο.');
  words('Σωστά!');
  g.turnDone();
  assert.deepEqual(out, ['♪', 'Το γράφω.']);
  // The words can also come just before the interruption is reported.
  wait(4000);
  g.heard('Λούμινα, πόσοι είναι μέσα;');
  words('Είναι');
  g.heard(' Λούμινα, σταμάτα.');
  g.interrupted();
  words('Σταματώ.');
  g.turnDone();
  assert.deepEqual(out.slice(2), ['Είναι', 'Σταματώ.']);
});

test('only by name: a plain instruction from the class is not for her, and she stays silent about it', () => {
  const { g, out, wait, words } = gate();
  g.byName = true;
  g.heard('Σβήσε τον πίνακα!');
  assert.equal(g.called(), false);
  words('Τον σβήνω.');
  g.turnDone();
  assert.deepEqual(out, []);
  wait(4000);
  g.heard('Λούμινα, σβήσε τον πίνακα');
  assert.equal(g.called(), true);
  words('Να σβήσω όλη τη διαφάνεια;');
  g.reported(true);
  g.turnDone();
  assert.deepEqual(out, ['Να σβήσω όλη τη διαφάνεια;']);
  wait(14_000);
  g.heard('ναι');
  assert.equal(g.called(), true, 'her own question may be answered without her name');
  wait(40_000);
  g.heard('γράψε κάτι αστείο');
  assert.equal(g.called(), false);
});
