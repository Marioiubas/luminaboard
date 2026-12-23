/**
 * Ancient Greek (Attic) forms by rule: declensions, degrees and conjugations as the school
 * grammar gives them, without the dual. A form that does not exist is [].
 */
import { accent, accentedAt, augment, bare, contract, keep, recede, shown, syllables } from './greekAccent';

export type Gender = 'm' | 'f' | 'n';
export type Case = 0 | 1 | 2 | 3 | 4;
export const CASES = ['Ονομαστική', 'Γενική', 'Δοτική', 'Αιτιατική', 'Κλητική'] as const;
export const NUMBERS = ['Ενικός', 'Πληθυντικός'] as const;
export const GENDERS: Record<Gender, string> = { m: 'αρσενικό', f: 'θηλυκό', n: 'ουδέτερο' };
/** [singular, plural], five cases each, every accepted form. */
export type Declined = string[][][];

/* ---------- Names ---------- */

/**
 * How a noun is declined. `a1`: first declension; `o`: second; `c`: a consonant stem; `ic`: a stem
 * that ends in a consonant with the accusative in -ν (χάρις); `s`: σ stems; the rest by their model.
 */
export type Model = 'a1' | 'o' | 'c' | 'ic' | 's' | 'polis' | 'pechys' | 'asty' | 'eus' | 'echo' | 'given';
export interface Noun {
  nom: string; g: Gender; el: string; model: Model;
  /** The stem without accent, where the nominative does not show it. */
  stem?: string;
  /** Vocative singular when it is not the nominative's. */
  voc?: string;
  /** All ten forms, for words with a declension of their own. */
  forms?: string;
  only?: 's' | 'p';
}
export const given = (forms: string): Declined => forms.split('|').map((half) => half.trim().split(/\s+/).map((f) => (f === '-' ? [] : f.split('/').map((x) => x.replace(/_/g, ' ')))));
const clean = (d: Declined): Declined => d.map((n) => n.map((c) => c.map(shown)));

/** Consonant stem + σι. */
export function withSigma(stem: string): string {
  if (stem === 'ὀντ') return 'οὐσ';
  if (/οντ$/.test(stem)) return `${stem.slice(0, -3)}ουσ`;
  if (/αντ$/.test(stem)) return `${stem.slice(0, -3)}ᾱσ`;
  if (/εντ$/.test(stem)) return `${stem.slice(0, -3)}εισ`;
  if (/υντ$/.test(stem)) return `${stem.slice(0, -3)}ῡσ`;
  if (/[πβφ]$/.test(stem)) return `${stem.slice(0, -1)}ψ`;
  if (/[κγχ]$/.test(stem) || /κτ$/.test(stem)) return `${stem.replace(/(κτ|[κγχ])$/, '')}ξ`;
  if (/[τδθν]$/.test(stem)) return `${stem.slice(0, -1)}σ`;
  return `${stem}σ`;
}
const circled = (nom: string): boolean => accentedAt(nom) === syllables(nom) - 1;

const A1: Record<string, [string[], string[]]> = {
  η: [['η', 'ης', 'ῃ', 'ην', 'η'], ['αι', 'ων', 'αις', 'ᾱς', 'αι']],
  ᾱ: [['ᾱ', 'ᾱς', 'ᾳ', 'ᾱν', 'ᾱ'], ['αι', 'ων', 'αις', 'ᾱς', 'αι']],
  /** Short α: after ρ and ι the genitive keeps α, elsewhere it takes η. */
  'α-ᾱς': [['α', 'ᾱς', 'ᾳ', 'αν', 'α'], ['αι', 'ων', 'αις', 'ᾱς', 'αι']],
  'α-ης': [['α', 'ης', 'ῃ', 'αν', 'α'], ['αι', 'ων', 'αις', 'ᾱς', 'αι']],
  ης: [['ης', 'ου', 'ῃ', 'ην', 'η'], ['αι', 'ων', 'αις', 'ᾱς', 'αι']],
  ᾱς: [['ᾱς', 'ου', 'ᾳ', 'ᾱν', 'ᾱ'], ['αι', 'ων', 'αις', 'ᾱς', 'αι']],
};
/** First-declension endings; `plural` says whether the genitive plural always takes the circumflex. */
function first(nom: string, nounLike: boolean, voc?: string): Declined {
  const end = Object.keys(A1).filter((k) => !k.includes('-')).find((k) => bare(nom).endsWith(k)) ?? (/[ρι]α$/.test(bare(nom)) ? 'α-ᾱς' : 'α-ης');
  const stem = bare(nom).slice(0, -(end.includes('-') ? 1 : [...end].length)), last = circled(nom);
  return A1[end].map((half, k) => half.map((e, c) => {
    if (k && c === 1) return [nounLike ? accent(stem + e, 1, { circ: true }) : keep(stem + e, nom, { circ: last })];
    if (!k && c === 4 && voc) return [voc];
    return [keep(stem + e, nom, { circ: last && (c === 1 || c === 2) })];
  }));
}
function second(nom: string, neuter: boolean, voc?: string): Declined {
  const stem = bare(nom).slice(0, -2), last = circled(nom);
  const ends = neuter ? [['ον', 'ου', 'ῳ', 'ον', 'ον'], ['α', 'ων', 'οις', 'α', 'α']] : [['ος', 'ου', 'ῳ', 'ον', 'ε'], ['οι', 'ων', 'οις', 'ους', 'οι']];
  return ends.map((half, k) => half.map((e, c) => [!k && c === 4 && voc ? voc : keep(stem + e, nom, { circ: last && (c === 1 || c === 2) })]));
}
const NO_SHIFT = new Set(['παιδ', 'φωτ', 'ὠτ', 'δᾳδ', 'Τρω']);
/** Third declension with a consonant stem. One-syllable stems accent the ending in genitive and dative. */
function third(nom: string, stem: string, g: Gender, o: { voc?: string; accN?: string } = {}): Declined {
  const one = syllables(stem) === 1 && !/ντ$/.test(stem);
  const put = (e: string, c: number, plural: boolean): string => {
    const w = e === 'σι(ν)' ? `${withSigma(stem)}ι(ν)` : stem + e;
    if (one && (c === 1 || c === 2) && !(plural && c === 1 && NO_SHIFT.has(stem))) return accent(w, 1, { circ: plural && c === 1 });
    // λαμπάς, λαμπάδος: the accent stays on the stem's syllable.
    return keep(w, nom);
  };
  const same = g === 'n';
  return [
    [[nom], [put('ος', 1, false)], [put('ι', 2, false)], [same ? nom : o.accN ?? put('α', 3, false)], [o.voc ?? nom]],
    [[put(same ? 'α' : 'ες', 0, true)], [put('ων', 1, true)], [put('σι(ν)', 2, true)], [put(same ? 'α' : 'ας', 3, true)], [put(same ? 'α' : 'ες', 4, true)]],
  ];
}

export function declineNoun(n: Noun): Declined {
  const w = bare(n.nom);
  const make = (): Declined => {
    switch (n.model) {
      case 'a1': return first(n.nom, true, n.voc);
      case 'o': return second(n.nom, n.g === 'n', n.voc);
      case 'c': return third(n.nom, n.stem!, n.g, { voc: n.voc });
      case 'ic': return third(n.nom, n.stem!, n.g, { voc: n.voc ?? n.nom.slice(0, -1), accN: `${n.nom.slice(0, -1)}ν` });
      case 's': {
        const stem = w.slice(0, -2);
        if (n.g === 'n') return ends(stem, n.nom, 'ος ους ει ος ος|η ων εσι(ν) η η', { 6: 'ῶν' }, OPEN_GENITIVE.has(n.nom) ? [`${stem}εων`] : undefined);
        const d = ends(stem, n.nom, 'ης ους ει η -|εις ων εσι(ν) εις εις', n.nom === 'τριήρης' ? {} : { 6: 'ῶν' });
        if (n.only === 's') d[0][3].push(`${d[0][3][0]}ν`);
        d[0][4] = [n.voc ?? recede(`${stem}ες`)];
        return d;
      }
      case 'polis': return ends(w.slice(0, -2), n.nom, 'ις εως ει ιν ι|εις εων εσι(ν) εις εις', {}, undefined, true);
      case 'pechys': return ends(w.slice(0, -2), n.nom, 'υς εως ει υν υ|εις εων εσι(ν) εις εις', {}, undefined, true);
      case 'asty': return ends(w.slice(0, -1), n.nom, 'υ εως ει υ υ|η εων εσι(ν) η η', {}, undefined, true);
      case 'eus': { const s = w.slice(0, -3); return given(`${s}εύς ${s}έως ${s}εῖ ${s}έᾱ ${s}εῦ|${s}εῖς/${s}ῆς ${s}έων ${s}εῦσι(ν) ${s}έᾱς ${s}εῖς/${s}ῆς`); }
      case 'echo': { const s = w.slice(0, -1); return given(`${s}ώ ${s}οῦς ${s}οῖ ${s}ώ ${s}οῖ|- - - - -`); }
      default: return given(n.forms!);
    }
  };
  const d = clean(make());
  if (n.only === 's') d[1] = d[1].map(() => []);
  if (n.only === 'p') d[0] = d[0].map(() => []);
  return d;
}
/** Endings on a stem, the accent kept; `fixed` gives an accented ending for one of the ten places. */
/** Neuters in -ος that are also written without the contraction: ὀρέων. */
const OPEN_GENITIVE = new Set(['ὄρος', 'κέρδος', 'ἄνθος', 'χεῖλος']);
function ends(stem: string, nom: string, list: string, fixed: Record<number, string>, alsoGenitive?: string[], free = false): Declined {
  return list.split('|').map((half, k) => half.split(' ').map((e, c) => {
    if (e === '-') return [];
    const own = fixed[k * 5 + c];
    if (own) return [stem + own, ...(k && c === 1 && alsoGenitive ? alsoGenitive.map((x) => keep(x, `${stem}έων`)) : [])];
    return [keep(stem + e, nom, { free: free && c === 1 })];
  }));
}

/* ---------- Adjectives ---------- */

export interface Adjective {
  /** Nominatives, two or three. */
  nom: string[]; el: string;
  /** Third-declension stem of the masculine and neuter, without accent. */
  stem?: string;
  comp?: string | null; sup?: string | null; adv?: string | null;
  /** Full forms per gender, for πολύς, μέγας and contracted ones. */
  forms?: Partial<Record<Gender, string>>;
  /** A comparative in -(ί)ων: βελτίονα and βελτίω. */
  short?: boolean;
}
export function declineAdjective(a: Adjective, g: Gender): Declined {
  const nom = g === 'n' ? a.nom[a.nom.length - 1] : g === 'f' && a.nom.length === 3 ? a.nom[1] : a.nom[0], w = bare(nom);
  if (a.forms?.[g]) return clean(given(a.forms[g]!));
  const masculine = a.nom[0], mw = bare(masculine);
  if (g === 'f' && a.nom.length === 3) {
    const d = first(nom, !mw.endsWith('ος'));
    // ἄξιος, ἀξία: the plural follows the masculine (ἄξιαι, ἀξίων).
    if (mw.endsWith('ος')) { const s = w.slice(0, -1), last = circled(masculine); d[1] = [[keep(`${s}αι`, masculine)], [keep(`${s}ων`, masculine, { circ: last })], [keep(`${s}αις`, masculine, { circ: last })], [keep(`${s}ᾱς`, masculine)], [keep(`${s}αι`, masculine)]]; }
    return clean(d);
  }
  if (mw.endsWith('ος')) return clean(second(nom, g === 'n'));
  if (mw.endsWith('υς')) {
    const s = mw.slice(0, -2), at = `${s}ύς`, base = circled(masculine) ? at : masculine;
    const put = (e: string) => keep(s + e, base === at ? `${s}έος` : base);
    const sing = [nom, put('εος'), circled(masculine) ? `${s}εῖ` : put('ει')];
    return clean(g === 'n' ? [[...sing, nom, nom].map((x) => [x]), [put('εα'), put('εων'), put('εσι(ν)'), put('εα'), put('εα')].map((x) => [x])]
      : [[...sing, `${masculine.slice(0, -1)}ν`, masculine.slice(0, -1)].map((x) => [x]), [`${s}εῖς`, put('εων'), put('εσι(ν)'), `${s}εῖς`, `${s}εῖς`].map((x) => [circled(masculine) ? x : keep(bare(x), base)])]);
  }
  if (mw.endsWith('ης') && !a.stem) {
    const s = mw.slice(0, -2), last = circled(masculine);
    const put = (e: string) => (last ? accent(s + e, e === 'εσι(ν)' ? 2 : 1, { circ: true }) : keep(s + e, masculine));
    const voc = last ? `${s}ές` : a.nom[1];
    return clean(g === 'n' ? [[[nom], [put('ους')], [put('ει')], [nom], [nom]], [[put('η')], [put('ων')], [put('εσι(ν)')], [put('η')], [put('η')]]]
      : [[[nom], [put('ους')], [put('ει')], [put('η')], [voc]], [[put('εις')], [put('ων')], [put('εσι(ν)')], [put('εις')], [put('εις')]]]);
  }
  const stem = a.stem!, d = third(nom, stem, g === 'n' ? 'n' : 'm', { voc: undefined });
  if (/ων$/.test(mw) && /ον$/.test(stem)) {
    // εὐδαίμων: the vocative is the neuter's; βελτίων has the short forms too.
    if (g !== 'n') d[0][4] = [a.nom[a.nom.length - 1]];
    if (a.short) {
      const s = stem.slice(0, -2), short = (e: string) => keep(s + e, masculine);
      if (g !== 'n') { d[0][3].push(short('ω')); d[1][0].push(short('ους')); d[1][3].push(short('ους')); d[1][4].push(short('ους')); } else for (const c of [0, 3, 4]) { d[1][c].push(short('ω')); if (mw === 'πλειων') d[0][c].push('πλέον'); }
    }
  } else if (g !== 'n' && /[αε]ν$/.test(stem)) d[0][4] = [a.nom[a.nom.length - 1]];
  return clean(d);
}
/** γλυκύς: γλυκύτερος; σοφός: σοφώτερος (after a short syllable the ο becomes ω). */
export const degree = (nom: string): Adjective => ({ nom: /ων$/.test(bare(nom)) ? [nom, recede(`${bare(nom).slice(0, -2)}ον`)] : [nom, keepThird(`${bare(nom).slice(0, -2)}${/[ρι]$/.test(bare(nom).slice(0, -2)) ? 'ᾱ' : 'η'}`, nom), keep(`${bare(nom).slice(0, -2)}ον`, nom)], el: '', ...(/ων$/.test(bare(nom)) ? { stem: `${bare(nom).slice(0, -2)}ον`, short: true } : {}) });
const keepThird = (word: string, basic: string) => keep(word, basic);

/** Participles: masculine, feminine, neuter and the stem. */
export interface Participle { nom: string[]; stem?: string }
export function declineParticiple(p: Participle, g: Gender): Declined {
  if (!p.stem) return declineAdjective({ nom: p.nom, el: '' }, g);
  const nom = p.nom[g === 'm' ? 0 : g === 'f' ? 1 : 2];
  if (g === 'f') return clean(first(nom, true));
  // Accents stay on the stem's syllable even when it has only one: ὤν, ὄντος.
  const at = accentedAt(p.nom[0]), put = (e: string) => accent(e === 'σι(ν)' ? `${withSigma(p.stem!)}ι(ν)` : p.stem! + e, Math.max(1, syllables(p.stem! + e) - at));
  const n = g === 'n';
  return clean([[[nom], [put('ος')], [put('ι')], [n ? nom : put('α')], [nom]], [[put(n ? 'α' : 'ες')], [put('ων')], [put('σι(ν)')], [put(n ? 'α' : 'ας')], [put(n ? 'α' : 'ες')]]]);
}

/* ---------- Verbs ---------- */

export type Voice = 'act' | 'mid' | 'pass';
export type Mood = 'ind' | 'subj' | 'opt' | 'imp';
export type Tense = 'pres' | 'impf' | 'fut' | 'aor' | 'perf' | 'plup';
export const TENSES: Record<Tense, string> = { pres: 'ενεστώτα', impf: 'παρατατικού', fut: 'μέλλοντα', aor: 'αορίστου', perf: 'παρακειμένου', plup: 'υπερσυντελίκου' };
export const MOODS: Record<Mood, string> = { ind: 'οριστική', subj: 'υποτακτική', opt: 'ευκτική', imp: 'προστακτική' };
export const VOICES: Record<Voice, string> = { act: 'ενεργητικής φωνής', mid: 'μέσης φωνής', pass: 'παθητικής φωνής' };
export const PERSONS = ['α΄ ενικό', 'β΄ ενικό', 'γ΄ ενικό', 'α΄ πληθυντικό', 'β΄ πληθυντικό', 'γ΄ πληθυντικό'] as const;
export const TENSES_OF: Record<Mood, Tense[]> = { ind: ['pres', 'impf', 'fut', 'aor', 'perf', 'plup'], subj: ['pres', 'aor', 'perf'], opt: ['pres', 'fut', 'aor', 'perf'], imp: ['pres', 'aor'] };
export type Forms = string[][];
/** How the perfect middle meets its endings: vowel, labial, velar, dental or σ, λ/ρ, ν. */
export type Meets = 'v' | 'p' | 'k' | 't' | 'l' | 'n';

/** Stems without accent and without augment; the engine adds both. */
export interface Verb {
  /** First person as in a dictionary. */
  v: string; el: string;
  /** Present stem; ends in α, ε, ο for contracted verbs (ᾱ for ζῶ, χρῶμαι). `open`: πλέω contracts only to ει. */
  pres?: string; open?: boolean;
  /** Middle or passive in form, active in meaning. */
  dep?: boolean;
  /** No middle or passive in use. */
  actOnly?: boolean;
  /** Passive, but no middle future or aorist. */
  noMid?: boolean;
  /** Future stem with its σ (λῡσ), or ending in ε when contracted (ἀγγελε). `futMid`: the active verb's future is a middle one, ἀκούσομαι. */
  fut?: string; futMid?: boolean;
  /** Aorist in -α (λῡσ) or with ε/ο (λαβ). */
  aorA?: string; aorO?: string;
  perf?: string; perfMid?: [string, Meets];
  /** Aorist passive without its η: λυθ, γραφ. */
  aorP?: string;
  /** Past stems that do not follow the rule: εἰχ, εἰδ. */
  past?: Partial<Record<'impf' | 'aorA' | 'aorO' | 'aorP' | 'plup', string>>;
  /** Imperatives that keep the accent on the end: εἰπέ, ἐλθέ. */
  impEnd?: boolean;
  /** Whole rows for verbs in -μι and the like: `pres.ind.act` → six forms; `.inf`, `.ptc` as well. */
  rows?: Record<string, string>;
  /** Second stems that are just as right: λέξω beside ἐρῶ. */
  also?: Partial<Verb>;
}
const cut = (s: string): string[] => s.split(' ').map((x) => (x === '-' ? '' : x));
const PRIMARY_ACT = cut('ω εις ει ομεν ετε ουσι(ν)'), PRIMARY_MID = ['ομαι', 'ῃ/ει', 'εται', 'ομεθα', 'εσθε', 'ονται'];
const PAST_ACT = cut('ον ες ε(ν) ομεν ετε ον'), PAST_MID = cut('ομην ου ετο ομεθα εσθε οντο');
const SUBJ_ACT = cut('ω ῃς ῃ ωμεν ητε ωσι(ν)'), SUBJ_MID = cut('ωμαι ῃ ηται ωμεθα ησθε ωνται');
const OPT_ACT = cut('οιμι οις οι οιμεν οιτε οιεν'), OPT_MID = cut('οιμην οιο οιτο οιμεθα οισθε οιντο');
const IMP_ACT = cut('- ε ετω - ετε οντων/ετωσαν'), IMP_MID = cut('- ου εσθω - εσθε εσθων/εσθωσαν');
const A_ACT = cut('α ας ε(ν) αμεν ατε αν'), A_MID = cut('αμην ω ατο αμεθα ασθε αντο');
const A_OPT_ACT = cut('αιμι ειας/αις ειε(ν)/αι αιμεν αιτε ειαν/αιεν'), A_OPT_MID = cut('αιμην αιο αιτο αιμεθα αισθε αιντο');
const A_IMP_ACT = cut('- ον ατω - ατε αντων/ατωσαν'), A_IMP_MID = cut('- αι ασθω - ασθε ασθων/ασθωσαν');
const row = (stem: string, list: string[], optative = false, how: (w: string) => string = (w) => recede(w, optative)): Forms => list.map((e) => (e ? e.split('/').map((x) => how(stem + x)) : []));
const joinRow = (stem: string, list: string[], v: Verb, optative = false): Forms => list.map((e) => (e ? e.split('/').map((x) => contracted(stem, x, v, optative)) : []));
const contracted = (stem: string, e: string, v: Verb, optative = false): string => (v.open && !/^ε/.test(e) ? recede(stem + e, optative) : contract(stem, e, optative));
const isContracted = (stem: string): boolean => /[αᾱεο]$/.test(stem) && !/[αεο][υι]$/.test(stem);
const none = (): Forms => [[], [], [], [], [], []];
const BE = { subj: cut('ὦ ᾖς ᾖ ὦμεν ἦτε ὦσι(ν)'), opt: ['εἴην', 'εἴης', 'εἴη', 'εἴημεν/εἶμεν', 'εἴητε/εἶτε', 'εἴησαν/εἶεν'] };
const with_ = (p: string[], be: string[]): Forms => be.map((b, i) => b.split('/').map((x) => `${p[i < 3 ? 0 : 1]} ${x}`));

export const past = (stem: string): string => augment(stem);
/** λελυκώς, λελυκότες · λελυμένος, λελυμένοι. */
const perfNames = (v: Verb, voice: Voice): string[] | null => {
  if (voice === 'act') return v.perf ? [`${v.perf}ώς`, `${v.perf}ότες`] : null;
  const m = midPerf(v);
  return m ? [`${m}μένος`, `${m}μένοι`] : null;
};
const BEFORE_M: Record<Meets, (s: string) => string> = { v: (s) => s, p: (s) => `${s}μ`, k: (s) => `${s}γ`, t: (s) => `${s}σ`, l: (s) => s, n: (s) => `${s}σ` };
/** `γεγρα` + p: γεγραμμένος. The stem is given without its last consonant (kept for λ, ρ). */
const midPerf = (v: Verb): string | null => (v.perfMid ? BEFORE_M[v.perfMid[1]](v.perfMid[0]) : null);
const MEET: Record<Exclude<Meets, 'v'>, string> = {
  p: 'μμαι ψαι πται μμεθα φθε', k: 'γμαι ξαι κται γμεθα χθε', t: 'σμαι σαι σται σμεθα σθε', l: 'μαι σαι ται μεθα θε', n: 'σμαι νσαι νται σμεθα νθε',
};
function middlePerfect(v: Verb, plup: boolean): Forms {
  const [s, meets] = v.perfMid!, stem = plup ? v.past?.plup ?? reduplicatedPast(s) : s;
  const turn = (e: string) => (plup ? e.replace(/μαι$/, 'μην').replace(/σαι$/, 'σο').replace(/ψαι$/, 'ψο').replace(/ξαι$/, 'ξο').replace(/ται$/, 'το') : e);
  const list = (meets === 'v' ? 'μαι σαι ται μεθα σθε νται' : MEET[meets]).split(' ').map(turn);
  const out: Forms = list.map((e) => [recede(stem + e)]);
  if (meets !== 'v') out.push([`${midPerf(v)}μένοι ${plup ? 'ἦσαν' : 'εἰσί(ν)'}`]);
  return out;
}
/** The pluperfect adds ἐ- to a reduplication; a perfect that starts with a vowel stays as it is. */
const reduplicatedPast = (s: string): string => (/^\p{L}/u.test(s.normalize('NFD')) && /^[αεηιουω]/.test(s.normalize('NFD').toLowerCase()) ? s : `ἐ${s}`);

/** The voice whose forms stand for this one: a middle future of an active verb, a deponent. */
/** A deponent has active forms only where it has rows for them: γέγονα, not γίγνω. */
const regular = (v: Verb, voice: Voice): boolean => hasVoice(v, voice) && !(v.dep && voice === 'act');
export function hasVoice(v: Verb, voice: Voice): boolean {
  if (v.dep) return voice === 'mid' || (voice === 'pass' ? Boolean(v.aorP) : Object.keys(v.rows ?? {}).some((k) => k.endsWith('.act')));
  return voice === 'act' || (!v.actOnly && !(voice === 'mid' && v.noMid));
}
const second_ = (v: Verb): Verb => ({ v: v.v, el: v.el, actOnly: v.actOnly, dep: v.dep, noMid: v.noMid, ...v.also });
/** Six persons, each with its accepted forms. */
export function conjugate(v: Verb, mood: Mood, tense: Tense, voice: Voice): Forms {
  if (v.also) { const b = conjugate(second_(v), mood, tense, voice); return conjugate({ ...v, also: undefined }, mood, tense, voice).map((f, i) => [...new Set([...f, ...b[i]])]); }
  const own = v.rows?.[`${tense}.${mood}.${voice}`] ?? (voice === 'pass' && tense !== 'aor' && tense !== 'fut' ? v.rows?.[`${tense}.${mood}.mid`] : undefined);
  if (own !== undefined) return own ? cut(own).map((x) => (x ? x.split('/').map((y) => shown(y.replace(/_/g, ' '))) : [])) : none();
  const out = raw(v, mood, tense, voice);
  return out.map((f) => f.map(shown));
}
function raw(v: Verb, mood: Mood, tense: Tense, voice: Voice): Forms {
  const act = voice === 'act';
  if (!regular(v, voice)) return none();
  if (tense === 'pres' || tense === 'impf') {
    if (!v.pres) return none();
    const c = isContracted(v.pres), stem = tense === 'impf' ? v.past?.impf ?? past(v.pres) : v.pres;
    const list = tense === 'impf' ? (act ? PAST_ACT : PAST_MID) : mood === 'ind' ? (act ? PRIMARY_ACT : c ? PRIMARY_MID.map((e) => (e === 'ῃ/ει' && !/ε$/.test(stem) ? 'ῃ' : e)) : PRIMARY_MID) : mood === 'subj' ? (act ? SUBJ_ACT : SUBJ_MID) : mood === 'opt' ? (act ? (c && !v.open ? ['οιην/οιμι', 'οιης/οις', 'οιη/οι', 'οιμεν', 'οιτε', 'οιεν'] : OPT_ACT) : OPT_MID) : act ? IMP_ACT : IMP_MID;
    return c ? joinRow(stem, list, v, mood === 'opt') : row(stem, list, mood === 'opt');
  }
  if (tense === 'fut') {
    if (mood === 'subj' || mood === 'imp') return none();
    if (voice === 'pass') return v.aorP ? row(`${v.aorP}ησ`, mood === 'opt' ? OPT_MID : PRIMARY_MID, mood === 'opt') : none();
    if (!v.fut) return none();
    const c = isContracted(v.fut), active = act && !v.futMid, list = mood === 'opt' ? (active ? (c ? ['οιην/οιμι', 'οιης/οις', 'οιη/οι', 'οιμεν', 'οιτε', 'οιεν'] : OPT_ACT) : OPT_MID) : active ? PRIMARY_ACT : PRIMARY_MID;
    return c ? joinRow(v.fut, list, v, mood === 'opt') : row(v.fut, list, mood === 'opt');
  }
  if (tense === 'aor') {
    if (voice === 'pass') return v.aorP ? passiveAorist(v, mood) : none();
    if (v.aorA) {
      if (mood === 'ind') return row(v.past?.aorA ?? past(v.aorA), act ? A_ACT : A_MID);
      if (mood === 'subj') return row(v.aorA, act ? SUBJ_ACT : SUBJ_MID);
      if (mood === 'opt') return row(v.aorA, act ? A_OPT_ACT : A_OPT_MID, true);
      return row(v.aorA, act ? A_IMP_ACT : A_IMP_MID);
    }
    if (v.aorO) {
      if (mood === 'ind') return row(v.past?.aorO ?? past(v.aorO), act ? PAST_ACT : PAST_MID);
      if (mood === 'subj') return row(v.aorO, act ? SUBJ_ACT : SUBJ_MID);
      if (mood === 'opt') return row(v.aorO, act ? OPT_ACT : OPT_MID, true);
      const f = row(v.aorO, act ? IMP_ACT : IMP_MID);
      if (act && v.impEnd) f[1] = [`${v.aorO}έ`];
      if (!act) f[1] = [`${v.aorO}οῦ`];
      return f;
    }
    return none();
  }
  if (mood === 'imp') return none();
  if (mood !== 'ind') {
    const p = perfNames(v, voice);
    if (!p) return none();
    const f = with_(p, BE[mood]);
    if (act) row(v.perf!, mood === 'subj' ? SUBJ_ACT : OPT_ACT, mood === 'opt').forEach((x, i) => f[i].push(...x));
    return f;
  }
  if (!act) return v.perfMid ? middlePerfect(v, tense === 'plup') : none();
  if (!v.perf) return none();
  return tense === 'perf' ? row(v.perf, cut('α ας ε(ν) αμεν ατε ᾱσι(ν)')) : row(v.past?.plup ?? reduplicatedPast(v.perf), cut('ειν/η εις/ης ει εμεν/ειμεν ετε/ειτε εσαν/εισαν'));
}
function passiveAorist(v: Verb, mood: Mood): Forms {
  const s = v.aorP!, on = (list: string) => list.split(' ').map((e) => (e === '-' ? [] : e.split('/').map((x) => s + x)));
  if (mood === 'ind') return row(v.past?.aorP ?? past(s), cut('ην ης η ημεν ητε ησαν'));
  if (mood === 'subj') return on('ῶ ῇς ῇ ῶμεν ῆτε ῶσι(ν)');
  if (mood === 'opt') return on('είην είης είη εῖμεν/είημεν εῖτε/είητε εῖεν/είησαν');
  return row(s, ['', /[θφχ]$/.test(s) && !/[φχ]$/.test(s) ? 'ητι' : 'ηθι', 'ητω', '', 'ητε', 'εντων/ητωσαν']);
}

export function infinitive(v: Verb, tense: Tense, voice: Voice): string[] {
  if (v.also) return [...new Set([...infinitive({ ...v, also: undefined }, tense, voice), ...infinitive(second_(v), tense, voice)])];
  const own = v.rows?.[`${tense}.inf.${voice}`] ?? (voice === 'pass' && tense !== 'aor' && tense !== 'fut' ? v.rows?.[`${tense}.inf.mid`] : undefined);
  if (own !== undefined) return own ? own.split('/').map(shown) : [];
  if (!regular(v, voice)) return [];
  const act = voice === 'act', open = (s: string): string => (/α$/.test(s) ? `${s.slice(0, -1)}ᾶν` : /ᾱ$/.test(s) ? `${s.slice(0, -1)}ῆν` : /ο$/.test(s) ? `${s.slice(0, -1)}οῦν` : `${s.slice(0, -1)}εῖν`);
  let out: string | null = null;
  if (tense === 'pres' && v.pres) out = isContracted(v.pres) ? (act ? open(v.pres) : contracted(v.pres, 'εσθαι', v)) : recede(v.pres + (act ? 'ειν' : 'εσθαι'));
  if (tense === 'fut') {
    if (voice === 'pass') out = v.aorP ? recede(`${v.aorP}ησεσθαι`) : null;
    else if (v.fut) out = isContracted(v.fut) ? (act && !v.futMid ? open(v.fut) : contracted(v.fut, 'εσθαι', v)) : recede(v.fut + (act && !v.futMid ? 'ειν' : 'εσθαι'));
  }
  if (tense === 'aor') {
    if (voice === 'pass') out = v.aorP ? `${v.aorP}ῆναι` : null;
    else if (v.aorA) out = act ? accent(`${v.aorA}αι`, 2) : recede(`${v.aorA}ασθαι`);
    else if (v.aorO) out = act ? `${v.aorO}εῖν` : `${v.aorO}έσθαι`;
  }
  if (tense === 'perf') {
    if (act) out = v.perf ? `${v.perf}έναι` : null;
    else if (v.perfMid) out = accent(v.perfMid[0] + { v: 'σθαι', p: 'φθαι', k: 'χθαι', t: 'σθαι', l: 'θαι', n: 'νθαι' }[v.perfMid[1]], 2);
  }
  return out ? [shown(out)] : [];
}

export function participle(v: Verb, tense: Tense, voice: Voice): Participle | null {
  const own = v.rows?.[`${tense}.ptc.${voice}`] ?? (voice === 'pass' && tense !== 'aor' && tense !== 'fut' ? v.rows?.[`${tense}.ptc.mid`] : undefined);
  if (own !== undefined) { if (!own) return null; const [nom, stem] = own.split('|'); return { nom: nom.split(' '), stem }; }
  if (!regular(v, voice)) return null;
  const act = voice === 'act';
  const mid = (w: string): Participle => { const s = bare(w).slice(0, -2); return { nom: [w, keep(`${s}η`, w), keep(`${s}ον`, w)] }; };
  const ont = (s: string, end = false): Participle => (end
    ? { nom: [`${s}ών`, `${s}οῦσα`, `${s}όν`], stem: `${s}οντ` }
    : isContracted(s) && !v.open
      ? { nom: [contracted(s, 'ων', v), contracted(s, 'ουσα', v), `${s.slice(0, -1)}${/[αᾱ]$/.test(s) ? 'ῶν' : 'οῦν'}`], stem: `${s.slice(0, -1)}${/[αᾱ]$/.test(s) ? 'ωντ' : 'ουντ'}` }
      // The accent stays where the masculine has it: παιδεύων, παιδεῦον.
      : { nom: [recede(`${s}ων`), keep(`${s}ουσα`, recede(`${s}ων`)), keep(`${s}ον`, recede(`${s}ων`))], stem: `${s}οντ` });
  if (tense === 'pres') return v.pres ? (act ? ont(v.pres) : mid(isContracted(v.pres) ? contracted(v.pres, 'ομενος', v) : recede(`${v.pres}ομενος`))) : null;
  if (tense === 'fut') {
    if (voice === 'pass') return v.aorP ? mid(recede(`${v.aorP}ησομενος`)) : null;
    if (!v.fut) return null;
    return act && !v.futMid ? ont(v.fut) : mid(isContracted(v.fut) ? contracted(v.fut, 'ομενος', v) : recede(`${v.fut}ομενος`));
  }
  if (tense === 'aor') {
    if (voice === 'pass') return v.aorP ? { nom: [`${v.aorP}είς`, `${v.aorP}εῖσα`, `${v.aorP}έν`], stem: `${v.aorP}εντ` } : null;
    if (v.aorA) return act ? { nom: [accent(`${v.aorA}ᾱς`, 2), accent(`${v.aorA}ᾱσα`, 3), accent(`${v.aorA}αν`, 2)], stem: `${v.aorA}αντ` } : mid(recede(`${v.aorA}αμενος`));
    if (v.aorO) return act ? ont(v.aorO, true) : mid(recede(`${v.aorO}ομενος`));
    return null;
  }
  if (tense === 'perf') {
    if (act) return v.perf ? { nom: [`${v.perf}ώς`, `${v.perf}υῖα`, `${v.perf}ός`], stem: `${v.perf}οτ` } : null;
    const m = midPerf(v);
    return m ? { nom: [`${m}μένος`, `${m}μένη`, `${m}μένον`] } : null;
  }
  return null;
}

/** Every right participle, the usual one first. */
export const participles = (v: Verb, tense: Tense, voice: Voice): Participle[] => [v, ...(v.also ? [second_(v)] : [])].flatMap((x) => participle(x, tense, voice) ?? []);

/** The three nominatives of a participle or an infinitive's name in the table. */
export { shown } from './greekAccent';
