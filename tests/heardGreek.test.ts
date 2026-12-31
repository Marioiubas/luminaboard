/**
 * Greek commands as speech recognition really writes them. The sentences are what a recogniser made
 * of commands read by a synthetic Greek voice with some room noise, not of real teachers.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasWakePhrase, splitWakePhrase } from '../client/src/utils/wakePhrase';
import { heardAction } from '../server/ai/voiceCommandEngine';
import { repairCommand, repairNouns, soundDistance, soundsOf, overheardAsHeard } from '../shared/heardGreek';
import { benchRoom } from './benchmarks/greekIntents';

test('her name is found the ways a recogniser writes it', () => {
  for (const [heard, command] of [
    ['Λόμινα, σημείωσε στο πίνακα ότι τριβή είναι μηδέν.', 'σημείωσε στο πίνακα ότι τριβή είναι μηδέν'],
    ['Λόμι να πήγαινε στη διαφάνεια για την ορμή.', 'πήγαινε στη διαφάνεια για την ορμή'],
    ['Λούμι να γράψει τη δεύτερη εξίσωση του Maxwell.', 'γράψει τη δεύτερη εξίσωση του Maxwell'],
    ['Λόγου μου να δείξε μου τη διαφάνεια 2', 'δείξε μου τη διαφάνεια 2'],
    ['Λόγου μίνα, σβήσε τον τύπο.', 'σβήσε τον τύπο'],
    ['Βουμίνα, γράψε τον ορισμό της ορμής.', 'γράψε τον ορισμό της ορμής'],
    ['Λούμινας σβήσε αυτή τη διαφάνεια.', 'σβήσε αυτή τη διαφάνεια'],
    ['Έι Λόμινα, κάνε ένα κουίζ', 'κάνε ένα κουίζ'],
  ]) assert.equal(splitWakePhrase(heard)?.command, command, heard);
});

test('a command said before her name is still a command, and the lesson before it is not part of it', () => {
  assert.deepEqual(splitWakePhrase('Βάλε χρονόμετρο πέντε λεπτά, Λούμινα.'), { before: '', command: 'Βάλε χρονόμετρο πέντε λεπτά' });
  assert.deepEqual(splitWakePhrase('Η ορμή διατηρείται. Γράψε τον τύπο, Λούμινα'), { before: 'Η ορμή διατηρείται.', command: 'Γράψε τον τύπο' });
  // Just her name, or her name after lesson talk: she waits for the command.
  assert.deepEqual(splitWakePhrase('Λούμινα'), { before: '', command: '' });
  assert.equal(splitWakePhrase('η ορμή διατηρείται, Λούμινα')?.command, '');
});

test('names of students and ordinary sentences do not wake her', () => {
  for (const t of [
    'Ρωμίνα, γράψε τον τύπο', 'Μαρίνα, σβήσε τον πίνακα', 'Λένα, γράψε την άσκηση', 'Μίνα, δείξε μας τη λύση', 'Λουκία, γράψε στον πίνακα',
    'Λοιπόν, να γράψουμε τον τύπο', 'Τιμή να πάρει το χι', 'Λύνουμε την εξίσωση', 'Ο μήνας έχει τριάντα μέρες', 'Λόγω μιας δύναμης κινείται', 'Λόμινα', 'το φως είναι λουσμένο',
    'Λούμε να βρούμε την ορμή',
  ]) assert.equal(hasWakePhrase(t), false, t);
});

test('the first word is put back as the command it sounds like', () => {
  for (const [heard, said] of [
    ['γράψει τον τύπο', 'γράψε τον τύπο'], ['Σβήστε το τελευταίο', 'σβήσε το τελευταίο'], ['διάγραψε την τρίτη διαφάνεια', 'διέγραψε την τρίτη διαφάνεια'],
    ['βράψε στο πίνακα', 'γράψε στο πίνακα'], ['βύσε αυτή τη διαφάνεια', 'σβήσε αυτή τη διαφάνεια'], ['σχέδια σε ένα κύκλο', 'σχεδίασε ένα κύκλο'],
    ['πρόσεσε μια σελίδα', 'πρόσθεσε μια σελίδα'], ['κάνει ένα κύκλωμα', 'κάνε ένα κύκλωμα'], ['λύσει το χ τετράγωνο', 'λύσε το χ τετράγωνο'],
  ]) assert.equal(repairCommand(heard), said, heard);
  for (const t of ['γράψε τον τύπο', 'πόσο κάνει 3 επί 4', 'ποιος δεν έχει απαντήσει', 'επόμενη διαφάνεια', 'πρόσεξε την άσκηση', 'ένωση δύο συνόλων', '', 'τι ώρα είναι']) assert.equal(repairCommand(t), null, t);
  assert.equal(repairNouns('πάμε παράκατ'), 'πάμε παρακατω');
  assert.equal(repairNouns('η ορμή διατηρείται'), 'η ορμή διατηρείται');
  assert.equal(soundsOf('διαφάνεια'), soundsOf('διαφάνια'));
  assert.equal(soundDistance('lumina', 'lumina'), 0);
});

test('misheard commands run at once, and a second guess never writes or removes anything', () => {
  const run = (heard: string, ...others: string[]) => heardAction(heard, others, benchRoom());
  assert.equal(run('φτιάξει καινούργια διαφάνεια').action?.kind, 'new_slide');
  assert.equal(run('πάμε παράκατ').action?.kind, 'next_slide');
  assert.deepEqual(run('σχέδια σε ένα κύκλο').action, { kind: 'add_shape', shape: 'ellipse' });
  // What goes on the board is what was heard first, with only the verb put right.
  assert.deepEqual(run('γράψει η ορμή διατηρείται').action, { kind: 'write_on_board', text: 'Η ορμή διατηρείται' });
  assert.equal(run('κόψε τα όλα', 'καθάρισε τον πίνακα').action, null);
  assert.equal(run('θράψε κάτι άλλο', 'γράψε κάτι').action?.text, 'Κάτι άλλο');
  assert.equal(run('επόμενοι να φάνεια', 'επόμενη διαφάνεια').action?.kind, 'next_slide');
  // What is already understood is left alone.
  assert.equal(run('επόμενη διαφάνεια', 'προηγούμενη διαφάνεια').action?.kind, 'next_slide');
});

test('a sentence about her is not said to her', () => {
  for (const t of ['Ο συνάδελφος με ρώτησε πώς βάζω χρονόμετρο με τη Λούμινα.', 'Η Λούμινα θα το γράψει μετά.', 'Μη μιλάτε, μπερδεύεται η Lumina.'])
    assert.equal(hasWakePhrase(t), false, t);
  assert.equal(splitWakePhrase('Σταμάτησε η Λούμινα. Λούμινα, γράψε τον τύπο')?.command, 'γράψε τον τύπο');
  assert.equal(splitWakePhrase('Λούμιναν με ακούς;') !== null, true);
});

test('a formula heard wrong goes to the AI, not on the board as nonsense', () => {
  for (const heard of [
    'γράψε χείσων ύψεων μηδέταυση είναι ένα δεύτερο αδατάυ τετράγωνο',
    'γράψε βαπτωμένη χί σου νημή των οχή ίσουν ένα',
    'γράψε λογάριθμος του ατου επί βητέσου λογάριθμος ατου',
    'γράψε με πλέον τύπο της ελαστικότητας ζήτησης',
  ]) {
    const { action, backup } = heardAction(heard, [], benchRoom());
    assert.equal(action, null, heard);
    assert.equal(backup?.kind, 'write_on_board', heard);
  }
  // A request is not nonsense, but there is nothing to copy without the AI.
  assert.deepEqual({ ...heardAction('γράψε τη χημική εξίσωση της φωτοσύνθεσης', [], benchRoom()), text: '' }, { action: null, text: '' });
  // Plain words are still written at once.
  for (const heard of ['γράψε αύριο διαγώνισμα στα κεφάλαια δύο και τρία', 'γράψε οι ειρηνευτικές συμφωνίες', 'γράψε η παρουσίαση είναι την Τρίτη'])
    assert.equal(heardAction(heard, [], benchRoom()).action?.kind, 'write_on_board', heard);
});

test('her name later in a sentence, and commands before it with the wrong ending', () => {
  assert.deepEqual(splitWakePhrase('Και πού χρησιμεύει αυτό, Λούμι να γράψε μας τον τύπο της έλξης.'), { before: 'Και πού χρησιμεύει αυτό,', command: 'γράψε μας τον τύπο της έλξης' });
  assert.equal(splitWakePhrase('Στείλες τη Μαρία ένα μήνυμα να ξαναδεί το πρόσημο, Λούμινα.')?.command, 'Στείλες τη Μαρία ένα μήνυμα να ξαναδεί το πρόσημο');
  assert.equal(splitWakePhrase('Πάμε μια διαφάνεια παρακάτω, Λούμινα.')?.command, 'Πάμε μια διαφάνεια παρακάτω');
  assert.equal(splitWakePhrase('Το όνομα Λούμινα βγαίνει από τα λατινικά.'), null);
  // As the live voice wrote it, with the article lost.
  assert.equal(splitWakePhrase('Να ξέρετε ότι LUMINA κάνει και αυτή λάθη.'), null);
  assert.equal(splitWakePhrase('Το ρεύμα περνάει, λοιπόν, και ανάβει.'), null);
});

test('a sentence without her name whose first word lost its ending is still offered to her', () => {
  for (const heard of ['Φτιάξει μια διαφάνεια με τίτλο Μικρασιατική καταστροφή.', 'Προχώρω στην παρακάτω διαφάνεια.', 'Βάλει στη διαφάνεια ένα κύκλωμα με λάμπα και διακόπτη.'])
    assert.equal(overheardAsHeard(heard).candidate, true, heard);
  for (const said of ['Κλείνει το κύκλωμα και ανάβει η λάμπα.', 'Φτιάξτε ένα αντίγραφο στο τετράδιό σας.', 'Θα φτιάξει τη διαφάνεια η Μαρία.', 'Ισχύει για κάθε τρίγωνο.'])
    assert.equal(overheardAsHeard(said).candidate, false, said);
});
