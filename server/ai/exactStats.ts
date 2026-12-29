import { MOST_DATA, classWidths, sanitizeStats, type StatsSpec } from '../../shared/diagram/stats';
import { VERB, clean, leaves, numbersOf } from './exactWords';

/** «Θηκόγραμμα των 3, 5, 7, 8, 12», "a histogram of the marks 12, 15, 15, 18 with class width 2": the numbers are the ones that were said. */
const w = (s: string) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, 'gu');
const BOX = 'θηκογραμμα(?:τοσ)?|box ?-?plot|boxplot|box[- ]and[- ]whiskers?(?: (?:plot|diagram))?', HIST = 'ιστογραμμα(?:τοσ)?(?: συχνοτητων)?|histogram';
const AROUND = w('αριθμ(?:ων|ουσ|οι)|τιμ(?:ων|εσ)|βαθμ(?:ων|ουσ|οι)|υψ(?:ων|η)|ηλικι(?:ων|εσ)|χρονων|χρονουσ|παρατηρησ(?:εων|εισ)|δεδομεν(?:ων|α)|μαθητ(?:ων|εσ)|ταξησ|τμηματοσ|numbers?|values?|marks|grades|scores|heights|ages|times|data|set|class|students|ειναι|are');
/** «με πλάτος 5», "with 4 classes": taken out before the numbers are read. */
const WIDTH = /(?:,?\s*(?:με|with)\s+)?(?:πλ[αά]τος(?:\s+(?:κλ[αά]σης|κλ[αά]σεων))?|(?:class|bin)?\s*width)(?:\s*(?:=|ίσο με|ισο με|of))?\s*(\d+(?:[.,]\d+)?)/iu;
const CLASSES = /(?:,?\s*(?:σε|με|with|in|into)\s+)(\d+|δύο|τρεις|τέσσερις|πέντε|έξι|two|three|four|five|six)\s+(?:κλ[αά]σεις|classes|bins)/iu;
const COUNT: Record<string, number> = { δύο: 2, τρεις: 3, τέσσερις: 4, πέντε: 5, έξι: 6, two: 2, three: 3, four: 4, five: 5, six: 6 };

export function statsFrom(raw: string): StatsSpec | null {
  const kind = kindIn(clean(raw));
  if (!kind) return null;
  let rest = raw, c: number | undefined;
  const wide = WIDTH.exec(rest), many = CLASSES.exec(rest);
  if (kind === 'histogram' && wide) { c = Number(wide[1].replace(',', '.')); rest = rest.replace(wide[0], ' '); }
  if (kind === 'histogram' && many) rest = rest.replace(many[0], ' ');
  const { list, rest: words } = numbersOf(rest);
  if (list.length < 3 || list.length > MOST_DATA) return null;
  if (leaves(`${words} `.replace(/^\s+/, '').replace(VERB, ''), w(`${BOX}|${HIST}`), AROUND).length) return null;
  if (many) { const k = COUNT[many[1].toLowerCase()] ?? Number(many[1]), R = Math.max(...list) - Math.min(...list); if (k < 2 || k > 15) return null; c = R / k; if (list.every(Number.isInteger)) c = Math.ceil(c); }
  if (c !== undefined) { const { least, most } = classWidths(list); if (c < least || c > most) return null; }
  return sanitizeStats({ kind, data: list, ...(c ? { c } : {}) });
}
const kindIn = (t: string): StatsSpec['kind'] | null => (w(BOX).test(t) ? 'box' : w(HIST).test(t) ? 'histogram' : null);

const ADD = /^(?:προσθεσε|βαλε|add|put|include)(?: (?:και|ακομα|αλλο|also|another))*(?: |$)/, DROP = /^(?:βγαλε|αφαιρεσε|σβησε|διωξε|remove|delete|drop|take out)(?: |$)/;
const ASKS = w('κανε(?:ισ)?|αλλαξε|μετατρεψε|δειξε|ωσ|σαν|αυτο|τιμη|αριθμο|στα δεδομενα|make|change|turn|show|it|this|as|into|value|number|data');
/** «Πρόσθεσε το 25», «βγάλε το 12», «κάνε το ιστόγραμμα», «κάνε το πλάτος 5»: the same numbers with that changed. */
export function changedStats(previous: StatsSpec, said: string): StatsSpec | null {
  const t = clean(said).replace(/^(?:(?:lumina|λουμινα|παρακαλω|please) )+/, ''), kind = kindIn(t), wide = WIDTH.exec(said);
  if (wide && previous.kind === 'histogram') {
    const c = Number(wide[1].replace(',', '.')), { least, most } = classWidths(previous.data);
    return c >= least && c <= most && !leaves(numbersOf(said.replace(wide[0], ' ')).rest, ASKS, w('βαλε|put|set')).length ? sanitizeStats({ ...previous, c }, previous.title) : null;
  }
  const { list, rest } = numbersOf(said);
  if (kind && !list.length) return kind !== previous.kind && !leaves(rest, w(`${BOX}|${HIST}`), ASKS).length ? sanitizeStats({ kind, data: previous.data }, undefined) : null;
  if (kind || !list.length || leaves(rest.trim().replace(ADD, '').replace(DROP, ''), ASKS).length) return null;
  const next = [...previous.data];
  if (ADD.test(t)) next.push(...list);
  else if (DROP.test(t)) for (const x of list) { const at = next.indexOf(x); if (at < 0) return null; next.splice(at, 1); }
  else return null;
  return next.length > MOST_DATA ? null : sanitizeStats({ ...previous, data: next }, previous.title);
}
