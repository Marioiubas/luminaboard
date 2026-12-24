import assert from 'node:assert/strict';
import test from 'node:test';
import catalogue from '../shared/books/lykeio.json';
import { NATIONAL_EXAMS, SCHOOL_EXAMS, SYLLABUS, decisionOf, examFormOf, examPaperOf, nationalMark, syllabusAt } from '../shared/curriculum';
import { examInstruction, syllabusLookup } from '../server/ai/lessonPrompt';

const books = (catalogue as any).books as Record<string, { chapters: Array<[string, unknown, Array<[string]>?]> }>;
const subjects = (catalogue as any).subjects as Array<{ id: string; books: string[] }>;
const chapterOf = (book: string, start: RegExp) => books[book].chapters.find((c) => start.test(c[0]))!;
const at = (subjectId: string, bookId: string, chapter?: RegExp, section?: RegExp) => {
  const c = chapter && chapterOf(bookId, chapter);
  const s = section && c?.[2]?.find((x) => section.test(x[0]));
  assert.ok(!chapter || c, `${bookId} ${chapter}`);
  assert.ok(!section || s, `${bookId} ${section}`);
  return syllabusAt({ subjectId, bookId, chapter: c?.[0], section: s?.[0] } as any)[0];
};

test('every subject, chapter and section of the syllabus is one of the catalogue', () => {
  let lines = 0;
  for (const e of SYLLABUS.entries) {
    assert.ok(SYLLABUS.decisions.some((d) => d.id === e.decision));
    assert.ok(e.subjects.length, e.name);
    for (const s of e.subjects) assert.ok(subjects.some((x) => x.id === s), s);
    for (const b of e.books) {
      for (const p of b.parts) {
        assert.ok(p.heading, `${e.name} ${b.id}`);
        assert.ok(p.whole || p.lines.length, `${e.name}: ${p.heading} says nothing`);
        lines += p.lines.length;
        if (!p.chapter) continue;
        const c = books[b.id]?.chapters.find((x) => x[0] === p.chapter);
        assert.ok(c, `${b.id}: ${p.chapter}`);
        for (const [s, i] of p.sections ?? []) {
          assert.ok(s === '' || c[2]?.some((x) => x[0] === s), `${b.id}: ${p.chapter}: ${s}`);
          assert.ok(p.lines[i], `${b.id}: ${p.chapter}: line ${i}`);
        }
      }
    }
  }
  assert.ok(lines > 350);
  for (const d of SYLLABUS.decisions) assert.ok(/^https:\/\/diavgeia\.gov\.gr\//.test(d.url) && /ΦΕΚ/.test(d.ref) && d.examYear === 2027);
});

test('the four subjects of each field are all covered for the national exams', () => {
  const national = SYLLABUS.entries.filter((e) => e.decision === 'national-2027').flatMap((e) => e.subjects);
  for (const s of ['C-2074', 'C-2062', 'C-2073', 'C-2069', 'C-2358', 'C-2360', 'C-2355', 'C-2356', 'C-2064', 'C-2086', 'C-2079']) assert.ok(national.includes(s), s);
});

test('physics: in, in part and out, as the decision has them', () => {
  assert.equal(at('C-2358', '2408', /^5 ΚΡΟΥΣΕΙΣ/, /^5-2/).standing, 'in');
  const spin = at('C-2358', '2408', /^4 ΜΗΧΑΝΙΚΗ/, /^4-7/);
  assert.equal(spin.standing, 'part');
  assert.match(spin.lines[0], /εκτός από την παράγραφο 4\.7 Β/);
  assert.equal(at('C-2358', '2408', /^4 ΜΗΧΑΝΙΚΗ/, /^4-10/).standing, 'out', '4-1 must not stand for 4-10');
  assert.equal(at('C-2358', '2408', /^5 ΚΡΟΥΣΕΙΣ/, /^5-9/).standing, 'out', 'Doppler');
  assert.equal(at('C-2358', '2408', /^3 ΡΕΥΣΤΑ/).standing, 'out');
  assert.equal(at('C-2358', '2408', /^4 ΜΗΧΑΝΙΚΗ/, /^ΔΡΑΣΤΗΡΙΟΤΗΤΕΣ/).standing, 'out');
  assert.notEqual(at('C-2358', '2408', /^4 ΜΗΧΑΝΙΚΗ/, /^ΣΥΝΟΨΗ/).standing, 'out', 'a summary is not a section of its own');
  assert.equal(at('C-2358', '2405').standing, 'unknown', 'the solutions are not named: that is not a no');
});

test('maths: analysis is in, algebra is not, though both have a chapter 1', () => {
  assert.equal(at('C-2355', '2433', /^Α΄ ΜΕΡΟΣ.*1:/).standing, 'out');
  assert.notEqual(at('C-2355', '2433', /^Β΄ ΜΕΡΟΣ.*1:/).standing, 'out');
});

test('economics: chapters 6 and 8 are out', () => {
  const out = books['2392'].chapters.map((c) => c[0]).filter((c) => syllabusAt({ subjectId: 'C-2086', bookId: '2392', chapter: c } as any)[0].standing === 'out');
  assert.equal(out.length, 2, out.join(' | '));
});

test('no decision, no mark', () => {
  assert.deepEqual(syllabusAt({ subjectId: 'A-2014', bookId: '2445' } as any), []);
  assert.deepEqual(syllabusAt({ subjectId: 'B-2055', bookId: '2421' } as any), [], 'taught by instructions, not named in the exam decision');
});

test('Lumina is told the decision, and told to keep quiet where there is none', () => {
  const lesson = (subjectId: string, bookId: string, chapter: string, section?: string) => ({ subjectId, bookId, chapter, section, subject: 'x', grade: 'C', book: 'x' }) as any;
  const c = chapterOf('2408', /^4 ΜΗΧΑΝΙΚΗ/);
  const told = examInstruction(lesson('C-2358', '2408', c[0], '4-7 ΣΤΡΟΦΟΡΜΗ')).join('\n');
  assert.match(told, /90176/);
  assert.match(told, /4\.7 Β/);
  assert.match(examInstruction(lesson('B-2055', '2421', 'x')).join('\n'), /Do not say/);
  assert.match(syllabusLookup('εξεταστέα ύλη οικονομία πανελλαδικές', undefined as any), /παράγραφοι 1 έως και 15/);
});

test('the national papers: 100 marks each, four subjects in every field, all with a syllabus', () => {
  for (const p of NATIONAL_EXAMS.subjects) {
    assert.equal(p.parts.reduce((n, x) => n + x.marks, 0), 100, p.name);
    assert.ok(/^2027-0[56]-\d\d$/.test(p.date));
    for (const id of p.subjects) assert.ok(SYLLABUS.entries.some((e) => e.decision === 'national-2027' && e.subjects.includes(id)), p.name);
  }
  for (const f of NATIONAL_EXAMS.fields) {
    assert.equal(f.subjects.length, 4);
    const days = f.subjects.map((n) => NATIONAL_EXAMS.subjects.find((p) => p.name === n)!.date);
    assert.equal(new Set(days).size, 4, 'nobody sits two subjects on one day');
  }
  assert.equal(examPaperOf('C-2062')!.parts.length, 3, 'Ancient Greek has no part Δ');
});

test('the papers inside the school: 100 marks, their time, and which parts come from the question bank', () => {
  assert.match(SCHOOL_EXAMS.checkedOn, /^2026-/);
  const ids = SCHOOL_EXAMS.subjects.flatMap((p) => p.subjects);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of SCHOOL_EXAMS.subjects) {
    assert.equal(p.parts.reduce((n, x) => n + x.marks, 0), 100, p.name);
    // Αρχαία Προσανατολισμού Β΄ has two parts of 50, and the bank gives questions of both.
    const two = p.subjects.includes('B-2039');
    assert.deepEqual(p.parts.map((x) => x.id), two ? ['1', '2'] : ['1', '2', '3', '4'], p.name);
    assert.equal(p.minutes, p.subjects.includes('B-2053') ? 180 : 120, p.name);
    assert.ok(two ? p.bank.every((b) => p.parts.some((x) => x.items.includes(`${b} `))) : p.bank.length === 2 && p.bank.every((b) => p.parts.some((x) => x.id === b)), p.name);
    for (const id of p.subjects) assert.ok(SYLLABUS.entries.some((e) => decisionOf(e).exam === 'school' && e.subjects.includes(id)), `${p.name} ${id}`);
  }
  for (const s of [SCHOOL_EXAMS.form, SCHOOL_EXAMS.amended, SCHOOL_EXAMS.duration, SCHOOL_EXAMS.guidance]) assert.match(s.url, /^https:/);
  assert.equal(examFormOf('A-2032')!.exam, 'school');
  assert.equal(examFormOf('C-2355')!.exam, 'national');
  assert.equal(examFormOf('C-2355')!.minutes, 180);
  assert.equal(examPaperOf('X-1'), undefined);
  // Every subject examined inside the school has its form.
  for (const e of SYLLABUS.entries.filter((x) => decisionOf(x).exam === 'school')) for (const id of e.subjects) assert.ok(examPaperOf(id), `${e.name} ${id}`);
});

test('two markers, and a third when they are more than 12 apart', () => {
  assert.equal(nationalMark(80, 92), 17.2);
  assert.equal(nationalMark(70, 90), null);
  assert.equal(nationalMark(70, 90, 82), 17.2);
});
