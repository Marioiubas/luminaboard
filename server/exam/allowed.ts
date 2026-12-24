/**
 * Which questions may be given, by what teachers said of them.
 *
 * A question somebody called wrong is held back until its words change, the remark is taken back or
 * the owner of the site clears it. It is also recognised inside a whole Θέμα, which is put together
 * from the same questions: there a part is known by its shape, that is its words without the numbers.
 */
import { setImmediate as pause } from 'node:timers/promises';
import type { Made, MadeQuestion, Statement } from './kit';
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

const bare = (v: unknown) => JSON.stringify(v ?? null).replace(/[-+]?\s*\d+(?:(?:\{,\}|[.,])\d+)*/g, '#').replace(/\s+/g, ' ');
const lineShape = (text: string) => bare(['line', text]);
/** What a part is made of. What is drawn from a list (lines, pairs, terms) counts one by one, as each paper draws others. */
function piecesOf({ item, key }: Made, common: Set<string>): string[] {
  if (key.k === 'truth') return (item.statements ?? []).map(lineShape);
  if (key.k === 'match') return item.left!.map((l, i) => bare(['pair', l, item.right![key.right[i]]]));
  if (key.k === 'written') {
    const said = /(?:του όρου|των όρων): (.+)$/.exec(item.ask)?.[1];
    if (said) return said.split(' · ').map((t) => bare(['term', t.replace(/^[α-ω]\. /, '')]));
  }
  // Forms are asked by the thousand: what counts is the point of grammar.
  if (key.k === 'words' && item.fields!.length > 1 && Array.isArray(item.at) && item.at.length === item.fields!.length) return item.at.map((at) => bare(['form', at]));
  const words = bare([item.kind, key.k === 'words' ? item.ask.replace(/«[^»]*»/g, '«»') : item.ask, item.intro, item.unit, item.task?.id, key.k === 'written' ? key.criteria.map((c) => c.text) : null]);
  // The wrong options are often drawn too, so they count only when many questions ask in the same words.
  return [common.has(words) ? bare([words, item.options ? [...item.options].sort() : item.ask]) : words];
}
export const shapesOf = (q: MadeQuestion, common: Set<string>): string[] => q.items.flatMap((m) => piecesOf(m, common));
const textsOf = (q: MadeQuestion): string[] => q.items.flatMap((m) => (m.key.k === 'truth' ? m.item.statements ?? [] : []));

/** Which questions of the subject have a part of each shape. Whole Θέματα are left out: they borrow theirs. */
interface Index { owners: Map<string, Set<string>>; shapes: Map<string, Set<string>>; /** Words that more than a few questions ask in. */ common: Set<string>; /** The statements of the subject, by their words. */ said: Map<string, string> }
const indexes = new WeakMap<Desk, Promise<Index>>();
export function indexOf(desk: Desk): Promise<Index> {
  let made = indexes.get(desk);
  if (!made) {
    made = (async () => {
      const said = new Map([...desk.statements.values()].map((s) => [s.text, s.id]));
      const all: Array<[string, MadeQuestion[]]> = [];
      let since = Date.now();
      for (const e of desk.questions.values()) {
        if (e.whole) continue;
        all.push([e.id, [...new Set([...e.seeds, ...(e.seeds.length === 1 ? [] : Array.from({ length: MORE }, (_, i) => 100 + i))])].map((n) => exampleOf(e, n))]);
        if (Date.now() - since > TURN) { await pause(); since = Date.now(); }
      }
      const sorted = (common: Set<string>) => {
        const owners = new Map<string, Set<string>>(), shapes = new Map<string, Set<string>>();
        for (const [id, qs] of all) {
          const own = new Set(qs.flatMap((q) => shapesOf(q, common)));
          shapes.set(id, own);
          for (const s of own) (owners.get(s) ?? owners.set(s, new Set()).get(s)!).add(id);
        }
        return { owners, shapes };
      };
      const common = new Set([...sorted(new Set()).owners].flatMap(([s, of]) => (of.size > 3 ? [s] : [])));
      await pause();
      return { ...sorted(common), common, said };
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
  const { owners, shapes, common, said } = await indexOf(desk);
  const texts = new Set<string>(), held = new Set<string>(), parts = new Set<string>();
  /** «Να αιτιολογήσετε την επιλογή σας» is in many questions and says nothing of this one. */
  const own = (all: string[]) => { const few = all.filter((s) => (owners.get(s)?.size ?? 0) <= 1); (few.length ? few : all).forEach((s) => parts.add(s)); };
  for (const m of live) {
    const s = desk.statements.get(m.questionId), e = desk.questions.get(m.questionId);
    if (s) texts.add(s.text);
    else if (e?.whole) {
      // Any part of the example may be the wrong one. Other examples of the same Θέμα are still given.
      const q = exampleOf(e, e.seeds[(m.n ?? 1) - 1] ?? e.seeds[0]);
      const lines = textsOf(q).filter((t) => said.has(t));
      lines.forEach((t) => texts.add(t));
      own(shapesOf(q, common).filter((s) => !lines.some((t) => lineShape(t) === s)));
    } else if (e) {
      held.add(e.id);
      own([...shapes.get(e.id)!]);
    }
  }
  const makes = makesOf(desk, held);
  return {
    statement: (s) => !texts.has(s.text),
    maker: (make) => !makes.has(make),
    question: (_make, q) => !textsOf(q).some((t) => texts.has(t)) && !shapesOf(q, common).some((s) => parts.has(s)),
  };
}

/** Only what a teacher has approved. A whole Θέμα counts when each of its parts does. */
async function only(desk: Desk, ok: Set<string>): Promise<Allowed> {
  const { owners, common, said } = await indexOf(desk);
  const makes = makesOf(desk, ok);
  const whole = new Set([...desk.questions.values()].filter((e) => e.whole).flatMap((e) => e.makes));
  return {
    statement: (s) => ok.has(said.get(s.text) ?? ''),
    maker: (make) => makes.has(make) || whole.has(make),
    question: (make, q) => !whole.has(make)
      || q.items.every((m) => piecesOf(m, common).every((s, i) => {
        const statement = m.key.k === 'truth' ? said.get(m.item.statements![i]) : undefined;
        if (statement) return ok.has(statement);
        const of = owners.get(s);
        // A part that is in no other question is approved with its Θέμα.
        return of ? [...of].every((id) => ok.has(id)) : makes.has(make);
      })),
  };
}

const both = (a: Allowed | null, b: Allowed): Allowed => (a ? { statement: (s) => a.statement(s) && b.statement(s), maker: (m) => a.maker(m) && b.maker(m), question: (m, q) => a.question(m, q) && b.question(m, q) } : b);

export interface Gate {
  /** Everything but what is held back; null when that is everything. */
  given: (subjectId: string) => Promise<Allowed | null>;
  approved: (subjectId: string) => Promise<Allowed>;
}

export function gate(store: ReviewStore, approvedIds: (subjectId: string) => Promise<Set<string>>): Gate {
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
  return { given, approved: async (subjectId) => both(await given(subjectId), await only(await reviewDesk(subjectId), await approvedIds(subjectId))) };
}
