/** Every form of every word we have, found by how it is written. */
import { CASES, GENDERS, MOODS, NUMBERS, PERSONS, PRONOUNS, TENSES, comparativeAdjective, conjugate, declineAdjective, declineNoun, declineParticiple, degreesOf, adverbsOf, futureParticiple, gerund, gerundive, hasVoice, infinitives, perfectParticiple, plainLatin, presentParticipleOf, superlativeAdjective, supine, type Declined, type Gender, type Mood, type Tense, type Voice } from './latin';
import { ADJECTIVES, NOUNS, VERBS } from './latinWords';

/** `word` as in a dictionary, its meaning, and what the form is. */
export interface Reading { word: string; el: string; what: string }

const G: Gender[] = ['m', 'f', 'n'];
const NUMBER = ['ενικού', 'πληθυντικού'];
export const TENSES_OF: Record<Mood, Tense[]> = { ind: ['pres', 'impf', 'fut', 'perf', 'plup', 'futp'], subj: ['pres', 'impf', 'perf', 'plup'], imp: ['pres', 'fut'] };
export const nounName = (n: (typeof NOUNS)[number]): string => `${n.nom}, ${n.only === 'p' ? declineNoun(n)[1][1][0] : declineNoun(n)[0][1][0]}`;
export const adjectiveName = (a: (typeof ADJECTIVES)[number]): string => (a.nom.length === 1 ? `${a.nom[0]}, ${a.gen}` : a.nom.join(', '));
export const verbName = (v: (typeof VERBS)[number]): string => v.pp.filter((x) => x && x !== '-').join(', ');

let index: Map<string, Reading[]> | null = null;
function build(): Map<string, Reading[]> {
  const out = new Map<string, Reading[]>();
  const add = (forms: string[] | null | undefined, word: string, el: string, what: string) => {
    for (const f of forms ?? []) {
      const k = plainLatin(f), list = out.get(k) ?? [];
      if (!list.some((r) => r.word === word && r.what === what)) list.push({ word, el, what });
      out.set(k, list);
    }
  };
  const table = (d: Declined, word: string, el: string, more = '') => d.forEach((row, k) => row.forEach((forms, c) => add(forms, word, el, `${CASES[c].toLowerCase()} ${NUMBER[k]}${more}`)));
  for (const n of NOUNS) table(declineNoun(n), nounName(n), n.el);
  for (const a of ADJECTIVES) {
    const word = adjectiveName(a), d = degreesOf(a), adv = adverbsOf(a);
    for (const g of G) {
      table(declineAdjective(a, g), word, a.el, `, ${GENDERS[g]}`);
      if (d.comparative && !d.more) table(declineAdjective(comparativeAdjective(d.comparative), g), word, a.el, ` του συγκριτικού, ${GENDERS[g]}`);
      if (d.superlative && !d.more) table(declineAdjective(superlativeAdjective(d.superlative), g), word, a.el, ` του υπερθετικού, ${GENDERS[g]}`);
    }
    if (adv.positive) add([adv.positive], word, a.el, 'επίρρημα, θετικός βαθμός');
    if (adv.comparative) add([adv.comparative], word, a.el, 'επίρρημα, συγκριτικός βαθμός');
    if (adv.superlative) add([adv.superlative], word, a.el, 'επίρρημα, υπερθετικός βαθμός');
  }
  for (const p of PRONOUNS) for (const [g, d] of Object.entries(p.forms)) table(d!, p.name, p.el, g === 'mfn' ? '' : `, ${GENDERS[g as Gender]}`);
  for (const v of VERBS) {
    const word = verbName(v);
    for (const voice of ['act', 'pass'] as Voice[]) {
      if (!hasVoice(v, voice)) continue;
      const side = v.dep || v.irr === 'sum' ? '' : voice === 'act' ? ' ενεργητικής φωνής' : ' παθητικής φωνής';
      for (const m of Object.keys(TENSES_OF) as Mood[]) for (const t of TENSES_OF[m]) for (const g of voice === 'pass' ? G : (['m'] as Gender[]))
        conjugate(v, m, t, voice, g).forEach((forms, p) => add(forms, word, v.el, `${PERSONS[p]}, ${MOODS[m]} ${TENSES[t]}${side}`));
    }
    for (const [name, form] of nounForms(v)) if (!/^(?:μετοχή|γερουνδιακό)/.test(name)) add(form.split(' / '), word, v.el, name);
    const pres = presentParticipleOf(v), perf = perfectParticiple(v), fut = futureParticiple(v), ndus = gerundive(v);
    for (const g of G) {
      if (pres) table(declineParticiple(pres, g), word, v.el, ` της μετοχής ενεστώτα, ${GENDERS[g]}`);
      if (perf) table(declineAdjective(superlativeAdjective(perf), g), word, v.el, ` της μετοχής παρακειμένου, ${GENDERS[g]}`);
      if (fut) table(declineAdjective(superlativeAdjective(fut), g), word, v.el, ` της μετοχής μέλλοντα, ${GENDERS[g]}`);
      if (ndus) table(declineAdjective(superlativeAdjective(ndus), g), word, v.el, ` του γερουνδιακού, ${GENDERS[g]}`);
    }
  }
  return out;
}

/** The forms of a verb that are nouns or adjectives, with their names. */
export function nounForms(v: (typeof VERBS)[number]): Array<[string, string]> {
  const inf = infinitives(v), ger = gerund(v), sup = supine(v), pres = presentParticipleOf(v), out: Array<[string, string]> = [];
  const add = (name: string, form: string | null | undefined) => { if (form) out.push([name, form]); };
  const side = (voice: Voice) => (v.dep || v.intr ? '' : voice === 'act' ? ' ενεργητικής φωνής' : ' παθητικής φωνής');
  for (const voice of ['act', 'pass'] as const) for (const t of ['pres', 'perf', 'fut'] as const) add(`απαρέμφατο ${TENSES[t]}${side(voice)}`, inf[`${t}.${voice}`]);
  add('μετοχή ενεστώτα', pres && `${pres.nom[0]} / ${pres.gen}`);
  add('μετοχή μέλλοντα', futureParticiple(v)); add('μετοχή παρακειμένου', perfectParticiple(v)); add('γερουνδιακό', gerundive(v));
  if (ger) (['γενική', 'δοτική', 'αιτιατική (με πρόθεση)', 'αφαιρετική'] as const).forEach((c, i) => add(`γερούνδιο, ${c}`, ger[i]));
  if (sup) { add('σουπίνο, αιτιατική', sup[0]); add('σουπίνο, αφαιρετική', sup[1]); }
  return out;
}

export const WORD_COUNT = NOUNS.length + ADJECTIVES.length + PRONOUNS.length + VERBS.length;
export { NUMBERS };
/** What a written form can be. Empty when it is not a form of our words. */
export function readForm(text: string): Reading[] {
  index ??= build();
  return index.get(plainLatin(text)) ?? [];
}
