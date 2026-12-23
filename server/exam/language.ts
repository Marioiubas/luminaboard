/**
 * Νεοελληνική Γλώσσα και Λογοτεχνία. The official form: Α summary (20), Β three questions on
 * understanding, organisation and language (15, 10, 10), Γ a comment on a literary text (15), Δ an
 * essay (30). The decision names the criteria; how the marks are shared among them is our own choice,
 * and the marking says so. The app marks only the true or false statements.
 */
import { truth, written, type Criterion, type Made, type MadeQuestion, type Maker, type Rand } from './kit';
import { ARTICLES, LITERARY, type Article, type Literary } from './languageTexts';

const at = (slug: string) => `language/${slug}`;
const OURS = 'Η κατανομή των μονάδων στα κριτήρια είναι της εφαρμογής, όχι επίσημη.';
const reading = (a: Article): MadeQuestion['reading'] => ({ kind: 'prose', title: a.title, source: 'Κείμενο γραμμένο για τις ερωτήσεις αυτές', text: a.paras.join('\n\n') });
const pairs = (cs: Criterion[]): Array<[string, number]> => cs.map((c) => [c.text, c.marks]);

const summary = (a: Article): Made => written({
  at: at('summary'), marks: 20, ask: a.summary.ask, typed: { min: 60, max: 80 }, how: OURS,
  criteria: [...a.summary.points, ['με δικά του λόγια, χωρίς αντιγραφή φράσεων και χωρίς σχόλια', 4], ['συνοχή, σαφήνεια και τήρηση του ορίου των λέξεων', 4]],
});
/** Five statements the app marks, then the places in the text that show it. */
function understand(r: Rand, a: Article): Made[] {
  const claims = truth(r, a.claims.map(([right, text, why]) => ({ at: at('understand'), right, text, why })), 5, 5, 'Να χαρακτηρίσετε τις παρακάτω διαπιστώσεις ως Σωστές ή Λανθασμένες, με βάση το κείμενο.');
  const why = claims.key.k === 'truth' ? claims.key.why : [];
  return [claims, {
    ...written({ at: at('understand'), marks: 10, ask: 'Να τεκμηριώσετε την κάθε απάντησή σας με αναφορά στο κείμενο.', typed: {}, criteria: pairs(why.map((text, i) => ({ text: `${'αβγδε'[i]}. ${text}`, marks: 2 }))) }), tied: true,
  }];
}
const organise = (a: Article): Made => written({ at: at('organise'), marks: 10, ask: a.structure.ask, typed: {}, criteria: a.structure.points, how: OURS });
const means = (a: Article): Made => written({ at: at('means'), marks: 10, ask: a.form.ask, typed: {}, criteria: a.form.points, how: OURS });
const comment = (t: Literary): MadeQuestion => ({
  reading: { kind: 'verse', title: t.title, source: t.source, text: t.text },
  items: [written({
    at: at('interpret'), marks: 15, ask: t.ask, typed: { min: 100, max: 200 },
    criteria: [[`διατυπώνει με σαφήνεια το θέμα ή το ερώτημα και το αναπτύσσει, π.χ. ${t.theme}`, 5], [`στηρίζεται σε τουλάχιστον τρεις δείκτες δεμένους με την ερμηνεία, π.χ. ${t.signs}`, 6], ['διατυπώνει προσωπική θέση και την αιτιολογεί', 4]],
    how: `Κάθε ερμηνεία που στηρίζεται στο κείμενο είναι δεκτή. ${OURS}`,
  })],
});
const essay = (a: Article): Made => written({
  at: at('essay'), marks: 30, ask: a.essay.ask, typed: { min: 300, max: 400 },
  criteria: [
    [`πρώτο ζητούμενο, με αληθή και επαρκή στοιχεία που αιτιολογούνται, π.χ. ${a.essay.first}`, 8],
    [`δεύτερο ζητούμενο, με αληθή και επαρκή στοιχεία που αιτιολογούνται, π.χ. ${a.essay.second}`, 8],
    [`συνάφεια με τον επικοινωνιακό στόχο: ${a.essay.frame}`, 5],
    ['οργάνωση: πρόλογος, παράγραφοι με μία ιδέα η καθεμία, σύνδεση, επίλογος', 4],
    ['σαφήνεια στην έκφραση: λεξιλόγιο, σύνταξη, ορθογραφία, όριο λέξεων', 5],
  ],
  how: `Τα παραδείγματα είναι ενδεικτικά: κάθε σχετική και αιτιολογημένη ιδέα μετρά. ${OURS}`,
});

/** Α, Β and Δ of one paper are about the same article. */
const articleOf = (r: Rand): Article => ARTICLES[r.paper ? (r.paper * 5 + Math.floor(r.paper / ARTICLES.length)) % ARTICLES.length : r.int(0, ARTICLES.length - 1)];
export const LANGUAGE: Record<'Α' | 'Β' | 'Γ' | 'Δ', Maker[]> = {
  Α: [{ id: 'language-summary', marks: 20, at: [at('summary')], make: (r) => { const a = articleOf(r); return { reading: reading(a), items: [summary(a)] }; } }],
  Β: [{ id: 'language-text', marks: 35, at: [at('understand'), at('organise'), at('means')], make: (r) => { const a = articleOf(r); return { reading: reading(a), items: [...understand(r, a), organise(a), means(a)] }; } }],
  Γ: [{ id: 'language-comment', marks: 15, at: [at('interpret')], make: (r) => comment(r.pick(LITERARY)) }],
  Δ: [{ id: 'language-essay', marks: 30, at: [at('essay')], make: (r) => { const a = articleOf(r); return { reading: reading(a), items: [essay(a)] }; } }],
};

const each = (slug: string, make: (r: Rand, a: Article) => Made[]) => ARTICLES.map((a) => ({ at: at(slug), make: (r: Rand): MadeQuestion => ({ reading: reading(a), items: make(r, a) }) }));
export const LANGUAGE_SINGLES: Array<{ at: string; make: (r: Rand) => MadeQuestion }> = [
  ...each('summary', (_, a) => [summary(a)]), ...each('understand', understand), ...each('organise', (_, a) => [organise(a)]), ...each('means', (_, a) => [means(a)]),
  ...LITERARY.map((t) => ({ at: at('interpret'), make: () => comment(t) })), ...each('essay', (_, a) => [essay(a)]),
];
