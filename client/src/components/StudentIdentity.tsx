import React, { useState } from 'react';
import { showStudentCode } from '@shared/studentCode';
import { t } from '../i18n';
import { anotherStudent, findStudentProfile, studentProfile, studentWithCode } from '../utils/studentProfiles';

/**
 * Under a student's name field: who this device takes them for, a way to say "that is someone
 * else", and their code, to continue on another device.
 */
export const StudentIdentity: React.FC<{ name: string }> = ({ name }) => {
  const [mode, setMode] = useState<'none' | 'show' | 'enter'>('none');
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const clean = name.trim();
  if (!clean) return null;
  const known = findStudentProfile(clean);
  const link = 'font-semibold text-emerald-800 underline-offset-2 hover:underline';

  const useCode = () => {
    if (!studentWithCode(clean, typed)) {
      setNote(t('This is not a student code. It has 12 letters and numbers.'));
      return;
    }
    setMode('none');
    setTyped('');
    setNote(t('Your results will continue from the other device.'));
  };

  return (
    <div className="mt-1.5 space-y-1.5 text-xs text-slate-600" data-testid="student-identity" data-known={known ? 'yes' : 'no'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {known && <span>{t('This device knows {name}.', { name: known.name })}</span>}
        {known && (
          <button
            type="button"
            className={link}
            data-testid="another-student"
            onClick={() => {
              anotherStudent(clean);
              setMode('none');
              setNote(t('You will join as a different student with the same name.'));
            }}
          >
            {t('I am someone else')}
          </button>
        )}
        <button
          type="button"
          className={link}
          aria-expanded={mode === 'show'}
          onClick={() => {
            studentProfile(clean);
            setMode(mode === 'show' ? 'none' : 'show');
          }}
        >
          {t('My code')}
        </button>
        <button type="button" className={link} aria-expanded={mode === 'enter'} onClick={() => setMode(mode === 'enter' ? 'none' : 'enter')}>
          {t('I have a code')}
        </button>
      </div>
      {mode === 'show' && known && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <span className="font-mono text-sm font-bold tracking-wider text-slate-900" data-testid="student-code">{showStudentCode(known.code)}</span>
          <p className="mt-0.5">{t('Enter it on another device to continue as the same student. Do not share it.')}</p>
        </div>
      )}
      {mode === 'enter' && (
        <div className="flex gap-1.5">
          <input
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              setNote('');
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              useCode();
            }}
            placeholder="ABCD-EFGH-JKMN"
            aria-label={t('Student code')}
            autoComplete="off"
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 font-mono text-sm uppercase text-slate-900"
          />
          <button type="button" onClick={useCode} disabled={!typed.trim()} className="h-8 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            {t('Use it')}
          </button>
        </div>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
};
