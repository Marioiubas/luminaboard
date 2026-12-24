/** The public coverage table: nothing examined is left out of it, and what it says exists can be opened. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS, decisionOf } from '../shared/curriculum/index';
import { TEACHER_CHECKS } from '../shared/exam/coverage';
import { placeLine } from '../shared/exam/places';
import { LANGUAGE_LINES, coverage } from '../server/exam/coverage';
import { EXAM_BANKS, examSections, makePaper } from '../server/exam/paper';
import { labById } from '../shared/lab/catalog';

const table = coverage();
const national = table.subjects.filter((s) => s.exam === 'national');

test('every subject and every line of the decisions is there', () => {
  assert.equal(table.subjects.length, SYLLABUS.entries.length);
  assert.equal(national.length, 10);
  for (const e of SYLLABUS.entries) {
    const s = table.subjects.find((x) => x.id === e.subjects[0] && x.exam === decisionOf(e).exam && x.name === e.name)!;
    const rows = s.parts.flatMap((p) => p.rows.map((r) => r.line));
    for (const b of e.books) for (const p of b.parts) for (const l of p.lines.length ? p.lines : [p.heading]) assert.ok(rows.includes(l) || rows.includes(p.chapter ?? ''), `${e.name}: ${l}`);
    assert.equal(s.lines, rows.length);
    assert.ok(s.lines > 0, e.name);
  }
  const said = SYLLABUS.entries.find((e) => e.subjects.includes('C-2074') && decisionOf(e).exam === 'national')!.notes!.join(' ');
  for (const l of LANGUAGE_LINES.flatMap((x) => x[1])) assert.ok(said.includes(l), l);
});

test('every question is counted on one line, and only there', () => {
  for (const s of table.subjects.filter((x) => x.id in EXAM_BANKS)) {
    const rows = s.parts.flatMap((p) => p.rows);
    assert.equal(s.questions, examSections(s.id).reduce((a, x) => a + x.questions, 0), s.name);
    assert.equal([...new Map(rows.map((r) => [`${r.line} ${r.refs}`, r.questions])).values()].reduce((a, q) => a + q, 0), s.questions, 'a line named twice counts once');
    assert.ok(rows.every((r) => r.byHand <= r.questions && (r.questions > 0 || !r.refs.length)), s.name);
    for (const sec of examSections(s.id)) assert.ok(placeLine(s.id, sec.ref), sec.ref);
    for (const id of s.parts.flatMap((p) => p.labs)) assert.ok(labById(id));
  }
  // Two chapters have an «Εισαγωγικό σημείωμα»: each has its own questions, on its own line.
  const intros = table.subjects.find((s) => s.id === 'C-2068')!.parts.flatMap((p) => p.rows.filter((r) => r.line === 'Εισαγωγικό σημείωμα').map((r) => [p.heading.slice(0, 11), ...r.refs]));
  assert.deepEqual(intros, [['ΚΕΦΑΛΑΙΟ Γ΄', 'historyC/war-intro'], ['ΚΕΦΑΛΑΙΟ Ε΄', 'historyC/ww2-intro']]);
  const of = (id: string) => national.find((s) => s.id === id)!;
  const row = (id: string, starts: string) => of(id).parts.flatMap((p) => p.rows).find((r) => r.line.startsWith(starts))!;
  assert.deepEqual(row('C-2355', 'Παρ. 2.6').refs, ['2433/2.6']);
  assert.ok(row('C-2064', 'Εισαγωγή').questions);
  // Every examined section of these has questions.
  for (const id of ['C-2360', 'C-2064', 'C-2086', 'C-2355', 'C-2358', 'C-2079', 'C-2073', 'C-2062', 'C-2069', 'C-2074']) assert.equal(of(id).covered, of(id).lines, of(id).name);
  // A whole paper in Ancient Greek has three parts.
  assert.deepEqual([of('C-2062').papers, of('C-2073').papers, of('C-2069').papers], [['Α', 'Β', 'Γ'], ['Α', 'Β', 'Γ', 'Δ'], ['Α', 'Β', 'Γ', 'Δ']]);
  assert.ok(of('C-2074').byHand > of('C-2074').questions / 2 && of('C-2358').byHand < of('C-2358').questions);
  // The exams inside the school get their questions subject by subject; the rest say they have none.
  const school = table.subjects.filter((s) => s.exam === 'school');
  assert.equal(school.length, 18);
  for (const s of school) {
    if (s.id in EXAM_BANKS) assert.deepEqual([s.covered, s.papers], [s.lines, s.id === 'B-2039' ? ['1', '2'] : ['1', '2', '3', '4']], s.name);
    else assert.ok(!s.questions && !s.covered && !s.papers.length, s.name);
  }
  assert.deepEqual(school.filter((s) => s.questions).map((s) => s.id).sort(), ['A-2019', 'A-2024', 'A-2027', 'A-2028', 'A-2032', 'A-2033', 'B-2039', 'B-2040', 'B-2044', 'B-2049', 'B-2050', 'B-2052', 'B-2053', 'B-2056', 'B-5302', 'C-2068', 'C-5308']);
});

test('a paper can be made for every section that has questions', () => {
  for (const id of Object.keys(EXAM_BANKS)) for (const s of examSections(id)) for (let seed = 1; seed <= 25; seed++) assert.doesNotThrow(() => makePaper(id, seed, s.ref), `${id} ${s.ref} ${seed}`);
});

test('a teacher’s check names sections that exist, and nobody', () => {
  for (const c of TEACHER_CHECKS) {
    assert.match(c.on, /^\d{4}-\d\d-\d\d$/);
    assert.ok(national.some((s) => s.id === c.subjectId));
    for (const r of c.refs ?? []) assert.ok(examSections(c.subjectId).some((s) => s.ref === r), r);
  }
});
