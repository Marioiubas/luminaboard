import { worked } from './cases';
import { lawful } from './laws';
import { level } from './formula';
import type { Say } from './lines';
import { matter } from './matter';
import { bits } from './bits';
import { ions } from './ions';
import { moles } from './moles';
import { plugged } from './plugged';
import { common } from './common';
import { attempt } from './truth';

const LETTERS: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', eta: 'η', theta: 'θ', vartheta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', Phi: 'Φ', omega: 'ω', Omega: 'Ω', sin: 'ημ', cos: 'συν', tan: 'εφ' };
/** The reader of photographs writes LaTeX. The rules here know 10^(-3) M, not 10^{-3}\ M. */
export function typeset(t: string): string {
  if (!/\\|\^\{|_\{/.test(t)) return t;
  let s = t.replace(/\\(?:left|right)(?![a-z])/g, '').replace(/\\[ ,;:!]/g, ' ').replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, '$1');
  for (let k = 0; k < 5; k++) s = s.replace(/\^\{([^{}]*)\}/g, (_m, a: string) => (/^(?:\d|[+-])$/.test(a.trim()) ? `^${a.trim()}` : `^(${a})`)).replace(/_\{([\p{L}\d]*)\}/gu, '_$1').replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_m, a: string, b: string) => (/^[\d.,]+$/.test(a.trim()) && /^[\d.,]+$/.test(b.trim()) ? `(${a.trim()}/${b.trim()})` : `((${a})/(${b}))`)).replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
  return s.replace(/\\(?:Right|Longright|right|longright|Leftright|leftright)arrow|\\(?:implies|iff|to)(?![a-z])/g, '⇒').replace(/\\(?:approx|simeq)(?![a-z])/g, '≈').replace(/\\(?:cdot|times)(?![a-z])/g, '·').replace(/\\([A-Za-z]+)/g, (m, w: string) => LETTERS[w] ?? m);
}

/** Mistakes that are said in words or in letters: what is conserved in a collision, what lies between two nodes, when waves add up. */
function inWords(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), plain = (t: string) => t.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase(), q = plain(raw[0]);
  let gap = NaN;
  raw.forEach((t, i) => {
    if (!i) return;
    const p = plain(t), s = level(t).replace(/\s+/g, '');
    if (/(?<!\p{L})(?:δεν|οχι|αν|αντι)(?!\p{L})/u.test(p)) return;
    if (/πλαστικ|σφηνων|συσσωματ/.test(q) && (/(?:διατηρηση|αρχη\s+διατηρησης)\s+της\s+(?:κινητικης\s+|μηχανικης\s+)?ενεργειας\s+(?:στην|κατα\s+την|για\s+την)\s+κρουση/.test(p) || /\(1\/2\)\*?m1?\*?v[01]?\^2=\(1\/2\)\*?\((?:m1?\+(?:M|m2)|(?:M|m2)\+m1?)\)\*?[Vv]\w?\^2/.test(s))) bad.set(i, ['Στην πλαστική κρούση **χάνεται** κινητική ενέργεια. Διατηρείται μόνο η ορμή: $m_1υ_1=(m_1+m_2)V$.', 'In a plastic collision kinetic energy is **lost**. Only momentum is kept: $m_1υ_1=(m_1+m_2)V$.']);
    if (/διαδοχικ\p{L}*\s+(?:δεσμ|κοιλι)\p{L}*\s+(?:του\s+στασιμου\s+)?(?:απεχουν|ειναι)|αποσταση\s+(?:μεταξυ\s+|αναμεσα\s+σε\s+)?(?:δυο\s+|των\s+)?διαδοχικ\p{L}*\s+(?:δεσμ|κοιλι)/u.test(p) && !/και\s+(?:της|η|την)?\s*(?:διπλαν|επομεν|κοιλι)/.test(p) && /(?:=|απ[εέ]χουν|ειναι|είναι)(?:d=)?λ(?![\/*\d])/u.test(s)) bad.set(i, ['Δύο διαδοχικοί δεσμοί (ή δύο κοιλίες) απέχουν $\\frac{λ}{2}$, όχι λ.', 'Two nodes next to each other (or two antinodes) are $\\frac{λ}{2}$ apart, not λ.']);
    // In step at the sources: whole wavelengths strengthen, halves cancel.
    const m = /(?:=|→)(\d+(?:\.\d+)?)\*?λ(?![\/\d])/u.exec(s);
    if (m) gap = Number(m[1]);
    const share = /Δr\/λ=(?:[^=]*=)?(\d+(?:\.\d+)?)$/.exec(s);
    if (share) gap = Number(share[1]);
    if (/πηγ/.test(q) && !/αντιθεση|διαφορα\s+φασης\s+(?:π|180)/.test(q) && Number.isFinite(gap)) {
      const whole = Math.abs(gap - Math.round(gap)) < 1e-6, half = Math.abs(gap * 2 - Math.round(gap * 2)) < 1e-6 && !whole, up = /ενισχυ/.test(p), off = /αποσβε|αναιρε|ακυρω|καταστροφικ/.test(p);
      if (up !== off && (half && up || whole && off)) bad.set(i, ['Για σύγχρονες πηγές ενίσχυση υπάρχει όταν $|r_1-r_2|=Nλ$ και απόσβεση όταν $|r_1-r_2|=(2N+1)\\frac{λ}{2}$.', 'For sources in step the waves strengthen when $|r_1-r_2|=Nλ$ and cancel when $|r_1-r_2|=(2N+1)\\frac{λ}{2}$.']);
    }
  });
  return { bad, good: new Set() };
}

/** What physics and chemistry say about the lines of a solution. `raw`: as typed, the exercise first. `good`: lines whose every formula is a law, with values that come out. */
export function science(typed: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const raw = typed.map(typeset);
  const bad = new Map<number, Say>(), good = new Set<number>();
  // «β) αν η απόσταση διπλασιαστεί»: the numbers given are not those of every line.
  const other = /διπλασι|τριπλασι|τετραπλασι|υποδιπλ|στο μισό|μεταβάλλ|αλλάζ/iu.test(raw[0]);
  for (const f of [lawful, inWords, ...(other ? [] : [worked, plugged]), matter, moles, ions, bits, common]) {
    const got = attempt(() => f(raw));
    if (!got) continue;
    for (const [i, s] of got.bad) if (!bad.has(i)) bad.set(i, s);
    for (const i of got.good) good.add(i);
  }
  for (const i of bad.keys()) good.delete(i);
  return { bad, good };
}
