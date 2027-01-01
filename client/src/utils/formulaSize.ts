import { latexToHtml } from './latex';

/**
 * How large KaTeX draws a formula, in its own ems, without a page to measure it on: the height is
 * the one KaTeX writes into its HTML; the width is added up from the pieces of the LaTeX.
 */

const SMALL = 0.7; // indices, exponents, \tfrac
const PLAIN_LINE = 1.24; // a row is never lower than a line of text

function heightOf(latex: string): number {
  // Lines one under the other without \begin…: each has a height of its own.
  const lines = /\\begin(?![a-zA-Z])|\\left(?![a-zA-Z])/.test(latex) ? [] : latex.split(/\\\\(?![a-zA-Z])/).filter((l) => l.trim());
  if (lines.length > 1) return lines.reduce((sum, l) => sum + heightOf(l), 0);
  let up = 0;
  let down = 0;
  for (const m of latexToHtml(latex, { display: true }).matchAll(/class="(?:katex-)?strut" style="height:([\d.]+)em;(?:\s*vertical-align:(-?[\d.]+)em;)?"/g)) {
    const below = Math.max(0, -Number(m[2] ?? 0));
    up = Math.max(up, Number(m[1]) - below);
    down = Math.max(down, below);
  }
  return Math.max(PLAIN_LINE, up + down);
}

const RELATION = /^(?:[=<>≈≤≥≠→⇒]|\\(?:leq?|geq?|neq?|approx|to|rightarrow|Rightarrow|Leftrightarrow|iff|in|equiv|sim)(?![a-zA-Z]))/;
const OPERATION = /^(?:[+−-]|\\(?:cdot|times|pm|mp|div)(?![a-zA-Z]))/;
const NAMED = /^\\(?:sin|cos|tan|cot|log|exp|max|min|ln|τοξημ|τοξσυν|ημ|συν|εφ|σφ)/;
const STACKED = /^\\(lim|sum|prod)(?![a-zA-Z])/;

function runWidth(latex: string): number {
  let s = latex;
  let w = 0;
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(s);
    if (m) s = s.slice(m[0].length);
    return m;
  };
  /** The next argument: {…}, one command or one sign. */
  const argument = (): string => {
    s = s.trimStart();
    if (s[0] !== '{') return take(/^(?:\\[A-Za-z\u0370-\u03ff]+|[^])/u)?.[0] ?? '';
    let depth = 0;
    let i = 0;
    for (; i < s.length; i++) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}' && !--depth) break;
    }
    const inside = s.slice(1, i);
    s = s.slice(i + 1);
    return inside;
  };
  /** Index and exponent stand one over the other: the wider counts. */
  const scripts = (): number => {
    let most = 0;
    while (take(/^\s*[_^]/)) most = Math.max(most, runWidth(argument()) * SMALL + 0.05);
    return most;
  };
  while (s) {
    let m: RegExpExecArray | null;
    if ((m = take(/^\\([dt]?)frac/))) w += Math.max(runWidth(argument()), runWidth(argument())) * (m[1] === 't' ? SMALL : 1) + 0.24;
    else if (take(/^\\sqrt(?:\[[^\]]*\])?/)) w += runWidth(argument()) + 0.85;
    else if ((m = take(STACKED))) w += Math.max(m[1] === 'lim' ? 1.4 : 1.45, scripts()) + 0.17;
    else if (/^[_^]/.test(s)) w += scripts();
    else if (take(/^\\(?:operatorname|text|mathrm|textbf|mathbf)\*?\s*(?=\{)/)) w += argument().length * 0.5 + 0.1;
    else if ((m = take(/^\\q?quad(?![a-zA-Z])/))) w += m[0] === '\\quad' ? 1 : 2;
    else if (take(/^\\[,;:> ]/)) w += 0.2;
    else if (take(/^\\(?:!|(?:left|right|big|Big|bigg|Bigg|vec|overline|hat|bar|displaystyle)(?![a-zA-Z])\.?)/)) w += 0;
    else if ((m = take(NAMED))) w += (m[0].length - 1) * 0.5 + 0.17;
    else if (take(RELATION)) w += 1.35;
    else if ((m = take(OPERATION))) w += m[0] === '\\cdot' ? 0.72 : 1.2;
    else if (take(/^\\(?:int|iint|oint)(?![a-zA-Z])/)) w += 0.95;
    else if (take(/^\\[A-Za-z]+/)) w += 0.62;
    else {
      const c = take(/^[^]/u)![0];
      w += /[\s{}&\\]/.test(c) ? 0 : /[()[\]|,.;:'°!]/.test(c) ? 0.36 : /[A-ZΑ-Ωmw]/u.test(c) ? 0.8 : 0.53;
    }
  }
  return w;
}

function widthOf(latex: string): number {
  const inside = latex.replace(/\\begin\{array\}\s*\{[^}]*\}|\\hline(?![a-zA-Z])|\\(?:begin|end)\{[a-z]+\*?\}/g, '');
  const rows = inside.split(/\\\\(?![a-zA-Z])/).map((row) => row.split('&').map(runWidth));
  // Lines aligned at "&" are columns: the widest of each, not the widest line.
  const columns = Math.max(...rows.map((r) => r.length));
  const sum = Array.from({ length: columns }, (_, i) => Math.max(...rows.map((r) => r[i] ?? 0))).reduce((a, b) => a + b, 0);
  const spaced = /\\begin\{(?:cases|array|[a-zA-Z]?matrix)\}/.test(latex);
  return sum + (spaced ? columns - 1 + 1.5 : 0);
}

/** The lines of a formula, without what holds them together. */
export const rowsOf = (latex: string): string[] =>
  latex.split(/\\\\(?![a-zA-Z])/).map((r) => r.replace(/\\(?:begin|end)\{[a-z]+\*?\}/g, '').replace(/&/g, '').trim()).filter(Boolean);

/** How much of the height the first line takes: a line with a fraction is taller than one without. */
export function firstRowShare(latex: string): number {
  const heights = rowsOf(latex).map((r) => heightOf(r) + 0.3);
  return heights[0] / heights.reduce((a, b) => a + b, 0);
}

const known = new Map<string, { w: number; h: number }>();

/** Asked for on every hover and every layout, so each formula is worked out once. */
export function formulaEms(latex: string): { w: number; h: number } {
  const had = known.get(latex);
  if (had) return had;
  if (known.size > 400) known.clear();
  const size = { w: widthOf(latex), h: heightOf(latex) };
  known.set(latex, size);
  return size;
}
