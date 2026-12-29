import type { FieldSpec } from '../../shared/diagram/fieldLines';
import { refractionAngles, type RefractionSpec } from '../../shared/diagram/refraction';
import { clean, leaves } from './exactWords';

/** «Σχεδίασε τη διάθλαση από τον αέρα στο νερό», «τις δυναμικές γραμμές δύο αντίθετων φορτίων»: read for certain or not at all. */
const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'gu');
const has = (t: string, source: string) => w(source).test(t);
const NUM = '(\\d+(?:\\.\\d+)?)';
const DEG = '(?: ?(?:μοιρ(?:εσ|ων|α)|°|degrees?))';

// ---------------------------------------------------------------- refraction

const STUFF: Array<[number, string]> = [[1, 'αερ(?:α|ασ)|air'], [1.33, 'νερ(?:ο|ου)|water'], [1.47, 'λαδι(?:ου)?|oil'], [1.5, 'γυαλι(?:ου)?|υαλο(?:σ|υ)?|glass'], [2.42, 'διαμαντι(?:ου)?|diamond']];
const BENDS = 'διαθλαση(?:σ)?|διαθλαται|refraction|refracts?|refracted|refracting|snell(?:\'?s)?', TOTAL = 'ολικη(?:σ)? (?:εσωτερικη(?:σ)? )?ανακλαση(?:σ)?|total (?:internal )?reflection';
const LIGHT = w('φωσ|φωτοσ|φωτεινη(?:σ)?|ακτιν(?:α|ασ|εσ|ων)|light|rays?|beam|νομο(?:σ|υ)?|law|γωνι(?:α|εσ|ασ)|angles?|προσπτωση(?:σ)?|incidence|incident|κρισιμη(?:σ)?|critical|περναει|περνα|μπαινει|βγαινει|πηγαινει|passes|passing|going|goes|enters?|entering|leaves|leaving|into|from|σε|μεσα|υλικο|υλικα|μεσο|material|medium|δεικτη(?:σ)?|δεικτεσ|index|indices|refractive|οταν|when|ανακλαση(?:σ)?|reflection|επιφανεια|surface|between|αναμεσα|μεταξυ|εχει|has|is|the|πωσ|how');
const INDEX = `(?:n|ν|δεικτη(?:σ)?(?: διαθλασησ)?|(?:refractive )?index)`;

/** Where the light comes from and where it goes; null when the words name neither. */
function materials(t: string): { n1?: number; n2?: number; rest: string } | null {
  let rest = t;
  const out: { n1?: number; n2?: number } = {};
  for (const i of [1, 2] as const) { const m = w(`${INDEX} ?_?${i} ?(?:=|ισον|ισο με|equals)? ?${NUM}`).exec(rest); if (m) { out[i === 1 ? 'n1' : 'n2'] = Number(m[1]); rest = rest.replace(m[0], ' '); } }
  const found = STUFF.flatMap(([n, source]) => [...rest.matchAll(w(source))].map((m) => ({ n, at: m.index, word: m[0] }))).sort((a, b) => a.at - b.at);
  if (found.length > 2) return null;
  const from = (at: number) => /(?:απο|from|αφηνει|leaving|leaves|βγαινει απο)(?: (?:τον|το|την|the|μεσα))*$/.test(rest.slice(0, at).trim());
  if (found.length === 2) { const back = from(found[1].at) && !from(found[0].at); [out.n1, out.n2] = back ? [found[1].n, found[0].n] : [found[0].n, found[1].n]; }
  else if (found.length === 1) { if (from(found[0].at)) out.n1 = found[0].n; else out.n2 = found[0].n; }
  for (const f of found) rest = rest.replace(w(f.word), ' ');
  const alone = w(`${INDEX} ?(?:=|ισον|ισο με|of|equals)? ?${NUM}`).exec(rest);
  if (alone) { if (out.n2 !== undefined && out.n2 !== 1.5) return null; out.n2 = Number(alone[1]); rest = rest.replace(alone[0], ' '); }
  return { ...out, rest };
}

/** «γωνία πρόσπτωσης 60 μοίρες», «30 degrees», «κάνε τη γωνία 40». */
const ANGLE = new RegExp(`(?:(?:γωνια(?: προσπτωσησ)?|angle(?: of incidence)?)(?: (?:σε|to|ιση με|be|of|των))? )${NUM}${DEG}?|${NUM}${DEG}`, 'u');

export function refractionFrom(t: string): RefractionSpec | null {
  const total = has(t, TOTAL);
  if (!total && !has(t, BENDS)) return null;
  const by = ANGLE.exec(t);
  const read = materials(by ? t.replace(by[0], ' ') : t);
  if (!read || /\d/.test(read.rest) || leaves(read.rest.replace(w(TOTAL), ' ').replace(w(BENDS), ' '), LIGHT).length) return null;
  let { n1, n2 } = read;
  // «ολική ανάκλαση στο γυαλί»: it happens inside the glass.
  if (total && n1 === undefined && n2 !== undefined && n2 > 1) [n1, n2] = [n2, 1];
  if (total) { n1 ??= n2 === undefined || n2 <= 1 ? 1.33 : 2.42; n2 ??= 1; }
  // «στο νερό»: from the air. «από το νερό»: to the air.
  n1 ??= 1; n2 ??= n1 > 1 ? 1 : 1.33;
  const spec: RefractionSpec = { type: 'refraction', n1, n2, angle: by ? Number(by[1] ?? by[2]) : total ? 60 : n1 > n2 ? 30 : 45 };
  if ([n1, n2].some((n) => n < 1 || n > 3) || n1 === n2 || spec.angle > 89) return null;
  return total && refractionAngles(spec).out !== null ? null : spec;
}

// ---------------------------------------------------------------- the lines of the electric field

const FIELD = 'δυναμικ(?:εσ|ων) γραμμ(?:εσ|ων)|ηλεκτρικ(?:ο|ου|α) πεδι(?:ο|ου|α)|(?:electric )?field lines|electric fields?', CHARGES = 'φορτι(?:ο|ου|α|ων)|charges?', DIPOLE = '(?:ηλεκτρικ(?:ο|ου) )?διπολ(?:ο|ου)|(?:electric )?dipole';
const POSITIVE = 'θετικ(?:ο|ου|α|ων)|positive|plus', NEGATIVE = 'αρνητικ(?:ο|ου|α|ων)|negative|minus', OPPOSITE = 'αντιθετ(?:α|ων)|ετερωνυμ(?:α|ων)|ετεροσημ(?:α|ων)|opposite|unlike', LIKE = 'ομωνυμ(?:α|ων)|ομοσημ(?:α|ων)|like|same sign';
const AROUND = w('σημειακ(?:ο|ου|α|ων)|point|ισ(?:α|ων)|equal|γυρω|around|αναμεσα|μεταξυ|between|πεδι(?:ο|ου)|field|ηλεκτρικ(?:ο|ου|α|ων)|electric|two|2|one|1|μc|μικροκουλομπ|microcoulombs?|coulomb|lines?|γραμμ(?:εσ|ων)|αλλο|ενα|ενοσ|other|δημιουργουν|δημιουργει|made|produced|δεξια|αριστερα|left|right|στα|by');

const signed = (t: string) => t.replace(w('μειον|πλην|minus|negative(?= \\d)'), '-').replace(w('συν|plus(?= ?\\d)'), '+').replace(/([-+−]) (?=\d)/g, '$1').replace(/−/g, '-');

export function fieldFrom(said: string): FieldSpec | null {
  const dipole = has(said, DIPOLE);
  if (!(has(said, FIELD) && (dipole || has(said, CHARGES))) || /μαγνητ|magnet/.test(said)) return null;
  let t = signed(said);
  const q = [...t.matchAll(/(?<![\d.\p{L}])([-+]?\d+(?:\.\d+)?)(?= ?(?:μc|μικρο|micro|και|and|$)|(?<=[-+]\d+))/gu)].filter((m) => !/^ (?:ισα |αντιθετα |ετερωνυμα |ομωνυμα |θετικα |αρνητικα |σημειακα )*φορτ/.test(t.slice(m.index + m[0].length)));
  for (const m of q) t = t.replace(m[0], ' ');
  const rest = t.replace(w(`${DIPOLE}|${FIELD}|${CHARGES}|${OPPOSITE}|${LIKE}|${POSITIVE}|${NEGATIVE}|q ?_?[12] ?=?`), ' ');
  if (leaves(rest, AROUND).length || q.length > 2) return null;
  const [plus, minus, opposite, like] = [POSITIVE, NEGATIVE, OPPOSITE, LIKE].map((x) => has(said, x));
  const ok = (n: number) => n !== 0 && Math.abs(n) <= 20;
  if (q.length === 2) { const [a, b] = q.map((m) => Number(m[1])); return ok(a) && ok(b) && !(opposite && a * b > 0) && !(like && a * b < 0) ? { type: 'field', q1: a, q2: b } : null; }
  if (q.length === 1) { const n = Number(q[0][1]) * (minus && !plus && Number(q[0][1]) > 0 ? -1 : 1); return ok(n) && !opposite && !like ? { type: 'field', q1: n } : null; }
  if (opposite && like) return null;
  if (opposite || dipole || (plus && minus)) return like ? null : { type: 'field', q1: plus && minus && said.search(w(NEGATIVE)) < said.search(w(POSITIVE)) ? -1 : 1, q2: plus && minus && said.search(w(NEGATIVE)) < said.search(w(POSITIVE)) ? 1 : -1 };
  const two = like || has(said, 'φορτια|φορτιων|charges');
  // «δύο φορτίων», of which nothing is said: not ours to guess.
  if (two) return like || plus || minus ? { type: 'field', q1: minus ? -1 : 1, q2: minus ? -1 : 1 } : null;
  return { type: 'field', q1: minus ? -1 : 1 };
}

// ---------------------------------------------------------------- the same drawing, changed

const ASKS = w('κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|βαλε|φερε|θελω|τωρα|μπορεισ|αυτο|make|change|turn|show|put|set|it|this|now|into|be|ισ(?:η|ο|ον|α)|equal|τιμη|value|να ειναι|both|και τα|them|αντι|instead|δυο|two');

/** «κάνε τη γωνία 60», «βάλε γυαλί», «κάνε τα ομώνυμα», «κάνε το δεύτερο φορτίο −3». */
export function changedField(previous: RefractionSpec | FieldSpec, said: string): RefractionSpec | FieldSpec | null {
  let t = clean(said);
  const done = <T extends object>(next: T, ...known: RegExp[]) => (JSON.stringify(next) !== JSON.stringify(previous) && !/\d/.test(t) && !leaves(t.replace(/[=+-]/g, ' '), ASKS, ...known).length ? next : null);
  if (previous.type === 'refraction') {
    const next = { ...previous };
    const by = ANGLE.exec(t);
    if (by) { next.angle = Number(by[1] ?? by[2]); t = t.replace(by[0], ' '); }
    const swap = w(`(?:αντι|instead)(?: (?:για|of))?(?: (?:το|τον|the))? (${STUFF.map(([, x]) => x).join('|')})`).exec(t);
    if (swap) t = t.replace(swap[0], ' ');
    const old = swap ? STUFF.find(([, x]) => has(swap[1], x))![0] : null;
    const read = materials(t);
    if (!read) return null;
    // One material alone takes the place of the one named, or else of the one that is not air.
    const first = old !== null ? old === previous.n1 : previous.n1 > 1 && previous.n2 === 1;
    if (read.n1 === undefined && read.n2 !== undefined && first && !/\d/.test(t)) next.n1 = read.n2;
    else { if (read.n1 !== undefined) next.n1 = read.n1; if (read.n2 !== undefined) next.n2 = read.n2; }
    t = read.rest;
    if (next.n1 < 1 || next.n1 > 3 || next.n2 < 1 || next.n2 > 3 || next.n1 === next.n2 || next.angle > 89) return null;
    return done(next, LIGHT, w(BENDS));
  }
  t = signed(t);
  t = t.replace(w('τα 2|the 2|both 2'), ' ');
  const next: FieldSpec = { ...previous };
  const take = (source: string) => { const m = w(source).exec(t); if (m) t = t.replace(m[0], ' '); return m; };
  const Q = ' ?(?:=|ισον|ισο με|να ειναι|σε|to|be)? ?([-+]?\\d+(?:\\.\\d+)?)(?: ?μc)?';
  const one = take(`(?:(?:πρωτο|αριστερο|first|left)(?: (?:φορτιο|charge))?|q_?1)${Q}`), two = take(`(?:(?:δευτερο|δεξι|δεξιο|second|right)(?: (?:φορτιο|charge))?|q_?2)${Q}`);
  const alone = !one && !two && previous.q2 === undefined ? take(`(?:φορτιο|charge|q)${Q}`) : null;
  const sign = !one && !two && !alone && previous.q2 !== undefined ? take(`(πρωτο|αριστερο|first|left|δευτερο|δεξι|δεξιο|second|right)(?: (?:φορτιο|charge))? (${POSITIVE}|${NEGATIVE})`) : null;
  if (alone) next.q1 = Number(alone[1]);
  if (sign) { const which = /^(?:πρ|αρ|f|l)/.test(sign[1]) ? 'q1' : 'q2'; next[which] = (has(sign[2], NEGATIVE) ? -1 : 1) * Math.abs(previous[which]!); }
  if (one) next.q1 = Number(one[1]);
  if (two) next.q2 = Number(two[1]);
  if (!one && !two && !alone && !sign) {
    const size = Math.abs(previous.q1), pair = previous.q2 !== undefined;
    if (pair && take(OPPOSITE)) next.q2 = -Math.sign(previous.q1) * Math.abs(previous.q2!);
    else if (pair && take(LIKE)) next.q2 = Math.sign(previous.q1) * Math.abs(previous.q2!);
    else if (take(NEGATIVE)) { next.q1 = -size; if (pair) next.q2 = -Math.abs(previous.q2!); }
    else if (take(POSITIVE)) { next.q1 = size; if (pair) next.q2 = Math.abs(previous.q2!); }
  }
  return [next.q1, next.q2 ?? 1].every((n) => n !== 0 && Math.abs(n) <= 20) ? done(next, w(CHARGES)) : null;
}
