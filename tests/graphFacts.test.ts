import assert from 'node:assert/strict';
import test from 'node:test';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { nearSpot, sideWays, writtenSize } from '../client/src/utils/voiceBoard';
import { writtenBesideItem } from '../server/ai/besideItem';
import { factAsked, factOf } from '../server/ai/graphFacts';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { typedPowers } from '../shared/mathText';
import type { BoardElement } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const graph = (...exprs: string[]) => ({ id: 'g', kind: 'diagram', x: 391, y: 143, width: 832, height: 624, spec: { type: 'graph', title: '', curves: exprs.map((expr) => ({ expr })) }, createdAt: 1 }) as unknown as BoardElement;
const room = (elements: BoardElement[], language = 'el') => ({ ...stressRoom(), language, scoreboard: undefined, pinnedWidgets: [], pages: [{ id: 'p', title: '', background: 'white', elements }], currentPageId: 'p' }) as never;
const flat = (s?: string) => s?.replace(/\u00a0/g, ' ');

test('a fact about the graph on the slide is worked out and written, not its name', () => {
  for (const [said, words, side, lang = 'el'] of [
    ['γράψε την κορυφή δίπλα στο γράφημα', 'Κορυφή: (2, −1)', 'beside'], ['γράψε τη ρίζα κάτω από το γράφημα', 'Ρίζες: x = 1, x = 3', 'under'], ["γράψε πού τέμνει τον χ'χ", "Τέμνει τον άξονα x'x στα (1, 0), (3, 0)", 'beside'],
    ['γράψε πού τέμνει το γράφημα τον άξονα x', "Τέμνει τον άξονα x'x στα (1, 0), (3, 0)", 'beside'], ['γράψε πού κόβει τον άξονα y', "Τέμνει τον άξονα y'y στο (0, 3)", 'beside'], ['γράψε δίπλα στο γράφημα πού έχει τοπικά ακρότατα', 'Τοπικό ελάχιστο: (2, −1)', 'beside'],
    ['γράψε το σύνολο τιμών της συνάρτησης', 'Σύνολο τιμών: [−1, +∞)', 'beside'], ['γράψε που είναι αύξουσα και που φθίνουσα', 'Γνησίως φθίνουσα στο (−∞, 2]\nΓνησίως αύξουσα στο [2, +∞)', 'beside'],
    ['write the vertex above the graph', 'Vertex: (2, −1)', 'over', 'en'], ['write next to the graph where it crosses the x axis', 'It crosses the x axis at (1, 0), (3, 0)', 'beside', 'en'], ['write the axis of symmetry', 'Axis of symmetry: x = 2', 'beside', 'en'],
  ] as const) {
    const a = instantAction(said, room([graph('x^2-4x+3')], lang), {}).action;
    assert.deepEqual([flat(a?.text), a?.near, a?.side], [words, 'g', side], said);
  }
  // Two curves, a parameter, no vertex, the area of a figure: the AI. A word without its article is only a word.
  assert.equal(instantAction('γράψε την κορυφή δίπλα στο γράφημα', room([graph('x^2', 'x+1')]), {}).action?.text, 'Κορυφή: (0, 0)');
  assert.equal(instantAction('γράψε τις ρίζες', room([graph('a*x^2+1')]), {}).action, null);
  assert.equal(instantAction('γράψε την κορυφή', room([graph('x^3-3x')]), {}).action, null);
  assert.equal(instantAction('γράψε το εμβαδόν δίπλα στο γράφημα', room([graph('x^2')]), {}).action, null);
  assert.equal(instantAction('γράψε το σώμα κινείται ομαλά δίπλα στο γράφημα', room([graph('x^2')]), {}).action?.text, 'Το σώμα κινείται ομαλά');
  assert.equal(instantAction('write the slope is constant below the graph', room([graph('x')], 'en'), {}).action?.text, 'The slope is constant');
  assert.equal(instantAction('γράψε Κορυφή δίπλα στο γράφημα', room([graph('x^2')]), {}).action?.text, 'Κορυφή');
  for (const t of ['γράψε την κορυφή του τριγώνου', 'γράψε τις ρίζες των φυτών', 'write the roots of the word', 'write the range of the projectile']) assert.equal(factAsked(t), null, t);
});

test('the facts are right, and nothing is said that is not certain', () => {
  const el = (fact: Parameters<typeof factOf>[0], f: string) => factOf(fact, f, true);
  assert.equal(el('cross', 'x^2-6x+9'), "Εφάπτεται στον άξονα x'x στο (3, 0)");
  assert.equal(el('cross', 'x^4-2x^2'), "Κοινά σημεία με τον άξονα x'x: (−√2, 0), (0, 0), (√2, 0)");
  assert.equal(el('cross', 'sqrt(x-1)'), "Τέμνει τον άξονα x'x στο (1, 0)");
  assert.equal(el('zeros', '(x-1)^2+2'), 'Δεν έχει πραγματικές ρίζες');
  assert.equal(el('asymptotes', '1/(x-2)'), 'Κατακόρυφη ασύμπτωτη: x = 2\nΟριζόντια ασύμπτωτη: y = 0');
  assert.equal(el('turns', 'x^4-2x^2'), 'Σημεία καμπής: (−√3/3, −5/9), (√3/3, −5/9)');
  assert.equal(el('domain', '1/(x-2)'), 'Πεδίο ορισμού: R ∖ {2}');
  assert.equal(factOf('asymptotes', '2x+1', false), null);
  for (const f of ['sin(x)', '3', 'abs(x)', 'a*x^2']) assert.equal(el('range', f), null, f);
});

test('a longer text gets lines as long as the room at the side, and no interval is cut in two', () => {
  const g = graph('x^2'), text = 'Η παραβολή έχει κορυφή στην αρχή των αξόνων και άξονα συμμετρίας τον άξονα των τεταγμένων';
  assert.equal(nearSpot([g], g, 'beside', writtenSize(text, undefined).w, 120), null);
  const b = getElementBounds(g), way = sideWays(g, text, undefined).map((s) => ({ ...s, at: nearSpot([g], g, 'beside', s.w, s.h) })).find((s) => s.at);
  assert.ok(way?.at && (way.at.x >= b.x + b.w || way.at.x + way.w <= b.x) && way.fontSize >= 26, JSON.stringify(way));
  assert.deepEqual(writtenSize('Αύξουσα στο [2, +∞)', undefined, 14, 30).lines, ['Αύξουσα στο', '[2, +∞)']);
});

test('«√6⁄2» is a root over two, not the root of a small fraction', () => {
  assert.equal(typedPowers('−2 ± √6⁄2'), '−2 ± √6/2');
  assert.equal(typedPowers('√⁶⁄₂ και 1⁄2'), '√6/2 και 1⁄2');
});

test('with two curves each one gets its own answer, never where they meet', () => {
  assert.equal(instantAction('write the roots next to the graph', room([graph('x^3-3x', 'x')], 'en'), {}).action?.text, 'y = x³ − 3x:\nRoots: x = −√3, x = 0, x = √3\ny = x:\nRoot: x = 0');
  assert.equal(instantAction('γράψε τις ρίζες', room([graph('x^2-1', 'sin(x)')]), {}).action, null);
});

test('a short equation stays on one line', () => {
  assert.deepEqual(writtenSize('Angle of incline: φ = 30°', undefined, 21, 30).lines, ['Angle of incline:', 'φ = 30°']);
  assert.deepEqual(writtenSize('Ρίζες: x = −1, x = 3', undefined, 14, 30).lines, ['Ρίζες: x = −1,', 'x = 3']);
});

test('a formula and what it says are both written at the side of the figure', () => {
  const steps = writtenBesideItem([{ kind: 'write_formula', latex: 'a^2+b^2=c^2' }, { kind: 'write_on_board', text: 'Το άθροισμα …', position: 'bottom' }] as never, 'γράψε δίπλα στο γράφημα τι λέει το θεώρημα', room([graph('x^2')]));
  assert.deepEqual(steps.map((s) => [s.near, s.side, s.position]), [['g', 'beside', undefined], ['g', 'beside', undefined]]);
  const drawn = writtenBesideItem([{ kind: 'draw_diagram' }, { kind: 'write_formula', latex: 'a' }, { kind: 'write_on_board', text: 'β' }] as never, 'γράψε δίπλα στο γράφημα τι λέει το θεώρημα', room([graph('x^2')]));
  assert.ok(drawn.every((s) => !s.near));
});
