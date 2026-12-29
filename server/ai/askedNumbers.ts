import type { DiagramElement, DiagramSpec, RoomState, VoiceAction } from '../../shared/types';
import { classesOf, fiveNumbers, type StatsSpec } from '../../shared/diagram/stats';
import { clean, leaves, numbersOf } from './exactWords';
import { formatNumber } from './voiceToolEngines';
import { give, heard, statFor, type Heard, type Stat } from './quickAnswers';

/**
 * Questions about numbers that stand on the slide: «ποια τιμή είναι η πιο συχνή;», "what is the mean?", «πόσοι έγραψαν πάνω
 * από 15;», beside a histogram, a box plot, a table of frequencies or a chart. Counted by the app from the very numbers of
 * the drawing. What is not read for certain is null, and goes to the AI.
 */
const w = (s: string) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, 'gu');
const has = (t: string, s: string) => w(s).test(t);

/** What the numbers on the slide are: a list of values, or one value for each name. */
export type SlideNumbers = { of: 'data'; data: number[]; stats?: StatsSpec } | { of: 'names'; names: string[]; values: number[]; unit: string; about: string };

const number = (cell: string): number | null => { const s = cell.replace(/\$/g, '').replace(/[−–]/g, '-').replace(/\{,\}|,/g, '.').trim(); return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null; };
const plainWords = (s: string) => clean(s.replace(/\p{M}|[ᵢ₀-₉$_]/gu, ''));
export function numbersIn(spec: DiagramSpec): SlideNumbers | null {
  if (spec.type === 'stats') return { of: 'data', data: spec.data, stats: spec };
  if (spec.type === 'chart') {
    if (spec.series.length !== 1 || spec.series[0].values.some((v) => v === null)) return null;
    return { of: 'names', names: spec.labels, values: spec.series[0].values as number[], unit: spec.unit ?? '', about: `${spec.title ?? ''} ${spec.series[0].name}` };
  }
  if (spec.type !== 'table') return null;
  // A table of frequencies: the values first, how many times each stands there in a column of its own.
  const at = spec.head.findIndex((h, i) => { const t = plainWords(h); return i > 0 && /συχνοτητ|frequency/.test(t) && !/σχετικ|αθροιστικ|relative|cumulative|%/.test(t); });
  if (at < 0) return null;
  const rows = spec.rows.filter((r) => !/^(?:συνολ|αθροισμ|total|sum)/.test(plainWords(r[0] ?? '')));
  const data: number[] = [];
  for (const r of rows) {
    const v = number(r[0] ?? ''), k = number(r[at] ?? '');
    if (v === null || k === null || !Number.isInteger(k) || k < 0 || data.length + k > 5000) return null;
    for (let i = 0; i < k; i++) data.push(v);
  }
  return data.length > 1 ? { of: 'data', data } : null;
}

const STAT: Array<[Stat | 'max' | 'min' | 'count' | 'q1' | 'q3' | 'iqr', string]> = [
  ['iqr', 'ενδοτεταρτημοριακο(?:υ)?(?: ευρουσ?| ευροσ)?|interquartile range|iqr'],
  ['q1', '(?:το )?(?:πρωτο|1ο|κατω) τεταρτημοριο|q ?1|(?:first|lower) quartile'],
  ['q3', '(?:το )?(?:τριτο|3ο|ανω|πανω) τεταρτημοριο|q ?3|(?:third|upper) quartile'],
  ['mode', 'επικρατουσα(?: τιμη)?|(?:η )?πιο (?:συχνη|συνηθισμενη|κοινη)|συχνοτερη|(?:(?:εμφανιζεται|υπαρχει|ειναι|βγηκε) )?(?:πιο συχνα|συχνοτερα|τισ (?:περισσοτερεσ|πιο πολλεσ) φορεσ)|(?:εχει )?(?:την? )?(?:μεγαλυτερη|υψηλοτερη) συχνοτητα|mode|most (?:common|frequent|popular)|(?:appears?|occurs?|comes up|shows up) (?:the )?most(?: often)?|(?:has )?(?:the )?(?:highest|greatest|largest) frequency'],
  ['mean', '(?:τον? )?μεσοσ? οροσ?|μεση τιμη|μεση|mean|average'], ['median', 'διαμεσοσ?|median'],
  ['sd', 'τυπικη αποκλιση|standard deviation'], ['variance', 'διακυμανση|διασπορα|variance'], ['range', 'ευροσ|range'],
  ['max', '(?:η |ο |το )?(?:μεγαλυτερ(?:η|οσ|ο)|μεγιστ(?:η|οσ|ο)|υψηλοτερ(?:η|οσ|ο)|ψηλοτερ(?:η|οσ|ο)|καλυτερ(?:η|οσ|ο)|περισσοτερ(?:α|η|ο|εσ|ουσ))|max(?:imum)?|(?:the )?(?:highest|largest|biggest|greatest|best|most)'],
  ['min', '(?:η |ο |το )?(?:μικροτερ(?:η|οσ|ο)|ελαχιστ(?:η|οσ|ο)|χαμηλοτερ(?:η|οσ|ο)|χειροτερ(?:η|οσ|ο)|λιγοτερ(?:α|η|ο|εσ|ουσ))|min(?:imum)?|(?:the )?(?:lowest|smallest|least|worst)'],
  ['sum', 'αθροισμα|sum'],
  ['count', 'συνολικα|συνολο|ποσ(?:εσ|οι|α) (?:ειναι|εχουμε|υπαρχουν)|how many|in total|altogether|total'],
];
/** Words of a question about them that carry nothing more. */
const AROUND = w('ποι(?:α|οσ|ο|οι|εσ)|ηταν|ειχε|ειχαν|διπλα|απο κατω|κατω απο αυτο|στο πλαι|next to (?:it|them)|beside (?:it|them)|below it|under it|had|did|were|ποσ(?:οι|εσ|α|ο|οσ|η)|τι|ειναι|εχει|εχουν|εχουμε|υπαρχουν|υπαρχει|βγαινει|πεσ|βρεσ|βρειτε|υπολογισε|γραψε|δειξε|μου|μασ|μπορεισ|απ|ολεσ|ολα|ολουσ|ολων|οι|ο|εδω|αυτα|αυτων|αυτοι|αυτουσ|αυτον|αυτη|αυτησ|τιμη(?:σ)?|τιμεσ|τιμων|αριθμο(?:σ|ι|υσ)?|αριθμων|βαθμο(?:σ|ι|υσ|υ)?|βαθμων|βαθμολογια|παρατηρησ(?:εισ|εων)|δεδομεν(?:α|ων)|μαθητ(?:εσ|ων)|παιδια|ταξησ?|πινακα(?:σ)?|πινακακι|ιστογραμμα(?:τοσ)?|θηκογραμμα(?:τοσ)?|διαγραμμα(?:τοσ)?|ραβδογραμμα(?:τοσ)?|συχνοτητων|lumina|λουμινα|παρακαλω|what|which|is|are|was|tell|find|work|out|calculate|write|show|me|us|there|these|this|it|all|value|values|number|numbers|one|mark|marks|grade|grades|score|scores|data|student|students|class|table|chart|histogram|box|plot|graph|frequency|do|we|have|has|s|please');
/** A question that wants more than one number: why, when, a comparison. */
const MORE = 'γιατι|ποτε|αν|εαν|οταν|πωσ|εξηγησε|εξηγησεισ|σχεδιασε|φτιαξε|κανε|προσθεσε|βγαλε|αλλαξε|βαλε|σβησε|why|when|if|how come|explain|draw|make|add|remove|change|put|delete';

const THAN = '(?:απο |than |to )?(?:το |τα |τουσ |τισ |the )?';
const SIDES: Array<[string, (v: number, k: number) => boolean, (el: boolean) => string]> = [
  [`(?:τουλαχιστον|at least|κατω οριο) ${THAN}`, (v, k) => v >= k, (el) => (el ? 'τουλάχιστον' : 'at least')],
  [`(?:το πολυ|μεχρι(?: και)?|at most|up to|no more than) ${THAN}`, (v, k) => v <= k, (el) => (el ? 'το πολύ' : 'at most')],
  [`(?:πανω|μεγαλυτερ(?:εσ|οι|α|η|ο)|περισσοτερο|παραπανω|υψηλοτερ(?:α|εσ|ο)|above|over|more|greater|higher|bigger|larger) ${THAN}`, (v, k) => v > k, (el) => (el ? 'πάνω από' : 'above')],
  [`(?:κατω|μικροτερ(?:εσ|οι|α|η|ο)|λιγοτερο|χαμηλοτερ(?:α|εσ|ο)|below|under|less|lower|smaller) ${THAN}`, (v, k) => v < k, (el) => (el ? 'κάτω από' : 'below')],
];
const BETWEEN = /(?:αναμεσα (?:στο|στα|σε)|μεταξυ(?: του| των)?|απο(?: το)?|between|from) (-?\d+(?:\.\d+)?) (?:και|εωσ|μεχρι|ωσ|and|to)(?: (?:το|στο|του))? (-?\d+(?:\.\d+)?)/, EXACTLY = /(?:ακριβωσ|exactly|(?:εγραψαν|πηραν|εχουν|εβγαλαν|got|scored|have)) (?:το |a )?(-?\d+(?:\.\d+)?)$/;
const COUNTED = w('γραψαν|εγραψαν|πηραν|εχουν|εχει|εβγαλαν|ειναι|βαθμο|ποσοστο|τοισ εκατο|τοισ 100|percent(?:age)?|proportion|got|scored|wrote|have|of|fraction');

/** «Πόσοι έγραψαν πάνω από 15;», "what percentage is below 12?". */
function counted(h: Heard, t: string, data: number[]): VoiceAction | null {
  if (!has(t, 'ποσ(?:οι|εσ|α|ο|οσοι)|how many|τι ποσοστο|ποιο ποσοστο|what (?:percentage|percent|proportion|fraction)')) return null;
  const { list, rest } = numbersOf(h.raw), between = BETWEEN.exec(t), exact = EXACTLY.exec(t), n = data.length;
  const line = (words: string, k: number): VoiceAction => {
    const share = formatNumber(Math.round((1000 * k) / n) / 10, h.el).text, all = `${words[0].toUpperCase()}${words.slice(1)}: ${k} ${h.el ? 'από' : 'out of'} ${n} (${share}%)`;
    return h.write ? { kind: 'write_on_board', text: all } : { kind: 'answer', reply: all };
  };
  const plain = (x: number) => formatNumber(x, h.el).text, other = w('αναμεσα|στα|στισ|σε|μεταξυ|απο|εωσ|μεχρι|ωσ|και|το|του|between|from|and|to|ακριβωσ|exactly|how many');
  if (between && list.length === 2) {
    const [a, b] = [Number(between[1]), Number(between[2])];
    return a > b || leaves(rest, other, AROUND, COUNTED).length ? null : line(h.el ? `από ${plain(a)} έως και ${plain(b)}` : `from ${plain(a)} to ${plain(b)}, both included`, data.filter((v) => v >= a && v <= b).length);
  }
  // The pass mark of the Λύκειο is 10 out of 20.
  if (h.el && !list.length && data.every((v) => v >= 0 && v <= 20) && /(κατω|πανω) απο τη βαση$/.test(t)) return leaves(t, w('(?:κατω|πανω) απο τη βαση'), AROUND, COUNTED).length ? null : /κατω απο τη βαση/.test(t) ? line('κάτω από τη βάση (10)', data.filter((v) => v < 10).length) : line('πάνω από τη βάση (10)', data.filter((v) => v > 10).length);
  if (list.length !== 1) return null;
  if (exact && !SIDES.some(([s]) => new RegExp(`(?<!\\p{L})${s}-?\\d`, 'u').test(t))) return leaves(rest, other, AROUND, COUNTED).length ? null : line(h.el ? `ακριβώς ${plain(list[0])}` : `exactly ${plain(list[0])}`, data.filter((v) => v === list[0]).length);
  const side = SIDES.find(([s]) => new RegExp(`(?<!\\p{L})${s}-?\\d`, 'u').test(t));
  if (!side || leaves(rest, w(side[0].replace(THAN, '').trim()), AROUND, COUNTED, w('how many|απο|than|to|το|τα')).length) return null;
  return line(`${side[2](h.el)} ${plain(list[0])}`, data.filter((v) => side[1](v, list[0])).length);
}

const EXPLAIN = /^(?:εξηγησ(?:ε|εισ)|σχολιασ(?:ε|εισ)|περιγραψ(?:ε|εισ)|ερμηνευσ(?:ε|εισ)|τι (?:δειχνει|βλεπουμε|μασ λεει|μασ δειχνει)|explain|comment on|describe|interpret|what does|what do)(?= |$)/;
const EXPLAINED = w('εξηγησ(?:ε|εισ)|σχολιασ(?:ε|εισ)|περιγραψ(?:ε|εισ)|ερμηνευσ(?:ε|εισ)|δειχνει|βλεπουμε|λεει|explain|comment|on|describe|interpret|does|do|see|tell|say|shows?|mean|here');
const list = (xs: string[], el: boolean) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${el ? 'και' : 'and'} ${xs[xs.length - 1]}`);

/** A histogram or a box plot in a few sentences, every number counted from its own data. */
export function explainStats(s: StatsSpec, el: boolean): string {
  const f = (x: number) => formatNumber(Math.round(x * 100) / 100, el).text, v = fiveNumbers(s.data), n = s.data.length, out: string[] = [];
  const sd = Math.sqrt(s.data.reduce((t, x) => t + (x - v.mean) ** 2, 0) / n), apart = sd ? (v.mean - v.median) / sd : 0;
  if (s.kind === 'histogram') {
    const all = classesOf(s), most = Math.max(...all.map((k) => k.n)), top = all.filter((k) => k.n === most), name = (k: (typeof all)[number]) => (el ? `${f(k.from)} έως ${f(k.to)}` : `${f(k.from)} to ${f(k.to)}`);
    out.push(el ? `Οι ${n} τιμές πάνε από ${f(v.min)} έως ${f(v.max)}, σε ${all.length} κλάσεις με πλάτος ${f(s.c ?? all[0].to - all[0].from)}.` : `The ${n} values go from ${f(v.min)} to ${f(v.max)}, in ${all.length} classes of width ${f(s.c ?? all[0].to - all[0].from)}.`);
    out.push(top.length === 1 ? (el ? `Οι περισσότερες τιμές (${most}) είναι στην κλάση ${name(top[0])}.` : `Most values (${most}) are in the class ${name(top[0])}.`) : top.length < all.length ? (el ? `Τις περισσότερες τιμές (από ${most}) έχουν οι κλάσεις ${list(top.map(name), true)}.` : `The classes ${list(top.map(name), false)} have the most values (${most} each).`) : el ? `Όλες οι κλάσεις έχουν από ${most}: η κατανομή είναι ομοιόμορφη.` : `Every class has ${most}: the distribution is uniform.`);
    out.push(el ? `Η μέση τιμή είναι ${f(v.mean)} και η διάμεσος ${f(v.median)}.` : `The mean is ${f(v.mean)} and the median ${f(v.median)}.`);
  } else {
    const iqr = v.q3 - v.q1, far = [...new Set(s.data.filter((x) => x < v.q1 - 1.5 * iqr - 1e-9 || x > v.q3 + 1.5 * iqr + 1e-9))].sort((a, b) => a - b);
    out.push(el ? `Η μικρότερη τιμή είναι ${f(v.min)} και η μεγαλύτερη ${f(v.max)}.` : `The smallest value is ${f(v.min)} and the largest ${f(v.max)}.`);
    out.push(el ? `Η διάμεσος είναι ${f(v.median)}: οι μισές τιμές είναι το πολύ τόσο και οι μισές τουλάχιστον τόσο.` : `The median is ${f(v.median)}: half of the values are at most that and half at least that.`);
    out.push(el ? `Το κουτί πάει από ${f(v.q1)} έως ${f(v.q3)} και κρατά περίπου τις μισές τιμές, τις μεσαίες.` : `The box goes from ${f(v.q1)} to ${f(v.q3)} and holds about half of the values, the middle ones.`);
    if (far.length) out.push(el ? `${far.length > 1 ? 'Ακραίες τιμές' : 'Ακραία τιμή'}: ${list(far.map(f), true)}, πάνω από 1,5 φορά το πλάτος του κουτιού μακριά του.` : `${far.length > 1 ? 'Outliers' : 'Outlier'}: ${list(far.map(f), false)}, more than 1.5 times the width of the box away from it.`);
  }
  const also = s.kind === 'box' ? ` (${f(v.mean)})` : '';
  if (sd) out.push(Math.abs(apart) < 0.12
    ? el ? 'Μέση τιμή και διάμεσος είναι πολύ κοντά, οπότε καμία πλευρά δεν τραβάει τον μέσο όρο.' : 'Mean and median are very close, so neither side pulls the mean.'
    : apart > 0
      ? el ? `Η μέση τιμή${also} είναι μεγαλύτερη από τη διάμεσο: οι μεγάλες τιμές την τραβούν προς τα πάνω.` : `The mean${also} is above the median: the large values pull it up.`
      : el ? `Η μέση τιμή${also} είναι μικρότερη από τη διάμεσο: οι μικρές τιμές την τραβούν προς τα κάτω.` : `The mean${also} is below the median: the small values pull it down.`);
  return out.join(' ');
}
/** Whether a sentence asks for words about what it draws. */
export const wantsWords = (said: string): boolean => /(?<!\p{L})(?:εξηγησ|σχολιασ|περιγραψ|ερμηνευσ|τι δειχνει)|\b(?:explain|comment|describe|interpret|what it shows)\b/u.test(clean(said));

/** «Πόσο ήταν την Τρίτη;», "what percent is Greece?": the value of one name of the chart. */
function ofOne(h: Heard, t: string, on: Extract<SlideNumbers, { of: 'names' }>): VoiceAction | null {
  if (!/^(?:ποσ|τι |ποι|how much|how many|what)/.test(t)) return null;
  // «της Ιταλίας» is Ιταλία: the last letters of a Greek name change.
  const stem = (x: string) => (x.length > 4 ? x.slice(0, -2) : x), said = t.split(' ');
  const found = on.names.map((name, i) => ({ i, name, parts: plainWords(name).split(' ').filter(Boolean) })).filter(({ parts }) => parts.length && parts.every((p) => said.some((x) => x === p || (x.length > 4 && p.length > 4 && x.startsWith(stem(p)) && x.length <= p.length + 2))));
  if (found.length !== 1) return null;
  const [one] = found, share = /ποσοστο|τοισ εκατο|percent|share|fraction/.test(t), about = new Set(plainWords(on.about).split(' ').map((x) => x.slice(0, 5)));
  const rest = leaves(t, AROUND, w('ποσοστο|τοισ εκατο|percent(?:age)?|share|much|many|κανει|παιρνει|ηταν|was|την?|του|τησ')).filter((x) => !one.parts.some((p) => x.startsWith(stem(p))) && !about.has(x.slice(0, 5)));
  const sum = on.values.reduce((a, b) => a + b, 0), value = on.values[one.i];
  if (rest.length || (share && (sum <= 0 || on.values.some((v) => v < 0)))) return null;
  const f = (x: number) => formatNumber(Math.round(x * 100) / 100, h.el).text, own = `${f(value)}${on.unit ? `${/^[%°]/.test(on.unit) ? '' : ' '}${on.unit}` : ''}`;
  const line = `${one.name}: ${own}${share && on.unit !== '%' ? ` (${f(Math.round((1000 * value) / sum) / 10)}% ${h.el ? 'του συνόλου' : 'of the total'})` : ''}`;
  return h.write ? { kind: 'write_on_board', text: line } : { kind: 'answer', reply: line };
}

/** A question or a remark about the numbers of the drawing the teacher means: the one touched last, else the newest. */
export function askedNumbers(raw: string, room: RoomState, touchedId?: string, again = false): VoiceAction | null {
  if (raw.length > 160) return null;
  const all = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e): e is DiagramElement => e.kind === 'diagram').map((e) => ({ id: e.id, on: numbersIn(e.spec) })).filter((e) => e.on);
  const on = (all.find((e) => e.id === touchedId) ?? all[all.length - 1])?.on;
  if (!on) return null;
  const h = heard(raw, room), t = clean(raw).replace(/^(?:(?:lumina|λουμινα|παρακαλω|please) )+/, '');
  if (EXPLAIN.test(t)) return on.of === 'data' && on.stats && !leaves(t, EXPLAINED, AROUND, w('ιστογραμμα|θηκογραμμα|histogram|box ?plot|αποτελεσμα|results?')).length ? { kind: h.write ? 'write_on_board' : 'answer', ...(h.write ? { text: explainStats(on.stats, h.el) } : { reply: explainStats(on.stats, h.el) }) } : null;
  if (has(t, MORE)) return null;
  // «Η διάμεσος και η μέση τιμή»: one after the other.
  const pair = /^(.+?) (?:και|and) (?:τη |την |τον |το |η |ο |the )?(.+)$/.exec(t);
  if (pair && !again && !/\d/.test(t) && STAT.some(([, s]) => has(pair[1], s)) && STAT.some(([, s]) => has(pair[2], s))) {
    const both = [pair[1], pair[2]].map((x) => askedNumbers(x, room, touchedId, true));
    return !h.write && both.every((a) => a?.reply) ? { kind: 'answer', reply: both.map((a) => a!.reply).join(' · ') } : null;
  }
  if (/κάτω από τη βάση|πάνω από τη βάση/i.test(raw) && on.of === 'data') return counted(h, t, on.data);
  if (/\d/.test(t.replace(/q ?[13]|[13]ο/g, ''))) return on.of === 'data' ? counted(h, t, on.data) : null;
  if (on.of === 'names' && !STAT.some(([, s]) => has(t, s))) return ofOne(h, t, on);
  const top = on.of === 'data' && on.stats?.kind === 'histogram' ? /^(?:σε )?(?:ποια|which|what) (?:κλαση|class) (?:εχει|has|had|ειχε) (?:τουσ |τισ |τα |τη |την |the )?(περισσοτερ\S+|μεγαλυτερη|most|highest|λιγοτερ\S+|fewest|lowest)(?: (?:μαθητεσ|τιμεσ|παιδια|συχνοτητα|students|values|marks|frequency))?$/.exec(t) : null;
  if (top && on.of === 'data') {
    const all = classesOf(on.stats!), k = (/^(?:λιγ|few|low)/.test(top[1]) ? Math.min : Math.max)(...all.map((c) => c.n)), g = (x: number) => formatNumber(x, h.el).text;
    const even = all.every((c) => c.n === k), line = even ? (h.el ? `Όλες οι κλάσεις έχουν το ίδιο πλήθος: ${k}` : `Every class has the same number: ${k}`) : `${list(all.filter((c) => c.n === k).map((c) => `${g(c.from)}–${g(c.to)}`), h.el)}: ${k} ${h.el ? 'από' : 'out of'} ${on.data.length}`;
    return h.write ? { kind: 'write_on_board', text: line } : { kind: 'answer', reply: line };
  }
  const what = STAT.find(([, s]) => has(t, s));
  if (!what) return null;
  const [stat, source] = what, rest = leaves(t, w(source), AROUND), f = (x: number) => formatNumber(Math.round(x * 100) / 100, h.el), el = h.el;
  if (on.of === 'names') {
    if (stat !== 'max' && stat !== 'min' && stat !== 'mean' && stat !== 'sum' && !(stat === 'count' && /συνολ|total|altogether/.test(t))) return null;
    // Words of the chart's own title and names are about it; one more («ποια χώρα …») only names the kind of thing.
    const about = new Set(plainWords(`${on.about} ${on.names.join(' ')}`).split(' ').map((x) => x.slice(0, 5)));
    const more = rest.filter((x) => !about.has(x.slice(0, 5)));
    if (more.length > (/(?:^| )(?:ποι\S*|which|what) \S+/.test(t) && more.length && t.split(' ').some((x, i, a) => x === more[0] && /^(?:ποι|which|what)/.test(a[i - 1] ?? '')) ? 1 : 0)) return null;
    if (stat === 'mean' || stat === 'sum' || stat === 'count') return statFor(h, stat === 'mean' ? 'mean' : 'sum', on.values);
    const best = stat === 'max' ? Math.max(...on.values) : Math.min(...on.values), who = on.names.filter((_, i) => on.values[i] === best);
    const line = `${list(who, el)}: ${f(best).text}${on.unit ? `${/^[%°]/.test(on.unit) ? '' : ' '}${on.unit}` : ''}`;
    return h.write ? { kind: 'write_on_board', text: line } : { kind: 'answer', reply: line };
  }
  if (rest.length) return null;
  const { data } = on, v = fiveNumbers(data);
  if (stat === 'mode' && on.stats?.kind === 'histogram' && /κλασ|class (?:has|is|with)|which class/.test(t)) return null;
  switch (stat) {
    case 'max': return give(h, `x_{max} = ${f(v.max).latex}`.replace(/^x_\{max\}/, h.write ? 'x_{max}' : 'max'), el ? 'Μεγαλύτερη τιμή' : 'Largest value');
    case 'min': return give(h, `x_{min} = ${f(v.min).latex}`.replace(/^x_\{min\}/, h.write ? 'x_{min}' : 'min'), el ? 'Μικρότερη τιμή' : 'Smallest value');
    case 'count': return give(h, `${el ? '\\nu' : 'n'} = ${data.length}`, el ? 'Πλήθος τιμών' : 'Number of values');
    case 'q1': return give(h, `Q_1 = ${f(v.q1).latex}`, el ? 'Πρώτο τεταρτημόριο' : 'Lower quartile');
    case 'q3': return give(h, `Q_3 = ${f(v.q3).latex}`, el ? 'Τρίτο τεταρτημόριο' : 'Upper quartile');
    case 'iqr': return give(h, `Q_3 - Q_1 = ${f(v.q3).latex} - ${f(v.q1).latex} = ${f(v.q3 - v.q1).latex}`, el ? 'Ενδοτεταρτημοριακό εύρος' : 'Interquartile range');
    default: return statFor(h, stat, data);
  }
}
