import type { MirrorSpec } from '../../shared/diagram/mirror';
import type { CircularSpec, PulleySpec } from '../../shared/diagram/motions';
import { FOCAL, OBJECT, RAYS, WITHIN } from './exactReaders';
import { clean, leaves } from './exactWords';

/**
 * «Σχεδίασε ένα κερί μπροστά σε επίπεδο καθρέφτη», «κοίλο κάτοπτρο με εστιακή απόσταση 10», «ομαλή κυκλική
 * κίνηση με ακτίνα 2», «τροχαλία με μάζες 3 και 5 κιλά»: read for certain or not at all.
 */
const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'gu');
const has = (t: string, source: string) => w(source).test(t);
const NUM = '(\\d+(?:\\.\\d+)?)';
const IS = '(?: ?(?:=|ισον|ιση με|ισο με|ισουται με|να ειναι|ειναι|σε|στα|στο|to|of|is|be|at))?';
const one = (t: string, source: string) => { const re = w(source), m = re.exec(t); return { m, t: m ? t.replace(m[0], ' ').replace(/\s+/g, ' ') : t }; };

// ---------------------------------------------------------------- mirrors

const MIRROR = 'κατοπτρ(?:ο|ου|α|ων)|καθρ[εε]φτ(?:ησ?|εσ|ων)|καθρεπτ(?:ησ?|εσ)|mirrors?';
const FLAT = 'επιπεδ(?:ο|ου|οσ|α)|ισι(?:ο|οσ)|plane|flat', HOLLOW = 'κοιλ(?:ο|ου|οσ|α)|συγκλιν(?:ον|οντοσ)|concave|converging', ROUND = 'κυρτ(?:ο|ου|οσ|α)|αποκλιν(?:ον|οντοσ)|convex|diverging';
const OBJECTS = w('κερι(?:ου)?|κερακι|βελοσ|βελακι|μολυβι(?:ου)?|λουλουδι(?:ου)?|σωμα(?:τοσ)?|candle|arrow|pencil|flower');
const CENTRE = '(?:στο|στου|at the) (?:κεντρο(?: καμπυλοτητασ)?|cent(?:re|er)(?: of curvature)?)', FOCUS = '(?:πανω )?(?:στην (?:κυρια )?εστια|(?:at|on) the foc(?:us|al point))';
const MORE = w('it|formed|created|produced|μπροστα|εμπροσ|in|front|σφαιρικ(?:ο|ου)|spherical|curved|ανακλαση(?:σ)?|ανακλ(?:αται|ωνται)|reflect(?:ion|s|ed|ing)?|φωσ|καμπυλοτητασ|placed|βρισκεται|στεκεται|standing|person|ισο|size');

/** The rest of the words with the mirror called what the lens reader calls its lens, so that distances read the same. */
const plainly = (t: string) => t.replace(OBJECTS, 'αντικειμενο').replace(w(`(?:${FLAT}|${HOLLOW}|${ROUND}|σφαιρικ(?:ο|ου)|spherical)`), ' ').replace(w('mirrors?'), 'lens').replace(w(MIRROR), 'φακο').replace(/\s+/g, ' ').trim();

export function mirrorFrom(t: string): MirrorSpec | null {
  if (!has(t, MIRROR)) return null;
  const kinds = ([['plane', FLAT], ['concave', HOLLOW], ['convex', ROUND]] as const).filter(([, s]) => has(t, s)).map(([k]) => k);
  if (kinds.length > 1) return null;
  let rest = plainly(t);
  const take = (source: string) => { const r = one(rest, source); rest = r.t; return r.m; };
  const focal = FOCAL.exec(rest); if (focal) rest = rest.replace(focal[0], ' ');
  const curve = focal ? null : take(`(?:ακτινα(?:σ)? καμπυλοτητασ|radius(?: of curvature)?)${IS} ${NUM}(?: ?(?:cm|εκατοστ(?:α|ων)))?`);
  const p = OBJECT.exec(rest); if (p) rest = rest.replace(p[0], ' ');
  const kind = kinds[0] ?? (focal || curve ? 'concave' : /σφαιρικ|spherical|curved/.test(t) ? null : 'plane');
  if (!kind || (kind === 'plane' && (focal || curve))) return null;
  const F = focal ? Number(focal[1]) : curve ? Number(curve[1]) / 2 : p && kind !== 'plane' ? Math.max(1, Math.round(Number(p[1]) / 3)) : 10;
  let P = p ? Number(p[1]) : kind === 'plane' ? 20 : kind === 'convex' ? 2 * F : 3 * F;
  if (!p && kind !== 'plane') {
    // Where it stands, said without a number.
    if (take(`(?:αναμεσα|μεταξυ|between) [^,]*?(?:κεντρο(?:υ)?|cent(?:re|er))(?: [^,]*?(?:εστια(?:σ)?|focus))?|(?:αναμεσα|μεταξυ|between) [^,]*?(?:εστια(?:σ)?|focus) (?:και|and) [^,]*?(?:κεντρο(?:υ)?|cent(?:re|er))`)) P = 1.5 * F;
    else if (take(WITHIN)) P = 0.6 * F;
    else if (take(CENTRE)) P = 2 * F;
    else if (take(FOCUS)) P = F;
  }
  if (/\d/.test(rest) || leaves(rest.replace(/φακο|lens/g, ' '), RAYS, MORE).length) return null;
  return F >= 1 && F <= 100 && P >= 1 && P <= 200 ? { type: 'mirror', kind, f: Math.round(F * 10) / 10, p: Math.round(P * 10) / 10 } : null;
}

// ---------------------------------------------------------------- the body on a circle

const METRES = '(?: ?(?:m|μετρ(?:α|ο|ων)|met(?:re|er)s?))?', SPEED = '(?: ?(?:m ?\\/ ?s|m s|(?:μετρ(?:α|ο|ων)|met(?:re|er)s?) (?:ανα|το|per|a) (?:δευτερολεπτο|second)))?', KILOS = '(?: ?(?:kg|κιλ(?:α|ο|ου|ων)|χιλιογραμμ(?:α|ων)|kilo(?:s|grams?)?))?';
const RADIUS = `(?:ακτινα(?:σ)?|radius|r)${IS} ?${NUM}${METRES}`, FAST = `(?:(?:γραμμικη )?ταχυτητα(?:σ)?|(?:linear )?(?:speed|velocity)|υ|v)${IS} ?${NUM}${SPEED}`, MASS = `(?:μαζα(?:σ)?|mass|m)${IS} ?${NUM}${KILOS}`;
const FORCE = '(?:κεντρομολ(?:ο|οσ|ου|η)|centripetal) (?:δυναμη(?:σ)?|force)|δυναμ(?:η|ησ|εισ)|forces?';
const TURNS = w('ομαλη(?:σ)?|κυκλικη(?:σ)?|κινηση(?:σ)?|uniform|circular|motion|κεντρομολ(?:ο|οσ|ου|η)|centripetal|επιταχυνση(?:σ)?|acceleration|(?:γραμμικη(?:σ)? )?ταχυτητα(?:σ)?|(?:linear )?(?:velocity|speed)|διανυσμα(?:τα)?|vectors?|βελ(?:οσ|η)|arrows?|σωμα(?:τοσ)?|body|object|αντικειμεν(?:ο|ου)|κυκλ(?:ο|ου)|circle|κινειται|moving|moves|κανει|its|σφαιρα|μπαλα|ball|υλικου|υλικο|σημειου|σημειο|particle|τοξα|δυναμη(?:σ)?|force');

export function circularFrom(t: string): CircularSpec | null {
  if (!has(t, 'κυκλικη(?:σ)? κινηση(?:σ)?|circular motion|κεντρομολ(?:ο|οσ|ου|η)|centripetal') && !(has(t, 'κυκλο|circle') && has(t, 'ταχυτητα|velocity') && has(t, 'επιταχυνση|acceleration'))) return null;
  let rest = t;
  const value = (source: string) => { const r = one(rest, source); rest = r.t; return r.m ? Number(r.m[1]) : null; };
  const r = value(RADIUS), v = value(FAST);
  let m = value(MASS) ?? value(`${NUM} ?(?:kg|κιλ(?:α|ων)|kilos?)`);
  if (m === null && has(rest, FORCE)) m = 1;
  if (/\d/.test(rest) || leaves(rest, TURNS).length) return null;
  const ok = (n: number | null) => n === null || (n >= 0.1 && n <= 1000);
  return ok(r) && ok(v) && ok(m) ? { type: 'circular', r: r ?? 2, v: v ?? 4, ...(m === null ? {} : { m }) } : null;
}

// ---------------------------------------------------------------- the pulley

const PULLEY = 'τροχαλι(?:α|ασ|εσ)|pulleys?|atwood(?:\'?s)?', TABLE = 'τραπεζι(?:ου)?|table|desk|tabletop', HANGS = 'κρεμ(?:εται|ονται|ασμεν(?:ο|α|εσ)|αμεν(?:ο|α|εσ))|hang(?:s|ing)?|suspended';
const BODIES = 'σωμα(?:τα|τοσ|των)?|μαζ(?:α|εσ|ασ|ων)|βαρ(?:οσ|η)|κιβωτι(?:ο|α)|κουτι(?:α)?|κυβ(?:οσ?|οι|ουσ)|mass(?:es)?|bod(?:y|ies)|blocks?|weights?|box(?:es)?|objects?';
const ROPE = w(`${PULLEY}|${TABLE}|${HANGS}|${BODIES}|machine|μηχανη|ακινητη|σταθερη|fixed|simple|απλη|ιδανικη|ideal|light|αβαρη(?:σ|ια)?|διαφορετικ(?:α|εσ|ων)|ανισ(?:α|εσ)|different|unequal|equal|ισ(?:α|εσ|ων)|ιδι(?:α|εσ)|same|δεμεν(?:α|ο|εσ)|συνδεδεμεν(?:α|ο|εσ)|connected|tied|joined|linked|attached|νημα(?:τοσ)?|σχοινι(?:ου)?|string|rope|cord|over|περναει|περνα|μεσω|through|via|λειο|smooth|frictionless|οριζοντιο|horizontal|πανω|αλλο|ενα|other|another|one|που|which|down|κατω|side|sides|πλευρα|πλευρεσ|δυναμεισ|forces|τασ(?:η|εισ)|tension|επιταχυνση|acceleration|βαρη|kg|κιλα`);

/** The two masses in the order they were said; null when there is one, or more than two. */
function masses(t: string): { m: [number, number] | null; rest: string; count: number } {
  let rest = t.replace(/(?<!\p{L})(?:ενοσ|ενα|one)(?= (?:κιλ|kilo|kg))/gu, '1').replace(/(?<![\p{L}\d])(?:m|μ)_?[12] ?=? ?(?=\d)/gu, ' ').replace(/(?<![\p{L}\d])(?:m|μ)_?[12](?![\p{L}\d])/gu, ' ').replace(new RegExp(`(?<![\\d.])2 (?=(?:\\p{L}+ )?(?:${BODIES})(?!\\p{L}))`, 'gu'), ' ');
  const found = [...rest.matchAll(new RegExp(`(?<![\\d.])${NUM}${KILOS}(?![\\p{L}\\d])`, 'gu'))];
  for (const f of found) rest = rest.replace(f[0], ' ');
  return { m: found.length === 2 ? [Number(found[0][1]), Number(found[1][1])] : null, rest, count: found.length };
}
const heavy = (m: number) => m >= 0.1 && m <= 100;

export function pulleyFrom(t: string): PulleySpec | null {
  const table = has(t, TABLE), hangs = has(t, HANGS);
  if (!has(t, PULLEY) && !(table && hangs)) return null;
  const pair = new RegExp(`(?<![\\d.])2 (?:\\p{L}+ )?(?:${BODIES})(?!\\p{L})|atwood`, 'u').test(t) || has(t, 'σωματα|μαζεσ|βαρη|κιβωτια|masses|bodies|blocks|weights');
  const { m, rest, count } = masses(t);
  if ((count && !m) || (!m && !pair && !(table && hangs)) || leaves(rest.replace(/=/g, ' '), ROPE).length) return null;
  let [m1, m2] = m ?? (has(t, 'ισ(?:α|εσ|ων)|ιδι(?:α|εσ)|equal|same') ? [2, 2] : [3, 2]);
  // The first is the one on the table, whichever was said first.
  if (table && m && t.search(w(HANGS)) >= 0 && t.search(w(HANGS)) < t.search(w(TABLE))) [m1, m2] = [m2, m1];
  return heavy(m1) && heavy(m2) ? { type: 'pulley', kind: table ? 'table' : 'hanging', m1, m2 } : null;
}

// ---------------------------------------------------------------- the same drawing, changed

const ASKS = w('κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|βαλε|φερε|πηγαινε|μετακινησε|θελω|τωρα|μπορεισ|αυτο|make|change|turn|show|put|set|move|it|this|now|into|be|ισ(?:η|ο|ον|α|εσ)|equal|τιμη|value|και|also|too|number|κατοπτρο|καθρεφτη(?:σ)?|mirror|φακο|lens|τουσ');

/** «κάνε το κυρτό», «βάλε το κερί στην εστία», «κάνε την ταχύτητα 6», «κάνε τη δεύτερη μάζα 5 κιλά». */
export function changedPhysics(previous: MirrorSpec | CircularSpec | PulleySpec, said: string): MirrorSpec | CircularSpec | PulleySpec | null {
  let t = clean(said);
  const take = (source: string) => { const r = one(t, source); t = r.t; return r.m; };
  const value = (source: string) => { const m = take(source); return m ? Number(m[1]) : null; };
  const done = <T extends object>(next: T, ...known: RegExp[]) => (JSON.stringify(next) !== JSON.stringify(previous) && !/\d/.test(t) && !leaves(t.replace(/=/g, ' '), ASKS, ...known).length ? next : null);
  if (previous.type === 'mirror') {
    const next = { ...previous };
    const kinds = ([['plane', FLAT], ['concave', HOLLOW], ['convex', ROUND]] as const).filter(([, s]) => take(s)).map(([k]) => k);
    if (kinds.length > 1) return null;
    if (kinds[0]) next.kind = kinds[0];
    t = plainly(t);
    const f = FOCAL.exec(t); if (f) { next.f = Number(f[1]); t = t.replace(f[0], ' '); }
    const p = OBJECT.exec(t); if (p) { next.p = Number(p[1]); t = t.replace(p[0], ' '); }
    else if (next.kind !== 'plane') { if (take(CENTRE)) next.p = 2 * next.f; else if (take(FOCUS)) next.p = next.f; }
    if (next.kind === 'plane' && f) return null;
    return next.f >= 1 && next.f <= 100 && next.p >= 1 && next.p <= 200 ? done(next, w('αντικειμενο|object')) : null;
  }
  if (previous.type === 'circular') {
    const next = { ...previous };
    next.r = value(RADIUS) ?? next.r;
    next.v = value(FAST) ?? next.v;
    const m = value(MASS) ?? (take(FORCE) ? previous.m ?? 1 : null);
    if (m !== null) next.m = m;
    return [next.r, next.v, next.m ?? 1].every((n) => n >= 0.1 && n <= 1000) ? done(next, w('κεντρομολ(?:ο|οσ|ου|η)|centripetal')) : null;
  }
  const next = { ...previous };
  if (previous.kind === 'hanging' && take(`(?:(?:πανω )?(?:σε|στο|on) (?:(?:ενα|a|the) )?(?:λειο |smooth )?)(?:${TABLE})`)) next.kind = 'table';
  const first = '(?:(?:πρωτ(?:η|ο|ου)|first)(?: (?:μαζα|σωμα|mass|body|block))?|(?:μαζα|σωμα|mass|body) 1|(?:m|μ)_?1)', second = '(?:(?:δευτερ(?:η|ο|ου)|second)(?: (?:μαζα|σωμα|mass|body|block))?|(?:μαζα|σωμα|mass|body) 2|(?:m|μ)_?2)';
  next.m1 = value(`${first}${IS} ?${NUM}${KILOS}`) ?? next.m1;
  next.m2 = value(`${second}${IS} ?${NUM}${KILOS}`) ?? next.m2;
  const both = take(`(?:μαζεσ|masses)${IS} ?${NUM}${KILOS} (?:και|and) ${NUM}${KILOS}`);
  if (both) [next.m1, next.m2] = [Number(both[1]), Number(both[2])];
  else if (take('(?:μαζεσ|masses) (?:να ειναι )?(?:ισεσ|ιδιεσ|equal|the same)|(?:ισεσ|ιδιεσ|equal) (?:τισ |οι |the )?(?:μαζεσ|masses)')) next.m2 = next.m1;
  return heavy(next.m1) && heavy(next.m2) ? done(next, w('σωμα|ενα|one|body')) : null;
}
