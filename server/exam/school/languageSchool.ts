/**
 * Νεοελληνική Γλώσσα και Λογοτεχνία inside the school, Α΄ and Β΄: the same form for both. Two texts that were not
 * taught, one on a theme of the decision and one literary. 1: three questions on the first (10, 10, 15), 2: a text of
 * 350-400 words that starts from it (30), 3: the language of the literary text (20), 4: a comment on it (15). How the
 * marks are shared inside a question is our own choice, and the marking says so.
 */
import { type Single, truth, written, type Made, type MadeQuestion, type Maker, type Rand } from '../kit';
import type { Point } from '../languageTexts';

export interface ThemeText {
  /** The theme, as the place names it. */
  id: string;
  title: string;
  /** What kind of text it is, as the source line says it. */
  kind: string;
  /** Paragraphs; the questions name them by number. */
  paras: string[];
  /** What the text says or doesn't, with the place that shows it. */
  claims: Array<[right: boolean, text: string, why: string]>;
  /** A summary of a part of it, asked instead of the statements in every second paper; two more marks go to the wording. */
  summary?: { ask: string; points: Point[] };
  /** How the text is built, 10 marks. */
  structure: { ask: string; points: Point[] };
  /** How the language works, 15 marks. */
  form: { ask: string; points: Point[] };
  essay: { ask: string; frame: string; first: string; second: string };
}
export interface SchoolLiterary {
  /** The theme or unit it is filed under. */
  theme: string;
  id: string;
  kind: 'prose' | 'verse';
  title: string;
  source: string;
  /** Words and facts a reader needs; nothing that explains the text. */
  note: string;
  text: string;
  /** Language and form, 20 marks. */
  language: { ask: string; points: Point[] };
  /** The comment, 15 marks: what is asked, what the text may be about, and signs to rest it on. */
  ask: string;
  about: string;
  signs: string;
}

const shareFactor = (a: number, b: number): boolean => (b ? shareFactor(b, a % b) : a > 1);
const OURS = 'Η κατανομή των μονάδων στα κριτήρια είναι της εφαρμογής, όχι επίσημη.';

export function schoolLanguage(prefix: string, themes: ThemeText[], literary: SchoolLiterary[]): { parts: Record<1 | 2 | 3 | 4, Maker[]>; singles: Single[] } {
  const at = (slug: string) => `${prefix}/${slug}`;
  const text = (t: ThemeText): Pick<MadeQuestion, 'reading'> => ({ reading: { kind: 'prose', title: t.title, source: `Κείμενο γραμμένο για τις ερωτήσεις αυτές: ${t.kind}`, text: t.paras.join('\n\n') } });
  const literature = (l: SchoolLiterary): Pick<MadeQuestion, 'reading'> => ({ reading: { kind: l.kind, title: l.title, source: l.source, text: l.text, note: l.note } });

  const understand = (r: Rand, t: ThemeText): Made => truth(r, t.claims.map(([right, says, why]) => ({ at: at(t.id), right, text: says, why })), 10, 5, 'Να χαρακτηρίσετε τις παρακάτω διαπιστώσεις ως Σωστές ή Λανθασμένες, με βάση το κείμενο.');
  const shorten = (t: ThemeText): Made => {
    const [, min, max] = /(\d+)-(\d+) λέξεις/.exec(t.summary!.ask)!;
    return written({ id: `summary-${t.id}`, at: at(t.id), marks: 10, ask: t.summary!.ask, typed: { min: Number(min), max: Number(max) }, criteria: [...t.summary!.points, ['δικά του λόγια, ουδέτερο ύφος χωρίς σχόλια, όριο λέξεων', 2]], how: OURS });
  };
  const organise = (t: ThemeText): Made => written({ id: `structure-${t.id}`, at: at(t.id), marks: 10, ask: t.structure.ask, typed: {}, criteria: t.structure.points, how: OURS });
  const means = (t: ThemeText): Made => written({ id: `form-${t.id}`, at: at(t.id), marks: 15, ask: t.form.ask, typed: {}, criteria: t.form.points, how: OURS });
  const essay = (t: ThemeText): Made => written({
    id: `essay-${t.id}`, at: at(t.id), marks: 30, ask: t.essay.ask, typed: { min: 350, max: 400 },
    criteria: [
      [`πρώτο ζητούμενο, με επιχειρήματα και παραδείγματα, π.χ. ${t.essay.first}`, 8],
      [`δεύτερο ζητούμενο, με επιχειρήματα και παραδείγματα, π.χ. ${t.essay.second}`, 8],
      [`το είδος του κειμένου: ${t.essay.frame}`, 5],
      ['οργάνωση: πρόλογος, παράγραφοι με μία ιδέα η καθεμία, σύνδεση, επίλογος', 4],
      ['σαφήνεια στην έκφραση: λεξιλόγιο, σύνταξη, ορθογραφία, όριο λέξεων', 5],
    ],
    how: `Τα παραδείγματα είναι ενδεικτικά: κάθε σχετική και αιτιολογημένη ιδέα μετρά. ${OURS}`,
  });
  const language = (l: SchoolLiterary): Made => written({ id: `language-${l.id}`, at: at(l.theme), marks: 20, ask: l.language.ask, typed: {}, criteria: l.language.points, how: OURS });
  const comment = (l: SchoolLiterary): Made => written({
    id: `comment-${l.id}`, at: at(l.theme), marks: 15, ask: l.ask, typed: { min: 100, max: 200 },
    criteria: [[`διατυπώνει με σαφήνεια το θέμα και το αναπτύσσει, π.χ. ${l.about}`, 5], [`στηρίζεται σε τουλάχιστον τρεις δείκτες δεμένους με την ερμηνεία, π.χ. ${l.signs}`, 6], ['διατυπώνει προσωπική θέση και την αιτιολογεί', 4]],
    how: `Κάθε ερμηνεία που στηρίζεται στο κείμενο είναι δεκτή. ${OURS}`,
  });

  /** 1 and 2 of a paper are about one text, 3 and 4 about another. Neighbouring papers differ in both. */
  const themeOf = (r: Rand) => themes[r.paper ? r.paper % themes.length : r.int(0, themes.length - 1)];
  // One step more in every round of the themes, where three steps a paper would bring back the same pairs.
  const turn = shareFactor(3 * themes.length, literary.length) ? 1 : 0;
  const literaryOf = (r: Rand) => literary[r.paper ? (r.paper * 3 + turn * Math.floor(r.paper / themes.length)) % literary.length : r.int(0, literary.length - 1)];
  const AT = themes.map((t) => at(t.id)), LIT = [...new Set(literary.map((l) => at(l.theme)))];
  return {
    parts: {
      1: [{ id: `${prefix}-text`, marks: 35, at: AT, make: (r) => { const t = themeOf(r); return { ...text(t), items: [t.summary && r.paper % 2 ? shorten(t) : understand(r, t), organise(t), means(t)] }; } }],
      2: [{ id: `${prefix}-essay`, marks: 30, at: AT, make: (r) => { const t = themeOf(r); return { ...text(t), items: [essay(t)] }; } }],
      3: [{ id: `${prefix}-literary`, marks: 20, at: LIT, make: (r) => { const l = literaryOf(r); return { ...literature(l), items: [language(l)] }; } }],
      4: [{ id: `${prefix}-comment`, marks: 15, at: LIT, make: (r) => { const l = literaryOf(r); return { ...literature(l), items: [comment(l)] }; } }],
    },
    singles: [
      ...themes.flatMap((t): Single[] => [{ kind: 'claims', make: (r: Rand) => understand(r, t) }, { kind: 'structure', make: () => organise(t) }, { kind: 'form', make: () => means(t) }, { kind: 'essay', make: () => essay(t) }, ...(t.summary ? [{ kind: 'summary', make: () => shorten(t) }] : [])].map(({ kind, make }) => ({ id: `${kind}-${t.id}`, at: at(t.id), make: (r) => ({ ...text(t), items: [make(r)] }) }))),
      ...literary.flatMap((l): Single[] => ([['language', language], ['comment', comment]] as const).map(([kind, make]) => ({ id: `${kind}-${l.id}`, at: at(l.theme), make: () => ({ ...literature(l), items: [make(l)] }) }))),
    ],
  };
}
