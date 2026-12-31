/**
 * One place for turning LaTeX into HTML, so the board, quizzes, notes, handouts and the tutor
 * all typeset formulas the same way, including the Greek conventions used in Λύκειο:
 *  - ημ, συν, εφ, σφ (with or without a backslash) are upright function names;
 *  - a decimal comma (9,8) is not followed by the space LaTeX normally puts after a comma.
 */
import katex from 'katex';
import { setBraces } from '@shared/mathText';

/** Greek function names, longest first so «τοξημ» wins over «ημ». */
const GREEK_FUNCTIONS = ['τοξεφ', 'τοξημ', 'τοξσυν', 'ημ', 'συν', 'εφ', 'σφ', 'λογ'];
const GREEK_LETTER = 'α-ωά-ώϊϋΐΰΑ-ΩΆ-Ώ';
const GREEK_FN_WITH_SLASH = new RegExp(`\\\\(${GREEK_FUNCTIONS.join('|')})(?![${GREEK_LETTER}])`, 'g');
const GREEK_FN_BARE = new RegExp(`(?<![${GREEK_LETTER}\\\\{])(${GREEK_FUNCTIONS.join('|')})(?![${GREEK_LETTER}])`, 'g');

const SUPERSCRIPTS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

/** Rewrites Greek notation into LaTeX that KaTeX understands. */
export function prepareLatex(src: string): string {
  let s = setBraces((src || '').trim());
  // \ημ x → \operatorname{ημ} x (KaTeX can't define macros with Greek names).
  s = s.replace(GREEK_FN_WITH_SLASH, (_m, fn) => `\\operatorname{${fn}}`);
  // Bare ημx outside \text{…}: typeset upright instead of as the letters η·μ.
  s = s
    .split(/(\\text\{[^}]*\}|\\operatorname\{[^}]*\}|\\mathrm\{[^}]*\})/g)
    .map((part, i) =>
      i % 2 === 1 ? part : part.replace(GREEK_FN_BARE, (_m, fn) => `\\operatorname{${fn}}`).replace(/·/g, '\\cdot ')
    )
    .join('');
  // Unicode sub/superscripts typed or spoken in: υ₀ → υ_{0}, t² → t^{2}.
  s = s.replace(/[₀-₉]+/g, (m) => `_{${[...m].map((c) => String(c.charCodeAt(0) - 0x2080)).join('')}}`);
  s = s.replace(/[⁰¹²³⁴-⁹⁻]+/g, (m) => `^{${[...m].map((c) => SUPERSCRIPTS[c] ?? '').join('')}}`);
  s = s.replace(/½/g, '\\tfrac{1}{2}').replace(/¼/g, '\\tfrac{1}{4}').replace(/¾/g, '\\tfrac{3}{4}');
  // Decimal comma: 9,8 → 9{,}8 (no extra space after the comma).
  s = s.replace(/(\d),(?=\d)/g, '$1{,}');
  return s;
}

const KATEX_OPTS = { throwOnError: false, strict: 'ignore' as const, trust: false };

/** HTML for a formula. Falls back to the escaped source if KaTeX can't parse it. */
export function latexToHtml(latex: string, opts: { display?: boolean; output?: 'html' | 'mathml' } = {}): string {
  try {
    return katex.renderToString(prepareLatex(latex), {
      ...KATEX_OPTS,
      displayMode: Boolean(opts.display),
      output: opts.output === 'mathml' ? 'mathml' : 'htmlAndMathml',
    });
  } catch {
    return escapeHtml(latex);
  }
}

/** Whether KaTeX can parse a formula (used by the formula editor). */
export function latexError(latex: string): string | null {
  if (!latex.trim()) return null;
  try {
    katex.renderToString(prepareLatex(latex), { ...KATEX_OPTS, throwOnError: true });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message.replace(/^KaTeX parse error:\s*/, '') : String(e);
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** A string that is a formula on its own, with no $ signs: "\frac{1}{2}mv^2", "x^2 + 1". */
export function looksLikeBareLatex(text: string): boolean {
  const s = text.trim();
  if (!s || s.includes('$')) return false;
  if (/\\(frac|sqrt|cdot|times|vec|Delta|alpha|beta|gamma|theta|lambda|mu|pi|omega|sum|int|lim|infty|le|ge|neq|approx|operatorname|text|left|right|overline)\b/.test(s)) return true;
  // Short expressions with a superscript or subscript and no prose.
  return s.length <= 40 && /[\^_]\{?[\w-]/.test(s) && !/[a-zA-Zα-ωΑ-Ω]{5,}\s+[a-zA-Zα-ωΑ-Ω]{4,}/.test(s);
}

export type RichSegment =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'math'; latex: string; display: boolean };

/**
 * Splits text with $…$, $$…$$, \(…\), \[…\] and **bold** into segments.
 * "$5 and $10" is not math: an opening $ must be followed by a non-space and a closing $ must
 * follow a non-space and not be followed by a digit.
 */
export function splitRichText(text: string): RichSegment[] {
  const out: RichSegment[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)|\*\*([^*\n]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'math', latex: m[1].trim(), display: true });
    else if (m[2] !== undefined) out.push({ kind: 'math', latex: m[2].trim(), display: true });
    else if (m[3] !== undefined) out.push({ kind: 'math', latex: m[3].trim(), display: false });
    else if (m[4] !== undefined) out.push({ kind: 'math', latex: m[4].trim(), display: false });
    else if (m[5] !== undefined) out.push({ kind: 'bold', text: m[5] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  if (out.length === 1 && out[0].kind === 'text' && looksLikeBareLatex(out[0].text)) {
    return [{ kind: 'math', latex: out[0].text.trim(), display: false }];
  }
  return out;
}

/** HTML string version of rich text (handouts, printouts). */
export function richTextToHtml(text: string, opts: { output?: 'html' | 'mathml' } = {}): string {
  return splitRichText(text || '')
    .map((seg) => {
      if (seg.kind === 'math') return latexToHtml(seg.latex, { display: seg.display, output: opts.output });
      if (seg.kind === 'bold') return `<strong>${escapeHtml(seg.text)}</strong>`;
      return escapeHtml(seg.text);
    })
    .join('');
}

/** Plain text with math left as readable source (exports, speech, search). */
export function richTextToPlain(text: string): string {
  return splitRichText(text || '')
    .map((seg) => (seg.kind === 'math' ? seg.latex : seg.text))
    .join('');
}
