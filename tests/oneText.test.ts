import assert from 'node:assert/strict';
import test from 'node:test';
import { oneText } from '../server/ai/oneText';
import { chartSaid } from '../server/ai/chartSaid';
import { PICTURES, describePicture, drawPicture } from '../shared/diagram/pictures';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import type { DiagramSpec } from '../shared/diagram/types';
import type { RoomState, VoiceAction } from '../shared/types';

const write = (text: string, more: Partial<VoiceAction> = {}) => ({ kind: 'write_on_board', text, ...more }) as VoiceAction;
const formula = (latex: string, more: Partial<VoiceAction> = {}) => ({ kind: 'write_formula', latex, ...more }) as VoiceAction;
const draw = { kind: 'draw_diagram', text: 'DNA' } as unknown as VoiceAction;

test('several remarks about a drawing are one text, right after it', () => {
  assert.deepEqual(oneText([write('Κανόνες:', { size: 'large' }), draw, write('A – T'), write('G – C')], false), [draw, write('Κανόνες:\nA – T\nG – C')]);
  assert.deepEqual(oneText([write('Fixing'), write('Nitrifying')], true), [write('Fixing\nNitrifying')]);
});

test('numbered steps are one text under their heading, each formula said once', () => {
  const out = oneText([write('Βήματα', { size: 'large' }), write('1. Διακρίνουσα $\\Delta=b^2-4ac$'), formula('\\Delta = b^2 - 4ac'), write('2. Ρίζες'), formula('x=\\frac{-b}{2a}')], false);
  assert.deepEqual(out, [write('Βήματα', { size: 'large' }), write('1. Διακρίνουσα $\\Delta=b^2-4ac$\n2. Ρίζες\n$x=\\frac{-b}{2a}$')]);
});

test('one text and its formulas beside a drawing are read in order', () => {
  const f = (latex: string, label?: string): VoiceAction => ({ kind: 'write_formula', latex, ...(label ? { label } : {}) });
  const said = [write('Το βάρος αναλύεται.'), draw, f('N = B_y', 'Κάθετη αντίδραση'), f('T = \\mu N')];
  assert.deepEqual(oneText(said, false), [write('Το βάρος αναλύεται.\nΚάθετη αντίδραση: $N = B_y$\n$T = \\mu N$'), draw]);
  for (const other of [said.slice(0, 3), [said[2], ...said.slice(0, 2), said[3]], [...said, f('\\begin{aligned}a&=b\\end{aligned}')]]) assert.deepEqual(oneText(other, false), other);
  assert.equal(oneText([said[0], said[2], said[3]], true).length, 3, 'a drawing from before: the formulas keep their boxes');
});

test('steps said with the word «step» are one numbered list', () => {
  const say = (...t: string[]) => t.map((text): VoiceAction => ({ kind: 'write_on_board', text }));
  assert.deepEqual(oneText([{ kind: 'new_slide', text: 'x' }, ...say('Step 1: Write it as ax² + bx + c = 0.', 'Step 2: Find Δ, then its root.', 'Step 3: Check.')], false).map((s) => s.text), ['x', '1. Write it as ax² + bx + c = 0.\n2. Find Δ, then its root.\n3. Check.']);
  assert.deepEqual(oneText(say('Βήμα 1: Βρίσκουμε το πεδίο ορισμού.', 'Βήμα 2. Παραγωγίζουμε.'), false).map((s) => s.text), ['1. Βρίσκουμε το πεδίο ορισμού.\n2. Παραγωγίζουμε.']);
  assert.equal(oneText(say('Step by step: first this', 'Step forward 2 places'), false).length, 2);
});

test('what is not one explanation stays as it was', () => {
  const page = { kind: 'new_page' } as unknown as VoiceAction, sum = formula('\\begin{aligned}a&=b\\end{aligned}');
  for (const steps of [
    [write('καλημέρα'), write('τέλος')],
    [draw, write('ένα')],
    [write('a', { position: 'left' } as Partial<VoiceAction>), draw, write('b', { position: 'right' } as Partial<VoiceAction>)],
    [draw, write('α', { color: 'red' }), write('β')],
    [write('1. α'), page, write('2. β')],
    [draw, write('α'.repeat(400)), write('β'.repeat(400))],
  ]) assert.deepEqual(oneText(steps, false), steps);
  // A worked solution over several lines is no line of a text.
  assert.ok(oneText([draw, write('α'), sum, write('β')], false).includes(sum));
});

test("a chart's title is a name, not the words around it", () => {
  const title = (s: string, language: 'el' | 'en') => (chartSaid(s, { language, pages: [{ id: 'p', elements: [] }], currentPageId: 'p' } as unknown as RoomState)?.diagram?.spec as unknown as { title?: string })?.title;
  assert.equal(title('κάνε ραβδόγραμμα για τον αριθμό μαθητών: Α 20, Β 25', 'el'), 'Αριθμός μαθητών');
  assert.equal(title('make a pie chart of a budget: rent 600, food 300', 'en'), 'Budget');
});

test('the pictures of biology and the volcano: every part has its name, nothing broken, outside or on top of another word', () => {
  for (const kind of PICTURES) for (const lang of ['el', 'en'] as const) {
    assert.ok(describePicture(kind).length > 40);
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(drawPicture(kind, lang === 'el'))), kind);
    const out = layoutDiagram({ type: 'model', kind } as unknown as DiagramSpec, { lang });
    for (const p of out.prims) { const b = primBounds(p); assert.ok(b.x1 > -4 && b.y1 > -4 && b.x2 < out.width + 4 && b.y2 < out.height + 4, `${kind} ${lang} ${JSON.stringify(p)}`); }
    const words = out.prims.filter((p) => p.t === 'label').map((p) => ({ p, b: primBounds(p) }));
    for (const [i, a] of words.entries()) for (const c of words.slice(i + 1)) {
      const wide = Math.min(a.b.x2, c.b.x2) - Math.max(a.b.x1, c.b.x1), high = Math.min(a.b.y2, c.b.y2) - Math.max(a.b.y1, c.b.y1);
      assert.ok(wide < 3 || high < 5, `${kind} ${lang}: ${JSON.stringify(a.p)} on ${JSON.stringify(c.p)}`);
    }
    if (lang === 'el') assert.ok(!words.some(({ p }) => /[A-Za-z]{3}/.test(JSON.stringify((p as { text: string }).text).replace(/Golgi|Ranvier|DNA|ATP/g, ''))), kind);
  }
});
