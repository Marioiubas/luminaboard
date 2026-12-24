/** The coverage table, worked out from the questions themselves and the decision: nothing in it is written by hand. */
import { subjectById } from '../../shared/books';
import { SYLLABUS, decisionOf, type SyllabusEntry, type SyllabusPart } from '../../shared/curriculum/index';
import { TEACHER_CHECKS, type Coverage, type CoveragePart, type CoverageRow, type CoverageSubject } from '../../shared/exam/coverage';
import { isWithin, placeLine, placeWithin } from '../../shared/exam/places';
import { labsForChapter } from '../../shared/lab/catalog';
import { Rand } from './kit';
import { EXAM_BANKS, examParts, examSections, exercisesOf, makePaper } from './paper';

/**
 * Modern Greek has no chapters: what the decision asks a student to do, in its own words. The lines that
 * have questions are those of `shared/exam/places.ts`; the test looks for each one in the decision.
 */
export const LANGUAGE_LINES: Array<[heading: string, lines: string[]]> = [
  ['Νεοελληνική Γλώσσα', [
    'να κατανοούν τη γλωσσική μορφή των κειμένων',
    'τη σχέση που έχει η γλώσσα και η οργάνωση του κειμένου',
    'να ερμηνεύουν και να προσεγγίζουν κριτικά',
    'να συγκρίνουν κείμενα ως προς τις δύο προηγούμενες διαστάσεις',
    'τον μετασχηματισμό των γλωσσικών και νοηματικών δομών (σημασιών) των κειμένων',
    'τη συνοπτική παρουσίαση του περιεχομένου',
    'τη διατύπωση και έκφραση δικών τους απόψεων',
  ]],
  ['Λογοτεχνία', ['με ένα ερμηνευτικό σχόλιο']],
];

const row = (line: string): CoverageRow => ({ line, questions: 0, byHand: 0, refs: [] });
/** A chapter named without its sections is one line. Units of one heading are told apart by their chapter. */
const linesOf = (p: SyllabusPart, among: SyllabusPart[]): string[] =>
  p.lines.length ? p.lines : [among.filter((x) => x.heading === p.heading).length > 1 && p.chapter ? p.chapter : p.heading];

/** Questions a person marks, per section. A question belongs to every section it is filed under. */
function byHand(subjectId: string): Map<string, number> {
  const bank = EXAM_BANKS[subjectId], out = new Map<string, number>();
  if (!bank) return out;
  const r = new Rand(1);
  const add = (refs: string[], make: (r: Rand) => { items: Array<{ key: { k: string } }> }, n = 1) => {
    if (make(r).items.every((m) => m.key.k === 'written')) for (const ref of refs) out.set(ref, (out.get(ref) ?? 0) + n);
  };
  bank.singles.forEach((s) => add([s.at], s.make));
  exercisesOf(bank).forEach((m) => add(m.at, m.make, m.count));
  return out;
}

function subjectOf(e: SyllabusEntry, id: string): CoverageSubject {
  const exam = decisionOf(e).exam;
  const subject = subjectById(id);
  const labs = (titles: Array<string | undefined>) => (subject ? labsForChapter(subject.grade, subject.area, titles).map((l) => l.id) : []);
  const parts: Array<CoveragePart & { from: SyllabusPart | null }> = exam === 'national' && !e.books.length
    ? LANGUAGE_LINES.map(([heading, lines]) => ({ heading, rows: lines.map(row), labs: [], from: null }))
    : e.books.flatMap((b) => b.parts.map((p) => ({ heading: p.heading, rows: linesOf(p, b.parts).map(row), labs: labs([p.chapter, p.heading, ...p.lines]), from: p })));
  const hand = byHand(id);
  const sections = examSections(id);
  // Lines of the same words in two chapters, each with its own questions.
  const apart = new Set<CoverageRow>();
  for (const s of sections) {
    const line = placeLine(id, s.ref), within = placeWithin(id, s.ref);
    // A question on the chapter as a whole goes to its line without a number, or to the first.
    const at = parts.filter((p) => !within || (p.from && isWithin(p.from, within))).flatMap((p) => p.rows).find((x) => x.line === line)
      ?? parts.filter((p) => p.heading === line).map((p) => p.rows.find((x) => !/^\d/.test(x.line)) ?? p.rows[0])[0];
    if (!at) throw new Error(`${id} ${s.ref} has no line in the decision`);
    if (within) apart.add(at);
    at.questions += s.questions;
    at.byHand += hand.get(s.ref) ?? 0;
    if (makePaper(id, 1, s.ref)) at.refs.push(s.ref);
  }
  const rows = parts.flatMap((p) => p.rows);
  // The decision names a few points of grammar twice: both lines have the same questions, counted once.
  const first = new Map<string, CoverageRow>();
  for (const x of rows) {
    if (apart.has(x)) continue;
    const same = first.get(x.line);
    if (same) Object.assign(x, same);
    else first.set(x.line, x);
  }
  const total = (f: (x: CoverageRow) => number) => [...first.values(), ...apart].reduce((a, x) => a + f(x), 0);
  return {
    id, name: e.name, exam, lines: rows.length, covered: rows.filter((x) => x.questions).length, questions: total((x) => x.questions), byHand: total((x) => x.byHand),
    papers: examParts(id), labs: new Set(parts.flatMap((p) => p.labs)).size,
    parts: parts.map(({ heading, rows: rs, labs: ls }) => ({ heading, rows: rs, labs: ls })), checks: TEACHER_CHECKS.filter((c) => c.subjectId === id),
  };
}

let made: Coverage | null = null;
export function coverage(): Coverage {
  if (made) return made;
  const examYear = Math.max(...SYLLABUS.decisions.filter((d) => d.exam === 'national').map((d) => d.examYear));
  const entries = SYLLABUS.entries.filter((e) => decisionOf(e).examYear === examYear);
  return (made = { examYear, subjects: entries.map((e) => subjectOf(e, e.subjects[0])).sort((a, b) => Number(a.exam === 'school') - Number(b.exam === 'school')) });
}
