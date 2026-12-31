import test from 'node:test';
import assert from 'node:assert/strict';
import { heardAction, instantAction, oneByOne } from '../server/ai/voiceCommandEngine';
import { bareCommand } from '../server/ai/politeRequest';
import { stressRoom } from './benchmarks/stressIntents';
import { formulaFor } from '../shared/lab/formulas';
import { inARow } from '../client/src/utils/voiceBoardOps';
import type { RoomState, VoiceAction } from '../shared/types';

const room = (el = true): RoomState => { const r = stressRoom(); r.language = el ? 'el' : 'en'; r.pages.find((p) => p.id === r.currentPageId)!.elements = []; return r; };
const steps = (said: string): VoiceAction[] | null => { const r = room(/[α-ω]/i.test(said)), a = heardAction(said, [], r).action; return a ? [a] : oneByOne(said, r); };
/** «write_on_board Κύματα red top»: the kind without its first word, then what matters of it. */
const told = (said: string): string => steps(said)?.map((a) => [a.kind.replace(/^(?:write_on_|write_|add_)/, ''), a.shape, a.text ?? a.label ?? a.title, a.color ?? a.stickyColor, a.size, a.towards, a.position].filter(Boolean).join(' ')).join(' | ') ?? 'AI';

test('how and where it is written never ends up on the slide', () => {
  for (const [said, want] of [
    ['γράψε κύματα στον πίνακα', 'board Κύματα'], ['write waves on the board please', 'board Waves'], ['γράψε τη λέξη όριο', 'board Όριο'], ['write the word Waves', 'board Waves'],
    ['γράψε Κύματα με μπλε γράμματα πάνω δεξιά', 'board Κύματα blue top-right'], ['γράψε Κύματα πάνω δεξιά με μπλε γράμματα', 'board Κύματα blue top-right'],
    ['write Waves in the middle in big red letters', 'board Waves red large center'], ['γράψε με μεγάλα κόκκινα γράμματα Διαγώνισμα αύριο', 'board Διαγώνισμα αύριο red large'],
    ['write in red Attention', 'board Attention red'], ['γράψε κύματα με κεφαλαία', 'board ΚΥΜΑΤΑ'], ['write exercise 3 bottom left', 'board Exercise 3 bottom-left'],
    ['γράψε τον τίτλο Κύματα πάνω στο κέντρο', 'board Κύματα top'], ['γράψε στην πάνω δεξιά γωνία Κύματα', 'board Κύματα top-right'], ['γράψε τώρα τον τίτλο Κύματα', 'board Κύματα'], ['γράψε ξανά Κύματα', 'board Κύματα'],
    ['βάλε τη λέξη Κύματα στη μέση', 'board Κύματα center'], ['put a title that says Waves', 'board Waves large top'], ['γράψε κύματα για να το δουν όλοι', 'board Κύματα'],
  ]) assert.equal(told(said), want, said);
});

test('what only the AI can do, or tell apart, goes to it', () => {
  for (const said of ['γράψε Κύματα υπογραμμισμένο', 'write the word Waves twice', 'γράψε με πλάγια Κύματα', 'write it in red', 'γράψε αυτό στον πίνακα', 'βάλε το κείμενο δεξιά', 'βάλε ένα αυτοκόλλητο που λέει Εργασία με κόκκινα γράμματα',
    'νέα διαφάνεια με τίτλο Επανάληψη στην αρχή', 'new slide called Revision at the end', 'draw a circle and an arrow pointing at it']) assert.equal(told(said), 'AI', said);
  // Dictated: the colour, the side and the time belong to the sentence.
  for (const [said, want] of [['write the traffic light is red', 'AI'], ['γράψε το τρένο φεύγει τώρα', 'board Το τρένο φεύγει τώρα'], ['write there is no homework', 'board There is no homework']]) assert.equal(told(said), want, said);
});

test('a sticky note goes where it was said, with its own words only', () => {
  for (const [said, want] of [
    // Live: the note said "Homework bottom left".
    ['put a yellow sticky note that says homework bottom left', 'sticky Homework amber bottom-left'], ['put a sticky note that says homework at the bottom left', 'sticky Homework bottom-left'],
    ['add a pink sticky note at the top right that says revision', 'sticky Revision rose top-right'], ['βάλε ένα κίτρινο αυτοκόλλητο που λέει Εργασία κάτω αριστερά', 'sticky Εργασία amber bottom-left'],
    ['βάλε κάτω δεξιά ένα αυτοκόλλητο που λέει Εργασία', 'sticky Εργασία bottom-right'], ['γράψε Επανάληψη σε ένα πράσινο αυτοκόλλητο πάνω αριστερά', 'sticky Επανάληψη emerald top-left'],
    ['βάλε ένα αυτοκόλλητο που λέει στρίψτε δεξιά', 'sticky Στρίψτε δεξιά'], ['put a sticky note that says turn left', 'sticky Turn left'], ['put a sticky note that says 5 minutes left', 'sticky 5 minutes left'],
    ['βάλε ένα αυτοκόλλητο που λέει Εργασία και κάνε το πράσινο', 'sticky Εργασία emerald'], ['βάλε ένα αυτοκόλλητο που λέει Εργασία σε νέα διαφάνεια', 'new_slide | sticky Εργασία'],
  ]) assert.equal(told(said), want, said);
});

test('several of a kind, or two things with one verb: a step for each', () => {
  for (const [said, want] of [
    ['βάλε τρία αυτοκόλλητα με τις λέξεις Στερεό, Υγρό, Αέριο', 'sticky Στερεό | sticky Υγρό | sticky Αέριο'], ['add two blue sticky notes that say yes and no', 'sticky Yes sky | sticky No sky'],
    ['draw two circles', 'shape ellipse | shape ellipse'], ['draw three red arrows', 'shape arrow red | shape arrow red | shape arrow red'], ['σχεδίασε δύο κύκλους που λένε Α και Β', 'shape ellipse Α | shape ellipse Β'],
    // Live: the circle came out blue, a colour nobody asked for.
    ['draw a circle and an arrow pointing down', 'shape ellipse | shape arrow down'], ['βάλε έναν κόκκινο κύκλο και ένα μπλε τετράγωνο', 'shape ellipse red | shape rect blue'],
    ['βάλε ένα τετράγωνο που λέει Μάζα και ένα βέλος προς τα κάτω που λέει Βάρος', 'shape rect Μάζα | shape arrow Βάρος down'],
    ['σχεδίασε έναν κύκλο και γράψε μέσα Πυρήνας', 'shape ellipse Πυρήνας'], ['draw a box with energy inside', 'shape rect energy'],
    ['γράψε αριστερά Υπέρ και δεξιά Κατά', 'board Υπέρ left | board Κατά right'], ['write momentum in red and energy in blue', 'board Momentum red | board Energy blue'], ['γράψε Κύματα και κάνε το κόκκινο', 'board Κύματα red'],
  ]) assert.equal(told(said), want, said);
  for (const said of ['βάλε τρία αυτοκόλλητα που λένε Ναι και Όχι', 'σχεδίασε δύο τεμνόμενους κύκλους', 'γράψε αλάτι και πιπέρι δεξιά']) assert.ok(!/ \| /.test(told(said)), said);
});

test('what was asked for together stands side by side, in the order said', () => {
  const at = (most: number) => (w: number, h: number) => (w <= most ? { x: 100, y: 200 } : null), three = [{ w: 100, h: 50 }, { w: 200, h: 90 }, { w: 60, h: 50 }];
  assert.deepEqual(inARow(three, at(1500)), [{ x: 100, y: 220 }, { x: 224, y: 200 }, { x: 448, y: 220 }]);
  assert.deepEqual(inARow(three, at(330)), [{ x: 100, y: 220 }, { x: 224, y: 200 }, { x: 232, y: 314 }], 'two rows, the short one in the middle');
  assert.equal(inARow(three, () => null), null, 'no room for them together: each finds its own place');
});

test('«Ωραία, τώρα …», "OK, … please": the same command as without it', () => {
  for (const [bare, ...ways] of [
    ['άνοιξε το πείραμα με το εκκρεμές', 'ωραία τώρα άνοιξε το πείραμα με το εκκρεμές', 'Λοιπόν, άνοιξε το πείραμα με το εκκρεμές παρακαλώ', 'άνοιξε το πείραμα με το εκκρεμές τώρα'],
    ['clean the board', 'OK, clean the board', 'great now clean the board please', 'clean the board now'],
    ['σχεδίασε ένα τρίγωνο με πλευρές 3, 4, 5', 'Τέλεια. Σχεδίασε ένα τρίγωνο με πλευρές 3, 4, 5', 'και τώρα σχεδίασε ένα τρίγωνο με πλευρές 3, 4, 5'],
    ['what is 15 times 12', 'so what is 15 times 12', 'ok, what is 15 times 12'], ['next slide', 'perfect, next slide', 'next slide please'],
  ]) { const r = room(/[α-ω]/i.test(bare)), want = instantAction(bare, r).action; assert.ok(want, bare); for (const s of ways) assert.deepEqual({ ...instantAction(s, r).action, text: want!.text && 'x' }, { ...want, text: want!.text && 'x' }, s); }
  for (const s of ['right angle', 'right triangle', 'τώρα', 'ωραία', 'πάμε στην επόμενη διαφάνεια', 'γράψε παρακαλώ', 'well']) assert.equal(bareCommand(s), null, s);
});

/** The same with the pendulum open, or with a triangle, a title and a circle on the slide. */
const around = (said: string, what: 'lab' | 'items'): string => {
  const r = room(/[α-ω]/i.test(said)), p = r.pages.find((x) => x.id === r.currentPageId)!;
  if (what === 'lab') r.pinnedWidgets = [{ id: 'LAB', widgetKind: 'lab:pendulum', artifactId: 'lab:1', pageId: p.id, x: 280, y: 120, width: 1040, height: 660 }] as never;
  else { r.pinnedWidgets = []; const s = { kind: 'shape', color: '#000', width: 3, y1: 300, y2: 500 }; p.elements = [{ ...s, id: 'TRI', shapeType: 'triangle', x1: 300, x2: 500, createdAt: 1 }, { id: 'TIT', kind: 'text', x: 300, y: 60, text: 'Κύματα', fontSize: 40, color: '#000', createdAt: 0 }, { ...s, id: 'CIR', shapeType: 'ellipse', x1: 800, x2: 1000, createdAt: 2 }] as never; }
  const a = instantAction(said, r, what === 'lab' ? { touchedId: 'LAB' } : {}).action;
  return a ? [a.kind.replace(/^(?:write_on_|write_|add_)/, ''), a.shape, a.latex, a.text ?? a.label, a.color ?? a.stickyColor, a.near, a.side].filter(Boolean).join(' ') : 'AI';
};

test('with an experiment open: only the words, and its own formula', () => {
  for (const [said, want] of [
    // Live: "Period next to the experiment" was written, and the AI asked which period was meant.
    ['write the word Period next to the experiment', 'board Period'], ['γράψε τη λέξη Περίοδος κάτω από το πείραμα με κόκκινο', 'board Περίοδος red'], ['γράψε Κύματα υπογραμμισμένο', 'AI'],
    ['γράψε δίπλα στο πείραμα τον τύπο της περιόδου', 'formula T = 2\\pi \\sqrt{\\frac{L}{g}} Απλό εκκρεμές'], ['γράψε τον τύπο για την περίοδο', 'formula T = 2\\pi \\sqrt{\\frac{L}{g}} Απλό εκκρεμές'], ['write the equation of the frequency', 'formula f = \\frac{1}{T} Simple pendulum'],
    ['βάλε ένα αυτοκόλλητο που λέει Περίοδος δίπλα στο πείραμα', 'sticky Περίοδος'], ['add a blue sticky note that says period next to the experiment', 'sticky Period sky'], ['draw a red arrow next to the experiment', 'shape arrow red'],
  ]) assert.equal(around(said, 'lab'), want, said);
  // The same letter is another thing in another experiment.
  assert.equal(formulaFor('costs', true, 'περιοδου'), null); assert.equal(formulaFor('charges', true, 'ενεργειασ'), null); assert.equal(formulaFor('pendulum', true, 'μαζασ'), null);
  assert.match(formulaFor('charges', false, 'field strength')!, /^E = /);
});

test('a note, a shape or a word next to a named item', () => {
  for (const [said, want] of [
    ['σχεδίασε έναν κύκλο δίπλα στο τρίγωνο', 'shape ellipse TRI beside'], ['βάλε ένα κόκκινο βέλος κάτω από τον κύκλο', 'shape arrow red CIR under'], ['put a yellow sticky note that says homework next to the circle', 'sticky Homework amber CIR beside'],
    ['γράψε τη λέξη Ακτίνα δίπλα στον κύκλο', 'board Ακτίνα CIR beside'],
    ['βάλε ένα αυτοκόλλητο που λέει το σχολείο είναι δίπλα στο πάρκο', 'AI'], ['βάλε ένα αυτοκόλλητο που λέει συνάντηση δίπλα στο σχολείο', 'AI'], ['βάλε μια γραμμή κάτω από τον τίτλο', 'highlight_element'], ['draw an arrow from the triangle to the circle', 'connect_elements'],
  ]) assert.equal(around(said, 'items'), want, said);
});

test('two headings, one at each side', () => {
  assert.equal(told('write Pros on the left and Cons on the right'), 'board Pros left | board Cons right');
  assert.equal(told('write on the left Pros and on the right Cons'), 'board Pros left | board Cons right');
  assert.equal(told('write the definition on the left and an example on the right'), 'AI', 'to be worked out');
});
