import { tidyProgram } from '../../shared/lab/program';
import { GLOSSA_TASKS, type GlossaTopic } from '../../shared/lab/glossaTasks';
import type { NodesSpec } from '../../shared/diagram/nodes';
import { CELL_TINTS, type TableSpec, type Tint } from '../../shared/diagram/organise';
import type { DiagramElement, RoomState, TextElement, VoiceAction } from '../../shared/types';
import { glossaKey } from '../lab/glossaJudge';
import { layoutSpec } from './diagramEngine';
import { foldGreek } from './voiceRulesEl';

/**
 * A lesson on arrays or on lists: how an array is declared, read and shown, the cells of one on the
 * slide, and exercises with a solution the app has tested. `t` is what was said, folded, with its numbers as digits.
 */
type Pointed = { touchedId?: string; selectedIds?: string[] };
const elementsHere = (room: RoomState) => room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];

/* ---------- Where it goes ---------- */

// «Διπλά συνδεδεμένη» sounds and folds like «δίπλα»: that one is the kind of list, not a place.
const PLACE = '(?:απο κατω|ακριβωσ απο κατω|παρακατω|κατω|(?:απο )?διπλα(?! συνδεδεμεν)|στα δεξια|δεξια)';
/** «Γράψε από κάτω πώς …», «… δίπλα»: the sentence without its place, and the item it goes to. */
export function withPlace(t: string, room: RoomState): { plain: string; at: Pick<VoiceAction, 'near' | 'side'> } {
  const m = new RegExp(`^(\\S+(?: (?:μου|μασ|τουσ))?) (${PLACE}) (?=\\S)`).exec(t) ?? new RegExp(`^(.+?) (${PLACE})$`).exec(t), last = m && elementsHere(room).filter((e) => e.kind === 'text' || e.kind === 'math' || e.kind === 'diagram').pop();
  if (!m) return { plain: t, at: {} };
  const plain = m[0].length === t.length ? m[1] : `${m[1]} ${t.slice(m[0].length)}`;
  return { plain, at: last ? { near: last.id, side: /κατω/.test(m[2]) ? 'under' : 'beside' } : {} };
}

/* ---------- Declaring, reading and showing an array ---------- */

const TYPES: Array<[RegExp, string]> = [
  [/^(?:ακεραι\S*|αριθμων|αριθμουσ)$/, 'ΑΚΕΡΑΙΕΣ'], [/^(?:πραγματικ\S*|βαθμων|θερμοκρασιων|μισθων|υψων|τιμων)$/, 'ΠΡΑΓΜΑΤΙΚΕΣ'], [/^(?:χαρακτηρ\S*|ονοματων|ονοματα|λεξεων)$/, 'ΧΑΡΑΚΤΗΡΕΣ'], [/^λογικ\S*$/, 'ΛΟΓΙΚΕΣ'],
];
const DECLARE = /^(?:δηλων(?:ουμε|εται|ονται|ω|ει)|δηλωση|δηλωσε|δηλωσεισ)$/, READ = /^(?:διαβαζ(?:ουμε|εται|ονται|ω)|γεμιζ(?:ουμε|εται|ω)|διαβασμα|γεμισμα|διαβασε)$/, SHOW = /^(?:εμφανιζ(?:ουμε|εται|ονται|ω)|(?:εκ)?τυπων(?:ουμε|εται|ονται|ω)|εμφανιση|εκτυπωση)$/;
const FILLER = /^(?:πωσ|τον|το|τη|την|τα|τισ|τουσ|τησ|του|των|τροπο|που|εντολη|εντολεσ|για|να|με|σε|στη|εναν?|ενασ|ενοσ|μονοδιαστατ\S*|πινακ(?:α|ασ|εσ|ων)|στοιχει\S*|τιμεσ|θεσ\S*|μεγεθοσ|μεγεθουσ|ολα|και|στη|γλωσσα|ετσι|γινεται|η|ο|οι|μορφη|συνταξη|παραδειγμα|μια|γραμμ\S*|στηλ\S*)$/;

/** «Πώς δηλώνουμε έναν πίνακα ακεραίων με 5 θέσεις», «πώς διαβάζουμε δισδιάστατο πίνακα 3 επί 4»: those lines and nothing else. */
export function arrayLines(what: string, before = ''): { text: string; code: 'glossa' } | null {
  // «Γράψε δίπλα πώς τα εμφανίζουμε», after «πώς διαβάζουμε έναν πίνακα».
  const them = before && /^πωσ (?:τα|τον|τισ) (\S+)$/.exec(what)?.[1], of = them && /\p{L}\[[^\]]*\]/u.exec(before)?.[0];
  if (of) what = `${/,/.test(of) ? 'δισδιαστατο ' : ''}πινακα ${foldGreek(of[0])} ${them}`;
  if (!/πινακ(?:α|ασ|εσ|ων)(?= |$)/.test(what)) return null;
  const dims = /(\d+) ?(?:επι|x|χ|×) ?(\d+)|(\d+) γραμμ\S* και (\d+) στηλ\S*/.exec(what), plain = (dims ? what.replace(dims[0], ' ') : what).replace(/αποθηκευουμε τιμεσ σε|καταχωρουμε (?:τιμεσ )?σε|εισαγωγη (?:των )?(?:τιμων|στοιχειων) σε/, 'διαβαζουμε').trim();
  let act = '', type = '', name = 'Α', size = '', two = Boolean(dims);
  for (const w of plain.split(/\s+/)) {
    const of = TYPES.find(([re]) => re.test(w))?.[1];
    if (DECLARE.test(w)) act ||= 'declare';
    else if (READ.test(w)) act ||= 'read';
    else if (SHOW.test(w)) act ||= 'show';
    else if (/^(?:δισδιαστατ|διδιαστατ)/.test(w)) two = true;
    else if (/^\d+$/.test(w) && !size) size = w;
    else if (of && !type) type = of;
    else if (/^[α-ωa-z]$/.test(w) && !/^[ηο]$/.test(w)) name = w.toUpperCase();
    else if (!FILLER.test(w)) return null;
  }
  if (!act || (two && size)) return null;
  const [r, c] = [dims?.[1] ?? dims?.[3], dims?.[2] ?? dims?.[4]];
  if (Number(r ?? size) > 10_000 || [r, c, size].some((n) => n === '0')) return null;
  const lines = act === 'declare' ? `ΜΕΤΑΒΛΗΤΕΣ\n${type || 'ΑΚΕΡΑΙΕΣ'}: ${name}[${two ? `${r ?? 3}, ${c ?? 4}` : size || 5}]`
    : two ? `Για i από 1 μέχρι ${r ?? 'Ν'}\nΓια j από 1 μέχρι ${c ?? 'Μ'}\n${act === 'read' ? 'Διάβασε' : 'Εμφάνισε'} ${name}[i, j]\nΤέλος_επανάληψης\nΤέλος_επανάληψης`
    : `Για i από 1 μέχρι ${size || 'Ν'}\n${act === 'read' ? 'Διάβασε' : 'Εμφάνισε'} ${name}[i]\nΤέλος_επανάληψης`;
  return { text: tidyProgram(lines, 'glossa'), code: 'glossa' };
}

/* ---------- Its theory, in our own words ---------- */

const LIST = '(?:τη |την |τησ |τισ |των |στη |μια |μιασ )?(?:απλα )?(?:συνδεδεμεν\\S* )?λιστ(?:α|ασ|εσ|ων)', ARRAY = '(?:του |των |τουσ |τον |στον |ενοσ |εναν? )?πινακ(?:α|εσ|ων)';
const NODE = `(?: (?:ενοσ|εναν?|ενασ|του|τον|νεου|νεο|ενοσ νεου|εναν νεο))? κομβο[συ]?(?: (?:απο|σε|στη|μεσα σε) ${LIST}| ${LIST})?$`, STEPS = '^(?:πωσ (?:να )?(?:γινεται |κανουμε )?|(?:τα )?βηματα (?:για να |για |τησ )?|(?:τη )?διαδικασια (?:για |τησ )?)?(?:την |τη |η |τησ )?';
const TWICE = '(?:τη |την |τησ |στη |μια |μιασ )?διπλ\\S+ (?:συνδεδεμεν\\S+ )?λιστ(?:α|ασ|εσ|ων)';
export const ARRAY_FACTS: Array<[RegExp, string]> = [
  [new RegExp(`^(?:τι κερδιζουμε με|(?:το |τα )?(?:πλεονεκτημα(?:τα)?|οφελοσ)|γιατι χρησιμοποιουμε|ποτε χρησιμοποιουμε|(?:τη )?διαφορα (?:τησ )?απλησ (?:και|απο τη) διπλησ λιστασ) ?(?:${TWICE})?$`), 'Διπλά συνδεδεμένη λίστα\n• Κάθε κόμβος έχει δύο δείκτες: στον επόμενο και στον προηγούμενο\n• Τη διασχίζουμε και προς τις δύο κατευθύνσεις\n• Χρειάζεται μνήμη για έναν δείκτη ακόμα σε κάθε κόμβο'],
  [new RegExp(`^(?:ποτε|γιατι) (?:πρεπει να |να )?(?:χρησιμοποι(?:ουμε|ειται|ησουμε)|χρειαζομαστε|ειναι (?:καλυτερη|προτιμοτερη)|προτιμαμε|συμφερει|βαζουμε) (?:η )?${LIST}(?: (?:απο (?:τον |εναν )?|και οχι |αντι (?:για |του )?)${ARRAY})?$`), 'Πότε χρησιμοποιούμε λίστα\n• Όταν δεν ξέρουμε από πριν πόσα θα είναι τα στοιχεία\n• Όταν συχνά προσθέτουμε και διαγράφουμε στοιχεία ανάμεσα σε άλλα\n• Όταν δεν χρειάζεται άμεση πρόσβαση σε μια θέση. Αλλιώς, πίνακα'],
  [/^(?:(?:τισ |τη )?διαφορ(?:α|εσ)) (?:τησ |μιασ |των |αναμεσα σε |αναμεσα στισ |μεταξυ )?στατικ\S+ (?:και|απο τη|απο τισ) δυναμικ\S+ (?:δομ|δομων)\S*(?: δεδομενων)?$/, 'Στατική δομή: το μέγεθός της ορίζεται όταν γράφεται το πρόγραμμα και δεν αλλάζει. Τα στοιχεία της βρίσκονται σε συνεχόμενες θέσεις μνήμης, π.χ. πίνακας.\nΔυναμική δομή: το μέγεθός της αλλάζει όσο εκτελείται το πρόγραμμα. Οι κόμβοι της δεν βρίσκονται σε συνεχόμενες θέσεις μνήμης, π.χ. λίστα.'],
  [new RegExp(`^(?:τα )?(?:συνηθισμενα |συχνα |τυπικα |βασικα )?λαθη (?:που κανουν οι μαθητεσ )?(?:με|στη χρηση|σε|στουσ) ${ARRAY}$`), 'Συνηθισμένα λάθη με πίνακες\n• Θέση έξω από τα όρια: Α[6] σε πίνακα 5 θέσεων\n• Η θέση στη θέση του στοιχείου: i αντί για Α[i]\n• Το μέγιστο ξεκινά από το 0 αντί από το Α[1]\n• Το άθροισμα κάθε γραμμής δεν ξεκινά πάλι από το 0\n• Α[i, j]: πρώτα η γραμμή, μετά η στήλη'],
  [/^(?:που|ποτε) χρησιμοποι(?:ουμε|ειται|ουνται) (?:η |τη |μια )?στοιβα(?: στην πραξη)?$|^(?:τισ )?(?:εφαρμογεσ|χρησεισ) (?:τησ )?στοιβασ?$|^παραδειγματα χρησησ (?:τησ )?στοιβασ$/, 'Πού χρησιμοποιούμε στοίβα\n• Στις κλήσεις υποπρογραμμάτων: φυλάσσονται οι διευθύνσεις επιστροφής\n• Στην αναίρεση: η τελευταία ενέργεια αναιρείται πρώτη\n• Για να αντιστρέψουμε μια σειρά στοιχείων'],
  [/^(?:που|ποτε) χρησιμοποι(?:ουμε|ειται|ουνται) (?:η |την |μια )?ουρα(?: στην πραξη)?$|^(?:τισ )?(?:εφαρμογεσ|χρησεισ) (?:τησ )?ουρασ?$|^παραδειγματα χρησησ (?:τησ )?ουρασ$/, 'Πού χρησιμοποιούμε ουρά\n• Στην εκτύπωση: τα έγγραφα τυπώνονται με τη σειρά που στάλθηκαν\n• Στις εργασίες που περιμένουν τον επεξεργαστή\n• Στην εξυπηρέτηση πελατών: πρώτος φεύγει όποιος ήρθε πρώτος'],
  [new RegExp(`${STEPS}(?:εισαγωγησ?|εισαγουμε|εισαγαγουμε|προσθεσουμε|βαλουμε|εισαγεται|προσθετουμε|προσθηκησ?|βαζουμε)${NODE}`), 'Εισαγωγή κόμβου σε λίστα\n1. Δημιουργείται ο νέος κόμβος με τα δεδομένα του\n2. Ο δείκτης του νέου κόμβου δείχνει στον επόμενο\n3. Ο δείκτης του προηγούμενου δείχνει στον νέο\nΟι άλλοι κόμβοι δεν μετακινούνται.'],
  [new RegExp(`${STEPS}(?:διαγραφησ?|διαγραφουμε|διαγραψουμε|σβησουμε|αφαιρεσουμε|διαγραφεται|σβηνουμε|αφαιρουμε|αφαιρεσησ?)${NODE}`), 'Διαγραφή κόμβου από λίστα\n1. Βρίσκουμε τον κόμβο και τον προηγούμενό του\n2. Ο δείκτης του προηγούμενου δείχνει στον επόμενο κόμβο\n3. Η μνήμη του κόμβου ελευθερώνεται\nΟι άλλοι κόμβοι δεν μετακινούνται.'],
  [new RegExp(`^(?:τισ )?(?:βασικεσ )?(?:λειτουργιεσ|πραξεισ) ${LIST}$`), 'Λειτουργίες της λίστας\n• Εισαγωγή κόμβου\n• Διαγραφή κόμβου\n• Έλεγχος αν η λίστα είναι κενή\n• Αναζήτηση κόμβου\n• Προσπέλαση των κόμβων και των δεδομένων τους'],
  [new RegExp(`^(?:τα )?(?:πλεονεκτηματα|θετικα) (?:και (?:τα )?(?:μειονεκτηματα|αρνητικα) )(?:που εχει )?${LIST}$`), 'Πλεονεκτήματα της λίστας\n• Το μέγεθός της αλλάζει όσο εκτελείται το πρόγραμμα\n• Εισαγωγή και διαγραφή χωρίς να μετακινηθούν οι άλλοι κόμβοι\n• Δεν χρειάζεται συνεχόμενες θέσεις μνήμης\nΜειονεκτήματα της λίστας\n• Όχι άμεση πρόσβαση: περνάμε από όλους τους προηγούμενους κόμβους\n• Επιπλέον μνήμη για τον δείκτη κάθε κόμβου'],
  [new RegExp(`^(?:τα )?πλεονεκτηματα (?:που εχει )?${LIST}$`), 'Πλεονεκτήματα της λίστας\n• Το μέγεθός της αλλάζει όσο εκτελείται το πρόγραμμα\n• Εισαγωγή και διαγραφή χωρίς να μετακινηθούν οι άλλοι κόμβοι: αλλάζουν μόνο δείκτες\n• Δεν χρειάζεται συνεχόμενες θέσεις μνήμης'],
  [new RegExp(`^(?:τα )?μειονεκτηματα (?:που εχει )?${LIST}$`), 'Μειονεκτήματα της λίστας\n• Δεν έχει άμεση πρόσβαση: για έναν κόμβο περνάμε από όλους τους προηγούμενους\n• Κάθε κόμβος χρειάζεται επιπλέον μνήμη για τον δείκτη του'],
  [new RegExp(`^(?:τα )?πλεονεκτηματα και (?:τα )?μειονεκτηματα (?:τησ χρησησ )?${ARRAY}$`), 'Πλεονεκτήματα των πινάκων\n• Άμεση πρόσβαση σε κάθε στοιχείο με τη θέση του: Α[3]\n• Ένα όνομα για πολλές τιμές του ίδιου τύπου\n• Με μια επανάληψη επεξεργαζόμαστε όλα τα στοιχεία\nΜειονεκτήματα των πινάκων\n• Δεσμεύουν μνήμη για όλα τα στοιχεία τους σε όλη την εκτέλεση\n• Έχουν σταθερό μέγεθος, που ορίζεται από πριν'],
  [new RegExp(`^(?:τα )?πλεονεκτηματα (?:τησ χρησησ )?${ARRAY}$`), 'Πλεονεκτήματα των πινάκων\n• Άμεση πρόσβαση σε κάθε στοιχείο με τη θέση του: Α[3]\n• Ένα όνομα για πολλές τιμές του ίδιου τύπου\n• Με μια επανάληψη επεξεργαζόμαστε όλα τα στοιχεία'],
  [new RegExp(`^(?:το )?(?:ποτε|γιατι) (?:πρεπει να |να |δεν )?(?:χρησιμοποι(?:ουμε|ουνται|ειται|ησουμε)|χρειαζ(?:ομαστε|εται|ονται)|ειναι απαραιτητ\\S+|βαζουμε|θελουμε) (?:ενασ |οι |τουσ )?${ARRAY.replace('(?:α|εσ|ων)', '(?:α|ασ|εσ|ων)')}(?: και ποτε (?:οχι|δεν (?:χρειαζεται|πρεπει)))?$`), 'Πότε χρησιμοποιούμε πίνακα\n• Όταν οι τιμές χρειάζονται ξανά αφού διαβαστούν όλες, π.χ. πόσοι βαθμοί είναι πάνω από τον μέσο όρο\n• Όταν οι τιμές πρέπει να ταξινομηθούν\nΠότε όχι\n• Όταν κάθε τιμή χρειάζεται μία φορά: άθροισμα, μέσος όρος και μέγιστο βρίσκονται και χωρίς πίνακα'],
];
export const ARRAY_DEFINED: Array<[RegExp, string]> = [
  [/^διπλ(?:α|η|ησ) (?:συνδεδεμενη(?:σ)? )?λιστα(?:σ)?$/, 'Διπλά συνδεδεμένη λίστα: μια λίστα όπου κάθε κόμβος έχει δύο δείκτες, έναν στον επόμενο και έναν στον προηγούμενο κόμβο. Τη διασχίζουμε και προς τις δύο κατευθύνσεις.'],
  [/^(?:δισδιαστατ|διδιαστατ)(?:οσ|ου) πινακα(?:σ)?$/, 'Δισδιάστατος πίνακας: ένας πίνακας με γραμμές και στήλες. Κάθε στοιχείο βρίσκεται με δύο δείκτες, πρώτα τη γραμμή και μετά τη στήλη, π.χ. Α[2, 3].'],
  [/^δεικτη(?:σ)?$/, 'Δείκτης\n• Σε πίνακα: ο ακέραιος που δείχνει τη θέση ενός στοιχείου, π.χ. το 3 στο Α[3]\n• Σε λίστα: δείχνει πού βρίσκεται στη μνήμη ο επόμενος κόμβος'],
  [/^δεικτη(?:σ)? (?:ενοσ |του )?πινακα$/, 'Δείκτης πίνακα: ο ακέραιος που δείχνει τη θέση ενός στοιχείου, π.χ. το 3 στο Α[3]. Η πρώτη θέση είναι η 1.'],
  [/^δεικτη(?:σ)? (?:μιασ |τησ |σε |στη |ενοσ |του )?(?:μια )?(?:συνδεδεμενησ? )?(?:λιστασ?|κομβου)$/, 'Δείκτης κόμβου: δείχνει πού βρίσκεται στη μνήμη ο επόμενος κόμβος. Ο δείκτης του τελευταίου κόμβου δεν δείχνει πουθενά.'],
  [/^τετραγωνικοσ? (?:πινακασ?)$|^τετραγωνικου πινακα$/, 'Τετραγωνικός πίνακας: ένας δισδιάστατος πίνακας με ίσο πλήθος γραμμών και στηλών, π.χ. Α[3, 3].'],
  [/^(?:κυρια|πρωτευουσα)(?:σ)? διαγωνιο(?:σ|υ)(?: (?:ενοσ |του )?(?:τετραγωνικου )?πινακα)?$/, 'Κύρια διαγώνιος: τα στοιχεία ενός τετραγωνικού πίνακα που έχουν ίδια γραμμή και στήλη, δηλαδή τα Α[i, i].'],
  [/^παραλληλ(?:οι|ων) πινακ(?:εσ|ων)$/, 'Παράλληλοι πίνακες: πίνακες όπου η ίδια θέση έχει στοιχεία για το ίδιο πράγμα, π.χ. ΟΝ[3] το όνομα και ΒΑΘ[3] ο βαθμός του ίδιου μαθητή.'],
];
export const DIFFER_ARRAY_LIST = new RegExp(`^(?:τη |την |τισ |η |οι )?(?:διαφορα|διαφορεσ|συγκριση) (?:αναμεσα |μεταξυ )?(?:σε |στη |στην |στουσ )?(?:${ARRAY} (?:και|απο|με) ${LIST}|${LIST} (?:και|απο|με) ${ARRAY}|${LIST} (?:και|απο|με) ${ARRAY})$`);
export const ARRAY_LIST_TABLE = { title: 'Πίνακας και συνδεδεμένη λίστα', columns: ['', 'Πίνακας', 'Συνδεδεμένη λίστα'], rows: ['Είδος | στατική δομή | δυναμική δομή', 'Μέγεθος | σταθερό | αλλάζει στην εκτέλεση', 'Θέσεις μνήμης | συνεχόμενες | όχι συνεχόμενες', 'Πρόσβαση | άμεση: Α[3] | από την αρχή, κόμβο με κόμβο', 'Εισαγωγή, διαγραφή | μετακινούνται στοιχεία | αλλάζουν μόνο δείκτες'] };

/* ---------- The cells of an array on the slide ---------- */

const HUES: Array<[RegExp, string]> = [[/^κοκκιν/, 'red'], [/^(?:μπλε|γαλαζι)/, 'blue'], [/^πρασιν/, 'green'], [/^πορτοκαλ/, 'orange'], [/^μ[ωο]β/, 'purple'], [/^καφε/, 'brown'], [/^γκρι/, 'gray'], [/^κιτριν/, 'yellow']];
const ORDER = ['πρωτ', 'δευτερ', 'τριτ', 'τεταρτ', 'πεμπτ', 'εκτ', 'εβδομ', 'ογδο'];
type Cells = { el: DiagramElement & { spec: TableSpec }; /** Value of each place: [row in the drawing, column]. */ at: Array<{ r: number; c: number; v: string; place: string }> };

/** The array, stack or queue that is drawn, place by place. */
function cellsOf(el: DiagramElement): Cells | null {
  if (el.spec.type !== 'table') return null;
  const spec = el.spec, title = spec.title ?? '', array = /^Πίνακας \S+\[(\d+)(?:, (\d+))?\]$/.exec(title), at: Cells['at'] = [];
  if (!array && title !== 'Στοίβα' && title !== 'Ουρά') return null;
  spec.rows.forEach((row, i) => row.forEach((v, c) => {
    if ((array?.[2] || title === 'Στοίβα') && !c) return;
    at.push({ r: i, c, v: v.trim(), place: array?.[2] ? `${i + 1},${c}` : title === 'Στοίβα' ? String(spec.rows.length - i) : String(c + 1) });
  }));
  return { el: el as Cells['el'], at };
}
const redrawn = (el: DiagramElement, spec: DiagramElement['spec'], lang: 'el' | 'en', kind: 'organise' | 'draw_diagram', text?: string): VoiceAction | null => {
  const made = layoutSpec(spec, lang);
  return made && { kind, elementId: el.id, label: made.spec.title, ...(text ? { text } : {}), diagram: { spec: made.spec, layout: made.layout } };
};

const V = '(-?\\d+(?:\\.\\d+)?|[a-zα-ω]{1,12})', THING = '(?:αριθμο |στοιχειο |στοιχεια |τιμη |κομβο |κελι )?';
/** «Το 12», «τη θέση 4», «το Α[2,3]», «το τρίτο στοιχείο», «το μεγαλύτερο». */
function cellSaid(said: string, cells: Cells['at']): Cells['at'][number] | null {
  const s = said.replace(/^(?:(?:το|τη|την|τον|στο|στη|στην|στον|τισ|τα|και) )+/, '').trim(), place = (p: string) => cells.find((q) => q.place === p) ?? null;
  const two = /^(?:θεση |κελι |στοιχειο (?:στη θεση |τησ θεσησ )?)?(?:[α-ωa-z]|αλφα)?\s?\[?(\d+)(?: ?, ?| | και )(\d+)\]?$/.exec(s);
  if (two && cells.some((q) => q.place.includes(','))) return place(`${two[1]},${two[2]}`);
  const one = /^(?:θεση|κελι(?: στη θεση)?|στοιχειο (?:στη|τησ|με) (?:θεση|θεσησ|δεικτη)|θεσεισ) (\d+)$/.exec(s) ?? /^(?:στοιχειο )?(?:[α-ωa-z]|αλφα) ?\[ ?(\d+) ?\]$/.exec(s) ?? /^(?:στοιχειο )?(?:[α-ωa-z]|αλφα) (\d+)$/.exec(s);
  if (one) return place(one[1]);
  const nth = /^(\p{L}+|\d+ο)(?: (?:στοιχειο|κελι|αριθμο|θεση))$/u.exec(s), i = nth ? (/^\d/.test(nth[1]) ? parseInt(nth[1], 10) - 1 : /^τελευται/.test(nth[1]) ? cells.length - 1 : /^μεσαι/.test(nth[1]) && cells.length % 2 ? (cells.length - 1) / 2 : ORDER.findIndex((o) => new RegExp(`^${o}[οη]$`).test(nth[1]))) : -1;
  if (i >= 0) return cells[i] ?? null;
  const most = /^(μεγιστο|μεγαλυτερο|ελαχιστο|μικροτερο)(?: στοιχειο| αριθμο)?$/.exec(s), numbers = cells.filter((q) => /^-?\d+(?:\.\d+)?$/.test(q.v));
  if (most && numbers.length) return numbers.reduce((a, b) => ((/^με/.test(most[1]) ? Number(b.v) > Number(a.v) : Number(b.v) < Number(a.v)) ? b : a));
  const v = new RegExp(`^${THING}${V}$`).exec(s)?.[1];
  return (v && cells.find((q) => q.v && foldGreek(q.v) === v)) || null;
}

/** «Το πρώτο με το τέταρτο». */
const NTH = new RegExp(`^(?:το )?(?:${ORDER.join('|')}|τελευται)ο$`);
const MARK = /^(κυκλωσ(?:ε|εισ)|βαλ(?:ε|εισ) (?:σε )?κυκλο|χρωματισ(?:ε|εισ)|τονισε|μαρκαρ(?:ε|ισε)|βαψε|επισημανε|σημαδεψε|φωτισε|υπογραμμισε|δειξ(?:ε|εισ)|καν(?:ε|εισ))(?: (?:μου|μασ))? (.+)$/;
const OFF = /^(?:βγαλε|σβησε|καθαρισε|αφαιρεσε) (?:τα |τουσ |το |τον |ολα τα |ολουσ τουσ )?(?:χρωματ?α?|κυκλο(?:υσ)?|σημαδια)(?: απο (?:τον πινακα|τη στοιβα|την ουρα|τη λιστα))?$/;
const SET = [new RegExp(`^βαλε (?:το |τον )?${THING}${V} στ(?:η|ο) (?:θεση |κελι |[α-ωa-z] ?)\\[?(\\d+(?:(?: ?, ?| | και )\\d+)?)\\]?$`), new RegExp(`^(?:βαλε|γραψε|αποθηκευσε) στη θεση (\\d+(?:(?:,| και )\\d+)?) (?:το |τον |την τιμη )?${THING}${V}$`), new RegExp(`^(?:(?:κανε|βαλε) )?(?:το |στο )?[α-ωa-z] ?\\[(\\d+(?:[, ]+\\d+)?)\\] ?(?:←|=|ισο με|ισον|να γινει|το)? ?${V}$`)];
const SWAP = /^(?:ανταλλαξε|αντιμεταθεσε|αλλαξε θεση|εναλλαξε|κανε αντιμεταθεση)(?: (?:στο|στα|των|του|το|τα|τισ|μεταξυ(?: των)?))?( θεσεισ| στοιχεια| τιμεσ(?: των θεσεων)?)? (.+?) (?:και|με) (.+)$/, CHANGE = new RegExp(`^(?:αλλαξε|αντικαταστησε) (?:το |τον )?${THING}${V} (?:σε|με) (?:το )?${V}$`);

/** «Κύκλωσε το 12», «βάλε το 20 στη θέση 3», «αντάλλαξε το 8 με το 5»: on the one drawn on the slide. Null: it is none of these. */
export function cellRule(t: string, room: RoomState, pointed: Pointed): VoiceAction | null {
  const all = elementsHere(room).filter((e): e is DiagramElement => e.kind === 'diagram'), lang = room.language === 'en' ? 'en' : 'el';
  const mine = all.filter((e) => cellsOf(e) || e.spec.type === 'nodes'), el = mine.find((e) => e.id === pointed.touchedId || pointed.selectedIds?.includes(e.id)) ?? mine[mine.length - 1];
  if (!el) return null;
  const its = cellsOf(el), nodes = el.spec.type === 'nodes' ? (el.spec as NodesSpec) : null, spec = el.spec as TableSpec, top = spec.head?.length ? 1 : 0;
  if (OFF.test(t)) {
    if (nodes ? !nodes.mark?.length : !spec.tint?.length) return null;
    const plain = { ...el.spec, mark: undefined, tint: undefined } as unknown as DiagramElement['spec'];
    return redrawn(el, plain, lang, nodes ? 'draw_diagram' : 'organise', nodes ? t : undefined);
  }
  // «Βγάλε το πρώτο», «σβήσε τον τελευταίο κόμβο»: of the list that was drawn last, not the whole drawing.
  const gone = nodes?.kind === 'list' && elementsHere(room).filter((e) => e.kind === 'diagram' || e.kind === 'text').pop()?.id === el.id ? /^(?:βγαλε|σβησε|διαγραψε|αφαιρεσε) τον? (\p{L}+ο)(?: στοιχειο| κομβο)?$/u.exec(t) : null;
  const which = gone ? (gone[1] === 'τελευταιο' ? nodes!.data.length - 1 : ORDER.findIndex((o) => gone[1] === `${o}ο`)) : -1;
  if (nodes && which >= 0 && which < nodes.data.length && nodes.data.length > 1)
    return redrawn(el, { ...nodes, data: nodes.data.filter((_, i) => i !== which), mark: nodes.mark?.filter((v) => v !== nodes.data[which]) }, lang, 'draw_diagram', t);
  const mark = MARK.exec(t);
  if (mark && !(/^καν/.test(mark[1]) && !HUES.some(([h]) => mark[2].split(' ').some((w) => h.test(w))))) {
    let what = mark[2].replace(/ (?:μεσα )?(?:στον|στη|στην|του|τησ|στο)(?: (?:πινακα|στοιβασ?|ουρασ?|λιστασ?|δεν[δτ]ρου?))(?: [α-ω])?$/, '').replace(/ χρωμα$/, ''), color = '';
    for (const re of [/^(?:με )?(\S+) (?=\S)/, / (?:με )?(\S+)$/]) { const m = re.exec(what), hue = m && HUES.find(([h]) => h.test(m[1]))?.[1]; if (hue && !color) { color = hue; what = what.replace(re, '').trim(); } }
    if (/(?:^| )(?:γραμμη|στηλη)(?: |$)/.test(what)) return null;
    const across = /^(?:τη |την |τα στοιχεια τησ )?(?:(κυρια|κυριασ|πρωτευουσα|δευτερευουσα|δευτερευουσασ) )?διαγωνιο[συ]?$/.exec(what);
    if (across) {
      const n = spec.rows?.length ?? 0;
      if (!its?.at[0].place.includes(',')) return null;
      if (its.at.length !== n * n) return { kind: 'answer', reply: 'Διαγώνιο έχει μόνο ένας τετραγωνικός πίνακας: με όσες γραμμές τόσες και στήλες.' };
      const second = /^δευτ/.test(across[1] ?? ''), line: Tint[] = Array.from({ length: n }, (_, i) => `${i + 1},${second ? n - i : i + 1}`).map((p) => its.at.find((q) => q.place === p)!).map((q) => ({ row: q.r + top, col: q.c, color: color || 'yellow' }));
      return redrawn(el, { ...spec, tint: [...(spec.tint ?? []).filter((q) => !line.some((f) => f.row === q.row && f.col === q.col)), ...line] }, lang, 'organise');
    }
    const parts = its?.at.some((q) => q.place.includes(',')) ? [what] : what.replace(/^(?:τισ )?θεσεισ (\d+) και (\d+)$/, 'θεση $1 και θεση $2').split(/ και |, ?/);
    if (nodes) {
      const found = parts.map((p) => cellSaid(p, nodes.data.map((v, i) => ({ r: 0, c: i, v, place: '' }))));
      return found.length && found.every(Boolean) ? redrawn(el, { ...nodes, mark: [...new Set([...(nodes.mark ?? []), ...found.map((f) => f!.v)])] }, lang, 'draw_diagram', t) : null;
    }
    const found = parts.map((p) => cellSaid(p, its!.at)), ring = /^(?:κυκλ|βαλ)/.test(mark[1]);
    if (!found.length || !found.every(Boolean)) {
      // «Κύκλωσε το 99»: said plainly, when it can only be about these cells.
      const no = /^(?:το )?(?:αριθμο )?(-?\d+(?:\.\d+)?)$/.exec(what)?.[1];
      return no && elementsHere(room).length === 1 ? { kind: 'none', reply: `Το ${no} δεν υπάρχει στο σχέδιο.` } : null;
    }
    const fresh: Tint[] = found.map((f) => ({ row: f!.r + top, col: f!.c, color: color || (ring ? 'red' : 'yellow'), ...(ring ? { ring: true } : {}) }));
    return redrawn(el, { ...spec, tint: [...(spec.tint ?? []).filter((q) => !fresh.some((f) => f.row === q.row && f.col === q.col)), ...fresh].filter((q) => q.color in CELL_TINTS) }, lang, 'organise');
  }
  // Only an array has places to write in: a stack and a queue change at their ends.
  if (!its || !/^Πίνακας/.test(spec.title ?? '')) return null;
  const put = (changes: Array<[Cells['at'][number], string]>) => redrawn(el, { ...spec, rows: spec.rows.map((row, r) => row.map((v, c) => changes.find(([q]) => q.r === r && q.c === c)?.[1] ?? v)) }, lang, 'organise');
  // «Διάγραψε το 12», «άδειασε το τρίτο κελί»: an array keeps its size, so the place stays and is empty.
  const wiped = /^(?:σβησ|διαγραψ|βγαλ|αφαιρεσ|αδειασ|καθαρισ)(?:ε|εισ) (.+?)(?: απο (?:τον |τη θεση του )?πινακα(?: [α-ωa-z])?)?$/.exec(t), goes = wiped && elementsHere(room).filter((e) => e.kind === 'diagram' || e.kind === 'text').pop()?.id === el.id ? cellSaid(wiped[1], its.at) : null;
  if (goes?.v.trim()) return redrawn(el, { ...spec, rows: spec.rows.map((row, r) => row.map((v, c) => (goes.r === r && goes.c === c ? ' ' : v))), tint: spec.tint?.filter((q) => q.row !== goes.r + top || q.col !== goes.c) }, lang, 'organise');
  const shown = (v: string) => (v.length === 1 ? v.toUpperCase() : v);
  const [first, second, third] = SET.map((re) => re.exec(t)), set = first ? [first[2], first[1]] : second ? [second[1], second[2]] : third ? [third[1], third[2]] : null;
  const cell = set && its.at.find((q) => q.place === set[0].replace(/(?: και |[, ])+/, ','));
  if (set) return cell ? put([[cell, shown(set[1])]]) : its.at[0].place.includes(',') ? null : { kind: 'answer', reply: `Ο πίνακας έχει θέσεις από 1 έως ${its.at.length}: θέση ${set[0]} δεν υπάρχει.` };
  // «Άλλαξε τη θέση 1 με τη θέση 4», «ανακάτεψε τις θέσεις 2 και 5»: what they hold.
  const swap = SWAP.exec(t.replace(/^(?:αλλαξε|ανακατεψε|μπερδεψε|βαλε αναποδα)(?: (?:τα στοιχεια|τισ τιμεσ|το περιεχομενο))? (?:(?:στη|στισ|των|τη|την|τησ|τισ) )?(?:θεση|θεσεισ|θεσεων|θεσησ) (\d+) (?:με|και) (?:(?:τη|την|τησ|στη) )?(?:(?:θεση|θεσησ) )?(\d+)$/, 'ανταλλαξε θεσεισ $1 και $2'));
  if (swap) {
    const by = /θεσ/.test(swap[1] ?? ''), [a, b] = [swap[2], swap[3]].map((s) => cellSaid(by ? `θεση ${s.replace(/\D+/g, '')}` : NTH.test(s) ? `${s} στοιχειο` : s, its.at));
    const out = by && !its.at[0].place.includes(',') ? [swap[2], swap[3]].map((s) => s.replace(/\D+/g, '')).find((n) => n && !its.at.some((q) => q.place === n)) : undefined;
    if (out) return { kind: 'answer', reply: `Ο πίνακας έχει θέσεις από 1 έως ${its.at.length}: θέση ${out} δεν υπάρχει.` };
    return a && b && a !== b ? put([[a, b.v], [b, a.v]]) : null;
  }
  const change = CHANGE.exec(t), old = change && its.at.find((q) => q.v && foldGreek(q.v) === change[1]);
  return old ? put([[old, shown(change![2])]]) : null;
}

/* ---------- Exercises with a tested solution ---------- */

interface Exercise { topic: GlossaTopic | 'list' | 'stack' | 'queue'; text: string; solution: { text: string; code?: 'glossa' } }
/** Of lists, stacks and queues: answered in words, as the exams ask them. */
const IN_WORDS: Exercise[] = [
  { topic: 'list', text: 'Δίνεται η απλά συνδεδεμένη λίστα 5 → 8 → 12 → 20.\nα) Ποιοι δείκτες αλλάζουν για να μπει ο κόμβος 10 ανάμεσα στο 8 και στο 12;\nβ) Ποιος δείκτης αλλάζει μετά, για να διαγραφεί ο κόμβος 12;\nγ) Ποια είναι η λίστα στο τέλος;',
    solution: { text: 'Λύση\nα) Ο δείκτης του 10 δείχνει στο 12 και ο δείκτης του 8 δείχνει στο 10.\nβ) Ο δείκτης του 10 δείχνει πια στο 20.\nγ) 5 → 8 → 10 → 20' } },
  { topic: 'list', text: 'Οι κόμβοι μιας λίστας βρίσκονται στις θέσεις μνήμης:\n• θέση 10: Α, δείκτης 40\n• θέση 20: Γ, δείκτης 50\n• θέση 40: Β, δείκτης 20\n• θέση 50: Δ, τελευταίος κόμβος\nα) Με ποια σειρά διαβάζονται, αν η κεφαλή δείχνει στη θέση 10;\nβ) Ο κόμβος Ε γράφεται στη θέση 30 και μπαίνει ανάμεσα στο Β και στο Γ. Ποιοι δείκτες αλλάζουν;',
    solution: { text: 'Λύση\nα) Α, Β, Γ, Δ: από τη θέση 10 στην 40, μετά στην 20 και μετά στην 50.\nβ) Ο δείκτης του Ε γίνεται 20, όπου βρίσκεται το Γ. Ο δείκτης του Β γίνεται 30, όπου βρίσκεται το Ε.' } },
  { topic: 'stack', text: 'Σε μια άδεια στοίβα 4 θέσεων γίνονται με τη σειρά:\nώθηση 5, ώθηση 8, απώθηση, ώθηση 3, ώθηση 7, απώθηση, ώθηση 2\nα) Ποια στοιχεία βγήκαν;\nβ) Ποια στοιχεία έχει στο τέλος, από τη βάση προς την κορυφή;\nγ) Ποια είναι η τιμή της top;',
    solution: { text: 'Λύση\nα) Βγήκαν το 8 και μετά το 7.\nβ) 5, 3, 2\nγ) top = 3' } },
  { topic: 'queue', text: 'Σε μια άδεια ουρά 5 θέσεων γίνονται με τη σειρά:\nεισαγωγή Α, εισαγωγή Β, εξαγωγή, εισαγωγή Γ, εισαγωγή Δ, εξαγωγή\nα) Ποια στοιχεία βγήκαν;\nβ) Ποια στοιχεία έχει στο τέλος;\nγ) Ποιες είναι οι τιμές των front και rear;',
    solution: { text: 'Λύση\nα) Βγήκαν το Α και μετά το Β.\nβ) Γ, Δ\nγ) front = 3 και rear = 4' } },
];
const NAMES: Record<string, string> = { max: 'Μέγιστο_και_θέση', above: 'Πάνω_από_τον_μέσο', find: 'Σειριακή_αναζήτηση', sort: 'Φθίνουσα_ταξινόμηση', names: 'Νικητής', rows: 'Άθροισμα_γραμμών', stack: 'Στοίβα_με_πίνακα', gcd: 'Μέγιστος_διαιρέτης', minmax: 'Ελάχιστο_και_μέγιστο', vat: 'Λογαριασμός', clock: 'Διάρκεια', pass: 'Περνά_το_μάθημα', water: 'Χρέωση_νερού', season: 'Εποχή', mean: 'Μέσος_όρος', digits: 'Άθροισμα_ψηφίων', valid: 'Έλεγχος_βαθμού' };
/** The short names of our solutions, as a class reads them. */
const RENAMED: Record<string, Record<string, string>> = {
  vat: { τ: 'τιμή', ν: 'τεμάχια' }, clock: { δ: 'διάρκεια' }, pass: { α: 'προφορικός', β: 'γραπτός' }, water: { κ: 'κυβικά' }, season: { μ: 'μήνας' }, mean: { χ: 'x', σ: 'Σ', ν: 'πλήθος' }, digits: { ν: 'x', σ: 'Σ' }, valid: { β: 'βαθμός', λ: 'λάθη' },
  max: { θ: 'θέση' }, above: { σ: 'Σ', π: 'πλήθος' }, find: { κ: 'key', θ: 'θέση' }, sort: { β: 'temp' }, names: { θ: 'θέση', ΕΠ: 'ΕΠΙΔ' }, rows: { σ: 'Σ', μ: 'μέγιστο', θ: 'γραμμή' }, stack: { Σ: 'Στοίβα', κ: 'top', χ: 'x' }, gcd: { χ: 'x', ψ: 'y', υ: 'z' }, minmax: { ε: 'ελάχιστο', μ: 'μέγιστο', λ: 'μέγιστο' },
};
/** …where one name does two things. */
const REWORDED: Record<string, Array<[RegExp, string]>> = {
  above: [[/Θ\[7\], Σ/, 'Θ[7], Σ, ΜΟ'], [/Σ ← Σ \/ 7/, 'ΜΟ ← Σ / 7'], [/Θ\[i\] > Σ/, 'Θ[i] > ΜΟ'], [/ΓΡΑΨΕ Σ, /, 'ΓΡΑΨΕ ΜΟ, ']],
  minmax: [[/i, μέγιστο, μέγιστο/, 'i, ελάχιστο, μέγιστο'], [/Ακρα\(Α, μέγιστο, μέγιστο\)/, 'Ακρα(Α, ελάχιστο, μέγιστο)'], [/ΓΡΑΨΕ μέγιστο, μέγιστο/, 'ΓΡΑΨΕ ελάχιστο, μέγιστο'], [/Ακρα(?=\()/g, 'Άκρα']],
};
/** «Από ΓΙΑ σε ΟΣΟ» changes a program that is not in its words. */
const TASKS = GLOSSA_TASKS.filter((t) => t.id !== 'rewrite');
export const exerciseIds = (): string[] => TASKS.map((t) => t.id);
const ofTask = (id: string): Exercise => {
  const task = TASKS.find((t) => t.id === id)!, names = RENAMED[id] ?? {};
  const clear = (s: string) => (REWORDED[id] ?? []).reduce((x, [re, to]) => x.replace(re, to), s.replace(/'[^']*'|(?<![\p{L}_])\p{L}+(?![\p{L}_])/gu, (w) => names[w] ?? w));
  const solution = clear(glossaKey(id)!.solution.replace(/<-/g, '←')).replace(/^(ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)/m, '\n$1').replace(/^(\s*ΠΡΟΓΡΑΜΜΑ )\S+/, `$1${NAMES[id] ?? 'Λύση'}`);
  return { topic: task.topic, text: task.text.el, solution: { text: tidyProgram(solution, 'glossa'), code: 'glossa' } };
};
export const everyExercise = (): Exercise[] => [...TASKS.map((t) => ofTask(t.id)), ...IN_WORDS];

const WHOSE = '(?: (?:για (?:την ταξη|τουσ μαθητεσ|τα παιδια|εξασκηση|το σπιτι|ολουσ)|στην ταξη|στουσ μαθητεσ|(?:τησ )?γ λυκειου))?';
const ASKS_EXERCISE = new RegExp(`^(?:γραψ(?:ε|εισ)|βαλ(?:ε|εισ)|δωσ(?:ε|εισ)|φτιαξ(?:ε|εισ)|φερε|δειξε|θελω|προτεινε)(?: (?:μου|μασ|τουσ))? (?:(?:μια|αλλη μια|μια αλλη|αλλη|ακομα μια|ακομη μια|κι αλλη) )?(?:απλη |ευκολη |νεα |μικρη )?(?:ασκηση|ερωτηση εξετασεων)(?: εξασκησησ)?${WHOSE} (?:με|για|πανω σε|πανω|σε|στουσ|στισ|στη|στην|στον|απο|τησ|του|των) (?:τουσ |τισ |τη |την |τον |μια |εναν? |χρηση )?(.+?)${WHOSE}$`);
const ABOUT: Array<[RegExp, (e: Exercise, id?: string) => boolean]> = [
  [/^(?:δισδιαστατ|διδιαστατ)\S* ?(?:πινακ\S*)?$/, (_, id) => id === 'rows'],
  [/^(?:παραλληλ)\S* πινακ\S*$/, (_, id) => id === 'names'],
  [/^(?:μονοδιαστατ\S* )?πινακ(?:α|εσ|ων)$/, (e, id) => e.topic === 'arrays' && id !== 'stack'],
  [/^(?:ταξινομηση|φυσαλιδα|ταξινομησησ)(?: πινακα)?$/, (_, id) => id === 'sort'],
  [/^(?:σειριακη )?αναζητηση(?:σ)?(?: σε πινακα)?$/, (_, id) => id === 'find'],
  [/^(?:απλα )?(?:συνδεδεμεν\S* )?λιστ(?:α|εσ|ασ|ων)$/, (e) => e.topic === 'list'],
  [/^στοιβ(?:α|εσ|ασ|ων)$/, (e, id) => e.topic === 'stack' || id === 'stack'],
  [/^ουρ(?:α|εσ|ασ|ων)$/, (e) => e.topic === 'queue'],
  [/^(?:(?:τη )?δομη )?(?:τησ )?(?:επαναληψησ?|επαναληψεισ|βροχουσ?)$/, (e) => e.topic === 'loops'],
  [/^(?:(?:τη )?δομη )?(?:τησ )?επιλογησ?$/, (e) => e.topic === 'choice'],
  [/^(?:(?:τη )?δομη )?(?:τησ )?ακολουθιασ?$/, (e) => e.topic === 'sequence'],
  [/^υποπρογραμματα$/, (e) => e.topic === 'subprograms'], [/^συναρτησ(?:η|εισ|ησ)$/, (_, id) => id === 'gcd'], [/^διαδικασι(?:α|εσ|ασ)$/, (_, id) => id === 'minmax'],
];
const plainText = (s: string) => foldGreek(s).replace(/[^\p{L}\d]+/gu, '');
const textsOf = (room: RoomState) => room.pages.flatMap((p) => p.elements).filter((e): e is TextElement => e.kind === 'text').map((e) => plainText(e.text));

/** «Γράψε μια άσκηση με πίνακες»: one that is not in the lesson yet. Undefined: all of them are, or it is about something else. */
export function exerciseRule(t: string, room: RoomState): VoiceAction | undefined {
  const about = ASKS_EXERCISE.exec(t)?.[1], fits = about && ABOUT.find(([re]) => re.test(about))?.[1];
  if (!fits) return undefined;
  const written = textsOf(room), all = [...IN_WORDS.map((e) => ({ e, id: undefined as string | undefined })), ...TASKS.map((x) => ({ e: ofTask(x.id), id: x.id as string | undefined }))].filter((x) => fits(x.e, x.id));
  const next = all.find((x) => !written.some((w) => w.includes(plainText(x.e.text))));
  return next && { kind: 'write_on_board', text: `Άσκηση\n${next.e.text}` };
}

const ASKS_SOLUTION = /^(?:ποια ειναι η (?:σωστη )?(?:λυση|απαντηση)(?: (?:τησ ασκησησ|τησ))?$|λυσ(?:ε|εισ|τε)(?: (?:μου|μασ))?(?: (?:την|τη|το|αυτη|αυτην))*(?: (?:ασκηση|προβλημα))?|(?:γραψ(?:ε|εισ)|δειξ(?:ε|εισ)|βαλ(?:ε|εισ)|δωσ(?:ε|εισ)|φτιαξε|φερε)(?: (?:μου|μασ|τουσ))? (?:τη |την |και τη )?(?:ενδεικτικη |σωστη )?(?:λυση|απαντηση)(?: (?:τησ|του|για (?:την|το)))?(?: (?:ασκησησ|ασκηση|προβληματοσ))?)$/;
/** An exercise of informatics written by someone else: what it asks for, in words. */
const isExercise = (e: TextElement): boolean => { const t = foldGreek(e.text).trim(); return !e.code && e.text.length > 40 && (/^(?:\d+[.)] ?)?(?:ασκηση|προβλημα|θεμα)/.test(t) || /(?<!\p{L})να (?:γραφει|γραψετε|αναπτυχθει|αναπτυξετε|υλοποι|βρεθει|βρειτε|υπολογι|σχεδιασ|δειξετε|συμπληρω|εξηγησετε)|(?<!\p{L})(?:γραψτε|υλοποιηστε|διαβαστε|διαβαζετε|υπολογιστε|σχεδιαστε|βρειτε|περιγραψτε) /u.test(t)); };

/** «Λύσε την», «γράψε τη λύση από κάτω»: of the exercise on the slide, or of the last one before it. */
export function solutionRule(t: string, room: RoomState, programs: boolean): VoiceAction | undefined {
  if (!ASKS_SOLUTION.test(t)) return undefined;
  const here = room.pages.findIndex((p) => p.id === room.currentPageId), before = room.pages.slice(0, here + 1).reverse();
  for (const page of before) {
    const texts = page.elements.filter((e): e is TextElement => e.kind === 'text').reverse();
    for (const e of texts) {
      const words = plainText(e.text), known = e.text.length > 40 ? everyExercise().find((x) => words.includes(plainText(x.text))) : undefined;
      if (known) return { kind: 'write_on_board', text: known.solution.text, ...(known.solution.code ? { code: known.solution.code } : {}) };
      if (!programs || !isExercise(e)) continue;
      const f = foldGreek(e.text), told = /λιστ|στοιβ|ουρ(?:α|ασ|εσ)(?!\p{L})|δεν[δτ]ρ|γραφ(?:οσ|ου|ο)(?!\p{L})/u.test(f) && !/αλγοριθμ|προγραμμ|υλοποι|γλωσσα/.test(f);
      return told ? { kind: 'write_notes', length: 'short', text: `Λύση της άσκησης: ${e.text.replace(/\s+/g, ' ').slice(0, 500)}` } : { kind: 'write_program', text: `Γράψε τη λύση της άσκησης: ${e.text.replace(/\s+/g, ' ').slice(0, 560)}`, program: 'program' };
    }
    // An equation on this slide is another lesson's work.
    if (page.elements.some((e) => e.kind === 'math')) return undefined;
  }
  return undefined;
}
