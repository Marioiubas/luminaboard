/** The form a reply is held to must be the one its prompt describes, and what fits it must be read. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { essayRemarks } from '../server/ai/essayEngine';
import { writeFormula } from '../server/ai/formulaEngine';
import { readHandwriting } from '../server/ai/handwritingReader';
import type { JsonSchema } from '../server/ai/jsonSchema';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { generateQuickTest } from '../server/ai/quickTestEngine';
import { readPhoto } from '../server/ai/workReader';

afterEach(() => setJsonAIForTests(null));

const names = (s: JsonSchema): string[] => (s.type === 'array' ? names(s.items) : s.type === 'object' ? Object.entries(s.properties).flatMap(([k, v]) => [k, ...names(v)]) : []);
/** Every object lists all its fields as required and allows no other: the API refuses it otherwise. */
const whole = (s: JsonSchema): boolean => (s.type === 'array' ? whole(s.items) : s.type !== 'object' || (s.additionalProperties === false && s.required.join() === Object.keys(s.properties).join() && Object.values(s.properties).every(whole)));

const ANSWER = 'Η τεχνολογία βοηθά τους νέους να μαθαίνουν, όμως πολλές ώρες στην οθόνη τους απομακρύνουν από τους φίλους τους και από το διάβασμα κάθε μέρα.';
/** A whole question, longer than 160 characters: it used to stop in the middle of a word. */
const ASKS_BACK = 'Δεν είμαι βέβαιη ποιον τύπο εννοείτε. Μπορείτε να μου πείτε το θέμα ή το μέγεθος (π.χ. ηλεκτρική αντίσταση, ισχύ, νόμο του Ohm), ώστε να γράψω τον σωστό τύπο στον πίνακα;';
const FORMS: Array<[string, () => Promise<unknown>, Record<string, unknown>, (out: any) => void]> = [
  ['work', () => readPhoto(Buffer.from('x'), 'work'), { lines: [{ text: 'x^2 = 4', unsure: false }, { text: 'x = 2', unsure: true }] }, (o) => assert.deepEqual(o, [{ text: 'x^2 = 4' }, { text: 'x = 2', unsure: true }])],
  ['page', () => readPhoto(Buffer.from('x'), 'page'), { lines: [] }, (o) => assert.deepEqual(o, [])],
  ['handwriting', () => readHandwriting('ROOM', 'p1', 'k1', 'data:image/png;base64,eA=='), { items: [{ where: 'top-left', text: '$F = m\\cdot a$' }] }, (o) => assert.deepEqual(o.items, [{ where: 'top-left', text: '$F = m\\cdot a$' }])],
  ['formula', () => writeFormula({ request: 'ο τύπος που δίνει το μήκος του τόξου μιας καμπύλης' }), { latex: '\\ell = \\alpha R', label: 'Μήκος τόξου', reply: '' }, (o) => assert.deepEqual([o.latex, o.label, o.reply, o.source], ['\\ell = \\alpha R', 'Μήκος τόξου', undefined, 'ai'])],
  ['formula not known', () => writeFormula({ request: 'ο τύπος που δίνει το μήκος του τόξου μιας καμπύλης' }), { latex: '', label: '', reply: ASKS_BACK }, (o) => assert.deepEqual([o.latex, o.reply], ['', ASKS_BACK])],
  ['quick test', () => generateQuickTest({ notes: 'Η ορμή είναι p = m·υ.', slideText: '', transcript: '', questionCount: 1 } as Parameters<typeof generateQuickTest>[0]), { title: 'Ορμή', questions: [{ prompt: 'Τι είναι η ορμή;', topic: 'Ορμή', options: ['mυ', 'ma', 'mg', 'Fs'], correctIndex: 0, explanation: 'p = m·υ' }] }, (o) => { const q = o.questions[0]; assert.equal(q.options[q.correctIndex], 'mυ'); }],
  ['essay', () => essayRemarks({ ask: 'Πώς επηρεάζει η τεχνολογία τους νέους;', criteria: ['Θέση'], answer: ANSWER }), { remarks: [{ criterion: 'quality', kind: 'fix', quote: 'πολλές ώρες στην οθόνη', note: 'Πόσες ώρες εννοείτε; Δώστε ένα παράδειγμα.' }] }, (o) => assert.equal(o.length, 1)],
];

for (const [name, ask, raw, check] of FORMS) {
  test(`the form of a reply is the one its prompt asks for: ${name}`, async () => {
    let asked: { schema?: JsonSchema; systemPrompt: string } | undefined;
    setJsonAIForTests((p) => { asked = p; return { raw, providerUsed: 'test' }; });
    check(await ask());
    assert.ok(asked?.schema && whole(asked.schema));
    const inPrompt = new Set([...asked.systemPrompt.matchAll(/"([a-zA-Z]+)"\s*:/g)].map((m) => m[1]));
    assert.deepEqual([...inPrompt].sort(), [...new Set(names(asked.schema))].sort());
    const filled = (r: unknown): string[] => (Array.isArray(r) ? r.flatMap(filled) : r && typeof r === 'object' ? Object.entries(r).flatMap(([k, v]) => [k, ...filled(v)]) : []);
    assert.ok(filled(raw).every((k) => inPrompt.has(k)));
  });
}
