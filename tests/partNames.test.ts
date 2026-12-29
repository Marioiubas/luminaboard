import test from 'node:test';
import assert from 'node:assert/strict';
import type { DiagramElement, RoomState } from '../shared/types';
import { changeNames, chipAt, chipOf, partsOf, shownPrims } from '../shared/diagram/names';
import { layoutDiagram } from '../shared/diagram/layout';
import { latexToUnicode } from '../shared/latexUnicode';
import { exactDrawing, wantsNoNames } from '../server/ai/exactDrawing';
import { chartSaid } from '../server/ai/chartSaid';
import { plainCommand } from '../server/ai/politeRequest';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { elementForStudents, roomForStudents } from '../server/studentView';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { stressRoom } from './benchmarks/stressIntents';

const draw = (say: string, lang: 'el' | 'en' = 'el', hide = false): DiagramElement => {
  const spec = exactDrawing(say)!, layout = layoutDiagram(spec, { lang });
  const el: DiagramElement = { id: 'd', kind: 'diagram', x: 0, y: 0, width: layout.width, height: layout.height, style: 'clean', color: '', spec, layout, createdAt: 1 };
  if (hide) { const out = changeNames(el, 'hide'); assert.ok(out.ok); el.names = out.names; }
  return el;
};
const room = (...elements: unknown[]) => ({ language: 'el', code: 'T', title: '', polls: [], questions: [], currentPageId: 'p', students: [], artifacts: [], snapshots: [], pages: [{ id: 'p', title: 't', background: 'plain', elements, createdAt: 1 }] }) as unknown as RoomState;
const DRAWINGS = ['σχεδίασε το πεπτικό σύστημα', 'σχεδίασε το αναπνευστικό σύστημα', 'σχεδίασε την ανθρώπινη καρδιά', 'σχεδίασε έναν νευρώνα', 'σχεδίασε το φυτικό κύτταρο', 'σχεδίασε το ζωικό κύτταρο', 'σχεδίασε ένα ηφαίστειο', 'σχεδίασε τον κύκλο του νερού', 'σχεδίασε τον κύκλο του άνθρακα', 'σχεδίασε το ανθρώπινο μάτι', 'σχεδίασε το ηλιακό σύστημα', 'σχεδίασε τις φάσεις της σελήνης'];

test('a drawing knows the parts it names, once each', () => {
  for (const say of DRAWINGS) {
    const names = partsOf(draw(say).spec, draw(say).layout).map((p) => p.name);
    assert.ok(names.length >= 7, `${say}: ${names}`);
    assert.equal(new Set(names).size, names.length, say);
  }
  const plant = partsOf(draw('σχεδίασε το φυτικό κύτταρο').spec, draw('σχεδίασε το φυτικό κύτταρο').layout).map((p) => p.name);
  assert.equal(plant.filter((n) => /χυμοτόπιο/i.test(n)).length, 1, String(plant));
});

test('with the names hidden, nothing on the drawing or sent to a student says one', () => {
  for (const say of DRAWINGS) for (const lang of ['el', 'en'] as const) {
    const el = draw(say, lang, true), parts = partsOf(el.spec, el.layout);
    const words = shownPrims(el).flatMap((p) => (p.t === 'label' ? [p.text] : []));
    for (const p of parts) assert.ok(!words.some((w) => w === p.name), `${say}: ${p.name}`);
    for (let i = 1; i <= parts.length; i++) assert.ok(words.includes(String(i)), `${say}: number ${i}`);
    const out = JSON.stringify([elementForStudents(el), roomForStudents(room(el))]);
    for (const p of parts) assert.ok(!out.includes(`"${p.name}"`), `${say} to a student: ${p.name}`);
    assert.ok(!out.includes('"hidden"'));
  }
});

test('one by one: shown, checked, pointed at, all back', () => {
  let el = draw('σχεδίασε το πεπτικό σύστημα', 'el', true);
  const parts = partsOf(el.spec, el.layout), all = parts.length;
  const go = (act: Parameters<typeof changeNames>[1], text = '', option = '') => { const out = changeNames(el, act, text, option); if (out.ok) el = { ...el, names: out.names }; return out; };
  const wrong = go('check', '3', parts[0].name);
  assert.deepEqual([wrong.ok, el.names!.hidden.length], [false, all]);
  assert.ok(go('check', '3', parts[2].name).ok);
  assert.equal(el.names!.hidden.length, all - 1);
  assert.equal(el.names!.lit, parts[2].name);
  assert.ok(go('next').ok && !el.names!.hidden.includes(parts[0].name));
  // Pointed at while hidden: the place is shown, not the name.
  assert.ok(go('point', '5').ok && el.names!.hidden.includes(parts[4].name));
  assert.equal(changeNames(el, 'reveal', 'σπλήνα').ok, false);
  const chip = chipOf(parts[4], el.layout);
  assert.equal(chipAt(el, chip.x, chip.y)?.n, 5);
  assert.equal(chipAt(el, -50, -50), null);
  assert.ok(go('all').ok && el.names === undefined);
  assert.equal(go('all').ok, false);
});

test('said out loud, at once; anything else is left as it was', () => {
  const say = (text: string, el: DiagramElement) => { const a = instantAction(text, room(el)).action; return a?.kind === 'name_parts' ? [a.naming, a.text, a.option].filter(Boolean).join(' ') : `(${a?.kind ?? 'null'})`; };
  const shown = draw('σχεδίασε το πεπτικό σύστημα'), hidden = draw('σχεδίασε το πεπτικό σύστημα', 'el', true), cell = draw('draw the plant cell', 'en', true);
  for (const [text, want] of [['κρύψε τα ονόματα', 'hide'], ['Λουμίνα, κρύψε τις ετικέτες για να ρωτήσω την τάξη', 'hide'], ['κρύψε το συκώτι', 'hide Συκώτι (ήπαρ)'], ['πού είναι το στομάχι;', 'point Στομάχι'], ['κύκλωσε το πάγκρεας', 'point Πάγκρεας']]) assert.equal(say(text, shown), want, text);
  for (const [text, want] of [['δείξε το τρία', 'reveal Παχύ έντερο'], ['το επόμενο', 'next'], ['το 3 είναι το στομάχι;', 'check 3 στομαχι'], ['δείξε όλα τα ονόματα', 'all'], ['πού είναι το ήπαρ;', 'point Συκώτι (ήπαρ)']]) assert.equal(say(text, hidden), want, text);
  for (const [text, want] of [['number 1 is the nucleus', 'check 1 nucleus'], ['show number 3', 'reveal Cell membrane'], ['where is the vacuole?', 'point Large vacuole'], ['show all the names', 'all']]) assert.equal(say(text, cell), want, text);
  for (const text of ['δείξε το 3', 'το επόμενο', 'δείξε το έντερο', 'κύκλωσε τον τίτλο', 'σβήσε το στομάχι', 'πού είναι η Μαρία;', 'πες μου για το στομάχι', 'επόμενη διαφάνεια']) assert.ok(say(text, shown).startsWith('('), text);
  for (const text of ['το 3 είναι περιττός', 'το 3 είναι πρώτος αριθμός', 'δείξε τα αποτελέσματα', 'επόμενη διαφάνεια']) assert.ok(say(text, hidden).startsWith('('), text);
  const full = stressRoom();
  full.pages.find((p) => p.id === full.currentPageId)!.elements = [hidden];
  assert.match(buildVoiceContext(full, {}).text, /names are HIDDEN/);
});

test('a system of equations inside a sentence reads as one', () => {
  assert.equal(latexToUnicode('\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases}'), 'x+y=5, x-y=1');
  assert.equal(latexToUnicode('\\left\\{\\begin{array}{l} 2x=4 \\\\ y=1 \\end{array}\\right.'), '2x=4, y=1');
  assert.equal(latexToUnicode('A=\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}'), 'A=(1 2; 3 4)');
  assert.equal(latexToUnicode('\\begin{aligned} D &= 5 \\\\ x &= 2 \\end{aligned}'), 'D = 5, x = 2');
  assert.ok(!/begin|end|&/.test(latexToUnicode('f(x)=\\begin{cases} x^2, & x \\ge 0 \\\\ -x, & x<0 \\end{cases}')));
});

test('what the numbers are, said before the names, is the title and not a name', () => {
  const chart = (t: string) => { const a = chartSaid(t, room()) as { title?: string; diagram?: { spec: { title?: string; labels: string[] } } } | null; return JSON.stringify(a); };
  const el = chart('κάνε ραβδόγραμμα με τον πληθυσμό: Αθήνα 640, Θεσσαλονίκη 320, Πάτρα 170');
  assert.match(el, /"Αθήνα"/); assert.match(el, /"Πληθυσμός"/);
  assert.match(chart('make a bar chart with the rainfall: January 80, February 60'), /"January"/);
  assert.match(chart('κάνε ραβδόγραμμα με κόκκινα: 5, μπλε: 8'), /"Κόκκινα"/);
});

test('a drawing asked for without names comes with numbers', () => {
  for (const yes of ['σχεδίασε το πεπτικό σύστημα χωρίς ονόματα', 'σχεδίασε το φυτικό κύτταρο με κρυμμένα τα ονόματα', 'σχεδίασέ μου το αναπνευστικό με κενά για να συμπληρώσουν τα παιδιά', 'draw the plant cell without labels', 'draw the heart with the names hidden', 'an unlabelled plant cell']) { assert.ok(wantsNoNames(yes), yes); assert.equal(exactDrawing(yes)?.type, 'model', yes); }
  for (const no of ['σχεδίασε το πεπτικό σύστημα με ονόματα', 'σχεδίασε έναν πυκνωτή με κενό ανάμεσα', 'draw the plant cell with labels', 'σχεδίασε το σώμα χωρίς τριβή']) assert.ok(!wantsNoNames(no), no);
});

test('a command said politely is the same command', () => {
  for (const [polite, plain] of [
    ['θέλω να μου σχεδιάσεις το πεπτικό σύστημα', 'σχεδίασε μου το πεπτικό σύστημα'], ['Μπορείς να μας το κάνεις μεγαλύτερο;', 'κάνε το μεγαλύτερο;'], ['θέλω να το σβήσεις', 'σβήσε το'],
    ['μπορείς να πας στην επόμενη διαφάνεια;', 'πήγαινε στην επόμενη διαφάνεια;'], ['μπορείς να μου πεις πόσο κάνει 12 επί 15;', 'πόσο κάνει 12 επί 15;'], ["I'd like you to draw a volcano", 'draw a volcano'], ['tell us what is the molar mass of water', 'what is the molar mass of water'],
  ]) assert.equal(plainCommand(polite), plain, polite);
  for (const other of ['θέλω να μιλήσουμε για το πεπτικό σύστημα', 'θέλω να μου εξηγήσεις το πεπτικό σύστημα', 'μπορείς να καθίσεις;', 'σχεδίασε το πεπτικό σύστημα', 'πες μου για το στομάχι', 'can you see the board']) assert.equal(plainCommand(other), null, other);
  const kind = (t: string) => instantAction(t, stressRoom()).action?.kind;
  assert.deepEqual(['θα ήθελα να μου σχεδιάσεις έναν νευρώνα', 'θέλω να βάλεις χρονόμετρο 5 λεπτά', 'μπορείς να ανοίξεις το πείραμα με το εκκρεμές;', 'θέλω να πας πίσω'].map(kind), ['draw_diagram', 'start_timer', 'open_lab', 'previous_slide']);
  // Said to a student, or about how to write: nothing for the board.
  for (const t of ['μπορείς να κλείσεις την πόρτα;', 'μπορείς να βρεις το τετράδιό σου;', 'θέλω να κάνεις ησυχία', 'can you close the door', 'μπορείς να γράψεις πιο καθαρά;', 'γράψε πιο καθαρά', 'write more clearly']) assert.equal(kind(t), undefined, t);
});
