/**
 * Math on the board and in AI text (Phase 7): the shared LaTeX renderer, Greek macros and decimal
 * comma, $…$ splitting, LaTeX repair after JSON parsing, typed math → LaTeX, common formulas and
 * "Lumina, write the formula for …". Run with `npm test`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latexError, latexToHtml, looksLikeBareLatex, prepareLatex, richTextToPlain, splitRichText } from '../client/src/utils/latex';
import { extractJsonObject, repairLatexEscapes } from '../server/ai/jsonHelper';
import { isEquationLike, plainToLatex } from '../shared/mathText';
import { COMMON_FORMULAS, findCommonFormula } from '../shared/commonFormulas';
import { writeFormula } from '../server/ai/formulaEngine';
import { runWithAIContext } from '../server/aiContext';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import type { RoomState } from '../shared/types';
import { completeFormula, instantAction, matchVoiceRule, sanitizeVoiceAction } from '../server/ai/voiceCommandEngine';
import { latexToUnicode } from '../shared/latexUnicode';

test('Greek math macros, decimal comma and Unicode indices become KaTeX', () => {
  assert.equal(prepareLatex('\\ημ x'), '\\operatorname{ημ} x');
  assert.equal(prepareLatex('συν^2 x + ημ^2 x = 1'), '\\operatorname{συν}^2 x + \\operatorname{ημ}^2 x = 1');
  assert.match(prepareLatex('\\text{συνάρτηση}'), /\\text\{συνάρτηση\}/, 'words inside \\text are left alone');
  assert.equal(prepareLatex('g = 9,8'), 'g = 9{,}8');
  assert.equal(prepareLatex('(1, 2)'), '(1, 2)', 'a comma before a space is a separator');
  assert.equal(prepareLatex('υ₀ = 2·t²'), 'υ_{0} = 2\\cdot t^{2}');
  assert.equal(latexError('\\ημ^2 x + \\συν^2 x = 1'), null);
  assert.ok(latexToHtml('\\εφ θ').includes('εφ'));
  assert.notEqual(latexError('\\frac{1}{'), null);
});

test('$…$ is math, money is not, and bare LaTeX is detected', () => {
  const parts = splitRichText('Είναι $t = \\sqrt{2h/g}$, κοστίζει $5 και $10.');
  assert.deepEqual(parts.filter((p) => p.kind === 'math').map((p) => (p.kind === 'math' ? p.latex : '')), ['t = \\sqrt{2h/g}']);
  assert.ok(richTextToPlain('Κοστίζει $5 και $10').includes('$5 και $10'));
  assert.deepEqual(splitRichText('\\(x^2\\) και $$E = mc^2$$').filter((p) => p.kind === 'math').length, 2);
  assert.equal(looksLikeBareLatex('\\frac{1}{2} m υ^2'), true);
  assert.equal(looksLikeBareLatex('The mitochondria makes ATP'), false);
});

test('a reply whose formulas have backslashes that JSON refuses is read, not asked for again', () => {
  const said = (raw: string) => extractJsonObject(raw).reply;
  assert.equal(said(String.raw`{"reply":"Το $\mathrm{HF}$ και $\sigma\upsilon\nu x$, $\ell = 1\,\text{m}$"}`), String.raw`Το $\mathrm{HF}$ και $\sigma\upsilon\nu x$, $\ell = 1\,\text{m}$`);
  assert.equal(said(String.raw`{"reply":"$\\lambda\\cdot\mu = \frac{1}{2}$ \"ναι\"\nΤι βρίσκετε;"}`), String.raw`$\lambda\cdot\mu = \frac{1}{2}$ "ναι"` + '\nΤι βρίσκετε;');
  assert.equal(said(String.raw`{"reply":"\u03b1 και \\\\ και \{1\}"}`), String.raw`α και \\ και \{1\}`);
  // Broken in two ways at once.
  assert.deepEqual(extractJsonObject(String.raw`{"steps":[{"text":"$\sigma$}],"say":"ναι"}`), { steps: [{ text: String.raw`$\sigma$` }], say: 'ναι' });
});

test('LaTeX survives JSON with single backslashes', () => {
  // A model writing "\frac" and "\theta" in JSON produces a form feed and a tab after parsing.
  const parsed = extractJsonObject('{"latex": "\\frac{1}{2} + \\theta + \\nu + \\times", "text": "line one\\nline two"}') as Record<string, string>;
  assert.equal(parsed.latex, '\\frac{1}{2} + \\theta + \\nu + \\times');
  assert.equal(parsed.text, 'line one\nline two', 'real newlines stay');
  assert.deepEqual(repairLatexEscapes({ a: ['\b\\eta'] }), { a: ['\\b\\eta'] });
});

test('typed math is recognized and converted', () => {
  for (const s of ['F = m·a', 'x^(n+1) >= 0', 't = sqrt(2h/g)', 'E = mc^2', 'F = μ·N']) assert.equal(isEquationLike(s), true, s);
  for (const s of ['Plants need light', 'Η τριβή αντιστέκεται στην κίνηση', 'The result is equal to the input = output of the system']) {
    assert.equal(isEquationLike(s), false, s);
  }
  assert.equal(plainToLatex('t = sqrt(2h/g)'), 't = \\sqrt{2h/g}');
  assert.equal(plainToLatex('x^(n+1) >= 10^-3'), 'x^{n+1} \\ge 10^{-3}');
  assert.equal(plainToLatex('F = m*a'), 'F = m \\cdot a');
  assert.equal(plainToLatex('\\frac{a}{b}'), '\\frac{a}{b}', 'LaTeX is left alone');
});

test('common formulas render and are found by name in Greek and English', () => {
  for (const f of COMMON_FORMULAS) {
    assert.equal(latexError(f.latex.el), null, `${f.id} (el)`);
    assert.equal(latexError(f.latex.en), null, `${f.id} (en)`);
  }
  assert.equal(findCommonFormula('κινητικής ενέργειας')?.id, 'kinetic-energy');
  assert.equal(findCommonFormula('το βεληνεκές')?.id, 'horizontal-range');
  assert.equal(findCommonFormula('the quadratic formula')?.id, 'quadratic');
  assert.equal(findCommonFormula('ομαλής κίνησης')?.id, 'uniform-motion', 'the longest key wins');
  assert.equal(findCommonFormula('range of a function'), null);
  assert.equal(findCommonFormula('photosynthesis'), null);
});

test('formula engine answers typed math and common formulas without AI', async () => {
  const typed = await writeFormula({ request: 'v = d/t' });
  assert.equal(typed.source, 'plain');
  assert.equal(typed.latex, 'v = d/t');
  const greek = await writeFormula({ request: 'της ορμής' });
  assert.equal(greek.source, 'table');
  assert.equal(greek.latex, '\\vec{p} = m\\vec{υ}');
  assert.equal(greek.label, 'Ορμή');
  const empty = await writeFormula({ request: '  ' });
  assert.equal(empty.latex, '');
});

test('a formula asked for by its name is written, not its name', () => {
  const room = { language: 'en', subject: 'Maths', pages: [{ id: 'a', elements: [] }], currentPageId: 'a', pinnedWidgets: [], artifactSyncStates: {}, artifacts: [] } as unknown as RoomState;
  const formula: Array<[string, string]> = [
    ['write the quadratic formula', 'quadratic'], ['write down the quadratic formula on the board', 'quadratic'], ['put the quadratic formula on the board', 'quadratic'],
    ['write the pythagorean theorem', 'pythagoras'], ["write Newton's second law", 'newton-2'], ["write Ohm's law", 'ohm'], ['write the law of cosines', 'law-of-cosines'], ['write the law of sines', 'law-of-sines'],
    ['γράψε το πυθαγόρειο θεώρημα', 'pythagoras'], ['γράψε στον πίνακα τον νόμο των συνημιτόνων', 'law-of-cosines'], ['γράψε τον νόμο των ημιτόνων', 'law-of-sines'], ['γράψε την καταστατική εξίσωση', 'ideal-gas'],
  ];
  for (const [said, id] of formula) {
    const a = instantAction(said, room).action;
    assert.equal(a?.kind, 'write_formula', said);
    assert.equal(findCommonFormula(a!.text!)?.id, id, said);
  }
  assert.equal(instantAction('write the compound interest formula', room).action?.kind, 'write_formula', 'one that is not in the table');
  // Words to copy: a title, homework, a sentence about the formula.
  for (const said of ['write today we learn the quadratic formula', "write homework: learn Ohm's law", "write the title Newton's second law", 'write Kinetic energy', 'γράψε νόμος του Ωμ', 'γράψε τίτλο νόμος του Ωμ']) assert.equal(instantAction(said, room).action?.kind, 'write_on_board', said);
  // Another formula, or one to be thought about: never a wrong one from the table.
  for (const said of ['write the quadratic equation', 'write a quadratic equation', 'write the second law of thermodynamics', 'write the intermediate value theorem', "write Hooke's law"]) assert.notEqual(instantAction(said, room).action?.kind, 'write_formula', said);
  assert.equal(instantAction("write Hooke's law", room).action, null, 'the AI decides');
  assert.deepEqual([instantAction('write the quadratic formula in red', room).action].map((a) => [a?.kind, a?.color])[0], ['write_formula', 'red'], 'its colour goes with it');
  // "title" says what the words are; it is not one of them.
  for (const [said, text] of [["write the title Newton's second law", "Newton's second law"], ['write a title: Waves', 'Waves'], ['write on the board the title Kinetic energy', 'Kinetic energy'], ['write titles are important', 'Titles are important']]) assert.equal(instantAction(said, room).action?.text, text, said);
  assert.equal(instantAction('write the title of the lesson', room).action, null);
});

test('the name over a formula is in the language of the lesson', async () => {
  let asked = '';
  setJsonAIForTests(async (p) => {
    asked = p.userPrompt;
    return { raw: { latex: 'A = P(1+r)^t', label: 'Τύπος σύνθετου τόκου', reply: '' }, providerUsed: 'test' };
  });
  const named = (language: 'el' | 'en', request: string) => runWithAIContext({ language } as Parameters<typeof runWithAIContext>[0], () => writeFormula({ request }));
  try {
    assert.equal((await named('en', 'compound interest formula')).label, 'Compound interest formula');
    assert.match(asked, /"label" and "reply": English/);
    assert.equal((await named('en', 'how money grows in a bank each year')).label, undefined);
    assert.equal((await named('el', 'ανατοκισμού')).label, 'Τύπος σύνθετου τόκου');
    assert.match(asked, /"label" and "reply": Greek/);
  } finally {
    setJsonAIForTests(null);
  }
});

test('"Lumina, write the formula …" in Greek and English', async () => {
  const cases: Array<[string, string, string | RegExp]> = [
    ['γράψε τον τύπο της κινητικής ενέργειας', 'write_formula', 'K = \\tfrac{1}{2} m υ^2'],
    ['Δείξε μου τον τύπο για το βεληνεκές', 'write_formula', /υ_0\\sqrt/],
    ['γράψε τη σχέση της ορμής', 'write_formula', '\\vec{p} = m\\vec{υ}'],
    ['Γράψε στον πίνακα: F = μ·N', 'write_formula', 'F = μ·N'],
    ['write the formula for kinetic energy', 'write_formula', 'E_k = \\tfrac{1}{2} m v^2'],
    ['write F = ma', 'write_formula', 'F = ma'],
  ];
  for (const [said, kind, latex] of cases) {
    const ruled = matchVoiceRule(said);
    assert.ok(ruled, said);
    const action = await completeFormula(ruled!);
    assert.equal(action.kind, kind, said);
    if (typeof latex === 'string') assert.equal(action.latex, latex, said);
    else assert.match(action.latex || '', latex, said);
  }
  // Prose stays prose; spoken math without AI stays as the teacher's words.
  assert.equal((await completeFormula(matchVoiceRule('γράψε στον πίνακα ότι η τριβή αντιστέκεται')!)).kind, 'write_on_board');
  assert.equal((await completeFormula(matchVoiceRule('γράψε στον πίνακα F ίσον μ επί N')!)).kind, 'write_on_board');
  // The model may pick write_formula with its own LaTeX.
  assert.deepEqual(sanitizeVoiceAction({ action: { kind: 'write_formula', text: 'νόμος Snell', latex: 'n_1 \\ημ θ_1 = n_2 \\ημ θ_2', label: 'Νόμος του Snell' } }), {
    kind: 'write_formula',
    text: 'νόμος Snell',
    latex: 'n_1 \\ημ θ_1 = n_2 \\ημ θ_2',
    label: 'Νόμος του Snell',
  });
  assert.equal(sanitizeVoiceAction({ action: { kind: 'write_formula' } }).kind, 'none');
});

test('Greek notation inside formulas', async () => {
  const { toGreekNotation } = await import('../shared/mathText');
  assert.equal(toGreekNotation('v^2 = v_0^2 + 2\\,a\\,x'), 'υ^2 = υ_0^2 + 2\\,α\\,x');
  assert.equal(toGreekNotation('n_1 \\sin\\theta_1 = n_2 \\sin\\theta_2'), 'n_1 \\ημ\\theta_1 = n_2 \\ημ\\theta_2');
  assert.equal(toGreekNotation('a^2 + b^2 = c^2'), 'a^2 + b^2 = c^2', 'no speed: letters stay');
  assert.equal(toGreekNotation('v = 3\\,\\text{m/s at a}'), 'υ = 3\\,\\text{m/s at a}', 'text is left alone');
  assert.equal(toGreekNotation('\\varphi = \\omega t'), '\\varphi = \\omega t');
  assert.equal(toGreekNotation('\\frac{γ}{\\sin C} = \\cos^2 C'), '\\frac{γ}{\\ημ Γ} = \\συν^2 Γ', 'the third angle of a triangle');
  assert.equal(toGreekNotation('\\frac{γ}{\\operatorname{ημ}C}, Q = C V'), '\\frac{γ}{\\operatorname{ημ}Γ}, Q = C V', 'a capacity stays C');
});

test('a fraction of single terms has no brackets, a fraction of a sum does', () => {
  const said = (l: string) => latexToUnicode(l);
  assert.equal(said('E = \\frac{F}{q_0}'), 'E = F/q₀');
  assert.equal(said('E = k\\frac{|Q|}{r^2}'), 'E = k|Q|/r²');
  assert.equal(said('F_κ = \\frac{mυ^2}{r}'), 'Fₖ = mυ²/r');
  assert.equal(said('\\frac{a+b}{c}'), '(a+b)/c');
  assert.equal(said('\\frac{a}{bc}'), 'a/(bc)');
  assert.equal(said('\\frac{x_1 x_2}{2}'), '(x₁ x₂)/2');
});

test('no command of school maths is read out as its English name inside a sentence', () => {
  const same: Record<string, string> = {
    'P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}': 'P(A | B) = P(A ∩ B)/P(B)',
    '\\frac{1}{x(x+1)}': '1/(x(x+1))',
    'x \\notin A \\implies x \\in B': 'x ∉ A ⇒ x ∈ B',
    'A \\subseteq B \\iff A \\cup B = B': 'A ⊆ B ⇔ A ∪ B = B',
    'A \\not\\subset B': 'A ⊄ B',
    '\\sqrt[3]{x+1}': '∛(x+1)',
    '\\sqrt[3]{8} = 2': '∛8 = 2',
    '\\overset{\\frown}{AB}': 'A\u0361B',
    '\\widehat{ABC} = 60^\\circ': 'AB\u0302C = 60°',
    '\\bar{x} = 5': 'x\u0304 = 5',
    '\\overline{AB}': 'AB',
    '\\lim_{x \\to 0} f(x)': 'lim (x → 0) f(x)',
    '\\left.\\frac{a}{b}\\right|_{x=1}': 'a/b|ₓ₌₁',
    '\\ce{2H2 + O2 -> 2H2O}': '2H₂ + O₂ → 2H₂O',
    'N_2 + 3H_2 \\rightleftharpoons 2NH_3': 'N₂ + 3H₂ ⇌ 2NH₃',
    '\\boxed{x = 2}': 'x = 2',
    '\\binom{5}{2} = 10': 'C(5, 2) = 10',
  };
  for (const [latex, wanted] of Object.entries(same)) assert.equal(latexToUnicode(latex), wanted, latex);
  for (const name of 'mid forall exists land lor lnot ll gg lt gt prime prod mapsto Leftarrow uparrow langle rangle vert hbar therefore because propto cong bullet setminus big Bigl'.split(' ')) assert.doesNotMatch(latexToUnicode(`a \\${name} b`), new RegExp(name), name);
});
