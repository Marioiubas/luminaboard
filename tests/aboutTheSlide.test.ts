import test from 'node:test';
import assert from 'node:assert/strict';
import { instantAction, methodNotGiven } from '../server/ai/voiceCommandEngine';
import type { VoiceAction } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const at = (said: string) => { const room = stressRoom(); room.language = /[α-ω]/i.test(said) ? 'el' : 'en'; return instantAction(said, room).action; };

test('what is made from the slide is asked for, not copied', () => {
  for (const said of [
    'write it in words', 'write it more simply', 'write it again but shorter', 'write the opposite', 'write the key points', 'write the common mistakes under it', 'write the next step', 'write only the answer', 'write just the final result',
    'write the numbers we need', 'write the result in km/h', 'write something to remember', 'write the formula solved for t',
    'γράψε το με λόγια', 'γράψε το πιο απλά', 'γράψε το αντίθετο', 'γράψε τα βασικά σημεία', 'γράψε τα συχνά λάθη', 'γράψε το επόμενο βήμα', 'γράψε μόνο την απάντηση', 'γράψε τα δεδομένα και τα ζητούμενα', 'γράψε κάτι να θυμούνται',
    'γράψε από πού προκύπτει', 'γράψε τον τύπο λυμένο ως προς t', 'γράψε τη σχέση ανάμεσα στα δύο',
  ]) assert.equal(at(said), null, said);
});

test('dictated headings and sentences are still written as they are said', () => {
  for (const [said, want] of [
    ['write key points', 'Key points'], ['write the result is 5', 'The result is 5'], ['write it is raining', 'It is raining'], ['write next lesson', 'Next lesson'],
    ['γράψε βασικά σημεία', 'Βασικά σημεία'], ['γράψε συχνά λάθη', 'Συχνά λάθη'], ['γράψε το σώμα κινείται', 'Το σώμα κινείται'], ['γράψε προσοχή στις μονάδες', 'Προσοχή στις μονάδες'],
  ]) assert.equal(at(said)?.text, want, said);
});

test('an exercise does not come with the formula that solves it', () => {
  const text: VoiceAction = { kind: 'write_on_board', text: 'Άσκηση: Ένα αυτοκίνητο διανύει 180 m σε 12 s. Να βρείτε την ταχύτητά του.' };
  const f = (latex: string): VoiceAction => ({ kind: 'write_formula', latex });
  const kept = (said: string, latex: string, first = text) => methodNotGiven([first, f(latex)], said).length === 2;
  for (const latex of ['υ = \\frac{s}{t} =', '\\rho = \\frac{m}{V}', 'E_k = \\tfrac{1}{2} m v^2', 'F = m \\cdot a', 'v_{0} = \\frac{\\Delta x}{\\Delta t}', '\\Delta x = x_2 - x_1', '\\Delta x = x(t_2) - x(t_1) =', '\\Delta x = x(5) - x(2)']) {
    assert.equal(kept('γράψε μια σύντομη άσκηση για την ταχύτητα', latex), false, latex);
    assert.equal(kept('write a short exercise about speed', latex), false, latex);
  }
  // Asked for, or the exercise itself.
  assert.ok(kept('γράψε μια άσκηση για την ταχύτητα και τον τύπο', 'υ = \\frac{s}{t}'));
  assert.ok(kept('write an exercise about speed with its solution', 'v = \\frac{s}{t}'));
  for (const latex of ['\\int x e^x \\, dx =', 'f(x) = x^2 + 3x', '2x + 3 = 7', 'x^2 - 4 = 0', 'y = a x + b', '\\begin{aligned} υ &= \\frac{180}{12} \\\\ &= 15 \\end{aligned}']) assert.ok(kept('γράψε μια άσκηση', latex), latex);
  assert.ok(kept('γράψε μια άσκηση', 'A = \\frac{a}{b}', { kind: 'write_on_board', text: 'Άσκηση: Να λυθεί ως προς a.' }));
});
