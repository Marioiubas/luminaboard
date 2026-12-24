/**
 * Αρχαία Ελληνική Γλώσσα και Γραμματεία Α΄ Λυκείου (A-2019), on the official form: one passage read in the
 * original, to translate, to interpret, and for its words, forms and syntax; and a closed question on the
 * two historians. The four parts of a paper are on the same passage. Forms come from shared/lang/greek.ts.
 */
import { ADJECTIVES, NOUNS, VERBS } from '../../../shared/lang/greekWords';
import { shown } from '../../../shared/lang/greekAccent';
import type { Gender, Mood, Tense, Voice } from '../../../shared/lang/greek';
import { askForm, forms, nounPlace, type Field } from '../greek';
import type { FormAsk } from '../greekTexts';
import { lineId, type Single, S, choice, match, truth, written, type Made, type MadeQuestion, type Maker, type Rand, type Statement } from '../kit';
import { BESIDE, EXTRACTS, INTRO_A_TF, TEXT_A_TF } from './greekAClaims';
import { PASSAGES_A, type FormA, type OpenA, type PassageA, type RoleA } from './greekATexts';

const at = (k: string): string => `greekA/${k}`;

/* ---------- Forms, by the line of the decision they belong to ---------- */

const ODD_NOUNS = ['γυνή', 'Ζεύς', 'κύων', 'οὖς', 'πῦρ', 'ὕδωρ', 'υἱός', 'χείρ', 'δόρυ', 'γόνυ'];
const ODD_DEGREES = ['ἀγαθός', 'κακός', 'καλός', 'αἰσχρός', 'ἐχθρός', 'ῥᾴδιος', 'μικρός', 'ὀλίγος', 'πολύς', 'μέγας', 'ταχύς', 'ἡδύς'];
const THIRD = ['γλυκύς', 'ταχύς', 'ἡδύς', 'βαθύς', 'ὀξύς', 'βραχύς', 'σώφρων', 'εὐδαίμων', 'μέλας', 'χαρίεις', 'πᾶς', 'ἑκών'];
const OWNERS = ['ἐμός', 'σός', 'ἡμέτερος', 'ὑμέτερος', 'σφέτερος'];
const LIQUIDS = ['ἀγγέλλω', 'στέλλω', 'βάλλω', 'φαίνω', 'κρίνω', 'μένω', 'νέμω', 'φθείρω', 'αἴρω', 'ἀποκτείνω'];
const IZO = ['νομίζω', 'κομίζω', 'ἐλπίζω', 'ἀγωνίζομαι'];
const MUTE = ['πράττω', 'τάττω', 'φυλάττω', 'διώκω', 'ἄρχω', 'ἄγω', 'γράφω', 'πέμπω', 'κόπτω', 'κρύπτω', 'λείπω', 'τρέπω', 'πείθω', 'νομίζω', 'κομίζω', 'ψεύδομαι'];
const SECOND = ['ἄγω', 'φεύγω', 'λείπω', 'ὁράω -ῶ', 'αἱρέω -ῶ', 'λέγω', 'λαμβάνω', 'μανθάνω', 'λανθάνω', 'τυγχάνω', 'εὑρίσκω', 'ἔχω', 'πάσχω', 'ἔρχομαι', 'γίγνομαι', 'ἀποθνῄσκω', 'βάλλω'];
const CONTRACTED = ['τιμάω -ῶ', 'νικάω -ῶ', 'ἐρωτάω -ῶ', 'τελευτάω -ῶ', 'ποιέω -ῶ', 'οἰκέω -ῶ', 'ἀδικέω -ῶ', 'αἰτέω -ῶ', 'φιλέω -ῶ', 'ἡγέομαι -οῦμαι', 'φοβέομαι -οῦμαι', 'δηλόω -ῶ', 'ἀξιόω -ῶ', 'δουλόω -ῶ'];
const NOUN_LINES: Record<string, string> = { '5486/3': 'g-vowel-one', '5486/4': 'g-vowel-two', '5486/5': 'g-liquid-nouns' };

/** The line a form belongs to; null when it is not among those of the decision. */
export function formLine(f: FormAsk): string | null {
  if ('noun' in f) { const n = NOUNS.find((x) => shown(x.nom) === shown(f.noun)); return !n ? null : ODD_NOUNS.includes(shown(n.nom)) ? 'g-odd-nouns' : NOUN_LINES[nounPlace(n)] ?? null; }
  if ('adj' in f) return f.degree ? (ODD_DEGREES.includes(f.adj) ? 'g-degrees' : null) : THIRD.includes(f.adj) ? 'g-adjectives' : OWNERS.includes(f.adj) ? 'g-owners' : null;
  if ('adv' in f) return f.degree && ODD_DEGREES.includes(f.adv) ? 'g-degrees' : null;
  if ('pron' in f) return null;
  const t: Tense = 'inf' in f ? f.inf : 'ptc' in f ? f.ptc : f.t;
  if (t === 'aor' && f.v !== 'pass' && SECOND.includes(f.verb)) return 'g-aorist2';
  if (/ -(?:ῶ|οῦμαι|ῶμαι)$/.test(f.verb)) return 'g-contracted';
  if (f.v === 'pass' && (t === 'aor' || t === 'fut')) return 'g-passive';
  if (LIQUIDS.includes(f.verb)) return t === 'fut' || t === 'aor' ? 'g-liquid-verbs' : null;
  if (t === 'fut' && IZO.includes(f.verb)) return 'g-izo';
  return (t === 'perf' || t === 'plup') && MUTE.includes(f.verb) ? 'g-perfect' : null;
}
/** What is asked, filed under its line. A possessive and «πᾶς» have no degrees to name. */
export function askA(f: FormA): Field {
  const line = formLine(f), x = askForm(f);
  if (!line) throw new Error(`Not in the decision: ${JSON.stringify(f)}`);
  const plain = 'adj' in f && !f.degree ? x.ask.replace(', θετικός βαθμός', '') : x.ask;
  return { ...x, at: at(line), ask: f.simple ? plain.replace('»: ', `» (${f.simple === 'πράττω' ? 'αττικός τύπος' : 'απλό ρήμα'}: ${f.simple}): `) : plain };
}

const GENDER: Gender[] = ['m', 'f', 'n'];
type Make = (r: Rand) => Field | null;
const nouns = (words: string[]): Make => (r) => {
  const w = r.pick(words), n = NOUNS.find((x) => shown(x.nom) === w)!;
  return askA({ w: shown(n.nom), noun: n.nom, n: n.only === 's' ? 0 : n.only === 'p' ? 1 : r.int(0, 1) as 0 | 1, c: r.pick([1, 2, 3, 4] as const) });
};
const adjectives = (words: string[]): Make => (r) => { const a = r.pick(words); return askA({ w: a, adj: a, g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([1, 2, 3] as const) }); };
const degrees: Make = (r) => {
  const a = r.pick(ODD_DEGREES), degree = r.pick(['comp', 'sup'] as const), adv = ADJECTIVES.find((x) => shown(x.nom[0]) === a)!.adv;
  return askA(adv && r.int(0, 3) === 0 ? { w: a, adv: a, degree } : { w: a, adj: a, g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([0, 1, 3] as const), degree });
};
/** Verbs in the tenses of the line; now and then an infinitive or a participle. */
const verbs = (words: string[], tenses: Tense[], voices: Voice[]): Make => (r) => {
  const w = r.pick(words), v = VERBS.find((x) => x.v === w)!, t = r.pick(tenses), voice = r.pick(v.dep ? voices.filter((x) => x !== 'act') : v.actOnly ? voices.filter((x) => x === 'act') : voices), kind = r.int(0, 9);
  if (!voice) return null;
  const past = t === 'impf' || t === 'plup';
  if (!past && kind === 0) return askA({ w, verb: w, inf: t, v: voice });
  if (!past && kind === 1) return askA({ w, verb: w, ptc: t, v: voice, g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([0, 1, 3] as const) });
  const moods: Mood[] = past || t === 'perf' || t === 'fut' ? ['ind'] : ['ind', 'ind', 'subj', 'opt', 'imp'];
  return askA({ w, verb: w, mood: r.pick(moods), t, v: voice, p: r.int(0, 5) });
};
const participle: Make = (r) => {
  const w = r.pick(['λύω', 'παιδεύω', 'πιστεύω', 'κελεύω', 'γράφω', 'τάττω', 'πέμπω', 'πράττω']), v = r.pick(['act', 'act', 'pass'] as const);
  const x = askForm({ w, verb: w, ptc: v === 'pass' ? 'aor' : r.pick(['pres', 'aor'] as const), v, g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([1, 2, 3] as const) });
  return { ...x, at: at('g-adjectives') };
};
export const FORMS_A: Record<string, Make> = {
  'g-vowel-one': nouns(['ἰχθύς', 'βασιλεύς', 'ἱππεύς', 'ἱερεύς', 'γονεύς', 'Πειραιεύς', 'βοῦς', 'ναῦς']),
  'g-vowel-two': nouns(['πόλις', 'δύναμις', 'πίστις', 'φύσις', 'πρᾶξις', 'τάξις', 'πῆχυς', 'ἄστυ']),
  'g-liquid-nouns': nouns(['ῥήτωρ', 'πατήρ', 'μήτηρ', 'θυγάτηρ', 'ἀνήρ']),
  'g-odd-nouns': nouns(ODD_NOUNS),
  'g-adjectives': (r) => (r.int(0, 2) ? adjectives(THIRD)(r) : participle(r)),
  'g-degrees': degrees,
  'g-owners': adjectives(OWNERS),
  'g-contracted': verbs(CONTRACTED, ['pres', 'pres', 'impf', 'fut', 'aor', 'perf'], ['act', 'act', 'mid']),
  'g-aorist2': verbs(SECOND, ['aor'], ['act', 'act', 'mid']),
  'g-passive': verbs(['λύω', 'παιδεύω', 'πιστεύω', 'κελεύω', 'πράττω', 'τάττω', 'διώκω', 'ἄγω', 'ἄρχω', 'πέμπω', 'λείπω', 'πείθω', 'κομίζω', 'νομίζω'], ['aor', 'fut'], ['pass']),
  'g-liquid-verbs': verbs(LIQUIDS.filter((v) => v !== 'βάλλω'), ['fut', 'aor'], ['act', 'act', 'mid']),
  'g-izo': verbs(IZO, ['fut'], ['act', 'mid']),
  'g-perfect': verbs(MUTE, ['perf', 'perf', 'plup'], ['act', 'mid']),
};
/** `count` forms, no two alike. */
function some(r: Rand, make: Make, count: number): Field[] {
  const out: Field[] = [];
  for (let i = 0; i < 600 && out.length < count; i++) { const f = make(r); if (f?.want.length && !out.some((x) => x.ask === f.ask)) out.push(f); }
  return out;
}
const TYPES = 'Να γράψετε τους τύπους που ζητούνται, με τα πνεύματα και τους τόνους τους.';

/* ---------- One passage ---------- */

const passageOf = (r: Rand): PassageA => (r.paper ? PASSAGES_A[r.paper % PASSAGES_A.length] : r.pick(PASSAGES_A));
const text = (p: PassageA): Pick<MadeQuestion, 'stem' | 'reading'> => ({ stem: 'Διδαγμένο κείμενο από το πρωτότυπο.', reading: { title: p.title, source: `${p.author}, ${p.author === 'Θουκυδίδης' ? `Ἱστορίαι ${p.place}` : p.place}`, text: p.text } });
/** From the first words of the extract to its last. */
const extent = (p: PassageA): string => `${p.translation[0][0].split(' … ')[0]} … ${p.translation.at(-1)![0].split(' … ').at(-1)}`;
const translate = (p: PassageA): Made => written({ id: `translate-${p.id}`, at: p.at, marks: 30, ask: `Να μεταφράσετε στη νέα ελληνική το απόσπασμα: «${extent(p)}».`, criteria: p.translation.map(([g, ours, m]) => [`«${g}»: ${ours}`, m]), how: 'Η μετάφραση είναι δική μας και ενδεικτική: μετρά κάθε απόδοση που σέβεται το νόημα και τη σύνταξη.' });
const openId = (x: OpenA): string => lineId('open', x.ask), roleId = (x: RoleA): string => lineId('role', x.s, x.w);
const open = (where: string | string[], x: OpenA): Made => written({ id: openId(x), at: where, marks: 10, ask: x.ask, criteria: x.points });
const beside = (p: PassageA) => { const b = BESIDE[p.id], x = EXTRACTS.find((e) => e.id === b.extract)!; return { b, x, second: { title: `Από μετάφραση: ${x.title}`, source: `${x.place} (απόδοση δική μας)`, text: x.text } }; };
const kin = (r: Rand, p: PassageA): Made => match(r, { id: `kin-${p.id}`, at: p.at, marks: 5, ask: 'Να αντιστοιχίσετε κάθε λέξη του κειμένου με την ομόρριζή της της νέας ελληνικής. Μία λέξη περισσεύει.', pairs: r.mix(p.kin).slice(0, 5), extra: [p.kinNo] });
const sense = (r: Rand, p: PassageA): Made => match(r, { id: `sense-${p.id}`, at: p.at, marks: 5, ask: 'Να αντιστοιχίσετε κάθε λέξη ή φράση με τη σημασία που έχει στο κείμενο. Μία σημασία περισσεύει.', pairs: r.mix(p.sense).slice(0, 5), extra: [p.senseNo] });
function formsOf(r: Rand, p: PassageA, marks: number): Made {
  const mixed = r.mix(p.forms), first = mixed.filter((f, i) => mixed.findIndex((x) => x.w === f.w) === i), lines = first.map(formLine);
  // As many lines of the decision as there are, then the rest.
  const order = [...first.filter((f, i) => lines.indexOf(formLine(f)) === i), ...first].filter((f, i, a) => a.indexOf(f) === i);
  return forms('Για κάθε λέξη του κειμένου να γράψετε τον τύπο που ζητείται, με τα πνεύματα και τους τόνους του.', marks, order.slice(0, 5).map((f) => ({ ...askA(f), id: `form-${p.id}-${f.w}` })));
}
const role = (r: Rand, x: RoleA): Made => choice(r, { id: roleId(x), at: x.at, marks: 2, ask: x.w === x.s ? `«${x.s}» Τι είδους πρόταση είναι;` : `«${x.s}» ${x.w.split(' ').length > 3 ? 'Τι είδους πρόταση είναι και ποιον ρόλο έχει' : 'Τι είναι συντακτικά'} το «${x.w}»;`, options: [x.role, ...x.not], how: x.how });
function rolesOf(r: Rand, p: PassageA): Made[] {
  const mixed = r.mix(p.roles), lines = mixed.map((x) => x.at);
  return [...mixed.filter((x, i) => lines.indexOf(x.at) === i), ...mixed].filter((x, i, a) => a.indexOf(x) === i).slice(0, 5).map((x) => role(r, x));
}
const HISTORIANS: Record<PassageA['author'], string[]> = { Θουκυδίδης: [at('thuc-life'), at('thuc-work')], Ξενοφών: [at('xen-life'), at('xen-work')] };

const TEXTS = [...new Set(PASSAGES_A.map((p) => p.at))], uniq = (xs: string[]) => [...new Set(xs)];
export const GREEK_A: { 1: Maker[]; 2: Maker[]; 3: Maker[]; 4: Maker[] } = {
  1: [{ id: 'greekA-1', marks: 30, at: TEXTS, make: (r) => { const p = passageOf(r); return { ...text(p), items: [translate(p)] }; } }],
  2: [{ id: 'greekA-2', marks: 30, at: uniq([...TEXTS, ...PASSAGES_A.map((p) => beside(p).x.at)]), make: (r) => { const p = passageOf(r), { b, x, second } = beside(p); return { ...text(p), second, items: [...p.open.map((o) => open(p.at, o)), open([p.at, x.at], b)] }; } }],
  3: [{ id: 'greekA-3', marks: 30, at: uniq([...TEXTS, ...PASSAGES_A.flatMap((p) => [...p.forms.map((f) => at(formLine(f)!)), ...p.roles.map((x) => x.at)])]), make: (r) => { const p = passageOf(r); return { ...text(p), items: [kin(r, p), sense(r, p), formsOf(r, p, 10), ...rolesOf(r, p)] }; } }],
  4: [{ id: 'greekA-4', marks: 10, at: Object.values(HISTORIANS).flat(), make: (r) => ({ items: [truth(r, INTRO_A_TF.filter((s) => HISTORIANS[passageOf(r).author].includes(s.at)), 10, 5, 'Να χαρακτηρίσετε τις προτάσεις για τον ιστορικό και το έργο του ως Σωστές ή Λανθασμένες.')] }) }],
};

/* ---------- Points of syntax the passages do not show often enough ---------- */

const LINKS = ['παρατακτική, αντιθετική', 'παρατακτική, συμπλεκτική', 'παρατακτική, διαχωριστική', 'υποτακτική'];
const LINKED: Array<[sentence: string, by: string, right: number, how: string]> = [
  ['Καὶ τὰ μὲν ὅπλα ἔλαβον, τοὺς δὲ χιτῶνας οὐδενὸς τῶν πολιτῶν ἐσκύλευσαν.', 'μὲν … δέ', 0, 'Δύο κύριες προτάσεις, η μία απέναντι στην άλλη.'],
  ['Μάχη αὖθις γίγνεται καὶ νικᾷ ὁ δῆμος.', 'καί', 1, 'Δύο κύριες προτάσεις, η μία δίπλα στην άλλη.'],
  ['Ἐπεὶ δὲ ἧκε τετάρτῳ μηνί, ἀπήγγειλεν ἐν ἐκκλησίᾳ.', 'ἐπεί', 3, 'Χρονική πρόταση που εξαρτάται από την κύρια.'],
  ['Οἱ σύμμαχοι ἢ μενοῦσιν ἢ φεύξονται.', 'ἢ … ἤ', 2, 'Μόνο το ένα από τα δύο θα γίνει.'],
  ['Οὐκ ἔφυγεν, ἀλλὰ πρὸς τοὺς πολεμίους ἐμάχετο.', 'ἀλλά', 0, 'Δύο κύριες προτάσεις με αντίθετο νόημα.'],
  ['Ἐμπιπρᾶσι τὰς οἰκίας, ὅπως μὴ ᾖ ἔφοδος.', 'ὅπως', 3, 'Τελική πρόταση που εξαρτάται από την κύρια.'],
  ['Οὔτε ἔπεμψαν πρέσβεις οὔτε ἐδέξαντο τὴν εἰρήνην.', 'οὔτε … οὔτε', 1, 'Συμπλέκει δύο κύριες προτάσεις αρνητικά.'],
];
const R = (k: string, s: string, w: string, role: string, not: [string, string, string], how: string): RoleA => ({ at: at(k), s, w, role, not, how });
const THAN = 's-comparison';
const OWN: RoleA[] = [
  R(THAN, 'Ὁ χρυσὸς τιμιώτερός ἐστι τοῦ ἀργύρου.', 'τοῦ ἀργύρου', 'β΄ όρος σύγκρισης', ['α΄ όρος σύγκρισης', 'γενική κτητική', 'γενική κατηγορηματική της ύλης'], 'Εξαρτάται από το συγκριτικό τιμιώτερος και μπαίνει σε γενική.'),
  R(THAN, 'Ὁ χρυσὸς τιμιώτερός ἐστι τοῦ σιδήρου.', 'Ὁ χρυσός', 'υποκείμενο και α΄ όρος σύγκρισης', ['κατηγορούμενο και β΄ όρος σύγκρισης', 'παράθεση στο τιμιώτερος', 'υποκείμενο και β΄ όρος σύγκρισης'], 'Συγκρίνεται με τον σίδηρο, που είναι ο β΄ όρος.'),
  R(THAN, 'Οἱ Ἀθηναῖοι πλείους ναῦς εἶχον ἢ οἱ Λακεδαιμόνιοι.', 'ἢ οἱ Λακεδαιμόνιοι', 'β΄ όρος σύγκρισης', ['αντικείμενο του εἶχον', 'α΄ όρος σύγκρισης', 'παράθεση στο Ἀθηναῖοι'], 'Μπαίνει με το ἤ και στην ίδια πτώση με τον α΄ όρο.'),
  R(THAN, 'Κρεῖττόν ἐστι σιγᾶν ἢ ψεύδεσθαι.', 'ἢ ψεύδεσθαι', 'β΄ όρος σύγκρισης', ['τελικό απαρέμφατο, αντικείμενο', 'κατηγορούμενο', 'δευτερεύουσα πρόταση'], 'Και οι δύο όροι είναι απαρέμφατα· ο δεύτερος μπαίνει με το ἤ.'),
  R('s-predicate', 'Ἡ οἰκία τοῦ στρατηγοῦ ἐστιν.', 'τοῦ στρατηγοῦ', 'γενική κατηγορηματική κτητική', ['γενική κατηγορηματική διαιρετική', 'γενική αντικειμενική', 'γενική κατηγορηματική της ύλης'], 'Με το ἐστίν: το σπίτι ανήκει στον στρατηγό.'),
  R('s-predicate', 'Θηραμένης τῶν τριάκοντα ἦν.', 'τῶν τριάκοντα', 'γενική κατηγορηματική διαιρετική', ['γενική κατηγορηματική της ύλης', 'γενική της αιτίας', 'γενική συγκριτική'], 'Ήταν ένας από το σύνολο των Τριάκοντα.'),
  R('s-predicate', 'Ἡ πόλις μεγάλη ηὐξήθη.', 'μεγάλη', 'προληπτικό κατηγορούμενο', ['επιρρηματικό κατηγορούμενο του χρόνου', 'επιθετικός προσδιορισμός', 'αντικείμενο'], 'Έγινε μεγάλη αφού αυξήθηκε: δείχνει το αποτέλεσμα.'),
  R('s-predicate', 'Οἱ πρέσβεις τριταῖοι ἀφίκοντο εἰς τὴν Σπάρτην.', 'τριταῖοι', 'επιρρηματικό κατηγορούμενο του χρόνου', ['προληπτικό κατηγορούμενο', 'επιθετικός προσδιορισμός', 'παράθεση'], 'Πότε έφτασαν; την τρίτη μέρα. Το ρήμα δείχνει κίνηση.'),
  R('s-object', 'Μέγαν κίνδυνον ἐκινδύνευσαν οἱ φεύγοντες.', 'κίνδυνον', 'σύστοιχο αντικείμενο', ['έμμεσο αντικείμενο', 'κατηγορούμενο του αντικειμένου', 'αιτιατική του χρόνου'], 'Έχει την ίδια ρίζα με το ρήμα.'),
  R('s-object', 'Οἱ Λακεδαιμόνιοι τοῖς Ἀθηναίοις εἰρήνην ἔδοσαν.', 'τοῖς Ἀθηναίοις', 'έμμεσο αντικείμενο', ['άμεσο αντικείμενο', 'δοτική του οργάνου', 'δοτική της αιτίας'], 'Έδωσαν τι; ειρήνη (άμεσο). Σε ποιους; στους Αθηναίους (έμμεσο).'),
];

/** Statements on grammar and syntax, for the lines of the decision. */
const G = (k: string, right: boolean, says: string, why: string): Statement => S(at(k), right, says, why);
export const RULES_A_TF: Statement[] = [
  G('g-vowel-one', true, 'Το βασιλεύς έχει γενική ενικού βασιλέως.', 'Όχι βασιλέος.'),
  G('g-vowel-one', false, 'Η δοτική πληθυντικού του ναῦς είναι νέεσσι.', 'Είναι ναυσί(ν).'),
  G('g-vowel-one', true, 'Το ναῦς έχει αιτιατική ενικού ναῦν.', 'Και στον πληθυντικό: τὰς ναῦς.'),
  G('g-vowel-two', true, 'Το πόλις έχει ίδια την ονομαστική και την αιτιατική του πληθυντικού.', 'αἱ πόλεις, τὰς πόλεις.'),
  G('g-vowel-two', false, 'Η γενική πληθυντικού του πίστις τονίζεται στη λήγουσα.', 'Τονίζεται στην προπαραλήγουσα: πίστεων.'),
  G('g-vowel-two', true, 'Η δοτική ενικού του δύναμις είναι δυνάμει.', 'Από τον τύπο αυτόν βγαίνει και η νεοελληνική φράση «δυνάμει».'),
  G('g-liquid-nouns', true, 'Το πατήρ έχει δοτική πληθυντικού πατράσι.', 'Τα συγκοπτόμενα παίρνουν -α- πριν από το -σι.'),
  G('g-liquid-nouns', false, 'Η γενική ενικού του ἀνήρ είναι ἀνέρος στην αττική διάλεκτο.', 'Είναι ἀνδρός.'),
  G('g-liquid-nouns', true, 'Το ῥήτωρ έχει δοτική πληθυντικού ῥήτορσι.', 'Αδύνατο θέμα ῥητορ- και κατάληξη -σι.'),
  G('g-odd-nouns', true, 'Το γυνή έχει αιτιατική ενικού γυναῖκα.', 'Θέμα γυναικ-.'),
  G('g-odd-nouns', false, 'Η γενική ενικού του Ζεύς είναι Ζεῦος.', 'Είναι Διός.'),
  G('g-odd-nouns', true, 'Το χείρ έχει δοτική πληθυντικού χερσί.', 'Στις άλλες πτώσεις συνήθως χειρ-.'),
  G('g-adjectives', true, 'Το πᾶς έχει θηλυκό πᾶσα και ουδέτερο πᾶν.', 'Γενική: παντός, πάσης, παντός.'),
  G('g-adjectives', false, 'Το θηλυκό της μετοχής λύσας κλίνεται με τη γ΄ κλίση.', 'Το θηλυκό, λύσασα, κλίνεται με την α΄.'),
  G('g-adjectives', true, 'Η δοτική πληθυντικού της μετοχής λύων στο αρσενικό είναι λύουσι.', 'Ίδια στη μορφή με το γ΄ πληθυντικό της οριστικής.'),
  G('g-degrees', true, 'Το κακός έχει συγκριτικό και κακίων και χείρων.', 'Υπερθετικός: κάκιστος, χείριστος.'),
  G('g-degrees', false, 'Ο υπερθετικός του μέγας είναι μεγαλώτατος.', 'Είναι μέγιστος· συγκριτικός: μείζων.'),
  G('g-degrees', true, 'Ο συγκριτικός βαθμός του ταχύς είναι θάττων.', 'Υπερθετικός: τάχιστος.'),
  G('g-owners', true, 'Για πολλούς κτήτορες στο β΄ πρόσωπο η κτητική αντωνυμία είναι ὑμέτερος.', 'Για έναν κτήτορα: σός.'),
  G('g-owners', false, 'Το ἡμέτερος δείχνει έναν μόνο κτήτορα.', 'Δείχνει πολλούς κτήτορες, στο α΄ πρόσωπο. Για έναν: ἐμός.'),
  G('g-owners', true, 'Το σφέτερος σημαίνει «δικός τους».', 'Γ΄ πρόσωπο, πολλοί κτήτορες.'),
  G('g-contracted', true, 'Το γ΄ ενικό της οριστικής ενεστώτα του δηλῶ είναι δηλοῖ.', 'ο + ει = οι.'),
  G('g-contracted', false, 'Ο μέλλοντας του ποιῶ είναι ποιέσω.', 'Το ε του θέματος μακραίνει: ποιήσω.'),
  G('g-contracted', true, 'Το απαρέμφατο ενεστώτα του τιμῶ είναι τιμᾶν.', 'Χωρίς υπογεγραμμένη.'),
  G('g-aorist2', true, 'Το απαρέμφατο του αορίστου ἔλαβον είναι λαβεῖν.', 'Ο ενεργητικός αόριστος β΄ τονίζει το απαρέμφατο στη λήγουσα.'),
  G('g-aorist2', false, 'Ο αόριστος του λείπω στην αττική πεζογραφία είναι ἔλειψα.', 'Είναι αόριστος β΄: ἔλιπον.'),
  G('g-aorist2', true, 'Η προστακτική του εἶπον είναι εἰπέ στο β΄ ενικό.', 'Τονίζεται στη λήγουσα, όπως τα ἐλθέ, εὑρέ, λαβέ, ἰδέ.'),
  G('g-passive', true, 'Ο παθητικός αόριστος του πράττω είναι ἐπράχθην.', 'Ο ουρανικός χαρακτήρας γίνεται χ πριν από το θ.'),
  G('g-passive', false, 'Ο παθητικός μέλλοντας α΄ του λύω είναι λύσομαι.', 'Αυτός είναι ο μέσος. Παθητικός: λυθήσομαι.'),
  G('g-passive', true, 'Ο παθητικός αόριστος του πείθω είναι ἐπείσθην.', 'Ο οδοντικός χαρακτήρας γίνεται σ πριν από το θ.'),
  G('g-liquid-verbs', true, 'Το μένω έχει μέλλοντα μενῶ.', 'Συνηρημένος, όπως το ποιῶ.'),
  G('g-liquid-verbs', false, 'Το ἀγγέλλω έχει ενεργητικό αόριστο ἤγγελσα.', 'Είναι ἤγγειλα, χωρίς σ.'),
  G('g-liquid-verbs', true, 'Ο ενεργητικός αόριστος του ἀποκτείνω είναι ἀπέκτεινα.', 'Χωρίς σ· το ε έγινε ει.'),
  G('g-izo', true, 'Το νομίζω σχηματίζει μέλλοντα νομιῶ.', 'Τα ρήματα σε -ίζω με περισσότερες από δύο συλλαβές έχουν μέλλοντα σε -ιῶ.'),
  G('g-izo', false, 'Το α΄ πληθυντικό του μέλλοντα του νομίζω είναι στην αττική διάλεκτο νομίσομεν.', 'Είναι νομιοῦμεν.'),
  G('g-izo', true, 'Ο μέλλοντας του ἀγωνίζομαι είναι ἀγωνιοῦμαι.', 'Συνηρημένος μέσος μέλλοντας σε -ιοῦμαι.'),
  G('g-perfect', true, 'Ο ενεργητικός παρακείμενος του γράφω είναι γέγραφα.', 'Τα χειλικόληκτα έχουν συνήθως δασύ παρακείμενο, σε -φα (αλλά: λείπω, λέλοιπα).'),
  G('g-perfect', false, 'Ο μέσος παρακείμενος του πράττω είναι πέπραξμαι.', 'Είναι πέπραγμαι: ο ουρανικός γίνεται γ πριν από το μ.'),
  G('g-perfect', true, 'Στον μέσο παρακείμενο του πείθω το γ΄ ενικό είναι πέπεισται.', 'Οδοντικός πριν από τ: σ.'),
  G('s-predicate', true, 'Το επιρρηματικό κατηγορούμενο συνοδεύει συχνά ρήματα που δείχνουν κίνηση.', 'Δείχνει χρόνο, τρόπο, τόπο ή σειρά.'),
  G('s-predicate', false, 'Η γενική κατηγορηματική εξαρτάται από ρήμα που σημαίνει φόβο.', 'Εξαρτάται από συνδετικό ρήμα, συνήθως το εἰμί.'),
  G('s-object', true, 'Το κατηγορούμενο του αντικειμένου βρίσκεται στην ίδια πτώση με το αντικείμενο.', 'Κῦρον στρατηγὸν ἀπέδειξε.'),
  G('s-object', false, 'Όταν ένα ρήμα έχει αντικείμενα σε αιτιατική και γενική, άμεσο είναι η γενική.', 'Άμεσο είναι η αιτιατική.'),
  G('s-infinitive', true, 'Το τελικό απαρέμφατο έχει άρνηση μή.', 'Το ειδικό έχει συνήθως οὐ.'),
  G('s-infinitive', false, 'Τα απρόσωπα δεῖ και χρή παίρνουν ειδικό απαρέμφατο ως αντικείμενο.', 'Παίρνουν τελικό απαρέμφατο ως υποκείμενο.'),
  G('s-infinitive', true, 'Το έναρθρο απαρέμφατο μπορεί να εξαρτάται από πρόθεση.', 'διὰ τὸ μένειν, ἐν τῷ μάχεσθαι.'),
  G('s-participle', true, 'Η γενική απόλυτη έχει δικό της υποκείμενο, επίσης σε γενική.', 'Το υποκείμενό της δεν έχει άλλη θέση στην πρόταση.'),
  G('s-participle', false, 'Οι μετοχές των απρόσωπων ρημάτων μπαίνουν σε γενική απόλυτη.', 'Μπαίνουν σε αιτιατική απόλυτη: ἐξόν, δέον.'),
  G('s-participle', true, 'Η τελική μετοχή είναι κατά κανόνα σε χρόνο μέλλοντα.', 'Μετά από ρήματα κίνησης: πέμπει διδάξοντα.'),
  G(THAN, true, 'Ο β΄ όρος της σύγκρισης μπαίνει σε γενική ή με το ἤ.', 'Με το ἤ έχει συνήθως την πτώση του α΄ όρου.'),
  G(THAN, false, 'Ο β΄ όρος της σύγκρισης εκφέρεται πάντα με δοτική.', 'Εκφέρεται με γενική ή με το ἤ.'),
  G('s-attributes', true, 'Η παράθεση είναι ομοιόπτωτος προσδιορισμός.', 'Έχει την ίδια πτώση με τη λέξη που προσδιορίζει.'),
  G('s-attributes', false, 'Η γενική κτητική είναι ομοιόπτωτος προσδιορισμός.', 'Είναι ετερόπτωτος, όπως και η διαιρετική ή η αντικειμενική.'),
  G('s-attributes', true, 'Ο κατηγορηματικός προσδιορισμός δεν έχει μπροστά του άρθρο.', 'πᾶσα ἡ πόλις, μέση ἡ ἀγορά.'),
  G('s-adverbial', true, 'Η αιτιατική του χρόνου δείχνει πόσο κρατά κάτι.', 'τρεῖς μῆνας ἔμεινε.'),
  G('s-adverbial', false, 'Το μέσο ή το όργανο εκφράζεται συνήθως με απλή γενική.', 'Εκφράζεται με απλή δοτική.'),
  G('s-linking', true, 'Η παρατακτική σύνδεση ενώνει όμοιες προτάσεις.', 'Κύριες με κύριες ή δευτερεύουσες με δευτερεύουσες.'),
  G('s-linking', false, 'Μια δευτερεύουσα πρόταση συνδέεται με την κύρια παρατακτικά.', 'Συνδέεται υποτακτικά: εξαρτάται από αυτήν.'),
  G('s-linking', true, 'Το ἀλλά είναι σύνδεσμος της παρατακτικής σύνδεσης.', 'Αντιθετικός.'),
  G('s-noun-clauses', true, 'Οι ενδοιαστικές προτάσεις εξαρτώνται από ρήματα που σημαίνουν φόβο.', 'Εισάγονται με το μή ή το μὴ οὐ.'),
  G('s-noun-clauses', false, 'Οι ειδικές προτάσεις εισάγονται με το ἵνα.', 'Εισάγονται με το ὅτι ή το ὡς. Το ἵνα εισάγει τελικές.'),
  G('s-adverb-clauses', true, 'Οι τελικές προτάσεις εισάγονται με τα ἵνα, ὅπως, ὡς.', 'Δείχνουν τον σκοπό.'),
  G('s-adverb-clauses', false, 'Το ὥστε εισάγει χρονικές προτάσεις.', 'Εισάγει αποτελεσματικές (συμπερασματικές).'),
  G('s-conditions', true, 'Η υπόθεση του υποθετικού λόγου είναι δευτερεύουσα πρόταση.', 'Η απόδοση είναι συνήθως κύρια.'),
  G('s-conditions', false, 'Στον υποθετικό λόγο το εἰ εισάγει την απόδοση.', 'Εισάγει την υπόθεση.'),
];

/* ---------- Practice on one line ---------- */

export const GREEK_A_TF: Statement[] = [...TEXT_A_TF, ...RULES_A_TF, ...INTRO_A_TF];
export const GREEK_A_SINGLES: Single[] = [
  ...PASSAGES_A.flatMap((p) => p.open.map((o): Single => ({ id: openId(o), at: p.at, make: () => ({ ...text(p), items: [open(p.at, o)] }) }))),
  ...EXTRACTS.map((x): Single => ({ id: openId(x), at: x.at, make: () => ({ reading: { title: x.title, source: `${x.place} (απόδοση δική μας)`, text: x.text }, items: [open(x.at, x)] }) })),
  ...[...OWN, ...PASSAGES_A.flatMap((p) => p.roles)].map((x): Single => ({ id: roleId(x), at: x.at, make: (r) => ({ items: [role(r, x)] }) })),
  ...LINKED.map(([s, by, n, how]): Single => ({ id: lineId('link', s), at: at('s-linking'), make: (r) => ({ items: [choice(r, { id: lineId('link', s), at: at('s-linking'), marks: 2, ask: `«${s}» Τι σύνδεση κάνει το «${by}»;`, options: [LINKS[n], ...LINKS.filter((_, i) => i !== n)], how })] }) })),
];
export const GREEK_A_EXERCISES: Maker[] = [
  ...PASSAGES_A.flatMap((p): Maker[] => [
    { id: `greekA-translate-${p.id}`, marks: 30, at: [p.at], make: () => ({ ...text(p), items: [translate(p)] }) },
    { id: `greekA-words-${p.id}`, marks: 10, at: [p.at], make: (r) => ({ ...text(p), items: [kin(r, p), sense(r, p)] }) },
  ]),
  ...Object.entries(FORMS_A).map(([k, make]): Maker => ({ id: `greekA-forms-${k}`, marks: 5, at: [at(k)], count: 5, make: (r) => ({ items: [forms(TYPES, 5, some(r, make, 5))] }) })),
];
