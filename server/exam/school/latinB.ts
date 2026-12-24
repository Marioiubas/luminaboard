/**
 * Λατινικά, Ομάδα Προσανατολισμού Ανθρωπιστικών Σπουδών Β΄ Λυκείου (B-5302), on the form of the in-school
 * exams: translation; introduction, etymology and a set Latin phrase; two questions on forms; one on syntax.
 * Forms come from the rules in shared/lang/latin.ts, only on what each of lessons I–XV teaches.
 */
import { GENDERS, PERSONS, PRONOUNS, TENSES, VOICES, conjugate, declineAdjective, declineNoun, infinitives, type Gender, type Noun, type Tense, type Voice } from '../../../shared/lang/latin';
import { ADJECTIVES, NOUNS, VERBS } from '../../../shared/lang/latinWords';
import { lineId, type Single, S, choice, match, truth, written, type Made, type MadeQuestion, type Maker, type Rand, type Statement } from '../kit';
import { authorId, AUTHORS, BOOK_NOTE, INTRO_ASK, LATIN_INTRO_OPEN, LATIN_INTRO_TF, TRANSLATION, ages, authors, several, uniq } from '../latinTexts';
import { GAPS_B, KIN_B, LESSON_B_OPEN, LESSON_B_TF, LESSONS_B, ROLES_B, lessonB, numeral, type GapB, type KinB, type RoleB } from './latinBLessons';
import { PHRASES, type Phrase } from './latinPhrases';

const LESSONS = Object.keys(LESSONS_B).map(Number);
const lessonName = (n: number): string => `Μάθημα ${numeral(n)} (${LESSONS_B[n]})`;

/* ---------- The introduction ---------- */

/** The decision for this class names the two ages in one line. */
const here = (at: string): string => (at === 'latin/intro-early' || at === 'latin/intro-classical' ? 'latin/intro-evolution' : at);
const INTRO_TF: Statement[] = LATIN_INTRO_TF.map((s) => ({ ...s, at: here(s.at) }));
const INTRO_OPEN = LATIN_INTRO_OPEN.map((x) => ({ ...x, at: here(x.at) }));
const WRITERS = AUTHORS.map((x): (typeof AUTHORS)[number] => [here(x[0]), x[1], x[2]]);
const intro = (x: (typeof INTRO_OPEN)[number]): Made => written({ id: lineId('open', x.ask), at: x.at, marks: 10, ask: x.ask, criteria: x.criteria });

/* ---------- Where words come from ---------- */

/** Greek words of one root, or a Latin word written like another: a reader could defend both. */
const CLASH = [['μάστορας', 'μάγιστρος'], ['μάξιμουμ', 'μέγας'], ['πλήρης', 'κομπλέ'], ['ἐλεύθερος', 'λιμπρέτο']];
export const clashB = (a: KinB, b: KinB): boolean => a.w === b.w || a.greek === b.greek || CLASH.some((c) => c.includes(a.greek) && c.includes(b.greek));
function kin(r: Rand, marks: number, from: KinB[]): Made {
  const six: KinB[] = [];
  for (const x of r.mix(from)) if (six.length < 6 && !six.some((y) => clashB(x, y))) six.push(x);
  const [extra, ...five] = six;
  return several(match(r, { id: five.map((x) => `kin-${x.w}-${x.greek}`), at: '', marks, ask: 'Να αντιστοιχίσετε κάθε λατινική λέξη με την ελληνική λέξη, αρχαία ή νέα, με την οποία συνδέεται ετυμολογικά. Μία λέξη περισσεύει.', pairs: five.map((x) => [`${x.w} (Μάθημα ${numeral(x.lesson)})`, x.greek]), extra: [extra.greek], how: five.map((x) => x.how).join(' ') }), uniq(five.map((x) => lessonB(x.lesson))));
}

/* ---------- Set phrases ---------- */

export const phraseAt = (p: Phrase): string => `latin/phrase-${p.id}`;
const alike = (a: Phrase, b: Phrase): boolean => a.id === b.id || !!a.near?.includes(b.id) || !!b.near?.includes(a.id);
/** Other phrases that nobody could take for the right one, nor for each other. */
function others(r: Rand, p: Phrase, n: number): Phrase[] {
  const out: Phrase[] = [];
  for (const x of r.mix(PHRASES)) if (out.length < n && ![p, ...out].some((y) => alike(x, y))) out.push(x);
  return out;
}
const gap = (s: string): string => s.replace('___', '……');
const PHRASE_TF: Statement[] = PHRASES.flatMap((p) => [S(phraseAt(p), true, ...p.right), S(phraseAt(p), false, ...p.wrong)]);
const gapId = (p: Phrase, s: string): string => `phrase-${p.id}-gap-${p.gaps.indexOf(s) + 1}`;
const inPlace = (r: Rand, p: Phrase, s: string): Made => choice(r, { id: gapId(p, s), at: phraseAt(p), marks: 2, ask: `Ποια λατινική φράση ταιριάζει στο κενό; «${gap(s)}»`, options: [p.say, ...others(r, p, 3).map((x) => x.say)], how: `${p.say}: ${p.means}.` });
const PHRASE_SINGLES: Single[] = PHRASES.flatMap((p): Single[] => [
  { id: `phrase-${p.id}-means`, at: phraseAt(p), make: (r) => ({ items: [choice(r, { id: `phrase-${p.id}-means`, at: phraseAt(p), marks: 2, ask: `Τι σημαίνει η φράση «${p.say}»;`, options: [p.means, ...others(r, p, 3).map((x) => x.means)] })] }) },
  { id: `phrase-${p.id}-say`, at: phraseAt(p), make: (r) => ({ items: [choice(r, { id: `phrase-${p.id}-say`, at: phraseAt(p), marks: 2, ask: `Ποια λατινική φράση σημαίνει «${p.means}»;`, options: [p.say, ...others(r, p, 3).map((x) => x.say)] })] }) },
  ...p.gaps.map((s): Single => ({ id: gapId(p, s), at: phraseAt(p), make: (r) => ({ items: [inPlace(r, p, s)] }) })),
]);
function phrases(r: Rand, marks: number): Made {
  const first = r.pick(PHRASES), five = r.mix([first, ...others(r, first, 5)]), extra = five.pop()!, said = five.map((p) => r.pick(p.gaps));
  return several(match(r, { id: five.map((p, i) => gapId(p, said[i])), at: '', marks, ask: 'Να αντιστοιχίσετε κάθε πρόταση με τη λατινική φράση που ταιριάζει στο κενό της. Μία φράση περισσεύει.', pairs: five.map((p, i) => [gap(said[i]), p.say]), extra: [extra.say], how: five.map((p) => `${p.say}: ${p.means}.`).join(' ') }), five.map(phraseAt));
}

/* ---------- Forms ---------- */

interface Field { at: string; ask: string; want: string[] }
type Make = (r: Rand) => Field;
const CASE = ['ονομαστική', 'γενική', 'δοτική', 'αιτιατική', 'κλητική', 'αφαιρετική'], NUM = ['ενικού', 'πληθυντικού'];
/** Words of the lessons that the common list does not have. */
const MORE: Noun[] = [
  { nom: 'beneficium', gen: 'beneficii', g: 'n', el: 'ευεργεσία' }, { nom: 'socius', gen: 'socii', g: 'm', el: 'σύντροφος' }, { nom: 'regina', gen: 'reginae', g: 'f', el: 'βασίλισσα' }, { nom: 'magnitudo', gen: 'magnitudinis', g: 'f', el: 'μέγεθος' },
  { nom: 'speculator', gen: 'speculatoris', g: 'm', el: 'ανιχνευτής' }, { nom: 'motus', gen: 'motus', g: 'm', el: 'κίνηση' }, { nom: 'annus', gen: 'anni', g: 'm', el: 'έτος' }, { nom: 'templum', gen: 'templi', g: 'n', el: 'ναός' },
];
const word = (nom: string): Noun => (NOUNS.find((x) => x.nom === nom) ?? MORE.find((x) => x.nom === nom))!;
const one = <T,>(from: readonly T[], name: string, of: (x: T) => string): T => from.find((x) => of(x) === name)!;
/** More spellings that are good Latin; and no viris for vires, which is also a form of vir. */
const ALSO: Record<string, string[]> = { 'civitas 11': ['civitatum', 'civitatium'], 'libertas 11': ['libertatum', 'libertatium'], 'civis 05': ['cive', 'civi'], 'finis 05': ['fine', 'fini'], 'vis 13': ['vires'] };
const noun = (n: number, names: string[], cases = [1, 2, 3, 5]): Make => (r) => {
  const w = word(r.pick(names)), k = w.only === 'p' ? 1 : w.only === 's' ? 0 : r.int(0, 1);
  // vis has no genitive and no dative in the singular.
  const c = r.pick(cases.filter((x) => (k || x) && declineNoun(w)[k][x].length));
  return { at: lessonB(n), ask: `${w.nom}, ${w.gen}: ${CASE[c]} ${NUM[k]}`, want: ALSO[`${w.nom} ${k}${c}`] ?? declineNoun(w)[k][c] };
};
const adjective = (n: number, names: string[]): Make => (r) => {
  const a = one(ADJECTIVES, r.pick(names), (x) => x.nom[0]), g = r.pick(['m', 'f', 'n'] as const), k = r.int(0, 1), c = r.pick([0, 1, 2, 3, 5].filter((x) => k || x));
  return { at: lessonB(n), ask: `${a.nom.join(', ')}${a.nom.length === 1 ? ` (γεν. ${a.gen})` : ''}: ${CASE[c]} ${NUM[k]}, ${GENDERS[g]}`, want: declineAdjective(a, g)[k][c] };
};
const PERFECT: Tense[] = ['perf', 'plup', 'futp'];
const CALLED: Record<string, string> = { is: 'is, ea, id', qui: 'qui, quae, quod', hic: 'hic, haec, hoc', ille: 'ille, illa, illud', ipse: 'ipse, ipsa, ipsum', idem: 'idem, eadem, idem' };
const pronoun = (n: number, names: string[]): Make => (r) => {
  const p = one(PRONOUNS, r.pick(names), (x) => x.name), g: Gender = r.pick(['m', 'f', 'n'] as const), k = r.int(0, 1), c = r.pick([1, 2, 3, 5].filter((x) => k || x));
  return p.forms.mfn ? { at: lessonB(n), ask: `${p.name}: αιτιατική ${NUM[k]}`, want: p.forms.mfn[k][3] } : { at: lessonB(n), ask: `${CALLED[p.name]}: ${CASE[c]} ${NUM[k]}, ${GENDERS[g]}`, want: p.forms[g]![k][c] };
};
/** The perfect without its v, which the book teaches too: petii, audisti, amarunt. */
const short = (f: string): string[] => [f, f.replace(/([aei])v[ie](?=st|r(?!e$))/, (m, a: string) => (a === 'i' && m.endsWith('e') ? 'ie' : a)), f.replace(/iv(?=[ie])/, 'i')];
const verb = (n: number, names: string[], tenses: Tense[], voice: Voice = 'act'): Make => (r) => {
  const v = one(VERBS, r.pick(names), (x) => x.pp[0]!), t = r.pick(tenses), p = r.int(0, 5);
  return { at: lessonB(n), ask: `${v.pp[0]}: ${PERSONS[p]}, οριστική ${TENSES[t]}${v.dep || v.irr ? '' : ` ${VOICES[voice]}`}`, want: PERFECT.includes(t) ? uniq(conjugate(v, 'ind', t, voice)[p].flatMap(short)) : conjugate(v, 'ind', t, v.dep ? 'pass' : voice)[p] };
};
const infinitive = (n: number, names: string[], voice: Voice = 'act'): Make => (r) => {
  const v = one(VERBS, r.pick(names), (x) => x.pp[0]!);
  return { at: lessonB(n), ask: `${v.pp[0]}: απαρέμφατο ${v.dep || v.irr ? '' : voice === 'act' ? 'ενεργητικού ' : 'παθητικού '}ενεστώτα`, want: [infinitives(v)[`pres.${v.dep ? 'pass' : voice}`]!] };
};
const PART_NAMES = ['', 'παρακείμενος (α΄ ενικό)', 'σουπίνο (αιτιατική)', 'απαρέμφατο ενεργητικού ενεστώτα'];
const part = (n: number, names: string[]): Make => (r) => {
  const v = one(VERBS, r.pick(names), (x) => x.pp[0]!), i = r.pick([1, 2, 3].filter((x) => v.pp[x]));
  return { at: lessonB(n), ask: `${v.pp[0]}: ${PART_NAMES[i]}`, want: i === 1 ? uniq(short(v.pp[1]!)) : [v.pp[i]!] };
};

const FIRST = ['amo', 'laudo', 'voco', 'libero', 'servo', 'supero', 'nuntio', 'interrogo', 'porto'], SECOND = ['deleo', 'habeo', 'video', 'teneo', 'moveo', 'respondeo', 'debeo', 'iubeo'], THIRD = ['lego', 'dico', 'mitto', 'gero', 'vinco', 'peto'], FOURTH = ['audio', 'venio', 'invenio', 'punio'], IO = ['capio', 'facio', 'fugio', 'accipio', 'interficio'];
/** What each lesson teaches: forms of nouns, adjectives and pronouns, and forms of verbs. */
const NAMES: Record<number, Make[]> = {
  1: [noun(1, ['epistula', 'fortuna', 'poeta', 'porta', 'vita', 'regina'])], 2: [noun(2, ['populus', 'filius', 'socius', 'servus', 'amicus', 'dominus', 'animus'], [1, 2, 3, 4, 5]), pronoun(2, ['ego', 'tu'])],
  4: [noun(4, ['donum', 'bellum', 'periculum', 'beneficium', 'verbum', 'templum'], [0, 1, 2, 3, 5]), pronoun(4, ['is'])], 5: [noun(5, ['puer', 'ager', 'vir', 'liber', 'magister', 'locus']), adjective(5, ['pulcher', 'miser', 'aeger'])],
  6: [noun(6, ['lex', 'civitas', 'libertas', 'rex', 'mons', 'urbs', 'corpus', 'nomen', 'vulnus', 'speculator', 'magnitudo'], [0, 1, 2, 3, 5]), pronoun(6, ['qui'])], 7: [noun(7, ['hostis', 'civis', 'navis', 'finis', 'vis'])],
  8: [noun(8, ['mare']), adjective(8, ['acer', 'celer', 'brevis', 'omnis', 'fortis', 'felix', 'ingens', 'audax'])], 9: [pronoun(9, ['hic', 'ille', 'ipse'])],
  13: [noun(13, ['exercitus', 'metus', 'motus', 'adventus', 'domus'])], 14: [noun(14, ['dies', 'res']), pronoun(14, ['idem'])],
};
const DOINGS: Record<number, Make[]> = {
  1: [verb(1, [...FIRST, 'sum'], ['pres'])], 3: [verb(3, SECOND, ['pres'])], 4: [verb(4, [...FIRST, 'sum'], ['impf'])], 5: [verb(5, SECOND, ['impf'])], 7: [infinitive(7, [...FIRST, ...SECOND, 'sum']), verb(7, ['possum'], ['pres', 'impf'])],
  8: [verb(8, [...FIRST, ...SECOND], ['fut'])], 9: [verb(9, [...THIRD, ...FOURTH], ['pres', 'impf']), infinitive(9, [...THIRD, ...FOURTH])], 10: [verb(10, [...THIRD, ...FOURTH, 'sum'], ['fut']), verb(10, ['fero'], ['pres', 'impf', 'fut'])],
  11: [verb(11, ['amo', 'supero', 'voco', 'deleo', 'audio', 'punio', 'sum'], ['perf']), part(11, ['amo', 'supero', 'voco', 'deleo', 'audio', 'punio'])], 12: [verb(12, ['dico', 'lego', 'peto', 'gero', 'duco', 'do', 'respondeo'], ['perf']), part(12, ['dico', 'lego', 'peto', 'gero', 'duco'])],
  13: [verb(13, ['amo', 'deleo', 'lego', 'audio', 'mitto', 'vinco', 'sum'], ['plup', 'futp'])], 14: [verb(14, IO, ['pres', 'impf', 'fut']), infinitive(14, IO)],
  15: [verb(15, ['amo', 'laudo', 'libero', 'deleo', 'moveo', 'audio', 'punio'], ['pres'], 'pass'), verb(15, ['arbitror', 'hortor', 'vereor'], ['pres']), infinitive(15, ['amo', 'laudo', 'deleo', 'audio', 'punio', 'arbitror'], 'pass')],
};
/** Different forms, from as many lessons as there are. */
function forms(r: Rand, marks: number, from: Array<[number, Make[]]>, ask: string): Made {
  const fields: Field[] = [];
  for (let i = 0, order = r.mix(from); fields.length < 5 && i < 200; i++) {
    const f = r.pick(order[i % order.length][1])(r);
    if (!fields.some((x) => x.ask === f.ask)) fields.push(f);
  }
  return { item: { at: fields.map((f) => f.at), marks, ask, kind: 'words', fields: fields.map((f) => f.ask) }, key: { k: 'words', want: fields.map((f) => f.want) }, answer: '', from: uniq(fields.map((f) => `forms-${f.at}`)) };
}
const each = (x: Record<number, Make[]>): Array<[number, Make[]]> => Object.entries(x).map(([n, m]) => [Number(n), m]);

/* ---------- Syntax ---------- */

const ROLE_ASK = 'Τι είναι συντακτικά αυτό που βρίσκεται σε αγκύλες;';
const mark = (x: RoleB): string => x.s.replace(new RegExp(x.w.split(' ').join(' (?:\\S+ )??'), 'i'), (m) => `[${m}]`);
const roleId = (x: RoleB): string => lineId('role', x.s, x.w);
const role = (r: Rand, x: RoleB): Made => choice(r, { id: roleId(x), at: lessonB(x.lesson), marks: 2, ask: `${ROLE_ASK} «${mark(x)}»`, options: [x.role, ...x.not], how: x.how });
function roles(r: Rand, marks: number): Made {
  const six: RoleB[] = [];
  for (const x of r.mix(ROLES_B)) if (six.length < 6 && !six.some((y) => y.group === x.group || y.role === x.role)) six.push(x);
  const [extra, ...five] = six;
  return several(match(r, { id: five.map(roleId), at: '', marks, ask: 'Να αντιστοιχίσετε αυτό που βρίσκεται σε αγκύλες με τη συντακτική του λειτουργία. Μία λειτουργία περισσεύει.', pairs: five.map((x) => [mark(x), x.role]), extra: [extra.role], how: five.map((x) => `«${x.w}» – ${x.how}`).join(' ') }), uniq(five.map((x) => lessonB(x.lesson))));
}
const complete = (marks: number, xs: GapB[]): Made => ({
  item: { at: xs.map((x) => lessonB(x.lesson)), marks, ask: 'Να συμπληρώσετε κάθε κενό με τον σωστό τύπο της λέξης που δίνεται στην παρένθεση.', kind: 'words', fields: xs.map((x) => `${gap(x.s)} (${x.hint})`) },
  key: { k: 'words', want: xs.map((x) => x.want) }, answer: '', how: xs.map((x) => `${x.want[0]} (${x.why}).`).join(' '), from: xs.map((x) => lineId('gap', x.s, x.hint)),
});

/* ---------- The paper ---------- */

const translate = (n: number): Made => written({ id: `translate-${n}`, at: lessonB(n), marks: 20, ask: `Να μεταφράσετε στη νέα ελληνική το κείμενο του Μαθήματος ${numeral(n)} (${LESSONS_B[n]}).`, ...TRANSLATION });
const NAMES_ASK = 'Να γράψετε τον τύπο που ζητείται για κάθε όνομα ή αντωνυμία.', DOINGS_ASK = 'Να γράψετε τον τύπο που ζητείται για κάθε ρήμα.';
const INTRO_AT = uniq(INTRO_TF.map((s) => s.at)), LESSONS_AT = LESSONS.map(lessonB), PHRASES_AT = PHRASES.map(phraseAt);
const second = (id: string, on: string[], first: (r: Rand) => Made): Maker => ({ id: `latinB-2-${id}`, marks: 30, at: [...on, ...LESSONS_AT, ...PHRASES_AT], make: (r) => ({ items: [first(r), kin(r, 10, KIN_B), phrases(r, 10)] }) });
export const LATIN_B: { 1: Maker[]; 2: Maker[]; 3: Maker[]; 4: Maker[] } = {
  1: LESSONS.map((n) => ({ id: `latinB-1-${n}`, marks: 20, at: [lessonB(n)], make: () => ({ stem: BOOK_NOTE, items: [translate(n)] }) })),
  2: [second('truth', INTRO_AT, (r) => truth(r, INTRO_TF, 10, 5, INTRO_ASK)), second('authors', uniq(WRITERS.map((x) => x[0])), (r) => authors(r, 10, undefined, WRITERS)), second('open', uniq(INTRO_OPEN.map((x) => x.at)), (r) => intro(r.pick(INTRO_OPEN)))],
  3: [{ id: 'latinB-3', marks: 30, at: LESSONS_AT, make: (r) => ({ items: [forms(r, 15, each(NAMES), NAMES_ASK), forms(r, 15, each(DOINGS), DOINGS_ASK)] }) }],
  4: [{ id: 'latinB-4', marks: 20, at: LESSONS_AT, make: (r) => ({ items: [roles(r, 10), { ...complete(10, r.mix(LESSONS).slice(0, 5).map((n) => r.pick(GAPS_B.filter((x) => x.lesson === n)))), tied: true }] }) }],
};
export const LATIN_B_TF: Statement[] = [...INTRO_TF, ...LESSON_B_TF, ...PHRASE_TF];
export const LATIN_B_SINGLES: Single[] = [
  ...INTRO_OPEN.map((x): Single => ({ id: lineId('open', x.ask), at: x.at, make: () => ({ items: [intro(x)] }) })),
  ...WRITERS.map((x): Single => ({ id: authorId(x), at: x[0], make: (r) => ({ items: [choice(r, { id: authorId(x), at: x[0], marks: 2, ask: `Σε ποιον ανήκει: «${x[2]}»;`, options: [x[1], ...r.mix(WRITERS.filter((y) => y !== x)).slice(0, 3).map((y) => y[1])], how: `${x[1]}: ${x[2]}.` })] }) })),
  { id: 'ages', at: 'latin/intro-ages', make: (r) => ({ items: [ages(r, 5)] }) },
  ...LESSON_B_OPEN.map((x): Single => ({ id: lineId('lesson', x.ask), at: lessonB(x.lesson), make: () => ({ items: [written({ id: lineId('lesson', x.ask), at: lessonB(x.lesson), marks: 8, ask: `${lessonName(x.lesson)}: ${x.ask}`, criteria: x.criteria })] }) })),
  ...ROLES_B.map((x): Single => ({ id: roleId(x), at: lessonB(x.lesson), make: (r) => ({ items: [role(r, x)] }) })),
  ...PHRASE_SINGLES,
];
export const LATIN_B_EXERCISES: Maker[] = LESSONS.flatMap((n): Maker[] => {
  const ref = [lessonB(n)], own = KIN_B.filter((x) => x.lesson === n), gaps = GAPS_B.filter((x) => x.lesson === n), made: Array<[number, Make[]]> = [[n, [...(NAMES[n] ?? []), ...(DOINGS[n] ?? [])]]];
  return [
    { id: `latinB-forms-${n}`, marks: 5, at: ref, make: (r) => ({ items: [forms(r, 5, made, 'Να γράψετε τον τύπο που ζητείται.')] }) },
    { id: `latinB-words-${n}`, marks: 5, at: ref, make: (r) => ({ items: [kin(r, 5, own)] }) },
    { id: `latinB-gaps-${n}`, marks: 6, at: ref, count: gaps.length, make: (r) => ({ items: [complete(6, r.mix(gaps))] }) },
    { id: `latinB-translate-${n}`, marks: 20, at: ref, make: () => ({ stem: BOOK_NOTE, items: [translate(n)] }) },
  ];
});
