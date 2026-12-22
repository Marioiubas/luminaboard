import test from 'node:test';
import assert from 'node:assert/strict';
import { spokenFormula, spokenPoint, studyRule } from '../server/ai/spokenFormula';
import { studyFunction } from '../server/ai/voiceToolEngines';
import { matchVoiceRule } from '../server/ai/voiceCommandEngine';
import { askOf, studySettings, STUDY_START } from '../shared/math/ask';
import { solveMaths } from '../shared/math/study';
import { SETUPS } from '../shared/lab/setups';
import { sanitizeVoiceStep } from '../shared/voiceTools';

test('formulas said in Greek', () => {
  const cases: Array<[string, string | null]> = [
    ['χι τετράγωνο μείον τρία χι συν δύο', 'x^2-3x+2'],
    ['χι επί λογάριθμο χι', 'x*ln(x)'],
    ['ε στη χι', 'e^x'],
    ['ε εις την μείον χι', 'e^(-x)'],
    ['εφ του χι ίσον χι στον κύβο μείον 3χι', 'x^3-3x'],
    ['ένα προς χι', '1/x'],
    ['συνημίτονο 2χι', 'cos(2x)'],
    ['χι στην τετάρτη μείον δύο χι τετράγωνο', 'x^4-2x^2'],
    // Two readings: left to the AI, which sees the board.
    ['χι συν ένα δια χι', null],
    ['ρίζα χι συν ένα', null],
  ];
  for (const [said, want] of cases) assert.equal(spokenFormula(said), want, said);
  assert.deepEqual(['πι δεύτερα', 'ένα', 'μείον άπειρο', 'συν άπειρο', 'ε', '1,5', 'Α'].map(spokenPoint), ['π/2', '1', '-oo', '+oo', 'e', '1.5', null]);
});

test('a study is opened at once only when all of it was understood', () => {
  assert.deepEqual(studyRule('βρες την εφαπτομένη της χι στον κύβο στο χι ίσον δύο'), { kind: 'study_function', task: 'tangent', expr: 'x^3', at: '2' });
  assert.deepEqual(studyRule('υπολόγισε το εμβαδόν της x² από 0 έως 2'), { kind: 'study_function', task: 'area', expr: 'x²', start: '0', end: '2' });
  assert.equal(matchVoiceRule('λύσε την ανίσωση χι τετράγωνο μείον πέντε χι συν έξι μεγαλύτερο από μηδέν')?.expr, 'x^2-5x+6>0');
  for (const s of ['κάνε μελέτη της παραπάνω συνάρτησης', 'κάνε μια μελέτη της αγοράς', 'λύσε την ανίσωση', 'βρες την εφαπτομένη της στο σημείο Α', 'κάνε μελέτη της χι συν ένα δια χι']) assert.equal(studyRule(s), null, s);
});

test('what was asked by voice is what the studio solves', () => {
  const step = sanitizeVoiceStep({ kind: 'study_function', task: 'tangent', expr: 'ln x', through: '0, 0' });
  assert.equal(studyFunction(step).kind, 'study_function');
  const ask = askOf({ ...STUDY_START, ...studySettings(step) });
  assert.ok(typeof ask === 'object');
  assert.match(solveMaths(ask, 'el').result ?? '', /y = /);
  // An unreadable formula, or a tangent with no point, is asked about instead of opened.
  assert.match(studyFunction({ kind: 'study_function', task: 'study', expr: 'a x + b' }).reply ?? '', /couldn’t read/);
  assert.equal(studyFunction({ kind: 'study_function', task: 'tangent', expr: 'x^2' }).kind, 'none');
  assert.equal(studyFunction({ kind: 'study_function', task: 'limit', expr: 'x^2' }).kind, 'none');
});

test('every ready set-up of the studio is solved to the end', () => {
  for (const s of SETUPS['maths-studio']) {
    const ask = askOf({ ...STUDY_START, ...s.v });
    assert.ok(typeof ask === 'object', s.en);
    const a = solveMaths(ask, 'el');
    assert.ok(a.ok && !a.trouble && a.blocks.every((b) => b.ok), `${s.en}: ${a.trouble ?? a.blocks.filter((b) => !b.ok).map((b) => b.title)}`);
  }
});
