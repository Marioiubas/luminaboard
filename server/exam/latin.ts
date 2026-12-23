/**
 * Λατινικά Γ΄ (εξετάσεις 2027): parts Γ (grammar) and Δ (syntax). Parts Α and Β ask about the taught
 * texts and are not made here. Forms come from the rules in shared/lang/latin.ts; the sentences and the
 * names of the syntax are ours, on the points of grammar the decision names.
 */
import { LATIN_POINTS } from '../../shared/exam/places';
import { GENDERS, PERSONS, PRONOUNS, TENSES, VOICES, activeInfinitive, adverbsOf, comparativeAdjective, conjugate, declineAdjective, declineNoun, declineParticiple, degreesOf, futureParticiple, gerund, gerundive, infinitives, perfectParticiple, presentParticipleOf, superlativeAdjective, supine, type Adjective, type Gender, type Tense, type Verb, type Voice } from '../../shared/lang/latin';
import { TURNS, makeTurn, type TurnKind } from '../../shared/lang/latinTurns';
import { ADJECTIVES, NOUNS, VERBS } from '../../shared/lang/latinWords';
import { S, choice, truth, type Made, type MadeQuestion, type Maker, type Rand, type Statement } from './kit';

type Point = keyof typeof LATIN_POINTS;
const at = (p: Point): string => `latin/${p}`;
const noun = (n: string) => NOUNS.find((x) => x.nom === n)!;
const verb = (v: string) => VERBS.find((x) => x.pp[0] === v)!;
const adj = (a: string) => ADJECTIVES.find((x) => x.nom[0] === a)!;
const GEN_CASE = ['ονομαστική', 'γενική', 'δοτική', 'αιτιατική', 'κλητική', 'αφαιρετική'];
const NUM = ['ενικού', 'πληθυντικού'];

/* ---------- Forms ---------- */

interface Field { at: string; ask: string; want: string[] }
/** One item with a field for each form. */
const forms = (ask: string, marks: number, fields: Field[]): Made => ({
  item: { at: fields.map((f) => f.at), marks, ask, kind: 'words', fields: fields.map((f) => f.ask) },
  key: { k: 'words', want: fields.map((f) => f.want) }, answer: '',
});

const some = <T,>(r: Rand, xs: readonly T[], n: number): T[] => r.mix(xs).slice(0, n);
/** Two words in the same case: both may have more than one spelling. */
const pair = (a: string[], b: string[]): string[] => a.flatMap((x) => b.flatMap((y) => [`${x} ${y}`, `${y} ${x}`]));

const REGULAR = ['clarus', 'altus', 'longus', 'iustus', 'doctus', 'fortis', 'brevis', 'gravis', 'nobilis', 'utilis', 'felix', 'audax', 'prudens'];
const ER_LIS = ['miser', 'pulcher', 'aeger', 'acer', 'celer', 'facilis', 'difficilis', 'similis'];
const ODD = ['bonus', 'malus', 'magnus', 'parvus'];
const name = (a: Adjective) => a.nom.join(', ') + (a.nom.length === 1 ? ` (γεν. ${a.gen})` : '');
function degree(r: Rand, words: string[], place: Point, only?: 'comparative' | 'superlative'): Field {
  const a = adj(r.pick(words)), d = degreesOf(a), which = only ?? r.pick(['comparative', 'superlative'] as const);
  const g = r.pick(['m', 'f', 'n'] as const), k = r.int(0, 1), c = r.pick([0, 1, 2, 3, 5]);
  const table = declineAdjective(which === 'comparative' ? comparativeAdjective(d.comparative!) : superlativeAdjective(d.superlative!), g);
  return { at: at(place), ask: `${name(a)}: ${GEN_CASE[c]} ${NUM[k]} του ${which === 'comparative' ? 'συγκριτικού' : 'υπερθετικού'}, ${GENDERS[g]}`, want: table[k][c] };
}
const adverb = (r: Rand): Field => { const a = adj(r.pick(['clarus', 'longus', 'iustus', 'doctus', 'fortis', 'brevis', 'gravis', 'miser', 'pulcher', 'felix', 'prudens', 'bonus', 'malus'])); return { at: at('adverbs'), ask: `${name(a)}: επίρρημα (θετικός βαθμός)`, want: [adverbsOf(a).positive!] }; };
const adverbDegree = (r: Rand): Field => { const a = adj(r.pick(['clarus', 'longus', 'iustus', 'fortis', 'brevis', 'miser', 'pulcher', 'felix', 'bonus', 'malus'])), d = adverbsOf(a), up = r.int(0, 1); return { at: at('adverb-degrees'), ask: `${name(a)}: επίρρημα, ${up ? 'υπερθετικός' : 'συγκριτικός'} βαθμός`, want: [up ? d.superlative! : d.comparative!] }; };
const periphrastic = (r: Rand): Field => { const up = r.int(0, 1), g = r.pick(['m', 'f', 'n'] as const); return { at: at('degrees-periphrastic'), ask: `idoneus: ονομαστική ενικού του ${up ? 'υπερθετικού' : 'συγκριτικού'}, ${GENDERS[g]}`, want: [`${up ? 'maxime' : 'magis'} ${{ m: 'idoneus', f: 'idonea', n: 'idoneum' }[g]}`] }; };

const pronoun = (r: Rand): Field => {
  const p = PRONOUNS.find((x) => x.name === 'quidam')!, g = r.pick(['m', 'f', 'n'] as const), [k, c] = r.pick([[0, 1], [0, 2], [0, 3], [0, 5], [1, 0], [1, 1], [1, 2], [1, 3], [1, 5]]);
  // The neuter as a noun and as an adjective: both are right where they differ.
  return { at: at('quidam'), ask: `quidam: ${GEN_CASE[c]} ${NUM[k]}, ${GENDERS[g]}`, want: g === 'n' && !k && c === 3 ? ['quiddam', 'quoddam'] : p.forms[g]![k][c] };
};
const ox = (r: Rand): Field => { const [k, c] = r.pick([[0, 1], [0, 3], [0, 5], [1, 0], [1, 1], [1, 2]]); return { at: at('bos'), ask: `bos: ${GEN_CASE[c]} ${NUM[k]}`, want: declineNoun(noun('bos'))[k][c] }; };
const pronominal = (r: Rand): Field => { const a = adj(r.pick(['solus', 'totus', 'nullus'])), g = r.pick(['m', 'f', 'n'] as const), c = r.pick([1, 2]); return { at: at('pronominal-adjectives'), ask: `${name(a)}: ${GEN_CASE[c]} ενικού, ${GENDERS[g]}`, want: declineAdjective(a, g)[0][c] }; };

const PERFECT: Array<[string, string]> = [['urbs', 'deleo'], ['hostis', 'vinco'], ['miles', 'voco'], ['epistula', 'mitto'], ['liber', 'scribo'], ['dux', 'capio'], ['pax', 'peto'], ['legatus', 'mitto'], ['castra', 'relinquo'], ['servus', 'libero']];
const PRESENT: Array<[string, string]> = [['miles', 'pugno'], ['mater', 'amo'], ['puer', 'lego'], ['hostis', 'venio'], ['civis', 'timeo'], ['puella', 'scribo'], ['dux', 'voco'], ['consul', 'dico']];
const participle = (r: Rand, which: 'participle-perfect' | 'participle-present' | 'participle-future' | 'gerundive'): Field => {
  // timeo has no future participle.
  const [n, v] = r.pick(which === 'participle-present' ? PRESENT : which === 'participle-future' ? PRESENT.filter((x) => futureParticiple(verb(x[1]))) : PERFECT), w = noun(n), x = verb(v);
  const k = w.only === 'p' ? 1 : r.int(0, 1), c = r.pick([1, 2, 3, 5]);
  const p: Adjective | null = which === 'participle-present' ? presentParticipleOf(x) : null;
  const masc = p ? '' : which === 'participle-perfect' ? perfectParticiple(x)! : which === 'participle-future' ? futureParticiple(x)! : gerundive(x)!;
  const table = p ? declineParticiple(p, w.g) : declineAdjective(superlativeAdjective(masc), w.g);
  const title = { 'participle-perfect': 'μετοχή παθητικού παρακειμένου', 'participle-present': 'μετοχή ενεστώτα', 'participle-future': 'μετοχή μέλλοντα', gerundive: 'γερουνδιακό' }[which];
  return { at: at(which), ask: `${w.nom} + ${title} του ${x.pp[0]}: ${GEN_CASE[c]} ${NUM[k]}`, want: pair(declineNoun(w)[k][c], table[k][c]) };
};

const ACTIVE = ['amo', 'laudo', 'voco', 'moneo', 'video', 'deleo', 'ago', 'dico', 'duco', 'lego', 'mitto', 'scribo', 'vinco', 'relinquo', 'capio', 'audio', 'invenio', 'punio', 'defendo', 'moveo'];
const THIRD = ['ago', 'duco', 'lego', 'mitto', 'scribo', 'vinco', 'relinquo', 'defendo', 'capio'];
const DEPONENT3 = ['sequor', 'loquor', 'utor', 'nascor', 'proficiscor', 'patior', 'morior'];
const form = (place: Point, x: Verb, mood: 'ind' | 'subj', t: Tense, voice: Voice, p: number): Field => ({
  at: at(place), ask: `${x.pp[0]}: ${PERSONS[p]}, ${mood === 'ind' ? 'οριστική' : 'υποτακτική'} ${TENSES[t]}${x.dep || x.irr ? '' : ` ${VOICES[voice]}`}`, want: conjugate(x, mood, t, x.dep ? 'pass' : voice)[p],
});
const SUBJ: Array<[Point, Tense, Voice]> = [['subjunctive-present', 'pres', 'act'], ['subjunctive-present-passive', 'pres', 'pass'], ['subjunctive-imperfect', 'impf', 'act'], ['subjunctive-imperfect', 'impf', 'pass'], ['subjunctive-perfect', 'perf', 'act'], ['subjunctive-perfect-passive', 'perf', 'pass'], ['subjunctive-pluperfect', 'plup', 'act'], ['subjunctive-pluperfect-passive', 'plup', 'pass']];
const subjunctive = (r: Rand, i: number, v?: Verb, p?: number): Field => form(SUBJ[i][0], v ?? verb(r.pick(ACTIVE)), 'subj', SUBJ[i][1], SUBJ[i][2], p ?? r.int(0, 5));

/** A form of each point of grammar that is about forms. */
const FORMS: Partial<Record<Point, (r: Rand) => Field>> = {
  'pass-present': (r) => form('pass-present', verb(r.pick(THIRD)), 'ind', 'pres', 'pass', r.int(0, 5)),
  deponents: (r) => form('deponents', verb(r.pick(DEPONENT3)), 'ind', r.pick(['pres', 'impf', 'fut', 'perf'] as const), 'act', r.int(0, 5)),
  'pass-future': (r) => form('pass-future', verb(r.pick([...THIRD, 'audio', 'invenio', 'punio'])), 'ind', 'fut', 'pass', r.int(0, 5)),
  fio: (r) => form('fio', verb('fio'), r.pick(['ind', 'ind', 'subj'] as const), r.pick(['pres', 'impf'] as const), 'act', r.pick([0, 1, 2, 5])),
  'pass-imperfect': (r) => form('pass-imperfect', verb(r.pick([...THIRD, 'amo', 'laudo', 'moneo', 'audio', 'sequor', 'loquor', 'hortor'])), 'ind', 'impf', 'pass', r.int(0, 5)),
  'participle-perfect': (r) => participle(r, 'participle-perfect'),
  'infinitive-perfect': (r) => { const x = verb(r.pick(ACTIVE)); return { at: at('infinitive-perfect'), ask: `${x.pp[0]}: απαρέμφατο ενεργητικού παρακειμένου`, want: [infinitives(x)['perf.act']!] }; },
  quidam: pronoun, bos: ox,
  'pass-perfect': (r) => form('pass-perfect', verb(r.pick(ACTIVE)), 'ind', r.pick(['perf', 'plup', 'futp'] as const), 'pass', r.int(0, 5)),
  'infinitive-perfect-passive': (r) => { const x = verb(r.pick(ACTIVE)); return { at: at('infinitive-perfect-passive'), ask: `${x.pp[0]}: απαρέμφατο παθητικού παρακειμένου (αρσενικό, αιτιατική ενικού)`, want: [`${perfectParticiple(x)!.slice(0, -2)}um esse`] }; },
  'participle-present': (r) => participle(r, 'participle-present'), 'participle-future': (r) => participle(r, 'participle-future'),
  'infinitive-future': (r) => { const x = verb(r.pick(ACTIVE)); return { at: at('infinitive-future'), ask: `${x.pp[0]}: απαρέμφατο ενεργητικού μέλλοντα (αρσενικό, αιτιατική ενικού)`, want: [`${futureParticiple(x)!.slice(0, -2)}um esse`] }; },
  'subjunctive-present': (r) => subjunctive(r, 0), 'subjunctive-present-passive': (r) => subjunctive(r, 1), 'subjunctive-imperfect': (r) => subjunctive(r, r.pick([2, 3])), 'subjunctive-perfect': (r) => subjunctive(r, 4), 'subjunctive-perfect-passive': (r) => subjunctive(r, 5), 'subjunctive-pluperfect': (r) => subjunctive(r, 6), 'subjunctive-pluperfect-passive': (r) => subjunctive(r, 7),
  'imperative-active': (r) => { const x = verb(r.pick(ACTIVE)), p = r.pick([1, 4]); return { at: at('imperative-active'), ask: `${x.pp[0]}: ${PERSONS[p]}, προστακτική ενεργητικού ενεστώτα`, want: conjugate(x, 'imp', 'pres', 'act')[p] }; },
  'imperative-passive': (r) => { const x = verb(r.pick(['laudo', 'moneo', 'duco', 'capio', 'audio', 'sequor', 'hortor', 'loquor'])), p = r.pick([1, 4]); return { at: at('imperative-passive'), ask: `${x.pp[0]}: ${PERSONS[p]}, προστακτική ${x.dep ? 'ενεστώτα' : 'παθητικού ενεστώτα'}`, want: conjugate(x, 'imp', 'pres', 'pass')[p] }; },
  degrees: (r) => degree(r, REGULAR, 'degrees'), 'degrees-er-lis': (r) => degree(r, ER_LIS, 'degrees-er-lis', 'superlative'), 'degrees-irregular': (r) => degree(r, ODD, 'degrees-irregular'), 'degrees-periphrastic': periphrastic, adverbs: adverb, 'adverb-degrees': adverbDegree,
  eo: (r) => {
    const x = verb('eo'), mood = r.pick(['ind', 'subj'] as const), t = r.pick(['pres', 'impf', 'perf'] as const), p = r.int(0, 5), f = form('eo', x, mood, t, 'act', p);
    // The perfect has two stems: ii and ivi.
    return t === 'perf' ? { ...f, want: [...f.want, ...conjugate({ ...x, pp: ['eo', 'ivi', 'itum', 'ire'] }, mood, t, 'act')[p]] } : f;
  },
  gerund: (r) => { const x = verb(r.pick(ACTIVE)), c = r.pick([0, 1, 2, 3]), [caseName, want] = ([['γενική', 0], ['δοτική', 1], ['αιτιατική με ad', 2], ['αφαιρετική', 3]] as const)[c], g = gerund(x)!; return { at: at('gerund'), ask: `${x.pp[0]}: ${caseName} του γερουνδίου`, want: want === 2 ? [`ad ${g[want]}`, g[want]] : [g[want]] }; },
  gerundive: (r) => participle(r, 'gerundive'),
  supine: (r) => { const x = verb(r.pick(ACTIVE)), i = r.int(0, 1); return { at: at('supine'), ask: `${x.pp[0]}: ${i ? 'αφαιρετική' : 'αιτιατική'} του σουπίνου`, want: [supine(x)![i]] }; },
  'pronominal-adjectives': pronominal,
};
/** Fields without the same question twice. */
function fields(r: Rand, makers: Array<(r: Rand) => Field>): Field[] {
  const out: Field[] = [];
  for (const m of makers) for (let i = 0; i < 30; i++) { const f = m(r); if (!out.some((x) => x.ask === f.ask)) { out.push(f); break; } }
  return out;
}
const F = (...p: Point[]) => p.map((x) => FORMS[x]!);
const drill = (p: Point): Maker => ({ id: `latin-forms-${p}`, marks: 5, at: [at(p)], count: 5, make: (r) => ({ items: [forms('Να γράψετε τους τύπους που ζητούνται.', 5, fields(r, Array(5).fill(FORMS[p]!)))] }) });

const MOODS_ASK = (v: Verb, p: number, voice: Voice) => `Για τον τύπο «${conjugate(v, 'ind', 'pres', voice)[p][0]}» να γράψετε την υποτακτική, στο ίδιο πρόσωπο, στον ίδιο αριθμό και στην ίδια φωνή:`;
const chronic = (voice: Voice): ((r: Rand) => Made) => (r) => {
  const v = verb(r.pick(ACTIVE)), p = r.int(0, 5), set = SUBJ.map((s, i) => ({ s, i })).filter((x) => x.s[2] === voice);
  return forms(MOODS_ASK(v, p, voice), 6, set.map(({ i }) => ({ ...subjunctive(r, i, v, p), ask: ['ενεστώτα', 'παρατατικού', 'παρακειμένου', 'υπερσυντελίκου'][Math.floor(i / 2)] })));
};
const subjAt = (voice: Voice) => SUBJ.filter((s) => s[2] === voice).map((s) => at(s[0]));

const NOMINAL_A: Point[] = ['degrees', 'degrees-er-lis', 'degrees-irregular', 'adverbs', 'adverb-degrees'];
const NOMINAL_B: Point[] = ['quidam', 'bos', 'pronominal-adjectives', 'participle-perfect', 'participle-present'];
const VERBAL_A: Point[] = ['pass-present', 'pass-future', 'pass-perfect', 'deponents', 'eo'];
const VERBAL_B: Point[] = ['imperative-active', 'infinitive-perfect', 'infinitive-future', 'gerund', 'supine'];
const VERBAL_C: Point[] = ['fio', 'pass-imperfect', 'imperative-passive', 'infinitive-perfect-passive', 'gerundive'];
const partG = (id: string, voice: Voice, verbal: Point[], first: Point[], second: Point[]): Maker => ({
  id, marks: 30, at: [...new Set([...first, ...second, ...verbal].map(at).concat(subjAt(voice)))],
  make: (r) => ({
    items: [
      { ...forms('Να γράψετε τους τύπους που ζητούνται.', 7, fields(r, F(...first))) },
      { ...forms('Να γράψετε τους τύπους που ζητούνται. Όπου δίνονται δύο λέξεις, να συμφωνούν μεταξύ τους.', 8, fields(r, F(...second))), tied: true },
      chronic(voice)(r),
      { ...forms('Να γράψετε τους τύπους που ζητούνται.', 9, fields(r, F(...verbal))), tied: true },
    ],
  }),
});

/* ---------- Syntax: what a word is ---------- */

interface Role { at: Point; s: string; w: string; role: string; /** Names of the same kind that do not fit. */ not: [string, string, string]; how: string }
const R = (place: Point, s: string, w: string, role: string, not: [string, string, string], how: string): Role => ({ at: place, s, w, role, not, how });
export const ROLES: Role[] = [
  R('genitive', 'Liber pueri novus est.', 'pueri', 'γενική κτητική', ['γενική διαιρετική', 'γενική αντικειμενική', 'γενική της αξίας'], 'Δείχνει σε ποιον ανήκει το βιβλίο.'),
  R('genitive', 'Amor patriae milites movet.', 'patriae', 'γενική αντικειμενική', ['γενική υποκειμενική', 'γενική κτητική', 'γενική διαιρετική'], 'Αν το amor γίνει ρήμα (amant patriam), η πατρίδα είναι το αντικείμενο.'),
  R('genitive', 'Adventus hostium cives terret.', 'hostium', 'γενική υποκειμενική', ['γενική αντικειμενική', 'γενική διαιρετική', 'γενική της ιδιότητας'], 'Αν το adventus γίνει ρήμα (hostes adveniunt), οι εχθροί είναι το υποκείμενο.'),
  R('genitive', 'Multi militum in castris manserunt.', 'militum', 'γενική διαιρετική', ['γενική κτητική', 'γενική υποκειμενική', 'γενική του εγκλήματος'], 'Δηλώνει το σύνολο, από το οποίο το multi παίρνει ένα μέρος.'),
  R('genitive', 'Consul hunc agrum magni aestimat.', 'magni', 'γενική της αξίας', ['γενική κτητική', 'γενική της ιδιότητας', 'γενική αντικειμενική'], 'Με το aestimo δηλώνει πόσο αξίζει κάτι, αόριστα.'),
  R('genitive', 'Dux militem proditionis accusat.', 'proditionis', 'γενική του εγκλήματος', ['γενική της αξίας', 'γενική υποκειμενική', 'γενική διαιρετική'], 'Με το δικανικό ρήμα accuso δηλώνει την κατηγορία.'),
  R('quality', 'Puer decem annorum librum legit.', 'annorum', 'γενική της ιδιότητας', ['γενική κτητική', 'γενική διαιρετική', 'γενική του εγκλήματος'], 'Με αριθμητικό (decem) δηλώνει ηλικία, άρα ιδιότητα του puer.'),
  R('quality', 'Vir magna virtute urbem servavit.', 'virtute', 'αφαιρετική της ιδιότητας', ['αφαιρετική του μέσου', 'αφαιρετική της αναφοράς', 'αφαιρετική της αιτίας'], 'Με επίθετο (magna) περιγράφει το vir: άνδρας με μεγάλη ανδρεία.'),
  R('dative', 'Magister puero librum dat.', 'puero', 'έμμεσο αντικείμενο του dat', ['δοτική προσωπική κτητική', 'δοτική του σκοπού', 'δοτική αντικειμενική στο librum'], 'Το do είναι δίπτωτο: άμεσο αντικείμενο librum, έμμεσο puero.'),
  R('dative', 'Est mihi liber.', 'mihi', 'δοτική προσωπική κτητική', ['έμμεσο αντικείμενο', 'δοτική του σκοπού', 'δοτική προσωπική του ποιητικού αιτίου'], 'Est + δοτική σημαίνει «έχω»: έχω ένα βιβλίο.'),
  R('dative', 'Haec res civibus utilis est.', 'civibus', 'δοτική αντικειμενική στο utilis', ['δοτική προσωπική κτητική', 'δοτική του σκοπού', 'έμμεσο αντικείμενο'], 'Εξαρτάται από το επίθετο utilis.'),
  R('dative', 'Consul civibus auxilio venit.', 'auxilio', 'δοτική του σκοπού', ['δοτική προσωπική κτητική', 'αφαιρετική του μέσου', 'έμμεσο αντικείμενο'], 'Auxilio venire: έρχομαι για βοήθεια. Δίπλα της υπάρχει δοτική προσωπική (civibus).'),
  R('gerundive-agent', 'Urbs militibus defendenda est.', 'militibus', 'δοτική προσωπική του ποιητικού αιτίου', ['δοτική προσωπική κτητική', 'αφαιρετική του ποιητικού αιτίου', 'δοτική του σκοπού'], 'Στην παθητική περιφραστική συζυγία (defendenda est) το πρόσωπο που πρέπει να ενεργήσει μπαίνει σε δοτική.'),
  R('ablative', 'Miles hostem gladio interfecit.', 'gladio', 'αφαιρετική του οργάνου', ['αφαιρετική του τρόπου', 'αφαιρετική της αιτίας', 'αφαιρετική της αναφοράς'], 'Δηλώνει με τι σκότωσε.'),
  R('ablative', 'Puella magna voce clamat.', 'voce', 'αφαιρετική του τρόπου', ['αφαιρετική του οργάνου', 'αφαιρετική της αξίας', 'αφαιρετική του χρόνου'], 'Δηλώνει πώς φωνάζει.'),
  R('ablative', 'Consul virtute omnes superat.', 'virtute', 'αφαιρετική της αναφοράς', ['αφαιρετική του τρόπου', 'αφαιρετική συγκριτική', 'αφαιρετική του χρόνου'], 'Δηλώνει ως προς τι ξεπερνά όλους.'),
  R('ablative', 'Hic liber multo longior est quam ille.', 'multo', 'αφαιρετική του μέτρου ή της διαφοράς', ['αφαιρετική συγκριτική', 'αφαιρετική του τρόπου', 'αφαιρετική της αξίας'], 'Δίπλα σε συγκριτικό δηλώνει πόσο διαφέρουν τα δύο.'),
  R('ablative', 'Urbs ab hostibus deletur.', 'ab hostibus', 'εμπρόθετο ποιητικό αίτιο', ['εμπρόθετος προσδιορισμός της απομάκρυνσης', 'αφαιρετική του οργάνου', 'δοτική προσωπική του ποιητικού αιτίου'], 'Παθητικό ρήμα και έμψυχο που ενεργεί: a/ab + αφαιρετική.'),
  R('cause', 'Puella gaudio lacrimat.', 'gaudio', 'αφαιρετική του εσωτερικού αναγκαστικού αιτίου', ['αφαιρετική του οργάνου', 'δοτική του σκοπού', 'αφαιρετική του χρόνου'], 'Η χαρά είναι μέσα στο πρόσωπο που κλαίει: εσωτερικό αναγκαστικό αίτιο.'),
  R('second-term', 'Filius matre altior est.', 'matre', 'αφαιρετική συγκριτική (β΄ όρος σύγκρισης)', ['αφαιρετική του μέτρου ή της διαφοράς', 'αφαιρετική της αναφοράς', 'αφαιρετική της καταγωγής'], 'Ισοδυναμεί με quam mater.'),
  R('second-term', 'Dux prudentior quam milites est.', 'quam milites', 'β΄ όρος σύγκρισης με quam', ['αναφορική πρόταση', 'υποκείμενο του est', 'αφαιρετική συγκριτική'], 'Μετά το quam ο β΄ όρος μπαίνει στην πτώση του α΄ όρου (dux): ονομαστική.'),
  R('time', 'Hostes nocte venerunt.', 'nocte', 'αφαιρετική του χρόνου (πότε)', ['αφαιρετική του τρόπου', 'αφαιρετική του τόπου', 'αιτιατική του χρόνου'], 'Δηλώνει πότε έγινε η πράξη.'),
  R('time', 'Miles tres annos in castris mansit.', 'annos', 'αιτιατική του χρόνου (διάρκεια)', ['αντικείμενο του mansit', 'αφαιρετική του χρόνου', 'αιτιατική της κατεύθυνσης'], 'Δηλώνει πόσον καιρό έμεινε.'),
  R('place', 'Consul Romam venit.', 'Romam', 'απρόθετη αιτιατική, κίνηση σε τόπο', ['αντικείμενο του venit', 'στάση σε τόπο', 'απομάκρυνση από τόπο'], 'Όνομα πόλης: η κατεύθυνση δηλώνεται με σκέτη αιτιατική.'),
  R('place', 'Poeta Romae vivit.', 'Romae', 'γενική (παλιά τοπική), στάση σε τόπο', ['γενική κτητική', 'δοτική προσωπική', 'κίνηση σε τόπο'], 'Όνομα πόλης α΄ κλίσης ενικού αριθμού: στάση σε τόπο με -ae.'),
  R('place', 'Legatus Roma venit.', 'Roma', 'απρόθετη αφαιρετική, απομάκρυνση από τόπο', ['υποκείμενο του venit', 'κίνηση σε τόπο', 'στάση σε τόπο'], 'Όνομα πόλης: η απομάκρυνση δηλώνεται με σκέτη αφαιρετική.'),
  R('place', 'Dux exercitum in Italiam ducit.', 'in Italiam', 'εμπρόθετος προσδιορισμός, κίνηση σε τόπο', ['εμπρόθετος προσδιορισμός, στάση σε τόπο', 'εμπρόθετος προσδιορισμός του σκοπού', 'εμπρόθετος προσδιορισμός του χρόνου'], 'Το in με αιτιατική δηλώνει κίνηση, με αφαιρετική στάση.'),
  R('acc-infinitive', 'Nuntius dicit hostes venire.', 'hostes', 'υποκείμενο του απαρεμφάτου venire', ['αντικείμενο του dicit', 'υποκείμενο του dicit', 'αντικείμενο του venire'], 'Αιτιατική με απαρέμφατο: άλλος λέει (nuntius) και άλλοι έρχονται (hostes), άρα ετεροπροσωπία.'),
  R('acc-infinitive', 'Puer putat matrem dormire.', 'dormire', 'ειδικό απαρέμφατο, αντικείμενο του putat', ['τελικό απαρέμφατο, αντικείμενο του putat', 'υποκείμενο του putat', 'κατηγορούμενο στο puer'], 'Το putat είναι δοξαστικό ρήμα και παίρνει ειδικό απαρέμφατο.'),
  R('participle-use', 'Puer librum legens matrem audit.', 'legens', 'χρονική μετοχή, συνημμένη στο υποκείμενο', ['χρονική μετοχή, απόλυτη', 'κατηγορηματική μετοχή', 'επιθετική μετοχή'], 'Αναφέρεται στο υποκείμενο puer και δηλώνει το σύγχρονο: ενώ διαβάζει.'),
  R('participle-use', 'Pater puellam scribentem videt.', 'scribentem', 'κατηγορηματική μετοχή', ['χρονική μετοχή, απόλυτη', 'υποκείμενο του videt', 'τελική μετοχή'], 'Εξαρτάται από ρήμα αίσθησης (videt) και αναφέρεται στο αντικείμενό του.'),
  R('ablative-absolute', 'Hostibus victis dux Romam rediit.', 'victis', 'χρονική μετοχή σε απόλυτη αφαιρετική', ['χρονική μετοχή, συνημμένη στο υποκείμενο', 'επιθετική μετοχή', 'κατηγορηματική μετοχή'], 'Το υποκείμενό της (hostibus) δεν έχει άλλη θέση στην πρόταση.'),
  R('supine', 'Legati venerunt pacem petitum.', 'petitum', 'σουπίνο που δηλώνει τον σκοπό', ['μετοχή στο pacem', 'αντικείμενο του venerunt', 'σουπίνο της αναφοράς'], 'Σουπίνο σε -um μετά από ρήμα κίνησης (venerunt).'),
  R('supine', 'Haec res facilis dictu est.', 'dictu', 'σουπίνο σε αφαιρετική της αναφοράς', ['σουπίνο που δηλώνει τον σκοπό', 'αφαιρετική του οργάνου', 'υποκείμενο του est'], 'Σουπίνο σε -u δίπλα σε επίθετο (facilis): εύκολο να το πεις.'),
  R('gerund', 'Pueri legendo discunt.', 'legendo', 'αφαιρετική γερουνδίου, δηλώνει τον τρόπο', ['δοτική του σκοπού', 'γερουνδιακή έλξη', 'σουπίνο της αναφοράς'], 'Γερούνδιο: μαθαίνουν με το διάβασμα.'),
  R('gerundive-attraction', 'Dux consilium urbis delendae cepit.', 'delendae', 'γερουνδιακό σε γερουνδιακή έλξη', ['γερούνδιο σε γενική', 'μετοχή μέλλοντα', 'κατηγορούμενο στο consilium'], 'Αντί για urbem delendi: το αντικείμενο παίρνει την πτώση του γερουνδίου και το γερουνδιακό συμφωνεί μαζί του.'),
  R('periphrastic-passive', 'Pax civibus petenda est.', 'petenda est', 'παθητική περιφραστική συζυγία, δηλώνει το πρέπει', ['παρακείμενος παθητικής φωνής', 'ενεργητική περιφραστική συζυγία', 'γερουνδιακή έλξη'], 'Γερουνδιακό + sum: πρέπει να ζητηθεί.'),
];
/** Which clause it is. */
const C = (place: Point, s: string, w: string, role: string, not: [string, string, string], how: string): Role => ({ at: place, s, w, role, not, how });
export const CLAUSES: Role[] = [
  C('causal', 'Milites gaudent quod hostes fugerunt.', 'quod hostes fugerunt', 'αιτιολογική με οριστική: αντικειμενική αιτιολογία', ['αιτιολογική με υποτακτική: υποκειμενική αιτιολογία', 'αναφορική', 'τελική'], 'Quod με οριστική: η αιτία παρουσιάζεται ως γεγονός.'),
  C('causal', 'Dux milites punivit quod fugissent.', 'quod fugissent', 'αιτιολογική με υποτακτική: υποκειμενική αιτιολογία', ['αιτιολογική με οριστική: αντικειμενική αιτιολογία', 'χρονική', 'πλάγια ερωτηματική'], 'Quod με υποτακτική: την αιτία τη δίνει ο dux, όχι ο συγγραφέας.'),
  C('final', 'Dux milites misit ut urbem defenderent.', 'ut urbem defenderent', 'επιρρηματική τελική', ['επιρρηματική συμπερασματική', 'βουλητική', 'χρονική'], 'Δηλώνει τον σκοπό. Στην κύρια δεν υπάρχει δεικτική λέξη (tam, ita).'),
  C('consecutive', 'Miles tam fortis erat ut omnes eum timerent.', 'ut omnes eum timerent', 'επιρρηματική συμπερασματική', ['επιρρηματική τελική', 'βουλητική', 'παραβολική'], 'Το tam της κύριας προετοιμάζει το αποτέλεσμα.'),
  C('consecutive-noun', 'Accidit ut puer librum relinqueret.', 'ut puer librum relinqueret', 'ουσιαστική συμπερασματική, υποκείμενο του accidit', ['επιρρηματική συμπερασματική', 'επιρρηματική τελική', 'βουλητική, αντικείμενο'], 'Το απρόσωπο accidit (συνέβη) χρειάζεται υποκείμενο.'),
  C('volitive', 'Consul militibus imperat ut maneant.', 'ut maneant', 'βουλητική, αντικείμενο του imperat', ['επιρρηματική τελική', 'επιρρηματική συμπερασματική', 'πλάγια ερωτηματική'], 'Το impero είναι ρήμα που δηλώνει προσταγή.'),
  C('fear', 'Cives timent ne hostes veniant.', 'ne hostes veniant', 'ενδοιαστική, αντικείμενο του timent', ['επιρρηματική τελική αρνητική', 'βουλητική αρνητική', 'πλάγια ερωτηματική'], 'Μετά από ρήμα φόβου· το ne δείχνει φόβο μήπως γίνει κάτι.'),
  C('indirect-question', 'Pater nescit quis venerit.', 'quis venerit', 'πλάγια ερωτηματική, αντικείμενο του nescit', ['αναφορική', 'βουλητική', 'αιτιολογική'], 'Εισάγεται με ερωτηματική αντωνυμία και εκφέρεται με υποτακτική.'),
  C('temporal', 'Postquam hostes venerunt, cives fugerunt.', 'Postquam hostes venerunt', 'χρονική, δηλώνει το προτερόχρονο', ['χρονική, δηλώνει το υστερόχρονο', 'αιτιολογική', 'υποθετική'], 'Postquam + οριστική παρακειμένου: πρώτα ήρθαν, μετά έφυγαν.'),
  C('dum', 'Dum milites pugnant, dux epistulam scripsit.', 'Dum milites pugnant', 'χρονική με οριστική ενεστώτα: πράξη σε εξέλιξη', ['υποθετική', 'χρονική, δηλώνει το προτερόχρονο', 'τελική'], 'Dum + ενεστώτας: πράξη που συνεχίζεται, ενώ γίνεται μια άλλη.'),
  C('cum-historic', 'Cum dux milites vocavisset, omnes venerunt.', 'Cum dux milites vocavisset', 'χρονική με τον ιστορικό cum', ['υποθετική', 'τελική', 'παραβολική'], 'Cum με υποτακτική υπερσυντελίκου, εξάρτηση από παρακείμενο: το προτερόχρονο στο παρελθόν.'),
  C('quod', 'Bene facis quod amicum iuvas.', 'quod amicum iuvas', 'ουσιαστική με το quod', ['αναφορική', 'επιρρηματική τελική', 'πλάγια ερωτηματική'], 'Μετά από bene facio το quod εισάγει ουσιαστική πρόταση με οριστική.'),
  C('adversative', 'Quamquam aeger est, puer librum legit.', 'Quamquam aeger est', 'εναντιωματική', ['αιτιολογική', 'υποθετική', 'χρονική'], 'Quamquam + οριστική: κάτι πραγματικό που δεν εμποδίζει το κύριο νόημα.'),
  C('conditional-comparative', 'Servus tacet quasi nihil audiverit.', 'quasi nihil audiverit', 'υποθετική παραβολική', ['υποθετική', 'αιτιολογική', 'συμπερασματική'], 'Quasi + υποτακτική: σαν να μην άκουσε τίποτα.'),
  C('relative', 'Puer, qui librum legit, a magistro laudatur.', 'qui librum legit', 'αναφορική προσδιοριστική στο puer', ['αναφορική τελική', 'πλάγια ερωτηματική', 'αιτιολογική'], 'Εισάγεται με αναφορική αντωνυμία και εκφέρεται με οριστική.'),
  C('relative', 'Consul legatos misit qui pacem peterent.', 'qui pacem peterent', 'αναφορική τελική', ['αναφορική προσδιοριστική', 'πλάγια ερωτηματική', 'ενδοιαστική'], 'Υποτακτική μετά από ρήμα αποστολής (misit): για να ζητήσουν ειρήνη.'),
  C('conditional', 'Si hoc dicis, a patre audiris.', 'Si hoc dicis', 'υπόθεση ανοιχτή (α΄ είδος)', ['υπόθεση αντίθετη του πραγματικού στο παρόν', 'υπόθεση αντίθετη του πραγματικού στο παρελθόν', 'υπόθεση δυνατή ή πιθανή'], 'Οριστική στην υπόθεση και στην απόδοση.'),
  C('conditional', 'Si hoc diceres, a patre audireris.', 'Si hoc diceres', 'υπόθεση αντίθετη του πραγματικού στο παρόν', ['υπόθεση ανοιχτή (α΄ είδος)', 'υπόθεση αντίθετη του πραγματικού στο παρελθόν', 'υπόθεση δυνατή ή πιθανή'], 'Υποτακτική παρατατικού στην υπόθεση και στην απόδοση.'),
  C('conditional', 'Si hoc dixisses, a patre auditus esses.', 'Si hoc dixisses', 'υπόθεση αντίθετη του πραγματικού στο παρελθόν', ['υπόθεση ανοιχτή (α΄ είδος)', 'υπόθεση αντίθετη του πραγματικού στο παρόν', 'υπόθεση δυνατή ή πιθανή'], 'Υποτακτική υπερσυντελίκου στην υπόθεση και στην απόδοση.'),
];
const askRole = (x: Role) => `Τι είναι συντακτικά το «${x.w}» στην πρόταση «${x.s}»;`;
const roleChoice = (r: Rand, x: Role, marks = 2): Made => choice(r, { at: at(x.at), marks, ask: askRole(x), options: [x.role, ...x.not], how: x.how });

/** Five words to five names, with two names left over. No name may fit two of the words. */
function roleMatch(r: Rand, marks: number): Made {
  const mixed = r.mix(ROLES), picked: Role[] = [];
  for (const x of mixed) if (picked.length < 5 && !picked.some((y) => y.role === x.role)) picked.push(x);
  const extra = r.mix(mixed.filter((x) => !picked.some((y) => y.role === x.role)).map((x) => x.role)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 2);
  const right = r.mix([...picked.map((x) => x.role), ...extra]);
  return {
    item: { at: picked.map((x) => at(x.at)), marks, ask: 'Να αντιστοιχίσετε κάθε λέξη ή φράση σε εισαγωγικά με τον συντακτικό της χαρακτηρισμό. Δύο χαρακτηρισμοί περισσεύουν.', kind: 'match', left: picked.map((x) => `«${x.w}»: ${x.s}`), right },
    key: { k: 'match', right: picked.map((x) => right.indexOf(x.role)) }, answer: '', how: picked.map((x, i) => `${i + 1}. ${x.how}`).join(' '),
  };
}

/* ---------- Syntax: turning a sentence round ---------- */

const TURN_AT: Record<TurnKind, Point> = {
  passive: 'ablative', active: 'ablative', accInf: 'acc-infinitive', question: 'indirect-question', ablAbs: 'ablative-absolute', ablAbsPresent: 'ablative-absolute', cum: 'cum-historic', prohibition: 'prohibition',
  duty: 'periphrastic-passive', purposeGerundive: 'gerundive-attraction', purposeCausa: 'gerundive-attraction', purposeSupine: 'supine', conditional: 'conditional',
};
function turn(r: Rand, kind: TurnKind, marks: number): Made {
  const t = makeTurn(r, kind);
  return { item: { at: at(TURN_AT[kind]), marks, ask: `${t.ask} «${t.from}»`, kind: 'words', fields: [''] }, key: { k: 'words', want: [t.want], from: t.from }, answer: t.want.join(' ή '), how: t.steps.join(' ') };
}
const turnMaker = (kind: TurnKind): Maker => ({ id: `latin-turn-${kind}`, marks: 4, at: [at(TURN_AT[kind])], make: (r) => ({ items: [turn(r, kind, 4)] }) });

/* ---------- Statements ---------- */

export const LATIN_TF: Statement[] = [
  S(at('ablative'), true, 'Το ποιητικό αίτιο, όταν είναι έμψυχο, εκφέρεται με a ή ab και αφαιρετική.', 'Έμψυχο: a/ab + αφαιρετική. Άψυχο: σκέτη αφαιρετική.'),
  S(at('ablative'), false, 'Το άψυχο ποιητικό αίτιο εκφέρεται με ab και αφαιρετική.', 'Το άψυχο ποιητικό αίτιο εκφέρεται με σκέτη αφαιρετική.'),
  S(at('ablative-absolute'), true, 'Στην απόλυτη αφαιρετική το υποκείμενο της μετοχής δεν έχει άλλη συντακτική θέση στην πρόταση.', 'Γι’ αυτό λέγεται απόλυτη. Αν είχε, η μετοχή θα ήταν συνημμένη.'),
  S(at('ablative-absolute'), false, 'Η μετοχή παρακειμένου στην απόλυτη αφαιρετική δηλώνει το σύγχρονο.', 'Η μετοχή παρακειμένου δηλώνει το προτερόχρονο, η μετοχή ενεστώτα το σύγχρονο.'),
  S(at('participle-present'), false, 'Η λατινική μετοχή ενεστώτα έχει παθητική σημασία.', 'Η μετοχή ενεστώτα έχει ενεργητική σημασία: amans, αυτός που αγαπά.'),
  S(at('participle-present'), true, 'Στην απόλυτη αφαιρετική η μετοχή ενεστώτα λήγει στην αφαιρετική του ενικού σε -e.', 'Ως μετοχή παίρνει -e, ως επίθετο -i.'),
  S(at('acc-infinitive'), true, 'Στο ειδικό απαρέμφατο το υποκείμενο μπαίνει σε αιτιατική.', 'Και όταν είναι το ίδιο με το υποκείμενο του ρήματος, μπαίνει κανονικά σε αιτιατική (me, te, se…).'),
  S(at('acc-infinitive'), false, 'Ειδικό απαρέμφατο παίρνουν τα ρήματα που σημαίνουν θέληση και προσταγή.', 'Ειδικό απαρέμφατο παίρνουν τα λεκτικά, τα δοξαστικά, τα γνωστικά και τα αισθητικά ρήματα.'),
  S(at('sequence'), true, 'Μετά από ιστορικό χρόνο, το σύγχρονο δηλώνεται με υποτακτική παρατατικού.', 'Εξάρτηση από ιστορικό χρόνο: παρατατικός για το σύγχρονο, υπερσυντέλικος για το προτερόχρονο.'),
  S(at('sequence'), true, 'Μετά από αρκτικό χρόνο, το προτερόχρονο δηλώνεται με υποτακτική παρακειμένου.', 'Εξάρτηση από αρκτικό χρόνο: ενεστώτας για το σύγχρονο, παρακείμενος για το προτερόχρονο.'),
  S(at('sequence'), false, 'Μετά από ιστορικό χρόνο, το προτερόχρονο δηλώνεται με υποτακτική παρακειμένου.', 'Μετά από ιστορικό χρόνο χρειάζεται υποτακτική υπερσυντελίκου.'),
  S(at('final'), true, 'Οι τελικές προτάσεις εκφέρονται πάντα με υποτακτική.', 'Ο σκοπός είναι κάτι που το θέλει κάποιος, όχι γεγονός: ut ή ne με υποτακτική.'),
  S(at('final'), false, 'Στις τελικές προτάσεις η άρνηση είναι ut non.', 'Στις τελικές η άρνηση είναι ne. Το ut non ανήκει στις συμπερασματικές.'),
  S(at('consecutive'), true, 'Στην αρνητική συμπερασματική πρόταση χρησιμοποιείται το ut non.', 'Ne έχουν οι τελικές και οι βουλητικές, ut non οι συμπερασματικές.'),
  S(at('consecutive'), false, 'Οι συμπερασματικές προτάσεις εκφέρονται με οριστική.', 'Εκφέρονται με υποτακτική, γιατί το αποτέλεσμα θεωρείται υποκειμενική κατάσταση.'),
  S(at('causal'), true, 'Το quod με υποτακτική δηλώνει υποκειμενική αιτιολογία.', 'Με οριστική η αιτιολογία είναι αντικειμενική, με υποτακτική υποκειμενική.'),
  S(at('causal'), false, 'Ο αιτιολογικός cum συντάσσεται με οριστική.', 'Ο αιτιολογικός cum συντάσσεται με υποτακτική.'),
  S(at('cum-historic'), true, 'Ο ιστορικός (διηγηματικός) cum συντάσσεται με υποτακτική παρατατικού ή υπερσυντελίκου.', 'Παρατατικός για το σύγχρονο και υπερσυντέλικος για το προτερόχρονο, πάντα στο παρελθόν.'),
  S(at('cum-historic'), false, 'Ο ιστορικός cum χρησιμοποιείται για πράξεις στο παρόν.', 'Χρησιμοποιείται μόνο για το παρελθόν.'),
  S(at('indirect-question'), true, 'Οι πλάγιες ερωτήσεις εκφέρονται με υποτακτική.', 'Η ερώτηση εξαρτάται από ρήμα και το περιεχόμενό της δηλώνεται ως υποκειμενικό.'),
  S(at('indirect-question'), false, 'Για το υστερόχρονο στις πλάγιες ερωτήσεις χρησιμοποιείται υποτακτική μέλλοντα.', 'Υποτακτική μέλλοντα δεν υπάρχει: χρησιμοποιείται η ενεργητική περιφραστική συζυγία (-urus sim, -urus essem).'),
  S(at('fear'), true, 'Μετά από ρήμα φόβου, το ne δηλώνει φόβο μήπως γίνει κάτι ανεπιθύμητο.', 'Ne: φόβος μήπως γίνει. Ut ή ne non: φόβος μήπως δεν γίνει.'),
  S(at('fear'), false, 'Το timeo ut veniat σημαίνει «φοβάμαι μήπως έρθει».', 'Με ut σημαίνει «φοβάμαι μήπως δεν έρθει».'),
  S(at('volitive'), true, 'Οι βουλητικές προτάσεις είναι ουσιαστικές προτάσεις.', 'Είναι υποκείμενο ή αντικείμενο ρημάτων που σημαίνουν θέληση, προτροπή ή προσταγή.'),
  S(at('volitive'), false, 'Οι βουλητικές προτάσεις δηλώνουν τον σκοπό και είναι επιρρηματικές.', 'Οι επιρρηματικές που δηλώνουν σκοπό είναι οι τελικές.'),
  S(at('conditional'), true, 'Υποτακτική παρατατικού στην υπόθεση και στην απόδοση δηλώνει κάτι αντίθετο του πραγματικού στο παρόν.', 'Για το παρελθόν χρειάζεται υποτακτική υπερσυντελίκου.'),
  S(at('conditional'), false, 'Υποτακτική ενεστώτα στην υπόθεση και στην απόδοση δηλώνει κάτι αντίθετο του πραγματικού.', 'Δηλώνει δυνατή ή πιθανή υπόθεση.'),
  S(at('second-term'), true, 'Ο β΄ όρος της σύγκρισης μπορεί να μπει σε σκέτη αφαιρετική ή με το quam στην πτώση του α΄ όρου.', 'Altior matre ή altior quam mater.'),
  S(at('second-term'), false, 'Με το quam ο β΄ όρος μπαίνει πάντα σε ονομαστική.', 'Μπαίνει στην πτώση του α΄ όρου.'),
  S(at('degrees-er-lis'), true, 'Τα επίθετα σε -er σχηματίζουν τον υπερθετικό σε -errimus.', 'pulcher: pulcherrimus.'),
  S(at('degrees-er-lis'), false, 'Όλα τα επίθετα σε -lis σχηματίζουν τον υπερθετικό σε -illimus.', 'Μόνο λίγα (facilis, difficilis, similis, dissimilis, humilis, gracilis). Το nobilis κάνει nobilissimus.'),
  S(at('adverb-degrees'), true, 'Ο συγκριτικός βαθμός του επιρρήματος είναι ίδιος με την αιτιατική ενικού του ουδετέρου του συγκριτικού επιθέτου.', 'fortius: πιο ανδρείο και πιο ανδρεία.'),
  S(at('adverb-degrees'), false, 'Ο υπερθετικός βαθμός του επιρρήματος λήγει σε -iter.', 'Λήγει σε -e (fortissime). Σε -iter λήγει ο θετικός βαθμός πολλών επιρρημάτων.'),
  S(at('place'), true, 'Η κίνηση σε πόλη δηλώνεται με σκέτη αιτιατική.', 'Romam venit. Με ονόματα χωρών χρειάζεται in ή ad.'),
  S(at('place'), false, 'Η στάση σε πόλη δηλώνεται πάντα με in και αφαιρετική.', 'Με ονόματα πόλεων δεν μπαίνει in: Romae, Athenis.'),
  S(at('time'), true, 'Η διάρκεια δηλώνεται με αιτιατική.', 'tres annos: επί τρία χρόνια.'),
  S(at('time'), false, 'Το πότε έγινε κάτι δηλώνεται με σκέτη αιτιατική.', 'Δηλώνεται με αφαιρετική: nocte, eo anno.'),
  S(at('gerundive-agent'), true, 'Στην παθητική περιφραστική συζυγία το πρόσωπο που ενεργεί μπαίνει σε δοτική.', 'Urbs militibus defendenda est.'),
  S(at('gerundive-agent'), false, 'Το ποιητικό αίτιο του γερουνδιακού εκφέρεται κανονικά με ab και αφαιρετική.', 'Εκφέρεται κανονικά με δοτική προσωπική. Με ab μπαίνει μόνο για να μη γίνει σύγχυση με άλλη δοτική.'),
  S(at('gerundive'), true, 'Το γερουνδιακό είναι ρηματικό επίθετο με παθητική σημασία.', 'Κλίνεται όπως το bonus, -a, -um και συμφωνεί με ουσιαστικό.'),
  S(at('gerund'), false, 'Το γερούνδιο έχει ονομαστική και πληθυντικό αριθμό.', 'Έχει μόνο ενικό και μόνο γενική, δοτική, αιτιατική (με πρόθεση) και αφαιρετική. Για ονομαστική χρησιμοποιείται το απαρέμφατο.'),
  S(at('gerundive-attraction'), true, 'Η γερουνδιακή έλξη είναι υποχρεωτική, όταν το γερούνδιο έχει αντικείμενο σε αιτιατική και είναι εμπρόθετο ή σε δοτική.', 'Σε γενική και σε απρόθετη αφαιρετική είναι προαιρετική.'),
  S(at('supine'), true, 'Το σουπίνο σε -um δηλώνει τον σκοπό μετά από ρήματα που σημαίνουν κίνηση.', 'Venerunt pacem petitum.'),
  S(at('supine'), false, 'Το σουπίνο σε -u δηλώνει τον σκοπό.', 'Δηλώνει την αναφορά, δίπλα σε επίθετα: facile dictu.'),
  S(at('prohibition'), true, 'Η απαγόρευση στο β΄ πρόσωπο εκφράζεται με ne και υποτακτική παρακειμένου.', 'Ή με noli / nolite και απαρέμφατο ενεστώτα.'),
  S(at('prohibition'), false, 'Μετά το noli ακολουθεί υποτακτική.', 'Ακολουθεί απαρέμφατο ενεστώτα.'),
  S(at('deponents'), true, 'Τα αποθετικά ρήματα έχουν παθητικούς τύπους και ενεργητική σημασία.', 'sequor: ακολουθώ.'),
  S(at('deponents'), false, 'Τα αποθετικά ρήματα δεν έχουν κανέναν ενεργητικό τύπο.', 'Ενεργητικούς τύπους έχουν η μετοχή ενεστώτα, η μετοχή και το απαρέμφατο μέλλοντα, το γερούνδιο και το σουπίνο.'),
  S(at('infinitive-future'), true, 'Στο απαρέμφατο του ενεργητικού μέλλοντα η μετοχή συμφωνεί με το υποκείμενο.', 'puellam venturam esse, pueros venturos esse.'),
  S(at('fio'), true, 'Το fio χρησιμοποιείται ως παθητικό του facio στους χρόνους του ενεστώτα.', 'facio, αλλά παθητικό: fio, factus sum, fieri.'),
  S(at('adversative'), true, 'Το quamquam συντάσσεται κανονικά με οριστική.', 'Δηλώνει εναντίωση προς κάτι πραγματικό.'),
  S(at('concessive'), true, 'Το licet, όταν εισάγει παραχωρητική πρόταση, συντάσσεται με υποτακτική.', 'Η παραχώρηση δηλώνει κάτι υποθετικό, άρα υποτακτική.'),
  S(at('concessive'), false, 'Το etiamsi σημαίνει «επειδή».', 'Σημαίνει «ακόμα κι αν».'),
  S(at('temporal'), true, 'Το postquam συντάσσεται κανονικά με οριστική παρακειμένου.', 'Δηλώνει ότι η πράξη της πρότασης έγινε πριν από την κύρια.'),
  S(at('quod'), true, 'Μετά από ρήματα ψυχικού πάθους (gaudeo, doleo) το quod εισάγει αιτιολογική πρόταση.', 'Ουσιαστική είναι κυρίως μετά από εκφράσεις όπως bene facio και accedit.'),
  S(at('consecutive-noun'), true, 'Το accidit ut και το fit ut παίρνουν ουσιαστική συμπερασματική πρόταση ως υποκείμενο.', 'Τα απρόσωπα που σημαίνουν «συμβαίνει» παίρνουν ut (ut non) με υποτακτική.'),
  S(at('conditional-comparative'), false, 'Το quasi συντάσσεται με οριστική.', 'Συντάσσεται με υποτακτική: η σύγκριση είναι υποθετική.'),
  S(at('dum'), false, 'Το dum, όταν σημαίνει «ενώ» για πράξη σε εξέλιξη, συντάσσεται με υποτακτική.', 'Συντάσσεται με οριστική ενεστώτα, ακόμα και όταν η πράξη είναι στο παρελθόν.'),
  S(at('pronominal-adjectives'), true, 'Τα αντωνυμικά επίθετα λήγουν σε -ius στη γενική και σε -i στη δοτική του ενικού.', 'totius, toti και στα τρία γένη.'),
];

/* ---------- The parts ---------- */

const D_PAIRS: Array<[TurnKind[], TurnKind[]]> = [[['passive', 'active', 'accInf'], ['ablAbs', 'cum', 'question']], [['duty', 'prohibition', 'conditional'], ['ablAbsPresent', 'purposeGerundive', 'purposeCausa', 'purposeSupine']]];
const partD = (id: string, [one, two]: [TurnKind[], TurnKind[]]): Maker => ({
  id, marks: 30, at: [...new Set([...ROLES.map((x) => at(x.at)), ...LATIN_TF.map((s) => s.at), ...[...one, ...two].map((k) => at(TURN_AT[k]))])],
  make: (r) => ({ items: [roleMatch(r, 10), { ...truth(r, LATIN_TF, 5), tied: true }, turn(r, r.pick(one), 8), { ...turn(r, r.pick(two), 7), tied: true }] }),
});
export const LATIN: { Γ: Maker[]; Δ: Maker[] } = {
  Γ: [partG('latin-G1', 'act', VERBAL_A, NOMINAL_A, NOMINAL_B), partG('latin-G2', 'pass', VERBAL_B, NOMINAL_A, NOMINAL_B), partG('latin-G3', 'act', VERBAL_C, NOMINAL_A, NOMINAL_B)],
  Δ: D_PAIRS.map((p, i) => partD(`latin-D${i + 1}`, p)),
};
export const LATIN_EXERCISES: Maker[] = [...(Object.keys(FORMS) as Point[]).map(drill), ...TURNS.map((t) => turnMaker(t.id))];
export const LATIN_SINGLES: Array<{ at: string; make: (r: Rand) => MadeQuestion }> = [...ROLES, ...CLAUSES].map((x) => ({ at: at(x.at), make: (r) => ({ items: [roleChoice(r, x)] }) }));
