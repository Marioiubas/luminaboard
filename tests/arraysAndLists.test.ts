import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, DiagramElement, RoomState, VoiceAction } from '../shared/types';
import type { DiagramSpec } from '../shared/diagram/types';
import { layoutDiagram } from '../shared/diagram/layout';
import { organise, reorganise, type TableSpec } from '../shared/diagram/organise';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { runGlossa } from '../shared/lab/glossa';
import { GLOSSA_TASKS } from '../shared/lab/glossaTasks';
import { programsIn, runProgram } from '../shared/lab/program';
import { glossaKey, judgeCases } from '../server/lab/glossaJudge';
import { everyExercise, exerciseIds } from '../server/ai/arraysAndLists';
import { nodesFrom } from '../server/ai/exactNodes';
import { organiseStep } from '../server/ai/organiseStep';
import { binarySteps, bubblePasses } from '../server/ai/arraySteps';
import { everyArray, everyArrayRead } from '../server/ai/readyArrays';
import { written } from '../server/ai/readyPrograms';
import { glossaSlips, schoolTerms } from '../server/ai/schoolTerms';
import { instantAction, solutionNotGiven } from '../server/ai/voiceCommandEngine';
import { writtenSize } from '../client/src/utils/voiceBoard';
import { stressRoom } from './benchmarks/stressIntents';

const room = (elements: BoardElement[] = [], subject = 'Πληροφορική'): RoomState => {
  const r = stressRoom() as RoomState;
  Object.assign(r, { subject, language: 'el', pinnedWidgets: [] });
  r.pages.find((p) => p.id === r.currentPageId)!.elements = elements;
  return r;
};
const say = (text: string, r = room()): VoiceAction | null => instantAction(text, r).action as VoiceAction | null;
const drawn = (spec: DiagramSpec, id = 'd1'): DiagramElement => {
  const layout = layoutDiagram(spec, { lang: 'el' });
  return { id, kind: 'diagram', x: 300, y: 200, width: layout.width, height: layout.height, style: 'clean', color: '#000', spec, layout, createdAt: 1 };
};
const text = (words: string, id = 't1'): BoardElement => ({ id, kind: 'text', x: 60, y: 84, text: words, color: '#0f172a', fontSize: 28, createdAt: 1 });
const ARRAY = organise({ layout: 'table', title: 'Πίνακας Α[5]', columns: ['1', '2', '3', '4', '5'], rows: [['3', '7', '12', '9', '1']] }) as TableSpec;

test('every array program runs in both forms and gives one answer', () => {
  for (const [kind, all] of [['given', everyArray()], ['read', everyArrayRead()]] as const) for (const p of all) {
    const [free, whole] = (['algorithm', 'program'] as const).map((form) => {
      const t = written(p, form).text, r = runProgram(t);
      assert.ok(r && !r.result.error, `${p.name} ${form}: ${r?.result.error?.message}\n${t}`);
      assert.equal(programsIn(t).filter((x) => x.code).length, 1, p.name);
      return r.result.output.join(' ');
    });
    // Read one by one, both take the same numbers.
    if (kind === 'read') assert.deepEqual(free.split(/[ ;]+/).map((x) => Number(x) || x), whole.split(/[ ;]+/).map((x) => Number(x) || x), p.name);
  }
});

test('sums by rows, by columns and on the diagonal are right', () => {
  const run = (words: string, list: number[]) => { const a = say(words)!; assert.ok(a?.code, words); return runProgram(a.text!, { list: list.map(String) })!.result.output.map(Number); };
  const a = [5, 8, 3, 1, 12, 7, 10, 2, 4, 9, 6, 11];
  assert.deepEqual(run('γράψε πρόγραμμα που διαβάζει έναν πίνακα 3 επί 4 και εμφανίζει το άθροισμα κάθε γραμμής', a), [17, 31, 30]);
  assert.deepEqual(run('γράψε πρόγραμμα που βρίσκει το άθροισμα κάθε στήλης ενός πίνακα 3 επί 4', a), [21, 24, 19, 14]);
  assert.deepEqual(run('γράψε σε γλώσσα το μέγιστο κάθε γραμμής ενός πίνακα 3 επί 4', a), [8, 12, 11]);
  assert.deepEqual(run('γράψε πρόγραμμα για το άθροισμα της κύριας διαγωνίου ενός πίνακα 3 επί 3', [5, 8, 3, 12, 7, 10, 4, 9, 6]), [18]);
  assert.match(say('γράψε το άθροισμα των στοιχείων ενός πίνακα')!.text!, /^Αλγόριθμος Άθροισμα_πίνακα\n/);
  // A diagonal needs as many rows as columns; a sum of something else is no array.
  for (const other of ['γράψε το άθροισμα της κύριας διαγωνίου ενός πίνακα 3 επί 4', 'γράψε το άθροισμα των γωνιών τριγώνου', 'γράψε τον μέσο όρο']) assert.ok(!say(other)?.code, other);
});

test('what arrays and lists are is answered in the words of the lesson, where it was asked for', () => {
  for (const [words, want] of [
    ['τι είναι πίνακας', /^Πίνακας: [\s\S]*ίδιου τύπου[\s\S]*σταθερό/], ['τι είναι μια λίστα', /^Συνδεδεμένη λίστα: /], ['τι είναι δισδιάστατος πίνακας', /γραμμές και στήλες/],
    ['ποια είναι τα μειονεκτήματα των πινάκων', /^Μειονεκτήματα των πινάκων\n/], ['πότε χρησιμοποιούμε πίνακα', /^Πότε χρησιμοποιούμε πίνακα\n/], ['δείξε πώς διαγράφουμε έναν κόμβο από λίστα', /^Διαγραφή κόμβου/],
  ] as Array<[string, RegExp]>) assert.match(say(words)?.text ?? '', want, words);
  const under = say('γράψε από κάτω πώς δηλώνουμε έναν πίνακα πραγματικών με 10 θέσεις', room([text('Πίνακες')]))!;
  assert.deepEqual([under.text, under.code, under.near, under.side], ['ΜΕΤΑΒΛΗΤΕΣ\n   ΠΡΑΓΜΑΤΙΚΕΣ: Α[10]', 'glossa', 't1', 'under']);
  assert.match(say('πώς δηλώνουμε δισδιάστατο πίνακα 3 επί 4')!.text!, /Α\[3, 4\]/);
  const table = say('ποιες είναι οι διαφορές πίνακα και λίστας')!;
  assert.ok(table.kind === 'organise' && (table.diagram!.spec as TableSpec).rows.length >= 4);
  // Another class, or a question that is not about them.
  assert.equal(say('τι είναι πίνακας', room([], 'Ιστορία'))?.kind === 'write_on_board', false);
  for (const other of ['ποιος λείπει σήμερα', 'τι είναι αυτό', 'πώς διαβάζουμε ένα βιβλίο', 'ποιες είναι οι ρίζες της εξίσωσης']) assert.notEqual(say(other)?.kind, 'write_on_board', other);
});

test('one element of a drawn array is circled, coloured, changed and swapped', () => {
  const r = room([drawn(ARRAY)]), page = r.pages.find((p) => p.id === r.currentPageId)!;
  const spec = (words: string) => { const a = say(words, r); assert.equal(a?.elementId, 'd1', words); const s = a!.diagram!.spec as TableSpec; page.elements = [drawn(s)]; return s; };
  assert.deepEqual(spec('κύκλωσε το 12').tint, [{ row: 1, col: 2, color: 'red', ring: true }]);
  assert.deepEqual(spec('χρωμάτισε πράσινη τη θέση 4').tint?.at(-1), { row: 1, col: 3, color: 'green' });
  assert.deepEqual(spec('βγάλε τα χρώματα').tint, undefined);
  assert.deepEqual(spec('κύκλωσε το μεγαλύτερο').tint, [{ row: 1, col: 2, color: 'red', ring: true }]);
  assert.deepEqual(spec('βάλε το 20 στη θέση 3').rows, [['3', '7', '20', '9', '1']]);
  assert.deepEqual(spec('αντάλλαξε το 3 με το 7').rows, [['7', '3', '20', '9', '1']]);
  assert.deepEqual(spec('κάνε το Α[5] 100').rows, [['7', '3', '20', '9', '100']]);
  assert.match(say('βάλε το 5 στη θέση 9', r)!.reply!, /1 έως 5/);
  assert.equal(say('κύκλωσε το 99', r)?.kind, 'none');
});

test('a cell tint covers one cell, a ring goes round it, and both stay with the table', () => {
  const s = sanitizeDiagramSpec({ ...ARRAY, tint: [{ row: 1, col: 2, color: 'red', ring: true }, { row: 1, col: 3, color: 'green' }, { row: 9, col: 1, color: 'red' }] }) as TableSpec;
  const { prims } = layoutDiagram(s, { lang: 'el' }), plain = layoutDiagram(ARRAY, { lang: 'el' }).prims;
  const ring = prims.find((p) => p.t === 'ellipse'), cell = prims.find((p) => p.t === 'rect' && !plain.some((q) => JSON.stringify(q) === JSON.stringify(p)));
  assert.ok(ring?.t === 'ellipse' && cell?.t === 'rect' && ring.cx < cell.x && ring.cx > cell.x - cell.w && Math.abs(ring.cy - (cell.y + cell.h / 2)) < 1, JSON.stringify([ring, cell]));
  // A row more at the end moves nothing; with a row less, a place may be another one: its colour goes.
  const more = reorganise(s, { rows: [['30', '31', '32', '33', '34']], add: true }) as TableSpec;
  assert.equal(more.tint?.length, 2);
  assert.equal((reorganise(more, { remove: ['3'] }) as TableSpec).tint, undefined);
});

test('a stack, a queue and a linked list take short commands', () => {
  const queue = organise({ layout: 'table', title: 'Ουρά', columns: ['εμπρός', '', 'πίσω'], rows: [['5', '7', '2']] }) as TableSpec, q = room([drawn(queue)]);
  assert.deepEqual((say('βγάλε το πρώτο', q)!.diagram!.spec as TableSpec).rows, [['7', '2']]);
  assert.deepEqual((say('βάλε το 4', q)!.diagram!.spec as TableSpec).rows, [['5', '7', '2', '4']]);
  assert.match(say('βγάλε το τελευταίο', q)!.reply!, /πρώτο/);
  const list = sanitizeDiagramSpec({ type: 'nodes', kind: 'list', data: ['5', '8', '12'], mark: ['8', '99'] })!;
  assert.deepEqual((list as { mark?: string[] }).mark, ['8']);
  const fills = (s: DiagramSpec) => layoutDiagram(s, { lang: 'el' }).prims.filter((p) => 'fill' in p && p.fill === '#fca5a5').length;
  assert.deepEqual([fills(list), fills({ ...list, mark: undefined } as DiagramSpec)], [1, 0]);
});

test('sorting and searching are worked out pass by pass', () => {
  const rows = (words: string, r = room()) => (say(words, r)?.diagram?.spec as TableSpec | undefined)?.rows;
  assert.deepEqual(rows('ταξινόμησε τον πίνακα 5 3 8 1 με φυσαλίδα'), [['αρχή', '5', '3', '8', '1'], ['2', '1', '5', '3', '8'], ['3', '1', '3', '5', '8'], ['4', '1', '3', '5', '8']]);
  assert.deepEqual(rows('ταξινόμησε τον πίνακα 5, 3, 8, 1 σε φθίνουσα σειρά')!.at(-1), ['4', '8', '5', '3', '1']);
  assert.deepEqual(rows('δείξε τα βήματα της δυαδικής αναζήτησης για το 7 στον πίνακα 1 3 5 7 9')!.map((r) => r.slice(0, 4).join()), ['1,5,3,5', '4,5,4,7']);
  assert.equal(rows('ψάξε το 4 με δυαδική αναζήτηση στον πίνακα 1, 3, 5, 7, 9')!.at(-1)!.at(-1), 'πρώτο > τελευταίο: δεν υπάρχει');
  assert.equal(rows('δείξε τα βήματα της σειριακής αναζήτησης για το 8 στον πίνακα 5 3 8 1')!.length, 3);
  assert.match(say('δείξε βήμα βήμα τη δυαδική αναζήτηση του 3 στον πίνακα 5 3 8')!.reply!, /ταξινομημένο/);
  // The array on the slide, and its steps beside it.
  const mine = say('ταξινόμησέ τον με φυσαλίδα', room([drawn(ARRAY)]))!;
  assert.deepEqual([mine.near, mine.side, (mine.diagram!.spec as TableSpec).rows[0].slice(1)], ['d1', 'beside', ['3', '7', '12', '9', '1']]);
  assert.match(say('γράψε τη φυσαλίδα')!.text!, /^Αλγόριθμος/);
  assert.match(say('δείξε την ταξινόμηση φυσαλίδας')!.text!, /^Αλγόριθμος/);
  // The same passes as the program of the book, and every key that is there is found.
  for (let k = 0; k < 200; k++) {
    const list = Array.from({ length: 2 + (k % 7) }, (_, i) => ((k * 37 + i * 53) % 41) - 9), sorted = [...list].sort((a, b) => a - b);
    assert.deepEqual(bubblePasses(list).at(-1)!.list, sorted);
    bubblePasses(list).forEach((p) => assert.deepEqual(p.list.slice(0, p.i - 1), sorted.slice(0, p.i - 1)));
    for (const key of sorted) assert.equal(sorted[binarySteps(sorted, key).at - 1], key);
    assert.equal(binarySteps(sorted, 100).at, 0);
  }
  for (const other of ['ταξινόμησε τις λέξεις', 'ταξινόμησε τη λίστα', 'βάλε σε σειρά τα ονόματα']) assert.notEqual(say(other)?.label?.startsWith('Φυσαλίδα'), true, other);
});

test('the diagonal of a square array is coloured, an empty stack is filled and read', () => {
  const r = room(), page = r.pages.find((p) => p.id === r.currentPageId)!;
  const does = (words: string) => { const a = say(words, r)!; assert.ok(a?.diagram, words); page.elements = [drawn(a.diagram!.spec)]; return a.diagram!.spec as TableSpec; };
  does('βάλε έναν πίνακα δύο διαστάσεων με 3 γραμμές και 3 στήλες');
  assert.deepEqual(does('δείξε την κύρια διαγώνιο').tint, [1, 2, 3].map((i) => ({ row: i, col: i, color: 'yellow' })));
  assert.deepEqual(does('χρωμάτισε πράσινη τη δευτερεύουσα διαγώνιο').tint!.filter((q) => q.color === 'green').map((q) => [q.row, q.col]), [[1, 3], [2, 2], [3, 1]]);
  page.elements = [drawn(organise({ layout: 'table', title: 'Πίνακας Α[2, 3]', columns: ['', '1', '2', '3'], rows: [['1', '4', '5', '6'], ['2', '7', '8', '9']] }) as TableSpec)];
  assert.match(say('δείξε την κύρια διαγώνιο', r)!.reply!, /τετραγωνικός/);
  page.elements = [];
  does('σχεδίασε μια άδεια στοίβα με 5 θέσεις');
  assert.equal(say('τι έχει η στοίβα', r)!.reply, 'Η στοίβα είναι άδεια.');
  does('βάλε μέσα το 3');
  assert.deepEqual(does('βάλε και το 8').rows.map((x) => x[1]), ['8', '3']);
  assert.match(say('τι έμεινε στη στοίβα;', r)!.reply!, /2 στοιχεία.*8, 3.*Επόμενο βγαίνει το 8/);
  page.elements = [drawn(sanitizeDiagramSpec({ type: 'nodes', kind: 'list', data: ['Α', 'Β', 'Γ'] })!)];
  assert.ok(say('βάλε το Δ στο τέλος', r)?.elementId === 'd1');
});

test('every solution on the board gives what the tested one gives', () => {
  const all = everyExercise();
  exerciseIds().forEach((id, i) => {
    const code = all[i].solution.text.replace(/←/g, '<-'), ours = glossaKey(id)!.solution, sample = GLOSSA_TASKS.find((t) => t.id === id)!.sample;
    for (const input of [sample.input, ...judgeCases(id, 11).map((c) => c.input)]) {
      const r = runGlossa(code, input);
      assert.ok(!r.error, `${id}: ${r.error?.message}`);
      assert.deepEqual(r.output, runGlossa(ours, input).output, id);
    }
    assert.ok(!runProgram(all[i].solution.text)!.result.error, `${id} with values of our own`);
  });
});

test('an exercise comes alone, its solution when it is asked for', () => {
  const r = room(), page = r.pages.find((p) => p.id === r.currentPageId)!;
  const first = say('γράψε μια άσκηση με πίνακες για την τάξη', r)!;
  assert.match(first.text!, /^Άσκηση\n/);
  page.elements = [text(first.text!)];
  const solved = say('γράψε τη λύση από κάτω', r)!;
  assert.ok(solved.code === 'glossa' && solved.near === 't1' && solved.side === 'under' && /^ΠΡΟΓΡΑΜΜΑ /.test(solved.text!));
  assert.notEqual(say('γράψε άλλη μια άσκηση με πίνακες', r)!.text, first.text);
  page.elements = [text('Άσκηση: Να γραφεί αλγόριθμος που διαβάζει 20 θερμοκρασίες και εμφανίζει πόσες είναι αρνητικές.')];
  assert.equal(say('λύσε την', r)?.kind, 'write_program');
  page.elements = [text('Άσκηση: Δίνεται λίστα με κόμβους 3, 6, 9. Περιγράψτε πώς διαγράφεται ο κόμβος 6.')];
  assert.equal(say('λύσε την', r)?.kind, 'write_notes');
  // Planned by the AI with the program that solves it: the class is to write it.
  const plan: VoiceAction[] = [{ kind: 'write_on_board', text: 'Άσκηση: Να γραφεί πρόγραμμα που διαβάζει 10 αριθμούς σε πίνακα.' }, { kind: 'write_program', text: 'διαβάζει 10 αριθμούς' }];
  assert.equal(solutionNotGiven(plan, 'γράψε μια άσκηση με πίνακες για θερμοκρασίες').length, 1);
  assert.equal(solutionNotGiven(plan, 'γράψε μια άσκηση με πίνακες και τη λύση της').length, 2);
});

test('the notes of the AI are told how an array is declared, and a wrong declaration is found', () => {
  assert.match(schoolTerms('τι είναι πίνακας', 'Πληροφορική'), /ΑΚΕΡΑΙΕΣ: Α\[5\]/);
  for (const board of ['σβήσε τον πίνακα', 'γράψε στον πίνακα καλημέρα']) assert.equal(schoolTerms(board, 'Πληροφορική'), '', board);
  for (const bad of ['Γράφουμε ΠΙΝΑΚΑΣ Β[5].', 'ΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΟΙ: Α[5]']) assert.ok(glossaSlips(bad).some((s) => /declared/.test(s)), bad);
  assert.ok(!glossaSlips('Ο πίνακας Α έχει 5 θέσεις, π.χ. Α[3].').length);
});

test('a list of steps has no word alone on a line when a little more room ends it', () => {
  const steps = 'Εισαγωγή κόμβου σε λίστα\n1. Δημιουργείται ο νέος κόμβος με τα δεδομένα του\n2. Ο δείκτης του νέου κόμβου δείχνει στον επόμενο\n3. Ο δείκτης του προηγούμενου δείχνει στον νέο';
  assert.equal(writtenSize(steps, undefined).lines.length, 4);
  assert.ok(Math.max(...writtenSize('Μια μεγάλη πρόταση που συνεχίζεται και δεν χωράει σε μία γραμμή του πίνακα.', undefined).lines.map((l) => l.length)) <= 46);
});

test('two places swap what they hold, however it is said; what did not change is not called changed', () => {
  const r = room([drawn(ARRAY)]);
  for (const t of ['άλλαξε τη θέση 1 με τη θέση 4', 'ανακάτεψε τη θέση 1 με τη θέση 4', 'άλλαξε τις θέσεις 1 και 4', 'αντάλλαξε τη θέση 1 με τη θέση 4', 'άλλαξε τα στοιχεία των θέσεων 1 και 4']) assert.deepEqual((say(t, r)?.diagram?.spec as TableSpec | undefined)?.rows, [['9', '7', '12', '3', '1']], t);
  assert.match(say('άλλαξε τη θέση 1 με τη θέση 9', r)?.reply ?? '', /από 1 έως 5/);
  assert.equal(organiseStep({ kind: 'organise', elementId: 'd1', rows: ['3 | 7 | 12 | 9 | 1'] }, r).kind, 'none');
  assert.equal(organiseStep({ kind: 'organise', elementId: 'd1', rows: ['9 | 7 | 12 | 3 | 1'] }, r).kind, 'organise');
});

test('«διπλά συνδεδεμένη» is the kind of list, not a place beside something', () => {
  for (const t of ['σχεδίασε διπλά συνδεδεμένη λίστα με 4, 9, 15', 'σχεδίασε μια διπλά συνδεδεμένη λίστα με 4, 9, 15', 'φτιάξε δίπλα συνδεδεμένη λίστα με 4, 9, 15', 'σχεδίασε μια διπλή λίστα με 4, 9, 15']) for (const r of [room(), room([text('Λίστες')])]) {
    const a = say(t, r);
    assert.ok(a?.kind === 'draw_diagram' && nodesFrom(a.text!)?.double && nodesFrom(a.text!)?.data.join() === '4,9,15', `${t} → ${JSON.stringify(a)}`);
  }
  assert.ok(!nodesFrom(say('σχεδίασε δίπλα μια λίστα με 4, 9, 15')!.text!)?.double);
  assert.match(say('γράψε τι είναι διπλά συνδεδεμένη λίστα')?.text ?? '', /δύο δείκτες/);
  assert.match(say('γράψε τι είναι συνδεδεμένη λίστα')?.text ?? '', /έναν δείκτη/);
});

test('«δείξε τι εμφανίζει» runs the program of the slide and writes it beside', () => {
  const r = room([{ ...text('Αλγόριθμος Α\nx ← 5\nΕμφάνισε x\nΤέλος Α'), code: 'glossa' } as BoardElement]);
  for (const t of ['δείξε τι εμφανίζει', 'δείξε τι τυπώνει το πρόγραμμα', 'γράψε δίπλα τι εμφανίζει ο αλγόριθμος']) assert.deepEqual([say(t, r)?.text, say(t, r)?.near], ['Έξοδος: 5', 't1'], t);
  assert.equal(say('τι εμφανίζει', r)?.kind, 'answer');
});
