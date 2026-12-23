/** Finds a place such as `2433/2.6` in the decision that sets what is examined this year. */
import { SYLLABUS } from '../curriculum/index';

export interface ExamPlace { ref: string; bookId: string; section: string; title: string; chapter: string | null; chapterTitle: string }

const EXAM_DECISION = SYLLABUS.decisions.filter((d) => d.exam === 'national').sort((a, b) => b.examYear - a.examYear)[0];
const clean = (s: string) => s.replace(/^(?:Παρ\.|Κεφάλαιο)\s*/i, '').replace(/^[\d.]+[.:]?\s*/, '').replace(/\s*\((?:χωρίς|εκτός|έως|μόνο|θα |Από )[\s\S]*$/i, '').replace(/[.\s]+$/, '');

/** Latin has no numbered paragraphs: the decision names each point of grammar. In its order; `latin/bos` is a place. */
export const LATIN_POINTS: Record<string, string> = {
  'pass-present': 'Η οριστική του παθητικού ενεστώτα της γ΄ συζυγίας', deponents: 'Τα αποθετικά ρήματα της γ΄ συζυγίας', 'pass-future': 'Η οριστική του παθητικού μέλλοντα της γ΄ και δ΄ συζυγίας', fio: 'Το ρήμα fio', 'pass-imperfect': 'Η οριστική του παθητικού παρατατικού και των αποθετικών ρημάτων',
  'participle-perfect': 'Η μετοχή του παθητικού παρακειμένου', cause: 'Το εξωτερικό και το εσωτερικό αναγκαστικό αίτιο', 'infinitive-perfect': 'Το απαρέμφατο του ενεργητικού παρακειμένου', quidam: 'Η αόριστη αντωνυμία quidam, quaedam, quiddam (ουσιαστική) και quoddam (επιθετική)', 'acc-infinitive': 'Το ειδικό απαρέμφατο', bos: 'Το ουσιαστικό bos',
  'pass-perfect': 'Οι συντελεσμένοι χρόνοι της παθητικής φωνής', 'infinitive-perfect-passive': 'Το απαρέμφατο του παθητικού παρακειμένου', quality: 'Η γενική και η αφαιρετική της ιδιότητας', 'ablative-absolute': 'Η απόλυτη αφαιρετική', 'participle-present': 'Η μετοχή του ενεστώτα', 'participle-future': 'Η μετοχή του μέλλοντα', 'participle-use': 'Η χρήση της μετοχής',
  'infinitive-future': 'Το απαρέμφατο του μέλλοντα', dum: 'Ο σύνδεσμος dum + οριστ. του ενεστώτα',
  'subjunctive-present': 'Η υποτακτική του ενεργητικού ενεστώτα', 'subjunctive-present-passive': 'Η υποτακτική του παθητικού ενεστώτα', 'subjunctive-imperfect': 'Η υποτακτική του ενεργητικού και παθητικού παρατατικού', sequence: 'Η ακολουθία των χρόνων', 'subjunctive-perfect': 'Η υποτακτική του ενεργητικού παρακειμένου', 'subjunctive-perfect-passive': 'Η υποτακτική του παθητικού παρακειμένου', 'subjunctive-pluperfect': 'Η υποτακτική του ενεργητικού υπερσυντελίκου', 'subjunctive-pluperfect-passive': 'Η υποτακτική του παθητικού υπερσυντελίκου',
  'cum-historic': 'Ο ιστορικός και ο χρονικός cum', quod: 'Προτάσεις ουσιαστικές με το quod', 'imperative-active': 'Η προστακτική του ενεργητικού ενεστώτα', 'imperative-passive': 'Η προστακτική του παθητικού ενεστώτα και μέλλοντα', prohibition: 'Η απαγόρευση',
  degrees: 'Τα παραθετικά των επιθέτων', 'degrees-er-lis': 'Ο υπερθετικός των επιθέτων σε -er και-lis', 'degrees-periphrastic': 'Περιφραστικός σχηματισμός των παραθετικών', adverbs: 'Ο σχηματισμός των επιρρημάτων', 'adverb-degrees': 'Τα παραθετικά των επιρρημάτων', 'second-term': 'Ο β΄ όρος της σύγκρισης', 'degrees-irregular': '«Ανώμαλα» παραθετικά',
  place: 'Ο προσδιορισμός του τόπου', time: 'Ο προσδιορισμός του χρόνου', eo: 'Το ρήμα eo, ii(ivi), itum, ire', genitive: 'Οι χρήσεις της γενικής', dative: 'Οι χρήσεις της δοτικής', ablative: 'Οι χρήσεις της αφαιρετικής',
  gerund: 'Το γερούνδιο', gerundive: 'Το γερουνδιακό', 'periphrastic-passive': 'Η παθητική περιφραστική συζυγία', 'gerundive-agent': 'Το ποιητικό αίτιο του γερουνδιακού', supine: 'Το σουπίνο',
  causal: 'Οι αιτιολογικές προτάσεις', final: 'Οι τελικές προτάσεις', consecutive: 'Οι επιρρηματικές συμπερασματικές προτάσεις', temporal: 'Οι χρονικές προτάσεις', conditional: 'Οι υποθετικοί λόγοι', adversative: 'Οι εναντιωματικές προτάσεις', concessive: 'Οι παραχωρητικές προτάσεις', 'conditional-comparative': 'Οι υποθετικές παραβολικές προτάσεις', relative: 'Οι αναφορικές προτάσεις',
  'indirect-question': 'Οι πλάγιες ερωτήσεις', volitive: 'Οι βουλητικές προτάσεις', 'consecutive-noun': 'Οι ουσιαστικές συμπερασματικές προτάσεις', fear: 'Οι ενδοιαστικές προτάσεις και οι ουσιαστικές προτάσεις που εισάγονται με το quominus, το ne και το quin.', 'gerundive-attraction': 'Η γερουνδιακή έλξη και ο προσδιορισμός του σκοπού', 'pronominal-adjectives': 'Τα αντωνυμικά επίθετα.',
};
/** Ancient Greek: the decision names units 1–21 of one book and «all the material of the Gymnasium». Our own headings for the second, and each introduction with its line. */
const GYMNASIUM: Record<string, string> = {
  'nouns-12': 'Ουσιαστικά α΄ και β΄ κλίσης', 'nouns-3': 'Αφωνόληκτα, ενρινόληκτα και σιγμόληκτα της γ΄ κλίσης', adjectives: 'Επίθετα, παραθετικά και επιρρήματα', pronouns: 'Αντωνυμίες και άρθρο', verbs: 'Βαρύτονα ρήματα και εἰμί', aorist2: 'Αόριστος β΄', contracted: 'Συνηρημένα ρήματα', participles: 'Η μετοχή', infinitives: 'Το απαρέμφατο', syntax: 'Προσδιορισμοί και άλλες λειτουργίες',
};
const INTROS: Record<string, [starts: string, title: string]> = {
  'intro-socrates': ['Κεφ. Δ2', 'Οι φιλοσοφικές ιδέες του Σωκράτη'], 'intro-trial': ['Κεφ. Δ3', 'Η δίκη και ο θάνατος του Σωκράτη'], 'intro-plato': ['Κεφ. Ε1', 'Ο βίος του Πλάτωνα'], 'intro-protagoras': ['Β. Η φιλοσοφική σημασία', 'Πρωταγόρας'], 'intro-republic': ['6. Οι τρεις τάξεις', 'Εισαγωγή στην Πολιτεία'],
  'intro-cave': ['Η αλληγορία του σπηλαίου', 'Η αλληγορία του σπηλαίου'], 'intro-aristotle': ['Πότε και πού γεννήθηκε', 'Ο βίος του Αριστοτέλη'], 'intro-ethics': ['Εισαγωγή (ολόκληρη)', 'Ἠθικά Νικομάχεια'], 'intro-politics': ['Εισαγωγή (ολόκληρη)', 'Πολιτικά'],
};
const GREEK_GRAMMAR = '283', GREEK_UNITS = '5486', GREEK_BOOK = '2398';
/** In the order they are shown: the unseen text, the Gymnasium, the units, the introductions. */
export const GREEK_ORDER: string[] = ['greek/text', ...Object.keys(GYMNASIUM).map((k) => `greek/${k}`), ...Array.from({ length: 21 }, (_, i) => `${GREEK_UNITS}/${i + 1}`), ...Object.keys(INTROS).map((k) => `greek/${k}`)];
function greekPlace(subjectId: string, ref: string, slug: string): Found | null {
  const books = SYLLABUS.entries.filter((e) => e.decision === EXAM_DECISION?.id && e.subjects.includes(subjectId)).flatMap((e) => e.books);
  const own = (starts: string) => { const p = books.find((b) => b.id.startsWith(starts))?.parts[0]; return p && (p.lines[0] ?? p.heading); };
  const unseen = own('none:ΑΔΙΔΑΚΤΟ'), taught = own('none:Αρχαία Ελληνική Γλώσσα');
  if (slug === 'text') return unseen ? { line: unseen, place: { ref, bookId: GREEK_GRAMMAR, section: '', title: 'Αδίδακτο κείμενο: μετάφραση και κατανόηση', chapter: null, chapterTitle: 'Αδίδακτο κείμενο' } } : null;
  if (Object.hasOwn(GYMNASIUM, slug)) return taught ? { line: taught, place: { ref, bookId: GREEK_GRAMMAR, section: '', title: GYMNASIUM[slug], chapter: null, chapterTitle: 'Ύλη του Γυμνασίου' } } : null;
  if (!Object.hasOwn(INTROS, slug)) return null;
  const [starts, title] = INTROS[slug];
  const line = books.filter((b) => b.id === GREEK_BOOK).flatMap((b) => b.parts.flatMap((p) => p.lines)).find((l) => l.startsWith(starts));
  return line ? { line, place: { ref, bookId: GREEK_BOOK, section: '', title, chapter: null, chapterTitle: 'Εισαγωγές' } } : null;
}
/** Modern Greek: the exam is on texts outside the books, so the decision lists what a student must be able to do. Each with words from its line, and the book that teaches it. */
const LANGUAGE: Record<string, [says: string, title: string, bookId: string, chapter: string]> = {
  summary: ['τη συνοπτική παρουσίαση του περιεχομένου', 'Συνοπτική απόδοση κειμένου', '2380', 'Περίληψη'],
  understand: ['να ερμηνεύουν και να προσεγγίζουν κριτικά', 'Κατανόηση κειμένου', '2448', 'Κείμενο και γλώσσα'],
  organise: ['τη σχέση που έχει η γλώσσα και η οργάνωση του κειμένου', 'Οργάνωση και συνοχή κειμένου', '2448', 'Κείμενο και γλώσσα'],
  means: ['να κατανοούν τη γλωσσική μορφή των κειμένων', 'Γλωσσικές επιλογές και η λειτουργία τους', '2448', 'Κείμενο και γλώσσα'],
  interpret: ['με ένα ερμηνευτικό σχόλιο', 'Ερμηνευτικό σχόλιο σε λογοτεχνικό κείμενο', '2449', 'Λογοτεχνία'],
  essay: ['τη διατύπωση και έκφραση δικών τους απόψεων', 'Παραγωγή κριτικού λόγου', '2380', 'Έκθεση'],
};
export const LANGUAGE_ORDER: string[] = Object.keys(LANGUAGE).map((k) => `language/${k}`);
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

type Found = { place: ExamPlace; line: string };
function find(subjectId: string, ref: string): Found | null {
  const [bookId, section] = ref.split('/');
  if (bookId === 'latin') {
    const line = Object.hasOwn(LATIN_POINTS, section) ? LATIN_POINTS[section] : null;
    const named = line && SYLLABUS.entries.some((e) => e.decision === EXAM_DECISION?.id && e.subjects.includes(subjectId) && e.books.some((b) => b.parts.some((p) => p.lines.includes(line))));
    return named ? { line, place: { ref, bookId: LATIN_BOOK, section: '', title: line.replace(/^(?:Η|Ο|Το|Οι|Τα) (?=\p{L})/u, '').replace(/^./u, (c) => c.toUpperCase()).replace(/\.$/, ''), chapter: null, chapterTitle: 'Γραμματική – Συντακτικό' } } : null;
  }
  if (bookId === 'language') {
    if (!Object.hasOwn(LANGUAGE, section ?? '')) return null;
    const [says, title, book, chapterTitle] = LANGUAGE[section];
    const named = SYLLABUS.entries.some((e) => e.decision === EXAM_DECISION?.id && e.subjects.includes(subjectId) && e.notes?.some((l) => l.includes(says)));
    return named ? { line: says, place: { ref, bookId: book, section: '', title, chapter: null, chapterTitle } } : null;
  }
  if (bookId === 'greek') return greekPlace(subjectId, ref, section ?? '');
  if (!section || !/^[\p{L}\d.]+$/u.test(section)) return null;
  const starts = new RegExp(`^(?:(?:Παρ\\.|Κεφάλαιο)\\s*)?${section.replace(/\./g, '\\.')}(?:[.:]\\s|\\s)`);
  for (const e of SYLLABUS.entries) {
    if (e.decision !== EXAM_DECISION?.id || !e.subjects.includes(subjectId)) continue;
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
