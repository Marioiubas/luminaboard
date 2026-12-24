/** Finds a place such as `2433/2.6` in the decision that sets what is examined this year. */
import { SYLLABUS, examDecisionOf } from '../curriculum/index';

export interface ExamPlace { ref: string; bookId: string; section: string; title: string; chapter: string | null; chapterTitle: string }

/** What the subject's own exam covers: the national and the school's exams are never mixed. */
const entriesOf = (subjectId: string) => { const d = examDecisionOf(subjectId); return d ? SYLLABUS.entries.filter((e) => e.decision === d.id && e.subjects.includes(subjectId)) : []; };
const clean = (s: string) => s.replace(/^(?:Παρ\.|Κεφάλαιο|Ενότητα)\s*/i, '').replace(/^(?:[Α-Ω]\.)?[\d.]+[.:]?\s*/, '').replace(/\s*\((?:χωρίς|εκτός|έως|μόνο|θα |Από )[\s\S]*$/i, '').replace(/[.\s]+$/, '');

/** Latin has no numbered paragraphs: the decision names each point of grammar. In its order; `latin/bos` is a place. */
export const LATIN_POINTS: Record<string, string> = {
  'second-year': 'Η ύλη που έχει διδαχθεί στη Β΄ ΓΕ.Λ.',
  'pass-present': 'Η οριστική του παθητικού ενεστώτα της γ΄ συζυγίας', 'infinitive-pass-present': 'Το απαρέμφατο του παθητικού ενεστώτα της γ΄ συζυγίας', deponents: 'Τα αποθετικά ρήματα της γ΄ συζυγίας', 'pass-future': 'Η οριστική του παθητικού μέλλοντα της γ΄ και δ΄ συζυγίας', fio: 'Το ρήμα fio', 'pass-imperfect': 'Η οριστική του παθητικού παρατατικού και των αποθετικών ρημάτων',
  'participle-perfect': 'Η μετοχή του παθητικού παρακειμένου', 'do-compounds': 'Τα σύνθετα του do', cause: 'Το εξωτερικό και το εσωτερικό αναγκαστικό αίτιο', 'infinitive-perfect': 'Το απαρέμφατο του ενεργητικού παρακειμένου', quidam: 'Η αόριστη αντωνυμία quidam, quaedam, quiddam (ουσιαστική) και quoddam (επιθετική)', 'acc-infinitive': 'Το ειδικό απαρέμφατο', bos: 'Το ουσιαστικό bos',
  'pass-perfect': 'Οι συντελεσμένοι χρόνοι της παθητικής φωνής', 'infinitive-perfect-passive': 'Το απαρέμφατο του παθητικού παρακειμένου', superlative: 'Ο υπερθετικός των επιθέτων', quality: 'Η γενική και η αφαιρετική της ιδιότητας', 'ablative-absolute': 'Η απόλυτη αφαιρετική', 'cado-caedo': 'Τα ρήματα cado και caedo και τα σύνθετά τους', 'participle-present': 'Η μετοχή του ενεστώτα', 'participle-present-deponent': 'Η μετοχή του ενεστώτα των αποθετικών ρημάτων', 'participle-future': 'Η μετοχή του μέλλοντα', 'participle-future-deponent': 'Η μετοχή του μέλλοντα των αποθετικών ρημάτων', 'participle-use': 'Η χρήση της μετοχής', 'periphrastic-active': 'Η ενεργητική περιφραστική συζυγία',
  'infinitive-future': 'Το απαρέμφατο του μέλλοντα', 'mihi-nomen': 'Η έκφραση est mihi nomen', dum: 'Ο σύνδεσμος dum + οριστ. του ενεστώτα',
  'subjunctive-present': 'Η υποτακτική του ενεργητικού ενεστώτα', 'subjunctive-present-passive': 'Η υποτακτική του παθητικού ενεστώτα', 'subjunctive-use': 'Η χρήση της υποτακτικής', 'subjunctive-imperfect': 'Η υποτακτική του ενεργητικού και παθητικού παρατατικού', sequence: 'Η ακολουθία των χρόνων', 'subjunctive-perfect': 'Η υποτακτική του ενεργητικού παρακειμένου', 'subjunctive-perfect-passive': 'Η υποτακτική του παθητικού παρακειμένου', 'subjunctive-pluperfect': 'Η υποτακτική του ενεργητικού υπερσυντελίκου', 'subjunctive-pluperfect-passive': 'Η υποτακτική του παθητικού υπερσυντελίκου',
  'cum-historic': 'Ο ιστορικός και ο χρονικός cum', quod: 'Προτάσεις ουσιαστικές με το quod', 'imperative-active': 'Η προστακτική του ενεργητικού ενεστώτα', 'imperative-future': 'Η προστακτική του ενεργητικού μέλλοντα', 'imperative-passive': 'Η προστακτική του παθητικού ενεστώτα και μέλλοντα', prohibition: 'Η απαγόρευση', 'imperative-use': 'Παρατηρήσεις για τη χρήση της προστακτικής',
  degrees: 'Τα παραθετικά των επιθέτων', 'degrees-er-lis': 'Ο υπερθετικός των επιθέτων σε -er και-lis', 'degrees-periphrastic': 'Περιφραστικός σχηματισμός των παραθετικών', adverbs: 'Ο σχηματισμός των επιρρημάτων', 'adverb-degrees': 'Τα παραθετικά των επιρρημάτων', 'second-term': 'Ο β΄ όρος της σύγκρισης', 'degrees-irregular': '«Ανώμαλα» παραθετικά', 'maior-natu': 'Οι εκφράσεις maior natu και minor natu', 'comparative-absolute': 'Παρατηρήσεις για τη χρήση του συγκριτικού (απόλυτη σύγκριση)', 'no-indicative': 'Η απουσία της οριστικής στον πλάγιο λόγο',
  place: 'Ο προσδιορισμός του τόπου', time: 'Ο προσδιορισμός του χρόνου', eo: 'Το ρήμα eo, ii(ivi), itum, ire', genitive: 'Οι χρήσεις της γενικής', dative: 'Οι χρήσεις της δοτικής', ablative: 'Οι χρήσεις της αφαιρετικής',
  gerund: 'Το γερούνδιο', gerundive: 'Το γερουνδιακό', 'periphrastic-passive': 'Η παθητική περιφραστική συζυγία', 'gerundive-agent': 'Το ποιητικό αίτιο του γερουνδιακού', supine: 'Το σουπίνο', purpose: 'Ο προσδιορισμός του σκοπού',
  causal: 'Οι αιτιολογικές προτάσεις', final: 'Οι τελικές προτάσεις', consecutive: 'Οι επιρρηματικές συμπερασματικές προτάσεις', temporal: 'Οι χρονικές προτάσεις', 'cum-uses': 'Χρήσεις του συνδέσμου cum', conditional: 'Οι υποθετικοί λόγοι', adversative: 'Οι εναντιωματικές προτάσεις', concessive: 'Οι παραχωρητικές προτάσεις', comparative: 'Οι παραβολικές προτάσεις', 'conditional-comparative': 'Οι υποθετικές παραβολικές προτάσεις', relative: 'Οι αναφορικές προτάσεις',
  'direct-question': 'Οι ευθείες ερωτήσεις', 'indirect-question': 'Οι πλάγιες ερωτήσεις', volitive: 'Οι βουλητικές προτάσεις', 'consecutive-noun': 'Οι ουσιαστικές συμπερασματικές προτάσεις', fear: 'Οι ενδοιαστικές προτάσεις και οι ουσιαστικές προτάσεις που εισάγονται με το quominus, το ne και το quin.', 'sequence-review': 'Ακολουθία των χρόνων', 'ut-uses': 'Ανακεφαλαίωση των χρήσεων του συνδέσμου ut', 'indirect-speech': 'Ο πλάγιος λόγος', 'gerundive-attraction': 'Η γερουνδιακή έλξη και ο προσδιορισμός του σκοπού', 'pronominal-adjectives': 'Τα αντωνυμικά επίθετα.',
};
/** Two lines of the decision read almost alike: the second is a revision. */
const LATIN_TITLES: Record<string, string> = { 'second-year': 'Κλίσεις και ενεργητική φωνή (ύλη της Β΄ Λυκείου)', 'sequence-review': 'Ακολουθία των χρόνων: ανακεφαλαίωση' };
const LATIN_INTRO = 'Εισαγωγή: γλώσσα και λογοτεχνία', LATIN_TEXTS = 'Κείμενα';
/** The introduction and the lessons, each with the start of its line and the book it is in. */
const LATIN_READING: Record<string, [starts: string, title: string, bookId: string, chapterTitle: string]> = {
  'intro-language': ['Η λατινική γλώσσα', 'Η λατινική γλώσσα', '2395', LATIN_INTRO], 'intro-birth': ['Η γένεση της ρωμαϊκής λογοτεχνίας', 'Η γένεση της ρωμαϊκής λογοτεχνίας', '2395', LATIN_INTRO], 'intro-ages': ['Εποχές της ρωμαϊκής λογοτεχνίας', 'Εποχές της ρωμαϊκής λογοτεχνίας', '2395', LATIN_INTRO],
  'intro-traits': ['Γενικά χαρακτηριστικά της ρωμαϊκής', 'Γενικά χαρακτηριστικά της ρωμαϊκής λογοτεχνίας', '2395', LATIN_INTRO], 'intro-early': ['Προκλασική εποχή', 'Προκλασική εποχή', '2395', LATIN_INTRO], 'intro-classical': ['Κλασική εποχή', 'Κλασική εποχή', '2395', LATIN_INTRO],
  'lessons-16-20': ['Μαθήματα XVI-XX', 'Μαθήματα XVI–XX', '2395', LATIN_TEXTS], 'lessons-21-50': ['Μαθήματα XXI-L', 'Μαθήματα XXI–L', '2400', LATIN_TEXTS],
};
export const LATIN_ORDER: string[] = [...Object.keys(LATIN_READING), ...Object.keys(LATIN_POINTS)].map((k) => `latin/${k}`);

/** Λατινικά Β΄: the two ages stand in one line of its decision, and so do its fifteen lessons. */
const LATIN_LESSONS = ['Ο εξόριστος ποιητής', 'Διδώ και Αινείας', 'Η περιπέτεια της Ανδρομέδας', 'Τα ήθη των αρχαίων Ρωμαίων', 'Ένας «λάτρης» του Βιργιλίου', 'Οι νόμοι', 'Ετοιμασίες για ξεχειμώνιασμα', 'Όταν βγεις στο κυνήγι…', 'Η εγκαθίδρυση της δημοκρατίας στη Ρώμη', 'Η προφητεία του Δία', 'Η Ρώμη και η Καρχηδόνα', 'Ο ύπατος Αιμίλιος Παύλος και το σκυλάκι της κόρης του', 'Πώς η γνώση νίκησε τη δεισιδαιμονία', 'Ένα φοβερό όνειρο', 'Τα ήθη των Γερμανών'];
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
/** The Latin phrases used in Modern Greek: how the line begins, and how the phrase is written. */
export const LATIN_PHRASES: Record<string, [starts: string, title: string]> = {
  'ante-christum': ['A.C. (ante Christum)', 'A.C. (ante Christum)'],
  'anno-domini': ['A.D. Anno Domini', 'A.D. (Anno Domini)'],
  'ad-hominem': ['ad hominem', 'ad hominem'],
  'ad-populum': ['ad populum', 'ad populum'],
  'altera-pars': ['altera pars', 'altera pars'],
  'alter-ego': ['alter ego', 'alter ego'],
  'ante-meridiem': ['A.M. (Ante Meridiem)', 'A.M. (Ante Meridiem)'],
  'a-posteriori': ['a posteriori', 'a posteriori'],
  'a-priori': ['a priori', 'a priori'],
  'circa': ['ca., cir., circ. (circa)', 'ca. (circa)'],
  'carpe-diem': ['carpe diem', 'carpe diem'],
  'casus-belli': ['casus belli', 'casus belli'],
  'curriculum-vitae': ['Curriculum Vitae', 'Curriculum Vitae (CV)'],
  'de-facto': ['de facto', 'de facto'],
  'de-jure': ['de jure', 'de jure'],
  'erga-omnes': ['erga omnes', 'erga omnes'],
  'et-alii': ['et alii, et al.', 'et alii (et al.)'],
  'et-cetera': ['et cetera, etc.', 'et cetera (etc.)'],
  'ex-cathedra': ['ex cathedra', 'ex cathedra'],
  'exempli-gratia': ['exempli gratia, e.g.', 'exempli gratia (e.g.)'],
  'ex-officio': ['ex officio', 'ex officio'],
  'in-medias-res': ['in medias res', 'in medias res'],
  'in-memoriam': ['in memoriam', 'in memoriam'],
  'lapsus-linguae': ['lapsus linguae', 'lapsus linguae'],
  'lapsus-calami': ['lapsus calami', 'lapsus calami'],
  'mea-culpa': ['mea culpa', 'mea culpa'],
  'memorandum': ['memorandum', 'memorandum'],
  'modus-operandi': ['modus operandi', 'modus operandi (M.O.)'],
  'modus-vivendi': ['modus vivendi', 'modus vivendi'],
  'moratorium': ['moratorium', 'moratorium'],
  'mutatis-mutandis': ['mutatis mutandis', 'mutatis mutandis'],
  'passim': ['passim', 'passim'],
  'persona-grata': ['persona grata', 'persona grata'],
  'persona-non-grata': ['persona non grata', 'persona non grata'],
  'placebo': ['placebo', 'placebo'],
  'post-meridiem': ['P.M. (Post Meridiem)', 'P.M. (Post Meridiem)'],
  'primus-inter-pares': ['primus inter pares', 'primus inter pares'],
  'prima-facie': ['prima facie', 'prima facie'],
  'scripta-manent': ['scripta manent', 'scripta manent'],
  'sic': ['(sic)', '(sic)'],
  'sine-qua-non': ['sine qua non', 'sine qua non'],
  'si-opus-sit': ['s.o.s. (si opus sit)', 's.o.s. (si opus sit)'],
  'status-quo': ['status quo', 'status quo'],
  'sui-generis': ['sui generis', 'sui generis'],
  'tabula-rasa': ['tabula rasa', 'tabula rasa'],
  'terra-incognita': ['terra incognita', 'terra incognita'],
  'urbi-et-orbi': ['urbi et orbi', 'urbi et orbi'],
  'verbatim': ['verbatim', 'verbatim'],
  'versus': ['vs. (versus)', 'vs. (versus)'],
};
const LATIN_READING_B: typeof LATIN_READING = {
  'intro-evolution': ['Η εξέλιξη της ρωμαϊκής λογοτεχνίας:', 'Προκλασική και κλασική εποχή', '2395', LATIN_INTRO],
  ...Object.fromEntries(LATIN_LESSONS.map((title, i) => [`lesson-${i + 1}`, ['Ενότητες I-XV', `Μάθημα ${NUMERALS[i]}: ${title}`, '2395', LATIN_TEXTS]])),
  ...Object.fromEntries(Object.entries(LATIN_PHRASES).map(([id, [starts, title]]) => [`phrase-${id}`, [starts, title, '2395', 'Λατινικές φράσεις στα Νέα Ελληνικά']])),
};
const LATIN_READ = { ...LATIN_READING, ...LATIN_READING_B };
export const LATIN_B_ORDER: string[] = ['intro-language', 'intro-birth', 'intro-ages', 'intro-traits', ...Object.keys(LATIN_READING_B)].map((k) => `latin/${k}`);
/** Ancient Greek: the decision names units 1–21 of one book and «all the material of the Gymnasium». Our own headings for the second, and each introduction with its line. */
const GYMNASIUM: Record<string, string> = {
  'nouns-12': 'Ουσιαστικά α΄ και β΄ κλίσης', 'nouns-3': 'Αφωνόληκτα, ενρινόληκτα και σιγμόληκτα της γ΄ κλίσης', adjectives: 'Επίθετα, παραθετικά και επιρρήματα', pronouns: 'Αντωνυμίες και άρθρο', verbs: 'Βαρύτονα ρήματα και εἰμί', aorist2: 'Αόριστος β΄', contracted: 'Συνηρημένα ρήματα', participles: 'Η μετοχή', infinitives: 'Το απαρέμφατο', syntax: 'Προσδιορισμοί και άλλες λειτουργίες',
};
const INTROS: Record<string, [starts: string, title: string]> = {
  'intro-socrates': ['Κεφ. Δ2', 'Οι φιλοσοφικές ιδέες του Σωκράτη'], 'intro-trial': ['Κεφ. Δ3', 'Η δίκη και ο θάνατος του Σωκράτη'], 'intro-plato': ['Κεφ. Ε1', 'Ο βίος του Πλάτωνα'], 'intro-protagoras': ['Β. Η φιλοσοφική σημασία', 'Πρωταγόρας'], 'intro-myth': ['Γ. Ο μύθος του Πρωταγόρα', 'Ο μύθος του Πρωταγόρα και οι πρόδρομοί του'],
  'intro-youth': ['1. Νεανικές φιλοδοξίες', 'Νεανικές φιλοδοξίες και απογοητεύσεις του Πλάτωνα'], 'intro-writing': ['2. Η συγγραφή της Πολιτείας', 'Η συγγραφή της Πολιτείας'], 'intro-persons': ['3. Η σκηνοθεσία', 'Πολιτεία: σκηνοθεσία και πρόσωπα'], 'intro-republic': ['6. Οι τρεις τάξεις', 'Εισαγωγή στην Πολιτεία'],
  'intro-guardians': ['8. Η αγωγή των φυλάκων', 'Η αγωγή των φυλάκων'], 'intro-kings': ['12. Οι φιλόσοφοι-βασιλείς', 'Οι φιλόσοφοι-βασιλείς'], 'intro-justice': ['13. Η δικαιοσύνη', 'Η δικαιοσύνη στην Πολιτεία'], 'intro-cave': ['Η αλληγορία του σπηλαίου', 'Η αλληγορία του σπηλαίου'],
  'intro-aristotle': ['Πότε και πού γεννήθηκε', 'Ο βίος του Αριστοτέλη'], 'intro-academy': ['Ο Αριστοτέλης στην Ακαδημία', 'Ο Αριστοτέλης στην Ακαδημία'], 'intro-macedonia': ['Ο Αριστοτέλης στη Μακεδονία', 'Ο Αριστοτέλης στη Μακεδονία'], 'intro-lyceum': ['Επιστροφή του Αριστοτέλη', 'Ο Αριστοτέλης στο Λύκειο'], 'intro-end': ['Ο Αριστοτέλης εγκαταλείπει', 'Το τέλος της ζωής του Αριστοτέλη'],
  'intro-ethics': ['Εισαγωγή (ολόκληρη)', 'Ἠθικά Νικομάχεια'], 'intro-politics': ['Εισαγωγή (ολόκληρη)', 'Πολιτικά'],
};
/** The taught texts, by the number the decision gives them. */
const TAUGHT: Record<string, [starts: string, title: string]> = {
  t1: ['Α.1 ', 'Γιατί φιλοσοφεί ο άνθρωπος;'], t2: ['Α.2 ', 'Η πρακτική και πολιτική διάσταση της φιλοσοφίας'], t3: ['Α.3 ', 'Φιλοσοφία και ευδαιμονία'], t4: ['Β.4 ', 'Πρωταγόρειος μύθος: τα ζώα'], t5: ['Β.5 ', 'Πρωταγόρειος μύθος: η κλοπή της φωτιάς'], t6: ['Β.6 ', 'Πρωταγόρειος μύθος: το δώρο του Δία'], t7: ['Β.7 ', 'Η συγκρότηση της πόλεως'],
  t8: ['Γ.8 ', 'Σπήλαιο: οι δεσμώτες'], t9: ['Γ.9 ', 'Σπήλαιο: η παιδεία'], t10: ['Γ.10 ', 'Σπήλαιο: οι φιλόσοφοι'], t11: ['Γ.11 ', 'Ο χαρακτήρας και οι στόχοι της παιδείας'], t12: ['Δ.12 ', 'Η ηθική αρετή'], t13: ['Δ.13 ', 'Ηθική αρετή και ηθική πράξη'], t14: ['Δ.14 ', 'Ηθική αρετή και μεσότητα'], t15: ['Δ.15 ', 'Ορισμός της αρετής'],
  t16: ['Ε.16 ', 'Η πόλις'], t17: ['Ε.17 ', 'Ο άνθρωπος ζῷον πολιτικόν'], t18: ['Ε.18 ', 'Η αρχή της πλειοψηφίας'], t21: ['ΣΤ.21 ', 'Η νέα οικουμένη'],
};
const GREEK_GRAMMAR = '283', GREEK_UNITS = '5486', GREEK_BOOK = '2398', GREEK_FILE = '2450';
/** In the order they are shown: the taught texts, the unseen text, the Gymnasium, the units, the introductions. */
export const GREEK_ORDER: string[] = [...Object.keys(TAUGHT).map((k) => `greek/${k}`), 'greek/text', ...Object.keys(GYMNASIUM).map((k) => `greek/${k}`), ...Array.from({ length: 21 }, (_, i) => `${GREEK_UNITS}/${i + 1}`), ...Object.keys(INTROS).map((k) => `greek/${k}`)];
function greekPlace(subjectId: string, ref: string, slug: string): Found | null {
  const books = entriesOf(subjectId).flatMap((e) => e.books);
  const own = (starts: string) => { const p = books.find((b) => b.id.startsWith(starts))?.parts[0]; return p && (p.lines[0] ?? p.heading); };
  const unseen = own('none:ΑΔΙΔΑΚΤΟ'), taught = own('none:Αρχαία Ελληνική Γλώσσα');
  if (slug === 'text') return unseen ? { line: unseen, place: { ref, bookId: GREEK_GRAMMAR, section: '', title: 'Αδίδακτο κείμενο: μετάφραση και κατανόηση', chapter: null, chapterTitle: 'Αδίδακτο κείμενο' } } : null;
  if (Object.hasOwn(GYMNASIUM, slug)) return taught ? { line: taught, place: { ref, bookId: GREEK_GRAMMAR, section: '', title: GYMNASIUM[slug], chapter: null, chapterTitle: 'Ύλη του Γυμνασίου' } } : null;
  const text = Object.hasOwn(TAUGHT, slug);
  if (!text && !Object.hasOwn(INTROS, slug)) return null;
  const [starts, title] = text ? TAUGHT[slug] : INTROS[slug], bookId = text ? GREEK_FILE : GREEK_BOOK;
  const line = books.filter((b) => b.id === bookId).flatMap((b) => b.parts.flatMap((p) => p.lines)).find((l) => l.startsWith(starts));
  return line ? { line, place: { ref, bookId, section: '', title, chapter: null, chapterTitle: text ? 'Διδαγμένα κείμενα' : 'Εισαγωγές' } } : null;
}
/** Modern Greek: the exam is on texts outside the books, so the decision lists what a student must be able to do. Each with words from its line, and the book that teaches it. */
const LANGUAGE: Record<string, [says: string, title: string, bookId: string, chapter: string]> = {
  summary: ['τη συνοπτική παρουσίαση του περιεχομένου', 'Συνοπτική απόδοση κειμένου', '2380', 'Περίληψη'],
  understand: ['να ερμηνεύουν και να προσεγγίζουν κριτικά', 'Κατανόηση κειμένου', '2448', 'Κείμενο και γλώσσα'],
  organise: ['τη σχέση που έχει η γλώσσα και η οργάνωση του κειμένου', 'Οργάνωση και συνοχή κειμένου', '2448', 'Κείμενο και γλώσσα'],
  means: ['να κατανοούν τη γλωσσική μορφή των κειμένων', 'Γλωσσικές επιλογές και η λειτουργία τους', '2448', 'Κείμενο και γλώσσα'],
  compare: ['να συγκρίνουν κείμενα ως προς τις δύο προηγούμενες διαστάσεις', 'Σύγκριση δύο κειμένων', '2448', 'Κείμενο και γλώσσα'],
  transform: ['τον μετασχηματισμό των γλωσσικών και νοηματικών δομών (σημασιών) των κειμένων', 'Μετασχηματισμός κειμένου', '2448', 'Κείμενο και γλώσσα'],
  interpret: ['με ένα ερμηνευτικό σχόλιο', 'Ερμηνευτικό σχόλιο σε λογοτεχνικό κείμενο', '2449', 'Λογοτεχνία'],
  essay: ['τη διατύπωση και έκφραση δικών τους απόψεων', 'Παραγωγή κριτικού λόγου', '2380', 'Έκθεση'],
};
export const LANGUAGE_ORDER: string[] = Object.keys(LANGUAGE).map((k) => `language/${k}`);
/** History: the lines of the decision, word for word, with a short name for each. */
const HISTORY_BOOK = '2399';
const HISTORY: Record<string, [line: string, title: string, chapter: string]> = {
  'economy-start': ['A. Η Ελληνική Οικονομία μετά την Επανάσταση', 'Η οικονομία μετά την Επανάσταση', 'Από την αγροτική οικονομία στην αστικοποίηση'],
  'economy-19': ['Β. Η Ελληνική Οικονομία κατά το 19ο αιώνα (Εκτός από την ενότητα 11. Το εξωελλαδικό ελληνικό κεφάλαιο)', 'Η οικονομία κατά τον 19ο αιώνα', 'Από την αγροτική οικονομία στην αστικοποίηση'],
  'economy-20': ['Γ. Οι οικονομικές εξελίξεις κατά τον 20ό αιώνα', 'Οι οικονομικές εξελίξεις κατά τον 20ό αιώνα', 'Από την αγροτική οικονομία στην αστικοποίηση'],
  'parties-1821': ['Α. Εξωτερικός προσανατολισμός και πελατειακές σχέσεις (1821-1843)', 'Εξωτερικός προσανατολισμός και πελατειακές σχέσεις (1821–1843)', 'Τα πολιτικά κόμματα (1821–1936)'],
  'parties-1844': ['Β. Χειραφέτηση και Αναμόρφωση (1844-1880)', 'Χειραφέτηση και αναμόρφωση (1844–1880)', 'Τα πολιτικά κόμματα (1821–1936)'],
  'parties-1880': ['Γ. Δικομματισμός και εκσυγχρονισμός (1880-1909)', 'Δικομματισμός και εκσυγχρονισμός (1880–1909)', 'Τα πολιτικά κόμματα (1821–1936)'],
  'parties-1909': ['Δ. Ανανέωση-Διχασμός (1909-1922)', 'Ανανέωση – Διχασμός (1909–1922)', 'Τα πολιτικά κόμματα (1821–1936)'],
  'parties-1923': ['Ε. Εκσυγχρονισμός και επεμβάσεις (1923-1936)', 'Εκσυγχρονισμός και επεμβάσεις (1923–1936)', 'Τα πολιτικά κόμματα (1821–1936)'],
  'refugees-19-intro': ['Πρόσφυγες στην Ελλάδα κατά το 19ο αιώνα (Εισαγωγή)', 'Πρόσφυγες κατά τον 19ο αιώνα: εισαγωγή', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-1821': ['Α. Το προσφυγικό ζήτημα κατά την Ελληνική Επανάσταση (1821-1827)', 'Το προσφυγικό ζήτημα στην Επανάσταση (1821–1827)', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-otto': ['Γ. Η αποκατάσταση των προσφύγων κατά την περίοδο της μοναρχίας του Όθωνα (1833- 1862)', 'Η αποκατάσταση στα χρόνια του Όθωνα (1833–1862)', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-19-uprisings': ['Δ. Πρόσφυγες και αλυτρωτικά κινήματα κατά το 19ο αιώνα', 'Πρόσφυγες και αλυτρωτικά κινήματα κατά τον 19ο αιώνα', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-20-intro': ['Πρόσφυγες στην Ελλάδα κατά τον 20ό αιώνα (Εισαγωγή)', 'Πρόσφυγες κατά τον 20ό αιώνα: εισαγωγή', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-1922': ['Β. Η Μικρασιατική καταστροφή', 'Η Μικρασιατική καταστροφή', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-settling': ['Γ. Η αποκατάσταση των προσφύγων', 'Η αποκατάσταση των προσφύγων μετά το 1922', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-compensation': ['Δ. Η αποζημίωση των ανταλλαξίμων και η Ελληνοτουρκική προσέγγιση', 'Η αποζημίωση των ανταλλαξίμων και η ελληνοτουρκική προσέγγιση', 'Το προσφυγικό ζήτημα (1821–1930)'],
  'refugees-integration': ['Ε. Η ένταξη των προσφύγων στην Ελλάδα', 'Η ένταξη των προσφύγων στην Ελλάδα', 'Το προσφυγικό ζήτημα (1821–1930)'],
  crete: ['Ε. Η περίοδος της αυτονομίας και η ένωση της Κρήτης με την Ελλάδα', 'Η αυτονομία και η ένωση της Κρήτης με την Ελλάδα', 'Το Κρητικό ζήτημα'],
  pontus: ['Δ. Ο Παρευξείνιος Ελληνισμός το 19ο και 20ό αιώνα.', 'Ο παρευξείνιος ελληνισμός τον 19ο και τον 20ό αιώνα', 'Παρευξείνιος ελληνισμός'],
};
export const HISTORY_ORDER: string[] = Object.keys(HISTORY).map((k) => `history/${k}`);
/** Ιστορία Α΄ Λυκείου, book 2372: the numbers of the decision come again in every chapter, so each line has a name. */
const HISTORY_A: Record<string, [line: string, title: string, chapter: string]> = {
  'egypt-society': ['2.2 Οικονομική, κοινωνική και πολιτική οργάνωση', 'Η Αίγυπτος: οικονομία, κοινωνία, πολιτική οργάνωση', 'Οι πολιτισμοί της Εγγύς Ανατολής'],
  'egypt-culture': ['2.4 Ο πολιτισμός', 'Η Αίγυπτος: ο πολιτισμός', 'Οι πολιτισμοί της Εγγύς Ανατολής'],
  mycenaean: ['1.2. O Mυκηναϊκός πολιτισμός', 'Ο μυκηναϊκός πολιτισμός', 'Οι αρχαίοι Έλληνες'],
  homeric: ['2.1. Ομηρική εποχή (1100-750 π.Χ.) [εκτός από την υποενότητα Οι μετακινήσεις (11ος-9ος αι. π.Χ.)], Ο πρώτος ελληνικός αποικισμός, Οικονομική, κοινωνική και πολιτική οργάνωση, Ο πολιτισμός', 'Η ομηρική εποχή (1100–750 π.Χ.)', 'Οι αρχαίοι Έλληνες'],
  archaic: ['2.2. Αρχαϊκή εποχή (750-480 π.Χ.) [εκτός από τις υποενότητες: Η σημασία του θεσμού της πόλης-κράτους, Η οικονομική και κοινωνική οργάνωση]', 'Η αρχαϊκή εποχή (750–480 π.Χ.)', 'Οι αρχαίοι Έλληνες'],
  classical: ['2.3. Κλασική εποχή (480-323 π.Χ.). Οι υποενότητες: Η συμμαχία της Δήλου - Αθηναϊκή ηγεμονία, Η εποχή του Περικλή, Ο Πελοποννησιακός πόλεμος (431-404 π.Χ.), Η κρίση της πόλης-κράτους, Η πανελλήνια ιδέα, Ο Φίλιππος Β΄ και η ένωση των Ελλήνων, Το έργο του Μ. Αλεξάνδρου, Ο πολιτισμός (Από: «Τον 5ο και 4ο αι. π.Χ. η ανάπτυξη των γραμμάτων … Το υψηλό επίπεδο έμπνευσης και δημιουργίας είχε τον αντίκτυπό του σε όλες τις μορφές της τέχνης.»)', 'Η κλασική εποχή (480–323 π.Χ.)', 'Οι αρχαίοι Έλληνες'],
  'hellenistic-world': ['1.2. Τα χαρακτηριστικά του Ελληνιστικού κόσμου', 'Τα χαρακτηριστικά του ελληνιστικού κόσμου', 'Ελληνιστικοί χρόνοι'],
  'hellenistic-centres': ['2.1 Τα ελληνιστικά πνευματικά κέντρα', 'Τα ελληνιστικά πνευματικά κέντρα', 'Ελληνιστικοί χρόνοι'],
  'hellenistic-language': ['2.2 Η γλώσσα', 'Η γλώσσα στα ελληνιστικά χρόνια', 'Ελληνιστικοί χρόνοι'],
  'rome-founding': ['3.3 Η ίδρυση της Ρώμης και η οργάνωσή της', 'Η ίδρυση της Ρώμης και η οργάνωσή της', 'Ο ελληνισμός της Δύσης και η Ρώμη'],
  republic: ['3.4 Η συγκρότηση της Ρωμαϊκής πολιτείας – Res publica', 'Η ρωμαϊκή πολιτεία (Res publica)', 'Ο ελληνισμός της Δύσης και η Ρώμη'],
  gracchi: ['2.2 Οι μεταρρυθμιστικές προσπάθειες: μόνο η υποενότητα Τιβέριος και Γάιος Γράκχος', 'Τιβέριος και Γάιος Γράκχος', 'Οι μεγάλες κατακτήσεις'],
  augustus: ['1.1 Η εποχή του Αυγούστου (27 π.Χ.-14 μ.Χ.): οι υποενότητες Η ισχυροποίηση της κεντρικής εξουσίας, Το πολίτευμα και οι στρατιωτικές μεταρρυθμίσεις', 'Η εποχή του Αυγούστου (27 π.Χ.–14 μ.Χ.)', 'Η ρωμαϊκή αυτοκρατορία'],
  successors: ['1.2 Οι διάδοχοι του Αυγούστου (14-193 μ.Χ.) (Από: «Το ρωμαϊκό κράτος από το θάνατο του Αυγούστου… και ο Γάιος, ενώ άλλοι αργότερα, τον 4ο αι. μ.Χ.»)', 'Οι διάδοχοι του Αυγούστου (14–193 μ.Χ.)', 'Η ρωμαϊκή αυτοκρατορία'],
  'third-century': ['2. Η κρίση της αυτοκρατορίας τον 3ο αι. μ.Χ.: μόνο το εισαγωγικό σημείωμα.', 'Η κρίση του 3ου αιώνα μ.Χ.', 'Η ρωμαϊκή αυτοκρατορία'],
  diocletian: ['1.1 Ο Διοκλητιανός και η αναδιοργάνωση της αυτοκρατορίας', 'Ο Διοκλητιανός και η αναδιοργάνωση της αυτοκρατορίας', 'Η ύστερη αρχαιότητα'],
  constantine: ['1.2 Μ. Κωνσταντίνος: Εκχριστιανισμός και ισχυροποίηση της ρωμαϊκής Ανατολής', 'Ο Μ. Κωνσταντίνος', 'Η ύστερη αρχαιότητα'],
  hellenisation: ['1.4 Ο εξελληνισμός του Ανατολικού Ρωμαϊκού κράτους (Από: «Ο Μ. Θεοδόσιος πριν πεθάνει χώρισε για άλλη μια φορά την αυτοκρατορία … στη βυζαντινή του μορφή, στηριγμένο στον Ελληνισμό.»)', 'Ο εξελληνισμός του ανατολικού ρωμαϊκού κράτους', 'Η ύστερη αρχαιότητα'],
  justinian: ['2.2 Η ελληνοχριστιανική οικουμένη', 'Ο Ιουστινιανός: η ελληνοχριστιανική οικουμένη', 'Η ύστερη αρχαιότητα'],
};
export const HISTORY_A_ORDER: string[] = Object.keys(HISTORY_A).map((k) => `historyA/${k}`);
/** Ιστορία Β΄ Λυκείου, book 2377: the lines the decision names, in its order. */
const HISTORY_B: Record<string, [line: string, title: string, chapter: string]> = {
  themata: ['2β. Εσωτερική αναδιοργάνωση', 'Εσωτερική αναδιοργάνωση: τα θέματα', 'Από τον 7ο αιώνα ως το 843'],
  hellenization: ['2γ. Εξελληνισμός του κράτους', 'Ο εξελληνισμός του κράτους', 'Από τον 7ο αιώνα ως το 843'],
  islam: ['3. Η εμφάνιση του Ισλάμ', 'Η εμφάνιση του Ισλάμ', 'Από τον 7ο αιώνα ως το 843'],
  iconoclasm: ['5. Η Εικονομαχία', 'Η Εικονομαχία', 'Από τον 7ο αιώνα ως το 843'],
  sklavinies: ['7α. Σκλαβηνίες', 'Οι σκλαβηνίες', 'Από τον 7ο αιώνα ως το 843'],
  carolingians: ['8β. Οι Καρολίδες και η ακμή της φραγκικής δύναμης', 'Οι Καρολίδες', 'Από τον 7ο αιώνα ως το 843'],
  'two-empires': ['8γ. Το πρόβλημα των δύο αυτοκρατοριών', 'Το πρόβλημα των δύο αυτοκρατοριών', 'Από τον 7ο αιώνα ως το 843'],
  'macedonian-start': ['1. Προοίμιο της ακμής του Βυζαντινού Κράτους (843-867)', 'Η αρχή της ακμής του Βυζαντίου', 'Η ακμή του Βυζαντίου'],
  'byz-society': ['3. Κοινωνία', 'Η βυζαντινή κοινωνία', 'Η ακμή του Βυζαντίου'],
  diplomacy: ['5α. Η βυζαντινή διπλωματία', 'Η βυζαντινή διπλωματία', 'Η ακμή του Βυζαντίου'],
  schism: ['5στ. Το Σχίσμα μεταξύ των δύο Εκκλησιών', 'Το Σχίσμα των δύο Εκκλησιών', 'Η ακμή του Βυζαντίου'],
  feudalism: ['7. Οικονομία και κοινωνία στη Δυτική Ευρώπη. Το σύστημα της φεουδαρχίας', 'Η φεουδαρχία στη Δυτική Ευρώπη', 'Η ακμή του Βυζαντίου'],
  'west-economy': ['5. Οικονομικές μεταβολές στη Δυτική Ευρώπη', 'Οικονομικές μεταβολές στη Δυτική Ευρώπη', 'Από τον 11ο αιώνα ως την Τέταρτη Σταυροφορία'],
  'crusade-causes': ['7α. Οι αιτίες', 'Οι αιτίες των Σταυροφοριών', 'Από τον 11ο αιώνα ως την Τέταρτη Σταυροφορία'],
  'fourth-crusade': ['7δ. Η Τέταρτη Σταυροφορία', 'Η Τέταρτη Σταυροφορία', 'Από τον 11ο αιώνα ως την Τέταρτη Σταυροφορία'],
  'fall-1204': ['7ε. Η άλωση της Κωνσταντινούπολης από τους Σταυροφόρους', 'Η άλωση από τους σταυροφόρους', 'Από τον 11ο αιώνα ως την Τέταρτη Σταυροφορία'],
  'greek-states': ['2. Τα Ελληνικά κράτη: Τραπεζούς, Ήπειρος, Νίκαια', 'Τραπεζούντα, Ήπειρος, Νίκαια', 'Το τέλος του Βυζαντίου και η κρίση της Δύσης'],
  ottomans: ['6. Οι Οθωμανοί και η ραγδαία προέλασή τους', 'Οι Οθωμανοί και η προέλασή τους', 'Το τέλος του Βυζαντίου και η κρίση της Δύσης'],
  'fall-1453': ['7. Η άλωση της Κωνσταντινούπολης', 'Η άλωση από τους Οθωμανούς', 'Το τέλος του Βυζαντίου και η κρίση της Δύσης'],
  'feudal-crisis': ['8γ. Η κρίση της φεουδαρχίας', 'Η κρίση της φεουδαρχίας', 'Το τέλος του Βυζαντίου και η κρίση της Δύσης'],
  renaissance: ['2. Αναγέννηση και Ανθρωπισμός', 'Αναγέννηση και ανθρωπισμός', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  discoveries: ['3γ. Οι Ευρωπαίοι ανακαλύπτουν τον κόσμο', 'Οι Ανακαλύψεις', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  'after-discoveries': ['3ε. Η Ευρώπη μετά τις Ανακαλύψεις', 'Η Ευρώπη μετά τις Ανακαλύψεις', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  'church-crisis': ['4α. Η Ρωμαιοκαθολική Εκκλησία σε κρίση', 'Η κρίση της Ρωμαιοκαθολικής Εκκλησίας', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  luther: ['4β. Η Μεταρρύθμιση του Λουθήρου', 'Η Μεταρρύθμιση του Λουθήρου', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  'counter-reformation': ['4δ. Η Αντιμεταρρύθμιση', 'Η Αντιμεταρρύθμιση', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  'reformation-results': ['4ε. Οι συνέπειες της Μεταρρύθμισης', 'Οι συνέπειες της Μεταρρύθμισης', 'Από την Αναγέννηση ως τη Μεταρρύθμιση'],
  enlightenment: ['1. Ο Διαφωτισμός', 'Ο Διαφωτισμός', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  'economic-theories': ['2β. Οι οικονομικές θεωρίες', 'Οι οικονομικές θεωρίες', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  'american-break': ['3β. Η ρήξη (1774) και ο πόλεμος της Ανεξαρτησίας (1775-1783)', 'Η ρήξη και ο πόλεμος της Ανεξαρτησίας', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  'new-state': ['3γ. Η γέννηση ενός νέου κράτους', 'Η γέννηση των Ηνωμένων Πολιτειών', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  'american-results': ['3δ. Οι συνέπειες', 'Οι συνέπειες της αμερικανικής ανεξαρτησίας', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  'french-outbreak': ['4β. Η έκρηξη της Επανάστασης (1789)', 'Η έκρηξη της Γαλλικής Επανάστασης', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  napoleon: ['4στ. Η Εποχή του Ναπολέοντα (1799-1815)', 'Η εποχή του Ναπολέοντα', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
  'revolution-work': ['4ζ. Ο χαρακτήρας και το έργο της Επανάστασης', 'Ο χαρακτήρας και το έργο της Επανάστασης', 'Από τον Διαφωτισμό ως τον Ναπολέοντα'],
};
export const HISTORY_B_ORDER: string[] = Object.keys(HISTORY_B).map((k) => `historyB/${k}`);
/** The decision’s line, our title and chapter; and the chapter of the decision, when another chapter has the same line. */
type HistoryLines = Record<string, [line: string, title: string, chapter: string, within?: string]>;
/** Ιστορία Γενικής Παιδείας Γ΄, book 5301: the lines the decision names, in its order. Two chapters have a line of the same name: these say which. */
const HISTORY_C: HistoryLines = {
  'revolution-1821': ['3. Η Ελληνική Επανάσταση του 1821 - Ένα μήνυμα ελευθερίας για την Ευρώπη. Οι υποενότητες: Ο χαρακτήρας της Ελληνικής Επανάστασης. Οργάνωση και έκρηξη της επανάστασης. Η πολιτική συγκρότηση των Ελλήνων. Η έκβαση της Επανάστασης.', 'Η Ελληνική Επανάσταση', 'Ο 19ος αιώνας (1815–1871)'],
  'greek-state': ['4. Το ελληνικό κράτος και η εξέλιξη του (1830-1881).', 'Το ελληνικό κράτος και η εξέλιξή του', 'Ο 19ος αιώνας (1815–1871)'],
  'eastern-question': ['5. Το Ανατολικό Ζήτημα και ο Κριμαϊκός Πόλεμος. Η υποενότητα: Το «Ανατολικό Ζήτημα» ως ιστορικός όρος.', 'Το Ανατολικό Ζήτημα', 'Ο 19ος αιώνας (1815–1871)'],
  industrial: ['6. Η Βιομηχανική Επανάσταση. Η υποενότητα: Η Βιομηχανική Επανάσταση στην Αγγλία.', 'Η Βιομηχανική Επανάσταση στην Αγγλία', 'Ο 19ος αιώνας (1815–1871)'],
  colonialism: ['1. Η ακμή της ευρωπαϊκής αποικιοκρατίας.', 'Η ευρωπαϊκή αποικιοκρατία', 'Από τον 19ο στον 20ό αιώνα'],
  modernisation: ['3. Προσπάθειες για τον εκσυγχρονισμό της Ελλάδας. Οι υποενότητες: Η κατάσταση στο ελληνικό κράτος κατά την πρώτη πεντηκονταετία του βίου του. Ο Χαρίλαος Τρικούπης και η εκσυγχρονιστική πολιτική του. Το Κίνημα στο Γουδή και ο Ελευθέριος Βενιζέλος.', 'Ο εκσυγχρονισμός της Ελλάδας', 'Από τον 19ο στον 20ό αιώνα'],
  'national-movements': ['4. Εθνικά κινήματα στη Νοτιοανατολική Ευρώπη. Οι τρεις πρώτες παράγραφοι της υποενότητας: Ο γεωγραφικός χώρος και τα ιστοριογραφικά στερεότυπα: Οι εθνικές ιστοριογραφίες των λαών… τους «άλλους» και τους αντιπάλους.', 'Εθνικά κινήματα και στερεότυπα στα Βαλκάνια', 'Από τον 19ο στον 20ό αιώνα'],
  'balkan-wars': ['5. Οι Βαλκανικοί Πόλεμοι (1912-1913). Οι υποενότητες: Ο Α΄ Βαλκανικός πόλεμος. Ο Β΄ Βαλκανικός πόλεμος και η Συνθήκη του Βουκουρεστίου.', 'Οι Βαλκανικοί Πόλεμοι', 'Από τον 19ο στον 20ό αιώνα'],
  'war-intro': ['Εισαγωγικό σημείωμα', 'Εισαγωγή στον Α΄ Παγκόσμιο Πόλεμο', 'Ο Α΄ Παγκόσμιος Πόλεμος', 'ΚΕΦΑΛΑΙΟ Γ\''],
  'war-worldwide': ['2. Η διεξαγωγή και η έκβαση του πολέμου (1914-1918). Οι υποενότητες: Ο πόλεμος γίνεται παγκόσμιος. Το μακεδονικό μέτωπο και το τέλος του πολέμου. Οι συνέπειες του πολέμου.', 'Η διεξαγωγή και η έκβαση του Α΄ Παγκοσμίου Πολέμου', 'Ο Α΄ Παγκόσμιος Πόλεμος'],
  'greece-wwi': ['3. Η Ελλάδα στον Α΄ Παγκόσμιο Πόλεμο.', 'Η Ελλάδα στον Α΄ Παγκόσμιο Πόλεμο', 'Ο Α΄ Παγκόσμιος Πόλεμος'],
  'paris-peace': ['4. Το Συνέδριο Ειρήνης των Παρισίων (1919-1920).', 'Το Συνέδριο Ειρήνης των Παρισίων', 'Ο Α΄ Παγκόσμιος Πόλεμος'],
  'asia-minor': ['5. Ο Μικρασιατικός Πόλεμος (1919-1922).', 'Ο Μικρασιατικός Πόλεμος', 'Ο Α΄ Παγκόσμιος Πόλεμος'],
  'russian-revolution': ['6. Η Ρωσική Επανάσταση Οι υποενότητες: Η Οκτωβριανή Επανάσταση και η εγκαθίδρυση του κομμουνιστικού καθεστώτος. Η ίδρυση και η οργάνωση της ΕΣΣΔ.', 'Η Ρωσική Επανάσταση', 'Ο Α΄ Παγκόσμιος Πόλεμος'],
  'challenges-1920s': ['1. Η δεκαετία 1920-1930. Η υποενότητα: Οι προκλήσεις κατά της κοινοβουλευτικής δημοκρατίας και του φιλελευθερισμού.', 'Οι προκλήσεις κατά της δημοκρατίας', 'Ο Μεσοπόλεμος'],
  'greece-1920s': ['2. Εσωτερικές εξελίξεις στην Ελλάδα (1923-1930). Η υποενότητα: Προς την πολιτική σταθεροποίηση.', 'Η Ελλάδα προς την πολιτική σταθεροποίηση', 'Ο Μεσοπόλεμος'],
  'great-depression': ['3. Η διεθνής οικονομική κρίση και οι συνέπειές της. Η υποενότητα: Η εκδήλωση και οι συνέπειες της κρίσης (1929-1932).', 'Η διεθνής οικονομική κρίση', 'Ο Μεσοπόλεμος'],
  'greece-1930s': ['4. Η Ελλάδα στην κρίσιμη δεκαετία 1930-1940. Η υποενότητα: Η πολιτική αστάθεια και η εγκαθίδρυση της δικτατορίας.', 'Αστάθεια και δικτατορία στην Ελλάδα', 'Ο Μεσοπόλεμος'],
  'new-deal': ['5. Ο υπόλοιπος κόσμος. Η υποενότητα: Η οικονομική ανάκαμψη των ΗΠΑ και η ενίσχυση της διεθνούς θέσης τους.', 'Η οικονομική ανάκαμψη των ΗΠΑ', 'Ο Μεσοπόλεμος'],
  'ww2-intro': ['Εισαγωγικό σημείωμα', 'Εισαγωγή στον Β΄ Παγκόσμιο Πόλεμο', 'Ο Β΄ Παγκόσμιος Πόλεμος', 'ΚΕΦΑΛΑΙΟ E\''],
  'poland-1939': ['1. Προς νέα ένοπλη αναμέτρηση. Η υποενότητα: Η εισβολή στην Πολωνία και η έναρξη του πολέμου.', 'Η εισβολή στην Πολωνία', 'Ο Β΄ Παγκόσμιος Πόλεμος'],
  'greece-ww2': ['3. Η συμμετοχή της Ελλάδας στον Β΄ Παγκόσμιο Πόλεμο και η Εθνική Αντίσταση.', 'Η Ελλάδα στον Β΄ Παγκόσμιο Πόλεμο', 'Ο Β΄ Παγκόσμιος Πόλεμος'],
  'surrender-1945': ['4. Η συμμαχική αντεπίθεση και η ολοκληρωτική ήττα της ναζιστικής Γερμανίας - Η συνθηκολόγηση της Ιαπωνίας. Η υποενότητα: Η παράδοση της Γερμανίας και της Ιαπωνίας.', 'Η παράδοση της Γερμανίας και της Ιαπωνίας', 'Ο Β΄ Παγκόσμιος Πόλεμος'],
  holocaust: ['5. Τα εγκλήματα πολέμου κατά της ανθρωπότητας - Το Ολοκαύτωμα.', 'Τα εγκλήματα πολέμου και το Ολοκαύτωμα', 'Ο Β΄ Παγκόσμιος Πόλεμος'],
  'victors-rivalry': ['6. Ο ανταγωνισμός στο στρατόπεδο των νικητών.', 'Ο ανταγωνισμός των νικητών', 'Ο Β΄ Παγκόσμιος Πόλεμος'],
  'paris-1947': ['7. Οι συνθήκες ειρήνης και η ενσωμάτωση της Δωδεκανήσου στην Ελλάδα. Η υποενότητα: Η Συνθήκη των Παρισίων και η τύχη των ελληνικών εθνικών διεκδικήσεων.', 'Η Συνθήκη των Παρισίων και τα Δωδεκάνησα', 'Ο Β΄ Παγκόσμιος Πόλεμος'],
  'united-nations': ['1. Η μεταπολεμική οργάνωση της διεθνούς κοινωνίας – Η σύσταση και η λειτουργία του ΟΗΕ. Η υποενότητα: Ο Οργανισμός Ηνωμένων Εθνών (ΟΗΕ).', 'Ο ΟΗΕ', 'Ο μεταπολεμικός κόσμος'],
  'cold-war': ['2. Η έναρξη του Ψυχρού Πολέμου, οι επιπτώσεις του στην Ελλάδα και ο Εμφύλιος Πόλεμος. Οι υποενότητες: Από το Σχέδιο Μάρσαλ στην ίδρυση του ΝΑΤΟ. Ο ελληνικός Εμφύλιος Πόλεμος.', 'Ο Ψυχρός Πόλεμος και ο ελληνικός Εμφύλιος', 'Ο μεταπολεμικός κόσμος'],
  'european-union': ['5. Η πορεία προς την ευρωπαϊκή ενοποίηση: πραγματικότητες και προοπτικές. Οι υποενότητες: Η σύσταση των Ευρωπαϊκών Κοινοτήτων. Η Ευρωπαϊκή Ένωση.', 'Η ευρωπαϊκή ενοποίηση', 'Ο μεταπολεμικός κόσμος'],
  'greece-to-1974': ['6. Η Ελλάδα έως το 1974.', 'Η Ελλάδα από το 1950 ως τη δικτατορία', 'Ο μεταπολεμικός κόσμος'],
  metapolitefsi: ['7. Η Ελλάδα της Μεταπολίτευσης και η ένταξη στην Ενωμένη Ευρώπη.', 'Η Μεταπολίτευση και η ένταξη στην Ευρώπη', 'Ο μεταπολεμικός κόσμος'],
  cyprus: ['8. Το Κυπριακό πρόβλημα.', 'Το Κυπριακό', 'Ο μεταπολεμικός κόσμος'],
};
export const HISTORY_C_ORDER: string[] = Object.keys(HISTORY_C).map((k) => `historyC/${k}`);
/** The history books, by the first half of their places. */
const HISTORIES: Record<string, { book: string; lines: HistoryLines }> = { history: { book: HISTORY_BOOK, lines: HISTORY }, historyA: { book: '2372', lines: HISTORY_A }, historyB: { book: '2377', lines: HISTORY_B }, historyC: { book: '5301', lines: HISTORY_C } };
/** The official Latin grammar, for a link: the decision names a grammar without a book. */
const LATIN_BOOK = '2396';
/** How a place is written: «2.6 Όριο συνάρτησης», or just its name. */
export const placeName = (p: Pick<ExamPlace, 'section' | 'title'>): string => (p.section ? `${p.section} ${p.title}` : p.title);

/** Null when the decision does not name the place: it is then not examined, and nothing is asked about it. */
export function examPlace(subjectId: string, ref: string): ExamPlace | null {
  return find(subjectId, ref)?.place ?? null;
}
/** The line of the decision the place rests on, word for word; its heading when it names the chapter only. */
export const placeLine = (subjectId: string, ref: string): string | null => find(subjectId, ref)?.line ?? null;

/** The chapter of the decision the line stands in, when the same words stand in another chapter too. */
export const placeWithin = (subjectId: string, ref: string): string | null => find(subjectId, ref)?.within ?? null;

type Found = { place: ExamPlace; line: string; within?: string };
function find(subjectId: string, ref: string): Found | null {
  const [bookId, section] = ref.split('/');
  if (bookId === 'latin') {
    if (Object.hasOwn(LATIN_READ, section ?? '')) {
      const [starts, title, book, chapterTitle] = LATIN_READ[section];
      const found = entriesOf(subjectId).flatMap((e) => e.books).filter((b) => b.id === book).flatMap((b) => b.parts.flatMap((p) => p.lines)).find((l) => l.startsWith(starts));
      return found ? { line: found, place: { ref, bookId: book, section: '', title, chapter: null, chapterTitle } } : null;
    }
    const line = Object.hasOwn(LATIN_POINTS, section) ? LATIN_POINTS[section] : null;
    const named = line && entriesOf(subjectId).some((e) => e.books.some((b) => b.parts.some((p) => p.lines.includes(line))));
    return named ? { line, place: { ref, bookId: LATIN_BOOK, section: '', title: LATIN_TITLES[section] ?? line.replace(/^(?:Η|Ο|Το|Οι|Τα) (?=\p{L})/u, '').replace(/^./u, (c) => c.toUpperCase()).replace(/\.$/, ''), chapter: null, chapterTitle: 'Γραμματική – Συντακτικό' } } : null;
  }
  if (bookId === 'language') {
    if (!Object.hasOwn(LANGUAGE, section ?? '')) return null;
    const [says, title, book, chapterTitle] = LANGUAGE[section];
    const named = entriesOf(subjectId).some((e) => e.notes?.some((l) => l.includes(says)));
    return named ? { line: says, place: { ref, bookId: book, section: '', title, chapter: null, chapterTitle } } : null;
  }
  if (Object.hasOwn(HISTORIES, bookId)) {
    const { book, lines } = HISTORIES[bookId];
    if (!Object.hasOwn(lines, section ?? '')) return null;
    const [line, title, chapterTitle, within] = lines[section];
    const named = entriesOf(subjectId).some((e) => e.books.some((b) => b.id === book && b.parts.some((p) => (!within || p.chapter?.startsWith(`${within} :`)) && p.lines.includes(line))));
    return named ? { line, within, place: { ref, bookId: book, section: '', title, chapter: null, chapterTitle } } : null;
  }
  if (bookId === 'greek') return greekPlace(subjectId, ref, section ?? '');
  if (!section || !/^[\p{L}\d.]+$/u.test(section)) return null;
  const starts = new RegExp(`^(?:(?:Παρ\\.|Κεφάλαιο|Ενότητα)\\s*)?${section.replace(/\./g, '\\.')}(?:[.:]\\s|\\s)`);
  for (const e of entriesOf(subjectId)) {
    for (const p of e.books.find((b) => b.id === bookId)?.parts ?? []) {
      // This book has numbered units, each a chapter of its own.
      const named = bookId === GREEK_UNITS && p.chapter ? /^Ενότητα (\d+) : ([\s\S]*)$/.exec(p.chapter) : null;
      if (named && named[1] === section) return { line: p.chapter!, place: { ref, bookId, section, title: named[2].trim().replace(/\.$/, ''), chapter: p.chapter ?? null, chapterTitle: 'Οι ενότητες του Λυκείου' } };
      const line = section.includes('.') ? p.lines.find((l) => starts.test(l)) : starts.test(p.heading) ? p.heading : undefined;
      if (line) return { line, place: { ref, bookId, section, title: clean(line), chapter: p.chapter ?? null, chapterTitle: p.heading } };
    }
  }
  return null;
}
