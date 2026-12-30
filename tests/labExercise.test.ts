import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction, interpretVoiceCommand, finishVoiceSteps, questionFirst } from '../server/ai/voiceCommandEngine';
import { particular, solutionBlocks, writeExercise } from '../server/ai/labExercise';
import { englishWords, writeNotes, wrongLines } from '../server/ai/boardWriter';
import { aboutOpenLab } from '../server/ai/labWords';
import { findLab } from '../shared/lab/catalog';
import { runWithAIContext } from '../server/aiContext';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { exercise, templatesOf } from '../shared/lab/exercises';
import { LABS_WITH_EXERCISES } from '../shared/lab/exerciseLabs';
import type { VoiceAction } from '../shared/types';
import { asOneColumn, writesOnly } from '../client/src/utils/voiceBoard';
import { stressRoom } from './benchmarks/stressIntents';

const TITLE = 'Κεκλιμένο επίπεδο και τριβή';
const NOW = { m: 2, angle: 20, mus: 0.5, muk: 0.4, parts: true, playing: false, t: 0 };
const at = (language: string, lab: string | null = 'incline', texts: string[] = []) => ({
  ...stressRoom(), language, scoreboard: undefined, currentPageId: 'p', artifactSyncStates: {},
  pages: [{ id: 'p', title: '', background: 'white', elements: texts.map((text, i) => ({ id: `e${i}`, kind: 'text', x: 0, y: i * 60, text, fontSize: 20, color: '', createdAt: i })) }],
  pinnedWidgets: lab ? [{ id: 'w', pageId: 'p', artifactId: `lab:${lab}`, widgetKind: `lab:${lab}` }] : [],
}) as never;
const texts = (a: VoiceAction) => a.notes!.blocks.map((b) => b.content);

test('an exercise "about the experiment" is one of its own, asked in many ways', () => {
  for (const [t, language, act, n] of [
    ['γράψε μια λυμένη άσκηση για το πείραμα', 'el', 'write_solved_exercise'], ['γράψε μια άσκηση για το πείραμα', 'el', 'write_exercise'], ['γράψε τρεις ασκήσεις για το πείραμα', 'el', 'write_exercise', 3],
    ['βάλε μας μια άσκηση με τη λύση της για το πείραμα', 'el', 'write_solved_exercise'], ['γράψε άλλη μια άσκηση', 'el', 'write_exercise'], ['γράψε ένα λυμένο παράδειγμα για το πείραμα', 'el', 'write_solved_exercise'],
    ['write a solved exercise about the experiment', 'en', 'write_solved_exercise'], ['give me two problems about this experiment', 'en', 'write_exercise', 2],
  ] as const) assert.deepEqual(instantAction(t, at(language), {}).action, { kind: 'run_experiment', act, ...(n ? { questionCount: n } : {}) }, t);
  // A topic or a wish of its own, homework, an example of anything, no experiment, an experiment without exercises: not ours.
  for (const [t, language] of [['γράψε μια άσκηση για τις παραγώγους', 'el'], ['γράψε μια δύσκολη άσκηση για το πείραμα', 'el'], ['γράψε ένα παράδειγμα', 'el'], ['γράψε την άσκηση 3 σελίδα 45', 'el'], ['write exercise 3', 'en'], ['write an exercise with friction about the experiment', 'en']] as const)
    assert.notEqual(instantAction(t, at(language), {}).action?.kind, 'run_experiment', t);
  assert.notEqual(instantAction('γράψε μια άσκηση για το πείραμα', at('el', null), {}).action?.kind, 'run_experiment');
  assert.notEqual(instantAction('γράψε μια άσκηση για το πείραμα', at('el', 'transform'), {}).action?.kind, 'run_experiment');
});

test('a solved exercise has the numbers the experiment stands at, and its solution follows it', () => {
  const act = (a: string, more = {}): VoiceAction => ({ kind: 'run_experiment', act: a as never, ...more });
  const solved = writeExercise(act('write_solved_exercise'), at('el'), { title: TITLE, now: NOW });
  assert.match(texts(solved)[0], /2 kg.*20°.*0,5/s);
  assert.equal(texts(solved).at(-1), 'Απάντηση: 6,84 N');
  assert.equal(solved.notes!.from, 'solution');
  // It stands on the slide: the next one is another, not nothing.
  assert.notEqual(texts(writeExercise(act('write_solved_exercise'), at('el', 'incline', [texts(solved)[0]]), { title: TITLE, now: NOW }))[0], texts(solved)[0]);
  // Only the question, and the solution when it is asked for, also when the board broke its lines.
  const asked = writeExercise(act('write_exercise', { questionCount: 3 }), at('el'));
  assert.equal(texts(asked).length, 3);
  assert.ok(texts(asked).every((t, i) => t.startsWith(`${i + 1}. `)) && new Set(texts(asked)).size === 3 && !/Απάντηση/.test(texts(asked).join()));
  const board = at('el', 'incline', texts(asked).map((t) => t.replace(/(.{30}\S*) /g, '$1\n')));
  assert.deepEqual(instantAction('γράψε τις λύσεις', board, {}).action, act('write_solution'));
  const how = writeExercise(act('write_solution'), board);
  assert.equal(texts(how).filter((t) => /^Απάντηση: /.test(t)).length, 3);
  // Solved already: nothing left to solve.
  assert.equal(instantAction('γράψε τις λύσεις', at('el', 'incline', [...texts(asked), ...texts(how)]), {}).action?.kind === 'run_experiment', false);
});

test('every experiment with exercises: readable in both languages, nothing raw', () => {
  let s = 7;
  const spin = () => (s = (s * 7919 + 13) % 99999);
  for (const lab of LABS_WITH_EXERCISES) for (const language of ['el', 'en']) for (let i = 0; i < 3; i++) {
    const a = writeExercise({ kind: 'run_experiment', act: 'write_solved_exercise' }, at(language, lab), undefined, spin);
    if (lab === 'transform') { assert.equal(a.kind, 'write_notes'); assert.ok(!a.notes && a.text); continue; }
    assert.ok(a.notes && a.notes.blocks.length >= 4, `${lab} ${language}`);
    for (const b of a.notes.blocks) if (b.type !== 'math') assert.doesNotMatch(b.content, /[\\{}$_^]|Kbefore/, `${lab} ${language}: ${b.content}`);
  }
});

test('"draw the experiment" is a picture of the open one, never a second one over it', async () => {
  for (const [t, language] of [['σχεδίασε το πείραμα', 'el'], ['draw the experiment', 'en'], ['draw the experiment on the board', 'en']] as const)
    assert.deepEqual((await interpretVoiceCommand({ text: t, room: at(language) })).steps, [{ kind: 'run_experiment', act: 'picture_on_board' }], t);
  const finish = (steps: VoiceAction[], text: string, room = at('en')) => finishVoiceSteps(steps, { text, room }, buildVoiceContext(room, {}));
  assert.deepEqual(await finish([{ kind: 'open_lab', lab: 'incline' }], 'draw the inclined plane experiment here for them'), [{ kind: 'run_experiment', act: 'picture_on_board' }]);
  assert.equal((await finish([{ kind: 'open_lab', lab: 'incline' }], 'open the inclined plane experiment'))[0].kind, 'open_lab');
  assert.equal((await interpretVoiceCommand({ text: 'σχεδίασε το πείραμα', room: at('el', null) })).steps[0].kind, 'none');
});

test('the exercise comes before its solution', () => {
  const f: VoiceAction = { kind: 'write_formula', latex: 'a = 5' }, ask: VoiceAction = { kind: 'write_on_board', text: 'Exercise: A body slides.' }, more: VoiceAction = { kind: 'write_on_board', text: 'So it slides.' };
  assert.deepEqual(questionFirst([f, more, ask]), [ask, f, more]);
  assert.deepEqual(questionFirst([ask, f]), [ask, f]);
  const two: VoiceAction[] = [f, ask, { kind: 'write_on_board', text: 'Άσκηση 2: Άλλο σώμα.' }];
  assert.deepEqual(questionFirst(two), two);
});

test('"the experiment" is still the one of the slide before', async () => {
  const room = at('el', 'projectile') as unknown as { pages: Array<{ id: string; elements: unknown[] }>; currentPageId: string };
  room.pages.push({ id: 'q', elements: [] });
  room.currentPageId = 'q';
  assert.equal(instantAction('γράψε το συμπέρασμα του πειράματος', room as never, {}).action?.length, 'conclusion');
  assert.equal(instantAction('γράψε το συμπέρασμα του πειράματος', at('el', null), {}).action?.length === 'conclusion', false);
});

test('exercises named on the slide after the experiment are still its own', () => {
  const room = at('el') as unknown as { pages: Array<{ id: string; elements: unknown[] }>; currentPageId: string };
  room.pages.push({ id: 'q', elements: [] });
  room.currentPageId = 'q';
  const said = instantAction('γράψε δύο ασκήσεις για το πείραμα', room as never, {}).action;
  assert.equal(said?.act ?? said?.kind, 'write_exercise');
  const made = aboutOpenLab(said!, room as never, undefined, 'γράψε δύο ασκήσεις για το πείραμα');
  assert.equal(made.notes?.from, 'exercise');
  assert.equal(texts(made).length, 2);
  // Not named: whatever is on this slide, so not the experiment of another.
  assert.notEqual(instantAction('γράψε δύο ασκήσεις', room as never, {}).action?.act, 'write_exercise');
});

test('a wish the experiment’s own list cannot promise is not dropped', () => {
  const plain = ['γράψε μια λυμένη άσκηση για το πείραμα', 'κάνε μια άσκηση με τη λύση της', 'δώσε μας μια άσκηση με τα νούμερα του πειράματος', 'μια άσκηση χωρίς τη λύση', 'write a problem with its full solution', 'an exercise with the numbers of the experiment'];
  const wish = ['γράψε μια πιο δύσκολη λυμένη άσκηση με τριβή για το πείραμα', 'μια άσκηση όπου το σώμα ανεβαίνει', 'γράψε μια εύκολη άσκηση', 'write a harder solved exercise about the experiment with two bodies', 'an exam problem about it'];
  for (const t of plain) assert.equal(particular(t), false, t);
  for (const t of wish) assert.equal(particular(t), true, t);
  const act: VoiceAction = { kind: 'run_experiment', act: 'write_solved_exercise' };
  assert.equal(aboutOpenLab(act, at('el'), { title: TITLE, now: NOW }, plain[0]).notes?.from, 'solution');
  const made = aboutOpenLab(act, at('el'), { title: TITLE, now: NOW }, wish[0]);
  assert.deepEqual([made.kind, made.length, made.text, made.topic, made.notes], ['write_notes', 'solved', TITLE, wish[0], undefined]);
});

test('a harder one about the experiment does not depend on the plan of the AI', async () => {
  for (const [t, language, length, n] of [
    ['γράψε μια πιο δύσκολη λυμένη άσκηση με τριβή για το πείραμα', 'el', 'solved'], ['γράψε δύο δύσκολες ασκήσεις για το πείραμα', 'el', 'exercise', 2], ['γράψε μια δύσκολη άσκηση για το πείραμα και λύσε την', 'el', 'solved'],
    ['φτιάξε μας ένα πρόβλημα για το πείραμα όπου το σώμα ανεβαίνει', 'el', 'exercise'], ['γράψε μια δύσκολη άσκηση για το πείραμα χωρίς λύση', 'el', 'exercise'],
    ['write a harder solved exercise about the experiment with two bodies', 'en', 'solved'], ['give us three challenging problems about the experiment', 'en', 'exercise', 3],
  ] as const) {
    const a = instantAction(t, at(language), {}).action;
    assert.deepEqual([a?.kind, a?.length, a?.questionCount, a?.topic], ['write_notes', length, n, t], t);
  }
  // Another topic, a second request, no experiment: planned.
  for (const [t, lab] of [['γράψε μια δύσκολη άσκηση στα ολοκληρώματα', 'incline'], ['γράψε μια δύσκολη άσκηση για το πείραμα και σχεδίασε το σχήμα', 'incline'], ['γράψε μια δύσκολη άσκηση για το πείραμα', null]] as const) assert.notEqual(instantAction(t, at('el', lab), {}).action?.kind, 'write_notes', t);
  const prompts: string[] = [];
  let slow = 0, fails = 0;
  setJsonAIForTests(async (o: { userPrompt?: string; fast?: boolean; brief?: boolean }) => {
    prompts.push(`${o.fast} ${o.userPrompt}`);
    assert.equal(o.brief, !o.fast);
    if (fails-- > 0) throw new Error('timeout');
    return { raw: { title: 'x', reply: '', blocks: [{ type: 'heading', content: 'Άσκηση' }, { type: 'text', content: `Σώμα 4 kg με σφάλμα 10^{-5} m. ${'Δίνονται πολλά στοιχεία. '.repeat(22)}Πόση είναι η επιτάχυνσή του;` }] } } as never;
  });
  const say = () => runWithAIContext({ language: 'el' } as never, () => interpretVoiceCommand({ text: 'γράψε μια πιο δύσκολη λυμένη άσκηση με τριβή για το πείραμα', room: at('el'), onSlow: () => { slow++; } } as never));
  try {
    const made = await say();
    assert.deepEqual([made.steps.length, made.steps[0].notes?.from, slow, prompts.length], [1, 'ai', 1, 1]);
    assert.match(prompts[0], /^false [\s\S]*Exercise on the experiment: Κεκλιμένο/);
    // The question whole, its powers readable.
    assert.match(texts(made.steps[0])[0], /10⁻⁵ m\. [\s\S]*επιτάχυνσή του;$/);
    // Thinking took too long: once more, without.
    prompts.length = 0; fails = 1;
    assert.equal((await say()).steps[0].notes?.from, 'ai');
    assert.deepEqual(prompts.map((p) => p.split(' ')[0]), ['false', 'true']);
  } finally { setJsonAIForTests(null); }
});

test('an experiment that is a simulation of the studio opens on that one', async () => {
  for (const [t, language, name] of [['άνοιξε το πείραμα για την πτώση με αντίσταση αέρα', 'el', 'Πτώση με αντίσταση του αέρα'], ['open the terminal velocity experiment', 'en', 'Falling with air resistance'], ['άνοιξε το πείραμα με τη φόρτιση πυκνωτή', 'el', 'Φόρτιση πυκνωτή']] as const) {
    const [step] = (await interpretVoiceCommand({ text: t, room: at(language, null) } as never)).steps;
    assert.deepEqual([step.kind, step.lab, step.label], ['open_lab', 'studio', name], t);
    assert.match(step.simulation!, new RegExp(name));
  }
  const [plain] = (await interpretVoiceCommand({ text: 'άνοιξε το στούντιο προσομοιώσεων', room: at('el', null) } as never)).steps;
  assert.deepEqual([plain.lab, plain.simulation], ['studio', undefined]);
  // What is made about it is about that simulation, not about "the studio".
  const [opened] = (await interpretVoiceCommand({ text: 'άνοιξε το πείραμα για την πτώση με αντίσταση αέρα', room: at('el', null) } as never)).steps;
  const room = { ...(at('el', 'studio') as object), artifactSyncStates: { 'lab:studio': { spec: opened.simulation } } } as never;
  assert.equal(instantAction('γράψε μια δύσκολη άσκηση για το πείραμα', room, {}).action?.text, 'Πτώση με αντίσταση του αέρα');
});

test('a sum of the AI that is wrong is not written on the board', async () => {
  const math = (content: string) => ({ type: 'math', content });
  for (const right of ['a = \\frac{F - T}{m} = \\frac{30 - 10}{4} = 5\\ \\text{m/s}^2', 'T_{ολ} = \\mu N = 0{,}25 \\cdot 32 = 8\\ \\text{N}', 'v = \\sqrt{2 \\cdot 4 \\cdot 2} = 4\\ \\text{m/s}', 'W_T = -T \\cdot s = -8 \\cdot 2 = -16\\ \\text{J}', '\\mu = \\tan 30^\\circ = 0{,}577']) assert.deepEqual(wrongLines([math(right)], true), [], right);
  for (const wrong of ['a = \\frac{30 - 10}{4} = 6\\ \\text{m/s}^2', 'K = \\frac{1}{2} \\cdot 2 \\cdot 4^2 = 32\\ \\text{J}', 'v = \\sqrt{2 \\cdot 4 \\cdot 2} = 8\\ \\text{m/s}']) assert.equal(wrongLines([math(wrong)], true).length, 1, wrong);
  const reply = (sum: string) => ({ raw: { title: 'x', reply: '', blocks: [{ type: 'text', content: 'Σώμα 4 kg δέχεται δύναμη 30 N και τριβή 10 N. Πόση είναι η επιτάχυνσή του;' }, { type: 'heading', content: 'Λύση' }, math(`a = \\frac{30 - 10}{4} = ${sum}`), { type: 'text', content: 'Απάντηση: 5 m/s²' }] }, providerUsed: 'test' }) as never;
  const ask = (sums: string[], prompts: string[] = []) => {
    setJsonAIForTests(async (o: { userPrompt?: string }) => { prompts.push(o.userPrompt ?? ''); return reply(sums[Math.min(prompts.length, sums.length) - 1]); });
    return runWithAIContext({ language: 'el' } as never, () => writeNotes({ kind: 'write_notes', length: 'solved', text: TITLE, topic: 'μια πιο δύσκολη λυμένη άσκηση με τριβή' }, at('el')));
  };
  try {
    const prompts: string[] = [];
    const mended = await ask(['6', '5'], prompts);
    assert.equal(prompts.length, 2);
    assert.match(prompts[0], /πιο δύσκολη λυμένη άσκηση με τριβή/);
    assert.match(prompts[1], /does not add up/);
    assert.deepEqual([mended.notes?.from, mended.notes?.title], ['ai', 'Λυμένη άσκηση']);
    // The whole way: the plan names only the act.
    const told: string[] = [], said = 'γράψε μια πιο δύσκολη λυμένη άσκηση με τριβή για το πείραμα', room = at('el');
    setJsonAIForTests(async (o: { userPrompt?: string }) => { told.push(o.userPrompt ?? ''); return reply('5'); });
    const [whole] = await runWithAIContext({ language: 'el' } as never, () => finishVoiceSteps([{ kind: 'run_experiment', act: 'write_solved_exercise' }], { text: said, room } as never, buildVoiceContext(room, {})));
    assert.equal(whole.notes?.from, 'ai');
    assert.match(told[0], /Exercise on the experiment: Κεκλιμένο/);
    const wrong = await ask(['6', '7']);
    assert.equal(wrong.kind, 'none');
    assert.match(wrong.reply!, /did not add up/);
  } finally { setJsonAIForTests(null); }
});

test('an experiment is found by the other names teachers give it, and by no wrong one', () => {
  for (const [name, id] of [
    ['τιτλοδότηση', 'titration'], ['οξυμετρία', 'titration'], ['ογκομέτρηση', 'titration'], ['κόστος παραγωγής', 'costs'], ['καμπύλη παραγωγικών δυνατοτήτων', 'ppf'], ['παράγωγος', 'derivative'], ['παραγώγους', 'derivative'],
    ['πτώση με αντίσταση αέρα', 'studio'], ['αντιστάσεις σε σειρά', 'circuit'], ['market equilibrium', 'market'], ['chemical equilibrium', 'equilibrium'], ['νόμος του Χουκ', 'oscillation'], ['Boyle’s law', 'gas'], ['ισόθερμη μεταβολή', 'gas'],
    ['νόμος του Φαραντέι', 'induction'], ['πηνίο και μαγνήτης', 'induction'], ['οι νόμοι του Μέντελ', 'genetics'], ['λογικές πύλες', 'logic'], ['production costs', 'costs'], ['two carts', 'collision'],
  ] as const) assert.equal(findLab(name)?.id, id, name);
  for (const none of ['μαθηματική επαγωγή', 'mathematical induction', 'φακός', 'κανονική κατανομή', 'το μάθημα', 'the lesson']) assert.equal(findLab(none), null, none);
});

test('one English word in a Greek sentence is asked for again', async () => {
  const block = (content: string, type = 'text') => ({ type, content });
  assert.deepEqual(englishWords([block('Η συνιστώσα του βάρους parallel στο επίπεδο')]), ['parallel']);
  for (const fine of ['Ο Newton έγραψε $\\text{parallel}$', 'Η εντολή (while) και το «break»', 'δύναμη 20 N και sin 30', 'https://example.org/page της σελίδας']) assert.deepEqual(englishWords([block(fine)]), [], fine);
  let asked = 0;
  setJsonAIForTests(async () => ({ raw: { title: 'Βάρος', reply: '', blocks: [block(asked++ ? 'Η συνιστώσα του βάρους παράλληλη στο επίπεδο' : 'Η συνιστώσα του βάρους parallel στο επίπεδο')] }, providerUsed: 'test' }) as never);
  try {
    const made = await runWithAIContext({ language: 'el' } as never, () => writeNotes({ kind: 'write_notes', text: 'το βάρος' }, at('el', null)));
    assert.equal(asked, 2);
    assert.match(texts(made).join(), /παράλληλη/);
  } finally { setJsonAIForTests(null); }
});

test('a plan that only writes is laid out as one column', () => {
  const steps: VoiceAction[] = [{ kind: 'write_on_board', text: 'Άσκηση: Σώμα μάζας 2 kg γλιστρά σε επίπεδο με κλίση 30 μοίρες. Να βρείτε την επιτάχυνσή του.' }, { kind: 'write_formula', latex: 'N = mg' }, { kind: 'write_formula', latex: 'a = 5' }];
  assert.ok(writesOnly(steps));
  assert.ok(!writesOnly(steps.slice(0, 1)) && !writesOnly([...steps, { kind: 'draw_diagram', text: 'κύκλος' }]) && !writesOnly([{ ...steps[0], position: 'right' }, steps[1]]));
  const ways = asOneColumn(steps, (_, px) => ({ w: 200, h: px * 2 }));
  for (const w of ways) {
    const r = w.at({ x: 40, y: 100 }), ys = [r.words.get(steps[0])!.at.y, r.formulas.get(steps[1])!.y, r.formulas.get(steps[2])!.y];
    assert.equal(ys[0], 100);
    assert.ok(ys[0] < ys[1] && ys[1] < ys[2] && ys[2] < 100 + w.h);
  }
  assert.ok(ways.at(-1)!.h < ways[0].h);
});

test('no right solution of our own is called wrong by the check of sums', () => {
  for (const lab of LABS_WITH_EXERCISES) for (const t of templatesOf(lab)) for (const seed of [3, 77]) {
    const e = exercise(`${t.id}:${seed}`, lab, 'el');
    if (e) assert.deepEqual(wrongLines(solutionBlocks(e, 'el'), true), [], `${lab} ${t.id}`);
  }
  for (const wrong of ['x = 2 \\cdot 3 = 7', '\\frac{30 - 10}{4} = 6', 'R = \\frac{10 \\cdot 20}{10 + 20} = 10{,}33\\ \\Omega']) assert.equal(wrongLines([{ type: 'math', content: wrong }], true).length, 1, wrong);
});
