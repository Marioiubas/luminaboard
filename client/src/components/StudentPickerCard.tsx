import React, { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardCopy, PenLine, RotateCcw, Shuffle, UserRound, UsersRound } from 'lucide-react';
import { SplitFlapText } from './fx/SplitFlapText';
import { t } from '../i18n';

interface StudentPickerCardProps {
  roomCode: string;
  /** Names of students currently connected to the room. */
  onlineNames: string[];
  /** Places the generated groups on the board as sticky notes. */
  onPlaceGroups?: (groups: string[][]) => void;
}

function shuffle<T>(items: T[]): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeGroups(names: string[], size: number): string[][] {
  const shuffled = shuffle(names);
  const groupCount = Math.max(1, Math.round(shuffled.length / size));
  const groups: string[][] = Array.from({ length: groupCount }, () => []);
  shuffled.forEach((name, i) => groups[i % groupCount].push(name));
  return groups.filter((g) => g.length > 0);
}

/** Random student picker (split-flap reveal, no repeats until everyone has had a turn) and group maker. */
export const StudentPickerCard: React.FC<StudentPickerCardProps> = ({ roomCode, onlineNames, onPlaceGroups }) => {
  const storageKey = `luminaboard:picker-roster:${roomCode}`;
  const [source, setSource] = useState<'online' | 'roster'>(onlineNames.length > 0 ? 'online' : 'roster');
  const [rosterText, setRosterText] = useState(() => {
    try {
      return localStorage.getItem(storageKey) || '';
    } catch {
      return '';
    }
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [current, setCurrent] = useState('');
  const [groupSize, setGroupSize] = useState(3);
  const [groups, setGroups] = useState<string[][] | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, rosterText);
    } catch {
      // storage unavailable — roster still works for this session
    }
  }, [rosterText, storageKey]);

  const names = useMemo(() => {
    const list =
      source === 'online'
        ? onlineNames
        : rosterText
            .split(/[\n,]/)
            .map((n) => n.trim())
            .filter(Boolean);
    return Array.from(new Set(list));
  }, [source, onlineNames, rosterText]);

  const remaining = names.filter((n) => !picked.includes(n));

  const pick = () => {
    if (names.length === 0) return;
    const pool = remaining.length > 0 ? remaining : names;
    if (remaining.length === 0) setPicked([]);
    const next = pool[Math.floor(Math.random() * pool.length)];
    setCurrent(next);
    setPicked((prev) => (remaining.length === 0 ? [next] : [...prev, next]));
  };

  const copyGroups = async () => {
    if (!groups) return;
    const text = groups.map((g, i) => t('Group {n}: {names}', { n: i + 1, names: g.join(', ') })).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const chip = (active: boolean) =>
    `h-7 rounded-md px-2.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
      active ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-surface space-y-3">
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Shuffle className="h-4 w-4 text-indigo-600" />
          {t('Pick & Group')}
        </div>
        <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label={t('Name source')}>
          <button type="button" role="tab" aria-selected={source === 'online'} onClick={() => setSource('online')} className={chip(source === 'online')}>
            {t('Online (')}{onlineNames.length})
          </button>
          <button type="button" role="tab" aria-selected={source === 'roster'} onClick={() => setSource('roster')} className={chip(source === 'roster')}>
            {t('Class list')}
          </button>
        </div>
      </div>

      {source === 'roster' && (
        <div className="space-y-1">
          <label htmlFor="picker-roster" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('Names (one per line or comma-separated)')}
          </label>
          <textarea
            id="picker-roster"
            value={rosterText}
            onChange={(e) => {
              setRosterText(e.target.value);
              setPicked([]);
            }}
            rows={3}
            placeholder={t('Ada\nGrace\nAlan')}
            className="w-full resize-none rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none"
          />
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-900 px-3 py-3 text-center">
        {current ? (
          <SplitFlapText text={current.toUpperCase().slice(0, 18)} className="text-lg font-bold text-slate-900" />
        ) : (
          <span className="text-xs font-medium text-slate-300">
            {names.length === 0 ? t('No names yet') : t('Press pick to choose a student')}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={pick}
          disabled={names.length === 0}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
        >
          <UserRound className="h-3.5 w-3.5" />
          {t('Pick a student')}
        </button>
        <button
          type="button"
          onClick={() => {
            setPicked([]);
            setCurrent('');
          }}
          title={t('Reset — everyone can be picked again')}
          aria-label={t('Reset picks')}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
      {names.length > 0 && (
        <div className="text-[11px] text-slate-500">
          {t('No repeats:')}{' '}<span className="font-mono tabular-nums font-semibold text-slate-700">{remaining.length}</span> of{' '}
          <span className="font-mono tabular-nums">{names.length}</span>{' '}{t('still to pick')}
        </div>
      )}

      <div className="border-t border-slate-200 pt-3 space-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor="group-size" className="text-xs font-medium text-slate-700">
            {t('Groups of')}
          </label>
          <select
            id="group-size"
            value={groupSize}
            onChange={(e) => setGroupSize(Number(e.target.value))}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            {[2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setGroups(makeGroups(names, groupSize))}
            disabled={names.length < 2}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <UsersRound className="h-3.5 w-3.5" />
            {t('Make groups')}
          </button>
        </div>

        {groups && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              {groups.map((g, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                  <div className="text-[11px] font-bold text-indigo-700">{t('Group')}{' '}{i + 1}</div>
                  <div className="text-[11px] leading-snug text-slate-700">{g.join(', ')}</div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {onPlaceGroups && (
                <button
                  type="button"
                  onClick={() => onPlaceGroups(groups)}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <PenLine className="h-3.5 w-3.5 text-indigo-600" />
                  {t('Put on board')}
                </button>
              )}
              <button
                type="button"
                onClick={copyGroups}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                {copied ? t('Copied') : t('Copy')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
