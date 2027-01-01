import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoomState, VoiceAction } from '../shared/types';
import { isProgram, labForm, mendGlossa, piecesOf, runProgram, startsFromZero, tidyProgram, valueTable, withLoop } from '../shared/lab/program';
import { organise } from '../shared/diagram/organise';
import { runGlossa } from '../shared/lab/glossa';
import { commandForm, everyReady, readyProgram, written } from '../server/ai/readyPrograms';
import { solvedByProgram, writeProgram } from '../server/ai/programs';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { stressRoom } from './benchmarks/stressIntents';

const SUM = 'Αλγόριθμος Άθροισμα\n   Σ ← 0\n   Για i από 1 μέχρι 100\n      Σ ← Σ + i\n   Τέλος_επανάληψης\n   Εμφάνισε Σ\nΤέλος Άθροισμα';
/** An informatics class, with this program on the slide. */
const room = (program = '', subject = 'Πληροφορική'): RoomState => {
  const r = stressRoom() as RoomState, page = r.pages.find((p) => p.id === r.currentPageId)!;
  Object.assign(r, { subject, language: 'el', pinnedWidgets: [] });
  page.elements = program ? [{ id: 'p1', kind: 'text', x: 60, y: 84, text: program, code: 'glossa', color: '#0f172a', fontSize: 28, createdAt: 1 }] : [];
  return r;
};
const say = (text: string, r = room()): VoiceAction | null => instantAction(text, r).action as VoiceAction | null;

test('every ready program runs, as an algorithm and as a program', () => {
  assert.ok(everyReady().length > 20);
  for (const ready of everyReady()) for (const form of ['algorithm', 'program'] as const) {
    const { text } = written(ready, form), run = runProgram(text);
    assert.ok(run && isProgram(text), text);
    assert.equal(run.result.error ?? null, null, `${text}\n${run.result.error?.message}`);
    assert.ok(run.result.output.length || /Αποτελέσματα|Δεδομένα/i.test(text), text);
    assert.equal(tidyProgram(text, 'glossa'), text, 'written as it is tidied');
  }
});

test('a program is written with its steps set in and its own signs', () => {
  assert.equal(tidyProgram('Αλγόριθμος Άθροισμα\nΣ <- 0\nΓια i από 1 μέχρι 100\nΣ <- Σ + i\nΤέλος επανάληψης\nΕμφάνισε Σ\nΤέλος Άθροισμα', 'glossa'), SUM);
  assert.deepEqual(piecesOf("Εμφάνισε 'Για' ! σχόλιο", 'glossa').filter((p) => p.as).map((p) => [p.s.trim(), p.as]), [['Εμφάνισε', 'key'], ["'Για'", 'text'], ['! σχόλιο', 'note']]);
});

test('the table of values and the output are what the program really does', () => {
  const run = runProgram(SUM)!, table = valueTable(run)!;
  assert.deepEqual(run.result.output, ['5050']);
  assert.deepEqual(table.rows.slice(-1)[0].filter(Boolean), ['100', '5050', '5050']);
  for (const as of ['while', 'until'] as const) assert.deepEqual(runProgram(withLoop(SUM, as)!)!.result.output, ['5050']);
  const { code, input } = labForm(written(everyReady().find((p) => /φυσαλ/i.test(written(p, 'algorithm').text))!, 'algorithm').text);
  assert.equal(runGlossa(code, input.trim().split(/\s+/)).error ?? null, null);
});

test('algorithms, commands and facts of informatics are written at once', () => {
  for (const [said, wanted] of [
    ['γράψε έναν αλγόριθμο που βρίσκει το άθροισμα των αριθμών από το 1 ως το 100', /Για i από 1 μέχρι 100/],
    ['γράψε τον αλγόριθμο της φυσαλίδας', /Για j από Ν μέχρι i με_βήμα -1/], ['δείξε την ταξινόμηση φυσαλίδας', /Φυσαλίδα/],
    ['γράψε τον αλγόριθμο της σειριακής αναζήτησης', /βρέθηκε = ψευδής/],
    ['γράψε τη σύνταξη της Αν', /^Αν συνθήκη τότε\n {3}εντολές_1\nΑλλιώς/], ['γράψε τη δομή επανάληψης Για', /^Για μεταβλητή/],
    ['γράψε for i in range(10)', /^for i in range\(10\)$/], ['γράψε print hello world σε python', /^print\("hello world"\)$/],
  ] as const) {
    const a = say(said);
    assert.equal(a?.kind, 'write_on_board', said);
    assert.match(a!.text!, wanted, said);
    assert.ok(a!.code, said);
  }
  for (const [said, wanted] of [
    ['γράψε τα κριτήρια ενός αλγορίθμου', /Περατότητα/], ['γράψε τους τύπους δεδομένων της ΓΛΩΣΣΑΣ', /Ακέραιος/],
    ['γράψε τι είναι η μεταβλητή', /^Μεταβλητή: /], ['γράψε τον ορισμό της στοίβας', /LIFO/],
  ] as const) assert.match(say(said)?.text ?? '', wanted, said);
  assert.match(say('πόσο κάνει 17 div 5')?.reply ?? '', /= 3/);
  assert.match(say('πόσο κάνει 17 mod 5')?.reply ?? '', /= 2/);
  assert.equal(say('σχεδίασε έναν πίνακα με πέντε θέσεις και τιμές 3, 8, 1, 9, 4')?.kind, 'organise');
  assert.equal(say('σχεδίασε μια στοίβα με τα στοιχεία 5, 7, 2')?.diagram?.spec.type, 'table');
});

test('what is asked about the program on the slide is answered from running it', () => {
  const r = room(SUM);
  assert.match(say('τι θα εμφανίσει ο αλγόριθμος', r)?.reply ?? '', /5050/);
  assert.match(say('πόσες φορές θα εκτελεστεί η επανάληψη', r)?.reply ?? '', /100 φορές/);
  assert.equal(say('κάνε τον πίνακα τιμών', r)?.near, 'p1');
  // Each value under its own variable, also in a row that starts with an empty cell.
  const bubble = say('κάνε τον πίνακα τιμών για 5, 8, 3', room(readyProgram('φυσαλιδασ', 'algorithm')!.text))!.diagram!.spec as unknown as { head: string[]; rows: string[][] };
  const at = (name: string) => bubble.rows.map((row) => row[bubble.head.indexOf(name)]).filter(Boolean);
  assert.deepEqual([at('i'), at('j'), at('temp')], [['2', '3'], ['3', '2', '3'], ['8', '5']]);
  assert.deepEqual([at('Α').slice(-1), at('Έξοδος')], [['3, 5, 8'], ['3 5 8']]);
  for (const said of ['γράψε τον αλγόριθμο με Όσο αντί για Για', 'κάν’ το με Όσο']) assert.match(say(said, r)?.text ?? '', /i ← 1\n {3}Όσο i <= 100/, said);
  assert.match(say('γράψε τον αλγόριθμο σε python', r)?.text ?? '', /for i in range\(1, 101\)/);
  const changed = say('άλλαξε το 100 σε 50', r);
  assert.equal(changed?.elementId, 'p1');
  assert.equal(changed?.text, SUM.replace('100', '50'));
  assert.deepEqual([say('σβήσε τον αλγόριθμο', r)?.kind, say('κάνε τον αλγόριθμο κόκκινο', r)?.color], ['delete_element', 'red']);
  assert.match(say('τρέξε το πρόγραμμα')?.reply ?? '', /no program/i);
});

test('a command said in words is written as a program writes it, and an expression is worked out', () => {
  for (const [said, wanted] of [
    ['γράψε i παίρνει την τιμή i συν 1', 'i ← i + 1'], ['γράψε το σίγμα παίρνει την τιμή μηδέν', 'Σ ← 0'], ['γράψε χ mod 2 ίσον 0', 'χ mod 2 = 0'],
    ['γράψε την εντολή εκχώρησης', 'μεταβλητή ← έκφραση'],
  ]) assert.deepEqual([say(said)?.text, say(said)?.code], [wanted, 'glossa'], said);
  for (const said of ['γράψε ο Γιάννης παίρνει βραβείο', 'γράψε το νερό γίνεται πάγος']) assert.equal(say(said)?.code, undefined, said);
  assert.match(say('πόσο κάνει 7 div 2 συν 3')?.reply ?? '', /→ 6$/);
  assert.match(say('τι τιμή έχει η παράσταση 5 > 3 και 2 = 4')?.reply ?? '', /ΨΕΥΔΗΣ$/);
  assert.match(say('γράψε ένα παράδειγμα με την Όσο')?.text ?? '', /Όσο z <> 0/);
  assert.match(say('γράψε το σε python', room(SUM))?.text ?? '', /^total = 0/);
  assert.match(say('κάνε τον αλγόριθμο πρόγραμμα', room(SUM))?.text ?? '', /^ΠΡΟΓΡΑΜΜΑ/);
  const syntax = room('Για μεταβλητή από τιμή_1 μέχρι τιμή_2 με_βήμα β\n   εντολές\nΤέλος_επανάληψης');
  assert.match(say('γράψε ένα παράδειγμα από κάτω', syntax)?.text ?? '', /Για i από 1 μέχρι 10/);
});

test('ten numbers read into an array, in every form', () => {
  const ask = (rest: string) => say(`γράψε ένα πρόγραμμα σε ΓΛΩΣΣΑ που διαβάζει δέκα αριθμούς σε έναν πίνακα και ${rest}`);
  for (const [rest, wanted] of [['βρίσκει τον μεγαλύτερο', /^15/], ['βρίσκει τον μικρότερο', /^2/], ['υπολογίζει το άθροισμά τους', /^66/], ['υπολογίζει τον μέσο όρο τους', /^6\.6/], ['τους ταξινομεί σε αύξουσα σειρά', /^2,3,4/]] as const) {
    const step = ask(rest), run = runProgram(step?.text ?? '', { numbers: ['5', '8', '3', '12', '7', '10', '4', '9', '6', '2'] });
    assert.ok(run && !run.result.error, `${rest}: ${run?.result.error?.message}\n${step?.text}`);
    assert.match(step!.text!, /Α\[10\]/);
    assert.match(run.result.output.join(','), rest.includes('μεγαλύτερο') ? /^12/ : wanted, rest);
  }
  assert.equal(ask('εμφανίζει πόσοι είναι άρτιοι')?.kind, 'write_program');
});

test('small slips of a written program are put right, and a greatest value that starts from 0 is noticed', () => {
  const slips = 'Λύση:\nΠΡΟΓΡΑΜΜΑ Μέγιστος Πίνακα\nΜΕΤΑΒΛΗΤΕΣ ΑΚΕΡΑΙΕΣ i ΠΡΑΓΜΑΤΙΚΕΣ: Α[1..3], μέγιστος\nΑΡΧΗ\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 3 ΕΠΑΝΑΛΑΒΕ\nΔΙΑΒΑΣΕ Α[i]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nμέγιστος ← Α[1]\nΓΡΑΨΕ μέγιστος\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ Μέγιστος';
  const mended = tidyProgram(mendGlossa(slips), 'glossa');
  assert.ok(isProgram(mended), mended);
  assert.equal(runProgram(mended)?.result.error, undefined, mended);
  assert.ok(isProgram(`! Το άθροισμα\n${SUM}`));
  assert.equal(startsFromZero('Αλγόριθμος Α\nμέγιστος ← 0\nΔιάβασε θ\nΌσο θ <> 0 επανάλαβε\nΑν θ > μέγιστος τότε\nμέγιστος ← θ\nΤέλος_αν\nΔιάβασε θ\nΤέλος_επανάληψης\nΤέλος Α'), 'μέγιστος');
  assert.equal(startsFromZero(SUM), null);
  for (const p of everyReady()) assert.equal(startsFromZero(written(p, 'algorithm').text), null, p.name);
});

test('a function and other slips as the AI writes them still run', () => {
  const head = 'ΠΡΟΓΡΑΜΜΑ Κύκλος\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: ακτίνα, Ε\nΑΡΧΗ\nΔΙΑΒΑΣΕ ακτίνα\n', own = 'ΣΥΝΑΡΤΗΣΗ Εμβαδόν(ρ): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: ρ\nΑΡΧΗ\nΕμβαδόν ← 3.14 * ρ ^ 2\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ';
  const end = '\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ', out = (text: string) => { const r = runProgram(mendGlossa(tidyProgram(text, 'glossa'))); return r?.result.error?.message ?? r?.result.output.join('|'); };
  for (const line of ['Ε ← Εμβαδόν(ακτίνα)', 'Ε ← ΚΑΛΕΣΕ Εμβαδόν(ακτίνα)', 'Ε ← ΣΥΝΑΡΤΗΣΗ Εμβαδόν(ακτίνα)']) assert.equal(out(`${head}${line}\nΓΡΑΨΕ Ε${end}\n${own}`), '78.5', line);
  assert.match(out(`${head}ΓΡΑΨΕ 'Εμβαδόν:' Εμβαδόν(ακτίνα)${end}\n${own}`)!, /^Εμβαδόν: 78\.5$/);
  assert.match(out(`${head}ΓΡΑΨΕ 'α', ακτίνα, 'β', ακτίνα${end}`)!, /^α 5(?:\.0)? β 5/);
  assert.equal(out(`${head}Ε ← Εμβαδόν(ακτίνα)\nΓΡΑΨΕ Ε${end}\n${own.replace('(ρ)', '(ρ: ΠΡΑΓΜΑΤΙΚΗ)')}`), '78.5', 'the type inside the brackets');
  assert.equal(out(`${own}\n${head}Ε ← Εμβαδόν(ακτίνα)\nΓΡΑΨΕ Ε${end}`), '78.5', 'the function first');
  // A procedure keeps its ΚΑΛΕΣΕ.
  assert.match(mendGlossa(`${head}ΚΑΛΕΣΕ Δείξε(ακτίνα)${end}`), /^ΚΑΛΕΣΕ Δείξε\(ακτίνα\)$/m);
  const loop = (s: string) => out(`Αλγόριθμος Χ\n${s}\nΤέλος Χ`);
  for (const sign of ['←', '=', '<-']) assert.equal(loop(`Για i ${sign} 1 μέχρι 3\nΕμφάνισε i\nΤέλος_επανάληψης`), '1|2|3', sign);
  for (const note of ['// διαβάζει έναν αριθμό', '/* διαβάζει έναν αριθμό */', '/ διαβάζει έναν αριθμό /']) assert.equal(loop(`${note}\nΔιάβασε α // ο αριθμός\nΕμφάνισε 'α // β'`), 'α // β', note);
  assert.equal(loop('Δεδομένα // Βαθμοί[1..10], Ν //\nΕμφάνισε Βαθμοί[1]'), '5');
});

test('two values on one line of the output are told apart in the table', () => {
  const run = runProgram("Αλγόριθμος Χ\nΓια i από 1 μέχρι 2\nΕμφάνισε 'i = ', i, ' j = ', i\nΤέλος_επανάληψης\nΤέλος Χ")!;
  assert.deepEqual(valueTable(run)!.rows, [['1', 'i = 1\u2002j = 1'], ['2', 'i = 2\u2002j = 2']]);
  const drawn = organise({ layout: 'table', title: 'Π', columns: ['i', 'Έξοδος'], rows: ['1 | i = 1\u2002j = 1'] } as Parameters<typeof organise>[0]) as { rows: string[][] } | null;
  assert.equal(drawn?.rows[0][1], 'i = 1\u2002j = 1');
});

test('the words of an exercise stay words, and a function that is asked for is written', () => {
  const words = 'να γραφεί αλγόριθμος που διαβάζει δέκα αριθμούς και εμφανίζει τον μεγαλύτερο';
  for (const [said, wanted] of [[`γράψε Άσκηση: ${words}`, `Άσκηση: ${words}`], [`γράψε άσκηση 2 ${words}`, `Άσκηση 2: ${words}`], [`γράψε την άσκηση: ${words}`, `Άσκηση: ${words}`], [`γράψε ${words}`, `Ν${words.slice(1)}`]]) {
    const a = say(said);
    assert.deepEqual([a?.kind, a?.text, a?.code], ['write_on_board', wanted, undefined], said);
  }
  for (const said of ['γράψε μια συνάρτηση που βρίσκει τον μεγαλύτερο από δύο αριθμούς', 'γράψε μια διαδικασία που διαβάζει έναν πίνακα', 'δώσε παράδειγμα με συνάρτηση']) {
    const a = say(said);
    assert.deepEqual([a?.kind, a?.program], ['write_program', 'program'], said);
  }
  assert.notEqual(say('γράψε μια συνάρτηση που έχει ρίζες το 1 και το 2', room('', 'Μαθηματικά'))?.kind, 'write_program');
});

test('push and pop change the stack and the queue drawn on the slide', () => {
  const r = room();
  const draw = (said: string) => { const step = say(said, r); assert.ok(step?.diagram, `${said}: ${step?.kind} ${step?.reply ?? ''}`); return step; };
  const show = (step: VoiceAction) => { r.pages[0].elements = [{ id: 'd1', kind: 'diagram', x: 0, y: 0, spec: step.diagram!.spec, layout: step.diagram!.layout } as never]; };
  const cells = (step: VoiceAction) => (step.diagram!.spec as { rows: string[][] }).rows;
  show(draw('σχεδίασε μια στοίβα με τα στοιχεία 5, 7, 2'));
  let step = draw('κάνε ώθηση το 9');
  assert.deepEqual([step.elementId, cells(step).map((x) => x[1])], ['d1', ['9', '2', '7', '5']]);
  show(step);
  step = draw('κάνε απώθηση');
  assert.deepEqual(cells(step).map((x) => x[1]), ['2', '7', '5']);
  show(step);
  for (let i = 0; i < 3; i++) show(draw('κάνε απώθηση'));
  assert.match(say('κάνε απώθηση', r)?.reply ?? '', /^Υποχείλιση/);
  assert.deepEqual(cells(draw('βάλε το 4 στη στοίβα')).map((x) => x[1]), ['4']);
  show(draw('σχεδίασε μια ουρά με τα στοιχεία 5, 7, 2'));
  step = draw('κάνε εξαγωγή');
  assert.deepEqual(cells(step), [['7', '2']]);
  show(step);
  assert.deepEqual(cells(draw('κάνε εισαγωγή το 9')), [['7', '2', '9']]);
});

test('headings and everyday words stay words', () => {
  for (const said of ['γράψε Ταξινόμηση φυσαλίδας', 'γράψε Δομή Επανάληψης', 'γράψε Αλγόριθμοι', 'γράψε στοίβα', 'γράψε αν', 'γράψε Πρόγραμμα εκδρομής', 'γράψε τη λέξη αλγόριθμος']) {
    const a = say(said);
    assert.equal(a?.kind, 'write_on_board', said);
    assert.ok(!a!.code && !a!.text!.includes('\n'), said);
  }
  for (const said of ['γράψε το πρόγραμμα του μαθήματος', 'γράψε το πρόγραμμα της ημέρας']) assert.notEqual(say(said)?.kind, 'write_program', said);
  assert.equal(readyProgram('τον καιρό', 'algorithm'), null);
  assert.equal(commandForm('μορφή συνάρτησης', 'algorithm', false), null);
});

test('a program written by the AI is run, and written again when it stops', async () => {
  const asked: string[] = [];
  const replies = [['Αλγόριθμος Δοκιμή', 'Διάβασε χ', 'Αν χ > 0 τότε', 'Εμφάνισε χ', 'Τέλος Δοκιμή'], ['Αλγόριθμος Δοκιμή', 'Διάβασε χ', 'Αν χ > 0 τότε', 'Εμφάνισε χ', 'Τέλος_αν', 'Τέλος Δοκιμή']];
  setJsonAIForTests(async (req) => { asked.push(req.userPrompt); return { raw: { lines: replies[asked.length - 1], reply: '' } } as never; });
  try {
    const out = await writeProgram({ kind: 'write_program', text: 'διαβάζει έναν αριθμό και τον εμφανίζει αν είναι θετικός' }, room());
    // The third asks only for a better name than «χ»; none came, and it stays.
    assert.equal(asked.filter((a) => !/right answer\?$/.test(a)).length, 3);
    assert.match(asked[1], /does not run/);
    assert.match(asked[asked.length - 1], /Names to change: χ$/);
    assert.equal(out.text, 'Αλγόριθμος Δοκιμή\n   Διάβασε χ\n   Αν χ > 0 τότε\n      Εμφάνισε χ\n   Τέλος_αν\nΤέλος Δοκιμή');
    assert.equal(out.teacherNote, undefined);
  } finally { setJsonAIForTests(null); }
});

test('a greatest value that starts from 0 is written again', async () => {
  const of = (start: string[]) => ['Αλγόριθμος Θερμοκρασία', ...start, 'Όσο θ <> 0 επανάλαβε', 'Αν θ > μ τότε', 'μ ← θ', 'Τέλος_αν', 'Διάβασε θ', 'Τέλος_επανάληψης', 'Εμφάνισε μ', 'Τέλος Θερμοκρασία'];
  const zero = of(['μ ← 0', 'Διάβασε θ']), first = of(['Διάβασε θ', 'μ ← θ']);
  for (const [replies, note] of [[[zero, first], /^$/], [[zero, zero], /«μ» ξεκινά από το 0/]] as const) {
    let n = 0;
    setJsonAIForTests(async (req) => (/Names to change|right answer\?$/.test(req.userPrompt) ? { raw: { names: [], wrong: '' } } : { raw: { lines: replies[n++], reply: '' } }) as never);
    try {
      const out = await writeProgram({ kind: 'write_program', text: 'διαβάζει θερμοκρασίες μέχρι το 0 και εμφανίζει τη μεγαλύτερη' }, room());
      assert.equal(n, 2);
      assert.match(out.teacherNote ?? '', note);
    } finally { setJsonAIForTests(null); }
  }
});

test('an exercise of informatics is solved with a program, one of physics is not', () => {
  assert.ok(solvedByProgram('Να γραφεί αλγόριθμος που διαβάζει 10 βαθμούς', room()));
  assert.ok(solvedByProgram('Να διαβάζει έναν αριθμό και να εμφανίζει το διπλάσιό του', room()));
  assert.ok(!solvedByProgram('Σώμα μάζας 2 kg κινείται με ταχύτητα 3 m/s', room('', 'Φυσική')));
});

test('the theory, the checks and the structures of Γ΄ Λυκείου are written at once', () => {
  const text = (s: string) => String(say(s)?.text ?? say(s)?.reply ?? '');
  assert.match(text('γράψε έλεγχο εγκυρότητας για βαθμό από 0 έως 20'), /^Αρχή_επανάληψης\n.*\n\s+Διάβασε βαθμός\nΜέχρις_ότου βαθμός >= 0 και βαθμός <= 20$/);
  assert.match(text('γράψε έλεγχο εγκυρότητας για θετικό αριθμό'), /Μέχρις_ότου x > 0$/);
  // Counted as the loop itself counts.
  for (const [from, to, by] of [[1, 10, 3], [1, 10, 1], [10, 1, -2], [5, 1, 1], [0, 20, 5], [3, 3, 2], [-4, 4, 4]]) {
    let n = 0;
    for (let i = from; by > 0 ? i <= to : i >= to; i += by) n += 1;
    assert.match(text(`πόσες φορές εκτελείται η Για i από ${from} μέχρι ${to} με βήμα ${by}`), n ? new RegExp(`^${n} φορ`) : /^Καμία φορά/, `${from} ${to} ${by}`);
  }
  for (const [s, want] of [
    ['γράψε την ώθηση σε στοίβα', /^Αλγόριθμος Ώθηση[^]*top ← top \+ 1\n\s+Στοίβα\[top\] ← x/], ['γράψε τη διαδικασία απώθησης από στοίβα', /x ← Στοίβα\[top\]\n\s+top ← top - 1/],
    ['γράψε την εισαγωγή σε ουρά', /rear ← rear \+ 1/], ['γράψε την εξαγωγή στοιχείου από ουρά', /front ← front \+ 1/], ['γράψε τον αλγόριθμο ταξινόμησης ευθείας ανταλλαγής', /Φυσαλίδα/],
    ['γράψε τις διαφορές συνάρτησης και διαδικασίας', /^Συνάρτηση και διαδικασία/], ['γράψε τη διαφορά μεταξύ δυναμικών και στατικών δομών', /^Στατικές και δυναμικές/], ['γράψε τα μειονεκτήματα των πινάκων', /^Μειονεκτήματα/],
    ['γράψε τι είναι το δυαδικό δέντρο αναζήτησης', /αριστερά είναι οι μικρότερες/], ['γράψε τι είναι η συνδεδεμένη λίστα', /δείκτη/],
  ] as const) assert.match(text(s), want, s);
  // In another lesson these are words like any other.
  const other = (s: string) => instantAction(s, room('', 'Φυσική')).action as VoiceAction | null;
  for (const s of ['γράψε έλεγχο εγκυρότητας για βαθμό από 0 έως 20', 'γράψε τι είναι το δέντρο', 'γράψε τι είναι η λίστα']) assert.ok(!/Μέχρις|κόμβο/.test(String(other(s)?.text ?? '')), s);
});

test('an array of two dimensions and a truth table, as they were said', () => {
  const spec = (s: string) => (say(s)?.diagram as { spec?: { title?: string; columns?: string[]; head?: string[]; rows?: string[][] } } | undefined)?.spec;
  for (const s of ['σχεδίασε έναν δισδιάστατο πίνακα με τις τιμές 1,2,3 και 4,5,6', 'σχεδίασε έναν δισδιάστατο πίνακα με πρώτη γραμμή 1, 2, 3 και δεύτερη γραμμή 4, 5, 6']) assert.deepEqual(spec(s)?.rows, [['1', '1', '2', '3'], ['2', '4', '5', '6']], s);
  assert.equal(spec('σχεδίασε έναν πίνακα 3 επί 4')?.title, 'Πίνακας Α[3, 4]');
  assert.deepEqual(spec('κάνε τον πίνακα αληθείας του ΚΑΙ και του Ή')?.rows, [['Αληθής', 'Αληθής', 'Αληθής', 'Αληθής'], ['Αληθής', 'Ψευδής', 'Ψευδής', 'Αληθής'], ['Ψευδής', 'Αληθής', 'Ψευδής', 'Αληθής'], ['Ψευδής', 'Ψευδής', 'Ψευδής', 'Ψευδής']]);
  assert.deepEqual(spec('κάνε τον πίνακα αληθείας του ΟΧΙ')?.rows, [['Αληθής', 'Ψευδής'], ['Ψευδής', 'Αληθής']]);
});
