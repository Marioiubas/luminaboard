import { foldGreek } from './voiceRulesEl';

/** The words of the Λύκειο book for each topic of informatics: a class that is examined in «ώθηση» is not to read «push» on the board. */
const TERMS: [RegExp, string][] = [
  [/στοιβ/, 'στοίβα: «ώθηση» (not push), «απώθηση» (not pop), «υπερχείλιση» when it is full (not overflow), «υποχείλιση» when it is empty (not underflow), «κορυφή» with the pointer top, LIFO. The book knows only these two operations: no peek, top(), isEmpty.'],
  [/(?<!\p{L})ουρ(?:α|ασ|εσ|ων)(?!\p{L})/u, 'ουρά: «εισαγωγή» at the back end with the pointer rear (not enqueue), «εξαγωγή» from the front end with the pointer front (not dequeue), FIFO. The book knows only these two operations: no peek, isEmpty.'],
  [/λιστ/, 'λίστα: «κόμβος» (not node), «δεδομένα» and «δείκτης» of each node (not data, next, pointer, null, head), «εισαγωγή» and «διαγραφή» κόμβου.'],
  [/δεντρ|δενδρ/, 'δέντρο: «ρίζα», «κόμβος», «παιδί», «φύλλα», «υποδέντρο», «δυαδικό δέντρο αναζήτησης» (not root, node, leaf, BST).'],
  [/υποπρογραμμ|διαδικασι|συναρτησ|παραμετρ/, 'υποπρογράμματα: «συνάρτηση» gives back one value and is used inside an expression, «διαδικασία» is called with ΚΑΛΕΣΕ; «τυπικές παράμετροι» in the heading, «πραγματικές παράμετροι» in the call (not arguments, return).'],
  [/ταξινομ|αναζητησ/, '«ταξινόμηση ευθείας ανταλλαγής (φυσαλίδας)», «σειριακή αναζήτηση», «δυαδική αναζήτηση» (not bubble sort, linear search, binary search).'],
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
  return own.length ? `Words of the Greek school book, which the exams use. Write these and no English ones, not even in brackets:\n${own.join('\n')}\nAny program is in the book's «ΓΛΩΣΣΑ» or its pseudocode.` : '';
}

/** «Στοίβα (stack)» → «Στοίβα»: a translation in brackets that the book does not have. */
export const withoutEnglishTwin = (text: string): string =>
  text.replace(/\s*\(([a-z]+(?:[ ,/]+[a-z]+)*)\)/gi, (all, words: string) => (words.split(/[ ,/]+/).every((w) => BOOK_HAS_GREEK.test(w)) ? '' : all));

/** The English words of a text that the book has in Greek: «push(3)», «η pop αφαιρεί». */
export const englishTerms = (text: string): string[] =>
  [...new Set((text.replace(/\$[^$]*\$/g, ' ').match(/(?<![\p{L}\d_])[a-z]+(?![\p{L}\d_])/giu) ?? []).filter((w) => BOOK_HAS_GREEK.test(w)).map((w) => w.toLowerCase()))];
