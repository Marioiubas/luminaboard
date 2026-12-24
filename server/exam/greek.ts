/**
 * Αρχαία Ελληνικά Γ΄ (εξετάσεις 2027): Θέμα Γ, the unseen text, and practice on each unit of grammar and
 * syntax the decision names. Parts Α and Β, on the taught texts, are in greekTaught.ts; the paper has no Δ. Forms come from the rules in shared/lang/greek.ts.
 */
import { CASES, GENDERS, MOODS, PERSONS, TENSES, VOICES, conjugate, declineAdjective, declineNoun, declineParticiple, degree, infinitive, participles, type Adjective, type Case, type Gender, type Mood, type Noun, type Tense, type Verb, type Voice } from '../../shared/lang/greek';
import { ADJECTIVES, NOUNS, PRONOUNS, VERBS } from '../../shared/lang/greekWords';
import { bare, plainGreek, shown } from '../../shared/lang/greekAccent';
import { PASSAGES, type FormAsk, type GreekRole, type Passage } from './greekTexts';
import { INTRO_TF, TAUGHT_EXERCISES, TAUGHT_SINGLES, TAUGHT_TF, taughtParts } from './greekTaught';
import { lineId, type Single, S, choice, match, truth, written, type Made, type MadeQuestion, type Maker, type Rand, type Statement } from './kit';

const unit = (n: number) => `5486/${n}`;
const lower = (s: string) => s.toLocaleLowerCase('el');
const NUMBER = ['ενικού', 'πληθυντικού'];
const verb = (v: string): Verb => VERBS.find((x) => x.v === v)!;
const adjective = (a: string): Adjective => ADJECTIVES.find((x) => shown(x.nom[0]) === a)!;
const noun = (n: string): Noun => NOUNS.find((x) => shown(x.nom) === shown(n))!;

/* ---------- Where a form belongs ---------- */

const VOWEL_ONE = ['ἰχθύς', 'στάχυς', 'ἥρως', 'βασιλεύς', 'ἱππεύς', 'ἱερεύς', 'γονεύς', 'Πειραιεύς', 'βοῦς', 'ναῦς'];
const VOWEL_TWO = ['πόλις', 'δύναμις', 'πίστις', 'φύσις', 'πρᾶξις', 'τάξις', 'πῆχυς', 'ἄστυ', 'ἠχώ', 'πειθώ'];
const LIQUID = ['ῥήτωρ', 'πατήρ', 'μήτηρ', 'θυγάτηρ', 'ἀνήρ', 'Ἀπόλλων', 'σωτήρ'];
const CONTRACTED = ['γῆ', 'συκῆ', 'Ἑρμῆς', 'νοῦς', 'ἔκπλους', 'περίπλους', 'ὀστοῦν'];
const ATTIC = ['νεώς', 'λεώς', 'Μενέλεως'];
export function nounPlace(n: Noun): string {
  const w = shown(n.nom);
  return VOWEL_ONE.includes(w) ? unit(3) : VOWEL_TWO.includes(w) ? unit(4) : LIQUID.includes(w) ? unit(5) : CONTRACTED.includes(w) ? unit(19) : ATTIC.includes(w) ? unit(21) : n.model === 'a1' || n.model === 'o' ? 'greek/nouns-12' : 'greek/nouns-3';
}
const THIRD_ADJ = ['γλυκύς', 'ταχύς', 'ἡδύς', 'βαθύς', 'ὀξύς', 'βραχύς', 'σώφρων', 'εὐδαίμων', 'ἄφρων', 'ἄρρην', 'μέλας', 'χαρίεις', 'πᾶς', 'ἑκών'];
const POSSESSIVE = ['ἐμός', 'σός', 'ἡμέτερος', 'ὑμέτερος', 'σφέτερος'];
export function adjectivePlace(a: Adjective): string {
  const w = shown(a.nom[0]);
  return THIRD_ADJ.includes(w) ? unit(6) : ['ἁπλοῦς', 'χρυσοῦς', 'ἀργυροῦς', 'εὔνους'].includes(w) ? unit(20) : w === 'ἵλεως' ? unit(21) : POSSESSIVE.includes(w) ? unit(13) : 'greek/adjectives';
}
const NUMERALS = ['εἷς', 'οὐδείς', 'δύο', 'τρεῖς', 'τέτταρες'];
const RECIPROCAL = ['ἀλλήλων', 'ἐμαυτοῦ', 'σεαυτοῦ', 'ἑαυτοῦ'];
export const pronounPlace = (name: string): string => { const w = name.split(',')[0]; return NUMERALS.includes(w) ? unit(18) : RECIPROCAL.includes(w) ? unit(13) : 'greek/pronouns'; };
const MI = ['ἵστημι', 'ἵσταμαι', 'τίθημι', 'δίδωμι', 'ἵημι'];
const OTHER_MI = ['δείκνυμι', 'εἶμι', 'φημί', 'οἶδα', 'δέδοικα', 'κεῖμαι', 'δύναμαι'];
const LIQUID_V = ['ἀγγέλλω', 'στέλλω', 'βάλλω', 'φαίνω', 'κρίνω', 'μένω', 'νέμω', 'φθείρω', 'αἴρω', 'ἀποκτείνω'];
const ROOT = ['γιγνώσκω', 'βαίνω', 'δύομαι'];
export function verbPlace(v: Verb, t: Tense, voice: Voice): string {
  const w = v.v, own = v.rows ? Object.keys(v.rows).some((k) => k.startsWith(t === 'impf' ? 'pres.' : `${t}.`)) : false;
  if (MI.includes(w)) return unit(14);
  if (OTHER_MI.includes(w)) return unit(16);
  if (ROOT.includes(w) && t === 'aor' && own) return unit(17);
  if (LIQUID_V.includes(w)) return ['pres', 'impf', 'fut'].includes(t) && voice !== 'pass' || t === 'aor' && voice !== 'pass' ? unit(11) : unit(12);
  if (t === 'aor' && voice !== 'pass' && (v.aorO || own)) return 'greek/aorist2';
  if (/[αᾱεο]$/.test(v.pres ?? '') && !v.open && (t === 'pres' || t === 'impf')) return 'greek/contracted';
  return 'greek/verbs';
}

/* ---------- Forms ---------- */

export interface Field { /** Of a form asked in one text only; the others are known by their point of grammar. */ id?: string; at: string; ask: string; want: string[] }
export const forms = (ask: string, marks: number, fields: Field[]): Made => ({
  item: { at: fields.map((f) => f.at), marks, ask, kind: 'words', fields: fields.map((f) => f.ask), greek: true },
  key: { k: 'words', want: fields.map((f) => f.want), greek: true }, answer: '', from: [...new Set(fields.map((f) => f.id ?? `forms-${f.at}`))],
});
const VOICE = (v: Verb, t: Tense, voice: Voice): string => (v.dep || v.actOnly || (v.futMid && t === 'fut' && voice === 'act') ? '' : ` ${voice === 'act' ? 'ενεργητικής φωνής' : v.noMid ? VOICES.pass : t === 'pres' || t === 'impf' || t === 'perf' || t === 'plup' ? 'μέσης φωνής' : VOICES[voice]}`);
/** Compounds of the texts that are asked about as the simple verb. */
const SIMPLE: Record<string, string> = { συνῄδη: 'οἶδα' };
/** What is asked about a word of the text, and the right forms. */
export function askForm(f: FormAsk): Field {
  const x = formField(f);
  return { ...x, want: [...new Set(x.want)] };
}
function formField(f: FormAsk): Field {
  const w = `«${f.w}»${Object.hasOwn(SIMPLE, f.w) ? ` (απλό ρήμα: ${SIMPLE[f.w]})` : ''}: `;
  if ('noun' in f) { const n = noun(f.noun); return { at: nounPlace(n), ask: `${w}${lower(CASES[f.c])} ${NUMBER[f.n]}`, want: declineNoun(n)[f.n][f.c] }; }
  if ('pron' in f) { const p = PRONOUNS.find((x) => x.name === f.pron)!; return { at: pronounPlace(p.name), ask: `${w}${lower(CASES[f.c])} ${NUMBER[f.n]}${f.g === 'mfn' ? '' : `, ${GENDERS[f.g]}`}`, want: (p.forms[f.g] ?? p.forms.m)![f.n][f.c] }; }
  if ('adv' in f) { const a = adjective(f.adv); return { at: 'greek/adjectives', ask: `${w}επίρρημα${f.degree ? `, ${f.degree === 'comp' ? 'συγκριτικός' : 'υπερθετικός'} βαθμός` : ', θετικός βαθμός'}`, want: adverb(a, f.degree) }; }
  if ('adj' in f) {
    const a = adjective(f.adj), up = f.degree && (f.degree === 'comp' ? a.comp : a.sup);
    const want = up ? up.split('/').flatMap((x) => declineAdjective(degree(x), f.g)[f.n][f.c]) : declineAdjective(a, f.g)[f.n][f.c];
    return { at: f.degree ? 'greek/adjectives' : adjectivePlace(a), ask: `${w}${lower(CASES[f.c])} ${NUMBER[f.n]}, ${GENDERS[f.g]}, ${f.degree === 'comp' ? 'συγκριτικός' : f.degree === 'sup' ? 'υπερθετικός' : 'θετικός'} βαθμός`, want };
  }
  const v = verb(f.verb);
  if ('inf' in f) return { at: verbPlace(v, f.inf, f.v), ask: `${w}απαρέμφατο ${TENSES[f.inf]}${VOICE(v, f.inf, f.v)}`, want: infinitive(v, f.inf, f.v) };
  if ('ptc' in f) return { at: verbPlace(v, f.ptc, f.v), ask: `${w}μετοχή ${TENSES[f.ptc]}${VOICE(v, f.ptc, f.v)}, ${lower(CASES[f.c])} ${NUMBER[f.n]}, ${GENDERS[f.g]}`, want: participles(v, f.ptc, f.v).flatMap((x) => declineParticiple(x, f.g)[f.n][f.c]) };
  return { at: verbPlace(v, f.t, f.v), ask: `${w}${PERSONS[f.p]}, ${MOODS[f.mood]} ${TENSES[f.t]}${VOICE(v, f.t, f.v)}`, want: conjugate(v, f.mood, f.t, f.v)[f.p] };
}
/** The adverb of a degree: neuter singular of the comparative, neuter plural of the superlative. */
export function adverb(a: Adjective, d?: 'comp' | 'sup'): string[] {
  if (!d) return a.adv?.split('/') ?? [];
  return (d === 'comp' ? a.comp : a.sup)?.split('/').flatMap((x) => declineAdjective(degree(x), 'n')[d === 'comp' ? 0 : 1][0]) ?? [];
}

const filled = (f: Field): boolean => f.want.length > 0;
const GENDER = ['m', 'f', 'n'] as const;
const nounField = (words: string[]) => (r: Rand): Field => {
  const n = noun(r.pick(words)), k = n.only === 's' ? 0 : n.only === 'p' ? 1 : r.int(0, 1), c = r.pick([1, 2, 3, 4] as const);
  return { ...askForm({ w: shown(n.nom), noun: n.nom, n: k as 0 | 1, c }), at: nounPlace(n) };
};
const adjField = (words: string[], d?: 'any') => (r: Rand): Field => {
  const a = adjective(r.pick(words)), to = d && r.pick(['comp', 'sup'] as const);
  if (to && r.int(0, 3) === 0 && a.adv) return askForm({ w: shown(a.nom[0]), adv: shown(a.nom[0]), degree: to });
  return askForm({ w: shown(a.nom[0]), adj: shown(a.nom[0]), g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([1, 2, 3] as const), ...(to ? { degree: to } : {}) });
};
const pronField = (names: string[]) => (r: Rand): Field => {
  const name = r.pick(names), p = PRONOUNS.find((x) => x.name.split(',')[0] === name)!, g = p.forms.mfn ? 'mfn' as const : r.pick(GENDER);
  return askForm({ w: p.name.split(',')[0], pron: p.name, g, n: r.int(0, 1) as 0 | 1, c: r.pick([1, 2, 3] as const) });
};
const verbField = (words: string[], where: string, only?: Tense[]) => (r: Rand): Field => {
  const v = verb(r.pick(words)), voice: Voice = v.dep ? r.pick(['mid', 'pass', 'act'] as const) : v.actOnly ? 'act' : r.pick(['act', 'act', 'mid', 'pass'] as const);
  const t = r.pick(only ?? (['pres', 'impf', 'fut', 'aor', 'perf', 'plup'] as const)), kind = r.int(0, 9);
  if (verbPlace(v, t, voice) !== where) return { at: where, ask: '', want: [] };
  if (kind === 0 && t !== 'impf' && t !== 'plup') return askForm({ w: v.v, verb: v.v, inf: t, v: voice });
  if (kind === 1 && t !== 'impf' && t !== 'plup' && participles(v, t, voice).length) return askForm({ w: v.v, verb: v.v, ptc: t, v: voice, g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([0, 1, 2, 3] as const) });
  const moods: Mood[] = t === 'impf' || t === 'plup' ? ['ind'] : t === 'fut' ? ['ind', 'ind', 'opt'] : t === 'perf' ? ['ind'] : ['ind', 'subj', 'opt', 'imp'];
  return askForm({ w: v.v, verb: v.v, mood: r.pick(moods), t, v: voice, p: r.int(0, 5) });
};
const PLAIN = ['λύω', 'παιδεύω', 'πιστεύω', 'βουλεύω', 'κελεύω', 'ἀκούω', 'πράττω', 'τάττω', 'φυλάττω', 'διώκω', 'ἄρχω', 'ἄγω', 'δέχομαι', 'γράφω', 'βλάπτω', 'κρύπτω', 'λείπω', 'πέμπω', 'πείθω', 'νομίζω', 'κομίζω', 'ἐλπίζω', 'ἀγωνίζομαι', 'ψεύδομαι', 'σῴζω', 'εἰμί'];
const CONTRACT = ['τιμάω -ῶ', 'νικάω -ῶ', 'ἐρωτάω -ῶ', 'τελευτάω -ῶ', 'κτάομαι -ῶμαι', 'ποιέω -ῶ', 'οἰκέω -ῶ', 'ἀδικέω -ῶ', 'αἰτέω -ῶ', 'φιλέω -ῶ', 'ἡγέομαι -οῦμαι', 'φοβέομαι -οῦμαι', 'δηλόω -ῶ', 'ἀξιόω -ῶ', 'δουλόω -ῶ', 'ζῶ', 'χρῶμαι'];
const SECOND = ['ἄγω', 'φεύγω', 'λείπω', 'ὁράω -ῶ', 'αἱρέω -ῶ', 'λέγω', 'λαμβάνω', 'μανθάνω', 'λανθάνω', 'τυγχάνω', 'εὑρίσκω', 'ἔχω', 'πάσχω', 'ἔρχομαι', 'γίγνομαι', 'ἀποθνῄσκω'];
const names = (at: string) => NOUNS.filter((n) => nounPlace(n) === at).map((n) => n.nom);
const adjectives = (at: string) => ADJECTIVES.filter((a) => adjectivePlace(a) === at).map((a) => shown(a.nom[0]));

/** Forms to ask for in each section that is about forms. */
export const GREEK_FORMS: Record<string, (r: Rand) => Field> = {
  'greek/nouns-12': nounField(names('greek/nouns-12')), 'greek/nouns-3': nounField(names('greek/nouns-3')),
  'greek/adjectives': (r) => (r.int(0, 2) ? adjField(ADJECTIVES.filter((a) => a.comp).map((a) => shown(a.nom[0])), 'any')(r) : adjField(adjectives('greek/adjectives'))(r)),
  'greek/pronouns': pronField(PRONOUNS.map((p) => p.name.split(',')[0]).filter((n) => pronounPlace(n) === 'greek/pronouns')),
  'greek/verbs': verbField(PLAIN, 'greek/verbs'), 'greek/contracted': verbField(CONTRACT, 'greek/contracted', ['pres', 'pres', 'impf']), 'greek/aorist2': verbField(SECOND, 'greek/aorist2', ['aor']),
  [unit(3)]: nounField(names(unit(3))), [unit(4)]: nounField(names(unit(4))), [unit(5)]: nounField(names(unit(5))),
  [unit(6)]: (r) => (r.int(0, 3) ? adjField(adjectives(unit(6)))(r) : (() => { const v = verb(r.pick(['λύω', 'παιδεύω', 'τιμάω -ῶ', 'γράφω', 'τάττω', 'βουλεύω'])); return { ...askForm({ w: v.v, verb: v.v, ptc: 'aor', v: 'pass', g: r.pick(GENDER), n: r.int(0, 1) as 0 | 1, c: r.pick([1, 2, 3] as const) }), at: unit(6) }; })()),
  [unit(11)]: verbField(LIQUID_V, unit(11), ['pres', 'impf', 'fut', 'fut', 'aor', 'aor']), [unit(12)]: verbField(LIQUID_V, unit(12), ['fut', 'aor', 'perf', 'plup']),
  [unit(13)]: (r) => (r.int(0, 2) ? pronField(RECIPROCAL)(r) : adjField(POSSESSIVE)(r)),
  [unit(14)]: verbField(MI, unit(14), ['pres', 'pres', 'impf', 'aor', 'aor']), [unit(16)]: verbField(OTHER_MI, unit(16), ['pres', 'pres', 'impf']), [unit(17)]: verbField(ROOT, unit(17), ['aor']),
  [unit(18)]: pronField(NUMERALS), [unit(19)]: nounField(names(unit(19))), [unit(20)]: adjField(adjectives(unit(20))),
  [unit(21)]: (r) => (r.int(0, 3) ? nounField(names(unit(21)))(r) : adjField(['ἵλεως'])(r)),
};
function fields(r: Rand, make: (r: Rand) => Field, count: number): Field[] {
  const out: Field[] = [];
  for (let i = 0; i < 400 && out.length < count; i++) { const f = make(r); if (filled(f) && !out.some((x) => x.ask === f.ask)) out.push(f); }
  return out;
}
const TYPES = 'Να γράψετε τους τύπους που ζητούνται, με τα πνεύματα και τους τόνους τους.';
const drill = (at: string): Maker => ({ id: `greek-forms-${at}`, marks: 5, at: [at], count: 5, make: (r) => ({ items: [forms(TYPES, 5, fields(r, GREEK_FORMS[at], 5))] }) });

/* ---------- The unseen text ---------- */

const reading = (p: Passage) => ({ stem: p.intro, reading: { source: p.source, text: p.text } });
const translation = (p: Passage): Made => written({ id: `translate-${p.id}`, at: 'greek/text', marks: 20, ask: 'Να μεταφράσετε το κείμενο στη νέα ελληνική.', criteria: p.translation.map(([g, ours, m]) => [`«${g}» — ${ours}`, m]), how: 'Η μετάφραση είναι δική μας και ενδεικτική: μετρά κάθε απόδοση που σέβεται το νόημα και τη σύνταξη.' });
const meaning = (p: Passage): Made => written({ id: `meaning-${p.id}`, at: 'greek/text', marks: 10, ask: p.meaning.map((m, i) => `${'αβ'[i]}) ${m.ask}`).join(' '), criteria: p.meaning.flatMap((m, i) => m.points.map(([t, n]): [string, number] => [`${'αβ'[i]}) ${t}`, n])) });
const ofPassage = (p: Passage, x: GreekRole): string => lineId(`role-${p.id}`, x.w, x.role);
/** Six words of the text and what each is; no two alike. */
function roles(r: Rand, p: Passage, marks: number): Made {
  const picked: GreekRole[] = [];
  for (const x of r.mix(p.roles)) if (picked.length < 6 && !picked.some((y) => y.role === x.role)) picked.push(x);
  const extra = r.mix(p.roles.filter((x) => !picked.includes(x)).flatMap((x) => x.not)).filter((n, i, a) => a.indexOf(n) === i && !picked.some((x) => x.role === n || x.not.includes(n))).slice(0, 1);
  const m = match(r, { id: picked.map((x) => ofPassage(p, x)), at: '', marks, ask: 'Να αντιστοιχίσετε κάθε λέξη του κειμένου με τη συντακτική της λειτουργία. Αν υπάρχει λειτουργία που περισσεύει, την αφήνετε.', pairs: picked.map((x) => [`«${x.w}»`, x.role]), extra, how: picked.map((x) => `${x.w}: ${x.how}`).join(' ') });
  return { ...m, item: { ...m.item, at: picked.map((x) => x.at) } };
}
const partG = (p: Passage): Maker => ({
  id: `greek-G-${p.id}`, marks: 50, at: [...new Set(['greek/text', ...p.forms.map((f) => askForm(f).at), ...p.roles.map((x) => x.at), ...p.claims.map((x) => x.at)])],
  make: (r) => ({
    ...reading(p),
    items: [translation(p), meaning(p), forms(`Για κάθε λέξη του κειμένου να γράψετε τον τύπο που ζητείται, με τα πνεύματα και τους τόνους του.`, 10, r.mix(p.forms).slice(0, 10).map((f) => ({ ...askForm(f), id: `form-${p.id}-${f.w}` }))), roles(r, p, 6), { ...truth(r, p.claims.map((x) => S(x.at, x.right, x.text, x.why)), 4, 4, 'Να χαρακτηρίσετε τις προτάσεις για τη σύνταξη του κειμένου ως Σωστές ή Λανθασμένες.'), tied: true }],
  }),
});

/* ---------- One question on one point of syntax ---------- */

/** The sentence of the text a word is in. */
export function sentenceOf(p: Passage, w: string): string | null {
  const key = plainGreek(w.replace(/ \(.*$/, ''));
  const all = p.text.split(/(?<=[.·;])\s+|\s*\[…\]\s*/), words = (s: string) => plainGreek(s).split(/[^\p{L}]+/u).filter(Boolean);
  // «τοῖς δὲ βουλομένοις»: a small word may stand between.
  return all.find((s) => ` ${words(s).join(' ')} `.includes(` ${key} `)) ?? all.find((s) => words(s).includes(key.split(' ').pop()!)) ?? null;
}
const inText: GreekRole[] = PASSAGES.flatMap((p) => p.roles.flatMap((x) => { const s = x.s ?? sentenceOf(p, x.w); return s ? [{ ...x, id: ofPassage(p, x), s: `${s} (${p.source})` }] : []; }));

const X = (at: string, s: string, w: string, role: string, not: [string, string, string], how: string): GreekRole => ({ at, s, w, role, not, how });
const OWN: GreekRole[] = [
  X(unit(1), 'Οὗτος ὁ ἀγρὸς τῆς πόλεώς ἐστιν.', 'πόλεως', 'γενική κατηγορηματική κτητική', ['γενική κατηγορηματική διαιρετική', 'γενική αντικειμενική', 'γενική της ιδιότητας'], 'Με το ἐστίν: το χωράφι ανήκει στην πόλη.'),
  X(unit(1), 'Σόλων τῶν ἑπτὰ σοφῶν ἦν.', 'σοφῶν', 'γενική κατηγορηματική διαιρετική', ['γενική κατηγορηματική κτητική', 'γενική της ύλης', 'γενική συγκριτική'], 'Ήταν ένας από τους επτά.'),
  X(unit(1), 'Ὁ παῖς ἦν ἐτῶν δέκα.', 'ἐτῶν', 'γενική κατηγορηματική της ιδιότητας', ['γενική του χρόνου', 'γενική κατηγορηματική της αξίας', 'γενική διαιρετική'], 'Δείχνει την ηλικία, δηλαδή ιδιότητα.'),
  X(unit(1), 'Οἱ στρατιῶται σκοταῖοι κατέβαινον εἰς τὰς κώμας.', 'σκοταῖοι', 'επιρρηματικό κατηγορούμενο του χρόνου', ['προληπτικό κατηγορούμενο', 'επιθετικός προσδιορισμός', 'επιρρηματικό κατηγορούμενο του τόπου'], 'Πότε κατέβαιναν; όταν ήταν σκοτάδι. Το ρήμα δείχνει κίνηση.'),
  X(unit(1), 'Ὁ Φίλιππος μέγας ηὐξήθη.', 'μέγας', 'προληπτικό κατηγορούμενο (του αποτελέσματος)', ['επιρρηματικό κατηγορούμενο του τρόπου', 'επιθετικός προσδιορισμός', 'αντικείμενο'], 'Έγινε μεγάλος αφού αυξήθηκε: το κατηγορούμενο λέει το αποτέλεσμα πριν γίνει.'),
  X(unit(1), 'Ἑκὼν ταῦτα ἐποίησεν.', 'Ἑκών', 'επιρρηματικό κατηγορούμενο του τρόπου', ['προληπτικό κατηγορούμενο', 'επιθετικός προσδιορισμός', 'υποκείμενο'], 'Πώς το έκανε; με τη θέλησή του.'),
  X(unit(2), 'Κῦρος δίδωσι τῷ στρατιώτῃ δῶρα.', 'τῷ στρατιώτῃ', 'έμμεσο αντικείμενο', ['άμεσο αντικείμενο', 'δοτική του οργάνου', 'δοτική της αιτίας'], 'Δίνει τι; δώρα (άμεσο). Σε ποιον; στον στρατιώτη (έμμεσο).'),
  X(unit(2), 'Διδάσκουσι τοὺς παῖδας τὴν μουσικήν.', 'τὴν μουσικήν', 'έμμεσο αντικείμενο', ['άμεσο αντικείμενο', 'σύστοιχο αντικείμενο', 'κατηγορούμενο του αντικειμένου'], 'Με δύο αιτιατικές, άμεσο είναι το πρόσωπο και έμμεσο το πράγμα.'),
  X(unit(2), 'Οἱ Πέρσαι Κῦρον βασιλέα ἐποίησαν.', 'βασιλέα', 'κατηγορούμενο του αντικειμένου', ['έμμεσο αντικείμενο', 'σύστοιχο αντικείμενο', 'επιθετικός προσδιορισμός'], 'Έκαναν τον Κύρο τι; βασιλιά: Κῦρος βασιλεύς ἐγένετο.'),
  X(unit(2), 'Οἱ Ἕλληνες μεγάλην μάχην ἐμαχέσαντο.', 'μάχην', 'σύστοιχο αντικείμενο', ['έμμεσο αντικείμενο', 'κατηγορούμενο του αντικειμένου', 'αιτιατική του χρόνου'], 'Έχει την ίδια ρίζα με το ρήμα: μάχην μάχομαι.'),
  X(unit(2), 'Ὁ ἰατρὸς τὸν νεανίαν ἀδελφὸν νομίζει.', 'ἀδελφόν', 'κατηγορούμενο του αντικειμένου', ['άμεσο αντικείμενο', 'έμμεσο αντικείμενο', 'παράθεση'], 'Θεωρεί τον νέο τι; αδελφό.'),
  X(unit(2), 'Οἱ σύμμαχοι τῶν πολεμίων ἐκράτησαν.', 'τῶν πολεμίων', 'άμεσο αντικείμενο σε γενική (το ρήμα είναι μονόπτωτο)', ['γενική κτητική στο σύμμαχοι', 'έμμεσο αντικείμενο', 'γενική της αιτίας'], 'κρατῶ τινος: νικώ κάποιον.'),
];
const roleIdOf = (x: GreekRole): string => x.id ?? lineId('role', x.s!, x.w);
const roleChoice = (r: Rand, x: GreekRole): Made => choice(r, { id: roleIdOf(x), at: x.at, marks: 2, ask: `«${x.s}» Τι είναι συντακτικά το «${x.w}»;`, options: [x.role, ...x.not], how: x.how });

/** Kinds of clause and of condition, asked about one sentence each. */
interface Kind { at: string; s: string; ask: string; right: string; how: string }
const K = (at: string, s: string, right: string, how: string, ask: string): Kind => ({ at, s, right, how, ask });
const CLAUSE_ASK = 'Τι είδους είναι η δευτερεύουσα πρόταση;', IF_ASK = 'Τι δηλώνει ο υποθετικός λόγος;', DIRECT_ASK = 'Ποιος ήταν ο ευθύς λόγος;';
const CLAUSES = ['ειδική', 'ενδοιαστική', 'πλάγια ερωτηματική', 'αιτιολογική', 'τελική', 'αποτελεσματική (συμπερασματική)', 'χρονική', 'υποθετική', 'εναντιωματική', 'αναφορική'];
const CONDITIONS = ['το πραγματικό', 'το αντίθετο του πραγματικού', 'το προσδοκώμενο', 'αόριστη επανάληψη στο παρόν και στο μέλλον', 'απλή σκέψη του λέγοντος', 'αόριστη επανάληψη στο παρελθόν'];
const KINDS: Kind[] = [
  K(unit(7), 'Δέδοικα μὴ οἱ πολέμιοι ἔλθωσιν.', 'ενδοιαστική', 'Εξαρτάται από ρήμα φόβου και εισάγεται με το μή.', CLAUSE_ASK), K(unit(7), 'Ἔλεγεν ὅτι ὁ στρατηγὸς ἔφυγεν.', 'ειδική', 'Εξαρτάται από λεκτικό ρήμα: έλεγε ότι έφυγε.', CLAUSE_ASK), K(unit(7), 'Ἥκει ἵνα τὸν ἀδελφὸν σώσῃ.', 'τελική', 'Για ποιον σκοπό έχει έρθει; για να σώσει τον αδελφό του.', CLAUSE_ASK),
  K(unit(7), 'Οὕτω σοφὸς ἦν ὥστε πάντες αὐτὸν ἐτίμων.', 'αποτελεσματική (συμπερασματική)', 'Στην κύρια υπάρχει το οὕτω και η πρόταση εισάγεται με το ὥστε.', CLAUSE_ASK), K(unit(7), 'Ἠρώτων αὐτὸν τίς εἴη.', 'πλάγια ερωτηματική', 'Εξαρτάται από ρήμα ερώτησης και εισάγεται με το τίς.', CLAUSE_ASK), K(unit(7), 'Ὃν οἱ θεοὶ φιλοῦσιν, ἀποθνῄσκει νέος. (Μένανδρος)', 'αναφορική', 'Εισάγεται με την αναφορική αντωνυμία ὅν.', CLAUSE_ASK),
  K(unit(7), 'Ὅτε ἦλθον, ὁ πατὴρ ἔγραφεν ἐπιστολήν.', 'χρονική', 'Πότε έγραφε; όταν ήρθα.', CLAUSE_ASK), K(unit(7), 'Εἰ καὶ χρήματα πολλὰ ἔχεις, οὐκ εὐδαίμων εἶ.', 'εναντιωματική', 'εἰ καί: αν και έχεις πολλά χρήματα.', CLAUSE_ASK), K(unit(7), 'Οἱ Ἀθηναῖοι ὠργίζοντο ὅτι οὐκ ἐξῆλθον οἱ στρατηγοί.', 'αιτιολογική', 'Εξαρτάται από ρήμα ψυχικού πάθους: οργίζονταν επειδή.', CLAUSE_ASK),
  K(unit(8), 'Εἰ θεοί τι δρῶσιν αἰσχρόν, οὔκ εἰσιν θεοί. (Εὐριπίδης)', CONDITIONS[0], 'εἰ με οριστική στην υπόθεση, απλή οριστική στην απόδοση.', IF_ASK), K(unit(8), 'Εἰ ταῦτα λέγεις, ἁμαρτάνεις.', CONDITIONS[0], 'εἰ με οριστική, απόδοση οριστική αρκτικού χρόνου.', IF_ASK), K(unit(8), 'Εἰ ταῦτα ἔλεγες, ἡμάρτανες ἄν.', CONDITIONS[1], 'εἰ με οριστική παρατατικού, απόδοση δυνητική οριστική: αλλά δεν τα λες.', IF_ASK), K(unit(8), 'Εἰ μὴ ὑμεῖς ἤλθετε, ἐπορευόμεθα ἂν ἐπὶ βασιλέα. (Ξενοφῶν)', CONDITIONS[1], 'εἰ με οριστική αορίστου, απόδοση δυνητική οριστική: αλλά εσείς ήρθατε.', IF_ASK),
  K(unit(9), 'Ἐὰν ζητῇς καλῶς, εὑρήσεις.', CONDITIONS[2], 'ἐάν με υποτακτική, απόδοση οριστική μέλλοντα.', IF_ASK), K(unit(9), 'Ἢν ταῦτα ποιήσωμεν, νικήσομεν τοὺς πολεμίους.', CONDITIONS[2], 'ἤν (= ἐάν) με υποτακτική, απόδοση μέλλοντας.', IF_ASK), K(unit(9), 'Ἢν δ’ ἐγγὺς ἔλθῃ θάνατος, οὐδεὶς βούλεται θνῄσκειν. (Εὐριπίδης)', CONDITIONS[3], 'ἤν με υποτακτική, απόδοση οριστική ενεστώτα: κάθε φορά που.', IF_ASK), K(unit(9), 'Ἐάν τις κλέπτῃ, οἱ νόμοι αὐτὸν κολάζουσιν.', CONDITIONS[3], 'ἐάν με υποτακτική, απόδοση οριστική ενεστώτα: όποτε κάποιος κλέβει.', IF_ASK),
  K(unit(10), 'Εἰ ἀναγκαῖον εἴη ἀδικεῖν ἢ ἀδικεῖσθαι, ἑλοίμην ἂν μᾶλλον ἀδικεῖσθαι ἢ ἀδικεῖν. (Πλάτων)', CONDITIONS[4], 'εἰ με ευκτική, απόδοση δυνητική ευκτική.', IF_ASK), K(unit(10), 'Εἰ ταῦτα λέγοις, ἁμαρτάνοις ἄν.', CONDITIONS[4], 'εἰ με ευκτική, απόδοση δυνητική ευκτική.', IF_ASK), K(unit(10), 'Εἴ τις ἀντείποι, εὐθὺς ἐτεθνήκει. (με βάση τον Θουκυδίδη)', CONDITIONS[5], 'εἰ με επαναληπτική ευκτική, απόδοση οριστική ιστορικού χρόνου χωρίς ἄν.', IF_ASK), K(unit(10), 'Εἴ τινα ἴδοι ἀδικοῦντα, ἐκόλαζεν.', CONDITIONS[5], 'εἰ με ευκτική, απόδοση παρατατικός: κάθε φορά που έβλεπε, τιμωρούσε.', IF_ASK),
];
/** Direct speech behind an indirect sentence: the right one first. */
const DIRECT: Array<{ s: string; options: [string, string, string, string]; how: string }> = [
  { s: 'Ἔλεγεν ὅτι ὁ στρατηγὸς νικῴη.', options: ['Ὁ στρατηγὸς νικᾷ.', 'Ὁ στρατηγὸς νικήσει.', 'Ὁ στρατηγὸς νικάτω.', 'Ὁ στρατηγὸς νικῴη ἄν.'], how: 'Μετά από ιστορικό χρόνο η οριστική ενεστώτα γίνεται ευκτική του πλαγίου λόγου στον ίδιο χρόνο.' },
  { s: 'Νομίζει τοὺς πολεμίους φεύγειν.', options: ['Οἱ πολέμιοι φεύγουσιν.', 'Οἱ πολέμιοι ἔφυγον.', 'Τοὺς πολεμίους φεύγω.', 'Οἱ πολέμιοι φευγόντων.'], how: 'Το ειδικό απαρέμφατο ενεστώτα γίνεται οριστική ενεστώτα και το υποκείμενό του ονομαστική.' },
  { s: 'Ὁ στρατηγὸς ἐκέλευσε τοὺς στρατιώτας μένειν.', options: ['Μένετε, ὦ στρατιῶται.', 'Μένουσιν οἱ στρατιῶται.', 'Μενεῖτε, ὦ στρατιῶται.', 'Ἔμενον οἱ στρατιῶται.'], how: 'Μετά από ρήμα προσταγής το τελικό απαρέμφατο ήταν προστακτική.' },
  { s: 'Ἠρώτησεν ὅστις εἴη.', options: ['Τίς εἶ;', 'Τίς ἦν;', 'Τίς ἔσται;', 'Τίς ἴσθι;'], how: 'Πλάγια ερώτηση από ιστορικό χρόνο: η οριστική έγινε ευκτική και το τίς ὅστις.' },
  { s: 'Ἔφη τοὺς συμμάχους ἥξειν.', options: ['Οἱ σύμμαχοι ἥξουσιν.', 'Οἱ σύμμαχοι ἥκουσιν.', 'Οἱ σύμμαχοι ἧκον.', 'Οἱ σύμμαχοι ἡκέτωσαν.'], how: 'Απαρέμφατο μέλλοντα: οριστική μέλλοντα στον ευθύ λόγο.' },
  { s: 'Εἶπεν ὅτι τοῦτο οὐκ ἂν ποιήσειεν.', options: ['Τοῦτο οὐκ ἂν ποιήσαιμι.', 'Τοῦτο οὐ ποιῶ.', 'Τοῦτο οὐκ ἐποίησα.', 'Τοῦτο μὴ ποιήσῃς.'], how: 'Η δυνητική ευκτική μένει δυνητική ευκτική και στον πλάγιο λόγο.' },
];
function kindChoice(r: Rand, k: Kind): Made {
  const all = k.ask === CLAUSE_ASK ? CLAUSES : CONDITIONS;
  return choice(r, { id: lineId('kind', k.s), at: k.at, marks: 2, ask: `«${k.s.replace(/ \([^)]*\)$/, '')}»${/\(([^)]*)\)$/.exec(k.s) ? ` (${/\(([^)]*)\)$/.exec(k.s)![1]})` : ''} ${k.ask}`, options: [k.right, ...r.mix(all.filter((x) => x !== k.right)).slice(0, 3)], how: k.how });
}
export const GREEK_SINGLES: Single[] = [
  ...TAUGHT_SINGLES,
  ...[...OWN, ...inText].map((x): Single => ({ id: roleIdOf(x), at: x.at, make: (r) => ({ items: [roleChoice(r, x)] }) })),
  ...KINDS.map((k): Single => ({ id: lineId('kind', k.s), at: k.at, make: (r) => ({ items: [kindChoice(r, k)] }) })),
  ...DIRECT.map((d): Single => ({ id: lineId('direct', d.s), at: unit(15), make: (r) => ({ items: [choice(r, { id: lineId('direct', d.s), at: unit(15), marks: 2, ask: `«${d.s}» ${DIRECT_ASK}`, options: d.options, how: d.how })] }) })),
];
export const GREEK_EXERCISES: Maker[] = [...TAUGHT_EXERCISES, ...Object.keys(GREEK_FORMS).map(drill), { id: 'greek-text', marks: 30, at: ['greek/text'], count: PASSAGES.length, make: (r) => { const p = r.pick(PASSAGES); return { ...reading(p), items: [translation(p), meaning(p)] }; } }];
export const GREEK_ROLE_COUNT = inText.length;

/* ---------- Statements ---------- */

export const GREEK_TF: Statement[] = [
  ...TAUGHT_TF, ...INTRO_TF,
  S('5486/1', true, 'Η γενική κατηγορηματική συνοδεύει συνήθως τα ρήματα εἰμί και γίγνομαι.', 'Δείχνει κτήση, σύνολο, ύλη, ιδιότητα, αξία ή καταγωγή.'),
  S('5486/1', false, 'Το επιρρηματικό κατηγορούμενο συνοδεύει μόνο το ρήμα εἰμί.', 'Συνοδεύει κυρίως ρήματα που δείχνουν κίνηση και μεταφράζεται με επίρρημα.'),
  S('5486/1', true, 'Το προληπτικό κατηγορούμενο δείχνει ιδιότητα που αποκτά το υποκείμενο μετά την ενέργεια του ρήματος.', 'Συνοδεύει ρήματα όπως αὐξάνομαι, τρέφομαι, αἴρομαι.'),
  S('5486/2', true, 'Στα δίπτωτα ρήματα με αιτιατική και δοτική, άμεσο αντικείμενο είναι η αιτιατική.', 'Όταν η μία πτώση είναι αιτιατική, αυτή είναι το άμεσο αντικείμενο.'),
  S('5486/2', false, 'Το σύστοιχο αντικείμενο έχει πάντα διαφορετική ρίζα και σημασία από το ρήμα.', 'Έχει την ίδια ρίζα ή συγγενική σημασία: νόσον νοσῶ, μάχην μάχομαι.'),
  S('5486/2', true, 'Στην παθητική σύνταξη το κατηγορούμενο του αντικειμένου γίνεται κατηγορούμενο του υποκειμένου.', 'Κῦρον βασιλέα ἐποίησαν: Κῦρος βασιλεὺς ἐγένετο ή ἐποιήθη.'),
  S('5486/3', true, 'Η αιτιατική ενικού του βασιλεύς είναι βασιλέα με μακρό α.', 'βασιλέᾱ, βασιλέᾱς: το α είναι μακρό από αντιμεταχώρηση.'),
  S('5486/3', false, 'Η γενική ενικού του βασιλεύς είναι βασιλέος.', 'Είναι βασιλέως.'),
  S('5486/3', true, 'Το ἰχθύς έχει αιτιατική ενικού ἰχθύν.', 'Τα φωνηεντόληκτα σε -υς παίρνουν -ν.'),
  S('5486/4', true, 'Η γενική ενικού του πόλις τονίζεται στην προπαραλήγουσα: πόλεως.', 'Ο τόνος μένει όπως πριν από την αντιμεταχώρηση (πόληος, πόλεως).'),
  S('5486/4', false, 'Η αιτιατική πληθυντικού του πόλις είναι πόλιας.', 'Είναι πόλεις, ίδια με την ονομαστική.'),
  S('5486/4', true, 'Τα θηλυκά σε -ώ, όπως το ἠχώ, κλίνονται μόνο στον ενικό.', 'ἠχώ, ἠχοῦς, ἠχοῖ, ἠχώ, ἠχοῖ.'),
  S('5486/5', true, 'Το ἀνήρ έχει δοτική πληθυντικού ἀνδράσι.', 'Τα συγκοπτόμενα παίρνουν -α- πριν από το -σι: πατράσι, μητράσι, ἀνδράσι.'),
  S('5486/5', false, 'Η κλητική ενικού του πατήρ είναι πατήρ.', 'Είναι πάτερ, με το αδύνατο θέμα και ανέβασμα του τόνου.'),
  S('5486/5', true, 'Το ῥήτωρ έχει γενική ῥήτορος.', 'Διπλόθεμα: ισχυρό θέμα στην ονομαστική, αδύνατο (ῥητορ-) στις άλλες πτώσεις.'),
  S('5486/6', true, 'Η γενική πληθυντικού του θηλυκού της μετοχής λυθείς είναι λυθεισῶν.', 'Τα θηλυκά των τρικατάληκτων της γ΄ κλίσης κλίνονται κατά την α΄ και τονίζονται στη λήγουσα.'),
  S('5486/6', false, 'Η δοτική πληθυντικού του πᾶς στο αρσενικό είναι πάντεσι.', 'Είναι πᾶσι(ν).'),
  S('5486/6', true, 'Τα επίθετα σε -ων, -ον, όπως το σώφρων, είναι δικατάληκτα.', 'ὁ, ἡ σώφρων, τὸ σῶφρον.'),
  S('5486/7', true, 'Οι τελικές προτάσεις μετά από ιστορικό χρόνο μπορούν να έχουν ευκτική.', 'Είναι ευκτική του πλαγίου λόγου· μένει δυνατή και η υποτακτική.'),
  S('5486/7', false, 'Οι ενδοιαστικές προτάσεις εισάγονται με το ὅτι.', 'Εισάγονται με το μή (μὴ οὐ).'),
  S('5486/7', true, 'Οι ειδικές προτάσεις εισάγονται με το ὅτι ή το ὡς.', 'Εξαρτώνται από ρήματα λεκτικά, γνωστικά, αίσθησης.'),
  S('5486/8', true, 'Στο αντίθετο του πραγματικού η απόδοση έχει δυνητική οριστική.', 'Οριστική ιστορικού χρόνου με το ἄν.'),
  S('5486/8', false, 'Στο πραγματικό η υπόθεση εκφέρεται με υποτακτική.', 'Εκφέρεται με εἰ και οριστική κάθε χρόνου.'),
  S('5486/8', true, 'Η άρνηση στην υπόθεση είναι μή.', 'εἰ μή, ἐὰν μή.'),
  S('5486/9', true, 'Στο προσδοκώμενο η υπόθεση εκφέρεται με ἐάν (ἄν, ἤν) και υποτακτική.', 'Η απόδοση έχει συνήθως οριστική μέλλοντα.'),
  S('5486/9', false, 'Στην αόριστη επανάληψη στο παρόν και στο μέλλον η απόδοση έχει δυνητική ευκτική.', 'Έχει οριστική ενεστώτα ή γνωμικό αόριστο.'),
  S('5486/9', true, 'Το προσδοκώμενο και η αόριστη επανάληψη στο παρόν έχουν την ίδια μορφή υπόθεσης.', 'Ξεχωρίζουν από την απόδοση: μέλλοντας στο πρώτο, ενεστώτας στη δεύτερη.'),
  S('5486/10', true, 'Στην απλή σκέψη του λέγοντος η υπόθεση έχει ευκτική και η απόδοση δυνητική ευκτική.', 'εἰ λέγοις, ἁμαρτάνοις ἄν.'),
  S('5486/10', false, 'Στην αόριστη επανάληψη στο παρελθόν η απόδοση έχει μέλλοντα.', 'Έχει οριστική παρατατικού (ή αορίστου με ἄν).'),
  S('5486/10', true, 'Η ευκτική στην υπόθεση της αόριστης επανάληψης στο παρελθόν λέγεται επαναληπτική.', 'Σημαίνει «κάθε φορά που».'),
  S('5486/11', true, 'Ο μέλλοντας των υγρόληκτων και ενρινόληκτων ρημάτων κλίνεται όπως ο ενεστώτας των συνηρημένων σε -έω.', 'ἀγγελῶ, ἀγγελεῖς, ἀγγελεῖ, όπως ποιῶ.'),
  S('5486/11', false, 'Ο ενεργητικός αόριστος του μένω είναι ἔμενσα.', 'Είναι ἔμεινα: το σ χάθηκε και το φωνήεν του θέματος μάκρυνε.'),
  S('5486/11', true, 'Το κρίνω έχει ενεργητικό αόριστο ἔκρινα.', 'Χωρίς σίγμα: άσιγμος αόριστος.'),
  S('5486/12', true, 'Ο παθητικός παρακείμενος του ἀγγέλλω είναι ἤγγελμαι.', 'ἤγγελμαι, ἤγγελσαι, ἤγγελται, ἠγγέλμεθα, ἤγγελθε.'),
  S('5486/12', false, 'Το φθείρω σχηματίζει παθητικό αόριστο ἐφθέρθην.', 'Σχηματίζει παθητικό αόριστο β΄: ἐφθάρην.'),
  S('5486/12', true, 'Ο παθητικός αόριστος του κρίνω είναι ἐκρίθην.', 'Το ν χάνεται πριν από το θ: κέκρικα, κέκριμαι, ἐκρίθην.'),
  S('5486/13', true, 'Η αλληλοπαθητική αντωνυμία δεν έχει ονομαστική.', 'ἀλλήλων, ἀλλήλοις, ἀλλήλους: μόνο πλάγιες πτώσεις.'),
  S('5486/13', false, 'Η αλληλοπαθητική αντωνυμία έχει και ενικό αριθμό.', 'Χρειάζονται τουλάχιστον δύο πρόσωπα: μόνο δυϊκός και πληθυντικός.'),
  S('5486/13', true, 'Οι κτητικές αντωνυμίες για έναν κτήτορα στο α΄ πρόσωπο είναι ἐμός, ἐμή, ἐμόν.', 'Για πολλούς κτήτορες: ἡμέτερος, ἡμετέρα, ἡμέτερον.'),
  S('5486/14', true, 'Το β΄ ενικό της προστακτικής αορίστου του δίδωμι είναι δός.', 'Όμοια: θές, ἕς· στῆθι από το ἵστημι.'),
  S('5486/14', false, 'Το γ΄ πληθυντικό της οριστικής ενεστώτα του τίθημι είναι τίθουσι.', 'Είναι τιθέασι(ν).'),
  S('5486/14', true, 'Ο αόριστος ἔδωκα στον πληθυντικό έχει και τους τύπους ἔδομεν, ἔδοτε, ἔδοσαν.', 'Ενικός από τον αόριστο α΄, πληθυντικός κυρίως από τον αόριστο β΄.'),
  S('5486/15', true, 'Στον πλάγιο λόγο οι κύριες προτάσεις κρίσης γίνονται ειδικές προτάσεις ή ειδικό απαρέμφατο ή κατηγορηματική μετοχή.', 'Ανάλογα με το ρήμα της εξάρτησης.'),
  S('5486/15', false, 'Στον πλάγιο λόγο οι κύριες προτάσεις επιθυμίας γίνονται ειδικό απαρέμφατο.', 'Γίνονται τελικό απαρέμφατο.'),
  S('5486/15', true, 'Η ευκτική του πλαγίου λόγου χρειάζεται εξάρτηση από ιστορικό χρόνο.', 'Με αρκτικό χρόνο η έγκλιση δεν αλλάζει.'),
  S('5486/16', true, 'Το εἶμι στην οριστική ενεστώτα έχει σημασία μέλλοντα.', 'εἶμι: θα πάω. Χρησιμοποιείται ως μέλλοντας του ἔρχομαι.'),
  S('5486/16', false, 'Το απαρέμφατο του οἶδα είναι οἰδέναι.', 'Είναι εἰδέναι.'),
  S('5486/16', true, 'Το β΄ ενικό της προστακτικής του οἶδα και του εἰμί έχουν την ίδια μορφή, ἴσθι.', 'Ξεχωρίζουν από τα συμφραζόμενα.'),
  S('5486/17', true, 'Το απαρέμφατο αορίστου του γιγνώσκω είναι γνῶναι.', 'ἔγνων, γνῶναι, γνούς.'),
  S('5486/17', false, 'Η μετοχή αορίστου του βαίνω είναι βήσας.', 'Είναι βάς, βᾶσα, βάν.'),
  S('5486/17', true, 'Ο αόριστος ἔβην κλίνεται όπως ο αόριστος ἔστην του ἵσταμαι.', 'ἔβην, ἔβης, ἔβη, ἔβημεν, ἔβητε, ἔβησαν.'),
  S('5486/18', true, 'Από τα απόλυτα αριθμητικά ως το δέκα κλίνονται μόνο τα εἷς, δύο, τρεῖς, τέτταρες.', 'Από το πέντε ως το εκατό είναι άκλιτα.'),
  S('5486/18', false, 'Η γενική του μία είναι μίας.', 'Είναι μιᾶς, δοτική μιᾷ.'),
  S('5486/18', true, 'Το οὐδείς κλίνεται όπως το εἷς.', 'οὐδενός, οὐδενί, οὐδένα.'),
  S('5486/19', true, 'Η κλητική ενικού του νοῦς είναι νοῦ.', 'νόε, νοῦ.'),
  S('5486/19', false, 'Η ονομαστική πληθυντικού του ὀστοῦν είναι ὀστοῦα.', 'Είναι ὀστᾶ.'),
  S('5486/19', true, 'Τα σύνθετα του πλοῦς, όπως το ἔκπλους, τονίζονται παντού στην παραλήγουσα.', 'ἔκπλους, ἔκπλου, ἔκπλῳ, ἔκπλουν.'),
  S('5486/20', true, 'Το ἁπλοῦς σχηματίζει συγκριτικό ἁπλούστερος.', 'Τα σύνθετα του νοῦς και τα συνηρημένα σε -πλοῦς έχουν -ούστερος, -ούστατος.'),
  S('5486/20', false, 'Η ονομαστική πληθυντικού του ουδετέρου εὔνουν είναι συνηρημένη.', 'Μένει ασυναίρετο: εὔνοα.'),
  S('5486/20', true, 'Το χρυσοῦς έχει θηλυκό χρυσῆ και το ἀργυροῦς ἀργυρᾶ.', 'Μετά από ρ το θηλυκό έχει α.'),
  S('5486/21', true, 'Στην αττική κλίση ο τόνος μένει όπου είναι στην ονομαστική του ενικού.', 'νεώς, νεώ, νεῴ: και το Μενέλεως, Μενέλεω.'),
  S('5486/21', false, 'Η γενική ενικού του νεώς είναι νεοῦ.', 'Είναι νεώ.'),
  S('5486/21', true, 'Το ἵλεως είναι δικατάληκτο επίθετο της αττικής κλίσης.', 'ὁ, ἡ ἵλεως, τὸ ἵλεων.'),
  S('greek/participles', true, 'Η επιθετική μετοχή έχει συνήθως άρθρο και ισοδυναμεί με αναφορική πρόταση.', 'ὁ λέγων: αυτός που λέει.'),
  S('greek/participles', false, 'Η μετοχή που δείχνει σκοπό είναι συνήθως σε χρόνο αόριστο.', 'Είναι σε μέλλοντα, συχνά με το ὡς.'),
  S('greek/participles', true, 'Το τυγχάνω, το διατελῶ και το λανθάνω παίρνουν κατηγορηματική μετοχή.', 'Η μετοχή έχει τότε την κύρια σημασία.'),
  S('greek/infinitives', true, 'Το ειδικό απαρέμφατο μεταφράζεται με το «ότι».', 'Το τελικό μεταφράζεται με το «να».'),
  S('greek/infinitives', false, 'Στην ταυτοπροσωπία το υποκείμενο του απαρεμφάτου είναι σε αιτιατική.', 'Όταν είναι ίδιο με του ρήματος, εννοείται ή μπαίνει σε ονομαστική. Αιτιατική έχουμε στην ετεροπροσωπία.'),
  S('greek/infinitives', true, 'Το χρή και το δεῖ έχουν υποκείμενο απαρέμφατο.', 'Είναι απρόσωπα ρήματα.'),
  S('greek/syntax', true, 'Με υποκείμενο ουδέτερο πληθυντικού το ρήμα μπαίνει συνήθως στο γ΄ ενικό.', 'Αττική σύνταξη: τὰ παιδία παίζει.'),
  S('greek/syntax', false, 'Το ποιητικό αίτιο εκφέρεται πάντα με σκέτη γενική.', 'Εκφέρεται συνήθως με ὑπό και γενική, και με δοτική στον παρακείμενο και στα ρηματικά επίθετα.'),
  S('greek/syntax', true, 'Ο β΄ όρος της σύγκρισης εκφέρεται με γενική ή με το ἤ και ομοιοπτωσία.', 'σοφώτερος τούτου ή σοφώτερος ἢ οὗτος.'),
  S('greek/intro-socrates', true, 'Ο Σωκράτης ονόμαζε την τέχνη του μαιευτική, από το επάγγελμα της μητέρας του.', 'Η Φαιναρέτη ήταν μαία· εκείνος βοηθούσε να γεννηθεί η αλήθεια στην ψυχή του συνομιλητή.'),
  S('greek/intro-socrates', false, 'Ο Σωκράτης εξέθεσε τη διδασκαλία του σε πολλά συγγράμματα.', 'Δεν έγραψε τίποτε· τον γνωρίζουμε από τον Πλάτωνα, τον Ξενοφώντα, τον Αριστοφάνη, τον Αριστοτέλη.'),
  S('greek/intro-socrates', true, 'Η σωκρατική ειρωνεία είναι η προσποίηση άγνοιας, για να οδηγηθεί ο συνομιλητής στον έλεγχο των απόψεών του.', 'Ρωτά σαν να μην ξέρει και φέρνει στο φως τις αντιφάσεις.'),
  S('greek/intro-socrates', true, 'Με την επαγωγική μέθοδο ο Σωκράτης προχωρούσε από συγκεκριμένα παραδείγματα σε καθολικούς ορισμούς.', 'Ο Αριστοτέλης τού αποδίδει τους επακτικούς λόγους και το «ὁρίζεσθαι καθόλου».'),
  S('greek/intro-socrates', false, 'Για τον Σωκράτη κάποιος μπορεί να ξέρει το καλό και να κάνει με τη θέλησή του το κακό.', 'Πίστευε ότι η αρετή είναι γνώση και ότι κανείς δεν κάνει το κακό με τη θέλησή του.'),
  S('greek/intro-trial', true, 'Ο Σωκράτης δικάστηκε το 399 π.Χ.', 'Λίγα χρόνια μετά το τέλος του Πελοποννησιακού Πολέμου και την πτώση των Τριάκοντα.'),
  S('greek/intro-trial', true, 'Κατήγοροί του ήταν ο Μέλητος, ο Άνυτος και ο Λύκων.', 'Τη μήνυση υπέβαλε ο Μέλητος.'),
  S('greek/intro-trial', false, 'Ο Σωκράτης δέχτηκε την πρόταση των φίλων του να δραπετεύσει.', 'Αρνήθηκε, γιατί έπρεπε να υπακούσει στους νόμους, και ήπιε το κώνειο.'),
  S('greek/intro-trial', true, 'Η κατηγορία ήταν ότι δεν πιστεύει στους θεούς της πόλης, εισάγει νέες θεότητες και διαφθείρει τους νέους.', 'Αυτή ήταν η γραφή ἀσεβείας.'),
  S('greek/intro-trial', true, 'Μετά την καταδίκη του ο Σωκράτης έμεινε περίπου έναν μήνα στη φυλακή, ώσπου να γυρίσει το ιερό πλοίο από τη Δήλο.', 'Όσο έλειπε το πλοίο για τη γιορτή του Απόλλωνα, δεν γινόταν εκτέλεση.'),
  S('greek/intro-plato', true, 'Ο Πλάτωνας ίδρυσε την Ακαδημία στην Αθήνα.', 'Γύρω στο 387 π.Χ., μετά το πρώτο του ταξίδι στη Σικελία.'),
  S('greek/intro-plato', false, 'Ο Πλάτωνας υπήρξε δάσκαλος του Μεγάλου Αλεξάνδρου.', 'Δάσκαλος του Αλεξάνδρου ήταν ο Αριστοτέλης.'),
  S('greek/intro-plato', true, 'Ο Πλάτωνας ταξίδεψε τρεις φορές στη Σικελία, με την ελπίδα να εφαρμόσει τις πολιτικές του ιδέες.', 'Στην αυλή του Διονυσίου Α΄ και του Διονυσίου Β΄· απογοητεύτηκε.'),
  S('greek/intro-plato', true, 'Ο Πλάτωνας καταγόταν από αριστοκρατική οικογένεια της Αθήνας.', 'Γεννήθηκε το 428/427 π.Χ.'),
  S('greek/intro-plato', true, 'Μετά τον θάνατο του Σωκράτη ο Πλάτωνας πήγε στα Μέγαρα, κοντά στον φιλόσοφο Ευκλείδη.', 'Μαζί με άλλους από τον κύκλο του Σωκράτη.'),
  S('greek/intro-protagoras', true, 'Ο Πρωταγόρας ήταν σοφιστής από τα Άβδηρα.', 'Από τους πιο γνωστούς σοφιστές του 5ου αιώνα π.Χ.'),
  S('greek/intro-protagoras', false, 'Στον μύθο του Πρωταγόρα η αἰδώς και η δίκη δίνονται μόνο σε λίγους ανθρώπους.', 'Ο Δίας προστάζει να μοιραστούν σε όλους, αλλιώς δεν θα υπάρχουν πόλεις.'),
  S('greek/intro-protagoras', true, 'Κεντρικό θέμα του διαλόγου είναι αν η αρετή μπορεί να διδαχθεί.', 'Ο Πρωταγόρας υποστηρίζει πως ναι, ο Σωκράτης εκφράζει αμφιβολίες.'),
  S('greek/intro-protagoras', true, 'Ο Πρωταγόρας εκθέτει τις απόψεις του με τρεις τρόπους: με μύθο, με διάλεξη και με σχόλια σε ποιήματα.', 'Ο Σωκράτης προτιμά τη διαλεκτική, δηλαδή ερωτήσεις και απαντήσεις.'),
  S('greek/intro-protagoras', false, 'Για τον Σωκράτη η μακρά διάλεξη είναι ο ασφαλέστερος δρόμος προς την αλήθεια.', 'Ο ακροατής δεν προλαβαίνει να εξετάσει όσα ακούει· η διάλεξη πείθει, δεν ερευνά.'),
  S('greek/intro-republic', true, 'Η Πολιτεία αποτελείται από δέκα βιβλία.', 'Κύριο θέμα της είναι η δικαιοσύνη.'),
  S('greek/intro-republic', true, 'Στην ιδανική πολιτεία υπάρχουν τρεις τάξεις: δημιουργοί, φύλακες-επίκουροι και άρχοντες.', 'Αντιστοιχούν στα τρία μέρη της ψυχής.'),
  S('greek/intro-republic', false, 'Οι φύλακες της Πολιτείας έχουν δική τους ιδιοκτησία και οικογένεια.', 'Ζουν με κοινοκτημοσύνη, για να μη βάζουν το δικό τους συμφέρον πάνω από της πόλης.'),
  S('greek/intro-republic', true, 'Για τον Πλάτωνα δικαιοσύνη στην πόλη είναι να κάνει ο καθένας το έργο που του ταιριάζει.', '«τὰ αὑτοῦ πράττειν».'),
  S('greek/intro-republic', true, 'Ο Πλάτωνας πίστευε ότι τα κακά των πόλεων θα πάψουν, όταν βασιλέψουν οι φιλόσοφοι ή φιλοσοφήσουν οι βασιλιάδες.', 'Είναι η ιδέα των φιλοσόφων-βασιλέων.'),
  S('greek/intro-cave', true, 'Η αλληγορία του σπηλαίου βρίσκεται στην αρχή του έβδομου βιβλίου της Πολιτείας.', 'Μιλά για την παιδεία και την απαιδευσία.'),
  S('greek/intro-cave', false, 'Οι δεσμώτες του σπηλαίου βλέπουν τα ίδια τα πράγματα που περνούν πίσω τους.', 'Βλέπουν μόνο τις σκιές τους στον απέναντι τοίχο.'),
  S('greek/intro-cave', true, 'Στην αλληγορία του σπηλαίου ο ήλιος συμβολίζει την ιδέα του αγαθού.', 'Είναι το τελευταίο που καταφέρνει να δει όποιος βγει από τη σπηλιά.'),
  S('greek/intro-cave', false, 'Ο δεσμώτης που λύνεται και βγαίνει στο φως βλέπει αμέσως καθαρά και χαίρεται.', 'Στην αρχή η λάμψη τον πονά και θέλει να γυρίσει πίσω· συνηθίζει σιγά σιγά.'),
  S('greek/intro-cave', true, 'Όποιος γυρίσει στη σπηλιά για να ελευθερώσει τους άλλους κινδυνεύει από αυτούς.', 'Είναι υπαινιγμός για τον θάνατο του Σωκράτη.'),
  S('greek/intro-aristotle', true, 'Ο Αριστοτέλης γεννήθηκε στα Στάγιρα της Χαλκιδικής το 384 π.Χ.', 'Ο πατέρας του, ο Νικόμαχος, ήταν γιατρός του βασιλιά της Μακεδονίας Αμύντα.'),
  S('greek/intro-aristotle', true, 'Ο Αριστοτέλης έμεινε στην Ακαδημία του Πλάτωνα είκοσι χρόνια.', 'Από τα δεκαεπτά του ως τον θάνατο του Πλάτωνα.'),
  S('greek/intro-aristotle', false, 'Μετά τον θάνατο του Πλάτωνα διευθυντής της Ακαδημίας έγινε ο Αριστοτέλης.', 'Έγινε ο Σπεύσιππος, ανιψιός του Πλάτωνα.'),
  S('greek/intro-aristotle', true, 'Το 335 π.Χ. ο Αριστοτέλης άρχισε να διδάσκει στο Λύκειο της Αθήνας.', 'Επέστρεψε στην Αθήνα μετά τα χρόνια στη Μακεδονία.'),
  S('greek/intro-aristotle', true, 'Ο Αριστοτέλης πέθανε στη Χαλκίδα το 322 π.Χ.', 'Είχε φύγει από την Αθήνα μετά τον θάνατο του Αλεξάνδρου, όταν τον κατηγόρησαν για ασέβεια.'),
  S('greek/intro-ethics', true, 'Τα Ηθικά Νικομάχεια έχουν δέκα βιβλία.', 'Το όνομά τους συνδέεται με τον Νικόμαχο, γιο του Αριστοτέλη.'),
  S('greek/intro-ethics', true, 'Για τον Αριστοτέλη η ευδαιμονία είναι ενέργεια της ψυχής σύμφωνη με την αρετή.', 'Δεν είναι κατάσταση που την έχουμε, αλλά κάτι που κάνουμε.'),
  S('greek/intro-ethics', false, 'Ο Αριστοτέλης θεωρεί ότι η ηθική δεν έχει σχέση με την πολιτική.', 'Τη θεωρεί μέρος της πολιτικής φιλοσοφίας.'),
  S('greek/intro-politics', true, 'Τα Πολιτικά του Αριστοτέλη έχουν οκτώ βιβλία.', 'Εξετάζουν την πόλη, τα πολιτεύματα και την άριστη πολιτεία.'),
  S('greek/intro-politics', false, 'Για τον Αριστοτέλη η πόλη είναι τεχνητό κατασκεύασμα και όχι φυσικό.', 'Θεωρεί ότι η πόλη υπάρχει από τη φύση και ότι ο άνθρωπος είναι από τη φύση του πολιτικό ζώο.'),
];

/* ---------- The paper ---------- */

export const GREEK: { Α: Maker[]; Β: Maker[]; Γ: Maker[] } = { ...taughtParts(GREEK_TF.filter((s) => s.at.startsWith('greek/intro-'))), Γ: PASSAGES.map(partG) };
