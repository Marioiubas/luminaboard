import test from 'node:test';
import assert from 'node:assert/strict';
import { instantAction, oneByOne } from '../server/ai/voiceCommandEngine';
import { stressRoom } from './benchmarks/stressIntents';

const text = (id: string, y: number, words: string, fontSize = 30) => ({ id, kind: 'text', x: 100, y, text: words, fontSize, color: '#111', createdAt: 1 });
const math = (id: string, y: number, latex: string) => ({ id, kind: 'math', x: 100, y, latex, fontSize: 36, color: '#111', createdAt: 1 });
const SLIDE = {
  el: [text('title', 40, 'Ελεύθερη πτώση', 48), text('def', 140, 'Ελεύθερη πτώση είναι η κίνηση με μόνη δύναμη το βάρος.'), math('m1', 260, 'h = \\frac{1}{2} g t^2'), math('m2', 380, 'v = g t'), text('ex', 560, 'Παράδειγμα: πέτρα πέφτει από 20 m.')],
  en: [text('title', 40, 'Free fall', 48), text('def', 140, 'Free fall is motion under gravity alone.'), math('m1', 260, 'h = \\frac{1}{2} g t^2'), math('m2', 380, 'v = g t'), text('ex', 560, 'Example: a stone falls from 20 m.')],
};
function said(phrase: string, keep?: (id: string) => boolean): string {
  const room = stressRoom() as any, lang = /[α-ω]/i.test(phrase) ? 'el' : 'en', page = room.pages.find((p: any) => p.id === room.currentPageId);
  room.language = lang; room.pinnedWidgets = []; page.elements = SLIDE[lang].filter((e) => !keep || keep(e.id));
  const { action } = instantAction(phrase, room), all = action ? [action] : oneByOne(phrase, room);
  return all ? all.map((a) => [a.kind.replace('_element', ''), a.elementId, a.style ?? a.mark ?? a.size ?? a.position, a.color, a.near, a.swap && 'swap', a.toElementId].filter(Boolean).join(' ')).join(' | ') : 'AI';
}
const only = (id: string) => id === 'def' || id === 'm1';

test('the one formula or definition of the slide: a frame, a ring, a line under it, a cover', () => {
  for (const [phrase, want] of [
    ['βάλε τον τύπο σε πλαίσιο', 'highlight m1 box'], ['βάλε τον τύπο σε κόκκινο πλαίσιο', 'highlight m1 box red'], ['βάλε σε πλαίσιο τον τύπο', 'highlight m1 box'], ['βάλε ένα πλαίσιο γύρω από τον τύπο', 'highlight m1 box'],
    ['πλαισίωσε την εξίσωση', 'highlight m1 box'], ['κύκλωσε τον τύπο', 'highlight m1 circle'], ['υπογράμμισε τον ορισμό', 'highlight def underline'], ['κρύψε τον τύπο', 'cover m1'], ['κάνε τον ορισμό μπλε', 'edit def blue'], ['κεντράρισε τον τύπο', 'move m1 center'],
    ['put the formula in a box', 'highlight m1 box'], ['put a red box around the formula', 'highlight m1 box red'], ['frame the equation', 'highlight m1 box'], ['circle the formula in blue', 'highlight m1 circle blue'], ['underline the definition', 'highlight def underline'], ['hide the formula', 'cover m1'], ['cross out the formula', 'highlight m1 strike'],
  ]) assert.equal(said(phrase, only), want, phrase);
});

test('two formulas: the first, the second, the last, or both of them', () => {
  for (const [phrase, want] of [
    ['βάλε τον δεύτερο τύπο σε πλαίσιο', 'highlight m2 box'], ['κάνε τον πρώτο τύπο κόκκινο', 'edit m1 red'], ['σβήσε τον τελευταίο τύπο', 'delete m2'], ['βάλε ένα τικ δίπλα στον πρώτο τύπο', 'mark m1 tick'],
    ['βάλε και τους δύο τύπους σε πλαίσιο', 'highlight m1 box | highlight m2 box'], ['κάνε όλους τους τύπους μεγαλύτερους', 'edit m1 bigger | edit m2 bigger'], ['κρύψε τους τύπους', 'cover m1 | cover m2'], ['αντιμετάθεσε τους δύο τύπους', 'move m1 m2 swap'],
    ['box the first formula', 'highlight m1 box'], ['delete the second formula', 'delete m2'], ['make the formulas blue', 'edit m1 blue | edit m2 blue'], ['swap the two formulas', 'move m1 m2 swap'],
    ['κρύψε το παράδειγμα', 'cover ex'], ['make the example green', 'edit ex green'], ['κεντράρισε τον τίτλο', 'move title top'],
    // Which one, or one that is not there.
    ['βάλε τον τύπο σε πλαίσιο', 'AI'], ['βάλε τον τρίτο τύπο σε πλαίσιο', 'AI'], ['put the three formulas in a box', 'AI'], ['write exercise under the second formula', 'AI'],
  ]) assert.equal(said(phrase), want, phrase);
});

test('no formula there: the place is not taken for the name of one', () => {
  for (const phrase of ['βάλε τον τύπο σε πλαίσιο', 'βάλε τον δεύτερο τύπο σε κουτί']) assert.equal(said(phrase, (id) => id === 'def'), 'AI', phrase);
});

test('"the solution under it", "the formula under it": Lumina writes them, the words are not copied', () => {
  const room = stressRoom(), page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements = [{ id: 'ex', kind: 'text', x: 100, y: 100, text: 'Exercise: a block has a mass of 540 g and a volume of 200 cm³.', fontSize: 30, fontWeight: 'normal', color: '#111', createdAt: 1 }];
  for (const said of ['write the solution under it', 'write its solution below it', 'write the answer next to it', 'write the solution step by step under it', 'write the formula under it', 'write its formula under it', 'write the formula below', 'write the method under the exercise', 'γράψε τον τύπο από κάτω', 'γράψε από κάτω τη λύση']) {
    room.language = /[α-ω]/i.test(said) ? 'el' : 'en';
    assert.equal(instantAction(said, room).action, null, said);
  }
  room.language = 'en';
  assert.equal(instantAction('write the formula of kinetic energy', room).action?.kind, 'write_formula');
  assert.equal(instantAction('write homework page 45', room).action?.text?.toLowerCase(), 'homework page 45');
});
