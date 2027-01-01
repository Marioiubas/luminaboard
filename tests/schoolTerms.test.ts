import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomState } from '../shared/types';
import { runWithAIContext } from '../server/aiContext';
import { inGlossa, isGlossa, programsIn } from '../shared/lab/program';
import { formulaEms } from '../client/src/utils/formulaSize';
import { wholeSentences, writeNotes } from '../server/ai/boardWriter';
import { everyReady, written } from '../server/ai/readyPrograms';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { classicProgram, commandLines, englishTerms, glossaSlips, schoolTerms, wellAccented, withDiv, withoutAsides, withoutEnglishTwin, withoutValue } from '../server/ai/schoolTerms';

test('the words of the school book for what was asked', () => {
  const both = schoolTerms('γράψε σημειώσεις για τη στοίβα και την ουρά', 'Πληροφορική');
  assert.match(both, /«ώθηση»[\s\S]*«εξαγωγή»/);
  assert.match(schoolTerms('εξήγησε τη διαφορά διαδικασίας και συνάρτησης', 'Πληροφορική'), /ΚΑΛΕΣΕ/);
  assert.match(schoolTerms('τι είναι το δυαδικό δέντρο', 'Πληροφορική'), /ρίζα/);
  assert.match(schoolTerms('σημειώσεις για τη στοίβα'), /ώθηση/);
  for (const [said, subject] of [['σημειώσεις για τις συναρτήσεις', 'Μαθηματικά'], ['η ουρά του κομήτη', 'Φυσική'], ['σβήσε τον πίνακα', 'Πληροφορική'], ['σημειώσεις για λίστες στην Python', 'Πληροφορική'], ['η εξίσωση της ευθείας', '']]) assert.equal(schoolTerms(said, subject), '', said);
});

test('English terms are found, and a translation in brackets goes', () => {
  assert.equal(withoutEnglishTwin('Η στοίβα (stack) έχει υποχείλιση (stack underflow) και δείκτη (top), LIFO (Last In, First Out).'), 'Η στοίβα έχει υποχείλιση και δείκτη (top), LIFO (Last In, First Out).');
  assert.deepEqual(englishTerms('Με push(3) και pop() αλλάζει ο top. Ουρά: front, rear, $push$'), ['push', 'pop']);
});

test('notes with push and pop are asked for again with the words of the book', async () => {
  const room = { code: 'T', language: 'el', subject: 'Πληροφορική', currentPageId: 'a', pages: [{ id: 'a', title: '', elements: [], background: 'white' }], pinnedWidgets: [] } as unknown as RoomState;
  const asked: string[] = [];
  setJsonAIForTests((async (req: { userPrompt: string }) => {
    asked.push(req.userPrompt);
    const content = asked.length === 1 ? 'Η push βάζει στοιχείο στη στοίβα (stack) και η pop το βγάζει.' : 'Η ώθηση βάζει στοιχείο στη στοίβα (stack) και η απώθηση το βγάζει.';
    return { raw: { title: 'Η στοίβα', blocks: [{ type: 'text', content }], reply: '' }, providerUsed: 'anthropic' };
  }) as never);
  try {
    const step = await runWithAIContext({ language: 'el' } as never, () => writeNotes({ kind: 'write_notes', text: 'η στοίβα' }, room));
    assert.equal(asked.length, 2);
    assert.match(asked[0], /«ώθηση» \(not push\)/);
    assert.match(asked[1], /push, pop/);
    assert.match(JSON.stringify(step.notes), /στοίβα και η απώθηση/);
  } finally { setJsonAIForTests(null); }
});

test('what ΓΛΩΣΣΑ does not have is found', () => {
  assert.equal(glossaSlips('Η συνάρτηση επιστρέφει την τιμή της με την εντολή ΕΠΙΣΤΡΕΨΕ. Μια μεταβλητή του κυρίου προγράμματος είναι καθολική.').length, 2);
  assert.deepEqual(glossaSlips('Η συνάρτηση επιστρέφει μια τιμή. Δεν υπάρχει εντολή ΕΠΙΣΤΡΕΨΕ. Στη ΓΛΩΣΣΑ δεν υπάρχουν καθολικές μεταβλητές.'), []);
  assert.equal(glossaSlips('Έστω ουρά με front = 0 και rear = −1.').length, 1);
});

test('a program inside notes keeps its lines', () => {
  const parts = programsIn('Η σύνταξη είναι:\nΣΥΝΑΡΤΗΣΗ Εμβαδόν(α, β): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: α, β\nΑΡΧΗ\nΕμβαδόν ← α * β\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ\nΚλήση: x ← Εμβαδόν(3, 4)');
  assert.deepEqual(parts.map((p) => p.code), [false, true, false]);
  assert.match(parts[1].s, /\n {3}Εμβαδόν ← α \* β\n/);
  assert.equal(programsIn('Για i από 1 μέχρι 3\nΓια j από 1 μέχρι 2\nΕμφάνισε i\nΤέλος_επανάληψης\nΤέλος_επανάληψης').length, 1);
  assert.deepEqual(programsIn('Αν η στοίβα είναι γεμάτη, έχουμε υπερχείλιση.\nΓια κάθε στοιχείο ισχύει το ίδιο.').map((p) => p.code), [false]);
});

test('a long text ends with a whole sentence', () => {
  assert.equal(wholeSentences('Πρώτη πρόταση εδώ. Δεύτερη πρόταση που δεν χωράει.', 30), 'Πρώτη πρόταση εδώ.');
  assert.equal(wholeSentences('μικρό', 30), 'μικρό');
});

const POINTERS = 'ΔΙΑΔΙΚΑΣΙΑ Εισαγωγή(ΚΕΦ, Τιμή)\nΝΕΟΣ ← ΔΗΜΙΟΥΡΓΙΑ_ΚΟΜΒΟΥ()\nΝΕΟΣ.δεδομένα ← Τιμή\nΝΕΟΣ.δείκτης ← ΚΕΦ\nΚΕΦ ← ΝΕΟΣ\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ';

test('only what ΓΛΩΣΣΑ has is shown as ΓΛΩΣΣΑ', () => {
  assert.equal(isGlossa(POINTERS), false);
  assert.equal(glossaSlips(POINTERS).length, 1);
  for (const code of [
    'ΣΥΝΑΡΤΗΣΗ Εμβαδόν(α, β): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: α, β\nΑΡΧΗ\nΕμβαδόν ← α * β\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ',
    'Όσο πρώτο <= τελευταίο και θέση = 0 επανάλαβε\nμέσο ← (πρώτο + τελευταίο) div 2\nΤέλος_επανάληψης',
    'Όσο συνθήκη επανάλαβε\nεντολές\nΤέλος_επανάληψης',
    'Αλγόριθμος Διπλάσιο\nΔιάβασε x\nΕμφάνισε 2 * x\nΤέλος Διπλάσιο',
  ]) assert.ok(isGlossa(code), code);
});

test('a program that is still not ΓΛΩΣΣΑ leaves the notes with the words that announce it', async () => {
  const raw = { title: 'Λίστες', reply: '', blocks: [
    { type: 'text', content: 'Κάθε κόμβος έχει δεδομένα και δείκτη.' }, { type: 'heading', content: 'Παράδειγμα σε ΓΛΩΣΣΑ' }, { type: 'text', content: 'Εισαγωγή στην αρχή:' }, { type: 'example', content: POINTERS }, { type: 'heading', content: 'Διαγραφή' }, { type: 'bullet', content: 'Αλλάζει ένας δείκτης.' }] };
  let asked = 0;
  setJsonAIForTests((async () => { asked++; return { raw: structuredClone(raw), providerUsed: 'anthropic' }; }) as never);
  try {
    const room = { ...({} as RoomState), subject: 'Πληροφορική', pages: [{ id: 'p', elements: [] }], activePageId: 'p' } as never;
    const out = await runWithAIContext({ language: 'el' } as never, () => writeNotes({ kind: 'write_notes', text: 'συνδεδεμένες λίστες' }, room)) as { notes: { blocks: Array<{ content: string }> } };
    assert.equal(asked, 2);
    assert.deepEqual(out.notes.blocks.map((b) => b.content), ['Κάθε κόμβος έχει δεδομένα και δείκτη.', 'Διαγραφή', 'Αλλάζει ένας δείκτης.']);
  } finally { setJsonAIForTests(null); }
});

test('the middle of a table is written with div, and the accents of the lesson are right', () => {
  const same = '\\text{μέσο} \\leftarrow (\\text{πρώτο} + \\text{τελευταίο})\\ \\text{div}\\ 2';
  assert.equal(withDiv('\\text{μέσο} \\leftarrow \\left\\lfloor \\frac{\\text{πρώτο} + \\text{τελευταίο}}{2} \\right\\rfloor'), same);
  assert.equal(withDiv('\\text{μέσο} \\leftarrow \\frac{\\text{πρώτο} + \\text{τελευταίο}}{2}'), same);
  assert.equal(withDiv('\\frac{α + β}{2}'), '\\frac{α + β}{2}');
  assert.equal(wellAccented('Το υποπρογραμμα και οι ώθησεις, όχι τα υποπρογράμματα'), 'Το υποπρόγραμμα και οι ωθήσεις, όχι τα υποπρογράμματα');
});

test('what = and ← mean goes with every topic of programs, and == is found', () => {
  for (const said of ['γράψε σημειώσεις για τη δομή επιλογής', 'γράψε σημειώσεις για τις μεταβλητές', 'γράψε σημειώσεις για τους τελεστές', 'σημειώσεις για τις δομές επανάληψης']) assert.match(schoolTerms(said, 'Πληροφορική'), /«=» compares/, said);
  assert.match(schoolTerms('γράψε σημειώσεις για τη δομή επιλογής', 'Πληροφορική'), /Τέλος_αν/);
  assert.match(schoolTerms('γράψε σημειώσεις για τους γράφους', 'Πληροφορική'), /ακμές/);
  assert.match(schoolTerms('γράψε σημειώσεις για την ταξινόμηση φυσαλίδας', 'Πληροφορική'), /με_βήμα -1/);
  for (const said of ['σβήσε τον πίνακα', 'γράψε καλημέρα', 'βάλε ένα χρονόμετρο πέντε λεπτά']) assert.equal(schoolTerms(said, 'Πληροφορική'), '', said);
  assert.equal(glossaSlips('Συνηθισμένο λάθος είναι η χρήση του = αντί του ==.').length, 1);
  assert.equal(glossaSlips('Το = χρησιμοποιείται για ανάθεση τιμής.').length, 1);
  for (const right of ['Το ← χρησιμοποιείται για εκχώρηση τιμής, το = για σύγκριση.', 'Οι τελεστές σύγκρισης είναι =, <>, <, >, <=, >=.', 'Αν x = 5, γίνεται εκχώρηση y ← 2.', 'Στη ΓΛΩΣΣΑ δεν υπάρχει ο τελεστής ==.']) assert.deepEqual(glossaSlips(right), [], right);
});

test('the loop that checks at its end begins as in the book', () => {
  const [words, code] = programsIn(wellAccented('Η γενική μορφή είναι:\nΕπανάλαβε\nεντολές\nΜέχρις_ότου συνθήκη'));
  assert.equal(words.s, 'Η γενική μορφή είναι:');
  assert.equal(code.s, 'Αρχή_επανάληψης\n   εντολές\nΜέχρις_ότου συνθήκη');
  assert.ok(code.code && isGlossa(code.s));
  assert.equal(wellAccented('το Α[2, 3] και το Α[i, j+1]'), 'το Α[2,3] και το Α[i,j+1]');
});

test('a program in the notes stays in one piece, with its frame made whole', () => {
  const shown = (text: string) => programsIn(text).map((p) => (p.code ? inGlossa(p.s) : `words: ${p.s}`));
  assert.deepEqual(shown('Παράδειγμα:\nΑΡΧΗ\nΑΚΕΡΑΙΕΣ: x, y\nx ← 5\ny ← x + 3\nΤΕΛΟΣ\nΣτο τέλος, η y έχει τιμή 8.'), [
    'words: Παράδειγμα:',
    'ΠΡΟΓΡΑΜΜΑ Παράδειγμα\nΜΕΤΑΒΛΗΤΕΣ\n   ΑΚΕΡΑΙΕΣ: x, y\nΑΡΧΗ\n   x ← 5\n   y ← x + 3\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ',
    'words: Στο τέλος, η y έχει τιμή 8.',
  ]);
  assert.match(shown('Πρόγραμμα ΠΙΝΑΚΑΣ\nΑΚΕΡΑΙΕΣ: i, j\n\nΓια i από 1 έως 3\nΓια j από 1 μέχρι 2 επανάλαβε\nΓράψε i · j\nΤέλος_επανάληψης j\nΤέλος_επανάληψης i\nΤέλος ΠΙΝΑΚΑΣ').join('##'), /^ΠΡΟΓΡΑΜΜΑ ΠΙΝΑΚΑΣ\n[^#]*ΓΡΑΨΕ i \* j[^#]*ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ$/);
  assert.deepEqual(shown('Έχει 5 στοιχεία.\nΣ ← 0\nΓια i από 1 μέχρι 5\nΣ ← Σ + Α[i]\nΤέλος_επανάληψης\nΤο αποτέλεσμα είναι 24.').slice(1, 2), ['Σ ← 0\nΓια i από 1 μέχρι 5\n   Σ ← Σ + Α[i]\nΤέλος_επανάληψης']);
  assert.match(String(shown('Αν x > 0 τότε\nεμφάνισε «θετικός»\nΑλλιώς\nεμφάνισε «όχι»\nΤέλος_αν')[0]), /Εμφάνισε 'θετικός'/);
  for (const words of ['ΑΚΕΡΑΙΕΣ: αριθμοί\nΛΟΓΙΚΕΣ: αληθής', 'Γράψε το πρόγραμμα στο τετράδιο.\nΔιάβασε προσεκτικά', 'Αλγόριθμος φυσαλίδας\nΣυγκρίνει γειτονικά στοιχεία.', 'Σ ← 0']) assert.deepEqual(shown(words), [`words: ${words}`]);
});

test('the form of a command sent as a formula is shown as a program', () => {
  assert.equal(commandLines('\\text{Όσο συνθήκη επανάλαβε}\\\\\\text{εντολές}\\\\\\text{Τέλος\\_επανάληψης}'), 'Όσο συνθήκη επανάλαβε\nεντολές\nΤέλος_επανάληψης');
  const [form] = programsIn(commandLines('\\text{αν συνθήκη τότε εντολές}_1\\text{ αλλιώς εντολές}_2\\text{ τέλος αν}'));
  assert.equal(form.code && inGlossa(form.s), 'Αν συνθήκη τότε\n   εντολές_1\nΑλλιώς\n   εντολές_2\nΤέλος_αν');
  for (const maths of ['\\frac{N(N-1)}{2}', 'x \\leftarrow 5', 'a = b \\\\ c = d']) assert.equal(commandLines(maths), '');
});

test('the rules of ΓΛΩΣΣΑ are written about only in a lesson about them, and a graph has no program', () => {
  const other = /the notes say nothing about them/;
  for (const said of ['γράψε σημειώσεις για τις δομές δεδομένων', 'γράψε σημειώσεις για τους αλγορίθμους', 'γράψε σημειώσεις για τη στοίβα']) assert.match(schoolTerms(said, 'Πληροφορική'), other, said);
  for (const said of ['γράψε σημειώσεις για τους τελεστές', 'γράψε σημειώσεις για τη δομή επιλογής']) assert.doesNotMatch(schoolTerms(said, 'Πληροφορική'), other, said);
  assert.doesNotMatch(schoolTerms('γράψε σημειώσεις για τους γράφους', 'Πληροφορική'), /Any program is in/);
  assert.equal(glossaSlips('Τα σύμβολα = και == δεν είναι ισοδύναμα.').length, 1);
});

test('lines of a formula one under the other are measured one by one', () => {
  const one = formulaEms('\\text{εντολές}').h;
  assert.ok(formulaEms('\\text{Όσο}\\\\\\text{εντολές}\\\\\\text{Τέλος}').h >= 3 * one);
  assert.ok(formulaEms('a = \\frac{1}{2} \\\\ c = d').h > formulaEms('a = \\frac{1}{2}').h + 1);
});

const notesOn = async (topic: string, blocks: Array<{ type: string; content: string }>) => {
  const room = { subject: 'Πληροφορική', language: 'el', pages: [{ id: 'p', elements: [] }], activePageId: 'p' } as unknown as RoomState;
  let asked = 0;
  setJsonAIForTests((async () => { asked++; return { raw: { title: 'Τ', reply: '', blocks }, providerUsed: 'anthropic' }; }) as never);
  try {
    const out = await runWithAIContext({ language: 'el' } as never, () => writeNotes({ kind: 'write_notes', text: topic }, room)) as unknown as { notes: { blocks: Array<{ type: string; content: string; code?: string }> } };
    return { asked, blocks: out.notes.blocks };
  } finally { setJsonAIForTests(null); }
};

test('the symbols of ΓΛΩΣΣΑ are not explained in a lesson about something else, and no heading is left with nothing under it', async () => {
  const live = [
    { type: 'heading', content: 'Βασικές λειτουργίες' }, { type: 'bullet', content: 'Προσπέλαση: ανάγνωση ενός στοιχείου της δομής.' },
    { type: 'heading', content: 'Τελεστές στην ΓΛΩΣΣΑ' }, { type: 'bullet', content: 'Το «=» συγκρίνει, ενώ το «←» δίνει τιμή σε μεταβλητή.' }, { type: 'bullet', content: 'Το <> σημαίνει διάφορο, το DIV είναι η ακέραια διαίρεση, το MOD το υπόλοιπό της και το ^ η δύναμη.' },
    { type: 'heading', content: 'Παράδειγμα' }, { type: 'text', content: 'Η αναζήτηση του 10 δίνει τη θέση 3. Η διαφορά γράφεται με <>.' },
    { type: 'heading', content: 'Συχνό λάθος' },
  ];
  assert.deepEqual((await notesOn('δομές δεδομένων', live)).blocks.map((b) => b.content), ['Βασικές λειτουργίες', 'Προσπέλαση: ανάγνωση ενός στοιχείου της δομής.', 'Παράδειγμα', 'Η αναζήτηση του 10 δίνει τη θέση 3.']);
  // The lesson about them keeps them.
  assert.equal((await notesOn('μεταβλητές και τελεστές', live)).blocks.filter((b) => /DIV|«←»/.test(b.content)).length, 2);
  for (const kept of ['Αν Α[i] = key, τότε θέση ← i και η αναζήτηση σταματά.', 'Η ώθηση αυξάνει το top κατά 1: top ← top + 1.', 'Άρτιος όταν x MOD 2 = 0.', 'Για x = 17 είναι x DIV 5 = 3 και x MOD 5 = 2.', 'Έστω 3.5 και 4. Στο πρώτο πέρασμα (i = 2) αλλάζουν.']) assert.equal(withoutAsides(kept, 'ταξινόμηση'), kept);
  assert.equal(withoutAsides('Το «=» συγκρίνει δύο τιμές.', 'δομή επιλογής'), 'Το «=» συγκρίνει δύο τιμές.');
});

test('a program that uses a value nobody gave is not shown to a class', async () => {
  const sort = 'ΠΡΟΓΡΑΜΜΑ Φυσαλίδα\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: i, j, Ν, temp, Α[10]\nΑΡΧΗ\nΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ Ν\nΓΙΑ j ΑΠΟ Ν ΜΕΧΡΙ i ΜΕ_ΒΗΜΑ -1\nΑΝ Α[j-1] > Α[j] ΤΟΤΕ\ntemp ← Α[j-1]\nΑ[j-1] ← Α[j]\nΑ[j] ← temp\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ';
  assert.equal(withoutValue(inGlossa(sort)!), 'Ν');
  assert.match(glossaSlips(sort).join(), /«Ν» before anything gives it a value/);
  // Asked for once more; then the app's own program, or none.
  const own = await notesOn('ταξινόμηση φυσαλίδας', [{ type: 'heading', content: 'Πρόγραμμα' }, { type: 'text', content: sort }]);
  assert.equal(own.asked, 2);
  assert.equal(own.blocks[1].content, classicProgram('ταξινόμηση φυσαλίδας'));
  assert.equal(own.blocks[1].code, 'glossa');
  const none = await notesOn('πίνακες', [{ type: 'text', content: 'Ο πίνακας έχει στοιχεία.' }, { type: 'heading', content: 'Πρόγραμμα' }, { type: 'text', content: sort }]);
  assert.deepEqual(none.blocks.map((b) => b.content), ['Ο πίνακας έχει στοιχεία.']);
  for (const p of everyReady()) for (const form of ['program', 'algorithm'] as const) assert.equal(withoutValue(written(p, form).text), null, `${p.name} ${form}`);
});

test('the values of a condition are ΑΛΗΘΗΣ and ΨΕΥΔΗΣ', () => {
  assert.equal(wellAccented('Το αποτέλεσμα είναι ΑΛΗΘΕΣ ή ΨΕΥΔΕΣ.'), 'Το αποτέλεσμα είναι ΑΛΗΘΗΣ ή ΨΕΥΔΗΣ.');
});
