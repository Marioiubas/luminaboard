import assert from 'node:assert/strict';
import test from 'node:test';
import { writtenBesideItem } from '../server/ai/besideItem';
import { twoLists } from '../server/ai/notWords';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { stressRoom } from './benchmarks/stressIntents';

function said(text: string): string {
  const r = stressRoom(), p = r.pages.find((x) => x.id === r.currentPageId)!;
  p.elements = []; r.pinnedWidgets = []; r.language = /[α-ω]/i.test(text) ? 'el' : 'en';
  const a = instantAction(text, r, {}).action;
  return a ? `${a.kind} ${a.latex ?? a.text}` : 'AI';
}
const all = (pairs: string[][]) => pairs.forEach(([text, want]) => assert.equal(said(text), want, text));

test('words that say how are not copied onto the board', () => all([
  ['γράψε Προσοχή μέσα σε πλαίσιο', 'AI'], ['write Warning in a red box', 'AI'], ['γράψε α) β) γ) το ένα κάτω από το άλλο', 'AI'], ['γράψε δύναμη και ταχύτητα το ένα δίπλα στο άλλο', 'AI'],
  ['write a, b and c one under the other', 'write_on_board a\nb\nc'], ['γράψε τη λέξη θερμοδυναμική συλλαβιστά', 'AI'],
  ['γράψε το σώμα κινείται σε κύκλο', 'write_on_board Το σώμα κινείται σε κύκλο'], ['write the ball moves in a circle', 'write_on_board The ball moves in a circle'],
  ['add the word heat at the end', 'AI'], ['πρόσθεσε στο τέλος και θερμότητα', 'AI'],
]));

test('words that stand for something else are not written themselves', () => all([
  ['write the result', 'AI'], ['write solution below', 'AI'], ['γράψε αυτό που είπα πριν', 'AI'], ['γράψε ό,τι λέω', 'AI'], ['write my name', 'AI'], ['γράψε άσκηση 1 και άφησε χώρο για τη λύση', 'write_on_board Άσκηση 1'], ['γράψε μια άσκηση και άφησε χώρο για τη λύση', 'AI'],
  ['write results', 'write_on_board Results'], ['γράψε χώρος και χρόνος', 'write_on_board Χώρος και χρόνος'],
]));

test('sets and roots said in words are formulas', () => all([
  ['write x is an element of the real numbers', 'AI'], ['γράψε το σύνολο Α με στοιχεία 1, 2 και 3', 'AI'], ['write the set A equals 1 2 3', 'AI'], ['γράψε ρίζα δύο δια δύο', 'AI'],
  ['γράψε το σύνολο λύσεων', 'write_on_board Το σύνολο λύσεων'],
]));

test('π with as many decimals as asked, rounded', () => all([
  ['write pi to ten decimals', 'write_formula \\pi \\approx 3.1415926536'], ['write pi to four decimal places', 'write_formula \\pi \\approx 3.1416'], ['γράψε το π με πέντε δεκαδικά', 'write_formula \\pi \\approx 3{,}14159'], ['write pi to 90 decimals', 'AI'],
]));

test('a new slide is a new slide, however it is said', () => all([['πήγαινε σε νέα διαφάνεια', 'new_slide undefined'], ['πάμε σε μια καθαρή διαφάνεια', 'new_slide undefined'], ['go to a new slide', 'new_slide undefined'], ['πήγαινε στην επόμενη διαφάνεια', 'next_slide undefined']]));

test('a list said in one breath is written as a list', () => all([
  ['γράψε μήλο, αχλάδι και μπανάνα σε λίστα', 'write_on_board • Μήλο\n• Αχλάδι\n• Μπανάνα'], ['write apple, pear and banana as a numbered list', 'write_on_board 1. Apple\n2. Pear\n3. Banana'],
  ['write a, b and c one under the other', 'write_on_board a\nb\nc'], ['γράψε άζωτο και οξυγόνο το ένα κάτω από το άλλο', 'write_on_board Άζωτο\nΟξυγόνο'],
  ['γράψε τα υπέρ και τα κατά σε λίστα', 'AI'], ['write three examples and two exercises as a list', 'AI'], ['γράψε τα στάδια της μίτωσης το ένα κάτω από το άλλο', 'AI'],
]));

test('Roman numerals, other languages, signs said in words', () => all([
  ['γράψε το 15 σε λατινικούς αριθμούς', 'write_on_board 15 = XV'], ['write 1944 in roman numerals', 'write_on_board 1944 = MCMXLIV'], ['γράψε τη λέξη ενέργεια στα αγγλικά', 'AI'],
  ['write AB is parallel to CD', 'write_formula AB \\parallel CD'], ['γράψε x μεγαλύτερο ή ίσο του 3', 'write_formula x \\ge 3'], ['γράψε το διάνυσμα α', 'write_formula \\vec{α}'], ['write x tends to infinity', 'AI'], ['γράψε το Α είναι υποσύνολο του Β', 'write_formula Α \\subseteq Β'],
  ['γράψε διάνυσμα θέσης', 'write_on_board Διάνυσμα θέσης'],
]));

test('a gap to fill in, and a question', () => all([
  ['write the sentence water boils at blank degrees', 'write_on_board Water boils at _____ degrees'], ['γράψε Η πρωτεύουσα της Γαλλίας είναι κενό', 'write_on_board Η πρωτεύουσα της Γαλλίας είναι _____'],
  ['γράψε ταχύτητα του φωτός στο κενό', 'write_on_board Ταχύτητα του φωτός στο κενό'], ['γράψε κενό', 'write_on_board Κενό'],
  ['γράψε ως ερώτηση τι είναι η εντροπία', 'write_on_board Τι είναι η εντροπία;'],
]));

test('two lists with their own headings go side by side', () => {
  const text = 'Pros of solar panels:\n1. Free sunlight\n2. Low costs\nCons of solar panels:\n1. High price\n2. Night', step = { kind: 'write_on_board', text } as const;
  assert.deepEqual(twoLists([step], true).map((s) => [s.position, s.text]), [['left', 'Pros of solar panels:\n1. Free sunlight\n2. Low costs'], ['right', 'Cons of solar panels:\n1. High price\n2. Night']]);
  assert.equal(twoLists([{ kind: 'new_slide' }, step], false).length, 3);
  for (const same of [[step], [{ ...step, position: 'top' as const }], [step, { kind: 'undo' as const }]]) assert.equal(twoLists(same, same.length === 1 && 'position' in same[0]), same);
  const one = [{ kind: 'write_on_board' as const, text: 'Steps:\n1. Read\n2. Think\n3. Write' }];
  assert.equal(twoLists(one, true), one);
});

test('two examples under a heading are both under it', () => {
  const r = stressRoom(), p = r.pages.find((x) => x.id === r.currentPageId)!;
  p.elements = [{ id: 'CON', kind: 'text', text: 'Disadvantages', x: 880, y: 120, fontSize: 28, color: '#000', createdAt: 1 }];
  const made = writtenBesideItem([{ kind: 'write_on_board', text: 'Waste' }, { kind: 'write_on_board', text: 'Accidents', position: 'center' }], 'write two examples under Disadvantages', r);
  assert.deepEqual(made.map((s) => [s.near, s.side, s.position]), [['CON', 'under', undefined], ['CON', 'under', undefined]]);
});
