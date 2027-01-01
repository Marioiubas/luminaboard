import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, RoomState, TextElement, VoiceAction } from '../shared/types';
import { runWithAIContext } from '../server/aiContext';
import { listNote } from '../server/ai/listPoint';
import { similarExercise } from '../server/ai/voiceToolEngines';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { retextElement } from '../client/src/utils/voiceBoardOps';
import { madeToFit, pushedDown } from '../client/src/utils/boardTools';
import { underSpot, underWays, writtenSize } from '../client/src/utils/voiceBoard';
import { interpretVoiceCommand, onePointExplained, wordsAsText } from '../server/ai/voiceCommandEngine';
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

const roomWith = (elements: BoardElement[]) => ({ currentPageId: 'p1', pages: [{ id: 'p1', title: '', elements }] }) as unknown as RoomState;

test('the AI is told which point of which list is meant', () => {
  const room = roomWith([textAt('a', 394, 84, 'Τρεις αιτίες του πολέμου:\n• Ο ιμπεριαλισμός\n• Το σύστημα των συμμαχιών: η Τριπλή Συνεννόηση\nκαι η Τριπλή Συμμαχία\n• Ο εθνικισμός'), textAt('b', 394, 500, 'Μια πρόταση.')]);
  const ctx = { elementRefs: new Map([['#1', 'a'], ['#2', 'b']]) };
  const note = (said: string) => listNote(said, room, ctx);
  for (const said of ['πρόσθεσε και μια τέταρτη', 'πρόσθεσε άλλη μία', 'add a fourth one', 'add one more', 'βάλε ακόμα μία αιτία', 'add another reason']) assert.match(note(said), /one more point in the list #1/, said);
  for (const said of ['εξήγησε τη δεύτερη', 'explain the second one', 'άλλαξε τη δεύτερη αιτία σε οικονομική κρίση']) assert.match(note(said), /point 2 of the list #1.*Τριπλή Συνεννόηση και η Τριπλή Συμμαχία"/, said);
  assert.match(note('explain the last one'), /point 3 .*εθνικισμός/);
  for (const said of ['γράψε τον δεύτερο νόμο του Νεύτωνα', 'add a slide', 'write the first law', 'πρόσθεσε μια διαφάνεια', 'add another slide', 'πήγαινε στην πρώτη διαφάνεια']) assert.equal(note(said), '', said);
  assert.equal(listNote('add a fourth one', roomWith([textAt('b', 394, 500, 'Μια πρόταση.')]), ctx), '');
});

test('the exercise with other numbers: in words, with its answer for the teacher, never the same one', async () => {
  const was = { kind: 'similar_exercise', text: 'Ένα σώμα κινείται από τη θέση x₁ = 2 m στη θέση x₂ = 10 m. Να υπολογίσετε τη μετατόπισή του.' } as VoiceAction;
  const same = '\\begin{aligned} \\text{Ένα σώμα κινείται στην ευθεία από τη θέση } x_1 &= 2\\,\\text{m} \\\\ \\text{στη θέση } x_2 &= 10\\,\\text{m}. \\\\ \\text{Να υπολογίσετε τη μετατόπισή του } \\Delta x. \\end{aligned}';
  let asked: string[] = [];
  const reply = (...raws: object[]) => { asked = []; setJsonAIForTests(async (p) => { asked.push(p.userPrompt); return { raw: raws[Math.min(asked.length, raws.length) - 1] as Record<string, unknown>, providerUsed: 'test' }; }); };
  try {
    reply({ text: '', latex: same, label: 'Άσκηση', answer: '8 m', reply: '' }, { text: 'Ένα σώμα κινείται από τη θέση $x_1 = 3$ m στη θέση $x_2 = 15$ m. Να βρείτε τη μετατόπισή του.', latex: '', label: 'Άσκηση', answer: 'Δx = 12 m', reply: '' });
    const made = await runWithAIContext({ language: 'el' } as never, () => similarExercise(was));
    assert.equal(asked.length, 2);
    assert.match(asked[1], /very same numbers/);
    assert.deepEqual([made.kind, made.teacherNote], ['write_on_board', 'Δx = 12 m']);
    assert.match(made.text!, /^Άσκηση: Ένα σώμα/);
    reply({ text: '', latex: same, label: 'Άσκηση', answer: '8 m', reply: '' });
    assert.equal((await similarExercise(was)).kind, 'none');
    // Sentences set as a formula become sentences.
    reply({ text: '', latex: same.replace('10', '14'), label: 'Άσκηση', answer: '12 m', reply: '' });
    const words = await runWithAIContext({ language: 'el' } as never, () => similarExercise(was));
    assert.equal(words.kind, 'write_on_board');
    assert.doesNotMatch(words.text!, /aligned|&|\\\\/);
    assert.match(words.text!, /^Άσκηση: Ένα σώμα κινείται στην ευθεία από τη θέση \$x_1/);
  } finally { setJsonAIForTests(null); }
});

test('a sticky note keeps its width', () => {
  const note = retextElement(textAt('s', 200, 200, 'Διάβασμα', { boxColor: '#fef08a', fontSize: 22 }), 'Διάβασμα για αύριο: οι σελίδες 40 έως 45 και οι ασκήσεις 1, 2 και 3')!;
  assert.ok(note.text.split('\n').length >= 3 && note.text.split('\n').every((l) => l.length <= 25), note.text);
});

test('many lines under a heading at the left stay under it, clear of the live panel', () => {
  const law = textAt('law', 376, 84, "Newton's First Law (Law of Inertia): An object\nat rest stays at rest, and an object in motion\nstays in motion with the same velocity, unless\nacted upon by a net external force.");
  const text = ['Common mistakes:', 'Mistake 1: Thinking a force is needed to keep an object moving at constant velocity. Moving at constant velocity means the net force is zero.', 'Mistake 2: Thinking an object stops moving because no force acts on it. Without a net force it keeps moving; friction is itself a force that slows things down.',
    'Mistake 3: Confusing rest and motion with speed alone. The law is about velocity, so a change in direction also needs a net force.', 'Mistake 4: Forgetting that the law refers to the net force. Several forces that balance out give the same result as no force at all.'].join('\n');
  // The board's own size when that fits under the heading, else one made for the place.
  const way = underWays([law], law, text, undefined)[0] ?? writtenSize(text, undefined), at = underSpot([law], law, way.w, way.h)!;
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

test('a list that grows never runs over what is under it, also with no room to push that down', () => {
  const LIST = 'Τρεις αιτίες του Πρώτου Παγκοσμίου Πολέμου:\n• Ο ιμπεριαλιστικός ανταγωνισμός των μεγάλων δυνάμεων για αγορές και αποικίες\n• Ο μιλιταρισμός και ο αγώνας εξοπλισμών, κυρίως μεταξύ Γερμανίας και Βρετανίας\n• Οι συμμαχίες (Τριπλή Συμμαχία και Αντάντ) και το σύστημα των αλληλοεξαρτώμενων υποχρεώσεων\n• Ο εθνικισμός και οι διεκδικήσεις των λαών των Βαλκανίων, ιδιαίτερα η αντιπαλότητα Αυστροουγγαρίας και Σερβίας';
  const list = retextElement(textAt('list', 394, 84, 'x'.repeat(42)), LIST)!, box = getElementBounds(list);
  const under = retextElement(textAt('why', 393, Math.round(box.y + box.h + 20), 'x'.repeat(66), { fontSize: 24 }), 'Ο μιλιταρισμός και ο αγώνας εξοπλισμών: οι μεγάλες δυνάμεις αυξάνουν συνεχώς τις στρατιωτικές τους δαπάνες, τον αριθμό των στρατιωτών και τα πολεμικά τους πλοία. Χαρακτηριστικός ήταν ο ναυτικός ανταγωνισμός Γερμανίας και Βρετανίας, με τη ναυπήγηση των μεγάλων θωρηκτών. Έτσι δημιουργείται ένα κλίμα καχυποψίας και φόβου.')!;
  const grown = `${LIST}\n• Η δολοφονία του αρχιδούκα Φραγκίσκου Φερδινάνδου στο Σαράγεβο (28 Ιουνίου 1914), που έγινε η αφορμή για την κήρυξη του πολέμου`;
  const now = retextElement(list, grown)!, all = [list, under];
  assert.equal(pushedDown(list, now, all, getElementBounds), null, 'the case of the live test: no room to push it down');
  const made = madeToFit(list, now, grown, all, getElementBounds)!;
  assert.ok(made, 'a way is found');
  const a = getElementBounds(made.next), b = getElementBounds(made.down.find((x) => x.id === 'why') ?? under);
  assert.ok(a.y + a.h <= b.y + 1 && b.y + b.h <= 900 && a.x + a.w <= 1590, JSON.stringify([a, b]));
  assert.equal((made.next as TextElement).text.replace(/\s+/g, ' '), grown.replace(/\s+/g, ' '), 'no word lost');
  assert.equal(madeToFit(list, now, grown, [list], getElementBounds), null, 'alone on the slide it stays as it is');
});

test('a sentence is written as text, a formula stays a formula', () => {
  const f = (latex: string, label?: string) => wordsAsText([{ kind: 'write_formula', latex, label } as VoiceAction])[0];
  assert.deepEqual(f('\\text{Λύστε την εξίσωση: } t^2-7t+12=0 \\text{ (δοκιμάστε παραγοντοποίηση με δύο αριθμούς)}', 'Υπόδειξη'), { kind: 'write_on_board', text: 'Υπόδειξη: Λύστε την εξίσωση: $t^2-7t+12=0$ (δοκιμάστε παραγοντοποίηση με δύο αριθμούς)' });
  for (const latex of ['v = \\frac{\\text{distance covered by the body}}{\\text{the time it takes}}', 'R = R_1 + R_2 \\quad \\text{(series)}', '\\begin{aligned} \\text{Ψάχνουμε δύο αριθμούς με άθροισμα επτά} \\\\ x &= 3 \\end{aligned}', 'x^2-5x+6=0']) assert.equal(f(latex).kind, 'write_formula', latex);
});

test('the first of the exercises on the slide is the top one', () => {
  const math = (id: string, latex: string, label = '') => ({ id, kind: 'math', x: 600, y: 84, latex, label, color: '#000', fontSize: 36, createdAt: 1 }) as unknown as BoardElement;
  const room = roomWith([math('a', 'x^2-5x+6=0'), textAt('b', 600, 198, 'Άσκηση: Ένα σώμα κινείται και η θέση του μηδενίζεται όταν $t^2-7t+12=0$.'), math('h', 't=3', 'Υπόδειξη'), textAt('t', 600, 20, 'Εξισώσεις')]);
  const ctx = { elementRefs: new Map([['#4', 't'], ['#1', 'a'], ['#2', 'b'], ['#3', 'h']]) }, note = (said: string) => listNote(said, room, ctx);
  for (const said of ['δώσε μια υπόδειξη για την πρώτη', 'γράψε τη λύση της πρώτης', 'solve the first one', 'write the solution of the first exercise']) assert.match(note(said), /item #1.*x\^2-5x\+6/, said);
  for (const said of ['λύσε τη δεύτερη άσκηση', 'give a hint for the last one']) assert.match(note(said), /item #2/, said);
  for (const said of ['πήγαινε στην πρώτη διαφάνεια', 'γράψε τον δεύτερο νόμο του Νεύτωνα', 'λύσε την τρίτη']) assert.equal(note(said), '', said);
});
