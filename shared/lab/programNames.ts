/**
 * The names and the types of a program in ΓΛΩΣΣΑ or ψευδογλώσσα, looked at without the AI.
 *
 * A name should say what it holds in this problem: «άθροισμα», «μέση_θερμοκρασία», not «Σ», «Τ_ΚΑΤ».
 * Which names say nothing is found here, and a name is changed everywhere at once, so the program
 * stays the same program. A whole number that is given a real value gets the right declaration.
 */
import { foldWord, parseGlossa, type Expr, type GType, type Stmt, type Unit } from './glossa';
import { isKeyword, plainProgram } from './program';

const WORD = /[\p{L}_][\p{L}\p{N}_]*/gu;
/** Every name of the line, not what stands between quotes or after «!». */
const inNames = (line: string, name: (w: string) => string): string =>
  line.split(/('[^']*'|"[^"]*"|!.*$)/u).map((p, i) => (i % 2 ? p : p.replace(WORD, name))).join('');

const parsed = (source: string): Unit[] | null => { try { return parseGlossa(plainProgram(source)); } catch { return null; } };

function each(body: Stmt[], see: (s: Stmt) => void): void {
  for (const s of body) {
    see(s);
    if (s.k === 'if' || s.k === 'select') s.arms.forEach((a) => each(a.body, see));
    else if (s.k === 'while' || s.k === 'until' || s.k === 'for') each(s.body, see);
  }
}
const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');

/** The variables as they are written, in the order they first appear, without the ones that only count turns. */
export function variablesOf(source: string): string[] {
  const units = parsed(source);
  if (!units) return [];
  const names = new Set<string>(), turns = new Set<string>();
  for (const u of units) {
    u.vars?.forEach((_, n) => names.add(foldWord(n)));
    u.params.forEach((n) => names.add(foldWord(n)));
    each(u.body, (s) => {
      if (s.k === 'set') names.add(foldWord(s.to.name));
      if (s.k === 'read') s.to.forEach((to) => names.add(foldWord(to.name)));
      if (s.k === 'for') { turns.add(foldWord(s.v)); names.add(foldWord(s.v)); }
    });
    names.delete(foldWord(u.name));
  }
  const out = new Map<string, string>();
  source.split('\n').forEach((line) => inNames(line, (w) => { const f = foldWord(w); if (names.has(f) && !out.has(f) && !(turns.has(f) && f.length < 3)) out.set(f, w); return w; }));
  return [...out.values()].filter((n) => !/^[ijkικ]$/u.test(n));
}

/** The names that do not say what they hold. `said` is the exercise: a name that it gives itself is kept. */
export function vagueNames(source: string, said: string): string[] {
  const words = (said.match(/[\p{L}\p{N}_]+/gu) ?? []), folded = new Set(words.map(bare));
  // «Πίνακα Α[10]», «Ν μαθητές», «τη μεταβλητή x»: the letters of the exercise. A small «α» or «η» alone is an article.
  const given = new Set(words.filter((w, i) => w.length <= 3 && (/^[\p{Lu}\d_]+$/u.test(w) || /^[a-z]\d?$/.test(w) || /^(?:πινακ|μεταβλητ|αριθμ)/.test(bare(words[i - 1] ?? '')))).map(bare));
  return variablesOf(source).filter((name) => {
    const f = bare(name), parts = f.split('_').filter(Boolean);
    if (given.has(f) || /^(?:max|min)$/.test(f)) return false;
    if (/[a-z]/.test(f)) return true;
    // Written out in capitals it has lost its accents and looks like a word of the language.
    if (name.length > 3 && name === name.toUpperCase()) return true;
    return parts.some((p, i) => {
      const letters = p.replace(/\d+$/, '');
      if (!letters) return i === 0;
      // The small words between two others: «πάνω_από_τη_μέση», «με_ΦΠΑ».
      if (i > 0 && /^(?:με|σε|ανα|απο|και|τησ|του|των|τη|την|το|τον|για|ωσ|ανω|φπα|αν|η|ο|οι|τα|ν)$/.test(letters)) return false;
      if (letters.length <= 2 || !/[αεηιουω]/.test(letters)) return true;
      // «εμβ» of «εμβαδόν», «αθρ», «κατ»: a word cut short.
      return letters.length <= 4 && !folded.has(letters) && ([...folded].some((w) => w.length >= letters.length + 3 && w.startsWith(letters)) || /^(?:αθρ|πλη|μεσ|μεγ|ελα|συν|ποσ|εμβ|κωδ|αρ|βαθ|ονομ|τελ|αριθ|μετρ)$/.test(letters));
    });
  });
}

/** The same program with other names. Null when a new name is no name, or is taken. */
export function renamed(source: string, names: Array<{ old: string; new: string }>): string | null {
  const to = new Map<string, string>(), all = new Set<string>();
  source.split('\n').forEach((line) => inNames(line, (w) => { all.add(foldWord(w)); return w; }));
  for (const n of names) {
    const now = n.new.trim().replace(/[\s-]+/g, '_'), was = foldWord(n.old.trim());
    if (!all.has(was) || isKeyword(n.old.trim()) || !/^\p{L}[\p{L}\p{N}_]{0,27}$/u.test(now) || isKeyword(now)) return null;
    if (foldWord(now) !== was && all.has(foldWord(now))) return null;
    if ([...to].some(([w, x]) => w !== was && foldWord(x) === foldWord(now))) return null;
    to.set(was, now);
  }
  return source.split('\n').map((line) => inNames(line, (w) => to.get(foldWord(w)) ?? w)).join('\n');
}

/** «Σύνολο» beside «τιμή»: every variable begins with a small letter, as the others do. Single letters stay. */
export function evenNames(source: string): string {
  const names = variablesOf(source).filter((n) => /^\p{Lu}[\p{Ll}\d_]*\p{Ll}/u.test(n)).map((n) => ({ old: n, new: n[0].toLowerCase() + n.slice(1) }));
  return names.length ? renamed(source, names) ?? source : source;
}

/** Without the variables that are declared and never used. A parameter is used: it stands in the first line of its part. */
export function usedOnly(source: string): string {
  if (!parsed(source)) return source;
  const first = (l: string) => foldWord(/^\s*([\p{L}_]+)/u.exec(l)?.[1] ?? ''), lines = source.split('\n');
  const part: number[] = [];
  let n = 0;
  for (const l of lines) { if (/^(?:ΠΡΟΓΡΑΜΜΑ|ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)$/.test(first(l))) n++; part.push(n); }
  const kinds = /^(?:ΑΚΕΡΑΙΕΣ|ΠΡΑΓΜΑΤΙΚΕΣ|ΧΑΡΑΚΤΗΡΕΣ|ΛΟΓΙΚΕΣ)$/;
  const used = (at: number): Set<string> => {
    const names = new Set<string>();
    lines.forEach((l, i) => { if (part[i] === at && !kinds.test(first(l))) inNames(l, (w) => { names.add(foldWord(w)); return w; }); });
    return names;
  };
  const out = lines.flatMap((l, i) => {
    const [, head, rest] = (kinds.test(first(l)) && /^(\s*\p{L}+\s*:\s*)(.*)$/u.exec(l)) || [];
    if (!head) return [l];
    const here = used(part[i]), items = rest.match(/[\p{L}_][\p{L}\p{N}_]*(?:\s*\[[^\]]*\])?/gu) ?? [], kept = items.filter((x) => here.has(foldWord(x.replace(/\s*\[.*$/, ''))));
    return kept.length === items.length ? [l] : kept.length ? [`${head}${kept.join(', ')}`] : [];
  })
    // None left: no heading with nothing under it.
    .filter((l, i, all) => first(l) !== 'ΜΕΤΑΒΛΗΤΕΣ' || kinds.test(first(all[i + 1] ?? ''))).join('\n');
  return parsed(out) ? out : source;
}

/** «Δεδομένα // πλήθος //» and then «πλήθος ← 100»: what the algorithm sets by itself at once is not given to it. */
export function givenOnly(source: string): string {
  const lines = source.split('\n'), at = lines.findIndex((l) => /^\s*Δεδομένα\s*\/\/.*\/\/\s*$/u.test(l));
  if (at < 0) return source;
  const set = new Set<string>();
  // Only the lines that give a plain number, one under the other: after them a name may have been read.
  for (const l of lines.slice(at + 1)) {
    const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)\s*←\s*-?\d+(?:\.\d+)?\s*$/u.exec(l);
    if (!m) break;
    set.add(foldWord(m[1]));
  }
  const names = lines[at].replace(/^[^/]*\/\/|\/\/\s*$/g, '').split(/,(?![^[]*\])/).map((n) => n.trim()).filter(Boolean), kept = names.filter((n) => !set.has(foldWord(n)));
  if (kept.length === names.length) return source;
  const out = [...lines.slice(0, at), ...(kept.length ? [`${/^\s*/.exec(lines[at])![0]}Δεδομένα // ${kept.join(', ')} //`] : []), ...lines.slice(at + 1)].join('\n');
  return parsed(out) ? out : source;
}

/** A name as the program writes it: read by the language, it has lost its accents and its small letters. */
const asWritten = (source: string, name: string): string => plainProgram(source).match(WORD)?.find((w) => foldWord(w) === foldWord(name)) ?? name;

/** «ΠΡΟΓΡΑΜΜΑ Εμβαδόν_κύκλου» that calls Εμβαδόν_κύκλου(ακτίνα): in ΓΛΩΣΣΑ capitals make no difference, and two things have one name. The program takes another. */
export function ownTitle(source: string): string {
  const units = parsed(source), [main, ...parts] = units ?? [];
  if (!main || main.kind !== 'program') return source;
  const taken = new Set([...parts.map((u) => foldWord(u.name)), ...[...(main.vars?.keys() ?? [])].map(foldWord)]);
  if (!taken.has(foldWord(main.name)) || taken.has(foldWord('Κύριο_πρόγραμμα'))) return source;
  return source.replace(/^(\s*ΠΡΟΓΡΑΜΜΑ\s+)\S+/iu, '$1Κύριο_πρόγραμμα');
}

/** A variable with the name of a function or a procedure of the same program: «εμβαδόν ← Εμβαδόν(ακτίνα)». */
export function nameTwice(source: string): string | null {
  const units = parsed(source) ?? [], parts = new Set(units.filter((u) => u.kind !== 'program').map((u) => foldWord(u.name)));
  for (const u of units) for (const n of u.vars?.keys() ?? []) if (parts.has(foldWord(n))) return asWritten(source, n);
  return null;
}

/** The first variable of kind ΛΟΓΙΚΗ that is typed in: nobody types ΑΛΗΘΗΣ at a keyboard, they answer ΝΑΙ or ΟΧΙ. */
export function logicalRead(source: string): string | null {
  let found: string | null = null;
  for (const u of parsed(source) ?? []) each(u.body, (s) => {
    if (s.k === 'read') for (const to of s.to) if (typeOf(to, u, []) === 'ΛΟΓΙΚΗ') found ??= to.name;
  });
  return found && asWritten(source, found);
}

/** Declarations too long for the board go on a second line of the same kind, so the program keeps large letters. */
export function shortDeclarations(source: string, most = 78): string {
  const out = source.split('\n').flatMap((l) => {
    const [, head, rest] = /^(\s*(?:ΑΚΕΡΑΙΕΣ|ΠΡΑΓΜΑΤΙΚΕΣ|ΧΑΡΑΚΤΗΡΕΣ|ΛΟΓΙΚΕΣ)\s*:\s*)(.*)$/iu.exec(l) ?? [];
    if (!head || l.length <= most) return [l];
    const rows: string[] = [];
    for (const item of rest.match(/[\p{L}_][\p{L}\p{N}_]*(?:\s*\[[^\]]*\])?/gu) ?? []) {
      const last = rows[rows.length - 1];
      if (last && last.length + item.length + 2 <= most) rows[rows.length - 1] = `${last}, ${item}`;
      else rows.push(head + item);
    }
    return rows.length ? rows : [l];
  }).join('\n');
  return parsed(out) ? out : source;
}

/* ---------- Types ---------- */

const WHOLE = new Set(['Α_Μ']);
function typeOf(e: Expr, u: Unit, units: Unit[]): GType | null {
  const same = (a: string, b: string) => foldWord(a) === foldWord(b);
  if (e.k === 'val') return typeof e.v === 'number' ? (e.real || !Number.isInteger(e.v) ? 'ΠΡΑΓΜΑΤΙΚΗ' : 'ΑΚΕΡΑΙΑ') : typeof e.v === 'boolean' ? 'ΛΟΓΙΚΗ' : 'ΧΑΡΑΚΤΗΡΑΣ';
  if (e.k === 'var') return [...(u.vars ?? [])].find(([n]) => same(n, e.name))?.[1].type ?? null;
  if (e.k === 'un') return typeOf(e.a, u, units);
  if (e.k === 'call') {
    const own = units.find((f) => f.kind === 'function' && same(f.name, e.name));
    if (own) return own.type ?? null;
    const name = foldWord(e.name);
    return WHOLE.has(name) ? 'ΑΚΕΡΑΙΑ' : name === 'Α_Τ' && e.args[0] ? typeOf(e.args[0], u, units) : 'ΠΡΑΓΜΑΤΙΚΗ';
  }
  const op = foldWord(e.op);
  if (op === '/') return 'ΠΡΑΓΜΑΤΙΚΗ';
  if (op === 'DIV' || op === 'MOD') return 'ΑΚΕΡΑΙΑ';
  if (!/^[-+*^]$/.test(op)) return 'ΛΟΓΙΚΗ';
  const both = [typeOf(e.a, u, units), typeOf(e.b, u, units)];
  return both.includes('ΠΡΑΓΜΑΤΙΚΗ') ? 'ΠΡΑΓΜΑΤΙΚΗ' : both.every((x) => x === 'ΑΚΕΡΑΙΑ') ? 'ΑΚΕΡΑΙΑ' : null;
}

/** The names that must stay whole numbers: they count turns, show a place, or take part in DIV and MOD. */
function wholeOnes(u: Unit): Set<string> {
  const out = new Set<string>();
  const all = (e: Expr, whole: boolean): void => {
    if (e.k === 'var') { if (whole) out.add(foldWord(e.name)); e.index.forEach((i) => all(i, true)); }
    else if (e.k === 'un') all(e.a, whole);
    else if (e.k === 'call') e.args.forEach((a) => all(a, false));
    else if (e.k === 'bin') { const w = /^(?:DIV|MOD)$/.test(foldWord(e.op)); all(e.a, whole || w); all(e.b, whole || w); }
  };
  each(u.body, (s) => {
    if (s.k === 'set') { all(s.to, false); all(s.e, false); }
    else if (s.k === 'read') s.to.forEach((x) => all(x, false));
    else if (s.k === 'write') s.e.forEach((x) => all(x, false));
    else if (s.k === 'if') s.arms.forEach((a) => a.c && all(a.c, false));
    else if (s.k === 'while' || s.k === 'until') all(s.c, false);
    else if (s.k === 'for') { out.add(foldWord(s.v)); all(s.from, false); all(s.to, false); if (s.by) all(s.by, false); }
    else if (s.k === 'call') s.args.forEach((a) => all(a, false));
  });
  return out;
}

/** The first whole-number variable that is given a real value: a mistake of ΓΛΩΣΣΑ, also when the values we tried were whole. */
export function realInWhole(source: string): { name: string; line: number; unit: number; whole: boolean } | null {
  const units = parsed(source);
  if (!units) return null;
  for (const [unit, u] of units.entries()) {
    if (!u.vars) continue;
    let found: { name: string; line: number } | null = null;
    const look = (name: string, e: Expr, line: number, v: Unit = u) => {
      const was = [...(v.vars ?? [])].find(([n]) => foldWord(n) === foldWord(name))?.[1].type ?? (v.kind === 'function' && foldWord(v.name) === foldWord(name) ? v.type : undefined);
      if (!found && was === 'ΑΚΕΡΑΙΑ' && typeOf(e, u, units) === 'ΠΡΑΓΜΑΤΙΚΗ') found = { name, line };
    };
    each(u.body, (s) => { if (s.k === 'set') look(s.to.name, s.e, s.line); });
    if (found) return { ...(found as { name: string; line: number }), unit, whole: wholeOnes(u).has(foldWord((found as { name: string }).name)) };
  }
  return null;
}

/** Its declaration put right: «μέγιστο» moves from ΑΚΕΡΑΙΕΣ to ΠΡΑΓΜΑΤΙΚΕΣ. What cannot be put right so stays. */
export function rightTypes(source: string): string {
  let text = source;
  for (let n = 0; n < 12; n++) {
    const wrong = realInWhole(text);
    if (!wrong || wrong.whole) return text;
    const next = declaredReal(text, wrong.name, wrong.unit);
    if (!next || next === text) return text;
    text = next;
  }
  return text;
}

function declaredReal(source: string, name: string, unit: number): string | null {
  const lines = source.split('\n'), first = (l: string) => foldWord(/^\s*([\p{L}_]+)/u.exec(l)?.[1] ?? '');
  const starts = lines.flatMap((l, i) => (/^(?:ΠΡΟΓΡΑΜΜΑ|ΑΛΓΟΡΙΘΜΟΣ|ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)$/.test(first(l)) ? [i] : [])), from = starts[unit], to = starts[unit + 1] ?? lines.length;
  if (from === undefined) return null;
  const own = new RegExp(`^(\\s*(?:ΣΥΝΑΡΤΗΣΗ|Συνάρτηση)\\s+([\\p{L}_][\\p{L}\\p{N}_]*)\\s*\\(.*\\)\\s*:\\s*)(?:ΑΚΕΡΑΙΑ|Ακέραια)\\s*$`, 'u').exec(lines[from]);
  if (own && foldWord(own[2]) === foldWord(name)) { lines[from] = `${own[1]}ΠΡΑΓΜΑΤΙΚΗ`; return lines.join('\n'); }
  for (let i = from; i < to; i++) {
    if (first(lines[i]) !== 'ΑΚΕΡΑΙΕΣ') continue;
    const [, head, rest] = /^(\s*[\p{L}]+\s*:\s*)(.*)$/u.exec(lines[i]) ?? [], items = rest?.match(/[\p{L}_][\p{L}\p{N}_]*(?:\s*\[[^\]]*\])?/gu) ?? [];
    const item = items.find((x) => foldWord(x.replace(/\s*\[.*$/, '')) === foldWord(name));
    if (!item) continue;
    const left = items.filter((x) => x !== item), real = lines.findIndex((l, k) => k > from && k < to && first(l) === 'ΠΡΑΓΜΑΤΙΚΕΣ');
    if (real >= 0) lines[real] = `${lines[real].trimEnd()}, ${item}`;
    else lines.splice(i + 1, 0, `${/^\s*/.exec(lines[i])![0]}ΠΡΑΓΜΑΤΙΚΕΣ: ${item}`);
    if (left.length) lines[i] = `${head}${left.join(', ')}`;
    else lines.splice(i, 1);
    return lines.join('\n');
  }
  return null;
}
