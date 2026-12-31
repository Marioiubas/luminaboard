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
  const stressed = stressRoom(), slideItems = stressed.pages.find((p) => p.id === stressed.currentPageId)!.elements.map((e) => e.id);
  const running = { label: '', durationSeconds: 600, running: true, endsAt: Date.now() + 595_000, remainingSeconds: 595 };
  for (const c of STRESS) {
    // What these mean depends on the moment. The planner's job, unless the screen says which item "it" is.
    if (c.ctx && !c.ctx.touchedId && !c.ctx.selectedIds) continue;
    const { action } = instantAction(spokenFunctionNames(c.say), c.group === 'context' ? { ...stressRoom(), classTimer: running } : stressRoom(), c.ctx);
    if (!action) {
      if (c.instant) slow.push(c.say);
      continue;
    }
    // A rule points at an item by its id, the planner by its number on the slide: the same item is wanted.
    const nth = slideItems.findIndex((id) => id === action.elementId);
    const verdict = judgeStress(c, [{ ...action, ...(nth < 0 ? {} : { target: `#${nth + 1}` }) } as { kind: string } & Record<string, unknown>]);
    // A rule may hand a formula's words to the formula writer: what it writes is checked live.
    const handedOver =
      /^(?:write_formula|solve_steps)/.test(c.want) &&
      ((action.kind === 'write_formula' && !action.latex) || (action.kind === 'write_on_board' && isSpokenEquation(action.text || '')));
    if (!verdict.ok && !handedOver) wrong.push(`${c.say} → ${verdict.why}`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(slow, []);
});

test('a text in another language goes to the AI, never copied; switching the lesson is something else', async () => {
  const { asksForTranslation, instantAction } = await import('../server/ai/voiceCommandEngine');
  const { languageInstruction } = await import('../server/prompts');
  for (const said of ['μετάφρασε τον τίτλο στα αγγλικά', 'Μετάφρασέ το στα αγγλικά.', 'κάνε τον τίτλο στα αγγλικά', 'γράψε στα αγγλικά η ενέργεια διατηρείται', 'γράψε η ενέργεια διατηρείται στα αγγλικά', 'γράψε από κάτω την αγγλική μετάφραση του τίτλου', 'translate the title into Greek', 'write energy is conserved in Greek']) {
    assert.equal(asksForTranslation(said), true, said);
    assert.equal(instantAction(said, stressRoom()).action, null, said);
  }
  for (const said of ['άλλαξε τη γλώσσα στα αγγλικά', 'κάνε τη γλώσσα στα αγγλικά', 'switch to English', 'γράψε η αγγλική επανάσταση', 'write the Greek alphabet has 24 letters', 'κάνε τον τίτλο κόκκινο']) assert.equal(asksForTranslation(said), false, said);
  assert.equal(instantAction('γράψε η αγγλική επανάσταση', stressRoom()).action?.kind, 'write_on_board');
  assert.match(languageInstruction('el'), /exception.*another language/i);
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
  const { adjustTimer } = await import('../server/ai/timerRule');
  const on = { classTimer: { label: '', durationSeconds: 600, running: true, endsAt: Date.now() + 300_000, remainingSeconds: 300 } } as never;
  const off = { classTimer: null } as never;
  const secs = (t: string, room: never) => (adjustTimer(t, room) as { seconds?: number } | null)?.seconds;
  assert.deepEqual(adjustTimer('δώσε τους άλλα δύο λεπτά', on), { kind: 'adjust_timer', seconds: 120 });
  assert.equal(secs('two more minutes', on), 120);
  assert.equal(secs('add one and a half minutes', on), 90);
  assert.equal(secs('κόψε ένα λεπτό', on), -60);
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

test('«απάντησα στη Μαρία» ticks off her open question, and only when it is clear which', async () => {
  const { answeredQuestion } = await import('../server/ai/voiceCommandEngine');
  const q = (id: string, authorName: string, more = {}) => ({ id, authorName, clientId: `c-${id}`, anonymous: false, text: 'Γιατί;', upvotes: 0, upvotedBy: [], answered: false, pinned: false, createdAt: 1, ...more });
  const room = (questions: unknown[], names: string[] = []) => ({ questions, students: names.map((name) => ({ name, clientId: name, online: true })) }) as never;
  const hers = room([q('a', 'Μαρία Ιωάννου'), q('b', 'Νίκος Παππάς')], ['Μαρία Ιωάννου', 'Νίκος Παππάς', 'Μαρίνα Λέκκα']);
  const id = (said: string, r = hers) => (answeredQuestion(said, r) as { questionId?: string } | null)?.questionId;
  for (const said of ['απάντησα στη Μαρία', 'απαντησα στη μαρια', 'απάντησα στην ερώτηση της Μαρίας', 'η ερώτηση της Μαρίας απαντήθηκε', 'I answered Maria’s question'.replace('Maria', 'Μαρία')]) assert.equal(id(said), 'a', said);
  assert.equal(id('απάντησα στον Νίκο'), 'b');
  assert.equal(id('I answered Maria', room([q('m', 'Maria Jones')])), 'm');
  assert.equal(id("I've answered Maria's question", room([q('m', 'Maria Jones')])), 'm');
  // Not clear, or nothing to tick off: left to the planner.
  assert.equal(id('απάντησα στη Μαρία', room([q('a', 'Μαρία Ι.'), q('c', 'Μαρία Ι.')])), undefined);
  assert.equal(id('απάντησα στη Μαρία', room([q('a', 'Μαρία Ι.'), q('c', 'Μαρία Κ.')])), undefined);
  assert.equal(id('απάντησα στη Μαρία', room([q('a', 'Μαρία', { answered: true })])), undefined);
  assert.equal(id('απάντησα στη Μαρία', room([q('a', 'Μαρία', { anonymous: true })])), undefined, 'a name would give away who asked');
  assert.equal(id('απάντησα στη Μαρία', room([q('a', 'Μαρίνα Λέκκα')], ['Μαρία Ιωάννου', 'Μαρίνα Λέκκα'])), undefined);
  assert.equal(id('απάντησα σε όλους'), undefined);
});

test('a reply never claims something was recorded when nothing was', async () => {
  const { claimsUndoneWork } = await import('../server/ai/voiceCommandEngine');
  const answer = (reply: string) => [{ kind: 'answer' as const, reply }];
  assert.equal(claimsUndoneWork('απάντησα στη Μαρία', answer('Καταγράφηκε ότι απαντήσατε στη Μαρία.')), true);
  assert.equal(claimsUndoneWork('I answered Maria', answer('Noted, you answered Maria.')), true);
  assert.equal(claimsUndoneWork('απάντησα στη Μαρία', [{ kind: 'qa_answered', target: 'q1' }]), false);
  assert.equal(claimsUndoneWork('τι ρώτησε η Μαρία', answer('Σημειώθηκε μία ερώτηση για το ύψος.')), false);
  assert.equal(claimsUndoneWork('έστειλες το κουίζ', answer('Αποθηκεύτηκε, αλλά δεν στάλθηκε ακόμη.')), false);
  assert.equal(claimsUndoneWork('πόσοι είναι εδώ', answer('Είναι 12 μαθητές.')), false);
});

test('a definition request is told apart from a formula request', async () => {
  const { asksForDefinition } = await import('../server/ai/voiceCommandEngine');
  for (const t of ['γράψε τον ορισμό της ορμής', 'γράψε μου τον ορισμό της ταχύτητας', 'write a definition of inertia', 'define momentum on the board']) assert.equal(asksForDefinition(t), true, t);
  for (const t of ['γράψε τον τύπο της ορμής', 'γράψε το ορισμένο ολοκλήρωμα του χι', 'write a definite integral']) assert.equal(asksForDefinition(t), false, t);
});

test('«κάνε το κόκκινο» changes the selection, else what Lumina last touched, else asks the AI', async () => {
  const { restyleIt } = await import('../server/ai/voiceCommandEngine');
  const { buildVoiceContext } = await import('../server/ai/voiceContext');
  const room = stressRoom();
  const it = (said: string, pointed: object = { touchedId: 'st-formula' }) => restyleIt(said, room, pointed);
  for (const said of ['κάνε το κόκκινο', 'κανε το κοκκινο', 'κάν’ το κόκκινο', 'κάντο κόκκινο', 'Make it red.', 'color it red']) assert.deepEqual(it(said), { kind: 'edit_element', elementId: 'st-formula', color: 'red' }, said);
  assert.deepEqual(it('κάνε το πιο μεγάλο'), { kind: 'edit_element', elementId: 'st-formula', size: 'bigger' });
  assert.deepEqual(it('κάνε το κόκκινο και μεγαλύτερο'), { kind: 'edit_element', elementId: 'st-formula', color: 'red', size: 'bigger' });
  assert.deepEqual(it('make it smaller'), { kind: 'edit_element', elementId: 'st-formula', size: 'smaller' });
  assert.equal(it('κάνε το μπλε', { touchedId: 'st-formula', selectedIds: ['st-shape'] })?.elementId, 'st-shape');
  // Not certain, or more than a pronoun and a style.
  assert.equal(it('κάνε το κόκκινο', {}), null);
  assert.equal(it('κάνε το κόκκινο', { touchedId: 'gone' }), null);
  assert.equal(it('κάνε το κόκκινο', { touchedId: 'st-formula', selectedIds: ['st-shape', 'st-title'] }), null);
  for (const said of ['κάνε το τρίγωνο κόκκινο', 'κάνε το κουίζ', 'κάνε το ξανά', 'κάνε το κόκκινο και ωραίο', 'κάνε το κόκκινο και μπλε', 'make it a quiz', 'κάνε τον τίτλο κόκκινο']) assert.equal(it(said), null, said);
  const ctx = (extra: object) => buildVoiceContext(room, extra).text;
  assert.match(ctx({ touchedId: 'st-formula' }), /last wrote or changed #2: "it" means #2/);
  assert.doesNotMatch(ctx({ touchedId: 'st-formula', selectedIds: ['st-shape'] }), /last wrote or changed/);
  assert.doesNotMatch(ctx({ touchedId: 'gone' }), /last wrote or changed/);
});

test('«σβήσε το» removes the selection, else what Lumina last touched, and never clears the board', async () => {
  const { deleteIt, finishVoiceSteps, asksToDeleteIt, instantAction } = await import('../server/ai/voiceCommandEngine');
  const { buildVoiceContext } = await import('../server/ai/voiceContext');
  const room = stressRoom();
  const touched = { touchedId: 'st-formula' };
  const says = ['σβήσε το', 'σβήσ το', 'σβήσ’ το', "σβήσ' το τώρα", 'σβήστο', 'σβήστε το', 'σβήσε αυτό', 'σβήσε αυτό εδώ', 'διάγραψέ το', 'βγάλ’ το', 'βγάλε το από τον πίνακα', 'πέτα το', 'σε παρακαλώ σβήσε το', 'μπορείς να το σβήσεις;', 'Delete it.', 'delete this', 'erase that', 'remove it from the board', 'please remove that', 'clear it', 'get rid of it'];
  for (const said of says) {
    assert.deepEqual(instantAction(said, room, touched).action, { kind: 'delete_element', elementId: 'st-formula' }, said);
    assert.equal(instantAction(said, room, { ...touched, selectedIds: ['st-shape'] }).action?.elementId, 'st-shape', said);
    // Not certain which one: the AI plans it.
    for (const unsure of [{}, { touchedId: 'gone' }, { ...touched, selectedIds: ['st-shape', 'st-title'] }]) assert.equal(instantAction(said, room, unsure).action, null, said);
  }
  for (const said of ['σβήσε το σχήμα', 'σβήσε τον πίνακα', 'σβήσε τα όλα', 'σβήσε την τελευταία διαφάνεια', 'σβήσε το και γράψε Ορμή', 'delete the title', 'clear the board', 'delete it all', 'delete everything']) assert.equal(asksToDeleteIt(said), false, said);
  for (const said of ['σβήσε τον πίνακα', 'σβήσε τα όλα', 'delete it all', 'clear the board', 'clear everything']) assert.equal(instantAction(said, room, touched).action?.kind, 'clear_board', said);
  for (const said of ['αναίρεση', 'πάρ’ το πίσω', 'undo that', 'scratch that']) assert.equal(instantAction(said, room, touched).action?.kind, 'undo', said);
  assert.equal(deleteIt('σβήσε το σχήμα', room, touched), null);

  // Whatever the AI plans for "it", the board stays.
  const finish = (pointed: object) => finishVoiceSteps([{ kind: 'clear_board' }], { text: 'σβήσ’ το', room, ...pointed }, buildVoiceContext(room, pointed));
  assert.deepEqual(await finish(touched), [{ kind: 'delete_element', elementId: 'st-formula' }]);
  assert.deepEqual(await finish({}), [{ kind: 'none', reply: 'Which item should I remove?' }]);
});

test('a planner reply with a value that lost its name is mended, not thrown away', () => {
  const steps = [{ kind: 'delete_element', target: '#3' }, { kind: 'write_on_board', text: 'Κρούσεις, «Α: Β»' }];
  const plan = JSON.stringify(steps);
  assert.deepEqual(extractJsonObject(`{"steps":${plan},"Σβήνω το σχήμα, και γράφω: Κρούσεις"}`), { steps });
  assert.deepEqual(extractJsonObject(`{"Σβήνω το σχήμα","steps":${plan}}`), { steps });
  assert.deepEqual(extractJsonObject(`{"steps":${plan},"say" "Έγινε"}`), { steps, say: 'Έγινε' });
  assert.deepEqual(extractJsonObject('{"steps":[{"kind":"delete_element","target":"#3"},{"write_on_board","text":"Κρούσεις, «Α: Β»"}]}'), { steps });
  // A quote too few or too many, which turns the rest of the reply inside out.
  const full = { steps: [{ kind: 'delete_element', target: '#3' }, { kind: 'write_on_board', text: 'Κρούσεις, μέρος 1', color: 'black' }], say: 'Έγινε' };
  const good = JSON.stringify(full);
  for (const [from, to] of [['"#3"', '"#3'], ['"#3"', '"#3""'], ['"Κρούσεις, μέρος 1"', '"Κρούσεις, μέρος 1'], ['"black"', '"black'], ['"Έγινε"', '"Έγινε'], ['"#3"},', '"#3},\n '], ['"delete_element"', '"delete_element']]) {
    assert.deepEqual(extractJsonObject(good.replace(from, to)), full, `${from} → ${to}`);
  }
  assert.deepEqual(extractJsonObject('{"steps":[{"kind":"write_on_board","text":"Κρούσεις\nΟρμή"}]}'), { steps: [{ kind: 'write_on_board', text: 'Κρούσεις\nΟρμή' }] });
  // Cut off, or not JSON: still asked again. The log shows the structure and never the words.
  const fail = (raw: string) => { try { extractJsonObject(raw); } catch (e) { return e as Error; } throw new Error('parsed'); };
  for (const raw of ['{"steps":[{"kind":"answer","reply":"Η Μαρία είπε "ναι" χθες"}]}', '{"steps":[{"kind":"answer" 5}]}']) {
    const err = fail(raw);
    assert.ok(err instanceof GarbledReplyError);
    assert.match(err.message, /Shape: \('steps':\[\('kind':'<6>'/);
    assert.doesNotMatch(err.message, /Μαρία|ναι|χθες|answer/);
  }
});

test('a colour nobody asked for and a stray "cancel" are taken out of a plan', async () => {
  const { tidySteps } = await import('../server/ai/voiceCommandEngine');
  const red = { kind: 'write_on_board', text: 'Προσοχή', size: 'large', color: 'red' } as any;
  assert.deepEqual(tidySteps([red], 'γράψε με μεγάλα γράμματα προσοχή'), [{ kind: 'write_on_board', text: 'Προσοχή', size: 'large' }]);
  assert.deepEqual(tidySteps([red], 'γράψε προσοχή με κόκκινο'), [red]);
  assert.deepEqual(tidySteps([red], 'write warning in red'), [red]);
  assert.deepEqual(tidySteps([red], 'write the measured value'), [{ kind: 'write_on_board', text: 'Προσοχή', size: 'large' }]);
  assert.deepEqual(tidySteps([red], ''), [red], 'the live voice passes no sentence');
  const quiz = { kind: 'make_quiz', questionCount: 5 } as any;
  assert.deepEqual(tidySteps([{ kind: 'cancel' }, quiz], 'ναι αλλά με πέντε ερωτήσεις'), [quiz]);
  assert.deepEqual(tidySteps([{ kind: 'cancel' }], 'άκυρο'), [{ kind: 'cancel' }]);
});

test('a title that another slide already has goes on the open slide', async () => {
  const { titleOpenSlide } = await import('../server/ai/voiceCommandEngine');
  const pages = [{ title: 'Ενέργεια' }, { title: 'Ορμή' }, { title: 'Κρούσεις' }];
  const rename = (title: string, slideNumber?: number) => ({ kind: 'rename_slide', title, ...(slideNumber ? { slideNumber } : {}) }) as any;
  assert.deepEqual(titleOpenSlide([rename('Κρούσεις', 3)], pages), [rename('Κρούσεις')]);
  assert.deepEqual(titleOpenSlide([rename('Ώθηση', 2)], pages), [rename('Ώθηση', 2)], 'a new name for another slide stays there');
  assert.deepEqual(titleOpenSlide([rename('Κρούσεις')], pages), [rename('Κρούσεις')]);
});
