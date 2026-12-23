import React, { useContext, useEffect, useRef, useState } from 'react';
import { CASES, GENDERS, MOODS, NUMBERS, PERSONS, TENSES, TENSES_OF, conjugate, declineAdjective, declineNoun, declineParticiple, degree, hasVoice, infinitive, participles, type Gender, type Mood, type Tense, type Voice } from '@shared/lang/greek';
import { plainGreek, sameGreek, shown } from '@shared/lang/greekAccent';
import { PTC_TENSES, adjectiveName, nounName, type GreekReading } from '@shared/lang/greekIndex';
import { ADJECTIVES, NOUNS, PRONOUNS, VERBS } from '@shared/lang/greekWords';
import { t as tr } from '../../i18n';
import { FormsTable } from './formsTable';
import { GreekKeys } from './greekKeys';
import { Bench, Choice, LabFrame, Pick, Read, TextField, useLab, type LabProps } from './kit';

/** Ancient Greek: every form by rule (shared/lang/greek.ts), with its breathings and accents. */

const G: Gender[] = ['m', 'f', 'n'];
const byName = <T,>(xs: T[], name: (x: T) => string) => [...xs].sort((a, b) => plainGreek(name(a)).localeCompare(plainGreek(name(b)), 'el'));
const NOUN_LIST = byName(NOUNS, (n) => n.nom), ADJ_LIST = byName(ADJECTIVES, (a) => a.nom[0]), VERB_LIST = byName(VERBS, (v) => v.v);
const WAY = () => [{ id: 'read', label: tr('Table') }, { id: 'fill', label: tr('Fill it in') }];
const NAME: Record<Tense, string> = { pres: 'Ενεστώτας', impf: 'Παρατατικός', fut: 'Μέλλοντας', aor: 'Αόριστος', perf: 'Παρακείμενος', plup: 'Υπερσυντέλικος' };
const LETTER = { m: 'αρσ.', f: 'θηλ.', n: 'ουδ.' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const mark = (said: string, want: string[]) => { const r = sameGreek(said, want); return r === 'letters' ? r : r === 'right'; };
const sixHeads = () => [tr('Sing.'), tr('Plur.')].flatMap((n) => G.map((g) => `${n} ${LETTER[g]}`));

export const GreekWordsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { word: 'n:χώρα', degree: 'pos', way: 'read' });
  const [kind, name] = [v.word.slice(0, 1), v.word.slice(2)];
  const noun = kind === 'n' ? NOUNS.find((n) => shown(n.nom) === name) ?? NOUNS[0] : null;
  const adj = kind === 'a' ? ADJECTIVES.find((a) => shown(a.nom[0]) === name) ?? ADJECTIVES[0] : null;
  const pron = noun || adj ? null : PRONOUNS.find((p) => p.name === name) ?? PRONOUNS[0];
  const up = adj && (v.degree === 'comp' ? adj.comp : v.degree === 'sup' ? adj.sup : null);
  const deg = up ? v.degree : 'pos';
  // κακίων and χείρων: both are right, so a cell holds the forms of both.
  const words = adj ? (up ? up.split('/').map(degree) : [adj]) : [];
  const tables = noun ? [declineNoun(noun)] : adj ? G.map((g) => words.map((a) => declineAdjective(a, g)).reduce((x, y) => x.map((half, k) => half.map((c, i) => [...c, ...y[k][i]])))) : pron!.forms.mfn ? [pron!.forms.mfn] : G.map((g) => pron!.forms[g]!);
  const rows = CASES.map((c, i) => ({ name: c, cells: [0, 1].flatMap((k) => tables.map((t) => t[k]?.[i] ?? [])) })).filter((r) => r.cells.some((c) => c.length));
  const caption = noun ? nounName(noun) : adj ? `${adjectiveName(adj)}${deg === 'pos' ? '' : `, ${deg === 'comp' ? tr('Comparative').toLowerCase() : tr('Superlative').toLowerCase()}`}` : pron!.name;
  return (
    <LabFrame
      locked={locked}
      stage={<GreekKeys off={v.way !== 'fill'}><FormsTable caption={caption} heads={tables.length === 1 ? [...NUMBERS] : sixHeads()} rows={rows} fill={v.way === 'fill'} same={mark} /></GreekKeys>}
      controls={
        <>
          <Pick label={tr('Word')} value={noun ? `n:${shown(noun.nom)}` : adj ? `a:${shown(adj.nom[0])}` : `p:${pron!.name}`} onChange={(word) => set({ word, degree: 'pos' })} groups={[
            { label: tr('Nouns'), options: NOUN_LIST.map((n) => ({ id: `n:${shown(n.nom)}`, label: nounName(n) })) },
            { label: tr('Adjectives'), options: ADJ_LIST.map((a) => ({ id: `a:${shown(a.nom[0])}`, label: adjectiveName(a) })) },
            { label: tr('Pronouns'), options: PRONOUNS.map((p) => ({ id: `p:${p.name}`, label: p.name })) },
          ]} />
          {adj && (adj.comp || adj.sup) && <Choice label={tr('Degree')} value={deg} onChange={(d) => set({ degree: d })} options={[{ id: 'pos', label: tr('Positive') }, ...(adj.comp ? [{ id: 'comp', label: tr('Comparative') }] : []), ...(adj.sup ? [{ id: 'sup', label: tr('Superlative') }] : [])]} />}
          <Choice label={tr('Practice')} value={v.way} onChange={(way) => set({ way })} options={WAY()} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Meaning')}>{noun?.el ?? adj?.el ?? pron!.el}</Read>
          {noun && <Read k={tr('Gender')}>{GENDERS[noun.g]}</Read>}
          {adj?.adv && <Read k={tr('Adverb')}>{adj.adv.split('/').map(shown).join(' / ')}</Read>}
        </>
      }
      note={tr('The table follows the rules of Attic grammar and lists every accepted form. A form with the right letters but the wrong accent is shown in yellow.')}
    />
  );
};

export const GreekVerbsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { verb: 'λύω', mood: 'ind', voice: 'act', tense: 'pres', way: 'read' });
  const { hidden } = useContext(Bench);
  const verb = VERBS.find((x) => x.v === v.verb) ?? VERBS[0];
  const moods = Object.keys(MOODS) as Mood[];
  const has = (x: Voice) => hasVoice(verb, x) && moods.some((m) => TENSES_OF[m].some((t) => conjugate(verb, m, t, x).some((f) => f.length)));
  const voices = (['act', 'mid', 'pass'] as Voice[]).filter(has);
  const voice = voices.includes(v.voice as Voice) ? (v.voice as Voice) : voices[0];
  const ptc = v.mood === 'ptc', mood = v.mood in MOODS ? (v.mood as Mood) : 'ind';
  const ptcTenses = PTC_TENSES.filter((t) => participles(verb, t, voice).length);
  const tense = ptcTenses.includes(v.tense as Tense) ? (v.tense as Tense) : ptcTenses[0];
  const tenses = TENSES_OF[mood].filter((t) => conjugate(verb, mood, t, voice).some((f) => f.length));
  const grid = tenses.map((t) => conjugate(verb, mood, t, voice));
  const all = ptc && tense ? G.map((g) => participles(verb, tense, voice).map((p) => declineParticiple(p, g)).reduce((x, y) => x.map((half, k) => half.map((c, i) => [...c, ...y[k][i]])))) : [];
  const heads = ptc ? sixHeads() : tenses.map((t) => NAME[t]);
  const rows = ptc
    ? CASES.map((c, i) => ({ name: c, cells: [0, 1].flatMap((k) => all.map((t) => t[k][i])) }))
    : PERSONS.map((p, i) => ({ name: p, cells: grid.map((g) => g[i]) })).filter((r) => r.cells.some((c) => c.length));
  const names = PTC_TENSES.flatMap((t) => {
    const inf = infinitive(verb, t, voice).join(' / '), p = participles(verb, t, voice).map((x) => x.nom.map(shown).join(', ')).join(' / ');
    return [...(inf ? [[`Απαρέμφατο ${TENSES[t]}`, inf]] : []), ...(p ? [[`Μετοχή ${TENSES[t]}`, p]] : [])];
  });
  return (
    <LabFrame
      locked={locked}
      stage={<GreekKeys off={v.way !== 'fill'}><FormsTable caption={`${verb.v}: ${ptc ? `μετοχή ${TENSES[tense]}` : MOODS[mood]}`} heads={heads} rows={rows} fill={v.way === 'fill'} same={mark} /></GreekKeys>}
      work={names.length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" open={v.way !== 'fill'}>
          <summary className="cursor-pointer font-semibold text-slate-900">{tr('Infinitives and participles')}</summary>
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {names.map(([k, form]) => <div key={k} className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1"><dt className="text-xs text-slate-600">{k}</dt><dd className="text-right">{hidden || v.way === 'fill' ? '?' : form}</dd></div>)}
          </dl>
        </details>
      )}
      controls={
        <>
          <Pick label={tr('Verb')} value={verb.v} onChange={(x) => set({ verb: x })} groups={[{ options: VERB_LIST.map((x) => ({ id: x.v, label: `${x.v} (${x.el})` })) }]} />
          <Choice label={tr('Mood')} value={ptc ? 'ptc' : mood} onChange={(m) => set({ mood: m })} options={[...moods.map((m) => ({ id: m as string, label: cap(MOODS[m]) })), ...(ptcTenses.length ? [{ id: 'ptc', label: tr('Participle') }] : [])]} />
          {ptc && ptcTenses.length > 1 && <Choice label={tr('Tense')} value={tense} onChange={(t) => set({ tense: t })} options={ptcTenses.map((t) => ({ id: t, label: NAME[t] }))} />}
          {!verb.dep && voices.length > 1 && <Choice label={tr('Voice')} value={voice} onChange={(x) => set({ voice: x })} options={voices.map((x) => ({ id: x, label: x === 'act' ? tr('Active') : x === 'mid' ? tr('Middle voice') : tr('Passive') }))} />}
          {verb.dep && voices.length > 1 && <Choice label={tr('Forms')} value={voice} onChange={(x) => set({ voice: x })} options={voices.map((x) => ({ id: x, label: x === 'act' ? tr('Active') : x === 'mid' ? tr('Middle voice') : tr('Passive') }))} />}
          <Choice label={tr('Practice')} value={v.way} onChange={(way) => set({ way })} options={WAY()} />
        </>
      }
      readouts={<><Read k={tr('Meaning')}>{verb.el}</Read>{verb.dep && <Read k={tr('Kind')}>{tr('deponent')}</Read>}</>}
      note={tr('The middle and the passive share their forms, except in the future and the aorist. (ν) may be written or left out.')}
    />
  );
};

/** What a form can be, worked out away from the page. */
function useReading(text: string): { exact: boolean; all: GreekReading[] } | null {
  const worker = useRef<Worker | null>(null);
  const [out, setOut] = useState<{ text: string; found: { exact: boolean; all: GreekReading[] } } | null>(null);
  useEffect(() => {
    const w = new Worker(new URL('./greekRead.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e) => setOut(e.data);
    worker.current = w;
    return () => w.terminate();
  }, []);
  useEffect(() => { worker.current?.postMessage({ text }); }, [text]);
  return out?.text === text ? out.found : null;
}
export const GreekReadLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { form: 'λύσω' });
  const { hidden } = useContext(Bench);
  const found = useReading(v.form);
  const words = [...new Set((found?.all ?? []).map((r) => r.word))].map((w) => ({ word: w, all: found!.all.filter((r) => r.word === w) }));
  const count = NOUNS.length + ADJECTIVES.length + PRONOUNS.length + VERBS.length;
  return (
    <LabFrame
      locked={locked}
      stage={
        <div className="min-h-[220px] rounded-xl border border-slate-200 bg-white p-4" data-greek-read aria-busy={!found}>
          <p className="text-xl font-semibold text-slate-900" lang="grc">{v.form || '…'}</p>
          {!found && v.form.trim() && <p className="mt-2 text-sm text-slate-600">{tr('Looking through the forms…')}</p>}
          {found && !found.all.length && v.form.trim() && <p className="mt-2 text-sm text-slate-700">{tr('This is not a form of the {n} words of the laboratory. Check the spelling, or it may be a word we don’t have.', { n: count })}</p>}
          {found && found.all.length > 0 && !found.exact && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{tr('With these letters there are the forms below. Look at the breathing and the accent of each.')}</p>}
          {words.map((w) => (
            <section key={w.word} className="mt-3">
              <h3 className="text-sm font-semibold text-slate-900">{hidden ? '?' : w.word}{!hidden && <span className="ml-2 font-normal text-slate-600">{w.all[0].el}</span>}</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-800">{w.all.map((r) => <li key={`${r.form} ${r.what}`}>{hidden ? '?' : found!.exact ? r.what : <><b className="font-medium">{r.form}</b>: {r.what}</>}</li>)}</ul>
            </section>
          ))}
        </div>
      }
      controls={<GreekKeys><TextField label={tr('Write a form')} value={v.form} max={40} onChange={(form) => set({ form })} /></GreekKeys>}
      readouts={<Read k={tr('What it can be')}>{found?.all.length ?? '…'}</Read>}
      note={tr('A form often belongs to more than one case or tense. The sentence decides which one it is.')}
    />
  );
};
