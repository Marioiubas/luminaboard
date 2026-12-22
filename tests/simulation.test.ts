import test from 'node:test';
import assert from 'node:assert/strict';
import { readLabVoice } from '../shared/lab/voice';
import { findLab, labById, labsForChapter } from '../shared/lab/catalog';
import { SETUPS } from '../shared/lab/setups';
import { sanitizeSyncState } from '../shared/lab/widget';
import { ECONOMICS } from '../shared/sim/economics';
import { SIM_EXAMPLES } from '../shared/sim/examples';
import { say } from '../shared/sim/spec';
import { labRule } from '../server/ai/labRules';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { writeSimulation } from '../server/ai/simulationEngine';
import { matchVoiceRule } from '../server/ai/voiceCommandEngine';

/** The AI's answers, one after the other; what it was asked is kept. */
const answers = (...list: Array<Record<string, unknown>>) => {
  const asked: string[] = [];
  setJsonAIForTests(async (p) => {
    asked.push(p.userPrompt);
    return { raw: list[Math.min(asked.length, list.length) - 1], providerUsed: 'test' };
  });
  return asked;
};
test.afterEach(() => setJsonAIForTests(null));

const cooling = JSON.parse(JSON.stringify(SIM_EXAMPLES.cooling)) as Record<string, any>;

test('a simulation from words: the first good answer is used', async () => {
  const asked = answers({ simulation: cooling });
  const out = await writeSimulation({ request: 'πώς κρυώνει ένας καφές' });
  assert.ok(out.spec);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /Greek/);
});

test('a wrong one goes back once, with what is wrong; a second wrong one is never shown', async () => {
  // The rate of a temperature given in degrees, not in degrees per minute.
  const wrong = { ...cooling, state: [{ ...cooling.state[0], rate: '-(th - Ta)' }] };
  let asked = answers({ simulation: wrong }, { simulation: cooling });
  const mended = await writeSimulation({ request: 'ψύξη' });
  assert.ok(mended.spec);
  assert.equal(asked.length, 2);
  assert.match(asked[1], /rate of th/, 'told what to mend');
  asked = answers({ simulation: wrong });
  const refused = await writeSimulation({ request: 'ψύξη' });
  assert.equal(refused.spec, null);
  assert.equal(asked.length, 2, 'two tries, not more');
  assert.match(refused.reply!, /did not pass/);
});

test('a false law, code and nonsense are refused', async () => {
  const leak = { ...cooling, checks: [{ name: 'σταθερή θερμοκρασία', expr: 'th' }] };
  assert.equal((await (answers({ simulation: leak }), writeSimulation({ request: 'ψύξη' }))).spec, null);
  const code = { ...cooling, outputs: [{ id: 'z', name: 'z', expr: 'fetch("/x")' }] };
  assert.equal((await (answers({ simulation: code }), writeSimulation({ request: 'ψύξη' }))).spec, null);
  answers({ reply: 'Πείτε μου ένα φαινόμενο με μεγέθη.' });
  assert.deepEqual(await writeSimulation({ request: 'η Γαλλική Επανάσταση' }), { spec: null, reply: 'Πείτε μου ένα φαινόμενο με μεγέθη.', problems: [] });
});

test('a change is made to the simulation that is open', async () => {
  const asked = answers({ simulation: cooling });
  await writeSimulation({ request: 'βάλε και δεύτερη κούπα', previous: SIM_EXAMPLES.cooling });
  assert.match(asked[0], /The simulation now:[\s\S]*th - Ta/);
});

test('what a request opens: a ready experiment when it is one, else a new one', () => {
  assert.deepEqual(matchVoiceRule('φτιάξε μια προσομοίωση με κρούσεις'), { kind: 'open_lab', lab: 'collision' });
  assert.deepEqual(matchVoiceRule('φτιάξε μια προσομοίωση για μια μπάλα που πέφτει μέσα σε λάδι'), { kind: 'build_simulation', text: 'για μια μπάλα που πέφτει μέσα σε λάδι' });
  assert.equal(matchVoiceRule('build a simulation of a ball falling through thick oil')?.kind, 'build_simulation');
  assert.equal(matchVoiceRule('άνοιξε το πείραμα με την ισορροπία της αγοράς')?.lab, 'market');
});

test('economics: every experiment has its entry and its chapter', () => {
  for (const [id, spec] of Object.entries(ECONOMICS)) {
    const info = labById(id)!;
    assert.equal(info.area, 'economics', id);
    assert.equal(findLab(say(spec.title, 'el'))?.id, id, say(spec.title, 'el'));
  }
  const at = (chapter: string) => labsForChapter('C', 'economics', [chapter]).map((l) => l.id);
  assert.deepEqual(at('2: Η ΖΗΤΗΣΗ ΤΩΝ ΑΓΑΘΩΝ'), ['elasticity', 'demand']);
  assert.deepEqual(at('5: Ο ΠΡΟΣΔΙΟΡΙΣΜΟΣ TΩN ΤΙΜΩΝ'), ['market']);
  assert.deepEqual(at('6: ΜΟΡΦΕΣ ΑΓΟΡΑΣ'), []);
  // Words of other subjects keep their experiments.
  assert.equal(findLab('χημική ισορροπία')?.id, 'equilibrium');
  assert.equal(findLab('νόμος της ζήτησης')?.id, 'demand');
});

test('«αύξησε τη ζήτηση κατά 20%» finds the setting in per cent', () => {
  const spec = ECONOMICS.market;
  const lab = readLabVoice({
    title: 'Αγορά και ισορροπία', measures: true, hidden: false, playing: null, buttons: [], setups: [], results: [],
    settings: spec.params.map((p) => ({ name: say(p.name, 'el'), kind: 'number', value: p.value, min: p.min, max: p.max, step: p.step, unit: p.unit })),
  })!;
  const set = (value: number, param: string) => ({ kind: 'set_parameter', param, value });
  assert.deepEqual(labRule('αύξησε τη ζήτηση κατά 20%', lab), set(20, 'Μεταβολή ζήτησης'));
  assert.deepEqual(labRule('αύξησε τη ζήτηση κατά είκοσι τοις εκατό', lab), set(20, 'Μεταβολή ζήτησης'));
  assert.deepEqual(labRule('μείωσε την προσφορά κατά 10%', lab), set(-10, 'Μεταβολή προσφοράς'));
  assert.deepEqual(labRule('βάλε την τιμή στην αγορά στα 6', lab), set(6, 'Τιμή στην αγορά'));
});

test('ready set-ups fit what a lesson keeps, and name real settings', () => {
  for (const s of SETUPS.studio) assert.ok(sanitizeSyncState(s.v), s.en);
  for (const [id, spec] of Object.entries(ECONOMICS)) {
    for (const s of SETUPS[id] ?? []) for (const [k, v] of Object.entries(s.v)) {
      const p = spec.params.find((x) => `p_${x.id}` === k);
      assert.ok(p && (v as number) >= p.min && (v as number) <= p.max, `${id}: ${s.en}: ${k}`);
    }
  }
});
