import type { VoiceAction } from '../../shared/types';

/**
 * «Γράψε x μεγαλύτερο ή ίσο του 3», "write A is a subset of B", «γράψε ΑΒ κάθετη στη ΓΔ»: a relation said in words between
 * letters and numbers is written in signs, at once. Only when every word of it is known; anything else is for the AI.
 */
const NUM = '-?\\d+(?:[.,]\\d+)?', IS = '(?:(?:ειναι|is) )?', A = '(?:(?:το|τα|η|ο|την?|τον|the) )?';
/** A set or an element: one letter. A side or a line: up to two capitals. */
const RELATIONS: Array<[string, string, 'sets' | 'member' | 'numbers' | 'lines']> = [
  ['(?:γνησιο υποσυνολο (?:του|τησ)|a proper subset of)', '\\subset', 'sets'],
  ['(?:υποσυνολο (?:του|τησ)|(?:a )?subset of)', '\\subseteq', 'sets'],
  ['(?:ενωση(?: με)?|union(?: with)?)', '\\cup', 'sets'],
  ['(?:τομη(?: με)?|intersection(?: with)?|intersect(?:s|ed with)?)', '\\cap', 'sets'],
  ['(?:δεν ανηκει (?:στο|στη|στην)|does not belong to|not (?:in|an element of))', '\\notin', 'member'],
  ['(?:ανηκει (?:στο|στη|στην)|belongs to|an element of)', '\\in', 'member'],
  ['(?:μεγαλυτερο η ισο|greater than or equal(?: to)?)', '\\ge', 'numbers'],
  ['(?:μικροτερο η ισο|(?:less|smaller) than or equal(?: to)?)', '\\le', 'numbers'],
  ['(?:μεγαλυτερο|(?:greater|bigger|larger) than)', '>', 'numbers'],
  ['(?:μικροτερο|(?:less|smaller) than)', '<', 'numbers'],
  ['(?:διαφορο|(?:not equal|different) (?:to|from))', '\\ne', 'numbers'],
  ['(?:καθετη|καθετο|perpendicular)', '\\perp', 'lines'],
  ['(?:παραλληλη|παραλληλο|parallel)', '\\parallel', 'lines'],
];
const SIDES = {
  sets: ['\\p{L}', '\\p{L}'],
  member: [`\\p{L}|${NUM}`, '\\p{L}'],
  numbers: ['\\p{L}', `${NUM}|\\p{L}`],
  lines: ['\\p{L}{1,2}|\\p{L}\\d', '\\p{L}{1,2}|\\p{L}\\d'],
} as const;
const LINK = '(?: (?:του|τησ|απο|στο|στη|στην|με|προσ|to|with|from))?(?: (?:το|την?|τη|the))?(?: (?:συνολο|ευθεια|πλευρα|set|line|side))?';
const RULES = RELATIONS.map(([words, sign, kind]) => ({ re: new RegExp(`^${A}(?:(?:συνολο|στοιχειο|ευθεια|πλευρα|set|element|line|side) )?(${SIDES[kind][0]}) ${IS}${words}${LINK} (${SIDES[kind][1]})$`, 'u'), sign, kind }));
const ANGLE = /^(?:(?:την?|η|the) )?(?:γωνια|angle) (\p{L}|\p{L}{3}) (?:(?:ισον|ιση με|ειναι(?: ιση με)?|equals|is(?: equal to)?) )?(\d+(?:[.,]\d+)?) ?(?:μοιρεσ|μοιρων|degrees|°)$/u;
const VECTOR = /^(?:(?:το|the) )?(?:διανυσμα|vector) (\p{L}{1,2})$/u;

/** `what` as it was said, `folded` the same without accents and in small letters. */
export function saidInSigns(what: string, folded: string): VoiceAction | null {
  if (what.length !== folded.length) return null;
  const greek = /[α-ω]/u.test(folded.replace(/(?:^| )\p{L}{1,3}(?= |$)/gu, ''));
  /** The letters as they were said; a spoken «χ» is the unknown x. */
  const own = (m: RegExpExecArray, i: number, small: boolean): string => {
    const [from, to] = m.indices![i], w = what.slice(from, to);
    if (/\d/.test(w[0]) || w[0] === '-') return greek ? w.replace(/[.,]/, '{,}') : w.replace(',', '{,}');
    return small && w === 'χ' ? 'x' : w;
  };
  const write = (latex: string): VoiceAction => ({ kind: 'write_formula', text: what, latex });
  for (const { re, sign, kind } of RULES) {
    const m = new RegExp(re.source, 'du').exec(folded);
    if (!m) continue;
    const sides = [own(m, 1, true), own(m, 2, true)].map((s) => (kind !== 'lines' || s.length < 2 ? s : /\d/.test(s) ? `${s[0]}_${s[1]}` : s.toUpperCase()));
    // Sets have capital letters, said so or not.
    if (kind === 'sets') return write(`${sides[0].toUpperCase()} ${sign} ${sides[1].toUpperCase()}`);
    if (kind === 'member') return write(`${sides[0]} ${sign} ${/^[rnzqρΡ]$/i.test(sides[1]) ? `\\mathbb{${sides[1] === 'ρ' || sides[1] === 'Ρ' ? 'R' : sides[1].toUpperCase()}}` : sides[1].toUpperCase()}`);
    return write(`${sides[0]} ${sign} ${sides[1]}`);
  }
  const angle = new RegExp(ANGLE.source, 'du').exec(folded);
  if (angle) return write(`${greek ? `\\widehat{${own(angle, 1, false).toUpperCase()}}` : `\\angle ${own(angle, 1, false).toUpperCase()}`} = ${own(angle, 2, false)}^\\circ`);
  const vector = new RegExp(VECTOR.source, 'du').exec(folded);
  if (vector) return write(own(vector, 1, false).length > 1 ? `\\overrightarrow{${own(vector, 1, false).toUpperCase()}}` : `\\vec{${own(vector, 1, false)}}`);
  return null;
}
