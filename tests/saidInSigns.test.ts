import test from 'node:test';
import assert from 'node:assert/strict';
import { latexError } from '../client/src/utils/latex';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { stressRoom } from './benchmarks/stressIntents';

const said = (text: string) => {
  const room = stressRoom();
  room.pages.find((p) => p.id === room.currentPageId)!.elements = [];
  room.pinnedWidgets = [];
  room.language = /[α-ω]/.test(text) ? 'el' : 'en';
  const a = instantAction(text, room).action;
  return a?.kind === 'write_formula' ? a.latex : a ? a.kind : null;
};

test('a relation said in words is written in signs', () => {
  for (const [text, latex] of [
    ['write A is a subset of B', 'A \\subseteq B'],
    ['write A is a proper subset of B', 'A \\subset B'],
    ['γράψε το Α είναι υποσύνολο του Β', 'Α \\subseteq Β'],
    ['γράψε Α ένωση Β', 'Α \\cup Β'],
    ['write A intersection B', 'A \\cap B'],
    ['γράψε χ ανήκει στο Α', 'x \\in Α'],
    ['γράψε το Α δεν ανήκει στο Β', 'Α \\notin Β'],
    ['write x belongs to R', 'x \\in \\mathbb{R}'],
    ['γράψε x μεγαλύτερο ή ίσο του 3', 'x \\ge 3'],
    ['γράψε χ διάφορο του 2,5', 'x \\ne 2{,}5'],
    ['write x is less than 0.5', 'x < 0.5'],
    ['γράψε ΑΒ κάθετη στη ΓΔ', 'ΑΒ \\perp ΓΔ'],
    ['γράψε ε1 παράλληλη στην ε2', 'ε_1 \\parallel ε_2'],
    ['γράψε γωνία ΑΒΓ ίσον 90 μοίρες', '\\widehat{ΑΒΓ} = 90^\\circ'],
    ['write angle ABC equals 90 degrees', '\\angle ABC = 90^\\circ'],
    ['write vector a', '\\vec{a}'],
    ['γράψε διάνυσμα ΑΒ', '\\overrightarrow{ΑΒ}'],
  ]) {
    assert.equal(said(text), latex, text);
    assert.equal(latexError(latex), null, latex);
  }
});

test('a sentence about people or things stays a sentence', () => {
  for (const t of ['write x belongs to the team', 'write the cat is a subset of animals', 'γράψε η Μαρία είναι μεγαλύτερη από τον Γιάννη', 'γράψε η ένωση των κρατών', 'γράψε η τομή του κώνου', 'write the union of workers'])
    assert.ok([null, 'write_on_board'].includes(said(t)!), t);
});
