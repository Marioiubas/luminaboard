/** What a class gets when the AI's reply is good but leaves something out. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { runWithAIContext } from '../server/aiContext';
import { generateAIArtifact } from '../server/ai/aiService';
import { beautifyBoardSelection } from '../server/ai/beautifierEngine';
import { clusterStickyNotes } from '../server/ai/clusterEngine';
import { runTeachingCopilot } from '../server/ai/copilotEngine';
import { generateLessonHandout } from '../server/ai/handoutEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { generateSessionRecapAndHomework } from '../server/ai/recapEngine';
import { buildSmartLessonFromSource } from '../server/ai/sourceImporter';
import { translateClassroomIntelligence } from '../server/ai/translatorEngine';
import { normalizePrefs } from '../server/schoolMemory';
import { luminaDb } from '../server/db';
import { roomManager as rooms } from '../server/roomManager';
import type { AIAction, ClassroomIntelligence, RoomState } from '../shared/types';

afterEach(() => setJsonAIForTests(null));

const greek = <T>(fn: () => T): T => runWithAIContext({ schoolKey: 'room:X', schoolLabel: 'x', demo: false, language: 'el' }, fn);
const reply = (raw: Record<string, unknown>) => setJsonAIForTests(() => ({ raw, providerUsed: 'test' }));
/** Every word somebody reads; ids, colours, kinds and the provider are not read. */
const HIDDEN = new Set(['id', 'kind', 'color', 'type', 'background', 'providerUsed', 'fontWeight', 'tone', 'chartType', 'key', 'xKey', 'mode', 'noteIds', 'url', 'latex', 'rawTextSnippet', 'expr', 'name']);
const words = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(words) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => (HIDDEN.has(k) ? [] : words(x))) : []);
const allGreek = (v: unknown) => assert.deepEqual(words(v).filter((w) => /[A-Za-z]{3,}/.test(w.replaceAll('Lumina', ''))), []);

const slide = { title: 'Ορμή', bullets: ['Διατηρείται'], latexFormula: 'p = mv', discussionPrompt: '' };
const read = (over: Partial<Parameters<typeof buildSmartLessonFromSource>[0]> = {}) => greek(() => buildSmartLessonFromSource({ kind: 'excerpt', title: 'Ορμή', rawText: 'Η ορμή διατηρείται σε κάθε απομονωμένο σύστημα.', includeQuiz: true, ...over }));

test('a reading without questions gives slides and no invented quiz', async () => {
  reply({ summary: 'Για την ορμή.', keyConcepts: ['ορμή'], formulas: [], slides: [slide], quizQuestions: [] });
  const r = await read();
  assert.equal(r.quizArtifact, undefined);
  assert.equal(r.pages.length, 1);
  allGreek(r);
});

test('a reading without slides is said to have failed', async () => {
  for (const slides of [[], undefined, 'x', [{ title: '', bullets: [], latexFormula: '', discussionPrompt: '' }]]) {
    reply({ summary: 'Για την ορμή.', keyConcepts: [], formulas: [], slides, quizQuestions: [] });
    await assert.rejects(read(), /no slides/);
  }
});

test('the slides of a Greek reading are in Greek, and nothing is asked where there is nothing to ask', async () => {
  reply({ summary: '', keyConcepts: [], formulas: [], slides: [slide, { ...slide, title: '' }], quizQuestions: [{ id: 'q', type: 'mcq', prompt: 'Τι διατηρείται;', options: ['Η ορμή', 'Τίποτα'], correctIndex: 0, explanation: '' }, { id: 'q', type: 'tf', prompt: 'Διατηρείται;', options: [], correctIndex: 0, explanation: '' }] });
  const r = await read({ authors: { x: 1 } as never, pageCount: 'x' as never, background: { x: 1 } as never });
  allGreek(r);
  assert.deepEqual([r.source.authors, r.source.pageCount, r.pages[0].background], [undefined, undefined, 'cornell']);
  assert.equal(new Set(r.quizArtifact!.questions.map((q) => q.id)).size, 2, 'two questions, two ids: the answers are kept by id');
  assert.ok(!r.pages[0].elements.some((e) => e.kind === 'text' && /:\s*$/.test(e.text)), 'no heading with nothing after it');
});

const make = (action: AIAction) => greek(() => generateAIArtifact({ action } as Parameters<typeof generateAIArtifact>[0]));

test('what Lumina makes for a Greek class has no English fillers', async () => {
  reply({ questions: [{ id: 'a', type: 'mcq', prompt: 'Πόσο;', options: ['1', '2'], correctIndex: 1 }, { id: 'a', type: 'mcq', prompt: 'Ποιο;', options: ['1', '2'], correctIndex: 0 }] });
  const quiz = await make('quiz');
  allGreek(quiz);
  assert.ok(quiz.kind === 'quiz' && new Set(quiz.questions.map((q) => q.id)).size === 2);
  reply({ keyPoints: ['Ένα'], flashcards: [{ front: 'Τι;', back: 'Αυτό' }, { front: 'Κι αυτό;', back: '' }] });
  const notes = await make('notes');
  allGreek(notes);
  assert.ok(notes.kind === 'notes' && notes.flashcards.length === 1, 'a card with an empty back teaches nothing');
  reply({ kpis: [{ value: '5' }], charts: [{ series: [{ key: 'v' }], data: [{ label: 'α', v: 1 }] }, { title: 'Κενό', series: [], data: [] }], formulaPlot: { equations: [{ expr: 'x^2' }, { label: 'κενή' }], sliders: [] } });
  const dash = await make('dashboard');
  allGreek(dash);
  assert.ok(dash.kind === 'dashboard' && dash.charts.length === 1 && dash.formulaPlot?.equations.length === 1);
  reply({ htmlCode: `<!doctype html><html><body>${'<p>α</p>'.repeat(30)}</body></html>` });
  allGreek({ ...(await make('animation')), htmlCode: '' });
});

test('an empty reply is a failure, not an empty page of notes or an empty dashboard', async () => {
  reply({ title: 'Τίτλος', summary: '' });
  await assert.rejects(make('notes'), /usable content/);
  await assert.rejects(make('dashboard'), /usable content/);
});

test('grouped notes, handouts, tidied writing and the copilot in a Greek class', async () => {
  const notes = ['α', 'β', 'γ'].map((id) => ({ id, text: `Ιδέα ${id}` }));
  const group = () => greek(() => clusterStickyNotes({ notes } as Parameters<typeof clusterStickyNotes>[0]));
  reply({ groups: [{ label: 'Ρεύμα', summary: 'Για το ρεύμα.', noteIds: ['α'] }], insight: '' });
  const g = await group();
  allGreek(g);
  assert.deepEqual(g.groups.map((x) => x.noteIds), [['α'], ['β', 'γ']], 'every note is somewhere');
  reply({ groups: [{ label: g.groups[1].label, summary: '', noteIds: ['α', 'β'] }], insight: '' });
  assert.equal((await group()).groups.length, 1, 'one group for the rest, not two');
  reply({ sections: [{ points: ['V = I R'] }], practice: [], keyTerms: [], takeaways: [] });
  allGreek(await greek(() => generateLessonHandout({ pages: [{ title: 'α', texts: ['β'], formulas: [] }] } as unknown as Parameters<typeof generateLessonHandout>[0])));
  reply({ latex: 'V = I R', label: '' });
  allGreek(await greek(() => beautifyBoardSelection({ extractedText: 'V=IR' })));
  reply({ blocks: [], slides: [{ bullets: ['Ένα'] }], followUps: [] });
  allGreek(await greek(() => runTeachingCopilot({ mode: 'outline' } as Parameters<typeof runTeachingCopilot>[0])));
});

const lesson = {
  code: 'GAPS01', title: 'Ορμή', subject: 'Φυσική', createdAt: 1, sessionMode: 'class', language: 'el', currentPageId: 'p1',
  pages: ['Διαφάνεια 1', 'Κρούσεις'].map((title, i) => ({ id: `p${i}`, title, background: 'dots', elements: [], createdAt: 1 })), transcript: [],
  intelligence: { updatedAt: 1, providerUsed: 'test', spottedQuestions: [], blindSpots: [], topicConfusion: [], examSignals: [], backgroundNotes: [], studentClarifications: [] }, artifacts: [], confusionPins: [], questions: [], students: [], sources: [], snapshots: [],
} as unknown as RoomState;
const recap = () => greek(() => generateSessionRecapAndHomework({ room: lesson, quizResults: {} }));

test('homework in a Greek class: in Greek, with an id for each question', async () => {
  const q = { id: 'q1', prompt: 'Πόση είναι η ορμή;', topic: 'Ορμή', type: 'mcq', options: ['1', '2'], correctIndex: 0, sampleAnswer: '1', answer: '', rubric: [], hint: '' };
  reply({ summary: '', tutorRecommendation: '', questions: [q, { ...q, correctIndex: 1 }] });
  const r = await recap();
  assert.equal(new Set(r.homework.questions.map((x) => x.id)).size, 2);
  assert.deepEqual(r.homework.focusTopics, ['Κρούσεις'], 'the number of a slide is not a topic');
  allGreek([r.homework.title, r.homework.questions, r.recap.summary, r.recap.tutorRecommendation]);
});

test('without questions from Lumina a real class gets no ready-made homework', async () => {
  const env = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    for (const questions of [[], undefined, [{ type: 'mcq', prompt: 'Τι;', options: ['1'], correctIndex: 4 }]]) {
      reply({ summary: 'Καλό μάθημα.', tutorRecommendation: 'Λύστε.', questions });
      await assert.rejects(recap(), /write the recap/);
    }
    assert.equal(luminaDb.listHomeworkByRoomsOrCourse(['GAPS01']).filter((h) => h.questions.length !== 2).length, 0, 'nothing half-made was kept');
  } finally {
    if (env === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = env;
  }
});

test('a new slide in a Greek class has a Greek name', () => {
  for (const [language, name] of [['el', 'Διαφάνεια 2'], ['en', 'Slide 2']] as const) {
    const room = rooms.getRoom(rooms.createRoom({ title: 'Ορμή', subject: 'Φυσική', language }).room.code)!;
    while (room.pages.length > 1) room.pages.pop();
    assert.equal(rooms.addPage(room.code)!.title, name);
  }
});

test('all the notes a student sees are translated, not the first few', async () => {
  const many = <T>(count: number, one: (id: string) => T) => Array.from({ length: count }, (_, i) => one(`n${i}`));
  const intelligence: ClassroomIntelligence = {
    updatedAt: 1, providerUsed: 'test', spottedQuestions: [], blindSpots: [], topicConfusion: [],
    examSignals: many(8, (id) => ({ id, quote: 'α', concept: 'β', importance: 'high' as const, timestamp: 1 })),
    backgroundNotes: many(5, (id) => ({ id, topic: 'α', summary: 'β', bullets: ['γ'], timestamp: 1 })),
    studentClarifications: many(12, (id) => ({ id, topic: 'α', beforeConfusion: 'β', nowClear: 'γ', examRelevance: false, timestamp: 1 })),
  };
  setJsonAIForTests((p) => {
    const given = JSON.parse(p.userPrompt) as Record<string, Array<Record<string, unknown>>>;
    const es = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'id' ? v : Array.isArray(v) ? ['es'] : 'es']));
    return { raw: Object.fromEntries(Object.entries(given).map(([k, v]) => [k, v.map(es)])), providerUsed: 'test' };
  });
  const out = await translateClassroomIntelligence({ intelligence, language: 'es', original: 'el' });
  assert.deepEqual(words([out.examSignals.map((x) => [x.quote, x.concept]), out.backgroundNotes, out.studentClarifications]).filter((w) => w !== 'es' && w !== 'high'), []);
});

test('a preference sent empty or with the wrong type changes nothing', () => {
  const base = { quizLength: 7, quizDelivery: 'screen', noteStyle: 'detailed', useMemory: false } as const;
  for (const quizLength of [null, true, '', [], [4], {}, NaN, 'πέντε']) assert.equal(normalizePrefs({ quizLength }, base).quizLength, 7, JSON.stringify(quizLength));
  for (const raw of [null, 7, [], 'x']) assert.deepEqual(normalizePrefs(raw, base), base);
  assert.deepEqual([4, 99, 1, '6'].map((quizLength) => normalizePrefs({ quizLength }, base).quizLength), [4, 10, 3, 6]);
});
