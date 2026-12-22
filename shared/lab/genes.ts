/**
 * Heredity worked out exactly: crosses with any number of independent genes, and family trees with the
 * ways of inheritance they allow. Complete penetrance and no new mutations, as in school exercises.
 */

/* ---------- Crosses ---------- */

/** The two alleles of one gene; a male has 'Y' in the second place of an X-linked one. */
export type Pair = [string, string];
export interface Child { genes: Pair[]; p: number }

/** Every kind of child with its probability. Alleles are kept in the order mother, father. */
export function children(mother: Pair[], father: Pair[], dies: (g: Pair[]) => boolean = () => false): Child[] {
  let out: Child[] = [{ genes: [], p: 1 }];
  // An X-linked gene of the father: the Y goes with all of them together.
  const linked = father.map((g) => g[1] === 'Y');
  const sexes = linked.some(Boolean) ? [0, 1] : [0];
  out = sexes.map((s) => ({ genes: [], p: 1 / sexes.length, s }) as Child & { s: number });
  mother.forEach((m, i) => {
    out = out.flatMap((c) => {
      const s = (c as Child & { s: number }).s;
      const dad = linked[i] ? [father[i][s]] : father[i];
      return m.flatMap((a) => dad.map((b) => ({ ...c, genes: [...c.genes, [a, b] as Pair], p: c.p / (2 * dad.length) })));
    });
  });
  const alive = out.filter((c) => !dies(c.genes));
  const all = alive.reduce((s, c) => s + c.p, 0);
  const same = new Map<string, Child>();
  for (const c of alive) {
    const key = c.genes.map((g) => (g[1] === 'Y' ? g.join('') : [...g].sort().join(''))).join(' ');
    const had = same.get(key);
    if (had) had.p += c.p / all; else same.set(key, { genes: c.genes, p: c.p / all });
  }
  return [...same.values()];
}
export const chance = (cs: Child[], is: (g: Pair[]) => boolean): number => cs.filter((c) => is(c.genes)).reduce((s, c) => s + c.p, 0);

/* ---------- Family trees ---------- */

export interface Person { id: string; sex: 'm' | 'f'; ill: boolean; mother?: string; father?: string }
export type Mode = 'AD' | 'AR' | 'XD' | 'XR';
export const MODES: Mode[] = ['AD', 'AR', 'XD', 'XR'];
/** Genotypes in general letters: A over a. */
export type Geno = 'AA' | 'Aa' | 'aa' | 'AY' | 'aY';

const isX = (m: Mode) => m[0] === 'X';
const isIll = (m: Mode, g: Geno) => (m[1] === 'D' ? g.includes('A') : !g.includes('A'));
export function genosFor(m: Mode, p: Pick<Person, 'sex' | 'ill'>): Geno[] {
  const all: Geno[] = isX(m) && p.sex === 'm' ? ['AY', 'aY'] : ['AA', 'Aa', 'aa'];
  return all.filter((g) => isIll(m, g) === p.ill);
}
function canHave(m: Mode, mother: Geno, father: Geno, child: Geno): boolean {
  const has = (g: Geno, x: string) => g.includes(x);
  if (isX(m) && child[1] === 'Y') return has(mother, child[0]) && father[1] === 'Y';
  return (has(mother, child[0]) && has(father, child[1])) || (has(mother, child[1]) && has(father, child[0]));
}

export type Reason = 'ill-from-healthy' | 'healthy-from-ill' | 'father-daughter' | 'son-mother' | 'mother-son' | 'daughter-father';
export interface Verdict {
  mode: Mode;
  possible: boolean;
  /** What each may be, when it is possible. */
  genos: Record<string, Geno[]>;
  /** The family that rules it out. */
  why?: { rule: Reason; child: string; mother: string; father: string };
}

/** Which rule a single family breaks. */
function broken(m: Mode, mum: Person, dad: Person, kid: Person): Reason | null {
  const D = m[1] === 'D';
  if (D && kid.ill && !mum.ill && !dad.ill) return 'ill-from-healthy';
  if (!D && !kid.ill && mum.ill && dad.ill) return 'healthy-from-ill';
  if (m === 'XD') {
    if (dad.ill && kid.sex === 'f' && !kid.ill) return 'father-daughter';
    if (!mum.ill && kid.sex === 'm' && kid.ill) return 'son-mother';
  }
  if (m === 'XR') {
    if (mum.ill && kid.sex === 'm' && !kid.ill) return 'mother-son';
    if (!dad.ill && kid.sex === 'f' && kid.ill) return 'daughter-father';
  }
  return null;
}

export function judgeFamily(family: Person[], mode: Mode): Verdict {
  const by = new Map(family.map((p) => [p.id, p]));
  const homes = family.flatMap((k) => { const m = k.mother && by.get(k.mother), f = k.father && by.get(k.father); return m && f ? [{ k, m, f }] : []; });
  for (const { k, m, f } of homes) { const rule = broken(mode, m, f, k); if (rule) return { mode, possible: false, genos: {}, why: { rule, child: k.id, mother: m.id, father: f.id } }; }
  // Everything that takes part in at least one way of filling in the whole tree.
  const seen: Record<string, Set<Geno>> = Object.fromEntries(family.map((p) => [p.id, new Set<Geno>()]));
  const now: Record<string, Geno> = {};
  // Parents first, so that a child is tried only with parents already filled in.
  const order: Person[] = [];
  const add = (p: Person) => { if (order.includes(p)) return; for (const q of [p.mother, p.father]) { const x = q && by.get(q); if (x) add(x); } order.push(p); };
  family.forEach(add);
  const fill = (i: number, fixed?: [string, Geno]): boolean => {
    if (i === order.length) return true;
    const p = order[i], m = p.mother ? now[p.mother] : undefined, f = p.father ? now[p.father] : undefined;
    for (const g of genosFor(mode, p)) {
      if ((fixed && fixed[0] === p.id && fixed[1] !== g) || (m && f && !canHave(mode, m, f, g))) continue;
      now[p.id] = g;
      if (fill(i + 1, fixed)) return true;
      delete now[p.id];
    }
    return false;
  };
  for (const p of family) for (const g of genosFor(mode, p)) if (!seen[p.id].has(g) && fill(0, [p.id, g])) for (const q of family) seen[q.id].add(now[q.id]);
  const genos = Object.fromEntries(family.map((p) => [p.id, genosFor(mode, p).filter((g) => seen[p.id].has(g))]));
  return { mode, possible: family.every((p) => genos[p.id].length), genos };
}

/** Chance that the next child of a couple is ill; null while a parent's genotype is open and it matters. */
export function nextChild(v: Verdict, mother: string, father: string): { ill: number; sons: number; daughters: number } | null {
  if (!v.possible) return null;
  const results = (v.genos[mother] ?? []).flatMap((m) => (v.genos[father] ?? []).map((f) => {
    const cs = children([[m[0], m[1]]], [[f[0], f[1]]]);
    const ill = (g: Pair[]) => (v.mode[1] === 'D' ? g[0].includes('A') : !g[0].includes('A'));
    const all = chance(cs, ill);
    if (v.mode[0] === 'A') return { ill: all, sons: all, daughters: all };
    const sons = 2 * chance(cs, (g) => g[0][1] === 'Y' && ill(g));
    return { ill: all, sons, daughters: 2 * all - sons };
  }));
  const a = results[0];
  return a && results.every((r) => Math.abs(r.ill - a.ill) < 1e-9 && Math.abs(r.sons - a.sons) < 1e-9) ? a : null;
}

/* ---------- Shapes of trees ---------- */

/** Three generations: a couple, their children (some married) and grandchildren. */
export const SHAPES: Record<string, Array<{ sex: 'm' | 'f'; parents?: [mother: number, father: number] }>> = {
  a: [{ sex: 'm' }, { sex: 'f' }, { sex: 'f', parents: [1, 0] }, { sex: 'm', parents: [1, 0] }, { sex: 'f' }, { sex: 'm', parents: [1, 0] }, { sex: 'm', parents: [4, 3] }, { sex: 'f', parents: [4, 3] }, { sex: 'm', parents: [4, 3] }],
  b: [{ sex: 'm' }, { sex: 'f' }, { sex: 'm' }, { sex: 'f', parents: [1, 0] }, { sex: 'm', parents: [1, 0] }, { sex: 'f', parents: [1, 0] }, { sex: 'm' }, { sex: 'f', parents: [3, 2] }, { sex: 'm', parents: [3, 2] }, { sex: 'm', parents: [5, 6] }, { sex: 'f', parents: [5, 6] }],
  c: [{ sex: 'm' }, { sex: 'f' }, { sex: 'f', parents: [1, 0] }, { sex: 'm', parents: [1, 0] }, { sex: 'f', parents: [1, 0] }, { sex: 'm', parents: [1, 0] }],
};
const ROMAN = ['I', 'II', 'III', 'IV'];

export interface Placed extends Person { x: number; y: number; name: string }
export interface Tree { people: Placed[]; couples: Array<{ a: Placed; b: Placed; kids: Placed[] }>; w: number; h: number }

/** Places everyone: one column for each person, one row for each generation. Every couple but the first has one who married in. */
export function plant(family: Person[]): Tree {
  const by = new Map(family.map((p) => [p.id, p]));
  const homes = new Map<string, { a: string; b: string; kids: string[] }>();
  for (const k of family) if (k.mother && k.father) { const key = `${k.father} ${k.mother}`; const h = homes.get(key) ?? { a: k.father, b: k.mother, kids: [] }; h.kids.push(k.id); homes.set(key, h); }
  const homeOf = (id: string) => [...homes.values()].find((h) => h.a === id || h.b === id);
  const at = new Map<string, { x: number; y: number }>();
  /** Puts someone with partner and descendants from column x on; gives back how many columns they took. */
  const put = (id: string, x: number, y: number): number => {
    const h = homeOf(id);
    if (!h) { at.set(id, { x, y }); return 1; }
    let w = 0;
    for (const k of h.kids) w += put(k, x + w, y + 1);
    const spare = Math.max(0, 2 - w) / 2;
    if (spare) for (const k of h.kids) at.get(k)!.x += spare;
    w = Math.max(2, w);
    const mid = x + w / 2 - 0.5;
    const other = h.a === id ? h.b : h.a;
    // The one born in the family stands towards their own parents' line; men on the left at the top.
    const first = y === 0 ? h.a : id;
    at.set(first, { x: mid - 0.5, y });
    at.set(first === id ? other : id, { x: mid + 0.5, y });
    return w;
  };
  const root = [...homes.values()].find((h) => !by.get(h.a)!.mother && !by.get(h.b)!.mother && h.kids.some((k) => homeOf(k) || homes.size === 1)) ?? [...homes.values()][0];
  const w = root ? put(root.a, 0, 0) : 1;
  const rows = [...new Set([...at.values()].map((p) => p.y))].sort();
  const people = family.filter((p) => at.has(p.id)).map((p) => ({ ...p, ...at.get(p.id)!, name: '' }));
  for (const y of rows) people.filter((p) => p.y === y).sort((a, b) => a.x - b.x).forEach((p, i) => (p.name = `${ROMAN[y]}${i + 1}`));
  const get = (id: string) => people.find((p) => p.id === id)!;
  return { people, couples: [...homes.values()].filter((h) => at.has(h.a) && at.has(h.b)).map((h) => ({ a: get(h.a), b: get(h.b), kids: h.kids.map(get) })), w, h: rows.length };
}

/** A family of a shape in which the illness is passed on in a given way. `next` gives numbers from 0 to 1. */
export function bornFamily(shape: string, mode: Mode, next: () => number): Person[] {
  const form = SHAPES[shape] ?? SHAPES.a;
  const genos: Geno[] = [];
  return form.map((p, i) => {
    const kid = p.parents;
    // Those with children keep their sex; the rest get one by chance.
    const parent = form.some((q) => q.parents?.includes(i));
    const sex = parent ? p.sex : next() < 0.5 ? 'm' : 'f';
    const male = isX(mode) && sex === 'm';
    let g: Geno;
    if (kid) {
      const pick = (s: Geno) => s[next() < 0.5 ? 0 : 1];
      const m = pick(genos[kid[0]]);
      const f = isX(mode) ? (male ? 'Y' : genos[kid[1]][0]) : pick(genos[kid[1]]);
      g = (f === 'Y' ? `${m}Y` : [m, f].sort().join('')) as Geno;
    } else {
      const r = next();
      g = male ? (r < 0.5 ? 'AY' : 'aY') : r < 0.12 ? 'AA' : r < 0.68 ? 'Aa' : 'aa';
    }
    genos.push(g);
    return { id: String(i + 1), sex, ill: isIll(mode, g), ...(kid ? { mother: String(kid[0] + 1), father: String(kid[1] + 1) } : {}) };
  });
}
