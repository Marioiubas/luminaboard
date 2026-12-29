/** The form a reply is held to must be the one its prompt describes, and what fits it must be read. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AIUnavailableError, runWithAIContext } from '../server/aiContext';
import { generateAIArtifact } from '../server/ai/aiService';
import { generateWithAnthropic } from '../server/ai/anthropicClient';
import { beautifyBoardSelection } from '../server/ai/beautifierEngine';
import { clusterStickyNotes } from '../server/ai/clusterEngine';
import { runTeachingCopilot } from '../server/ai/copilotEngine';
import { generateLessonHandout } from '../server/ai/handoutEngine';
import { learnFromLesson } from '../server/ai/lessonMemoryEngine';
import { analyzeClassroomAudioAndState } from '../server/ai/listenerEngine';
import { generateNoteOps } from '../server/ai/liveNotesEngine';
import { generateSessionRecapAndHomework } from '../server/ai/recapEngine';
import { buildSmartLessonFromSource } from '../server/ai/sourceImporter';
import { explainStudyConcept, generateStudyAssessment, generateStudyFlashcards, gradeHandwrittenSteps } from '../server/ai/studyLabEngine';
import { translateClassroomIntelligence } from '../server/ai/translatorEngine';
import { askSocraticTutor } from '../server/ai/tutorEngine';
import { giveHint, lessonSummary, similarExercise, solveSteps } from '../server/ai/voiceToolEngines';
import type { ClassroomIntelligence, RoomState, StudySpace, VoiceAction } from '../shared/types';
import { essayRemarks } from '../server/ai/essayEngine';
import { visualise } from '../server/ai/boardWriter';
import { writeFormula } from '../server/ai/formulaEngine';
import { readHandwriting } from '../server/ai/handwritingReader';
import type { JsonSchema } from '../server/ai/jsonSchema';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { generateQuickTest } from '../server/ai/quickTestEngine';
import { readPhoto } from '../server/ai/workReader';

afterEach(() => setJsonAIForTests(null));

const names = (s: JsonSchema): string[] => ('anyOf' in s ? s.anyOf.flatMap(names) : s.type === 'array' ? names(s.items) : s.type === 'object' ? Object.entries(s.properties).flatMap(([k, v]) => [k, ...names(v)]) : []);
/** Every object lists all its fields as required and allows no other: the API refuses it otherwise. */
const whole = (s: JsonSchema): boolean => ('anyOf' in s ? s.anyOf.every(whole) : s.type === 'array' ? whole(s.items) : s.type !== 'object' || (s.additionalProperties === false && s.required.join() === Object.keys(s.properties).join() && Object.values(s.properties).every(whole)));

const options = (s: JsonSchema): number => ('anyOf' in s ? s.anyOf.reduce((n, x) => n + options(x), 0) : s.type === 'array' ? options(s.items) : s.type === 'object' ? Object.values(s.properties).reduce((n, x) => n + options(x), Object.keys(s.properties).length - s.required.length) : 0);

const ANSWER = 'Η τεχνολογία βοηθά τους νέους να μαθαίνουν, όμως πολλές ώρες στην οθόνη τους απομακρύνουν από τους φίλους τους και από το διάβασμα κάθε μέρα.';
/** A whole question, longer than 160 characters: it used to stop in the middle of a word. */
const ASKS_BACK = 'Δεν είμαι βέβαιη ποιον τύπο εννοείτε. Μπορείτε να μου πείτε το θέμα ή το μέγεθος (π.χ. ηλεκτρική αντίσταση, ισχύ, νόμο του Ohm), ώστε να γράψω τον σωστό τύπο στον πίνακα;';
const step = { kind: 'solve_steps', text: 'Ένα κεφάλαιο διπλασιάζεται κάθε χρόνο. Σε πόσα χρόνια οκταπλασιάζεται;' } as unknown as VoiceAction;
const intelligence: ClassroomIntelligence = {
  updatedAt: 1, providerUsed: 'test', spottedQuestions: [], blindSpots: [], topicConfusion: [],
  examSignals: [{ id: 'ex1', quote: 'Πέφτει στο διαγώνισμα', concept: 'Νόμος του Ohm', importance: 'critical', timestamp: 7 }, { id: 'ex2', quote: 'Προσέξτε', concept: 'Ισχύς', importance: 'high', timestamp: 8 }],
  backgroundNotes: [{ id: 'bn1', topic: 'Ohm', summary: 'V = I R', bullets: ['Η R είναι σταθερή'], timestamp: 9 }],
  studentClarifications: [{ id: 'sc1', topic: 'Σειρά', beforeConfusion: 'Χάνεται ρεύμα', nowClear: 'Είναι ίδιο', examRelevance: true, timestamp: 10 }],
};
const room = {
  code: 'FORMS1', title: 'Ο νόμος του Ohm', subject: 'Φυσική', createdAt: 1, sessionMode: 'class', language: 'el', currentPageId: 'p1',
  pages: [{ id: 'p1', title: 'Ohm', background: 'dots', elements: [], createdAt: 1 }], transcript: [{ id: 't1', speaker: 'teacher', text: 'V = I R', timestamp: 1, tags: [] }],
  intelligence, artifacts: [], confusionPins: [], questions: [], students: [], sources: [], snapshots: [],
} as unknown as RoomState;
const space = { id: 's1', title: 'Ohm', subject: 'Φυσική', pages: [], currentPageId: '', importedNotes: [], gaps: [], assessments: [], visualizations: [], pinnedWidgets: [], tutorMessages: [] } as unknown as StudySpace;
const choice = { id: 'q1', type: 'mcq', prompt: 'Πόσο είναι το ρεύμα;', options: ['3 A', '4 A', '12 A', '48 A'], correctIndex: 0, explanation: 'I = V/R' };
const rubric = [{ describe: 'Λέει ότι το φορτίο διατηρείται', points: 1, anyOf: ['διατηρείται', 'δεν χάνεται'] }];
const right = (q: any) => q.options[q.correctIndex];
const recap = () => generateSessionRecapAndHomework({ room, quizResults: {} });
const source = () => buildSmartLessonFromSource({ kind: 'excerpt', title: 'Ohm', rawText: 'V = I R', includeQuiz: true });
const paper = () => generateStudyAssessment({ space, mode: 'practice_test', difficulty: 'standard' });
const listen = () => analyzeClassroomAudioAndState({ room, quizResults: {} });
const cards = () => generateStudyFlashcards({ space });
const explain = () => explainStudyConcept({ space, question: 'Γιατί;', style: 'socratic' });
const steps = () => gradeHandwrittenSteps({ space, extractedText: 'x^2 = 4', language: 'el' });
const graded = (firstDivergenceStep: number, status: string) => ({ summary: 'Ωραία.', firstDivergenceStep, overallStatus: status === 'correct' ? 'correct' : 'needs_fix', steps: [{ stepNumber: 1, studentWork: 'x^2 = 4', status, feedback: 'Εντάξει.', hint: '' }], nextHint: '', detectedGapTopic: '' });

const FORMS: Array<[string, () => Promise<unknown>, Record<string, unknown>, (out: any) => void]> = [
  ['work', () => readPhoto(Buffer.from('x'), 'work'), { lines: [{ text: 'x^2 = 4', unsure: false }, { text: 'x = 2', unsure: true }] }, (o) => assert.deepEqual(o, [{ text: 'x^2 = 4' }, { text: 'x = 2', unsure: true }])],
  ['page', () => readPhoto(Buffer.from('x'), 'page'), { lines: [] }, (o) => assert.deepEqual(o, [])],
  ['handwriting', () => readHandwriting('ROOM', 'p1', 'k1', 'data:image/png;base64,eA=='), { items: [{ where: 'top-left', text: '$F = m\\cdot a$' }] }, (o) => assert.deepEqual(o.items, [{ where: 'top-left', text: '$F = m\\cdot a$' }])],
  ['formula', () => writeFormula({ request: 'ο τύπος που δίνει το μήκος του τόξου μιας καμπύλης' }), { latex: '\\ell = \\alpha R', label: 'Μήκος τόξου', reply: '' }, (o) => assert.deepEqual([o.latex, o.label, o.reply, o.source], ['\\ell = \\alpha R', 'Μήκος τόξου', undefined, 'ai'])],
  ['picture', () => visualise({ kind: 'visualise', text: 'ένας άνθρωπος που τραβάει ένα έλκηθρο' }, room), { title: 'Έλκηθρο', panels: [{ title: '', caption: 'Ο άνθρωπος τραβάει το έλκηθρο.', parts: [
    { kind: 'cart', x: 30, y: 50, w: 0, h: 0, text: '', color: 'usual' }, { kind: 'person', x: 75, y: 44, w: 12, h: 0, text: '', color: 'blue' },
    { kind: 'arrow', x: 42, y: 48, x2: 66, y2: 44, bend: [54, 40], text: '$F$', color: 'red', dashed: false }, { kind: 'thermometer', x: 90, y: 20, w: 0, h: 0, level: 40, text: '', color: 'usual' },
    { kind: 'cycle', steps: [] },
    { kind: 'graph', x: 50, y: 20, w: 40, h: 30, expr: 'x^2', expr2: '', tangentAt: '', from: '', to: '', text: '', color: 'usual' },
  ] }], reply: '' }, (o) => {
    const [cart, person, arrow, warm, graph] = o.diagram.spec.panels[0].parts;
    assert.deepEqual([cart.w, cart.color, person.w, person.h, person.color], [undefined, undefined, 12, undefined, 'blue'], '0 and usual say nothing');
    assert.deepEqual([arrow.bendX, arrow.bendY, warm.level, graph.w, graph.tangentAt, graph.from], [54, 40, 0.4, 40, undefined, undefined]);
  }],
  ['formula not known', () => writeFormula({ request: 'ο τύπος που δίνει το μήκος του τόξου μιας καμπύλης' }), { latex: '', label: '', reply: ASKS_BACK }, (o) => assert.deepEqual([o.latex, o.reply], ['', ASKS_BACK])],
  ['quick test', () => generateQuickTest({ notes: 'Η ορμή είναι p = m·υ.', slideText: '', transcript: '', questionCount: 1 } as Parameters<typeof generateQuickTest>[0]), { title: 'Ορμή', questions: [{ prompt: 'Τι είναι η ορμή;', topic: 'Ορμή', options: ['mυ', 'ma', 'mg', 'Fs'], correctIndex: 0, explanation: 'p = m·υ' }] }, (o) => { const q = o.questions[0]; assert.equal(q.options[q.correctIndex], 'mυ'); }],
  ['essay', () => essayRemarks({ ask: 'Πώς επηρεάζει η τεχνολογία τους νέους;', criteria: ['Θέση'], answer: ANSWER }), { remarks: [{ criterion: 'quality', kind: 'fix', quote: 'πολλές ώρες στην οθόνη', note: 'Πόσες ώρες εννοείτε; Δώστε ένα παράδειγμα.' }] }, (o) => assert.equal(o.length, 1)],
  ['solution', () => solveSteps(step), { latex: 'x = 1', label: 'Λύση', reply: '' }, (o) => assert.deepEqual([o.kind, o.latex], ['write_formula', 'x = 1'])],
  ['solution asks back', () => solveSteps(step), { latex: '', label: '', reply: ASKS_BACK }, (o) => assert.deepEqual([o.kind, o.reply], ['none', ASKS_BACK])],
  ['exercise', () => similarExercise(step), { latex: '3x^2 = 12', label: 'Άσκηση', answer: 'x = ±2', reply: '' }, (o) => assert.deepEqual([o.latex, o.teacherNote], ['3x^2 = 12', 'x = ±2'])],
  ['hint', () => giveHint(step), { latex: '\\Delta = 1', label: 'Υπόδειξη', reply: '' }, (o) => assert.equal(o.latex, '\\Delta = 1')],
  ['lesson summary', () => lessonSummary(step, room), { title: 'Σύνοψη', points: ['V = I R'], reply: '' }, (o) => assert.deepEqual(o.map((x: any) => x.kind), ['new_slide', 'write_on_board'])],
  ['live notes', () => generateNoteOps({ doc: { title: '', sections: [] }, newSpeech: 'V = I R', earlierSpeech: '', slideTitle: '' } as unknown as Parameters<typeof generateNoteOps>[0]), { ops: [{ op: 'set_title', title: 'Ohm' }, { op: 'add_section', heading: 'Νόμος' }, { op: 'add_point', section: 1, text: 'V = I R' }, { op: 'add_formula', section: 1, latex: 'V = I R' }, { op: 'edit_point', section: 1, point: 1, text: 'V = R I' }, { op: 'rename_section', section: 1, heading: 'Ο νόμος' }] }, (o) => assert.equal(o.ops.length, 6)],
  ['lesson memory', () => learnFromLesson({ notes: 'V = I R', transcript: '' } as Parameters<typeof learnFromLesson>[0], {}), { summary: 'Ο νόμος του Ohm.', terms: ['Αντίσταση: V / I'], misconceptions: [] }, (o) => assert.ok(o)],
  ['groups of notes', () => clusterStickyNotes({ notes: [{ id: 'a', text: 'x' }, { id: 'b', text: 'y' }] } as Parameters<typeof clusterStickyNotes>[0]), { groups: [{ label: 'Ρεύμα', summary: 'Για το ρεύμα.', noteIds: ['a', 'b'] }], insight: 'Το ρεύμα.' }, (o) => assert.deepEqual(o.groups[0].noteIds, ['a', 'b'])],
  ['handout', () => generateLessonHandout({ pages: [{ title: 'Ohm', texts: ['V = I R'], formulas: [] }] } as unknown as Parameters<typeof generateLessonHandout>[0]), { title: 'Ohm', overview: 'Ο νόμος.', sections: [{ heading: 'Νόμος', points: ['V = I R'], formulas: ['V = I R'] }], keyTerms: [{ term: 'R', definition: 'Αντίσταση' }], practice: [{ question: 'I;', answer: '3 A' }], takeaways: ['V = I R'] }, (o) => assert.equal(o.practice.length, 1)],
  ['class tutor', () => askSocraticTutor({ question: 'Γιατί;', room }), { reply: 'Σκέψου το φορτίο.', guidingQuestion: 'Πού πάει;' }, (o) => assert.equal(o.guidingQuestion, 'Πού πάει;')],
  ['class tutor with files', () => askSocraticTutor({ question: 'Γιατί;', room, passages: [{ title: 'Σημειώσεις', page: 2, kind: 'pdf', text: 'V = I R' }] as unknown as NonNullable<Parameters<typeof askSocraticTutor>[0]['passages']> }), { reply: 'Σκέψου.', guidingQuestion: 'Πού;', used: [1] }, (o) => assert.equal(o.sources.length, 1)],
  ['tidy writing', () => beautifyBoardSelection({ extractedText: 'V=IR' }), { latex: 'V = I R', label: 'Ohm' }, (o) => assert.equal(o.latex, 'V = I R')],
  ['copilot', () => runTeachingCopilot({ mode: 'outline' } as Parameters<typeof runTeachingCopilot>[0]), { title: 'Ohm', blocks: [{ type: 'math', content: 'V = I R' }], slides: [{ title: 'Ohm', bullets: ['V = I R'], formula: '' }], followUps: ['Κι άλλο'] }, (o) => assert.deepEqual([o.blocks.length, o.slides.length, o.slides[0].formula], [1, 1, undefined])],
  ['quiz', () => generateAIArtifact({ action: 'quiz' } as Parameters<typeof generateAIArtifact>[0]), { title: 'Ohm', sourceSummary: 'Ohm', questions: [choice] }, (o) => assert.equal(right(o.questions[0]), '3 A')],
  ['notes', () => generateAIArtifact({ action: 'notes' } as Parameters<typeof generateAIArtifact>[0]), { title: 'Ohm', summary: 'Ohm', keyPoints: ['V = I R'], formulas: ['V = I R'], flashcards: [{ id: 'f1', front: 'R;', back: 'V / I', tag: 'Ohm' }] }, (o) => assert.equal(o.flashcards.length, 1)],
  ['animation', () => generateAIArtifact({ action: 'animation' } as Parameters<typeof generateAIArtifact>[0]), { title: 'Ohm', description: 'Ohm', learningGoals: ['Ohm'], interactionHints: ['Σύρε'], htmlCode: `<!doctype html><html><body><script>${'let x = 1; '.repeat(40)}</script></body></html>` }, (o) => assert.match(o.htmlCode, /doctype/)],
  ['class picture', listen, { backgroundNotes: [{ id: 'b', topic: 'Ohm', summary: 'Ohm', bullets: ['V'] }], examSignals: [{ id: 'e', quote: 'πέφτει', concept: 'Ohm', importance: 'critical' }], spottedQuestions: [{ id: 'q', question: 'Γιατί;', topic: 'Ohm', source: 'audio', status: 'open', suggestedAnswer: '' }], blindSpots: [{ id: 's', title: 'Σειρά', detail: 'Μπερδεύονται', severity: 'high', relatedTopic: 'Ohm', suggestedAction: 'quiz' }], topicConfusion: [{ topic: 'Σειρά', confusionCount: 2, resolvedCount: 0, topMisconception: 'Χάνεται', clarificationNote: 'Όχι' }], studentClarifications: [{ id: 'c', topic: 'Σειρά', beforeConfusion: 'α', nowClear: 'β', examRelevance: false }] }, (o) => assert.deepEqual([o.examSignals[0].importance, o.spottedQuestions[0].suggestedAnswer, o.blindSpots.length, o.studentClarifications[0].examRelevance], ['critical', undefined, 1, false])],
  ['recap', recap, { summary: 'Ο νόμος του Ohm.', tutorRecommendation: 'Λύσε δύο ασκήσεις.', questions: [{ id: 'h1', type: 'mcq', prompt: choice.prompt, options: choice.options, correctIndex: 0, topic: 'Ohm', sampleAnswer: '3 A', answer: '', rubric: [], hint: 'V/R' }, { id: 'h2', prompt: 'Γιατί δεν χάνεται;', topic: 'Σειρά', type: 'short', options: [], correctIndex: 0, sampleAnswer: 'Το φορτίο διατηρείται.', answer: '', rubric, hint: 'Φορτίο' }] }, (o) => { const [a, b] = o.homework.questions; assert.equal(right(a), '3 A'); assert.deepEqual([a.rubric, b.type, b.options, b.answer, b.rubric.length], [undefined, 'short', undefined, undefined, 1]); }],
  ['reading', source, { summary: 'Ohm', keyConcepts: ['Ohm'], formulas: ['V = I R'], slides: [{ title: 'Ohm', bullets: ['V = I R'], latexFormula: '', discussionPrompt: 'Γιατί;' }], quizQuestions: [choice] }, (o) => assert.deepEqual([o.pages.length, right(o.quizArtifact.questions[0])], [1, '3 A'])],
  ['practice test', paper, { title: 'Ohm', questions: [{ ...choice, topic: 'Ohm', sampleAnswer: '3 A', answer: '', rubric: [], hint: 'V/R', points: 2 }, { id: 'q2', topic: 'Σειρά', type: 'short', prompt: 'Γιατί;', options: [], correctIndex: 0, sampleAnswer: 'Διατηρείται.', answer: '', rubric, explanation: 'Φορτίο.', hint: '', points: 2 }] }, (o) => { const [a, b] = o.questions; assert.deepEqual([right(a), a.rubric, a.answer], ['3 A', undefined, undefined]); assert.deepEqual([b.type, b.options, b.rubric.length, b.hint], ['short', undefined, 1, undefined]); }],
  ['explanation', explain, { reply: 'Σκέψου το υλικό.', citedNotes: ['V = I R'], suggestedAction: 'gap' }, (o) => assert.equal(o.suggestedAction, 'gap')],
  ['cards', cards, { flashcards: [{ topic: 'Ohm', front: 'Τι λέει ο νόμος;', back: 'V = I R', hint: '' }] }, (o) => assert.deepEqual([o.flashcards.length, o.flashcards[0].hint], [1, undefined])],
  ['steps, all right', steps, graded(0, 'correct'), (o) => assert.deepEqual([o.firstWrongStep, o.firstDoubtStep], [null, null])],
  ['steps, one wrong', steps, graded(1, 'error'), (o) => assert.deepEqual([o.firstWrongStep, o.firstDoubtStep], [null, 1])],
  ['translation', () => translateClassroomIntelligence({ intelligence, language: 'es', original: 'el', anthropicKey: 'own' }), { examSignals: [{ id: 'ex2', quote: 'Atención', concept: '' }, { id: 'ex1', quote: 'Entra en el examen', concept: 'Ley de Ohm' }], backgroundNotes: [], studentClarifications: [{ id: 'sc1', topic: 'Serie', beforeConfusion: 'Se pierde', nowClear: 'Es igual' }] }, (o) => {
    assert.deepEqual(o.examSignals, [{ id: 'ex1', quote: 'Entra en el examen', concept: 'Ley de Ohm', importance: 'critical', timestamp: 7 }, { id: 'ex2', quote: 'Atención', concept: 'Ισχύς', importance: 'high', timestamp: 8 }]);
    assert.deepEqual([o.backgroundNotes, o.studentClarifications[0].nowClear, o.studentClarifications[0].examRelevance], [intelligence.backgroundNotes, 'Es igual', true]);
  }],
];

for (const [name, ask, raw, check] of FORMS) {
  test(`the form of a reply is the one its prompt asks for: ${name}`, async () => {
    let asked: { schema?: JsonSchema; systemPrompt: string } | undefined;
    setJsonAIForTests((p) => { asked = p; return { raw, providerUsed: 'test' }; });
    check(await ask());
    assert.ok(asked?.schema && whole(asked.schema));
    assert.ok(options(asked.schema) === 0, 'optional fields make a form too complex for the API');
    const inPrompt = new Set([...asked.systemPrompt.matchAll(/"([a-zA-Z][a-zA-Z0-9]*)"\s*:/g)].map((m) => m[1]));
    assert.deepEqual([...inPrompt].sort(), [...new Set(names(asked.schema))].sort());
    const filled = (r: unknown): string[] => (Array.isArray(r) ? r.flatMap(filled) : r && typeof r === 'object' ? Object.entries(r).flatMap(([k, v]) => [k, ...filled(v)]) : []);
    assert.ok(filled(raw).every((k) => inPrompt.has(k)));
  });
}

/** In a real class the student must hear that it failed, not get an English test that nobody wrote. */
test('nothing ready-made is shown as Lumina’s when the AI fails', async () => {
  const env = process.env.NODE_ENV, demo = process.env.LUMINA_DEMO_CONTENT;
  process.env.NODE_ENV = 'production';
  delete process.env.LUMINA_DEMO_CONTENT;
  try {
    for (const [name, ask] of Object.entries({ recap, source, paper, listen, cards, explain })) {
      setJsonAIForTests(() => { throw new Error('cut off'); });
      await assert.rejects(ask, AIUnavailableError, `${name}: it failed`);
      setJsonAIForTests(() => null);
      await assert.rejects(ask, AIUnavailableError, `${name}: no AI`);
    }
    setJsonAIForTests(() => ({ raw: { title: 'Ohm', questions: [] }, providerUsed: 'test' }));
    await assert.rejects(paper, AIUnavailableError, 'a test without questions');
  } finally {
    if (env === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = env;
    if (demo !== undefined) process.env.LUMINA_DEMO_CONTENT = demo;
  }
});

const inClass = <T>(fn: () => T): T => runWithAIContext({ schoolKey: 'room:X', schoolLabel: 'x', demo: false, language: 'el' }, fn);

test('a class asks for one translation once, and not in the words of a Greek class', async () => {
  const { currentAIContext } = await import('../server/aiContext');
  const asked: Array<string | undefined> = [];
  let fail = true;
  setJsonAIForTests(async () => {
    asked.push(currentAIContext()?.language);
    if (fail) throw new Error('no');
    return { raw: { examSignals: [{ id: 'ex1', quote: 'Entra', concept: 'Ohm' }] }, providerUsed: 'test' };
  });
  const to = (language: 'es' | 'el' | 'en') => inClass(() => translateClassroomIntelligence({ intelligence, language, original: 'el' }));
  await to('es');
  assert.equal(asked.length, 1);
  fail = false;
  const all = await Promise.all([to('es'), to('es'), to('es')]);
  assert.equal(asked.length, 2, 'a failure is not remembered, an answer is');
  assert.ok(all.every((x) => x.examSignals[0].quote === 'Entra'));
  assert.deepEqual(asked, ['en', 'en'], 'without the rule "every word in Greek"');
  assert.equal(await to('el'), intelligence, 'the class is in Greek already');
  await to('en');
  assert.equal(asked.length, 3, 'English is a translation too, in a Greek class');
});

test('the class tutor answers in the language of the class, unless the student chose another', async () => {
  const { currentAIContext } = await import('../server/aiContext');
  const asked: string[] = [];
  setJsonAIForTests((p) => { asked.push(`${/Respond in ([^.]+)\./.exec(p.systemPrompt)?.[1]} / ${currentAIContext()?.language}`); return { raw: { reply: 'α', guidingQuestion: 'β' }, providerUsed: 'test' }; });
  for (const language of [undefined, 'es', 'en', 'toString'] as Array<'es' | 'en' | undefined>) await inClass(() => askSocraticTutor({ question: 'Γιατί;', room, language }));
  assert.deepEqual(asked, ['Ελληνικά (Greek) / el', 'Español (Spanish) / en', 'English / en', 'Ελληνικά (Greek) / el']);
});

test('a model that thinks has room for its answer too', async () => {
  const real = globalThis.fetch;
  const limits: number[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    limits.push(JSON.parse(String(init.body)).max_tokens);
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"a":1}' }], stop_reason: 'end_turn' }), { headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    const ask = (model: string, fast: boolean) => generateWithAnthropic({ apiKey: 'k', model, systemPrompt: 's', userPrompt: 'u', maxTokens: 1000, fast });
    await ask('claude-haiku-5-5', false);
    await ask('claude-haiku-5-5', true);
    await ask('claude-opus-5-5', true);
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(limits, [16384, 1350, 16384]);
});
