import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomState } from '../shared/types';
import { runWithAIContext } from '../server/aiContext';
import { isGlossa, programsIn } from '../shared/lab/program';
import { wholeSentences, writeNotes } from '../server/ai/boardWriter';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { englishTerms, glossaSlips, schoolTerms, wellAccented, withDiv, withoutEnglishTwin } from '../server/ai/schoolTerms';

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
