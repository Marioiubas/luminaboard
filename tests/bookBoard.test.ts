import assert from 'node:assert/strict';
import test from 'node:test';
import { answersChoice, bookWords } from '../shared/books/words';
import { besideUnit, bookKey, chapterOfKey, exercisesOf, findUnit, linesOf } from '../shared/books/find';
import { LABS, labById } from '../shared/lab/catalog';
import { labsForLesson } from '../shared/books/labs';
import { bookKeyOf, bookWidget } from '../shared/books/widget';
import { bookRule, labRequest } from '../server/ai/bookRule';
import { openBook, readBookTap } from '../server/ai/bookUnit';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { labSteps } from '../server/ai/labRules';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { completeFormula } from '../server/ai/voiceCommandEngine';
import { translate } from '../server/i18n';
import type { LabVoice } from '../shared/lab/voice';
import type { LessonChapter } from '../shared/books/types';
import type { PinnedWidget, RoomState } from '../shared/types';

const room = (extra: Partial<RoomState> = {}): RoomState =>
  ({ code: 'T', title: 'Μάθημα', subject: '', language: 'el', pages: [{ id: 'p1', title: 'Α', elements: [], background: 'plain', createdAt: 0 }], currentPageId: 'p1', pinnedWidgets: [], artifacts: [], artifactSyncStates: {}, students: [], waitingStudents: [], miniBoards: {}, questions: [], transcript: [], sources: [], confusionPins: [], ...extra }) as unknown as RoomState;
const unit = (said: string, o: Parameters<typeof findUnit>[1] = {}): string => {
  const f = findUnit(said, o);
  if (f.choices) return `? ${f.choices.map((c) => c.chapter.grade).join('')}`;
  return f.unit ? `${f.unit.chapter.grade} ${f.unit.chapter.section ?? f.unit.chapter.chapter}` : 'none';
};

test('the unit of the book is found from what a teacher says', () => {
  assert.match(unit('βασικά των συναρτήσεων της Α λυκείου'), /^A .*Βασικές Έννοιες των Συναρτήσεων/);
  assert.match(unit('functions, basics of functions, first year of high school'), /^A .*Συναρτήσεων/);
  assert.match(unit('φέρε τη σελίδα για τις κρούσεις στη Γ λυκείου'), /^C 5-2/);
  assert.match(unit('the page about derivatives'), /^C .*Διαφορικός/);
  assert.match(unit('ενότητα B2.3 μαθηματικά'), /^C B2\.3/);
  assert.match(unit('παράγραφος 2.3 άλγεβρα α λυκείου'), /^A Κεφάλαιο 2/);
  assert.match(unit('δεύτερο κεφάλαιο στη χημεία της Β'), /^B 2 /);
  assert.match(unit('ηλεκτρικό πεδίο'), /^B 5 /, 'what is not taught this year comes after what is');
  assert.equal(unit('μιτώσεις'), 'none');
});

test('taught in several classes: it asks, unless the lesson already says which', () => {
  assert.equal(unit('συναρτήσεις'), '? ABC');
  assert.equal(unit('κρούσεις'), '? BC');
  const at = findUnit('τριγωνομετρία', { grade: 'B' }).unit!.chapter;
  assert.match(unit('συναρτήσεις', { at }), /^B /);
  const collisions = findUnit('κρούσεις', { grade: 'C' }).unit!.chapter;
  assert.match(unit('παράγραφος 2', { at: collisions }), /^C 5-2/);
  const choices = findUnit('συναρτήσεις').choices!.map((c) => c.chapter);
  for (const [said, n] of [['της Β', 1], ['η πρώτη', 0], ['Γ λυκείου', 2], ['το δεύτερο', 1], ['the third', 2]] as const) assert.equal(answersChoice(said, choices), n, said);
  for (const said of ['ναι', 'γράψε τη συνάρτηση', 'σήμερα θα δούμε κάτι άλλο στη Β λυκείου παιδιά', 'οι κρούσεις της Β']) assert.equal(answersChoice(said, choices), null, said);
});

test('a card on the board can only show a page of the official catalogue', () => {
  const c = findUnit('συναρτήσεις', { grade: 'A' }).unit!.chapter;
  const back = chapterOfKey(bookKey(c))!;
  assert.deepEqual([back.url, back.chapter, back.section], [c.url, c.chapter, c.section]);
  assert.match(back.url, /^https:\/\/ebooks\.edu\.gr\//);
  for (const bad of ['', 'https://example.com', 'A-1', 'A-1.99999.0.0', '../../x', 'Z-9.1.1.1', bookKey(c) + '.9']) assert.equal(chapterOfKey(bad), null, bad);
  assert.equal(bookKeyOf(bookWidget('A-1.1.1.-1', 'p').widgetKind), 'A-1.1.1.-1');
});

test('next, previous, exercises and the names of the sections', () => {
  const c = findUnit('συναρτήσεις', { grade: 'A' }).unit!.chapter;
  const before = besideUnit(c, -1)!;
  assert.match(before.chapter!, /5/);
  assert.equal(bookKey(besideUnit(before, 1)!), bookKey(c));
  let first: LessonChapter = c, n = 0;
  for (let p = besideUnit(c, -1); p && n < 200; p = besideUnit(p, -1), n++) first = p;
  assert.ok(n < 200 && !besideUnit(first, -1), 'the book has a beginning');
  assert.ok(linesOf(c).some((l) => /Έννοια της Συνάρτησης/.test(l)));
  assert.ok(exercisesOf(c).chapter.url.startsWith('https://ebooks.edu.gr/'));
});

test('spoken requests for the book need no AI', () => {
  const rule = (t: string) => {
    const a = instantAction(t, room()).action;
    return a?.kind === 'open_book' ? `${a.which ?? a.part}${a.text ? '+' : ''}` : a?.kind ?? null;
  };
  for (const [said, want] of [
    ['φέρε από το βιβλίο τις βασικές έννοιες των συναρτήσεων της Α λυκείου', 'both+'],
    ['βασικές έννοιες συναρτήσεων, Α λυκείου', 'both+'],
    ['functions, basics of functions, first year of high school', 'both+'],
    ['βγάλε μια σελίδα από το βιβλίο για τη θερμοδυναμική', 'page+'],
    ['pull a page out of the book about collisions', 'page+'],
    ['γράψε σημειώσεις από το βιβλίο για τις προόδους', 'notes+'],
    ['notes from the book', 'notes'],
    ['πάμε στο κεφάλαιο με τις παραγώγους', 'both+'],
    ['δείξε το βιβλίο', 'page'],
    ['φέρε τις ασκήσεις του βιβλίου', 'exercises'],
    ['επόμενη ενότητα του βιβλίου', 'next'],
    ['προηγούμενη παράγραφος', 'previous'],
    ['close the book', 'close'],
    // … and what only sounds like one stays what it was
    ['γράψε στον πίνακα Κεφάλαιο 5: Κρούσεις', 'write_on_board'],
    ['επόμενη σελίδα', 'next_slide'],
    ['βάλε τίτλο Βιβλίο Α Λυκείου', null],
    ['γράψε άσκηση για το σπίτι: σελίδα 45 του βιβλίου', 'write_on_board'],
    ['bring the page of the book about zymurgy', null],
    ['show me what the book says about photosynthesis', 'both+'],
    ['next page', 'next_slide'],
    ['κουίζ για τις συναρτήσεις της Α λυκείου', 'make_quiz'],
    ['είμαστε στη Β λυκείου σήμερα', null],
    ['τι κάνουμε στη Γ λυκείου στα μαθηματικά;', null],
    ['γράψε σημειώσεις για παραγώγους και ολοκληρώματα', null],
  ] as const) assert.equal(rule(said), want, said);
  assert.equal(bookRule('άσκηση 5 σελίδα 45 στο βιβλίο'), null, 'a page number of the printed book has no address');
});

test('an experiment is asked for with its settings, or by the unit', () => {
  const said = (t: string) => { const a = labRequest(t); return a && [a.lab, a.details]; };
  assert.deepEqual(said('φέρε το κεκλιμένο επίπεδο με γωνία 30 μοίρες και μάζα 2 κιλά'), ['incline', 'γωνία 30 μοίρες και μάζα 2 κιλά']);
  assert.deepEqual(said('bring the inclined plane with angle 30 degrees and mass 2 kilos'), ['incline', 'angle 30 degrees and mass 2 kilos']);
  assert.deepEqual(said('άνοιξε το πείραμα με τις κρούσεις με μάζα 2 κιλά'), ['collision', 'μάζα 2 κιλά']);
  assert.deepEqual(said('άνοιξε το πείραμα της οριζόντιας βολής στη Σελήνη'), ['projectile', 'στη Σελήνη']);
  assert.deepEqual(said('φέρε το πείραμα με τις κρούσεις'), ['collision', undefined], 'the name of the experiment is not a setting');
  for (const t of ['φέρε ένα πείραμα για αυτή την ενότητα', 'bring an experiment for this unit', 'φέρε ένα πείραμα']) assert.deepEqual(said(t), ['for_unit', undefined], t);
  assert.equal(labRequest('σχεδίασε κεκλιμένο επίπεδο με γωνία 30 μοίρες'), null);
  assert.equal(labRequest('βάλε τη γωνία 30 μοίρες'), null);
});

test('several settings in one sentence, only when each of them is clear', () => {
  const lab: LabVoice = { title: 'Κεκλιμένο επίπεδο', settings: [{ name: 'Γωνία', kind: 'number', value: 20, min: 0, max: 90, unit: '°' }, { name: 'Μάζα', kind: 'number', value: 1, min: 0.1, max: 10, unit: 'kg' }], buttons: [], setups: [], results: [], measures: false, hidden: false, playing: null };
  assert.deepEqual(labSteps('γωνία 30 μοίρες και μάζα 2 κιλά', lab)?.map((s) => [s.param, s.value]), [['Γωνία', 30], ['Μάζα', 2]]);
  assert.equal(labSteps('γωνία 30 μοίρες και κάτι όμορφο', lab), null);
  assert.equal(labSteps('γωνία 30 μοίρες', lab), null);
});

test('the server answers with the place of the book, never with its text', async () => {
  const a = await openBook({ kind: 'open_book', text: 'οριζόντια βολή', part: 'both' }, room());
  assert.equal(a.part, 'both');
  assert.match(a.book!.label, /Β΄ Λυκείου · Φυσική: .*Οριζόντια βολή/);
  assert.ok(a.book!.labs.includes('projectile'));
  assert.equal(a.notes, undefined, 'the page does not wait for the notes');
  const many = await openBook({ kind: 'open_book', text: 'συναρτήσεις', part: 'page' }, room());
  assert.equal(many.choices!.length, 3);
  const picked = await openBook({ kind: 'open_book', part: 'page', bookKey: many.choices![1].key }, room());
  assert.equal(picked.book!.lesson.grade, 'B');
  const next = await openBook({ kind: 'open_book', which: 'next' }, room({ lesson: picked.book!.lesson }));
  assert.notEqual(next.book!.key, picked.book!.key);
  for (const [step, r] of [[{ which: 'next' }, room()], [{ part: 'page', text: 'μιτώσεις' }, room()], [{ part: 'page' }, room()]] as const) {
    const none = await openBook({ kind: 'open_book', ...step }, r);
    assert.equal(none.kind, 'none');
    assert.match(translate('el', none.reply!), /[α-ω]/);
  }
  assert.deepEqual(readBookTap({ key: 'x', part: 'page', more: 1 }), { key: 'x', part: 'page' });
  for (const bad of [null, 'page', { part: 'all' }, {}]) assert.equal(readBookTap(bad), undefined);
});

test('notes on a unit: the AI is told the unit and to use its own words', async () => {
  let asked = '';
  setJsonAIForTests(async (o: { userPrompt: string }) => {
    asked = o.userPrompt;
    return { raw: { title: 'Συναρτήσεις', blocks: [{ type: 'heading', content: 'Ορισμός' }, { type: 'text', content: 'Κάθε x του συνόλου ορισμού έχει ακριβώς μία τιμή.' }], reply: '' }, providerUsed: 'test' };
  });
  try {
    const key = bookKey(findUnit('συναρτήσεις', { grade: 'A' }).unit!.chapter);
    const alone = await openBook({ kind: 'open_book', part: 'notes', bookKey: key }, room());
    assert.equal(alone.notes!.blocks.length, 2);
    for (const part of [/Α΄ Λυκείου/, /Βασικές Έννοιες των Συναρτήσεων/, /«6\.1 Η Έννοια της Συνάρτησης»/, /never quote it/]) assert.match(asked, part);
    assert.doesNotMatch(asked, /narrow column/);
    await openBook({ kind: 'open_book', part: 'notes', bookKey: key }, room({ pinnedWidgets: [bookWidget(key, 'p1') as PinnedWidget] }));
    assert.match(asked, /narrow column/, 'beside the page they are short');
    // A topic the contents do not name still gets its notes.
    const other = await openBook({ kind: 'open_book', text: 'σημειώσεις από το βιβλίο για μιτώσεις', part: 'notes' }, room());
    assert.equal(other.kind, 'write_notes');
  } finally {
    setJsonAIForTests(null);
  }
});

test('Lumina knows the unit and the experiments that belong to it', async () => {
  const lesson = findUnit('οριζόντια βολή').unit!.chapter;
  assert.match(buildVoiceContext(room({ lesson }), {}).text, /School book unit of this lesson: Β΄ Λυκείου, Φυσική.*projectile/);
  assert.doesNotMatch(buildVoiceContext(room(), {}).text, /School book unit/);
  const ask = (r: RoomState) => completeFormula({ kind: 'open_lab', lab: 'for_unit' }, undefined, { room: r });
  const first = await ask(room({ lesson }));
  assert.equal(first.lab, labsForLesson(lesson)[0].id);
  const all = labsForLesson(lesson).map((l, i) => ({ id: `w${i}`, pageId: 'p1', artifactId: `lab:${l.id}:x`, widgetKind: `lab:${l.id}`, x: 0, y: 0, width: 1, height: 1 })) as PinnedWidget[];
  assert.equal((await ask(room({ lesson, pinnedWidgets: all }))).kind, 'none', 'it does not bring the same one twice');
  assert.equal((await ask(room())).kind, 'none');
  assert.ok(LABS.every((l) => labById(l.id)));
  assert.equal(bookWords('της Β').grade, 'B');
});
