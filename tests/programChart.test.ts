import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomState, VoiceAction } from '../shared/types';
import { layoutProgramChart, stepsOf } from '../shared/diagram/programChart';
import { runProgram } from '../shared/lab/program';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { writeProgram } from '../server/ai/programs';
import { everyReady, readyProgram, written } from '../server/ai/readyPrograms';
import { instantAction, interpretVoiceCommand } from '../server/ai/voiceCommandEngine';

const room = (elements: unknown[] = []) => ({ code: 'T', language: 'el', subject: 'Πληροφορική', currentPageId: 'a', pages: [{ id: 'a', title: '', elements, background: 'white' }], pinnedWidgets: [] }) as unknown as RoomState;
const program = (text: string) => ({ id: 'p1', kind: 'text', x: 60, y: 84, text, code: 'glossa', color: '#000', fontSize: 30, createdAt: 1 });
const say = (text: string, r = room()) => instantAction(text, r).action as VoiceAction | null;

test('every ready program has its flowchart, with one shape for each command', () => {
  for (const p of everyReady()) for (const form of ['algorithm', 'program'] as const) {
    const code = written(p, form).text, prims = layoutProgramChart({ type: 'programchart', code }, 'el');
    assert.ok(prims.length, `${p.name} ${form}`);
    const diamonds = prims.filter((x) => x.t === 'poly' && x.pts[0][0] === x.pts[2][0]).length;
    const asked = code.split('\n').filter((l) => /^\s*(?:Αν|Αλλιώς_αν|Όσο|Για|Μέχρις_ότου|ΑΝ|ΑΛΛΙΩΣ_ΑΝ|ΟΣΟ|ΓΙΑ|ΜΕΧΡΙΣ_ΟΤΟΥ) /.test(l)), main = code.split(/\n(?:ΔΙΑΔΙΚΑΣΙΑ|ΣΥΝΑΡΤΗΣΗ) /)[0].split('\n');
    assert.equal(diamonds, asked.filter((l) => main.includes(l)).length, code);
  }
});

test('loops and choices are read as they run', () => {
  const back = stepsOf('Αλγόριθμος Χ\nΓια i από 10 μέχρι 1 με_βήμα -2\nΕμφάνισε i\nΤέλος_επανάληψης\nΤέλος Χ')!.steps;
  assert.deepEqual(back, [{ k: 'do', text: ['i ← 10'] }, { k: 'while', cond: 'i ≥ 1', body: [{ k: 'io', text: ['Εμφάνισε i'] }, { k: 'do', text: ['i ← i - 2'] }] }]);
  const until = stepsOf('Αλγόριθμος Χ\nΑρχή_επανάληψης\nΔιάβασε α ! ξανά\nΜέχρις_ότου α >= 0\nΑν α = 0 τότε Εμφάνισε \'μηδέν!\'\nΤέλος Χ')!.steps;
  assert.deepEqual(until, [{ k: 'until', cond: 'α ≥ 0', body: [{ k: 'io', text: ['Διάβασε α'] }] }, { k: 'if', cond: 'α = 0', yes: [{ k: 'io', text: ["Εμφάνισε 'μηδέν!'"] }], no: [] }]);
  const cases = stepsOf('Αλγόριθμος Χ\nΔιάβασε α\nΕπίλεξε α\nΠερίπτωση 1, 2\nβ ← 1\nΠερίπτωση < 5\nβ ← 2\nΠερίπτωση αλλιώς\nβ ← 3\nΤέλος_επιλογών\nΕμφάνισε β\nΤέλος Χ')!.steps;
  assert.deepEqual(cases[1], { k: 'if', cond: 'α = 1 ή α = 2', yes: [{ k: 'do', text: ['β ← 1'] }], no: [{ k: 'if', cond: 'α < 5', yes: [{ k: 'do', text: ['β ← 2'] }], no: [{ k: 'do', text: ['β ← 3'] }] }] });
  assert.equal(cases.length, 3);
  assert.equal(stepsOf('ένα κείμενο'), null);
});

test('the flowchart of the program on the slide, or of one by its name', () => {
  const here = room([program(readyProgram('φυσαλιδασ', 'algorithm')!.text)]);
  for (const said of ['κάνε το διάγραμμα ροής', 'σχεδίασε το διάγραμμα ροής του', 'φτιάξε το διάγραμμα ροής του αλγορίθμου', 'μετάτρεψέ το σε διάγραμμα ροής']) {
    const a = say(said, here);
    assert.deepEqual([a?.kind, a?.diagram?.spec.type, a?.near], ['draw_diagram', 'programchart', 'p1'], said);
  }
  assert.equal(say('σχεδίασε το διάγραμμα ροής της φυσαλίδας')?.diagram?.spec.type, 'programchart');
  assert.equal(say('κάνε το διάγραμμα ροής')?.kind, 'none');
  assert.match(say('γράψε τα σύμβολα του διαγράμματος ροής', here)?.text ?? '', /Έλλειψη/);
});

test('a flowchart of something new is drawn from an algorithm that runs', async () => {
  setJsonAIForTests(async () => ({ raw: { lines: ['Αλγόριθμος Έλεγχος', 'Διάβασε α', 'Αν α > 0 τότε', "Εμφάνισε 'θετικός'", 'Αλλιώς', "Εμφάνισε 'όχι'", 'Τέλος_αν', 'Τέλος Έλεγχος'], reply: '' }, providerUsed: 'anthropic' }) as never);
  try {
    const plan = await interpretVoiceCommand({ text: 'σχεδίασε ένα διάγραμμα ροής που διαβάζει έναν αριθμό και λέει αν είναι θετικός', room: room() } as never);
    assert.equal(plan.steps[0]?.diagram?.spec.type, 'programchart');
  } finally { setJsonAIForTests(null); }
});

test('the exercise stays when its solution is written', async () => {
  const exercise = { ...program('Άσκηση: να γραφεί αλγόριθμος που διαβάζει πέντε βαθμούς και εμφανίζει πόσοι είναι πάνω από τη βάση'), code: undefined };
  setJsonAIForTests(async () => ({ raw: { lines: ['Αλγόριθμος Χ', 'Διάβασε α', 'Εμφάνισε α', 'Τέλος Χ'], reply: '' }, providerUsed: 'anthropic' }) as never);
  try {
    const made = await writeProgram({ kind: 'write_program', text: 'γράψε τη λύση', elementId: 'p1' }, room([exercise]));
    assert.deepEqual([made.kind, made.elementId], ['write_on_board', undefined]);
    assert.equal((await writeProgram({ kind: 'write_program', text: 'άλλαξέ το', elementId: 'p1' }, room([program('Αλγόριθμος Χ\nΔιάβασε β\nΕμφάνισε β\nΤέλος Χ')]))).elementId, 'p1');
  } finally { setJsonAIForTests(null); }
});

test('names and words are given to a program that reads words', () => {
  const names = runProgram("Αλγόριθμος Ονόματα\nΔιάβασε Όνομα\nΌσο Όνομα <> 'τέλος' επανάλαβε\nΕμφάνισε Όνομα\nΔιάβασε Όνομα\nΤέλος_επανάληψης\nΤέλος Ονόματα")!;
  assert.equal(names.result.error, undefined);
  assert.equal(names.input[names.input.length - 1], 'τέλος');
  assert.ok(names.result.output.length >= 2 && !names.result.output.some((o) => /\d/.test(o)));
  const merged = written(everyReady().find((p) => p.name === 'Συγχώνευση')!, 'algorithm').text, out = runProgram(merged)!.result.output.join(' ').split(/\s+/).map(Number);
  assert.deepEqual(out, [...out].sort((a, b) => a - b));
  assert.equal(out.length, 10);
});
