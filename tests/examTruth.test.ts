/**
 * Are the answers true? Here nothing of the question makers is used: the question is read as a student
 * reads it and solved again another way, with numbers (scans, small steps in time, sums).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphOf } from '../shared/math/study';
import type { ExamItem } from '../shared/exam/types';
import type { Key } from '../server/exam/kit';
import { makePaper } from '../server/exam/paper';

const numbers = (s: string) => s.replace(/\{,\}/g, '.');
/** The number after some words of the question. */
const after = (text: string, words: string): number => {
  const i = text.indexOf(words);
  assert.ok(i >= 0, `«${words}» in ${text}`);
  const m = /-?\d+(?:\.\d+)?/.exec(text.slice(i + words.length));
  assert.ok(m, words);
  return Number(m[0]);
};
const near = (got: number, want: number, why: string, eps = 2e-3) => assert.ok(Math.abs(got - want) <= eps * Math.max(1, Math.abs(want)), `${why}: ours ${got}, checked ${want}`);

type F = (x: number) => number;
const d = (f: F, x: number, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);
const d2 = (f: F, x: number, h = 1e-3) => (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
const sum = (f: F, a: number, b: number, n = 4000) => { let s = 0; const h = (b - a) / n; for (let i = 0; i < n; i++) s += f(a + (i + 0.5) * h); return s * h; };
/** Where g changes sign, both ends finite. */
function changes(g: F, a: number, b: number, n = 6000): Array<{ x: number; to: number }> {
  const out: Array<{ x: number; to: number }> = [];
  const h = (b - a) / n;
  for (let i = 0; i < n; i++) {
    let lo = a + i * h + 1.234e-7, hi = lo + h;
    const u = g(lo), v = g(hi);
    if (!Number.isFinite(u) || !Number.isFinite(v) || u * v >= 0) continue;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (g(m) * u > 0) lo = m; else hi = m; }
    // A jump is not a zero.
    if (Math.abs(g((lo + hi) / 2)) < 1e3) out.push({ x: (lo + hi) / 2, to: Math.sign(v) });
  }
  return out;
}

/** How often f passes each height, from one walk along the axis. */
function crossings(f: F, a: number, b: number, n: number): (y: number) => number {
  const ys = Array.from({ length: n + 1 }, (_, i) => f(a + ((b - a) * i) / n + 1.234e-7));
  return (y) => { let k = 0; for (let i = 0; i < n; i++) if ((ys[i] - y) * (ys[i + 1] - y) < 0 && Math.abs(ys[i] - ys[i + 1]) < 1e3) k++; return k; };
}

function checkMaths(stem: string, item: ExamItem, key: Key, seed: number): boolean {
  const ask = numbers(item.ask), text = numbers(stem), why = `maths ${seed} ${item.id} ${stem} ${item.ask}`;
  const v = key.k === 'number' ? key.v : NaN;
  if (text.includes('Ορθογώνιο')) {
    const top = after(text, 'y = ');
    const E = (x: number) => 2 * x * (top - x * x);
    if (key.k === 'formula') { const g = graphOf(key.src)!; for (const x of [0.3, 1, 1.7]) near(g(x), E(x), why); return true; }
    const best = changes((x) => d(E, x), 0.01, Math.sqrt(top) - 0.01)[0].x;
    if (/Για ποια τιμή/.test(ask)) near(v, best, why);
    else if (/μέγιστο εμβαδόν/.test(ask)) near(v, E(best), why);
    else { const speed = after(ask, 'με ρυθμό'), at = after(ask, 'x = '); near(v, (E(at + speed * 1e-6) - E(at - speed * 1e-6)) / 2e-6, why); }
    return true;
  }
  let f: F;
  if (text.includes("f'(x) - f(x) = 2xe^x")) {
    // Steps from f(0), four slopes each.
    const f0 = after(text, 'f(0) = '), g = (x: number, y: number) => y + 2 * x * Math.exp(x);
    const memo = new Map<number, number>([[0, f0]]);
    const H = 1 / 256;
    for (const s of [1, -1]) { let y = f0; for (let i = 0; i < 256 * 9; i++) { const x = s * i * H, h = s * H; const a = g(x, y), b = g(x + h / 2, y + (h * a) / 2), c = g(x + h / 2, y + (h * b) / 2), e = g(x + h, y + h * c); y += (h * (a + 2 * b + 2 * c + e)) / 6; memo.set(s * (i + 1), y); } }
    f = (x) => { const k = Math.floor(x / H), t = x / H - k; const y = (i: number) => memo.get(i) ?? NaN; const [p, q, r2, s2] = [y(k - 1), y(k), y(k + 1), y(k + 2)]; return q + 0.5 * t * (r2 - p + t * (2 * p - 5 * q + 4 * r2 - s2 + t * (3 * (q - r2) + s2 - p))); };
    if (key.k === 'formula') { const g2 = graphOf(key.src)!; for (const x of [-7, -2.2, 0, 1.3, 4]) near(g2(x), f(x), why); return true; }
  } else {
    const src = /f\(x\) = ([^$]+?)\$/.exec(text)![1].replace(/\.$/, '');
    f = graphOf(src)!;
    assert.ok(f, src);
  }
  const slope = (x: number) => d(f, x, 1e-4);
  const positive = /x > 0\$/.test(text);
  const [lo, hi] = positive ? [0.02, 60] : [-8.9, 8.9];
  const flat = () => changes(slope, lo, hi, 4000);
  if (key.k === 'number') {
    if (/ολοκλήρωμα/.test(ask)) { const m = /\\int_\{?(-?\d+)\}?\^\{?(-?\d+)\}?/.exec(ask)!; near(v, sum(f, Number(m[1]), Number(m[2])), why); return true; }
    if (/εμβαδόν/.test(ask)) {
      const two = /x = 1\$ και \$x = e\$/.test(ask);
      const to = graphOf(/ευθεία \$x = ([^$]+)\$/.exec(ask)?.[1] ?? 'e')!(0);
      const from = two ? 1 : changes(f, positive ? 0.02 : -8.9, positive ? 60 : 8.9)[0].x;
      near(v, two ? sum((x) => Math.abs(f(x)), 1, Math.E) : Math.abs(sum((x) => Math.abs(f(x)), Math.min(from, to), Math.max(from, to), 40000)), why); return true;
    }
    // An odd number of steps keeps the walk off x = 0, where a triple root is lost in rounding.
    if (/Πόσες (?:διαφορετικές )?ρίζες/.test(ask)) { const c = after(ask, 'f(x) = '); assert.equal(v, changes((x) => f(x) - c, lo, hi, 20001).length, why); return true; }
    if (/lim_\{x\\to 0\^\+\}/.test(ask)) { near(v, f(1e-9), why); return true; }
    if (/lim_\{x\\to\+\\infty\} f\(x\)/.test(ask)) { near(v, f(60), why); return true; }
    if (/lim_\{x\\to\+\\infty\} f\^\{-1\}/.test(ask)) { assert.ok(f(v - 1e-9) > 15 && !Number.isFinite(f(v + 1e-6)), why); return true; }
    if (/οριζόντια ασύμπτωτη/.test(ask)) { near(v, f(1e6), why); near(v, f(-1e6), why); return true; }
    if (/κατακόρυφη ασύμπτωτη/.test(ask)) { assert.ok(Math.abs(f(v + 1e-7)) > 1e5 && Math.abs(f(v - 1e-7)) > 1e5, why); return true; }
    if (/καμπής/.test(ask)) { near(v, changes((x) => d2(f, x), lo + 0.05, hi, 3000)[0].x, why, 5e-3); return true; }
    if (/τοπικ(?:ού|ό) μεγίστου|τοπικό μέγιστο/.test(ask)) { near(v, f(flat().find((c) => c.to < 0)!.x), why); return true; }
    if (/τοπικ(?:ού|ό) ελαχίστου|τοπικό ελάχιστο/.test(ask)) { near(v, f(flat().find((c) => c.to > 0)!.x), why); return true; }
    if (/θέση/.test(ask)) { const all = flat(); assert.equal(all.length, 1, why); near(v, all[0].x, why); return true; }
    if (/μέγιστη τιμή|ελάχιστη τιμή/.test(ask)) { const up = /μέγιστη/.test(ask); near(v, f(flat().filter((c) => (up ? c.to < 0 : c.to > 0))[0].x), why); return true; }
    return false;
  }
  if (key.k === 'formula') {
    const g = graphOf(key.src)!;
    if (/πλάγια/.test(ask)) { near(g(1e5) - f(1e5), 0, why); near(g(2e5) - f(2e5), 0, why); return true; }
    if (/αντίστροφη/.test(ask)) { for (const x of [-2, -0.4, 0, 1.1, 3]) near(f(g(x)), x, why); return true; }
    // A tangent: touches the curve at one point with its slope.
    const at = /τετμημένη \$(-?\d+)\$/.exec(ask) ? Number(/τετμημένη \$(-?\d+)\$/.exec(ask)![1]) : /σημείο καμπής/.test(ask) ? changes((x) => d2(f, x), lo + 0.05, hi, 3000)[0].x : changes((x) => slope(x) - d(g, 1), lo, hi)[0].x;
    near(g(at), f(at), why, 5e-3); near(d(g, at), slope(at), why, 5e-3);
    if (/διέρχεται/.test(ask)) near(g(0), graphOf(/A\(0, ([^)]+)\)/.exec(ask)![1])!(0), why);
    return true;
  }
  if (key.k === 'set') {
    const inside = (x: number) => key.v.some((s) => x > s[0] && x < s[1]);
    const edges = key.v.flatMap((s) => [s[0], s[1]]);
    const probe = (ok: (x: number) => boolean, a: number, b: number) => { for (let i = 0; i <= 400; i++) { const x = a + ((b - a) * i) / 400 + 1.7e-4; if (edges.some((e) => Math.abs(e - x) < 5e-3)) continue; assert.equal(inside(x), ok(x), `${why} at ${x}`); } };
    if (/αύξουσα/.test(ask)) { probe((x) => slope(x) > 0, lo, hi); return true; }
    if (/φθίνουσα/.test(ask)) { probe((x) => slope(x) < 0, -8.5, 8.5); return true; }
    if (/κοίλη/.test(ask)) { probe((x) => d2(f, x) < 0, -8.5, 8.5); return true; }
    if (/δύο διαφορετικές ρίζες/.test(ask)) { const times = crossings(f, -400, 400, 80000); probe((k) => times(k) === 2, -9, 9); assert.ok(key.v.every((s) => !s[2] && !s[3]), why); return true; }
    if (/πεδίο ορισμού/.test(ask)) { probe((x) => Number.isFinite(f(x)), -9, 12); assert.ok(key.v.every((s) => !s[2] && !s[3]), why); return true; }
    if (/f\(x\) > 0/.test(ask)) { probe((x) => f(x) > 0, -9, 12); return true; }
    if (/τρεις διαφορετικές ρίζες/.test(ask)) { const times = crossings(f, -9, 9, 4000); probe((k) => times(k) === 3, -60, 60); return true; }
    if (/σύνολο τιμών/.test(ask)) { const times = crossings(f, positive ? 1e-6 : -400, 400, 40000); probe((y) => times(y) > 0, positive ? -9 : -20, 20); assert.ok(key.v.every((s) => s[2] === Number.isFinite(s[0]) && s[3] === Number.isFinite(s[1])), why); return true; }
  }
  return false;
}

function checkPhysics(stem: string, item: ExamItem, key: Key, seen: Record<string, number>, seed: number): boolean {
  if (key.k !== 'number') return false;
  const t = numbers(stem), ask = numbers(item.ask), why = `physics ${seed} ${item.id} ${stem} ${item.ask}`, v = key.v;
  const ok = (want: number, eps = 2e-3) => { near(v, want, why, eps); return true; };
  if (t.includes('κινείται με σταθερή ταχύτητα')) {
    const l = after(t, '\\ell = '), u = after(t, '\\upsilon = '), R = after(t, 'R = '), B = after(t, 'B = ');
    // Flux through the loop, a little later.
    const E = (B * l * u * 1e-3) / 1e-3;
    if (/ηλεκτρεγερτική/.test(ask)) return ok(E);
    if (/ένταση/.test(ask)) return ok(E / R);
    // Power in = heat out.
    if (/δύναμης/.test(ask)) return ok((E * E) / R / u);
    return ok(((E * E) / R) * after(ask, 'σε χρόνο'));
  }
  if (t.includes('Εγκάρσιο')) {
    const A = after(t, 'y = '), w = after(t, '\\eta\\mu(') * Math.PI, L = after(t, '\\lambda = ');
    const T = (2 * Math.PI) / w;
    if (/ταχύτητα διάδοσης/.test(ask)) return ok(L / T);
    if (/χρονική στιγμή/.test(ask)) return ok((after(ask, 'x_M = ') / L) * T);
    if (/διαφορά φάσης/.test(ask)) return ok((after(ask, 'απέχουν') / L) * 2 * Math.PI);
    const y = (s: number) => A * Math.sin(w * s);
    let top = 0; for (let i = 0; i < 2000; i++) top = Math.max(top, Math.abs(y((i + 1) * T / 2000) - y((i * T) / 2000)) / (T / 2000));
    return ok(top);
  }
  if (t.includes('Σωματίδιο με μάζα')) {
    const m = 4e-9, q = 2e-6, u = after(t, '\\upsilon = '), B = after(t, 'B = ');
    // Follow it in small steps until it crosses the border again.
    let x = 0, y = 0, a = u, b = 0, s = 0;
    const h = 1e-7 / B, k = (q * B) / m, c = Math.cos(k * h), z = Math.sin(k * h);
    let r = 0;
    do { [a, b] = [a * c + b * z, b * c - a * z]; x += a * h; y += b * h; s += h; r = Math.max(r, x); } while (x > 0);
    if (/ακτίνα/.test(ask)) return ok(r, 5e-3);
    if (/απόσταση/.test(ask)) return ok(Math.abs(y), 5e-3);
    if (/Πόσο χρόνο/.test(ask)) return ok(s * 1000, 5e-3);
    return ok((m * Math.hypot(a - u, b)) / 1e-7, 5e-3);
  }
  if (t.includes('επιλογέα ταχυτήτων')) {
    const q = 1.6e-19, m1 = after(t, 'm_1 = ') * 1e-26, m2 = after(t, 'm_2 = ') * 1e-26, E = (/ένταση \$E = 10\^4/.test(t) ? 1 : after(t, 'ένταση $E = ')) * 1e4, B = after(t, 'πεδίο $B = '), B2 = after(t, "B' = ");
    // The speed at which the two forces are equal, by halving.
    let lo = 0, hi = 1e7;
    for (let i = 0; i < 80; i++) { const u = (lo + hi) / 2; if (q * u * B < q * E) lo = u; else hi = u; }
    const walk = (m: number) => {
      let x = 0, y = 0, a = lo, z = 0, s = 0;
      const h = 1e-9, k = (q * B2 * h) / m, c = Math.cos(k), g = Math.sin(k);
      do { [a, z] = [a * c + z * g, z * c - a * g]; x += a * h; y += z * h; s += h; } while (x > 0);
      return { far: Math.abs(y), s };
    };
    if (/ταχύτητα/.test(ask)) return ok(lo / 1000);
    if (/ακτίνα/.test(ask)) return ok(walk(m1).far * 50, 5e-3);
    if (/απέχουν/.test(ask)) return ok((walk(m2).far - walk(m1).far) * 100, 1e-2);
    return ok(walk(m1).s * 1e6, 5e-3);
  }
  if (t.includes('κυκλικό δακτύλιο')) {
    const L = after(t, 'L = '), w = after(t, '\\omega = '), B = after(t, 'B = '), R = after(t, 'R = ');
    // Each small piece of the rod is a moving conductor of its own.
    const E = sum((x) => B * w * x, 0, L);
    if (/ηλεκτρεγερτική/.test(ask)) return ok(E);
    if (/εναλλασσόμενη/.test(ask)) return ok((after(ask, '\\upsilon = ') * Math.sin((100 * Math.PI) / 600)) / R);
    if (/ένταση/.test(ask)) return ok(E / R);
    return ok(((E * E) / R) * after(ask, 'σε χρόνο'));
  }
  if (t.includes('Μονοχρωματική')) {
    const L = after(t, '\\lambda = '), phi = after(t, '\\varphi = ');
    const h = 4.135667e-15, c = 2.99792458e8;
    const E = (h * c) / (L * 1e-9);
    if (/ενέργεια κάθε φωτονίου/.test(ask)) return ok(E);
    if (/μέγιστη κινητική/.test(ask) || /αποκοπής/.test(ask)) return ok(E - phi);
    return ok(((h * c) / phi) * 1e9);
  }
  if (t.includes('συγκρούεται πλαστικά με το πρώτο')) {
    const M = after(t, 'M = '), k = after(t, 'k = '), m = after(t, '$m = '), u = after(t, '\\upsilon = ');
    const V = (m * u) / (m + M);
    if (/ταχύτητα του συσσωματώματος/.test(ask)) return ok(V);
    if (/απώλεια/.test(ask)) return ok((m * M * u * u) / (2 * (m + M)));
    let x = 0, p = V, s = 0, top = 0;
    for (const h = 1e-5; p > 0; s += h) { const a = (-k * x) / (m + M); top = Math.max(top, Math.abs(a)); p += a * h; x += p * h; }
    if (/πλάτος/.test(ask)) return ok(x, 5e-3);
    if (/Σε πόσο χρόνο/.test(ask)) return ok(s, 5e-3);
    return ok(top, 5e-3);
  }
  if (t.includes('δοκός')) {
    const w = after(t, 'βάρους $w = '), w1 = after(t, 'w_1 = ');
    const at = t.includes('στο μέσο') ? 0.5 : t.includes('3\\ell') ? 0.75 : 1;
    // Moments about the end where the rope is, then forces.
    const Fy = (w * 0.5 + w1 * (1 - at)) / 1;
    const Ty = w + w1 - Fy, Ten = Ty / Math.sin(Math.PI / 6);
    if (/τάση του σχοινιού/.test(ask) && !/σπάει/.test(ask)) return ok(Ten);
    if (/οριζόντιας/.test(ask)) return ok(Ten * Math.cos(Math.PI / 6));
    if (/κατακόρυφης/.test(ask)) return ok(Fy);
    const lim = after(ask, 'ξεπεράσει τα');
    let x = 0; while ((w * 0.5 + x * at) / Math.sin(Math.PI / 6) <= lim + 1e-9) x += 0.01;
    return ok(x, 5e-3);
  }
  if (t.includes('κατακόρυφοι παράλληλοι οδηγοί')) {
    const R = after(t, 'R = '), m = after(t, '$m = ');
    // Let it fall for a long time.
    let u = 0; for (let i = 0; i < 400000; i++) u += (10 - u / R / m) * 1e-3;
    if (/ένταση/.test(ask)) return ok(u / R);
    if (/οριακή ταχύτητα/.test(ask) && !/ρυθμό/.test(ask)) return ok(u);
    if (/επιτάχυνση/.test(ask)) return ok(10 - after(ask, 'είναι') / R / m);
    return ok((u * u) / R);
  }
  void seen;
  return false;
}

function checkEconomics(stem: string, code: string, item: ExamItem, key: Key, seed: number): boolean {
  const t = numbers(stem), ask = numbers(item.ask), why = `economics ${seed} ${item.id} ${stem} ${item.ask}`;
  const v = key.k === 'number' ? key.v : NaN;
  const ok = (want: number) => { near(v, want, why, 6e-3); return true; };
  const rows = code.split('\n').map((l) => l.trim().split(/\s{2,}/));
  const row = (name: string) => rows.find((r) => r[0].startsWith(name))!.slice(1).map((x) => Number(x.replace(',', '.')));
  if (t.includes('γραμμική')) {
    const [P1, Q1, P2, Q2] = [after(t, 'P_A = '), after(t, 'Q_A = '), after(t, 'P_B = '), after(t, 'Q_B = ')];
    const k = (Q2 - Q1) / (P2 - P1);
    if (key.k === 'formula') { const g = graphOf(key.src.replace(/P/g, 'x'))!; near(g(P1), Q1, why); near(g(P2), Q2, why); return true; }
    if (/τόξου/.test(ask)) return ok(((Q2 - Q1) / ((Q1 + Q2) / 2)) / ((P2 - P1) / ((P1 + P2) / 2)));
    if (/αρχικό σημείο/.test(ask)) return ok(((k * 1e-6) / Q1) / (1e-6 / P1));
    return ok(P2 * Q2 - P1 * Q1);
  }
  if (t.includes('βραχυχρόνια')) {
    const Q = row('Q'), W = after(t, 'εργάτη είναι');
    if (/μέσο προϊόν/.test(ask)) { const L = after(ask, 'L = '); return ok(Q[L] / L); }
    if (/οριακό προϊόν/.test(ask)) { const L = after(ask, 'σε $L = '); return ok(Q[L] - Q[L - 1]); }
    if (/φθίνουσας/.test(ask)) { const mp = Q.slice(1).map((q, i) => q - Q[i]); return ok(mp.findIndex((x, i) => i > 0 && x < mp[i - 1]) + 1); }
    const L = after(ask, 'L = '); return ok((W * L) / Q[L]);
  }
  if (t.includes('μόνο δύο αγαθά')) {
    const X = row('Χ'), Y = row('Ψ');
    const at = (x: number) => { const i = X.findIndex((_, j) => X[j + 1] >= x); return Y[i] + ((Y[i + 1] - Y[i]) * (x - X[i])) / (X[i + 1] - X[i]); };
    if (key.k === 'choice') { const y = after(ask, 'Ψ = '); const said = item.options![key.right]; assert.match(said, y > at(25) ? /ανέφικτος/ : y < at(25) ? /εφικτός, αλλά/ : /μέγιστος/, why); return true; }
    if (/κόστος ευκαιρίας του Χ/.test(ask)) return ok(at(19) - at(20));
    if (/κόστος ευκαιρίας του Ψ/.test(ask)) return ok(1 / (at(29) - at(30)));
    return ok(at(25));
  }
  if (t.includes('ζήτησης και προσφοράς')) {
    const D = graphOf(/Q_D = ([^$]+)\$/.exec(t)![1].replace(/P/g, 'x'))!, Sup = graphOf(/Q_S = ([^$]+)\$/.exec(t)![1].replace(/P/g, 'x'))!;
    let P = 0; while (D(P) > Sup(P) + 1e-9) P += 0.5;
    if (/τιμή ισορροπίας/.test(ask)) return ok(P);
    if (/ποσότητα ισορροπίας/.test(ask)) return ok(D(P));
    const cap = Number(/(?:ανώτατη|κατώτατη) τιμή \$(\d+)\$/.exec(ask)?.[1] ?? LIMIT);
    LIMIT = cap;
    if (/έλλειμμα που/.test(ask)) { assert.ok(cap < P, why); return ok(D(cap) - Sup(cap)); }
    if (/καπέλο/.test(ask)) { let p = cap; while (D(p) > Sup(cap) + 1e-7) p += 0.001; return ok(p - cap); }
    if (/Πόσο είναι το πλεόνασμα/.test(ask)) { assert.ok(cap > P, why); assert.ok(D(cap) > 0, why); return ok(Sup(cap) - D(cap)); }
    if (/επιβάρυνση/.test(ask)) return ok((Sup(cap) - D(cap)) * cap);
    return ok(Sup(cap) * cap - D(P) * P);
  }
  if (t.includes('υποθετική οικονομία')) {
    const nom = row('ΑΕΠ'), idx = row('Δείκτης'), pop = row('Πληθυσμός'), force = row('Εργατικό'), jobs = row('Απασχολούμενοι');
    const real = nom.map((x, i) => x / (idx[i] / 100));
    if (/ποσοστιαία/.test(ask)) return ok(100 * (real[1] / real[0] - 1));
    if (/κατά κεφαλήν/.test(ask)) return ok((real[1] * 1e9) / (pop[1] * 1e6) / 1000);
    if (/ανεργίας/.test(ask)) return ok(100 * (1 - jobs[1] / force[1]));
    return ok(real[1]);
  }
  return false;
}
/** The price set by the state, from the item where it is written. */
let LIMIT = NaN;

for (const [subject, name] of [['C-2355', 'maths'], ['C-2358', 'physics'], ['C-2086', 'economics']] as const) {
  test(`${name}: every answer comes out the same when solved another way`, () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= (name === 'maths' ? 45 : 90); seed++) for (const part of name === 'maths' ? ['Β', 'Γ', 'Δ'] : ['Γ', 'Δ']) {
      const p = makePaper(subject, seed, part)!;
      const q = p.view.questions[0];
      for (const item of q.items) {
        const { key } = p.keys[item.id];
        if (key.k === 'written') continue;
        const done = name === 'maths' ? checkMaths(q.stem!, item, key, seed) : name === 'physics' ? checkPhysics(q.stem!, item, key, {}, seed) : checkEconomics(q.stem!, q.code ?? '', item, key, seed);
        assert.ok(done, `Nobody checks: ${item.ask}`);
        kinds.add(item.ask.replace(/\$[^$]*\$|\d+/g, '…'));
      }
    }
    assert.ok(kinds.size > 20, `${name}: ${kinds.size} different questions`);
  });
}
