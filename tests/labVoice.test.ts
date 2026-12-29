import test from 'node:test';
import assert from 'node:assert/strict';
import { changedNumber, describeLab, fitNumber, pickName, readLabVoice, sameWord, unitFits, type LabVoice } from '../shared/lab/voice';
import type { RoomState } from '../shared/types';
import { sanitizeVoiceStep } from '../shared/voiceTools';
import { labSpot } from '../shared/lab/widget';
import { choiceNotSetup, labRule, openingSteps } from '../server/ai/labRules';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { buildVoiceContext, resolveVoiceStep } from '../server/ai/voiceContext';

const n = (name: string, value: number, min: number, max: number, unit?: string, step = 1) => ({ name, kind: 'number' as const, value, min, max, unit, step });
const base = { buttons: [], setups: [], results: [], measures: true, hidden: false, playing: false };
const shot: LabVoice = {
  ...base,
  title: 'Βολή',
  settings: [
    n('Αρχική ταχύτητα', 20, 1, 50, 'm/s'),
    n('Γωνία', 45, 0, 85, '°'),
    n('Ύψος', 0, 0, 80, 'm'),
    { name: '', kind: 'choice', value: 'Γη · g=9,8', options: ['Γη · g=9,8', 'Σελήνη · g=1,6', 'Άρης · g=3,7', 'Δίας · g=24,8'] },
    { name: 'Δείξε τις ταχύτητες', kind: 'switch', value: false },
  ],
  setups: ['Από τον γκρεμό'],
  results: [['Βεληνεκές', '40,8 m']],
};
const crash: LabVoice = {
  ...base,
  title: 'Κρούσεις',
  settings: [
    { name: 'Είδος κρούσης', kind: 'choice', value: 'Ελαστική', options: ['Ελαστική', 'Ανελαστική', 'Πλαστική'] },
    n('Μάζα 1', 2, 0.5, 10, 'kg', 0.5), n('Ταχύτητα 1', 4, -10, 10, 'm/s'), n('Μάζα 2', 3, 0.5, 10, 'kg', 0.5), n('Ταχύτητα 2', -2, -10, 10, 'm/s'),
  ],
};
const set = (param: string | undefined, more: object) => ({ kind: 'set_parameter', param, ...more });
const run = (act: string) => ({ kind: 'run_experiment', act });

test('a setting is changed by its name, in Greek and in English', () => {
  const cases: Array<[string, LabVoice, object]> = [
    ['βάλε τη γωνία στις 30 μοίρες', shot, set('Γωνία', { value: 30 })],
    ['Βάλε γωνία τριάντα μοίρες.', shot, set('Γωνία', { value: 30 })],
    ['γωνία 60 μοίρες', shot, set('Γωνία', { value: 60 })],
    ['κάνε την αρχική ταχύτητα 12,5 μέτρα το δευτερόλεπτο', shot, set('Αρχική ταχύτητα', { value: 12.5 })],
    ['βάλε την ταχύτητα στο 25', shot, set('Αρχική ταχύτητα', { value: 25 })],
    ['άλλαξε το ύψος σε 40 μέτρα', shot, set('Ύψος', { value: 40 })],
    ['αύξησε τη γωνία κατά 10', shot, set('Γωνία', { value: 55 })],
    ['μείωσε την ταχύτητα κατά 5', shot, set('Αρχική ταχύτητα', { value: 15 })],
    ['μεγάλωσε τη γωνία', shot, set('Γωνία', { change: 'more', value: 62 })],
    ['διπλασίασε την ταχύτητα', shot, set('Αρχική ταχύτητα', { change: 'double', value: 40 })],
    ['βάλε το ύψος στο μέγιστο', shot, set('Ύψος', { change: 'max', value: 80 })],
    ['πάμε στη Σελήνη', shot, set(undefined, { option: 'Σελήνη · g=1,6' })],
    ['βάλε Άρη', shot, set(undefined, { option: 'Άρης · g=3,7' })],
    ['δείξε τις ταχύτητες', shot, set('Δείξε τις ταχύτητες', { enabled: true })],
    ['κρύψε τις ταχύτητες', shot, set('Δείξε τις ταχύτητες', { enabled: false })],
    ['βάλε τη μάζα 1 στα 5 κιλά', crash, set('Μάζα 1', { value: 5 })],
    ['βάλε τη δεύτερη μάζα 6 κιλά', crash, set('Μάζα 2', { value: 6 })],
    ['βάλε την ταχύτητα 2 στο μείον 5', crash, set('Ταχύτητα 2', { value: -5 })],
    ['κάνε την πλαστική', crash, set('Είδος κρούσης', { option: 'Πλαστική' })],
  ];
  for (const [said, lab, want] of cases) assert.deepEqual(labRule(said, lab), want, said);
  const english: LabVoice = { ...shot, settings: [n('Initial speed', 20, 1, 50, 'm/s'), n('Angle', 45, 0, 85, '°'), { name: '', kind: 'choice', value: 'Earth', options: ['Earth', 'Moon'] }] };
  for (const [said, want] of [
    ['set the angle to 30 degrees', set('Angle', { value: 30 })],
    ['make the speed 12 metres per second', set('Initial speed', { value: 12 })],
    ['increase the angle by 5', set('Angle', { value: 50 })],
    ['go to the Moon', set(undefined, { option: 'Moon' })],
  ] as const) assert.deepEqual(labRule(said, english), want, said);
});

test('the experiment is run by voice', () => {
  for (const [said, act] of [
    ['ξεκίνα το πείραμα', 'start'], ['ξεκίνα', 'start'], ['σταμάτα το πείραμα', 'pause'], ['από την αρχή', 'restart'], ['ξεκίνα από την αρχή', 'restart'],
    ['κατάγραψε τη μέτρηση', 'record'], ['κράτα αυτή τη μέτρηση', 'record'], ['πάρε μια μέτρηση', 'record'],
    ['κρύψε τα αποτελέσματα', 'hide_results'], ['δείξε τα αποτελέσματα', 'show_results'],
    ['αρχικές ρυθμίσεις', 'starting_settings'], ['κλείσε το πείραμα', 'close'], ['βάλε το πείραμα σε πλήρη οθόνη', 'full_screen'],
    ['start the experiment', 'start'], ['record the measurement', 'record'], ['hide the results', 'hide_results'], ['close the experiment', 'close'],
    ['βάλε ένα ακόμη δίπλα', 'copy_beside'], ['άνοιξε ένα δεύτερο πείραμα δίπλα', 'copy_beside'], ['αντέγραψε το πείραμα', 'copy_beside'], ['duplicate the experiment', 'copy_beside'], ['put another one next to it', 'copy_beside'],
    ['ξεκίνα τα μαζί', 'start_together'], ['ξεκίνα και τα δύο μαζί', 'start_together'], ['start both together', 'start_together'],
    ['δείξε μόνο την εικόνα', 'only_picture'], ['κρύψε τις ρυθμίσεις', 'only_picture'], ['δείξε ξανά τις ρυθμίσεις', 'show_controls'], ['hide the controls', 'only_picture'], ['show the controls', 'show_controls'],
    ['άσε τους μαθητές να το δοκιμάσουν μόνοι τους', 'students_own_copy'], ['κάθε μαθητής στο δικό του', 'students_own_copy'], ['let the students try it', 'students_own_copy'], ['οι μαθητές να ακολουθούν εμένα', 'students_follow'],
    ['γράψε τα αποτελέσματα στον πίνακα', 'write_results'], ['write the results on the board', 'write_results'],
  ]) assert.deepEqual(labRule(said, shot), run(act), said);
  // «σταμάτα» alone stops Lumina, unless the experiment is what is running.
  assert.equal(labRule('σταμάτα', shot), null);
  assert.deepEqual(labRule('σταμάτα', { ...shot, playing: true }), run('pause'));
  assert.equal(labRule('σταμάτα', { ...shot, playing: true }, { waiting: true }), null);
  // With a quiz up, "the results" may be the quiz's; hidden results are certainly the experiment's.
  assert.equal(labRule('δείξε τα αποτελέσματα', shot, { busy: true }), null);
  assert.deepEqual(labRule('δείξε τα αποτελέσματα', { ...shot, hidden: true }, { busy: true }), run('show_results'));
  assert.equal(labRule('ξεκίνα', { ...shot, playing: null }), null, 'nothing to start');
});

test('what is not certain is left for the AI, and other commands stay as they were', () => {
  for (const said of [
    'βάλε τη μάζα στα 5 κιλά', // which of the two?
    'βάλε τη γωνία στα 30 κιλά',
    'μάζα 2',
    'βάλε 5 λεπτά χρονόμετρο',
    'γράψε στον πίνακα η γωνία είναι 30 μοίρες',
    'δείξε τις απαντήσεις',
    'επόμενη διαφάνεια',
    'βάλε τίτλο',
    'πήγαινε στη διαφάνεια 3',
    'κάνε ένα τεστ με 3 ερωτήσεις για τη γωνία',
    'πόσο είναι το βεληνεκές',
  ]) assert.equal(labRule(said, said.includes('μάζα') ? crash : shot), null, said);
  const room = { pages: [{ id: 'p', elements: [] }], currentPageId: 'p', artifacts: [], students: [] } as unknown as RoomState;
  assert.equal(instantAction('επόμενη διαφάνεια', room, { lab: shot }).action?.kind, 'next_slide');
  assert.equal(instantAction('χρονόμετρο 5 λεπτά', room, { lab: shot }).action?.kind, 'start_timer');
  assert.equal(instantAction('σταμάτα', room, { lab: shot }).action?.kind, 'cancel');
  assert.equal(instantAction('βάλε τη γωνία στις 30 μοίρες', room, { lab: shot }).action?.kind, 'set_parameter');
  assert.notEqual(instantAction('βάλε τη γωνία στις 30 μοίρες', room, {}).action?.kind, 'set_parameter', 'only with an experiment open');
  assert.equal(instantAction('βάλε τη γωνία στις 30 μοίρες και ξεκίνα το πείραμα', room, { lab: shot }).action, null, 'two things: the AI plans both');
});

test('a button of the experiment is pressed by its own words, said in the singular too', () => {
  const lab = { ...shot, buttons: ['Κόψτε το νήμα', 'Προσθέστε φορτίο'] };
  assert.deepEqual(labRule('κόψε το νήμα', lab), { kind: 'run_experiment', act: 'press', option: 'Κόψτε το νήμα' });
  assert.equal(labRule('πρόσθεσε φορτίο', lab)?.option, 'Προσθέστε φορτίο');
  assert.equal(labRule('cut the string', { ...shot, buttons: ['Cut the string'] })?.option, 'Cut the string');
  for (const t of ['το νήμα', 'κόψε το σχοινί', 'κόψε το νήμα στη μέση']) assert.equal(labRule(t, lab), null, t);
});

test('names, numbers and units', () => {
  assert.ok(sameWord('γωνια', 'γωνιασ') && sameWord('ταχυτητα', 'ταχυτητεσ') && !sameWord('μαζα', 'μαθημα') && !sameWord('m1', 'm2'));
  assert.deepEqual(pickName('μάζα', ['Μάζα 1', 'Μάζα 2']), { many: [0, 1] });
  assert.deepEqual(pickName('ρ₁', ['R₁', 'ρ₁']), { at: 1 });
  assert.deepEqual(pickName('άλφα', ['α', 'β']), { at: 0 });
  assert.equal(pickName('', ['α']), null);
  assert.equal(fitNumber(99, { min: 0, max: 85, step: 1, unit: '°' }), 85);
  assert.equal(fitNumber(12.34, { min: 0, max: 50, step: 1, unit: 'm' }), 12.3);
  assert.equal(fitNumber(4.6, { min: 0, max: 10, step: 1 }), 5);
  assert.equal(changedNumber({ value: 80, min: 0, max: 85, step: 1, unit: '°' }, 'more'), 85);
  assert.ok(unitFits('μοίρες', '°') && unitFits('', 'kg') && unitFits('m/s', 'm/s') && !unitFits('κιλά', '°') && !unitFits('μοίρες', undefined));
});

test('the server takes only a short, well-formed description, and tells the AI about it', () => {
  for (const bad of [null, 5, {}, { title: '' }]) assert.equal(readLabVoice(bad), undefined);
  const odd = readLabVoice({ title: 'x'.repeat(500), settings: [{ kind: 'number', name: 'a', value: NaN, min: 0, max: 1 }, null, { kind: 'choice', name: 'b', value: 'p', options: ['p', 7, 'q'] }], buttons: Array(99).fill('ok'), results: [['r', 1], 'no'], playing: 'yes' })!;
  assert.equal(odd.title.length, 80);
  assert.deepEqual(odd.settings, [{ name: 'b', kind: 'choice', value: 'p', options: ['p', 'q'] }]);
  assert.equal(odd.buttons.length, 16);
  assert.deepEqual([odd.results, odd.playing, odd.hidden], [[['r', '']], null, false]);
  assert.deepEqual(readLabVoice(JSON.parse(JSON.stringify(shot))), JSON.parse(JSON.stringify(shot)));
  const told = describeLab(shot);
  assert.match(told, /"Γωνία" = 45 ° \(0 to 85\)/);
  assert.match(told, /Βεληνεκές = 40,8 m/);
  assert.match(describeLab({ ...shot, hidden: true, results: [] }), /results are hidden/);
  const room = { pages: [{ id: 'p', title: 't', elements: [], background: 'plain' }], currentPageId: 'p', students: [], artifacts: [], questions: [], confusionPins: [], waitingStudents: [], miniBoards: {} } as unknown as RoomState;
  const ctx = buildVoiceContext(room, { lab: shot });
  assert.match(ctx.text, /Open experiment: "Βολή"/);
  // "the experiment" as a target is not an item on the board.
  assert.equal(resolveVoiceStep({ kind: 'set_parameter', target: 'lab', param: 'Γωνία', value: 3 }, room, ctx).kind, 'set_parameter');
  assert.deepEqual(sanitizeVoiceStep({ kind: 'run_experiment', act: 'Record' }), { kind: 'run_experiment', act: 'record' });
  assert.equal(sanitizeVoiceStep({ kind: 'run_experiment', act: 'explode' }).kind, 'none');
  assert.deepEqual(sanitizeVoiceStep({ kind: 'set_parameter', option: 'Σελήνη' }), { kind: 'set_parameter', option: 'Σελήνη' });
});

test('an open experiment never takes over an everyday command', async () => {
  const { STRESS, stressRoom } = await import('./benchmarks/stressIntents');
  const { OVERHEARD_SET } = await import('./fixtures/overheardSet');
  const room = stressRoom();
  for (const said of [...STRESS.map((c) => c.say), ...OVERHEARD_SET.map((c) => c.text)])
    for (const lab of [shot, crash]) {
      // Who is picked, and who sits with whom, is left to chance: how many is compared.
      const plain = (a: ReturnType<typeof instantAction>['action']) => a && { ...a, names: a.names?.length, groups: a.groups?.map((g) => g.length) };
      assert.deepEqual(plain(instantAction(said, room, { lab }).action), plain(instantAction(said, room, {}).action), `${lab.title}: ${said}`);
    }
});

test('the board picks the right kind of setting, and says what it did', async () => {
  (globalThis as { window?: unknown }).window ??= globalThis;
  const { setOnLab } = await import('../client/src/components/lab/remote');
  type Control = Parameters<typeof setOnLab>[0]['desk']['controls'] extends Map<string, infer C> ? C : never;
  const lab = (...list: Array<Record<string, unknown>>) => {
    const controls = new Map<string, Control>();
    list.forEach((c, i) => {
      const ref = { current: { ...c } } as unknown as Control;
      ref.current.set = ((v: never) => void (ref.current = { ...ref.current, value: v })) as never;
      controls.set(String(i), ref);
    });
    const handle = { title: 'x', root: () => null, desk: { controls, play: { current: null } }, snapshot: () => ({}), restore: () => {} } as unknown as Parameters<typeof setOnLab>[0];
    return { handle, value: (i: number) => controls.get(String(i))!.current.value };
  };
  const holds = { name: 'Τι μένει σταθερό', kind: 'choice', value: 'Πίεση', options: ['Πίεση', 'Όγκος'] };
  const gas = lab(holds, { name: 'Θερμοκρασία', kind: 'number', value: 300, min: 100, max: 600, step: 10, unit: 'K' });
  // «τον όγκο στο μέγιστο» is not "keep the volume constant".
  assert.ok('info' in (await setOnLab(gas.handle, { kind: 'set_parameter', param: 'Όγκος', change: 'max' })));
  assert.equal(gas.value(0), 'Πίεση');
  assert.ok('done' in (await setOnLab(gas.handle, { kind: 'set_parameter', option: 'όγκος' })));
  assert.equal(gas.value(0), 'Όγκος');
  const far = await setOnLab(gas.handle, { kind: 'set_parameter', param: 'θερμοκρασία', value: 9000 });
  assert.equal(gas.value(1), 600);
  assert.ok('done' in far && /600/.test(far.done) && /100/.test(far.done), JSON.stringify(far));
  assert.ok('info' in (await setOnLab(gas.handle, { kind: 'set_parameter', param: 'θερμοκρασία', value: 9000 })), 'nothing changed, so nothing is claimed');
});

test('what is said while an experiment opens sets it, and only what is left goes to the AI', () => {
  const set = (said: string, lab: LabVoice) => { const r = openingSteps(said, lab); return [r.steps.map((s) => [s.param, s.value ?? s.option]), r.left]; };
  const slope: LabVoice = { ...base, title: 'Κεκλιμένο επίπεδο', settings: [n('Μάζα', 2, 0.5, 10, 'kg', 0.5), n('Γωνία', 20, 5, 60, '°'), n('Οριακή στατική τριβή μₛ', 0.5, 0, 1.2, '', 0.05), n('Τριβή ολίσθησης μ', 0.3, 0, 1.2, '', 0.05)] };
  assert.deepEqual(set('ένα σώμα που γλιστράει, 35 μοίρες, 4 κιλά και χωρίς τριβή', slope)[0], [['Γωνία', 35], ['Μάζα', 4], ['Οριακή στατική τριβή μₛ', 0], ['Τριβή ολίσθησης μ', 0]]);
  assert.deepEqual(set('από ύψος 60 μέτρα στη Σελήνη', shot), [[['Ύψος', 60], [undefined, 'Σελήνη · g=1,6']], []]);
  assert.deepEqual(set('γωνία 30 μοίρες και κάτι όμορφο', shot), [[['Γωνία', 30]], ['κάτι όμορφο']]);
  // The name of the experiment, with one of its choices inside it.
  const acid: LabVoice = { ...base, title: 'Titration', settings: [{ name: 'Acid', kind: 'choice', value: 'Weak (HA)', options: ['Strong (HCl)', 'Weak (HA)'] }] };
  assert.deepEqual(set('strong acid titration', acid), [[['Acid', 'Strong (HCl)']], []]);
  assert.deepEqual(set('titration', acid), [[], []]);
  const oxy: LabVoice = { ...base, title: 'Ογκομέτρηση', settings: [{ name: 'Οξύ', kind: 'choice', value: 'Ασθενές (ΗΑ)', options: ['Ισχυρό (HCl)', 'Ασθενές (ΗΑ)'] }] };
  assert.deepEqual(set('ογκομέτρηση ισχυρού οξέος', oxy), [[['Οξύ', 'Ισχυρό (HCl)']], []]);
  assert.equal(readLabVoice({ ...shot, opening: true })?.opening, true);
  assert.equal(readLabVoice({ ...shot, opening: 'yes' })?.opening, undefined);
});

test('a choice with the name of a ready set-up changes only the choice: the numbers stay', () => {
  const lab = { ...crash, setups: ['Πλαστική κρούση'] };
  const setup = [{ kind: 'run_experiment' as const, act: 'setup', option: 'Πλαστική κρούση' }] as Parameters<typeof choiceNotSetup>[0];
  assert.deepEqual(choiceNotSetup(setup, 'τώρα κάν’ την πλαστική', lab), [set('Είδος κρούσης', { option: 'Πλαστική' })]);
  assert.deepEqual(choiceNotSetup(setup, 'βάλε τη διάταξη με την πλαστική', lab), setup, 'the set-up itself was asked for');
  assert.deepEqual(labRule('τώρα κάν’ την πλαστική', crash), set('Είδος κρούσης', { option: 'Πλαστική' }));
});

test('an experiment gets free room on the slide, or none', () => {
  const over = (p: { x: number; y: number }, o: { x: number; y: number; w: number; h: number }) => o.x < p.x + 1040 && p.x < o.x + o.w && o.y < p.y + 660 && p.y < o.y + o.h;
  assert.ok(labSpot([]));
  const left = { x: 60, y: 90, w: 420, h: 500 }, right = { x: 1150, y: 90, w: 400, h: 500 };
  assert.ok(!over(labSpot([left])!, left));
  assert.ok(!over(labSpot([right])!, right));
  assert.equal(labSpot([{ x: 60, y: 60, w: 1300, h: 700 }]), null);
});
