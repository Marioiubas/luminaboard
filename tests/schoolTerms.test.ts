import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomState } from '../shared/types';
import { runWithAIContext } from '../server/aiContext';
import { programsIn } from '../shared/lab/program';
import { wholeSentences, writeNotes } from '../server/ai/boardWriter';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { englishTerms, glossaSlips, schoolTerms, withoutEnglishTwin } from '../server/ai/schoolTerms';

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
