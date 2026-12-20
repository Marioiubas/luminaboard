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
