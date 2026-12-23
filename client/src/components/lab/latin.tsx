import React, { useContext, useMemo } from 'react';
import { CASES, GENDERS, MOODS, NUMBERS, PERSONS, PRONOUNS, TENSES, adverbsOf, comparativeAdjective, conjugate, declineAdjective, declineNoun, degreesOf, hasVoice, superlativeAdjective, type Gender, type Mood, type Voice } from '@shared/lang/latin';
import { TENSES_OF, WORD_COUNT, adjectiveName, nounForms, nounName, readForm, verbName, type Reading } from '@shared/lang/latinIndex';
import { TURNS, makeTurn, sameForm, sameSentence, turnShare, type TurnKind } from '@shared/lang/latinTurns';
import { ADJECTIVES, NOUNS, VERBS } from '@shared/lang/latinWords';
import { seeded } from '@shared/lab/models2';
import { t as tr } from '../../i18n';
import { FormsTable } from './formsTable';
import { Ans, Bench, Choice, LabButton, LabFrame, Pick, Read, TextField, useLab, type LabProps } from './kit';

/** Latin: every form by rule (shared/lang), so a table is never missing a word or a tense. */

const G: Gender[] = ['m', 'f', 'n'];
const byName = <T,>(xs: T[], name: (x: T) => string) => [...xs].sort((a, b) => name(a).localeCompare(name(b), 'la'));
const NOUN_LIST = byName(NOUNS, (n) => n.nom), ADJ_LIST = byName(ADJECTIVES, (a) => a.nom[0]), VERB_LIST = byName(VERBS, (v) => v.pp[0]);
const WAY = () => [{ id: 'read', label: tr('Table') }, { id: 'fill', label: tr('Fill it in') }];

export const LatinWordsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { word: 'n:puella', degree: 'pos', way: 'read' });
  const [kind, name] = [v.word.slice(0, 1), v.word.slice(2)];
  const noun = kind === 'n' ? NOUNS.find((n) => n.nom === name) ?? NOUNS[0] : null;
  const adj = kind === 'a' ? ADJECTIVES.find((a) => a.nom[0] === name) ?? ADJECTIVES[0] : null;
  const pron = kind === 'p' ? PRONOUNS.find((p) => p.name === name) ?? PRONOUNS[0] : null;
  const deg = adj ? degreesOf(adj) : null, adv = adj ? adverbsOf(adj) : null;
  const degree = deg && !deg.more && ((v.degree === 'comp' && deg.comparative) || (v.degree === 'sup' && deg.superlative)) ? v.degree : 'pos';
  const short = [tr('Sing.'), tr('Plur.')], letter = { m: 'αρσ.', f: 'θηλ.', n: 'ουδ.' };
  const tables = noun ? [declineNoun(noun)] : adj
    ? G.map((g) => declineAdjective(degree === 'comp' ? comparativeAdjective(deg!.comparative!) : degree === 'sup' ? superlativeAdjective(deg!.superlative!) : adj, g))
    : pron!.forms.mfn ? [pron!.forms.mfn] : G.map((g) => pron!.forms[g]!);
  const heads = tables.length === 1 ? [...NUMBERS] : short.flatMap((n) => G.map((g) => `${n} ${letter[g]}`));
  const rows = CASES.map((c, i) => ({ name: c, cells: [0, 1].flatMap((k) => tables.map((t) => (noun?.only === 'p' && !k ? [] : t[k][i]))) }));
  const caption = noun ? nounName(noun) : adj ? `${adjectiveName(adj)}${degree === 'pos' ? '' : `, ${degree === 'comp' ? tr('Comparative').toLowerCase() : tr('Superlative').toLowerCase()}`}` : pron!.name;
  return (
    <LabFrame
      locked={locked}
      stage={<FormsTable caption={caption} heads={heads} rows={rows} fill={v.way === 'fill'} same={sameForm} />}
      controls={
        <>
          <Pick label={tr('Word')} value={v.word} onChange={(word) => set({ word, degree: 'pos' })} groups={[
            { label: tr('Nouns'), options: NOUN_LIST.map((n) => ({ id: `n:${n.nom}`, label: nounName(n) })) },
            { label: tr('Adjectives'), options: ADJ_LIST.map((a) => ({ id: `a:${a.nom[0]}`, label: adjectiveName(a) })) },
            { label: tr('Pronouns'), options: PRONOUNS.map((p) => ({ id: `p:${p.name}`, label: p.name })) },
          ]} />
          {deg && !deg.more && (deg.comparative || deg.superlative) && <Choice label={tr('Degree')} value={degree} onChange={(d) => set({ degree: d })} options={[{ id: 'pos', label: tr('Positive') }, ...(deg.comparative ? [{ id: 'comp', label: tr('Comparative') }] : []), ...(deg.superlative ? [{ id: 'sup', label: tr('Superlative') }] : [])]} />}
          <Choice label={tr('Practice')} value={v.way} onChange={(way) => set({ way })} options={WAY()} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Meaning')}>{noun?.el ?? adj?.el ?? pron!.el}</Read>
          {noun && <Read k={tr('Gender')}>{GENDERS[noun.g]}</Read>}
          {deg?.more && <Read k={tr('Degrees')}>magis {adj!.nom[0]}, maxime {adj!.nom[0]}</Read>}
          {adv && (adv.positive || adv.comparative) && <Read k={tr('Adverb')}>{[adv.positive, adv.comparative, adv.superlative].map((x) => x ?? '–').join(', ')}</Read>}
        </>
      }
      note={tr('The table follows the rules of the grammar and lists every accepted form. Long vowels are not marked.')}
    />
  );
};

export const LatinVerbsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { verb: 'amo', mood: 'ind', voice: 'act', way: 'read' });
  const { hidden } = useContext(Bench);
  const verb = VERBS.find((x) => x.pp[0] === v.verb) ?? VERBS[0];
  const voices = (['act', 'pass'] as Voice[]).filter((x) => hasVoice(verb, x));
  const voice = voices.includes(v.voice as Voice) ? (v.voice as Voice) : voices[0];
  const mood = v.mood in MOODS ? (v.mood as Mood) : 'ind';
  const tenses = TENSES_OF[mood].filter((t) => conjugate(verb, mood, t, voice).some((f) => f.length));
  const grid = tenses.map((t) => conjugate(verb, mood, t, voice));
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const NAME: Record<string, string> = { pres: 'Ενεστώτας', impf: 'Παρατατικός', fut: 'Μέλλοντας', perf: 'Παρακείμενος', plup: 'Υπερσυντέλικος', futp: 'Συντ. μέλλοντας' };
  return (
    <LabFrame
      locked={locked}
      stage={<FormsTable caption={`${verbName(verb)}: ${MOODS[mood]}`} heads={tenses.map((t) => NAME[t] ?? cap(TENSES[t]))} rows={PERSONS.map((p, i) => ({ name: p, cells: grid.map((g) => g[i]) })).filter((r) => r.cells.some((c) => c.length))} fill={v.way === 'fill'} same={sameForm} />}
      work={
        <details className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" open={v.way !== 'fill'}>
          <summary className="cursor-pointer font-semibold text-slate-900">{tr('Infinitives, participles, gerund, supine')}</summary>
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {nounForms(verb).map(([name, form]) => <div key={name} className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1"><dt className="text-xs text-slate-600">{cap(name)}</dt><dd className="text-right">{hidden || v.way === 'fill' ? '?' : form}</dd></div>)}
          </dl>
        </details>
      }
      controls={
        <>
          <Pick label={tr('Verb')} value={verb.pp[0]} onChange={(x) => set({ verb: x })} groups={[{ options: VERB_LIST.map((x) => ({ id: x.pp[0], label: verbName(x) })) }]} />
          <Choice label={tr('Mood')} value={mood} onChange={(m) => set({ mood: m })} options={(Object.keys(MOODS) as Mood[]).map((m) => ({ id: m, label: cap(MOODS[m]) }))} />
          {voices.length > 1 && <Choice label={tr('Voice')} value={voice} onChange={(x) => set({ voice: x })} options={[{ id: 'act', label: tr('Active') }, { id: 'pass', label: tr('Passive') }]} />}
          <Choice label={tr('Practice')} value={v.way} onChange={(way) => set({ way })} options={WAY()} />
        </>
      }
      readouts={<><Read k={tr('Meaning')}>{verb.el}</Read>{verb.dep && <Read k={tr('Kind')}>{tr('deponent')}</Read>}</>}
      note={tr('In the perfect tenses of the passive the participle is shown in the masculine; it agrees with the subject.')}
    />
  );
};

export const LatinReadLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { form: 'puellae' });
  const { hidden } = useContext(Bench);
  const found = useMemo(() => readForm(v.form), [v.form]);
  const words = [...new Set(found.map((r) => r.word))].map((w) => ({ word: w, all: found.filter((r) => r.word === w) as Reading[] }));
  return (
    <LabFrame
      locked={locked}
      stage={
        <div className="min-h-[220px] rounded-xl border border-slate-200 bg-white p-4" data-latin-read>
          <p className="text-xl font-semibold text-slate-900">{v.form || '…'}</p>
          {!found.length && v.form.trim() && <p className="mt-2 text-sm text-slate-700">{tr('This is not a form of the {n} words of the laboratory. Check the spelling, or it may be a word we don’t have.', { n: WORD_COUNT })}</p>}
          {words.map((w) => (
            <section key={w.word} className="mt-3">
              <h3 className="text-sm font-semibold text-slate-900">{hidden ? '?' : w.word}{!hidden && <span className="ml-2 font-normal text-slate-600">{w.all[0].el}</span>}</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-800">{w.all.map((r) => <li key={r.what}>{hidden ? '?' : r.what}</li>)}</ul>
            </section>
          ))}
        </div>
      }
      controls={<TextField label={tr('Write a form')} value={v.form} max={40} onChange={(form) => set({ form })} />}
      readouts={<Read k={tr('What it can be')}>{found.length}</Read>}
      note={tr('A form often belongs to more than one case or tense. The sentence decides which one it is.')}
    />
  );
};

/** The dice the sentences are made with; the same number gives the same sentence. */
function dice(seed: number) {
  const next = seeded(seed);
  for (let i = 0; i < 5; i++) next();
  return { int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)), pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] };
}
export const LatinTurnsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { kind: 'passive', no: 1, said: '', shown: false });
  const kind = (TURNS.some((t) => t.id === v.kind) ? v.kind : 'passive') as TurnKind;
  const turn = useMemo(() => makeTurn(dice(Math.max(1, Math.round(v.no))), kind), [kind, v.no]);
  const right = Boolean(v.said.trim()) && sameSentence(v.said, turn.want);
  const part = v.said.trim() && !right ? Math.max(...turn.want.map((w) => turnShare(v.said, w, turn.from))) : 0;
  const status = !v.said.trim() ? '–' : right ? tr('Right') : part > 0 ? tr('Partly right') : tr('Not yet');
  return (
    <LabFrame
      locked={locked}
      stage={
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" data-latin-turn>
          <p className="text-sm text-slate-700">{turn.ask}</p>
          <p className="text-xl font-semibold leading-snug text-slate-900" lang="la">{turn.from}</p>
          <TextField label={tr('Your answer')} value={v.said} max={160} onChange={(said) => set({ said })} />
          {v.said.trim() && <p role="status" data-turn-status={right ? 'right' : part ? 'part' : 'no'} className={`rounded-lg px-3 py-2 text-sm font-medium ${right ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>{right ? tr('Right. The words may stand in any order.') : part > 0 ? tr('Some of the words that had to change are right.') : tr('Not yet: none of the words that had to change is right.')}</p>}
        </div>
      }
      work={v.shown && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm" data-turn-answer>
          <p className="font-semibold text-slate-900" lang="la"><Ans>{turn.want.join(' / ')}</Ans></p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-800">{turn.steps.map((s) => <li key={s}><Ans>{s}</Ans></li>)}</ol>
        </div>
      )}
      controls={
        <>
          <Pick label={tr('What to turn')} value={kind} onChange={(k) => set({ kind: k, said: '', shown: false })} groups={[{ options: TURNS.map((t) => ({ id: t.id, label: t.name })) }]} />
          <LabButton primary onClick={() => set({ no: v.no + 1, said: '', shown: false })}>{tr('Another sentence')}</LabButton>
          <LabButton onClick={() => set({ shown: !v.shown })}>{v.shown ? tr('Hide the answer') : tr('Show the answer')}</LabButton>
        </>
      }
      readouts={<Read k={tr('Your answer')} tone={right ? 'green' : undefined}>{status}</Read>}
      note={tr('The sentences are ours and are built from their parts, so the answer follows from the rule.')}
    />
  );
};
