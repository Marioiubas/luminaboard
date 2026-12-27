import { chains, level, numeral } from './formula';
import type { Say } from './lines';
import { atoms, doses, near, saidIn, show, SPEC, split, typed, type Dose } from './moles';

/**
 * Solutions of acids, bases and salts: what is in the beaker after mixing, diluting and neutralising, and the pH that
 * follows, worked out from the balance of charge (no approximation). Every «pH = …», «[H₃O⁺] = …», «[OH⁻] = …»,
 * «Ka = …», «α = …» of the student is held against it.
 */
const KW = 1e-14;
const STRONG: Record<string, number> = { HCl: 1, HBr: 1, HI: 1, HNO3: 1, HClO4: 1, H2SO4: 2 }, BASES: Record<string, number> = { NaOH: 1, KOH: 1, LiOH: 1, 'Ca(OH)2': 2, 'Ba(OH)2': 2 };
const WEAK = /^(?:CH3COOH|HCOOH|C2H5COOH|CH3CH2COOH|C6H5COOH|HF|HCN|HA|HNO2|HClO)$/, WEAKB = /^(?:NH3|CH3NH2|C2H5NH2)$/, SALTA = /^(?:(?:CH3COO|HCOO|C2H5COO|CH3CH2COO|C6H5COO)(?:Na|K)|(?:Na|K)(?:F|CN|A|NO2|ClO))$/, SALTB = /^(?:NH4|CH3NH3|C2H5NH3)(?:Cl|Br|NO3|I)$/;
type Pot = { h: number; oh: number; a: number; ac: number; b: number; bh: number };
const none = (): Pot => ({ h: 0, oh: 0, a: 0, ac: 0, b: 0, bh: 0 });
/** pH of a pot (mol/L): bisection on the sum of the charges. */
function exact(p: Pot, Ka: number, Kb: number): number {
  const Kc = KW / Kb, A = p.a + p.ac, B = p.b + p.bh, spare = p.oh + p.ac - p.h - p.bh;
  let lo = -1.5, hi = 15.5;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, h = 10 ** -m; if (h - KW / h + spare + (B ? B * h / (h + Kc) : 0) - (A ? A * Ka / (h + Ka) : 0) > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const NUM = String.raw`(10\^\(?-?\d+\)?|\d+(?:\.\d+)?(?:\s*\*\s*10\^\(?-?\d+\)?)?)`;
const read = (s: string) => numeral(level(s.includes('(') ? s : s.replace(')', '')))?.raw ?? NaN;

const SAY: Record<string, Say> = {
  weak: ['Το οξύ (ή η βάση) είναι **ασθενές**: ιοντίζεται λίγο. $[H_3O^+]=\\sqrt{K_a\\,c}$, ή για βάση $[OH^-]=\\sqrt{K_b\\,c}$, όχι όλη η συγκέντρωση.', 'The acid (or base) is **weak**: little of it ionises. $[H_3O^+]=\\sqrt{K_a\\,c}$, or $[OH^-]=\\sqrt{K_b\\,c}$ for a base, not the whole concentration.'],
  salt: ['Για το ιόν του άλατος χρειάζεται η σταθερά του **συζυγούς**: $K_b=\\frac{K_w}{K_a}$ (ή $K_a=\\frac{K_w}{K_b}$).', 'The ion of the salt needs the constant of its **conjugate**: $K_b=\\frac{K_w}{K_a}$ (or $K_a=\\frac{K_w}{K_b}$).'],
  mixed: ['Μετά την ανάμειξη ή την αραίωση άλλαξε ο **όγκος**: βρείτε πρώτα τα mol και διαιρέστε με τον τελικό όγκο.', 'After mixing or diluting the **volume** has changed: find the moles first, then divide by the final volume.'],
  react: ['Πρώτα γίνεται η **εξουδετέρωση**: βρείτε τι έχει μείνει και τι έχει σχηματιστεί, και με αυτά υπολογίστε το pH.', 'First comes the **neutralisation**: find what is left and what has formed, and work out the pH from those.'],
  common: ['Υπάρχει **κοινό ιόν** από τον ισχυρό ηλεκτρολύτη: $K_a=\\frac{[H_3O^+][A^-]}{[HA]}$ με το $[H_3O^+]$ (ή $[OH^-]$) του ισχυρού. Δεν ισχύει εδώ το $α=\\sqrt{\\frac{K}{c}}$.', 'There is a **common ion** from the strong electrolyte: $K_a=\\frac{[H_3O^+][A^-]}{[HA]}$ with the $[H_3O^+]$ (or $[OH^-]$) of the strong one. $α=\\sqrt{\\frac{K}{c}}$ does not hold here.'],
  buffer: ['Ρυθμιστικό διάλυμα: $pH=pK_a+\\log\\frac{c_{βάσης}}{c_{οξέος}}$, με τη βάση **πάνω**.', 'Buffer: $pH=pK_a+\\log\\frac{c_{base}}{c_{acid}}$, with the base **above**.'],
  plain: ['Ελέγξτε ξανά: $pH=-\\log[H_3O^+]$, $pOH=-\\log[OH^-]$ και $pH+pOH=14$ στους 25 °C.', 'Check again: $pH=-\\log[H_3O^+]$, $pOH=-\\log[OH^-]$ and $pH+pOH=14$ at 25 °C.'],
};

export function ions(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), good = new Set<number>(), ts = raw.map((t) => typed(t)), q = ts[0], fold = (t: string) => t.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase(), b = fold(raw[0]), put = (i: number, s: Say) => { if (!bad.has(i)) bad.set(i, s); };
  const lines = ts.map((t, i) => ({ t, i, p: fold(raw[i]), s: t.replace(/\s+/g, '') })).slice(1).filter((l) => !/(?<!\p{L})(?:αν|εστω|δεν|οχι|αντι|λαθος)(?!\p{L})/u.test(l.p));
  const ds = doses(q);
  if (!ds.length) return { bad, good };
  // A strong acid or base given by its pH, then diluted.
  const from = /(?<!\p{L})pH\s*=\s*(\d+(?:\.\d+)?)/u.exec(q), only = ds.length === 1 && ds[0].V !== undefined && ds[0].c === undefined ? ds[0] : null;
  if (from && only && /αραι|νερ/.test(b) && (STRONG[only.x] === 1 || BASES[only.x]) && !/ποσ[αοη]\p{L}*\s+(?:ml|l|ογκο|νερο)|ποσος\s+ογκος|(?<!\p{L})ph\s*=[^;]*(?<!\p{L})ph\s*=/u.test(b)) {
    const v = [...q.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*(mL|ml|L)(?![\p{L}\d\/])/gu)].map((m) => Number(m[1]) * (/^m/.test(m[2]) ? 1e-3 : 1)), to = v.length === 2 ? (/(?:στα|σε|μεχρι|εως)\s+(?:τα\s+|τελικο\s+ογκο\s+|ογκο\s+)?\d+(?:[.,]\d+)?\s*m?l/u.test(b) ? Math.max(...v) : only.V! + v.find((z) => z !== only.V)!) : NaN, p0 = Number(from[1]);
    if (to > only.V!) {
      const lg = Math.log10(to / only.V!), p1 = STRONG[only.x] ? p0 + lg : p0 - lg;
      if (STRONG[only.x] ? p1 < 6.5 : p1 > 7.5) for (const l of lines) for (const m of l.t.matchAll(/(?<!\p{L})pH\p{L}{0,3}'?\s*=[^=;]*?(?:=\s*)?(-?\d+(?:\.\d+)?)(?![\d.]|\s*[-+*\/=^])/gu)) { const u = Number(m[1]); if (Math.abs(u - p1) < 0.09 || Math.abs(u - p0) < 0.02) good.add(l.i); else put(l.i, SAY.mixed); }
    }
  }
  const move = /αναμ|προσθετ|προστιθ|διαβιβ|διαλυ(?:ονται|εται|ουμε)\s+σε/.test(b), Vs = [...q.matchAll(new RegExp(String.raw`(?<![\d.])(\d+(?:\.\d+)?)\s*(mL|ml|L)(?![\p{L}\d\/])`, 'gu'))].map((m) => Number(m[1]) * (/^m/.test(m[2]) ? 1e-3 : 1));

  // The ions of salts that only dissolve: how much Cl⁻ is in the mixture.
  const parts = ds.map((d) => split(d.x));
  if (parts.every(Boolean) && ds.every((d) => d.c !== undefined || d.n !== undefined) && !/(?<!\p{L})ph(?!\p{L})|ιζημα|εξουδετ|kb|ka|αντιδρ/u.test(b)) {
    const asked = [...new Set([...q.matchAll(new RegExp(String.raw`(${SPEC}[ᵖⁿ])(?![ᵖⁿ])`, 'gu'))].map((m) => m[1]))], acid = ds.some((d) => STRONG[d.x]) && ds.some((d) => BASES[d.x]);
    for (const x of acid ? [] : asked) {
      const each = parts.map((p, i) => ({ k: p!.find(([z]) => z === x)?.[1] ?? 0, d: ds[i] })).filter((z) => z.k), all = ds.every((d) => d.V !== undefined), total = all ? ds.reduce((s, d) => s + d.V!, 0) : NaN;
      if (!each.length || each.every((z) => z.k === 1)) continue;
      const n = all ? each.map((z) => z.k * z.d.c! * z.d.V!) : [], sum = n.reduce((s, v) => s + v, 0), cs = [...each.flatMap((z) => (z.d.c ? [z.k * z.d.c] : [])), ...(all && Vs.length === ds.length ? [...n.map((v) => v / total), sum / total] : [])];
      const most = each.find((z) => z.k > 1)!, say: Say = [`Κάθε mol ${show(most.d.x)} δίνει στο νερό **${most.k}** mol ${show(x)}.`, `Each mole of ${show(most.d.x)} gives **${most.k}** moles of ${show(x)} in water.`];
      for (const l of lines) for (const s of saidIn(l.t)) if (s.x === x && s.v > 0) { const set = s.what === 'n' ? [...n, sum] : s.what === 'c' ? cs : []; if (!set.length || !set[0]) continue; if (set.some((v) => near(v, s.v))) good.add(l.i); else put(l.i, say); }
    }
  }

  if (!/(?<!\p{L})p(?:h|oh)(?!\p{L})|ιοντισμ|h3o|(?<!\p{L})oh-?|\[oh/u.test(b)) return { bad, good };
  // A buffer's fraction upside down, whatever the numbers.
  for (const l of lines) if (/pH=pKa?(?:\([^)]*\))?\+log\(*\[?\(?(?:C|c)?_?\(?(?:[oο]ξ|οξέος|οξεος|HA\]|HA(?=\/)|[A-Z][A-Za-z\d]*COOH)[^/]*\/\(*\[?(?:C|c)?_?\(?(?:β|άλατ|αλατ|A(?![a-z])|[A-Z][A-Za-z\d]*COO(?!H))/u.test(l.s)) put(l.i, SAY.buffer);
  const given = (k: string) => { const all = [...q.matchAll(new RegExp(String.raw`(p?)K_?\(?${k}\)?\s*(?:\(?\s*(?:${SPEC})\s*\)?)?\s*(?:=|είναι|ειναι)\s*${NUM}`, 'gu'))].map((m) => (m[1] ? 10 ** -read(m[2]) : read(m[2]))); return all.length === 1 ? all[0] : NaN; };
  let [Ka, Kb] = [given('[aα]'), given('[bβ]')];
  const kinds = ds.map((d) => (STRONG[d.x] ? 'h' : BASES[d.x] ? 'oh' : WEAK.test(d.x) ? 'a' : WEAKB.test(d.x) ? 'b' : SALTA.test(d.x) ? 'ac' : SALTB.test(d.x) ? 'bh' : null)) as Array<keyof Pot | null>;
  const has = (k: keyof Pot) => kinds.includes(k), [A, B] = [has('a') || has('ac'), has('b') || has('bh')], num = (d: Dose, i: number) => (kinds[i] === 'h' ? STRONG[d.x] : kinds[i] === 'oh' ? BASES[d.x] : 1);
  if (A && !Number.isFinite(Ka) && Number.isFinite(Kb)) Ka = KW / Kb;
  if (B && !Number.isFinite(Kb) && Number.isFinite(Ka)) Kb = KW / Ka;
  const plain = !/(?<!\p{L})ph\s*(?:=|ισο|ειναι)\s*(?:με\s+)?\d|δεικτ|ποσ[αοη]\w*\s+(?:ml|l|ογκο|mol|g|γραμμ|νερο)|ποσος\s+ογκος|πρεπει\s+να|αναλογια|αγνωστ|ισοδυναμ|(?<![\d,.])(?:35|37|40|50|60|80)\s*°|στη\s+συνεχεια|εξατμ|πυκν|(?:^|[\s;.])β\)|(?<!\p{L})δ\s?_?[1-4](?!\p{L})|(?<!\p{L})[yυ]_?[1-4](?!\p{L})|γινει|αλλαξει\s+κατα|μεταβληθει\s+κατα/u.test(b);
  // Something else in the beaker that was not read.
  const seen = [...q.replace(/K_?w?[ab]?\s*\(?[A-Z][A-Za-z\d]*\)?/g, ' ').matchAll(new RegExp(String.raw`(?<![\p{L}\d\[(])${SPEC}(?![\p{L}\d)])`, 'gu'))].map((m) => m[0]);
  if (seen.some((x) => (STRONG[x] || BASES[x] || WEAK.test(x) || WEAKB.test(x) || SALTA.test(x) || SALTB.test(x)) && !ds.some((d) => d.x === x))) return { bad, good };
  if (!plain || kinds.some((k) => !k) || (A && B) || A && !Number.isFinite(Ka) || B && !Number.isFinite(Kb) || ds.some((d) => d.x === 'H2SO4') && (A || B) || (Number.isFinite(Ka) && !A && !B)) return { bad, good };
  // The pot: volumes that belong to solutions, the volume of water, or the final one.
  const own = ds.flatMap((d) => (d.V !== undefined ? [d.V] : [])), rest = [...Vs]; for (const v of own) { const i = rest.findIndex((z) => Math.abs(z - v) < 1e-12); if (i >= 0) rest.splice(i, 1); }
  const water = /νερ/.test(b), last = /τελικ\p{L}*\s+ογκο|μεχρι\s+(?:τελικ|ογκο|να)|(?:τελικο|συνολικο)\p{L}*\s+ογκο|(?:σε|εχει)\s+ογκο|ογκο[σς]\s+(?:του\s+\p{L}+\s+)?(?:ειναι|1\s*l)|εως\s+ογκο/u.test(b), times = /αραι[^.;]*?(\d+)\s*φορες|δεκαπλασι|εκατονταπλασι|διπλασι/u.exec(b);
  if (rest.length > 1 || (times && !/πλασι\p{L}*\s+ογκ|ογκ\p{L}*[^.;]{0,20}πλασι|αραι\p{L}*[^.;]*?\d+\s*φορες/u.test(b))) return { bad, good };
  const many = ds.length > 1, mol = ds.every((d) => d.n !== undefined || d.V !== undefined && d.c !== undefined), conc = ds.every((d) => d.c !== undefined && d.V === undefined);
  let V = NaN, n: number[] = [];
  if (conc && !move && !water && !rest.length && !(times && many)) { V = times ? (times[1] ? Number(times[1]) : /δεκα/.test(times[0]) ? 10 : /εκατον/.test(times[0]) ? 100 : 2) : 1; n = ds.map((d) => d.c!); }
  else if (mol && own.length && (move || !many)) { n = ds.map((d) => d.n ?? d.c! * d.V!); V = own.reduce((s, v) => s + v, 0); if (rest.length) V = last ? rest[0] : water ? V + rest[0] : NaN; else if (times) V *= times[1] ? Number(times[1]) : /δεκα/.test(times[0]) ? 10 : /εκατον/.test(times[0]) ? 100 : 2; else if (water && !/νερο\s+(?:ιοντ|αντιδρ)|kw/.test(b) && /αραι|προσθ/.test(b)) V = NaN; }
  else if (mol && !own.length && rest.length === 1) { n = ds.map((d) => d.n!); V = rest[0]; }
  else if (!many && ds[0].c !== undefined && rest.length === 1 && !water && !times) { V = 1; n = [ds[0].c!]; }
  if (!Number.isFinite(V)) return { bad, good };
  const pot = none(); ds.forEach((d, i) => { pot[kinds[i]!] += n[i] * num(d, i); });
  const after = { ...pot }, take = (x: keyof Pot, y: keyof Pot, z?: keyof Pot) => { const m = Math.min(after[x], after[y]); after[x] -= m; after[y] -= m; if (z) after[z] += m; return m; };
  const met = take('h', 'oh') + take('h', 'ac', 'a') + take('h', 'b', 'bh') + take('oh', 'a', 'ac') + take('oh', 'bh', 'b'), by = (p: Pot, v: number): Pot => Object.fromEntries(Object.entries(p).map(([k, z]) => [k, z / v])) as Pot;
  const end = by(after, V), K = [Ka, Kb], pHs = [exact(end, K[0], K[1])], diluted = own.length > 0 && Math.abs(V - Math.max(...own)) > 1e-9;
  // Each solution as it was before it went in.
  if (!conc || V !== 1 || /συγκρι|χωριστ|καθενα|και\s+(?:του\s+)?διαλυματος|(?<!\p{L})σκετο/u.test(b)) ds.forEach((d, i) => { if (d.c !== undefined) { const p = none(); p[kinds[i]!] = d.c * num(d, i); pHs.push(exact(p, K[0], K[1])); } });
  const apart = conc && many && /συγκρι|χωριστ|καθενα|και\s+(?:του\s+)?διαλυματος|(?<!\p{L})(?:σκετο|αντιστοιχ)/u.test(b);
  if (apart && !/περιεχει/.test(b)) return { bad, good };
  if (ds.length === 3 && !conc) for (const skip of [0, 1, 2]) { const p = none(); ds.forEach((d, i) => { if (i !== skip) p[kinds[i]!] += n[i] * num(d, i); }); pHs.push(exact(by(p, V), K[0], K[1])); const v2 = ds.reduce((s, d, i) => s + (i !== skip ? d.V ?? 0 : 0), 0); if (v2) pHs.push(exact(by(p, v2), K[0], K[1])); }
  const weak = A || B, why: Say = met > 0 && weak ? SAY.react : (has('ac') || has('bh')) && !has('a') && !has('b') && !met ? SAY.salt : (has('a') && has('ac')) || (has('b') && has('bh')) ? SAY.buffer : weak && (has('h') || has('oh')) ? (diluted ? SAY.mixed : SAY.common) : weak ? (diluted ? SAY.mixed : SAY.weak) : met > 0 ? SAY.react : diluted ? SAY.mixed : SAY.plain;
  const ka = pHs.map((p) => 10 ** -p), oh = ka.map((h) => KW / h);
  const right = (x: string): number[] | null => (x === 'H3Oᵖ' || x === 'Hᵖ' ? [...ka, end.h, pot.h / V, ...ds.flatMap((d, i) => (kinds[i] === 'h' && d.c ? [d.c * num(d, i)] : []))] : x === 'OHⁿ' ? [...oh, end.oh, pot.oh / V, ...ds.flatMap((d, i) => (kinds[i] === 'oh' && d.c ? [d.c * num(d, i)] : []))] : null);
  for (const l of lines) {
    const early = /αρχικ|πριν/.test(l.p);
    for (const c of chains(level(l.t.replace(/\s(?:σε|και|με|άρα|αρα|οπότε|οποτε)\s/g, ' ; ')))) {
      const name = c.name.replace(/\s/g, ''), v = numeral(c.sides[c.sides.length - 1])?.raw;
      if (v === undefined || !Number.isFinite(v)) continue;
      const sp = new RegExp(String.raw`^\[(${SPEC})\]\p{L}{0,4}$`, 'u').exec(name)?.[1], sq = /^\[(?:H3Oᵖ|Hᵖ|OHⁿ)\](?:\^2|²)\/(\d+(?:\.\d+)?)$/u.exec(name);
      if (/^pH\p{L}{0,3}$/u.test(name)) { if (pHs.some((p) => Math.abs(p - v) < 0.09)) good.add(l.i); else put(l.i, why); }
      else if (/^pOH\p{L}{0,3}$/u.test(name)) { if (pHs.some((p) => Math.abs(14 - p - v) < 0.09)) good.add(l.i); else put(l.i, why); }
      else if (sp && right(sp)) { if (right(sp)!.some((z) => z > 0 && near(v, z, 0.12))) good.add(l.i); else if (v > 0 && !/ιοντισμ\p{L}*\s+(?:του\s+)?(?:νερου|h2o)/u.test(l.p)) put(l.i, why); }
      else if (sq && (has('ac') || has('bh')) && !has('a') && !has('b') && !met) { const k = has('ac') ? KW / Ka : KW / Kb; if (!near(v, k, 0.05)) put(l.i, SAY.salt); }
      else if (/^\[(?:H3Oᵖ|Hᵖ|OHⁿ)\](?:\^2|²)$/u.test(name) && ds.length === 1 && ds[0].c && (has('ac') || has('bh')) && !has('a') && !has('b') && !diluted) { if (!near(v, (has('ac') ? KW / Ka : KW / Kb) * ds[0].c, 0.05)) put(l.i, SAY.salt); }
      else if (/^[cC]_?(?:οξ|οξεος|οξέος|HA)$/u.test(name) && has('a') && met > 0 && after.a > 0 && near(v, pot.a / V, 0.02) && !early) put(l.i, SAY.react);
      else if (/^K_?[ab]/.test(name) && !has('a') && !has('b') && !met) { const isA = /^K_?a/.test(name), k = isA ? (A ? Ka : KW / Kb) : (B ? Kb : KW / Ka); if (near(v, k, 0.05)) good.add(l.i); else put(l.i, SAY.salt); }
      else if (/^[αa]$/.test(name) && !has('ac') && !has('bh') && weak && (has('a') || has('b'))) {
        const h = 10 ** -pHs[0], al = A ? Ka / (h + Ka) : Kb / (KW / h + Kb), c0 = ds.flatMap((d, i) => (kinds[i] === 'a' || kinds[i] === 'b' ? [d.c ?? NaN] : [])), alone = many && (own.length > 0 || met > 0) || !many ? c0.map((z) => Math.sqrt((A ? Ka : Kb) / z)) : [], one = /%/.test(l.t) ? v / 100 : v;
        if (met > 0) continue;
        if ([al, ...alone].some((z) => near(v, z, 0.1) || near(one, z, 0.1))) good.add(l.i); else put(l.i, many ? SAY.common : why);
      }
      else if (sp && !early && weak && atoms(sp)) {
        // What is left of the acid or base, and what has formed.
        const k = WEAK.test(sp) ? 'a' : WEAKB.test(sp) ? 'b' : SALTA.test(sp) || /COOⁿ$|^Aⁿ$|^Fⁿ$/u.test(sp) ? 'ac' : SALTB.test(sp) || /^NH4ᵖ$/u.test(sp) ? 'bh' : null;
        if (!k || !end[k] && !pot[k]) continue;
        const set = [end[k], ...(/τελικ|μετα\s+την|νεο\s+διαλ/.test(l.p) ? [] : ds.flatMap((d, i) => (kinds[i] === k && d.c ? [d.c] : [])))], mid = pot[k] / V;
        if (ds.every((d) => d.c !== undefined)) set.push(...(/τελικ/.test(l.p) && !met ? [] : [mid]));
        if (set.some((z) => z > 0 && near(v, z, 0.06))) good.add(l.i); else if (met > 0 && near(v, mid, 0.03) || !met && diluted && ds.some((d) => d.c !== undefined && near(v, d.c, 0.02))) put(l.i, met > 0 ? SAY.react : SAY.mixed);
      }
    }
    // «CH₃COOH 0,5 − 0,1 = 0,4 mol»: which one is used up.
    if (met > 0 && weak) for (const m of l.t.matchAll(new RegExp(String.raw`(?<![\p{L}\d])(${SPEC})\s*[:=]?\s*(\d+(?:\.\d+)?)\s*([-+])\s*(\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)\s*(?:mol|M)?`, 'gu'))) {
      const x = m[1], k: keyof Pot | null = WEAK.test(x) ? 'a' : WEAKB.test(x) ? 'b' : SALTA.test(x) || /COOⁿ$|^Aⁿ$/u.test(x) ? 'ac' : SALTB.test(x) || /^NH4ᵖ$/u.test(x) ? 'bh' : null, [u, w, r] = [Number(m[2]), Number(m[4]), Number(m[5])];
      if (k && near(u, pot[k]) && near(w, met) && !near(r, after[k])) put(l.i, SAY.react);
    }
  }
  return { bad, good };
}
