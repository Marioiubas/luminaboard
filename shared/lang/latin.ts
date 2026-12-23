/**
 * Latin forms made by rule from what a dictionary gives (principal parts, genitive), so an answer
 * is worked out and never typed in. Checked against Collatinus, an independent analyser, before
 * it was committed (docs/languages.md). No long marks: school texts and answers have none.
 */
export type Gender = 'm' | 'f' | 'n';
/** Order of the Greek school grammar. */
export const CASES = ['Ονομαστική', 'Γενική', 'Δοτική', 'Αιτιατική', 'Κλητική', 'Αφαιρετική'] as const;
export const NUMBERS = ['Ενικός', 'Πληθυντικός'] as const;
export const GENDERS: Record<Gender, string> = { m: 'αρσενικό', f: 'θηλυκό', n: 'ουδέτερο' };
export const PERSONS = ['α΄ ενικό', 'β΄ ενικό', 'γ΄ ενικό', 'α΄ πληθυντικό', 'β΄ πληθυντικό', 'γ΄ πληθυντικό'] as const;

/** Every accepted way to write a form, the usual one first; empty when there is none. */
export type Forms = string[];
/** Singular then plural, six cases each. */
export type Declined = [Forms[], Forms[]];

export interface Noun {
  nom: string; gen: string; g: Gender; el: string;
  /** Genitive plural in -ium. */ ium?: boolean;
  /** Neuters like mare: ablative -i, plural -ia. */ mare?: boolean;
  only?: 's' | 'p';
  /** Forms the rule does not give: [number][case]. */
  odd?: Partial<Record<`${0 | 1}${0 | 1 | 2 | 3 | 4 | 5}`, Forms>>;
}

const join = (stem: string, ends: string[]): Forms[] => ends.map((e) => e.split('/').map((x) => stem + x));

export function declension(n: Noun): 1 | 2 | 3 | 4 | 5 {
  const g = n.gen;
  if (n.only === 'p') return g.endsWith('arum') ? 1 : g.endsWith('orum') ? 2 : 3;
  return g.endsWith('ae') ? 1 : g.endsWith('ei') && n.nom.endsWith('es') ? 5 : g.endsWith('us') ? 4 : g.endsWith('is') ? 3 : 2;
}

export function declineNoun(n: Noun): Declined {
  const d = declension(n), neuter = n.g === 'n';
  let s: Forms[], p: Forms[];
  if (d === 1) {
    const stem = n.gen.slice(0, n.only === 'p' ? -4 : -2);
    s = join(stem, ['a', 'ae', 'ae', 'am', 'a', 'a']); p = join(stem, ['ae', 'arum', 'is', 'as', 'ae', 'is']);
  } else if (d === 2) {
    const stem = n.gen.slice(0, n.only === 'p' ? -4 : -1);
    // filius, Gaius: -i and not -ie. consilium, filius: genitive in -ii or -i.
    const io = stem.endsWith('i');
    const voc = neuter ? [n.nom] : n.nom.endsWith('ius') ? [stem] : n.nom.endsWith('us') ? [`${stem}e`] : [n.nom];
    s = [[n.nom], io ? [`${stem}i`, stem] : [`${stem}i`], [`${stem}o`], neuter ? [n.nom] : [`${stem}um`], voc, [`${stem}o`]];
    p = neuter ? join(stem, ['a', 'orum', 'is', 'a', 'a', 'is']) : join(stem, ['i', 'orum', 'is', 'os', 'i', 'is']);
  } else if (d === 3) {
    const stem = n.only === 'p' ? n.gen.replace(/(?:ium|um)$/, '') : n.gen.slice(0, -2);
    const ium = n.ium || n.mare || (n.only === 'p' && n.gen.endsWith('ium'));
    const many = n.mare ? 'ia' : 'a';
    s = [[n.nom], [`${stem}is`], [`${stem}i`], neuter ? [n.nom] : [`${stem}em`], [n.nom], [stem + (n.mare ? 'i' : 'e')]];
    p = neuter ? join(stem, [many, ium ? 'ium' : 'um', 'ibus', many, many, 'ibus']) : join(stem, ['es', ium ? 'ium' : 'um', 'ibus', ium ? 'es/is' : 'es', 'es', 'ibus']);
  } else if (d === 4) {
    const stem = n.gen.slice(0, -2);
    s = neuter ? join(stem, ['u', 'us', 'u', 'u', 'u', 'u']) : join(stem, ['us', 'us', 'ui', 'um', 'us', 'u']);
    p = neuter ? join(stem, ['ua', 'uum', 'ibus', 'ua', 'ua', 'ibus']) : join(stem, ['us', 'uum', 'ibus', 'us', 'us', 'ibus']);
  } else {
    const stem = n.gen.slice(0, -2);
    s = join(stem, ['es', 'ei', 'ei', 'em', 'es', 'e']); p = join(stem, ['es', 'erum', 'ebus', 'es', 'es', 'ebus']);
  }
  if (n.only === 's') p = p.map(() => []);
  if (n.only === 'p') s = s.map(() => []);
  const out: Declined = [s, p];
  for (const [at, forms] of Object.entries(n.odd ?? {})) out[Number(at[0]) as 0 | 1][Number(at[1])] = forms;
  return out;
}

/* ---------- Adjectives ---------- */

export interface Adjective {
  /** Nominatives: bonus bona bonum, fortis forte, felix (genitive felicis). */
  nom: string[]; gen?: string; el: string;
  /** Genitive -ius, dative -i: solus, totus. */ ius?: boolean;
  /** Like vetus: ablative -e, plural -a, -um. */ hard?: boolean;
  /** melior, optimus when the rule does not give them; `more`: with magis, maxime; null: none. */
  degrees?: [comparative: string | null, superlative: string | null] | 'more' | null;
  adverb?: string | null;
}
const stemOf = (a: Adjective) => (a.gen ? a.gen.slice(0, -2) : a.nom.length === 3 ? a.nom[1].replace(/(?:a|is)$/, '') : a.nom[0].slice(0, -2));
const firstTwo = (a: Adjective) => a.nom.length === 3 && a.nom[1].endsWith('a');

export function declineAdjective(a: Adjective, g: Gender): Declined {
  const stem = stemOf(a);
  if (firstTwo(a)) {
    const out = declineNoun(g === 'f' ? { nom: a.nom[1], gen: `${stem}ae`, g, el: '' } : { nom: a.nom[g === 'm' ? 0 : 2], gen: `${stem}i`, g, el: '' });
    // The short genitive (fili) is for nouns only: medii, not medi.
    if (g !== 'f') { out[0][1] = [`${stem}i`]; if (g === 'm' && a.nom[0].endsWith('ius')) out[0][4] = [`${stem}e`]; }
    if (a.ius) { out[0][1] = [`${stem}ius`]; out[0][2] = [`${stem}i`]; out[0][4] = []; out[1][4] = []; }
    return out;
  }
  const nom = a.nom.length === 3 ? a.nom[g === 'm' ? 0 : g === 'f' ? 1 : 2] : a.nom.length === 2 ? a.nom[g === 'n' ? 1 : 0] : a.nom[0];
  const abl = a.hard ? ['e'] : ['i'], many = a.hard ? 'a' : 'ia', of = a.hard ? 'um' : 'ium';
  const s = [[nom], [`${stem}is`], [`${stem}i`], [g === 'n' ? nom : `${stem}em`], [nom], abl.map((e) => stem + e)];
  const p = g === 'n' ? join(stem, [many, of, 'ibus', many, many, 'ibus']) : join(stem, ['es', of, 'ibus', a.hard ? 'es' : 'es/is', 'es', 'ibus']);
  return [s, p];
}

/** A participle in -ns: ablative -e (as a participle) or -i (as an adjective). */
export const presentParticiple = (nom: string, gen: string): Adjective => ({ nom: [nom], gen, el: '' });
export function declineParticiple(p: Adjective, g: Gender): Declined {
  const out = declineAdjective(p, g);
  if (p.gen) out[0][5] = [`${stemOf(p)}e`, `${stemOf(p)}i`];
  return out;
}

const LIS = ['facilis', 'difficilis', 'similis', 'dissimilis', 'gracilis', 'humilis'];
/** Masculine nominative of the three degrees; the comparative and superlative can be missing. */
export function degreesOf(a: Adjective): { comparative: string | null; superlative: string | null; more: boolean } {
  if (a.degrees === null || a.ius) return { comparative: null, superlative: null, more: false };
  if (a.degrees === 'more') return { comparative: `magis ${a.nom[0]}`, superlative: `maxime ${a.nom[0]}`, more: true };
  if (a.degrees) return { comparative: a.degrees[0], superlative: a.degrees[1], more: false };
  const stem = stemOf(a), m = a.nom[0];
  return { comparative: `${stem}ior`, superlative: m.endsWith('er') ? `${m}rimus` : LIS.includes(m) ? `${stem}limus` : `${stem}issimus`, more: false };
}
/** melior: both genders alike, neuter melius, ablative -e, genitive plural -um. */
export function comparativeAdjective(masc: string): Adjective {
  return { nom: [masc, `${masc.slice(0, -2)}us`], gen: `${masc}is`, el: '', hard: true };
}
export const superlativeAdjective = (masc: string): Adjective => ({ nom: [masc, `${masc.slice(0, -2)}a`, `${masc.slice(0, -2)}um`], el: '' });
/** bene, celeriter, prudenter; then melius, optime. */
export function adverbsOf(a: Adjective): { positive: string | null; comparative: string | null; superlative: string | null } {
  const d = degreesOf(a), stem = stemOf(a);
  const positive = a.adverb !== undefined ? a.adverb : a.ius ? null : firstTwo(a) ? `${stem}e` : stem.endsWith('nt') ? `${stem}er` : `${stem}iter`;
  if (positive === null || !d.comparative || !d.superlative || d.more) return { positive, comparative: null, superlative: null };
  return { positive, comparative: `${d.comparative.slice(0, -2)}us`, superlative: `${d.superlative.slice(0, -2)}e` };
}

/* ---------- Pronouns ---------- */

export interface Pronoun { name: string; el: string; /** By gender; `mfn` when there is one set for all. */ forms: Partial<Record<Gender | 'mfn', Declined>> }
const row = (s: string): Forms[] => s.split(' ').map((x) => (x === '-' ? [] : x.split('/')));
const pro = (name: string, el: string, rows: Record<string, [string, string]>): Pronoun => ({ name, el, forms: Object.fromEntries(Object.entries(rows).map(([g, [s, p]]) => [g, [row(s), row(p)]])) as Pronoun['forms'] });
const demo = (name: string, el: string, stem: string, neuter: string): Pronoun => pro(name, el, {
  m: [`${name} ${stem}ius ${stem}i ${stem}um - ${stem}o`, `${stem}i ${stem}orum ${stem}is ${stem}os - ${stem}is`],
  f: [`${stem}a ${stem}ius ${stem}i ${stem}am - ${stem}a`, `${stem}ae ${stem}arum ${stem}is ${stem}as - ${stem}is`],
  n: [`${neuter} ${stem}ius ${stem}i ${neuter} - ${stem}o`, `${stem}a ${stem}orum ${stem}is ${stem}a - ${stem}is`],
});
const quidam = (g: string): [string, string] => (g === 'm'
  ? ['quidam cuiusdam cuidam quendam - quodam', 'quidam quorundam quibusdam quosdam - quibusdam']
  : g === 'f' ? ['quaedam cuiusdam cuidam quandam - quadam', 'quaedam quarundam quibusdam quasdam - quibusdam']
    : ['quoddam/quiddam cuiusdam cuidam quoddam/quiddam - quodam', 'quaedam quorundam quibusdam quaedam - quibusdam']);
export const PRONOUNS: Pronoun[] = [
  pro('ego', 'εγώ', { mfn: ['ego mei mihi me - me', 'nos nostri/nostrum nobis nos - nobis'] }),
  pro('tu', 'εσύ', { mfn: ['tu tui tibi te tu te', 'vos vestri/vestrum vobis vos vos vobis'] }),
  pro('sui', 'του εαυτού του (αυτοπαθής, γ΄ πρόσωπο)', { mfn: ['- sui sibi se/sese - se/sese', '- sui sibi se/sese - se/sese'] }),
  pro('hic', 'αυτός εδώ', { m: ['hic huius huic hunc - hoc', 'hi horum his hos - his'], f: ['haec huius huic hanc - hac', 'hae harum his has - his'], n: ['hoc huius huic hoc - hoc', 'haec horum his haec - his'] }),
  demo('ille', 'εκείνος', 'ill', 'illud'), demo('iste', 'αυτός (κοντά σου)', 'ist', 'istud'), demo('ipse', 'ο ίδιος', 'ips', 'ipsum'),
  pro('is', 'αυτός', { m: ['is eius ei eum - eo', 'ii/ei/i eorum iis/eis/is eos - iis/eis/is'], f: ['ea eius ei eam - ea', 'eae earum iis/eis/is eas - iis/eis/is'], n: ['id eius ei id - eo', 'ea eorum iis/eis/is ea - iis/eis/is'] }),
  pro('idem', 'ο ίδιος (όχι άλλος)', { m: ['idem eiusdem eidem eundem - eodem', 'iidem/eidem/idem eorundem iisdem/eisdem/isdem eosdem - iisdem/eisdem/isdem'], f: ['eadem eiusdem eidem eandem - eadem', 'eaedem earundem iisdem/eisdem/isdem easdem - iisdem/eisdem/isdem'], n: ['idem eiusdem eidem idem - eodem', 'eadem eorundem iisdem/eisdem/isdem eadem - iisdem/eisdem/isdem'] }),
  pro('qui', 'ο οποίος', { m: ['qui cuius cui quem - quo', 'qui quorum quibus quos - quibus'], f: ['quae cuius cui quam - qua', 'quae quarum quibus quas - quibus'], n: ['quod cuius cui quod - quo', 'quae quorum quibus quae - quibus'] }),
  pro('quidam', 'κάποιος', { m: quidam('m'), f: quidam('f'), n: quidam('n') }),
];

/* ---------- Verbs ---------- */

export type Mood = 'ind' | 'subj' | 'imp';
export type Tense = 'pres' | 'impf' | 'fut' | 'perf' | 'plup' | 'futp';
export type Voice = 'act' | 'pass';
export const MOODS: Record<Mood, string> = { ind: 'οριστική', subj: 'υποτακτική', imp: 'προστακτική' };
export const TENSES: Record<Tense, string> = { pres: 'ενεστώτα', impf: 'παρατατικού', fut: 'μέλλοντα', perf: 'παρακειμένου', plup: 'υπερσυντελίκου', futp: 'συντελεσμένου μέλλοντα' };
export const VOICES: Record<Voice, string> = { act: 'ενεργητικής φωνής', pass: 'παθητικής φωνής' };

export type Conj = 1 | 2 | 3 | '3io' | 4;
export interface Verb {
  /** First person, perfect, supine, infinitive; a deponent has hortor, hortatus, hortari. */
  pp: [string, string | null, string | null, string]; c: Conj; el: string;
  dep?: true;
  /** Forms by our own table: sum, fero, eo and those made from them. */
  irr?: 'sum' | 'possum' | 'fero' | 'eo' | 'volo' | 'nolo' | 'malo' | 'fio';
  /** Does not take a direct object: no personal passive. */
  intr?: true;
  /** facio: its passive is fio, but factus and faciendus are its own. */ byFio?: true;
  /** Imperative dic, duc, fac. */ short?: true;
  /** Future participle when the supine does not give it: moriturus. */ futp?: string;
}

const ACT = ['', 's', 't', 'mus', 'tis', 'nt'], PASS = ['r', 'ris/re', 'tur', 'mur', 'mini', 'ntur'];
const ends = (stem: string, xs: string[]): Forms[] => xs.map((x) => (x === '-' ? [] : x.split('/').map((e) => stem + e)));
const words = (s: string, before = ''): Forms[] => s.split(' ').map((x) => (x === '-' ? [] : x.split('/').map((e) => before + e)));

/** What comes before the irregular part: ab-sum, trans-eo. */
function prefix(v: Verb): string {
  const base = { sum: 'sum', possum: 'possum', fero: 'fero', eo: 'eo', volo: 'volo', nolo: 'nolo', malo: 'malo', fio: 'fio' }[v.irr!];
  return v.pp[0].slice(0, v.pp[0].length - base.length);
}

/** desum, but prosum and prodest: d before a vowel. */
const before = (pre: string, s: string): Forms[] => words(s).map((fs) => fs.map((f) => (pre === 'pro' && f.startsWith('e') ? `prod${f}` : pre + f)));

function irregular(v: Verb, m: Mood, t: Tense, voice: Voice): Forms[] | null {
  const pre = prefix(v), k = `${m}.${t}.${voice}`;
  switch (v.irr) {
    case 'sum': return ({ 'ind.pres.act': before(pre, 'sum es est sumus estis sunt'), 'ind.impf.act': before(pre, 'eram eras erat eramus eratis erant'), 'ind.fut.act': before(pre, 'ero eris erit erimus eritis erunt'), 'subj.pres.act': before(pre, 'sim sis sit simus sitis sint'), 'subj.impf.act': before(pre, 'essem/forem esses/fores esset/foret essemus essetis essent/forent').map((f) => (pre ? f.slice(0, 1) : f)), 'imp.pres.act': before(pre, '- es - - este -'), 'imp.fut.act': before(pre, '- esto esto - estote sunto') } as Record<string, Forms[]>)[k] ?? null;
    case 'possum': return ({ 'ind.pres.act': words('possum potes potest possumus potestis possunt'), 'ind.impf.act': words('poteram poteras poterat poteramus poteratis poterant'), 'ind.fut.act': words('potero poteris poterit poterimus poteritis poterunt'), 'subj.pres.act': words('possim possis possit possimus possitis possint'), 'subj.impf.act': words('possem posses posset possemus possetis possent') } as Record<string, Forms[]>)[k] ?? null;
    case 'fero': return ({ 'ind.pres.act': words('fero fers fert ferimus fertis ferunt', pre), 'ind.pres.pass': words('feror ferris/ferre fertur ferimur ferimini feruntur', pre), 'imp.pres.act': words('- fer - - ferte -', pre), 'imp.fut.act': words('- ferto ferto - fertote ferunto', pre), 'imp.pres.pass': words('- ferre - - ferimini -', pre), 'imp.fut.pass': words('- fertor fertor - - feruntor', pre) } as Record<string, Forms[]>)[k] ?? null;
    case 'eo': return ({
      'ind.pres.act': words('eo is it imus itis eunt', pre), 'ind.impf.act': ends(`${pre}iba`, ['m', 's', 't', 'mus', 'tis', 'nt']), 'ind.fut.act': words('ibo ibis ibit ibimus ibitis ibunt', pre), 'subj.pres.act': ends(`${pre}ea`, ['m', 's', 't', 'mus', 'tis', 'nt']), 'subj.impf.act': ends(`${pre}ire`, ['m', 's', 't', 'mus', 'tis', 'nt']), 'imp.pres.act': words('- i - - ite -', pre), 'imp.fut.act': words('- ito ito - itote eunto', pre),
      'ind.pres.pass': words('eor iris/ire itur imur imini euntur', pre), 'ind.impf.pass': ends(`${pre}iba`, PASS), 'ind.fut.pass': words('ibor iberis/ibere ibitur ibimur ibimini ibuntur', pre), 'subj.pres.pass': ends(`${pre}ea`, PASS), 'subj.impf.pass': ends(`${pre}ire`, PASS), 'imp.pres.pass': words('- ire - - imini -', pre), 'imp.fut.pass': words('- itor itor - - euntor', pre),
    } as Record<string, Forms[]>)[k] ?? null;
    case 'volo': return ({ 'ind.pres.act': words('volo vis vult volumus vultis volunt'), 'subj.pres.act': words('velim velis velit velimus velitis velint'), 'subj.impf.act': words('vellem velles vellet vellemus velletis vellent'), 'imp.pres.act': words('- - - - - -'), 'imp.fut.act': words('- - - - - -') } as Record<string, Forms[]>)[k] ?? null;
    case 'nolo': return ({ 'ind.pres.act': [['nolo'], ['non vis'], ['non vult'], ['nolumus'], ['non vultis'], ['nolunt']], 'subj.pres.act': words('nolim nolis nolit nolimus nolitis nolint'), 'subj.impf.act': words('nollem nolles nollet nollemus nolletis nollent'), 'imp.pres.act': words('- noli - - nolite -'), 'imp.fut.act': words('- nolito nolito - nolitote nolunto') } as Record<string, Forms[]>)[k] ?? null;
    case 'malo': return ({ 'ind.pres.act': words('malo mavis mavult malumus mavultis malunt'), 'subj.pres.act': words('malim malis malit malimus malitis malint'), 'subj.impf.act': words('mallem malles mallet mallemus malletis mallent'), 'imp.pres.act': words('- - - - - -'), 'imp.fut.act': words('- - - - - -') } as Record<string, Forms[]>)[k] ?? null;
    case 'fio': return ({ 'ind.pres.act': words('fio fis fit fimus fitis fiunt'), 'ind.impf.act': ends('fieba', ['m', 's', 't', 'mus', 'tis', 'nt']), 'ind.fut.act': words('fiam fies fiet fiemus fietis fient'), 'subj.pres.act': words('fiam fias fiat fiamus fiatis fiant'), 'subj.impf.act': ends('fiere', ['m', 's', 't', 'mus', 'tis', 'nt']), 'imp.pres.act': words('- fi - - fite -'), 'imp.fut.act': words('- - - - - -') } as Record<string, Forms[]>)[k] ?? null;
  }
  return null;
}

/** ag- for ago, mone- without its e, capi- without its i. */
function presentStem(v: Verb): string {
  const f = v.pp[0].replace(/r$/, '');
  return v.c === 1 || v.c === 3 ? f.slice(0, -1) : f.slice(0, -2);
}
/** The active infinitive; a deponent has none, but its imperfect subjunctive is made from it. */
export function activeInfinitive(v: Verb): string {
  if (!v.dep) return v.pp[3];
  return v.c === 3 || v.c === '3io' ? `${v.pp[3].slice(0, -1)}ere` : `${v.pp[3].slice(0, -1)}e`;
}
const passiveInfinitive = (v: Verb): string => (v.irr === 'fero' || v.irr === 'eo' ? `${v.pp[3].slice(0, -1)}i` : v.dep ? v.pp[3] : v.c === 3 || v.c === '3io' ? `${v.pp[3].slice(0, -3)}i` : `${v.pp[3].slice(0, -1)}i`);

const SUM: Verb = { pp: ['sum', 'fui', null, 'esse'], c: 3, el: 'είμαι', irr: 'sum', intr: true, futp: 'futurus' };
/** The participle: amatus, or for a deponent hortatus. */
export function perfectParticiple(v: Verb): string | null {
  if (v.intr && !v.byFio) return null;
  const s = v.dep ? v.pp[1] : v.pp[2];
  return s === null ? null : v.dep ? s : `${s.slice(0, -2)}us`;
}
/** Can the verb be used in this voice at all? */
export function hasVoice(v: Verb, voice: Voice): boolean {
  if (voice === 'act') return !v.dep;
  return Boolean(v.dep) || !(v.intr || (v.irr && v.irr !== 'fero' && v.irr !== 'eo'));
}

/** The six persons. `g`: gender of the participle in tenses made of two words. */
export function conjugate(v: Verb, m: Mood, t: Tense, voice: Voice, g: Gender = 'm'): Forms[] {
  const none: Forms[] = Array.from({ length: 6 }, () => []);
  if (!hasVoice(v, voice)) return none;
  // fio: its perfect is that of facio in the passive.
  const two = v.irr === 'fio' || voice === 'pass';
  if (t === 'perf' || t === 'plup' || t === 'futp') {
    if (m === 'imp' || (m === 'subj' && t === 'futp')) return none;
    if (two) {
      const p = v.irr === 'fio' ? 'factus' : perfectParticiple(v);
      if (!p) return none;
      const stem = p.slice(0, -2), s = stem + { m: 'us', f: 'a', n: 'um' }[g], pl = stem + { m: 'i', f: 'ae', n: 'a' }[g];
      const be = conjugate(SUM, m, ({ perf: 'pres', plup: 'impf', futp: 'fut' } as const)[t], 'act');
      return be.map((fs, i) => [`${i < 3 ? s : pl} ${fs[0]}`]);
    }
    if (!v.pp[1]) return none;
    const st = v.pp[1].slice(0, -1);
    const key = `${m}.${t}`;
    const all = key === 'ind.perf' ? ends(st, ['i', 'isti', 'it', 'imus', 'istis', 'erunt/ere']) : ends(st + { 'ind.plup': 'era', 'ind.futp': 'er', 'subj.perf': 'eri', 'subj.plup': 'isse' }[key]!, key === 'ind.futp' ? ['o', 'is', 'it', 'imus', 'itis', 'int'] : ['m', 's', 't', 'mus', 'tis', 'nt']);
    // redii: redisti as well as rediisti.
    return v.irr === 'eo' ? all.map((fs) => fs.flatMap((f) => (f.startsWith(`${st}is`) ? [f.replace(`${st}is`, `${st.slice(0, -1)}is`), f] : [f]))) : all;
  }
  const own = v.irr ? irregular(v, m, t, voice) : null;
  if (own) return own;
  if (v.irr === 'sum' || v.irr === 'possum') return none;
  const s = presentStem(v), c = v.c, i4 = c === 4 || c === '3io';
  if (m === 'ind' && t === 'pres') {
    const act = { 1: 'o as at amus atis ant', 2: 'eo es et emus etis ent', 3: 'o is it imus itis unt', '3io': 'io is it imus itis iunt', 4: 'io is it imus itis iunt' }[c];
    const pass = { 1: 'or aris/are atur amur amini antur', 2: 'eor eris/ere etur emur emini entur', 3: 'or eris/ere itur imur imini untur', '3io': 'ior eris/ere itur imur imini iuntur', 4: 'ior iris/ire itur imur imini iuntur' }[c];
    return words(voice === 'act' ? act : pass, s);
  }
  const tail = voice === 'act' ? ['m', ...ACT.slice(1)] : PASS;
  if (m === 'ind' && t === 'impf') return ends(s + (c === 1 ? 'aba' : i4 ? 'ieba' : 'eba'), tail);
  if (m === 'ind' && t === 'fut') {
    if (c === 1 || c === 2) return words(voice === 'act' ? 'bo bis bit bimus bitis bunt' : 'bor beris/bere bitur bimur bimini buntur', s + (c === 1 ? 'a' : 'e'));
    const x = i4 ? 'i' : '';
    return words(voice === 'act' ? 'am es et emus etis ent' : 'ar eris/ere etur emur emini entur', s + x);
  }
  if (m === 'subj' && t === 'pres') return ends(s + { 1: 'e', 2: 'ea', 3: 'a', '3io': 'ia', 4: 'ia' }[c], tail);
  if (m === 'subj' && t === 'impf') return ends(activeInfinitive(v), tail);
  if (m === 'imp' && t === 'pres') {
    const inf = activeInfinitive(v);
    if (voice === 'pass') return [[], [inf], [], [], [conjugate(v, 'ind', 'pres', 'pass')[4][0]], []];
    const one = v.short ? s : inf.slice(0, -2);
    return [[], [one], [], [], [c === 3 || c === '3io' ? `${s}ite` : `${one}te`], []];
  }
  if (m === 'imp' && t === 'fut') {
    const st = s + { 1: 'ato', 2: 'eto', 3: 'ito', '3io': 'ito', 4: 'ito' }[c], they = s + { 1: 'anto', 2: 'ento', 3: 'unto', '3io': 'iunto', 4: 'iunto' }[c];
    return voice === 'act' ? [[], [st], [st], [], [`${st}te`], [they]] : [[], [`${st}r`], [`${st}r`], [], [], [`${they}r`]];
  }
  return none;
}

/* ---------- The nominal forms ---------- */

export const presentParticipleOf = (v: Verb): Adjective | null => {
  if (v.irr === 'sum' || v.irr === 'malo' || v.irr === 'fio') return null;
  if (v.irr === 'possum') return null;
  if (v.irr === 'eo') return presentParticiple(`${prefix(v)}iens`, `${prefix(v)}euntis`);
  const s = v.irr === 'volo' || v.irr === 'nolo' ? v.pp[0].slice(0, -1) : v.irr === 'fero' ? v.pp[0].slice(0, -1) : presentStem(v);
  const a = s + (v.c === 1 ? 'a' : v.c === 4 || v.c === '3io' ? 'ie' : 'e');
  return presentParticiple(`${a}ns`, `${a}ntis`);
};
export function futureParticiple(v: Verb): string | null {
  if (v.futp) return v.futp;
  if (v.irr === 'fio' || v.irr === 'possum') return null;
  const p = v.dep ? v.pp[1] : v.pp[2];
  return p ? `${p.slice(0, -2)}urus` : null;
}
/** amandus; a verb without an object has none of its own (only «veniendum est»). */
export const gerundive = (v: Verb): string | null => (v.intr && !v.byFio ? null : ndus(v));
function ndus(v: Verb): string | null {
  const p = presentParticipleOf(v);
  if (!p || v.irr === 'volo' || v.irr === 'nolo') return null;
  return `${p.gen!.slice(0, -3)}dus`;
}
export function infinitives(v: Verb): Record<`${'pres' | 'perf' | 'fut'}.${Voice}`, string | null> {
  const fp = futureParticiple(v), pp = v.irr === 'fio' ? 'factus' : perfectParticiple(v), act = hasVoice(v, 'act'), pass = hasVoice(v, 'pass');
  const acc = (p: string) => `${p.slice(0, -2)}um, -am, -um`;
  const fio = v.irr === 'fio';
  return {
    'pres.act': act ? v.pp[3] : null, 'pres.pass': pass ? passiveInfinitive(v) : null,
    'perf.act': fio ? `${acc(pp!)} esse` : act && v.pp[1] ? (v.irr === 'eo' ? `${v.pp[1].slice(0, -1)}sse` : `${v.pp[1]}sse`) : null, 'perf.pass': pass && pp ? `${acc(pp)} esse` : null,
    'fut.act': fio ? 'factum iri' : act && fp ? `${acc(fp)} esse` : null, 'fut.pass': v.dep ? (fp ? `${acc(fp)} esse` : null) : pass && v.pp[2] ? `${v.pp[2]} iri` : null,
  };
}
/** Genitive, dative, accusative, ablative. */
export function gerund(v: Verb): string[] | null {
  const g = ndus(v);
  return g ? ['i', 'o', 'um', 'o'].map((e) => g.slice(0, -2) + e) : null;
}
export function supine(v: Verb): [string, string] | null {
  const s = v.dep ? (v.pp[1] ? `${v.pp[1].slice(0, -2)}um` : null) : v.pp[2];
  return s ? [s, s.slice(0, -1)] : null;
}

/* ---------- Reading answers ---------- */

/** Long marks, capitals, j for i, u and v, spaces: none of them makes an answer wrong. */
export const plainLatin = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/j/g, 'i').replace(/v/g, 'u').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
