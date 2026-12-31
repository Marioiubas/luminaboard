import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, RoomState, TextElement } from '../shared/types';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { retextElement } from '../client/src/utils/voiceBoardOps';
import { underSpot, underWays } from '../client/src/utils/voiceBoard';
import { interpretVoiceCommand, onePointExplained } from '../server/ai/voiceCommandEngine';
import { describeElement } from '../server/ai/voiceContext';
import { arrangeLines } from '../shared/textLines';
import { setJsonAIForTests } from '../server/ai/providerRunner';

const textAt = (id: string, x: number, y: number, text: string, more: Partial<TextElement> = {}): TextElement => ({ id, kind: 'text', x, y, text, color: '#000', fontSize: 32, fontWeight: 'normal', createdAt: 1, ...more });
const SIMPLER = 'Η ορμή ενός σώματος είναι το γινόμενο της μάζας του επί την ταχύτητά του. Τύπος: p = m·υ, σε kg·m/s, με την κατεύθυνση της ταχύτητας.';

test('new words for a text stay on the board, in lines like the old ones', () => {
  const was = textAt('a', 394, 84, 'Η ορμή ενός σώματος είναι το διανυσματικό\nμέγεθος που ισούται με το γινόμενο της μάζας'), now = retextElement(was, SIMPLER)!;
  assert.ok(now.text.split('\n').length > 2, now.text);
  assert.ok(now.text.split('\n').every((l) => l.length <= 50), now.text);
  assert.equal(now.text.replace(/\n/g, ' '), SIMPLER);
  // Near the right edge, shorter lines.
  const right = retextElement(textAt('b', 1000, 84, 'Ορμή'), SIMPLER)!;
  assert.ok(right.text.split('\n').every((l) => 1000 + l.length * 32 * 0.56 <= 1600), right.text);
});

test('what already fits is written as it was said, also in long lines', () => {
  assert.equal(retextElement(textAt('a', 100, 84, 'Ορμή'), 'Η ορμή και η ώθηση')!.text, 'Η ορμή και η ώθηση');
  const long = 'Μια γραμμή που ο εκπαιδευτικός έγραψε μόνος του με εβδομήντα γράμματα';
  assert.equal(retextElement(textAt('a', 60, 84, long, { fontSize: 24 }), `1. ${long}`)!.text, `1. ${long}`);
  assert.equal(retextElement(textAt('a', 60, 84, '• Μήλο\n• Αχλάδι'), '1. Μήλο\n2. Αχλάδι')!.text, '1. Μήλο\n2. Αχλάδι');
});

test('a list told in one breath has its points on lines of their own again', () => {
  const was = textAt('a', 385, 84, 'Τρεις αιτίες του πολέμου:\n1. Ο ιμπεριαλισμός και ο ανταγωνισμός των\nΜεγάλων Δυνάμεων\n2. Οι συμμαχίες\n3. Ο εξοπλισμός των κρατών');
  const now = retextElement(was, 'Τρεις αιτίες του πολέμου: 1. Ο μιλιταρισμός και ο ανταγωνισμός των Μεγάλων Δυνάμεων 2. Οι συμμαχίες 3. Ο εξοπλισμός των κρατών')!.text.split('\n');
  assert.deepEqual(now.map((l) => l.slice(0, 4)).filter((l) => /^\d/.test(l)), ['1. Ο', '2. Ο', '3. Ο']);
  assert.equal(now[0], 'Τρεις αιτίες του πολέμου:');
  assert.equal(retextElement(textAt('b', 385, 84, 'Φρούτα'), '• Μήλο • Αχλάδι • Σύκο')!.text, '• Μήλο\n• Αχλάδι\n• Σύκο');
});

test('the AI is shown the whole of a text, line by line', () => {
  const long = `Τρεις αιτίες του Πρώτου Παγκοσμίου Πολέμου:\n1. Ο ιμπεριαλισμός και ο ανταγωνισμός των\nΜεγάλων Δυνάμεων\n2. Το σύστημα των συμμαχιών (Τριπλή Συμμαχία\nκαι Αντάντ)\n3. Ο μιλιταρισμός και ο εξοπλισμός των κρατών της Ευρώπης`;
  const shown = describeElement(textAt('a', 385, 84, long));
  assert.match(shown, /Πολέμου: ⏎ 1\. Ο ιμπεριαλισμός και ο ανταγωνισμός των Μεγάλων Δυνάμεων ⏎ 2\. .*Αντάντ\) ⏎ 3\. .*κρατών της Ευρώπης"/);
});

test('a paragraph is a list of its sentences, one sentence is none', () => {
  assert.equal(arrangeLines('Η ορμή είναι διάνυσμα. Μετριέται σε kg·m/s. Διατηρείται, π.χ. στις κρούσεις.', 'bullets'), '• Η ορμή είναι διάνυσμα. Μετριέται σε kg·m/s.\n• Διατηρείται, π.χ. στις κρούσεις.'.replace('. Μ', '.\n• Μ'));
  assert.equal(arrangeLines('Η ορμή είναι διάνυσμα, π.χ. στις κρούσεις.', 'bullets'), null);
});

test('«εξήγησε τη δεύτερη» is a short text, not a page of notes', () => {
  const notes = [{ kind: 'write_notes', text: 'Alliances' }] as never;
  for (const said of ['explain the second one', 'εξήγησε τη δεύτερη', 'Εξήγησέ μας την πρώτη αιτία', 'explain the 3rd point']) assert.equal(onePointExplained(notes, said)[0].length, 'aside', said);
  for (const said of ['explain the second world war', 'εξήγησε τον δεύτερο νόμο του Νεύτωνα', 'write notes about the second one']) assert.equal(onePointExplained(notes, said)[0].length, undefined, said);
});

test('a sticky note keeps its width', () => {
  const note = retextElement(textAt('s', 200, 200, 'Διάβασμα', { boxColor: '#fef08a', fontSize: 22 }), 'Διάβασμα για αύριο: οι σελίδες 40 έως 45 και οι ασκήσεις 1, 2 και 3')!;
  assert.ok(note.text.split('\n').length >= 3 && note.text.split('\n').every((l) => l.length <= 25), note.text);
});

test('many lines under a heading at the left stay under it, clear of the live panel', () => {
  const law = textAt('law', 376, 84, "Newton's First Law (Law of Inertia): An object\nat rest stays at rest, and an object in motion\nstays in motion with the same velocity, unless\nacted upon by a net external force.");
  const text = ['Common mistakes:', 'Mistake 1: Thinking a force is needed to keep an object moving at constant velocity. Moving at constant velocity means the net force is zero.', 'Mistake 2: Thinking an object stops moving because no force acts on it. Without a net force it keeps moving; friction is itself a force that slows things down.',
    'Mistake 3: Confusing rest and motion with speed alone. The law is about velocity, so a change in direction also needs a net force.', 'Mistake 4: Forgetting that the law refers to the net force. Several forces that balance out give the same result as no force at all.'].join('\n');
  const way = underWays([law], law, text, undefined)[0], at = underSpot([law], law, way.w, way.h)!;
  assert.ok(Math.abs(at.x - 376) < 8, JSON.stringify(at));
  assert.ok(at.y >= getElementBounds(law).y + getElementBounds(law).h && at.y + way.h <= 784, JSON.stringify({ at, h: way.h }));
  // A short text is written as before.
  assert.deepEqual(underWays([law], law, 'One line under it', undefined), []);
});

test('a letter with an arrow over it is written without the arrow in a sentence', async () => {
  const room = { code: 'T', title: 'Μάθημα', subject: 'Φυσική', language: 'el', students: [], waitingStudents: [], artifacts: [], confusionPins: [], questions: [], transcript: [], qaQuestions: [], pinnedWidgets: [], currentPageId: 'p', pages: [{ id: 'p', title: 'Διαφάνεια 1', background: 'white', elements: [textAt('x', 376, 84, 'Άσκηση: Ένα αυτοκίνητο κινείται με 20 m/s για 10 s.')] as BoardElement[] }] } as unknown as RoomState;
  setJsonAIForTests(async (_p) => ({ raw: { steps: [{ kind: 'write_on_board', text: 'Ζητούμενο: η μετατόπιση Δx⃗' }] }, providerUsed: 'test' }) as never);
  try {
    const r = await interpretVoiceCommand({ text: 'γράψε τι ζητάει η άσκηση με δικά σου λόγια', room } as never);
    assert.equal(JSON.stringify(r).includes('\u20D7'), false);
    assert.match(JSON.stringify(r), /Ζητούμενο: η μετατόπιση Δx"/);
  } finally { setJsonAIForTests(null); }
});
