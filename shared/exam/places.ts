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
/** The official Latin grammar, for a link: the decision names a grammar without a book. */
const LATIN_BOOK = '2396';
/** How a place is written: «2.6 Όριο συνάρτησης», or just its name. */
export const placeName = (p: Pick<ExamPlace, 'section' | 'title'>): string => (p.section ? `${p.section} ${p.title}` : p.title);

/** Null when the decision does not name the place: it is then not examined, and nothing is asked about it. */
export function examPlace(subjectId: string, ref: string): ExamPlace | null {
  const [bookId, section] = ref.split('/');
  if (bookId === 'latin') {
    const line = Object.hasOwn(LATIN_POINTS, section) ? LATIN_POINTS[section] : null;
    const named = line && SYLLABUS.entries.some((e) => e.decision === EXAM_DECISION?.id && e.subjects.includes(subjectId) && e.books.some((b) => b.parts.some((p) => p.lines.includes(line))));
    return named ? { ref, bookId: LATIN_BOOK, section: '', title: line.replace(/^(?:Η|Ο|Το|Οι|Τα) (?=\p{L})/u, '').replace(/^./u, (c) => c.toUpperCase()).replace(/\.$/, ''), chapter: null, chapterTitle: 'Γραμματική – Συντακτικό' } : null;
  }
  if (!section || !/^[\p{L}\d.]+$/u.test(section)) return null;
  const starts = new RegExp(`^(?:(?:Παρ\\.|Κεφάλαιο)\\s*)?${section.replace(/\./g, '\\.')}(?:[.:]\\s|\\s)`);
  for (const e of SYLLABUS.entries) {
    if (e.decision !== EXAM_DECISION?.id || !e.subjects.includes(subjectId)) continue;
    for (const p of e.books.find((b) => b.id === bookId)?.parts ?? []) {
      const line = section.includes('.') ? p.lines.find((l) => starts.test(l)) : starts.test(p.heading) ? p.heading : undefined;
      if (line) return { ref, bookId, section, title: clean(line), chapter: p.chapter ?? null, chapterTitle: p.heading };
    }
  }
  return null;
}
