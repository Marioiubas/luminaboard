/**
 * Are the answers of the bank «Βιολογία Β΄» true? What can be read from a graph or a table is read here again, from the
 * drawing alone: which line starts high, where two lines meet, how many paths a food web has. Every option is tried.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExamChart } from '../shared/exam/types';
import { Rand } from '../server/exam/kit';
import { BIOLOGY_B, BIOLOGY_B_EXERCISES, BIOLOGY_B_REASONS, BIOLOGY_B_TF, FOURTH, THIRD } from '../server/exam/school/biologyB';
import { CHOICES, MATCHES } from '../server/exam/school/biologyBFacts';
import { Checker, nums } from './secondWay';

type Line = ExamChart['lines'][number];
const valueAt = (l: Line, x: number) => { const i = Math.max(1, l.points.findIndex((p) => p[0] >= x)), [a, b] = [l.points[i - 1], l.points[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); };
const top = (l: Line, from = -Infinity, to = Infinity) => Math.max(...l.points.filter(([x]) => x >= from && x <= to).map((p) => p[1]));
const last = (l: Line) => l.points[l.points.length - 1][1];
const spread = (l: Line) => top(l) - Math.min(...l.points.map((p) => p[1]));
const best = (ls: Line[], f: (l: Line) => number) => [...ls].sort((a, b) => f(b) - f(a))[0].name!;
const names = (line: string) => (o: string) => o.endsWith(` ${line}`);
const near = (c: Checker, i: number, want: number, share: number) => { const k = c.q.key[i] as { v: number; tol: number }; c.done.add(i); assert.ok(Math.abs(k.v - want) <= share * Math.abs(want), `${c.why(i)}: ours ${k.v}, read ${want}`); assert.ok(Math.abs(k.v - want) <= k.tol * Math.abs(k.v) + 1e-9, `${c.why(i)}: what a student reads is accepted`); };
const says = (c: Checker, i: number, re: RegExp) => c.choice(i, (o) => re.test(o));
const rows = (t: string[][]) => t.slice(1);

interface Seen { chart?: ExamChart; table?: string[][]; intro: string }
const CHECKS: Record<string, (c: Checker, s: Seen) => void> = {
  antibodies: (c, { chart }) => { const l = chart!.lines[0], day = chart!.marks![1].x; near(c, 0, top(l, day) / top(l, 0, day - 1), 0.02); says(c, 1, /μετά την πρώτη/); assert.equal(valueAt(l, 3), 0, 'nothing for the first days'); assert.ok(valueAt(l, day + 3) > valueAt(l, day)); },
  serum: (c, { chart }) => { c.choice(0, names(best(chart!.lines, (l) => l.points[0][1]))); says(c, 1, /^ενεργητική/); },
  hiv: (c, { chart }) => { c.choice(0, names(best(chart!.lines, (l) => valueAt(l, 0) - last(l)))); says(c, 1, /φορέας/); },
  colony: (c, { chart }) => {
    // One division at a time.
    let n = Number(/\$(\d+)\$ βακτήρια/.exec(c.q.ask[0])?.[1] ?? 1);
    const minutes = /μία ώρα/.test(c.q.ask[0]) ? 60 : /δύο ώρες/.test(c.q.ask[0]) ? 120 : 180;
    for (let t = 0; t < minutes; t += 20) n += n;
    c.num(0, n); says(c, 1, /ανθεκτικά βακτήρια/);
    const [a, b] = chart!.marks!.map((m) => m.x), l = chart!.lines[0];
    assert.ok(valueAt(l, a + 2) < valueAt(l, a) && valueAt(l, b + 2) > valueAt(l, b), 'works once, not twice');
  },
  heat: (c, { chart }) => { const flat = best(chart!.lines, (l) => -spread(l)); assert.ok(c.q.ask[1].includes(`καμπύλη ${flat} `)); assert.ok(!c.q.ask[0].includes(`καμπύλη ${flat};`)); says(c, 0, /ιδρώτα/); says(c, 1, /ομοιόσταση/); },
  shield: (c, { table }) => { const [a, b] = rows(table!).map((r) => nums(r[1])[0]); says(c, 0, /ιντερφερόνες/); c.num(1, (1000 * a) / 100 - (1000 * b) / 100); },
  slides: (c, { table }) => { const kind = Object.fromEntries(rows(table!).map(([x, cell, nucleus]) => [x, cell === 'όχι' ? 'ιός' : nucleus === 'ναι' ? 'μύκητας' : 'βακτήριο'])); matched(c, 0, (x) => kind[x]); c.choice(1, (o) => kind[o.slice(-1)] === 'βακτήριο'); assert.ok(kind[/μικροοργανισμός (.) /.exec(c.q.ask[2])![1]] === 'ιός'); },
  splinter: (c) => { matched(c, 0, (x) => ({ κοκκίνισμα: 'διαστολή των αιμοφόρων αγγείων', πρήξιμο: 'έξοδος πλάσματος από τα αγγεία', πύον: 'νεκρά φαγοκύτταρα και μικρόβια' })[x]!); says(c, 1, /φαγοκύτταρα/); },
  nuts: (c) => { says(c, 0, /ευαισθητοποίηση/); says(c, 1, /αντιισταμινικά/); },
  habit: (c) => { matched(c, 0, (x) => (/περισσότερο/.test(x) ? 'ανοχή' : 'στερητικό σύνδρομο')); says(c, 1, /κίρρωση/); },
  outbreak: (c) => { says(c, 0, /χλωρίωση/); says(c, 1, /ενδοτοξίνη/); },
  donor: (c) => { says(c, 0, /κυτταροτοξικά/); says(c, 1, /άμυνας/); },
  lake: (c, { chart }) => { c.choice(0, names(best(chart!.lines, (l) => l.points[0][1]))); says(c, 1, /ευτροφισμός/); const m = chart!.marks![0].x, [g] = [...chart!.lines].sort((a, b) => a.points[0][1] - b.points[0][1]); assert.ok(top(g, m) > 3 * g.points[0][1]); },
  soil: (c, { table }) => { c.choice(0, names(rows(table!).find((r) => Number(r[4]) > Number(r[1]))![0].slice(-1))); says(c, 1, /αζωτοδεσμευτικά/); },
  fire: (c, { chart }) => { const eaten = best(chart!.lines, (l) => -last(l)), free = chart!.lines.find((l) => l.name !== eaten)!; c.choice(0, names(eaten)); near(c, 1, free.points.find((p) => valueAt(free, p[0]) >= 50)![0], 1e-9); },
  hares: (c, { chart }) => { c.choice(0, names(best(chart!.lines, (l) => -top(l)))); says(c, 1, /αυτορρύθμισης/); const at = (l: Line) => l.points.filter(([x]) => x < 8).sort((a, b) => b[1] - a[1])[0][0]; const [h, p] = [...chart!.lines].sort((a, b) => top(a) - top(b)); assert.ok(at(h) > at(p), 'the hunter follows'); },
  carbon: (c, { chart }) => { const l = chart!.lines[0]; says(c, 0, /φωτοσύνθεση/); says(c, 1, /καύση/); for (let y = 0; y < 4; y++) assert.ok(valueAt(l, y + 0.75) < valueAt(l, y + 0.25), 'lower after the summer'); assert.ok(valueAt(l, 3.5) > valueAt(l, 0.5)); },
  slope: (c, { table }) => { const [a, b] = rows(table!).map((r) => Number(r[2])); c.num(0, (b / a) * 100 - 100); assert.ok(b < 100, 'no more than the rain'); says(c, 1, /διαπνοή/); },
  poison: (c, { table }) => { const v = rows(table!).map((r) => Number(r[1])); c.num(0, v[3] / v[0]); assert.deepEqual([...v].sort((a, b) => a - b), v); says(c, 1, /βιοσυσσώρευση/); },
  web: (c, { table }) => {
    const eats = new Map(rows(table!).map(([x, f]) => [x, f.split(', ')]));
    const all = [...eats.keys()], plant = [...eats.values()].flat().find((x) => !eats.has(x))!, end = all.find((x) => ![...eats.values()].flat().includes(x))!;
    // Every path from the plant upwards, one step at a time.
    let paths = [plant], done = 0;
    while (paths.length) { done += paths.filter((p) => p === end).length; paths = paths.flatMap((p) => all.filter((x) => eats.get(x)!.includes(p))); }
    c.num(0, done);
    c.choice(1, (o) => { const named = o.split(' και '); return named.every((x) => eats.get(x)!.includes(plant)) && all.filter((x) => eats.get(x)!.includes(plant)).length === named.length; });
  },
  energy: (c, { intro }) => { const start = nums(intro.replace(/\{\.\}/g, ''))[0]; let v = start; for (let i = 0; i < (/πρώτης/.test(c.q.ask[0]) ? 1 : /δεύτερης/.test(c.q.ask[0]) ? 2 : 3); i++) v -= 0.9 * v; assert.ok(Math.abs((c.q.key[0] as { v: number }).v - v) < 1e-6 * v, c.why(0)); c.done.add(0); c.num(1, nums(c.q.ask[1])[0] / 10); },
  oak: (c, { intro }) => { const [a, b] = nums(intro); c.num(0, a * b); says(c, 1, /ανεστραμμένη/); },
  station: (c) => { says(c, 0, /αποικοδομητές/); says(c, 1, /θερμοκρασία/); },
  moths: (c, { chart }) => {
    const [a, b] = chart!.lines; c.choice(0, names(best(chart!.lines, (l) => last(l) - l.points[0][1])));
    let year = 1840; while ((valueAt(a, year) - valueAt(b, year)) * (valueAt(a, 1840) - valueAt(b, 1840)) > 0) year += 0.05;
    near(c, 1, year, 0.0006); for (const [x] of a.points) assert.ok(Math.abs(valueAt(a, x) + valueAt(b, x) - 100) < 0.01 && valueAt(a, x) >= 0 && valueAt(a, x) <= 100);
  },
  protein: (c, { table }) => { const s = rows(table!).sort((a, b) => Number(a[1]) - Number(b[1])); c.choice(0, names(s[0][0])); c.choice(1, names(s[2][0])); },
  beaks: (c, { chart }) => { near(c, 0, valueAt(chart!.lines[0], 10), 1e-9); says(c, 1, /πληθυσμός/); const m = chart!.marks![0].x; assert.ok(valueAt(chart!.lines[0], m) < last(chart!.lines[0])); },
  lizards: (c, { table }) => { const same = rows(table!).find((r) => /^γόνιμοι/.test(r[1]))![0]; c.choice(0, (o) => o === `οι ${same}`); says(c, 1, /οικογένεια/); },
  bones: (c, { table }) => { const who = Object.fromEntries(rows(table!).map(([x, , f]) => [x, /φωτιάς/.test(f) ? 'Homo erectus' : /τάφος/.test(f) ? 'Άνθρωπος του Νεάντερταλ' : 'Αυστραλοπίθηκος'])); matched(c, 0, (x) => who[x]); says(c, 1, /ένα τρίτο/); assert.equal(who[/τοποθεσία (.) ήταν/.exec(c.q.ask[1])![1]], 'Αυστραλοπίθηκος'); assert.equal(who[/τοποθεσίας (.)\./.exec(c.q.ask[2])![1]], 'Άνθρωπος του Νεάντερταλ'); },
  beasts: (c, { table }) => { const kind = Object.fromEntries(rows(table!).map(([x, f]) => [x, /αυγά/.test(f) ? 'Μονοτρήματα' : /μάρσιπο/.test(f) ? 'Μαρσιποφόρα' : 'Πλακουντοφόρα'])); matched(c, 0, (x) => kind[x]); c.choice(1, (o) => kind[o.slice(-1)] === 'Πλακουντοφόρα'); },
  spray: (c, { table }) => { const v = table![1].slice(1).map((x) => nums(x)[0]); c.num(0, 1000 - (1000 * v[3]) / 100); assert.ok(v.every((x, i) => !i || x < v[i - 1])); says(c, 1, /πάψει/); },
  skull: (c) => { says(c, 0, /Πρωτεύοντα/); says(c, 1, /κοινό πρόγονο/); },
  whale: (c, { intro }) => { const [a, b] = nums(intro); assert.ok(a > b); says(c, 0, /κατώτερο/); says(c, 1, /ανάλογα/); },
};
function matched(c: Checker, i: number, want: (left: string) => string) {
  const k = c.q.key[i] as { right: number[] }, item = c.q.item[i];
  c.done.add(i);
  item.left!.forEach((l, j) => assert.equal(item.right![k.right[j]], want(l), `${c.why(i)}: ${l}`));
}

for (const m of BIOLOGY_B_EXERCISES) test(`Βιολογία Β΄: ${m.id}, read again from its graph or table`, () => {
  const check = CHECKS[m.id.replace('biob-', '')];
  assert.ok(check, `${m.id} has no second solution`);
  for (let seed = 1; seed <= 40; seed++) {
    const made = m.make(new Rand(seed * 37)), { intro, chart, table } = made.items[0].item;
    const c = new Checker({ why: `${m.id} ${seed}`, stem: intro!, ask: made.items.map((i) => i.item.ask), key: made.items.map((i) => i.key), item: made.items.map((i) => i.item) });
    check(c, { intro: intro!, chart, table });
    made.items.forEach((x, i) => assert.ok(c.done.has(i) || x.key.k === 'written', `${m.id}: item ${i} was not checked`));
    for (const l of chart?.lines ?? []) for (const [x, y] of l.points) assert.ok(x >= chart!.xTicks[0] && x <= chart!.xTicks[chart!.xTicks.length - 1] && y >= 0 && (!chart!.yTicks || y <= chart!.yTicks[chart!.yTicks.length - 1]), `${m.id} ${seed}: (${x}, ${y}) is outside the axes`);
    if (chart && chart.lines.length > 1) assert.deepEqual(chart.lines.map((l) => l.name), ['Α', 'Β']);
  }
});

test('Βιολογία Β΄: the form of Θέματα 3 and 4', () => {
  for (const h of THIRD) { const { chart, table } = h.make(new Rand(5)); assert.ok(chart || table, `${h.id}: Θέμα 3 needs a graph or a table`); }
  for (const h of [...THIRD, ...FOURTH]) assert.equal(new Set(h.at.map((x) => x.split('/')[1][0])).size, 1, `${h.id} stays in one chapter`);
  for (const part of ['3', '4'] as const) for (let seed = 1; seed <= 120; seed++) {
    const { items } = BIOLOGY_B[part][0].make(new Rand(seed)), second = items.findIndex((i, j) => j > 0 && i.item.intro);
    const sum = (xs: typeof items) => xs.reduce((s, x) => s + x.item.marks, 0);
    assert.deepEqual([sum(items.slice(0, second)), sum(items.slice(second))], [12, 13]);
    const chapter = (i: number) => [items[i].item.at].flat()[0].split('/')[1][0];
    assert.notEqual(chapter(0), chapter(second));
    for (const x of items) if (x.key.k === 'written') assert.equal(x.key.criteria.reduce((s, y) => s + y.marks, 0), x.item.marks);
  }
});

test('Βιολογία Β΄: reasons, choices and statements are well formed', () => {
  assert.equal(new Set(BIOLOGY_B_REASONS.map((q) => q.id)).size, BIOLOGY_B_REASONS.length);
  for (const q of BIOLOGY_B_REASONS) { const w = q.make(new Rand(1)); assert.equal(w.criteria.reduce((s, x) => s + x[1], 0), 8, q.id); assert.equal(new Set(w.options).size, w.options.length); }
  for (const q of CHOICES) assert.equal(new Set(q.options).size, q.options.length, q.ask);
  for (const m of MATCHES) assert.equal(new Set([...m.pairs.map((p) => p[1]), ...(m.extra ?? [])]).size, m.pairs.length + (m.extra?.length ?? 0), m.ask);
  const share = BIOLOGY_B_TF.filter((s) => s.right).length / BIOLOGY_B_TF.length;
  assert.ok(share > 0.4 && share < 0.6, `true statements: ${share}`);
});
