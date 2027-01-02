import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInformatics, repairInformatics } from '../shared/informatics';
import { speechVocabulary } from '../shared/speechHints';
import type { DiagramElement, RoomState, VoiceAction } from '../shared/types';
import { coversHeard, DoneSaid, sameCommand } from '../server/ai/doneSaid';
import { askedIn, asWrittenDown, exactlySaid, inTheLanguageTaught, leftForTheApp, notAskedFor, notIntoTheProgram, ownProgram, valuesLost } from '../server/ai/spokenWords';
import { nextToProgram } from '../server/ai/besideProgram';
import { heardAction } from '../server/ai/voiceCommandEngine';
import { stressRoom } from './benchmarks/stressIntents';

/** An informatics lesson with an empty slide, and a way to say things to it one after another. */
function lesson(): { room: RoomState; say: (heard: string) => VoiceAction | null } {
  const room = stressRoom();
  Object.assign(room, { subject: 'Πληροφορική', language: 'el', pinnedWidgets: [] });
  const page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements = [];
  let n = 0;
  return { room, say: (heard) => {
    const words = exactlySaid(heard, room);
    const action = words ? heardAction(words, [], room).action : null;
    if (action?.diagram) {
      const el = { id: action.elementId ?? `d${++n}`, kind: 'diagram', x: 100, y: 200, width: 400, height: 200, style: 'clean', color: '#000', spec: action.diagram.spec, layout: action.diagram.layout, createdAt: 1 } as unknown as DiagramElement;
      page.elements = [...page.elements.filter((e) => e.id !== el.id), el];
    }
    return action;
  } };
}
const rows = (a: VoiceAction | null) => (a?.diagram?.spec as { rows?: string[][] } | undefined)?.rows;

test('what the live site heard in the first measurement now does what was said', () => {
  const array = lesson();
  assert.deepEqual(rows(array.say('Lumina, σχεδίασε έναν πίνακα όταν με τις τιμές 5, 8, 3, 12, 7.')), [['5', '8', '3', '12', '7']]);
  assert.deepEqual(rows(array.say('Λούμινα, αντιμετάθεσε το πρώτο με το τέταρτο.')), [['12', '8', '3', '5', '7']]);
  assert.deepEqual(rows(array.say('Λούμινα, άλλαξε το 5 σε 10.')), [['12', '8', '3', '10', '7']]);
  assert.equal(array.say('Ησυχία, παιδιά. Λούμινα, κύκλωσε το 12.')?.kind, 'organise');

  const stack = lesson();
  assert.equal(stack.say('Λούμινα, σχεδίασε μια στιβά με τρία, εφτά, εννέα')?.kind, 'organise');
  assert.equal(rows(stack.say('Λούμινα, κάνε αύξηση στο 5.'))?.[0][1], '5');
  assert.equal(rows(stack.say('Λούμινα, κάνε απόσβεση.'))?.[0][1], '9');

  const queue = lesson();
  queue.say('Λούμινα, σχεδίασε μια ουρά με άλφα, βήτα, γάμα');
  assert.deepEqual(rows(queue.say('Λούμινα, βγάλε το πρώτο.')), [['Β', 'Γ']]);
  assert.deepEqual(rows(queue.say('Λούμινα, κάνε εισαγωγή το δέλτα')), [['Β', 'Γ', 'Δ']]);

  const program = lesson();
  assert.match(program.say('Lumina, φτιάξε ένα πρόγραμμα στη γλώσσα C που εμφανίζει για')?.text ?? '', /ΓΡΑΨΕ 'Γεια'/);
  assert.match(program.say('Λούμινα, γράψε τη συριακή ένα-σύτηση.')?.text ?? '', /Σειριακή_αναζήτηση/);
});

test('other words are left alone, and so are other lessons', () => {
  const { room } = lesson();
  for (const said of ['γράψε όταν βρέχει', 'η αύξηση του πληθυσμού', 'γράψε πρόγραμμα σε C++', 'καθάρισε τον πίνακα', 'λύσε την εξίσωση', 'δείξε το διάγραμμα']) assert.equal(repairInformatics(said, { stack: true, pile: true, sticky: true }), said);
  // Without a stack on the slide «αύξηση» is what it says.
  assert.equal(repairInformatics('κάνε αύξηση στο 5'), 'κάνε αύξηση στο 5');
  for (const said of ['Λούμινα, νέα διαφάνεια.', 'Λούμινα, βάλε χρονόμετρο πέντε λεπτά', 'Λούμινα, καθάρισε τον πίνακα. Και τώρα ανοίξτε τα βιβλία σας.', '']) assert.equal(exactlySaid(said, room), null, said);
  assert.equal(exactlySaid('Λούμινα, σχεδίασε έναν πίνακα Α με τις τιμές 5, 8, 3', { ...room, subject: 'Φυσική' }), null);
  assert.equal(askedIn('Λούμινα, κύκλωσε το 3. Λούμινα, κύκλωσε το 8.', room), 'κύκλωσε το 8');
});

test('a lesson of informatics is known by its subject, its chapter or its title', () => {
  for (const subject of ['Πληροφορική', 'ΑΕΠΠ', 'Αλγόριθμοι και Πληροφορική', 'Computer Science', 'Προγραμματισμός']) assert.ok(isInformatics({ subject }), subject);
  for (const subject of ['Φυσική', 'Μαθηματικά', 'Γενικές θετικές επιστήμες', 'Physics & Kinematics']) assert.ok(!isInformatics({ subject }), subject);
  assert.ok(isInformatics({ subject: 'Γενικές θετικές επιστήμες', title: 'Στοίβα και ουρά' }));
  const words = speechVocabulary('el', true);
  assert.ok(words.length <= 100 && new Set(words).size === words.length);
});

test('Python only when it was said', () => {
  const { room } = lesson(), python = { kind: 'write_program', text: 'μέσος όρος 5 αριθμών', program: 'python' } as VoiceAction;
  assert.equal(inTheLanguageTaught(python, 'γράψε πρόγραμμα για τον μέσο όρο', room).program, 'algorithm');
  assert.equal(inTheLanguageTaught(python, 'γράψε πρόγραμμα σε γλώσσα για τον μέσο όρο', room).program, 'program');
  assert.equal(inTheLanguageTaught(python, 'γράψε σε Python τον μέσο όρο', room).program, 'python');
  assert.equal(inTheLanguageTaught(python, 'γράψε το σε πάιθον', room).program, 'python');
});

test('the same command is known again, another one is not taken for it', () => {
  for (const [a, b] of [['κάνε το διάγραμμα ροής', 'το διάγραμμα ροής'], ['Κύκλωσε το 12.', 'κύκλωσε το 12'], ['σχεδίασε έναν πίνακα 3 επί 4', 'σχεδίασε τον πίνακα 3 επί 4']]) assert.ok(sameCommand(a, b), `${a} / ${b}`);
  for (const [a, b] of [['κύκλωσε το 12', 'κύκλωσε το 8'], ['κύκλωσε το 12', 'χρωμάτισε το 12'], ['βάλε το Α', 'βάλε το Β'], ['γράψε την ώθηση', 'γράψε την απώθηση'], ['γράψε τον αλγόριθμο εύρεσης μεγίστου', 'γράψε τον αλγόριθμο εύρεσης ελαχίστου']]) assert.ok(!sameCommand(a, b), `${a} / ${b}`);
  assert.ok(coversHeard('κάνε το διάγραμμα ροής', 'Λούμινα, κάνε το διάγραμμα ροής.'));
  assert.ok(!coversHeard('κύκλωσε το 12', 'Λούμινα, κύκλωσε το 12 και γράψε πρόγραμμα για το μέγιστο.'));
});

test('what was done is forgotten with new words, after a failure and after a while', () => {
  let now = 0;
  const said = new DoneSaid(() => now), one = said.begin('κύκλωσε το 12', false);
  assert.ok(said.has('κύκλωσε το 12') && !said.whole(''));
  said.end(one, true);
  said.turnDone('Λούμινα, κύκλωσε το 12.');
  assert.ok(said.whole(''));
  now = 11_000;
  assert.ok(!said.any);
  said.end(said.begin('κάνε απώθηση', true), false);
  assert.ok(!said.any);
  said.begin('κάνε απώθηση', true);
  now = 60_000;
  assert.ok(said.any, 'it is still running');
  said.newWords();
  assert.ok(!said.any);
});

test('with the experiment of stacks open, «κάνε απώθηση» presses its button', () => {
  const { room } = lesson(), lab = { title: 'Στοίβα και ουρά', buttons: ['Ώθηση', 'Απώθηση', 'Εισαγωγή στην ουρά', 'Εξαγωγή από την ουρά'] } as never;
  const press = (said: string) => heardAction(said, [], room, { lab }).action;
  assert.deepEqual([press('κάνε απώθηση')?.kind, press('κάνε απώθηση')?.option], ['run_experiment', 'Απώθηση']);
  assert.equal(press('κάνε εξαγωγή από την ουρά')?.option, 'Εξαγωγή από την ουρά');
  assert.equal(press('γράψε την απώθηση')?.kind, 'write_on_board');
  assert.deepEqual(rows(heardAction('σχεδίασε μια στοίβα με 3', [], room).action), [['κορυφή →', '3']]);
});

test('an empty queue takes letters, «τον πρώτο» leaves it, and a list loses its first node, not itself', () => {
  const { room, say } = lesson();
  say('φτιάξε μια άδεια ουρά');
  say('βάλε μέσα το Α');
  say('πρόσθεσε το Β');
  assert.deepEqual(rows(say('και το Γ')), [['Α', 'Β', 'Γ']]);
  assert.deepEqual(rows(say('βγάλε τον πρώτο')), [['Β', 'Γ']]);
  assert.equal(say('βγάλε τον τελευταίο')?.kind, 'answer');
  assert.deepEqual(rows(say('άδειασε την ουρά')), [['(άδεια)']]);
  const page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements.push({ id: 'list', kind: 'diagram', x: 100, y: 500, width: 600, height: 120, style: 'clean', color: '#000', spec: { type: 'nodes', kind: 'list', title: 'Λίστα', data: ['10', '20', '30'] }, createdAt: 2 } as unknown as DiagramElement);
  const data = (a?: VoiceAction | null) => (a?.diagram?.spec as { data?: string[] })?.data;
  assert.deepEqual(data(say('βγάλε το πρώτο')), ['20', '30']);
  assert.deepEqual(data(say('σβήσε τον τελευταίο κόμβο')), ['20']);
});

test('an array keeps its places when a value is deleted; a stack and a queue let go only of the one at the open end', () => {
  const array = lesson(), head = (a: VoiceAction | null) => (a?.diagram?.spec as { head?: string[]; tint?: unknown[] } | undefined);
  array.say('σχεδίασε έναν πίνακα Α με τις τιμές 5, 8, 3, 12, 7');
  array.say('κύκλωσε το 12');
  const gone = array.say('Λούμινα, διάγραψε το 12.');
  assert.deepEqual(rows(gone)?.[0].map((v) => v.trim()), ['5', '8', '3', '', '7']);
  assert.deepEqual(head(gone)?.head, ['1', '2', '3', '4', '5']);
  assert.ok(!head(gone)?.tint?.length, 'its circle goes with it');
  assert.deepEqual(rows(array.say('σβήσε το πρώτο στοιχείο'))?.[0].map((v) => v.trim()), ['', '8', '3', '', '7']);
  assert.equal(array.say('σβήσε τον πίνακα'), null);

  const stack = lesson();
  stack.say('σχεδίασε μια στοίβα με 3, 7, 9');
  assert.match(stack.say('βγάλε το 3')?.reply ?? '', /πάνω στοιχείο.*9/);
  assert.match(stack.say('βγάλε τον πρώτο')?.reply ?? '', /πάνω στοιχείο/);
  assert.deepEqual(rows(stack.say('βγάλε το 9')), [['κορυφή →', '7'], ['βάση', '3']]);
  const queue = lesson();
  queue.say('σχεδίασε μια ουρά με 3, 7, 9');
  assert.match(queue.say('βγάλε το 9')?.reply ?? '', /πρώτο στοιχείο.*3/);
  assert.deepEqual(rows(queue.say('βγάλε το 3 από την ουρά')), [['7', '9']]);
});

test('what the app carries out when she did nothing: commands with her name, never questions or talk', () => {
  const room = stressRoom();
  room.subject = 'Πληροφορική';
  room.language = 'el';
  assert.equal(leftForTheApp('Λούμινα, γράψε ένα πρόγραμμα που βρίσκει αν ένας αριθμός είναι άρτιος.', room), 'γράψε ένα πρόγραμμα που βρίσκει αν ένας αριθμός είναι άρτιος');
  assert.equal(leftForTheApp('Λουμίνα, σχεδίασε μια στοίβα με 3, 7, 9.', room), 'σχεδίασε μια στοίβα με 3, 7, 9');
  for (const talk of ['Λουμίνα, τι είναι η στοίβα;', 'σχεδίασε μια στοίβα με 3, 7, 9', 'Λουμίνα, σχεδίασε μια στοίβα με 3 θα εννέα', 'Λουμίνα.', 'Η Μαρία σχεδίασε μια στοίβα.']) assert.equal(leftForTheApp(talk, room), null, talk);
});

test('values that could not be made out are asked for again, not made up', () => {
  for (const [words, heard] of [['σχεδίασε μια στοίβα με 3 στοιχεία', 'Λουμίνα σχεδίασε μια στοίβα με 3 θα εννέα'], ['σχεδίασε μια ουρά', 'Λουμίνα, σχεδίασε μια ουρά με άδτα δέλτα.']]) assert.match(valuesLost(words, heard) ?? '', /Πείτε τις ξανά/, heard);
  for (const [words, heard] of [
    ['σχεδίασε μια στοίβα', 'Λουμίνα, σχεδίασε μια στοίβα.'],
    ['σχεδίασε μια στοίβα με 3 στοιχεία', 'Λουμίνα, σχεδίασε μια στοίβα με τρία στοιχεία.'],
    ['σχεδίασε μια στοίβα με 4 θέσεις', 'Λουμίνα, σχεδίασε μια στοίβα με 4 θέσεις.'],
    ['σχεδίασε μια στοίβα με 3, 7, 9', 'Λουμίνα, σχεδίασε μια στοίβα με 3 7 και 9'],
    ['σχεδίασε μια ουρά', 'Λουμίνα, σχεδίασε μια ουρά με τυχαίους αριθμούς'],
  ]) assert.equal(valuesLost(words, heard), null, heard);
});

test('the passes of a sort carry the letter of the array on the slide', () => {
  const { say } = lesson();
  say('φτιάξε έναν πίνακα Β με τους αριθμούς 14, 6, 9, 21, 3');
  const sorted = say('ταξινόμησέ τον με φυσαλίδα')?.diagram?.spec as { head?: string[] } | undefined;
  assert.deepEqual(sorted?.head, ['i', 'Β[1]', 'Β[2]', 'Β[3]', 'Β[4]', 'Β[5]']);
});

test('a stack and a queue from words that came out wrong', () => {
  const stack = lesson(), held = (a: VoiceAction | null) => rows(a)?.map((r) => r[1]);
  assert.deepEqual(held(stack.say('δύο μήνες σχεδίασε νέα στοίβα με τρία τα εννέα')), ['9', '7', '3']);
  assert.deepEqual(held(lesson().say('Λούμινα, σχεδίασε στοίβα με 3 τα νέα')), ['9', '7', '3']);
  const empty = lesson();
  assert.deepEqual(held(empty.say('Λούμινα, βάλε μια άρια στήτα.')), ['(άδεια)']);
  assert.deepEqual(held(empty.say('Λούμινα, βάλε μες το τόκτο.')), ['8']);
  assert.deepEqual(held(empty.say('Λούμινα, βάλε και το 4.')), ['4', '8']);
  assert.deepEqual(held(empty.say('Λούμινα, βγάλε ένα αυτοκόλλητο.')), ['8']);
  assert.deepEqual(held(lesson().say('Λούμινα, βάλε μια άλλη στήλη.')), ['(άδεια)']);
});

test('the same words stay as they are where they can mean what they say', () => {
  const { room, say } = lesson();
  say('σχεδίασε έναν πίνακα Α με τις τιμές 5, 8, 3');
  for (const said of ['βάλε μια άλλη στήλη', 'βγάλε ένα αυτοκόλλητο', 'γράψε τα νέα της τάξης', 'βάλε ένα αυτοκόλλητο', 'γράψε 3 τα εννέα']) assert.equal(askedIn(`Λούμινα, ${said}.`, room), said);
  for (const said of ['Μην ξεχάσεις, σχεδίασε στοίβα με 3, 7, 9', 'όταν σχεδίασε μια στοίβα με 3, 7, 9']) assert.equal(exactlySaid(said, room), null, said);
});

test('the values written down win over others she passed on, when they are as many', () => {
  const { room } = lesson();
  assert.match(asWrittenDown('σχεδίασε μια στοίβα με 3, 8, 9', 'δύο μήνες σχεδίασε νέα στοίβα με τρία τα εννέα', room), /τρία επτά εννέα/);
  // Only the first value has been written down so far; or the same values.
  for (const heard of ['Λούμινα, σχεδίασε μια στοίβα με τρία', 'Λούμινα, σχεδίασε μια στοίβα με τρία, οκτώ, εννέα', '']) assert.equal(asWrittenDown('σχεδίασε μια στοίβα με 3, 8, 9', heard, room), 'σχεδίασε μια στοίβα με 3, 8, 9');
});

test('half the values of a stack or a queue are not enough to draw it', () => {
  for (const heard of ['Λούμινα, σχεδίασε μια ουρά με άδεια δέλτα.', 'Λούμινα, σχεδίασε μια στοίβα με τρία θα εννέα']) assert.match(valuesLost('σχεδίασε μια ουρά με Δ', heard) ?? '', /Πείτε τις ξανά/, heard);
  for (const heard of ['Λούμινα, σχεδίασε μια ουρά με 5 πελάτες', 'Λούμινα, σχεδίασε μια στοίβα με 5, 8, 3 και κύκλωσε το 8', 'Λούμινα, σχεδίασε μια στοίβα με 5, 8, 3 στη διαφάνεια 2', 'Λούμινα, σχεδίασε μια στοίβα με τρία θα']) assert.equal(valuesLost('σχεδίασε μια στοίβα με 5, 8, 3', heard), null, heard);
});

test('a tool nothing in the sentence speaks of is not used', () => {
  const { room } = lesson();
  for (const [kind, heard] of [['set_background', 'Λούμινα, βάλε μια άρια στήτα.'], ['split_board', 'Λούμινα, βάλε μες το τόκτο.'], ['add_sticky', 'Λούμινα, βγάλε ένα στιχάκι.']]) assert.match(notAskedFor(kind, heard, room) ?? '', /Πείτε το ξανά/, heard);
  for (const [kind, heard] of [
    ['set_background', 'Λούμινα, κάνε μαύρο τον πίνακα'], ['set_background', 'Λούμινα, βάλε τετραγωνάκια'], ['set_background', 'Λούμινα, άλλαξε φόντο'], ['set_background', ''],
    ['split_board', 'Λούμινα, χώρισε τον πίνακα στα δύο'], ['split_board', 'Λούμινα, θέλω τρεις στήλες'], ['add_sticky', 'Λούμινα, βάλε ένα αυτοκόλλητο'], ['add_sticky', 'Λούμινα, βάλε ένα σημείωμα'], ['write_on_board', 'Λούμινα, βάλε μες το τόκτο.'],
  ]) assert.equal(notAskedFor(kind, heard, room), null, `${kind}: ${heard}`);
  assert.equal(notAskedFor('split_board', 'Λούμινα, βάλε μες το τόκτο.', { ...room, subject: 'Φυσική' }), null);
});

test('«με φυσαλίδα» written down as another word sorts the array, upwards', () => {
  for (const heard of ['Λούμινα, ταξινόμησε το Μεφιστοφελίδα.', 'Λούμινα, αχινόμησε τον Μεφισοφελίδα.']) {
    const { room, say } = lesson();
    say('φτιάξε έναν πίνακα Β με τους αριθμούς 14, 6, 9, 21, 3');
    // She took it for «φθίνουσα»: what was written down says otherwise.
    assert.match(asWrittenDown('ταξινόμησέ τον με φθίνουσα σειρά', heard, room), /φυσαλίδα/, heard);
    assert.deepEqual(rows(say(heard))?.at(-1)?.slice(1), ['3', '6', '9', '14', '21'], heard);
  }
  const { room } = lesson();
  assert.match(asWrittenDown('ταξινόμησέ τον με φθίνουσα σειρά', 'ταξινόμησέ τον με φθίνουσα σειρά', room), /φθίνουσα/);
});

test('a value she passed on twice gives way to what was written down', () => {
  const { room } = lesson();
  assert.match(asWrittenDown('σχεδίασε μια στοίβα με 3, 9, 8, 9', 'Δουμίνα σχεδίασε μια στοίβα με τρία τα νέα.', room), /επτά, εννέα|επτά εννέα/);
  assert.equal(asWrittenDown('σχεδίασε μια στοίβα με 3, 7, 9, 4', 'Λούμινα, σχεδίασε μια στοίβα με 3, 7, 9', room), 'σχεδίασε μια στοίβα με 3, 7, 9, 4');
});

test('one number and one letter are not the values of a queue', () => {
  const heard = 'Λουμίνα, σχεδίασε μια ουρά με 4 δέλτα.';
  assert.match(valuesLost('σχεδίασε μια ουρά με 4 δέλτα', heard) ?? '', /Πείτε τις ξανά/);
  assert.equal(valuesLost('σχεδίασε μια ουρά με άλφα, βήτα, γάμα', heard), null);
  assert.equal(valuesLost('σχεδίασε μια ουρά με 4, 5', 'Λουμίνα, σχεδίασε μια ουρά με 4, 5'), null);
});

test('no timer without a word about time', () => {
  const { room } = lesson();
  assert.match(notAskedFor('start_timer', 'Λούμινα, βάλε μεσοτόκτο.', room) ?? '', /Πείτε το ξανά/);
  for (const heard of ['Λούμινα, βάλε χρονόμετρο', 'Λούμινα, βάλε δέκα λεπτά', 'Λούμινα, δώσε τους μισή ώρα', 'δέκα', 'πέντε', 'Λούμινα, αντίστροφη μέτρηση από το 10', '']) assert.equal(notAskedFor('start_timer', heard, room), null, heard);
});

test('a program of her own in place of the words is written below, over nothing', () => {
  const { room } = lesson(), code = 'Για i από 1 μέχρι Ν\n   Γράψε Α[i]\nΤέλος_επανάληψης';
  assert.equal(ownProgram(code, '', room)?.near, undefined);
  const page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements = [{ id: 'p1', kind: 'text', x: 60, y: 84, text: 'Για i από 1 μέχρι Ν\n   Διάβασε Α[i]\nΤέλος_επανάληψης', fontSize: 30, color: '#000', code: 'glossa' } as never];
  assert.deepEqual(ownProgram(code, 'Λούμινα, γράψε από κάτω πώς τον εμφανίζουμε.', room), { kind: 'write_on_board', text: code, code: 'glossa', near: 'p1', side: 'under' });
  assert.equal(ownProgram(code, 'Λούμινα, άλλαξε το πρόγραμμα να εμφανίζει τον πίνακα', room), null);
  assert.equal(ownProgram('γράψε από κάτω πώς τον εμφανίζουμε', '', room), null);
});

test('a value she left out is put back, and letters nobody could make out are asked for', () => {
  const { room } = lesson();
  assert.equal(asWrittenDown('σχεδίασε μια στοίβα με 3, 9', 'Λούμινα σχεδίασε μια στοίβα με τρία τα εννέα', room), 'σχεδίασε μια στοίβα με τρία επτά εννέα');
  assert.equal(asWrittenDown('σχεδίασε μια στοίβα με 3, 8', 'Λούμινα σχεδίασε μια στοίβα με 3, 7, 9', room), 'σχεδίασε μια στοίβα με 3, 8');
  assert.match(valuesLost('σχεδίασε μια ουρά με 2, Α', 'Λούμινα, σχεδίασε μια ουρά με άδεια δίτα.') ?? '', /Πείτε τις ξανά/);
  assert.equal(valuesLost('σχεδίασε μια ουρά με Α, Β, Γ', 'Λούμινα, σχεδίασε μια ουρά με άδεια δίτα.'), null);
});

test('«στήσε έναν πίνακα 3 επί 4» draws the array', () => {
  assert.equal((lesson().say('Λούμινα, στήσε έναν δισδιάστατο πίνακα 3 επί 4.')?.diagram?.spec as { title?: string } | undefined)?.title, 'Πίνακας Α[3, 4]');
  assert.equal(repairInformatics('διάβασε δίπλα από ό,τι τη χρησιμοποιούμε'), 'γράψε δίπλα πότε τη χρησιμοποιούμε');
  assert.equal(repairInformatics('πάψε δίπλα από ότε τη χρησιμοποιούμε'), 'γράψε δίπλα πότε τη χρησιμοποιούμε');
  for (const same of ['πάψε', 'γράψε δίπλα πού τη χρησιμοποιούμε', 'διάβασε το πρόγραμμα', 'στήσε το πείραμα', 'πάρε από ό,τι χρησιμοποιούμε']) assert.equal(repairInformatics(same), same);
});

test('values that could not be made out are asked for again, whatever stands between them', () => {
  for (const heard of ['Λούμινα, σχεδίασε μια ουρά με άουτα δέλτα θάμα.', 'Λούμινα, φτιάξε μια στοίβα με τρίτα εφτά νέα.']) assert.ok(valuesLost(heard.slice(9, -1), heard), heard);
  for (const heard of ['Λούμινα, σχεδίασε μια ουρά με 5 άντρες και 3 γυναίκες.', 'Λούμινα, σχεδίασε μια ουρά με 3 κόκκινα κουτιά.', 'Λούμινα, σχεδίασε μια ουρά με πελάτες και ταμία.', 'Λούμινα, σχεδίασε μια στοίβα με τρία, επτά, εννέα.']) assert.equal(valuesLost(heard.slice(9, -1), heard), null, heard);
});

test('«βάλε το 20 στην ουρά» on a slide without one says so, and changes nothing', () => {
  const { room, say } = lesson(), page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements = [];
  assert.match(say('Λούμινα, βάλε το 20 στην ουρά.')?.reply ?? '', /^Δεν υπάρχει ουρά σε αυτή τη διαφάνεια/);
  assert.match(say('Λούμινα, βγάλε το πρώτο από τη στοίβα.')?.reply ?? '', /^Δεν υπάρχει στοίβα/);
  for (const push of ['κάνε ώθηση το 5', 'κάνε αύξηση το 5', 'κάνε απώθηση']) assert.match(say(`Λούμινα, ${push}.`)?.reply ?? '', /^Δεν υπάρχει στοίβα/, push);
  assert.equal(repairInformatics('κάνε αύξηση κατά 5'), 'κάνε αύξηση κατά 5');
  // Drawn by hand, or spoken of by something on the slide: that may be what is meant.
  page.elements = [{ id: 's1', kind: 'stroke', points: [], color: '#000', width: 3 } as never];
  assert.doesNotMatch(say('Λούμινα, βάλε το 20 στην ουρά.')?.reply ?? '', /Δεν υπάρχει/);
});

test('«γράψε δίπλα πότε …» is a text beside the program, never written into it', () => {
  const { room } = lesson(), heard = 'Λούμινα, διάβασε δίπλα από ό,τι τη χρησιμοποιούμε.', edit: VoiceAction = { kind: 'edit_element', target: '#1', text: 'Αλγόριθμος Α // για ταξινομημένο πίνακα //' };
  const text: VoiceAction = { kind: 'write_on_board', text: 'Όταν ο πίνακας είναι ταξινομημένος.' };
  assert.equal(notIntoTheProgram(edit, heard, room), null);
  assert.deepEqual(nextToProgram([text], 'γράψε δίπλα πότε τη χρησιμοποιούμε', room), [text]);
  const page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements = [{ id: 'p1', kind: 'text', x: 60, y: 84, text: 'Αλγόριθμος Α\nΤέλος Α', fontSize: 30, color: '#000', code: 'glossa' } as never];
  assert.equal(notIntoTheProgram(edit, heard, room), 'γράψε δίπλα πότε τη χρησιμοποιούμε');
  for (const other of ['Λούμινα, άλλαξε το πρώτο σε αρχή', 'Λούμινα, γράψε δίπλα στη γραμμή ένα σχόλιο', 'Λούμινα, πρόσθεσε μια μεταβλητή']) assert.equal(notIntoTheProgram(edit, other, room), null, other);
  assert.deepEqual(nextToProgram([text], 'γράψε δίπλα πότε τη χρησιμοποιούμε', room), [{ ...text, near: 'p1', side: 'beside' }]);
  assert.deepEqual(nextToProgram([text], 'γράψε από κάτω πότε τη χρησιμοποιούμε', room), [{ ...text, near: 'p1', side: 'under' }]);
  // The plan's own «right side of the slide» is the same place, less exactly.
  assert.deepEqual(nextToProgram([{ ...text, position: 'right' } as VoiceAction], 'γράψε δίπλα πότε τη χρησιμοποιούμε', room), [{ ...text, near: 'p1', side: 'beside' }]);
  for (const own of [{ ...text, near: 'x' }, { ...text, position: 'top' } as VoiceAction]) assert.deepEqual(nextToProgram([own], 'γράψε δίπλα πότε τη χρησιμοποιούμε', room), [own]);
  assert.deepEqual(nextToProgram([text], 'γράψε δίπλα στη στοίβα τι είναι', room), [text]);
});
