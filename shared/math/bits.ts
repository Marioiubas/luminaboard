import { times } from './believedMore';
import { chains, level, numeral } from './formula';
import type { Say } from './lines';
import { atoms, CHARGE, equations, near, show, SPEC, typed, type Reaction } from './moles';

/** Smaller exercises of chemistry: orders of reaction, the average rate, electrons in shells, oxidation numbers, percentages. */
const UP: Record<string, number> = { Na: 1, K: 1, Li: 1, Ag: 1, H: 1, Ca: 2, Mg: 2, Ba: 2, Zn: 2, Al: 3, F: -1, O: -2 };
const Z: Record<string, number> = Object.fromEntries('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr'.split(' ').map((e, i) => [e, i + 1])), CORE: Record<string, number> = { He: 2, Ne: 10, Ar: 18, Kr: 36 };
const charge = (x: string) => { const m = CHARGE.exec(x)?.[0] ?? ''; return m.startsWith('ᵖ') ? m.length : -m.length; };
/** The oxidation number of `e` in `x`, when all the others are fixed. */
function number(x: string, e: string): number | null {
  const a = atoms(x);
  if (!a?.[e] || /O2$/.test(x) && Object.keys(a).length === 2 && a.O === 2 && UP[Object.keys(a).find((z) => z !== 'O')!] === 1) return null;
  let rest = charge(x);
  for (const [z, k] of Object.entries(a)) { if (z === e) continue; const v = UP[z] ?? (/^(?:Cl|Br|I)$/.test(z) && !a.O ? -1 : z === 'S' && !a.O ? -2 : null); if (v === null) return null; rest -= v * k; }
  return Object.keys(a).length === 1 && !charge(x) ? 0 : rest / a[e];
}
const sum = (s: string, x: number): number => { const t = s.replace(/\s/g, '').replace(/(\d|\))x/g, '$1*x').replace(/x/g, `(${x})`); if (!/^[\d.+\-*/()]+$/.test(t) || /\*\*|\/\//.test(t)) return NaN; let i = 0; const f = (): number => { if (t[i] === '-') { i++; return -f(); } if (t[i] === '+') { i++; return f(); } if (t[i] === '(') { i++; const v = a(); if (t[i++] !== ')') return NaN; return v; } const m = /^\d+(?:\.\d+)?/.exec(t.slice(i)); if (!m) return NaN; i += m[0].length; return Number(m[0]); }, g = (): number => { let v = f(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], w = f(); v = o === '*' ? v * w : v / w; } return v; }, a = (): number => { let v = g(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], w = g(); v = o === '+' ? v + w : v - w; } return v; }; const v = a(); return i === t.length ? v : NaN; };
const digits = (t: string) => t.replace(/[⁺⁻]?[⁰¹²³⁴-⁹]+/g, (z) => z.normalize('NFKC').replace(/⁻|−/g, '-'));

export function bits(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), good = new Set<number>(), ts = raw.map(typed), q = ts[0], fold = (t: string) => t.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase(), b = fold(raw[0]), put = (i: number, s: Say) => { if (!bad.has(i)) bad.set(i, s); };
  const lines = ts.map((t, i) => ({ t, i, p: fold(raw[i]) })).slice(1).filter((l) => !/(?<!\p{L})(?:αν|εστω|δεν|οχι|αντι|λαθος)(?!\p{L})/u.test(l.p));

  // Order of reaction: 2^x = 4 gives x = 2.
  if (/ταξη|νομο\p{L}*\s+(?:της\s+)?ταχυτητας|πειραμα/u.test(b)) {
    const say = (a: number, r: number): Say => [`Ο εκθέτης βγαίνει από $${+a.toFixed(2)}^x=${+r.toFixed(2)}$, άρα $x=${+(Math.log(r) / Math.log(a)).toFixed(2)}$, όχι ${+r.toFixed(2)}.`, `The exponent comes from $${+a.toFixed(2)}^x=${+r.toFixed(2)}$, so $x=${+(Math.log(r) / Math.log(a)).toFixed(2)}$, not ${+r.toFixed(2)}.`];
    let power: [number, number] | null = null;
    for (const l of lines) {
      const e = /(?<![\d.])(\d+(?:\.\d+)?)\^\(?[xynmκλμν]\)?\s*=(?:[^=⇒→]*=)?\s*(\d+(?:\.\d+)?)(?![\d.]|\^|\s*[*\/])/u.exec(l.t), got = /(?<![\p{L}^\d])[xynmκλμν]\s*=\s*(\d+(?:\.\d+)?)(?![\d.])/u.exec(e ? l.t.slice(e.index + e[0].length) : l.t);
      if (e) power = [Number(e[1]), Number(e[2])];
      const said = l.p.replace(/\d\s*(?:η?\s*και|,)\s*(?:το\s+)?\d/gu, ' ').split(/(?<!\p{L})και(?!\p{L})/u), two = said.length === 2 ? said.map(times) : null, pair: [number, number] | null = e || !two || !two.every(Number.isFinite) ? power : [two[0], two[1]];
      if (got && pair && pair[0] !== 1) { if (Math.abs(Number(got[1]) - Math.log(pair[1]) / Math.log(pair[0])) > 0.05) put(l.i, say(pair[0], pair[1])); else good.add(l.i); power = null; }
    }
    // k from the numbers of one experiment, all of the same one.
    const law = /(?:υ|v|u)\s*=\s*k((?:\s*\*?\s*\[[^\]]+\](?:\^\(?\d\)?|[²³])?)+)/u.exec(q), runs = digits(q).split(/πείραμα\s*\d|πειραμα\s*\d/iu).slice(1);
    if (law && runs.length > 1) {
      const terms = [...law[1].matchAll(/\[([^\]]+)\](?:\^\(?(\d)\)?|([²³]))?/gu)].map((m) => [m[1], Number(m[2] ?? (m[3] === '²' ? 2 : m[3] === '³' ? 3 : 1))] as const), num = (s: string, re: RegExp) => { const m = re.exec(s); return m ? numeral(level(m[1]))?.raw ?? NaN : NaN; }, N = String.raw`(\d+(?:\.\d+)?(?:\s*\*\s*10\^?\(?-?\d+\)?)?)`;
      const ks = runs.map((r) => num(r, new RegExp(String.raw`(?:υ|v|u)\s*=\s*${N}`, 'u')) / terms.reduce((s, [x, e]) => s * num(r, new RegExp(String.raw`\[${x.replace(/[()]/g, '\\$&')}\]\s*=\s*${N}`, 'u')) ** e, 1));
      if (ks.every((k) => Number.isFinite(k) && near(k, ks[0], 0.05))) for (const l of lines) for (const c of chains(level(l.t))) if (/^k$/.test(c.name.trim())) { const v = numeral(c.sides[c.sides.length - 1].replace(/(?<=\d)\s*(?:M|L|s|mol|min)(?!\p{L}).*$/u, ''))?.raw; if (v) { if (near(v, ks[0], 0.05)) good.add(l.i); else put(l.i, ['Στον νόμο της ταχύτητας βάλτε την ταχύτητα και τις συγκεντρώσεις του **ίδιου** πειράματος, με τους σωστούς εκθέτες.', 'In the rate law put the rate and the concentrations of the **same** experiment, with the right exponents.']); } }
    }
  }
  // Average rate: divided by the number in front.
  const generic = /(?<![\p{L}\d])(\d?)\s*([A-ZΑ-Ω][A-Za-z\d()]*)\s*(?:\(g\)|\(aq\))?\s*(?:\+[^→]+)?(?:→|->|⟶)/u.exec(q), fall = /\[([A-ZΑ-Ω][A-Za-z\d()]*)\][^.;=]{0,40}?(\d+(?:\.\d+)?)\s*(?:M|mol\/L)?\s*(?:σε|στα|στο|έως|εως|μέχρι)\s*(?:τα\s+)?(\d+(?:\.\d+)?)\s*(?:M|mol\/L)[^.;]{0,25}?(\d+(?:\.\d+)?)\s*(s|min)(?!\p{L})/u.exec(q);
  if (generic && fall && generic[2] === fall[1] && Number(generic[1] || 1) > 1 && /ταχυτητα/.test(b)) {
    const k = Number(generic[1]), d = Math.abs(Number(fall[2]) - Number(fall[3])), t = Number(fall[4]), ok = [d / t / k, ...(fall[5] === 'min' ? [d / t / k / 60] : [])], no = [d / t, d / t / 60];
    for (const l of lines) for (const c of chains(level(l.t))) if (/^[vu]\p{L}{0,3}$/u.test(c.name.trim()) && !/_?[AΑ]$/.test(c.name.trim())) { const v = numeral(c.sides[c.sides.length - 1])?.raw; if (v && ok.some((z) => near(v, z))) good.add(l.i); else if (v && no.some((z) => near(v, z))) put(l.i, [`Η ταχύτητα της αντίδρασης είναι $υ=-\\frac{1}{${k}}\\frac{Δ[${fall[1]}]}{Δt}$: διαιρέστε και με τον **συντελεστή** ${k}.`, `The rate of the reaction is $υ=-\\frac{1}{${k}}\\frac{Δ[${fall[1]}]}{Δt}$: divide by the **number in front**, ${k}, too.`]); }
  }

  // An equation with numbers in front that do not balance it.
  for (const l of lines) { const odd: Reaction[] = []; equations(l.t, false, odd); for (const r of odd) if ([...r.left, ...r.right].some((z) => z.k !== 1)) put(l.i, ['Η χημική εξίσωση δεν είναι **ισοσταθμισμένη**: μετρήστε τα άτομα κάθε στοιχείου (και τα φορτία) στα δύο μέλη.', 'The equation is not **balanced**: count the atoms of each element (and the charges) on both sides.']); }
  // The numbers of the atom: neutrons, electrons of an ion, the quantum numbers of a shell.
  const Zq = [...q.matchAll(/(?<!\p{L})Z\s*=\s*(\d+)/gu)].map((m) => Number(m[1])), Aq = [...q.matchAll(/(?<!\p{L})A\s*=\s*(\d+)/gu)].map((m) => Number(m[1])), ion = [...new Set([...q.matchAll(/(?<![\p{L}\d])([A-Z][a-z]?[ᵖⁿ]+)(?!\p{L})/gu)].map((m) => m[1]))], n0 = /(?<!\p{L})n\s*=\s*(\d)(?!\d)/u.exec(q);
  if (!Zq.length && ion.length === 1 && Z[ion[0].replace(/[ᵖⁿ]/g, '')]) Zq.push(Z[ion[0].replace(/[ᵖⁿ]/g, '')]);
  const last = (t: string) => Number(/(\d+)\s*(?:νετρονια|ηλεκτρονια|e|n)?\s*\.?\s*$/u.exec(fold(t))?.[1] ?? NaN);
  if (Zq.length === 1) for (const l of lines) for (const c of chains(level(l.t))) {
    const name = fold(c.name.trim()), v = last(c.sides[c.sides.length - 1]);
    if (!Number.isFinite(v)) continue;
    if (Aq.length === 1 && /^(?:n|n0|νετρον\p{L}*|αριθμος\s+νετρονιων)$/u.test(name) && v !== Aq[0] - Zq[0]) put(l.i, ['Νετρόνια: $N=A-Z$. Ο μαζικός αριθμός A μετρά πρωτόνια **και** νετρόνια μαζί.', 'Neutrons: $N=A-Z$. The mass number A counts protons **and** neutrons together.']);
    if (ion.length === 1 && Zq.length === 1 && /^(?:.*\sαρα\s+)?(?:e|ηλεκτρον\p{L}*)$/u.test(name) && v !== Zq[0] - charge(ion[0]) && (c.sides.length > 2 || v === Zq[0] + charge(ion[0]))) put(l.i, [`Το ${show(ion[0])} έχει ${charge(ion[0]) < 0 ? 'πάρει' : 'χάσει'} ηλεκτρόνια: ${Zq[0]} ${charge(ion[0]) < 0 ? '+' : '−'} ${Math.abs(charge(ion[0]))} = ${Zq[0] - charge(ion[0])}.`, `${show(ion[0])} has ${charge(ion[0]) < 0 ? 'gained' : 'lost'} electrons: ${Zq[0]} ${charge(ion[0]) < 0 ? '+' : '−'} ${Math.abs(charge(ion[0]))} = ${Zq[0] - charge(ion[0])}.`]);
  }
  if (n0 && /κβαντικ|(?<!\p{L})l(?!\p{L})|τροχιακ/u.test(b)) for (const l of lines) { const list = /(?<!\p{L}|m)[lℓ]\s*=\s*0((?:\s*(?:,|και|ή)\s*\d)+)/u.exec(l.t); if (list && Math.max(...list[1].match(/\d/g)!.map(Number)) !== Number(n0[1]) - 1) put(l.i, ['Για δεδομένο n ο l παίρνει τιμές από 0 έως **n − 1**.', 'For a given n, l goes from 0 to **n − 1**.']); }
  // Who is bigger, in one period or one group.
  if (/ακτιν|μεγεθ/.test(b) && !/ιον(?!τ)/.test(b)) {
    const at = new Map([...q.matchAll(/(?<![\p{L}\d])[₀-₉\d]{1,2}([A-Z][a-z]?)(?![\p{L}\d])/gu)].map((m) => [m[1], Z[m[1]]] as const).filter((z) => z[1])), row = (z: number) => [2, 10, 18, 36].findIndex((k) => z <= k), group = (z: number) => { const c = [0, 2, 10, 18][row(z)], k = z - c; return row(z) < 3 ? k + (k > 2 ? 10 : 0) : k; };
    if (at.size > 1) for (const l of lines) for (const m of l.t.matchAll(/[A-Z][a-z]?(?:\s*[<>]\s*[A-Z][a-z]?)+/g)) {
      const el = m[0].split(/\s*[<>]\s*/), op = m[0].match(/[<>]/g)!;
      if (el.every((e) => at.has(e)) && op.some((o, k) => { const [x, y] = [at.get(el[k])!, at.get(el[k + 1])!], same = row(x) === row(y) ? Math.sign(y - x) : group(x) === group(y) ? Math.sign(x - y) : 0; return same !== 0 && (o === '>') !== (same > 0); })) put(l.i, ['Η ατομική ακτίνα **μικραίνει** προς τα δεξιά σε μια περίοδο και μεγαλώνει προς τα κάτω σε μια ομάδα.', 'The atomic radius gets **smaller** to the right along a period and larger down a group.']);
    }
  }

  // Electrons in shells.
  if (/(?<!\p{L})z\s*=|ηλεκτρονιακ|δομη|υποστιβ/u.test(b)) {
    const given = Object.fromEntries([...raw[0].matchAll(/([A-Z][a-z]?)\s*\(?\s*(?:με\s+)?Z\s*=\s*(\d+)/gu)].map((m) => [m[1], Number(m[2])])), low = [...raw[0].matchAll(/[₀-₉]+(?=[A-Z][a-z]?)/g)].length;
    for (const [i, t0] of raw.entries()) {
      if (!i || !lines.some((l) => l.i === i)) continue;
      const t = ts[i], heads = [...t.matchAll(/(?<![A-Za-z[])([A-Z][a-z]?)([ᵖⁿ]*)(?=\s*(?:\([^)]*\))?\s*[:=])/gu)];
      for (const [j, h] of heads.entries()) {
        const el = h[1], seg = digits(t.slice(h.index, heads[j + 1]?.index)).replace(/\^/g, ''), z = given[el] ?? Z[el], q1 = charge(h[0].trim()), cf = [...seg.matchAll(/([1-7])\s*([spdf])\s*(\d{1,2})(?!\d)/g)], core = /\[(He|Ne|Ar|Kr)\]/.exec(seg)?.[1];
        if (!z) continue;
        if (q1 > 0 && z > 20 && z < 31 && (cf.some((m) => m[1] === '4' && m[2] === 's' && Number(m[3]) > 0) && cf.some((m) => m[1] === '3' && m[2] === 'd') || /φε[υύ]γουν[^.;]*(?:απ[οό]|την|τη)\s+(?:την\s+)?3d(?![^.;]*4s)/u.test(seg))) { put(i, [`Στο ιόν ${show(h[0].trim())} φεύγουν **πρώτα** τα ηλεκτρόνια της 4s και μετά της 3d.`, `In the ion ${show(h[0].trim())} the 4s electrons leave **first**, then the 3d ones.`]); continue; }
        if (!q1 && (z === 24 || z === 29) && /3d[49](?!\d)/.test(seg.replace(/\s/g, '')) && /4s2/.test(seg.replace(/\s/g, ''))) { put(i, z === 24 ? ['Το ₂₄Cr είναι εξαίρεση: [Ar] 3d⁵ 4s¹, γιατί η **ημισυμπληρωμένη** 3d είναι σταθερότερη.', '₂₄Cr is an exception: [Ar] 3d⁵ 4s¹, because the **half-filled** 3d is more stable.'] : ['Ο ₂₉Cu είναι εξαίρεση: [Ar] 3d¹⁰ 4s¹, γιατί η **συμπληρωμένη** 3d είναι σταθερότερη.', '₂₉Cu is an exception: [Ar] 3d¹⁰ 4s¹, because the **full** 3d is more stable.']); continue; }
        if (cf.length && (core || cf[0][1] === '1')) {
          const n = cf.reduce((s, m) => s + Number(m[3]), core ? CORE[core] : 0), room = cf.find((m) => Number(m[3]) > { s: 2, p: 6, d: 10, f: 14 }[m[2] as 's'])!;
          if (room) put(i, [`Η υποστιβάδα ${room[1]}${room[2]} χωράει το πολύ ${{ s: 2, p: 6, d: 10, f: 14 }[room[2] as 's']} ηλεκτρόνια.`, `The ${room[1]}${room[2]} subshell holds at most ${{ s: 2, p: 6, d: 10, f: 14 }[room[2] as 's']} electrons.`]);
          else if (n !== z - q1) put(i, [`Τα ηλεκτρόνια βγαίνουν ${n}, ενώ το ${show(h[0].trim())} έχει ${z - q1}.`, `The electrons add up to ${n}, but ${show(h[0].trim())} has ${z - q1}.`]); else good.add(i);
        }
      }
      void t0; void low;
    }
  }
  // Oxidation number from an equation in x.
  const asked = new RegExp(String.raw`αριθμ[οό][ςσ]?\s+οξε[ιί]δωσης\s+(?:του\s+)?([A-Z][a-z]?)(?![a-z])[^.;]*?(?:στο|στην|στη|στα)\s+(?:ι[οό]ν\s+|[εέ]νωση\s+)?(${SPEC})(?![\p{L}\d()])`, 'u').exec(q), many = /οξε[ιί]δωσης[^.;]*(?:,|και)\s+(?:του|στο|στα|στην)\s+[A-Z]/u.test(q);
  if (asked) {
    const v = number(asked[2], asked[1]), k = atoms(asked[2])?.[asked[1]] ?? 1;
    if (v !== null) for (const l of lines) for (const m of digits(l.t).matchAll(/(?<![\p{L}\d.])([\d+\-*().\s]*x[\d+\-*().\sx]*)=\s*([\d+\-*().\s=]+)/gu)) {
      const sides = [m[1], ...m[2].split('=')].map((s) => sum(s, v)).filter((_z, i, a) => i < a.length);
      if (sides.some(Number.isNaN) || (many || [...l.t.matchAll(new RegExp(SPEC, 'gu'))].some((z) => atoms(z[0]) && z[0].length > 2)) && !l.t.includes(asked[2])) continue;
      if (sides.every((s) => Math.abs(s - sides[0]) < 1e-9)) good.add(l.i);
      else put(l.i, k > 1 ? [`Στο ${show(asked[2])} υπάρχουν **${k}** άτομα ${asked[1]}: στην εξίσωση μπαίνει ${k}x.`, `${show(asked[2])} has **${k}** atoms of ${asked[1]}: the equation takes ${k}x.`] : [`Το άθροισμα των αριθμών οξείδωσης, καθένας επί το πλήθος των ατόμων του, είναι ίσο με το **φορτίο** (${charge(asked[2])}).`, `The oxidation numbers, each times how many atoms there are, add up to the **charge** (${charge(asked[2])}).`]);
    }
  }
  // Which way: Qc against Kc.
  let way = 0;
  if (equations(q).some((r) => r.both) || /⇌|<=>|⇄/.test(raw[0])) for (const l of ts.map((t, i) => ({ t, i, p: fold(raw[i]) })).slice(1).filter((l) => !/(?<!\p{L})(?:αν|εστω|οταν|λαθος)(?!\p{L})/u.test(l.p))) {
    const m = /Q\w?\s*(?:=[^<>]*)?([<>])\s*K\w?|K\w?\s*(?:=[^<>]*)?([<>])\s*Q\w?/.exec(l.t);
    if (m) way = (m[1] ?? (m[2] === '<' ? '>' : '<')) === '>' ? -1 : 1;
    const to = /(?:προς\s+(?:τα\s+)?|στα\s+)δεξια/.test(l.p) ? 1 : /(?:προς\s+(?:τα\s+)?|στα\s+)αριστερα/.test(l.p) ? -1 : 0;
    if (way && to) { if (to !== way) put(l.i, ['Όταν $Q_c>K_c$ η αντίδραση πηγαίνει προς τα **αριστερά**, και όταν $Q_c<K_c$ προς τα **δεξιά**.', 'When $Q_c>K_c$ the reaction goes to the **left**, when $Q_c<K_c$ to the **right**.']); else good.add(l.i); }
  }
  // % w/w: out of 100 g of solution.
  const mix = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*g\s+(?:${SPEC}|\p{Ll}+)[^.;]{0,25}?(?:σε|με)\s+(\d+(?:\.\d+)?)\s*(?:g|mL|ml)\s+(?:H2O|νερ)`, 'u').exec(q);
  if (mix && /%\s*w\/w|περιεκτικοτητα/.test(b) && !/w\/v/.test(b)) for (const l of lines) if (new RegExp(String.raw`(?<![\d.])${mix[1].replace('.', '\\.')}\)?/\(?${mix[2].replace('.', '\\.')}(?![\d.+])`).test(l.t.replace(/\s|g/g, ''))) put(l.i, ['Το % w/w είναι g ουσίας σε 100 g **διαλύματος**: διαιρέστε με τη μάζα όλου του διαλύματος (ουσία + νερό).', '% w/w is grams of solute in 100 g of **solution**: divide by the mass of the whole solution (solute + water).']);
  const ww = /(\d+(?:\.\d+)?)\s*%\s*(?:w\/w|κ\/β|β\/β)/u.exec(q), rho = /(\d+(?:\.\d+)?)\s*(?:g\/m[lL]|g\/cm)/u.exec(q);
  if (ww && rho && Number(rho[1]) !== 1) for (const l of lines) if (new RegExp(String.raw`(?<![\d.])100\s*(?:mL|ml)[^.;]*?(?<![\d.])${ww[1].replace('.', '\\.')}\s*g(?!\p{L}|/)`, 'u').test(l.t)) put(l.i, ['Το % w/w λέει g ουσίας σε 100 **g** διαλύματος, όχι σε 100 mL. Τα 100 g έχουν όγκο $V=\\frac{100}{ρ}$ mL.', '% w/w is grams of solute in 100 **g** of solution, not in 100 mL. 100 g have a volume of $V=\\frac{100}{ρ}$ mL.']);
  return { bad, good };
}
