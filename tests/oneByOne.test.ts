import test from 'node:test';
import assert from 'node:assert/strict';
import { explainedToo, instantAction, ownLetters, toldOnce, finishVoiceSteps, interpretVoiceCommand, oneByOne, onNewSlide, whatItShows } from '../server/ai/voiceCommandEngine';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { oneText } from '../server/ai/oneText';
import { toEnglishNotation } from '../shared/mathText';
import { arrangeLines } from '../shared/textLines';
import type { RoomState, VoiceAction } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const room = (language = 'el') => ({ language, code: 'T', title: '', polls: [], questions: [], currentPageId: 'p', students: [], artifacts: [], snapshots: [], pages: [{ id: 'p', title: 't', background: 'plain', elements: [], createdAt: 1 }] }) as unknown as RoomState;
const kinds = (s: string) => oneByOne(s, room())?.map((a) => a.kind);

test('several requests the app knows are done one by one, without the AI', async () => {
  for (const [s, want] of [
    ['νέα διαφάνεια με τίτλο Εποχές και σχεδίασε τις εποχές του χρόνου', ['new_slide', 'draw_diagram']], ['new slide titled Space and draw the solar system', ['new_slide', 'draw_diagram']],
    ['γράψε Ορμή και ξεκίνα χρονόμετρο 5 λεπτά', ['write_on_board', 'start_timer']], ['start a 5 minute timer and open the periodic table', ['start_timer', 'open_tool']],
    ['νέα διαφάνεια με τίτλο Χρώμα και Φως, γράψε Ανάκλαση και ξεκίνα χρονόμετρο 2 λεπτά', ['new_slide', 'write_on_board', 'start_timer']],
  ] as const) assert.deepEqual(kinds(s), want, s);
  assert.equal(oneByOne('νέα διαφάνεια με τίτλο Χρώμα και Φως και γράψε Ανάκλαση', room())?.[0].title, 'Χρώμα και Φως', 'the title keeps its own «και»');
  const plan = await interpretVoiceCommand({ text: 'νέα διαφάνεια με τίτλο Εποχές και σχεδίασε τις εποχές του χρόνου', room: room() } as never);
  assert.equal(plan.source, 'rules'); assert.equal(plan.steps[1].diagram?.spec.type, 'model');
});

test('«… σε νέα διαφάνεια» is a step of its own, wherever it is said', async () => {
  for (const [s, want, text] of [
    ['γράψε Καλημέρα σε νέα διαφάνεια', ['new_slide', 'write_on_board'], 'Καλημέρα'], ['write Hello on a new slide', ['new_slide', 'write_on_board'], 'Hello'], ['γράψε σε μια νέα διαφάνεια Ορμή', ['new_slide', 'write_on_board'], 'Ορμή'],
    ['draw the water cycle on a new slide', ['new_slide', 'draw_diagram'], 'draw the water cycle'],
  ] as const) { const steps = oneByOne(s, room()); assert.deepEqual(steps?.map((a) => a.kind), want, s); assert.equal(steps?.[1].text, text, s); assert.equal(instantAction(s, room()).action, null, s); }
  // A slide that is there already is for the AI to find; the words are not copied with it.
  for (const s of ['write four key terms of photosynthesis on a new slide', 'write Homework for Monday on the next slide', 'κάνε το σε νέα διαφάνεια']) { assert.equal(instantAction(s, room()).action, null, s); assert.equal(oneByOne(s, room()), null, s); }
  assert.equal(onNewSlide('draw a food chain and explain it on a new slide', room('en'))?.rest, 'draw a food chain and explain it');
});

test('supply and demand plotted as two plain lines become the drawing the app has', async () => {
  const r = stressRoom(), steps = await finishVoiceSteps([{ kind: 'plot', functions: ['10-x', '2+x'] }, { kind: 'write_on_board', text: 'They meet at the equilibrium.' }], { text: 'draw the supply and demand curves and explain the equilibrium', room: r } as never, buildVoiceContext(r, {}));
  assert.match(JSON.stringify(steps.find((s) => s.kind === 'draw_diagram')?.diagram ?? steps), /"kind":"market"/); assert.ok(!steps.some((s) => s.kind === 'plot'));
});

test('one part the app does not know, or one about the part before, and the AI plans it all', () => {
  for (const s of ['γράψε τους πλανήτες και δίπλα σχεδίασε το ηλιακό σύστημα', 'γράψε x=2 και κύκλωσέ το', 'νέα διαφάνεια με τίτλο Βήματα και γράψε τα πέντε βήματα για τη μελέτη μιας συνάρτησης', 'σχεδίασε έναν κύκλο και γράψε το εμβαδόν του', 'write bring a pen and write your name', 'draw the phases of the moon and explain them'])
    assert.equal(kinds(s), undefined, s);
});

test('the exact drawing also when the AI only drew, in its own words', async () => {
  // Live: the AI described the drawing in a way of its own, alone, and it was not the exact one.
  const own = await finishVoiceSteps([{ kind: 'draw_diagram', text: 'a scene with arrows W, N, f and axes x, y' }], { text: 'draw an inclined plane at 30 degrees with a 2 kg block and friction 0.2 and explain the forces', room: stressRoom() } as never, buildVoiceContext(stressRoom(), {})).catch((e: Error) => e);
  assert.ok(Array.isArray(own), String(own)); assert.match(JSON.stringify(own.find((s) => s.kind === 'draw_diagram')?.diagram ?? own), /"kind":"slope","a":30,"b":2,"c":0\.2/);
});

test('on a new slide the drawing is a new one, in the teacher’s words', async () => {
  const r = stressRoom(), finish = (steps: VoiceAction[], text: string) => finishVoiceSteps(steps, { text, room: r } as never, buildVoiceContext(r, {}));
  assert.equal(onNewSlide('new slide titled Moon and draw the phases of the moon and explain them briefly', r)?.rest, 'draw the phases of the moon and explain them briefly');
  const drawn = r.pages.flatMap((p) => p.elements).find((e) => e.kind === 'diagram');
  const steps = await finish([{ kind: 'new_slide', title: 'Moon' }, { kind: 'draw_diagram', text: 'moon phases', elementId: drawn?.id ?? 'd1', target: '#1' }, { kind: 'write_on_board', text: 'The Moon does not make its own light.' }], 'new slide titled Moon and draw the phases of the moon and explain them briefly');
  const spec = steps.find((s) => s.kind === 'draw_diagram')?.diagram?.spec as { type?: string; kind?: string } | undefined;
  assert.deepEqual([spec?.type, spec?.kind], ['model', 'moonphases'], JSON.stringify(steps).slice(0, 400));
  const opened = await finish([{ kind: 'new_slide', title: 'Εποχές' }, { kind: 'open_lab', lab: 'tangent' }], 'νέα διαφάνεια με τίτλο Εποχές και σχεδίασε τις εποχές του χρόνου');
  assert.deepEqual(opened.map((s) => s.kind), ['new_slide', 'draw_diagram']);
});

test('steps written one by one after a new slide are one text', () => {
  const w = (text: string): VoiceAction => ({ kind: 'write_on_board', text });
  assert.deepEqual(oneText([{ kind: 'new_slide', title: 'Βήματα' }, w('1. Πεδίο ορισμού'), w('2. Ρίζες'), w('3. Μονοτονία')], true), [{ kind: 'new_slide', title: 'Βήματα' }, w('1. Πεδίο ορισμού\n2. Ρίζες\n3. Μονοτονία')]);
  assert.equal(arrangeLines('5. Ασύμπτωτες', 'add', { text: 'Γράφημα' }), '5. Ασύμπτωτες\n6. Γράφημα');
});

test('an English lesson gets English formulas, and notes about the body that is drawn', () => {
  for (const [a, b] of [['B_x = B\\,\\eta\\mu\\varphi', 'W_x = W\\,\\sin \\varphi'], ['B_y = B\\,\\sigma\\upsilon\\nu\\varphi', 'W_y = W\\,\\cos \\varphi'], ['y = 2\\operatorname{ημ}x', 'y = 2\\sin x'], ['F = B I L\\sin\\theta', 'F = B I L\\sin\\theta'], ['\\mu\\eta', '\\mu\\eta']]) assert.equal(toEnglishNotation(a), b);
  const drew = { kind: 'draw_diagram', text: 'inclined plane' } as VoiceAction, asked = 'draw an inclined plane at 30 degrees and explain the forces';
  assert.deepEqual(explainedToo([drew], asked), [drew, { kind: 'write_notes', text: 'an inclined plane at 30 degrees: explain the forces', length: 'short' }], 'the explanation is not dropped');
  assert.equal(explainedToo([drew], 'σχεδίασε το κεκλιμένο επίπεδο και εξήγησε τις δυνάμεις').length, 2);
  for (const [steps, said] of [[[drew], 'draw an inclined plane'], [[drew, { kind: 'write_on_board', text: 'x' }], asked], [[drew], 'draw a circle and write its area'], [[{ kind: 'write_on_board', text: 'x' }], asked]] as Array<[VoiceAction[], string]>) assert.equal(explainedToo(steps, said), steps, said);
  assert.deepEqual(toldOnce([{ kind: 'write_formula', latex: 'a' }, { kind: 'write_on_board', text: 'Εξήγηση: για κάθε γωνία' }, { kind: 'write_on_board', text: 'Εξήγηση: δεύτερη' }]).map((s) => s.text), [undefined, 'Για κάθε γωνία', 'Εξήγηση: δεύτερη']);
  const slope = { kind: 'draw_diagram', diagram: { spec: { type: 'model', kind: 'slope' } } } as unknown as VoiceAction, words = { kind: 'write_on_board', text: 'The weight B acts down. B_x = B·sin 30°. Friction T opposes: T = μN. But The Body' } as VoiceAction;
  assert.equal(ownLetters([slope, words], true)[1].text, 'The weight W acts down. W_x = W·sin 30°. Friction f opposes: f = μN. But The Body'); assert.equal(ownLetters([slope, words], false)[1], words); assert.equal(ownLetters([words], true)[0], words);
  // The drawing is there already, and the formula goes beside it.
  const there = [{ id: 'd', kind: 'diagram', spec: { type: 'model', kind: 'slope' } }] as never, beside = [{ kind: 'write_formula', latex: 'T = \\mu \\cdot N', label: 'Friction force', near: 'd' }] as VoiceAction[];
  assert.deepEqual([ownLetters(beside, true, there)[0].latex, ownLetters(beside, true, [])[0].latex], ['f = \\mu \\cdot N', 'T = \\mu \\cdot N']);
  const shown = whatItShows([{ kind: 'draw_diagram', text: 'an inclined plane with friction at 30 degrees' }], false);
  assert.match(shown!, /φ = 30.*m = 2 kg.*weight 20 N.*W_x/); assert.equal(whatItShows([{ kind: 'draw_diagram', text: 'a cat' }], false), undefined);
});
