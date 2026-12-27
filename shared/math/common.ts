import { atomsOf, molarMass } from '../lab/chem';
import { variablesIn } from './equivalence';
import { chains, givens, level, numeral } from './formula';
import { parse, type Say } from './lines';
import { amounts, beliefs, misread } from './believed';
import { bodies, mixtures, putIn, shares, sidesOf } from './placed';
import { converted } from './converted';
import { dims } from './dims';
import { classroom } from './classroom';
import { classroomMore } from './classroomMore';
import { at, attempt } from './truth';

/**
 * Slips that are the same in every chapter: a square root that was forgotten, a minus that got lost when the number was
 * put in, a square that did not reach the number beside it. And a few of one chapter each that need no reading of the
 * whole exercise: °C in the gas law, the turns of a coil, the peak of an alternating current used as its steady value.
 */
export const plain = (t: string) => t.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase();
export const NO = /(?<!\p{L})(?:δεν|οχι|αν|αντι|εστω|λαθος)(?!\p{L})/u;
/** What the line itself says: «δεν υπάρχουν εξωτερικές ροπές» goes, and what follows from it stays. */
export const said = (t: string) => (/(?<!\p{L})(?:δεν|οχι)(?!\p{L})/u.test(plain(t)) && !/(?<!\p{L})(?:αν|αντι|εστω|λαθος)(?!\p{L})/u.test(plain(t)) ? t.split(/(?<=[,;:.])\s+|(?=\s(?:άρα|αρα|οπότε|οποτε|επομένως)\s)/u).filter((z) => !NO.test(plain(z))).join(' ') : t);
/** No blanks round the signs: words stay apart from the letters. */
export const tight = (t: string) => level(t).replace(/\s*([-+*/^=()≈,;:|])\s*/g, '$1').replace(/(?<=\d)\s+(?=(?:sin|cos|√))/g, '');
export const near = (a: number, b: number, e = 0.01) => Math.abs(a - b) <= e * Math.max(Math.abs(a), Math.abs(b), 1e-300);
/** The υ of the student, and not the v it is read as. */
const greek = (n: string) => n.replace(/^v/, 'υ').replace(/^a(?!\p{L})/u, 'α');
export type Line = { t: string; p: string; s: string; i: number; cs: ReturnType<typeof chains> };
export interface Sheet { q: string; raw: string; lines: Line[]; put: (i: number, say: Say) => void }

/** x² = 10⁻⁶, άρα x = 10⁻⁶. */
function rooted({ lines, put }: Sheet): void {
  const squares = new Map<string, number>(), found = new Set<string>();
  for (const l of lines) for (const c of l.cs) {
    const end = numeral(c.sides[c.sides.length - 1]);
    if (!end) continue;
    for (const s of c.sides.slice(0, -1)) {
      const m = /^\s*(\p{L}[\p{L}\d']*)\s*(\^\s*\(?2\)?)?\s*$/u.exec(s);
      if (!m) continue;
      if (m[2]) { squares.set(m[1], end.raw); found.delete(m[1]); continue; }
      const v = squares.get(m[1]);
      // Once the root is there, x = 4 may be the end of an interval.
      if (v !== undefined && near(end.raw ** 2, v, 0.02)) found.add(m[1]);
      if (v !== undefined && !found.has(m[1]) && v > 0 && !near(v, 1, 1e-3) && near(end.raw, v, 1e-6)) put(l.i, [`Αυτό είναι το $${greek(m[1])}^2$. Για το $${greek(m[1])}$ χρειάζεται η **τετραγωνική ρίζα**.`, `That is $${greek(m[1])}^2$. To get $${greek(m[1])}$ take the **square root**.`]);
    }
  }
}

/** ΔU = Q − W = 500 − 200, though W = −200. */
function signs({ raw, lines, put }: Sheet): void {
  const env: Record<string, number> = {};
  for (const g of givens(raw)) if (g.name) env[g.name] = g.raw;
  for (const l of lines) for (const c of l.cs) {
    for (let k = 0; k + 1 < c.sides.length; k++) {
      const s = c.sides[k], v = numeral(c.sides[k + 1]), n = !numeral(s) && /[-+]/.test(s.replace(/\^\s*\(?-/g, '').trim().slice(1)) ? parse(s) : null, names = n ? [...variablesIn(n)] : [];
      if (!v || v.raw === 0 || !n || !names.length || names.some((z) => !Number.isFinite(env[z]))) continue;
      const w = at(n, env);
      if (near(w, v.raw) || near(w, v.si)) continue;
      const lost = names.filter((z) => env[z] < 0 && !/^[gxytz]$/.test(z) && (!/^[aαβ]/.test(z) || /^[^-]*\+[^-]*$/.test(s)) && near(at(n, { ...env, [z]: -env[z] }), v.raw, 1e-6));
      if (lost.length === 1 && !/\|/.test(s)) put(l.i, [`Το $${greek(lost[0])}$ είναι **αρνητικό**: βάλτε το με το πρόσημό του, μέσα σε παρένθεση.`, `$${greek(lost[0])}$ is **negative**: put it in with its sign, inside brackets.`]);
    }
    const end = numeral(c.sides[c.sides.length - 1]);
    // «λ = 2 ή λ = −2»: no value yet.
    if (c.name && end) env[c.name] = /(?<!\p{L})[ήη](?!\p{L})|±/u.test(l.t) || c.name in env && !near(env[c.name], end.raw) ? NaN : end.raw;
  }
}

/** ½D(Α/2)² = ½·½DΑ²: the same letters, and the number in front is another. */
function reached({ lines, put }: Sheet): void {
  for (const l of lines) for (const c of l.cs) for (let k = 1; k + 1 < c.sides.length; k++) {
    if (c.rels[k] !== '=') continue;
    const [a, b] = [c.sides[k], c.sides[k + 1]];
    if (numeral(a) || numeral(b) || !/\)\s*\^|\^/.test(a) || /\p{L}{4,}/u.test(a + b)) continue;
    const [p, r] = [parse(a), parse(b)], vs = p ? [...variablesIn(p)].sort() : [];
    if (!p || !r || vs.length < 2 || [...variablesIn(r)].sort().join() !== vs.join()) continue;
    const ratio = [1, 2, 3, 4].map((j) => { const e = Object.fromEntries(vs.map((v, y) => [v, 0.8 + ((j * 0.618 + y * 0.377) % 1) * 2])); return at(p, e) / at(r, e); });
    if (ratio.every((z) => Number.isFinite(z) && near(z, ratio[0], 1e-9)) && !near(ratio[0], 1, 1e-6)) put(l.i, ['Τα δύο μέλη έχουν τα ίδια γράμματα αλλά άλλον αριθμό μπροστά. Το τετράγωνο πιάνει **όλη** την παρένθεση: $\\left(\\frac{A}{2}\\right)^2=\\frac{A^2}{4}$.', 'The two sides have the same letters but another number in front. The square covers the **whole** bracket: $\\left(\\frac{A}{2}\\right)^2=\\frac{A^2}{4}$.']);
  }
}

/** One chapter each. */
function chapters({ q, raw, lines, put }: Sheet): void {
  const gs = givens(raw), one = (kind: string) => { const z = gs.filter((g) => g.kind === kind); return z.length === 1 ? z[0].si : NaN; }, all = lines.map((l) => l.s).join(' ; '), words = lines.map((l) => l.p).join(' ; ');
  const turns = Number(/(\d+)\s*(?:ομοιες\s+)?σπειρ/.exec(q)?.[1] ?? NaN), current = tight(raw);
  const peak = /(?<!\p{L})[iI]=(\d+(?:\.\d+)?)\*?(√\(?2\)?)?\*?sin/u.exec(current), volts = /(?<!\p{L})[vVuU]=(\d+(?:\.\d+)?)\*?(√\(?2\)?)?\*?sin/u.exec(current), of = (m: RegExpExecArray | null) => (m ? Number(m[1]) * (m[2] ? Math.SQRT2 : 1) : NaN), R = one('R');
  const cold = [...raw.matchAll(/(\d+)\s*(?:°|ο|º)\s*[CΚ]/gu)].map((m) => m[1]);
  for (const l of lines) {
    const say = (el: string, en: string) => put(l.i, [el, en]);
    // The turns of the coil.
    if (turns > 1 && /(?<!\p{L})E\p{L}*=\|?-?ΔΦ\/Δ?t/u.test(l.s) && !new RegExp(String.raw`(?<![\d.])${turns}(?![\d.])|(?<!\p{L})N\*?[(ΔΦB]|Φολ`, 'u').test(lines.filter((z) => z.i <= l.i).map((z) => z.s).join(' ; ')) && !/σπειρα/.test(l.p)) say(`Το πηνίο έχει ${turns} σπείρες, και κάθε μία δίνει την ίδια τάση: $E=N\\frac{ΔΦ}{Δt}$.`, `The coil has ${turns} turns and each gives the same voltage: $E=N\\frac{ΔΦ}{Δt}$.`);
    // Heat of an alternating current: the peak is not the steady value.
    if (Number.isFinite(R) && !/μεγιστ|στιγμ|max/.test(l.p + q)) for (const c of l.cs) if (/^(?:P|Pμ|Q|W|E)$/.test(c.name)) {
      const t = lines.flatMap((z) => (z.i <= l.i ? z.cs : [])).filter((z) => z.name === 't').map((z) => numeral(z.sides[z.sides.length - 1])?.raw ?? NaN).pop() ?? one('t'), v = numeral(c.sides[c.sides.length - 1])?.si ?? NaN, full = Number.isFinite(of(peak)) ? of(peak) ** 2 * R : of(volts) ** 2 / R;
      if (near(v, full) || near(v, full * t)) say('Το $I_0$ είναι το πλάτος. Στην ισχύ και στη θερμότητα μπαίνει η **ενεργός** τιμή: $I_{εν}=\\frac{I_0}{\\sqrt2}$, άρα $P=\\frac12I_0^2R$.', '$I_0$ is the peak. Power and heat take the **effective** value: $I_{rms}=\\frac{I_0}{\\sqrt2}$, so $P=\\frac12I_0^2R$.');
    }
    // (2R)² in the law of gravity.
    if (/G\*?M(?:\*?m)?\/\(?2\*?R\p{L}?\^\(?2/u.test(l.s) && (/r=(?:[^;=]*=)*2\*?R/.test(all) || /υψος\s+(?:h\s*)?(?:=|ισο\s+με)\s*(?:την\s+ακτινα|r)/.test(q))) say('Η απόσταση είναι $2R$ και υψώνεται **ολόκληρη** στο τετράγωνο: $(2R)^2=4R^2$.', 'The distance is $2R$ and the **whole** of it is squared: $(2R)^2=4R^2$.');
    // Half the radius, a quarter of the area.
    const r = /(?<!\p{L})[rRdδ]2=[rRdδ]1\/(\d)/u.exec(all) ?? (/(?:ακτιν|διαμετρο)\p{L}*[^.;]{0,30}(?:μιση|μισο|υποδιπλασι)/u.test(q) ? ['', '2'] : null);
    if (r && new RegExp(String.raw`(?<!\p{L})[AS]2=[AS]1\/${r[1]}(?!\d)`, 'u').test(l.s)) say('Το εμβαδόν πάει με το **τετράγωνο** της ακτίνας: με τη μισή ακτίνα γίνεται το $\\frac14$.', 'The area goes with the **square** of the radius: half the radius gives $\\frac14$ of it.');
    // u₂′ after an elastic collision.
    if (/ελαστικ/.test(q) && !/πλαστικ/.test(q) && /(?<!\p{L})[vV]2'*=\(?m1\/\(m1\+m2\)\)?\*?v1/u.test(l.s)) say('Στην ελαστική κρούση με ακίνητο σώμα $υ_2\'=\\frac{2m_1}{m_1+m_2}υ_1$: λείπει το **2**.', 'In an elastic collision with a body at rest $υ_2\'=\\frac{2m_1}{m_1+m_2}υ_1$: the **2** is missing.');
    // The work of friction.
    if (/τριβ/.test(q) && /\(1\/2\)\*?m\*?v\p{L}*\^2-\(1\/2\)\*?m\*?v[0\p{L}]*\^2=\+?(?:T|Tολ|Tρ|Fτρ|Tτρ)\*?[sxdS](?:$|[;,=]|\s)/u.test(l.s)) say('Η τριβή αντιστέκεται στην κίνηση, άρα το έργο της είναι **αρνητικό**: $W_T=-T\\cdot s$.', 'Friction acts against the motion, so its work is **negative**: $W_T=-T\\cdot s$.');
    // The torque of a slanting string.
    if (/(?:ραβδ|δοκ)/.test(q) && /γωνια[^.;]{0,20}με\s+τη(?:ν)?\s+(?:ραβδο|δοκο)|\d°\s*με\s+τη(?:ν)?\s+(?:ραβδο|δοκο)/.test(q) && /ροπ/.test(words + q) && /(?<!\p{L})[TF]\p{L}*\*?cos\(?[\dφθ.]+[^()+\-=]{0,10}\)?\*(?:\d|[lLd])/u.test(l.s)) say('Στη ροπή μπαίνει η συνιστώσα που είναι **κάθετη** στη ράβδο. Αφού η γωνία είναι με τη ράβδο, αυτή είναι $T\\,ημφ$.', 'The torque takes the part **across** the rod. The angle is with the rod, so that part is $T\\sin φ$.');
    // A force that falls to zero: the area is a triangle.
    if (/γραμμικα/.test(q) && /(?:σε|στο|μεχρι(?:\s+το)?)\s+(?:0|μηδεν)|μηδενιζ/.test(q)) { const f = gs.filter((g) => g.kind === 'F' && g.si), s = one('l'); if (f.length === 1) for (const c of l.cs) if (/^W/.test(c.name) && c.sides.slice(1).some((z) => near(numeral(z)?.si ?? NaN, f[0].si * s, 1e-6))) say('Η δύναμη μικραίνει ως το μηδέν, και το εμβαδόν στο διάγραμμα F–x είναι **τρίγωνο**: $W=\\frac12F\\cdot x$.', 'The force falls to zero, and the area under F–x is a **triangle**: $W=\\frac12F\\cdot x$.'); }
    // °C in the gas law.
    if (/αερι/.test(q) && cold.length === 2 && cold[0] !== cold[1] && (l.s.includes(`${cold[0]}/${cold[1]}`) || l.s.includes(`${cold[1]}/${cold[0]}`)) && /(?<!\p{L})[pPVT]/u.test(l.s)) say('Στους νόμους των αερίων η θερμοκρασία μπαίνει σε **kelvin**: $T=θ+273$.', 'In the gas laws the temperature is in **kelvin**: $T=θ+273$.');
    // An ace or a club: the ace of clubs was counted twice.
    const rank = /(?<!\p{L})(?:ασο|ρηγα|νταμα|βαλε|δεκαρι|εφταρι|πενταρι)/u.test(q) ? 4 : /φιγουρα/.test(q) ? 12 : 0, suit = /σπαθι|κουπα|μπαστουνι|καρο(?!\p{L})/u.test(q) ? 13 : /κοκκινο|μαυρο/.test(q) ? 26 : 0;
    if (rank && suit && /τραπουλα/.test(q) && /\sη\s/.test(q) && l.cs.some((c) => c.sides.some((z) => near(numeral(z)?.raw ?? NaN, (rank + suit) / 52, 1e-6)))) say('Τα δύο ενδεχόμενα έχουν **κοινά** φύλλα που μετρήθηκαν δύο φορές: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$.', 'The two events have cards in **common**, counted twice: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$.');
    // Le Chatelier and the heat.
    const cool = /εξωθερμ/.test(q + words) || /ΔH\p{L}*=-\d/u.test(current) ? true : /ενδοθερμ/.test(q + words) || /ΔH\p{L}*=\+?\d/u.test(current) ? false : null, to = /μετατοπιζ\p{L}*[^.;]{0,30}(δεξια|αριστερα)/u.exec(l.p), heat = (z: string) => [/(?:αυξησ?η?|αυξαν\p{L}*|ανεβ\p{L}*)\s+(?:τη[ςν]?\s+)?(?:θερμοκρασ)|θερμοκρασ\p{L}*\s+(?:αυξαν|ανεβ)|θερμανσ|θερμαιν/u.test(z), /(?:μειωσ?η?|μειων\p{L}*|ελαττωσ?η?|κατεβ\p{L}*)\s+(?:τη[ςν]?\s+)?(?:θερμοκρασ)|θερμοκρασ\p{L}*\s+(?:μειων|πεφτ)|ψυξ|ψυχ/u.test(z)];
    if (cool !== null && to && /⇌|ισορροπ|χημικ/.test(raw + words)) { const [up, down] = heat(l.p).some(Boolean) ? heat(l.p) : /πιεσ|ογκ|συγκεντρ|προσθ|αφαιρ|καταλυτ/.test(q) ? [false, false] : heat(q); if (up !== down && (to[1] === 'δεξια') !== (cool ? down : up)) say('Η αύξηση της θερμοκρασίας ευνοεί την **ενδόθερμη** κατεύθυνση και η μείωσή της την **εξώθερμη** (αρχή Le Chatelier).', 'A higher temperature favours the **endothermic** direction, a lower one the **exothermic** (Le Chatelier).'); }
  }
}

/** What is said in the letters of a formula, or with the numbers in their places, before any value of it is found. */
function places({ q, raw, lines, put }: Sheet): void {
  const cold = [...raw.matchAll(/(\d+)\s*(?:°|ο|º)\s*[CΚ]/gu)].map((m) => m[1]), work = givens(raw).filter((g) => g.kind === 'l').map((g) => g.raw);
  const rod = /(?:ραβδ|δοκ|σανιδ)\p{L}*[^.;]*?(?<![\d.,])(\d+(?:[.,]\d+)?)\s*m(?![\p{L}²³/])/u.exec(q), heavy = /βαρους\s+(?:\p{L}+\s*=\s*)?(\d+(?:[.,]\d+)?)\s*n(?!\p{L})/u.exec(q), rub = /τριβη?ς?\s+(?:\p{L}+\s*=\s*)?(\d+(?:[.,]\d+)?)\s*n(?!\p{L})/u.exec(q);
  const esc = (n: string) => n.replace(',', '.').replace('.', '\\.'), any = (re: string, s: string) => new RegExp(re, 'u').test(s);
  for (const l of lines) {
    const say = (el: string, en: string) => put(l.i, [el, en]);
    // Rolling: a body that only slides has ½mυ² alone.
    if (/κυλ[ιί][ονεσ]|κυλησ|χωρις\s+(?:να\s+)?ολισθ/.test(q) && /αφην|ηρεμια/.test(q) && /σφαιρ|κυλινδρ|δισκ|δακτυλι|στεφαν|τροχ/.test(q) && /(?:^|[:;,\s⇒→])(?:[mM]\*?g\*?[hH]=\(1\/2\)\*?[mM]\*?v\p{L}*\^2|\(1\/2\)\*?[mM]\*?v\p{L}*\^2=[mM]\*?g\*?[hH])(?:$|[;,\s⇒→])/u.test(l.s)) say('Το σώμα **και** μεταφέρεται **και** στρέφεται: $mgh=\\frac12mυ^2+\\frac12Iω^2$ με $υ=ωR$.', 'The body moves **and** turns: $mgh=\\frac12mυ^2+\\frac12Iω^2$ with $υ=ωR$.');
    // The work of friction in a sum of works.
    if (rub && any(`(?:ΣW|Wολ|W\\p{L}*\\+W\\p{L}*)[^=]*=.*\\+${esc(rub[1])}\\*(?:${work.map((w) => esc(String(w))).join('|') || '0'})(?![\\d.])`, l.s) && /W/.test(l.s)) say('Η τριβή αντιστέκεται στην κίνηση, άρα το έργο της είναι **αρνητικό**: $W_T=-T\\cdot s$.', 'Friction acts against the motion, so its work is **negative**: $W_T=-T\\cdot s$.');
    // °C under the pressures, and in pV = nRT.
    if (/αερι|δοχει|κυλινδρ|(?<!\p{L})atm/u.test(q) && (cold.length === 2 && cold[0] !== cold[1] && any(`/${cold[0]}(?![\\d.]).*=.*/${cold[1]}(?![\\d.])`, l.s) || cold.length === 1 && any(`(?:0\\.082|8\\.31\\d*)\\*${cold[0]}(?![\\d.+])`, l.s))) say('Στους νόμους των αερίων η θερμοκρασία μπαίνει σε **kelvin**: $T=θ+273$.', 'In the gas laws the temperature is in **kelvin**: $T=θ+273$.');
    // The narrow part is the fast one.
    if (/διατομ|σωλην|φλεβ/.test(q) && /(?<!\p{L})v2=v1\*?\(?A2\/A1(?!\d)|(?<!\p{L})v2=\(?A2\*?v1\)?\/A1(?!\d)|A1\/v1=A2\/v2|v1\/v2=A1\/A2(?!\d)/u.test(l.s)) say('Εξίσωση συνέχειας: $A_1υ_1=A_2υ_2$. Όπου ο σωλήνας στενεύει, η ταχύτητα **μεγαλώνει**.', 'Continuity: $A_1υ_1=A_2υ_2$. Where the pipe narrows the speed **rises**.');
    // The weight of an even rod is at its middle.
    if (rod && heavy && /ομογεν/.test(q) && raw.replace(',', '.').split(new RegExp(`(?<![\\d.])${esc(heavy[1])}(?![\\d.])`)).length === 2 && /ραβδ|δοκ|σανιδ/.test(q.slice(0, heavy.index)) && any(`(?<![\\d.*/])${esc(heavy[1])}\\*${esc(rod[1])}(?![\\d.*/])`, l.s) && /=/.test(l.s) && !/\(1\/2\)|\/2/.test(l.s)) say('Το βάρος μιας ομογενούς ράβδου ασκείται στο **μέσο** της: ο μοχλοβραχίονας είναι $\\frac{L}{2}$.', 'The weight of a uniform rod acts at its **middle**: the arm is $\\frac{L}{2}$.');
    // The base above, the acid below.
    if (/pk_?a?\s*\+\s*log[\s({[]*(?:c|\[)?[\s_({]*(?:οξ|ha(?!\p{L}))[^+]*\/[^+]*(?:βασ|β(?!\p{L})|αλατ|a\^?-)/u.test(l.p)) say('Εξίσωση Henderson–Hasselbalch: $pH=pK_a+\\log\\frac{c_{βάσης}}{c_{οξέος}}$, με τη **βάση** (το άλας) επάνω.', 'Henderson–Hasselbalch: $pH=pK_a+\\log\\frac{c_{base}}{c_{acid}}$, with the **base** (the salt) above.');
  }
}

/** Ca(NO3)2: the 2 is for everything in the brackets. And the charge of an ion in the sum of its oxidation numbers. */
function formulas({ raw, lines, put }: Sheet): void {
  const mass: Record<string, number> = {};
  for (const m of raw.matchAll(/(?<!\p{L})([A-Z][a-z]?)\s*[=:]\s*(\d+(?:[.,]\d+)?)(?!\s*(?:g|m|k|M|L|J|°))/gu)) mass[m[1]] = Number(m[2].replace(',', '.'));
  const w = (x: Record<string, number>) => Object.entries(x).reduce((s, [e, n]) => s + n * (mass[e] ?? molarMass(e)), 0);
  for (const m of raw.replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).matchAll(/(?<!\p{L})([A-Z][A-Za-z\d]*)\(([A-Z][A-Za-z\d]*)\)(\d)/gu)) {
    const [out, inn] = [attempt(() => atomsOf(m[1])), attempt(() => atomsOf(m[2]))], k = Number(m[3]);
    if (!out || !inn || Object.keys(inn).length < 2) continue;
    const right = w(out) + k * w(inn), wrong = Object.keys(inn).map((e) => w(out) + w(inn) + (k - 1) * w({ [e]: inn[e] })).concat(w(out) + w(inn));
    for (const l of lines) for (const c of l.cs) if (/^M[rB]?$/.test(c.name)) { const v = numeral(c.sides[c.sides.length - 1])?.raw ?? NaN; if (!near(v, right, 0.003) && wrong.some((z) => near(v, z, 1e-4))) put(l.i, [`Στο ${m[0]} ο δείκτης ${k} πολλαπλασιάζει **όλα** τα άτομα της παρένθεσης.`, `In ${m[0]} the ${k} multiplies **every** atom in the brackets.`]); }
  }
  for (const m of raw.replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).matchAll(/(?<!\p{L})([A-Z][a-z]?)(\d?)O(\d?)\s*\^?\(?([²³]?|\d?)\s*([⁻-])(?!\s*\d)/gu)) {
    const [x, o] = [m[2] || '1', m[3] || '1'];
    for (const l of lines) if (new RegExp(String.raw`(?:^|[^\d])${x === '1' ? '1?' : x}\*?[xχX]\+${o === '1' ? '1?' : o}\*?\(-2\)=0(?![\d.])|(?:^|[^\d])${x === '1' ? '1?' : x}\*?[xχX]-${2 * Number(o)}=0(?![\d.])`, 'u').test(l.s)) put(l.i, ['Για ένα **ιόν** το άθροισμα των αριθμών οξείδωσης είναι το φορτίο του, όχι μηδέν.', 'For an **ion** the oxidation numbers add up to its charge, not to zero.']);
  }
}

export function common(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), lines = raw.map((t) => (t === raw[0] ? t : said(t))).map((t, i): Line => ({ t, i, p: plain(t), s: tight(t), cs: i ? chains(level(t)) : [] })).slice(1).filter((l) => l.t && !NO.test(l.p)), sheet: Sheet = { q: plain(raw[0]), raw: raw[0], lines, put: (i, say) => { if (!bad.has(i)) bad.set(i, say); } };
  for (const f of [dims, converted, rooted, signs, reached, chapters, places, formulas, putIn, bodies, mixtures, beliefs, classroom, classroomMore, misread, (z: Sheet) => amounts(z, sidesOf, shares)]) attempt(() => f(sheet));
  return { bad, good: new Set() };
}
