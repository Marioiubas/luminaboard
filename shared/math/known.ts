import { parseMath, variablesIn } from './equivalence';
import { plainNumber } from './numbers';
import type { StepCheck, StepLine, StepStatus } from './steps';
import { numberOf } from './study';
import { at, attempt, whereOf, type Point } from './truth';
import type { Row, Tools } from './whole';
import { over } from './exact';

/**
 * Exercises where what is given fixes everything else: ημα = 3/5 with π/2 < α < π, the two roots of an equation,
 * the probabilities of two events. The unknown is worked out once, in numbers, and every line is then either true
 * or not. A line that adds something of its own (a new name, one more probability) is noted, not judged.
 */
type V = { status: StepStatus; say?: string };
const near = (a: number, b: number, by = 1e-7) => Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));
const slack = (s: string) => { const m = /^\s*[-−]?\d+[.,](\d+)\s*%?\s*$/.exec(s); return m ? 0.51 * 10 ** -m[1].length : 0; };
const apart = (s: string) => s.split(/\s*;\s*|,\s+(?=\S)|\s+(?:και|and|&|άρα|οπότε|so)\s+/u).map((t) => t.trim()).filter(Boolean);
const LABEL = /^(?:[^:=<>]*\p{L}{3,}[^:=<>]*|[^:=<>]*\(\d\)\s*):\s*(?=.*[=<>≈])/u;

export function checkKnown(rows: Row[], tools: Tools): StepCheck | null {
  const L = (el: string, en: string) => (tools.lang === 'el' ? el : en);
  const lines: StepLine[] = [], out: StepCheck = { lines, first: null, end: 'unknown', what: 'formula' };
  const fine = (): V => ({ status: out.first === null ? 'ok' : 'follows' });
  const cant: V = { status: 'unsure', say: L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.') };
  const bad = (el: string, en: string): V => (out.first === null ? { status: 'wrong', say: L(el, en) } : cant);
  const SUMS = () => bad('Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους.', 'The sums inside this line do not agree with each other.');
  const put = (r: Row, v: V) => { if (over(tools.until)) throw new Error('late'); lines.push({ line: r.line, text: r.text, ...v }); if (v.status === 'wrong') out.first ??= r.line; };
  const RANK: StepStatus[] = ['note', 'start', 'ok', 'follows', 'care', 'unsure', 'wrong'];
  const worst = (vs: V[]): V => (vs.length ? vs.reduce((a, b) => (RANK.indexOf(b.status) > RANK.indexOf(a.status) ? b : a)) : { status: 'note' });
  // «P(A) = 0,5 P(B) = 0,4»: two values, with no comma between them.
  const text_ = (r: Row) => (r.read ?? r.text).replace(/(\p{L})_\{?(\d)\}?/gu, '$1$2').replace(/((?<!\p{L})[PΡ]\s*\([^()]*\)\s*=\s*\d+(?:[.,/]\d+)?)\s+(?=[PΡ]\s*\([^()]*\)\s*=)/gu, '$1, ');
  const end = () => { out.end = out.first !== null ? 'wrong' : lines.some((l) => l.status === 'unsure') ? 'unknown' : 'done'; return out; };
  const numbers = (sides: string[]): boolean | null => { const v = sides.map((s) => attempt(() => { const n = parseMath(s); return plainNumber(n) ? numberOf(n, 0) : null; })); return v.some((x) => x === null) ? null : v.every((x, i) => !i || near(x!, v[i - 1]!) || Math.abs(x! - v[i - 1]!) <= slack(sides[i])); };

  const read = text_;
  return chances() ?? fixed();

  /* ----- An angle, or two roots ----- */
  function fixed(): StepCheck | null {
    let worlds: Point[] = [], from = 0;
    const given = rows.findIndex((r) => /[=<>]/.test(read(r)));
    if (given < 0 || given > 1) return null;
    const head = rows.slice(given, given + 2).map(read).join(' , ');
    const roots = /ρίζ\p{L}*\s+(?:τις\s+|των\s+)?x1\s*(?:,|και)\s*x2|x1\s*(?:,|και)\s*x2\s+(?:\p{L}+\s+){0,3}ρίζ|roots?\s+x1\s*(?:,|and)\s*x2/iu.test(head);
    if (roots) {
      const eq = read(rows[given]).split(/\s+(?:με|έχει|with|has)\s+|\s*,\s+/u).map((t) => tools.said(t)).find((c) => c && c !== 'none' && c.any.length === 1 && c.any[0].sides.length === 2);
      if (!eq || eq === 'none') return null;
      const h = attempt(() => { const [l, r] = eq.any[0].sides.map((s) => parseMath(s)); if ([...variablesIn(l), ...variablesIn(r)].some((v) => v !== 'x')) return null; return (x: number) => numberOf(l, x) - numberOf(r, x); });
      if (!h) return null;
      const c = h(0), a = (h(1) + h(-1)) / 2 - c, b = (h(1) - h(-1)) / 2;
      if (!near(h(2.5), a * 6.25 + b * 2.5 + c) || Math.abs(a) < 1e-9 || b * b - 4 * a * c < -1e-9) return null;
      const q = Math.sqrt(Math.max(0, b * b - 4 * a * c)), [p1, p2] = [(-b - q) / (2 * a), (-b + q) / (2 * a)];
      // Letters of their own: «x2 = 3» is read elsewhere as one more value of x.
      worlds = [{ ξ: p1, ζ: p2 }, { ξ: p2, ζ: p1 }];
      from = given + 1;
    } else {
      const m = /(?<!\p{L})((?:ημ|συν|εφ|σφ|\\?(?:sin|cos|tan|cot))\s*\(?\s*([αβθωφx])\s*\)?)\s*=\s*([^=<>,;]+?)(?=\s*(?:,|;|με|και|with|and|$))/u.exec(head);
      const zone = m && new RegExp(`([^\\s<>,;=]+(?:\\s*/\\s*\\d)?)\\s*<\\s*${m[2]}\\s*<\\s*([^\\s<>,;=]+(?:\\s*/\\s*\\d)?)`, 'u').exec(head);
      if (!m || !zone) return null;
      const lo = attempt(() => numberOf(parseMath(zone[1]), 0)), hi = attempt(() => numberOf(parseMath(zone[2]), 0));
      const w = whereOf([{ sides: [m[1], m[3]], rels: ['='] }], m[2]);
      if (lo === null || hi === null || !w) return null;
      const all = w.edges.filter((v) => v > lo && v < hi && w.at(v));
      if (all.length !== 1) return null;
      worlds = [{ [m[2]]: all[0] }];
      from = new RegExp(`<\\s*${m[2]}\\s*<`, 'u').test(read(rows[given])) ? given + 1 : given + 2;
    }
    rows.slice(0, from).forEach((r, k) => put(r, { status: k === given ? 'start' : 'note' }));
    let judged = 0;
    for (const r of rows.slice(from)) {
      const t = roots ? read(r).replace(LABEL, '').replace(/x1(?!\d)/g, ' ξ ').replace(/x2(?!\d)/g, ' ζ ') : read(r).replace(LABEL, '');
      if (r.note || !/[=<>≈]/.test(t)) { put(r, { status: 'note' }); continue; }
      put(r, worst(apart(tools.strip(t)).map((p): V => {
        const s = tools.said(tools.strip(p));
        if (!s || s === 'none' || !s.any.length) return tools.prose(p) || !/[=<>≈]/.test(p) ? { status: 'note' } : cant;
        const names = [...new Set(s.any.flatMap((c) => c.sides).flatMap((q) => attempt(() => [...variablesIn(parseMath(q))]) ?? ['?']))];
        if (names.includes('?')) return cant;
        const fresh = names.filter((v) => !(v in worlds[0]));
        if (fresh.length) {
          const c = s.any[0];
          if (fresh.length > 1 || s.any.length > 1 || c.sides[0].trim() !== fresh[0] || c.rels.some((q) => q !== '=')) return cant;
          const kept = worlds.map((w) => { const v = c.sides.slice(1).map((q) => attempt(() => at(parseMath(q), w))); return v.some((x) => x === null || Number.isNaN(x)) ? null : { w: { ...w, [fresh[0]]: v[0]! }, ok: v.every((x, i) => !i || near(x!, v[i - 1]!) || Math.abs(x! - v[i - 1]!) <= slack(c.sides[i + 1])) }; });
          if (kept.some((k) => !k)) return cant;
          worlds = kept.map((k) => k!.w);
          if (c.sides.length > 2) judged++;
          return kept.some((k) => k!.ok) ? (c.sides.length > 2 ? fine() : { status: 'note' }) : SUMS();
        }
        const truth = (w: Point) => s.any.map((c) => { const v = c.sides.map((q) => attempt(() => at(parseMath(q), w))); if (v.some((x) => x === null || Number.isNaN(x))) return null; return c.rels.every((q, i) => { const eq = near(v[i]!, v[i + 1]!) || (q === '=' && Math.abs(v[i]! - v[i + 1]!) <= slack(c.sides[i + 1])); return q === '=' ? eq : eq ? q.includes('=') : q[0] === '<' ? v[i]! < v[i + 1]! : v[i]! > v[i + 1]!; }); });
        const seen = worlds.map(truth), good = worlds.filter((_, i) => seen[i].some((x) => x === true));
        if (good.length) { worlds = good; judged++; return fine(); }
        if (seen.flat().some((x) => x === null)) return cant;
        if (s.any.length === 1 && numbers(s.any[0].sides) === false) return SUMS();
        return roots ? bad('Αυτό δεν ισχύει για τις ρίζες της εξίσωσης.', 'This is not true for the roots of the equation.') : bad('Αυτό δεν ισχύει για τη γωνία της εκφώνησης: δείτε τον τύπο και το πρόσημο.', 'This is not true for the given angle: look at the formula and the sign.');
      })));
    }
    return judged || out.first !== null ? end() : null;
  }

  /* ----- Two events ----- */
  function chances(): StepCheck | null {
    // Two events, whatever they are called: Μ and Π for A and B.
    const LOOK: Record<string, string> = { Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X' }, same = (c: string) => LOOK[c] ?? c;
    const called = [...new Set(rows.flatMap((r) => [...text_(r).matchAll(/(?<!\p{L})[PΡ]\s*\(\s*([^()]{1,20})\)/gu)].flatMap((m) => (/\p{L}{2,}/u.test(m[1]) ? [] : m[1].match(/\p{Lu}/gu) ?? []).map(same))))];
    const other = called.length === 2 && !called.includes('A') && !called.includes('B') ? called : null;
    const read = (r: Row) => (other ? text_(r).replace(/(?<!\p{L})([PΡ]\s*\()([^=<>≈]*?\))(?=\s*(?:[-+=·*/<>≈]|$))/gu, (_m, p: string, s: string) => p + s.replace(/\p{Lu}/gu, (c) => (same(c) === other[0] ? 'A' : same(c) === other[1] ? 'B' : c))) : text_(r));
    const EVENT = /(?<!\p{L})[PΡ]\s*\(\s*(?=[(]?\s*[ABΑΒ])/u;
    if (rows.filter((r) => EVENT.test(read(r))).length < 2) return null;
    // The four pieces: only A, only B, both, none.
    const all = [0, 1, 2, 3];
    const event = (s: string): number[] | null => {
      const q = s.replace(/\\cup/g, '∪').replace(/\\cap/g, '∩').replace(/\\(?:setminus|smallsetminus)|[−–]/g, '-').replace(/\\left|\\right|\s/g, '').replace(/\^\{?(?:c|')\}?|[΄᾽’′´]/g, "'").replace(/Α/g, 'A').replace(/Β/g, 'B');
      let i = 0;
      const one = (): number[] => { let v: number[]; if (q[i] === '(') { i++; v = sum(); if (q[i++] !== ')') throw new Error('bracket'); } else if (q[i] === 'A') { i++; v = [0, 2]; } else if (q[i] === 'B') { i++; v = [1, 2]; } else throw new Error('event'); while (q[i] === "'") { i++; const u = v; v = all.filter((x) => !u.includes(x)); } return v; };
      const sum = (): number[] => { let v = one(); while ('∪∩-'.includes(q[i] ?? '?')) { const op = q[i++], u = one(), w = v; v = op === '∪' ? all.filter((x) => w.includes(x) || u.includes(x)) : w.filter((x) => (op === '∩') === u.includes(x)); } return v; };
      return attempt(() => { const v = sum(); if (i < q.length) throw new Error('rest'); return v; });
    };
    /** a·(the four pieces) = v. */
    type Eq = number[];
    const reduce = (eqs: Eq[], e: Eq): Eq => { let r = [...e]; for (const q of eqs) { const p = q.findIndex((x) => Math.abs(x) > 1e-9); if (p >= 0 && p < 4) { const k = r[p] / q[p]; r = r.map((x, j) => x - k * q[j]); } } return r; };
    const state = (r: Eq) => (r.slice(0, 4).some((x) => Math.abs(x) > 1e-9) ? 'new' : Math.abs(r[4]) <= 1e-7 ? 'true' : 'false');
    let known: Eq[] = [[1, 1, 1, 1, 1]];
    const learn = (e: Eq) => { const r = reduce(known, e); if (state(r) === 'new') { const p = r.findIndex((x) => Math.abs(x) > 1e-9); known = [...known.map((q) => q.map((x, j) => x - (q[p] / r[p]) * r[j])), r]; } };
    const told: Eq[] = [];
    let begun = false, judged = 0;
    for (const r of rows) {
      // «…= 0,15. Ποια η πιθανότητα …;»: the question is not part of the number.
      const t = read(r).replace(LABEL, '').replace(/(\d)\s*[.;]\s+(?=\p{L}{2,}).*$/u, '$1').replace(/(\d+(?:[.,]\d+)?)\s*\\?%/g, '($1/100)');
      // The exercise in words, with its numbers: «Για τα ενδεχόμενα Α, Β ισχύει P(A) = 0,6 …. Να βρεθεί …».
      if (r === rows[0] && rows.length > 1) for (const m of read(r).matchAll(/(?<![\p{L}\d]|[)+*/·-]\s*)[PΡ]\s*(\((?:[^()]|\([^()]*\))*\))\s*=\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)(?!\s*[-+*/·%\d]|[.,]\d)/gu)) {
        const e = event(m[1].slice(1, -1)), v = attempt(() => at(parseMath(m[2]), {}));
        if (e && v !== null) { const q: Eq = [...all.map((x) => Number(e.includes(x))), v]; if (state(reduce(known, q)) === 'new') { learn(q); told.push(q); begun = true; } }
      }
      // What is asked is no claim about it.
      if (r === rows[0] && rows.length > 1 && begun && /(?<!\p{L})(?:να|βρε[ίι]τε|βρες|υπολογ\p{L}*|ποι\p{L}*|π[όο]σ\p{L}*|find)(?!\p{L})/iu.test(read(r))) { put(r, { status: 'start' }); continue; }
      if (r.note || !/[=≈]/.test(t) || /[<>≠]/.test(t)) { put(r, { status: 'note' }); continue; }
      put(r, worst(apart(t.replace(/^[^=()\d]*\p{L}{4,}\s+(?=[PΡ]\s*\()/u, '').replace(/^(?:[\p{L}΄'’]{3,}\s+|(?:η|το|τα|αν|Αν|if|If)\s+)+/u, '').replace(/(?<=\d)\s*,?\s+(?:να|find)\s.*$/iu, '')).map((p): V => {
        if (!/[=≈]/.test(p)) return { status: 'note' };
        // «γ) P = P(A∪B) − P(A∩B)»: P with nothing after it is the answer of this part.
        const sides = p.split(/[=≈]/).map((s) => s.trim()).filter((s, j) => j || !/^[PΡ]$/.test(s));
        if (sides.some((s) => !s)) return cant;
        if (!EVENT.test(p)) { const ok = numbers(sides); return ok === null ? { status: 'note' } : ok ? (judged++, fine()) : SUMS(); }
        // Each side as a sum of the four pieces.
        const lin = sides.map((s): Eq | null => {
          const parts: number[][] = [];
          let k = s, m: RegExpExecArray | null;
          while ((m = EVENT.exec(k))) { const open = k.indexOf('(', m.index); let d = 0, j = open; for (; j < k.length; j++) { if (k[j] === '(') d++; else if (k[j] === ')' && !--d) break; } const e = event(k.slice(open + 1, j)); if (!e || j >= k.length) return null; parts.push(e); k = `${k.slice(0, m.index)}(x${parts.length})${k.slice(j + 1)}`; }
          const n = attempt(() => parseMath(k));
          if (!n) return null;
          const f = (q: number[]) => attempt(() => at(n, Object.fromEntries(parts.map((e, i) => [`x${i + 1}`, e.reduce((z, x) => z + q[x], 0)]))));
          const zero = f([0, 0, 0, 0]), by = all.map((i) => f(all.map((x) => Number(x === i)))), test = f([0.3, 0.7, 0.2, 0.9]);
          if (zero === null || test === null || by.some((x) => x === null)) return null;
          const a = by.map((x) => x! - zero);
          return near(test, zero + a[0] * 0.3 + a[1] * 0.7 + a[2] * 0.2 + a[3] * 0.9) ? [...a, -zero] : null;
        });
        const eqs: Eq[] = [];
        let blind = false, off = false, extra = false;
        for (let i = 1; i < lin.length; i++) {
          const [a, b] = [lin[i - 1], lin[i]];
          if (!a || !b) { blind = true; continue; }
          const e = a.map((x, j) => x - b[j]), rest = reduce(known, e), s = state(rest);
          if (s === 'false' && Math.abs(rest[4]) <= slack(sides[i])) continue;
          if (s === 'false') { off = true; eqs.push(e); } else if (s === 'new') { extra ||= !(/^\(?[\d.,/]+\)?$/.test(sides[i].replace(/\s/g, '')) && i === 1); eqs.push(e); told.push(e); learn(e); }
        }
        if (off && !begun) return cant;
        if (off) {
          const v = numbers(sides.slice(1)) === false ? SUMS() : bad('Αυτό δεν συμφωνεί με τις πιθανότητες που δίνονται ή βρέθηκαν.', 'This does not agree with the probabilities given or found so far.');
          // What follows is built on this line, and on what still agrees with it.
          if (out.first === null) { known = [[1, 1, 1, 1, 1]]; for (const e of [...eqs, ...[...told].reverse()]) if (state(reduce(known, e)) === 'new') learn(e); }
          return v;
        }
        if (blind) return cant;
        if (!eqs.length) { judged++; return r === rows[0] && rows.length > 1 ? { status: 'start' } : fine(); }
        if (!extra) { const first = !begun; begun = true; return { status: first ? 'start' : 'note' }; }
        return /ασυμβ|ξένα|disjoint|exclusive/iu.test(rows.map((q) => q.text).join(' ')) ? { status: 'note' } : { status: 'care', say: L('Αυτό δεν ισχύει πάντα: χρειάζεται κάτι ακόμη, π.χ. ότι τα ενδεχόμενα είναι ασυμβίβαστα. Γράψτε το.', 'This is not always true: something more is needed, for example that the events are mutually exclusive. Write it.') };
      })));
    }
    return judged || out.first !== null ? end() : null;
  }
}
