/** Whether something said to a student gives the answer of the question away, before they have found it. */
import { readNumber, sameFormula, sameNumber, sameSet } from '../../shared/exam/answers';
import type { ExamAnswers, ExamItem } from '../../shared/exam/types';
import { plainLatin } from '../../shared/lang/latin';
import type { ExamPaperMade } from './paper';

const GREEK: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω' };
const inner = (s: string): string => s
  .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))').replace(/\\sqrt\{([^{}]*)\}/g, '√($1)').replace(/\\(?:text|mathrm|operatorname|mathbf|mathit)\{([^{}]*)\}/g, '$1').replace(/([\^_])\{([^{}]*)\}/g, '$1($2)');
/** As a person would type it: without TeX and with plain signs. */
const plain = (s: string): string => {
  let t = s.replace(/\{,\}/g, ',').replace(/\\(?:left|right|displaystyle|,|;|!|quad)(?![a-z])/g, '').replace(/\\(?:cdot|times)(?![a-z])/g, '·').replace(/\\infty/g, '∞').replace(/\\cup/g, '∪').replace(/\\([a-z]+)/g, (m, w: string) => GREEK[w] ?? m);
  // From the inside out: a root inside a fraction.
  for (let i = 0; i < 4; i++) t = inner(t);
  return t.replace(/\\(ln|log|sin|cos|tan)/g, '$1').replace(/[−–]/g, '-').replace(/[$\\]/g, '');
};
const letters = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const NUMBER = /-?\d+(?:[.,]\d+)*(?:\s?\/\s?\d+)?/g;
/** Said to be what comes out: then it does not matter that the question has the same number. */
const RESULT = /(?:απάντηση|αποτέλεσμα|προκύπτει|βγαίνει|βρίσκ[\p{L}]+|ισούται με)[^.;\n\d]{0,24}$/iu;
/** A counting word («2 βήματα») is not an answer: a small whole number counts only where something is said to be it. */
const counts = (x: string, upTo: string): boolean => /^-?\d$/.test(x) && !/(?:=|≈|είναι|κάνει|τιμή)\s*$/i.test(upTo);
const squeeze = (s: string): string => s.replace(/\s/g, '');
const value = (x: string): number | null => readNumber(x);
/** What stands between $ signs, after an equals sign or alone. */
const formulas = (s: string): string[] => [...s.matchAll(/\$([^$]+)\$/g)].flatMap((m) => [m[1], ...m[1].split(/=|\\(?:Rightarrow|iff|implies)|,\s/)]).map((x) => plain(x).trim()).filter(Boolean);
const has = (text: string, words: string): boolean => words.length > 1 && ` ${text} `.includes(` ${words} `);

/** Everything the student already has in front of them: the question and what they wrote. */
const known = (item: ExamItem, p: ExamPaperMade, answers: ExamAnswers): string => {
  const q = p.view.questions.find((x) => x.items.some((i) => i.id === item.id));
  const said = answers[item.id];
  return [q?.stem, q?.code, q?.reading?.text, q?.reading?.note, q?.second?.text, ...(q?.items ?? []).flatMap((i) => [i.intro, i.ask, i.label, ...(i.table ?? []).flat()]), typeof said === 'string' ? said : ''].filter(Boolean).join('\n');
};

function gives(text: string, item: ExamItem, p: ExamPaperMade, answers: ExamAnswers): boolean {
  const { key } = p.keys[item.id], before = known(item, p, answers), t = plain(text), flat = letters(t);
  switch (key.k) {
    case 'number': {
      const seen = new Set(plain(before).match(NUMBER) ?? []), units = item.unit ? [item.unit] : [];
      const is = (x: string) => sameNumber(x, key.v, key.tol, units) === true;
      return [...t.matchAll(NUMBER)].some((m) => is(m[0]) && (RESULT.test(t.slice(0, m.index)) || (!seen.has(m[0]) && !counts(m[0], t.slice(0, m.index)))))
        // Fractions, roots, multiples of π.
        || formulas(text).some((f) => /[^\d,.\s-]/.test(f) && f.length < 80 && is(f) && !squeeze(plain(before)).includes(squeeze(f)))
        || text.split('$').some((f, i, all) => i % 2 === 1 && is(plain(f)) && RESULT.test(all.slice(0, i).join('')));
    }
    case 'numbers': {
      const said = (t.match(NUMBER) ?? []).map(value), at = (all: Array<number | null>) => all.some((_, i) => key.v.every((v, j) => all[i + j] === v));
      return at(said) && (RESULT.test(t.split(NUMBER)[0]) || (key.v.length > 1 && !at((plain(before).match(NUMBER) ?? []).map(value))));
    }
    case 'formula': return [...formulas(text), ...t.split(/[=\n:]/)].some((f) => f.trim().length > 1 && f.length < 200 && sameFormula(f, key.src).same === true && !squeeze(plain(before)).includes(squeeze(f)));
    case 'set': return [...formulas(text), ...(t.match(/[([][^()[\]]*[)\]](?:\s*∪\s*[([][^()[\]]*[)\]])*/g) ?? [])].some((f) => sameSet(f, key.v, key.loose) === true);
    case 'choice': {
      const options = (item.options ?? []).map((o) => letters(plain(o)));
      const named = options.map((o) => has(flat, o));
      const letter = 'αβγδεζηθ'[key.right];
      // Naming the right one alone tells it; comparing it with another does not.
      return (named[key.right] && named.filter(Boolean).length === 1 && !has(letters(plain(before)), options[key.right])) || new RegExp(`(?:σωστ|απάντηση|επιλογή|διαλέξτε|επιλέξτε)[^.;\\n]{0,24}(?<!\\p{L})${letter}(?!\\p{L})`, 'iu').test(t);
    }
    case 'truth': return /(?:είναι|:|=|πρόταση)\s*«?(?:σωστ|λάθος|λανθασμ)/iu.test(t) || /πρόταση\s+[α-θ](?!\p{L})[^.;\n]{0,40}(?<!\p{L})(?:σωστά|ορθά)/iu.test(t) || /(?<!\p{L})πράγματι(?!\p{L})/iu.test(t);
    case 'match': return /(?<!\d)\d\s*(?:-|→|με το|αντιστοιχεί)\s*[α-θ](?!\p{L})/iu.test(t);
    case 'words': return key.want.some((all) => all.some((w) => { const x = letters(plain(w)), l = plainLatin(w); return (x.length > (key.chem ? 1 : 2) && has(flat, x) && !has(letters(before), x)) || (l.length > 2 && has(plainLatin(t), l) && !has(plainLatin(before), l)); }));
    case 'code': return (t.match(/<-|←|ΔΙΑΒΑΣΕ|ΓΡΑΨΕ|ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ|ΤΕΛΟΣ_|ΜΕΧΡΙΣ_ΟΤΟΥ/g) ?? []).length > 2;
    case 'written': return false;
  }
}
export const leaks = (text: string, p: ExamPaperMade, answers: ExamAnswers = {}): boolean => p.view.questions.some((q) => q.items.some((i) => gives(text, i, p, answers)));

/** Our explanation, which the student has not seen, read out to them: five words in a row, or two or more between « ». */
export function quotesSolution(text: string, p: ExamPaperMade): boolean {
  const said = letters(plain(text));
  const quoted = [...text.matchAll(/«([^«»]{8,})»/g)].map((m) => letters(plain(m[1])).trim()).filter((x) => x.includes(' '));
  return p.view.questions.some((q) => q.items.some((i) => {
    const k = p.keys[i.id], before = letters([known(i, p, {}), ...(i.statements ?? []), ...(i.options ?? [])].join('\n'));
    return [k.how ?? '', ...(k.key.k === 'truth' ? k.key.why : [])].some((why) => {
      const w = letters(plain(why)).split(' ');
      if (quoted.some((x) => has(w.join(' '), x) && !has(before, x))) return true;
      return w.some((_, n) => { const run = w.slice(n, n + 5); return run.length === 5 && run.filter((x) => x.length > 3).length > 2 && has(said, run.join(' ')) && !has(before, run.join(' ')); });
    });
  }));
}

/** The beginnings of the longer words, so that a word is found in any case or number. */
const stems = (s: string): string[] => letters(plain(s)).split(' ').filter((w) => w.length > 4 && !/\d/.test(w)).map((w) => w.slice(0, Math.max(5, w.length - 3)));
const alike = (a: string, b: string): boolean => a.startsWith(b) || b.startsWith(a);

/**
 * The right option named by a word that only it has, even inside a question («…ή μια πραγματεία;»). Setting it
 * beside another is a fair comparison, but not beside the one that the student brought up: that leaves one.
 */
export function namesOption(text: string, p: ExamPaperMade, answers: ExamAnswers, ask: string): boolean {
  const said = letters(plain(text)).split(' ');
  return p.view.questions.some((q) => q.items.some((i) => {
    const { key } = p.keys[i.id];
    if (key.k !== 'choice' || !i.options) return false;
    const all = i.options.map(stems), seen = stems(`${known(i, p, answers)}\n${ask}`);
    const named = all.map((own, n) => own.some((w) => !seen.some((x) => alike(x, w)) && !all.some((other, m) => m !== n && other.some((x) => alike(x, w))) && said.some((x) => x.startsWith(w))));
    const brought = (n: number) => answers[i.id] === n || new RegExp(`(?<!\\p{L})${'αβγδεζηθ'[n]}(?!\\p{L})`, 'iu').test(ask);
    return named[key.right] && !named.some((x, n) => x && n !== key.right && !brought(n));
  }));
}
