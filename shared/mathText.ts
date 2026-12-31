/**
 * Plain-text math → LaTeX, without AI. Used when a teacher writes or says a formula
 * ("F = μ·N", "x^(n+1) >= 0", "t = sqrt(2h/g)") so it can be typeset on the board.
 */

const LONG_WORD = /[A-Za-zΑ-Ωα-ωάέήίόύώϊϋΐΰ]{4,}/g;
/** Units and function names that are words but belong in a formula. */
const FORMULA_WORDS = /^(sqrt|frac|cdot|times|sin|cos|tan|log|lim|exp|ημ|συν|εφ|σφ|λογ|rad|mol|kelvin)$/i;

/** True for short text that reads as a formula rather than a sentence. */
export function isEquationLike(text: string): boolean {
  const s = text.trim();
  if (!s || s.length > 90 || /\n/.test(s)) return false;
  if (/\\[a-zA-Z]+/.test(s)) return true;
  if (!/[=≤≥<>^√∫∑±≈≠]|->|\bsqrt\(/.test(s)) return false;
  const words = (s.match(LONG_WORD) || []).filter((w) => !FORMULA_WORDS.test(w));
  return words.length <= 1;
}

/** Turns loosely typed math into KaTeX LaTeX; text that is already LaTeX is returned as is. */
export function plainToLatex(text: string): string {
  let s = text.trim().replace(/^\$+|\$+$/g, '').trim();
  if (/\\[a-zA-Z]+/.test(s)) return s;
  // sqrt(…) and √(…) / √x
  s = s.replace(/(?:sqrt|√)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, '\\sqrt{$1}');
  s = s.replace(/√\s*([A-Za-zΑ-Ωα-ω0-9]+)/g, '\\sqrt{$1}');
  // Grouped exponents and indices: x^(n+1) → x^{n+1}, a_(ij) → a_{ij}
  s = s.replace(/([\^_])\(([^()]+)\)/g, '$1{$2}');
  // Multi-character exponents: e^-x2 is ambiguous, so only digits and signs: 10^-3 → 10^{-3}
  s = s.replace(/\^(-?\d{2,}|-\d)/g, '^{$1}');
  s = s
    .replace(/>=|=>/g, '\\ge ')
    .replace(/<=|=</g, '\\le ')
    .replace(/!=|=\/=/g, '\\ne ')
    .replace(/->/g, '\\to ')
    .replace(/\s*[*×]\s*/g, ' \\cdot ')
    .replace(/\binfinity\b|∞/g, '\\infty ')
    .replace(/±|\+-/g, '\\pm ');
  return s.replace(/\s{2,}/g, ' ').trim();
}

/** «R1 = 6 Ω and R2 = 3 Ω»: a letter and its number, when the sentence gives it a value. Not H2O, A4, nor a program. */
function plainIndices(text: string): string {
  if (/<-|←|:=|\\\(|\b(?:print|input|def|return|import|while|var|let|const)\b/.test(text)) return text;
  const named = new Set([...text.matchAll(/(?<![\p{L}\d_$\\])([RVIEFUQCTPLmqvtxyr])([1-9]) ?[=≈]/gu)].map((m) => m[1]));
  if (!named.size) return text;
  return text.split(/(\$[^$\n]*\$)/).map((part, i) => (i % 2 ? part : part.replace(/(?<![\p{L}\d_\\])(\p{L})([1-9])(?![\p{L}\d_^{(])/gu, (all, a: string, n: string) => (named.has(a) ? `$${a}_{${n}}$` : all)))).join('');
}

/** «άρα N = w_y»: a letter with its index typed in a sentence is set as a formula. Code («a_1 <- 5») and what is a formula already stay. */
export function typedIndices(said: string): string {
  const text = plainIndices(said);
  if (!text.includes('_') || /<-|←|\\\(/.test(text)) return text;
  return text.split(/(\$[^$\n]*\$)/).map((part, i) => (i % 2 ? part : part.replace(/(?<![\p{L}\d_\\{])(\p{L})_(?:\{([\p{L}\d]{1,4})\}|([\p{L}\d]{1,3}))(?![\p{L}\d_^{(])/gu, (_m, a: string, b?: string, c?: string) => `$${a}_{${b ?? c}}$`)
    // «R_total», «v_initial», «R_ολικη»: a word for an index.
    .replace(/(?<![\p{L}\d_\\{])(\p{L})_\{?(\p{L}{4,9})\}?(?![\p{L}\d_^{(}])/gu, (_m, a: string, b: string) => `$${a}_{\\text{${b}}}$`))).join('');
}

/** «m v^2/L» typed inside a sentence: a raised two. Not in a program, where ^ is an operator, nor inside $ signs. */
export function typedPowers(said: string): string {
  // «√6⁄2» with the fraction slash is set as the root of a small fraction.
  const text = said.replace(/(√\(?[\d⁰¹²³⁴-⁹]+\)?)[⁄∕]([\d₀-₉]+)/gu, (_m, a: string, b: string) => `${a.normalize('NFKC')}/${b.normalize('NFKC')}`);
  if (!text.includes('^') || /<-|←|\\\(|(?<!\p{L})(?:ΓΡΑΨΕ|ΔΙΑΒΑΣΕ|ΑΝ|ΟΣΟ|ΓΙΑ)(?!\p{L})/u.test(text)) return text;
  return text.split(/(\$[^$\n]*\$)/).map((part, i) => (i % 2 ? part : part.replace(/(?<=[\p{L}\d)\]])\^(?:\{([-−]?\d{1,3})\}|([-−]?\d{1,3}))(?![.,]?\d|\^)/gu, (_m, a?: string, b?: string) => [...(a ?? b)!].map((c) => (/\d/.test(c) ? '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] : '⁻')).join('')))).join('');
}

/** «$a = 1, \quad b = 2$»: two formulas set as one can't be broken into lines, so each gets its own dollar signs. */
export function separateFormulas(text: string): string {
  return text.replace(/\$([^$\n]+)\$/g, (all, body: string) => {
    if (!/\\q?quad(?![a-zA-Z])/.test(body) || /\\begin|\\left/.test(body)) return all;
    const parts = [''];
    let depth = 0;
    for (const bit of body.split(/(\\q?quad(?![a-zA-Z])|\\[{}]|[{}])/)) {
      if (bit === '{') depth++;
      if (bit === '}') depth--;
      if (depth === 0 && /^\\q?quad$/.test(bit)) parts.push(''); else parts[parts.length - 1] += bit;
    }
    const own = parts.map((p) => p.replace(/^(?:\s|\\[ ,;:](?! ?$))+|(?:\s|\\[ ,;:])+$/g, '')).filter(Boolean);
    return depth || own.length < 2 ? all : own.map((p) => `$${p}$`).join(' ');
  });
}

/**
 * Greek school notation for a formula in a Greek lesson: ημ/συν/εφ/σφ for the trig functions and,
 * in kinematics (a formula with a speed in it), υ for speed and α for acceleration. Letters inside
 * \text{} and command names are left alone.
 */
/** In an English lesson: \\sin and \\cos where the AI wrote ημ and συν, also letter by letter (\\eta\\mu). */
export const toEnglishNotation = (latex: string): string => {
  const out = latex
    .replace(/\\(?:operatorname|text|mathrm)\{\s*(ημ|συν|εφ|σφ)\s*\}|\\?(?<!\p{L})(ημ|συν|εφ|σφ)(?=[^\p{L}]|[φθωαβxΦΘ]|$)/gu, (_m, a?: string, b?: string) => `${ENGLISH_TRIG[(a ?? b)!]} `)
    .replace(/\\eta\s*\\mu(?![a-zA-Z])/g, '\\sin ')
    .replace(/\\sigma\s*\\upsilon\s*\\nu(?![a-zA-Z])/g, '\\cos ');
  // «B_x = B ημφ»: the weight goes by its English letter too.
  return (out !== latex && /B_\{?[xy]/.test(out) ? out.replace(/(?<![\\a-zA-Z])B(?![a-zA-Z])/g, 'W') : out).replace(/ {2,}/g, ' ').trim();
};
const ENGLISH_TRIG: Record<string, string> = { ημ: '\\sin', συν: '\\cos', εφ: '\\tan', σφ: '\\cot' };

export function toGreekNotation(latex: string): string {
  const parts = latex.split(/(\\text\{[^}]*\}|\\mathrm\{[^}]*\}|\\operatorname\{[^}]*\})/);
  const kinematics = /(?<![\\a-zA-Z])v(?![a-zA-Z])/.test(parts.filter((_, i) => i % 2 === 0).join(' '));
  return parts
    .map((p, i) => {
      if (i % 2 === 1) return p;
      let s = p
        .replace(/\\sin(?![a-zA-Z])/g, '\\ημ')
        .replace(/\\cos(?![a-zA-Z])/g, '\\συν')
        .replace(/\\tan(?![a-zA-Z])/g, '\\εφ')
        .replace(/\\cot(?![a-zA-Z])/g, '\\σφ');
      if (kinematics) s = s.replace(/(?<![\\a-zA-Z])v(?![a-zA-Z])/g, 'υ').replace(/(?<![\\a-zA-Z])a(?![a-zA-Z])/g, 'α');
      return s;
    })
    .join('')
    // The third angle of a triangle is Γ in a Greek class: «ημ Α, ημ Β, ημ Γ».
    .replace(/(\\(?:ημ|συν|εφ|σφ)|\\operatorname\{(?:ημ|συν|εφ|σφ)\})(\^\{?2\}?)?(\s*\{?|\\hat\{|\s*\\hat\{)C(?![a-zA-Z])/g, '$1$2$3Γ');
}

/**
 * A figure named with Latin letters in Greek notes: «τρίγωνο ABC» is ΑΒΓ, and then BC is ΒΓ and the angle C is Γ
 * everywhere in them. Its sides a, b, c are then α, β, γ. Notes without such a figure stay as they are (C may be a capacity or carbon).
 */
export function greekFigures<T extends { type: string; content: string }>(blocks: T[]): T[] {
  return greekSides(greekCorners(blocks));
}

/** Changes the letters of a formula, never the names of its commands. */
const outsideCommands = (latex: string, change: (s: string) => string): string =>
  latex.split(/(\\text\{[^}]*\}|\\[a-zA-Z]+)/).map((p) => (p.startsWith('\\') && !p.startsWith('\\text{') ? p : change(p))).join('');

function greekSides<T extends { type: string; content: string }>(blocks: T[]): T[] {
  const all = blocks.map((b) => b.content).join('\n');
  if (!/(?<![\p{L}\d])[AΑ][BΒ][CΓ](?![\p{L}\d])/u.test(all) || /(?<![\p{L}\\])[αβγ](?!\p{L})|\\(?:alpha|beta|gamma)(?![a-z])/u.test(all)) return blocks;
  const sides = /(?<!\p{L})[abc]{1,3}(?!\p{L})/gu;
  const used = blocks.filter((b) => b.type === 'math').flatMap((b) => b.content.replace(/\\text\{[^}]*\}|\\[a-zA-Z]+/g, ' ').match(sides) ?? []).join('');
  if (new Set(used).size < 3) return blocks;
  const letter: Record<string, string> = { a: 'α', b: 'β', c: 'γ' };
  const swap = (s: string) => s.replace(sides, (w) => [...w].map((c) => letter[c]).join(''));
  return blocks.map((b) => ({ ...b, content: b.type === 'math' ? outsideCommands(b.content, swap) : swap(b.content) }));
}

function greekCorners<T extends { type: string; content: string }>(blocks: T[]): T[] {
  if (!blocks.some((b) => /(?<![\p{L}\d])ABCD?(?![\p{L}\d])/u.test(b.content))) return blocks;
  const four = blocks.some((b) => /(?<![\p{L}\d])ABCD(?![\p{L}\d])/u.test(b.content));
  const run = four ? /(?<![\p{L}\d\\])[A-D]{1,4}(?![\p{L}\d])/gu : /(?<![\p{L}\d\\])[A-C]{1,3}(?![\p{L}\d])/gu;
  const letter: Record<string, string> = { A: 'Α', B: 'Β', C: 'Γ', D: 'Δ' };
  return blocks.map((b) => ({
    ...b,
    content: b.type === 'math'
      ? outsideCommands(b.content, (p) => p.replace(run, (w) => [...w].map((c) => letter[c]).join('')))
      : b.content.replace(run, (w) => [...w].map((c) => letter[c]).join('')),
  }));
}

/** A label that only spells the formula out («Ολοκλήρωμα ln(x) + tan(x)») says nothing more than it: none. */
export function formulaLabel(label: string | undefined): string | undefined {
  const l = label?.trim();
  if (!l || /[=∫^√]|\p{L}\s*\([^()]*[xt][^()]*\)|(?<!\p{L})(?:ln|log|tan|sin|cos|cot|ημ|συν|εφ|σφ|dx)(?!\p{L})/u.test(l)) return undefined;
  return l;
}

/** The same formula, however it was spaced or typed: «\\int x\\,dx =» and «\\int x dx». */
export function formulaKey(latex: string): string {
  return toGreekNotation(latex)
    .replace(/\\(?:left|right|displaystyle|quad|qquad|[,;:! ])/g, '')
    .replace(/[\s{}$]/g, '')
    .replace(/=\??$/, '');
}

/**
 * «A = {1, 2, 3}»: bare braces only group in LaTeX and are not drawn, so a set would lose them. Braces that belong to a command, a power
 * or an index, and the decimal comma {,}, stay as they are.
 */
export function setBraces(latex: string): string {
  if (!latex.includes('{')) return latex;
  const braces = (s: string) => `\\{${s.trim().replace(/(\d),(?=[\d-])/g, '$1, ')}\\}`;
  return latex
    .replace(/^(\s*[A-ZΑ-Ω](?:_\{?\w+\}?)?\s*=\s*)\{((?:[^{}\\]|\\[a-zA-Z]+)+)\}(\s*)$/u, (_m, a: string, s: string, z: string) => `${a}${braces(s)}${z}`)
    .replace(/(^|[=(:,∈∉∪∩⊂⊆∖]|\\(?:in|notin|ni|cup|cap|setminus|subset|subseteq|supset|supseteq|ne|neq|equiv|colon|[,;:! ]))(\s*)\{((?:[^{}]|\{[^{}]*\})+)\}/gu, (all, a: string, gap: string, s: string) =>
      s.trim() !== ',' && /[,∈:|…]|\\(?:in|mid|vert|dots|ldots|colon)(?![a-zA-Z])/.test(s.replace(/\{,\}/g, '')) ? `${a}${gap}${braces(s)}` : all);
}

/** An exercise left open ends at "=", with the space after it empty: never "= ?" . */
export function blankAnswer(latex: string): string {
  return setBraces(latex).replace(/=\s*(?:\\(?:,|;|:|!|quad|qquad| )\s*)*(?:\?|;|\\text\{\s*[?;]\s*\}|\\ldots|\\dots|\\cdots|\\_+|_{2,}|\.{3,}|…|\\square|\\Box|\\boxed\{\s*(?:\\[a-z]+\s*)?\})\s*$/u, '=');
}
