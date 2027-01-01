import { isGlossa, programsIn } from '../../shared/lab/program';
import { foldGreek } from './voiceRulesEl';

/** The words of the Λύκειο book for each topic of informatics: a class that is examined in «ώθηση» is not to read «push» on the board. */
const TERMS: [RegExp, string][] = [
  [/στοιβ/, 'στοίβα: «ώθηση» (not push), «απώθηση» (not pop), «υπερχείλιση» when it is full (not overflow), «υποχείλιση» when it is empty (not underflow), «κορυφή» with the pointer top, LIFO. The book knows only these two operations: no peek, top(), isEmpty. With an array: places from 1, top = 0 when it is empty; ώθηση: first top ← top + 1, then the element goes in; απώθηση: the element is taken, then top ← top - 1; full when top = N.'],
  [/(?<!\p{L})ουρ(?:α|ασ|εσ|ων)(?!\p{L})/u, 'ουρά: «εισαγωγή» at the back end with the pointer rear (not enqueue), «εξαγωγή» from the front end with the pointer front (not dequeue), FIFO. The book knows only these two operations: no peek, isEmpty. With an array: places from 1, front = 0 and rear = 0 when it is empty; εισαγωγή: rear ← rear + 1, then the element goes in (the first one also makes front ← 1); εξαγωγή: the element at front is taken, then front ← front + 1; never -1, never place 0.'],
  [/λιστ/, 'λίστα: «κόμβος» (not node), «δεδομένα» and «δείκτης» of each node (not data, next, pointer, null, head), «εισαγωγή» and «διαγραφή» κόμβου. ΓΛΩΣΣΑ has no pointers and no records: no program and no commands about nodes, the steps are told in words.'],
  [/δεντρ|δενδρ/, 'δέντρο: «ρίζα», «κόμβος», «παιδί», «φύλλα», «υποδέντρο», «δυαδικό δέντρο αναζήτησης» (not root, node, leaf, BST). ΓΛΩΣΣΑ has no pointers and no records: no program about nodes, the steps are told in words.'],
  [/υποπρογραμμ|διαδικασι|συναρτησ|παραμετρ/, 'υποπρογράμματα: «συνάρτηση» gives back one value and is used inside an expression, «διαδικασία» is called with ΚΑΛΕΣΕ; «τυπικές παράμετροι» in the heading, «πραγματικές παράμετροι» in the call (not arguments, return). Facts of ΓΛΩΣΣΑ: a function gives its value back only by «όνομα ← έκφραση» inside it, there is no command ΕΠΙΣΤΡΕΨΕ; a function neither reads nor prints; all variables are local (περιορισμένη εμβέλεια), there are no global ones; the values of the actual parameters pass to the formal ones at the call, and when a procedure ends the values of the formal ones pass back to the actual ones; same number, order and type. The parameters are declared again in the ΜΕΤΑΒΛΗΤΕΣ of the subprogram, each command on a line of its own:\nΣΥΝΑΡΤΗΣΗ Εμβαδόν(α, β): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: α, β\nΑΡΧΗ\nΕμβαδόν ← α * β\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ\nΔΙΑΔΙΚΑΣΙΑ Αντιμετάθεση(α, β)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: α, β, temp\nΑΡΧΗ\ntemp ← α\nα ← β\nβ ← temp\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ'],
  [/ταξινομ|αναζητησ/, '«ταξινόμηση ευθείας ανταλλαγής (φυσαλίδας)», «σειριακή αναζήτηση», «δυαδική αναζήτηση» (not bubble sort, linear search, binary search). They work on a «πίνακας» Α with places 1 to Ν (not λίστα, not from 0); δυαδική needs it sorted and has «μέσο ← (πρώτο + τελευταίο) div 2», written in a sentence with div, never as a fraction.'],
  [/επαναληψ|βροχ|(?<!\p{L})οσο(?!\p{L})|μεχρισ/u, '«δομή επανάληψης», «εμφωλευμένοι βρόχοι», the commands «Όσο … επανάλαβε», «Μέχρις_ότου», «Για … από … μέχρι» (not loop, while, for, repeat).'],
  [/πινακ(?:εσ|ων)|διαστατ\p{L}* πινακ|πινακα \p{L}(?!\p{L})/u, '«μονοδιάστατος / δισδιάστατος πίνακας», «στοιχείο», «δείκτης», written Α[i], Α[i, j], the first place is 1 (not array, index; not from 0).'],
];
const INFORMATICS = /πληροφορικ|αεππ|αναπτυξη εφαρμογων|informatics|computer science/;
const OF_ITSELF = /στοιβ|δομ(?:η|εσ|ων|ησ) δεδομενων|συνδεδεμεν|υποπρογραμμ|αλγοριθμ/;
const OTHER_LANGUAGE = /python|παιθον|java|(?<!\p{L})c\+\+|αγγλικ|english/iu;
/** English words the book has a Greek one for. «top», «front» and «rear» are the book's own. */
const BOOK_HAS_GREEK = /^(?:push|pop|peek|enqueue|dequeue|isempty|isfull|overflow|underflow|stack|queue|node|nodes|pointer|null|head|tail|root|leaf|array|index|loop|loops|function|procedure|return|bubble|sort|search)$/i;

/** What to tell the AI about the words of the school book, for what was asked. Empty when it has nothing to do with it. */
export function schoolTerms(said: string, subject = ''): string {
  const t = foldGreek(said);
  if (OTHER_LANGUAGE.test(t) || !(INFORMATICS.test(foldGreek(subject)) || (!subject && OF_ITSELF.test(t)))) return '';
  const own = TERMS.filter(([topic]) => topic.test(t)).map(([, words]) => `- ${words}`);
  return own.length ? `Words of the Greek school book, which the exams use. Write these and no English ones, not even in brackets:\n${own.join('\n')}\nAny program is in the book's «ΓΛΩΣΣΑ» or its pseudocode, each command on a line of its own (\\n between them), in a block that holds nothing else.` : '';
}

/** What is wrong for certain in a text about ΓΛΩΣΣΑ, in words for the AI to put right. */
export function glossaSlips(text: string): string[] {
  const t = foldGreek(text), no = (i: number) => /δεν |χωρισ |ουτε |οχι /.test(t.slice(Math.max(0, i - 60), i + 60)), out: string[] = [];
  const back = t.search(/(?<!\p{L})επιστρεψε(?!\p{L})/u), all = t.search(/καθολικ\p{L}+(?: \p{L}+)? ?μεταβλητ|μεταβλητ\p{L}+[^.]{0,80}καθολικ/u);
  if (back >= 0 && !no(back)) out.push('ΓΛΩΣΣΑ has no command ΕΠΙΣΤΡΕΨΕ: a function gives its value back by «όνομα ← έκφραση»');
  if (all >= 0 && !no(all)) out.push('ΓΛΩΣΣΑ has no global variables: all are local');
  if (/(?:front|rear) ?(?:=|←) ?[-–−] ?1/.test(t)) out.push('an empty queue has front = 0 and rear = 0, and the places start from 1');
  const not = programsIn(text).filter((p) => p.code && !isGlossa(p.s));
  if (not.length) out.push(`this is not ΓΛΩΣΣΑ: «${not[0].s.split('\n')[0].trim()} …». Write only commands that ΓΛΩΣΣΑ has, with its ΜΕΤΑΒΛΗΤΕΣ and ΑΡΧΗ, or tell the steps in words`);
  return out;
}

/** ⌊(πρώτο + τελευταίο)/2⌋ → (πρώτο + τελευταίο) div 2, as ΓΛΩΣΣΑ writes it. */
export const withDiv = (latex: string): string => latex
  .replace(/(?:\\left\s*)?\\lfloor\s*\\[dt]?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{(\w+)\}\s*(?:\\right\s*)?\\rfloor/g, (_, a: string, b: string) => `${/[+-]/.test(a) ? `(${a})` : a}\\ \\text{div}\\ ${b}`)
  .replace(/\\[dt]?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{2\}/g, (all: string, a: string) => (/πρ[ώω]το/.test(a) && /τελευτα[ίι]ο/.test(a) ? `(${a})\\ \\text{div}\\ 2` : all));

/** Accents that the AI puts wrong in the words of the lesson. */
export const wellAccented = (text: string): string => text
  .replace(/υποπρογραμμα(?!\p{L})/gu, 'υποπρόγραμμα').replace(/Υποπρογραμμα(?!\p{L})/gu, 'Υποπρόγραμμα')
  .replace(/(?<!\p{L})(απ)?ώθησεις(?!\p{L})/gu, (_, a?: string) => `${a ?? ''}ωθήσεις`).replace(/(?<!\p{L})(απ)?ώθησεων(?!\p{L})/gu, (_, a?: string) => `${a ?? ''}ωθήσεων`);

/** «Στοίβα (stack)» → «Στοίβα»: a translation in brackets that the book does not have. */
export const withoutEnglishTwin = (text: string): string =>
  text.replace(/\s*\(([a-z]+(?:[ ,/]+[a-z]+)*)\)/gi, (all, words: string) => (words.split(/[ ,/]+/).every((w) => BOOK_HAS_GREEK.test(w)) ? '' : all));

/** The English words of a text that the book has in Greek: «push(3)», «η pop αφαιρεί». */
export const englishTerms = (text: string): string[] =>
  [...new Set((text.replace(/\$[^$]*\$/g, ' ').match(/(?<![\p{L}\d_])[a-z]+(?![\p{L}\d_])/giu) ?? []).filter((w) => BOOK_HAS_GREEK.test(w)).map((w) => w.toLowerCase()))];
