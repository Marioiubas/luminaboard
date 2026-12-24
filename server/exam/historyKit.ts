/**
 * What the history subjects share: from what we know about each line of the decision it makes terms, closed questions,
 * questions of knowledge and questions on a source. The app marks the closed ones; for the rest it lists what an answer
 * must hold. How the marks are shared is our choice, and the marking says so.
 */
import { lineId, type Single, Rand, S, match, truth, written, type Made, type MadeQuestion, type Maker, type Statement } from './kit';
import type { SourceTask } from './historySources';

/** What we ask about one line of the decision. */
export interface Topic {
  slug: string;
  /** A term, and what an answer on it must hold. */
  terms: Array<[term: string, points: string[]]>;
  tf: Array<[right: boolean, text: string, why: string]>;
  open: Array<[ask: string, points: string[]]>;
  /** Events with one year; before Christ it is negative. */
  dates: Array<[event: string, year: number]>;
  pairs?: Array<[ask: string, pairs: Array<[string, string]>, extra: string]>;
}

const OURS = 'Η κατανομή των μονάδων στα κριτήρια είναι της εφαρμογής, όχι επίσημη.';

/** Whole marks for each point, the first ones getting what is left over. */
export const split = (marks: number, points: string[]): Array<[string, number]> =>
  points.map((p, i) => [p, Math.floor(marks / points.length) + (i < marks % points.length ? 1 : 0)]);

/** «490 π.Χ.», «313 μ.Χ.»; from the Middle Ages on just the number. */
export const yearText = (y: number): string => (y < 0 ? `${-y} π.Χ.` : y < 1000 ? `${y} μ.Χ.` : String(y));

type At<T> = { slug: string; it: T };

/** Everything one history subject needs. `prefix` is the first half of its places: `history/crete`. */
export function historyBank(prefix: string, topics: Topic[], sources: SourceTask[]) {
  const at = (slug: string) => `${prefix}/${slug}`;
  const all = <T>(of: (t: Topic) => T[]): Array<At<T>> => topics.flatMap((t) => of(t).map((it) => ({ slug: t.slug, it })));
  const TERMS = all((t) => t.terms), OPEN = all((t) => t.open), DATES = all((t) => t.dates), PAIRS = all((t) => t.pairs ?? []);
  const TF: Statement[] = topics.flatMap((t) => t.tf.map(([right, text, why]) => S(at(t.slug), right, text, why)));

  /** A few from different lines of the decision. */
  function apart<T>(r: Rand, from: Array<At<T>>, n: number, not: string[] = []): Array<At<T>> {
    const seen = new Set(not);
    return r.mix(from).filter((x) => !seen.has(x.slug) && seen.add(x.slug)).slice(0, n);
  }

  /* ---------- Items ---------- */

  const terms = (picked: Array<At<Topic['terms'][number]>>): Made => {
    const made = written({
      id: picked.map((p) => lineId('term', p.slug, p.it[0])),
      at: at(picked[0].slug), marks: 5 * picked.length,
      ask: picked.length > 1 ? `Να αποδώσετε το περιεχόμενο των όρων: ${picked.map((p, i) => `${'αβγ'[i]}. ${p.it[0]}`).join(' · ')}` : `Να αποδώσετε το περιεχόμενο του όρου: ${picked[0].it[0]}`,
      criteria: picked.flatMap((p, i) => split(5, p.it[1]).map(([text, m]): [string, number] => [picked.length > 1 ? `${'αβγ'[i]}. ${text}` : text, m])), how: OURS,
    });
    return { ...made, item: { ...made.item, at: picked.map((p) => at(p.slug)) } };
  };
  const open = (o: At<Topic['open'][number]>, marks: number): Made => written({ id: lineId('open', o.slug, o.it[0]), at: at(o.slug), marks, ask: o.it[0], criteria: split(marks, o.it[1]), how: OURS });
  const pairs = (r: Rand, p: At<NonNullable<Topic['pairs']>[number]>, marks: number): Made => match(r, { id: lineId('pairs', p.slug, p.it[0]), at: at(p.slug), marks, ask: p.it[0], pairs: r.mix(p.it[1]), extra: [p.it[2]] });
  /** Events and their years; no year twice, so each event has one place. */
  function dates(r: Rand, from: typeof DATES, marks: number, count: number): Made {
    const years = new Set<number>();
    const picked = r.mix(from).filter((d) => !years.has(d.it[1]) && years.add(d.it[1]));
    const own = picked.slice(0, Math.min(count, picked.length));
    const spare = picked[own.length]?.it[1] ?? Math.max(...own.map((d) => d.it[1])) + 3;
    const made = match(r, { id: own.map((d) => lineId('date', d.slug, d.it[0])), at: at(own[0].slug), marks, ask: 'Να αντιστοιχίσετε κάθε γεγονός με τη χρονολογία του. Μία χρονολογία περισσεύει.', pairs: own.map((d) => [d.it[0], yearText(d.it[1])]), extra: [yearText(spare)] });
    return { ...made, item: { ...made.item, at: own.map((d) => at(d.slug)) } };
  }
  /** The closed question of a paper: true or false, dates or pairs. */
  function closed(r: Rand): Made {
    const kind = r.int(0, 2);
    return kind === 0 ? truth(r, TF, 10, 5) : kind === 1 ? dates(r, DATES, 10, 5) : pairs(r, r.pick(PAIRS.filter((p) => p.it[1].length === 5)), 10);
  }

  /** A question on a source, in two halves. */
  function source(s: SourceTask): MadeQuestion {
    const lead = 'Αξιοποιώντας την πηγή και τις ιστορικές σας γνώσεις, ';
    const half = (i: 0 | 1): Made => {
      const [ask, own, known] = s.asks[i], marks = i ? 12 : 13;
      const made = written({
        id: `source-${s.id}-${i + 1}`,
        at: at(s.at[0]), marks, ask: `${lead}${ask}.`, how: OURS,
        criteria: split(marks, [...own.map((p) => `από την πηγή: ${p}`), ...known.map((p) => `από τις γνώσεις: ${p}`)]),
      });
      return { ...made, item: { ...made.item, at: s.at.map(at), ...(s.table && !i ? { table: s.table.rows, intro: s.table.source } : {}) }, ...(i ? { tied: true } : {}) };
    };
    return { ...(s.text ? { reading: { kind: 'prose' as const, ...s.text } } : {}), items: [half(0), half(1)] };
  }
  /** The two sources of one paper are on different lines of the decision: one could answer the other. */
  function sourcesOf(paper: number): [SourceTask, SourceTask] {
    const one = sources[paper % sources.length];
    const others = sources.filter((s) => !s.at.some((x) => one.at.includes(x)));
    return [one, others[(paper + Math.floor(paper / sources.length)) % others.length]];
  }
  const onSource = (which: 0 | 1) => (r: Rand): MadeQuestion => source(r.paper ? sourcesOf(r.paper)[which] : r.pick(sources));

  /* ---------- Practice on one line ---------- */

  const singles: Single[] = [
    ...TERMS.map((t) => ({ id: lineId('term', t.slug, t.it[0]), at: at(t.slug), make: () => ({ items: [terms([t])] }) })),
    ...PAIRS.map((p) => ({ id: lineId('pairs', p.slug, p.it[0]), at: at(p.slug), make: (r: Rand) => ({ items: [pairs(r, p, p.it[1].length * 2)] }) })),
    ...topics.filter((t) => t.dates.length >= 3).map((t) => ({ id: `dates-${t.slug}`, at: at(t.slug), make: (r: Rand) => { const own = DATES.filter((d) => d.slug === t.slug), n = Math.min(5, own.length); return { items: [dates(r, own, n * 2, n)] }; } })),
  ];
  const exercises: Maker[] = [
    ...OPEN.map((o, i): Maker => ({ id: `${prefix}-open-${i}`, marks: 15, at: [at(o.slug)], make: () => ({ items: [open(o, 15)] }) })),
    ...sources.map((s): Maker => ({ id: `${prefix}-source-${s.id}`, marks: 25, at: s.at.map(at), make: () => source(s) })),
  ];
  const every = topics.map((t) => at(t.slug));
  const onSources = [...new Set(sources.flatMap((s) => s.at.map(at)))];
  return { TERMS, OPEN, TF, apart, terms, open, closed, source, sourcesOf, onSource, singles, exercises, every, onSources };
}

/**
 * The paper of the school's exams, the same in all three classes: 1 a closed question (10) and terms (15), 2 two
 * questions of knowledge, 3 and 4 sources. The official form wants 2 and 4 on other sections than the terms and 3,
 * so the lines are shared out once for the whole paper; each part works them out the same way.
 */
export function schoolHistory(prefix: string, topics: Topic[], sources: SourceTask[]) {
  const b = historyBank(prefix, topics, sources);
  function planOf(paper: number) {
    const r = new Rand(paper * 8 + 7);
    const [three, four] = b.sourcesOf(paper);
    const terms = b.apart(r, b.TERMS, 3, [...three.at, ...four.at]);
    const open = b.apart(r, b.OPEN, 2, [...three.at, ...four.at, ...terms.map((t) => t.slug)]);
    return { terms, open, three, four };
  }
  const plan = (r: Rand) => planOf(r.paper || r.int(1, 999_999));
  const parts: Record<'1' | '2' | '3' | '4', Maker[]> = {
    1: [{ id: `${prefix}-1`, marks: 25, at: b.every, make: (r) => { const p = plan(r); return { items: [b.closed(r), b.terms(p.terms)] }; } }],
    2: [{ id: `${prefix}-2`, marks: 25, at: b.every, make: (r) => { const [x, y] = plan(r).open; return { items: [b.open(x, 13), b.open(y, 12)] }; } }],
    3: [{ id: `${prefix}-3`, marks: 25, at: b.onSources, make: b.onSource(0) }],
    4: [{ id: `${prefix}-4`, marks: 25, at: b.onSources, make: b.onSource(1) }],
  };
  return { parts, statements: b.TF, singles: b.singles, exercises: b.exercises, planOf };
}
