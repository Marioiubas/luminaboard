/** Biology papers solved again from what is printed on them, another way: counting cells, cutting strings, trying every genotype. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExamItem } from '../shared/exam/types';
import type { Person } from '../shared/lab/genes';
import { BIOLOGY_CHOICES } from '../server/exam/biology';
import { Rand, type Key } from '../server/exam/kit';
import { makePaper } from '../server/exam/paper';

const plain = (s: string) => s.replace(/\{,\}/g, '.').replace(/\\%/g, '%').replace(/\$/g, '');
const first = (s: string, re: RegExp) => { const m = re.exec(s); assert.ok(m, `${re} in ${s}`); return Number(m[1]); };
const near = (a: number, b: number, why: string) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${why}: ours ${a}, checked ${b}`);

/* The code, written out the way a book prints it. */
const CODE: Record<string, string> = {};
for (const line of ['φαινυλαλανίνη UUU UUC', 'λευκίνη UUA UUG CUU CUC CUA CUG', 'ισολευκίνη AUU AUC AUA', 'μεθειονίνη AUG', 'βαλίνη GUU GUC GUA GUG', 'σερίνη UCU UCC UCA UCG AGU AGC', 'προλίνη CCU CCC CCA CCG', 'θρεονίνη ACU ACC ACA ACG', 'αλανίνη GCU GCC GCA GCG', 'τυροσίνη UAU UAC', 'λήξη UAA UAG UGA', 'ιστιδίνη CAU CAC', 'γλουταμίνη CAA CAG', 'ασπαραγίνη AAU AAC', 'λυσίνη AAA AAG', 'ασπαραγινικό-οξύ GAU GAC', 'γλουταμινικό-οξύ GAA GAG', 'κυστεΐνη UGU UGC', 'τρυπτοφάνη UGG', 'αργινίνη CGU CGC CGA CGG AGA AGG', 'γλυκίνη GGU GGC GGA GGG']) {
  const [name, ...codons] = line.split(' ');
  for (const c of codons) CODE[c] = name.replace('-', ' ');
}
assert.equal(Object.keys(CODE).length, 64);
const gene = (dna: string): string[] | null => { const m = /ATG(?:(?!TAA|TAG|TGA)...)*?(?:TAA|TAG|TGA)/.exec(dna); return m ? m[0].match(/.../g)! : null; };

/** Every way of joining one letter from each parent, for lists of two-letter genes; X genes of a man are written «DY». */
function kids(mother: string[], father: string[]): string[][] {
  const pick = (g: string[], male: boolean): string[][] => {
    let out: string[][] = [[]];
    // One toss for each chromosome: all the genes on the X share it.
    for (let k = 0; k < 2 ** g.length; k++) out.push(g.map((x, i) => x[(k >> i) & 1]));
    out = out.slice(1);
    return male ? out.filter((x) => { const s = x.filter((_, i) => g[i][1] === 'Y'); return s.every((a) => a === 'Y') || s.every((a) => a !== 'Y'); }) : out;
  };
  return pick(mother, false).flatMap((m) => pick(father, true).map((f) => m.map((a, i) => a + f[i])));
}
const share = (all: string[][], is: (g: string[]) => boolean) => (100 * all.filter(is).length) / all.length;

/** The ways of inheritance and the chance for the next child, by trying all genotypes of all people. */
function tryAll(people: Person[], x: boolean, dominant: boolean): Array<Record<string, string>> {
  const ill = (g: string) => (dominant ? g.includes('A') : !g.includes('A'));
  const out: Array<Record<string, string>> = [];
  const go = (rest: Person[], now: Record<string, string>) => {
    if (!rest.length) { out.push(now); return; }
    const p = rest.find((q) => !q.mother || (now[q.mother] && now[q.father!]))!;
    for (const g of x && p.sex === 'm' ? ['AY', 'aY'] : ['AA', 'Aa', 'aa']) {
      if (ill(g) !== p.ill) continue;
      if (p.mother) {
        const can = kids([now[p.mother]], [now[p.father!]]).map(([k]) => (k[0] === 'a' && k[1] === 'A' ? 'Aa' : k));
        if (!can.includes(g)) continue;
      }
      go(rest.filter((q) => q !== p), { ...now, [p.id]: g });
    }
  };
  go(people, {});
  return out;
}
const WAYS: Array<[string, boolean, boolean]> = [['αυτοσωμικό επικρατή', false, true], ['αυτοσωμικό υπολειπόμενο', false, false], ['φυλοσύνδετο επικρατή', true, true], ['φυλοσύνδετο υπολειπόμενο', true, false]];
const ROMAN = ['I', 'II', 'III'];

/** Names as they stand in the drawing: men and women from left to right in each generation. */
function named(people: Person[]) {
  const level = (p: Person): number => (p.mother ? 1 + level(people.find((q) => q.id === p.mother)!) : Math.max(0, ...people.filter((k) => (k.mother === p.id || k.father === p.id)).map((k) => { const other = people.find((q) => q.id === (k.mother === p.id ? k.father : k.mother))!; return other.mother ? level(other) : 0; })));
  return { level };
}

function check(intro: string, table: string[][] | undefined, family: Person[] | undefined, item: ExamItem, key: Key, why: string): boolean {
  const t = plain(intro), ask = plain(item.ask);
  const said = key.k === 'choice' ? plain(item.options![key.right]) : '';
  const ok = (v: number) => { assert.equal(key.k, 'number', why); near((key as { v: number }).v, v, why); return true; };
  const is = (s: string) => { assert.equal(said, s, why); return true; };

  if (/ζεύγη βάσεων και το/.test(t)) {
    const N = first(t, /από (\d+) ζεύγη/), at = (N * 2 * first(t, /το (\d+)%/)) / 100, round = /κυκλικό/.test(t);
    if (/γουανίνη/.test(ask)) return ok((2 * N - 2 * at) / 2);
    // Pair by pair.
    if (/υδρογόνου/.test(ask)) { let bonds = 0; for (let i = 0; i < N; i++) bonds += i < at ? 2 : 3; return ok(bonds); }
    return ok(2 * (round ? N : N - 1));
  }
  if (/στην αρχή της μεσόφασης/.test(t)) {
    const start = first(t, /έχουν στην αρχή της μεσόφασης (\d+)/);
    if (/τέλος της μεσόφασης/.test(ask)) return ok(start * 2);
    if (/μετάφαση/.test(ask)) return ok(start);
    if (/πρώτη μειωτική/.test(ask)) return ok((start / 2) * 2);
    return ok(start / 2);
  }
  if (/ραδιενεργά/.test(t)) {
    let mols = Array.from({ length: /ένα δίκλωνο/.test(t) ? 1 : first(t, /υπάρχουν (\d+)/) }, () => [true, true]);
    for (let i = 0; i < first(t, /αντιγράφεται (\d+)/); i++) mols = mols.flatMap(([a, b]) => [[a, false], [b, false]]);
    if (/στο τέλος;/.test(ask) && /Πόσα δίκλωνα/.test(ask)) return ok(mols.length);
    if (/περιέχουν/.test(ask)) return ok(mols.filter((m) => m.some(Boolean)).length);
    return ok((100 * mols.flat().filter(Boolean).length) / (2 * mols.length));
  }
  if (/εκθετικής φάσης, υπάρχουν/.test(t)) {
    if (key.k === 'choice') return is('στατική');
    let n = first(t, /υπάρχουν (\d+)/), times = 0;
    for (let m = 0; m < first(t, /κρατά (\d+)/) * 60; m += first(t, /διπλασιασμού (\d+)/)) { n *= 2; times++; }
    return ok(/Πόσες φορές/.test(ask) ? times : n);
  }
  if (/EcoRI/.test(t)) {
    const s = table![1][0].slice(3, -3), cuts = s.split('GAATTC').length - 1;
    if (/πόσες θέσεις/.test(ask)) return ok(cuts);
    if (/κυκλικό/.test(ask)) return ok(cuts);
    if (/κομμάτια προκύπτουν/.test(ask)) return ok(cuts + 1);
    return ok(cuts * [...'AATT'].reduce((n, b) => n + ('AT'.includes(b) ? 2 : 3), 0));
  }
  if (/τμήμα DNA από βακτήριο/.test(t)) {
    const [a, b] = [table![1][1], table![2][1]], back = (s: string) => [...s].reverse().join('');
    assert.ok([...a].every((x, i) => ['AT', 'TA', 'GC', 'CG'].includes(x + b[i])) && a.length === b.length, `${why}: the strands match`);
    const four = [[1, 'αριστερά', a], [1, 'δεξιά', back(a)], [2, 'αριστερά', b], [2, 'δεξιά', back(b)]].filter((x) => gene(x[2] as string));
    assert.equal(four.length, 1, `${why}: only one way to read it`);
    const codons = gene(four[0][2] as string)!;
    if (/Κωδική/.test(ask)) return is(`η αλυσίδα ${four[0][0]}, με το 5΄ άκρο της ${four[0][1]}`);
    if (key.k === 'number') return ok(codons.length - 1);
    const m = /το (\d+)ο κωδικόνιο.*από (\w{3}) \(([^)]+)\) (\w{3}) \(([^)]+)\)/.exec(ask)!;
    assert.equal(codons[Number(m[1]) - 1].replace(/T/g, 'U'), m[2], why);
    assert.deepEqual([CODE[m[2]], CODE[m[4]]], [m[3], m[5]], why);
    assert.equal([...m[2]].filter((x, i) => x !== m[4][i]).length, 1, `${why}: one base`);
    return is(CODE[m[4]] === 'λήξη' ? 'το πεπτίδιο γίνεται μικρότερο' : CODE[m[2]] === CODE[m[4]] ? 'το πεπτίδιο δεν αλλάζει' : 'αλλάζει ένα αμινοξύ του πεπτιδίου');
  }
  if (/μη διαχωρισμός/.test(t)) {
    if (key.k === 'choice') return is(/21/.test(t) ? '47, τρισωμία 21 (σύνδρομο Down)' : '47, XXY (σύνδρομο Klinefelter)');
    if (/ζυγωτό/.test(ask)) return ok(47);
    // The pair in question: two chromosomes of two chromatids each.
    const cells = /δεύτερη/.test(t) ? [2, 0, 1, 1] : [2, 2, 0, 0];
    return ok(cells.filter((n) => n === 1).length);
  }
  if (family) {
    const by = WAYS.map(([name, x, d]) => ({ name, all: tryAll(family, x, d) }));
    if (key.k === 'choice') { const can = by.filter((w) => w.all.length).map((w) => w.name); return is(can.length === 1 ? `μόνο με ${can[0]} τρόπο` : `με ${can.join(' ή με ')} τρόπο`); }
    if (key.k === 'written') { assert.equal(key.criteria.length, by.filter((w) => !w.all.length).length, why); assert.equal(key.criteria.reduce((s, c) => s + c.marks, 0), item.marks, why); return true; }
    const way = by.find((w) => ask.includes(w.name))!, i = by.indexOf(way);
    const { level } = named(family);
    const [, dadName, mumName] = /παιδί των ([IV]+\d+) και ([IV]+\d+)/.exec(ask)!;
    const lv = ROMAN.indexOf(/^[IV]+/.exec(dadName)![0]);
    // The couples of that generation whose chance is settled; ours must be one of them, with that chance.
    const couples = [...new Set(family.filter((k) => k.mother && level(k) === lv + 1).map((k) => `${k.mother} ${k.father}`))].map((c) => c.split(' '));
    const chances = couples.map(([m, f]) => new Set(way.all.map((now) => share(kids([now[m]], [now[f]]), ([g]) => (WAYS[i][2] ? g.includes('A') : !g.includes('A'))))));
    assert.ok(mumName && chances.some((c) => c.size === 1 && Math.abs([...c][0] - (key as { v: number }).v) < 1e-9), `${why}: ${ask} ours ${(key as { v: number }).v}, checked ${chances.map((c) => [...c])}`);
    return true;
  }
  if (/Σε ένα φυτό/.test(t)) {
    const genes = [...t.matchAll(/([Α-Ω]) \(([^)]+)\) (?:επικρατές, (.) \(([^)]+)\) υπολειπόμενο|και (.) \(([^)]+)\) ατελώς επικρατή, το ετερόζυγο έχει ([^.]+)\.)/g)]
      .map((m) => ({ a: m[1], b: m[3] ?? m[5], look: (g: string) => { const n = [...g].filter((x) => x === m[1]).length; return m[3] ? (n ? m[2] : m[4]) : n === 2 ? m[2] : n ? m[7] : m[6]; } }));
    assert.equal(genes.length, 2, why);
    const split = (s: string) => [s.slice(0, 2), s.slice(2)];
    const seen = Object.fromEntries(table!.slice(1).map(([k, n]) => [k, Number(n)])), total = Object.values(seen).reduce((x, y) => x + y, 0);
    const fits = (cross: string) => { const [m, f] = cross.split(' × ').map(split); const all = kids(m, f); const got: Record<string, number> = {}; for (const k of all) { const l = k.map((g, i) => genes[i].look(g)).join(', '); got[l] = (got[l] ?? 0) + total / all.length; } return Object.keys(got).length === Object.keys(seen).length && Object.keys(got).every((k) => got[k] === seen[k]); };
    if (key.k === 'choice') { assert.deepEqual(item.options!.filter(fits), [said], why); return true; }
    const each = genes.map(({ a, b }) => [a + a, a + b, b + b]);
    const every = each[0].flatMap((g) => each[1].map((h) => g + h));
    const crosses = every.flatMap((m, i) => every.slice(i).map((f) => `${m} × ${f}`)).filter(fits);
    assert.equal(crosses.length, 1, `${why}: one cross only ${crosses}`);
    const all = kids(...(crosses[0].split(' × ').map(split) as [string[], string[]]));
    const m = /γονότυπο (\S+);/.exec(ask), sort = (g: string) => [...g].sort().join('');
    if (m) return ok(share(all, (g) => g.every((x, i) => sort(x) === sort(split(m[1])[i]))));
    const pure = share(all, (g) => g.every((x) => x[0] === x[1]));
    return ok(/ετερόζυγος τουλάχιστον/.test(ask) ? 100 - pure : pure);
  }
  if (/Ένα ζευγάρι έχει αποκτήσει/.test(t)) {
    const dad = /ο άνδρας της έχει/.test(t);
    const all = kids(['Aa', 'Dd'], ['Aa', dad ? 'dY' : 'DY']);
    const one = (g: string[]) => !g[0].includes('A'), two = (g: string[]) => !g[1].includes('D'), boy = (g: string[]) => g[1].includes('Y');
    if (/και τις δύο/.test(ask)) return ok(share(all, (g) => one(g) && two(g)));
    if (/καμία/.test(ask)) return ok(share(all, (g) => !one(g) && !two(g)));
    const some = all.filter((g) => boy(g) === /είναι αγόρι/.test(ask));
    return ok(share(some, two));
  }
  if (/ομάδων αίματος/.test(t)) {
    const who = [...t.matchAll(/έχει ομάδα (AB|A|B|O)( και μητέρα ομάδας O)?/g)].map((m) => ({ AB: 'AB', A: 'Ai', B: 'Bi', O: 'ii' })[m[1]]!);
    const all = kids([who[0], 'Dd'], [who[1], 'DY']);
    const group = (g: string) => (/A/.test(g) && /B/.test(g) ? 'AB' : /A/.test(g) ? 'A' : /B/.test(g) ? 'B' : 'O');
    if (key.k === 'choice') return is(['A', 'B', 'AB', 'O'].filter((x) => all.some((g) => group(g[0]) === x)).join(', '));
    const g = /ομάδα αίματος (AB|A|B|O)/.exec(ask)![1];
    return ok(share(all, (k) => group(k[0]) === g && (!/να πάσχει/.test(ask) || !k[1].includes('D'))));
  }
  if (/ποντικών/.test(t)) {
    const all = kids(['Kk', 'Mm'], ['Kk', 'Mm']).filter((g) => g[0] !== 'KK');
    if (key.k === 'choice') { const y = all.filter((g) => /K/.test(g[0])).length, n = all.length - y; return is(`${y / n} : 1`); }
    if (/Πόσα περιμένουμε/.test(ask)) return ok((first(ask, /γεννήθηκαν (\d+)/) * share(all, (g) => /K/.test(g[0]))) / 100);
    return ok(share(all, (g) => /K/.test(g[0]) && /M/.test(g[1]) === /μακριά ουρά;/.test(ask)));
  }
  return false;
}

test('Γ and Δ of biology papers, solved again', () => {
  const kinds = new Map<string, number>();
  for (let seed = 1; seed <= 400; seed++) for (const part of ['Γ', 'Δ'] as const) {
    const paper = makePaper('C-2064', seed, part)!;
    let intro = '', table: string[][] | undefined, family: Person[] | undefined;
    for (const q of paper.view.questions) for (const item of q.items) {
      if (item.intro) { intro = item.intro; table = item.table; family = item.family; }
      const key = paper.keys[item.id].key, why = `paper ${seed} ${item.id}`;
      const done = check(intro, table, family, item, key, why);
      assert.ok(done || key.k === 'match' || key.k === 'written', `${why} was not checked: ${item.ask}`);
      kinds.set(intro.slice(0, 24), (kinds.get(intro.slice(0, 24)) ?? 0) + 1);
    }
  }
  assert.ok(kinds.size >= 14, [...kinds.keys()].join(' | '));
});

test('choices with numbers in them', () => {
  for (const q of BIOLOGY_CHOICES) for (let seed = 1; seed <= 60; seed++) {
    const { item, key } = q.make(new Rand(seed));
    const ask = plain(item.ask), right = plain(item.options![(key as { right: number }).right]);
    assert.equal(new Set(item.options).size, 4, `${ask} ${item.options}`);
    let m: RegExpExecArray | null;
    if ((m = /το (\d+)% των βάσεων είναι αδενίνη/.exec(ask))) assert.equal(right, `${(100 - 2 * Number(m[1])) / 2}%`);
    if ((m = /κωδικόνιο 5΄-(\w{3})-3΄/.exec(ask))) assert.ok(/^3΄/.test(right) && [...m[1]].every((x, i) => ['AU', 'UA', 'GC', 'CG'].includes(x + right[3 + i])), `${ask} ${right}`);
    if ((m = /διασταύρωσης (\S+) × (\S+) είναι/.exec(ask))) {
      const gs = (s: string) => s.match(/../g)!, all = kids(gs(m[1]), gs(m[2])), n: Record<string, number> = {};
      for (const k of all) { const l = k.map((g) => /[ΑΒ]/.test(g)).join(); n[l] = (n[l] ?? 0) + 1; }
      const min = Math.min(...Object.values(n));
      assert.equal(right, Object.values(n).map((x) => x / min).sort((a, b) => b - a).join(' : '), ask);
    }
  }
});
