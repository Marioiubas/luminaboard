import assert from 'node:assert/strict';
import test from 'node:test';
import { getElementBounds, mathBoxSize } from '../client/src/utils/canvasRenderer';
import { composeNotes, nextLineSpot } from '../client/src/utils/boardComposer';
import { nearSpot, underItsFormula, withItsWords, writtenSize } from '../client/src/utils/voiceBoard';
import { typedIndices } from '../shared/mathText';
import { besideItem, writtenBesideItem } from '../server/ai/besideItem';
import { instantAction, interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { runWithAIContext } from '../server/aiContext';
import { triangleSpec } from '../shared/diagram/triangles';
import { findLab } from '../shared/lab/catalog';
import { richTextToUnicode } from '../shared/latexUnicode';
import { exampleNamed } from '../shared/sim/examples';
import { foldGreek } from '../server/ai/voiceRulesEl';
import type { BoardElement } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const text = (id: string, words: string, x: number, y: number, fontSize = 28) => ({ id, kind: 'text', x, y, text: words, fontSize, color: '#000', createdAt: 1 });
const shape = (id: string, shapeType: string, x1: number, y1: number, x2: number, y2: number) => ({ id, kind: 'shape', shapeType, x1, y1, x2, y2, color: '#000', width: 3, createdAt: 1 });
const ALL = [
  { id: 'graph', kind: 'diagram', x: 400, y: 160, width: 500, height: 400, spec: { title: 'Παραβολή' }, createdAt: 1 },
  shape('circle', 'ellipse', 1000, 200, 1200, 400), shape('dot', 'ellipse', 1097, 297, 1103, 303),
  { id: 'photo', kind: 'image', x: 40, y: 500, width: 200, height: 150, src: 'x', createdAt: 1 }, text('title', 'Οι νόμοι του Νεύτωνα στην πράξη', 40, 30, 44), text('word', 'Ορμή', 60, 200),
] as unknown as BoardElement[];
const room = (elements: BoardElement[], language = 'el') => ({ ...stressRoom(), language, scoreboard: undefined, pinnedWidgets: [], pages: [{ id: 'p', title: '', background: 'white', elements }], currentPageId: 'p' }) as never;

test('"next to the circle" is where it goes, to that very item, and never a part of the text', () => {
  for (const [said, words, near, side, lang = 'el'] of [
    ['γράψε Άσκηση 1 δίπλα στον κύκλο', 'Άσκηση 1', 'circle', 'beside'], ['γράψε Σχήμα 1 κάτω από την εικόνα', 'Σχήμα 1', 'photo', 'under'], ['γράψε Προσοχή πάνω από το γράφημα', 'Προσοχή', 'graph', 'over'],
    ['γράψε δίπλα στο γράφημα Κορυφή', 'Κορυφή', 'graph', 'beside'], ['γράψε κορυφή δίπλα στην παραβολή', 'Κορυφή', 'graph', 'beside'], ['γράψε mv δίπλα στη λέξη ορμή', 'mv', 'word', 'beside'],
    ['γράψε τον τύπο της ορμής δίπλα στο γράφημα', 'τύπο της ορμής', 'graph', 'beside'], ['write Vertex next to the graph', 'Vertex', 'graph', 'beside', 'en'], ['write Figure 1 under the picture', 'Figure 1', 'photo', 'under', 'en'],
  ] as const) {
    const a = instantAction(said, room(ALL, lang), {}).action;
    assert.deepEqual([a?.text, a?.near, a?.side], [words, near, side], said);
  }
  // Dictated, or for the AI: a question, a thing drawn by hand, two places in one breath, «πάνω στο» (on it).
  assert.equal(instantAction('γράψε ο λύκος κάθεται δίπλα στο ποτάμι', room(ALL), {}).action?.text, 'Ο λύκος κάθεται δίπλα στο ποτάμι');
  for (const t of ['γράψε δίπλα στο γράφημα γιατί ανεβαίνει', 'γράψε r δίπλα στο τρίγωνο', 'γράψε Α δίπλα στο γράφημα και Β κάτω από την εικόνα', 'γράψε το σώμα μένει δίπλα στον κύκλο']) assert.equal(instantAction(t, room(ALL), {}).action, null, t);
  // Nothing there to stand beside: only the words.
  const alone = instantAction('γράψε Άσκηση 1 δίπλα στο σχήμα', room([]), {}).action;
  assert.deepEqual([alone?.text, alone?.near], ['Άσκηση 1', undefined]);
});

test('what the AI wrote goes beside that item too; a sentence it kept whole stays where it is', () => {
  const by = (said: string, words: string) => writtenBesideItem([{ kind: 'write_on_board', text: words, position: 'right' }], said, room(ALL))[0];
  assert.deepEqual(by('γράψε δίπλα στο γράφημα γιατί ανεβαίνει', 'Ανεβαίνει επειδή…'), { kind: 'write_on_board', text: 'Ανεβαίνει επειδή…', position: undefined, near: 'graph', side: 'beside' });
  assert.equal(by('γράψε το σώμα μένει δίπλα στον κύκλο', 'Το σώμα μένει δίπλα στον κύκλο').near, undefined);
  assert.equal(by('γράψε το σώμα μένει δίπλα στον κύκλο', 'Το σώμα μένει').near, 'circle');
  const two = [{ kind: 'write_on_board' as const, text: 'α' }, { kind: 'write_on_board' as const, text: 'β' }];
  assert.deepEqual(writtenBesideItem(two, 'γράψε δίπλα στο γράφημα δύο λόγια', room(ALL)).map((s) => s.near), ['graph', 'graph']);
  assert.equal(writtenBesideItem(two, 'γράψε το σώμα μένει δίπλα στον κύκλο', room(ALL)), two);
});

test('what else is asked for after the place: the same place, for the AI', () => {
  for (const said of ['write the formula of the area next to the graph and explain it', 'γράψε τον τύπο της ορμής δίπλα στο γράφημα με ένα παράδειγμα', 'γράψε Κορυφή δίπλα στο γράφημα και εξήγησέ το']) {
    assert.equal(besideItem(said, room(ALL))?.near, 'graph', said);
    assert.equal(instantAction(said, room(ALL), {}).action, null, said);
    assert.deepEqual(writtenBesideItem([{ kind: 'write_formula', latex: 'a' }, { kind: 'write_on_board', text: 'β' }], said, room(ALL)).map((s) => s.near), ['graph', 'graph'], said);
  }
  assert.equal(besideItem('γράψε δίπλα στο γράφημα πού τέμνονται οι δύο καμπύλες', room(ALL))?.plain, 'γράψε πού τέμνονται οι δύο καμπύλες');
  assert.equal(besideItem('γράψε Α δίπλα στο γράφημα και γράψε Β κάτω από το γράφημα', room(ALL)), null);
});

test('at the side that was said, and clear of everything', () => {
  for (const id of ['graph', 'circle', 'word']) for (const side of ['beside', 'under', 'over'] as const) {
    const item = ALL.find((e) => e.id === id)!, b = getElementBounds(item), at = nearSpot(ALL, item, side, 120, 36);
    assert.ok(at, `${id} ${side}`);
    if (side === 'under') assert.ok(at.y >= b.y + b.h);
    else if (side === 'over') assert.ok(at.y + 36 <= b.y);
    else assert.ok((at.x >= b.x + b.w || at.x + 120 <= b.x) && at.y < b.y + b.h);
  }
});

test('the ready simulations by the names teachers give them', () => {
  for (const [t, title] of [['the coffee cooling experiment', 'A coffee cooling down'], ['the capacitor experiment', 'Charging a capacitor'], ['the flu experiment', 'A flu spreading in a school'], ['το πείραμα με τον καφέ', 'A coffee cooling down'], ['τον νόμο ψύξης του Νεύτωνα', 'A coffee cooling down'], ['το πείραμα με τον πυκνωτή', 'Charging a capacitor'], ['the skydiver experiment', 'Falling with air resistance']]) {
    assert.equal(findLab(t)?.id, 'studio', t);
    assert.equal((exampleNamed(foldGreek(t))?.title as { en: string }).en, title, t);
  }
});

test('37 ° is one word, and a line that explains a formula stays with it', () => {
  assert.equal(richTextToUnicode('γωνίας 37 ° στους 20 °C'), 'γωνίας 37° στους 20 °C');
  const lines = Array.from({ length: 7 }, (_, i) => [{ type: 'text', content: `Βήμα ${i + 1}: βρίσκουμε το επόμενο μέγεθος από το προηγούμενο.` }, { type: 'math', content: 'v = \\frac{a}{b} = 3' }]).flat();
  const made = composeNotes({ title: 'Λύση', blocks: lines } as never, [], '#000')!;
  const steps = made.slice(1);
  for (let i = 0; i < steps.length; i += 2) assert.equal(steps[i].kind === 'text' && steps[i + 1].kind === 'math' && (steps[i] as { x: number }).x, (steps[i + 1] as { x: number }).x, String(i));
  assert.ok(new Set(steps.map((e) => (e as { x: number }).x)).size > 1);
  // The next line goes under the last one, not to the edge over the notes.
  const at = nextLineSpot(made, 260, 34, (el) => el.id.startsWith('vtx-'))!;
  assert.ok(at.y > 100, JSON.stringify(at));
});

test('a line does not end between a number and its unit, nor inside a short sum', () => {
  const lines = (text: string, long: number) => writtenSize(text, undefined, long, 26).lines;
  assert.ok(lines('Παράδειγμα: με μ = 0,2 και N = 10 N, η τριβή είναι T = 0,2 · 10 = 2 N', 22).some((l) => / 2 N$/.test(l)));
  assert.ok(lines("Slope is zero where the derivative is zero: y' = 2x − 2 = 0, so x = 1.", 16).some((l) => l.includes('2x − 2 = 0')));
  // A sum longer than a line is broken all the same, and nothing is lost.
  const sum = 'και 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 = 45';
  assert.ok(lines(sum, 14).every((l) => l.length <= 14));
  assert.equal(lines(sum, 14).join(' '), sum);
  assert.equal(typedIndices('so R_total = 2 Ω'), 'so $R_{\\text{total}}$ = 2 Ω');
});

test('what explains a formula beside a drawing stands under it, at the same side', () => {
  const drawing = { id: 'd', kind: 'diagram', x: 417, y: 222, width: 786, height: 460, spec: { type: 'geometry', points: [] }, createdAt: 1 } as unknown as BoardElement;
  const formula = { id: 'f', kind: 'math', x: 1222, y: 392, latex: 'A = \\frac{1}{2}\\cdot b\\cdot h', label: 'Area of a triangle', color: '#000', fontSize: 36, createdAt: 2 } as BoardElement;
  const text = 'The area of a triangle is half the product of its base and its height. For the right triangle one leg is the base and the other is the height.';
  const spot = underItsFormula([drawing, formula], drawing, formula, text, undefined);
  const f = getElementBounds(formula);
  assert.ok(spot && Math.abs(spot.at.x - f.x) < 20 && spot.at.y >= f.y + f.h && spot.at.x + spot.w <= 1600 && spot.at.y + spot.h <= 900, JSON.stringify(spot));
  assert.equal(underItsFormula([drawing, formula], drawing, formula, text.repeat(4), undefined), null);
});

test('"… next to the drawing and explain it" planned as a page of notes: a few lines at that side, about that drawing', async () => {
  const drawing = { id: 'd', kind: 'diagram', x: 417, y: 222, width: 786, height: 460, spec: triangleSpec([5, 12, 13], 'en'), createdAt: 1 } as unknown as BoardElement;
  const prompts: string[] = [];
  setJsonAIForTests(async (p) => {
    if (p.systemPrompt.includes('You are Lumina')) return { raw: { steps: [{ kind: 'write_formula', latex: 'A = \\frac{1}{2} b h', label: 'Area of a triangle' }, { kind: 'write_notes', text: 'Area of a triangle' }] }, providerUsed: 'test' };
    prompts.push(p.userPrompt);
    return { raw: { title: 'Area', reply: '', blocks: [{ type: 'heading', content: 'Area' }, { type: 'text', content: 'Explanation: The area is half the base times the height. Here it is 1/2 · 12 · 5 = 30.' }] }, providerUsed: 'test' };
  });
  try {
    const run = (said: string) => runWithAIContext({ language: 'en' } as never, () => interpretVoiceCommand({ text: said, room: room([drawing], 'en') } as never));
    const { steps } = await run('write the formula of the area next to the drawing and explain it');
    assert.deepEqual(steps.map((s) => [s.kind, s.near, s.side]), [['write_formula', 'd', 'beside'], ['write_on_board', 'd', 'beside']]);
    assert.equal(steps[1].text, 'The area is half the base times the height. Here it is 1/2 · 12 · 5 = 30.');
    assert.match(prompts[0], /at most 45 words[\s\S]*Right triangle[\s\S]*just written beside it: \$A = /);
    // Notes that were asked for by that name stay a page of notes.
    assert.ok((await run('write the formula of the area next to the drawing and give notes about it')).steps.some((s) => s.kind === 'write_notes' && s.notes));
  } finally { setJsonAIForTests(null); }
});

test('R1 in a sentence is R₁ when it is given a value; a letter does not end a line before its "="', () => {
  assert.equal(richTextToUnicode(typedIndices('Example: R1 = 6 Ω and R2 = 3 Ω, so R1 is larger.')), 'Example: R₁ = 6 Ω and R₂ = 3 Ω, so R₁ is larger.');
  for (const s of ['H2O and CO2', 'Exercise A4 = page 3', 'x1 = int(input())', 'x1 <- 5', 'R1 is a resistor', 'Είναι $R_1$ = 6 Ω']) assert.equal(typedIndices(s), s);
  const lines = writtenSize('Παράδειγμα: για πλευρά α = 4 cm, Ε = (√3/4) · 4² = 4√3 cm² ≈ 6,93 cm²', undefined, 24, 26).lines;
  assert.ok(lines.some((l) => l.includes('Ε = (√3/4)')) && !lines.some((l) => /(?:^|\s)\p{L}$/u.test(l)), lines.join(' / '));
});

test('beside a wide graph a formula leaves room for its explanation: one column, at one side', () => {
  const graph = { id: 'g', kind: 'diagram', x: 371, y: 143, width: 871, height: 640, spec: { type: 'graph', curves: [] }, createdAt: 1 } as unknown as BoardElement;
  const formula = { id: 'f', kind: 'math', x: 0, y: 0, latex: '\\Delta = \\beta^2 - 4\\alpha\\gamma', label: 'Διακρίνουσα τριωνύμου', color: '#000', fontSize: 36, createdAt: 2 } as BoardElement;
  const words = 'Η διακρίνουσα Δ = β² − 4αγ καθορίζει το πλήθος των πραγματικών ριζών της εξίσωσης αx² + βx + γ = 0: αν Δ > 0 έχει δύο διαφορετικές ρίζες, αν Δ = 0 μία διπλή ρίζα, και αν Δ < 0 καμία πραγματική ρίζα.';
  const size = mathBoxSize(formula as never), at = withItsWords([graph], graph, size.w, size.h, words, undefined)!;
  assert.ok(at && at.x >= 371 + 871, JSON.stringify(at));
  const placed = { ...formula, ...at } as BoardElement, under = underItsFormula([graph, placed], graph, placed, words, undefined);
  assert.ok(under && Math.abs(under.at.x - at.x) < 20 && under.at.y + under.h <= 900, JSON.stringify(under));
  assert.ok(under.lines.some((l) => l.includes('Δ = β² − 4αγ')) && !under.lines.some((l) => /[=−+]$/.test(l)), under.lines.join(' / '));
  const steps = writtenSize('For y = x² − 4x + 3: a = 1. The x-coordinate is x₀ = −b/(2a) = 4/2 = 2.', undefined, 18, 26).lines;
  assert.ok(steps.every((l) => !/[=−+]$/.test(l)) && steps.some((l) => l.includes('x² − 4x + 3:')), steps.join(' / '));
});
