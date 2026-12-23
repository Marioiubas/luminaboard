/** Every form of the Ancient Greek words we have, found by its letters. */
import { CASES, GENDERS, MOODS, PERSONS, TENSES, TENSES_OF, conjugate, declineAdjective, declineNoun, declineParticiple, degree, hasVoice, infinitive, participles, type Declined, type Gender, type Mood, type Noun, type Tense, type Verb, type Voice } from './greek';
import { plainGreek, sameGreek, shown } from './greekAccent';
import { ADJECTIVES, NOUNS, PRONOUNS, VERBS } from './greekWords';

/** `form` as it is written with its marks, the word as in a dictionary, its meaning, and what the form is. */
export interface GreekReading { form: string; word: string; el: string; what: string }

const G: Gender[] = ['m', 'f', 'n'], NUMBER = ['ενικού', 'πληθυντικού'], VOICE_LIST: Voice[] = ['act', 'mid', 'pass'];
export const PTC_TENSES: Tense[] = ['pres', 'fut', 'aor', 'perf'];
export const nounName = (n: Noun): string => `${shown(n.nom)}, ${declineNoun(n)[n.only === 'p' ? 1 : 0][1][0]}`;
export const adjectiveName = (a: (typeof ADJECTIVES)[number]): string => a.nom.map(shown).join(', ');
/** The passive has forms of its own only in the future and the aorist. */
const ownVoice = (v: Verb, t: Tense, voice: Voice): boolean => voice !== 'pass' || Boolean(v.noMid) || t === 'fut' || t === 'aor';
const side = (v: Verb, t: Tense, voice: Voice): string => (v.dep || v.actOnly ? '' : ` ${voice === 'act' ? 'ενεργητικής' : voice === 'pass' ? 'παθητικής' : t === 'fut' || t === 'aor' ? 'μέσης' : 'μέσης και παθητικής'} φωνής`);

let index: Map<string, GreekReading[]> | null = null;
function build(): Map<string, GreekReading[]> {
  const out = new Map<string, GreekReading[]>();
  const add = (forms: string[], word: string, el: string, what: string) => {
    for (const form of forms) for (const f of form.includes('(ν)') ? [form.replace('(ν)', ''), form.replace('(ν)', 'ν')] : [form]) {
      const k = plainGreek(f), list = out.get(k) ?? [];
      if (!list.some((r) => r.word === word && r.what === what && r.form === form)) list.push({ form, word, el, what });
      out.set(k, list);
    }
  };
  const table = (d: Declined, word: string, el: string, more = '') => d.forEach((row, k) => row.forEach((forms, c) => add(forms, word, el, `${CASES[c].toLowerCase()} ${NUMBER[k]}${more}`)));
  for (const n of NOUNS) table(declineNoun(n), nounName(n), n.el);
  for (const a of ADJECTIVES) {
    const word = adjectiveName(a);
    for (const g of G) {
      table(declineAdjective(a, g), word, a.el, `, ${GENDERS[g]}`);
      for (const [d, name] of [[a.comp, 'συγκριτικού'], [a.sup, 'υπερθετικού']] as const) for (const x of d?.split('/') ?? []) table(declineAdjective(degree(x), g), word, a.el, ` του ${name}, ${GENDERS[g]}`);
    }
    add(a.adv ? a.adv.split('/').map(shown) : [], word, a.el, 'επίρρημα, θετικός βαθμός');
  }
  for (const p of PRONOUNS) for (const [g, d] of Object.entries(p.forms)) table(d!, p.name, p.el, g === 'mfn' ? '' : `, ${GENDERS[g as Gender]}`);
  for (const v of VERBS) for (const voice of VOICE_LIST) {
    if (!hasVoice(v, voice)) continue;
    for (const m of Object.keys(TENSES_OF) as Mood[]) for (const t of TENSES_OF[m]) if (ownVoice(v, t, voice)) conjugate(v, m, t, voice).forEach((forms, p) => add(forms, v.v, v.el, `${PERSONS[p]}, ${MOODS[m]} ${TENSES[t]}${side(v, t, voice)}`));
    for (const t of PTC_TENSES) if (ownVoice(v, t, voice)) {
      add(infinitive(v, t, voice), v.v, v.el, `απαρέμφατο ${TENSES[t]}${side(v, t, voice)}`);
      for (const p of participles(v, t, voice)) for (const g of G) table(declineParticiple(p, g), v.v, v.el, ` της μετοχής ${TENSES[t]}${side(v, t, voice)}, ${GENDERS[g]}`);
    }
  }
  return out;
}
export const GREEK_WORD_COUNT = NOUNS.length + ADJECTIVES.length + PRONOUNS.length + VERBS.length;
/** What a written form can be. `exact`: its marks are right too; otherwise only its letters are. */
export function readGreek(text: string): { exact: boolean; all: GreekReading[] } {
  index ??= build();
  const all = index.get(plainGreek(text)) ?? [], exact = all.filter((r) => sameGreek(text, [r.form]) === 'right');
  return exact.length ? { exact: true, all: exact } : { exact: false, all };
}
