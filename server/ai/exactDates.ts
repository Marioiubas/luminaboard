import type { VoiceAction } from '../../shared/types';
import type { Heard } from './quickAnswers';

/** How many days until a date, what day of the week it is, when Easter is, the days and the months. Dates that change every year and are not known here (the national exams) are asked for, never guessed. */
const DAY = 86_400_000;
type Named = { on: (year: number) => number; el: string; en: string };
const fixed = (month: number, day: number) => (year: number) => Date.UTC(year, month - 1, day);
/** Orthodox Easter (Meeus), thirteen days after its date in the Julian calendar: right from 1900 to 2099. */
export const easter = (y: number): number => { const d = (19 * (y % 19) + 15) % 30, e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7, k = d + e + 114; return Date.UTC(y, Math.floor(k / 31) - 1, (k % 31) + 1) + 13 * DAY; };
const NAMED: Array<[string, Named]> = [
  ['(?:τα )?χριστουγεννα|christmas(?: day)?', { on: fixed(12, 25), el: 'τα Χριστούγεννα', en: 'Christmas' }],
  ['(?:την? )?(?:πρωτοχρονια|νεο ετοσ)|(?:the )?new year(?:s|\'s|’s)?(?: day)?', { on: fixed(1, 1), el: 'την Πρωτοχρονιά', en: 'New Year’s Day' }],
  ['(?:τα )?(?:θεοφανεια|φωτα)|epiphany', { on: fixed(1, 6), el: 'τα Θεοφάνεια', en: 'Epiphany' }],
  ['(?:των |τουσ )?τριων ιεραρχων|(?:τουσ )?τρεισ ιεραρχεσ', { on: fixed(1, 30), el: 'των Τριών Ιεραρχών', en: 'the Three Hierarchs' }],
  ['(?:την? )?πρωτομαγια|may day', { on: fixed(5, 1), el: 'την Πρωτομαγιά', en: 'May Day' }],
  ['(?:την? )?(?:επετειο του )?πολυτεχνειο(?:υ)?', { on: fixed(11, 17), el: 'την επέτειο του Πολυτεχνείου', en: '17 November' }],
  ['(?:την? )?καθαρ(?:α|η) δευτερα|clean monday', { on: (y) => easter(y) - 48 * DAY, el: 'την Καθαρά Δευτέρα', en: 'Clean Monday' }],
  ['(?:την? )?μεγαλη παρασκευη|(?:orthodox )?good friday', { on: (y) => easter(y) - 2 * DAY, el: 'τη Μεγάλη Παρασκευή', en: 'Orthodox Good Friday' }],
  ['(?:το )?πασχα|(?:the )?(?:orthodox |greek )?easter(?: sunday)?', { on: easter, el: 'το Πάσχα', en: 'Orthodox Easter' }],
  ['(?:το )?τελοσ του (?:χρονου|ετουσ)|the end of the year', { on: fixed(12, 31), el: 'το τέλος του χρόνου', en: 'the end of the year' }],
];
const MONTHS: string[] = ['ιανουαρι\\p{L}*|γεναρη|january|jan', 'φεβρουαρι\\p{L}*|φλεβαρη|february|feb', 'μαρτι\\p{L}*|μαρτη|march|mar', 'απριλι\\p{L}*|april|apr', 'μαι\\p{L}*|μαη|may', 'ιουνι\\p{L}*|ιουνη|june|jun', 'ιουλι\\p{L}*|ιουλη|july|jul', 'αυγουστ\\p{L}*|august|aug', 'σεπτεμβρι\\p{L}*|σεπτεμβρη|september|sept?', 'οκτωβρι\\p{L}*|οκτωβρη|october|oct', 'νοεμβρι\\p{L}*|νοεμβρη|november|nov', 'δεκεμβρι\\p{L}*|δεκεμβρη|december|dec'];
const MONTH = MONTHS.join('|'), YEAR = '(?: (?:του |of |in )?(\\d{4})| (?:φετοσ|this year))?', TH = '(?:η|ησ|st|nd|rd|th)?';
const ON = '(?:(?:στισ|την?|τισ|η|οι|the|on|on the) )?';
const DATES: RegExp[] = [new RegExp(`^${ON}(\\d{1,2}|πρωτη|first)${TH} (?:του |of )?(${MONTH})${YEAR}$`, 'u'), new RegExp(`^${ON}(${MONTH}) (?:the )?(\\d{1,2})${TH}${YEAR}$`, 'u'), /^(?:(?:στισ|την?|τισ|on) )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/];
const WEEK: Array<[string, string, string]> = [['κυριακη|sunday', 'την Κυριακή', 'Sunday'], ['δευτερα|monday', 'τη Δευτέρα', 'Monday'], ['τριτη|tuesday', 'την Τρίτη', 'Tuesday'], ['τεταρτη|wednesday', 'την Τετάρτη', 'Wednesday'], ['πεμπτη|thursday', 'την Πέμπτη', 'Thursday'], ['παρασκευη|friday', 'την Παρασκευή', 'Friday'], ['σαββατο|saturday', 'το Σάββατο', 'Saturday']];
const UNKNOWN = /^(?:(?:τισ|οι|τα|των|the|my|our) )?(?:πανελληνι(?:εσ|ων)(?: εξετασεισ)?|πανελλαδικεσ(?: εξετασεισ)?|εξετασεισ|ενδοσχολικεσ(?: εξετασεισ)?|(?:καλοκαιρινεσ |πασχαλινεσ |χριστουγεννιατικεσ )?διακοπεσ|(?:national |panhellenic |final |university entrance )?(?:exams?|finals)|(?:summer |christmas |easter )?(?:holidays?|break|vacation)|τελοσ (?:τησ χρονιασ|του σχολειου|των μαθηματων)|end of (?:term|school))$/;

/** Today where the class is. */
export const todayAthens = (now = new Date()): number => { const [y, m, d] = now.toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' }).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const real = (y: number, m: number, d: number) => { const at = Date.UTC(y, m - 1, d); return new Date(at).getUTCMonth() === m - 1 && d >= 1 ? at : null; };

interface Found { at: number; el: string; en: string; date: boolean }
function dateSaid(said: string, today: number): Found | null {
  const year = new Date(today).getUTCFullYear();
  // Without a year it is the next one to come.
  const next = (on: (y: number) => number | null, y?: number) => (y ? on(y) : [year, year + 1, year + 2, year + 3, year + 4].map(on).find((at) => at !== null && at >= today) ?? null);
  for (const [w, n] of NAMED) {
    const m = new RegExp(`^(?:${w})${YEAR}$`).exec(said);
    if (m) { const at = next(n.on, m[1] ? Number(m[1]) : undefined); return at === null ? null : { at, el: n.el, en: n.en, date: false }; }
  }
  for (const [i, re] of DATES.entries()) {
    const m = re.exec(said);
    if (!m) continue;
    const [d, mo] = i === 1 ? [m[2], m[1]] : [m[1], m[2]], month = i === 2 ? Number(mo) : MONTHS.findIndex((w) => new RegExp(`^(?:${w})$`, 'u').test(mo)) + 1, day = /\d/.test(d) ? Number(d) : 1;
    if (month < 1 || month > 12) return null;
    const at = next((y) => real(y, month, day), m[3] ? Number(m[3]) : undefined);
    return at === null ? null : { at, el: `${day === 1 ? 'την' : 'τις'} ${short(at, true)}`, en: short(at, false), date: true };
  }
  return null;
}
const words = (at: number, el: boolean, o: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString(el ? 'el-GR' : 'en-GB', { ...o, timeZone: 'UTC' });
const short = (at: number, el: boolean) => words(at, el, { day: 'numeric', month: 'long' }), long = (at: number, el: boolean) => words(at, el, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const say = (h: Heard, text: string): VoiceAction => (h.write ? { kind: 'write_on_board', text } : { kind: 'answer', reply: /[.!?]$/.test(text) ? text : `${text}.` });

const UNTIL = /^(?:(?:σε )?ποσ(?:εσ|οσ|ο|α) (μερεσ|ημερεσ|εβδομαδεσ|βδομαδεσ|καιροσ|καιρο|χρονοσ)(?: (?:ακομα|ακομη))?(?: (?:μενουν|μενει|εμειναν|απομενουν|απομενει|εχουμε|εχω|θελουμε|θελει|ειναι))?(?: (?:ακομα|ακομη))?(?: (?:μεχρι|εωσ|ωσ|για))?(?: (?:και|να))?|how (?:many (days|weeks)|long|much time)(?: (?:are |is |do we have |have we got |left |there |it |is it ){0,4})?(?:until|till|to|before))(?: ειναι)? (.+)$/;
const WHICH_DAY = /^(?:τι μερα|τι ημερα|ποια μερα|ποια ημερα|what day(?: of the week)?|which day(?: of the week)?)(?: τησ εβδομαδασ)? (?:πεφτουν|πεφτει|ειναι|ηταν|θα ειναι|επεσε|is|was|does|will)(?: (?:it|φετοσ|this year))?(?: (?:on|be))? (.+?)(?: (?:fall|be|land)(?: on)?)?$/;
const WHEN = /^(?:ποτε|when)(?: (?:ειναι|πεφτει|πεφτουν|εχουμε|is|does|was|ηταν))? (.+?)(?: fall)?$/;

export function dateAnswer(h: Heard, whole: Heard, now = new Date()): VoiceAction | null {
  const { el } = h, today = todayAthens(now), t = whole.t.replace(/^(?:γραψε|write|υπολογισε|βρεσ|calculate|find)(?: (?:μου|μασ|τουσ|me|us))? /, '');
  if (/^(?:τισ )?(?:7 |εφτα |επτα )?(?:μερεσ|ημερεσ) τησ (?:εβδομαδασ|βδομαδασ)$|^(?:the )?(?:7 )?days of the week$/.test(t)) return h.write ? { kind: 'write_on_board', text: [4, 5, 6, 7, 8, 9, 10].map((d) => first(words(Date.UTC(2026, 0, d + 1), el, { weekday: 'long' }))).join('\n') } : null;
  if (/^(?:τουσ )?(?:12 )?μηνεσ(?: του (?:χρονου|ετουσ))?$|^(?:the )?(?:12 )?months(?: of the year)?$/.test(t)) return h.write ? { kind: 'write_on_board', text: (el ? MONTHS_EL : Array.from({ length: 12 }, (_, i) => words(Date.UTC(2026, i, 1), false, { month: 'long' }))).join('\n') } : null;
  const until = UNTIL.exec(t);
  if (until) {
    const said = until[3], weeks = /εβδομαδ|βδομαδ|weeks/.test(until[1] ?? until[2] ?? '');
    if (UNKNOWN.test(said)) return { kind: 'answer', reply: el ? 'Δεν ξέρω την ημερομηνία. Πείτε μου ημέρα και μήνα, π.χ. «πόσες μέρες μένουν μέχρι τις 30 Μαΐου».' : 'I don’t know that date. Tell me the day and month, e.g. “how many days until 30 May”.' };
    const day = WEEK.findIndex(([w]) => new RegExp(`^(?:την? |το |(?:next )?)(?:${w})$`).test(said));
    const found: Found | null = day >= 0 ? { at: today + (((day - new Date(today).getUTCDay() + 7) % 7) || 7) * DAY, el: WEEK[day][1], en: WEEK[day][2], date: true } : dateSaid(said, today);
    if (!found) return null;
    const n = Math.round((found.at - today) / DAY), where = day >= 0 ? short(found.at, el) : found.date ? words(found.at, el, { weekday: 'long' }) : long(found.at, el);
    if (n < 0) return null;
    if (n === 0) return say(h, el ? `Είναι σήμερα: ${long(found.at, el)}` : `It is today: ${long(found.at, el)}`);
    const days = el ? `${n} ${n === 1 ? 'ημέρα' : 'ημέρες'}` : `${n} ${n === 1 ? 'day' : 'days'}`, w = Math.floor(n / 7), r = n % 7;
    const inWeeks = el ? [w && `${w} ${w === 1 ? 'εβδομάδα' : 'εβδομάδες'}`, r && `${r} ${r === 1 ? 'ημέρα' : 'ημέρες'}`].filter(Boolean).join(' και ') : [w && `${w} ${w === 1 ? 'week' : 'weeks'}`, r && `${r} ${r === 1 ? 'day' : 'days'}`].filter(Boolean).join(' and ');
    const many = weeks ? inWeeks : days, one = weeks ? (w === 1 && !r) || (!w && r === 1) : n === 1;
    return say(h, el ? `${one ? 'Μένει' : 'Μένουν'} ${many} μέχρι ${found.el} (${where})` : `${many} until ${found.en} (${where})`);
  }
  const which = WHICH_DAY.exec(t) ?? WHEN.exec(t), found = which && dateSaid(which[1], today);
  if (!which || !found) return null;
  // «Πότε είναι η 25η Μαρτίου» says the date itself: only its day of the week is asked.
  return say(h, first(long(found.at, el)));
}
const MONTHS_EL = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
