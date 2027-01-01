import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomState } from '../shared/types';
import { runWithAIContext } from '../server/aiContext';
import { writeNotes } from '../server/ai/boardWriter';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { englishTerms, schoolTerms, withoutEnglishTwin } from '../server/ai/schoolTerms';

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
