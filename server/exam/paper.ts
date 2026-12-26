/** Puts a paper together from a subject, a number and what to cover; marks what was handed in. */
import { createHash } from 'node:crypto';
import { examFormOf, examPaperOf } from '../../shared/curriculum/index';
import { sameChem } from '../../shared/exam/chemWords';
import { formulaSlip, notation, numberSlip, numbersSlip, setSlip } from '../../shared/exam/slips';
import { readNumbers, sameFormula, sameNumber, sameSet, unitsAsked } from '../../shared/exam/answers';
import { hasWords, refuses, typedFormula, typedLatin, typedNumber, typedNumbers, typedSet } from '../../shared/exam/typed';
import { GREEK_A_ORDER, GREEK_B_ORDER, GREEK_ORDER, HISTORY_A_ORDER, HISTORY_B_ORDER, HISTORY_C_ORDER, HISTORY_ORDER, LANGUAGE_A_ORDER, LANGUAGE_B_ORDER, LANGUAGE_ORDER, LATIN_B_ORDER, LATIN_ORDER, examPlace, type ExamPlace } from '../../shared/exam/places';
import type { ExamAnswer, ExamAnswers, ExamPaperView, ExamQuestion, ExamResult, ItemMark } from '../../shared/exam/types';
import { judgeGlossa } from '../lab/glossaJudge';
import { BIOLOGY, BIOLOGY_EXERCISES, BIOLOGY_SINGLES, BIOLOGY_TF } from './biology';
import { CHEMISTRY, CHEMISTRY_BALANCE, CHEMISTRY_CHOICES, CHEMISTRY_EXERCISES, CHEMISTRY_REASONS, CHEMISTRY_TF, ch } from './chemistry';
import { sameGreek } from '../../shared/lang/greekAccent';
import { plainLatin } from '../../shared/lang/latin';
import { sameSentence, turnShare } from '../../shared/lang/latinTurns';
import { ECONOMICS_CHOICES, ECONOMICS_EXAM, ECONOMICS_TF, ESSAYS } from './economics';
import { GREEK, GREEK_EXERCISES, GREEK_SINGLES, GREEK_TF } from './greek';
import { HISTORY, HISTORY_EXERCISES, HISTORY_SINGLES, HISTORY_TF } from './history';
import { INFORMATICS, INFORMATICS_SINGLES, INFORMATICS_TF } from './informatics';
import type { Allowed } from './allowed';
import { named, sourced, Rand, truth, written, statementId, type Key, type Made, type MadeQuestion, type Maker, type Single, type Statement } from './kit';
import { LANGUAGE, LANGUAGE_SINGLES } from './language';
import { LATIN, LATIN_EXERCISES, LATIN_SINGLES, LATIN_STATEMENTS } from './latin';
import { MATHS, MATHS_TF, MATHS_THEORY } from './maths';
import { ALGEBRA_A, ALGEBRA_A_PROOFS, ALGEBRA_A_TF } from './school/algebraA';
import { ALGEBRA_B, ALGEBRA_B_PROOFS, ALGEBRA_B_TF } from './school/algebraB';
import { ORIENTATION_B, ORIENTATION_B_PROOFS, ORIENTATION_B_TF } from './school/orientationB';
import { STATISTICS_C, STATISTICS_C_TF, STATISTICS_C_THEORY } from './school/statisticsC';
import { GEOMETRY_A, GEOMETRY_A_TF, GEOMETRY_A_PROOFS } from './school/geometryA';
import { GEOMETRY_B, GEOMETRY_B_TF, GEOMETRY_B_PROOFS } from './school/geometryB';
import { HISTORY_A, HISTORY_A_EXERCISES, HISTORY_A_SINGLES, HISTORY_A_TF } from './school/historyA';
import { HISTORY_B, HISTORY_B_EXERCISES, HISTORY_B_SINGLES, HISTORY_B_TF } from './school/historyB';
import { GREEK_A, GREEK_A_EXERCISES, GREEK_A_SINGLES, GREEK_A_TF } from './school/greekA';
import { GREEK_B, GREEK_B_EXERCISES, GREEK_B_SINGLES, GREEK_B_TF } from './school/greekB';
import { LANGUAGE_A } from './school/languageA';
import { LANGUAGE_B } from './school/languageB';
import { LATIN_B, LATIN_B_EXERCISES, LATIN_B_SINGLES, LATIN_B_TF } from './school/latinB';
import { HISTORY_C, HISTORY_C_EXERCISES, HISTORY_C_SINGLES, HISTORY_C_TF } from './school/historyC';
import { PHYSICS_A, PHYSICS_A_SINGLES, PHYSICS_A_TF } from './school/physicsA';
import { BIOLOGY_B, BIOLOGY_B_EXERCISES, BIOLOGY_B_SINGLES, BIOLOGY_B_TF } from './school/biologyB';
import { CHEMISTRY_A, CHEMISTRY_A_SINGLES, CHEMISTRY_A_TF } from './school/chemistryA';
import { PHYSICS_B, PHYSICS_B_SINGLES, PHYSICS_B_TF } from './school/physicsB';
import { PHYSICS, PHYSICS_CHOICES, PHYSICS_REASONS, PHYSICS_TF } from './physics';

/** Α–Δ in the national exams, 1–4 in the exams inside the school. */
type Part = 'Α' | 'Β' | 'Γ' | 'Δ' | '1' | '2' | '3' | '4';
interface Bank { /** Without a part there is no whole paper. */ parts: Partial<Record<Part, Maker[]>>; statements: Statement[]; singles: Single[]; /** For practice, when they are not the makers of the parts after the first. */ exercises?: Maker[] }

const LATER: Part[] = ['Β', 'Γ', 'Δ', '2', '3', '4'];
const maths: Bank = { parts: MATHS, statements: MATHS_TF, singles: MATHS_THEORY.map((m) => ({ id: m.from![0], at: m.item.at as string, make: () => ({ items: [m] }) })) };
const physics: Bank = { parts: PHYSICS, statements: PHYSICS_TF, singles: [...PHYSICS_REASONS, ...PHYSICS_CHOICES.map((c) => ({ id: c.id, at: c.at, make: (r: Rand) => ({ items: [c.make(r)] }) }))] };
const economics: Bank = {
  parts: ECONOMICS_EXAM, statements: ECONOMICS_TF,
  singles: [...ECONOMICS_CHOICES.map((c) => ({ id: c.id, at: c.at, make: (r: Rand) => ({ items: [c.make(r)] }) })), ...ESSAYS.map((e) => ({ id: e.id, at: e.at, make: () => ({ items: [written({ ...e, marks: 25 })] }) }))],
};
const informatics: Bank = { parts: INFORMATICS, statements: INFORMATICS_TF, singles: INFORMATICS_SINGLES };
const chemistry: Bank = { parts: CHEMISTRY, statements: CHEMISTRY_TF, exercises: CHEMISTRY_EXERCISES, singles: [...CHEMISTRY_REASONS, ...CHEMISTRY_BALANCE, ...CHEMISTRY_CHOICES.map((c) => ({ id: c.id, at: c.at, make: (r: Rand) => ({ items: [c.make(r)] }) }))] };
const biology: Bank = { parts: BIOLOGY, statements: BIOLOGY_TF, exercises: BIOLOGY_EXERCISES, singles: BIOLOGY_SINGLES };
const latin: Bank = { parts: LATIN, statements: LATIN_STATEMENTS, exercises: LATIN_EXERCISES, singles: LATIN_SINGLES };
const greek: Bank = { parts: GREEK, statements: GREEK_TF, exercises: GREEK_EXERCISES, singles: GREEK_SINGLES };
const language: Bank = { parts: LANGUAGE, statements: [], exercises: [], singles: LANGUAGE_SINGLES };
const languageA: Bank = { ...LANGUAGE_A, statements: [], exercises: [] };
const languageB: Bank = { ...LANGUAGE_B, statements: [], exercises: [] };
const history: Bank = { parts: HISTORY, statements: HISTORY_TF, exercises: HISTORY_EXERCISES, singles: HISTORY_SINGLES };
const ALL: Record<string, Bank> = { 'C-2355': maths, 'C-2356': maths, 'C-2358': physics, 'C-2357': physics, 'C-2086': economics, 'C-2079': informatics, 'C-2360': chemistry, 'C-2359': chemistry, 'C-2064': biology, 'C-2073': latin, 'C-2062': greek, 'C-2074': language, 'C-2069': history,
  'A-2027': { parts: ALGEBRA_A, statements: ALGEBRA_A_TF, singles: ALGEBRA_A_PROOFS }, 'B-2049': { parts: ALGEBRA_B, statements: ALGEBRA_B_TF, singles: ALGEBRA_B_PROOFS },
  'B-2052': { parts: ORIENTATION_B, statements: ORIENTATION_B_TF, singles: ORIENTATION_B_PROOFS },
  'C-5308': { parts: STATISTICS_C, statements: STATISTICS_C_TF, singles: STATISTICS_C_THEORY },
  'A-2028': { parts: GEOMETRY_A, statements: GEOMETRY_A_TF, singles: GEOMETRY_A_PROOFS },
  'B-2050': { parts: GEOMETRY_B, statements: GEOMETRY_B_TF, singles: GEOMETRY_B_PROOFS },
  'A-2032': { parts: PHYSICS_A, statements: PHYSICS_A_TF, singles: PHYSICS_A_SINGLES, exercises: [...PHYSICS_A[3], ...PHYSICS_A[4]] },
  'B-2056': { parts: PHYSICS_B, statements: PHYSICS_B_TF, singles: PHYSICS_B_SINGLES, exercises: [...PHYSICS_B[3], ...PHYSICS_B[4]] },
  'A-2033': { parts: CHEMISTRY_A, statements: CHEMISTRY_A_TF, singles: CHEMISTRY_A_SINGLES, exercises: [...CHEMISTRY_A[3], ...CHEMISTRY_A[4]] },
  'B-2040': { parts: BIOLOGY_B, statements: BIOLOGY_B_TF, singles: BIOLOGY_B_SINGLES, exercises: BIOLOGY_B_EXERCISES },
  'A-2024': { parts: HISTORY_A, statements: HISTORY_A_TF, singles: HISTORY_A_SINGLES, exercises: HISTORY_A_EXERCISES },
  'B-2044': { parts: HISTORY_B, statements: HISTORY_B_TF, singles: HISTORY_B_SINGLES, exercises: HISTORY_B_EXERCISES },
  'C-2068': { parts: HISTORY_C, statements: HISTORY_C_TF, singles: HISTORY_C_SINGLES, exercises: HISTORY_C_EXERCISES },
  'B-5302': { parts: LATIN_B, statements: LATIN_B_TF, singles: LATIN_B_SINGLES, exercises: LATIN_B_EXERCISES },
  'A-2019': { parts: GREEK_A, statements: GREEK_A_TF, singles: GREEK_A_SINGLES, exercises: GREEK_A_EXERCISES },
  'B-2039': { parts: GREEK_B, statements: GREEK_B_TF, singles: GREEK_B_SINGLES, exercises: GREEK_B_EXERCISES },
  'A-2029': languageA, 'B-2053': languageB };
/** What has no finer source says at least which single or maker it is from. One object stays one object: a maker may be in two lists, a bank in two subjects. */
const once = <A extends object>(of: (a: A) => A) => { const seen = new Map<A, A>(); return (a: A): A => seen.get(a) ?? (seen.set(a, of(a)), seen.get(a)!); };
const knownMaker = once((m: Maker): Maker => ({ ...m, make: (r) => sourced(m.id, m.make(r)) }));
const withSources = once((b: Bank): Bank => ({
  parts: Object.fromEntries(Object.entries(b.parts).map(([p, all]) => [p, all.map(knownMaker)])), statements: b.statements,
  singles: named(b.singles), ...(b.exercises ? { exercises: b.exercises.map(knownMaker) } : {}),
}));
const BANKS: Record<string, Bank> = Object.fromEntries(Object.entries(ALL).map(([id, b]) => [id, withSources(b)]));
export const EXAM_BANKS = BANKS;

const WORDS_ONLY = ['C-2073', 'C-2062', 'C-2069', 'A-2024', 'B-2044', 'C-2068', 'B-5302', 'A-2019', 'B-2039'];

/** A paper with its answers. Stays on the server. */
export interface ExamPaperMade { view: ExamPaperView; keys: Record<string, { key: Key; answer: string; how?: string }> }

const refsOf = (q: MadeQuestion) => q.items.flatMap((m) => m.item.at);

/** Exercises that stand alone. The others only put together questions practice has anyway. */
export const inPractice = (m: Maker): boolean => !/^(?:physics|economics)-B$/.test(m.id) && !m.id.startsWith('informatics');
export const exercisesOf = (bank: Bank): Maker[] => bank.exercises ?? LATER.flatMap((p) => bank.parts[p] ?? []);
/** The parts of the official paper we can make. */
export const examParts = (subjectId: string): string[] => (examPaperOf(subjectId)?.parts ?? []).map((p) => p.id).filter((p) => BANKS[subjectId]?.parts[p as Part]);

/** The sections there are questions for, in the order of the decision; one it does not name is left out. */
export function examSections(subjectId: string): Array<ExamPlace & { questions: number }> {
  const bank = BANKS[subjectId];
  if (!bank) return [];
  const count = new Map<string, number>();
  const add = (ref: string, n = 1) => count.set(ref, (count.get(ref) ?? 0) + n);
  bank.statements.forEach((s) => add(s.at));
  bank.singles.forEach((s) => add(s.at));
  exercisesOf(bank).forEach((m) => m.at.forEach((ref) => add(ref, m.count)));
  // Places with names keep the order they have in the decision; numbered ones sort by number. The two years of Latin share the introduction.
  const known = (o: string[]) => [...count.keys()].filter((ref) => o.includes(ref)).length;
  const order = [LANGUAGE_ORDER, LANGUAGE_A_ORDER, LANGUAGE_B_ORDER, GREEK_ORDER, GREEK_A_ORDER, GREEK_B_ORDER, LATIN_ORDER, LATIN_B_ORDER, HISTORY_ORDER, HISTORY_A_ORDER, HISTORY_B_ORDER, HISTORY_C_ORDER].sort((a, b) => known(b) - known(a)).find((o) => known(o));
  const natural = (a: string, b: string) => (order?.includes(a) && order.includes(b) ? order.indexOf(a) - order.indexOf(b) : a.localeCompare(b, 'en', { numeric: true }));
  return [...count].flatMap(([ref, questions]) => { const at = examPlace(subjectId, ref); return at ? [{ ...at, questions }] : []; }).sort((a, b) => natural(a.ref, b.ref));
}

const marksOf = (q: MadeQuestion) => q.items.reduce((s, m) => s + m.item.marks, 0);

/** Makes a question of which every part is examined; tries again with other choices when one is not. */
function makeOpen(r: Rand, subjectId: string, all: Array<{ make: (r: Rand) => MadeQuestion }>, allowed?: Allowed | null): MadeQuestion | null {
  const from = allowed ? all.filter((m) => allowed.maker(m.make)) : all;
  for (let i = 0; i < 60 && from.length; i++) {
    const { make } = r.pick(from), q = make(r);
    if (refsOf(q).every((ref) => examPlace(subjectId, ref)) && (!allowed || allowed.question(make, q))) return q;
  }
  return null;
}

function practice(r: Rand, subjectId: string, bank: Bank, ref: string, allowed?: Allowed | null): MadeQuestion[] {
  if (!examPlace(subjectId, ref)) return [];
  const out: MadeQuestion[] = [];
  const statements = bank.statements.filter((s) => s.at === ref && (!allowed || allowed.statement(s)));
  if (statements.length) out.push({ items: [truth(r, statements, Math.min(5, statements.length) * 2, Math.min(5, statements.length))] });
  // Chosen among those that may be given, so that one held back leaves its place to another.
  const take = (from: Single[], n: number) => r.mix(allowed ? from.filter((s) => allowed.maker(s.make)) : from).slice(0, n).forEach((s) => { const q = makeOpen(r, subjectId, [s], allowed); if (q) out.push(q); });
  take(bank.singles.filter((s) => s.at === ref), 2);
  const makers = exercisesOf(bank).filter((m) => m.at.includes(ref) && inPractice(m));
  take(makers.map((m) => ({ id: m.id, at: ref, make: m.make })), 2);
  return out;
}

export const isScope = (subjectId: string, scope: string): boolean => (scope === 'full' ? examParts(subjectId).length === (examPaperOf(subjectId)?.parts.length ?? 0) : examParts(subjectId).includes(scope)) || examSections(subjectId).some((s) => s.ref === scope);

/** Null when we have no questions for it, or none that may be given. */
export function makePaper(subjectId: string, seed: number, scope = 'full', allowed?: Allowed | null): ExamPaperMade | null {
  const bank = BANKS[subjectId];
  const form = examPaperOf(subjectId);
  if (!bank || !form || !Number.isInteger(seed) || seed < 1 || seed > 999_999) return null;
  const made: Array<{ id: string; q: MadeQuestion }> = [];
  if (scope === 'full' || form.parts.some((p) => p.id === scope)) {
    for (const [i, { id: p }] of form.parts.entries()) {
      if (scope !== 'full' && scope !== p) continue;
      // Each part has its own numbers, so Θέμα Γ of paper 12 is the same alone and in the whole paper.
      const r = new Rand(seed * 8 + i);
      r.paper = seed;
      const q = makeOpen(r, subjectId, bank.parts[p as Part] ?? [], allowed);
      if (!q) return null;
      made.push({ id: p, q });
    }
  } else {
    practice(new Rand(seed * 8 + 5), subjectId, bank, scope, allowed).forEach((q, i) => made.push({ id: String(i + 1), q }));
  }
  return assemble(subjectId, form.name, seed, scope, made);
}

/** One question as a paper of its own, for a teacher who reads our questions. */
export const oneQuestion = (subjectId: string, q: MadeQuestion, seed: number, no: number): ExamPaperMade | null => assemble(subjectId, '', seed, 'review', [{ id: String(no), q }]);

function assemble(subjectId: string, subject: string, seed: number, scope: string, made: Array<{ id: string; q: MadeQuestion }>): ExamPaperMade | null {
  if (!made.length) return null;

  const keys: ExamPaperMade['keys'] = {};
  const questions: ExamQuestion[] = made.map(({ id, q }) => {
    let k = 0;
    const items = q.items.map((m, i) => {
      if (!m.tied) k++;
      const half = m.tied ? 'β' : q.items[i + 1]?.tied ? 'α' : '';
      const own = `${id}${/\d/.test(id) ? (q.items.length > 1 ? `.${k}` : '') : k}${half}`;
      keys[own] = { key: m.key, answer: m.answer, ...(m.how ? { how: m.how } : {}) };
      // In these subjects what a person marks is words, so it can be typed too.
      return { id: own, ...m.item, ...(m.key.k === 'written' && !m.item.typed && WORDS_ONLY.includes(subjectId) ? { typed: {} } : {}) };
    });
    return { id, marks: marksOf(q), ...(q.stem ? { stem: q.stem } : {}), ...(q.code ? { code: q.code } : {}), ...(q.reading ? { reading: q.reading } : {}), ...(q.second ? { second: q.second } : {}), items };
  });
  const marks = questions.reduce((s, q) => s + q.marks, 0);
  const form = examFormOf(subjectId)!;
  const minutes = scope === 'full' ? form.minutes : Math.max(5, Math.round((marks * form.minutes) / 100));
  const rev = createHash('sha256').update(JSON.stringify(questions)).digest('hex').slice(0, 12);
  return { view: { subjectId, subject, year: form.examYear, seed, scope, minutes, marks, questions, rev }, keys };
}

/* ---------- Work for a group ---------- */

/** What the app marks by itself: the parts that wait for a person are taken out. */
function onlyMarked(q: MadeQuestion): MadeQuestion | null {
  let intro = '';
  const items = q.items.flatMap((m, i): Made[] => {
    if (m.key.k === 'written') { intro = m.item.intro ?? intro; return []; }
    const alone = m.tied && q.items[i - 1]?.key.k === 'written';
    const out: Made = { ...m, ...(alone ? { tied: false } : {}), item: { ...m.item, ...(intro && !m.item.intro ? { intro } : {}) } };
    intro = '';
    return [out];
  });
  return items.length ? { ...q, items } : null;
}

/** Marks that keep a group busy for a while. */
const ENOUGH = 8;

/** Short work on one section, marked at once. Null when we have nothing for it that the app can mark. */
export function makeWork(subjectId: string, seed: number, ref: string, level: 'base' | 'middle' | 'hard', allowed?: Allowed | null): (ExamPaperMade & { section: string }) | null {
  const bank = Object.hasOwn(BANKS, subjectId) ? BANKS[subjectId] : undefined;
  const form = examPaperOf(subjectId), place = examPlace(subjectId, ref);
  if (!bank || !form || !place || !Number.isInteger(seed) || seed < 1 || seed > 999_999) return null;
  const r = new Rand(seed * 8 + 6);
  const make = (from: Single[], n: number): MadeQuestion[] => r.mix(from).flatMap((s) => { const q = makeOpen(r, subjectId, [s], allowed); const left = q && onlyMarked(q); return left ? [left] : []; }).slice(0, n);
  const from = (ref: string): MadeQuestion[] => {
    const statements = bank.statements.filter((s) => s.at === ref && (!allowed || allowed.statement(s)));
    const ideas = (n: number): MadeQuestion[] => (statements.length ? [{ items: [truth(r, statements, Math.min(n, statements.length) * 2, Math.min(n, statements.length))] }] : []);
    const singles = bank.singles.filter((s) => s.at === ref);
    const exercises = exercisesOf(bank).filter((m) => m.at.includes(ref) && inPractice(m)).map((m) => ({ id: m.id, at: ref, make: m.make }));
    const want = level === 'base' ? [...ideas(5), ...make(singles, 2)] : level === 'middle' ? [...ideas(3), ...make(singles, 1), ...make(exercises, 1)] : make(exercises, 2);
    // A section may lack one kind: then what there is.
    return want.length ? want : [...ideas(5), ...make(singles, 3), ...make(exercises, 1)].slice(0, 3);
  };
  // A small section is not enough work for a group: its neighbours in the chapter fill it up.
  const made = from(ref);
  // Only questions a person marks: its neighbours are then not the work that was asked for.
  if (!made.length) return null;
  const all = examSections(subjectId), here = all.findIndex((s) => s.ref === ref);
  const near = all.map((s, i) => ({ s, far: Math.abs(i - here) })).filter((x) => x.far && x.s.bookId === place.bookId && x.s.chapterTitle === place.chapterTitle).sort((a, b) => a.far - b.far);
  for (const { s } of near) if (made.reduce((t, q) => t + marksOf(q), 0) < ENOUGH) made.push(...from(s.ref).slice(0, 1));
  const paper = assemble(subjectId, form.name, seed, ref, made.map((q, i) => ({ id: String(i + 1), q })));
  return paper && { ...paper, section: place.title };
}

/* ---------- Before and after ---------- */

/** What one version should take: marks of work, so that it fits in a lesson, and answers, so that it says something. */
const PAIR = { section: { enough: 10, most: 16, answers: 5, statements: 4 }, chapter: { enough: 16, most: 20, answers: 7, statements: 4 } };
/** How many separate answers a question asks for. */
const answersIn = (q: MadeQuestion) => q.items.reduce((n, m) => n + (m.key.k === 'truth' || m.key.k === 'match' ? m.key.right.length : m.key.k === 'words' ? m.key.want.length : 1), 0);
/** What stays the same when only the numbers change; `words`: also what is asked. */
const shapeOf = (q: MadeQuestion, words: boolean) => JSON.stringify(q.items.map((m) => [m.item.kind, m.item.marks, m.key.k, [...(m.from ?? [])].sort(), words ? m.item.ask.replace(/[-−\d.,{}]+/g, '#') : '']));
/** What it asks, whatever the numbers. */
const asksOf = (q: MadeQuestion) => q.items.map((m) => `${q.stem ?? ''}|${m.item.ask}`.replace(/[-−\d.,{}]+/g, '#'));
const answersOf = (q: MadeQuestion) => JSON.stringify(q.items.map((m) => (m.key.k === 'choice' ? m.answer : m.key)));

/** The same statement in both: whoever remembers it has learned nothing. */
const repeats = (a: MadeQuestion, b: MadeQuestion): boolean => { const had = new Set(a.items.flatMap((m) => m.item.statements ?? [])); return b.items.some((m) => m.item.statements?.some((x) => had.has(x))); };

/** The first parts of a long exercise, up to the last on these sections. Null when most of it is on something else. */
function startOf(q: MadeQuestion, refs: string[], most: number): MadeQuestion | null {
  const on = (m: Made) => [m.item.at].flat().some((ref) => refs.includes(ref));
  let sum = 0, about = 0, end = 0, best = 0;
  for (const [i, m] of q.items.entries()) {
    sum += m.item.marks;
    if (sum > most) break;
    if (on(m)) { about += m.item.marks; end = i + 1; best = sum; }
  }
  return end && about * 2 >= best ? { ...q, items: q.items.slice(0, end) } : null;
}

/**
 * Two short tests on the same sections, as alike as we can make them: exercises come twice with other
 * numbers, statements and short questions are shared out. Half the class writes one first and half the
 * other, and they change over for the second time, so what is left of a difference between them cancels out.
 * Null when there is too little that the app can mark by itself.
 */
export function makePair(subjectId: string, seed: number, refs: string[], allowed?: Allowed | null): [ExamPaperMade, ExamPaperMade] | null {
  const bank = Object.hasOwn(BANKS, subjectId) ? BANKS[subjectId] : undefined, form = examPaperOf(subjectId);
  if (!bank || !form || !refs.length || !refs.every((ref) => examPlace(subjectId, ref)) || !Number.isInteger(seed) || seed < 1 || seed > 999_999) return null;
  const r = new Rand(seed * 8 + 4), want = refs.length > 1 ? PAIR.chapter : PAIR.section;
  const kinds = r.mix(refs).map((ref) => kindsOf(bank, ref, allowed));
  const both: Array<[MadeQuestion, MadeQuestion]> = [];
  const marks = () => both.reduce((n, [q]) => n + marksOf(q), 0);
  const answers = () => both.reduce((n, [q]) => n + answersIn(q), 0);
  // Shared out so that each has both right and wrong ones. Two that say nearly the same go one to each, never together.
  const dealt: [Statement[], Statement[]] = [[], []];
  for (const [all] of kinds) {
    const mixed = r.mix(all).filter((s, i, a) => a.findIndex((t) => t.text === s.text) === i);
    for (const s of [...mixed.filter((x) => x.right), ...mixed.filter((x) => !x.right)]) {
      const least = [0, 1].filter((v) => !dealt[v].some((t) => alike(s.text, t.text))).sort((a, b) => dealt[a].length - dealt[b].length)[0];
      if (least !== undefined) dealt[least].push(s);
    }
  }
  const some = Math.min(dealt[0].length, dealt[1].length);
  const judged = (n: number) => dealt.map((pool) => ({ items: [truth(r, pool, n * 2, n)] })) as [MadeQuestion, MadeQuestion];
  if (some >= 2) both.push(judged(Math.min(want.statements, some)));

  const fixed = new Map<string, MadeQuestion>();
  // The same thing asked twice in one test says no more about a student than once.
  const asked = new Set<string>();
  const full = () => marks() >= want.enough && answers() >= want.answers && both.length >= (refs.length > 1 ? 3 : 2);
  const twins = (all: Single[]) => {
    for (const s of all) {
      if (full()) return;
      const room = Math.max(8, want.most - marks());
      const made = () => { const q = makeOpen(r, subjectId, [s], allowed), left = q && onlyMarked(q); return left && startOf(left, refs, room); };
      const one = made();
      if (!one || asksOf(one).some((x) => asked.has(x))) continue;
      let two: MadeQuestion | null = null, near: MadeQuestion | null = null;
      for (let i = 0; i < 60 && !two; i++) {
        const q = made();
        if (!q || repeats(q, one) || answersOf(q) === answersOf(one) || shapeOf(q, false) !== shapeOf(one, false)) continue;
        if (shapeOf(q, true) === shapeOf(one, true)) two = q;
        else near ??= q;
      }
      two ??= near;
      if (two) { both.push([one, two]); for (const x of [...asksOf(one), ...asksOf(two)]) asked.add(x); }
      else fixed.set(s.id, one);
    }
  };
  // One from each section in turn, so that a chapter is not one section.
  const inTurn = (k: 1 | 2) => { const lists = kinds.map((x) => r.mix(x[k])); return Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (l[i] ? [l[i]] : []))).flat(); };
  twins(inTurn(2));
  twins(inTurn(1));
  // Questions without numbers: two of the same kind and marks, one in each.
  const kind = (q: MadeQuestion) => JSON.stringify(q.items.map((m) => [m.key.k, m.item.marks]));
  const rest = [...fixed.values()];
  while (rest.length > 1 && !(marks() >= want.enough && answers() >= want.answers)) {
    const a = rest.shift()!;
    const j = rest.findIndex((b) => kind(b) === kind(a) && answersOf(b) !== answersOf(a) && !repeats(a, b));
    if (j < 0) continue;
    const [b] = rest.splice(j, 1);
    both.push(r.int(0, 1) ? [a, b] : [b, a]);
  }
  // With little else to ask, more statements.
  if (some > want.statements && answers() < want.answers) both[0] = judged(Math.min(want.statements + 3, some));
  // A handful of sentences to judge and nothing else is mostly luck.
  if (answers() < (both.length > 1 ? PAIR.section.answers : want.statements + 3)) return null;
  const version = (v: 0 | 1) => assemble(subjectId, form.name, seed, refs.length > 1 ? 'chapter' : refs[0], both.map((q, i) => ({ id: String(i + 1), q: q[v] })));
  const one = version(0), two = version(1);
  if (!one || !two) return null;
  // To judge a sentence takes a minute, whatever its marks: at the pace of an exam it would count three.
  const pace = examFormOf(subjectId)!.minutes / 100, all = both.flatMap(([q]) => q.items), judge = all.filter((m) => m.key.k === 'truth');
  const minutes = Math.round(judge.reduce((n, m) => n + (m.item.statements?.length ?? 0), 0) + pace * all.filter((m) => m.key.k !== 'truth').reduce((n, m) => n + m.item.marks, 0));
  for (const p of [one, two]) p.view.minutes = Math.max(5, minutes);
  return [one, two];
}
/** The sections of a chapter there are questions for: by a section of it. */
export function chapterRefs(subjectId: string, ref: string): string[] {
  const place = examPlace(subjectId, ref);
  return place ? examSections(subjectId).filter((s) => s.bookId === place.bookId && s.chapterTitle === place.chapterTitle).map((s) => s.ref) : [];
}
const pairs = new Map<string, boolean>();
/** Whether there is enough here for a before and an after. */
export function hasPair(subjectId: string, refs: string[]): boolean {
  const k = `${subjectId}|${refs.join('|')}`;
  let has = pairs.get(k);
  if (has === undefined) pairs.set(k, (has = [1, 2, 3].some((seed) => makePair(subjectId, seed, refs))));
  return has;
}

/* ---------- One question at a time ---------- */

/** The kinds of questions a section has that the app can mark: ideas, short questions, exercises. */
const kindsOf = (bank: Bank, ref: string, allowed?: Allowed | null): [Statement[], Single[], Single[]] => [
  bank.statements.filter((s) => s.at === ref && (!allowed || allowed.statement(s))),
  bank.singles.filter((s) => s.at === ref),
  exercisesOf(bank).filter((m) => m.at.includes(ref) && inPractice(m)).map((m) => ({ id: m.id, at: ref, make: m.make })),
];

const wordsIn = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3));
/** Two statements that say nearly the same: side by side one gives the other away. */
export const alike = (a: string, b: string): boolean => { const x = wordsIn(a), y = wordsIn(b); return x.size > 0 && [...x].filter((w) => y.has(w)).length / Math.max(x.size, y.size) >= 0.7; };

/** One question on a section, marked at once. `seen`: ids of what was asked lately; it comes back only when there is nothing else. */
export function makeStep(subjectId: string, seed: number, ref: string, level: 0 | 1 | 2, seen: string[], allowed?: Allowed | null): (ExamPaperMade & { from: string[] }) | null {
  const bank = Object.hasOwn(BANKS, subjectId) ? BANKS[subjectId] : undefined, form = examPaperOf(subjectId);
  if (!bank || !form || !examPlace(subjectId, ref) || !Number.isInteger(seed) || seed < 1 || seed > 999_999) return null;
  const r = new Rand(seed * 8 + 7), [statements, singles, exercises] = kindsOf(bank, ref, allowed);
  const fresh = <T>(all: T[], id: (x: T) => string) => { const mixed = r.mix(all), old = (x: T) => seen.lastIndexOf(id(x)); return mixed.sort((a, b) => old(a) - old(b)); };
  const one = (all: Single[]) => (): { q: MadeQuestion; id?: string } | null => {
    for (const s of fresh(all, (x) => x.id)) { const q = makeOpen(r, subjectId, [s], allowed), left = q && onlyMarked(q); if (left) return { q: left, id: s.id }; }
    return null;
  };
  const ideas = (): { q: MadeQuestion; id?: string } | null => {
    if (!statements.length) return null;
    const n = Math.min(3, statements.length);
    const all = fresh(statements, statementId), apart = all.filter((s, i) => !all.slice(0, i).some((t) => alike(s.text, t.text)));
    // From the ones asked longest ago, with room for some right and some wrong.
    const pool = apart.length >= n ? apart : all;
    return { q: { items: [truth(r, pool.slice(0, Math.max(n, Math.ceil(pool.length / 2))), n * 2, n)] } };
  };
  const kinds = [ideas, one(singles), one(exercises)];
  for (const k of [[0, 1, 2], [1, 2, 0], [2, 1, 0]][level]) {
    const got = kinds[k]();
    const paper = got && assemble(subjectId, form.name, seed, ref, [{ id: '1', q: got.q }]);
    if (paper) return { ...paper, from: [...new Set([...(got.id ? [got.id] : []), ...got.q.items.flatMap((m) => m.from ?? [])])] };
  }
  return null;
}
const steps = new Map<string, boolean>();
/** Whether there is anything here the app can mark by itself. */
export function hasSteps(subjectId: string, ref: string): boolean {
  const k = `${subjectId}|${ref}`;
  let has = steps.get(k);
  if (has === undefined) steps.set(k, (has = Boolean(BANKS[subjectId]?.statements.some((s) => s.at === ref)) || Boolean(makeStep(subjectId, 1, ref, 1, []))));
  return has;
}

/* ---------- Marking ---------- */

const LETTERS = 'αβγδεζηθικλμ';
const share = (max: number, right: number, of: number) => Math.round(((max * right) / of) * 100) / 100;
const textOf = (a: ExamAnswer | undefined) => (typeof a === 'string' ? a.trim().slice(0, 6000) : typeof a === 'number' ? String(a) : '');
const listOf = (a: ExamAnswer | undefined, n: number) => Array.from({ length: n }, (_, i) => (Array.isArray(a) && Number.isInteger(a[i]) ? (a[i] as number) : null));

/** Each accepted form once: «hostium victorum» and «victorum hostium» are the same answer. */
const shownForms = (want: string[]): string => { const seen = new Set<string>(); return want.filter((w) => { const k = w.split(' ').sort().join(' '); return !seen.has(k) && seen.add(k); }).join(' ή '); };
const shownChem = (want: string[]): string => want.map((w) => (/^[A-Z(]/.test(w) ? ch(w) : w)).join(' ή ');

function markOne(max: number, made: ExamPaperMade['keys'][string], item: ExamQuestion['items'][number] & { stem?: string }, said: ExamAnswer | undefined, seed: number): ItemMark {
  const { key } = made;
  const base = { id: item.id, max, answer: made.answer, ...(made.how ? { how: made.how } : {}) };
  const whole = (ok: boolean | null): ItemMark => (ok === null ? { ...base, got: 0, state: 'hand', note: 'unread' } : { ...base, got: ok ? max : 0, state: ok ? 'right' : 'wrong' });
  /** With what probably went wrong, or how a right answer is written at school. */
  const told = (m: ItemMark, slip: () => string | null, tip?: () => string | null): ItemMark => {
    const slipped = m.state === 'wrong' || m.state === 'part' ? slip() : null;
    const better = m.state === 'right' ? tip?.() : null;
    return { ...m, ...(slipped ? { slip: slipped } : {}), ...(better ? { tip: better } : {}) };
  };
  const lines = (got: Array<number | null>, want: number[]): ItemMark => {
    const right = want.map((w, i) => got[i] === w);
    const n = right.filter(Boolean).length;
    return { ...base, got: share(max, n, want.length), state: got.every((g) => g === null) ? 'blank' : n === want.length ? 'right' : n ? 'part' : 'wrong', lines: right };
  };
  const text = textOf(said);
  switch (key.k) {
    case 'choice': {
      const i = typeof said === 'number' ? said : null;
      return i === null ? { ...base, got: 0, state: 'blank', answer: `${LETTERS[key.right]}. ${made.answer}` } : { ...told(whole(i === key.right), () => key.slips?.[i] || null), answer: `${LETTERS[key.right]}. ${made.answer}` };
    }
    case 'truth': return { ...lines(listOf(said, key.right.length), key.right.map(Number)), answer: key.right.map((x, i) => `${LETTERS[i]}. ${x ? 'Σωστό' : 'Λάθος'}`).join(' · '), why: key.why };
    case 'match': return { ...lines(listOf(said, key.right.length), key.right), answer: key.right.map((x, i) => `${i + 1} – ${LETTERS[x]}`).join(' · ') };
    case 'written': return { ...base, got: 0, state: 'hand', criteria: key.criteria };
  }
  if (!text) return { ...base, got: 0, state: 'blank', ...(key.k === 'words' && key.from === undefined ? { lines: key.want.map(() => false), why: key.want.map(key.chem ? shownChem : shownForms) } : {}) };
  switch (key.k) {
    case 'number': {
      const units = unitsAsked(item), euler = text.replace(/(\d)\s*e\s*(?=[-+−–]\s*\d)/g, '$1·e ');
      let typed = typedNumber(text, item);
      // «-14e+13» is a power of ten to a calculator, and -14·e + 13 in an integral: right when either is the answer.
      if (euler !== text) { const t = typedNumber(euler, item); if (!t.scale && !t.odd && sameNumber(t.text, key.v, key.tol, units, key.slips?.map(([v]) => v))) typed = t; }
      const by = typed.scale ?? 1;
      // In another unit the wanted value is measured with that unit too.
      const at = by === 1 ? key : { ...key, v: key.v * by, slips: key.slips?.map(([v, why]) => [v * by, why] as [number, string]) };
      const ok = sameNumber(typed.text, at.v, at.tol, units, at.slips?.map(([v]) => v));
      // The right number with a unit that measures something else: a person decides.
      return told(whole(typed.odd && ok ? null : ok), () => numberSlip(typed.text, at, by === 1 ? item.unit : undefined, units), () => notation('number', typed.text, units));
    }
    case 'formula': {
      let read = text, f = sameFormula(text, key.src);
      if (!f.same) for (const t of typedFormula(text, key.src, item.label)) {
        const g = sameFormula(t.text, key.src);
        if (g.same) { read = t.text; f = t.loose ? { same: null } : g; break; }
        if (f.same === null && g.same === false && !t.loose) { read = t.text; f = g; }
      }
      if (refuses(text) || (f.same === false && hasWords(read))) f = { same: null };
      return { ...told(whole(f.same), () => formulaSlip(read, key)), ...(f.sampled ? { note: 'sampled' as const } : {}) };
    }
    case 'set': {
      const typed = typedSet(text, item), ok = sameSet(typed.text, key.v, key.loose);
      // «από 1 έως 5» does not say whether the ends belong.
      return told(whole(typed.about && ok === false && sameSet(typed.text, key.v, true) ? null : ok), () => setSlip(typed.text, key), () => notation('set', typed.text));
    }
    case 'numbers': {
      const got = readNumbers(typedNumbers(text, item, key.v.length), unitsAsked(item));
      if (!got) return whole(null);
      if (got.length === key.v.length && got.every((g, i) => g === key.v[i])) return whole(true);
      // Marks up to the first slip, as in a table of values.
      const slip = got.findIndex((g, i) => g !== key.v[i]);
      const n = slip < 0 ? Math.min(got.length, key.v.length) : slip;
      const part = Math.min(max - 1, Math.floor((max * n) / key.v.length));
      return told({ ...base, got: part, state: part ? 'part' : 'wrong' }, () => numbersSlip(got, key.v));
    }
    case 'words': {
      const got = (said as string).split('\n');
      if (key.from !== undefined) {
        const share1 = sameSentence(text, key.want[0]) ? 1 : Math.max(...key.want[0].map((w) => turnShare(text, w, key.from!)));
        const n = share(max, share1, 1);
        return { ...base, got: n, state: share1 === 1 ? 'right' : n ? 'part' : 'wrong' };
      }
      if (key.greek) {
        const marks = key.want.map((w, i) => sameGreek(got[i] ?? '', w));
        const right = marks.map((x) => x === 'right'), accents = marks.map((x) => x === 'letters');
        const n = marks.reduce<number>((s, x) => s + (x === 'right' ? 1 : x === 'letters' ? 0.5 : 0), 0);
        return { ...base, got: share(max, n, right.length), state: n === right.length ? 'right' : n ? 'part' : 'wrong', lines: right, ...(accents.some(Boolean) ? { accents } : {}), why: key.want.map(shownForms) };
      }
      const right = key.want.map((w, i) => (key.chem ? sameChem(got[i] ?? '', w) : w.some((x) => plainLatin(x) === plainLatin(typedLatin(got[i] ?? '')))));
      const n = right.filter(Boolean).length;
      return { ...base, got: share(max, n, right.length), state: n === right.length ? 'right' : n ? 'part' : 'wrong', lines: right, why: key.want.map(key.chem ? shownChem : shownForms) };
    }
    case 'code': {
      if (text === item.task!.starter.trim()) return { ...base, got: 0, state: 'blank' };
      const m = judgeGlossa(item.task!.id, text, seed);
      if (!m) return whole(null);
      if (m.ok) return { ...whole(true), note: 'tests', tests: [m.passed, m.total] };
      if (m.problem?.kind === 'syntax') return { ...base, got: 0, state: 'wrong', note: 'syntax', tests: [0, m.total] };
      // A program that gets a few cases right by luck is not half a program.
      if (m.passed * 2 < m.total) return { ...base, got: 0, state: 'wrong', note: 'tests', tests: [m.passed, m.total] };
      // Right results in a way the question rules out are worth half.
      const used = m.problem?.kind === 'must' || m.problem?.kind === 'mustNot';
      const got = Math.floor((max * m.passed) / m.total / (used ? 2 : 1));
      return { ...base, got, state: got ? 'part' : 'wrong', note: 'tests', tests: [m.passed, m.total] };
    }
  }
}

export function markPaper(paper: ExamPaperMade, answers: ExamAnswers): ExamResult {
  const marks = paper.view.questions.flatMap((q) => q.items.map((item) => markOne(item.marks, paper.keys[item.id], q.stem ? { ...item, stem: q.stem } : item, Object.hasOwn(answers, item.id) ? answers[item.id] : undefined, paper.view.seed)));
  const hand = marks.filter((m) => m.state === 'hand').reduce((s, m) => s + m.max, 0);
  return { marks, got: Math.round(marks.reduce((s, m) => s + m.got, 0) * 100) / 100, max: paper.view.marks, hand };
}
