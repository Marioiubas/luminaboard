/**
 * Αρχαία Ελληνική Γλώσσα και Γραμματεία Προσανατολισμού Β΄ Λυκείου (B-2039), on the official form: an excerpt
 * of Lysias, For Mantitheus, with a parallel text, and an unseen passage of Attic prose with the grammar and
 * syntax of Α΄ Λυκείου. The unseen passages are those of Γ΄ (../greekTexts.ts), as long as the form of Β΄ asks;
 * the opening of For Mantitheus is taught here, so it is left out.
 */
import { askForm, forms, sentenceOf, type Field } from '../greek';
import { PASSAGES, type GreekRole, type Passage } from '../greekTexts';
import { lineId, type Single, S, choice, match, truth, written, type Made, type MadeQuestion, type Maker, type Rand, type Statement } from '../kit';
import { FORMS_A, RULES_A_TF, askA, formLine } from './greekA';
import type { FormA, OpenA } from './greekATexts';
import { INTRO_B_OPEN, INTRO_B_TF } from './greekBClaims';
import { PASSAGES_B, type PassageB } from './greekBTexts';

const SPEECH = 'greekB/speech', UNSEEN = 'greekB/unseen', RULES = 'greekB/rules';
const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];
/** The same excerpt and the same unseen passage in every part of a paper. */
const one = <T>(r: Rand, from: T[]): T => (r.paper ? from[r.paper % from.length] : r.pick(from));

/* ---------- The taught speech ---------- */

const taught = (p: PassageB): Pick<MadeQuestion, 'stem' | 'reading'> => ({ stem: 'Διδαγμένο κείμενο από το πρωτότυπο.', reading: { title: p.title, source: `Λυσίας, Ὑπὲρ Μαντιθέου ${p.place}`, text: p.text } });
const second = (p: PassageB): Pick<MadeQuestion, 'second'> => ({ second: { title: `Παράλληλο κείμενο: ${p.beside.title}`, source: p.beside.source, text: p.beside.text } });
const openId = (x: OpenA): string => lineId('open', x.ask), roleId = (x: GreekRole): string => lineId('role', x.s ?? '', x.w);
const open = (at: string, marks: number, x: OpenA): Made => written({ id: openId(x), at, marks, ask: x.ask, criteria: x.points });
const facts = (p: PassageB): Statement[] => p.facts.map(([right, text, why]) => S(SPEECH, right, text, why));
const said = (r: Rand, p: PassageB): Made[] => [truth(r, facts(p), 5, 5, 'Με βάση το κείμενο, να χαρακτηρίσετε τις προτάσεις ως Σωστές ή Λανθασμένες.'), { ...open(SPEECH, 5, p.find), tied: true }];
const words = (r: Rand, p: PassageB): Made[] => [
  match(r, { id: `kin-${p.id}`, at: SPEECH, marks: 5, ask: 'Να αντιστοιχίσετε κάθε λέξη του κειμένου με την ομόρριζή της της νέας ελληνικής. Μία λέξη περισσεύει.', pairs: r.mix(p.kin).slice(0, 5), extra: [p.kinNo] }),
  { ...match(r, { id: `sense-${p.id}`, at: SPEECH, marks: 5, ask: 'Να αντιστοιχίσετε κάθε λέξη ή φράση με τη σημασία που έχει στο κείμενο. Μία σημασία περισσεύει.', pairs: r.mix(p.sense).slice(0, 5), extra: [p.senseNo] }), tied: true },
];
/** On the genre, the author or the speech: closed or open, as the form allows. */
const about = (r: Rand): Made => {
  if (r.int(0, 2)) return truth(r, INTRO_B_TF, 10, 5, 'Να χαρακτηρίσετε τις προτάσεις για τη ρητορική, τον Λυσία και τον λόγο Υπέρ Μαντιθέου ως Σωστές ή Λανθασμένες.');
  const x = r.pick(INTRO_B_OPEN);
  return open(x.at, 10, x);
};

/* ---------- The unseen passage ---------- */

/** What changes for Β΄: which clauses of our translation are asked and for how many marks, more of the text where it was short, and forms of the material of Α΄. */
interface Fit { clauses: [first: number, last: number]; marks: number[]; more?: string; source: string; forms: FormA[] }
const FIT: Record<string, Fit> = {
  'anabasis-1-1': { clauses: [1, 4], marks: [4, 5, 5, 6], source: 'Ξενοφῶν, Κύρου Ἀνάβασις 1.1.1 και 1.1.3–4', forms: [
    { w: 'συλλαμβάνει', verb: 'λαμβάνω', mood: 'opt', t: 'aor', v: 'act', p: 2, simple: 'λαμβάνω' }, { w: 'ἀποπέμπει', verb: 'πέμπω', mood: 'ind', t: 'aor', v: 'pass', p: 2, simple: 'πέμπω' }, { w: 'ἀποκτενῶν', verb: 'ἀποκτείνω', mood: 'ind', t: 'aor', v: 'act', p: 5 }] },
  'anabasis-3-1': { clauses: [0, 4], marks: [6, 3, 3, 5, 3], source: 'Ξενοφῶν, Κύρου Ἀνάβασις 3.1.6–8', more: ' Ὁ μὲν δὴ Ξενοφῶν οὕτω θυσάμενος οἷς ἀνεῖλεν ὁ θεὸς ἐξέπλει, καὶ καταλαμβάνει ἐν Σάρδεσι Πρόξενον καὶ Κῦρον μέλλοντας ἤδη ὁρμᾶν τὴν ἄνω ὁδόν, καὶ συνεστάθη Κύρῳ.', forms: [] },
  'hellenica-2-2': { clauses: [0, 2], marks: [7, 6, 7], source: 'Ξενοφῶν, Ἑλληνικά 2.2.3–4', forms: [{ w: 'ἔδοξε', verb: 'δοκέω -ῶ', mood: 'opt', t: 'pres', v: 'act', p: 2 }] },
  'memorabilia-1-1': { clauses: [1, 4], marks: [6, 3, 4, 7], source: 'Ξενοφῶν, Ἀπομνημονεύματα 1.1.10–11', forms: [
    { w: 'πλείστοις', adj: 'πολύς', g: 'm', n: 1, c: 1, degree: 'comp' }, { w: 'πράττοντος', verb: 'πράττω', inf: 'aor', v: 'pass' }, { w: 'γίγνεται', verb: 'γίγνομαι', mood: 'imp', t: 'aor', v: 'mid', p: 1 }] },
  'lysias-12': { clauses: [0, 3], marks: [5, 5, 5, 5], source: 'Λυσίας, Κατὰ Ἐρατοσθένους 9–10', forms: [] },
  'isocrates-1': { clauses: [0, 4], marks: [4, 6, 5, 2, 3], source: 'Ἰσοκράτης, Πρὸς Δημόνικον 14 και 16–17', more: ' Εὐλαβοῦ τὰς διαβολάς, κἂν ψευδεῖς ὦσιν· οἱ γὰρ πολλοὶ τὴν μὲν ἀλήθειαν ἀγνοοῦσι, πρὸς δὲ τὴν δόξαν ἀποβλέπουσιν.', forms: [] },
  'demosthenes-4': { clauses: [0, 3], marks: [7, 4, 4, 5], source: 'Δημοσθένης, Κατὰ Φιλίππου Α΄ 5–6', more: ' Καὶ γάρ τοι ταύτῃ χρησάμενος τῇ γνώμῃ πάντα κατέστραπται καὶ ἔχει, τὰ μὲν ὡς ἂν ἑλών τις ἔχοι πολέμῳ, τὰ δὲ σύμμαχα καὶ φίλα ποιησάμενος.', forms: [] },
  'apology-21': { clauses: [0, 4], marks: [4, 5, 3, 3, 5], source: 'Πλάτων, Ἀπολογία Σωκράτους 21b και 21d', more: ' Ἔοικα γοῦν τούτου γε σμικρῷ τινι αὐτῷ τούτῳ σοφώτερος εἶναι, ὅτι ἃ μὴ οἶδα οὐδὲ οἴομαι εἰδέναι.', forms: [
    { w: 'λέγει', verb: 'λέγω', inf: 'aor', v: 'act' }, { w: 'ψεύδεται', verb: 'ψεύδομαι', mood: 'ind', t: 'perf', v: 'mid', p: 2 }, { w: 'μέγα', adj: 'μέγας', g: 'n', n: 0, c: 0, degree: 'comp' }, { w: 'καλόν', adj: 'καλός', g: 'n', n: 1, c: 0, degree: 'sup' }, { w: 'ἀκούσας', verb: 'ἀκούω', inf: 'aor', v: 'pass' }] },
  'anabasis-1-9': { clauses: [1, 3], marks: [5, 8, 7], source: 'Ξενοφῶν, Κύρου Ἀνάβασις 1.9.1–4', forms: [] },
};
export interface UnseenB { id: string; intro: string; source: string; text: string; translation: Array<[string, string, number]>; meaning: Passage['meaning']; forms: FormA[]; roles: GreekRole[] }
/** Kinds of dative and the agent are not among the syntax of Α΄. */
const NOT_TAUGHT = /δοτική προσωπική|ποιητικού αιτίου/;
export const UNSEEN_B: UnseenB[] = Object.entries(FIT).map(([id, f]) => {
  const p = PASSAGES.find((x) => x.id === id)!;
  return {
    id, intro: p.intro, source: f.source, text: p.text + (f.more ?? ''), meaning: p.meaning,
    translation: p.translation.slice(f.clauses[0], f.clauses[1] + 1).map(([g, ours], i) => [g, ours, f.marks[i]]),
    forms: [...(p.forms as FormA[]).filter((x) => formLine(x)), ...f.forms],
    roles: p.roles.filter((x) => !NOT_TAUGHT.test(x.role)).map((x) => ({ ...x, at: RULES, s: x.s ?? sentenceOf(p, x.w) ?? undefined })),
  };
});
const unseen = (p: UnseenB): Pick<MadeQuestion, 'stem' | 'reading'> => ({ stem: `Αδίδακτο κείμενο. ${p.intro}`, reading: { source: p.source, text: p.text } });
/** From the first words of what is translated to its last. */
export const extentB = (p: UnseenB): [string, string] => [p.translation[0][0].split(' … ')[0], p.translation.at(-1)![0].split(' … ').at(-1)!];
const translate = (p: UnseenB): Made => written({ id: `translate-${p.id}`, at: UNSEEN, marks: 20, ask: `Να μεταφράσετε στη νέα ελληνική το απόσπασμα: «${extentB(p).join(' … ')}».`, criteria: p.translation.map(([g, ours, m]) => [`«${g}»: ${ours}`, m]), how: 'Η μετάφραση είναι δική μας και ενδεικτική: μετρά κάθε απόδοση που σέβεται το νόημα και τη σύνταξη.' });
const meaning = (p: UnseenB): Made => written({ id: `meaning-${p.id}`, at: UNSEEN, marks: 10, ask: p.meaning.map((m, i) => `${'αβ'[i]}) ${m.ask}`).join(' '), criteria: p.meaning.flatMap((m, i) => m.points.map(([t, n]): [string, number] => [`${'αβ'[i]}) ${t}`, n])) });
const field = (f: Field): Field => ({ ...f, at: RULES });
/** Five forms of five words, from as many lines of the grammar as there are. */
function formsOf(r: Rand, p: UnseenB): Made {
  const mixed = r.mix(p.forms), first = mixed.filter((f, i) => mixed.findIndex((x) => x.w === f.w) === i), lines = first.map(formLine);
  const order = uniq([...first.filter((f, i) => lines.indexOf(formLine(f)) === i), ...first]);
  return forms('Για κάθε λέξη του κειμένου να γράψετε τον τύπο που ζητείται, με τα πνεύματα και τους τόνους του.', 10, order.slice(0, 5).map((f) => ({ ...field(askA(f)), id: `form-${p.id}-${f.w}` })));
}
const role = (r: Rand, x: GreekRole): Made => choice(r, { id: roleId(x), at: RULES, marks: 2, ask: `«${x.s}» Τι είναι συντακτικά το «${x.w.replace(/ \(.*\)$/, '')}»;`, options: [x.role, ...x.not], how: x.how });

/* ---------- The two parts of a paper ---------- */

const INTRO = uniq(INTRO_B_TF.map((x) => x.at));
export const GREEK_B: { 1: Maker[]; 2: Maker[] } = {
  1: [{ id: 'greekB-1', marks: 50, at: [SPEECH, ...INTRO], make: (r) => { const p = one(r, PASSAGES_B); return { ...taught(p), ...second(p), items: [...said(r, p), open(SPEECH, 10, r.pick(p.open)), open(SPEECH, 10, p.beside), about(r), ...words(r, p)] }; } }],
  2: [{ id: 'greekB-2', marks: 50, at: [UNSEEN, RULES], make: (r) => { const p = one(r, UNSEEN_B); return { ...unseen(p), items: [translate(p), meaning(p), formsOf(r, p), ...r.mix(p.roles).slice(0, 5).map((x) => role(r, x))] }; } }],
};

/* ---------- Practice on one line ---------- */

export const GREEK_B_TF: Statement[] = [...INTRO_B_TF, ...PASSAGES_B.flatMap(facts), ...RULES_A_TF.map((x) => ({ ...x, at: RULES }))];
export const GREEK_B_SINGLES: Single[] = [
  ...INTRO_B_OPEN.map((x): Single => ({ id: openId(x), at: x.at, make: () => ({ items: [open(x.at, 10, x)] }) })),
  ...PASSAGES_B.flatMap((p) => [...p.open.map((x): Single => ({ id: openId(x), at: SPEECH, make: () => ({ ...taught(p), items: [open(SPEECH, 10, x)] }) })), { id: openId(p.beside), at: SPEECH, make: () => ({ ...taught(p), ...second(p), items: [open(SPEECH, 10, p.beside)] }) }]),
  ...UNSEEN_B.flatMap((p) => p.roles.map((x): Single => ({ id: roleId(x), at: RULES, make: (r) => ({ items: [role(r, x)] }) }))),
];
const TYPES = 'Να γράψετε τους τύπους που ζητούνται, με τα πνεύματα και τους τόνους τους.';
function some(r: Rand, make: (r: Rand) => Field | null, count: number): Field[] {
  const out: Field[] = [];
  for (let i = 0; i < 600 && out.length < count; i++) { const f = make(r); if (f?.want.length && !out.some((x) => x.ask === f.ask)) out.push(field(f)); }
  return out;
}
export const GREEK_B_EXERCISES: Maker[] = [
  ...PASSAGES_B.map((p): Maker => ({ id: `greekB-words-${p.id}`, marks: 20, at: [SPEECH], make: (r) => ({ ...taught(p), items: [...said(r, p), ...words(r, p)] }) })),
  ...UNSEEN_B.flatMap((p): Maker[] => [
    { id: `greekB-unseen-${p.id}`, marks: 30, at: [UNSEEN], make: () => ({ ...unseen(p), items: [translate(p), meaning(p)] }) },
    { id: `greekB-forms-${p.id}`, marks: 10, at: [RULES], make: (r) => ({ ...unseen(p), items: [formsOf(r, p)] }) },
  ]),
  ...Object.entries(FORMS_A).map(([k, make]): Maker => ({ id: `greekB-drill-${k}`, marks: 5, at: [RULES], count: 5, make: (r) => ({ items: [forms(TYPES, 5, some(r, make, 5))] }) })),
];
/** Every right form of the unseen passages, for the check that reads them. */
export const UNSEEN_FORMS_B = UNSEEN_B.flatMap((p) => p.forms.map((f) => ({ id: p.id, field: askForm(f) })));
