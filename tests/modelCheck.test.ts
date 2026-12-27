/** The AI's second look at what no program could prove: what may be shown of it, and when it stays «unsure». */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { DEFEND_PROMPT, FIT_PROMPT, fitsWords } from '../server/ai/modelCheck';
import { GarbledReplyError } from '../server/ai/jsonHelper';
import { setJsonAIForTests } from '../server/ai/providerRunner';

const TANK = ['Σε δεξαμενή με 100 L νερό η βρύση ρίχνει 12 L/min και από διαρροή χάνονται 3 L/min. Σε πόσα λεπτά θα έχει 280 L;', '', 'V(t) = 100 + 15t', '100 + 15t = 280', 't = 12'];
const doubt = { answer: '', fits: 'no', line: 3, words: 'από διαρροή χάνονται 3 L/min', ask: 'Η βρύση και η διαρροή αλλάζουν τον όγκο προς την ίδια κατεύθυνση;' };
let asked: Array<{ systemPrompt: string; userPrompt: string }> = [];
const ai = (first: unknown, second: unknown = { holds: 'no' }) => {
  asked = [];
  setJsonAIForTests((p) => {
    asked.push(p);
    const raw = p.systemPrompt === FIT_PROMPT ? first : second;
    if (raw instanceof Error) throw raw;
    return raw === null ? null : { raw: raw as Record<string, unknown>, providerUsed: 'test' };
  });
};
afterEach(() => setJsonAIForTests(null));

test('a doubt that two readers share is shown with the line and the words of the exercise', async () => {
  ai(doubt);
  assert.deepEqual(await fitsWords(TANK), { fits: 'no', line: 3, words: doubt.words, ask: doubt.ask });
  assert.deepEqual(asked.map((a) => a.systemPrompt), [FIT_PROMPT, DEFEND_PROMPT]);
  assert.match(asked[0].userPrompt, /^3: V\(t\)/m, 'the numbers are those on the screen, empty lines counted');
  assert.doesNotMatch(asked[0].userPrompt, /^2:/m);
  assert.match(asked[1].userPrompt, /line 3 is wrong/);
});

test('one reader is enough to find nothing, and then no second one is asked', async () => {
  for (const fits of ['yes', 'unsure'] as const) {
    ai({ ...doubt, fits });
    assert.deepEqual(await fitsWords(TANK), { fits });
    assert.equal(asked.length, 1);
  }
});

test('a doubt the second reader does not share, or cannot be asked about, stays open', async () => {
  for (const second of [{ holds: 'yes' }, { holds: 'unsure' }, {}, null, new Error('Δεν απάντησε.')]) {
    ai(doubt, second);
    assert.deepEqual(await fitsWords(TANK), { fits: 'unsure' }, JSON.stringify(second));
  }
});

test('a doubt that points at nothing is not shown', async () => {
  for (const x of [{ line: 0 }, { line: 2 }, { line: 9 }, { line: 5.5 }, { words: '' }, { words: 'η δεξαμενή είναι κυλινδρική' }]) {
    ai({ ...doubt, ...x });
    assert.deepEqual(await fitsWords(TANK), { fits: 'unsure' }, JSON.stringify(x));
    assert.equal(asked.length, 1);
  }
});

test('a sentence can be doubted too, and then the words are the student’s own', async () => {
  const redox = ['Στην αντίδραση Zn + CuSO4 → ZnSO4 + Cu ποιο στοιχείο οξειδώνεται;', 'Zn: από 0 σε +2', 'Ο Zn αυξάνει τον αριθμό οξείδωσης, επομένως ανάγεται'];
  ai({ ...doubt, line: 3, words: 'επομένως ανάγεται', ask: 'Πώς λέγεται η αύξηση του αριθμού οξείδωσης;' });
  assert.deepEqual(await fitsWords(redox), { fits: 'no', line: 3, words: 'επομένως ανάγεται', own: true, ask: 'Πώς λέγεται η αύξηση του αριθμού οξείδωσης;' });
  assert.match(asked[1].userPrompt, /line 3 is wrong: look at «επομένως ανάγεται»/);
  // The exercise itself is never doubted, nor a line with nothing in it.
  for (const line of [1, 2]) { ai({ ...doubt, line, words: 'ποιο στοιχείο οξειδώνεται' }); assert.equal((await fitsWords(line === 1 ? redox : [redox[0], 'Zn'])) ?.fits, 'unsure'); }
});

test('words are found whatever their accents and signs, and lose the marks around them', async () => {
  ai({ ...doubt, words: '«Απο διαρροή χάνονται 3 L / min»' });
  assert.equal(((await fitsWords(TANK)) as { words: string }).words, 'Απο διαρροή χάνονται 3 L / min');
});

test('a question that gives the formula away, or calls it wrong, is left out', async () => {
  for (const ask of ['Μήπως είναι $V = 100 + 9t$;', 'Γιατί δεν γράψατε 12 - 3;', 'Ο ρυθμός είναι a·t;', 'Γιατί είναι λάθος;']) {
    ai({ ...doubt, ask });
    assert.deepEqual(await fitsWords(TANK), { fits: 'no', line: 3, words: doubt.words }, ask);
  }
});

test('no AI, an answer without an opinion, and a student who has left', async () => {
  ai(null);
  assert.equal(await fitsWords(TANK), null);
  ai({});
  await assert.rejects(fitsWords(TANK), GarbledReplyError);
  const gone = new AbortController();
  setJsonAIForTests((p) => { if (p.systemPrompt === FIT_PROMPT) return { raw: doubt, providerUsed: 'test' }; gone.abort(); throw new DOMException('gone', 'AbortError'); });
  await assert.rejects(fitsWords(TANK, gone.signal));
});

test('no field asks the AI to write out its working: such requests are declined now and then', async () => {
  const forms: string[] = [];
  setJsonAIForTests((p) => {
    forms.push(Object.keys((p.schema as { properties: object }).properties).join());
    return { raw: p.systemPrompt === FIT_PROMPT ? doubt : { decides: '', holds: 'no' }, providerUsed: 'test' };
  });
  await fitsWords(TANK);
  assert.deepEqual(forms, ['answer,fits,line,words,ask', 'decides,holds']);
});
