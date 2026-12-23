/**
 * Latin sentences built from parts and turned into another construction. We know the parts, so the
 * answer follows from the rule and is not a guess. Sentences are ours, not the book's.
 */
import { activeInfinitive, conjugate, declineAdjective, declineNoun, declineParticiple, futureParticiple, gerundive, perfectParticiple, plainLatin, presentParticipleOf, supine, type Adjective, type Gender, type Noun, type Tense, type Verb } from './latin';
import { NOUNS, VERBS } from './latinWords';

export type TurnKind = 'passive' | 'active' | 'accInf' | 'question' | 'ablAbs' | 'ablAbsPresent' | 'cum' | 'prohibition' | 'duty' | 'purposeGerundive' | 'purposeCausa' | 'purposeSupine' | 'conditional';
export interface Turn { kind: TurnKind; /** What to do, in Greek. */ ask: string; from: string; /** First the usual answer; word order is free. */ want: string[]; steps: string[] }
interface Dice { int(a: number, b: number): number; pick<T>(xs: readonly T[]): T }

const noun = (n: string) => NOUNS.find((x) => x.nom === n)!;
const verb = (v: string) => VERBS.find((x) => x.pp[0] === v)!;
type Count = 0 | 1;
const at = (n: Noun, k: Count, c: number): string => declineNoun(n)[k][c][0];
const NOM = 0, GEN = 1, DAT = 2, ACC = 3, ABL = 5;
const person = (k: Count) => (k ? 5 : 2);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const adj = (masc: string): Adjective => ({ nom: [masc, `${masc.slice(0, -2)}a`, `${masc.slice(0, -2)}um`], el: '' });
/** A participle or gerundive in the case, number and gender of its noun. */
const agree = (masc: string, g: Gender, k: Count, c: number): string => declineAdjective(adj(masc), g)[k][c][0];
const by = (word: string) => `${/^[aeiouh]/.test(word) ? 'ab' : 'a'} ${word}`;

/** Who does what to whom: every pair makes sense with either number that is given. */
const SCENES: Array<[who: string, verb: string, what: string, whatNumbers: Count[]]> = [
  ['miles', 'defendo', 'urbs', [0]], ['hostis', 'deleo', 'urbs', [0, 1]], ['dux', 'voco', 'miles', [1]], ['magister', 'laudo', 'puer', [0, 1]], ['magister', 'doceo', 'puer', [0, 1]], ['consul', 'mitto', 'legatus', [0, 1]], ['pater', 'amo', 'filius', [0, 1]], ['servus', 'porto', 'epistula', [0, 1]], ['imperator', 'supero', 'hostis', [1]], ['rex', 'duco', 'exercitus', [0]],
  ['puella', 'lego', 'liber', [0, 1]], ['civis', 'servo', 'patria', [0]], ['consul', 'accipio', 'legatus', [0, 1]], ['poeta', 'scribo', 'liber', [0, 1]], ['hostis', 'capio', 'castra', [1]], ['puer', 'audio', 'poeta', [0]], ['servus', 'invenio', 'pecunia', [0]], ['miles', 'relinquo', 'castra', [1]], ['dominus', 'punio', 'servus', [0, 1]], ['imperator', 'vinco', 'hostis', [1]], ['miles', 'interficio', 'dux', [0]], ['consul', 'moneo', 'civis', [1]], ['amicus', 'iuvo', 'puella', [0, 1]], ['dux', 'moveo', 'castra', [1]],
];
interface Scene { s: Noun; sk: Count; v: Verb; o: Noun; ok: Count }
function scene(r: Dice): Scene {
  const [who, what, whom, ks] = r.pick(SCENES);
  return { s: noun(who), sk: r.int(0, 1) as Count, v: verb(what), o: noun(whom), ok: r.pick(ks) };
}
const active = (x: Scene, t: Tense) => `${cap(at(x.s, x.sk, NOM))} ${at(x.o, x.ok, ACC)} ${conjugate(x.v, 'ind', t, 'act')[person(x.sk)][0]}`;
const passiveVerb = (x: Scene, t: Tense) => conjugate(x.v, 'ind', t, 'pass', x.o.g)[person(x.ok)][0];
const passive = (x: Scene, t: Tense) => `${cap(at(x.o, x.ok, NOM))} ${by(at(x.s, x.sk, ABL))} ${passiveVerb(x, t)}`;
const TENSE: Record<Tense, string> = { pres: 'ενεστώτα', impf: 'παρατατικό', fut: 'μέλλοντα', perf: 'παρακείμενο', plup: 'υπερσυντέλικο', futp: 'συντελεσμένο μέλλοντα' };
const num = (k: Count) => (k ? 'πληθυντικό' : 'ενικό');

const PURPOSES: Array<[who: string, came: string, verb: string, what: string]> = [
  ['legatus', 'venio', 'peto', 'pax'], ['miles', 'venio', 'defendo', 'urbs'], ['consul', 'venio', 'video', 'exercitus'], ['hostis', 'venio', 'deleo', 'castra'], ['puer', 'venio', 'audio', 'poeta'], ['amicus', 'venio', 'iuvo', 'dux'], ['servus', 'venio', 'quaero', 'dominus'], ['imperator', 'venio', 'libero', 'urbs'],
].filter((p) => VERBS.some((v) => v.pp[0] === p[2])) as Array<[string, string, string, string]>;

export function makeTurn(r: Dice, kind: TurnKind): Turn {
  switch (kind) {
    case 'passive': case 'active': {
      const x = scene(r), t = r.pick(['pres', 'impf', 'fut', 'perf', 'plup'] as const);
      const a = active(x, t), p = passive(x, t), subj = at(x.o, x.ok, NOM), agent = by(at(x.s, x.sk, ABL));
      return kind === 'passive'
        ? { kind, ask: 'Μετατρέψτε την ενεργητική σύνταξη σε παθητική.', from: `${a}.`, want: [`${p}.`], steps: [`Το αντικείμενο ${at(x.o, x.ok, ACC)} γίνεται υποκείμενο: ${subj}.`, `Το υποκείμενο ${at(x.s, x.sk, NOM)} γίνεται ποιητικό αίτιο. Είναι έμψυχο, άρα a/ab και αφαιρετική: ${agent}.`, `Το ρήμα μένει σε ${TENSE[t]} και συμφωνεί με το νέο υποκείμενο, σε ${num(x.ok)}: ${passiveVerb(x, t)}.`] }
        : { kind, ask: 'Μετατρέψτε την παθητική σύνταξη σε ενεργητική.', from: `${p}.`, want: [`${a}.`], steps: [`Το ποιητικό αίτιο ${agent} γίνεται υποκείμενο: ${at(x.s, x.sk, NOM)}.`, `Το υποκείμενο ${subj} γίνεται αντικείμενο: ${at(x.o, x.ok, ACC)}.`, `Το ρήμα μένει σε ${TENSE[t]} και συμφωνεί με το νέο υποκείμενο, σε ${num(x.sk)}: ${conjugate(x.v, 'ind', t, 'act')[person(x.sk)][0]}.`] };
    }
    case 'accInf': {
      const x = scene(r), t = r.pick(['pres', 'perf', 'fut'] as const), pass = t !== 'fut' && r.int(0, 1) === 1;
      const who = pass ? x.o : x.s, k = pass ? x.ok : x.sk, subj = at(who, k, ACC);
      const inf = pass
        ? t === 'pres' ? passiveInf(x.v) : `${agree(perfectParticiple(x.v)!, who.g, k, ACC)} esse`
        : t === 'pres' ? activeInfinitive(x.v) : t === 'perf' ? `${x.v.pp[1]}sse` : `${agree(futureParticiple(x.v)!, who.g, k, ACC)} esse`;
      const rest = pass ? by(at(x.s, x.sk, ABL)) : at(x.o, x.ok, ACC);
      return { kind, ask: 'Εξαρτήστε την πρόταση από τη φράση «Homines dicunt».', from: `${pass ? passive(x, t) : active(x, t)}.`, want: [`Homines dicunt ${subj} ${rest} ${inf}.`, ...(inf.endsWith(' esse') ? [`Homines dicunt ${subj} ${rest} ${inf.slice(0, -5)}.`] : [])], steps: [`Το dicunt είναι λεκτικό ρήμα: η πρόταση κρίσης γίνεται ειδικό απαρέμφατο.`, `Το υποκείμενο ${at(who, k, NOM)} γίνεται υποκείμενο του απαρεμφάτου σε αιτιατική (ετεροπροσωπία): ${subj}.`, `Η οριστική ${t === 'pres' ? 'ενεστώτα γίνεται απαρέμφατο ενεστώτα' : t === 'perf' ? 'παρακειμένου γίνεται απαρέμφατο παρακειμένου' : 'μέλλοντα γίνεται απαρέμφατο μέλλοντα'}: ${inf}.${inf.includes(' ') ? ` Η μετοχή συμφωνεί με το ${subj}.` : ''}`] };
    }
    case 'question': {
      const x = { ...scene(r), sk: 0 as Count }, t = r.pick(['pres', 'perf', 'fut'] as const), past = r.int(0, 1) === 1;
      const main = past ? 'Consul interrogavit' : 'Consul interrogat', o = at(x.o, x.ok, ACC);
      const form = t === 'fut' ? `${futureParticiple(x.v)} ${past ? 'esset' : 'sit'}` : conjugate(x.v, 'subj', t === 'pres' ? (past ? 'impf' : 'pres') : past ? 'plup' : 'perf', 'act')[2][0];
      const when = t === 'pres' ? 'το σύγχρονο' : t === 'perf' ? 'το προτερόχρονο' : 'το υστερόχρονο';
      const name = t === 'fut' ? `υποτακτική ${past ? 'παρατατικού' : 'ενεστώτα'} της ενεργητικής περιφραστικής συζυγίας` : `υποτακτική ${t === 'pres' ? (past ? 'παρατατικού' : 'ενεστώτα') : past ? 'υπερσυντελίκου' : 'παρακειμένου'}`;
      return { kind, ask: `Εξαρτήστε την ερώτηση από τη φράση «${main}».`, from: `Quis ${o} ${conjugate(x.v, 'ind', t, 'act')[2][0]}?`, want: [`${main} quis ${o} ${form}.`], steps: ['Η ευθεία ερώτηση γίνεται πλάγια ερωτηματική πρόταση, άρα το ρήμα μπαίνει σε υποτακτική.', `Εξάρτηση από ${past ? 'ιστορικό χρόνο (interrogavit)' : 'αρκτικό χρόνο (interrogat)'}: για ${when} χρειάζεται ${name}.`, `Άρα ${form}.`] };
    }
    case 'ablAbs': case 'cum': {
      const x = scene(r), p = perfectParticiple(x.v)!;
      const clause = `Cum ${at(x.o, x.ok, NOM)} ${by(at(x.s, x.sk, ABL))} ${conjugate(x.v, 'subj', 'plup', 'pass', x.o.g)[person(x.ok)][0]}`;
      const abs = `${at(x.o, x.ok, ABL)} ${by(at(x.s, x.sk, ABL))} ${agree(p, x.o.g, x.ok, ABL)}`;
      return kind === 'ablAbs'
        ? { kind, ask: 'Αντικαταστήστε τη δευτερεύουσα πρόταση με απόλυτη αφαιρετική (μόνο τη δευτερεύουσα).', from: `${clause}, omnes gaudebant.`, want: [`${cap(abs)}.`], steps: [`Το υποκείμενο της πρότασης (${at(x.o, x.ok, NOM)}) δεν έχει σχέση με την κύρια πρόταση, άρα η αφαιρετική είναι απόλυτη: ${at(x.o, x.ok, ABL)}.`, `Ο υπερσυντέλικος δείχνει το προτερόχρονο, άρα μετοχή παρακειμένου που συμφωνεί με το υποκείμενό της: ${agree(p, x.o.g, x.ok, ABL)}.`, 'Το cum φεύγει και οι υπόλοιποι όροι μένουν ίδιοι.'] }
        : { kind, ask: 'Αναλύστε την απόλυτη αφαιρετική σε δευτερεύουσα πρόταση με τον ιστορικό cum (μόνο τη δευτερεύουσα).', from: `${cap(abs)}, omnes gaudebant.`, want: [`${clause}.`], steps: [`Το υποκείμενο της μετοχής γίνεται υποκείμενο του ρήματος: ${at(x.o, x.ok, NOM)}.`, 'Η μετοχή παρακειμένου δείχνει το προτερόχρονο και το κύριο ρήμα (gaudebant) είναι ιστορικού χρόνου, άρα υποτακτική υπερσυντελίκου.', `Άρα ${conjugate(x.v, 'subj', 'plup', 'pass', x.o.g)[person(x.ok)][0]}, σε ${num(x.ok)} και στο γένος του υποκειμένου.`] };
    }
    case 'ablAbsPresent': {
      const x = scene(r), p = declineParticiple(presentParticipleOf(x.v)!, x.s.g)[x.sk][ABL][0];
      return { kind, ask: 'Αντικαταστήστε τη δευτερεύουσα πρόταση με απόλυτη αφαιρετική (μόνο τη δευτερεύουσα).', from: `Cum ${at(x.s, x.sk, NOM)} ${at(x.o, x.ok, ACC)} ${conjugate(x.v, 'subj', 'impf', 'act')[person(x.sk)][0]}, omnes tacebant.`, want: [`${cap(at(x.s, x.sk, ABL))} ${at(x.o, x.ok, ACC)} ${p}.`], steps: [`Το υποκείμενο της πρότασης γίνεται υποκείμενο της μετοχής σε αφαιρετική: ${at(x.s, x.sk, ABL)}.`, `Ο παρατατικός δείχνει το σύγχρονο, άρα μετοχή ενεστώτα: ${p}.${x.sk ? '' : ' Ως μετοχή παίρνει -e στην αφαιρετική του ενικού.'}`, `Η μετοχή κρατά το αντικείμενό της σε αιτιατική: ${at(x.o, x.ok, ACC)}.`] };
    }
    case 'prohibition': {
      const x = scene(r), many = r.int(0, 1) === 1, o = at(x.o, x.ok, ACC), noli = r.int(0, 1) === 1;
      const long = `${many ? 'Nolite' : 'Noli'} ${o} ${activeInfinitive(x.v)}`, ne = `Ne ${o} ${conjugate(x.v, 'subj', 'perf', 'act')[many ? 4 : 1][0]}`;
      return { kind, ask: noli ? 'Εκφράστε την απαγόρευση με ne και υποτακτική.' : 'Εκφράστε την απαγόρευση με περίφραση (noli / nolite).', from: `${noli ? long : ne}!`, want: [`${noli ? ne : long}!`], steps: ['Απαγόρευση στο β΄ πρόσωπο: ne + υποτακτική παρακειμένου ή noli / nolite + απαρέμφατο ενεστώτα.', noli ? `Το ${many ? 'nolite' : 'noli'} είναι ${num(many ? 1 : 0)}ς αριθμός: ${conjugate(x.v, 'subj', 'perf', 'act')[many ? 4 : 1][0]}.` : `Το ρήμα είναι στον ${num(many ? 1 : 0)}: ${many ? 'nolite' : 'noli'} ${activeInfinitive(x.v)}.`] };
    }
    case 'conditional': {
      const [o, does, agent, then] = r.pick(IFS), p = r.int(0, 5), a = verb(does), b = verb(then), how = r.pick(['unreal', 'past', 'possible'] as const);
      const t: Tense = how === 'unreal' ? 'impf' : how === 'past' ? 'plup' : 'pres';
      const what = how === 'possible' ? 'δυνατή ή πιθανή υπόθεση' : `αντίθετη του πραγματικού υπόθεση στο ${how === 'unreal' ? 'παρόν' : 'παρελθόν'}`;
      const first = conjugate(a, 'subj', t, 'act')[p][0], second = conjugate(b, 'subj', t, 'pass')[p];
      return { kind, ask: `Μετατρέψτε τον υποθετικό λόγο ώστε να εκφράζει ${what}.`, from: `Si ${o} ${conjugate(a, 'ind', 'pres', 'act')[p][0]}, ${agent} ${conjugate(b, 'ind', 'pres', 'pass')[p][0]}.`, want: second.map((s) => `Si ${o} ${first}, ${agent} ${s}.`), steps: [`Για ${what} χρειάζεται υποτακτική ${how === 'unreal' ? 'παρατατικού' : how === 'past' ? 'υπερσυντελίκου' : 'ενεστώτα'} και στην υπόθεση και στην απόδοση.`, `Υπόθεση: ${first}. Απόδοση: ${second[0]}.`] };
    }
    case 'duty': {
      const x = scene(r), debet = conjugate(verb('debeo'), 'ind', 'pres', 'act')[person(x.sk)][0], g = agree(gerundive(x.v)!, x.o.g, x.ok, NOM), est = x.ok ? 'sunt' : 'est';
      return { kind, ask: 'Εκφράστε το ίδιο νόημα με παθητική περιφραστική συζυγία.', from: `${cap(at(x.s, x.sk, NOM))} ${at(x.o, x.ok, ACC)} ${activeInfinitive(x.v)} ${debet}.`, want: [`${cap(at(x.o, x.ok, NOM))} ${at(x.s, x.sk, DAT)} ${g} ${est}.`], steps: [`Το αντικείμενο γίνεται υποκείμενο: ${at(x.o, x.ok, NOM)}.`, `Το πρόσωπο που πρέπει να ενεργήσει μπαίνει σε δοτική (δοτική προσωπική του ποιητικού αιτίου): ${at(x.s, x.sk, DAT)}.`, `Γερουνδιακό + sum, σε συμφωνία με το υποκείμενο: ${g} ${est}.`] };
    }
    case 'purposeGerundive': case 'purposeCausa': case 'purposeSupine': {
      const [who, came, does, what] = r.pick(PURPOSES), s = noun(who), k = r.int(0, 1) as Count, v = verb(does), o = noun(what), ok = (o.only === 'p' ? 1 : 0) as Count;
      const head = `${cap(at(s, k, NOM))}`, tail = conjugate(verb(came), 'ind', 'perf', 'act')[person(k)][0];
      const from = `${head} ${tail} ut ${at(o, ok, ACC)} ${conjugate(v, 'subj', 'impf', 'act')[person(k)][0]}.`;
      const g = gerundive(v)!, acc = agree(g, o.g, ok, ACC), gen = agree(g, o.g, ok, GEN);
      const ask = (how: string) => `Εκφράστε τον σκοπό με ${how} (μόνο τον σκοπό).`;
      if (kind === 'purposeSupine') return { kind, ask: ask('σουπίνο'), from, want: [`${at(o, ok, ACC)} ${supine(v)![0]}`], steps: [`Το ${tail} σημαίνει κίνηση, άρα ο σκοπός μπορεί να δηλωθεί με σουπίνο σε -um: ${supine(v)![0]}.`, `Το σουπίνο κρατά το αντικείμενο του ρήματος σε αιτιατική: ${at(o, ok, ACC)}.`] };
      if (kind === 'purposeCausa') return { kind, ask: ask('causa και γερουνδιακή έλξη'), from, want: [`${at(o, ok, GEN)} ${gen} causa`], steps: ['Το causa συντάσσεται με γενική και μπαίνει μετά από αυτήν.', `Έλξη: το αντικείμενο παίρνει την πτώση του γερουνδίου (γενική): ${at(o, ok, GEN)}.`, `Το γερούνδιο γίνεται γερουνδιακό και συμφωνεί με το ουσιαστικό: ${gen}.`] };
      return { kind, ask: ask('ad και γερουνδιακό'), from, want: [`ad ${at(o, ok, ACC)} ${acc}`], steps: ['Εμπρόθετο γερούνδιο με αντικείμενο σε αιτιατική: η γερουνδιακή έλξη είναι υποχρεωτική.', `Το ουσιαστικό παίρνει την πτώση της πρόθεσης ad: ${at(o, ok, ACC)}.`, `Το γερουνδιακό συμφωνεί με αυτό σε γένος, αριθμό και πτώση: ${acc}.`] };
    }
  }
}
/** Si + object + verb, then what follows from it, both of the same person. */
const IFS: Array<[object: string, does: string, by: string, then: string]> = [['librum', 'lego', 'a magistro', 'laudo'], ['urbem', 'defendo', 'a civibus', 'laudo'], ['hostes', 'vinco', 'ab omnibus', 'laudo'], ['amicum', 'iuvo', 'ab omnibus', 'amo'], ['epistulam', 'scribo', 'a patre', 'laudo'], ['servum', 'libero', 'a civibus', 'amo']];
const passiveInf = (v: Verb): string => (v.c === 3 || v.c === '3io' ? `${v.pp[3].slice(0, -3)}i` : `${v.pp[3].slice(0, -1)}i`);

export const TURNS: Array<{ id: TurnKind; name: string }> = [
  { id: 'passive', name: 'Ενεργητική → παθητική' }, { id: 'active', name: 'Παθητική → ενεργητική' }, { id: 'accInf', name: 'Ευθύς λόγος → ειδικό απαρέμφατο' }, { id: 'question', name: 'Ευθεία → πλάγια ερώτηση' },
  { id: 'ablAbs', name: 'Πρόταση → απόλυτη αφαιρετική (προτερόχρονο)' }, { id: 'ablAbsPresent', name: 'Πρόταση → απόλυτη αφαιρετική (σύγχρονο)' }, { id: 'cum', name: 'Απόλυτη αφαιρετική → πρόταση με cum' }, { id: 'prohibition', name: 'Απαγόρευση με δύο τρόπους' },
  { id: 'duty', name: 'debeo → παθητική περιφραστική συζυγία' }, { id: 'purposeGerundive', name: 'Σκοπός: ut → ad + γερουνδιακό' }, { id: 'purposeCausa', name: 'Σκοπός: ut → causa + γερουνδιακό' }, { id: 'purposeSupine', name: 'Σκοπός: ut → σουπίνο' }, { id: 'conditional', name: 'Υποθετικός λόγος: άλλο είδος' },
];

/** The perfect in -ere is the same form as in -erunt, and ab may stand before any letter. */
const words = (s: string): string[] => plainLatin(s).split(' ').map((w, i, all) => (w === 'ab' && /^[^aeiouh]/.test(all[i + 1] ?? '') ? 'a' : w));
const bag = (s: string) => words(s).sort().join(' ');
/** The right words in any order; a/ab must stand before its noun. */
export function sameSentence(said: string, want: string[]): boolean {
  return want.flatMap((w) => [w, w.replace(/erunt\b/g, 'ere')]).some((w) => {
    if (bag(said) !== bag(w)) return false;
    const pair = /\b(ab?|ad) ([a-z]+)/.exec(words(w).join(' '));
    return !pair || words(said).join(' ').includes(pair[1] === 'ad' ? 'ad ' : pair[0]);
  });
}
/** How much of the turn is right: of the words that had to change, those written, less what is there and should not be. Never all of it. */
export function turnShare(said: string, want: string, from: string): number {
  const old = words(from), need = words(want).filter((w) => !old.includes(w)), have = words(said);
  if (!need.length) return 0;
  const wrong = have.filter((w) => !words(want).includes(w)).length;
  return Math.max(0, Math.min(need.length - 0.5, need.filter((w) => have.includes(w)).length - wrong / 2)) / need.length;
}
export const sameForm = (said: string, want: string[]): boolean => want.some((w) => plainLatin(w) === plainLatin(said));
