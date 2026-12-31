import assert from 'node:assert/strict';
import test from 'node:test';
import { answersChoice, bookWords } from '../shared/books/words';
import { besideUnit, bookKey, chapterOfKey, exercisesOf, findUnit, linesOf } from '../shared/books/find';
import { LABS, findLab, labById } from '../shared/lab/catalog';
import { LYKEIO } from '../shared/books';
import { labsForLesson } from '../shared/books/labs';
import { bookKeyOf, bookWidget } from '../shared/books/widget';
import { bookRule, bookThenLab, labRequest } from '../server/ai/bookRule';
import { openBook, placeOf, readBookTap } from '../server/ai/bookUnit';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { labSteps } from '../server/ai/labRules';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { completeFormula, interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { latexToUnicode } from '../shared/latexUnicode';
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
  assert.equal(unit('μαγνητόσφαιρες'), 'none');
  // In no title of the book: the section that teaches it.
  for (const said of ['the law of cosines', 'the sine rule', 'νόμος συνημιτόνων', 'τον νόμο των ημιτόνων']) assert.equal(unit(said), 'B 3.10 Επίλυση τριγώνου', said);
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
    ['βάλε τίτλο Βιβλίο Α Λυκείου', 'write_on_board'],
    ['γράψε άσκηση για το σπίτι: σελίδα 45 του βιβλίου', 'write_on_board'],
    ['bring the page of the book about zymurgy', null],
    ['show me what the book says about photosynthesis', 'both+'],
    ['next page', 'next_slide'],
    ['κουίζ για τις συναρτήσεις της Α λυκείου', 'make_quiz'],
    ['είμαστε στη Β λυκείου σήμερα', null],
    ['τι κάνουμε στη Γ λυκείου στα μαθηματικά;', null],
    ['γράψε σημειώσεις για παραγώγους και ολοκληρώματα', 'write_notes'],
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
  // «με» may bring the experiment's name, not a setting: the numbers after it are kept.
  assert.deepEqual(said('φέρε ένα πείραμα με εκκρεμές μήκους 2 μέτρα'), ['pendulum', 'εκκρεμές μήκους 2 μέτρα']);
  assert.deepEqual(said('φέρε ένα πείραμα με κεκλιμένο επίπεδο 30 μοιρών'), ['incline', 'κεκλιμένο επίπεδο 30 μοιρών']);
  assert.deepEqual(said('bring an experiment with a pendulum of length 2 metres')?.[0], 'pendulum');
  // A word beside the name may be one of its choices; the name alone brings no settings.
  assert.deepEqual(said('φέρε το πείραμα της ογκομέτρησης ισχυρού οξέος'), ['titration', 'της ογκομέτρησης ισχυρού οξέος']);
  assert.deepEqual(said('open the titration experiment'), ['titration', undefined]);
  assert.deepEqual(said('φέρε το πείραμα με τις κρούσεις'), ['collision', undefined]);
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

test('topics are found by the names people use for them, in both languages', () => {
  for (const [said, want] of [
    ['mitosis', /^C .*Κυτταρική διαίρεση/], ['μίτωση', /^C .*Κυτταρική διαίρεση/], ['radioactivity', /^A .*Ραδιενεργός/], ["Newton's second law", /^A .*Δυναμική/], ['torque', /^C 4-3/], ['angular momentum', /^C 4-7/], ['similar triangles', /^B .*Ομοιότητα/],
    ['asymptotes', /^C B2\.9/], ['convexity', /^C B2\.8/], ['supply and demand', /^C 5/], ['προσφορά και ζήτηση', /^C 5/], ['French revolution', /^B .*Γαλλική/], ['παγκόσμια έλξη', /^B 5-12/], ['δυναμικό', /^B .*[Δδ]υναμικού/], ['αλκάνια', /^B .*Αλκάνια/], ['πρωτεϊνοσύνθεση', /^C .*έκφραση/],
  ] as const) assert.match(unit(said), want, said);
});

/** The planner answers with these steps; everything else is notes. */
const planned = async (text: string, steps: unknown[], r = room(), lab?: LabVoice) => {
  const asked: string[] = [];
  setJsonAIForTests(async (o: { userPrompt: string }) => {
    asked.push(o.userPrompt);
    const raw = /Teacher said/.test(o.userPrompt) ? { steps } : { title: 'Τίτλος', blocks: [{ type: 'text', content: 'Μία πρόταση.' }], reply: '' };
    return { raw, providerUsed: 'test' };
  });
  try {
    return { steps: (await interpretVoiceCommand({ text, room: r, lab })).steps, asked };
  } finally {
    setJsonAIForTests(null);
  }
};

test('notes from the book and an experiment for them in one breath: both belong to the new unit', async () => {
  const functions = findUnit('συναρτήσεις', { grade: 'A' }).unit!.chapter;
  const both = await planned('we are doing photosynthesis today, get the notes from the book and find me an experiment for it', [{ kind: 'write_notes', text: 'photosynthesis' }, { kind: 'open_lab', lab: 'for_unit' }], room({ lesson: functions, language: 'en' }));
  assert.equal(both.steps[0].kind, 'open_book');
  assert.match(both.steps[0].book!.title, /Φωτοσύνθεση/);
  assert.equal(both.steps[1].lab, 'enzyme', 'not one for the unit of the lesson before');
  const unknown = await planned('we are doing photosynthesis today, get the notes from the book and find me an experiment for it', [{ kind: 'write_notes', text: 'photosynthesis' }, { kind: 'open_lab', lab: 'photosynthesis' }], room({ lesson: functions, language: 'en' }));
  assert.equal(unknown.steps[1].lab, 'enzyme', 'also when the plan named one that does not exist');
  const unclear = await planned('πάρε από το βιβλίο τις κρούσεις και βρες ένα πείραμα', [{ kind: 'open_book', text: 'κρούσεις' }, { kind: 'open_lab', lab: 'for_unit' }], room({ lesson: functions }));
  assert.ok(unclear.steps[0].choices!.length === 2 && unclear.steps[1].kind === 'none', 'it waits for the class to be chosen');
  assert.match(translate('el', unclear.steps[1].reply!), /ενότητα/);
  const free = await planned('γράψε σημειώσεις για τη φωτοσύνθεση', [{ kind: 'write_notes', text: 'φωτοσύνθεση' }], room({ lesson: functions }));
  assert.equal(free.steps[0].kind, 'write_notes', 'without the book they are plain notes');
  assert.ok(!free.asked.some((a) => /Notes on/.test(a) && /Άλγεβρα/.test(a)), 'and the lesson of another subject is not mentioned to their writer');
});

test('notes are about the one thing that was named inside a unit', async () => {
  const r = await planned('θέλω τις σημειώσεις του βιβλίου για το θεώρημα Rolle', [{ kind: 'open_book', part: 'notes', text: 'θεώρημα Rolle' }]);
  assert.ok(r.asked.some((a) => /The teacher called it «[^»]*Rolle/.test(a)));
  const page = await openBook({ kind: 'open_book', part: 'both', text: 'θεώρημα Rolle' }, room());
  assert.match(page.book!.about!, /Rolle/, 'the page hands it on to the notes that follow');
  assert.deepEqual(readBookTap({ key: 'A-1.1.1.-1', part: 'notes', about: ' Rolle ' }), { key: 'A-1.1.1.-1', part: 'notes', about: 'Rolle' });
});

test('a unit with nothing ready in the laboratory gets a simulation made for it', async () => {
  const decay = findUnit('ραδιενέργεια').unit!.chapter;
  assert.equal(labsForLesson(decay).length, 0);
  let request = '';
  setJsonAIForTests(async (o: { userPrompt: string }) => { request ||= o.userPrompt; return { raw: { reply: 'Όχι' }, providerUsed: 'test' }; });
  try {
    await completeFormula({ kind: 'open_lab', lab: 'for_unit' }, undefined, { room: room({ lesson: decay }) });
    assert.match(request, /Ραδιενεργός διάσπαση/);
    request = '';
    const history = findUnit('γαλλική επανάσταση').unit!.chapter;
    assert.equal((await completeFormula({ kind: 'open_lab', lab: 'for_unit' }, undefined, { room: room({ lesson: history }) })).kind, 'none');
    assert.equal(request, '', 'history has nothing to simulate');
  } finally {
    setJsonAIForTests(null);
  }
});

const slope = (en: boolean): LabVoice => {
  const n = (name: string, value: number, min: number, max: number, unit?: string) => ({ name, kind: 'number' as const, value, min, max, unit, step: 0.1 });
  return {
    title: 'x', buttons: [], setups: [en ? 'No friction' : 'Χωρίς τριβή'], results: [], measures: true, hidden: false, playing: false,
    settings: en
      ? [n('Mass', 2, 1, 10, 'kg'), n('Angle of the slope', 30, 0, 60, '°'), n('Static friction coefficient', 0.3, 0, 1), n('Kinetic friction coefficient', 0.2, 0, 1)]
      : [n('Μάζα', 2, 1, 10, 'kg'), n('Γωνία', 30, 0, 60, '°'), n('Συντελεστής στατικής τριβής', 0.3, 0, 1), n('Συντελεστής τριβής ολίσθησης', 0.2, 0, 1)],
  };
};
const values = (steps: Array<{ param?: string; value?: number }> | null) => steps && steps.map((s) => s.value);

test('settings are understood without their names, when only one can be meant', () => {
  assert.deepEqual(values(labSteps('make it 35 degrees, 4 kilos and no friction', slope(true))), [35, 4, 0, 0]);
  assert.deepEqual(values(labSteps('γωνία 45 μοίρες χωρίς τριβή', slope(false))), [45, 0, 0]);
  assert.deepEqual(values(labSteps('κάν’ το 40 μοίρες και 3 κιλά', slope(false))), [40, 3]);
  assert.deepEqual(values(labSteps('χωρίς τριβή', slope(false))), [0, 0]);
  assert.deepEqual(values(labSteps('γωνία 20 και μάζα 3 κιλά', slope(false))), [20, 3]);
  assert.equal(labSteps('μάζα 3', slope(false)), null, 'alone it may be talk about «μάζα 3»');
  const two: LabVoice = { ...slope(false), settings: [{ ...slope(false).settings[0], name: 'Μάζα 1' }, { ...slope(false).settings[0], name: 'Μάζα 2' }] };
  assert.equal(labSteps('4 κιλά', two), null, 'two masses: it is not guessed which');
  assert.equal(labSteps('χωρίς αέρα', slope(false)), null);
});

test('an experiment described in passing keeps all its numbers', async () => {
  const said = 'bring me the thing with the block sliding down a slope, make it 35 degrees, 4 kilos and no friction';
  const r = await planned(said, [{ kind: 'open_lab', lab: 'incline', details: 'no friction' }], room({ language: 'en' }));
  assert.equal(r.steps[0].details, 'make it 35 degrees, 4 kilos and no friction');
  const whole = await planned(said, [{ kind: 'open_lab', lab: 'incline', details: '35 degrees, 4 kilos, no friction' }], room({ language: 'en' }));
  assert.equal(whole.steps[0].details, '35 degrees, 4 kilos, no friction');
  // The AI set one thing of three: the others were said just as plainly.
  const part = await planned('make it 35 degrees, 4 kilos and slippery', [{ kind: 'run_experiment', act: 'setup', option: 'No friction' }], room({ language: 'en' }), slope(true));
  assert.deepEqual(part.steps.map((s) => s.act ?? s.value), ['setup', 35, 4]);
});

test('an experiment that is not running is not paused before it is set', async () => {
  const steps = [{ kind: 'run_experiment', act: 'pause' }, { kind: 'set_parameter', param: 'Angle of the slope', value: 40 }, { kind: 'run_experiment', act: 'start' }];
  const r = await planned('set the angle to 40 degrees and then let it go', steps, room({ language: 'en' }), slope(true));
  assert.deepEqual(r.steps.map((s) => s.act ?? s.value), [40, 'start']);
  const running = await planned('set the angle to 40 degrees and then let it go', steps, room({ language: 'en' }), { ...slope(true), playing: true });
  assert.deepEqual(running.steps.map((s) => s.act ?? s.value), ['pause', 40, 'start']);
});

test('a fraction in a line of text says what it divides', () => {
  assert.equal(latexToUnicode('y = \\frac{1}{2} g t^2'), 'y = ½ g t²');
  assert.equal(latexToUnicode('\\frac{a}{b}c'), '(a/b)c');
  assert.equal(latexToUnicode('\\frac{a}{bc}'), 'a/(bc)');
  assert.equal(latexToUnicode('\\frac{\\Delta x}{\\Delta t}'), 'Δx/Δt');
  assert.equal(latexToUnicode('\\frac{1}{2}\\text{ m}'), '1/2 m');
});

test('notes on a topic are written, never the words of the request', () => {
  const said = (t: string) => { const a = instantAction(t, room()).action; return a && `${a.kind} ${a.text}${a.length ? ` (${a.length})` : ''}`; };
  assert.equal(said('γράψε σημειώσεις για τη φωτοσύνθεση'), 'write_notes τη φωτοσύνθεση');
  assert.equal(said('Γράψε μας μερικές αναλυτικές σημειώσεις για τα Ορισμένα Ολοκληρώματα.'), 'write_notes τα Ορισμένα Ολοκληρώματα');
  assert.equal(said('κάνε σύντομες σημειώσεις πάνω στη μίτωση'), 'write_notes μίτωση (short)');
  assert.equal(said('write some notes about derivatives and integrals'), 'write_notes derivatives and integrals');
  for (const t of ['γράψε σημειώσεις για αυτό', 'write notes about this lesson', 'γράψε σημειώσεις για τη μίτωση και σχεδίασε ένα κύτταρο', 'γράψε σημειώσεις για τα οξέα δεξιά']) assert.notEqual(instantAction(t, room()).action?.kind, 'write_notes', t);
  assert.equal(instantAction('γράψε: σημειώσεις για το σπίτι', room()).action?.kind ?? 'write_on_board', 'write_on_board');
});

test('a unit and an experiment for it, asked for together', () => {
  for (const said of ['open the chapter on supply and demand and suggest something interactive', 'άνοιξε το κεφάλαιο για τις κρούσεις και πρότεινε ένα πείραμα']) {
    assert.deepEqual(bookThenLab(said)?.map((a) => [a.kind, a.lab]), [['open_book', undefined], ['open_lab', 'for_unit']], said);
  }
  for (const said of ['άνοιξε το κεφάλαιο για τις κρούσεις', 'write notes about supply and demand and a table', 'suggest something interactive']) assert.equal(bookThenLab(said), null, said);
});

test('notes on a topic and an experiment, asked for together, give both', () => {
  const both = (said: string) => bookThenLab(said)?.map((a) => a.kind === 'open_lab' ? a.lab : `${a.kind} ${a.text}`) ?? null;
  for (const [said, notes, lab] of [
    ['φέρε σημειώσεις για τον νόμο του Ohm και πρότεινε ένα πείραμα', 'write_notes τον νόμο του Ohm', 'circuit'],
    ['φέρε μας σημειώσεις για την ελεύθερη πτώση και ένα πείραμα', 'write_notes την ελεύθερη πτώση', 'freefall'],
    ['φέρε σημειώσεις για το εκκρεμές μαζί με το πείραμα', 'write_notes το εκκρεμές', 'pendulum'],
    ['φέρε πείραμα και σημειώσεις για την ταλάντωση', 'write_notes την ταλάντωση', 'oscillation'],
    ["bring notes on Ohm's law and suggest an experiment", "write_notes Ohm's law", 'circuit'],
    ['can you write notes on collisions and pull up an experiment', 'write_notes collisions', 'collision'],
  ]) assert.deepEqual(both(said), [notes, lab], said);
  // No experiment for certain, or the experiment is what the notes are about: the AI plans it.
  for (const said of ['γράψε σημειώσεις για τον Πλάτωνα και πρότεινε ένα πείραμα', 'γράψε σημειώσεις για το πείραμα του Millikan', 'write notes about theory and the experiment']) assert.equal(both(said), null, said);
  // Never the experiment alone.
  for (const said of ['φέρε σημειώσεις για την κίνηση και πρότεινε πείραμα με μπάλα', 'bring notes about free fall and an experiment from 20 metres']) assert.notEqual(instantAction(said, room()).action?.kind, 'open_lab', said);
});

test('the market is economics, not chemistry or physics; a colon starts what is wanted from the unit', () => {
  for (const said of ['supply and demand equilibrium', 'market equilibrium', 'ισορροπία της αγοράς', 'supply and demand']) assert.equal(findUnit(said, {}).unit?.area, 'economics', said);
  assert.equal(unit('χημική ισορροπία').length > 4 && (findUnit('χημική ισορροπία', {}).unit?.area ?? findUnit('χημική ισορροπία', {}).choices?.[0].area), 'chemistry');
  const rolle = placeOf({ kind: 'write_notes', text: 'Θεώρημα Rolle: ορισμός, υποθέσεις και συμπέρασμα' }, room({ subject: 'Μαθηματικά' }));
  assert.ok('chapter' in rolle && rolle.chapter?.grade === 'C', JSON.stringify(rolle));
});

test('the first experiment of a section is its own, not the chapter’s', () => {
  const first = (grade: 'A' | 'B' | 'C', subject: string, title: RegExp) => {
    for (const s of LYKEIO.subjects.filter((x) => x.grade === grade)) for (const id of s.books) for (const c of LYKEIO.books[id].chapters ?? []) for (const x of c[2] ?? [])
      if (title.test(x[0])) return labsForLesson({ grade, subject, book: '', chapter: c[0], section: x[0] } as never)[0]?.id;
    return 'no such section';
  };
  const wanted: Array<['A' | 'B' | 'C', string, RegExp, string]> = [
    ['B', 'Φυσική', /^1\.1 Οριζόντια βολή/, 'projectile'], ['B', 'Φυσική', /Ομαλή κυκλική κίνηση/, 'circular'], ['B', 'Φυσική', /Κεντρομόλος δύναμη/, 'circular'], ['B', 'Φυσική', /ΘΕΡΜΙΚΕΣ ΜΗΧΑΝΕΣ/, 'carnot'],
    ['B', 'Φυσική', /TOY CARNOT/, 'carnot'], ['B', 'Φυσική', /ΤΑΧΥΤΗΤΑ ΔΙΑΦΥΓΗΣ/, 'orbit'], ['C', 'Φυσική', /ΦΑΙΝΟΜΕΝΟ DOPPLER/, 'doppler'], ['A', 'Χημεία', /Συγκέντρωση διαλύματος/, 'solution'],
    ['A', 'Χημεία', /Στοιχειομετρικοί υπολογισμοί/, 'balance'], ['C', 'Χημεία', /Ρυθμιστικά διαλύματα/, 'buffer'], ['C', 'Χημεία', /Δείκτες - Ογκομέτρηση/, 'titration'], ['B', 'Άλγεβρα', /Μονοτονία/, 'maths-studio'],
  ];
  for (const [grade, subject, title, lab] of wanted) assert.equal(first(grade, subject, title), lab, String(title));
  const said = (t: string) => { const a = labRequest(t); return a && [a.lab, a.details]; };
  assert.deepEqual(said('φέρε πείραμα για την κυκλική κίνηση με ακτίνα 2 μέτρα'), ['circular', 'ακτίνα 2 μέτρα']);
  assert.equal(findLab('κεντρομόλος επιτάχυνση')?.id, 'circular');
  assert.equal(findLab('πείραμα με επιτάχυνση')?.id, 'motion');
});

test('dropping a ball and a pendulum are experiments of their own', () => {
  const said = (t: string) => { const a = labRequest(t); return a && [a.lab, a.details]; };
  assert.deepEqual(said('can you drop a ball from 45 metres and show me how it falls'), ['freefall', 'from 45 metres']);
  assert.equal(said('ρίξε μια μπάλα από τα 45 μέτρα')?.[0], 'freefall');
  assert.deepEqual(said('φέρε το εκκρεμές μήκους 2 μέτρα'), ['pendulum', 'μήκους 2 μέτρα']);
  for (const t of ['ρίξε μια μπάλα', 'ρίξε οριζόντια μια μπάλα από 20 μέτρα', 'drop the pen']) assert.equal(said(t), null, t);
});
