/** The points of the teams, on the screen of the whole class. Kept with the lesson; only the teacher changes it. */
export interface Team { name: string; points: number }
export interface Scoreboard { teams: Team[] }

export const MOST_TEAMS = 6;
export const MOST_POINTS = 9999;
const LETTERS = { el: ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'ΣΤ'], en: ['A', 'B', 'C', 'D', 'E', 'F'] };

export const cleanTeams = (teams: unknown): Team[] | null => {
  if (!Array.isArray(teams) || teams.length < 2 || teams.length > MOST_TEAMS) return null;
  return teams.map((t: Partial<Team> | null, i) => ({
    name: String(t?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24) || String(i + 1),
    points: Math.max(-MOST_POINTS, Math.min(MOST_POINTS, Math.round(Number(t?.points)) || 0)),
  }));
};

export function newTeams(count: number, names: string[] | undefined, lang: 'el' | 'en'): Team[] {
  const said = (names ?? []).map((n) => n.trim()).filter(Boolean).slice(0, MOST_TEAMS), n = Math.max(2, Math.min(MOST_TEAMS, said.length >= 2 ? said.length : count || 2));
  return Array.from({ length: n }, (_, i) => ({ name: said.length >= 2 ? said[i].slice(0, 24) : `${lang === 'el' ? 'Ομάδα' : 'Team'} ${LETTERS[lang][i]}`, points: 0 }));
}

/** One more team at the end: with the name said, or the first letter not in use. */
export function oneMoreTeam(teams: Team[], name: string | undefined, lang: 'el' | 'en'): Team[] | null {
  if (teams.length >= MOST_TEAMS) return null;
  const free = LETTERS[lang].map((l) => `${lang === 'el' ? 'Ομάδα' : 'Team'} ${l}`).find((n, i) => i >= teams.length && !teams.some((t) => t.name === n)) ?? String(teams.length + 1);
  return [...teams, { name: name?.trim().slice(0, 24) || free, points: 0 }];
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[«»"“”'΄’.,!;?]/g, ' ').replace(/\s+/g, ' ').trim();
/** Greek and Latin letters that look or sound the same, the way a letter is heard. */
const SAME: Record<string, string> = { a: '1', α: '1', αλφα: '1', b: '2', β: '2', βητα: '2', c: '3', γ: '3', γαμα: '3', γαμμα: '3', d: '4', δ: '4', δελτα: '4', e: '5', ε: '5', εψιλον: '5', f: '6', στ: '6', πρωτη: '1', δευτερη: '2', τριτη: '3', τεταρτη: '4', πεμπτη: '5', εκτη: '6', first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', one: '1', two: '2', three: '3', four: '4' };
const short = (s: string) => fold(s).replace(/^(?:στην?|στουσ|στισ|στα|στο|στον|των?|τησ|τουσ?|τισ|την?|τον|η|οι|ο|τα|το|the|to|for)\s+/, '').replace(/^(?:ομαδα(?:σ)?|team|group)\s+|\s+(?:ομαδα(?:σ)?|team|group)$/g, '').replace(/^(?:των|τησ|του|the)\s+/, '').trim();
/** Which team is meant: by its name, its letter or its number. -1: none, or two alike. */
export function teamSaid(teams: Team[], said: string): number {
  const s = short(said);
  if (!s) return -1;
  const names = teams.map((t) => short(t.name));
  const same = names.flatMap((n, i) => (n === s ? [i] : []));
  if (same.length === 1) return same[0];
  // «Στους Αετούς» for «Αετοί»: the first letters, when they fit one team only.
  const stem = s.length >= 4 ? s.slice(0, Math.max(3, s.length - 3)) : '', like = stem ? names.flatMap((n, i) => (n.startsWith(stem) || (n.length >= 4 && s.startsWith(n.slice(0, Math.max(3, n.length - 2)))) ? [i] : [])) : [];
  if (like.length === 1) return like[0];
  const n = Number(SAME[s] ?? (/^[1-6]$/.test(s) ? s : NaN));
  const lettered = names.flatMap((name, i) => (SAME[name] && SAME[name] === String(n) ? [i] : []));
  return lettered.length === 1 ? lettered[0] : n >= 1 && n <= teams.length ? n - 1 : -1;
}

/** Who is ahead; two or more when they are level, none while nobody has a point. */
export const leaders = (teams: Team[]): Team[] => { const top = Math.max(...teams.map((t) => t.points)); return teams.every((t) => t.points === 0) ? [] : teams.filter((t) => t.points === top); };
