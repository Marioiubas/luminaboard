/** Computer science questions whose answers we work out ourselves: checked again another way. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runGlossa } from '../shared/lab/glossa';
import { BUGS, INFORMATICS_SINGLES, comesOut } from '../server/exam/informatics';
import { Rand } from '../server/exam/kit';

const singles = (at: string) => INFORMATICS_SINGLES.filter((s) => s.at === at);
const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

test('a program with an error does what the answer says, and the corrected one does what was meant', () => {
  assert.equal(BUGS.length, 4);
  for (const b of BUGS) for (const s of seeds) {
    const { at, code, fixed, items } = b.make(new Rand(s)), key = items[0].key;
    assert.ok(key.k === 'number');
    assert.notEqual(code, fixed);
    const bad = runGlossa(code), good = runGlossa(fixed);
    assert.equal(good.error, undefined, `${at} ${s}: ${good.error}`);
    const want = Number(good.output.join(' ').trim()), ask = items[0].item.ask;
    if (at.endsWith('5.2.3')) {
      assert.ok(bad.error, 'it leaves the array');
      const A = [...code.matchAll(/Α\[\d+\] <- (\d+)/g)].map((m) => Number(m[1]));
      assert.equal(key.v, A.length);
      assert.equal(want, A.filter((x, i) => i && x > A[i - 1]).length);
      continue;
    }
    assert.equal(bad.error, undefined);
    assert.equal(Number(bad.output.join(' ').trim()), key.v, `${at} ${s}`);
    assert.notEqual(key.v, want);
    if (at.endsWith('5.2.1')) assert.equal(want, Number(/κοστίζει (\d+) €/.exec(ask)![1]));
    if (at.endsWith('5.2.2')) assert.equal(want, /γινόμενο ([\d· ]+),/.exec(ask)![1].split('·').reduce((p, x) => p * Number(x), 1));
    if (at.endsWith('5.2.4')) assert.equal(want, 50 - Number(/τιμή <- (\d+)/.exec(code)![1]));
  }
});

test('which orders can leave a stack', () => {
  // Every order of pushes and pops, tried one by one.
  const seen = new Set<string>();
  const go = (next: number, stack: number[], out: number[]) => {
    if (out.length === 4) { seen.add(out.join()); return; }
    if (next <= 4) go(next + 1, [...stack, next], out);
    if (stack.length) go(next, stack.slice(0, -1), [...out, stack[stack.length - 1]]);
  };
  go(1, [], []);
  assert.equal(seen.size, 14);
  for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) for (let c = 1; c <= 4; c++) for (let d = 1; d <= 4; d++) if (new Set([a, b, c, d]).size === 4) assert.equal(comesOut([a, b, c, d]), seen.has([a, b, c, d].join()));
});

test('choices about expressions agree with the interpreter', () => {
  const run = (body: string[]) => runGlossa(['ΠΡΟΓΡΑΜΜΑ Έλεγχος', 'ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: α, β, χ', 'ΑΡΧΗ', ...body, 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'].join('\n'));
  const said = (body: string[]) => { const r = run(body); assert.equal(r.error, undefined, String(r.error)); return r.output.join(' ').trim(); };
  for (const s of seeds) {
    for (const at of ['2411/8.1', '2411/2.4.1', '2455/3.1.2']) {
      const m = singles(at)[0].make(new Rand(s)).items[0];
      assert.ok(m.key.k === 'choice');
      const { ask, options } = m.item, right = m.key.right;
      options!.forEach((o, i) => {
        let is: boolean;
        if (at.endsWith('8.1')) is = said([`  ΑΝ ${o} ΤΟΤΕ`, '    ΓΡΑΨΕ 1', '  ΑΛΛΙΩΣ', '    ΓΡΑΨΕ 0', '  ΤΕΛΟΣ_ΑΝ']) === '1';
        else if (at.endsWith('2.4.1')) is = said([.../εντολές: (.+?)\. Ποιες/.exec(ask)![1].split(', '), 'ΓΡΑΨΕ α, β']).split(/\s+/).join() === [...o.matchAll(/-?\d+/g)].map(String).join();
        else {
          const arms = /σειρά: (.+), ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ/.exec(ask)![1].split(/, (?=ΠΕΡΙΠΤΩΣΗ)/);
          is = said([`  χ <- ${o}`, '  ΕΠΙΛΕΞΕ χ', ...arms.flatMap((x) => [`    ${x}`, '      ΓΡΑΨΕ 0']), '    ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ', '      ΓΡΑΨΕ 1', '  ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ']) === '1';
        }
        assert.equal(is, i === right, `${at} ${s}: ${ask} ${o}`);
      });
    }
  }
});

test('the queue’s pointers and the boundary values', () => {
  for (const s of seeds) {
    const [where, left] = singles('2455/1.2.2')[0].make(new Rand(s)).items;
    // A plain list, counting only how many went in since it was last empty.
    let line: number[] = [], came = 0;
    for (const m of where.item.ask.split('σειρά:')[1].matchAll(/εισαγωγή του (\d+)|εξαγωγή/g)) {
      if (m[1]) { line.push(Number(m[1])); came++; } else { line = line.slice(1); if (!line.length) came = 0; }
    }
    assert.deepEqual(where.key, { k: 'numbers', v: [came - line.length + 1, came] });
    assert.deepEqual(left.key, { k: 'numbers', v: line });

    for (const [at, count] of [['2455/5.2.5', 6], ['2455/5.3', 8]] as const) {
      const { item, key } = singles(at).map((x) => x.make(new Rand(s)).items[0]).find((x) => x.item.kind === 'numbers')!;
      assert.ok(key.k === 'numbers' && key.v.length === count);
      const nums = [...item.ask.matchAll(/\d+/g)].map((m) => Number(m[0]));
      const kind = (x: number) => (at.endsWith('5.3') ? (x < 1 || x > nums[1] ? 'bad' : x <= nums[2] ? 'a' : x <= nums[4] ? 'b' : 'c') : x < nums[0] || x > nums[1] ? 'bad' : x >= nums[2] ? 'a' : 'b');
      const want: number[] = [];
      for (let x = -3; x < 130; x++) if (kind(x) !== kind(x + 1)) want.push(x, x + 1);
      assert.deepEqual(key.v, want, item.ask);
    }
  }
});

test('what the statements say about ΓΛΩΣΣΑ is what our interpreter does', () => {
  const program = (declare: string[], body: string[], after: string[] = []) => runGlossa(['ΠΡΟΓΡΑΜΜΑ Έλεγχος', ...declare, 'ΑΡΧΗ', ...body, 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ', ...after].join('\n'));
  const vars = ['ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: α, β, χ, μ, ΒΑΘ[10]', '  ΠΡΑΓΜΑΤΙΚΕΣ: π', '  ΧΑΡΑΚΤΗΡΕΣ: κ'];
  const out = (body: string[], after?: string[]) => { const r = program(vars, body, after); assert.equal(r.error, undefined, `${body.join('; ')}: ${r.error}`); return r.output.join(' ').trim(); };
  const fails = (body: string[], after?: string[]) => assert.ok(program(vars, body, after).error, body.join('; '));
  // Names, constants, comments.
  assert.equal(program(['ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: Βαθμός_2'], ['Βαθμός_2 <- 3', 'ΓΡΑΨΕ Βαθμός_2 ! σχόλιο']).output.join('').trim(), '3');
  for (const name of ['2ος_Βαθμός', 'ΤΕΛΟΣ_ΑΝ']) assert.ok(program(['ΜΕΤΑΒΛΗΤΕΣ', `  ΑΚΕΡΑΙΕΣ: ${name}`], ['ΓΡΑΨΕ 1']).error, name);
  assert.match(JSON.stringify(program(['ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: mod'], ['ΓΡΑΨΕ 1']).error), /δεσμευμένη λέξη/);
  // Good names that look like words of the language.
  assert.equal(program(['ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: τέλος, αρχικό, Ε, βήμα'], ['τέλος <- 3', 'Ε <- 2', 'βήμα <- 1', 'αρχικό <- 4', 'ΓΡΑΨΕ τέλος, Ε, βήμα, αρχικό']).output.join(' ').trim().replace(/\s+/g, ' '), '3 2 1 4');
  assert.ok(program(['ΣΤΑΘΕΡΕΣ', '  Ν = 5'], ['Ν <- 6']).error);
  fails(["χ <- 'δέκα'"]);
  fails(['χ <- 2 ** 3']);
  // Expressions.
  assert.equal(out(['ΓΡΑΨΕ Α_Μ(7.9), Τ_Ρ(9), 10 - 4 + 3, 10 - 4 - 3']).replace(/\s+/g, ' '), '7 3 9 3');
  assert.equal(out(['χ <- 4', 'χ <- χ + 1', 'ΓΡΑΨΕ χ']), '5');
  assert.equal(out(['χ <- 4', "ΓΡΑΨΕ 'χ'"]), 'χ');
  assert.equal(Number(out(['α <- 4', 'β <- 6', 'π <- α + β / 2', 'ΓΡΑΨΕ π']).replace(',', '.')), 7);
  // What stops a program.
  assert.equal(out(['χ <- 3', 'ΒΑΘ[2 * χ] <- 8', 'ΓΡΑΨΕ ΒΑΘ[6]']), '8');
  fails(['ΒΑΘ[11] <- 0']);
  fails(['χ <- -4', 'ΓΡΑΨΕ Τ_Ρ(χ)']);
  fails(['χ <- 0', 'ΓΡΑΨΕ 5 DIV χ']);
  fails(['χ <- χ + 1']);
  fails(['χ <- 1', 'ΑΝ χ > 0', '  ΓΡΑΨΕ 1', 'ΤΕΛΟΣ_ΑΝ']);
  fails(['χ <- 1', 'ΑΝ χ > 0 ΤΟΤΕ', '  ΓΡΑΨΕ 1']);
  // Choices.
  assert.equal(out(['χ <- 5', 'ΕΠΙΛΕΞΕ χ', '  ΠΕΡΙΠΤΩΣΗ 1..5', '    ΓΡΑΨΕ 1', '  ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ', '    ΓΡΑΨΕ 0', 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ']), '1');
  assert.equal(out(["κ <- 'Α'", 'ΕΠΙΛΕΞΕ κ', "  ΠΕΡΙΠΤΩΣΗ 'Α'", '    ΓΡΑΨΕ 1', '  ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ', '    ΓΡΑΨΕ 0', 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ']), '1');
  // Subprograms.
  const twice = ['ΣΥΝΑΡΤΗΣΗ Διπλό(ν): ΑΚΕΡΑΙΑ', 'ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: ν, μ', 'ΑΡΧΗ', '  μ <- 100', '  Διπλό <- 2 * ν', 'ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ'];
  assert.equal(out(['μ <- 1', 'χ <- Διπλό(4) + Διπλό(5)', 'ΓΡΑΨΕ μ, χ'], twice).replace(/\s+/g, ' '), '1 18');
  const both = ['ΔΙΑΔΙΚΑΣΙΑ Πράξεις(ν, δ, τ)', 'ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: ν, δ, τ', 'ΑΡΧΗ', '  δ <- 2 * ν', '  τ <- 3 * ν', 'ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ'];
  assert.equal(out(['χ <- 5', 'ΚΑΛΕΣΕ Πράξεις(χ, α, β)', 'ΓΡΑΨΕ α, β'], both).replace(/\s+/g, ' '), '10 15');
  fails(['χ <- 5', 'ΚΑΛΕΣΕ Πράξεις(χ, α)'], both);
  assert.equal(comesOut([3, 1, 2]), false);
});

test('the rest of what the statements say about ΓΛΩΣΣΑ', () => {
  const vars = ['ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: α, β, χ, Σ, ΒΑΘ[10], Δ[3, 4]', '  ΧΑΡΑΚΤΗΡΕΣ: κ', '  ΛΟΓΙΚΕΣ: λ'];
  const run = (body: string[], after: string[] = [], declare = vars) => runGlossa(['ΠΡΟΓΡΑΜΜΑ Έλεγχος', ...declare, 'ΑΡΧΗ', ...body, 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ', ...after].join('\n'));
  const is = (want: string, body: string[], after?: string[]) => { const r = run(body, after); assert.equal(r.error, undefined, `${body.join('; ')}: ${r.error}`); assert.equal(r.output.join(' ').trim().replace(/\s+/g, ' '), want, body.join('; ')); };
  const choose = (x: string, arm: string, other = ['  ΠΕΡΙΠΤΩΣΗ ΑΛΛΙΩΣ', '    ΓΡΑΨΕ 0']) => [`χ <- ${x}`, 'ΕΠΙΛΕΞΕ χ', `  ΠΕΡΙΠΤΩΣΗ ${arm}`, '    ΓΡΑΨΕ 1', ...other, 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ'];
  // Names, types and constants.
  assert.equal(run(['max <- 3', 'ΓΡΑΨΕ max'], [], ['ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: max']).output.join('').trim(), '3');
  is('-980', ['χ <- -980', 'ΓΡΑΨΕ χ']);
  is('1', ['λ <- ΑΛΗΘΗΣ', 'ΑΝ λ ΤΟΤΕ', '  ΓΡΑΨΕ 1', 'ΤΕΛΟΣ_ΑΝ']);
  assert.match(String(run(["λ <- 'ΑΛΗΘΗΣ'"]).error?.message), /τιμή 'ΑΛΗΘΗΣ'/, 'the message shows that it is text');
  assert.ok(run(['ΣΤΑΘΕΡΕΣ', '  ΦΠΑ = 0.24', 'ΓΡΑΨΕ ΦΠΑ']).error);
  // Expressions and assignments.
  is('0 3 5 5 9 20 18', ['α <- 8', 'ΓΡΑΨΕ α MOD 2, 7 DIV 2, Α_Τ(5), Α_Τ(-5), Α_Μ(9.99), (2 + 3) * 4, 12 / 2 * 3']);
  is('7', ['χ <- 4', 'χ <- 7', 'ΓΡΑΨΕ χ']);
  is('2 2', ['α <- 1', 'β <- 2', 'α <- β', 'β <- α', 'ΓΡΑΨΕ α, β']);
  is('Άθροισμα: 5', ['Σ <- 5', "ΓΡΑΨΕ 'Άθροισμα:', Σ"]);
  assert.ok(run(['χ <- 1', 'ΔΙΑΒΑΣΕ χ + 1']).error);
  for (const x of [4, 5, 6]) is('1', [`χ <- ${x}`, 'ΑΝ (ΟΧΙ (χ > 5)) = (χ <= 5) ΤΟΤΕ', '  ΓΡΑΨΕ 1', 'ΤΕΛΟΣ_ΑΝ']);
  is('1', ['χ <- 20', 'ΑΝ (χ > 3) Ή (χ < 10) ΤΟΤΕ', '  ΓΡΑΨΕ 1', 'ΤΕΛΟΣ_ΑΝ']);
  // Choices.
  is('3', ['χ <- 9', 'ΑΝ χ < 3 ΤΟΤΕ', '  ΓΡΑΨΕ 1', 'ΑΛΛΙΩΣ_ΑΝ χ < 6 ΤΟΤΕ', '  ΓΡΑΨΕ 2', 'ΑΛΛΙΩΣ_ΑΝ χ < 12 ΤΟΤΕ', '  ΓΡΑΨΕ 3', 'ΤΕΛΟΣ_ΑΝ']);
  is('1', choose('1', '12, 1, 2'));
  is('0', choose('10', '> 10'));
  is('7', [...choose('9', '1', []), 'ΓΡΑΨΕ 7']);
  is('1 7', [...choose('3', '1..5', ['  ΠΕΡΙΠΤΩΣΗ 3', '    ΓΡΑΨΕ 2']), 'ΓΡΑΨΕ 7']);
  assert.ok(run(['χ <- 1', 'α <- 1', 'ΕΠΙΛΕΞΕ χ, α', '  ΠΕΡΙΠΤΩΣΗ 1', '    ΓΡΑΨΕ 1', 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ']).error);
  // Loops.
  is('8', ['ΓΙΑ χ ΑΠΟ 5 ΜΕΧΡΙ 1', '  ΓΡΑΨΕ χ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΓΡΑΨΕ 8']);
  is('1 3 5 7 9', ['ΓΙΑ χ ΑΠΟ 1 ΜΕΧΡΙ 10 ΜΕ_ΒΗΜΑ 2', '  ΓΡΑΨΕ χ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ']);
  is('9', ['α <- 0', 'χ <- 1', 'ΟΣΟ χ < 10 ΕΠΑΝΑΛΑΒΕ', '  α <- α + 1', '  χ <- χ + 1', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΓΡΑΨΕ α']);
  is('6', ['ΓΙΑ χ ΑΠΟ 1 ΜΕΧΡΙ 6', '  Σ <- 0', '  Σ <- Σ + χ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΓΡΑΨΕ Σ']);
  assert.ok(run(['χ <- 1', 'ΟΣΟ χ < 3 ΕΠΑΝΑΛΑΒΕ', '  χ <- χ + 1']).error);
  assert.ok(run(['ΓΡΑΨ 1']).error);
  // Arrays.
  is('5', ['Δ[3, 4] <- 5', 'ΓΡΑΨΕ Δ[3, 4]']);
  for (const at of ['Δ[4, 3]', 'ΒΑΘ[0]']) assert.ok(run([`${at} <- 5`]).error, at);
  // Subprograms.
  const even = ['ΣΥΝΑΡΤΗΣΗ Άρτιος(ν): ΛΟΓΙΚΗ', 'ΜΕΤΑΒΛΗΤΕΣ', '  ΑΚΕΡΑΙΕΣ: ν', 'ΑΡΧΗ', '  Άρτιος <- ν MOD 2 = 0', 'ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ'];
  is('1', ['ΑΝ Άρτιος(4) ΤΟΤΕ', '  ΓΡΑΨΕ 1', 'ΤΕΛΟΣ_ΑΝ'], even);
  assert.ok(run(['ΚΑΛΕΣΕ Άρτιος(4)'], even).error);
  assert.ok(run(["λ <- Άρτιος('δέκα')"], even).error);
  assert.ok(run(['β <- 5', 'λ <- Άρτιος(4)'], even.map((l) => l.replace('ν MOD 2', 'β MOD 2'))).error, 'a variable of the main program is not seen');
  const show = ['ΔΙΑΔΙΚΑΣΙΑ Δείξε(τ)', 'ΜΕΤΑΒΛΗΤΕΣ', '  ΧΑΡΑΚΤΗΡΕΣ: τ', 'ΑΡΧΗ', '  ΓΡΑΨΕ τ', 'ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ'];
  is('ναι', ["κ <- 'ναι'", 'ΚΑΛΕΣΕ Δείξε(κ)'], show);
  is('ναι', ["κ <- 'ναι'", 'ΚΑΛΕΣΕ Πρώτη(κ)'], [...show.map((l) => l.replace('Δείξε', 'Πρώτη').replace('ΓΡΑΨΕ τ', 'ΚΑΛΕΣΕ Δείξε(τ)')), ...show]);
});
