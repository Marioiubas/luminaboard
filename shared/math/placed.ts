import { near, plain, type Sheet } from './common';
import { atomsOf } from '../lab/chem';
import { chains, givens, level, numeral, tokens, value } from './formula';
import { attempt } from './truth';

/**
 * The right formula and the right numbers, put together the wrong way; and which quantity stands where: the height for
 * the distance from the centre, the water that was added for the whole volume, the weight for the normal force.
 */
const LITERAL = /(?<![\p{L}\d.^_])(?:(\d+(?:\.\d+)?)\s*\*\s*)?10\s*\^\s*\(?\s*(-?\d+)\s*\)?|(?<![\p{L}\d._^]|\^\s*\(?-?)\d+(?:\.\d+)?/gu;
const literals = (s: string): number[] => [...s.matchAll(LITERAL)].map((m) => (m[2] !== undefined ? Number(m[1] ?? 1) * 10 ** Number(m[2]) : Number(m[0])));
const same = (a: number, b: number) => near(Math.abs(a), Math.abs(b), 1e-9);

/** s = υ₀t + ½αt² = 25·10 + ½·0,5·10: each number is the one of its letter, and the sum is not the one of the formula. */
export function putIn({ raw, lines, put }: Sheet): void {
  const env: Record<string, number> = {}, formulas = new Map<string, string>();
  const know = (n: string, v: number) => { if (/^\p{L}[\p{L}\d]*'*$/u.test(n)) env[n] = n in env && !same(env[n], v) ? NaN : v; };
  for (const g of givens(raw)) if (g.name) know(g.name, g.raw);
  if (/(?<!\p{L})g\s*=\s*(?:10|9[.,]81?)/u.test(raw)) env.g = Number(/g\s*=\s*(10|9[.,]81?)/u.exec(raw)![1].replace(',', '.'));
  for (const l of lines) for (const c of l.cs) {
    const names = Object.keys(env).filter((z) => Number.isFinite(env[z]));
    const judge = (s: string, z0: string) => {
      // 6,6·10⁻³⁴/6,6·10⁻²⁴: each power of ten belongs to its number.
      const z = z0.replace(/(?<![\d.^])(\d+(?:\.\d+)?\s*\*\s*10\s*\^\s*(?:\(\s*-?\d+\s*\)|-?\d+))/g, '($1)'), n = numeral(z), t = n && !numeral(s) && names.length && !/sin|cos|tan|log|ln|\|/.test(s) ? tokens(s, names) : null;
      if (!n || !t || t.used.size < 2 || [...t.used].some(([a, b]) => a !== b)) return;
      const used = [...t.used.keys()], own = literals(s), had = literals(z.replace(/\s*\p{L}[^\d()]*$/u, ''));
      if (had.length < 2 || !used.every((u) => had.some((h) => same(h, env[u])) || same(env[u], 1)) || !had.every((h) => used.some((u) => same(h, env[u])) || own.some((o) => same(o, h)) || [2, 0.5, 1].includes(h))) return;
      // A minus typed without its brackets is not this mistake.
      const minus = used.filter((u) => env[u] < 0), ways = Array.from({ length: 2 ** Math.min(minus.length, 3) }, (_, k) => Object.fromEntries(used.map((u) => [u, minus.includes(u) && (k >> minus.indexOf(u)) & 1 ? -env[u] : env[u]])));
      if (ways.some((e) => [true, false].some((w) => { const v = value(t.list, e, w); return !Number.isFinite(v) || [n.raw, n.tight].some((x) => near(x, v, 1e-6) || near(x, -v, 1e-6)); }))) return;
      put(l.i, ['Οι αριθμοί είναι οι σωστοί, αλλά οι πράξεις δεν είναι αυτές του τύπου. Κοιτάξτε έναν έναν τους **εκθέτες**, τα πρόσημα και τους αριθμούς μπροστά.', 'The numbers are the right ones, but the operations are not those of the formula. Check the **powers**, the signs and the numbers in front, one by one.']);
    };
    for (let k = 0; k + 1 < c.sides.length; k++) judge(c.sides[k], c.sides[k + 1]);
    const first = c.sides[1], was = formulas.get(c.name);
    if (was && first && numeral(first)) judge(was, first);
    const letters = c.sides.slice(1).filter((s) => !numeral(s) && /\p{L}/u.test(s)).pop();
    if (c.name && letters) formulas.set(c.name, letters);
    const end = numeral(c.sides[c.sides.length - 1]);
    if (c.name && end && c.sides.length > 1 && !/(?<!\p{L})[ήη](?!\p{L})|±/u.test(l.t)) know(c.name, end.raw);
  }
}

/** Mechanics and fields: which quantity stands where. */
export function bodies({ q, raw, lines, put }: Sheet): void {
  const gs = givens(raw), of = (k: string) => gs.filter((g) => g.kind === k), one = (k: string) => (of(k).length === 1 ? of(k)[0].si : NaN), seen = (i: number, re: RegExp) => lines.some((z) => z.i <= i && re.test(z.s));
  const slope = /κεκλιμ/.test(q) && !/οριζοντια\s+δυναμη|κατακορυφ\p{L}*\s+σχηματιζ/u.test(q), orbit = /υψος/.test(q) && /δορυφορ|πλανητ|γη[ςσ]?(?!\p{L})|gm|ακτινα/u.test(q);
  // A pull that also lifts.
  const lifts = of('F').length === 1 && !slope && /πλαγια\s+προς\s+τα\s+(?:πα|επα)νω|προς\s+τα\s+(?:πα|επα)νω[^.;]{0,40}(?:γωνια|°)|(?:γωνια|°)[^.;]{0,60}(?:πανω\s+απο\s+το|προς\s+τα\s+(?:πα|επα)νω|με\s+τη(?:ν|ο)?\s+οριζοντ|με\s+το(?:ν)?\s+οριζοντ|με\s+το\s+δαπεδο)/.test(q) && !/προς\s+τα\s+κατω|σπρωχν|κατακορυφη\s+δυναμη/.test(q);
  const disc = /ομογεν\p{L}*\s+(?:\p{L}+\s+)?(?:δισκο|κυλινδρ|τροχαλι)/u.test(q) && !/σωματιδ|παιδι|ραβδ|σημειακ|(?<!\p{L})i\s*=/u.test(q) && /κεντρο|αξονα/.test(q);
  for (const l of lines) {
    const say = (el: string, en: string) => put(l.i, [el, en]);
    // The distance is from the centre.
    if (orbit && (/(?<!\p{L})r=h(?![\p{L}+*/])/u.test(l.s) || l.cs.some((c) => c.name === 'r' && of('l').some((g) => /^h$/i.test(g.name) && near(numeral(c.sides[c.sides.length - 1])?.si ?? NaN, g.si, 1e-6)))) && !/r\s*(?:=\s*)?\+\s*h/.test(l.p)) say('Στη βαρύτητα η απόσταση μετριέται από το **κέντρο** του πλανήτη: $r=R+h$, όχι μόνο το ύψος.', 'In gravity the distance is from the **centre** of the planet: $r=R+h$, not the height alone.');
    if (/(?<!\p{L})g\w?=g[0o]?\*?R\/\(R\+h\)(?!\^)|(?<!\p{L})g\w?=g[0o]?\*?\(?R\/\(R\+h\)\)?(?!\^)(?:$|[=;,\s])/u.test(l.s)) say('Η ένταση πάει με το **τετράγωνο** της απόστασης: $g=g_0\\frac{R^2}{(R+h)^2}$.', 'The field goes with the **square** of the distance: $g=g_0\\frac{R^2}{(R+h)^2}$.');
    // The two parts of the weight on a slope.
    if (slope && !/κατακορυφ/.test(l.p)) {
      if (/(?:ΣFx|Σ?[wWB]x|[wWB]\p{L}*παρ\p{L}*)=(?:[^=;]*=)?(?:m\*?g|\d[\d.]*\*\d[\d.]*|[wWB])\*?cos/u.test(l.s) && !/ημ|sin/.test(l.t)) say('Κατά μήκος του κεκλιμένου επιπέδου δρα το $mg\\,ημφ$. Το $mg\\,συνφ$ είναι **κάθετο** σε αυτό.', 'Along the slope acts $mg\\sin φ$. $mg\\cos φ$ is **across** it.');
      if (/(?:^|[;,\s])(?:N|FN|[wWB]y)=(?:[wWB]y=)?(?:m\*?g|[wWB])\*?sin/u.test(l.s)) say('Στο κεκλιμένο επίπεδο $N=mg\\,συνφ$. Το $mg\\,ημφ$ είναι το κομμάτι **κατά μήκος** του.', 'On the slope $N=mg\\cos φ$. $mg\\sin φ$ is the part **along** it.');
    }
    if (lifts && /(?:^|[;,:\s⇒])(?:N|FN)=(?:m\*?g|[wWB])(?=$|[=;,\s])/u.test(l.s)) say('Η δύναμη τραβά και προς τα πάνω, άρα το δάπεδο κρατά λιγότερο από το βάρος: $N=mg-F\\,ημφ$.', 'The force pulls upwards too, so the floor carries less than the weight: $N=mg-F\\sin φ$.');
    // A disc is not a ring; someone standing at the rim is not a disc.
    if (disc && of('m').length === 1) for (const c of l.cs) if (/^I(?:cm|κ|δ)?$/.test(c.name)) { const m = of('m')[0].si, r = of('l').filter((g) => /^[Rr]$/.test(g.name)).map((g) => g.si)[0] ?? one('l'), v = numeral(c.sides[c.sides.length - 1])?.si ?? NaN; if (near(v, m * r * r, 1e-6)) say('Για ομογενή δίσκο ή κύλινδρο ως προς τον άξονά του είναι $I=\\frac12MR^2$: λείπει το ½.', 'For a uniform disc or cylinder about its axis $I=\\frac12MR^2$: the ½ is missing.'); }
    if (/(?<!\p{L})I_?\{?(?:παιδ|ανθρ|σωμ|σφαιριδ|μαζ|σημ)\p{L}*\}?\s*=\s*(?:½|1\s*\/\s*2|\(\s*1\s*\/\s*2\s*\))/u.test(l.t.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC'))) say('Ένα μικρό σώμα σε απόσταση r από τον άξονα έχει $I=mr^2$, χωρίς ½: το ½ είναι του δίσκου.', 'A small body at a distance r from the axis has $I=mr^2$, without ½: the ½ belongs to the disc.');
    // Springs and friction.
    if (/ελατηρι/.test(q) && (/(?:^|[;,:\s⇒])(?:K|E|Kmax|\(1\/2\)\*?[mM]\*?v\p{L}*\^2|[mM]\*?g\*?h|\d[\d.]*)=(?:U=)?k\*?(?:x|A|Δl|d)\w*\^2(?=$|[=;,\s])/u.test(l.s) || /(?:^|[;,:\s⇒])U\p{L}*=k\*?(?:x|A|Δl|d)\w*\^2(?=$|[=;,\s])/u.test(l.s) || /(?:^|[;,:\s⇒])k\*?(?:x|A|Δl|d)\w*\^2=(?:K|E|\(1\/2\)\*?[mM]\*?v\p{L}*\^2|[mM]\*?g\*?h)(?=$|[=;,\s])/u.test(l.s)) && !/[FT]/.test(l.s.replace(/\p{L}{3,}/gu, ''))) say('Η ενέργεια του ελατηρίου είναι $U=\\frac12kx^2$: λείπει το ½.', 'The energy of a spring is $U=\\frac12kx^2$: the ½ is missing.');
    if (/τριβ/.test(q + l.p) && !/\|/.test(l.t)) { const m = /(?<!\p{L})W(?:T|Tολ|τρ|Tτρ|τριβ\p{L}*|\(T\))=\+?T\p{L}*\*?[sxdSΔ]\p{L}*(?:=([^=;]+))*(?=$|[;,\s])/u.exec(l.s); if (m && !/-|cos/.test(m[0])) say('Η τριβή αντιστέκεται στην κίνηση, άρα το έργο της είναι **αρνητικό**: $W_T=-T\\cdot s$.', 'Friction acts against the motion, so its work is **negative**: $W_T=-T\\cdot s$.'); }
    // K + U = E, so U = E − K.
    const sum = /(?:^|[;,:\s⇒])([KU])=(\d+(?:\.\d+)?)\+(\d+(?:\.\d+)?)(?=$|[=;,\s])/u.exec(l.s);
    if (/ταλαντ|ελατηρι/.test(q) && (sum && seen(l.i, /(?:K\+U|U\+K)=E|(?:^|\s)E=(?:K\+U|U\+K)/) || /(?:^|[;,:\s⇒])(?:U=(?:E\+K|K\+E)|K=(?:E\+U|U\+E))(?=$|[=;,\s])/u.test(l.s))) say('Από $K+U=E$ βγαίνει $U=E-K$ και $K=E-U$: κανένα από τα δύο δεν ξεπερνά την ολική ενέργεια.', 'From $K+U=E$ we get $U=E-K$ and $K=E-U$: neither can exceed the total energy.');
    // The rope of a body that is also pulled by F.
    const pulled = /(?:στο|στη|το)\s+(?:σωμα\s+)?(?:m\s?)?_?([12])\s*(?:\([^)]*\)\s*)?(?:ασκ|δρα|τραβ|εφαρμοζ)|(?:ασκ\p{L}*|εφαρμοζ\p{L}*|τραβ\p{L}*)[^.;]{0,40}\s(?:στο|στη|το)\s+(?:σωμα\s+)?(?:m\s?)?_?([12])(?!\d)/u.exec(q.replace(/[₁₂]/g, (z) => z.normalize('NFKC')).replace(/m_/g, 'm')), at = pulled?.[1] ?? pulled?.[2];
    if (at && of('F').length === 1 && /νημα|σχοιν/.test(q) && /λει/.test(q) && !/τροχαλ|κατακορυφ|κεκλιμ/.test(q) && new RegExp(String.raw`(?:^|[;,:\s⇒])(?:T=m${at}\*?a|m${at}\*?a=T)(?=$|[=;,\s])`, 'u').test(l.s)) say(`Στο σώμα ${at} δρα **και** η F: $F-T=m_${at}α$.`, `Body ${at} is pulled by F **too**: $F-T=m_${at}a$.`);
    // How far it goes, against how far it may go.
    const cmp = /(?<![\d.])(\d+(?:\.\d+)?)\p{L}*\s*([<>])\s*(\d+(?:\.\d+)?)/u.exec(level(l.t));
    if (cmp && /προλαβ|σταματ|συγκρου|εμποδι/.test(q) && of('l').some((g) => near(g.raw, Number(cmp[2] === '<' ? cmp[3] : cmp[1]), 1e-9) || near(g.raw, Number(cmp[2] === '<' ? cmp[1] : cmp[3]), 1e-9))) {
      const [a, b] = [Number(cmp[1]), Number(cmp[3])], given = of('l').find((g) => near(g.raw, a, 1e-9) || near(g.raw, b, 1e-9))!.raw, path = near(given, a, 1e-9) ? b : a, p = plain(l.t), hit = /δεν\s+(?:προλαβ|σταματ)|(?<!δεν\s(?:θα\s)?)(?:συγκρου|χτυπ|πεφτει)/.test(p), safe = /(?<!δεν\s(?:θα\s)?)(?:προλαβ|σταματα)|δεν\s+(?:θα\s+)?(?:συγκρου|χτυπ)/.test(p);
      if (hit !== safe && path !== given && (path < given) === hit) say('Το συμπέρασμα δεν ταιριάζει με τη σύγκριση: προλαβαίνει όταν το διάστημα που χρειάζεται είναι **μικρότερο** από αυτό που έχει.', 'The conclusion does not fit the comparison: it stops in time when the distance it needs is **less** than the distance it has.');
    }
    // So many halvings.
    const halves = /(?<!\p{L})(\d+)\s+(?:χρονοι\s+)?(?:υποδιπλασιασμ|ημιζω)/u.exec(lines.filter((z) => z.i < l.i).map((z) => z.p).join(' ; '));
    if (halves && Number(halves[1]) > 2 && new RegExp(String.raw`/\(2\*${halves[1]}\)|/\(${halves[1]}\*2\)`).test(l.s)) say(`Σε κάθε χρόνο υποδιπλασιασμού μένει το μισό, άρα μετά από ${halves[1]} διαιρούμε με $2^{${halves[1]}}$.`, `Each half-life leaves a half, so after ${halves[1]} of them we divide by $2^{${halves[1]}}$.`);
  }
}

const SUB = (t: string) => t.replace(/[₀-₉]/g, (c) => c.normalize('NFKC'));
/** 2A + 3B → C: how many of each, on either side. */
export function sidesOf(t: string): { left: Map<string, number>; right: Map<string, number> } | null {
  const F = String.raw`(?:\d+|½|1/2|\d/2)?\s*[A-ZΑΒΓΔ][A-Za-z\d()ΑΒΓΔ]*[⁺⁻²³⁴]*(?:\s*\((?:g|l|s|aq)\))?`, m = new RegExp(String.raw`(${F}(?:\s*\+\s*${F})*)\s*(?:⇌|→|->|⇄|<=>|⇆|↔|⟶)\s*(${F}(?:\s*\+\s*${F})*)`, 'u').exec(SUB(t).replace(/\$/g, '').replace(/_\{?(\d+)\}?/g, '$1').replace(/\\(?:rightarrow|to|rightleftharpoons|longrightarrow)/g, '→'));
  if (!m) return null;
  const read = (s: string) => { const out = new Map<string, number>(); for (const part of s.split(/\s*\+\s*/)) { const z = /^\s*(\d\/2|\d*|½)\s*([A-ZΑΒΓΔ][A-Za-z\d()ΑΒΓΔ]*?)[⁺⁻²³⁴]*(?:\s*\((?:g|l|s|aq)\))?\s*$/u.exec(part); if (z) out.set(z[2], z[1] === '½' ? 0.5 : /\//.test(z[1]) ? Number(z[1][0]) / 2 : Number(z[1] || 1)); } return out; };
  const [left, right] = [read(m[1]), read(m[2])];
  return left.size && right.size ? { left, right } : null;
}
/** All of them, when every element is as many times before as after. */
export function shares(t: string): Map<string, number> | null {
  const r = sidesOf(t);
  if (!r) return null;
  const count = (side: Map<string, number>) => { const out: Record<string, number> = {}; for (const [s, n] of side) { if (/[ΑΒΓΔ]/.test(s) || /^[A-E]$/.test(s)) return null; const a = attempt(() => atomsOf(s)); if (!a) return null; for (const [e, k] of Object.entries(a)) out[e] = (out[e] ?? 0) + n * k; } return out; };
  const [a, b] = [count(r.left), count(r.right)];
  if (a && b && (Object.keys(a).length !== Object.keys(b).length || Object.entries(a).some(([e, n]) => !near(n, b[e] ?? 0, 1e-9)))) return null;
  return new Map([...r.left, ...r.right]);
}

/** Chemistry: the whole volume, the coefficients of the equation, who runs out first, litres in the gas law. */
export function mixtures({ q, raw, lines, put }: Sheet): void {
  const flat = SUB(raw), vol = (s: string, u: string) => Number(s.replace(',', '.')) * (/^m/i.test(u) ? 1e-3 : 1);
  const water = /(?:προσθ\p{L}*|αραιων\p{L}*\s+με)\s+(?:αλλα\s+)?(\d+(?:[.,]\d+)?)\s*(ml|l)(?!\p{L})\s*(?:απεσταγμεν\p{L}*\s+)?(?:h2o|νερ)/u.exec(plain(flat)), first = /(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(ml|l)(?!\p{L})/u.exec(plain(flat));
  const eq = shares(raw) ?? lines.map((l) => shares(l.t)).find(Boolean) ?? null;
  const order = /υ\s*=\s*k\s*\*?\s*\[?\s*[A-ZΑ-Ω]/iu.test(flat) ? [...(/=\s*k\s*[*·]?\s*((?:\[[^\]]+\]\s*(?:\^?\s*[\d²³])?\s*[*·]?\s*)+)/u.exec(flat)?.[1] ?? '').matchAll(/\[[^\]]+\]\s*(?:\^?\s*([\d²³]))?/gu)].reduce((s, m) => s + Number((m[1] ?? '1').normalize('NFKC')), 0) : 0;
  const mL = [...flat.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:mL|ml)(?!\p{L})/gu)].map((m) => m[1].replace(',', '.'));
  for (const l of lines) {
    const say = (el: string, en: string) => put(l.i, [el, en]);
    if (water && first && first.index < water.index) {
      const [v1, w] = [vol(first[1], first[2]), vol(water[1], water[2])], m = /(?<!\p{L})V(?:2|τελ|ολ|'|f)\s*=\s*(\d+(?:\.\d+)?)\s*(mL|ml|L)(?!\p{L})/u.exec(level(l.t));
      if (m && near(vol(m[1], m[2]), w, 1e-6) && !near(w, v1, 1e-6) && !/νερ|προσ/.test(l.p)) say('Ο τελικός όγκος είναι **όλο** το διάλυμα: $V_2=V_1+V_{νερού}$, όχι μόνο το νερό που προστέθηκε.', 'The final volume is the **whole** solution: $V_2=V_1+V_{water}$, not only the water that was added.');
    }
    // pV = nRT with mL.
    if (/0\.082\d*/.test(l.s) && /(?<!\p{L})(?:n|V|P|p|T|M)\p{L}*=/u.test(l.s)) for (const v of mL) if (Number(v) >= 10 && new RegExp(String.raw`(?<![\d.])${v.replace('.', '\\.')}(?:\*[^=]*)?\)?/\(?(?:[\d.]+\*)?0\.082|\*${v.replace('.', '\\.')}\)?/\(0\.082`).test(l.s)) say('Με $R=0{,}082\\ \\frac{L\\cdot atm}{mol\\cdot K}$ ο όγκος μπαίνει σε **λίτρα**, όχι σε mL.', 'With $R=0.082\\ \\frac{L\\cdot atm}{mol\\cdot K}$ the volume goes in **litres**, not mL.');
    // Rates and amounts go with the coefficients.
    if (eq) for (const m of SUB(l.t).replace(/_\{?([^{}\s=]+)\}?/g, '$1').matchAll(/(?<!\p{L})([υvn])\s*\(\s*([A-ZΑ-Ω][A-Za-z\d]*)\s*\)\s*=\s*(?:(\d+)\s*[·*]?\s*)?\1\s*\(\s*([A-ZΑ-Ω][A-Za-z\d]*)\s*\)\s*(?:\/\s*(\d+))?(?!\s*[+\-\d·*/])/gu)) {
      const [x, y] = [eq.get(m[2]), eq.get(m[4])], is = Number(m[3] ?? 1) / Number(m[5] ?? 1);
      if (x && y && !near(is, x / y, 1e-9)) say(`Από τους συντελεστές: ${x} mol ${m[2]} αντιστοιχούν σε ${y} mol ${m[4]}, άρα $${m[1]}(${m[2]})=\\frac{${x}}{${y}}\\,${m[1]}(${m[4]})$.`, `From the coefficients: ${x} mol ${m[2]} go with ${y} mol ${m[4]}, so $${m[1]}(${m[2]})=\\frac{${x}}{${y}}\\,${m[1]}(${m[4]})$.`);
    }
    // Who runs out first is told by the amounts over the coefficients.
    const few = /(?:το|η|ο)\s+([A-Za-z\d()]+)\s+(?:ειναι|είναι)\s+(?:λιγότερο\s+(?:άρα|και)\s+(?:είναι\s+)?)?(?:σε\s+έλλειψη|σε\s+ελλειψη|(?:το\s+)?περιοριστικ)|περιοριστικ\S*\s+(?:αντιδρ\S+\s+)?(?:είναι|ειναι)\s+(?:το|η|ο)\s+([A-Za-z\d()]+)/u.exec(SUB(l.t)), who = few?.[1] ?? few?.[2];
    if (eq && who && eq.has(who)) {
      const have = (s: string) => { for (const z of [...lines.filter((y) => y.i <= l.i)].reverse()) { const m = new RegExp(String.raw`n_?\{?\(?\s*${s.replace(/[()]/g, '\\$&')}\s*\)?\}?\s*=(?:(?:[^=;,]|,(?=\d))*=)*\s*(\d+(?:[.,]\d+)?)(?![\d.,]*\s*[/·*\d])\s*(?:mol)?`, 'u').exec(SUB(z.t)); if (m) return Number(m[1].replace(',', '.')); } const m = new RegExp(String.raw`(\d+(?:[.,]\d+)?)\s*mol\s+(?:αερίου\s+)?${s.replace(/[()]/g, '\\$&')}(?![A-Za-z\d])`, 'u').exec(flat); return m ? Number(m[1].replace(',', '.')) : NaN; };
      const mine = have(who) / eq.get(who)!, other = [...eq.keys()].filter((s) => s !== who).map((s) => ({ s, v: have(s) / eq.get(s)! })).filter((z) => Number.isFinite(z.v));
      if (other.length === 1 && mine > other[0].v * 1.001) say(`Συγκρίνουμε τα mol **διά τον συντελεστή** της αντίδρασης. Έτσι τελειώνει πρώτο το ${other[0].s}.`, `Compare the moles **divided by the coefficient** in the equation. Then ${other[0].s} runs out first.`);
    }
    // υ = k[A]²[B] with every concentration doubled.
    const scale = /διπλασιαζ|υποδιπλασι|μισο/.test(q + l.p) && order > 1 && /ογκο/.test(q) ? (/υποδιπλασι|μισο/.test(q) ? 2 : /διπλασι/.test(q) ? 0.5 : 0) : 0, rate = /υ'\s*=\s*(\d+)\s*[·*]?\s*υ(?!\p{L})/u.exec(l.t);
    if (scale && rate && !near(Number(rate[1]), scale ** order, 1e-9)) say(`Όλες οι συγκεντρώσεις αλλάζουν ×${String(scale).replace('.', ',')}, και η ταχύτητα με όλους τους εκθέτες μαζί: ×$${String(scale).replace('.', '{,}')}^{${order}}$.`, `Every concentration changes ×${scale}, and the rate with all the powers together: ×$${scale}^{${order}}$.`);
  }
}
