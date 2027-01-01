import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { evenNames, realInWhole, renamed, rightTypes, vagueNames, variablesOf } from '../shared/lab/programNames';
import { runProgram } from '../shared/lab/program';
import { programRule, writeProgram } from '../server/ai/programs';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import type { RoomState, TextElement } from '../shared/types';

const room = (elements: unknown[] = []): RoomState => ({ code: 'T', subject: 'Πληροφορική', language: 'el', currentPageId: 'p', pages: [{ id: 'p', title: '', elements }] } as unknown as RoomState);
const code = (text: string, id = 'c1'): TextElement => ({ id, kind: 'text', x: 60, y: 84, text, color: '#000', fontSize: 30, code: 'glossa', createdAt: 1 } as TextElement);
const say = (words: string, r = room()) => programRule(words, r);
afterEach(() => setJsonAIForTests(null));
/** One answer after the other; the requests it was given are kept. */
const replies = (...all: unknown[]) => { const asked: string[] = []; setJsonAIForTests((async (p: { userPrompt: string }) => { asked.push(p.userPrompt); return { raw: all.shift(), providerUsed: 'anthropic' }; }) as never); return asked; };

const SHOPS = ['ΠΡΟΓΡΑΜΜΑ Πωλήσεις_έτους', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΚΕΡΑΙΕΣ: i, j, κατάστημα, ΜΕΓΙΣΤΟ', 'ΠΡΑΓΜΑΤΙΚΕΣ: Σ, Τ_ΚΑΤ[2], θ[2, 3]', 'ΑΡΧΗ', 'Για i από 1 μέχρι 2', 'Σ ← 0', 'Για j από 1 μέχρι 3', 'ΔΙΑΒΑΣΕ θ[i, j]', 'Σ ← Σ + θ[i, j]', 'Τέλος_επανάληψης', 'Τ_ΚΑΤ[i] ← Σ', 'Τέλος_επανάληψης', 'ΜΕΓΙΣΤΟ ← Τ_ΚΑΤ[1]', 'κατάστημα ← 1', 'Αν Τ_ΚΑΤ[2] > ΜΕΓΙΣΤΟ τότε', 'ΜΕΓΙΣΤΟ ← Τ_ΚΑΤ[2]', 'κατάστημα ← 2', 'Τέλος_αν', "ΓΡΑΨΕ 'Σ και θ: ', κατάστημα, ' με ', ΜΕΓΙΣΤΟ", 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'];

test('a name that says nothing is found, one of the exercise itself is kept', () => {
  assert.deepEqual(vagueNames(SHOPS.join('\n'), 'πωλήσεις δύο καταστημάτων'), ['ΜΕΓΙΣΤΟ', 'Σ', 'Τ_ΚΑΤ', 'θ']);
  const p = (...lines: string[]) => ['Αλγόριθμος Δοκιμή', ...lines, 'Τέλος Δοκιμή'].join('\n');
  for (const good of ['ώρες', 'χρέωση', 'μέση_θερμοκρασία', 'μέρες_πάνω_από_τη_μέση', 'κόστος_με_ΦΠΑ', 'αριθμός1', 'max', 'τιμή', 'όνομα']) assert.deepEqual(vagueNames(p(`${good} ← 1`, `Εμφάνισε ${good}`), 'ώρες και τιμές'), [], good);
  for (const bad of ['x', 'Σ', 'ΜΟ', 'εμβ', 'αθρ', 'Τ_ΚΑΤ', 'temp', 'θ1', 'ΒΑΘΜΟΣ']) assert.deepEqual(vagueNames(p(`${bad} ← 1`, `Εμφάνισε ${bad}`), 'το εμβαδόν'), [bad], bad);
  assert.deepEqual(vagueNames(p('Διάβασε x', 'Εμφάνισε x'), 'διαβάζει τη μεταβλητή x'), []);
  assert.deepEqual(vagueNames(p('Για i από 1 μέχρι 3', 'Διάβασε Α[i]', 'Τέλος_επανάληψης'), 'πίνακα Α[3]'), []);
  assert.deepEqual(variablesOf(p('i ← 1', 'Όσο i < 3 επανάλαβε', 'i ← i + 1', 'Τέλος_επανάληψης')), []);
});

test('a name changes everywhere at once and nothing else does', () => {
  const before = rightTypes(SHOPS.join('\n')), after = renamed(before, [{ old: 'Σ', new: 'σύνολο' }, { old: 'θ', new: 'πωλήσεις' }, { old: 'Τ_ΚΑΤ', new: 'σύνολο_καταστήματος' }, { old: 'ΜΕΓΙΣΤΟ', new: 'μέγιστο σύνολο' }])!;
  assert.match(after, /'Σ και θ: '/);
  assert.match(after, /σύνολο ← σύνολο \+ πωλήσεις\[i, j\]/);
  assert.match(after, /μέγιστο_σύνολο ← σύνολο_καταστήματος\[2\]/);
  assert.deepEqual(runProgram(after)!.result.output, runProgram(before)!.result.output);
  assert.deepEqual(vagueNames(after, ''), []);
  for (const no of ['τέλος', 'κατάστημα', '2α', 'α+β', '']) assert.equal(renamed(before, [{ old: 'Σ', new: no }]), null, no);
  assert.equal(renamed(before, [{ old: 'Σ', new: 'ποσό' }, { old: 'θ', new: 'ποσό' }]), null);
  assert.match(evenNames("Αλγόριθμος Κόστος\nΔιάβασε Τιμή\nΣύνολο ← Τιμή\nΕμφάνισε 'Σύνολο', Σύνολο\nΤέλος Κόστος"), /σύνολο ← τιμή\nΕμφάνισε 'Σύνολο', σύνολο/);
});

test('a whole number is never given a real value', () => {
  assert.equal(realInWhole(SHOPS.join('\n'))!.name, 'ΜΕΓΙΣΤΟ');
  const right = rightTypes(SHOPS.join('\n')).split('\n');
  assert.deepEqual([right[2], right[3]], ['ΑΚΕΡΑΙΕΣ: i, j, κατάστημα', 'ΠΡΑΓΜΑΤΙΚΕΣ: Σ, Τ_ΚΑΤ[2], θ[2, 3], ΜΕΓΙΣΤΟ']);
  const mean = (kinds: string, line: string) => `ΠΡΟΓΡΑΜΜΑ Δοκιμή\nΜΕΤΑΒΛΗΤΕΣ\n${kinds}\nΑΡΧΗ\nΔΙΑΒΑΣΕ πόντοι\n${line}\nΓΡΑΨΕ πόντοι\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;
  assert.match(rightTypes(mean('ΑΚΕΡΑΙΕΣ: πόντοι, μέσος', 'μέσος ← πόντοι / 2')), /ΑΚΕΡΑΙΕΣ: πόντοι\nΠΡΑΓΜΑΤΙΚΕΣ: μέσος/);
  for (const fine of ['μέσος ← πόντοι DIV 2', 'μέσος ← Α_Μ(πόντοι / 2)', 'μέσος ← πόντοι * 2 - 1']) assert.equal(realInWhole(mean('ΑΚΕΡΑΙΕΣ: πόντοι, μέσος', fine)), null, fine);
  assert.match(rightTypes('ΠΡΟΓΡΑΜΜΑ Κύκλοι\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: ακτίνα\nΑΡΧΗ\nΔΙΑΒΑΣΕ ακτίνα\nΓΡΑΨΕ Εμβαδόν(ακτίνα)\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\nΣΥΝΑΡΤΗΣΗ Εμβαδόν(ακτίνα): ΑΚΕΡΑΙΑ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: ακτίνα\nΑΡΧΗ\nΕμβαδόν ← 3.14 * ακτίνα ^ 2\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ'), /Εμβαδόν\(ακτίνα\): ΠΡΑΓΜΑΤΙΚΗ/);
});

test('a program is asked for in every order of words, in Greek and in English', () => {
  for (const words of ['φτιάξε ένα πρόγραμμα σε γλώσσα που εμφανίζει γεια', 'γράψε σε γλώσσα ένα πρόγραμμα που τυπώνει γεια', 'φτιάξε πρόγραμμα στη γλώσσα που να λέει γεια', 'θέλω ένα πρόγραμμα σε glossa που εμφανίζει γεια']) {
    const a = say(words)!;
    assert.equal(a.text, "ΠΡΟΓΡΑΜΜΑ Χαιρετισμός\nΑΡΧΗ\n   ΓΡΑΨΕ 'Γεια'\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ", words);
    assert.deepEqual(runProgram(a.text!)!.result.output, ['Γεια']);
  }
  assert.match(say('build a program in glossa that prints hi')!.text!, /ΓΡΑΨΕ 'Hi'/);
  assert.match(say('γράψε αλγόριθμο που εμφανίζει το μήνυμα τέλος μαθήματος')!.text!, /Εμφάνισε 'Τέλος μαθήματος'/);
  assert.equal(say('γράψε πρόγραμμα σε python που εμφανίζει γεια σου κόσμε')!.text, 'print("Γεια σου κόσμε")');
  for (const words of ['γράψε σε γλώσσα ένα πρόγραμμα που υπολογίζει τον φόρο', 'προγραμμάτισε σε γλώσσα ένα παιχνίδι που μαντεύεις έναν αριθμό', 'κώδικα σε γλώσσα για τον λογαριασμό του ρεύματος', 'γράψε πρόγραμμα σε γλώσσα που διαβάζει το όνομα και λέει γεια', 'φτιάξε πρόγραμμα σε γλώσσα που εμφανίζει το μήνυμα γεια 10 φορές', 'build a program in glossa that reads two numbers and prints the sum', 'write a glossa program that finds the largest of ten marks']) {
    const a = say(words);
    assert.deepEqual([a?.kind, a?.program], ['write_program', 'program'], words);
  }
  for (const words of ['write the program of the school trip', 'write a program in glossa that prints the sum and then draw its flowchart', 'make a program for the day']) assert.equal(say(words), null, words);
});

test('the program of the AI gets its types, its capitals and names of the problem', async () => {
  const asked = replies({ lines: SHOPS, reply: '' }, { names: [{ old: 'ΜΕΓΙΣΤΟ', new: 'μέγιστο_σύνολο' }, { old: 'Σ', new: 'σύνολο' }, { old: 'Τ_ΚΑΤ', new: 'Σύνολο_καταστήματος' }, { old: 'θ', new: 'x' }, { old: 'κατάστημα', new: 'μαγαζί' }] });
  const out = await writeProgram({ kind: 'write_program', text: 'πρόγραμμα σε γλώσσα για τις πωλήσεις δύο καταστημάτων', program: 'program' }, room());
  assert.match(asked[1], /Names to change: Σ, Τ_ΚΑΤ, θ, ΜΕΓΙΣΤΟ$/);
  assert.match(out.text!, /ΠΡΑΓΜΑΤΙΚΕΣ: σύνολο, σύνολο_καταστήματος\[2\], θ\[2, 3\], μέγιστο_σύνολο/);
  assert.match(out.text!, /ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 2/);
  assert.match(out.text!, /ΑΝ σύνολο_καταστήματος\[2\] > μέγιστο_σύνολο ΤΟΤΕ/);
  // A name that was not asked about stays, and «x» is no better than «θ».
  assert.ok(out.text!.includes('κατάστημα ← 2') && !/\bx\b/.test(out.text!));
  // With good names nothing more is asked.
  const once = replies({ lines: ['ΠΡΟΓΡΑΜΜΑ Πάρκινγκ', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΚΕΡΑΙΕΣ: ώρες, χρέωση', 'ΑΡΧΗ', 'ΔΙΑΒΑΣΕ ώρες', 'χρέωση ← ώρες * 2', 'ΓΡΑΨΕ χρέωση', 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'], reply: '' });
  await writeProgram({ kind: 'write_program', text: 'πάρκινγκ', program: 'program' }, room());
  assert.equal(once.length, 1);
});

test('clearer names are given to the program on the slide, one by name or all of them', async () => {
  const here = room([code("Αλγόριθμος Ηλικίες\n   Διάβασε x\n   Εμφάνισε x\nΤέλος Ηλικίες")]);
  for (const words of ['βάλε πιο καθαρά ονόματα στις μεταβλητές', 'άλλαξε τα ονόματα των μεταβλητών για να φαίνεται τι είναι', 'use clearer variable names']) {
    const a = say(words, here)!;
    assert.deepEqual([a?.kind, a?.elementId], ['write_program', 'c1'], words);
    replies({ names: [{ old: 'x', new: 'ηλικία' }] });
    assert.equal((await writeProgram(a, here)).text, 'Αλγόριθμος Ηλικίες\n   Διάβασε ηλικία\n   Εμφάνισε ηλικία\nΤέλος Ηλικίες');
  }
  for (const words of ['μετονόμασε τη μεταβλητή x σε ηλικία', 'άλλαξε το όνομα της μεταβλητής x σε ηλικία', 'άλλαξε το x σε ηλικία']) assert.match(say(words, here)?.text ?? '', /Διάβασε ηλικία\n {3}Εμφάνισε ηλικία/, words);
  assert.match(say('rename x to age', here)!.text!, /Διάβασε age\n {3}Εμφάνισε age/);
});
