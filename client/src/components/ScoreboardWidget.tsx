import React from 'react';
import { Crown, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { leaders, MOST_TEAMS, newTeams, type Scoreboard, type Team } from '@shared/scoreboard';
import { getLang, t } from '../i18n';

/** Fixed order; the name and the points beside it are always in ink, so the colour is never all there is. */
const DOTS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2'];

/** The teams' points, for the whole class to see. The teacher's has the buttons, and names that can be typed over. */
export const ScoreboardWidget: React.FC<{
  board: Scoreboard;
  onPoints?: (team: number, points: number) => void;
  onTeams?: (teams: Team[] | null) => void;
}> = ({ board, onPoints, onTeams }) => {
  const ahead = leaders(board.teams), many = !onTeams && board.teams.length > 3;
  const small = 'flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100';
  return (
    <section data-testid="scoreboard" aria-label={t('Scoreboard')} className="pointer-events-auto rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-float backdrop-blur-md">
      <div className="flex items-start gap-1.5">
        <ul className={`grid gap-1 ${many ? 'grid-cols-2' : ''}`}>
          {board.teams.map((team, i) => {
            const first = ahead.length === 1 && ahead[0] === team;
            return (
              <li key={i} className={`flex items-center gap-1.5 rounded-lg px-2 py-1 ${first ? 'bg-amber-50 ring-1 ring-amber-200' : ''}`}>
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOTS[i] }} />
                {onTeams ? (
                  <input
                    key={team.name}
                    defaultValue={team.name}
                    maxLength={24}
                    aria-label={t('Name of team {n}', { n: i + 1 })}
                    onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== team.name) onTeams(board.teams.map((x, k) => (k === i ? { ...x, name } : x))); else e.target.value = team.name; }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    className="w-[5.5rem] min-w-0 truncate rounded border border-transparent bg-transparent px-1 text-xs font-semibold text-slate-800 hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                ) : (
                  <span className="max-w-[9rem] truncate text-xs font-semibold text-slate-800">{team.name}</span>
                )}
                {first && <Crown aria-label={t('Ahead')} className="h-3.5 w-3.5 shrink-0 text-amber-700" />}
                <span data-testid={`score-${i}`} className="ml-auto min-w-[1.75rem] text-right font-mono text-lg font-bold leading-none tabular-nums text-slate-900" aria-live="polite">{String(team.points).replace('-', '−')}</span>
                {onPoints && (
                  <span className="flex gap-1">
                    <button type="button" className={small} onClick={() => onPoints(i, -1)} aria-label={t('One point less for {team}', { team: team.name })}><Minus className="h-3 w-3" /></button>
                    <button type="button" className={small} onClick={() => onPoints(i, 1)} aria-label={t('One point more for {team}', { team: team.name })}><Plus className="h-3 w-3" /></button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {onTeams && (
          <div className="flex flex-col gap-1 border-l border-slate-200 pl-1.5">
            <button type="button" className={small} title={t('Close the scoreboard')} aria-label={t('Close the scoreboard')} onClick={() => onTeams(null)}><X className="h-3.5 w-3.5" /></button>
            <button type="button" className={small} title={t('All points to zero')} aria-label={t('All points to zero')} onClick={() => onTeams(board.teams.map((x) => ({ ...x, points: 0 })))}><RotateCcw className="h-3 w-3" /></button>
            {board.teams.length < MOST_TEAMS && (
              <button type="button" className={small} title={t('One more team')} aria-label={t('One more team')} onClick={() => onTeams([...board.teams, newTeams(board.teams.length + 1, undefined, getLang())[board.teams.length]])}><Plus className="h-3.5 w-3.5" /></button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
