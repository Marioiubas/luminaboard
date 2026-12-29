import { q, qAdd, qInv, qMul, qNeg, qNum, type Q } from '../../shared/math/exact';
import type { VoiceAction } from '../../shared/types';
import { leaves } from './exactWords';
import { give, type Heard } from './quickAnswers';

/**
 * Fractions, percentages and angles, worked out by the app: a decimal as a fraction, fractions added with a common
 * denominator, what percent one number is of another, a discount, which of two is larger, numbers in order, the
 * trigonometric numbers of the known angles, a division with its remainder. What is not read for certain is null.
 */
const DO = /^(?:(?:γραψ|βρ|κ[α]ν|μετατρεψ|μετετρεψ|υπολογισ|δειξ|δωσ|βαλ|γυρισ)(?:ε|εσ|εισ|τε|ειτε)|write|find|make|convert|change|turn|express|work out|calculate|compute|show|put|give|do)(?: (?:μου|μασ|τουσ|me|us))? /;
const NTHS: Array<[string, number]> = [
  ['δευτερ(?:ο|α)|μισ(?:ο|α)|half|halves', 2], ['τριτ(?:ο|α)|thirds?', 3], ['τεταρτ(?:ο|α)|quarters?|fourths?', 4], ['πεμπτ(?:ο|α)|fifths?', 5], ['εκτ(?:ο|α)|sixths?', 6],
  ['εβδομ(?:ο|α)|sevenths?', 7], ['ογδο(?:ο|α)|eighths?', 8], ['ενατ(?:ο|α)|ninths?', 9], ['δεκατ(?:ο|α)|tenths?', 10],
];
/** «Τρία τέταρτα», "two thirds", «ένα πέμπτο»: 3/4, 2/3, 1/5. */
const withFractions = (t: string) => NTHS.reduce((s, [w, n]) => s.replace(new RegExp(`(?<![\\p{L}\\d./])(\\d+|ενα|one|a) (?:${w})(?![\\p{L}\\d])`, 'gu'), (_m, k: string) => `${/\d/.test(k) ? k : 1}/${n}`), t.replace(/τοισ 100(?!\d)/g, 'τοισ εκατο'));

const NUM = '-?\\d+(?:\\.\\d+)?(?:/\\d+)?';
const read = (s: string): Q | null => {
  const m = /^(-?)(\d{1,12})(?:\.(\d{1,12}))?(?:\/(\d{1,9}))?$/.exec(s);
  if (!m || (m[3] && m[4]) || (m[4] && /^0+$/.test(m[4]))) return null;
  const v = q(BigInt(m[2] + (m[3] ?? '')), m[4] ? BigInt(m[4]) : 10n ** BigInt(m[3]?.length ?? 0));
  return m[1] ? qNeg(v) : v;
};
const comma = (s: string, el: boolean) => (el ? s.replace('.', '{,}') : s);
const frac = (n: bigint, d: bigint) => (d === 1n ? `${n}` : `${n < 0n ? '-' : ''}\\frac{${n < 0n ? -n : n}}{${d}}`);
const asFrac = (v: Q) => frac(v.n, v.d);
/** As it was said: a fraction stays as it is, also when it can be made simpler. */
const asSaid = (s: string, el: boolean) => { const m = /^(-?)(\d+)\/(\d+)$/.exec(s); return m ? `${m[1]}\\frac{${m[2]}}{${m[3]}}` : comma(s, el); };
/** Exactly, when the decimals end within `most` places; null when they do not. */
function decimal(v: Q, most = 6): string | null {
  for (let k = 0; k <= most; k++) {
    const p = 10n ** BigInt(k);
    if ((v.n * p) % v.d === 0n) { const n = (v.n * p) / v.d, s = String(n < 0n ? -n : n).padStart(k + 1, '0'); return `${n < 0n ? '-' : ''}${k ? `${s.slice(0, -k)}.${s.slice(-k)}` : s}`; }
  }
  return null;
}
const rounded = (v: Q, places: number) => String(Number(qNum(v).toFixed(places)));
/** «= 0,64» or «≈ 0,667». */
const value = (v: Q, el: boolean, places = 3) => { const d = decimal(v, 4); return d !== null ? `= ${comma(d, el)}` : `\\approx ${comma(rounded(v, places), el)}`; };
const lcm = (a: bigint, b: bigint) => { let [x, y] = [a, b]; while (y) [x, y] = [y, x % y]; return (a / x) * b; };

// ---------------------------------------------------------------- one number, written in another way

const TO = '(?:σε|στη|στην|στο|σαν|ωσ|με|as|to|into|in|using)(?: (?:μορφη|the form of))?(?: (?:εναν?|ενα|a|an|the|its))?';
const KIND = '((?:(?:αναγωγ|απλ|κοιν|simplest |simple |common |proper |lowest )\\p{L}* ?)?(?:κλασμα(?:τοσ)?|fractions?|form)|δεκαδικο(?:σ)?(?: αριθμο| μορφη)?|δεκαδικη μορφη|decimal(?: number| form)?|ποσοστο|επι τοισ εκατο|percent(?:age)?)';
const ANOTHER = new RegExp(`^(?:το |τον |the )?(?:(?:αριθμο|δεκαδικο|κλασμα|number|decimal|fraction) )?(${NUM})( ?%| τοισ εκατο| percent)?( περιοδικο(?:σ)?| (?:repeating|recurring))? ${TO} ${KIND}$`, 'u');
const ENDLESS = /(\d+)[.,](\d+)\s*(?:\.\.\.|…)/;

/** 0,333… and 0,1666…: the digits that come once, and those that repeat. */
function repeats(digits: string, all: boolean): [string, string] | null {
  if (all) return ['', digits];
  for (let start = 0; start < digits.length; start++) for (let p = 1; p * 2 <= digits.length - start; p++) {
    const tail = digits.slice(start), block = tail.slice(0, p);
    if ([...tail].every((c, i) => c === block[i % p])) return [digits.slice(0, start), block];
  }
  return null;
}

const SIMPLIFY = new RegExp(`^(?:απλοποιησ(?:ε|εισ|τε)|κανε απλοποιηση|simplify|reduce)(?: (?:μου|μασ))? (?:το |στο |the )?(?:κλασμα |fraction )?(\\d+/\\d+)$`);
const DIRECT = new RegExp(`^(?:το |τον |the )?(${NUM})( ?%| τοισ εκατο| percent)? (δεκαδικο(?: αριθμο)?|κλασμα|ποσοστο)$`);
function another(h: Heard, said_: string): VoiceAction | null {
  const t = said_.replace(SIMPLIFY, '$1 σε κλασμα').replace(DIRECT, '$1$2 σε $3');
  const endless = ENDLESS.exec(h.raw), m = ANOTHER.exec(t.replace(/(\d) ?(?:\.\.+|…)/g, '$1').replace(/(\d)\. (?=\p{L})/gu, '$1 '));
  if (!m) return null;
  const to = /κλασμα|fraction|form$/.test(m[4]) && !/decimal|δεκαδικ/.test(m[4]) ? 'fraction' : /δεκαδικ|decimal/.test(m[4]) ? 'decimal' : 'percent';
  const { el } = h, said = m[1], v = read(said);
  if (!v) return null;
  if (endless || m[3]) {
    const [whole, digits] = said.replace('-', '').split('.'), parts = digits && repeats(digits, !endless);
    if (!parts || said.startsWith('-') || m[2] || to !== 'fraction' || digits.length > 9) return null;
    const [once, block] = parts;
    if (/^0+$/.test(block) || /^9+$/.test(block)) return null;
    const top = BigInt(whole + once + block) - BigInt(whole + once), bottom = BigInt('9'.repeat(block.length) + '0'.repeat(once.length)), x = q(top, bottom);
    // Read out in words there is no line over the digits that repeat.
    const number = h.write ? `${whole}${el ? '{,}' : '.'}${once}\\overline{${block}}` : `${whole}${el ? '{,}' : '.'}${once}${block.repeat(Math.max(2, Math.ceil(3 / block.length)))}…`;
    return give(h, `${number} = \\frac{${top}}{${bottom}}${x.d === bottom ? '' : ` = ${asFrac(x)}`}`);
  }
  if (m[2]) {
    if (to === 'percent') return null;
    const x = qMul(v, q(1, 100)), start = `${asSaid(said, el)}\\%`;
    if (to === 'decimal') { const d = decimal(x); return d ? give(h, `${start} = ${comma(d, el)}`) : null; }
    return /[./]/.test(said) ? give(h, `${start} = ${asFrac(x)}`) : give(h, `${start} = \\frac{${said}}{100}${x.d === 100n ? '' : ` = ${asFrac(x)}`}`);
  }
  const isFraction = said.includes('/');
  if (to === 'percent') {
    const p = qMul(v, q(100)), d = decimal(p, 2);
    return give(h, `${asSaid(said, el)} ${d !== null ? '=' : '\\approx'} ${comma(d ?? rounded(p, 2), el)}\\%`);
  }
  if (to === 'fraction') {
    if (isFraction) { const [n, d] = said.split('/').map(BigInt); return v.d === d || !n ? null : give(h, `${asSaid(said, el)} = ${asFrac(v)}`); }
    if (!said.includes('.') || v.d === 1n) return null;
    const places = said.split('.')[1].length, n = BigInt(said.replace('.', '')), d = 10n ** BigInt(places);
    return give(h, `${comma(said, el)} = ${frac(n, d)}${v.d === d ? '' : ` = ${asFrac(v)}`}`);
  }
  return isFraction ? give(h, `${asSaid(said, el)} ${value(v, el, 4)}`) : null;
}

// ---------------------------------------------------------------- sums of fractions

const SIGNS: Array<[RegExp, string]> = [[/ (?:συν|και|plus|and) /g, ' + '], [/ (?:μειον|πλην|minus) /g, ' - '], [/ (?:επι|φορεσ|times|multiplied by) | ?[*·×] ?/g, ' * '], [/ (?:δια|divided by) | ?[÷] ?/g, ' : ']];
/** «1/3 + 1/4»: not 0,583, but 4/12 + 3/12 = 7/12. Only when it is asked, or said to be done in full. */
export function fractionSum(h: Heard, asked: boolean): VoiceAction | null {
  const full = / (?:αναλυτικα|βημα(?: |-)(?:βημα|προσ βημα)|με (?:τα )?βηματα|step by step|in full|with steps)$/;
  let t = withFractions(h.t).replace(DO, '').replace(/^(?:την πραξη|τισ πραξεισ|το αθροισμα|το αποτελεσμα(?: τησ πραξησ)?|the sum) /, '');
  const inFull = full.test(t);
  if (!asked && !inFull) return null;
  t = ` ${t.replace(full, '').replace(/ ?(?:=|ισον|equals)$/, '')} `;
  for (const [re, sign] of SIGNS) t = t.replace(re, sign);
  t = t.replace(/(?<=\d) ?([+−-]) ?(?=\d)/g, (_m, s: string) => ` ${s === '−' ? '-' : s} `).trim();
  const parts = t.split(' ');
  if (parts.length < 3 || parts.length > 9 || parts.length % 2 === 0 || !parts.some((p, i) => i % 2 === 0 && p.includes('/'))) return null;
  const terms = parts.filter((_, i) => i % 2 === 0), ops = parts.filter((_, i) => i % 2 === 1);
  if (!terms.every((s) => /^\d{1,6}(?:\/\d{1,6})?$/.test(s)) || !ops.every((o) => /^[-+*:]$/.test(o))) return null;
  const vs = terms.map(read), { el } = h;
  if (vs.some((v) => !v)) return null;
  const values = vs as Q[], ended = (n: bigint, d: bigint) => { const v = q(n, d); return `${frac(n, d)}${v.d === d ? '' : ` = ${asFrac(v)}`}`; };
  const top = (s: string) => BigInt(s.split('/')[0]), bottom = (s: string) => BigInt(s.split('/')[1] ?? 1);
  if (ops.every((o) => o === '+' || o === '-')) {
    const d = terms.map(bottom).reduce(lcm), tops = terms.map((s) => top(s) * (d / bottom(s))), sum = tops.reduce((a, n, i) => (i && ops[i - 1] === '-' ? a - n : a + n), 0n);
    const row = (f: (i: number) => string) => terms.map((_, i) => `${i ? ` ${ops[i - 1]} ` : ''}${f(i)}`).join('');
    const same = terms.every((s) => bottom(s) === d);
    return give(h, `${row((i) => asSaid(terms[i], el))} = ${same ? '' : `${row((i) => `\\frac{${tops[i]}}{${d}}`)} = `}${ended(sum, d)}`);
  }
  if (terms.length !== 2) return null;
  const [a, b] = terms, start = `${asSaid(a, el)} ${ops[0] === '*' ? '\\cdot' : el ? ':' : '\\div'} ${asSaid(b, el)}`;
  if (ops[0] === ':' && !values[1].n) return null;
  const by = ops[0] === '*' ? [top(b), bottom(b)] : [bottom(b), top(b)];
  return give(h, `${start} = ${ops[0] === ':' ? `${asSaid(a, el)} \\cdot ${frac(by[0], by[1])} = ` : ''}${ended(top(a) * by[0], bottom(a) * by[1])}`);
}

// ---------------------------------------------------------------- percentages

const N2 = '(\\d+(?:\\.\\d+)?)', OF = '(?:του|απο(?: το)?|στα|στο|προσ|of|out of|from)', P = '(?:τοισ εκατο|ποσοστο(?: τοισ εκατο)?|percent(?:age)?|%)';
const SHARE: Array<[RegExp, 1 | 2]> = [
  [new RegExp(`^(?:τι |ποσο |ποιο )?${P} (?:ειναι |αποτελει |αντιστοιχει |is |are )(?:το |τα |οι |in )?${N2} (?:\\p{L}+ )?${OF} (?:το |τα |τουσ |the )?${N2}(?: \\p{L}+)?$`, 'u'), 1],
  [new RegExp(`^(?:τι |ποσο |ποιο )?${P} ${OF} (?:το |the )?${N2} (?:ειναι |is )(?:το )?${N2}$`), 2],
  [new RegExp(`^(?:το |τα |οι )?${N2} (?:τι |ποσο |ποιο |is |are |ειναι )+(?:what )?${P} (?:ειναι |αποτελει )?${OF} (?:το |τα )?${N2}$`), 1],
  [new RegExp(`^(?:το |τα )?${N2} ${OF} (?:το |τα )?${N2} (?:σε|ωσ|σαν|as|in|to)(?: a| ενα)? ${P}$`), 1],
];
function share(h: Heard, t: string): VoiceAction | null {
  for (const [re, first] of SHARE) {
    const m = re.exec(t);
    if (!m) continue;
    const [part, whole] = first === 1 ? [m[1], m[2]] : [m[2], m[1]], a = read(part), b = read(whole);
    if (!a || !b || !b.n) return null;
    const p = qMul(qMul(a, qInv(b)), q(100)), d = decimal(p, 2);
    return give(h, `\\frac{${comma(part, h.el)}}{${comma(whole, h.el)}} \\cdot 100\\% ${d !== null ? '=' : '\\approx'} ${comma(d ?? rounded(p, 2), h.el)}\\%`);
  }
  return null;
}

const MONEY = '( ?€| ευρω| euros?)?', RATE = `${N2}(?: ?%| τοισ εκατο| percent)`;
const DOWN = 'εκπτωση|μειωση|discount|off|decrease|reduction', UP = 'αυξηση|φπα|προσαυξηση|increase|vat|tax';
const CHANGE: RegExp[] = [
  new RegExp(`^(?:αν )?(?:κατι |ενα προιον |το |τα |something |an item )?(?:(?:κανει|κοστιζει|κοστιζουν|εχει|costs?|is) )?${N2}${MONEY} (?:με|και εχει|εχει|with|at|and has)(?: a| μια)? (?:(${DOWN}|${UP}) )?${RATE}(?: (${DOWN}|${UP}))?(?: ποσο (?:κανει|κοστιζει|ειναι)(?: τωρα| τελικα)?| how much is it(?: now)?)?$`),
  new RegExp(`^(?:την? |the )?(?:(${DOWN}|${UP}) )?(?:of |τησ ταξησ του )?${RATE} (?:(${DOWN}|${UP}) )?(?:σε|στα|στο|on|of|off|επι)(?: (?:των|τα))? ${N2}${MONEY}$`),
  new RegExp(`^(αυξησ|μειωσ|increase|decrease|reduce)(?:ε|εισ|τε)? (?:το |τα |the )?${N2}${MONEY} (?:κατα|by) ${RATE}$`),
];
function change(h: Heard, t: string): VoiceAction | null {
  const a = CHANGE[0].exec(t), b = a ? null : CHANGE[1].exec(t), c = a || b ? null : CHANGE[2].exec(t);
  const [start, money, rate, word] = a ? [a[1], a[2], a[4], a[3] ?? a[5]] : b ? [b[4], b[5], b[2], b[1] ?? b[3] ?? (/ off /.test(t) ? 'off' : undefined)] : c ? [c[2], c[3], c[4], /^(?:αυξ|inc)/.test(c[1]) ? 'increase' : 'decrease'] : [];
  const v = start && read(start), r = rate && read(rate);
  if (!v || !r || !word) return null;
  const down = new RegExp(`^(?:${DOWN})$`).test(word), k = qAdd(q(1), qMul(down ? qNeg(r) : r, q(1, 100))), factor = decimal(k, 6), end = qMul(v, k), d = decimal(end, 2);
  if (!factor || k.n < 0n) return null;
  return give(h, `${comma(start!, h.el)} \\cdot \\left(1 ${down ? '-' : '+'} \\frac{${comma(rate!, h.el)}}{100}\\right) = ${comma(start!, h.el)} \\cdot ${comma(factor, h.el)} ${d !== null ? '=' : '\\approx'} ${comma(d ?? qNum(end).toFixed(2), h.el)}${money ? '\\,€' : ''}`);
}

// ---------------------------------------------------------------- which is larger, and in order

const less = (a: Q, b: Q) => a.n * b.d < b.n * a.d, equal = (a: Q, b: Q) => a.n * b.d === b.n * a.d;
const COMPARE = new RegExp(`^(?:(?:συγκριν(?:ε|εισ|τε|ετε)|compare) |(?:ποιο(?:σ)? |which (?:one )?(?:is |of these is )?|what is )?(?:ειναι )?(?:το |ο )?(?:μεγαλυτερο(?:σ)?|μικροτερο(?:σ)?|larger|bigger|greater|smaller|less)(?: κλασμα| αριθμοσ| fraction| number)? )(?:μου |μασ )?(?:το |τα |τον |the )?(?:(?:κλασμα(?:τα)?|αριθμουσ|fractions?|numbers?|αναμεσα στο|απο το|απο τα) )?(${NUM}) (?:η|με|και|or|and|with|to|ή)(?: το| τον)? (${NUM})$`);
function compare(h: Heard, t: string): VoiceAction | null {
  const m = COMPARE.exec(t), a = m && read(m[1]), b = m && read(m[2]);
  if (!m || !a || !b) return null;
  const sign = equal(a, b) ? '=' : less(a, b) ? '<' : '>', s = [m[1], m[2]].map((x) => asSaid(x, h.el));
  if (!m[1].includes('/') || !m[2].includes('/')) {
    const d = [m[1], m[2]].map((x, i) => (x.includes('/') ? value([a, b][i], h.el) : ''));
    return give(h, `${s[0]} ${d[0]}${d[0] ? '\\ ' : ''}${sign} ${s[1]} ${d[1]}`.replace(/\s+/g, ' ').trim());
  }
  const [d1, d2] = [m[1], m[2]].map((x) => BigInt(x.split('/')[1])), [n1, n2] = [m[1], m[2]].map((x) => BigInt(x.split('/')[0])), d = lcm(d1, d2);
  if (d1 === d2) return give(h, `${s[0]} ${sign} ${s[1]}`);
  return give(h, `${s[0]} = \\frac{${n1 * (d / d1)}}{${d}} ${sign} \\frac{${n2 * (d / d2)}}{${d}} = ${s[1]}`);
}

const ORDER = /(?<!\p{L})(?:αυξουσα|φθινουσα|σε σειρα|στη σειρα|απο (?:το|τον) (?:μικροτερο|μεγαλυτερο)|(?:ascending|descending|increasing|decreasing)|in order|order|sort|from (?:the )?(?:smallest|largest|biggest|lowest|highest)|ταξινομησε)(?!\p{L})/u;
const ORDER_WORDS = /(?<!\p{L})(?:αυξουσα|φθινουσα|σειρα|μικροτερο|μεγαλυτερο|προσ|ascending|descending|increasing|decreasing|order|sort|arrange|from|smallest|largest|biggest|lowest|highest|least|greatest|ταξινομησε|βαλε|γραψε|put|write|these|those|αυτουσ|αριθμουσ|αριθμοι|κλασματα|numbers|fractions|μου|μασ|προσ|και|η|ή)(?!\p{L})/gu;
function inOrder(h: Heard): VoiceAction | null {
  // A list said without «σε σειρά» around it belongs to another question.
  if (!ORDER.test(h.t)) return null;
  const t = withFractions(h.t), found = [...t.matchAll(new RegExp(`(?<![\\p{L}\\d./])${NUM}(?![\\p{L}\\d/])`, 'gu'))].map((m) => m[0]);
  if (found.length < 3 || found.length > 20 || leaves(t.replace(new RegExp(NUM, 'g'), ' '), ORDER_WORDS).length) return null;
  const all = found.map((s) => ({ s, v: read(s) }));
  if (all.some((x) => !x.v)) return null;
  const down = /φθινουσα|descending|decreasing|(?:απο|from)(?: το| τον| the)? (?:μεγαλυτερο|largest|biggest|highest|greatest)/.test(t);
  all.sort((a, b) => (equal(a.v!, b.v!) ? 0 : less(a.v!, b.v!) !== down ? -1 : 1));
  return give(h, all.map((x, i) => `${i ? ` ${equal(all[i - 1].v!, x.v!) ? '=' : down ? '>' : '<'} ` : ''}${asSaid(x.s, h.el)}`).join(''));
}

// ---------------------------------------------------------------- division with its remainder

const DIVISION = new RegExp('^(?:την? |the |a )?(?:(ευκλειδεια διαιρεση|διαιρεση|πηλικο και (?:το )?υπολοιπο|υπολοιπο|long division|division|remainder|quotient and remainder|divide)) (?:(?:τησ|την|of|for)(?: διαιρεσησ)? )?(?:του |το |when )?(\\d{1,9}) (?:δια|με|/|:|÷|by|and|divided by|is divided by)(?: το| του)? (\\d{1,6})( with (?:a )?remainder| με υπολοιπο)?$');
function division(h: Heard, t: string): VoiceAction | null {
  const m = DIVISION.exec(t.replace(/^(?:do|κανε) /, ''));
  if (!m || Number(m[3]) === 0 || (m[1] === 'divide' && !m[4])) return null;
  const [a, b] = [Number(m[2]), Number(m[3])], k = Math.floor(a / b), r = a - k * b;
  return give(h, `${a} = ${b} \\cdot ${k}${r ? ` + ${r}` : ''}`, h.el ? `Πηλίκο ${k}, υπόλοιπο ${r}` : `Quotient ${k}, remainder ${r}`);
}

// ---------------------------------------------------------------- the known angles

const FN: Array<[string, 'sin' | 'cos' | 'tan' | 'cot']> = [['συνημιτονο|συν|cosine|cos', 'cos'], ['ημιτονο|ημ|sine|sin', 'sin'], ['συνεφαπτομενη|σφ|cotangent|cot', 'cot'], ['εφαπτομενη|εφ|tangent|tan', 'tan']];
const PI = '(?:π|pi|πι)', ANGLE = `(?:(-?\\d+) ?(°|μοιρ(?:εσ|ων)|degrees?|deg)?|(-?\\d*) ?${PI}(?: ?(?:/|δια|over|:) ?(\\d+))?(?: rad(?:ians)?| ακτινι(?:α|ων))?)`;
const TRIG = new RegExp(`^(?:το |η |την |the )?(?:(${FN.map(([w]) => w).join('|')}))(?: (?:of|των|τησ γωνιασ|τησ|του|γωνιασ|τησ γωνιασ των)(?: an angle of)?)? ?${ANGLE}$`);
const name = (f: string, el: boolean) => (el ? { sin: '\\ημ', cos: '\\συν', tan: '\\εφ', cot: '\\σφ' }[f]! : `\\${f}`);
const VALUES: Record<'sin' | 'cos' | 'tan' | 'cot', Record<number, string>> = {
  sin: { 0: '0', 30: '\\frac{1}{2}', 45: '\\frac{\\sqrt{2}}{2}', 60: '\\frac{\\sqrt{3}}{2}', 90: '1' }, cos: { 0: '1', 30: '\\frac{\\sqrt{3}}{2}', 45: '\\frac{\\sqrt{2}}{2}', 60: '\\frac{1}{2}', 90: '0' },
  tan: { 0: '0', 30: '\\frac{\\sqrt{3}}{3}', 45: '1', 60: '\\sqrt{3}' }, cot: { 30: '\\sqrt{3}', 45: '1', 60: '\\frac{\\sqrt{3}}{3}', 90: '0' },
};
const piOf = (deg: number) => { const v = q(deg, 180), n = v.n < 0n ? -v.n : v.n, top = n === 1n ? '\\pi' : `${n}\\pi`; return v.n === 0n ? '0' : `${v.n < 0n ? '-' : ''}${v.d === 1n ? top : `\\frac{${top}}{${v.d}}`}`; };
function angles(h: Heard, asked: boolean): VoiceAction | null {
  const m = TRIG.exec(h.t);
  if (!m) return null;
  // «Συν 30», «γράψε ημ 30»: plus thirty, or only the words. A question, or a unit, says it is an angle.
  if (!asked && (h.write || (!m[3] && m[2] && m[1].length < 4))) return null;
  const f = FN.find(([s]) => new RegExp(`^(?:${s})$`).test(m[1]))![1], rad = m[2] === undefined;
  const deg = rad ? ((m[4] === '' || m[4] === undefined ? 1 : m[4] === '-' ? -1 : Number(m[4])) * 180) / Number(m[5] ?? 1) : Number(m[2]);
  if (!Number.isInteger(deg) || Math.abs(deg) > 3600) return null;
  const at = ((deg % 360) + 360) % 360, base = at <= 90 ? at : at <= 180 ? 180 - at : at <= 270 ? at - 180 : 360 - at;
  if (![0, 30, 45, 60, 90].includes(base)) return null;
  const minus = f === 'sin' ? at > 180 : f === 'cos' ? at > 90 && at < 270 : (at > 90 && at < 180) || at > 270;
  const angle = (d: number) => (rad ? piOf(d) : `${d}^\\circ`), left = `${name(f, h.el)} ${deg < 0 ? `(${angle(deg)})` : angle(deg)}`, v = VALUES[f][base];
  const { el } = h;
  if (v === undefined) return h.write ? give(h, `${left}\\ \\text{${h.el ? 'δεν ορίζεται' : 'is not defined'}}`) : { kind: 'answer', reply: f === 'tan' ? (el ? 'Η εφαπτομένη δεν ορίζεται σε αυτή τη γωνία.' : 'The tangent is not defined at this angle.') : el ? 'Η συνεφαπτομένη δεν ορίζεται σε αυτή τη γωνία.' : 'The cotangent is not defined at this angle.' };
  const sign = minus && v !== '0' ? '-' : '', by = deg === base || base === 0 || base === 90 ? '' : ` = ${sign}${name(f, h.el)} ${angle(base)}`;
  return give(h, `${left}${by} = ${sign}${v}`);
}

const DEGREES = new RegExp(`^(?:(?:ποσεσ μοιρεσ (?:ειναι|κανουν|εχει|αντιστοιχουν σε)|how many degrees (?:is|are|in|are there in)) (?:το |τα |η )?(-?\\d*) ?${PI}(?: ?(?:/|δια|over|:) ?(\\d+))?(?: rad(?:ians)?| ακτινια)?|(?:το |τα |the )?(-?\\d*) ?${PI}(?: ?(?:/|δια|over|:) ?(\\d+))?(?: rad(?:ians)?| ακτινια)? (?:σε|to|in|into) (?:μοιρεσ|degrees))$`);
function inDegrees(h: Heard, t: string): VoiceAction | null {
  const m = DEGREES.exec(t);
  if (!m) return null;
  const k = m[1] ?? m[3] ?? '', by = m[2] ?? m[4], n = k === '' ? 1 : k === '-' ? -1 : Number(k), v = Number(by ?? 1) && q(n * 180, Number(by ?? 1));
  if (!v || !Number.isFinite(n)) return null;
  const d = decimal(v, 3), pi = `${k === '1' ? '' : k}\\pi`, half = `${n === 1 ? '' : `${n} \\cdot `}180^\\circ`;
  return give(h, by ? `\\frac{${pi}}{${by}} = \\frac{${half}}{${by}} ${d !== null ? '=' : '\\approx'} ${comma(d ?? rounded(v, 2), h.el)}^\\circ` : `${pi} = ${half}${n === 1 ? '' : ` = ${n * 180}^\\circ`}`);
}

const RADIANS = /^(?:(?:ποσα ακτινια|ποσα rad|how many radians) (?:ειναι |κανουν |is |are |in )?(?:οι |τα )?(-?\d+) ?(?:°|μοιρεσ|degrees)|(?:τισ |οι |the )?(-?\d+) ?(?:°|μοιρεσ|degrees) (?:σε|to|in|into) (?:ακτινια|rad|radians))$/;
function inRadians(h: Heard, t: string): VoiceAction | null {
  const m = RADIANS.exec(t), d = Number(m?.[1] ?? m?.[2]);
  if (!m || !d || Math.abs(d) > 100000) return null;
  const v = q(d, 180);
  // 17° is 17π/180 and no simpler: then the number says more.
  return give(h, `${d}^\\circ = \\frac{${d}\\pi}{180}${v.d === 180n ? '' : ` = ${piOf(d)}`}\\,rad \\approx ${comma(String(Number(((d * Math.PI) / 180).toFixed(3))), h.el)}\\,rad`.replace(/\\,rad/g, h.write ? '\\,\\mathrm{rad}' : ' rad'));
}

const TRIG_TABLE = /^(?:εναν? |τον |το |τουσ |τισ |the |a )?(?:πινακα(?: με)?(?: (?:των|τουσ))? τριγωνομετρικ(?:ων|ουσ) αριθμ(?:ων|ουσ)|τριγωνομετρικ(?:ουσ|οι) αριθμ(?:ουσ|οι)|τριγωνομετρικο πινακα|(?:trigonometric|trig) (?:table|values|ratios|numbers)|table of (?:trigonometric|trig) (?:values|ratios|numbers))(?: (?:των |για |τισ |of |for |the |γνωστων |βασικων |common |known |standard |special )*(?:(?:30|45|60|και|and)[ ,]*)*(?:μοιρων|μοιρεσ|γωνιων|γωνιεσ|degrees|angles)?)?$/;
function trigTable(h: Heard, t: string): VoiceAction | null {
  if (!TRIG_TABLE.test(t)) return null;
  const at = [0, 30, 45, 60, 90], row = (f: 'sin' | 'cos' | 'tan' | 'cot') => `${name(f, h.el)}\\varphi & ${at.map((d) => VALUES[f][d] ?? '-').join(' & ')}`;
  const latex = `\\begin{array}{c|ccccc} \\varphi & ${at.map((d) => `${d}^\\circ`).join(' & ')} \\\\[4pt] \\hline ${(['sin', 'cos', 'tan', 'cot'] as const).map(row).join(' \\\\[10pt] ')} \\end{array}`;
  return { kind: 'write_formula', text: h.raw.slice(0, 200), latex, label: h.el ? 'Τριγωνομετρικοί αριθμοί' : 'Trigonometric values' };
}

/** h: the words after «βρες», «ποιο είναι»; all: the whole sentence; asked: it was put as a question. */
export function everydayAnswer(h: Heard, all: Heard, asked: boolean): VoiceAction | null {
  const said = withFractions(all.t).replace(DO, ''), rest = withFractions(h.t).replace(DO, '');
  for (const t of said === rest ? [said] : [said, rest]) {
    const found = another(h, t) ?? share(h, t) ?? change(h, t) ?? compare(h, t) ?? division(h, t) ?? inDegrees(h, t) ?? inRadians(h, t) ?? trigTable(h, t);
    if (found) return found;
  }
  return inOrder(all) ?? angles(h, asked) ?? fractionSum(h, asked);
}
