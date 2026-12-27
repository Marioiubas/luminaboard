import type { StepCheck, StepLine } from './steps';
import { parseMath, variablesIn, type Node } from './equivalence';
import { fill } from './numbers';
import { numberOf } from './study';

/**
 * «Not the same as the line above» is a mistake only when the line claims to come from it. A tangent, a second case
 * or a new quantity is a new beginning: there the honest word is «not checked».
 */

const MISMATCH = /^(?:Αυτή η γραμμή δεν (?:προκύπτει από την προηγούμενη|είναι ίση με την προηγούμενη)|Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης|Αυτός ο τύπος δεν προκύπτει από τον αρχικό|This line (?:does not follow from|is not equal to) the (?:one before|line before|previous)|This equation is not the same as|This formula does not follow from)/;

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');
/** Words that carry the same thing on: «άρα», «δηλαδή», «ισοδύναμα», and what is done to both sides. */
const SAME = /^(?:αρα|επομενωσ|συνεπωσ|οποτε|δηλ|δηλαδη|ητοι|ισοδυναμα|τελικα|λοιπον|αλλιωσ|διοτι|επειδη|γιατι|αφου|ετσι|εχω|εχουμε|ειναι|προκυπτει|βρισκω|βρισκουμε|παιρνω|παιρνουμε|γινεται|γραφεται|γραφω|λυνω|λυνουμε|λυση|λυσεισ|λυσω|λυθει|λυσε|εξισωση|ανισωση|ριζα|ριζεσ|πρεπει|περιορισμοσ|περιορισμοι|περιορισμο|αδυνατη|αοριστη|ταυτοτητα|ισχυει|παντα|εχει|εχουν|καμια|κανενα|δεν|πραγματικη|πραγματικεσ|μοναδικη|διπλη|ισουται|ισο|ιση|κρατω|βαση|βασεισ|ιδιεσ|ιδια|συγκρινω|συγκρινουμε|εκθετεσ|εκθετη|γνησιωσ|αυξουσα|φθινουσα|συναρτηση|λογαριθμουσ|λογαριθμιζω|ορισμο|πρωτη|δευτερη|προσ|συστημα|αντικατασταση|αντικαθιστω|δεκτο|δεκτη|δεκτεσ|απορριπτεται|δεκτο|μονο|και|των|την|τον|τησ|του|τισ|τουσ|στα|στο|στη|στην|στον|στουσ|στισ|ειτε|που|απο|για|καθε|μελη|μελοσ|μελουσ|οροι|ορουσ|ορο|πραξεισ|γνωστουσ|αγνωστουσ|δυο|τωρα|μετα|πρωτα|παλι|ημ|συν|εφ|σφ|κοινο|παραγοντα|παρονομαστη|παρονομαστεσ|αριθμητη|συζυγη|παρασταση|τετραγωνο|τετραγωνα|τετραγωνων|επιμεριστικη|ταυτοτητα|ιδιοτητα|κανω|κανουμε|βγαζω|φερνω|μεταφερω|μεταφορα|ομωνυμα|αναγωγη|ομοιων|χωριζω|διαιρω|διαιρουμε|πολλαπλασιαζω|πολλαπλασιαζουμε|προσθετω|αφαιρω|υψωνω|υψωνουμε|παραγοντοποιω|παραγοντοποιηση|συμπληρωνω|απλοποιω|απλοποιουμε|απαλειφω|διωχνω|αλλαζω|αλλαζει|φορα|αρνητικο|προσημο|the|and|then|therefore|hence|thus|that|this|for|both|sides|side|gives|which|multiply|divide|add|subtract|expand|factor|simplify|square|solve|must|only|common|terms|term|with)$/;
const MATHS = /\\[a-z]+|(?<!\p{L})(?:sin|cos|tan|cot|log|ln|lim|sqrt|frac|dx|pi|ημ|συν|εφ|σφ|λογ)(?!\p{L}{2})/giu;
const VALUE = /(?<!\p{L})[fghPQ]\s*['’′]*\s*\(/u;
/** A case of its own: «Αν x < −1: …». */
const CASE = /^\s*(?:για|αν|οταν|for|if|when)(?!\p{L}).*[<>≤≥=∈].*[:,]|^\s*(?:\d\s*η|[αβγ]|i{1,3})\s*[):]\s*\S/u;
const left = (t: string) => t.split(/[=≈]/)[0].replace(/\s/g, '');
/** Words in the line that may begin something else. */
const opens = (t: string): boolean => {
  if (/^\s*=/.test(t)) return false;
  if (/^\s*(?:για|αν|εστω|for|if|let|when)(?!\p{L})/iu.test(plain(t))) return true;
  return plain(t.replace(MATHS, ' ')).split(/[^\p{L}]+/u).some((w) => w.length > 2 && !SAME.test(w));
};

const num = (v: number): Node => (v < 0 ? { k: 'neg', a: num(-v) } : { k: 'num', n: BigInt(Math.round(v * 1e9)), d: 1000000000n });
const bare_ = (t: string) => t.replace(/^\s*[^=:]*\p{L}{2,}[^=:]*:\s*(?=\S)/u, '').replace(/\s*\(\s*\d\s*\)\s*$/, '').replace(/^.*(?:⇔|=>|⇒)/, '').replace(/^\s*(?:άρα|οπότε|δηλαδή|so|hence)\s+/iu, '').trim();
/** 4α − 2β = 2 as the numbers 4, −2, 2: an equation of the first degree in two letters. */
const flat = (t: string): { names: string; by: number[] } | null => {
  try {
    const s = bare_(t).split('=');
    if (s.length !== 2) return null;
    const [l, r] = s.map((q) => parseMath(q)), vs = [...variablesIn(r, variablesIn(l))].sort();
    if (vs.length !== 2) return null;
    const at = (p: number, q: number) => { const by = new Map([[vs[0], num(p)], [vs[1], num(q)]]); return numberOf(fill(l, by), 0) - numberOf(fill(r, by), 0); };
    const c = at(0, 0), a = at(1, 0) - c, b = at(0, 1) - c;
    return Math.abs(at(3, 5) - 3 * a - 5 * b - c) < 1e-6 && a && b ? { names: vs.join(), by: [a, b, c] } : null;
  } catch { return null; }
};
/** Two equations with the same letters where nothing is alike: another condition, and no slip in copying the first. */
const another = (a: string, b: string): boolean => {
  const [p, q] = [flat(a), flat(b)];
  if (!p || !q || p.names !== q.names) return false;
  return [0, 1, 2].every((i) => { const k = q.by[i] / p.by[i]; return ![0, 1, 2].some((j) => j !== i && Math.abs(q.by[j] - k * p.by[j]) < 1e-6) ; });
};
/** συνω = −4/5 after συν²ω = 16/25: one of the two values, and the quadrant says which. */
const oneOfTwo = (a: string, b: string): boolean => {
  const read = (t: string) => { const m = /^(?:.*(?:άρα|οπότε|δηλαδή|so)\s+)?\\?(ημ|συν|εφ|σφ|sin|cos|tan|cot)\s*(\^\s*\{?2\}?|²)?\s*\(?\s*([α-ωa-z])\s*\)?\s*=\s*(.+)$/iu.exec(t.trim()); return m ? { of: `${m[1]} ${m[3]}`, two: Boolean(m[2]), v: m[4] } : null; };
  const [p, q] = [read(a), read(b)], value = (s: string) => { try { return numberOf(parseMath(s), 0); } catch { return NaN; } };
  if (!p || !q || p.of !== q.of || q.two) return false;
  const v = value(q.v);
  if (p.two) return Math.abs(value(p.v.split('=').pop()!) - v * v) < 1e-6;
  const both = p.v.split(/\s+(?:ή|η|or)\s+/u).map((s) => value(s.split('=').pop()!));
  return both.length === 2 && both.some((z) => Math.abs(z - v) < 1e-6) && Math.abs(both[0] + both[1]) < 1e-6;
};
/** f(2) = 7 > 0: a value of its own. */
const OWN = /^\s*(?:(?:και|επίσης|ακόμη|ακόμα|and|also)\s+)?([fghPQ]\s*\(\s*-?\s*[\d.,/√()]+\s*\))\s*=/iu;
/** y − 1 = −3/4(x − 5): a line written from a point and a slope. */
const POINT = /(?<!\p{L})y\s*[-−+]\s*[^=]+=\s*[^=]*\(?\s*x\s*[-−+][^=]*\)\s*$|(?<!\p{L})y\s*[-−+]\s*[^=xy]+=\s*[^=]*\(\s*x\s*[-−+][^=]*\)/u;

const lettersOf = (t: string) => { try { return new Set(bare_(t).split(/[=<>≤≥]+/).filter((q) => q.trim()).flatMap((q) => [...variablesIn(parseMath(q))])); } catch { return null; } };
/** x > 2, or x = 3: solved. What comes next and still has to be solved is something else. */
const DONE = /^\s*(?:\p{L}{2,}\s+)*(?:-?[\d.,/]+\s*(?:<=?|≤)\s*)?[xyλt]\s*(?:<=|>=|[<>≤≥])\s*-?[\d.,/√()]+(?:\s*(?:και|ή|η|,)\s*[xyλt]\s*(?:<=|>=|[<>≤≥])\s*-?[\d.,/√()]+)*\s*$/u;
/** y − 2 = √(x − 1) and (y − 2)² = x − 1: both sides squared. */
const squared = (a: string, b: string): boolean => {
  try {
    const [p, q] = [a, b].map((t) => bare_(t.split(/,\s*(?=\p{L}{3})/u)[0]).split('=').map((s) => parseMath(s)));
    if (p.length !== 2 || q.length !== 2) return false;
    const vs = [...p, ...q].reduce((s, n) => variablesIn(n, s), new Set<string>());
    let seen = 0;
    for (const s of [2.3, 5.7, 9.1, 13.3]) { const by = new Map([...vs].map((v, i) => [v, num(s + i * 1.7)])), v = [...p, ...q].map((n) => numberOf(fill(n, by), 0)); if (!v.every(Number.isFinite)) continue; seen++; if (Math.abs(v[0] ** 2 - v[2]) > 1e-6 * Math.max(1, v[2]) || Math.abs(v[1] ** 2 - v[3]) > 1e-6 * Math.max(1, v[3])) return false; }
    return seen > 1;
  } catch { return false; }
};

/** Mistakes that rest only on «not the same as the line above», where nothing says that it should be, are taken back. */
export function sober(check: StepCheck, lang: 'el' | 'en', only = false): StepCheck {
  if (check.first === null) return check;
  let taken = false, wrong = false;
  const defined = check.lines.some((l) => /(?<!\p{L})[fghPQ]\s*\(\s*x\s*\)\s*=/u.test(l.text));
  const vectors = check.lines.some((l) => /διαν[υύ]σμ|vector|\\vec|\\overrightarrow|\|[α-ωa-z]\|\s*[·*]?\s*\|[α-ωa-z]\|/iu.test(l.text));
  const lines: StepLine[] = [];
  for (const l of check.lines) {
    if (l.status !== 'wrong') { lines.push(l.status === 'follows' && !wrong ? { ...l, status: 'ok' } : l); continue; }
    // |α − 2β|² of vectors is not a product of letters, nor is f(3 + h). P(−2) = −36 gives an equation of its own.
    const p = lines[lines.length - 1];
    if ((only || defined && VALUE.test(l.text) && /^(?:Αυτός ο τύπος|This formula)/.test(l.say ?? '')) && MISMATCH.test(l.say ?? '') && (vectors && /\|/.test(l.text) || defined && VALUE.test(l.text) || p?.status === 'note' && VALUE.test(p.text) || /ίδιες λύσεις|same solutions/.test(l.say ?? '') && /^(?:ημ|συν|εφ|σφ|\\?(?:sin|cos|tan|cot|ln|log)).*x/.test(left(l.text)) && lines.some((z) => left(z.text) === left(l.text) && z.text !== l.text))) { taken = true; lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.' }); continue; }
    const above = [...lines].reverse().find((z) => z.status !== 'note' || /=/.test(z.text))?.text ?? '';
    if (/^(?:Χάθηκε λύση|A solution was lost)|προκύπτει|does not follow|follow from/.test(l.say ?? '') && oneOfTwo(above, l.text)) { taken = true; lines.push({ line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Από τις δύο τιμές κρατήσατε τη μία: γράψτε γιατί (π.χ. από το τεταρτημόριο).' : 'You kept one of the two values: write why (for example, from the quadrant).' }); continue; }
    // Two or more values where there are infinitely many: the exercise must have asked for an interval.
    if (/^(?:Χάθηκε λύση|A solution was lost)/.test(l.say ?? '') && /(?:ημ|συν|εφ|σφ|sin|cos|tan|[κk]π)/.test(`${above} ${lines.map((z) => z.text).join(' ')}`) && !/[κkν]\s*π|\d[κkν]π/.test(l.text) && (l.text.match(/x\s*=/g) ?? []).length > 1 && !check.lines.some((z) => /[[(][^[\]()]*[,;][^[\]()]*[\])]/.test(z.text))) { taken = true; lines.push({ line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Η εξίσωση έχει άπειρες λύσεις. Αν η άσκηση ζητά ένα διάστημα, γράψτε το.' : 'The equation has infinitely many solutions. If the exercise asks for an interval, write it.' }); continue; }
    if (MISMATCH.test(l.say ?? '') && !/^\s*=/.test(l.text) && squared(above, l.text)) { taken = true; lines.push({ line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Υψώσατε στο τετράγωνο: ισχύει ισοδυναμία μόνο αν τα δύο μέλη έχουν το ίδιο πρόσημο.' : 'You squared both sides: that is reversible only where both sides have the same sign.' }); continue; }
    // x = −p/2 = −2, with p = 4 found above.
    if (/^(?:Οι πράξεις μέσα στη γραμμή δεν συμφωνούν: το|The sums inside this line do not agree: \$)/.test(l.say ?? '') && l.text.split('=').length > 2) {
      const by = new Map(lines.flatMap((z) => { const m = /(?:^|[\s,;])([a-zα-ω])\s*=\s*(-?\d+(?:[.,/]\d+)?)\s*(?:$|[,;.(])/u.exec(z.text); try { return m ? [[m[1], parseMath(m[2])] as const] : []; } catch { return []; } }));
      const v = l.text.replace(/^[^=]*:/, '').split('=').slice(1).map((s) => { try { const n = fill(parseMath(s), by); return variablesIn(n).size ? NaN : numberOf(n, 0); } catch { return NaN; } });
      if (by.size && v.every((z) => Math.abs(z - v[0]) < 1e-9)) { taken = true; lines.push({ line: l.line, text: l.text, status: wrong ? 'follows' : 'ok' }); continue; }
    }
    const f = OWN.exec(l.text), [la, lb] = [lettersOf(above), lettersOf(l.text)];
    // lim (f(x) − x) and then the formula of f in its place.
    if (MISMATCH.test(l.say ?? '') && /lim/.test(above) && /lim/.test(l.text) && /(?<!\p{L})[fgh]\s*\(\s*x\s*\)/u.test(above) && !/(?<!\p{L})[fgh]\s*\(\s*x\s*\)/u.test(l.text)) { taken = true; lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.' }); continue; }
    const newer = MISMATCH.test(l.say ?? '') && !/^\s*=/.test(l.text) && !l.slip && (
      lines.find((z) => z.status !== 'note')?.text === above && DONE.test(above) && !DONE.test(l.text) && !/^\s*(?:\p{L}{2,}\s+)*[xyλt]\s*[=∈]/u.test(l.text)
      || /^(?:Αυτή η εξίσωση|This equation)/.test(l.say ?? '') && la && lb && lb.size > 0 && la.size > lb.size
      || /^\s*(?:\p{L}+\s+)?(?:ημ|συν|εφ|σφ|sin|cos|tan|cot)\s*[α-ωa-z]\s*=/u.test(l.text) && !lines.some((z) => z.text.replace(/\s/g, '').includes(left(l.text).replace(/^(?:άρα|οπότε)/, '')))
      || /για\s+\p{L}\s*=.*για\s+\p{L}\s*=/u.test(l.text)
      || !defined && /^\s*(?:άρα\s+)?[fghPQ]\s*\([^()]*\)\s*=\s*[fghPQ]\s*\([^()]*\)\s*$/u.test(l.text));
    if (newer || /^\s*=/.test(l.text) && /=\s*0\s*$/.test(above) && MISMATCH.test(l.say ?? '') && lb && lb.size > 0 && !/=/.test(l.text.replace(/^\s*=/, ''))) { taken = true; lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Μία περίπτωση, ή κάτι νέο: δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'One case, or something new: I cannot check this line with certainty.' }); continue; }
    if ((MISMATCH.test(l.say ?? '') || /δεν ισχύει για τη λύση του συστήματος|does not hold for the solution of the system/.test(l.say ?? '')) && (!l.slip || POINT.test(l.text) && !POINT.test(above)) && !/^\s*=/.test(l.text) && (another(above, l.text) || above.split(/\s+(?:ή|η|or)\s+/u).slice(0, 4).some((z, _i, all) => all.length > 1 && z.replace(/\s/g, '') === l.text.replace(/\s/g, '') && /y|t/.test(z)) || f && !above.includes(f[1]) || POINT.test(l.text) && !POINT.test(above) || /\(\s*\d\s*\)\s*$/.test(above) && MISMATCH.test(l.say ?? '') && !SAME.test(plain(l.text).trim().split(/[^\p{L}]/u)[0] || '-'))) {
      taken = true; lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Μία περίπτωση, ή κάτι νέο: δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'One case, or something new: I cannot check this line with certainty.' }); continue;
    }
    const own = /^(?:Αυτή η γραμμή δεν είναι ίση|This line is not equal)/.test(l.say ?? '') && /[=≈]/.test(l.text) && !/^\s*=/.test(l.text) && left(l.text) !== left([...lines].reverse().find((q) => q.status !== 'note')?.text ?? '');
    // «Αν x < −1: …», «ημx = 1/2» after «ημx = 1»: one case, or another equation.
    // «για λ = −1: x² − 2x + 1 = 0»: the exercise again, with a number for its parameter.
    const valued = MISMATCH.test(l.say ?? '') && /^\s*(?:για|αν|for|if)\s+[λμαβκm]\s*=\s*[-\d./,√]+\s*[:,]/iu.test(l.text);
    if (valued || !only && !/^\s*=/.test(l.text) && (own || CASE.test(plain(l.text)) && /^(?:Χάθηκε λύση|A solution was lost)/.test(l.say ?? ''))) { taken = true; lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Μία περίπτωση, ή κάτι νέο: δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'One case, or something new: I cannot check this line with certainty.' }); continue; }
    if (!only && !l.slip && MISMATCH.test(l.say ?? '') && !/^\s*=/.test(l.text)) {
      let i = lines.length - 1, between = false;
      for (; i >= 0 && lines[i].status === 'note'; i--) between ||= VALUE.test(lines[i].text) || opens(lines[i].text.replace(/^\s*για(?!\p{L})/iu, ''));
      if (between || opens(l.text) || i < 0 || lines[i].status === 'unsure') {
        taken = true;
        lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Δεν προκύπτει από την προηγούμενη γραμμή. Αν ξεκινάτε κάτι νέο εδώ, ελέγξτε το εσείς· αλλιώς δείτε την ξανά.' : 'It does not follow from the line before. If something new starts here, check it yourself; otherwise look at it again.' });
        continue;
      }
    }
    wrong = true;
    lines.push(l);
  }
  if (!taken) return check;
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...check, lines, first, end: first === null && check.end === 'wrong' ? 'unknown' : check.end };
}

const ANGLE = /^\s*(?:\\)?(?:ω|θ|φ|omega|theta|varphi|phi)\s*=\s*(?:\d*\s*\\?(?:π|pi)\s*\/\s*\d+|\\frac\s*\{\d*\s*(?:π|\\pi)\s*\}\s*\{\d+\})\s*$/u;
/** «εφω = 1 ⇔ ω = π/4»: the letter of an angle, with one value that an angle of a figure can have. Asked about, not called wrong. */
export function angles(check: StepCheck, lang: 'el' | 'en'): StepCheck {
  const at = (l: StepLine) => l.status === 'wrong' && /^(?:Χάθηκε λύση|A solution was lost)/.test(l.say ?? '') && ANGLE.test(l.text.replace(/\$/g, ''));
  if (!check.lines.some(at)) return check;
  const lines = check.lines.map((l): StepLine => at(l) ? { line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Σωστό για οξεία γωνία, ή αν η άσκηση δίνει διάστημα: γράψτε το. Αλλιώς η εξίσωση έχει και άλλες λύσεις.' : 'Right for an acute angle, or if the exercise gives an interval: say so. Otherwise the equation has more solutions.' } : l);
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...check, lines, first, end: first === null && check.end === 'wrong' ? 'unknown' : check.end };
}

/** What a line that was only noted may be without anything having been left unjudged: a choice, a condition, what is given. */
const SETS = /^\s*(?:θετω|εστω|πρεπει|διν|να\s|διαιρω|πολλαπλασιαζω|αν(?!\p{L})|let|put|set|need|given|find|divide|multiply)/u;
/** The first line gives the exercise. */
const ASKED = /[;?]\s*$|(?<!\p{L})(?:να\s+(?:βρ|υπολογ|δε[ιί]ξ|αποδε[ιί]ξ|λ[υύ]|μελετ|προσδιορ|εξετ)\p{L}*|(?:βρ|δε[ιί]ξ|υπολογ[ιί]σ|αποδε[ιί]ξ)\p{L}*τε|find|show\s+that|prove|solve)(?!\p{L})/iu;

/** An exercise told in words: that the formula fits them is not something the steps can show. */
export const worded = (c: StepCheck): boolean => c.lines.slice(0, 2).some((l) => (l.text.replace(/\$[^$]*\$/g, ' ').match(/\p{L}{3,}/gu) ?? []).length >= 9);

/**
 * Is it known that there is more to do? Only when an equation or inequality is asked for and the last line still has
 * the unknown tied up in it. A check at the end, a proof or «Α = 5» may well be the whole answer.
 */
export function unfinished(c: StepCheck): boolean {
  if (c.end !== 'going' || !/^(?:equation|inequality)$/.test(c.what ?? '') || /αποδει|δει[χξ]|prove|show that/i.test(c.lines[0]?.text ?? '')) return false;
  const last = c.lines[c.lines.length - 1].text.replace(/\$/g, '').replace(/^.*(?:⇔|⇒|=>|<=>|→)/, '').trim(), sides = last.split(/[=<>≤≥]=?/).map((s) => s.trim());
  return sides.length === 2 && sides.every(Boolean) && /(?<!\p{L})[a-zα-ω](?!\p{L})/iu.test(last) && !sides.some((s) => /^[a-zα-ω]_?\d?$/iu.test(s));
}

/**
 * The one sentence about a whole solution. «Every step follows» is said only when each line was judged and none is
 * asked about: a line that was only noted may be the one with the mistake.
 */
export function outcome(c: StepCheck): { is: 'wrong' | 'care' | 'short' | 'one' | 'open' | 'done' | 'going' | 'fine'; line?: number } {
  if (c.first !== null) return { is: 'wrong', line: c.first };
  // (x² − 3x)' = 2x − 3 is a whole answer on one line.
  if (c.lines.length < 2) return { is: c.lines[0]?.status === 'ok' ? 'one' : 'short' };
  const care = c.lines.find((l) => l.status === 'care');
  if (care) return { is: 'care', line: care.line };
  // The exercise itself is not a step of the solution.
  const start = Math.max(c.lines.findIndex((l) => l.status === 'start'), c.lines[0].status === 'note' && ASKED.test(c.lines[0].text) ? 0 : -1);
  if (c.end === 'unknown' || c.lines.some((l, i) => l.status === 'unsure' || (l.status === 'note' && i > start && /[=≈<>≤≥]|\\(?:le|ge)q?(?![a-z])/.test(l.text) && !SETS.test(plain(l.text))))) return { is: 'open' };
  return { is: c.end === 'done' ? 'done' : unfinished(c) ? 'going' : 'fine' };
}
