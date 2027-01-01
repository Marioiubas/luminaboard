import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInformatics, repairInformatics } from '../shared/informatics';
import { speechVocabulary } from '../shared/speechHints';
import type { DiagramElement, RoomState, VoiceAction } from '../shared/types';
import { askedIn, exactlySaid, inTheLanguageTaught } from '../server/ai/spokenWords';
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
  for (const said of ['γράψε όταν βρέχει', 'η αύξηση του πληθυσμού', 'γράψε πρόγραμμα σε C++', 'καθάρισε τον πίνακα', 'λύσε την εξίσωση', 'δείξε το διάγραμμα']) assert.equal(repairInformatics(said, true), said);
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
