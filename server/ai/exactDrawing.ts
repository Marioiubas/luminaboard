import { foldGreek } from './voiceRulesEl';
import { figureNumbers } from '../../shared/diagram/figures';
import { ATOMS, SMALL_FORMULAS, chainIsPossible, commonCharge, type AtomSpec, type Bond, type ExactSpec, type Group, type MoleculeSpec, type UnitCircleSpec, type VectorsSpec } from '../../shared/diagram/exact';
import { chanceTreeFrom, changedMore, conicFrom, lensFrom } from './exactReaders';
import { changedPhysics, circularFrom, mirrorFrom, pulleyFrom } from './exactPhysics';
import { changedField, fieldFrom, refractionFrom } from './exactFields';
import { changedFigure, figureFrom } from './exactShapes';
import { changedModel, modelFrom } from './exactModels';
import { changedStats, statsFrom } from './exactStats';
import { changedNodes, nodesFrom } from './exactNodes';
import { changedTriangle, triangleFrom } from './exactTriangle';
import { VERB, clean, leaves } from './exactWords';

/**
 * «Σχεδίασε το άτομο του νατρίου», «τον συντακτικό τύπο της 2-προπανόλης», "the resultant of a 3 N and
 * a 4 N force at right angles", «τον τριγωνομετρικό κύκλο στις 150 μοίρες»: read here word by word and
 * drawn by the app. One word that asks for something else, and the AI gets the sentence instead.
 */

// ---------------------------------------------------------------- atoms

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
/** «νάτριο», «νατρίου», "sodium": the name in any case. */
const NAMES: Array<[RegExp, number]> = ATOMS.flatMap(([, el, en], i): Array<[RegExp, number]> => {
  const g = fold(el).replace(/(?:ο|ασ|οσ)$/, '');
  const more = i + 1 === 16 ? '|sulphur|θειαφι' : i + 1 === 13 ? '|aluminum|αλουμινιο' : i + 1 === 18 ? '|αργον' : i + 1 === 36 ? '|κρυπτον' : i + 1 === 10 ? '|νεον' : i + 1 === 30 ? '|τσινκο' : i + 1 === 17 ? '|chloride' : i + 1 === 9 ? '|fluoride' : i + 1 === 35 ? '|bromide' : i + 1 === 8 ? '|oxide' : '';
  return [[new RegExp(`(?<!\\p{L})(?:${g}(?:ο|ου|α|ασ|οσ|ων)|${fold(en)}${more})(?!\\p{L})`, 'gu'), i + 1]];
});
/** The one element these words name; null for none or for more than one. */
export function elementIn(t: string): { z: number; rest: string } | null {
  const found = NAMES.filter(([re]) => { re.lastIndex = 0; const hit = re.test(t); re.lastIndex = 0; return hit; });
  return found.length === 1 ? { z: found[0][1], rest: t.replace(found[0][0], ' ') } : null;
}
const ATOM_WORD = /(?<!\p{L})(?:ατομ(?:ο|ου|α|ων)|atoms?|(?:ηλεκτρονι(?:ακη|ακησ|α|ων)|κατανομη(?:σ)?|ηλεκτρονιων|στιβαδ(?:α|ασ|εσ|ων)|electron(?:s|ic)?|shells?|configurations?|arrangement|bohr|μοντελο|model))(?!\p{L})/gu;
const ION_WORD = /(?<!\p{L})(?:(?:κατ|αν)?ιον(?:τοσ|τα|των|τοσ)?|ions?|cations?|anions?)(?!\p{L})/gu;
const Z_WORD = /(?:με |του |with |of )?(?:ατομικο(?:σ|υ)? αριθμο(?:σ|υ)?|atomic number|\bz\b)\s*(?:=|ισο(?:ν|σ)?(?: με)?|of|equals?)?\s*(\d{1,2})(?!\d)/;

function atomFrom(t: string): AtomSpec | null {
  const ion = ION_WORD.test(t);
  ION_WORD.lastIndex = 0;
  const atom = ATOM_WORD.test(t);
  ATOM_WORD.lastIndex = 0;
  if (!ion && !atom) return null;
  const byNumber = Z_WORD.exec(t);
  const found: Array<{ at: number; z: number }> = [];
  let rest = t;
  for (const [re, z] of NAMES) for (const m of t.matchAll(re)) { found.push({ at: m.index, z }); rest = rest.replace(m[0], ' '); }
  if (byNumber) { const z = Number(byNumber[1]); if (z < 1 || z > 36) return null; found.push({ at: byNumber.index, z }); rest = rest.replace(byNumber[0], ' '); }
  if (!found.length || found.length > 3) return null;
  if (leaves(rest, ATOM_WORD, ION_WORD, /(?<!\p{L})(?:στοιχει(?:ο|ου|ων|α)|elements?|ουδετερο(?:υ)?|neutral|k|l|m|n)(?!\p{L})/gu).length) return null;
  // «το άτομο και το ιόν του νατρίου»: both of them, side by side.
  if (ion && atom && !/ηλεκτρον|κατανομ|στιβαδ|electron|shell|config|arrange|model|μοντελ/.test(t) && found.length > 1) return null;
  const all = found.sort((a, b) => a.at - b.at).map((f) => f.z);
  if (!ion) return { type: 'atom', atoms: all.map((z) => ({ z })) };
  const ions = all.map((z) => ({ z, charge: commonCharge(z) }));
  if (ions.some((x) => x.charge === null) || (/κατιον|cation/.test(t) && ions.some((x) => x.charge! < 0)) || (/ανιον|anion/.test(t) && ions.some((x) => x.charge! > 0))) return null;
  const both = /(?<!\p{L})(?:ατομο|atom)(?!\p{L})/u.test(t) && all.length === 1;
  return { type: 'atom', atoms: [...(both ? [{ z: all[0] }] : []), ...ions.map((x) => ({ z: x.z, charge: x.charge! }))] };
}

// ---------------------------------------------------------------- molecules

const SMALL: Array<[RegExp, string, boolean]> = [
  // The last one: also the name of an element or of something else, so «μόριο» must be said.
  [/(?<!\p{L})(?:νερ(?:ο|ου)|water|h2o)(?!\p{L})/u, 'H2O', false], [/διοξειδι(?:ο|ου) του ανθρακα|carbon dioxide|(?<!\p{L})co2(?!\p{L})/u, 'CO2', false],
  [/(?<!\p{L})(?:αμμωνια(?:σ)?|ammonia|nh3)(?!\p{L})/u, 'NH3', false], [/(?<!\p{L})(?:υδροχλωρι(?:ο|ου)|hydrogen chloride|hcl)(?!\p{L})/u, 'HCl', false],
  [/(?<!\p{L})(?:οξυγον(?:ο|ου)|oxygen|o2)(?!\p{L})/u, 'O2', true], [/(?<!\p{L})(?:αζωτ(?:ο|ου)|nitrogen|n2)(?!\p{L})/u, 'N2', true],
  [/(?<!\p{L})(?:υδρογον(?:ο|ου)|hydrogen|h2)(?!\p{L})/u, 'H2', true], [/(?<!\p{L})(?:χλωρι(?:ο|ου)|chlorine|cl2)(?!\p{L})/u, 'Cl2', true], [/(?<!\p{L})(?:φθορι(?:ο|ου)|fluorine|f2)(?!\p{L})/u, 'F2', true],
];
const MOLECULE_WORD = /(?<!\p{L})(?:μορι(?:ο|ου|α)|molecules?|(?:συντακτικ|ηλεκτρονιακ|στερεοχημικ|μοριακ|χημικ)(?:ο|οσ|ου|ουσ|η|ησ)|τυπ(?:ο|οσ|ου)|lewis|structur(?:e|al)|formula|ενωσ(?:η|ησ|εωσ)|compound|οργανικ(?:η|ησ)|organic|αλυσιδα|δεσμοι|δεσμουσ|bonds|chemical)(?!\p{L})/gu;
const FULL = /(?<!\p{L})(?:αναλυτικ(?:ο|οσ|α)|(?:ολα|ολουσ) (?:τα|τουσ) (?:ατομα|δεσμουσ|υδρογονα)|(?:all|every)(?: (?:the|its))? (?:atoms?|bonds?|hydrogens?)|full|expanded|in full|detailed)(?!\p{L})/gu;
const BRIEF = /(?<!\p{L})(?:συνεπτυγμεν(?:ο|οσ|α)|συντομ(?:ο|οσ|α)|condensed|short)(?!\p{L})/gu;

const EVERYDAY: Array<[RegExp, string]> = [
  [/αιθυλενι(?:ο|ου)|ethylene/, 'αιθενιο'], [/ακετυλενι(?:ο|ου)|acetylene/, 'αιθινιο'], [/προπυλενι(?:ο|ου)|propylene/, 'προπενιο'], [/ακετονη(?:σ)?|acetone/, '2-προπανονη'],
  [/οξικ(?:ο|ου) οξ(?:υ|εοσ)|acetic acid/, 'αιθανικο οξυ'], [/(?:φορμικ|μυρμηκικ)(?:ο|ου) οξ(?:υ|εοσ)|formic acid/, 'μεθανικο οξυ'], [/φορμαλδευδη(?:σ)?|formaldehyde/, 'μεθαναλη'], [/ακεταλδευδη(?:σ)?|acetaldehyde/, 'αιθαναλη'],
  [/οινοπνευμα(?:τοσ)?|αιθυλικη(?:σ)? αλκοολη(?:σ)?|ethyl alcohol/, 'αιθανολη'], [/μεθυλικη(?:σ)? αλκοολη(?:σ)?|methyl alcohol/, 'μεθανολη'], [/ισοβουτανι(?:ο|ου)|isobutane/, 'μεθυλοπροπανιο'],
  [/χλωροφορμι(?:ο|ου)|chloroform/, 'τριχλωρομεθανιο'],
];
const STEMS: Record<string, number> = { μεθ: 1, αιθ: 2, προπ: 3, βουτ: 4, πεντ: 5, εξ: 6, επτ: 7, εφτ: 7, οκτ: 8, meth: 1, eth: 2, prop: 3, but: 4, pent: 5, hex: 6, hept: 7, oct: 8 };
const SIDE: Record<string, Group> = { μεθυλο: 'methyl', μεθυλ: 'methyl', αιθυλο: 'ethyl', αιθυλ: 'ethyl', φθορο: 'F', χλωρο: 'Cl', βρωμο: 'Br', ιωδο: 'I', methyl: 'methyl', ethyl: 'ethyl', fluoro: 'F', chloro: 'Cl', bromo: 'Br', iodo: 'I', υδροξυ: 'OH', hydroxy: 'OH' };
const MULTI: Record<string, number> = { δι: 2, τρι: 3, τετρα: 4, di: 2, tri: 3, tetra: 4 };
const AT = '(?:\\d(?:[ ,.]*\\d)*[ -]*)';
const NAME = new RegExp(
  `(?<![\\p{L}\\d])((?:${AT}?(?:${Object.keys(MULTI).join('|')})?(?:${Object.keys(SIDE).join('|')})[ -]*)*)(${AT})?(${Object.keys(STEMS).join('|')})(?:` +
  `(?:[αa]?[ -]+(${AT}))?(αν|εν|ιν|α?διεν|an|en|yn|a?dien)[ -]*(${AT})?(ικου? οξ(?:υ|εοσ)|ολη|ολησ|αλη|αλησ|ονη|ονησ|ιου?|oic acid|ol|al|one|e))(?!\\p{L})`, 'u');
const digits = (s: string | undefined) => (s?.match(/\d/g) ?? []).map(Number);

/** The chain of carbons a systematic name spells: «3-μεθυλο-2-πεντανόλη». */
export function chainFrom(name: string): { chain: NonNullable<MoleculeSpec['chain']>; said: string } | null {
  let t = name;
  for (const [re, systematic] of EVERYDAY) { const m = new RegExp(`(?<!\\p{L})(?:${re.source})(?!\\p{L})`, 'u').exec(t); if (m) { const c = chainFrom(systematic); return c && { ...c, said: m[0] }; } }
  t = t.replace(/η\s*υδροξ/g, 'υδροξ');
  const m = NAME.exec(t);
  if (!m) return null;
  const [said, sides, before, stem, inside, bondWord, between, end] = m;
  const n = STEMS[stem];
  const groups: Array<{ at: number; group: Group }> = [];
  const oneByOne = new RegExp(`(${AT})?(${Object.keys(MULTI).join('|')})?(${Object.keys(SIDE).join('|')})`, 'gu');
  for (const s of (sides ?? '').matchAll(oneByOne)) {
    const at = digits(s[1]), times = MULTI[s[2] ?? ''] ?? 1, group = SIDE[s[3]];
    // «μεθυλοπροπάνιο» can only be one thing; «τριχλωρομεθάνιο» too.
    const only = group === 'methyl' && n <= 4 && n > 2 ? 2 : n <= 2 ? 1 : null;
    const places = at.length ? at : only ? Array<number>(times).fill(only) : [];
    if (places.length !== times) return null;
    for (const p of places) groups.push({ at: p, group });
  }
  const at = [...digits(before), ...digits(inside), ...digits(between)];
  const bonds: Bond[] = Array.from({ length: n - 1 }, () => 1);
  const order: Bond = /ιν|yn/.test(bondWord) ? 3 : /εν|en/.test(bondWord) ? 2 : 1;
  const kind = /^ικ|oic/.test(end) ? 'acid' : /^αλ|^al/.test(end) ? 'aldehyde' : /^ον|^one/.test(end) ? 'ketone' : /^ολ|^ol/.test(end) ? 'alcohol' : 'plain';
  // An ending on a chain that already has a double bond needs two places to be told apart.
  if (order > 1 && kind !== 'plain') return null;
  const diene = /διεν|dien/.test(bondWord);
  if (order > 1) {
    const places = at.length ? at : diene ? (n === 3 ? [1, 2] : n === 4 ? [1, 3] : []) : [1];
    if (places.length !== (diene ? 2 : 1) || places.some((p) => p < 1 || p >= n)) return null;
    for (const p of places) bonds[p - 1] = order;
  } else if (kind === 'alcohol') groups.push({ at: at[0] ?? 1, group: 'OH' });
  else if (kind === 'ketone') { const p = at[0] ?? (n <= 4 ? 2 : 0); if (p < 2 || p >= n) return null; groups.push({ at: p, group: 'O' }); }
  else if (kind === 'aldehyde') groups.push({ at: 1, group: 'O' });
  else if (kind === 'acid') groups.push({ at: 1, group: 'O' }, { at: 1, group: 'OH' });
  if ((kind === 'acid' || kind === 'aldehyde' || (kind === 'plain' && order === 1)) && at.length) return null;
  if (at.length > 1 && !diene) return null;
  const chain = { n, bonds, groups };
  return chainIsPossible(chain) ? { chain, said } : null;
}

function moleculeFrom(t: string): MoleculeSpec | null {
  const said = MOLECULE_WORD.test(t);
  MOLECULE_WORD.lastIndex = 0;
  const known = [FULL, BRIEF, MOLECULE_WORD, /(?<!\p{L})(?:δεσμο(?:υσ)?|ζευγη|ηλεκτρονι(?:α|ων)|electrons?|pairs?|lone|χημεια(?:σ)?)(?!\p{L})/gu];
  for (const [re, small, needsWord] of SMALL) {
    const m = re.exec(t);
    if (m && SMALL_FORMULAS.includes(small) && (said || !needsWord || /\d/.test(m[0])) && !leaves(t.replace(m[0], ' '), ...known).length) return said || !/^(?:νερ|water)/.test(m[0]) ? { type: 'molecule', small } : null;
  }
  const c = chainFrom(t);
  if (!c || leaves(t.replace(c.said, ' '), ...known).length) return null;
  const full = FULL.test(t) ? true : BRIEF.test(t) ? false : undefined;
  FULL.lastIndex = BRIEF.lastIndex = 0;
  return { type: 'molecule', chain: c.chain, ...(full === undefined ? {} : { full }) };
}

// ---------------------------------------------------------------- vectors

const NUM = '(\\d+(?:\\.\\d+)?)';
const DEGREES = new RegExp(`${NUM} ?(?:μοιρ(?:εσ|ων|α)|°|degrees?)`);
const THINGS = /(?<!\p{L})(?:δυναμ(?:η|ησ|εισ|εων)|forces?|διανυσμα(?:τα|τοσ|των)?|διανυσματων|vectors?|ταχυτητ(?:α|ασ|εσ|ων)|velocit(?:y|ies))(?!\p{L})/gu;
const SUM = /(?<!\p{L})(?:συνισταμεν(?:η|ησ)|resultant|αθροισμα(?:τοσ)?|sum|προσθε(?:σε|σεισ|στε)|προσθεση|add(?:ition)?|συνθεση|συνολικη|net|βρεσ|find|κανονα(?:σ)?|παραλληλογραμμου|parallelogram|rule)(?!\p{L})/gu;
const PARTS = /(?<!\p{L})(?:αναλυ(?:σε|σεισ|ση|σησ|στε)|συνιστωσ(?:α|εσ|ων)|components?|resolve|break|split|into|αξονεσ|αξονων|axes)(?!\p{L})/gu;
const TOLD = /(?<!\p{L})(?:μετρ(?:ο|α|ου|ων)|μεγεθ(?:οσ|η)|γωνι(?:α|εσ|ασ)|μεταξυ|αναμεσα|σχηματιζουν|σχηματιζει|τουσ|τησ|οριζοντι(?:α|ο|ου)|αξονα|xx?'?|angles?|between|them|size|magnitudes?|horizontal|make|making|newtons?|νιουτον|νευτων|n|m s|m\/s|μετρα (?:ανα|το) δευτερολεπτο|καθετ(?:εσ|ων|α|η|ουσ)|perpendicular|right|ορθη|ομορροπ(?:εσ|ων|α)|same direction|αντιρροπ(?:εσ|ων|α)|αντιθετ(?:εσ|ων|α)|opposite|directions?|each other)(?!\p{L})/gu;

function vectorsFrom(t: string): VectorsSpec | null {
  const has = (re: RegExp) => { re.lastIndex = 0; const ok = re.test(t); re.lastIndex = 0; return ok; };
  if (!has(THINGS) && !/κανονα\S* του παραλληλογραμμου|parallelogram rule/.test(t)) return null;
  const parts = has(PARTS), sum = has(SUM);
  if (parts === sum) return null;
  // «F1=3N και F2=4N»: the sizes, without their names.
  let rest = t.replace(/(?<![\p{L}\d])(?:f|φ|υ|v|u|a|b|α|β)_?[12]? ?= ?(?=\d)/gu, ' ').replace(/(\d) ?n(?!\p{L})/gu, '$1 n').replace(/(?<![\d.])2 (?=δυναμ|διανυσμ|ταχυτητ|forces|vectors|velocit|καθετ|perpend|αντιρροπ|ομορροπ|αντιθετ|opposite|equal)/g, ' ');
  const by = DEGREES.exec(rest);
  if (by) rest = rest.replace(by[0], ' ');
  const angle = by ? Number(by[1]) : parts ? null : /καθετ|perpendicular|right angle|ορθη/.test(t) ? 90 : /ομορροπ|same direction/.test(t) ? 0 : /αντιρροπ|αντιθετ|opposite/.test(t) ? 180 : null;
  const sizes = [...rest.matchAll(new RegExp(`(?<![\\d.])${NUM}`, 'g'))].map((m) => Number(m[1]));
  if (leaves(rest.replace(/\d+(?:\.\d+)?/g, ' '), THINGS, SUM, PARTS, TOLD).length) return null;
  const of = /δυναμ|force/.test(t) ? 'force' : /ταχυτητ|velocit/.test(t) ? 'velocity' : 'vector';
  if (sizes.some((n) => n <= 0 || n > 1000) || (angle !== null && angle > (parts ? 90 : 180))) return null;
  if (parts) return sizes.length <= 1 ? { type: 'vectors', mode: 'parts', of, a: sizes[0] ?? 10, b: 0, angle: angle ?? 30 } : null;
  if (sizes.length !== 0 && sizes.length !== 2) return null;
  return { type: 'vectors', mode: 'sum', of, a: sizes[0] ?? 3, b: sizes[1] ?? 4, angle: angle ?? 60 };
}

// ---------------------------------------------------------------- the trigonometric circle

const CIRCLE = /τριγωνομετρικ(?:οσ?|ου) κυκλ(?:οσ?|ου)|(?:unit|trigonometric|trig) circle/;

function circleFrom(t: string): UnitCircleSpec | null {
  const m = CIRCLE.exec(t);
  if (!m) return null;
  let rest = t.replace(m[0], ' ');
  let angle = 60;
  const deg = /(μειον |minus |[-−])?(\d+(?:\.\d+)?) ?(?:μοιρ(?:εσ|ων|α)|°|degrees?)/.exec(rest) ?? /(?:γωνια|angle|θ ?=?) (μειον |minus |[-−])?(\d+(?:\.\d+)?)(?! ?π)/.exec(rest);
  const pi = /(\d+)? ?(?:π|pi) ?(?:\/|προσ|δια|over) ?(\d+)/.exec(rest);
  if (pi) { angle = ((Number(pi[1] ?? 1) * 180) / Number(pi[2])) % 360; rest = rest.replace(pi[0], ' '); }
  else if (deg) { angle = (((deg[1] ? -1 : 1) * Number(deg[2])) % 360 + 360) % 360; rest = rest.replace(deg[0], ' '); }
  if (!Number.isFinite(angle) || leaves(rest, /(?<!\p{L})(?:γωνια(?:σ|ν)?|angles?|ημιτον(?:ο|ου)|συνημιτον(?:ο|ου)|sine?|cosine?|rad|ακτινια|degrees)(?!\p{L})/gu).length) return null;
  return { type: 'unitcircle', angle: Math.round(angle * 10) / 10 };
}

const WHO = '(?: (?:για )?(?:να )?(?:τα |τισ |το )?(?:συμπληρωσουν|συμπληρωνουν|συμπληρωσει|γραψουν|βρουν)?(?: (?:τα παιδια|οι μαθητεσ|η ταξη|αυτοι))?| for (?:the )?(?:class|students|kids|them)(?: to (?:fill in|complete|label))?| to (?:fill in|label))?';
const NO_NAMES = new RegExp(
  `(?<!\\p{L})(?:και )?(?:(?:χωρισ|διχωσ) (?:τα |τισ )?(?:ονοματα|ονομασιεσ|ετικετεσ)|με (?:τα |τισ )?(?:ονοματα |ετικετεσ )?(?:κρυμμεν(?:α|εσ)|κρυφ(?:α|εσ))(?: (?:τα |τισ )?(?:ονοματα|ετικετεσ|ονομασιεσ))?|με αριθμουσ αντι για (?:τα )?ονοματα|με κενα (?:για τα ονοματα|στα ονοματα|αντι για (?:τα )?ονοματα|για)|(?:with no|without(?: the| any)?) (?:names|labels)|with (?:the )?(?:names|labels) hidden|with hidden (?:names|labels)|with blanks|with numbers instead of (?:the )?(?:names|labels))${WHO}(?!\\p{L})|(?<!\\p{L})unlabell?ed(?!\\p{L})`,
  'u'
);
/** «… χωρίς ονόματα», «με κενά για να συμπληρώσουν», "without labels": the drawing comes with numbers in the place of its names. */
export const wantsNoNames = (text: string): boolean => NO_NAMES.test(foldGreek(text));
/** What is to be drawn, without those words. Folding keeps the length. */
const nameless = (text: string): string => { const folded = foldGreek(text), m = folded.length === text.length ? NO_NAMES.exec(folded) : null; return m ? `${text.slice(0, m.index)}${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() : text; };

/** The exact drawing these words ask for, without its verb or with it; null when it is anything else. */
export function exactDrawing(raw: string): ExactSpec | null {
  // «Σχεδίασε και έναν κύβο με ακμή 3 δίπλα»: a new one finds its own free place, so where it goes says nothing about it.
  const said = nameless(raw).trim().replace(/\s+(?:δίπλα|διπλα|beside it|next to it)(?:\s+(?:του|της))?\s*[.!;?]?$/iu, '').replace(/^(\p{L}+\s+)?(?:και|also)\s+(?=(?:έναν?|μί?ια?|μια|τον|την?|το|τους|τις|τα|an?|the)\s)/iu, '$1');
  const t = clean(said).replace(VERB, '').replace(/(?: (?:στον πινακα|στη διαφανεια|on the board|on the slide))+$/, '');
  const numbers = statsFrom(said) ?? nodesFrom(said);
  if (numbers) return numbers;
  if (!t || t.split(' ').length > 26) return null;
  return triangleFrom(said) ?? conicFrom(said) ?? chanceTreeFrom(t) ?? lensFrom(t) ?? mirrorFrom(t) ?? pulleyFrom(t) ?? circularFrom(t) ?? refractionFrom(t) ?? fieldFrom(t) ?? modelFrom(t) ?? figureFrom(t) ?? circleFrom(t) ?? vectorsFrom(t) ?? atomFrom(t) ?? moleculeFrom(t);
}

/** «Σχεδίασε …», «γράψε τον συντακτικό τύπο …» at once: with a verb, as a whole command. */
export const asksExactDrawing = (raw: string) => {
  const t = clean(raw);
  const verb = VERB.exec(t)?.[0] ?? (/^(?:προσθε(?:σε|σεισ)|αναλυσ(?:ε|εισ)|βρ(?:εσ|εισ) τη συνισταμενη|add|resolve|find the resultant) /.test(t) ? 'draw ' : '');
  if (!verb) return null;
  // «Γράψε …» of an atom or a circle is no drawing; a structural formula is written.
  const spec = exactDrawing(raw);
  // «Δείξε την κυκλική κίνηση» may as well be the experiment, where it moves; one that names its vectors is the drawing.
  if (spec?.type === 'circular' && !/σχεδι|ζωγραφ|φτιαξ|draw|sketch/.test(verb) && !/ταχυτητ|επιταχυνσ|δυναμ|κεντρομολ|διανυσμ|velocity|acceleration|force|centripetal|vector/.test(t)) return null;
  if (spec?.type === 'refraction' && !/σχεδι|ζωγραφ|φτιαξ|draw|sketch/.test(verb) && !/\d|αερ|νερ|γυαλ|διαμαντ|λαδι|air|water|glass|diamond|oil/.test(t)) return null;
  if (spec?.type === 'model' && spec.kind === 'slope' && !/σχεδι|ζωγραφ|φτιαξ|draw|sketch/.test(verb) && !/δυναμ|βαρ(?:οσ|ουσ)|συνιστωσ|force|weight|component/.test(t)) return null;
  // «Γράψε μια λίστα με τα στοιχεία 3, 7, 9» is a list of numbers; one of nodes, or one that is drawn, is the structure.
  if (spec?.type === 'nodes' && spec.kind === 'list' && !/σχεδι|ζωγραφ|φτιαξ|draw|sketch/.test(verb)) return /συνδεδεμ|linked/.test(t) && !/γραψ|write/.test(verb) ? spec : null;
  // These two are experiments too: only a word for drawing makes them a drawing.
  if (spec?.type === 'model' && (spec.kind === 'standing' || spec.kind === 'market' || spec.kind === 'dna') && !/σχεδι|ζωγραφ|φτιαξ|draw|sketch/.test(verb)) return null;
  return spec && (!/γραψ|write/.test(verb) || (spec.type === 'molecule' && MOLECULE_SAID.test(t))) ? spec : null;
};
const MEASURED = 'όγκο|ογκο|εμβαδόν?|εμβαδον?|επιφάνεια|επιφανεια|μήκος|μηκος|περίμετρο|περιμετρο|περιφέρεια|περιφερεια|length|volume|area|surface(?: area)?|perimeter|circumference';
/** «Σχεδίασε έναν κύλινδρο και γράψε τον όγκο του»: the volume stands beside the drawing already, so the first half is the whole of it. */
export function drawnWithItsMeasure(raw: string): string | null {
  const m = new RegExp(String.raw`^(.+?),?\s+(?:και|and|με|with)\s+(?:(?:γράψε|γραψε|βρες|υπολόγισε|υπολογισε|δείξε|δειξε|write|find|calculate|work out|show)\s+)?(?:(?:μου|δίπλα|διπλα|me|beside it|next to it)\s+)?(?:(?:τον|το|την|τη|its|their|the)\s+)?(${MEASURED})(?:\s+(?:του|της|τους))?(?:\s+(?:και|and)\s+(?:(?:τον|το|την|τη|its|their|the)\s+)?(${MEASURED}))?(?:\s+(?:του κύκλου|του|της|τους|of it|of them))?(?:\s+(?:δίπλα|διπλα|beside it|next to it))?\s*[.!]?$`, 'iu').exec(raw.trim());
  // A circle with a measure is the disc: «κύκλο ακτίνας 4», "a circle of radius 4".
  const first = m?.[1].replace(/(?<=^\S+\s+(?:(?:μου|μας)\s+)?(?:[έε]ναν?\s+)?)κ[υύ]κλο(?=\s*$|\s+(?:με\s+)?ακτ[ιί]να)/iu, 'κυκλικό δίσκο').replace(/(?<=^\S+\s+(?:me\s+)?(?:a\s+)?)circle(?=\s*$|\s+(?:with|of)\s+(?:a\s+)?radius)/i, 'circular disc');
  const spec = first && asksExactDrawing(first);
  if (!spec || spec.type !== 'figure') return null;
  const n = figureNumbers(spec), told = (what: string) => (/γκο|vol/i.test(what) ? ['volume'] : /^(?:περ|circum)/i.test(what) ? ['perimeter', 'around'] : /κος|len/i.test(what) ? ['tangent', 'arc', 'around'] : ['area']).some((k) => n[k] !== undefined);
  return [m![2], m![3]].every((what) => !what || told(what)) ? first! : null;
}
const MOLECULE_SAID = /συντακτικ|structural|ηλεκτρονιακ|lewis|αναλυτικ/;

const CHANGE = /(?<!\p{L})(?:αλλαξε|αλλαξεισ|μετατρεψε|κανε|κανεισ|βαλε|δειξε|γραψε|θελω|αντι|τωρα|αυτο|αυτα|γινει|γωνια|μοιρεσ|change|turn|make|set|put|show|it|this|now|instead|into|angle|degrees|as|to|αλλαγη|στοιχειο|σχεδιο|element|ατομο|atom)(?!\p{L})/gu;

/** «κάνε το χλώριο», «δείξε όλα τα άτομα», "make the angle 120 degrees": the same drawing with that changed; null when the words ask for more. */
export function changedDrawing(previous: ExactSpec, said: string): ExactSpec | null {
  // These keep what was not mentioned: «τα ύψη του τριγώνου» are drawn in the triangle that is there.
  const kept = previous.type === 'nodes' ? changedNodes(previous, said) : previous.type === 'stats' ? changedStats(previous, said) : previous.type === 'triangle' ? changedTriangle(previous, said) : previous.type === 'mirror' || previous.type === 'circular' || previous.type === 'pulley' ? changedPhysics(previous, said) : previous.type === 'refraction' || previous.type === 'field' ? changedField(previous, said) : previous.type === 'figure' ? changedFigure(previous, said) : previous.type === 'model' ? changedModel(previous, said) : null;
  if (kept) return kept;
  const again = exactDrawing(said);
  if (again) return again;
  if (previous.type === 'conic' || previous.type === 'lens' || previous.type === 'tree') return changedMore(previous, said);
  if (previous.type === 'triangle' || previous.type === 'mirror' || previous.type === 'circular' || previous.type === 'pulley' || previous.type === 'refraction' || previous.type === 'field' || previous.type === 'figure' || previous.type === 'model' || previous.type === 'stats' || previous.type === 'nodes' || previous.type === 'programchart') return null;
  const t = clean(said);
  const only = (rest: string, ...known: RegExp[]) => !leaves(rest, CHANGE, ...known).length;
  const has = (re: RegExp) => { re.lastIndex = 0; const ok = re.test(t); re.lastIndex = 0; return ok; };
  if (previous.type === 'atom') {
    const named = NAMES.flatMap(([re, z]) => [...t.matchAll(re)].map((m) => ({ z, word: m[0] })));
    const z = named.length === 1 ? named[0].z : !named.length && previous.atoms.length === 1 ? previous.atoms[0].z : null;
    if (z === null || !only(named.length ? t.replace(named[0].word, ' ') : t, ION_WORD)) return null;
    const charge = has(ION_WORD) ? commonCharge(z) : 0;
    return charge === null || (!named.length && !charge) ? null : { type: 'atom', atoms: [{ z, ...(charge ? { charge } : {}) }] };
  }
  if (previous.type === 'molecule' && previous.chain) {
    if (has(FULL) && only(t, FULL)) return { ...previous, full: true };
    return has(BRIEF) && only(t, BRIEF) ? { ...previous, full: false } : null;
  }
  const by = DEGREES.exec(t);
  const angle = by ? Number(by[1]) : previous.type === 'vectors' && previous.mode === 'sum' ? (/καθετ|perpendicular|right angle/.test(t) ? 90 : /ομορροπ|same direction/.test(t) ? 0 : /αντιρροπ|opposite/.test(t) ? 180 : null) : null;
  if (angle === null || !only(by ? t.replace(by[0], ' ') : t, THINGS, TOLD)) return null;
  if (previous.type === 'unitcircle') return { ...previous, angle: angle % 360 };
  return previous.type === 'vectors' && angle <= (previous.mode === 'parts' ? 90 : 180) ? { ...previous, angle } : null;
}

/** Any word about names, blanks or numbers: only then may a drawing come without its names. */
export const mentionsNames = (text: string): boolean => /ονομ|ετικετ|κενα|κρυ[βμφψ]|συμπληρ|αριθμ|κουιζ|label|names?(?!\p{L})|blank|hid|fill|number|quiz/u.test(foldGreek(text));

const MOVED = new Set<ExactSpec['type']>(['conic', 'lens', 'tree', 'triangle', 'mirror', 'circular', 'pulley', 'refraction', 'field', 'figure', 'model', 'stats', 'nodes']);

/** The same as an instant rule: it must begin by asking for a change, and leave the drawing of the same kind. */
export const changesExactDrawing = (previous: ExactSpec, raw: string): boolean => {
  const t = clean(raw).replace(/^(?:(?:lumina|λουμινα|παρακαλω|please|τωρα|now|και|and) )+/, '');
  const moves = MOVED.has(previous.type) ? `βαλε|φερε|πηγαινε|μετακινησε|put|set|move|${previous.type === 'model' ? `αυξησε|μειωσε|ανεβασε|κατεβασε|increase|decrease|raise|lower|${previous.kind === 'slope' ? 'προσθεσε|βγαλε|αφαιρεσε|add|remove|take out|' : ''}` : previous.type === 'nodes' ? 'προσθεσε|προσθηκη|εισαγωγη|εισηγαγε|εισαγαγε|βγαλε|αφαιρεσε|σβησε|διαγραψε|διεγραψε|διαγραφη|insert|add|remove|delete|' : previous.type === 'stats' ? 'προσθεσε|βγαλε|αφαιρεσε|σβησε|διωξε|add|remove|delete|drop|take out|include|' : ''}` : '';
  if (!new RegExp(`^(?:(?:μπορεισ να|can you) )?(?:${moves}κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|make|change|turn|show) `).test(t)) return false;
  return changedDrawing(previous, raw)?.type === previous.type;
};
