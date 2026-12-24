/**
 * Every question of a subject, one by one, for a teacher to read.
 *
 * A question has no number of its own: it is known by what it says, its answer and its explanation
 * (`idOf`). Changing any of them gives it another id, so an approval never passes to words the
 * teacher has not seen. One that has new numbers each time is known by its first examples.
 */
import { setImmediate as pause } from 'node:timers/promises';
import { examPlace } from '../../shared/exam/places';
import { LESSON_REF, PAPER_REF, type ReviewExample, type ReviewQuestion, type ReviewSection, type ReviewStatement } from '../../shared/exam/review';
import type { ExamItem } from '../../shared/exam/types';
import { glossaKey } from '../lab/glossaJudge';
import { lessonsOf, makeOf, questionsOf } from '../lessons';
import { idOf, statementId, Rand, nt, span, type Key, type Made, type MadeQuestion } from './kit';
import { EXAM_BANKS, examSections, exercisesOf, inPractice, markPaper, oneQuestion, type ExamPaperMade } from './paper';

export type Make = (r: Rand) => MadeQuestion;
interface Entry { id: string; ref: string; make: Make; /** The same question may be in two lists. */ makes: Make[]; whole: boolean; /** The numbers that give an example unlike the ones before. */ seeds: number[] }
export interface Desk { subjectId: string; sections: ReviewSection[]; statements: Map<string, ReviewStatement & { ref: string }>; questions: Map<string, Entry> }

const TRIES = 24;
/** So many alike: it says the same every time. With fewer, a question with two forms could be read in one only. */
const FIXED = 12;
/** Work done at one go before others get their turn, in ms. */
const TURN = 12;

/** The same whatever order its options are in. */
const itemText = ({ item, key, answer, how, tied }: Made): unknown => {
  const { options, right, left, statements, ...rest } = item;
  const k = key.k === 'truth' ? { k: key.k, pairs: statements!.map((s, i) => [s, key.right[i], key.why[i]].join('\n')).sort() }
    : key.k === 'match' ? { k: key.k, pairs: left!.map((l, i) => [l, right![key.right[i]]].join('\n')).sort() }
      : key.k === 'choice' ? { k: key.k, right: options![key.right], ...(key.slips ? { slips: key.slips.map((say, i) => [options![i], say].join('\n')).sort() } : {}) } : key;
  return [rest, options && [...options].sort(), right && [...right].sort(), k, answer, how, tied, ...(item.task ? [glossaKey(item.task.id)] : [])];
};
export const textOf = (q: MadeQuestion): string => JSON.stringify([q.stem, q.code, q.reading, q.second, q.items.map(itemText)]);

export const exampleOf = (e: Pick<Entry, 'make' | 'whole'>, n: number): MadeQuestion => {
  const r = new Rand(n * 8 + 3);
  if (e.whole) r.paper = n;
  return e.make(r);
};

async function build(subjectId: string): Promise<Desk> {
  const bank = EXAM_BANKS[subjectId];
  const places = examSections(subjectId).map((s) => s.ref);
  const sections = new Map<string, string[]>(places.map((ref) => [ref, []]));
  const put = (ref: string, id: string) => { const s = sections.get(ref); if (s) s.push(id); else sections.set(ref, [id]); };
  const desk: Desk = { subjectId, sections: [], statements: new Map(), questions: new Map() };
  for (const s of bank.statements) {
    const id = statementId(s);
    if (!examPlace(subjectId, s.at) || desk.statements.has(id)) continue;
    desk.statements.set(id, { id, ref: s.at, text: s.text, right: s.right, why: s.why });
    put(s.at, id);
  }
  let since = Date.now();
  const add = async (ref: string, make: Make, whole: boolean, count = 1) => {
    const seen = new Set<string>(), seeds: number[] = [];
    for (let n = 1; n <= Math.max(TRIES, 4 * count); n++) {
      if (n > FIXED && seen.size === 1) break;
      const q = exampleOf({ make, whole }, n);
      // What is not examined this year is not given to anybody.
      if (q.items.flatMap((m) => m.item.at).some((at) => !examPlace(subjectId, at))) continue;
      const text = textOf(q);
      if (!seen.has(text)) { seen.add(text); seeds.push(n); }
      if (Date.now() - since > TURN) { await pause(); since = Date.now(); }
    }
    if (!seeds.length) return;
    const id = idOf('q', [...seen]);
    const same = desk.questions.get(id);
    if (same) return void same.makes.push(make);
    desk.questions.set(id, { id, ref, make, makes: [make], whole, seeds });
    put(ref, id);
  };
  for (const s of bank.singles) await add(s.at, s.make, false);
  const exercises = exercisesOf(bank).filter(inPractice);
  for (const m of exercises) await add(m.at.find((ref) => sections.has(ref)) ?? m.at[0], m.make, false, m.count);
  // Whole papers have questions that practice on a section does not.
  for (const [part, makers] of Object.entries(bank.parts)) for (const m of makers) if (!exercises.includes(m)) await add(PAPER_REF + part, m.make, true, m.count);
  // Lessons ready to teach have questions of their own.
  for (const l of lessonsOf(subjectId)) for (const q of questionsOf(l)) await add(LESSON_REF + l.id, makeOf(q), false);
  desk.sections = [...sections].map(([ref, ids]) => ({ ref, ids })).filter((s) => s.ids.length);
  return desk;
}

const desks = new Map<string, Promise<Desk>>();
/** Made once: the questions change only with a new version of the app. */
export function reviewDesk(subjectId: string): Promise<Desk> {
  let d = desks.get(subjectId);
  if (!d) {
    d = build(subjectId);
    desks.set(subjectId, d);
    d.catch(() => desks.delete(subjectId));
  }
  return d;
}

/** A number as a book prints it, also when it is very large or very small. */
const printed = (v: number): string => {
  const a = Math.abs(v);
  if (!a || (a >= 1e-3 && a < 1e7)) return nt(v, a >= 100 ? 2 : 4);
  const e = Math.floor(Math.log10(a));
  return `${nt(v / 10 ** e, 3)} \\cdot 10^{${e}}`;
};
/** What the app says to a student who makes a usual mistake: the teacher approves that too. */
function mistakesOf(item: ExamItem, key: Key): Array<[string, string]> {
  const unit = item.unit ? ` ${item.unit}` : '';
  switch (key.k) {
    case 'number': return (key.slips ?? []).map(([v, say]) => [`$${printed(v)}$${unit}`, say]);
    case 'formula': return (key.slips ?? []).map(([src, say]) => [src.replace(/\*/g, '·').replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³'), say]);
    case 'set': return (key.slips ?? []).map(([v, say]) => [`$${v.map(span).join(' \\cup ') || '\\varnothing'}$`, say]);
    case 'choice': return (key.slips ?? []).flatMap((say, i): Array<[string, string]> => (say ? [[item.options![i], say]] : []));
    default: return [];
  }
}

/** One example of a question as a paper; `no` is the number it has on the page. */
export function reviewPaper(desk: Desk, id: string, n: number, no: number): ExamPaperMade | null {
  const e = desk.questions.get(id), seed = e?.seeds[n - 1];
  return e && seed ? oneQuestion(desk.subjectId, exampleOf(e, seed), seed, no) : null;
}
/** The same with its answers. */
export function reviewExample(desk: Desk, id: string, n: number, no: number): ReviewExample | null {
  const p = reviewPaper(desk, id, n, no);
  if (!p) return null;
  const question = p.view.questions[0];
  const programs = question.items.flatMap((i) => { const key = i.task && glossaKey(i.task.id); return key ? [[i.id, key] as const] : []; });
  const mistakes = question.items.flatMap((i) => { const all = mistakesOf(i, p.keys[i.id].key); return all.length ? [[i.id, all] as const] : []; });
  return { n, question, answers: markPaper(p, {}).marks, ...(mistakes.length ? { mistakes: Object.fromEntries(mistakes) } : {}), ...(programs.length ? { programs: Object.fromEntries(programs) } : {}) };
}

export function reviewSection(desk: Desk, ref: string): { statements: ReviewStatement[]; questions: ReviewQuestion[] } | null {
  const ids = desk.sections.find((s) => s.ref === ref)?.ids;
  if (!ids) return null;
  const statements = ids.flatMap((id) => { const s = desk.statements.get(id); return s ? [{ id, text: s.text, right: s.right, why: s.why }] : []; });
  const questions = ids.filter((id) => desk.questions.has(id)).map((id, i) => ({ id, examples: desk.questions.get(id)!.seeds.length, example: reviewExample(desk, id, 1, i + 1)! }));
  return { statements, questions };
}

export const deskHas = (desk: Desk, id: string): boolean => desk.statements.has(id) || desk.questions.has(id);
export const deskSize = (desk: Desk): number => desk.statements.size + desk.questions.size;
/** The section of a question, and its first words, kept with a remark: the question may be gone when it is read. */
export function aboutOf(desk: Desk, id: string, n: number): { ref: string; about: string } | null {
  const s = desk.statements.get(id);
  if (s) return { ref: s.ref, about: `${s.text} (${s.right ? 'Σωστό' : 'Λάθος'})`.slice(0, 600) };
  const e = desk.questions.get(id);
  const x = e && (reviewExample(desk, id, n, 1) ?? reviewExample(desk, id, 1, 1));
  return x ? { ref: e!.ref, about: [x.question.stem, ...x.question.items.map((i) => i.ask)].filter(Boolean).join(' · ').slice(0, 600) } : null;
}
