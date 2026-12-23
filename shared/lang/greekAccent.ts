/**
 * Accents, breathings and contraction of Ancient Greek (Attic). Long α, ι, υ are written with a
 * line (ᾱ ῑ ῡ) inside the engine and lose it in what people see. "(ν)" is the movable ν.
 */
interface U { c: string; m: string }
const ACUTE = '\u0301', CIRC = '\u0342', GRAVE = '\u0300', LONG = '\u0304', BREVE = '\u0306', IOTA = '\u0345', DIA = '\u0308', SMOOTH = '\u0313', ROUGH = '\u0314';
const VOWEL = /[αεηιουω]/, PAIRS = new Set(['αι', 'ει', 'οι', 'υι', 'αυ', 'ευ', 'ου', 'ηυ']);
const units = (s: string): U[] => {
  const out: U[] = [];
  for (const ch of s.normalize('NFD')) if (/\p{M}/u.test(ch) && out.length) out[out.length - 1].m += ch; else out.push({ c: ch, m: '' });
  return out;
};
const joined = (u: U[]): string => u.map((x) => x.c + x.m).join('').normalize('NFC');
const without = (s: string, marks: string): string => [...s.normalize('NFD')].filter((c) => !marks.includes(c)).join('').normalize('NFC');
const tail = (s: string): [string, string] => (s.endsWith('(ν)') ? [s.slice(0, -3), '(ν)'] : [s, '']);

/** Each syllable's vowel: first and last letter. */
function vowels(u: U[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < u.length; i++) {
    if (!VOWEL.test(u[i].c.toLowerCase())) continue;
    const next = u[i + 1];
    if (next && PAIRS.has(u[i].c.toLowerCase() + next.c) && !next.m.includes(DIA) && !u[i].m && !next.m.includes(LONG)) { out.push([i, i + 1]); i++; } else out.push([i, i]);
  }
  return out;
}
const isLong = (u: U[], [a, b]: [number, number], last: boolean, optative = false): boolean => {
  if (a !== b) return !(last && !optative && b === u.length - 1 && /^[αο]ι$/.test(u[a].c + u[b].c));
  return /[ηω]/.test(u[a].c) || u[a].m.includes(LONG) || u[a].m.includes(IOTA);
};
/** Without accents. A circumflex says its vowel is long, so that is kept: πᾶσα, πᾶσαι. */
export const bare = (s: string): string => {
  const u = units(s);
  u.forEach((x, i) => { if (x.m.includes(CIRC) && /[αιυ]/i.test(x.c) && !/[\u0304\u0345]/.test(x.m) && !(i && PAIRS.has(u[i - 1].c.toLowerCase() + x.c) && !u[i - 1].m && !x.m.includes(DIA))) x.m = LONG + x.m; });
  return without(joined(u), ACUTE + CIRC + GRAVE);
};
/** As it is written: no length marks. */
export const shown = (s: string): string => without(s, LONG + BREVE);
export const syllables = (s: string): number => vowels(units(tail(s)[0])).length;

/**
 * Puts the accent on a syllable counted from the end (1, 2 or 3). The third from the end holds it
 * only before a short last syllable; on the second the kind follows from the lengths.
 */
export function accent(word: string, fromEnd: number, opt: { circ?: boolean; optative?: boolean; /** πόλεως: -εως counts as short. */ free?: boolean } = {}): string {
  const [w, nu] = tail(bare(word)), u = units(w), v = vowels(u), n = v.length;
  const lastLong = isLong(u, v[n - 1], true, opt.optative) && !opt.free;
  let at = Math.min(fromEnd, n, 3);
  if (at === 3 && lastLong) at = 2;
  const kind = at === 3 ? ACUTE : at === 2 ? (isLong(u, v[n - 2], false) && !lastLong ? CIRC : ACUTE) : opt.circ ? CIRC : ACUTE;
  u[v[n - at][1]].m += kind;
  return joined(u) + nu;
}
/** As far from the end as the last syllable lets it: verbs. */
export const recede = (word: string, optative = false): string => {
  const w = tail(bare(word))[0], u = units(w), v = vowels(u);
  return accent(word, 3, { optative, circ: v.length === 1 && isLong(u, v[0], false) });
};
/** Keeps the accent on the syllable where the basic form has it: names. */
export function keep(word: string, basic: string, opt: { circ?: boolean; free?: boolean } = {}): string {
  return accent(word, Math.max(1, syllables(word) - accentedAt(basic)), opt);
}
/** Which syllable carries the accent, from the start; -1 for none. */
export function accentedAt(word: string): number {
  const u = units(tail(word)[0]);
  return vowels(u).findIndex(([a, b]) => [a, b].some((i) => u[i].m.includes(ACUTE) || u[i].m.includes(CIRC) || u[i].m.includes(GRAVE)));
}

/* ---------- Contraction ---------- */

const TABLES: Record<string, Record<string, string>> = {
  α: { ε: 'ᾱ', ει: 'ᾳ', η: 'ᾱ', ῃ: 'ᾳ', ο: 'ω', ου: 'ω', ω: 'ω', οι: 'ῳ' },
  /** ζήω, χρήομαι. */
  ᾱ: { ε: 'η', ει: 'ῃ', η: 'η', ῃ: 'ῃ', ο: 'ω', ου: 'ω', ω: 'ω', οι: 'ῳ' },
  ε: { ε: 'ει', ει: 'ει', η: 'η', ῃ: 'ῃ', ο: 'ου', ου: 'ου', ω: 'ω', οι: 'οι' },
  ο: { ε: 'ου', ει: 'οι', η: 'ω', ῃ: 'οι', ο: 'ου', ου: 'ου', ω: 'ω', οι: 'οι' },
};
/** Joins a stem's last vowel with the ending's first; the accent of the open form decides the new one. */
export function contract(stem: string, ending: string, optative = false): string {
  const open = recede(stem + ending, optative), [w, nu] = tail(open), u = units(w), v = vowels(u);
  const k = vowels(units(bare(stem))).length - 1, first = v[k], second = v[k + 1];
  const has = (s: [number, number]) => [s[0], s[1]].some((i) => u[i].m.includes(ACUTE) || u[i].m.includes(CIRC));
  const from = joined([{ c: u[first[1]].c, m: u[first[1]].m.replace(ACUTE, '').replace(CIRC, '') }]);
  const with_ = bare(joined(u.slice(second[0], second[1] + 1)));
  const got = units(TABLES[from]?.[with_] ?? `${from}${with_}`);
  got[got.length - 1].m += has(first) ? CIRC : has(second) ? ACUTE : '';
  const out = joined([...u.slice(0, first[1]), ...got, ...u.slice(second[1] + 1)]);
  // A single syllable, or a long last one that took a circumflex, is as it is; the middle follows the lengths.
  const at = accentedAt(out);
  const n = syllables(out);
  return (at >= 0 && at === n - 2 ? accent(out, 2, { optative }) : out) + (/[εο]$/.test(ending.replace('(ν)', '')) ? '' : nu);
}

/* ---------- Augment ---------- */

const LONGER: Record<string, string> = { α: 'η', ᾱ: 'η', ε: 'η', ο: 'ω', αι: 'ῃ', ᾳ: 'ῃ', οι: 'ῳ', αυ: 'ηυ', ευ: 'ηυ', ι: 'ῑ', υ: 'ῡ', ει: 'ει', ου: 'ου', η: 'η', ω: 'ω' };
export function augment(stem: string): string {
  const u = units(stem), v = vowels(u)[0];
  if (!v || v[0] > 0) return (stem.startsWith('ρ') || stem.startsWith('ῥ') ? `ἐρρ${bare(without(stem, ROUGH)).slice(1)}` : `ἐ${stem}`);
  const breath = u[v[1]].m.includes(ROUGH) ? ROUGH : SMOOTH;
  const plain = joined(u.slice(v[0], v[1] + 1).map((x) => ({ c: x.c, m: x.m.replace(ROUGH, '').replace(SMOOTH, '') })));
  const got = units(LONGER[plain] ?? plain);
  got[got.length - 1].m = breath + got[got.length - 1].m;
  return joined([...got, ...u.slice(v[1] + 1)]);
}

/* ---------- Reading answers ---------- */

/** Small letters, acute for grave, no length marks or signs; a movable ν may be there or not. */
const tidy = (s: string): string => without(s.toLowerCase(), LONG + BREVE).normalize('NFD').replace(/\u0300/g, ACUTE).replace(/\u0384|\u00b4/g, '').normalize('NFC').replace(/ς/g, 'σ').replace(/[^\p{L}\p{M} ()]/gu, ' ').replace(/\s+/g, ' ').trim();
const ways = (s: string): string[] => (s.includes('(ν)') ? [s.replace('(ν)', ''), s.replace('(ν)', 'ν')] : [s]);
export const plainGreek = (s: string): string => tidy(s).normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
/** Right with its accents and breathings · right letters only · wrong. */
export function sameGreek(said: string, want: string[]): 'right' | 'letters' | 'wrong' {
  const all = want.flatMap((w) => ways(w));
  if (!said.trim()) return 'wrong';
  const s = said.replace('(ν)', 'ν');
  if (all.some((w) => tidy(w) === tidy(s))) return 'right';
  return all.some((w) => plainGreek(w) === plainGreek(s)) ? 'letters' : 'wrong';
}

/* ---------- Writing ---------- */

/** The marks a keyboard may lack, as buttons: what is shown and what it puts on a letter. */
export const GREEK_MARKS: Array<{ id: string; sign: string; mark: string }> = [
  { id: 'smooth', sign: '᾿', mark: SMOOTH }, { id: 'rough', sign: '῾', mark: ROUGH }, { id: 'acute', sign: '´', mark: ACUTE },
  { id: 'circ', sign: '῀', mark: CIRC }, { id: 'iota', sign: 'ͺ', mark: IOTA }, { id: 'dia', sign: '¨', mark: DIA },
];
const EITHER = [[SMOOTH, ROUGH], [ACUTE, CIRC, GRAVE]];
const TAKES: Record<string, RegExp> = { [SMOOTH]: /[αεηιουωρ]/i, [ROUGH]: /[αεηιουωρ]/i, [ACUTE]: /[αεηιουω]/i, [CIRC]: /[αηιυω]/i, [IOTA]: /[αηω]/i, [DIA]: /[ιυ]/i };
/** Puts a mark on the letter before the cursor, takes it off if it is there, and drops one it can't stand beside. */
export function putMark(text: string, at: number, mark: string): { text: string; at: number } {
  const before = text.slice(0, at).normalize('NFC'), last = [...before].pop() ?? '', d = last.normalize('NFD');
  if (!TAKES[mark]?.test(d[0] ?? '')) return { text, at };
  const drop = EITHER.find((g) => g.includes(mark))?.join('') ?? mark;
  const kept = [...d].filter((c) => !drop.includes(c)).join(''), head = before.slice(0, before.length - last.length) + (kept + (d.includes(mark) ? '' : mark)).normalize('NFC');
  return { text: head + text.slice(at), at: head.length };
}
