import type { RoomState, VoiceAction } from '../../shared/types';
import { organiseStep } from './organiseStep';
import { foldGreek } from './voiceRulesEl';

/**
 * «χρωμάτισε πράσινη την πρώτη στήλη», "highlight the last row", «κάνε τη στήλη Βάσεις κόκκινη»:
 * one row or column of the table on the slide, at once and without the AI. Anything with more in it
 * is left to the planner, which has the same `cells` on its tool.
 */

const COLORS: Array<[RegExp, string]> = [
  [/^(?:κοκκιν\S*|ροζ|red|pink)$/, 'red'],
  [/^(?:μπλε|γαλαζι\S*|blue)$/, 'blue'],
  [/^(?:πρασιν\S*|green)$/, 'green'],
  [/^(?:πορτοκαλ\S*|orange)$/, 'orange'],
  [/^(?:μωβ|μοβ|purple)$/, 'purple'],
  [/^(?:καφε|brown)$/, 'brown'],
  [/^(?:γκρι\S*|gr[ae]y)$/, 'gray'],
  [/^(?:κιτριν\S*|yellow)$/, 'yellow'],
];
const PLACES: RegExp[] = [
  /^(?:πρωτη|1η?|first|1st)$/, /^(?:δευτερη|2η?|second|2nd)$/, /^(?:τριτη|3η?|third|3rd)$/, /^(?:τεταρτη|4η?|fourth|4th)$/, /^(?:πεμπτη|5η?|fifth|5th)$/,
  /^(?:εκτη|6η?|sixth|6th)$/, /^(?:εβδομη|7η?|seventh|7th)$/, /^(?:ογδοη|8η?|eighth|8th)$/, /^(?:ενατη|9η?|ninth|9th)$/, /^(?:δεκατη|10η?|tenth|10th)$/,
];
const LAST = /^(?:τελευταια|last)$/;
/** Said about a colour by themselves; «κάνε» and "make" need one named. */
const PAINT = /^(?:χρωματισε|βαψε|τονισε|μαρκαρε|colou?r|paint|highlight|shade)$/;
const MAKE = /^(?:κανε|βαλε|make|turn)$/;
const TAKE_OFF = /^(?:βγαλε|σβησε|αφαιρεσε|remove|clear)$/;
const SMALL = /^(?:την?|το|τον|στην?|στον?|στο|με|σε|απο|του|τησ|και|μου|μασ|πινακα|χρωμα|φοντο|λιγο|the|a|an|of|in|on|with|from|table|colou?r|background|it|please|παρακαλω)$/;

export function tintRule(text: string, room: RoomState, touchedId?: string): VoiceAction | null {
  const words = foldGreek(text).replace(/[.!,;:?«»"“”'’]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  while (/^(?:lumina|λουμινα|παρακαλω|please|τωρα|now)$/.test(words[0] ?? '')) words.shift();
  const verb = words.shift() ?? '';
  const off = TAKE_OFF.test(verb);
  if (!off && !PAINT.test(verb) && !MAKE.test(verb)) return null;
  const units = words.filter((w) => /^(?:στηλησ?|γραμμησ?|σειρασ?|column|row)$/.test(w));
  if (units.length !== 1 || (off && !words.some((w) => /^(?:χρωμα|colou?r)$/.test(w)))) return null;
  let color: string | undefined;
  let place: string | undefined;
  const name: string[] = [];
  for (const w of words) {
    const said = COLORS.find(([re]) => re.test(w))?.[1];
    const at = LAST.test(w) ? 'last' : PLACES.findIndex((re) => re.test(w)) + 1;
    if (w === units[0] || SMALL.test(w)) continue;
    if (said && !color) color = said;
    else if (at && !place) place = String(at);
    else name.push(w);
  }
  if (Boolean(place) === Boolean(name.length) || (MAKE.test(verb) && !color)) return null;
  const cells = `${/^(?:στηλ|col)/.test(units[0]) ? 'column' : 'row'} ${place ?? name.join(' ')}`;
  const step = organiseStep({ kind: 'organise', cells, color: off ? 'white' : color ?? 'yellow' }, room, touchedId);
  return step.kind === 'organise' ? step : null;
}
