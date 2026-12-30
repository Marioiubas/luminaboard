/**
 * Turns short LaTeX labels into plain Unicode text, for places that can't typeset math
 * (the sketch canvas). Handles what diagram labels use: vectors, sub/superscripts,
 * Greek letters, units and simple fractions. Anything unknown keeps its letters.
 */

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', vartheta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
  rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  circ: '°', degree: '°', cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤',
  ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', sim: '∼', equiv: '≡', infty: '∞', to: '→',
  rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔', perp: '⊥', parallel: '∥',
  angle: '∠', triangle: '△', partial: '∂', nabla: '∇', sum: 'Σ', int: '∫', sqrt: '√', cdots: '⋯',
  ldots: '…', dots: '…', quad: '  ', qquad: '    ', ',': ' ', ';': ' ', ':': ' ', '!': '', ' ': ' ',
  '%': '%', '$': '$', '{': '{', '}': '}', '\\': ' ', in: '∈', cup: '∪', cap: '∩', emptyset: '∅',
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan', log: 'log', ln: 'ln', max: 'max', min: 'min', lim: 'lim',
  ημ: 'ημ', συν: 'συν', εφ: 'εφ', σφ: 'σφ', left: '', right: '', displaystyle: '', ell: 'ℓ',
  mid: '|', nmid: '∤', vert: '|', lvert: '|', rvert: '|', Vert: '‖', lVert: '‖', rVert: '‖', '|': '‖', nparallel: '∦', measuredangle: '∡', square: '□',
  cong: '≅', simeq: '≃', propto: '∝', forall: '∀', exists: '∃', nexists: '∄', varnothing: '∅', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', subsetneq: '⊊',
  setminus: '∖', backslash: '∖', notin: '∉', ni: '∋', land: '∧', wedge: '∧', lor: '∨', vee: '∨', lnot: '¬', neg: '¬', oplus: '⊕', otimes: '⊗', ll: '≪', gg: '≫', lt: '<', gt: '>',
  leqslant: '≤', geqslant: '≥', prime: '′', vdots: '⋮', ddots: '⋱', hdots: '…', prod: 'Π', iint: '∬', oint: '∮', bmod: 'mod', star: '⋆', ast: '*', bullet: '•', dagger: '†',
  gets: '←', mapsto: '↦', longrightarrow: '→', longleftarrow: '←', Longrightarrow: '⇒', leftrightarrow: '↔', Leftarrow: '⇐', uparrow: '↑', downarrow: '↓', Uparrow: '⇑', Downarrow: '⇓',
  nearrow: '↗', searrow: '↘', rightleftharpoons: '⇌', leftrightharpoons: '⇌', implies: '⇒', impliedby: '⇐', iff: '⇔', Longleftrightarrow: '⇔', therefore: '∴', because: '∵',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', lbrace: '{', rbrace: '}', lbrack: '[', rbrack: ']', hbar: 'ℏ', Re: 'Re', Im: 'Im', aleph: 'ℵ',
  // «θ ≲ 10°»: the plain sign, which every font has.
  lesssim: '≤', gtrsim: '≥', approxeq: '≈', asymp: '≈', doteq: '≐', triangleq: '=', nless: '≮', ngtr: '≯', nleq: '≰', ngeq: '≱', updownarrow: '↕', longmapsto: '↦', hookrightarrow: '→',
  varpi: 'π', prec: '≺', succ: '≻', models: '⊨', vdash: '⊢', top: '⊤', bot: '⊥', ddagger: '‡', copyright: '©', pounds: '£', euro: '€', Box: '□', diamond: '◇', Diamond: '◇', triangleleft: '◁', triangleright: '▷',
  varrho: 'ρ', varsigma: 'ς', colon: ':', frown: '⌒', blacksquare: '■', checkmark: '✓', textstyle: '', scriptstyle: '', limits: '', nolimits: '', nonumber: '', notag: '',
  big: '', Big: '', bigg: '', Bigg: '', bigl: '', bigr: '', Bigl: '', Bigr: '', biggl: '', biggr: '', Biggl: '', Biggr: '', middle: '',
};

/** \not before a sign: ≠, ∉, ⊄. */
const NOT: Record<string, string> = { '=': '≠', '∈': '∉', '⊂': '⊄', '⊆': '⊈', '≡': '≢', '∥': '∦', '|': '∤', '≅': '≇', '∼': '≁', '≈': '≉', '<': '≮', '>': '≯', '≤': '≰', '≥': '≱', '∃': '∄' };
/** A mark over one letter: the mean x̄, the angle Α̂. Over three letters the angle's mark goes on its vertex: ΑΒ̂Γ. */
const OVER: Record<string, string> = { bar: '\u0304', overline: '\u0304', hat: '\u0302', widehat: '\u0302', tilde: '\u0303', widetilde: '\u0303', dot: '\u0307', ddot: '\u0308' };
const ROOT: Record<string, string> = { '2': '√', '3': '∛', '4': '∜' };
/** Commands that only dress what follows. */
const DRESS = new Set(['mathcal', 'mathsf', 'mathfrak', 'mathtt', 'mathnormal', 'bm', 'cancel', 'bcancel', 'xcancel', 'boxed', 'fbox', 'underline', 'mathop', 'mathrel', 'mathbin', 'overbrace', 'underbrace', 'emph', 'textit', 'textsf', 'texttt', 'mbox']);
/** Commands whose argument is not to be read: a space, a label. */
const SILENT = new Set(['hspace', 'vspace', 'phantom', 'hphantom', 'vphantom', 'label', 'kern']);

const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'log', 'ln', 'ημ', 'συν', 'εφ', 'σφ', 'lim']);

const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ', x: 'ˣ', '°': '°', '*': '*', '′': '′',
};
const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ',
  k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ', s: 'ₛ', t: 'ₜ', i: 'ᵢ', r: 'ᵣ', u: 'ᵤ', v: 'ᵥ', j: 'ⱼ',
  β: 'ᵦ', γ: 'ᵧ', ρ: 'ᵨ', φ: 'ᵩ', χ: 'ᵪ', κ: 'ₖ',
};

/** Reads a {group} or one token starting at i. Returns [content, nextIndex]. */
function readArg(src: string, i: number): [string, number] {
  while (src[i] === ' ') i++;
  if (src[i] === '{') {
    let depth = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) return [src.slice(i + 1, j), j + 1];
    }
    return [src.slice(i + 1), src.length];
  }
  if (src[i] === '\\') {
    const m = /^\\([A-Za-zΑ-Ωα-ωά-ώ]+|.)/.exec(src.slice(i));
    if (m) return [m[0], i + m[0].length];
  }
  return [src[i] ?? '', i + 1];
}

function script(text: string, map: Record<string, string>, mark: string): string {
  const chars = [...text];
  if (chars.length && chars.every((c) => map[c])) return chars.map((c) => map[c]).join('');
  return chars.length === 1 ? `${mark}${text}` : `${mark}(${text})`;
}

/** f(x), P(A ∩ B): one thing, no brackets around it in a fraction. x(x+1) is a product and keeps them. */
const CALL = /^[fghFGHP][′″]?\([^()]*\)$/u;
const VULGAR: Record<string, string> = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾' };
/** Something is multiplied by the fraction before it, with no sign between them. */
const GOES_ON = /^(?:\\[,;! ]|\s)*(?:[\p{L}\d(]|\\(?!cdot|times|div|pm|mp|le(?![a-z])|ge(?![a-z])|leq|geq|ne(?![a-z])|neq|approx|to(?![a-z])|right|Right|quad|qquad|in(?![a-z])|text|mathrm|sim|implies|iff|degree|circ|end|hspace|lt|gt|equiv|left|mid|notin|subset|cup|cap|land|lor|rangle|rvert|vert|Left|Long|long|leftrightarrow|propto|therefore|cong|simeq|tag|pmod|bmod)[a-zA-Z])/u;

/** A system, an aligned derivation or a matrix, on one line: «x + y = 5, x − y = 1», «(1  2; 3  4)». */
const oneLine = (latex: string): string =>
  latex.replace(/(?:\\left\s*\\?[{[(|.]\s*)?\\begin\s*\{([a-zA-Z]+)\*?\}(?:\s*\{[lcr|\s@]*\})?([\s\S]*?)\\end\s*\{\1\*?\}(?:\s*\\right\s*\\?[}\])|.])?/g, (_all, kind: string, body: string) => {
    const rows = body.split(/\\\\(?:\s*\[[^\]]*\])?/).map((r) => r.trim()).filter(Boolean);
    const [open, close] = kind === 'vmatrix' ? ['|', '|'] : kind === 'bmatrix' ? ['[', ']'] : ['(', ')'];
    if (/matrix$/.test(kind)) return `${open}${rows.map((r) => r.split('&').map((c) => c.trim()).join('\\quad ')).join('; ')}${close}`;
    // Two columns of a function in branches: «x² if x ≥ 0; −x if x < 0» keeps its branches apart.
    return kind === 'cases' && rows.every((r) => /[^\s&]\s*&\s*(?!=)[^\s&]/.test(r)) ? rows.map((r) => r.split('&').map((c) => c.trim().replace(/,$/, '')).join(', ')).join('; ') : rows.map((r) => r.replace(/\s*&\s*/g, ' ').replace(/,$/, '')).join(', ');
  });

/** LaTeX source → readable Unicode. */
export function latexToUnicode(latex: string): string {
  const src = latex.includes('\\begin') ? oneLine(latex) : latex;
  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      const m = /^\\([A-Za-zΑ-Ωα-ωά-ώ]+|.)/.exec(src.slice(i));
      const name = m ? m[1] : '';
      i += m ? m[0].length : 1;
      if (name === 'vec' || name === 'overrightarrow') {
        const [arg, next] = readArg(src, i);
        i = next;
        const inner = latexToUnicode(arg);
        // Put the arrow over the letter, before any subscript: \vec{F_1} → F⃗₁
        const k = /^[^₀-₉ₐ-ₜᵢ-ᵪⱼ_(]+/u.exec(inner)?.[0] ?? inner;
        out += `${k}\u20D7${inner.slice(k.length)}`;
      } else if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac') {
        const [a, n1] = readArg(src, i);
        const [b, n2] = readArg(src, n1);
        i = n2;
        // One term needs no brackets: F/q₀, mυ²/r, |Q|/r².
        const wrap = (t: string) => (CALL.test(t) || /^(?:[\p{L}\p{N}\u20D7.,′']|⁻(?=[¹²³⁴-⁹])|\|[\p{L}\p{N}]+\|)+$/u.test(t) ? t : `(${t})`);
        const under = latexToUnicode(b);
        // \frac{a}{bc} is a/(bc), and \frac{1}{2}g is ½g: «1/2g» could be read as either.
        const several = !CALL.test(under) && !/\\(?:text|math)/.test(b) && /^(?!\d+(?:[.,]\d+)?$)(?![Δd∂]?\p{L}[₀-₉ₐ-ₜᵢ-ᵪⱼ⁰¹²³⁴-⁹′']*$)[^/]+$/u.test(under);
        const down = several && !under.startsWith('(') ? `(${under})` : wrap(under);
        const times = GOES_ON.test(src.slice(i));
        const whole = VULGAR[`${latexToUnicode(a)}/${under}`];
        const flat = `${wrap(latexToUnicode(a))}/${down}`;
        out += times ? whole ?? `(${flat})` : flat;
      } else if (name === 'sqrt') {
        const index = /^\s*\[([^\]]*)\]/.exec(src.slice(i));
        if (index) i += index[0].length;
        const [a, next] = readArg(src, i);
        i = next;
        const inner = latexToUnicode(a), nth = index ? latexToUnicode(index[1]) : '2';
        const sign = Object.hasOwn(ROOT, nth) ? ROOT[nth] : `${script(nth, SUP, '^')}√`;
        out += inner.length > 1 && !/^\d+$/.test(inner) ? `${sign}(${inner})` : `${sign}${inner}`;
      } else if (['text', 'mathrm', 'textrm', 'mathbf', 'textbf', 'mathit', 'operatorname', 'boldsymbol', 'mathbb'].includes(name)) {
        if (src[i] === '*') i++;
        const [a, next] = readArg(src, i);
        i = next;
        out += name.startsWith('text') || name === 'operatorname' ? a : latexToUnicode(a);
      } else if (Object.hasOwn(OVER, name)) {
        const [a, next] = readArg(src, i);
        i = next;
        const inner = latexToUnicode(a), angle = OVER[name] === '\u0302' && /^\p{L}{3}$/u.test(inner);
        out += /^\p{L}(?![\p{L}\d])/u.test(inner) ? `${inner[0]}${OVER[name]}${inner.slice(1)}` : angle ? `${inner.slice(0, 2)}${OVER[name]}${inner[2]}` : inner;
      } else if (DRESS.has(name)) {
        const [a, next] = readArg(src, i);
        i = next;
        out += latexToUnicode(a);
        // \underbrace{a + a}_{n}: what stands under the brace is a remark, not a subscript.
        if (name.endsWith('brace') && /^\s*[_^]/.test(src.slice(i))) {
          const [note, after] = readArg(src, src.slice(i).search(/[_^]/) + i + 1);
          i = after;
          out += ` (${latexToUnicode(note)})`;
        }
      } else if (SILENT.has(name)) {
        i = readArg(src, i)[1];
        out += ' ';
      } else if (name === 'color' || name === 'textcolor') {
        i = readArg(src, i)[1];
      } else if (name === 'binom' || name === 'dbinom' || name === 'tbinom') {
        const [n, n1] = readArg(src, i);
        const [k, n2] = readArg(src, n1);
        i = n2;
        out += `C(${latexToUnicode(n)}, ${latexToUnicode(k)})`;
      } else if (name === 'pmod' || name === 'tag') {
        const [a, next] = readArg(src, i);
        i = next;
        out += ` (${name === 'pmod' ? 'mod ' : ''}${latexToUnicode(a)})`;
      } else if (name === 'ce') {
        const [a, next] = readArg(src, i);
        i = next;
        out += a.replace(/(?<=[\p{L})\]])\d+/gu, (d) => script(d, SUB, '_')).replace(/\^\{?(\d*[+-])\}?/g, (_m, q: string) => script(q, SUP, '^')).replace(/<=>/g, '⇌').replace(/->/g, '→');
      } else if (name === 'xrightarrow' || name === 'xleftarrow' || name === 'overset' || name === 'stackrel' || name === 'underset') {
        const under = /^\s*\[[^\]]*\]/.exec(src.slice(i));
        if (under) i += under[0].length;
        const [a, n1] = readArg(src, i);
        const [b, n2] = name.startsWith('x') ? [name === 'xleftarrow' ? '\\leftarrow' : '\\rightarrow', n1] : readArg(src, n1);
        i = n2;
        const above = latexToUnicode(a), base = latexToUnicode(b);
        // An arc over two letters, a word over an arrow, the limit's «x → 0».
        out += above === '⌒' ? (base.length === 2 ? `${base[0]}\u0361${base[1]}` : `⌒${base}`) : !above ? base : base === '→' ? ` —${above}→ ` : base === '←' ? ` ←${above}— ` : name === 'underset' ? `${base} (${above}) ` : base;
      } else if (name === 'not') {
        const [a, next] = readArg(src, i);
        i = next;
        const sign = latexToUnicode(a);
        out += Object.hasOwn(NOT, sign) ? NOT[sign] : `¬${sign}`;
      } else if ((name === 'left' || name === 'right') && /^\s*\./.test(src.slice(i))) {
        i += src.slice(i).indexOf('.') + 1;
      } else if (FUNCTIONS.has(name)) {
        // 2ab\cos\gamma is «2ab cos γ», not «2abcos γ».
        out += `${/[\p{L}\p{N}⁰¹²³⁴-⁹₀-₉)]$/u.test(out) ? ' ' : ''}${name} `;
      } else if (name in SYMBOLS) {
        out += SYMBOLS[name];
        // The space ends the command's name: \Delta U is ΔU. Before a sign it stays: \gamma = 60 is «γ = 60».
        if (/^\p{Script=Greek}$/u.test(SYMBOLS[name]) && /^ +[\p{L}\p{N}\\(]/u.test(src.slice(i)) && !/^[·×÷±∓≤≥≠≈≃≅∼≡→⇒⇔∈∉∝≪≫≐<>]/u.test(SYMBOLS[/^ +\\([A-Za-z]+)/.exec(src.slice(i))?.[1] ?? ''] ?? '')) while (src[i] === ' ') i++;
      } else {
        out += name;
      }
    } else if (ch === '^' || ch === '_') {
      const [a, next] = readArg(src, i + 1);
      i = next;
      const inner = latexToUnicode(a);
      out += ch === '^' ? script(inner, SUP, '^') : script(inner, SUB, '_');
    } else if (ch === '{' || ch === '}') {
      i++;
    } else if (ch === '~') {
      out += ' ';
      i++;
    } else {
      out += ch;
      i++;
    }
  }
  return out.replace(/(lim|max|min|sup|inf) ?_\(/g, '$1 (').replace(/ *· */g, '·').replace(/ {2,}/g, ' ').trim();
}

/** «F_(ολ)» is typed «Fολ»: a subscript in letters that Unicode has no small form for. */
export const plainSubscripts = (text: string): string => text.replace(/(?<=\p{L})(?<!log|lim|Σ)_(?:(\p{L})(?![\p{L}^])|\((\p{L}{2,8})\))/gu, (_m, one?: string, more?: string) => one ?? more ?? '');

/** Rich text with $…$ math (as used on the board) → plain Unicode text. */
export function richTextToUnicode(text: string): string {
  return (text || '')
    .replace(/\$\$([\s\S]+?)\$\$|\$([^$]+)\$|\\\(([\s\S]+?)\\\)/g, (_m, a, b, c) => latexToUnicode(a ?? b ?? c ?? ''))
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    // A power written outside a formula, too: 10^{-5}.
    .replace(/(?<=[\p{L}\d)])\^\{((?:[^{}]|\{[^{}]*\})*)\}/gu, (_m, up: string) => latexToUnicode(`^{${up}}`))
    // LaTeX's decimal comma written outside a formula.
    .replace(/(\d)\{([.,])\}(?=\d)/g, '$1$2')
    // An angle written as «37 °»: the line must not break in it. 20 °C keeps its space.
    .replace(/(\d)[ \u00a0]+°(?![ \u00a0]?[CFK](?![\p{L}\d]))/gu, '$1°');
}

/**
 * A text for an English class written with decimal commas (9{,}8): with points. 12{,}000 is a thousand's
 * comma and stays; «(3,4)» and «1,2,3» are lists.
 */
export function pointDecimals(text: string): string {
  if (!/\d\{,\}\d/.test(text)) return text;
  return text
    .replace(/(?<![\d}])([1-9]\d{0,2})\{,\}(?=\d{3}(?!\d))/g, '$1,')
    .replace(/(\d)\{,\}(?=\d)/g, '$1.')
    .replace(/(?<![\d,.(\[])(\d+),(?=\d{1,2}(?![\d,)\]]))/g, '$1.');
}
