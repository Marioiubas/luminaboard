import { inGlossa, programsIn, runProgram } from '../../shared/lab/program';
import { readyProgram } from './readyPrograms';
import { foldGreek } from './voiceRulesEl';

/** The words of the Λύκειο book for each topic of informatics: a class that is examined in «ώθηση» is not to read «push» on the board. */
const TERMS: [RegExp, string][] = [
  [/στοιβ/, 'στοίβα: «ώθηση» (not push), «απώθηση» (not pop), «υπερχείλιση» when it is full (not overflow), «υποχείλιση» when it is empty (not underflow), «κορυφή» with the pointer top, LIFO. The book knows only these two operations: no peek, top(), isEmpty. With an array: places from 1, top = 0 when it is empty; ώθηση: first top ← top + 1, then the element goes in; απώθηση: the element is taken, then top ← top - 1; full when top = N.'],
  [/(?<!\p{L})ουρ(?:α|ασ|εσ|ων)(?!\p{L})/u, 'ουρά: «εισαγωγή» at the back end with the pointer rear (not enqueue), «εξαγωγή» from the front end with the pointer front (not dequeue), FIFO. The book knows only these two operations: no peek, isEmpty. With an array: places from 1, front = 0 and rear = 0 when it is empty; εισαγωγή: rear ← rear + 1, then the element goes in (the first one also makes front ← 1); εξαγωγή: the element at front is taken, then front ← front + 1; never -1, never place 0.'],
  [/λιστ/, 'λίστα: «κόμβος» (not node), «δεδομένα» and «δείκτης» of each node (not data, next, pointer, null, head), «εισαγωγή» and «διαγραφή» κόμβου. ΓΛΩΣΣΑ has no pointers and no records: no program and no commands about nodes, the steps are told in words.'],
  [/δεντρ|δενδρ/, 'δέντρο: «ρίζα», «κόμβος», «παιδί», «φύλλα», «υποδέντρο», «δυαδικό δέντρο αναζήτησης» (not root, node, leaf, BST). ΓΛΩΣΣΑ has no pointers and no records: no program about nodes, the steps are told in words.'],
  [/υποπρογραμμ|διαδικασι|συναρτησ|παραμετρ/, 'υποπρογράμματα: «συνάρτηση» gives back one value and is used inside an expression, «διαδικασία» is called with ΚΑΛΕΣΕ; «τυπικές παράμετροι» in the heading, «πραγματικές παράμετροι» in the call (not arguments, return). Facts of ΓΛΩΣΣΑ: a function gives its value back only by «όνομα ← έκφραση» inside it, there is no command ΕΠΙΣΤΡΕΨΕ; a function neither reads nor prints; all variables are local (περιορισμένη εμβέλεια), there are no global ones; the values of the actual parameters pass to the formal ones at the call, and when a procedure ends the values of the formal ones pass back to the actual ones; same number, order and type. The parameters are declared again in the ΜΕΤΑΒΛΗΤΕΣ of the subprogram, each command on a line of its own:\nΣΥΝΑΡΤΗΣΗ Εμβαδόν(α, β): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: α, β\nΑΡΧΗ\nΕμβαδόν ← α * β\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ\nΔΙΑΔΙΚΑΣΙΑ Αντιμετάθεση(α, β)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: α, β, temp\nΑΡΧΗ\ntemp ← α\nα ← β\nβ ← temp\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ'],
  [/ταξινομ|αναζητησ/, '«ταξινόμηση ευθείας ανταλλαγής (φυσαλίδας)», «σειριακή αναζήτηση», «δυαδική αναζήτηση» (not bubble sort, linear search, binary search). They work on a «πίνακας» Α with places 1 to Ν (not λίστα, not from 0); δυαδική needs it sorted and has «μέσο ← (πρώτο + τελευταίο) div 2», written in a sentence with div, never as a fraction. In the book φυσαλίδα goes from the end of the table to its start: «Για i από 2 μέχρι Ν», inside it «Για j από Ν μέχρι i με_βήμα -1», if Α[j-1] > Α[j] the two are swapped; so each pass brings the smallest of the rest up to place i - 1 (not the largest to the end). It always makes Ν - 1 passes; stopping early when nothing was swapped is an improvement of it, not part of it. An example is worked out in this order, its table written «Α: 4, 2, 5, 1». The other direction sorts too: never call it a mistake.'],
  [/επαναληψ|βροχ|(?<!\p{L})οσο(?!\p{L})|μεχρισ/u, '«δομή επανάληψης», «εμφωλευμένοι βρόχοι», the commands «Όσο … επανάλαβε», «Μέχρις_ότου», «Για … από … μέχρι» (not loop, while, for, repeat). «Όσο» checks before each turn, goes on while the condition is true and may make no turn; «Μέχρις_ότου» checks after each turn, stops when the condition becomes true and makes at least one; «Για» is for a known number of turns, με_βήμα when the step is not 1. Their forms:\nΌσο συνθήκη επανάλαβε\nεντολές\nΤέλος_επανάληψης\nΑρχή_επανάληψης\nεντολές\nΜέχρις_ότου συνθήκη\nΓια μεταβλητή από τιμή_1 μέχρι τιμή_2 με_βήμα β\nεντολές\nΤέλος_επανάληψης'],
  [/(?<!με )(?<!ταξινομηση )(?<!πολλαπλησ )επιλογ|συνθηκ|(?<!\p{L})αν(?= ?(?:…|τοτε|αλλιωσ))/u, '«απλή επιλογή», «σύνθετη επιλογή», «πολλαπλή επιλογή», «εμφωλευμένες επιλογές» (not if, else, switch). Their forms:\nΑν συνθήκη τότε\nεντολές\nΤέλος_αν\nΑν συνθήκη τότε\nεντολές_1\nΑλλιώς\nεντολές_2\nΤέλος_αν\nΑν συνθήκη_1 τότε\nεντολές_1\nΑλλιώς_αν συνθήκη_2 τότε\nεντολές_2\nΑλλιώς\nεντολές_3\nΤέλος_αν'],
  [/(?<!\p{L})γραφο(?:σ|ι|υ|υσ)?(?!\p{L})|(?<!\p{L})γραφων(?!\p{L})/u, 'γράφος: «κόμβοι» (or σημεία, κορυφές) and «ακμές» (or γραμμές, τόξα) that join them; the most general data structure, because lists and trees are graphs too; «κατευθυνόμενος» when the edges have a direction. Examples: roads between cities, networks. The book says no more: short notes, no sums of degrees, no G = (V, E), no adjacency matrix, no times, and no program or commands.'],
  [/πινακ(?:εσ|ων|ασ)|(?<!στον? |(?:σβησ|καθαρισ|αδειασ|ανοιξ|κλεισ|κρυψ)\p{L}* (?:τον )?)πινακα(?!\p{L})(?! (?:τιμων|αληθειασ|μονο|τωρα|μασ))|διαστατ\p{L}* πινακ/u, '«μονοδιάστατος / δισδιάστατος πίνακας», «στοιχείο», «δείκτης», written Α[i], Α[i, j], the first place is 1 (not array, index; not from 0). An array is declared in ΜΕΤΑΒΛΗΤΕΣ by its type, name and size: «ΑΚΕΡΑΙΕΣ: Α[5]», «ΠΡΑΓΜΑΤΙΚΕΣ: Β[3, 4]» (never «ΠΙΝΑΚΑΣ Α[5]», never ΑΚΕΡΑΙΟΙ). Its size is fixed when the program is written and all its elements have one type. It is read, shown and worked on one element at a time, with Για … από 1 μέχρι …; no [3, 7, 2] in one command, no append, no length function.'],
  [/(?<!\p{L})(?:εν(?:ασ|οσ)|του|τον|των|τουσ|οι|ο)? ?αλγοριθμ(?:οσ|ου|ο|ων|ουσ|οι)?$|κριτηρια/u, 'αλγόριθμος: a finite series of actions, strictly defined and carried out in finite time, that aims at solving a problem. Five criteria: είσοδος, έξοδος, καθοριστικότητα, περατότητα, αποτελεσματικότητα. Ways to show one: ελεύθερο κείμενο, διαγραμματικές τεχνικές (διάγραμμα ροής), φυσική γλώσσα κατά βήματα, κωδικοποίηση (ψευδογλώσσα or a program). Three structures: ακολουθία, επιλογή, επανάληψη.'],
  [/δομ(?:η|εσ|ων|ησ) δεδομενων/, 'δομές δεδομένων: a set of stored data worked on by a set of operations. Eight operations: προσπέλαση, εισαγωγή, διαγραφή, αναζήτηση, ταξινόμηση, αντιγραφή, συγχώνευση, διαχωρισμός. «Στατικές»: their size is fixed when the program is written, in neighbouring places of memory (πίνακας); «δυναμικές»: their size changes while it runs, not in neighbouring places (λίστα).'],
];
/** What holds for every program of the lesson. */
const PROGRAMS = /στοιβ|ουρα|λιστ|προγραμμ|αλγοριθμ|εντολ|συνθηκ|επαναληψ|επιλογ|βροχ|μεταβλητ|σταθερ|τελεστ|εκφρασ|πινακ(?:εσ|ων|ασ)|(?<!στον? |(?:σβησ|καθαρισ|αδειασ|ανοιξ|κλεισ|κρυψ)\p{L}* (?:τον )?)πινακα(?!\p{L})|διαστατ|ταξινομ|αναζητησ|διαδικασι|συναρτησ|παραμετρ|δομ(?:η|εσ|ων|ησ)(?!\p{L})|λογικ|λαθ|γλωσσα|ψευδογλωσσ/u;
const ALWAYS = 'In a program or a condition «=» compares and «←» gives a value; different is <>, whole division DIV, its remainder MOD, power ^; ΚΑΙ, Ή, ΟΧΙ join conditions; types ΑΚΕΡΑΙΕΣ, ΠΡΑΓΜΑΤΙΚΕΣ, ΧΑΡΑΚΤΗΡΕΣ, ΛΟΓΙΚΕΣ; words between single quotes; the two values of a condition are ΑΛΗΘΗΣ and ΨΕΥΔΗΣ. Never write or mention ==, !=, %, // or anything of another language. A whole program: ΠΡΟΓΡΑΜΜΑ Όνομα, ΜΕΤΑΒΛΗΤΕΣ, ΑΚΕΡΑΙΕΣ: x, y, ΑΡΧΗ, its commands, ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ; it reads or sets every value before it uses it, tables and Ν too. A program or the form of a command is a text block, never a math block.';
/** They are for writing with, not for writing about, unless the lesson is about them. */
const NOT_ASKED = ' These are for you to write with: the notes say nothing about them, since the topic is another one.';
const ABOUT_THEM = /μεταβλητ|σταθερ|τελεστ|εκφρασ|εκχωρ|τυπο|λογικ|συνθηκ|επιλογ|γλωσσα|λαθ/u;
/** …and what is said about them all the same, sentence by sentence: the symbols and types, and the operators of arithmetic. */
const SYMBOLS = [/[«"'“(][=←][»"'”)]|(?<!\p{L})(?:το|του|με|συμβολο|τελεστησ) [=←](?= )/u, /διαφορ[^.]{0,40}<>|<>[»"'”]?[^.]{0,30}διαφορ/u, /(?<!\p{L})και, η,?(?: και)? οχι(?!\p{L})/u];
const NUMBERS = [/(?<!\p{L})div(?!\p{L})(?![^]*=)[^]*(?<!\p{L})mod(?!\p{L})(?![^]*=)/u, /\^[»"'”]?[^.]{0,14}δυναμη|δυναμη[^.]{0,14}\^/u, /ακεραιεσ, πραγματικεσ/, /μονα εισαγωγικα/];
const ABOUT_ALL = /μεταβλητ|σταθερ|τελεστ|εκφρασ|εκχωρ|αναθεσ|τυπο|λογικ|γλωσσα|λαθ|συμβολ|προγραμματισμ|(?<!\p{L})(?:div|mod)(?!\p{L})|[=←<>^]/u;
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
  if (PROGRAMS.test(t)) own.push(`- ${ALWAYS}${ABOUT_THEM.test(t) ? '' : NOT_ASKED}`);
  const form = PROGRAMS.test(t) ? "\nAny program is in the book's «ΓΛΩΣΣΑ» or its pseudocode, each command on a line of its own (\\n between them), in a block that holds nothing else." : '';
  return own.length ? `Words of the Greek school book, which the exams use. Write these and no English ones, not even in brackets:\n${own.join('\n')}${form}` : '';
}

/** A text of the notes without its sentences about the symbols of ΓΛΩΣΣΑ, in a lesson about something else. */
export function withoutAsides(text: string, topic: string): string {
  const t = foldGreek(topic);
  if (ABOUT_ALL.test(t)) return text;
  const asides = ABOUT_THEM.test(t) ? NUMBERS : [...SYMBOLS, ...NUMBERS];
  return (text.match(/[^]+?(?:[.;!·](?=\s|$)|$)/g) ?? []).filter((s) => !asides.some((a) => a.test(foldGreek(s)))).join('').trim();
}

/** The name that a whole program uses before anything gives it a value, or that it does not declare. */
export function withoutValue(code: string): string | null {
  if (!/^\s*(?:ΠΡΟΓΡΑΜΜΑ|Αλγόριθμος)(?!\p{L})/iu.test(code)) return null;
  return /«([^»]+)» δεν έχει (?:τιμή|δηλωθεί)|^Η ([^\s«]+) δεν έχει τιμή/u.exec(runProgram(code)?.result.error?.message ?? '')?.slice(1).find(Boolean) ?? null;
}

/** The app's own program for a classic algorithm that the notes are about, tested. */
export function classicProgram(topic: string): string | null {
  const t = foldGreek(topic), name = /φυσαλιδ|ευθειασ ανταλλαγ/.test(t) ? 'φυσαλιδα' : /δυαδικ\p{L}* αναζητησ/u.test(t) ? 'δυαδικη αναζητηση' : /(?:σειριακ|γραμμικ)\p{L}* αναζητησ/u.test(t) ? 'σειριακη αναζητηση' : '';
  return name ? readyProgram(name, 'program')?.text ?? null : null;
}

/** What is wrong for certain in a text about ΓΛΩΣΣΑ, in words for the AI to put right. */
export function glossaSlips(text: string): string[] {
  const t = foldGreek(text), no = (i: number) => /δεν |χωρισ |ουτε |οχι /.test(t.slice(Math.max(0, i - 60), i + 60)), out: string[] = [];
  const back = t.search(/(?<!\p{L})επιστρεψε(?!\p{L})/u), all = t.search(/καθολικ\p{L}+(?: \p{L}+)? ?μεταβλητ|μεταβλητ\p{L}+[^.]{0,80}καθολικ/u);
  if (back >= 0 && !no(back)) out.push('ΓΛΩΣΣΑ has no command ΕΠΙΣΤΡΕΨΕ: a function gives its value back by «όνομα ← έκφραση»');
  if (all >= 0 && !no(all)) out.push('ΓΛΩΣΣΑ has no global variables: all are local');
  if (/(?:front|rear) ?(?:=|←) ?[-–−] ?1/.test(t)) out.push('an empty queue has front = 0 and rear = 0, and the places start from 1');
  if (/ακεραιοι ?:|πραγματικοι ?:/.test(t) || /(?<!\p{L})πινακασ [α-ωa-z]{1,3} ?\[\d/u.test(t)) out.push('an array is declared in ΜΕΤΑΒΛΗΤΕΣ by the type of its elements: «ΑΚΕΡΑΙΕΣ: Α[5]» (not ΑΚΕΡΑΙΟΙ, and the word ΠΙΝΑΚΑΣ is not written)');
  const same = t.search(/[=!]=(?!=)/), gives = t.search(/(?<!\p{L})(?:το|του|με|τελεστησ|συμβολο) [«"']?= ?[»"']? [^.←\n]{0,40}(?:αναθεσ|εκχωρησ)/u);
  if ((same >= 0 && !/δεν (?:υπαρχ|εχει|γραφ)/.test(t.slice(Math.max(0, same - 60), same + 60))) || (gives >= 0 && !no(gives))) out.push('in ΓΛΩΣΣΑ «=» compares and «←» gives a value; there is no ==');
  const programs = programsIn(text).filter((p) => p.code), not = programs.filter((p) => !inGlossa(p.s));
  if (not.length) out.push(`this is not ΓΛΩΣΣΑ: «${not[0].s.split('\n')[0].trim()} …». Write only commands that ΓΛΩΣΣΑ has, with its ΜΕΤΑΒΛΗΤΕΣ and ΑΡΧΗ, or tell the steps in words`);
  const empty = programs.map((p) => withoutValue(inGlossa(p.s) ?? '')).find(Boolean);
  if (empty) out.push(`the program uses «${empty}» before anything gives it a value, or does not declare it: read it or set it first`);
  return out;
}

/** «\\text{Όσο συνθήκη επανάλαβε}\\\\\\text{εντολές}…»: the form of a command sent as a formula, as its lines. Empty when it is none. */
export function commandLines(latex: string): string {
  const s = latex.replace(/^\$+|\$+$/g, '').replace(/\\(?:begin|end)\{[a-z]+\*?\}(?:\{[lcr| ]*\})?/g, '').replace(/\\\\(?:\[[^\]]*\])?/g, '\n')
    .replace(/\\(?:left|l?ong|)?leftarrow(?![a-z])|\\gets(?![a-z])/g, '←').replace(/\\(?:q?quad|[,;: !])/g, ' ').replace(/\\leq?(?![a-z])/g, '<=').replace(/\\geq?(?![a-z])/g, '>=').replace(/\\neq?(?![a-z])/g, '<>').replace(/\\(?:cdot|times)(?![a-z])/g, '*')
    .replace(/\\(?:text|textbf|mathrm|operatorname|mathbf)\{([^{}]*)\}/g, '$1').replace(/\\_/g, '_').replace(/&/g, '').replace(/_\{?(\d)\}?/g, '_$1');
  if (/[\\{}$]/.test(s) || !/(?<!\p{L})(?:τελοσ[ _](?:αν|επαν|επιλ)|μεχρισ[ _]οτου)/u.test(foldGreek(s))) return '';
  const lines = s.includes('\n') ? s : s.replace(/\s+(?=(?:τέλος[ _]|αλλιώς(?![\p{L}])|μέχρις[ _]|εντολές))|(?<=(?<!\p{L})(?:τότε|επανάλαβε|αλλιώς|αρχή_επανάληψης))\s+/giu, '\n');
  return lines.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

/** ⌊(πρώτο + τελευταίο)/2⌋ → (πρώτο + τελευταίο) div 2, as ΓΛΩΣΣΑ writes it. */
export const withDiv = (latex: string): string => latex
  .replace(/(?:\\left\s*)?\\lfloor\s*\\[dt]?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{(\w+)\}\s*(?:\\right\s*)?\\rfloor/g, (_, a: string, b: string) => `${/[+-]/.test(a) ? `(${a})` : a}\\ \\text{div}\\ ${b}`)
  .replace(/\\[dt]?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{2\}/g, (all: string, a: string) => (/πρ[ώω]το/.test(a) && /τελευτα[ίι]ο/.test(a) ? `(${a})\\ \\text{div}\\ 2` : all));

/** Accents that the AI puts wrong in the words of the lesson, and «Επανάλαβε … Μέχρις_ότου», which begins with «Αρχή_επανάληψης». */
export const wellAccented = (text: string): string => text
  .replace(/(?<!\p{L})ΑΛΗΘΕΣ(?!\p{L})/gu, 'ΑΛΗΘΗΣ').replace(/(?<!\p{L})ΨΕΥΔΕΣ(?!\p{L})/gu, 'ΨΕΥΔΗΣ')
  .replace(/^([ \t]*)Επανάλαβε[ \t]*(?=\n(?:(?!^[ \t]*Τέλος_επανάληψης)[\s\S])*?^[ \t]*Μέχρις[_ ]ότου)/gm, '$1Αρχή_επανάληψης').replace(/^([ \t]*)ΕΠΑΝΑΛΑΒΕ[ \t]*(?=\n(?:(?!^[ \t]*ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ)[\s\S])*?^[ \t]*ΜΕΧΡΙΣ[_ ]ΟΤΟΥ)/gm, '$1ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ')
  .replace(/(?<=[\p{L}\]])\[([\p{L}\d]+(?:[+\-−]\d)?), ([\p{L}\d]+(?:[+\-−]\d)?)\]/gu, '[$1,$2]')
  .replace(/υποπρογραμμα(?!\p{L})/gu, 'υποπρόγραμμα').replace(/Υποπρογραμμα(?!\p{L})/gu, 'Υποπρόγραμμα')
  .replace(/(?<!\p{L})(απ)?ώθησεις(?!\p{L})/gu, (_, a?: string) => `${a ?? ''}ωθήσεις`).replace(/(?<!\p{L})(απ)?ώθησεων(?!\p{L})/gu, (_, a?: string) => `${a ?? ''}ωθήσεων`);

/** «Στοίβα (stack)» → «Στοίβα»: a translation in brackets that the book does not have. */
export const withoutEnglishTwin = (text: string): string =>
  text.replace(/\s*\(([a-z]+(?:[ ,/]+[a-z]+)*)\)/gi, (all, words: string) => (words.split(/[ ,/]+/).every((w) => BOOK_HAS_GREEK.test(w)) ? '' : all));

/** The English words of a text that the book has in Greek: «push(3)», «η pop αφαιρεί». */
export const englishTerms = (text: string): string[] =>
  [...new Set((text.replace(/\$[^$]*\$/g, ' ').match(/(?<![\p{L}\d_])[a-z]+(?![\p{L}\d_])/giu) ?? []).filter((w) => BOOK_HAS_GREEK.test(w)).map((w) => w.toLowerCase()))];
