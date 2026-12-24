import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { keysOf, partsOfText, readableText, tidyPage } from '../shared/library';
import { Library, libraryForAI } from '../server/library';
import { askSocraticTutor } from '../server/ai/tutorEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { runVoiceLookups } from '../server/ai/voiceLookups';
import type { RoomState } from '../shared/types';

const store = () => new Library(new DatabaseSync(':memory:'));
const file = (l: Library, owner: string, title: string, pages: string[]) => {
  const f = l.add(owner, { title, name: `${title}.pdf`, kind: 'pdf', total: pages.length, pages: pages.map((text, i) => ({ page: i + 1, text })) });
  assert.equal(typeof f, 'object', String(f));
  return f as Exclude<typeof f, string>;
};
const PHYSICS = [
  'Η ορμή ενός σώματος ορίζεται ως το γινόμενο της μάζας επί την ταχύτητά του. Είναι διανυσματικό μέγεθος.',
  'Αρχή διατήρησης της ορμής: σε ένα μονωμένο σύστημα σωμάτων η συνολική ορμή παραμένει σταθερή, όσες κρούσεις και αν γίνουν.',
  'Στην απλή αρμονική ταλάντωση η επιτάχυνση είναι ανάλογη της απομάκρυνσης και αντίθετη από αυτήν.',
];

test('forms of a Greek word are one word', () => {
  for (const forms of ['ταλάντωση ταλάντωσης ταλαντώσεις ταλαντώσεων', 'κρούση κρούσεις κρούσεων ΚΡΟΥΣΗ', 'σώμα σώματος σώματα σωμάτων', 'διατήρηση διατήρησης']) assert.equal(new Set(keysOf(forms)).size, 1, `${forms}: ${keysOf(forms)}`);
  assert.deepEqual(keysOf('τι λέει το αρχείο για την'), []);
});
test('a question finds its page', () => {
  const l = store();
  file(l, 'user:1', 'Σημειώσεις Φυσικής', PHYSICS);
  file(l, 'user:1', 'Ιστορία', ['Η επανάσταση του 1821 άρχισε τον Μάρτιο.', 'Ο Καποδίστριας έφτασε στο Ναύπλιο το 1828.']);
  const top = (q: string) => { const [h] = l.search('user:1', q); return h ? `${h.title} ${h.page}` : null; };
  assert.equal(top('Τι λένε οι σημειώσεις μου για τη διατήρηση της ορμής στις κρούσεις;'), 'Σημειώσεις Φυσικής 2');
  assert.equal(top('επιτάχυνση ταλαντώσεων'), 'Σημειώσεις Φυσικής 3');
  assert.equal(top('ΚΑΠΟΔΙΣΤΡΙΑΣ'), 'Ιστορία 2');
  assert.equal(top('1821'), 'Ιστορία 1');
  // Not in the files: no answer, not the nearest page.
  assert.equal(top('φωτοηλεκτρικό φαινόμενο του Αϊνστάιν'), null);
  assert.equal(top('μιτοχόνδρια και κυτταρική αναπνοή ενός σώματος'), null);
});
test('one teacher never sees another\'s files, nor students what is not for them', () => {
  const l = store();
  const f = file(l, 'user:1', 'Φυσική', PHYSICS);
  assert.deepEqual(l.search('user:2', 'ορμή'), []);
  assert.equal(l.page('user:2', f.id, 1), null);
  assert.equal(l.remove('user:2', [f.id]), 0);
  assert.equal(l.change('user:2', f.id, { students: true }), null);
  assert.deepEqual(l.search('user:1', 'ορμή', { students: true }), []);
  l.change('user:1', f.id, { students: true });
  assert.ok(l.search('user:1', 'ορμή', { students: true }).length);
  l.remove('user:1', [f.id]);
  assert.deepEqual([l.list('user:1'), l.search('user:1', 'ορμή'), l.used('user:1')], [[], [], 0]);
});
test('pages without text are counted, and a file with none is refused', () => {
  const l = store();
  const f = file(l, 'user:1', 'Μισό', [PHYSICS[0], '', '  12  ']);
  assert.deepEqual([f.pages, f.silent], [3, 2]);
  assert.equal(l.add('user:1', { title: 'x', name: 'x.pdf', kind: 'pdf', total: 1, pages: [{ page: 1, text: '' }] }), 'silent');
  assert.equal(l.add('user:1', { title: 'x', name: 'x.pdf', kind: 'pdf', total: 601, pages: [{ page: 1, text: PHYSICS[0] }] }), 'big');
  assert.equal(readableText('Ç ïñìÞ åíüò óþìáôïò ïñßæåôáé ùò ôï ãéíüìåíï'), false);
  assert.equal(readableText('f(x) = x² + 3x − 5, άρα f′(x) = 2x + 3'), true);
});
test('words cut at the end of a line are joined, text files get parts', () => {
  assert.equal(tidyPage('η ταχύ-\nτητα του\nσώματος'), 'η ταχύτητα του\nσώματος');
  const parts = partsOfText(Array.from({ length: 12 }, (_, i) => `Παράγραφος ${i} `.repeat(40)).join('\n\n'));
  assert.ok(parts.length > 2 && parts.every((p) => p.length <= 2600));
  assert.ok(partsOfText('α'.repeat(9000)).length >= 4);
});
test('the passage is the part of the page that answers', () => {
  const l = store();
  file(l, 'user:1', 'Μεγάλο', [`${'Εισαγωγικά σχόλια για το μάθημα και την τάξη. '.repeat(30)}Το νετρίνο έχει πολύ μικρή μάζα. ${'Και άλλα πράγματα που δεν μας αφορούν εδώ. '.repeat(30)}`]);
  const [h] = l.search('user:1', 'μάζα νετρίνο');
  assert.match(h.text, /^… Το νετρίνο έχει πολύ μικρή μάζα\./);
  assert.ok(h.text.length < 460);
  assert.match(libraryForAI([h]), /^\[1\] «Μεγάλο», σελ\. 1: /);
});
test('a full library stays quick', () => {
  const l = store();
  const words = Array.from({ length: 4000 }, (_, i) => `λέξη${i.toString(36)}`);
  for (let f = 0; f < 5; f++) file(l, 'user:1', `Βιβλίο ${f}`, Array.from({ length: 200 }, (_, p) => Array.from({ length: 300 }, (_, w) => words[(f * 7919 + p * 131 + w * w) % 4000]).join(' ')));
  l.search('user:1', 'λέξη1');
  const at = performance.now();
  for (let i = 0; i < 20; i++) l.search('user:1', `${words[i * 7]} ${words[i * 11]} ${words[i * 13]}`);
  assert.ok((performance.now() - at) / 20 < 60, `${(performance.now() - at) / 20} ms`);
});
test('Lumina gets passages only for a question, and says when there are none', () => {
  const l = store();
  file(l, 'user:1', 'Σημειώσεις', PHYSICS);
  const room = { pages: [], artifacts: [] } as unknown as RoomState;
  const files = (q: string) => libraryForAI(l.search('user:1', q));
  const ask = (query?: string, f: typeof files | undefined = files) => runVoiceLookups([{ kind: 'my_files', query }], { room, files: f });
  assert.match(ask('διατήρηση της ορμής'), /«Σημειώσεις», σελ\. 2: Αρχή διατήρησης/);
  assert.match(ask('φωτοσύνθεση'), /Nothing about this/);
  assert.doesNotMatch(ask(), /«/);
  assert.match(ask('ορμή', undefined as never) && runVoiceLookups([{ kind: 'my_files', query: 'ορμή' }], { room }), /not available/);
});
test('the tutor names only passages it was given, and none during a quiz', async () => {
  const l = store();
  file(l, 'user:1', 'Σημειώσεις', PHYSICS);
  const passages = l.search('user:1', 'διατήρηση της ορμής');
  let asked = '';
  setJsonAIForTests(async (p) => {
    asked = p.userPrompt;
    return { raw: { reply: 'Σκεφτείτε το σύστημα.', guidingQuestion: 'Τι μένει σταθερό;', used: [1, 1, 7, 'x', -1] }, providerUsed: 'test' };
  });
  try {
    const open = await askSocraticTutor({ question: 'Τι είναι η διατήρηση της ορμής;', passages, language: 'el' });
    assert.match(asked, /«Σημειώσεις», σελ\. 2/);
    assert.deepEqual(open.sources, [{ title: 'Σημειώσεις', page: 2 }]);
    const room = { artifacts: [{ kind: 'quiz', revealed: false, questions: [{ prompt: 'Ποιο μέγεθος διατηρείται;' }] }] } as unknown as RoomState;
    const quiz = await askSocraticTutor({ question: 'Τι είναι η διατήρηση της ορμής;', passages, language: 'el', room });
    assert.doesNotMatch(asked, /Σημειώσεις/);
    assert.equal(quiz.sources, undefined);
  } finally {
    setJsonAIForTests(null);
  }
});

test('a scan is kept, read page by page, and nothing unchecked reaches the students', () => {
  const l = store();
  assert.equal(l.add('user:1', { title: 's', name: 's.pdf', kind: 'text', total: 2, pages: [], scan: true }), 'silent', 'a text with nothing in it is no scan');
  const f = l.add('user:1', { title: 'Σάρωση', name: 's.pdf', kind: 'pdf', total: 3, pages: [{ page: 1, text: PHYSICS[0] }], scan: true });
  assert.ok(typeof f === 'object');
  l.change('user:1', f.id, { students: true });
  assert.deepEqual(l.silentPages('user:1', f.id), [2, 3]);
  assert.deepEqual(l.silentPages('user:2', f.id), [], 'not somebody else’s');
  assert.equal(l.setPage('user:2', f.id, 2, 'x', 'read'), null);
  assert.equal(l.setPage('user:1', f.id, 1, 'άλλο', 'checked'), null, 'a page with its own text stays as it is');
  assert.equal(l.setPage('user:1', f.id, 4, 'x', 'read'), null);
  const read = l.setPage('user:1', f.id, 2, PHYSICS[1], 'read');
  assert.ok(read && read !== 'full');
  assert.deepEqual([read.silent, read.scan], [1, { 2: 'read' }]);
  const mine = l.search('user:1', 'διατήρηση ορμής μονωμένο σύστημα');
  assert.equal(mine[0].page, 2);
  assert.equal(mine[0].unchecked, true);
  assert.match(libraryForAI(mine), /δεν έχει ελεγχθεί/);
  assert.ok(!l.search('user:1', 'διατήρηση ορμής μονωμένο σύστημα', { students: true }).some((h) => h.page === 2));
  const ok = l.setPage('user:1', f.id, 2, PHYSICS[1], 'checked');
  assert.ok(ok && ok !== 'full' && ok.silent === 1);
  assert.equal(l.search('user:1', 'διατήρηση ορμής μονωμένο σύστημα', { students: true })[0].page, 2);
  // Read again, it does not write over what the teacher has compared.
  l.setPage('user:1', f.id, 2, 'λάθος', 'read');
  assert.equal(l.page('user:1', f.id, 2), PHYSICS[1]);
  // An empty page is not asked about again.
  l.setPage('user:1', f.id, 3, '', 'checked');
  assert.deepEqual([l.silentPages('user:1', f.id), l.list('user:1')[0].silent], [[], 0]);
});
