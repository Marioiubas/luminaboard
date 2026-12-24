/**
 * Which questions may be given, by what teachers said of them.
 *
 * A question somebody called wrong is held back until its words change, the remark is taken back or
 * the owner of the site clears it. It is held back inside a whole Θέμα too, which is put together from
 * the same questions: each part carries the permanent ids of what it was made from (`Made.from`).
 */
import { setImmediate as pause } from 'node:timers/promises';
import { statementId, type MadeQuestion, type Statement } from './kit';
import { deskHas, exampleOf, reviewDesk, type Desk, type Make } from './reviewDesk';
import type { MarkRow, ReviewStore } from './reviewStore';

/** Asked while a paper is put together. */
export interface Allowed {
  statement: (s: Statement) => boolean;
  /** Before anything is made. */
  maker: (make: Make) => boolean;
  /** What came out this time. */
  question: (make: Make, q: MadeQuestion) => boolean;
}

/** More examples than a reader sees: words that change too are then known in all their forms. */
const MORE = 40;
const TURN = 12;

/** The questions of ours it was made from, by their permanent ids. */
export const sourcesOf = (q: MadeQuestion): string[] => q.items.flatMap((m) => m.from ?? []);

/** Which questions of the subject each source is in. Whole Θέματα are left out: they borrow theirs. */
interface Index { owners: Map<string, Set<string>>; sources: Map<string, Set<string>> }
const indexes = new WeakMap<Desk, Promise<Index>>();
export function indexOf(desk: Desk): Promise<Index> {
  let made = indexes.get(desk);
  if (!made) {
    made = (async () => {
      const owners = new Map<string, Set<string>>(), sources = new Map<string, Set<string>>();
      let since = Date.now();
      for (const e of desk.questions.values()) {
        if (e.whole) continue;
        const own = new Set<string>();
        for (const n of new Set([...e.seeds, ...(e.seeds.length === 1 ? [] : Array.from({ length: MORE }, (_, i) => 100 + i))])) {
          sourcesOf(exampleOf(e, n)).forEach((s) => own.add(s));
          if (Date.now() - since > TURN) { await pause(); since = Date.now(); }
        }
        sources.set(e.id, own);
        for (const s of own) (owners.get(s) ?? owners.set(s, new Set()).get(s)!).add(e.id);
      }
      return { owners, sources };
    })();
    indexes.set(desk, made);
  }
  return made;
}

const makesOf = (desk: Desk, ids: Iterable<string>): Set<Make> => new Set([...ids].flatMap((id) => desk.questions.get(id)?.makes ?? []));

/** Null when nothing of the subject is held back. */
async function without(desk: Desk, marks: MarkRow[]): Promise<Allowed | null> {
  const live = marks.filter((m) => deskHas(desk, m.questionId));
  if (!live.length) return null;
  const { owners, sources } = await indexOf(desk);
  const held = new Set<string>(), parts = new Set<string>();
  /** What only this question has. With nothing of its own, all it has: a form of a word is asked in several. */
  const own = (all: string[]) => { const few = all.filter((s) => (owners.get(s)?.size ?? 0) <= 1); (few.length ? few : all).forEach((s) => parts.add(s)); };
  for (const m of live) {
    const e = desk.questions.get(m.questionId);
    if (!e) parts.add(m.questionId);
    else if (e.whole) {
      // Any part of the example may be the wrong one. Other examples of the same Θέμα are still given.
      const all = sourcesOf(exampleOf(e, e.seeds[(m.n ?? 1) - 1] ?? e.seeds[0]));
      all.filter((s) => desk.statements.has(s)).forEach((s) => parts.add(s));
      own(all.filter((s) => !desk.statements.has(s)));
    } else {
      held.add(e.id);
      own([...sources.get(e.id)!]);
    }
  }
  const makes = makesOf(desk, held);
  return {
    statement: (s) => !parts.has(s.same ?? statementId(s)),
    maker: (make) => !makes.has(make),
    question: (_make, q) => !sourcesOf(q).some((s) => parts.has(s)),
  };
}

/** Only what a teacher has approved. A whole Θέμα counts when each of its parts does. */
async function only(desk: Desk, ok: Set<string>): Promise<Allowed> {
  const { owners } = await indexOf(desk);
  const makes = makesOf(desk, ok);
  const whole = new Set([...desk.questions.values()].filter((e) => e.whole).flatMap((e) => e.makes));
  return {
    statement: (s) => ok.has(statementId(s)),
    maker: (make) => makes.has(make) || whole.has(make),
    question: (make, q) => !whole.has(make) || sourcesOf(q).every((s) => {
      if (desk.statements.has(s)) return ok.has(s);
      const of = owners.get(s);
      // A part that is in no other question is approved with its Θέμα.
      return of ? [...of].every((id) => ok.has(id)) : makes.has(make);
    }),
  };
}

const both = (a: Allowed | null, b: Allowed): Allowed => (a ? { statement: (s) => a.statement(s) && b.statement(s), maker: (m) => a.maker(m) && b.maker(m), question: (m, q) => a.question(m, q) && b.question(m, q) } : b);

export interface Gate {
  /** Everything but what is held back; null when that is everything. */
  given: (subjectId: string) => Promise<Allowed | null>;
  /** `people`: how many different teachers must have approved each question. */
  approved: (subjectId: string, people?: number) => Promise<Allowed>;
}

export function gate(store: ReviewStore, approvedIds: (subjectId: string, people: number) => Promise<Set<string>>): Gate {
  const kept = new Map<string, { of: string; rule: Promise<Allowed | null> }>();
  const given = (subjectId: string): Promise<Allowed | null> => {
    // The two directions share questions, so a remark made for one holds in the other.
    const marks = store.wrong();
    if (!marks.length) return Promise.resolve(null);
    const of = JSON.stringify(marks.map((m) => [m.questionId, m.n]));
    let k = kept.get(subjectId);
    if (k?.of !== of) {
      k = { of, rule: reviewDesk(subjectId).then((desk) => without(desk, marks)) };
      kept.set(subjectId, k);
      k.rule.catch(() => kept.delete(subjectId));
    }
    return k!.rule;
  };
  return { given, approved: async (subjectId, people = 1) => both(await given(subjectId), await only(await reviewDesk(subjectId), await approvedIds(subjectId, people))) };
}
