/** Chemistry papers solved again from their text, another way: counting atoms, charge balance, small steps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExamItem } from '../shared/exam/types';
import type { Key } from '../server/exam/kit';
import { CHEMISTRY_CHOICES } from '../server/exam/chemistry';
import { Rand } from '../server/exam/kit';
import { makePaper } from '../server/exam/paper';

/** Formulas without TeX: «Fe2(SO4)3», 10^-5, 0.1. */
const plain = (s: string) => s.replace(/\{,\}/g, '.').replace(/\\mathrm\{((?:[^{}]|\{[^{}]*\})*)\}/g, '$1').replace(/_\{?(\d+)\}?/g, '$1').replace(/\\rightarrow|→/g, '->').replace(/\\cdot ?/g, '*').replace(/10\^\{(-?\d+)\}/g, '10^$1').replace(/\$/g, '');
const value = (s: string) => { const m = /^(?:(\d+(?:\.\d+)?) ?\* ?)?10\^(-?\d+)/.exec(s); return m ? Number(m[1] ?? 1) * 10 ** Number(m[2]) : Number(/^[-+]?\d+(?:\.\d+)?/.exec(s)![0]); };
const after = (t: string, words: string) => { const i = t.indexOf(words); assert.ok(i >= 0, `«${words}» in ${t}`); return value(/[-+]?\d.*/s.exec(t.slice(i + words.length))![0]); };
const near = (a: number, b: number, why: string, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(Math.abs(b), 1e-12), `${why}: ours ${a}, checked ${b}`);

/** Every atom of a formula, one letter each: Fe2(SO4)3 → FeFeSSS… */
function atoms(f: string): string[] {
  let s = f;
  for (;;) { const m = /\(([A-Za-z0-9]+)\)(\d*)/.exec(s); if (!m) break; s = s.replace(m[0], m[1].concat(' ').repeat(Number(m[2] || 1))); }
  return [...s.matchAll(/([A-Z][a-z]?)(\d*)/g)].flatMap((m) => Array(Number(m[2] || 1)).fill(m[1]) as string[]).sort();
}
const W: Record<string, number> = { H: 1, C: 12, O: 16 };
const mr = (f: string) => atoms(f).reduce((s, a) => s + W[a], 0);

/** pH from the balance of charges, found by walking down in ever smaller steps. Totals in M. */
function pH(o: { Ka?: number; HA?: number; A?: number; Kb?: number; B?: number; BH?: number; HCl?: number; NaOH?: number }): number {
  const f = (x: number) => {
    const h = 10 ** -x, oh = 1e-14 / h;
    let q = h - oh + (o.NaOH ?? 0) - (o.HCl ?? 0);
    if (o.Ka) q += (o.A ?? 0) - ((o.HA ?? 0) + (o.A ?? 0)) * (o.Ka / (o.Ka + h));
    if (o.Kb) q += ((o.B ?? 0) + (o.BH ?? 0)) * (o.Kb / (o.Kb + oh)) - (o.BH ?? 0);
    return q;
  };
  let x = -1;
  for (let step = 1; step > 1e-9; step /= 10) while (f(x + step) > 0) x += step;
  return x;
}
/** The school's rounding of the pH must be close to the truth. */
const close = (said: number, exact: number, why: string) => assert.ok(Math.abs(said - exact) < 0.02, `${why}: ours ${said}, checked ${exact}`);

function balanced(ask: string, v: number[], why: string) {
  const eq = /: ([^:]+?->[^Γ]+?) Γράψτε/.exec(ask)![1].trim();
  const [l, r] = eq.split('->').map((x) => x.split(' + ').map((y) => y.trim()));
  assert.equal(v.length, l.length + r.length, why);
  const all = (fs: string[], ks: number[]) => fs.flatMap((f, i) => Array(ks[i]).fill(0).flatMap(() => atoms(f))).sort().join();
  assert.equal(all(l, v), all(r, v.slice(l.length)), `${why} ${eq} ${v}`);
  for (let d = 2; d <= Math.min(...v); d++) assert.ok(v.some((x) => x % d), `${why}: not the smallest ${v}`);
}
/** Coefficients by trying all of them, for how much permanganate a substance needs. */
const KMNO4: Record<string, number> = { primary: 4 / 5, secondary: 2 / 5 };

let mem: Record<string, number> = {};
function check(t: string, item: ExamItem, key: Key, why: string): boolean {
  const ask = plain(item.ask);
  const v = key.k === 'number' ? key.v : NaN;
  const ok = (want: number, eps?: number) => { assert.equal(key.k, 'number', why); near(v, want, why, eps); return true; };
  if (key.k === 'numbers') { balanced(ask, key.v, why); return true; }

  /* Θέμα Γ */
  if (t.includes('1-προπανόλη (')) {
    const V = after(t, 'πλήρη οξείδωση'), c = after(t, 'διαλύματος KMnO4'), y = after(t.slice(t.indexOf('δεύτερο')), 'δίνει');
    const x = (V * c - KMNO4.secondary * y) / KMNO4.primary;
    assert.ok(x > 0, why);
    if (/mol της 2-προπανόλης/.test(ask)) return ok(2 * y);
    if (/mol της 1-προπανόλης/.test(ask)) return ok(2 * x);
    return ok(2 * (x + y) * mr('CH3CH2CH2OH'));
  }
  if (t.includes('C4H8O2')) {
    const a = after(t, 'αναμειγνύουμε'), b = after(t, 'mol Α και'), K = after(t, 'K_c =');
    let x = 0;
    for (let s = 0.1; s > 1e-10; s /= 10) while (x + s < Math.min(a, b) && (x + s) ** 2 < K * (a - x - s) * (b - x - s)) x += s;
    if (key.k === 'match') { const said = item.right!.map(plain); assert.deepEqual(key.right.map((i) => said[i]), ['CH3COOH', 'CH3CH2OH', 'CH3COOCH2CH3'], why); assert.equal(atoms('CH3COOCH2CH3').join(''), atoms('C4H8O2').join('')); return true; }
    if (/mol του εστέρα/.test(ask)) return ok(x, 1e-5);
    if (/απόδοση/.test(ask)) return ok((100 * x) / Math.min(a, b), 1e-5);
    if (/σαπωνοποίησ/.test(ask)) return ok(x / after(ask, 'NaOH'), 1e-5);
    return ok(x * mr('C4H8O2'), 1e-5);
  }
  if (t.includes('μοριακό τύπο C4H8 ')) {
    if (key.k === 'match') { const said = item.right!.map(plain); assert.deepEqual(key.right.map((i) => said[i]), ['CH3CH{=}CHCH3', 'CH3CHClCH2CH3', 'CH3CH(OH)CH2CH3', 'CH3COCH2CH3'], why); return true; }
    if (/όγκος/.test(ask)) return ok((KMNO4.secondary * after(ask, 'οξείδωση')) / after(ask, 'διαλύματος KMnO4'));
    return ok(after(ask, 'όταν'));
  }
  if (t.includes('ακάθαρτου σιδήρου')) {
    const m = after(t, 'μάζα'), mL = after(t, 'πλήρη οξείδωση'), c = after(t, 'διαλύματος KMnO4'), n = (c * mL) / 1000;
    if (/αριθμός οξείδωσης/.test(ask)) return ok(3);
    if (/mol του KMnO4/.test(ask)) return ok(n);
    // Mn takes five electrons, each Fe gives one.
    if (/mol του FeSO4/.test(ask)) return ok(5 * n);
    assert.ok(5 * n * 56 < m, why);
    return ok((100 * 5 * n * 56) / m);
  }

  /* Θέμα Δ */
  if (t.includes('mol H2 και')) {
    const V = after(t, 'όγκου'), a = after(t, 'εισάγουμε'), K = after(t, 'K_c ='), q = -after(t, 'ΔH = '.replace('Δ', '\\Delta '));
    assert.equal(a, after(t, 'mol H2 και'));
    let x = 0;
    for (let s = 0.1; s > 1e-10; s /= 10) while (x + s < a && ((2 * (x + s)) / V) ** 2 / ((a - x - s) / V) ** 2 < K) x += s;
    if (/mol του HI/.test(ask)) return ok(2 * x, 1e-5);
    if (/απόδοση/.test(ask)) return ok((100 * x) / a, 1e-5);
    return ok(q * x, 1e-5);
  }
  if (t.includes('mol N2O4')) {
    const V = after(t, 'όγκου'), a = after(t, 'εισάγουμε'), u = after(t, 'διασπαστεί το') / 100;
    const Kc = (d: number, vol: number) => ((2 * a * d) / vol) ** 2 / ((a * (1 - d)) / vol);
    if (/σταθερά/.test(ask)) return ok(Kc(u, V));
    const w = after(ask, key.k === 'choice' ? 'να γίνει' : 'διασπαστεί το') / 100;
    let vol = 1e-3;
    for (let s = 100; s > 1e-8; s /= 10) while (Kc(w, vol + s) > Kc(u, V)) vol += s;
    if (key.k === 'choice') { assert.equal(item.options![key.right], vol > V ? 'αυξηθεί' : 'μειωθεί', why); return true; }
    return ok(vol, 1e-4);
  }
  if (t.includes('τρία πειράματα')) {
    if (item.table) { const r = item.table.slice(1).map((row) => row.map((x) => Number(x.replace(',', '.')))); const p = Math.log(r[1][3] / r[0][3]) / Math.log(r[1][1] / r[0][1]), q = Math.log(r[2][3] / r[0][3]) / Math.log(r[2][2] / r[0][2]); mem = { p, q, k: r[0][3] / (r[0][1] ** p * r[0][2] ** q) }; }
    if (/προς το Α/.test(ask)) return ok(Math.round(mem.p)) && Math.abs(mem.p - v) < 1e-6;
    if (/προς το Β/.test(ask)) return ok(Math.round(mem.q)) && Math.abs(mem.q - v) < 1e-6;
    if (/σταθεράς ταχύτητας/.test(ask)) return ok(mem.k);
    return ok(mem.k * after(ask, '[A] =') ** mem.p * after(ask, '[B] =') ** mem.q);
  }
  if (t.includes('ενθαλπίες σχηματισμού')) {
    const f = /kJ\/mol, (C\d*H\d+)\(g\)/.exec(t)![1], hf = after(t, `${f}(g)`), C = atoms(f).filter((x) => x === 'C').length, H = atoms(f).length - C;
    const dH = C * after(t, 'CO2(g)') + (H / 2) * after(t, 'H2O(l)') - hf;
    if (/ενθαλπία καύσης/.test(ask)) return ok(dH);
    if (/θερμότητα/.test(ask)) return ok((-dH * after(ask, 'πλήρως')) / 22.4);
    return ok((2 * C + H / 2) / 2);
  }
  if (t.includes('οξύ ΗΑ με συγκέντρωση')) {
    const V = after(t, 'όγκο'), HA = after(t, 'συγκέντρωση'), Ka = after(t, 'K_a =');
    const x = pH({ Ka, HA });
    if (/υπολογίσετε το pH/.test(ask)) { close(v, x, why); return true; }
    if (/βαθμό/.test(ask)) return ok(10 ** -x / HA, 0.03);
    const n = v / V;
    const want = /pH = /.test(ask) ? after(ask, 'pH =') : -Math.log10(after(ask, 'H3O^+] ='));
    close(pH({ Ka, HA, NaOH: n }), want, why);
    return true;
  }
  if (t.includes('Ογκομετρούμε')) {
    const V = after(t, 'Ογκομετρούμε'), cb = after(t, 'διάλυμα NaOH'), ve = after(t, 'χρειάστηκαν'), half = after(t, 'προστεθεί'), ph = after(t, 'το pH ήταν');
    const HA = (cb * ve) / V;
    if (/αρχική συγκέντρωση/.test(ask)) return ok(HA);
    if (/σταθερά ιοντισμού/.test(ask)) { near(half, ve / 2, why); close(pH({ Ka: v, HA: (HA * V) / (V + half), NaOH: (cb * half) / (V + half) }), ph, why); mem = { Ka: v }; return true; }
    const x = pH({ Ka: mem.Ka, HA: (HA * V) / (V + ve), NaOH: (cb * ve) / (V + ve) });
    close(/pH στο/.test(ask) ? v : 14 + Math.log10(v), x, why);
    return true;
  }
  if (t.includes('ασθενή μονοπρωτική βάση')) {
    const V = after(t, 'όγκο'), B = after(t, 'συγκέντρωση'), Kb = after(t, 'K_b =');
    if (/pH του Υ/.test(ask)) { close(v, pH({ Kb, B }), why); return true; }
    if (/HCl πρέπει/.test(ask)) { close(pH({ Kb, B, HCl: v / V }), after(ask, 'να γίνει'), why); return true; }
    close(v, pH({ Kb, BH: after(ask, 'συγκέντρωση') }), why);
    return true;
  }
  if (t.includes('περιέχει HCl')) {
    const V = after(t, 'όγκου'), HCl = after(t, 'περιέχει HCl'), HA = after(t, 'οξύ ΗΑ'), Ka = after(t, 'K_a =');
    const x = pH({ Ka, HA, HCl });
    if (/το pH/.test(ask)) { close(v, x, why); return true; }
    if (/βαθμό/.test(ask)) return ok(Ka / (Ka + 10 ** -x), 0.03);
    return ok(V * (HCl + HA));
  }
  return false;
}

test('chemistry: every answer of Θέμα Γ and Δ, and every equation, comes out the same when solved another way', () => {
  const kinds = new Set<string>();
  for (let seed = 1; seed <= 250; seed++) for (const part of ['Β', 'Γ', 'Δ']) {
    const p = makePaper('C-2360', seed, part)!;
    const q = p.view.questions[0];
    let text = plain(q.stem ?? '');
    for (const item of q.items) {
      if (item.intro) text = plain(item.intro);
      const { key } = p.keys[item.id];
      if (key.k === 'written' || (part === 'Β' && key.k === 'choice')) continue;
      assert.ok(check(text, item, key, `chemistry ${seed} ${item.id} ${item.ask}`), `Nobody checks: ${item.ask}`);
      kinds.add(plain(item.ask).replace(/[\d.^*-]+/g, '…'));
    }
  }
  assert.ok(kinds.size > 35, String(kinds.size));
});

test('chemistry: the choices with numbers of their own', () => {
  const seen = new Set<string>();
  for (const q of CHEMISTRY_CHOICES) for (let seed = 1; seed <= 40; seed++) {
    const { item, key } = q.make(new Rand(seed));
    const ask = plain(item.ask), right = plain(item.options![(key as { right: number }).right]), why = `${ask} ${right}`;
    assert.equal(item.options!.length, 4, why);
    let m: RegExpExecArray | null;
    if ((m = /αριθμός οξείδωσης του (\w+) στην ένωση (\S+) είναι/.exec(ask))) {
      const each: Record<string, number> = { H: 1, O: -2, K: 1, Na: 1 };
      const a = atoms(m[2]), n = a.filter((x) => x === m![1]).length;
      near(Number(right), -a.filter((x) => x !== m![1]).reduce((s, x) => s + each[x], 0) / n, why);
    } else if (/ρυθμός κατανάλωσης/.test(ask)) {
      const [, a, g] = /(\d?)Α\(g\).*?(\d?)Γ\(g\)/.exec(ask)!;
      near(value(right), (after(ask, 'στιγμή είναι') * Number(g || 1)) / Number(a || 1), why);
    } else if (/νόμος της ταχύτητας/.test(ask)) {
      const order = [...ask.matchAll(/\[[AB]\](?:\^(\d))?/g)].reduce((s, x) => s + Number(x[1] ?? 1), 0);
      assert.equal(Number(right), (/διπλάσιες/.test(ask) ? 2 : 3) ** order, why);
    } else if ((m = /μονήρων .*Z = (\d+)/.exec(ask))) {
      // Boxes filled one by one.
      let z = Number(m[1]), alone = 0;
      for (const boxes of [1, 1, 3, 1, 3, 1, 5, 3]) { const k = Math.min(z, 2 * boxes); z -= k; alone = k <= boxes ? k : 2 * boxes - k; if (!z) break; }
      assert.equal(Number(right), alone, why);
    } else if ((m = /στοιχείο με Z = (\d+) ανήκει/.exec(ask))) {
      const table: Record<number, string> = { 12: '3 2 s', 16: '3 16 p', 20: '4 2 s', 25: '4 7 d', 28: '4 10 d', 34: '4 16 p', 19: '4 1 s' };
      const [per, gr, bl] = table[Number(m[1])].split(' ');
      assert.equal(right, `στην ${per}η περίοδο και στη ${gr}η ομάδα (τομέας ${bl})`, why);
    } else if (/τριάδα κβαντικών/.test(ask)) {
      const good = item.options!.filter((o) => { const [n, l, k] = [...plain(o).matchAll(/= (-?\d)/g)].map((x) => Number(x[1])); return l < n && Math.abs(k) <= l; });
      assert.deepEqual(good.map(plain), [right], why);
    } else if (/\\Delta H1/.test(ask)) near(Number(/= ([+-]?\d+)/.exec(right)![1]), after(ask, 'H1 =') - after(ask, 'H2 ='), why);
    else if (/απόδοση της αντίδρασης/.test(ask)) near(value(right), (100 * after(ask, 'υπάρχουν')) / (2 * after(ask, 'βάζουμε')), why);
    else if (/για την Β\(g\)/.test(ask)) near(1 / Number(/\{(\d+)\}$/.exec(right.replace(/\\frac\{1\}/, ''))![1]), 1 / Math.sqrt(after(ask, 'K_c =')), why);
    else if (/έχει pH:/.test(ask)) close(Number(right), pH({ NaOH: after(ask, 'με συγκέντρωση') }), why);
    else if ((m = /Στο μόριο (\S+) υπάρχουν/.exec(ask))) {
      const c = m[1].replace(/\{([^}]*)\}/g, '$1'), links = [...c.matchAll(/=|\\equiv/g)].map((x) => (x[0] === '=' ? 1 : 2));
      const n = atoms(c.replace(/[-=]|\\equiv/g, '')).length;
      assert.equal(right, `${n - 1} σ και ${links.reduce((a, b) => a + b, 0)} π δεσμοί`, why); // an open chain has one σ bond fewer than atoms
    } else continue;
    seen.add(q.at);
  }
  assert.ok(seen.size >= 11, [...seen].join());
});
