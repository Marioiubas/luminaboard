import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction, interpretVoiceCommand, finishVoiceSteps, questionFirst } from '../server/ai/voiceCommandEngine';
import { writeExercise } from '../server/ai/labExercise';
import { englishWords, writeNotes } from '../server/ai/boardWriter';
import { runWithAIContext } from '../server/aiContext';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { buildVoiceContext } from '../server/ai/voiceContext';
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
