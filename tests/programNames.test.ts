import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { evenNames, logicalRead, nameTwice, ownTitle, realInWhole, renamed, rightTypes, shortDeclarations, usedOnly, givenOnly, vagueNames, variablesOf } from '../shared/lab/programNames';
import { runProgram } from '../shared/lab/program';
import { programRule, writeProgram } from '../server/ai/programs';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import type { RoomState, TextElement } from '../shared/types';

const room = (elements: unknown[] = []): RoomState => ({ code: 'T', subject: 'Πληροφορική', language: 'el', currentPageId: 'p', pages: [{ id: 'p', title: '', elements }] } as unknown as RoomState);
const code = (text: string, id = 'c1'): TextElement => ({ id, kind: 'text', x: 60, y: 84, text, color: '#000', fontSize: 30, code: 'glossa', createdAt: 1 } as TextElement);
const say = (words: string, r = room()) => programRule(words, r);
afterEach(() => { setJsonAIForTests(null); looks.length = 0; verdicts.length = 0; });
/** One answer after the other; the requests it was given are kept. */
const replies = (...all: unknown[]) => { const asked: string[] = []; setJsonAIForTests((async (p: { userPrompt: string }) => { if (/right answer\?$/.test(p.userPrompt)) { looks.push(p.userPrompt); return { raw: { wrong: verdicts.shift() ?? '' }, providerUsed: 'anthropic' }; } asked.push(p.userPrompt); return { raw: all.shift(), providerUsed: 'anthropic' }; }) as never); return asked; };
/** What the second look was given, and what it says next. */
const looks: string[] = [], verdicts: string[] = [];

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

const RUNNERS = (...middle: string[]) => ['ΠΡΟΓΡΑΜΜΑ Τρεις_πρώτοι', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΚΕΡΑΙΕΣ: i, j, πλήθος', 'ΠΡΑΓΜΑΤΙΚΕΣ: χρόνος[8], χρόνος_προσωρινός', 'ΧΑΡΑΚΤΗΡΕΣ: όνομα[8], όνομα_προσωρινό', 'ΑΡΧΗ', 'ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 8', 'ΔΙΑΒΑΣΕ όνομα[i], χρόνος[i]', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', ...middle, 'ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 3', 'ΓΡΑΨΕ όνομα[i]', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'];
const SORTED = RUNNERS('ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 8', 'ΓΙΑ j ΑΠΟ 8 ΜΕΧΡΙ i ΜΕ_ΒΗΜΑ -1', 'ΑΝ χρόνος[j-1] > χρόνος[j] ΤΟΤΕ', 'χρόνος_προσωρινός ← χρόνος[j-1]', 'χρόνος[j-1] ← χρόνος[j]', 'χρόνος[j] ← χρόνος_προσωρινός', 'όνομα_προσωρινό ← όνομα[j-1]', 'όνομα[j-1] ← όνομα[j]', 'όνομα[j] ← όνομα_προσωρινό', 'ΤΕΛΟΣ_ΑΝ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ');

test('a program that runs and gives a wrong answer is written again, and the teacher is told when it stays so', async () => {
  const step = { kind: 'write_program', text: 'διαβάζει ονόματα και χρόνους 8 δρομέων και εμφανίζει τους τρεις πρώτους', program: 'program' } as const, says = 'Εμφανίζει τους τρεις που δόθηκαν πρώτοι, όχι τους ταχύτερους.';
  verdicts.push(says);
  const asked = replies({ lines: RUNNERS(), reply: '' }, { lines: SORTED, reply: '' });
  const out = await writeProgram({ ...step }, room());
  assert.equal(asked.length, 2);
  assert.ok(asked[1].includes(says));
  // It is given what was typed in and what was really shown.
  assert.match(looks[0], /Typed in, in order: Άννα, \d+, .*\n\nIt showed:\nΆννα\n/);
  assert.match(out.text!, /ΑΝ χρόνος\[j-1\] > χρόνος\[j\] ΤΟΤΕ/);
  assert.equal(out.teacherNote, undefined);
  // The variable that nothing uses is gone.
  assert.match(out.text!, /ΑΚΕΡΑΙΕΣ: i, j\n/);
  verdicts.push(says);
  replies({ lines: RUNNERS(), reply: '' }, { lines: [], reply: '' });
  const same = await writeProgram({ ...step }, room());
  assert.ok(same.text && same.teacherNote!.includes(says));
  // Three commands one after the other are not looked at a second time.
  looks.length = 0;
  replies({ lines: ['ΠΡΟΓΡΑΜΜΑ Διπλάσιο', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΚΕΡΑΙΕΣ: αριθμός', 'ΑΡΧΗ', 'ΔΙΑΒΑΣΕ αριθμός', 'ΓΡΑΨΕ αριθμός * 2', 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'], reply: '' });
  await writeProgram({ kind: 'write_program', text: 'το διπλάσιο ενός αριθμού', program: 'program' }, room());
  assert.equal(looks.length, 0);
});

test('only what is used is declared', () => {
  const two = `ΠΡΟΓΡΑΜΜΑ Δοκιμή\nΜΕΤΑΒΛΗΤΕΣ\n   ΑΚΕΡΑΙΕΣ: i, μήνας, ηλικία\n   ΛΟΓΙΚΕΣ: βρέθηκε\nΑΡΧΗ\n   ΔΙΑΒΑΣΕ ηλικία\n   ΚΑΛΕΣΕ Δείξε(ηλικία)\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\nΔΙΑΔΙΚΑΣΙΑ Δείξε(έτη)\nΜΕΤΑΒΛΗΤΕΣ\n   ΑΚΕΡΑΙΕΣ: έτη, i\nΑΡΧΗ\n   ΓΡΑΨΕ 'i: ', έτη\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`;
  const none = "ΠΡΟΓΡΑΜΜΑ Χαιρετισμός\nΜΕΤΑΒΛΗΤΕΣ\n   ΧΑΡΑΚΤΗΡΕΣ: όνομα\nΑΡΧΗ\n   ΓΡΑΨΕ 'Γεια'\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ";
  assert.equal(usedOnly(none), none.replace('ΜΕΤΑΒΛΗΤΕΣ\n   ΧΑΡΑΚΤΗΡΕΣ: όνομα\n', ''), 'no heading with nothing under it');
  assert.equal(usedOnly(two), two.replace('i, μήνας, ηλικία\n   ΛΟΓΙΚΕΣ: βρέθηκε', 'ηλικία').replace('έτη, i', 'έτη'));
});

test('a program, its functions and its variables have different names', async () => {
  const circle = (title: string, v: string, f: string) => `ΠΡΟΓΡΑΜΜΑ ${title}\nΜΕΤΑΒΛΗΤΕΣ\n   ΠΡΑΓΜΑΤΙΚΕΣ: ακτίνα, ${v}\nΑΡΧΗ\n   ΔΙΑΒΑΣΕ ακτίνα\n   ${v} ← ${f}(ακτίνα)\n   ΓΡΑΨΕ ${v}\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\nΣΥΝΑΡΤΗΣΗ ${f}(ακτίνα): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\n   ΠΡΑΓΜΑΤΙΚΕΣ: ακτίνα\nΑΡΧΗ\n   ${f} ← 3.14 * ακτίνα ^ 2\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ`;
  const live = circle('Εμβαδόν_κύκλου', 'εμβαδόν', 'Εμβαδόν_κύκλου'), right = circle('Κύριο_πρόγραμμα', 'εμβαδόν', 'Εμβαδόν_κύκλου');
  assert.equal(ownTitle(live), right);
  assert.deepEqual(runProgram(right)?.result.output, runProgram(live)?.result.output);
  const fine = circle('Κύκλος', 'εμβαδόν', 'Εμβαδόν_κύκλου');
  assert.equal(ownTitle(fine), fine);
  assert.equal(nameTwice(fine), null);
  assert.equal(nameTwice(circle('Κύκλος', 'εμβαδόν', 'Εμβαδόν')), 'εμβαδόν');
  const asked = replies({ lines: circle('Κύκλος', 'εμβαδόν', 'Εμβαδόν').split('\n'), reply: '' }, { lines: fine.split('\n'), reply: '' });
  const made = await writeProgram({ kind: 'write_program', text: 'εμβαδόν κύκλου με συνάρτηση', program: 'program' }, room());
  assert.equal(made.text, fine);
  assert.match(asked[1], /«εμβαδόν» is a variable and also the name of a function/);
});

test('a yes or no is typed as text', async () => {
  const hotel = (kind: string, name: string, test: string) => `ΠΡΟΓΡΑΜΜΑ Ξενοδοχείο\nΜΕΤΑΒΛΗΤΕΣ\n   ΑΚΕΡΑΙΕΣ: i, πλήθος_γεμάτων\n   ${kind}: ${name}[20]\nΑΡΧΗ\n   πλήθος_γεμάτων ← 0\n   ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 20\n      ΔΙΑΒΑΣΕ ${name}[i]\n      ΑΝ ${test} ΤΟΤΕ\n         πλήθος_γεμάτων ← πλήθος_γεμάτων + 1\n      ΤΕΛΟΣ_ΑΝ\n   ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\n   ΓΡΑΨΕ πλήθος_γεμάτων\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;
  const live = hotel('ΛΟΓΙΚΕΣ', 'γεμάτο', 'γεμάτο[i]'), right = hotel('ΧΑΡΑΚΤΗΡΕΣ', 'απάντηση', "απάντηση[i] = 'ΝΑΙ'");
  assert.equal(logicalRead(live), 'γεμάτο');
  assert.equal(logicalRead(right), null);
  const asked = replies({ lines: live.split('\n'), reply: '' }, { lines: right.split('\n'), reply: '' });
  const made = await writeProgram({ kind: 'write_program', text: 'ένα ξενοδοχείο με 20 δωμάτια, ποια είναι γεμάτα', program: 'program' }, room());
  assert.equal(made.text, right);
  assert.match(asked[1], /Read the answer as text/);
});

test('a declaration too long for the board goes on a second line of its kind', () => {
  const long = `ΠΡΟΓΡΑΜΜΑ Πωλήσεις\nΜΕΤΑΒΛΗΤΕΣ\n   ΠΡΑΓΜΑΤΙΚΕΣ: πωλήσεις[10, 12], σύνολο_καταστήματος[10], σύνολο_μήνα[12], μέγιστο_σύνολο, ελάχιστο_σύνολο\nΑΡΧΗ\n   μέγιστο_σύνολο ← 1\n   ΓΡΑΨΕ μέγιστο_σύνολο\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;
  const out = shortDeclarations(long);
  assert.deepEqual(out.split('\n').slice(2, 4), ['   ΠΡΑΓΜΑΤΙΚΕΣ: πωλήσεις[10, 12], σύνολο_καταστήματος[10], σύνολο_μήνα[12]', '   ΠΡΑΓΜΑΤΙΚΕΣ: μέγιστο_σύνολο, ελάχιστο_σύνολο']);
  assert.deepEqual(runProgram(out)?.result.output, runProgram(long)?.result.output);
  assert.equal(shortDeclarations(out), out);
});

test('what an algorithm sets by itself at once is not among its data', () => {
  const sum = (data: string) => `Αλγόριθμος Άθροισμα_100\n${data}   πλήθος ← 100\n   άθροισμα ← 0\n   Για i από 1 μέχρι πλήθος\n      Διάβασε αριθμός\n      άθροισμα ← άθροισμα + αριθμός\n   Τέλος_επανάληψης\n   Εμφάνισε άθροισμα\nΤέλος Άθροισμα_100`;
  assert.equal(givenOnly(sum('   Δεδομένα // πλήθος //\n')), sum(''));
  assert.equal(givenOnly(sum('   Δεδομένα // πλήθος, όριο //\n')), sum('   Δεδομένα // όριο //\n'));
  // Given and changed later on: it stays.
  const kept = 'Αλγόριθμος Διαίρεση\n   Δεδομένα // χ, ψ //\n   πηλίκο ← 0\n   Όσο χ >= ψ επανάλαβε\n      χ ← χ - ψ\n      πηλίκο ← πηλίκο + 1\n   Τέλος_επανάληψης\n   χ ← 0\n   Εμφάνισε πηλίκο\nΤέλος Διαίρεση';
  assert.equal(givenOnly(kept), kept);
});
