import { withoutName } from '../shared/wakePhrase';
import assert from 'node:assert/strict';
import test from 'node:test';
import { heardAction } from '../server/ai/voiceCommandEngine';
import { repairEnglish } from '../shared/heardEnglish';
import { repairPhrases } from '../shared/heardGreek';
import { speechLanguages, speechVocabulary } from '../shared/speechHints';
import type { RoomState } from '../shared/types';
import { hasWakePhrase, splitWakePhrase } from '../shared/wakePhrase';
import { stressRoom } from './benchmarks/stressIntents';

/** What recognisers wrote for a command → what Lumina does at once ('-' = she asks the AI). */
const ENGLISH: Array<[string, string]> = [
  ['right newton\'s second law', 'write_formula'],
  ['right down the quadratic formula', 'write_formula'],
  ['rights the formula for kinetic energy', 'write_formula'],
  ['right f equals m a', 'write_on_board'],
  ['clear the bored', 'clear_board'],
  ['clean the bored', 'clear_board'],
  ['clear the white bored', 'clear_board'],
  ['next light', 'next_slide'],
  ['next slight', 'next_slide'],
  ['new slight', 'new_slide'],
  ['knew slide', 'new_slide'],
  ['new sly', 'new_slide'],
  ['previous light', 'previous_slide'],
  ['go to slight 3', 'go_to_slide'],
  ['undue', 'undo'],
  ['un do', 'undo'],
  ['on do', 'undo'],
  ['start a time or for five minutes', 'start_timer'],
  ['start a five minute time er', 'start_timer'],
  ['start a five minute dimer', 'start_timer'],
  ['stop the time or', 'stop_timer'],
  ['drawer a circle with radius 3', 'instrument'],
  ['drawer the function x squared', 'plot'],
  ['draw a triangle with sights 3 4 5', 'draw_diagram'],
  ['drew a triangle with sides 3 4 5', 'draw_diagram'],
  ['plod the function sine of x', 'plot'],
  ['clothes the experiment', 'delete_element'],
  ['closed the experiment', 'delete_element'],
  ['close the experience', 'delete_element'],
  ['remove the experimental', 'delete_element'],
  ['opened the pendulum experiment', 'open_lab'],
  ['open the pendulum experience', 'open_lab'],
  ['open the periodic tables', 'open_tool'],
  ['open the calculated her', 'open_tool'],
  ['eraser the first line', 'text_lines'],
  ['hide the experimental', 'delete_element'],
  ['make the experience bigger', 'edit_element'],
  ['zoom inn', 'zoom_view'],
  ['soon in', 'zoom_view'],
  ['delete this light', 'delete_slide'],
  ['move the experience to the left', 'move_element'],
  ['show me the periodic table', 'open_tool'],
  ['bring back the experience', 'run_experiment'],
  ['at a new slide', 'new_slide'],
  ['ad a new slide', 'new_slide'],
  ['add a new light', 'new_slide'],
  ['rename the slight to forces', 'rename_slide'],
  ['tidy the bored', 'tidy_board'],
  ['put both experiences side by side', 'arrange'],
  ['change the back ground to black', 'set_background'],
  ['solve x squared minus 4 equals zero', 'write_formula'],
  ['sold x squared minus 4 equals zero', 'write_formula'],
  ['draw a food chair', 'draw_diagram'],
  ['flip a coined', 'chance'],
  ['rite the formula for density', 'write_formula'],
  ['clear the bird', 'clear_board'],
  ['clear everything of the board', 'clear_board'],
  ['wipe the bored', 'clear_board'],
  ['nest slide', 'next_slide'],
  ['next slaid', 'next_slide'],
  ['next slides', 'next_slide'],
  ['go two slide 2', 'go_to_slide'],
  ['go to slide too', 'go_to_slide'],
  ['go back one slight', 'previous_slide'],
  ['new slides', 'new_slide'],
  ['undue that', 'undo'],
  ['undo the last won', 'undo'],
  ['re do', 'redo'],
  ['read you', 'redo'],
  ['start a two minute timor', 'start_timer'],
  ['start a time her for ten minutes', 'start_timer'],
  ['set a timer four five minutes', 'start_timer'],
  ['draw a square with sight 4', 'draw_diagram'],
  ['draw a circle with radios 3', 'instrument'],
  ['draw a circle with radius tree', 'instrument'],
  ['draw a write triangle with sides 3 4 5', 'draw_diagram'],
  ['plot the function x squad', 'plot'],
  ['plot y equals x cute', 'plot'],
  ['plot the function eggs squared', 'plot'],
  ['plot sign of x', 'plot'],
  ['plot the function cosign of x', 'plot'],
  ['clothes the periodic table', 'open_tool'],
  ['close the calculate her', 'open_tool'],
  ['delete the last lion', 'text_lines'],
  ['delete the second lime', 'text_lines'],
  ['underline the first lion', 'text_lines'],
  ['make the text begger', 'edit_element'],
  ['make the experiment smaller please', 'edit_element'],
  ['zoom out to the hole board', 'zoom_view'],
  ['draw the whether cycle', 'draw_diagram'],
  ['draw the water psycho', 'draw_diagram'],
  ['draw the solar sister', 'draw_diagram'],
  ['draw an atom of carbine', 'draw_diagram'],
  ['draw the periodic table', 'open_tool'],
  ['show the scoreboard', 'scoreboard'],
  ['changed the background to grid', 'set_background'],
  ['change the background to greed', 'set_background'],
  ['make the background blank', 'set_background'],
  ['make the back round black', 'set_background'],
];
const GREEK: Array<[string, string]> = [
  ['νέα διαφάνια', 'new_slide'],
  ['νέα διαφημία', 'new_slide'],
  ['νέα διαφήμιση', 'new_slide'],
  ['νέα διαφάνειας', 'new_slide'],
  ['επόμενη διαφορά νέα', 'next_slide'],
  ['επόμενη διαφορά', 'next_slide'],
  ['επόμενο διαφάνεια', 'next_slide'],
  ['επόμενη διαφανή', 'next_slide'],
  ['προηγούμενο διαφάνεια', 'previous_slide'],
  ['προηγούμενη διαφήμιση', 'previous_slide'],
  ['καθάρισε τον πίνακας', 'clear_board'],
  ['καθαρίσει τον πίνακα', 'clear_board'],
  ['καθάρισμα τον πίνακα', 'clear_board'],
  ['καθάρισε το πίνακα', 'clear_board'],
  ['καθάρισε το πιάτο', '-'],
  ['σβήσε τα όλα', 'clear_board'],
  ['σβήσε το πίνακα', 'clear_board'],
  ['σβήστα όλα', 'clear_board'],
  ['κλείσε το πείραμα', 'delete_element'],
  ['κλείσει το πείραμα', 'delete_element'],
  ['κλείσε το πέραμα', 'delete_element'],
  ['κλείσε το πείραγμα', 'delete_element'],
  ['βγάλε το πείρα μα', 'delete_element'],
  ['βγάλε το πειραματόζωο', '-'],
  ['βγάλει το πείραμα', 'delete_element'],
  ['κρύψε το πείραμά', 'delete_element'],
  ['αφαίρεση το πείραμα', 'delete_element'],
  ['μεγάλωσε το πέραμα', 'edit_element'],
  ['μεγαλώσει το πείραμα', 'edit_element'],
  ['μίκρυνε το πείραγμα', 'edit_element'],
  ['μετακίνησε το πείραγμα αριστερά', 'move_element'],
  ['άνοιξε το εκκρεμής', 'open_lab'],
  ['άνοιξε το πείραμα εκκρεμές', 'open_lab'],
  ['άνοιξε το εκκρεμές', 'open_lab'],
  ['άνοιξε την πλάγια βολή', 'open_lab'],
  ['άνοιξε την πλάγια φωλιά', 'open_lab'],
  ['άνοιξε την ελεύθερη τώση', 'open_lab'],
  ['άνοιξε τον περιοδικό πίνακας', 'open_tool'],
  ['άνοιξε το περιοδικό πίνακα', 'open_tool'],
  ['άνοιξε την αριθμό μηχανή', 'open_tool'],
  ['βάλε χρονόμετρο πέντε λεπτά', 'start_timer'],
  ['βάλε χρόνο μέτρο πέντε λεπτά', 'start_timer'],
  ['βάλε χρονόμετρα πέντε λεπτά', 'start_timer'],
  ['βάλε χωρό μετρό πέντε λεπτά', 'start_timer'],
  ['σταμάτα το χρόνο μέτρο', 'stop_timer'],
  ['σταμάτησε το χρονόμετρο', 'stop_timer'],
  ['σχεδίασε ένα κύκλο με ακτίνα 3', 'instrument'],
  ['σχεδίασε έναν κύκλο με ακτίνες 3', 'instrument'],
  ['σχεδιάσει τρίγωνο με πλευρές 3 4 5', 'draw_diagram'],
  ['σχεδίασε τρίγωνο με πλευρές 3 4 5', 'draw_diagram'],
  ['σχεδίασε τρίγωνο με πλευρά 3 4 5', 'draw_diagram'],
  ['σχεδίασε την τροφική αλυσίδα', 'draw_diagram'],
  ['σχεδίασε την τροφή και αλυσίδα', 'draw_diagram'],
  ['σχεδίασε τον κύκλο του νερό', 'draw_diagram'],
  ['γράψε τον τύπο της κινητικής ενέργειας', 'write_formula'],
  ['γράψτε τον τύπο της κινητικής ενέργειας', 'write_formula'],
  ['γράψε τον τύπος της κινητικής ενέργειας', 'write_formula'],
  ['γράψε το τύπο της κινητικής ενέργεια', 'write_formula'],
  ['γράψε το δεύτερο νόμο του Νεύτωνας', 'write_formula'],
  ['αναίρεσε', 'undo'],
  ['αναίρεση', 'undo'],
  ['αναιρέσεις', 'undo'],
  ['αναίρεσαι', 'undo'],
  ['πάρ\' το πίσω', 'undo'],
  ['υπογράμμισε την πρώτη γραμμή', 'text_lines'],
  ['υπογραμμίσει την πρώτη γραμμή', 'text_lines'],
  ['σβήσε την τελευταία γραμμή', 'text_lines'],
  ['σβήσε την τελευταία γραμμής', 'text_lines'],
  ['κύκλωσε τη δεύτερη γραμμή', 'text_lines'],
  ['κύκλος τη δεύτερη γραμμή', 'text_lines'],
  ['βάλε τα πειράματα δίπλα δίπλα', 'arrange'],
  ['βάλε τα πειράματα δίπλα διπλά', 'arrange'],
  ['τακτοποίησε τον πίνακας', 'tidy_board'],
  ['φέρε πίσω το πείραγμα', 'run_experiment'],
  ['πήγαινε στη διαφάνεια τρία', 'go_to_slide'],
  ['πήγαινε στη διαφάνεια 3', 'go_to_slide'],
  ['πήγαινε στην διαφορά 3', 'go_to_slide'],
  ['διπλασίασε τη διαφάνεια', 'duplicate_slide'],
  ['μετονόμασε τη διαφάνεια σε δυνάμεις', 'rename_slide'],
  ['κάνε ζουμ', 'zoom_view'],
  ['κάνε ζουν', 'zoom_view'],
  ['δείξε όλο τον πίνακα', 'zoom_view'],
];

function room(language: 'el' | 'en'): RoomState {
  const r = { ...stressRoom(), language } as RoomState;
  const page = r.pages.find((p) => p.id === r.currentPageId)!;
  page.elements = [{ id: 't0', kind: 'text', x: 40, y: 60, text: 'Forces\nWeight\nFriction', color: '#111', fontSize: 28, createdAt: 1 }] as never;
  const card = (id: string, kind: string, x: number) => ({ id, artifactId: kind, widgetKind: kind, pageId: page.id, x, y: 100, width: 500, height: 500 });
  r.pinnedWidgets = [card('LAB2', 'lab:pendulum', 600), card('LAB1', 'lab:projectile', 40)] as never;
  return r;
}

for (const [name, list, lang] of [['English', ENGLISH, 'en'], ['Greek', GREEK, 'el']] as const)
  test(`${name}: misheard commands are put right by sound`, () => {
    const r = room(lang);
    for (const [said, kind] of list) assert.equal(heardAction(said, [], r).action?.kind ?? '-', kind, said);
  });

test('formulas and numbers come out as they were meant', () => {
  const r = room('en');
  assert.match(String(heardAction('plot the function eggs squared', [], r).action?.functions), /x\^2/);
  assert.match(String(heardAction('plot the function cosign of x', [], r).action?.functions), /cos/);
  assert.equal(heardAction('go to slight 3', [], r).action?.slideNumber, 3);
  assert.equal(heardAction('start a time or for five minutes', [], r).action?.seconds, 300);
});

test('words that are right are left alone', () => {
  for (const said of ['write the right answer', 'draw a circle', 'the experience of the class', 'clear the board', 'write bored on the board', 'add a sticky note', 'turn off the light in the diagram of the circuit'])
    assert.equal(repairEnglish(said), null, said);
  for (const said of ['γράψε τη διαφορά των αριθμών', 'ποια είναι η διαφορά', 'το πέρασμα του χρόνου', 'μια διαφήμιση στην τηλεόραση', 'ο πίνακας είναι καθαρός']) assert.equal(repairPhrases(said), said);
  // What goes on the board is never changed.
  assert.equal(heardAction('right I am bored of the light in Athens!', [], room('en')).text, 'write I am bored of the light in Athens!');
});

test('her name, as English recognisers write it: only with an instruction after it', () => {
  for (const said of ['aluminum next slide','luminous clear the board','illuminate draw a circle','lamina start a timer','lemina undo','loom in a draw a triangle','looming a next slide','lou me na clear the board','numina open the periodic table','blue mina next slide','lumens undo that','luminate write the quadratic formula','laminate next slide','okay luminous next slide','hey illuminati draw a circle','ruminate close the experiment','lumen a next slide','aluminum write newton\'s second law','Luminous, right the formula','Alumna next slide','new mina next slide']) {
    assert.ok(hasWakePhrase(said), said);
    assert.ok(splitWakePhrase(said)!.command, said);
  }
  for (const said of ['aluminum is a light metal','luminous flux is measured in lumens','illuminate the prism with white light','the lamina has a uniform density','laminate the poster before you hang it','luminance is brightness per area','aluminum oxide forms on the surface','lumens per watt','luminous objects give out light','the aluminum plate and the copper plate','ruminate on this question at home','aluminum reacts with acid','draw a diagram in your books of the luminous object']) assert.ok(!hasWakePhrase(said), said);
});

test('hints for the recogniser: under a hundred, no doubles, the languages of the lesson', () => {
  for (const lang of ['el', 'en'] as const) {
    const words = speechVocabulary(lang);
    assert.ok(words.length <= 100 && new Set(words).size === words.length);
    assert.match(words[0], lang === 'el' ? /Λούμινα/ : /Lumina/);
  }
  assert.deepEqual(speechLanguages('el'), ['el-GR', 'en-US']);
});

test('the name is written once on the screen, however it was heard', () => {
  for (const [said, shown] of [['Lumina, set the angle to 45', 'set the angle to 45'], ['Λούμινα, νέα διαφάνεια.', 'νέα διαφάνεια'], ['νέα διαφάνεια', 'νέα διαφάνεια']]) assert.equal(withoutName(said), shown);
});
