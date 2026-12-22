import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGlossa, runGlossa, stateAt } from '../shared/lab/glossa';
import { lintGlossa } from '../shared/lab/glossaLint';
import { GLOSSA_TASKS, glossaTask } from '../shared/lab/glossaTasks';
import { judgeCases, judgeGlossa, judgeSecrets } from '../server/lab/glossaJudge';

/** The answers again, written apart from the ΓΛΩΣΣΑ solutions and without its interpreter. */
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const ORACLE: Record<string, (x: string[]) => Array<string | number>> = {
  vat: ([p, n]) => [Number(p) * Number(n) * 1.24],
  clock: ([s]) => [Math.floor(+s / 3600), Math.floor((+s % 3600) / 60), +s % 60],
  pass: ([a, b]) => [+a + +b >= 20 ? 'ΠΕΡΝΑ' : 'ΔΕΝ ΠΕΡΝΑ'],
  water: ([x]) => [0.5 * Math.min(+x, 10) + 0.8 * Math.max(0, Math.min(+x, 30) - 10) + 1.2 * Math.max(0, +x - 30)],
  season: ([m]) => [+m < 1 || +m > 12 ? 'ΛΑΘΟΣ' : ['ΧΕΙΜΩΝΑΣ', 'ΑΝΟΙΞΗ', 'ΚΑΛΟΚΑΙΡΙ', 'ΦΘΙΝΟΠΩΡΟ'][Math.floor((+m % 12) / 3)]],
  mean: (x) => { const v = x.slice(0, -1).map(Number); return v.length ? [v.length, v.reduce((a, b) => a + b) / v.length] : ['ΚΑΝΕΝΑΣ']; },
  digits: ([n]) => [[...n].reduce((a, d) => a + Number(d), 0)],
  valid: (x) => [Number(x[x.length - 1]), x.length - 1],
  rewrite: ([a, b]) => { const v: number[] = []; for (let i = +b; i >= +a; i -= 2) v.push(i); return [...v, v.reduce((p, q) => p + q, 0)]; },
  max: (x) => { const v = x.map(Number); const m = Math.max(...v); return [m, v.indexOf(m) + 1]; },
  above: (x) => { const v = x.map(Number); const m = v.reduce((a, b) => a + b) / 7; return [m, v.filter((t) => t > m + 1e-9).length]; },
  find: (x) => { const i = x.slice(0, 6).indexOf(x[6]); return [i < 0 ? 'ΔΕΝ ΥΠΑΡΧΕΙ' : i + 1]; },
  sort: (x) => x.map(Number).sort((a, b) => b - a),
  names: (x) => { let best = 0; for (let i = 1; i < 5; i++) if (+x[2 * i + 1] > +x[2 * best + 1]) best = i; return [x[2 * best]]; },
  rows: (x) => { const s = [0, 1, 2].map((r) => x.slice(4 * r, 4 * r + 4).reduce((a, b) => a + Number(b), 0)); return [...s, s.indexOf(Math.max(...s)) + 1]; },
  stack: (x) => { const s: number[] = []; const out: Array<string | number> = []; for (const v of x.map(Number)) { if (v > 0) s.push(v); else if (v < 0) out.push(s.pop() ?? 'ΑΔΕΙΑ'); } return out; },
  gcd: ([a, b]) => [gcd(+a, +b)],
  minmax: (x) => [Math.min(...x.map(Number)), Math.max(...x.map(Number))],
};

const same = (a: string, b: string | number) => (typeof b === 'number' ? Math.abs(Number(a) - b) < 1e-6 : a === b);

test('every exercise: our solution gives the answer worked out apart from it, on hundreds of values', () => {
  assert.deepEqual(Object.keys(judgeSecrets).sort(), GLOSSA_TASKS.map((t) => t.id).sort());
  for (const t of GLOSSA_TASKS) {
    for (let seed = 1; seed <= 25; seed++) {
      for (const one of judgeCases(t.id, seed)) {
        const r = runGlossa(judgeSecrets[t.id].solution, one.input);
        assert.equal(r.error, undefined, `${t.id}: ${r.error?.message}`);
        assert.equal(r.taken, one.input.length, `${t.id} reads everything`);
        const wrote = r.written.flat().map((p) => p.v);
        const right = ORACLE[t.id](one.input);
        assert.ok(wrote.length === right.length && right.every((x, i) => same(wrote[i], x)), `${t.id} ${one.input}: ${wrote} ≠ ${right}`);
      }
    }
    const mark = judgeGlossa(t.id, judgeSecrets[t.id].solution, 7)!;
    assert.ok(mark.ok && mark.passed === mark.total, `${t.id}: ${JSON.stringify(mark.problem)}`);
    // The example on the page is what the solution writes.
    const shown = runGlossa(judgeSecrets[t.id].solution, t.sample.input).written.flat().map((p) => p.v);
    const said = t.sample.output.flatMap((l) => (/^[\d. -]+$/.test(l) ? l.split(' ').map(Number) : [l]));
    assert.ok(shown.length === said.length && said.every((x, i) => same(shown[i], x)), `${t.id}: ${shown} / ${said}`);
    // An empty start is not a right answer.
    assert.equal(judgeGlossa(t.id, t.starter, 7)!.ok, false, `${t.id}: starter`);
  }
});

const prog = (vars: string, body: string) => `ΠΡΟΓΡΑΜΜΑ Δ\nΜΕΤΑΒΛΗΤΕΣ\n${vars}\nΑΡΧΗ\n${body}\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;

test('marking: decoration does not matter, wrong answers do', () => {
  // Words in front, other names, other ways to the same thing.
  assert.ok(judgeGlossa('mean', prog('ΠΡΑΓΜΑΤΙΚΕΣ: α, Σ\nΑΚΕΡΑΙΕΣ: κ', "Σ <- 0\nκ <- 0\nΔΙΑΒΑΣΕ α\nΟΣΟ α > 0 ΕΠΑΝΑΛΑΒΕ\nΣ <- Σ + α\nκ <- κ + 1\nΔΙΑΒΑΣΕ α\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΑΝ κ > 0 ΤΟΤΕ\nΓΡΑΨΕ 'Πλήθος:', κ\nΓΡΑΨΕ 'Μέσος όρος:', Σ/κ\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'Κανένας'\nΤΕΛΟΣ_ΑΝ"))!.ok);
  // The message in a variable.
  assert.ok(judgeGlossa('pass', prog('ΠΡΑΓΜΑΤΙΚΕΣ: α, β\nΧΑΡΑΚΤΗΡΕΣ: μ', "ΔΙΑΒΑΣΕ α, β\nμ <- 'ΔΕΝ ΠΕΡΝΑ'\nΑΝ α + β >= 20 ΤΟΤΕ\nμ <- 'ΠΕΡΝΑ'\nΤΕΛΟΣ_ΑΝ\nΓΡΑΨΕ μ"))!.ok);

  // > in place of >=: only the hidden boundary shows it.
  const edge = judgeGlossa('pass', prog('ΠΡΑΓΜΑΤΙΚΕΣ: α, β', "ΔΙΑΒΑΣΕ α, β\nΑΝ (α + β) / 2 > 10 ΤΟΤΕ\nΓΡΑΨΕ 'ΠΕΡΝΑ'\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'ΔΕΝ ΠΕΡΝΑ'\nΤΕΛΟΣ_ΑΝ"))!;
  assert.equal(edge.ok, false);
  assert.equal(edge.problem?.kind, 'wrong');
  assert.equal(edge.problem?.note?.en, 'an average of exactly 10');
  assert.equal(edge.problem?.expected, undefined, 'hidden values stay hidden');

  // The example's answer written down.
  const cheat = judgeGlossa('max', prog('ΑΚΕΡΑΙΕΣ: Α[8]', 'Α[1] <- 9\nΓΡΑΨΕ Α[1], 2'))!;
  assert.equal(cheat.cases[0].ok, true);
  assert.equal(cheat.ok, false);
  assert.equal(cheat.problem?.unread, 8);

  // Largest starting from 0 fails on negatives.
  const zero = judgeGlossa('max', prog('ΑΚΕΡΑΙΕΣ: Α[8], i, μ, θ', 'μ <- 0\nθ <- 1\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 8\nΔΙΑΒΑΣΕ Α[i]\nΑΝ Α[i] > μ ΤΟΤΕ\nμ <- Α[i]\nθ <- i\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ μ, θ'))!;
  assert.equal(zero.problem?.note?.en, 'all negative');

  const kind = (id: string, src: string) => judgeGlossa(id, src)!.problem?.kind;
  assert.equal(kind('digits', prog('ΑΚΕΡΑΙΕΣ: ν, σ', 'ΔΙΑΒΑΣΕ ν\nσ <- 0\nΟΣΟ ν > 0 ΕΠΑΝΑΛΑΒΕ\nσ <- σ + ν MOD 10\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ σ')), 'endless');
  assert.equal(kind('digits', prog('ΑΚΕΡΑΙΕΣ: ν, σ', 'ΔΙΑΒΑΣΕ ν, σ\nΓΡΑΨΕ σ')), 'input');
  assert.equal(kind('digits', prog('ΑΚΕΡΑΙΕΣ: ν', 'ΔΙΑΒΑΣΕ ν')), 'missing');
  assert.equal(kind('digits', prog('ΑΚΕΡΑΙΕΣ: ν, σ', 'ΔΙΑΒΑΣΕ ν\nσ <- 0\nΟΣΟ ν > 0 ΕΠΑΝΑΛΑΒΕ\nσ <- σ + ν MOD 10\nν <- ν DIV 10\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ σ, ν')), 'extra');
  assert.equal(kind('digits', prog('ΑΚΕΡΑΙΕΣ: ν', 'ΔΙΑΒΑΣΕ χ')), 'runtime');
  assert.equal(kind('digits', 'ΠΡΟΓΡΑΜΜΑ Δ\nΑΡΧΗ\nΟΣΟ'), 'syntax');
  // Right answers in a way the question rules out.
  assert.equal(kind('rewrite', glossaTask('rewrite')!.starter), 'must');
  assert.equal(kind('gcd', prog('ΑΚΕΡΑΙΕΣ: α, β, υ', 'ΔΙΑΒΑΣΕ α, β\nΟΣΟ β <> 0 ΕΠΑΝΑΛΑΒΕ\nυ <- α MOD β\nα <- β\nβ <- υ\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΓΡΑΨΕ α')), 'must');
  assert.equal(judgeGlossa('nothing', 'x'), null);
  assert.equal(judgeGlossa('__proto__', 'x'), null);
});

test('marking stays quick, whatever is sent', () => {
  const t = Date.now();
  judgeGlossa('digits', prog('ΑΚΕΡΑΙΕΣ: ν, σ', 'σ <- 0\nΟΣΟ σ = 0 ΕΠΑΝΑΛΑΒΕ\nν <- 1\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ'));
  judgeGlossa('digits', prog('ΑΚΕΡΑΙΕΣ: ν', `ν <- ${'('.repeat(2400)}1${')'.repeat(2400)}`));
  judgeGlossa('digits', `${prog('ΑΚΕΡΑΙΕΣ: ν', 'ν <- Φ(1)')}\nΣΥΝΑΡΤΗΣΗ Φ(χ): ΑΚΕΡΑΙΑ\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: χ\nΑΡΧΗ\nΦ <- Φ(χ) + Φ(χ)\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ`);
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});

test('going through a run: what each command did, and the variables of whatever is running', () => {
  const src = `ΠΡΟΓΡΑΜΜΑ Δ
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: ν, δ
ΑΡΧΗ
  ν <- 3
  ΟΣΟ ν > 2 ΕΠΑΝΑΛΑΒΕ
    ν <- ν - 1
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΚΑΛΕΣΕ Διπλό(ν, δ)
  ΓΡΑΨΕ δ
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ

ΔΙΑΔΙΚΑΣΙΑ Διπλό(χ, ψ)
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: χ, ψ
ΑΡΧΗ
  ψ <- 2 * χ
ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`;
  const r = runGlossa(src);
  assert.deepEqual(r.events.map((e) => e.line), [5, 6, 7, 6, 9, 13, 17, 9, 10]);
  assert.deepEqual(r.events.filter((e) => e.test !== undefined).map((e) => e.test), [true, false]);
  assert.deepEqual(stateAt(r.events, 3).vars, [['Ν', '2']]);
  const inside = stateAt(r.events, 7);
  assert.equal(inside.unit, 'Διπλό');
  assert.deepEqual(inside.vars, [['Χ', '2'], ['Ψ', '4']]);
  const after = stateAt(r.events, 8);
  assert.equal(after.unit, 'Δ');
  assert.deepEqual(after.vars, [['Ν', '2'], ['Δ', '4']]);
  assert.equal(r.events[8].out, 1);
  // The condition of ΜΕΧΡΙΣ_ΟΤΟΥ belongs to its own line.
  assert.deepEqual(runGlossa(prog('ΑΚΕΡΑΙΕΣ: ν', 'ν <- 0\nΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ\nν <- ν + 1\nΜΕΧΡΙΣ_ΟΤΟΥ ν = 2')).events.map((e) => e.line), [5, 6, 7, 8, 7, 8]);
});

test('letters that look the same are the same name', () => {
  assert.deepEqual(runGlossa(prog('ΑΚΕΡΑΙΕΣ: A', 'Α <- 5\nΓΡΑΨΕ A_M(3.7), Α')).output, ['3 5']);
  assert.match(runGlossa(prog('ΑΚΕΡΑΙΕΣ: Α, α', 'Α <- 1')).error!.message, /δύο φορές/);
});

test('mistakes seen by reading', () => {
  const seen = (src: string) => lintGlossa(parseGlossa(src)).map((w) => `${w.line} ${w.kind} ${w.name}`);
  assert.deepEqual(seen(prog('ΑΚΕΡΑΙΕΣ: ν, κ', 'ν <- 1\nΑΝ ν > 5 ΤΟΤΕ\nχ <- 2\nΤΕΛΟΣ_ΑΝ')), ['3 unused Κ', '7 undeclared Χ']);
  assert.deepEqual(seen(prog('ΑΚΕΡΑΙΕΣ: ν, σ', 'ν <- 1\nσ <- 0\nΟΣΟ ν < 5 ΕΠΑΝΑΛΑΒΕ\nσ <- σ + 1\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ')), ['7 stuck Ν']);
  assert.deepEqual(seen(prog('ΑΚΕΡΑΙΕΣ: i, μ', 'ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 3\ni <- i + 1\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nμ <- i / 2')), ['6 counter Ι', '8 integer Μ']);
  assert.deepEqual(seen(`${prog('ΑΚΕΡΑΙΕΣ: ν', 'ν <- Φ(1)')}\nΣΥΝΑΡΤΗΣΗ Φ(χ): ΑΚΕΡΑΙΑ\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: χ\nΑΡΧΗ\nΓΡΑΨΕ χ\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ`), ['7 result Φ', '11 io ΓΡΑΨΕ']);
  // Nothing to say about a correct program.
  for (const t of GLOSSA_TASKS) assert.deepEqual(seen(judgeSecrets[t.id].solution), [], t.id);
});
