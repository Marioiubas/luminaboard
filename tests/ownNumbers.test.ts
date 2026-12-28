import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { BANK, asPoly } from '../shared/lab/exerciseBank';
import { Dice, exercise, findTemplate, isGoal, limitsOf, markAnswer, markGoal, otherNumbers, templatesOf, withOwn } from '../shared/lab/exercises';
import { allOf, changeNumber, numberOf, numbersFrom, piecesOf } from '../shared/lab/ownNumbers';
import { isWhole, rangedLabs } from '../shared/lab/ranges';
import { readLabLink, writeLabLink } from '../shared/lab/widget';
import { SIM_EXAMPLES } from '../shared/sim/examples';

const bad = /NaN|undefined|Infinity|∞|null|\[object/;
const ok = (r: ReturnType<typeof changeNumber>) => { assert.ok('key' in r, JSON.stringify(r)); return r.key; };
const why = (r: ReturnType<typeof changeNumber>) => { assert.ok('say' in r, JSON.stringify(r)); return r.say; };

test('the table of ranges is what the sliders on the screen have', () => {
  const dir = 'client/src/components/lab/', index = fs.readFileSync(`${dir}index.tsx`, 'utf8');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => fs.readFileSync(dir + f, 'utf8'));
  const wrong: string[] = [];
  let seen = 0;
  for (const [lab, keys] of Object.entries(rangedLabs())) {
    const name = new RegExp(`(?:'${lab}'|\\b${lab}): one\\(\\w+, \\(m\\) => m\\.(\\w+)\\)`).exec(index)?.[1];
    const src = files.find((f) => f.includes(`export const ${name}`) || f.includes(`export function ${name}`));
    assert.ok(name && src, lab);
    const at = Math.max(src.indexOf(`export const ${name}`), src.indexOf(`export function ${name}`)), end = src.indexOf('\nexport ', at + 5);
    const body = src.slice(at, end < 0 ? undefined : end);
    for (const [k, range] of Object.entries(keys)) {
      const slider = [...body.matchAll(/<Slider[\s\S]*?\/>/g)].map((x) => x[0]).find((x) => new RegExp(`value=\\{[^}]*v\\.${k}\\b`).test(x));
      const n = (a: string) => Number(new RegExp(`\\b${a}=\\{([^}]+)\\}`).exec(slider ?? '')?.[1] ?? NaN);
      if (!slider || Number.isNaN(n('min')) || Number.isNaN(n('max'))) continue;
      seen++;
      if (String([n('min'), n('max'), n('step') || 1]) !== String(range)) wrong.push(`${lab}.${k}: ${range} is ${n('min')},${n('max')},${n('step') || 1}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(seen > 100, String(seen));
});

test('almost every exercise has numbers that can be written anew, and its text stays whole', () => {
  let none = 0;
  for (const t of BANK) for (const lang of ['el', 'en'] as const) {
    const key = `${t.id}:3`, pieces = piecesOf(key, t.lab, lang);
    assert.equal(pieces.map((p) => p.text).join(''), exercise(key, t.lab, lang)!.text, key);
    if (!pieces.some((p) => p.k)) none++;
  }
  assert.ok(none <= 18, String(none));
});

test('any number typed gives a whole exercise that says it, or a sentence about why not', () => {
  const wrong: string[] = [];
  let made = 0, refused = 0;
  const r = new Dice(77);
  for (const t of BANK) for (const seed of [3, 1640]) {
    let key = `${t.id}:${seed}`;
    for (let i = 0; i < 5; i++) {
      const open = piecesOf(key, t.lab, 'el').filter((p) => p.k && !p.words);
      if (!open.length) break;
      const p = r.pick(open), was = numberOf(p.text), lim = limitsOf(t, p.k!)!;
      const typed = isWhole(t.lab, p.k!) ? String(r.int(lim[0], lim[1])) : String(Number((was * r.pick([0.5, 0.8, 1.2, 1.5, 2, 3])).toPrecision(2))).replace('.', ',');
      const c = changeNumber(key, t.lab, 'el', p.k!, typed);
      if ('say' in c) {
        refused++;
        if (bad.test(c.say) || !/[α-ω]/.test(c.say)) wrong.push(`${key} ${p.k}=${typed}: ${c.say}`);
        continue;
      }
      made++;
      key = c.key;
      const e = exercise(key, t.lab, 'el')!, x = Number(typed.replace(',', '.'));
      const now = piecesOf(key, t.lab, 'el'), i2 = now.findIndex((q) => q.k === p.k), shown = now[i2];
      // «2x − 2y» with -6 in the place of the second 2 is «2x + 6y»: there the sign stands apart from the number.
      const apart = /[+−] $/.test(now[i2 - 1]?.text ?? '');
      if (shown && Math.abs(numberOf(shown.text) - (apart ? Math.abs(x) : x)) > Math.abs(x) * 3e-4 + 1e-9) wrong.push(`${key}: ${typed} is shown as ${shown.text}`);
      if (bad.test([e.text, e.answer, ...e.how].join('\n')) || ((e.how.join('').match(/\$/g) ?? []).length % 2) || /\d\.\d/.test(e.text)) wrong.push(`${key}: ${[e.text, e.answer, ...e.how].join('\n')}`);
      if (isGoal(t) ? markGoal(key, t.lab, 'el', e.solved).is !== 'right' || markGoal(key, t.lab, 'el', e.v).is === 'right' : markAnswer(key, t.lab, 'el', e.answer).is !== 'right') wrong.push(`${key}: marked wrongly`);
      if (exercise(key, t.lab, 'en') === null) wrong.push(`${key}: not in English`);
    }
  }
  assert.deepEqual(wrong.slice(0, 20), []);
  assert.ok(made > 400 && made > refused, `${made} made, ${refused} refused`);
});

test('the teacher’s numbers reach the text, the experiment, the answer and the solution', () => {
  let key = ok(changeNumber('motion-stop:7', 'motion', 'el', 'v0', '17'));
  key = ok(changeNumber(key, 'motion', 'el', 'a', '2,5'));
  const e = exercise(key, 'motion', 'el')!;
  assert.match(e.text, /με 17 m\/s .* επιβράδυνση 2,5 m\/s²/);
  assert.equal(e.v.v0, 17);
  assert.equal(e.v.a, -2.5);
  assert.equal(e.answer, '57,8 m');
  assert.equal(e.v.T, 7);
  assert.deepEqual(markAnswer(key, 'motion', 'el', '57,8'), { is: 'right' });
  assert.match(otherNumbers(key, 3), /^motion-stop:\d+$/);
  // The same in an address.
  assert.equal(readLabLink(writeLabLink({ ...e.v, _ex: key } as never))?._ex, key);
});

test('a number shown another way is written the way it is shown', () => {
  const gas = ok(changeNumber('gas-pressure:3', 'gas', 'el', 'T', '27'));
  assert.match(gas, /T=300$/);
  assert.match(exercise(gas, 'gas', 'el')!.text, /27 °C/);
  const stop = ok(changeNumber('motion-brake:3', 'motion', 'el', 'a', '24'));
  assert.match(exercise(stop, 'motion', 'el')!.text, /ακριβώς στα 24 m/);
  assert.equal(exercise(stop, 'motion', 'el')!.solved.a, -3);
});

test('a function, a list of marks and a gene of the teacher’s own', () => {
  const f = ok(changeNumber('slope-at:3', 'derivative', 'el', 'f', 'f(x) = 0,5x^3 − 2χ² + 7'));
  assert.match(exercise(f, 'derivative', 'el')!.text, /f\(x\) = 0,5x³ − 2x² \+ 7\./);
  assert.equal(exercise(f, 'derivative', 'el')!.answer, '5,5');
  assert.match(why(changeNumber('slope-at:3', 'derivative', 'el', 'f', 'ημx')), /πολυώνυμο.*Μελέτη συνάρτησης/);
  assert.match(why(changeNumber('slope-flat:3', 'derivative', 'el', 'f', 'x^3')), /τριώνυμο/);
  const m = ok(changeNumber('stats-mean:3', 'statistics', 'el', 'data', '12, 15, 9, 18'));
  assert.equal(exercise(m, 'statistics', 'el')!.answer, '13,5');
  const g = ok(changeNumber('gene-length:3', 'dna', 'el', 'gene', 'cc atg gct ttc taa cc'));
  assert.equal(exercise(g, 'dna', 'el')!.answer, '3');
  assert.equal(asPoly('x²+x²'), '2x^2');
  for (const x of ['', '5', 'x^5', 'x^', 'e^x', '1/x', '2x²−', 'sin(x)', 'x^2x', '1000x']) assert.equal(asPoly(x), null, x);
});

test('what makes no sense is refused with the reason', () => {
  assert.match(why(changeNumber('motion-stop:7', 'motion', 'el', 'v0', '200')), /από 0,5 ως 20/);
  assert.match(why(changeNumber('motion-stop:7', 'motion', 'el', 'v0', 'πολύ')), /αριθμό/);
  assert.match(why(changeNumber('slope-slides:3', 'incline', 'el', 'muk', '1,1')), /δεν γλιστρά/);
  assert.match(why(changeNumber('sort-count:3', 'sorting', 'el', 'n', '7,5')), /ακέραιος/);
  assert.match(why(changeNumber('system-none:3', 'linear-system', 'el', 'c2', '3')), /άπειρες/);
  // Keys somebody wrote by hand.
  for (const k of ['motion-stop:7~v0=999', 'motion-stop:7~v0=', 'motion-stop:7~x', 'motion-stop:7~zz=1', 'motion-stop:7~v0=%E0%A4%A', 'motion-stop:7~__proto__=1', 'slope-at:3~f=alert(1)', `motion-stop:7~v0=${'1'.repeat(900)}`]) assert.equal(exercise(k, 'motion', 'el'), null, k);
});

test('every goal can be reached with the experiment’s own sliders', () => {
  const wrong: string[] = [];
  for (const t of BANK.filter(isGoal)) for (let seed = 1; seed < 60000; seed += 997) {
    const e = exercise(`${t.id}:${seed}`, t.lab, 'el')!;
    const kept = Object.fromEntries(t.keep.filter((k) => typeof e.solved[k] === 'number').slice(0, 1).map((k) => [k, String(e.solved[k])]));
    const v = withOwn(t, seed, kept, 'el');
    if (typeof v === 'string') wrong.push(`${t.id}:${seed} ${v}`);
  }
  assert.deepEqual([...new Set(wrong)].slice(0, 10), []);
});

test('the numbers the experiment has now become the exercise', () => {
  const live = { ...exercise('motion-stop:7', 'motion', 'el')!.v, v0: 18, a: -3, t: 2.4, playing: true };
  const key = ok(numbersFrom(live, 'motion-stop:7', 'motion', 'el'));
  assert.equal(key, 'motion-stop:7~v0=18,a=-3');
  // Words and switches come along: glass into water, two resistors side by side.
  assert.match(exercise(ok(numbersFrom({ from: 'glass', to: 'water', angle: 20 }, 'light-bends:3', 'refraction', 'el')), 'refraction', 'el')!.text, /γυαλί .* νερό .* 20°/);
  const c = exercise('circuit-current:3', 'circuit', 'el')!;
  assert.match(exercise(ok(numbersFrom({ ...c.v, parallel: true }, 'circuit-current:3', 'circuit', 'el')), 'circuit', 'el')!.text, /παράλληλα/);
  // A goal: where the slider stands is what is asked.
  const wave = exercise('wave-set:3', 'waves', 'el')!;
  assert.match(exercise(ok(numbersFrom({ ...wave.v, L: 3, f: 0.5 }, 'wave-set:3', 'waves', 'el')), 'waves', 'el')!.text, /3 m.*1,5 m\/s/);
  const two = ok(numbersFrom({ set: '22,20,2;42,20,-4', px: 32, py: 20 }, 'charges-field:3', 'charges', 'el'));
  assert.match(exercise(two, 'charges', 'el')!.text, /2 μC και −4 μC/);
  // Speeding up it never stops: another exercise takes the numbers. At rest there is none.
  assert.match(ok(numbersFrom({ ...live, a: 3 }, 'motion-stop:7', 'motion', 'el')), /^motion-move:/);
  assert.match(why(numbersFrom({ ...live, v0: 0, a: 0 }, 'motion-stop:7', 'motion', 'el')), /δεν βγαίνει άσκηση/);
});

test('described simulations take the teacher’s numbers too', () => {
  let some = 0;
  for (const spec of Object.values(SIM_EXAMPLES)) {
    const state = { spec: JSON.stringify(spec) };
    for (const t of templatesOf('studio', state)) {
      const key = `${t.id}:5`, p = piecesOf(key, 'studio', 'el', state).find((x) => x.k);
      if (!p) continue;
      const [min, max] = limitsOf(t, p.k!)!, c = changeNumber(key, 'studio', 'el', p.k!, String((min + max) / 2), state);
      if ('say' in c) continue;
      some++;
      assert.equal(findTemplate(c.key, 'studio', state)?.own[p.k!], String((min + max) / 2));
      assert.deepEqual(markAnswer(c.key, 'studio', 'el', exercise(c.key, 'studio', 'el', state)!.answer, state), { is: 'right' });
    }
  }
  assert.ok(some > 3, String(some));
});

test('all the exercises of an experiment, to choose from', () => {
  const all = allOf('motion', 'el', 12);
  assert.equal(all.length, templatesOf('motion').length);
  assert.ok(all.every((e) => e.text && e.key.endsWith(':13')));
  assert.deepEqual(allOf('cell', 'el', 1), []);
});
