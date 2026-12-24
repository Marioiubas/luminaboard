/** Θέματα 1 and 2 of the in-school papers in the sciences: five closed questions of 5 marks, and two questions of 12 and 13 marks where the choice has to be justified. */
import { choice, match, truth, written, type Made, type Maker, type Rand, type Single, type Statement } from '../kit';

/** The right option is written first. */
export interface Closed { id: string; at: string; ask: string; options: string[]; how: string }
export interface Pairs { id: string; at: string[]; ask: string; pairs: Array<[string, string]>; extra?: string[]; how?: string }
/** The marks of the criteria add up to 8. */
export interface Why { ask: string; options: string[]; how: string; criteria: Array<[string, number]> }
export interface Reason { id: string; at: string; make: (r: Rand) => Why }

const closed = (r: Rand, q: Closed): Made => choice(r, { ...q, marks: 5 });
const pairs = (r: Rand, q: Pairs): Made => match(r, { ...q, marks: 5 });
/** Three choices, one matching and five statements, never twice on the same paragraph while there is another. */
export const closedTheme = (id: string, choices: Closed[], matches: Pairs[], statements: Statement[]): Maker => ({
  id, marks: 25, at: [...new Set([...choices.map((q) => q.at), ...matches.flatMap((q) => q.at), ...statements.map((s) => s.at)])],
  make: (r) => {
    const m = r.pick(matches), used = new Set(m.at), three: Closed[] = [];
    for (const q of r.mix(choices)) if (three.length < 3 && !used.has(q.at)) { three.push(q); used.add(q.at); }
    return { items: [...three.map((q) => closed(r, q)), pairs(r, m), truth(r, statements.filter((s) => !used.has(s.at)), 5)] };
  },
});

const reasoned = (r: Rand, q: Reason, more: number): Made[] => {
  const w = q.make(r), id = `why-${q.id}`;
  return [
    choice(r, { id, at: q.at, marks: 4, ask: w.ask, options: w.options, how: w.how }),
    { ...written({ id, at: q.at, marks: 8 + more, ask: 'Να αιτιολογήσετε την επιλογή σας.', criteria: w.criteria.map(([t, m], i) => [t, i === 0 ? m + more : m]), how: w.how }), tied: true },
  ];
};
/** Two questions from different chapters. `chapter`: the part of the reference that names it. */
export const reasonsTheme = (id: string, reasons: Reason[], chapter: (at: string) => string): Maker => ({
  id, marks: 25, at: [...new Set(reasons.map((q) => q.at))],
  make: (r) => {
    const first = r.pick(reasons), second = r.pick(reasons.filter((q) => chapter(q.at) !== chapter(first.at)));
    const [a, b] = reasons.indexOf(first) < reasons.indexOf(second) ? [first, second] : [second, first];
    return { items: [...reasoned(r, a, 0), ...reasoned(r, b, 1)] };
  },
});

/** For practice on one section. */
export const scienceSingles = (choices: Closed[], matches: Pairs[], reasons: Reason[]): Single[] => [
  ...choices.map((q) => ({ id: q.id, at: q.at, make: (r: Rand) => ({ items: [closed(r, q)] }) })),
  ...matches.map((q) => ({ id: q.id, at: q.at[0], make: (r: Rand) => ({ items: [pairs(r, q)] }) })),
  ...reasons.map((q) => ({ id: `why-${q.id}`, at: q.at, make: (r: Rand) => ({ items: reasoned(r, q, 0) }) })),
];
