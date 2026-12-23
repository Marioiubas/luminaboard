/**
 * Ιστορία Προσανατολισμού. The form follows the papers of 2025 and 2026: Α terms (15) and a closed question (10),
 * Β two questions of knowledge (15, 10), Γ and Δ sources with knowledge (25 each, in two halves). The app marks the
 * closed question; for the rest it lists what an answer must hold. How the marks are shared is our choice, and the
 * marking says so.
 */
import { CRETE_PONTUS } from './historyD';
import { ECONOMY } from './historyA';
import { PARTIES } from './historyB';
import { REFUGEES } from './historyC';
import { SOURCES, type SourceTask } from './historySources';
import { S, match, truth, written, type Made, type MadeQuestion, type Maker, type Rand, type Statement } from './kit';

/** What we ask about one line of the decision. */
export interface Topic {
  slug: string;
  /** A term, and what an answer on it must hold. */
  terms: Array<[term: string, points: string[]]>;
  tf: Array<[right: boolean, text: string, why: string]>;
  open: Array<[ask: string, points: string[]]>;
  /** Events with one year. */
  dates: Array<[event: string, year: number]>;
  pairs?: Array<[ask: string, pairs: Array<[string, string]>, extra: string]>;
}

export const TOPICS: Topic[] = [...ECONOMY, ...PARTIES, ...REFUGEES, ...CRETE_PONTUS];
const at = (slug: string) => `history/${slug}`;
const OURS = 'Η κατανομή των μονάδων στα κριτήρια είναι της εφαρμογής, όχι επίσημη.';

/** Whole marks for each point, the first ones getting what is left over. */
export const split = (marks: number, points: string[]): Array<[string, number]> =>
  points.map((p, i) => [p, Math.floor(marks / points.length) + (i < marks % points.length ? 1 : 0)]);

type At<T> = { slug: string; it: T };
const all = <T>(of: (t: Topic) => T[]): Array<At<T>> => TOPICS.flatMap((t) => of(t).map((it) => ({ slug: t.slug, it })));
const TERMS = all((t) => t.terms), OPEN = all((t) => t.open), DATES = all((t) => t.dates), PAIRS = all((t) => t.pairs ?? []);

/** A few from different lines of the decision. */
function apart<T>(r: Rand, from: Array<At<T>>, n: number, not: string[] = []): Array<At<T>> {
  const seen = new Set(not);
  return r.mix(from).filter((x) => !seen.has(x.slug) && seen.add(x.slug)).slice(0, n);
}

/* ---------- Items ---------- */

const terms = (picked: Array<At<Topic['terms'][number]>>): Made => {
  const made = written({
    at: at(picked[0].slug), marks: 5 * picked.length,
    ask: picked.length > 1 ? `Να αποδώσετε το περιεχόμενο των όρων: ${picked.map((p, i) => `${'αβγ'[i]}. ${p.it[0]}`).join(' · ')}` : `Να αποδώσετε το περιεχόμενο του όρου: ${picked[0].it[0]}`,
    criteria: picked.flatMap((p, i) => split(5, p.it[1]).map(([text, m]): [string, number] => [picked.length > 1 ? `${'αβγ'[i]}. ${text}` : text, m])), how: OURS,
  });
  return { ...made, item: { ...made.item, at: picked.map((p) => at(p.slug)) } };
};
const open = (o: At<Topic['open'][number]>, marks: number): Made => written({ at: at(o.slug), marks, ask: o.it[0], criteria: split(marks, o.it[1]), how: OURS });
const pairs = (r: Rand, p: At<NonNullable<Topic['pairs']>[number]>, marks: number): Made => match(r, { at: at(p.slug), marks, ask: p.it[0], pairs: r.mix(p.it[1]), extra: [p.it[2]] });
/** Events and their years; no year twice, so each event has one place. */
function dates(r: Rand, from: typeof DATES, marks: number, count: number): Made {
  const years = new Set<number>();
  const picked = r.mix(from).filter((d) => !years.has(d.it[1]) && years.add(d.it[1]));
  const own = picked.slice(0, Math.min(count, picked.length));
  const spare = picked[own.length]?.it[1] ?? Math.max(...own.map((d) => d.it[1])) + 3;
  const made = match(r, { at: at(own[0].slug), marks, ask: 'Να αντιστοιχίσετε κάθε γεγονός με τη χρονολογία του. Μία χρονολογία περισσεύει.', pairs: own.map((d) => [d.it[0], String(d.it[1])]), extra: [String(spare)] });
  return { ...made, item: { ...made.item, at: own.map((d) => at(d.slug)) } };
}

/** A question on a source, in two halves. */
function source(s: SourceTask): MadeQuestion {
  const lead = 'Αξιοποιώντας την πηγή και τις ιστορικές σας γνώσεις, ';
  const half = (i: 0 | 1): Made => {
    const [ask, own, known] = s.asks[i], marks = i ? 12 : 13;
    const made = written({
      at: at(s.at[0]), marks, ask: `${lead}${ask}.`, how: OURS,
      criteria: split(marks, [...own.map((p) => `από την πηγή: ${p}`), ...known.map((p) => `από τις γνώσεις: ${p}`)]),
    });
    return { ...made, item: { ...made.item, at: s.at.map(at), ...(s.table && !i ? { table: s.table.rows, intro: s.table.source } : {}) }, ...(i ? { tied: true } : {}) };
  };
  return { ...(s.text ? { reading: { kind: 'prose' as const, ...s.text } } : {}), items: [half(0), half(1)] };
}

/* ---------- The paper ---------- */

/** Γ and Δ of one paper are on different lines of the decision: one source could answer the other. */
export function sourcesOf(paper: number): [SourceTask, SourceTask] {
  const one = SOURCES[paper % SOURCES.length];
  const others = SOURCES.filter((s) => !s.at.some((x) => one.at.includes(x)));
  return [one, others[(paper + Math.floor(paper / SOURCES.length)) % others.length]];
}
const every = TOPICS.map((t) => at(t.slug));
const onSource = (which: 0 | 1) => (r: Rand): MadeQuestion => source(r.paper ? sourcesOf(r.paper)[which] : r.pick(SOURCES));

export const HISTORY_TF: Statement[] = TOPICS.flatMap((t) => t.tf.map(([right, text, why]) => S(at(t.slug), right, text, why)));
export const HISTORY: Record<'Α' | 'Β' | 'Γ' | 'Δ', Maker[]> = {
  Α: [{
    id: 'history-A', marks: 25, at: every,
    make: (r) => {
      const kind = r.int(0, 2);
      const closed = kind === 0 ? truth(r, HISTORY_TF, 10, 5) : kind === 1 ? dates(r, DATES, 10, 5) : pairs(r, r.pick(PAIRS.filter((p) => p.it[1].length === 5)), 10);
      return { items: [terms(apart(r, TERMS, 3)), closed] };
    },
  }],
  Β: [{
    id: 'history-B', marks: 25, at: every,
    // Not on what Γ and Δ of the same paper ask.
    make: (r) => { const [a, b] = apart(r, OPEN, 2, r.paper ? sourcesOf(r.paper).flatMap((s) => s.at) : []); return { items: [open(a, 15), open(b, 10)] }; },
  }],
  Γ: [{ id: 'history-C', marks: 25, at: [...new Set(SOURCES.flatMap((s) => s.at.map(at)))], make: onSource(0) }],
  Δ: [{ id: 'history-D', marks: 25, at: [...new Set(SOURCES.flatMap((s) => s.at.map(at)))], make: onSource(1) }],
};

/* ---------- Practice on one line ---------- */

export const HISTORY_SINGLES: Array<{ at: string; make: (r: Rand) => MadeQuestion }> = [
  ...TERMS.map((t) => ({ at: at(t.slug), make: () => ({ items: [terms([t])] }) })),
  ...PAIRS.map((p) => ({ at: at(p.slug), make: (r: Rand) => ({ items: [pairs(r, p, p.it[1].length * 2)] }) })),
  ...TOPICS.filter((t) => t.dates.length >= 3).map((t) => ({ at: at(t.slug), make: (r: Rand) => { const own = DATES.filter((d) => d.slug === t.slug), n = Math.min(5, own.length); return { items: [dates(r, own, n * 2, n)] }; } })),
];
export const HISTORY_EXERCISES: Maker[] = [
  ...OPEN.map((o, i): Maker => ({ id: `history-open-${i}`, marks: 15, at: [at(o.slug)], make: () => ({ items: [open(o, 15)] }) })),
  ...SOURCES.map((s): Maker => ({ id: `history-source-${s.id}`, marks: 25, at: s.at.map(at), make: () => source(s) })),
];
