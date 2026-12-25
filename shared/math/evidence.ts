import type { StepCheck, StepLine } from './steps';

/**
 * «Not the same as the line above» is a mistake only when the line claims to come from it. A tangent, a second case
 * or a new quantity is a new beginning: there the honest word is «not checked».
 */

const MISMATCH = /^(?:Αυτή η γραμμή δεν (?:προκύπτει από την προηγούμενη|είναι ίση με την προηγούμενη)|Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης|Αυτός ο τύπος δεν προκύπτει από τον αρχικό|This line (?:does not follow from|is not equal to) the (?:one before|line before|previous)|This equation is not the same as|This formula does not follow from)/;

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');
/** Words that carry the same thing on: «άρα», «δηλαδή», «ισοδύναμα», and what is done to both sides. */
const SAME = /^(?:αρα|επομενωσ|συνεπωσ|οποτε|δηλ|δηλαδη|ητοι|ισοδυναμα|τελικα|λοιπον|αλλιωσ|διοτι|επειδη|γιατι|αφου|ετσι|εχω|εχουμε|ειναι|προκυπτει|βρισκω|βρισκουμε|παιρνω|παιρνουμε|γινεται|γραφεται|γραφω|λυνω|λυνουμε|λυση|λυσεισ|λυσω|λυθει|λυσε|εξισωση|ανισωση|ριζα|ριζεσ|πρεπει|περιορισμοσ|περιορισμοι|περιορισμο|αδυνατη|αοριστη|ταυτοτητα|ισχυει|παντα|εχει|εχουν|καμια|κανενα|δεν|πραγματικη|πραγματικεσ|μοναδικη|διπλη|ισουται|ισο|ιση|κρατω|βαση|βασεισ|ιδιεσ|ιδια|συγκρινω|συγκρινουμε|εκθετεσ|εκθετη|γνησιωσ|αυξουσα|φθινουσα|συναρτηση|λογαριθμουσ|λογαριθμιζω|ορισμο|πρωτη|δευτερη|προσ|συστημα|αντικατασταση|αντικαθιστω|δεκτο|δεκτη|δεκτεσ|απορριπτεται|δεκτο|μονο|και|των|την|τον|τησ|του|τισ|τουσ|στα|στο|στη|στην|στον|στουσ|στισ|ειτε|που|απο|για|καθε|μελη|μελοσ|μελουσ|οροι|ορουσ|ορο|πραξεισ|γνωστουσ|αγνωστουσ|δυο|τωρα|μετα|πρωτα|παλι|ημ|συν|εφ|σφ|κοινο|παραγοντα|παρονομαστη|παρονομαστεσ|αριθμητη|συζυγη|παρασταση|τετραγωνο|τετραγωνα|τετραγωνων|επιμεριστικη|ταυτοτητα|ιδιοτητα|κανω|κανουμε|βγαζω|φερνω|μεταφερω|μεταφορα|ομωνυμα|αναγωγη|ομοιων|χωριζω|διαιρω|διαιρουμε|πολλαπλασιαζω|πολλαπλασιαζουμε|προσθετω|αφαιρω|υψωνω|υψωνουμε|παραγοντοποιω|παραγοντοποιηση|συμπληρωνω|απλοποιω|απλοποιουμε|απαλειφω|διωχνω|αλλαζω|αλλαζει|φορα|αρνητικο|προσημο|the|and|then|therefore|hence|thus|that|this|for|both|sides|side|gives|which|multiply|divide|add|subtract|expand|factor|simplify|square|solve|must|only|common|terms|term|with)$/;
const MATHS = /\\[a-z]+|(?<!\p{L})(?:sin|cos|tan|cot|log|ln|lim|sqrt|frac|dx|pi|ημ|συν|εφ|σφ|λογ)(?!\p{L}{2})/giu;
/** Words in the line that may begin something else. */
const opens = (t: string): boolean => {
  if (/^\s*=/.test(t)) return false;
  if (/^\s*(?:για|αν|εστω|for|if|let|when)(?!\p{L})/iu.test(plain(t))) return true;
  return plain(t.replace(MATHS, ' ')).split(/[^\p{L}]+/u).some((w) => w.length > 2 && !SAME.test(w));
};

/** Mistakes that rest only on «not the same as the line above», where nothing says that it should be, are taken back. */
export function sober(check: StepCheck, lang: 'el' | 'en', only = false): StepCheck {
  if (check.first === null) return check;
  let taken = false, wrong = false;
  const vectors = check.lines.some((l) => /διαν[υύ]σμ|vector|\\vec|\\overrightarrow/iu.test(l.text));
  const lines: StepLine[] = [];
  for (const l of check.lines) {
    if (l.status !== 'wrong') { lines.push(l.status === 'follows' && !wrong ? { ...l, status: 'ok' } : l); continue; }
    // |α − 2β|² of vectors is not a product of letters.
    if (vectors && MISMATCH.test(l.say ?? '') && /\|/.test(l.text)) { taken = true; lines.push({ line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.' }); continue; }
    if (!only && !l.slip && MISMATCH.test(l.say ?? '') && !/^\s*=/.test(l.text)) {
      let i = lines.length - 1, between = false;
      for (; i >= 0 && lines[i].status === 'note'; i--) between ||= opens(lines[i].text.replace(/^\s*για(?!\p{L})/iu, ''));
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
