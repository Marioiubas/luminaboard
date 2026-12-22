import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { STRESS, judgeStress, stressRoom } from './benchmarks/stressIntents';
import { overheardCandidate } from '../shared/addressee';
import { findCommonFormula } from '../shared/commonFormulas';
import { splitWakePhrase } from '../client/src/utils/wakePhrase';
import { digitsForNumberWords } from '../server/ai/spokenNumbers';
import { spokenArithmetic } from '../server/ai/spokenMath';
import { matchGreekVoiceRule } from '../server/ai/voiceRulesEl';
import { extractJsonObject, GarbledReplyError } from '../server/ai/jsonHelper';
import { sanitizeVoiceStep } from '../shared/voiceTools';

// Never the project's own data folder: the server modules open their database when imported.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-stress-'));
process.env.DATA_DIR = dir;
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('stress set: the instant rules never do the wrong thing, and everyday phrases are instant', async () => {
  const { instantAction, isSpokenEquation, spokenFunctionNames } = await import('../server/ai/voiceCommandEngine');
  const wrong: string[] = [];
  const slow: string[] = [];
  const running = { label: '', durationSeconds: 600, running: true, endsAt: Date.now() + 595_000, remainingSeconds: 595 };
  for (const c of STRESS) {
    if (c.ctx) continue; // what these mean depends on the moment: the planner's job
    const { action } = instantAction(spokenFunctionNames(c.say), c.group === 'context' ? { ...stressRoom(), classTimer: running } : stressRoom());
    if (!action) {
      if (c.instant) slow.push(c.say);
      continue;
    }
    const verdict = judgeStress(c, [action as { kind: string } & Record<string, unknown>]);
    // A rule may hand a formula's words to the formula writer: what it writes is checked live.
    const handedOver =
      /^(?:write_formula|solve_steps)/.test(c.want) &&
      ((action.kind === 'write_formula' && !action.latex) || (action.kind === 'write_on_board' && isSpokenEquation(action.text || '')));
    if (!verdict.ok && !handedOver) wrong.push(`${c.say} → ${verdict.why}`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(slow, []);
});

test('number words become digits', () => {
  const cases: Array<[string, string]> = [
    ['δωδεκα επι δεκατεσσερα', '12 επι 14'],
    ['ριζα εκατον σαραντα τεσσερα', 'ριζα 144'],
    ['δυομισι λεπτα', '2.5 λεπτα'],
    ['two and a half minutes', '2.5 minutes'],
    ['three hundred and five', '300 and 5'],
    ['γραψε ενα κειμενο', 'γραψε ενα κειμενο'],
    ['five six', '5 6'],
  ];
  for (const [said, want] of cases) assert.equal(digitsForNumberWords(said), want, said);
  assert.match(String(spokenArithmetic('πόσο κάνει δώδεκα επί δεκατέσσερα')?.expr), /^12\*14$/);
  assert.match(String(spokenArithmetic('πόσο είναι το είκοσι πέντε τοις εκατό του ογδόντα')?.expr), /^25\/100\*80$/);
});

test('asked-for content goes to the planner, words to copy are copied', () => {
  for (const t of ['γράψε τον ορισμό της ορμής', 'γράψε μου τρία παραδείγματα', 'γράψε τη σημερινή ημερομηνία', 'γράψε τους στόχους του μαθήματος']) {
    assert.equal(matchGreekVoiceRule(t), null, t);
  }
  const copied = matchGreekVoiceRule('γράψε εεε η ορμή διατηρείται');
  assert.equal(copied?.kind, 'write_on_board');
  assert.equal(copied?.kind === 'write_on_board' && copied.text, 'Η ορμή διατηρείται');
  assert.equal(matchGreekVoiceRule('γράψε άστο δεν πειράζει')?.kind, 'cancel');
});

test('more or less time changes the timer that is on', async () => {
  const { adjustTimer } = await import('../server/ai/voiceCommandEngine');
  const on = { classTimer: { label: '', durationSeconds: 600, running: true, endsAt: Date.now() + 300_000, remainingSeconds: 300 } } as never;
  const off = { classTimer: null } as never;
  const secs = (t: string, room: never) => (adjustTimer(t, room) as { seconds?: number } | null)?.seconds;
  assert.equal(secs('δώσε τους άλλα δύο λεπτά', on), 420);
  assert.equal(secs('two more minutes', on), 420);
  assert.equal(secs('κόψε ένα λεπτό', on), 240);
  assert.equal(secs('άλλα δύο λεπτά', off), 120);
  assert.equal(adjustTimer('κόψε δέκα λεπτά', on)?.kind, 'stop_timer');
  assert.equal(adjustTimer('δώσε τους άλλα δύο παραδείγματα', on), null);
});

test('the formula table answers only what it was asked', () => {
  assert.equal(findCommonFormula('ορμής')?.id, 'momentum');
  assert.equal(findCommonFormula('the formula for kinetic energy')?.id, 'kinetic-energy');
  for (const q of ['σχέση ορμής και δύναμης', 'παραγώγου του ημιτόνου', 'conservation of momentum', 'έργου της τριβής']) {
    assert.equal(findCommonFormula(q), null, q);
    assert.ok(findCommonFormula(q, { loose: true }), q);
  }
});

test('the name is found through its mishearings, and not in ordinary words', () => {
  const el = 'Λουμίνα,Λούμινα,Λου μίνα,Λούμηνα,Ρουμίνα,Λουμύνα,Λούμυνα,Λουίνα,Λουμπίνα,Λουμίνε,Λουμείνα,Λουμίν,Λούμιν α,Αλουμίνα,Ηλουμίνα,Νουμίνα,ελούμινα,Λιμίνα,Λαμίνα';
  for (const n of el.split(',')) assert.equal(splitWakePhrase(`${n} επόμενη διαφάνεια`)?.command, 'επόμενη διαφάνεια', n);
  const en = 'Lumina,Lumine,Luminar,Lumiere,Lomina,Alumina,loo mina,Illumina';
  for (const n of en.split(',')) assert.equal(splitWakePhrase(`${n} next slide`)?.command, 'next slide', n);
  for (const t of [
    'το αλουμίνιο είναι μέταλλο', 'ας δούμε τα λυμένα παραδείγματα', 'the luminosity of a star', 'a luminous object',
    'βάλε το Λουμινάκι εκεί', 'η Λαμίνα είναι λεπτή', 'η αλουμίνα είναι οξείδιο', 'alumina is an oxide', 'Ρωμίνα γράψε', 'Romina write this', 'η νουμηνία',
  ]) assert.equal(splitWakePhrase(t), null, t);
});

test('everyday commands pass the overheard gate, talk to the class does not', () => {
  for (const t of [
    'πάμε στην επόμενη', 'πάμε παρακάτω', 'προχώρα στην επόμενη διαφάνεια', 'επόμενο slide', 'επόμενη διαφάνια', 'πάμε πίσω', 'σβήστα όλα',
    'πάρ το πίσω', 'λάθος, γύρνα το όπως ήταν', 'βρες την παράγωγο του χι στον κύβο',
  ]) assert.equal(overheardCandidate(t).candidate, true, t);
  for (const t of ['πάμε στο εργαστήριο', 'σβήστε τα κινητά', 'παιδιά προσέξτε εδώ', 'η ορμή διατηρείται']) {
    assert.equal(overheardCandidate(t).candidate, false, t);
  }
});

test('a broken AI answer is recognised as such, and long replies end at a word', () => {
  assert.throws(() => extractJsonObject('{"steps":[{"kind":"answer","reply":"Η ορμή }'), GarbledReplyError);
  assert.throws(() => extractJsonObject('sorry'), GarbledReplyError);
  const long = sanitizeVoiceStep({ kind: 'answer', reply: 'λέξη '.repeat(200) }) as { reply?: string };
  assert.ok((long.reply || '').length <= 420);
  assert.match(long.reply || '', /λέξη…$/);
});
