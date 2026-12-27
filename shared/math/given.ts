import type { Page } from './claims';
import { variablesIn } from './equivalence';
import { bare, close, loose, numberIn, parse, type Say, type World, valueIn } from './lines';
import { gauss } from './truth';

/**
 * What the exercise gives fixes everything else: P(A), P(B) and P(A∩B) every probability, two vectors every product
 * and length, three parts of a triangle the others, a list of numbers its mean. Each line is held against those.
 */
const NUMBER = String.raw`-?\s*(?:\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|√\s*\(?\d+\)?(?:\s*/\s*\d+)?)(?:\s*%)?`;
const num = (s: string) => { const p = /%\s*$/.test(s), v = numberIn(s.replace(/%\s*$/, '')); return p ? v / 100 : v; };
const doubtful = (b: string) => /(?<!\p{L})(?:δεν|οχι|αν|εστω|υποθετ\p{L}*|ψευδ\p{L}*|ατοπο|αδυνατ\p{L}*)(?!\p{L})/u.test(b.replace(/αν\s+και\s+μονο\s+αν/g, ''));
/** The pieces of a line that are equalities. */
const claimsOf = (t: string) => t.split(/⇔|=>|⇒|;|,\s+|(?<=\s)(?:και|με|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|επομένως|επομενως|γιατί|γιατι|αφού|αφου|τότε|τοτε|είναι|ειναι|ή|έχουμε|εχουμε)(?=\s)|:\s|\.\s|\.$/u).map((s) => s.replace(/^\s*(?:Άρα|άρα|αρα|Αρα|Οπότε|Οποτε|Επομένως|Επομενως|Είναι|Ειναι|Έχουμε|Εχουμε|Τότε|Τοτε|Δηλαδή|Δηλαδη|με|και)\s+/u, '').trim()).filter((s) => /[=≈]/.test(s) && !/[<>≠≤≥∈]/.test(s));
/** The sides that are numbers do not agree. */
function off(sides: Array<number | null>, rough: boolean): boolean {
  const v = sides.filter((x): x is number => x !== null && Number.isFinite(x));
  return v.length > 1 && v.some((x) => !close(x, v[0], rough ? 0.012 : 1e-6));
}

/* ---------- Probability ---------- */

const LATIN: Record<string, string> = { Α: 'A', Β: 'B', Γ: 'C' };
/** The parts of the Venn diagram an event holds: in A and B, in A alone, in B alone, in neither. */
function event(s0: string): boolean[] | null {
  const s = s0.replace(/\s+/g, '').replace(/[ΑΒ]/g, (c) => LATIN[c]).replace(/[΄’′]/g, "'").replace(/\\cup/g, '∪').replace(/\\cap/g, '∩').replace(/−/g, '-');
  let i = 0;
  const atom = (): boolean[] | null => {
    let r: boolean[] | null = null;
    if (s[i] === 'A') { i++; r = [true, true, false, false]; } else if (s[i] === 'B') { i++; r = [true, false, true, false]; } else if (s[i] === 'Ω') { i++; r = [true, true, true, true]; } else if (s[i] === '(') { i++; r = all(); if (s[i++] !== ')') return null; }
    while (r && s[i] === "'") { i++; r = r.map((z) => !z); }
    return r;
  };
  const all = (): boolean[] | null => {
    let r = atom();
    for (let op = s[i]; r && (op === '∪' || op === '∩' || op === '-'); op = s[i]) { i++; const z = atom(); if (!z) return null; r = r.map((x, k) => (op === '∪' ? x || z[k] : op === '∩' ? x && z[k] : x && !z[k])); }
    return r;
  };
  const r = all();
  return r && i === s.length ? r : null;
}
const P = /(?<!\p{L})[PΡ]\s*\(((?:[^()]|\([^()]*\))*)\)\s*(?!['΄’′])/gu;
function chance({ q, b0, lines, put }: Page): void {
  if (!/ενδεχομεν|πιθανοτητ|probabilit|event/.test(b0)) return;
  const rows: number[][] = [[1, 1, 1, 1, 1]], add = (e: boolean[] | null, v: number) => { if (e && Number.isFinite(v)) rows.push([...e.map(Number), v]); };
  for (const m of q.matchAll(new RegExp(String.raw`(?<!\p{L})[PΡ]\s*\(((?:[^()]|\([^()]*\))*)\)\s*=\s*(${NUMBER})(?![\d\p{L}*^(/√])`, 'gu'))) add(event(m[1]), num(m[2]));
  if (/ασυμβιβαστ|ξενα\s+μεταξυ|disjoint|exclusive/.test(b0) && !/(?:εξετα|δειξ|ειναι\s+ασυμβιβαστα\s*;)/.test(b0)) add(event('A∩B'), 0);
  if (rows.length !== 4) return;
  const w = gauss(rows);
  if (!w || w.some((v) => !Number.isFinite(v) || v < -1e-9)) return;
  const is = (e: boolean[]) => e.reduce((s, z, k) => s + (z ? w[k] : 0), 0), has = [event('A')!, event('B')!].map(is);
  for (const l of lines.slice(1)) {
    if (doubtful(l.b)) continue;
    for (const c of claimsOf(l.t)) {
      let used = false;
      const vs = c.split(/=|≈/).map((s) => { let ok = true; const z = s.replace(P, (_m, e: string) => { const v = event(e); if (!v) { ok = false; return '?'; } used = true; return `(${is(v)})`; }); return ok ? num(z.trim()) : null; });
      if (used && off(vs, loose(c) && c.includes('≈'))) { put(l.i, close(has[0], 0, 1e-9) ? null : ['Αυτή η πιθανότητα δεν βγαίνει έτσι από τα δεδομένα. Θυμηθείτε: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$, $P(A\')=1-P(A)$, $P(A-B)=P(A)-P(A\\cap B)$.', 'This probability does not follow from what is given. Remember: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$, $P(A\')=1-P(A)$, $P(A-B)=P(A)-P(A\\cap B)$.']); break; }
    }
  }
}

/* ---------- Vectors ---------- */

type Val = { n: number } | { v: [number, number] };
const isV = (z: Val): z is { v: [number, number] } => 'v' in z;
/** 2α − β, α·β, |α + β|², (2, −1), det(α, β): worked out. Null for what cannot be read. */
function vector(s0: string, w: Map<string, [number, number]>): Val | null {
  const s = s0.replace(/\u20d7|→/g, '').replace(/\\(?:vec|overrightarrow)\s*/g, '').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').replace(/·/g, '*').replace(/(\d),(\d)/g, '$1.$2').trim();
  let i = 0;
  const skip = () => { while (s[i] === ' ') i++; };
  const mul = (a: Val, b: Val): Val | null => (isV(a) && isV(b) ? { n: a.v[0] * b.v[0] + a.v[1] * b.v[1] } : isV(a) ? { v: [a.v[0] * (b as { n: number }).n, a.v[1] * (b as { n: number }).n] } : isV(b) ? { v: [b.v[0] * a.n, b.v[1] * a.n] } : { n: a.n * b.n });
  const pow = (a: Val | null): Val | null => {
    for (let r = a; ; ) { skip(); const m = r && /^(?:²|\^ ?2(?![\d.]))/.exec(s.slice(i)); if (!m || !r) return r; i += m[0].length; r = isV(r) ? { n: r.v[0] ** 2 + r.v[1] ** 2 } : { n: r.n ** 2 }; }
  };
  const atom = (bar: boolean): Val | null => {
    skip();
    const t = s.slice(i), d = /^\d+(?:\.\d+)?/.exec(t), f = /^(?:συν|cos|ημ|sin) ?\(? ?\(? ?(\d+) ?\* ?π ?\/ ?180 ?\)? ?\)?/.exec(t) ?? /^(?:συν|cos|ημ|sin) ?\(? ?π ?\/ ?(\d+) ?\)?/.exec(t), two = /^[\p{Lu}]{2}(?!\p{L})/u.exec(t), one = /^[\p{Ll}](?:_?\d)?(?!\p{L}{2})/u.exec(t);
    if (d) { i += d[0].length; return { n: Number(d[0]) }; }
    if (f) { i += f[0].length; const x = /180/.test(f[0]) ? Number(f[1]) * Math.PI / 180 : Math.PI / Number(f[1]); return { n: /^(?:ημ|sin)/.test(f[0]) ? Math.sin(x) : Math.cos(x) }; }
    const g = /^(?:συν|cos) ?\( ?([\p{L}]{1,2}) ?[,^] ?([\p{L}]{1,2}) ?\)/u.exec(t);
    if (g) { const [a, b] = [w.get(g[1]), w.get(g[2])]; if (!a || !b) return null; i += g[0].length; return { n: (a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b) }; }
    const h = /^det ?\( ?([\p{L}]{1,2}) ?, ?([\p{L}]{1,2}) ?\)/u.exec(t);
    if (h) { const [a, b] = [w.get(h[1]), w.get(h[2])]; if (!a || !b) return null; i += h[0].length; return { n: a[0] * b[1] - a[1] * b[0] }; }
    if (two && w.has(two[0])) { i += 2; return { v: w.get(two[0])! }; }
    if (one) { const n = [one[0], one[0].replace('_', ''), one[0][0]].find((z) => w.has(z)); if (!n) return null; i += n.length === 1 ? 1 : one[0].length; return { v: w.get(n)! }; }
    if (t[0] === '√') { i++; const z = atom(bar); return z && !isV(z) && z.n >= 0 ? { n: Math.sqrt(z.n) } : null; }
    if (t[0] === '|' && !bar) { i++; const z = sum(true); skip(); if (!z || s[i] !== '|') return null; i++; return { n: isV(z) ? Math.hypot(...z.v) : Math.abs(z.n) }; }
    if (t[0] === '(') { i++; const z = sum(bar); skip(); if (z && s[i] === ')') { i++; return z; } if (!z || isV(z) || s[i] !== ',' && s[i] !== ';') return null; i++; const y = sum(bar); skip(); if (!y || isV(y) || s[i] !== ')') return null; i++; return { v: [z.n, y.n] }; }
    return null;
  };
  const term = (bar: boolean): Val | null => {
    let a = pow(atom(bar));
    for (;;) {
      skip();
      if (!a) return null;
      if (s[i] === '/') { i++; const b = pow(atom(bar)); if (!b || isV(b)) return null; a = isV(a) ? { v: [a.v[0] / b.n, a.v[1] / b.n] } : { n: a.n / b.n }; continue; }
      if (s[i] === '*') { i++; skip(); const neg = s[i] === '-'; if (neg) i++; const b = pow(atom(bar)); if (!b) return null; a = mul(a, neg ? mul(b, { n: -1 })! : b); continue; }
      if (i < s.length && /[\p{L}(√\d]/u.test(s[i]) || s[i] === '|' && !bar) { const b = pow(atom(bar)); if (!b) return null; a = mul(a, b); continue; }
      return a;
    }
  };
  const sum = (bar: boolean): Val | null => {
    skip();
    let k = 1;
    if (s[i] === '-' || s[i] === '+') { if (s[i] === '-') k = -1; i++; }
    let a = term(bar);
    if (a && k < 0) a = mul(a, { n: -1 });
    for (;;) {
      skip();
      if (!a || s[i] !== '+' && s[i] !== '-') return a;
      const g = s[i++] === '-' ? -1 : 1, b = term(bar);
      if (!b || isV(a) !== isV(b)) return null;
      a = isV(a) ? { v: [a.v[0] + g * (b as { v: [number, number] }).v[0], a.v[1] + g * (b as { v: [number, number] }).v[1]] } : { n: a.n + g * (b as { n: number }).n };
    }
  };
  const r = sum(false);
  skip();
  return r && i === s.length && (isV(r) ? r.v.every(Number.isFinite) : Number.isFinite(r.n)) ? r : null;
}
function vectors({ q, b0, lines, put }: Page): void {
  if (!/διανυσμ|vector|εσωτερικο\s+γινομενο/.test(b0) && !/\u20d7|\\vec/.test(q)) return;
  const w = new Map<string, [number, number]>(), t = q.replace(/\u20d7|→/g, '').replace(/\\(?:vec|overrightarrow)\s*\{?\s*([\p{L}]+)\s*\}?/gu, '$1'), N = String.raw`(-?\s*(?:\d+(?:[./]\d+)?|√\d+))`;
  for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L})([\p{Ll}](?:_?\d)?)\s*=?\s*\(\s*${N}\s*[,;]\s*${N}\s*\)`, 'gu'))) w.set(m[1].replace('_', ''), [numberIn(m[2]), numberIn(m[3])]);
  const points = new Map([...t.matchAll(new RegExp(String.raw`(?<!\p{L})([\p{Lu}])\s*\(\s*${N}\s*[,;]\s*${N}\s*\)`, 'gu'))].map((m) => [m[1], [numberIn(m[2]), numberIn(m[3])] as [number, number]]));
  for (const [a, p] of points) for (const [b, r] of points) if (a !== b) w.set(a + b, [r[0] - p[0], r[1] - p[1]]);
  let flatOnly = false;
  if (!w.size) {
    const len = [...t.matchAll(new RegExp(String.raw`\|\s*([\p{Ll}])\s*\|\s*=\s*(?:\|\s*([\p{Ll}])\s*\|\s*=\s*)?${N}(?![\d\p{L}*^(/√])`, 'gu'))].flatMap((m) => [[m[1], numberIn(m[3])], ...(m[2] ? [[m[2], numberIn(m[3])]] : [])] as Array<[string, number]>);
    if (len.length !== 2 || len[0][0] === len[1][0]) return;
    const [[a, p], [b, r]] = len, ang = /\(\s*([\p{Ll}])\s*[,^]\s*([\p{Ll}])\s*\)\s*=\s*(\([^()]*\)|[\dπ/*]+)/u.exec(t) ?? /()()(?:γωνια|γωνία)[^=]*?=?\s*(\(\s*\d+\s*\*\s*π\s*\/\s*180\s*\)|\d*π\s*\/\s*\d+)/u.exec(t), dot = new RegExp(String.raw`(?<![\p{L}\d]\s*)(?:${a}\s*[*·]\s*${b}|${b}\s*[*·]\s*${a})\s*=\s*${N}(?![\d\p{L}*^(/√])`, 'u').exec(t);
    const c = ang ? Math.cos(numberIn(ang[3])) : dot ? numberIn(dot[1]) / p / r : NaN;
    if (!(Math.abs(c) <= 1 + 1e-12) || ang && dot) return;
    w.set(a, [p, 0]); w.set(b, [r * c, r * Math.sqrt(Math.max(0, 1 - c * c))]);
    flatOnly = true;
  }
  const own = [...w.keys()].filter((k) => k.length === 1), names = new Set(w.keys());
  for (const l of lines.slice(1)) {
    if (doubtful(l.b)) continue;
    const line = l.t.replace(/\\(?:vec|overrightarrow)\s*\{?\s*([\p{L}]+)\s*\}?/gu, '$1');
    for (const c of claimsOf(line.replace(/(?<=\([^()=]*)[;,]\s+(?=[^()=]*\))/g, ','))) {
      if (/[λμκxyt](?!\p{L})/u.test(c.replace(/συν|ημ/g, '')) && !names.has('x') || flatOnly && /\([^()]*\d\s*,\s*-?\d[^()]*\)/.test(c)) continue;
      const angle = own.length === 2 && /γωνι/.test(b0 + l.b) ? /^(?:συν|cos)\s*\(?\s*[φθω]\s*\)?\s*=/u.exec(c) : null, [a, b] = own.map((k) => w.get(k)!);
      const sides = c.split(/=|≈/).map((s) => s.trim()), vs = sides.map((s, k) => (angle && !k ? { n: (a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b) } : vector(s, w))), said = vs.filter((z): z is Val => Boolean(z));
      // γ = 2α − β: a new name, from here on.
      if (/^[\p{Ll}]$/u.test(sides[0]) && !names.has(sides[0]) && !flatOnly) { const v = said.find(isV); if (v && (new RegExp(own.join('|') || '?', 'u').test(sides[1] ?? '') || /\(/.test(sides[1] ?? ''))) { w.set(sides[0], v.v); names.add(sides[0]); } }
      if (!sides.some((s, k) => vs[k] && (angle && !k || /[\p{L}|]/u.test(s.replace(/συν|cos|ημ|sin|π/g, ''))))) continue;
      const [vv, ns] = [said.filter(isV), said.filter((z): z is { n: number } => !isV(z))];
      const bad = vv.length > 1 && vv.some((z) => !close(z.v[0], vv[0].v[0], 1e-6) || !close(z.v[1], vv[0].v[1], 1e-6)) || !vv.length && off(ns.map((z) => z.n), loose(c));
      if (bad) { put(l.i, ['Με τα διανύσματα της άσκησης αυτή η ισότητα δεν ισχύει. Θυμηθείτε: $\\vec α\\cdot\\vec β=x_1x_2+y_1y_2=|\\vec α||\\vec β|\\cos φ$ και $|\\vec α|=\\sqrt{x^2+y^2}$.', 'With the vectors of the exercise this equality does not hold. Remember: $\\vec a\\cdot\\vec b=x_1x_2+y_1y_2=|\\vec a||\\vec b|\\cos φ$ and $|\\vec a|=\\sqrt{x^2+y^2}$.']); break; }
    }
  }
}

/* ---------- Triangles ---------- */

function triangle({ q, b0, lines, put }: Page): void {
  if (!/τριγων|triangle/.test(b0) || /ισοπλευρ|παραμετρ|(?<!\p{L})[xλκ]\s*[=+-]/u.test(b0)) return;
  const deg = (s: string) => s.replace(/(ημ|συν|εφ|σφ|sin|cos|tan)\s*\(?\s*(\d{2,3})\s*(?:°|ο(?!\p{L})|μοιρ\p{L}*)?\s*\)?(?![\d.π/*])/gu, '$1($2*π/180)');
  const name = (s: string) => s.replace(/\\(?:hat|widehat)\s*\{?\s*([ΑΒΓABC])\s*\}?/gu, '$1').replace(/\u0302/g, '').replace(/Â/g, 'Α').replace(/(?<!\p{L})ΒΓ|(?<!\p{L})BC/gu, 'α').replace(/(?<!\p{L})(?:ΑΓ|ΓΑ|AC|CA)(?!\p{L})/gu, 'β').replace(/(?<!\p{L})(?:ΑΒ|ΒΑ|AB|BA)(?!\p{L}|Γ)/gu, 'γ').replace(/(?<=ημ|συν|εφ|sin|cos)\s*\(?\s*([ABC])\s*\)?(?!\p{L})/gu, (_m, c: string) => ({ A: 'Α', B: 'Β', C: 'Γ' })[c]!).replace(/(?<=ημ|συν|εφ|sin|cos)\s*\(\s*([ΑΒΓ])\s*\)/gu, '$1').replace(/(?<=ημ|συν|εφ|sin|cos)\s+(?=[ΑΒΓ](?!\p{L}))/gu, '');
  const t = name(q), S: Record<string, number> = {}, A: Record<string, number> = {}, N = String.raw`((?:\d+(?:[.,]\d+)?\s*)?√\s*\(?\d+\)?|\d+(?:[.,/]\d+)?)`;
  const latin = /(?<!\p{L})[abc]\s*=/u.test(t) && !/(?<!\p{L})[αβγ]\s*=/u.test(t), key: Record<string, string> = latin ? { a: 'α', b: 'β', c: 'γ' } : {};
  for (const m of t.matchAll(new RegExp(String.raw`(?<![\p{L}\d])([αβγabc])\s*=\s*${N}(?![\d\p{L}*^(/√])`, 'gu'))) S[key[m[1]] ?? m[1]] = numberIn(m[2]);
  for (const m of t.matchAll(/(?<!\p{L})(?:γωνία\s+|γωνια\s+)?([ΑΒΓABC])\s*=\s*(?:\(\s*(\d+)\s*\*\s*π\s*\/\s*180\s*\)|(\d{2,3})\s*(?:°|ο(?!\p{L})|μοιρ|\^))/gu)) A[({ A: 'Α', B: 'Β', C: 'Γ' } as Record<string, string>)[m[1]] ?? m[1]] = Number(m[2] ?? m[3]) * Math.PI / 180;
  if (/ορθογωνι/.test(b0) && !Object.keys(A).length) { const r = /ορθογωνι\p{L}*\s+(?:τριγωνο\s+)?(?:αβγ\s+)?(?:στο\s+|\(\s*)([αβγ])/u.exec(b0) ?? /(?<!\p{L})([αβγ])\s*=\s*90/u.exec(b0); if (r) A[r[1].toUpperCase()] = Math.PI / 2; }
  const [sides, angles] = [Object.keys(S).filter((k) => 'αβγ'.includes(k)), Object.keys(A)], of = (s: string) => ({ α: 'Α', β: 'Β', γ: 'Γ' })[s]!;
  if (sides.length + angles.length !== 3 || !sides.length || [...Object.values(S), ...Object.values(A)].some((v) => !(v > 0))) return;
  const [a, b, c] = ['α', 'β', 'γ'];
  if (sides.length === 2) {
    const third = [a, b, c].find((s) => !(s in S))!;
    if (!(of(third) in A)) { // the angle opposite one of them: one triangle only when it is right or that side is the longer
      const big = sides.find((s) => of(s) in A)!, small = sides.find((s) => s !== big)!, x = A[of(big)];
      if (S[big] < S[small]) return;
      A[of(small)] = Math.asin(Math.min(1, S[small] * Math.sin(x) / S[big])); A[of(third)] = Math.PI - x - A[of(small)];
    }
    S[third] = Math.sqrt(S[sides[0]] ** 2 + S[sides[1]] ** 2 - 2 * S[sides[0]] * S[sides[1]] * Math.cos(A[of(third)]));
  } else if (sides.length === 1) {
    const left_ = ['Α', 'Β', 'Γ'].find((x) => !(x in A))!;
    A[left_] = Math.PI - angles.reduce((s, x) => s + A[x], 0);
    if (!(A[left_] > 0)) return;
    const k = S[sides[0]] / Math.sin(A[of(sides[0])]);
    for (const s of [a, b, c]) S[s] = k * Math.sin(A[of(s)]);
  }
  const cosine = (s: string, p: string, r: string) => (S[p] ** 2 + S[r] ** 2 - S[s] ** 2) / (2 * S[p] * S[r]);
  if (![cosine(a, b, c), cosine(b, a, c), cosine(c, a, b)].every((v) => Math.abs(v) < 1)) return;
  A['Α'] = Math.acos(cosine(a, b, c)); A['Β'] = Math.acos(cosine(b, a, c)); A['Γ'] = Math.acos(cosine(c, a, b));
  const w: World = new Map();
  for (const s of [a, b, c]) w.set(s, S[s]);
  if (latin) for (const [k, v] of Object.entries(key)) w.set(k, S[v]);
  for (const [k, v] of Object.entries(A)) { w.set(k, v); for (const [f, g] of [['ημ', Math.sin], ['sin', Math.sin], ['συν', Math.cos], ['cos', Math.cos], ['εφ', Math.tan]] as const) w.set(f + k, g(v)); }
  const area = S.α * S.β * Math.sin(A['Γ']) / 2, area_ = /εμβαδ/.test(b0);
  if (area_) for (const k of ['Ε', 'E']) w.set(k, area);
  w.set('R', S.α / Math.sin(A['Α']) / 2);
  for (const l of lines.slice(1)) {
    if (doubtful(l.b) || /υψο|διαμεσ|διχοτομ|προβολ/.test(b0 + l.b) || l.c.some((z) => z.length > 1)) continue;
    for (const c_ of claimsOf(deg(name(l.t)).replace(/(?<!\p{L})(ημ|συν|εφ|sin|cos|tan)\s*\(?\s*([ΑΒΓ])\s*\)?(?!\p{L})/gu, '$1($2)').replace(/\(\s*[ΑA][ΒB][ΓC]\s*\)/gu, area_ ? 'E' : '?').replace(/(\d)\s*°/g, '($1*π/180)'))) {
      let used = false;
      const s = c_.replace(/^[^=]*[^\s+*/·-]\s+(?=\S+\s*=)/u, '').split(/=|≈/).map((z) => z.trim()), vs = s.map((z, k) => { const v = valueIn(z, w) ?? (() => { const n = parse(z); return n && !variablesIn(n).size ? { v: numberIn(z), used: [] as string[] } : null; })(); if (v?.used.length && (!k || v.used.length > 0)) used = true; return v ? v.v : null; });
      // Α = 60 without the sign of degrees.
      if (/^[ΑΒΓABC]$/u.test(s[0]) && vs.slice(1).some((v) => v !== null && v > Math.PI)) continue;
      if (used && off(vs, loose(c_) || c_.includes('≈'))) { put(l.i, TRI); break; }
    }
  }
}
const TRI: Say = ['Στο τρίγωνο της άσκησης αυτή η ισότητα δεν ισχύει. Θυμηθείτε: $α^2=β^2+γ^2-2βγ\\cos A$, $\\frac{α}{\\sin A}=\\frac{β}{\\sin B}=2R$ και $E=\\frac12βγ\\sin A$.', 'In the triangle of the exercise this equality does not hold. Remember: $a^2=b^2+c^2-2bc\\cos A$, $\\frac{a}{\\sin A}=\\frac{b}{\\sin B}=2R$ and $E=\\frac12bc\\sin A$.'];

/* ---------- Statistics ---------- */

function sample({ q, b0, lines, put }: Page): void {
  if (!/μεση\s+τιμη|μεσος\s+ορος|διαμεσ|ευρος|διακυμανσ|τυπικη\s+αποκλιση|μεταβολης/.test(b0) || /συχνοτητ|κλασ|τριγων|μεση\s+τιμη\s+(?:της\s+)?f/.test(b0)) return;
  const m = /(?<![\d\p{L}.,/])((?:\d+(?:\.\d+|,\d+(?=\s*;))?\s*[,;]\s*){3,}\d+(?:\.\d+)?)(?:\s+και\s+(\d+))?/u.exec(q.replace(/,\s+(?=\d)/g, ', '));
  if (!m || (q.match(/(?:\d+\s*[,;]\s*){3,}\d+/g) ?? []).length !== 1) return;
  const xs = [...m[1].split(/[,;]\s*/), ...(m[2] ? [m[2]] : [])].map((z) => Number(z.trim().replace(',', '.'))), n = xs.length;
  if (!xs.every(Number.isFinite) || /(?<!\p{L})x(?!\p{L}|_|\u0304)/u.test(q)) return;
  const mean = xs.reduce((s, x) => s + x, 0) / n, up = [...xs].sort((a, b) => a - b), mid = n % 2 ? up[(n - 1) / 2] : (up[n / 2 - 1] + up[n / 2]) / 2, v = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / n, range = up[n - 1] - up[0];
  const what: Array<[RegExp, number, Say]> = [
    [/(?:μεση\s+τιμη|μεσος\s+ορος|x\u0304|x̄|μ(?=\s*=))/u, mean, ['Η μέση τιμή είναι το άθροισμα **όλων** των παρατηρήσεων διά το πλήθος τους. Εδώ δεν βγαίνει αυτή.', 'The mean is the sum of **all** the values over how many they are. It is not this here.']],
    [/(?:διαμεσο\p{L}*|(?<!\p{L})δ(?=\s*=))/u, mid, ['Η διάμεσος δεν είναι αυτή: βάζουμε πρώτα τις τιμές **σε σειρά** και παίρνουμε τη μεσαία, ή τον μέσο όρο των δύο μεσαίων.', 'This is not the median: put the values **in order** first and take the middle one, or the mean of the two middle ones.']],
    [/(?:ευρος|(?<!\p{L})r(?=\s*=))/u, range, ['Το εύρος είναι η μεγαλύτερη μείον τη μικρότερη τιμή.', 'The range is the greatest value minus the smallest.']],
    [/(?:διακυμανση|(?<!\p{L})s\s*(?:²|\^2)(?=\s*=))/u, v, ['Η διακύμανση είναι ο μέσος όρος των τετραγώνων $(x_i-\\bar x)^2$. Εδώ δεν βγαίνει αυτή.', 'The variance is the mean of the squares $(x_i-\\bar x)^2$. It is not this here.']],
    [/(?:τυπικη\s+αποκλιση|(?<!\p{L})s(?=\s*=))/u, Math.sqrt(v), ['Η τυπική απόκλιση είναι η τετραγωνική ρίζα της διακύμανσης.', 'The standard deviation is the square root of the variance.']],
  ];
  for (const l of lines.slice(1)) {
    // The mean of the squares, of the other values, of the new ones, is another number.
    if (doubtful(l.b) || /τετραγων|υπολοιπ|(?<!\p{L})νε(?:α|ο|ων|ες|οι)(?!\p{L})|χωρις|αρχικ|γινεται|πρωτ|τελευται|διαφορ|αποκλισεων/u.test(l.b)) continue;
    for (const c of l.b.split(/⇔|=>|;|,\s+|(?<=\s)(?:και|αρα|οποτε|δηλαδη)(?=\s)|\.\s|\.$/u)) for (const [re, is, say] of what) {
      const g = new RegExp(String.raw`^\s*(?:(?:αρα|και|η|το|ο)\s+)*${re.source}\s*(?:(?:των\s+\p{L}+|ειναι|ισουται\s+με|των|(?:x|s|r|δ|μ)\s*(?:²|\^2)?\s*(?==))\s*)*[:=≈]?\s*([^\p{L}]+)$`, 'u').exec(c.trim());
      if (!g) continue;
      const vs = g[1].split(/=|≈/).map((z) => numberIn(z.trim())).filter(Number.isFinite);
      if (vs.length && !close(vs[vs.length - 1], is, 0.02)) put(l.i, say);
      break;
    }
  }
}

/** «Μ μέσο του ΒΓ: Μ((6 − 2)/2, …)», in a triangle whose corners are given. */
function middle({ q, lines, put }: Page): void {
  const N = String.raw`([^(),;=]+|[^(),;=]*\([^()]*\)[^(),;=]*)`, at = (t: string) => [...t.matchAll(new RegExp(String.raw`(?<!\p{L})([\p{Lu}])\s*\(\s*${N}\s*[,;]\s*${N}\s*\)`, 'gu'))].map((m) => ({ name: m[1], p: [numberIn(m[2]), numberIn(m[3])] })).filter((z) => z.p.every(Number.isFinite));
  const given = new Map(at(q).map((z) => [z.name, z.p]));
  if (given.size < 2) return;
  const of = new Map<string, string>(), note = (t: string) => {
    for (const m of t.matchAll(/(?<!\p{L})([\p{Lu}])\s*(?:,\s*)?(?:(?:είναι|ειναι|το|τα|του|στο|=)\s+)*μ[έε]σο\p{L}*\s+(?:(?:του|της|των)\s+)?(?:(?:τμήματος|τμηματος|πλευράς|πλευρας|ευθύγραμμου|ευθυγραμμου)\s+)*([\p{Lu}])\s*([\p{Lu}])(?!\p{L})/gu)) of.set(m[1], m[2] + m[3]);
    for (const m of t.matchAll(/μ[έε]σο\p{L}*\s+([\p{Lu}])\s+(?:του|της)\s+(?:(?:τμήματος|τμηματος|πλευράς|πλευρας)\s+)?([\p{Lu}])\s*([\p{Lu}])(?!\p{L})/gu)) of.set(m[1], m[2] + m[3]);
    if (given.size === 3) for (const m of t.matchAll(/δι[άα]μεσο\p{L}*\s+(?:την\s+|της\s+|είναι\s+)?([\p{Lu}])([\p{Lu}])(?!\p{L})/gu)) if (given.has(m[1]) && !given.has(m[2])) of.set(m[2], [...given.keys()].filter((k) => k !== m[1]).join(''));
  };
  note(q);
  for (const l of lines.slice(1)) {
    note(l.t);
    for (const { name, p } of at(l.t)) {
      const s = of.get(name), [a, b] = s ? [given.get(s[0]), given.get(s[1])] : [];
      if (a && b && !given.has(name) && (!close(p[0], (a[0] + b[0]) / 2, 1e-6) || !close(p[1], (a[1] + b[1]) / 2, 1e-6)) && !doubtful(bare(l.t))) { put(l.i, ['Το μέσο έχει συντεταγμένες $\\left(\\frac{x_1+x_2}{2},\\,\\frac{y_1+y_2}{2}\\right)$: το μισό του **αθροίσματος**.', 'The midpoint has coordinates $\\left(\\frac{x_1+x_2}{2},\\,\\frac{y_1+y_2}{2}\\right)$: half of the **sum**.']); break; }
    }
  }
}

export function given(p: Page): void {
  for (const f of [chance, vectors, triangle, sample, middle]) try { f(p); } catch { /* what cannot be read is not judged */ }
}
