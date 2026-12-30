/**
 * Voice control of an open experiment: what the teacher's screen tells Lumina about it (its
 * settings, buttons and results), and how a spoken name is matched to one of them. The settings
 * come from the controls on the screen themselves, so a new experiment needs nothing here.
 */

export interface LabSetting {
  /** The name on the screen; '' for a row of choices without one. */
  name: string;
  kind: 'number' | 'choice' | 'switch' | 'text';
  value: number | string | boolean;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export interface LabVoice {
  title: string;
  settings: LabSetting[];
  /** Buttons of this experiment only ("Next generation"), not the tool bar's. */
  buttons: string[];
  /** Ready and saved set-ups. */
  setups: string[];
  /** Name and value, empty while it runs or while they are hidden. */
  results: Array<[string, string]>;
  /** The experiment has results that can be recorded or hidden. */
  measures: boolean;
  hidden: boolean;
  /** null: nothing to start. */
  playing: boolean | null;
  /** It was just opened, and the words are what was said about it: settings, not a new request. */
  opening?: boolean;
  /** Every setting by its own key, for a solved exercise with the same numbers. */
  now?: Record<string, number | string | boolean>;
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const texts = (v: unknown, n: number, max: number): string[] => (Array.isArray(v) ? v.slice(0, n).map((x) => text(x, max)).filter(Boolean) : []);
const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** The same description as it arrives from a browser: only what is expected, and short. */
export function readLabVoice(raw: unknown): LabVoice | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const title = text(src.title, 80);
  if (!title) return undefined;
  const settings: LabSetting[] = [];
  for (const s of (Array.isArray(src.settings) ? src.settings : []).slice(0, 24) as Array<Record<string, unknown>>) {
    if (!s || typeof s !== 'object') continue;
    const base = { name: text(s.name, 80) };
    if (s.kind === 'number' && finite(s.value) !== undefined && finite(s.min) !== undefined && finite(s.max) !== undefined)
      settings.push({ ...base, kind: 'number', value: s.value as number, min: s.min as number, max: s.max as number, step: finite(s.step), unit: text(s.unit, 16) || undefined });
    else if (s.kind === 'choice') settings.push({ ...base, kind: 'choice', value: text(s.value, 60), options: texts(s.options, 16, 60) });
    else if (s.kind === 'switch' && typeof s.value === 'boolean') settings.push({ ...base, kind: 'switch', value: s.value });
    else if (s.kind === 'text') settings.push({ ...base, kind: 'text', value: text(s.value, 120) });
  }
  const now = Object.fromEntries(Object.entries(src.now && typeof src.now === 'object' && !Array.isArray(src.now) ? src.now : {}).filter(([k, v]) => /^[a-z]\w{0,23}$/i.test(k) && (typeof v === 'boolean' || finite(v) !== undefined || (typeof v === 'string' && v.length <= 120))).slice(0, 48)) as LabVoice['now'];
  const results = (Array.isArray(src.results) ? src.results : [])
    .slice(0, 16)
    .filter(Array.isArray)
    .map((r): [string, string] => [text(r[0], 80), text(r[1], 60)])
    .filter((r) => r[0]);
  return {
    title,
    settings,
    buttons: texts(src.buttons, 16, 60),
    setups: texts(src.setups, 12, 60),
    results,
    measures: src.measures === true,
    hidden: src.hidden === true,
    playing: typeof src.playing === 'boolean' ? src.playing : null,
    ...(src.opening === true ? { opening: true } : {}),
    ...(Object.keys(now!).length ? { now } : {}),
  };
}

const short = (n: number) => String(Number(n.toPrecision(6)));

/** What the AI reads about the open experiment. */
export function describeLab(lab: LabVoice): string {
  const one = (s: LabSetting): string => {
    const name = `"${s.name}"`;
    if (s.kind === 'number') return `${name} = ${short(s.value as number)}${s.unit ? ` ${s.unit}` : ''} (${short(s.min!)} to ${short(s.max!)})`;
    if (s.kind === 'switch') return `${name}: ${s.value ? 'on' : 'off'}`;
    if (s.kind === 'text') return `${name} = "${s.value}" (text)`;
    return `${s.name ? name : 'choice'}: "${s.value}" (one of ${(s.options || []).map((o) => `"${o}"`).join(', ')})`;
  };
  return [
    `Open experiment: "${lab.title}"${lab.playing === null ? '' : lab.playing ? ', running' : ', not running'}${lab.hidden ? ', its results are hidden from everyone' : ''}.`,
    lab.settings.length ? `Its settings (set_parameter): ${lab.settings.map(one).join('; ')}.` : '',
    lab.buttons.length ? `Its buttons (run_experiment press): ${lab.buttons.map((b) => `"${b}"`).join(', ')}.` : '',
    lab.setups.length ? `Its ready set-ups (run_experiment setup): ${lab.setups.map((b) => `"${b}"`).join(', ')}.` : '',
    lab.results.length ? `It shows: ${lab.results.map(([k, v]) => `${k} = ${v}`).join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** What can be done with an open experiment besides changing its settings. */
export const LAB_ACTS = [
  'start', 'pause', 'restart', 'record', 'clear_measurements', 'hide_results', 'show_results',
  'starting_settings', 'setup', 'question', 'speed', 'press', 'full_screen', 'small_view', 'close', 'bring_back',
  'copy_beside', 'start_together', 'only_picture', 'show_controls', 'students_own_copy', 'students_follow', 'write_results',
  'measure_series', 'challenge', 'end_challenge', 'show_measurements', 'write_measurements', 'picture_on_board',
  // Finished on the server, which has the exercises: they reach the board as notes.
  'write_exercise', 'write_solved_exercise', 'write_solution',
] as const;
export type LabAct = (typeof LAB_ACTS)[number];

/* ---------- Names ---------- */

const SMALL = '₀₁₂₃₄₅₆₇₈₉';
/** Letters said by name, and Latin letters that look like Greek ones. */
const LETTERS: Record<string, string> = {
  αλφα: 'α', βητα: 'β', γαμα: 'γ', γαμμα: 'γ', δελτα: 'δ', θητα: 'θ', λαμδα: 'λ', λαμβδα: 'λ', καπα: 'κ', καππα: 'κ', ωμεγα: 'ω', ρο: 'ρ',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', kappa: 'κ', omega: 'ω', rho: 'ρ',
};
const COUNT: Record<string, string> = { ενα: '1', πρωτη: '1', πρωτο: '1', πρωτησ: '1', πρωτου: '1', δυο: '2', δευτερη: '2', δευτερο: '2', δευτερησ: '2', δευτερου: '2', one: '1', first: '1', two: '2', second: '2' };
const FILLER = new Set(
  'ο η το οι τα τον την τη του τησ των τουσ τισ στο στη στην στον στα στισ στουσ σε με για απο και ειναι εναν μια μιαν μασ μου τιμη τιμησ the a an of to in on at for with and is value its'.split(' ')
);

export const foldName = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .normalize('NFC')
    .replace(/ς/g, 'σ')
    .replace(/[₀-₉]/g, (c) => String(SMALL.indexOf(c)));

/** The words of a name that carry meaning. «Μάζα m₁» → μαζα, m1. */
export function nameWords(s: string): string[] {
  return foldName(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter((w) => w && !FILLER.has(w))
    .map((w) => LETTERS[w] ?? COUNT[w] ?? w);
}

/** The same word in another form: «γωνία» – «γωνίας», «ταχύτητα» – «ταχύτητες», "mass" – "masses". */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  // «Άρη» – «Άρης», «Δία» – «Δίας».
  if (s.length === 3 && l.length === 4 && l.startsWith(s) && /[σνs]$/.test(l)) return true;
  if (s.length < 4 || l.length - s.length > 3) return false;
  let same = 0;
  while (same < s.length && s[same] === l[same]) same++;
  // Only the ending may differ, and never by a digit.
  return same >= Math.max(4, s.length - 2) && !/\d/.test(a + b);
}

/**
 * Which of these names was meant. Every word said must be in the name; of several such names, the
 * one with the fewest words left over. Two that fit equally well come back as `many`.
 */
export function pickName(said: string, names: string[]): { at: number } | { many: number[] } | null {
  const want = nameWords(said);
  if (!want.length) return null;
  let best = Infinity;
  let hits: number[] = [];
  names.forEach((name, i) => {
    const have = nameWords(name);
    if (!have.length || !want.every((w) => have.some((h) => sameWord(w, h)))) return;
    const left = have.filter((h) => !want.some((w) => sameWord(w, h))).length;
    if (left < best) {
      best = left;
      hits = [i];
    } else if (left === best) hits.push(i);
  });
  if (!hits.length) return null;
  return hits.length === 1 ? { at: hits[0] } : { many: hits };
}

/* ---------- Values ---------- */

export type LabChange = 'more' | 'less' | 'max' | 'min' | 'double' | 'half';
export const LAB_CHANGES: readonly LabChange[] = ['more', 'less', 'max', 'min', 'double', 'half'];

/** A typed or spoken number as the control takes it: inside its limits, up to ten times finer than its own steps; whole things stay whole. */
export function fitNumber(n: number, s: { min: number; max: number; step?: number; unit?: string }): number {
  const step = s.step || 1;
  const fine = Number.isInteger(step) && Number.isInteger(s.min) && !s.unit ? step : step / 10;
  return Math.min(s.max, Math.max(s.min, Number((Math.round(n / fine) * fine).toFixed(6))));
}

/** «μεγάλωσε», «διπλασίασε», «στο μέγιστο»: the number that means here. */
export function changedNumber(s: { value: number; min: number; max: number; step?: number; unit?: string }, how: LabChange): number {
  const step = s.step || 1;
  const jump = Math.max(step, Math.round((s.max - s.min) / 5 / step) * step);
  const to = { more: s.value + jump, less: s.value - jump, max: s.max, min: s.min, double: s.value * 2, half: s.value / 2 }[how];
  return fitNumber(to, s);
}

/** Units as they are said, so «30 μοίρες» is not put on a slider in kilograms. */
const UNITS: Array<[RegExp, string[]]> = [
  [/^(?:μοιρ|degree|deg$|°$)/, ['°', '°C']],
  [/^(?:βαθμ|celsius|κελσιου)/, ['°C', '°']],
  [/^(?:kelvin|κελβιν|k$)/, ['K']],
  [/^(?:μετρα$|μετρο$|met(?:er|re)s?$|m$)/, ['m']],
  [/^(?:εκατοστ|ποντοι$|centimet(?:er|re)s?$|cm$)/, ['cm']],
  [/^(?:μικροκουλομπ|μικροκουλον|microcoulombs?$|μc$)/, ['μC']],
  [/^(?:νιουτον|newtons?$|n$)/, ['N']],
  [/^(?:κιλ|kilos?$|kilograms?$|kg$)/, ['kg']],
  [/^(?:γραμμαρι|grams?$|g$)/, ['g']],
  [/^(?:βολτ|volts?$|v$)/, ['V']],
  [/^(?:ωμ$|ομ$|ohms?$|ω$)/, ['Ω']],
  [/^(?:δευτερολεπτ|seconds?$|s$)/, ['s']],
  [/^(?:χερτζ|hertz$|hz$)/, ['Hz']],
  [/^(?:λιτρ|lit(?:er|re)s?$|l$)/, ['L']],
  [/^(?:νανομετρ|nanomet|nm$)/, ['nm']],
  [/^(?:τεσλα|tesla)/, ['T']],
  [/^(?:mol$|μολ$|moles?$)/, ['mol', 'mol/L']],
  [/^(?:τοισ|τα εκατο|%|percent)/, ['%']],
];
/** true: the unit said is the control's own (or none was said). */
export function unitFits(said: string, unit: string | undefined): boolean {
  const u = foldName(said).trim();
  if (!u) return true;
  if (unit && u.replace(/\s/g, '') === foldName(unit).replace(/\s/g, '')) return true;
  // «μέτρα το δευτερόλεπτο», "metres per second"
  if (/^(?:μετρα|met(?:er|re)s?) (?:το|ανα|per|a) (?:δευτερολεπτο|second)$/.test(u)) return unit === 'm/s';
  const known = UNITS.find(([re]) => re.test(u));
  return Boolean(known && !/\s/.test(u) && unit && known[1].includes(unit));
}
