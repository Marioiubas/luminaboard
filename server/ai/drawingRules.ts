import { unitFits } from '../../shared/lab/voice';
import { diagramParams, resolveParamName } from '../../shared/diagram/params';
import type { DiagramParam, DiagramSpec } from '../../shared/diagram/types';
import type { DiagramElement, VoiceAction } from '../../shared/types';
import { BY, CHANGES, SET_NUMBER, plainSaid } from './labRules';

/**
 * The numbers of a drawing on the slide, changed without the AI: «διπλασίασε την ταχύτητα», «αύξησε τη
 * γωνία κατά 10», «βάλε τη γωνία στο μέγιστο», «δείξε τι γίνεται όσο μεγαλώνει η γωνία». Only when every
 * word of the name is one a number of this drawing goes by; the rest is left for the AI.
 */

const THE = /^(?:(?:η|ο|το|οι|τα|τισ|τουσ|τη|την|τον|τησ|του|the|its) )+/;
const NAME = new RegExp(`^(?:(?:γωνιασ?|προσπτωσησ|εκτοξευσησ|βολησ|ταχυτητασ?|αρχικη|υψοσ|βαρυτητασ?|επιταχυνση|τησ|του|ακτινασ?|κυκλου|μαζασ?|πρωτησ?|πρωτο|πρωτου|δευτερησ?|δευτερο|δευτερου|αριστερο|δεξι|δεξιο|φορτιου?|δυναμησ?|εστιακη|αποσταση|αντικειμενου?|παραμετροσ?|πλευρασ?|δεικτησ?|διαθλασησ|ατομικοσ?|αριθμοσ?|angle|of|incidence|launch|the|initial|speed|velocity|height|gravity|radius|mass|first|second|left|right|charge|force|focal|length|object|distance|parameter|sides?|index|πλευρεσ|πλευρων|πληθοσ|διακεντροσ?|χορδησ?|βασησ?|μεγαλη|μικρη|πλαγια|μηκοσ|πλατοσ|ακμησ?|κυκλοι|κυκλουσ|κεντρων|των|base|chord|edge|width|large|small|long|short|circles|atomic|number|[a-zα-ω][₀-₉]?|[a-zα-ω]_?\\d|αβ|βγ|γα|αγ|ab|bc|ca|ac)(?: |$))+$`);

/** The number of the drawing that these words name; null when they name none, or two alike. */
function numberNamed(spec: DiagramSpec, words: string, unit = ''): DiagramParam | null {
  const name = words.trim().replace(THE, '');
  if (!name || !NAME.test(name)) return null;
  const all = diagramParams(spec);
  // «τη δύναμη», of two forces; «το φορτίο», of two charges.
  if (/^(?:δυναμησ?|force|φορτιου?|charge)$/.test(name) && all.filter((p) => p.name !== 'angle').length > 1) return null;
  const id = resolveParamName(spec, name.replace(/^(?:παραμετροσ?|parameter) (?=\S)/, ''));
  const p = all.find((x) => x.name === id);
  return p && unitFits(unit, p.unit) ? p : null;
}

const round = (n: number) => Number(n.toFixed(3));
const UP = '(?:μεγαλωνουν|αυξανονται|αλλαζουν|απομακρυνονται|μεγαλωνει|αυξανεται|ανεβαινει|αλλαζει|μεταβαλλεται|μεγαλωνουμε|αυξανουμε|αλλαζουμε|απομακρυνεται)', DOWN = '(?:μικραινουν|μειωνονται|πλησιαζουν|μικραινει|μειωνεται|κατεβαινει|μικραινουμε|μειωνουμε|πλησιαζει)';
const UP_EN = '(?:grows?|increases?|changes?|rises|gets? (?:bigger|larger|higher)|moves? (?:away|further away|apart))', DOWN_EN = '(?:shrinks?|decreases?|falls|gets? (?:smaller|lower)|moves? (?:closer|nearer|together))';
const RANGE = '(?: (?:απο|from) ([-−]?\\d+(?:\\.\\d+)?)(?: ?[^\\d\\s]+)? (?:σε|στισ|στα|στο|εωσ|ωσ|μεχρι|to|until) ([-−]?\\d+(?:\\.\\d+)?)(?: ?[^\\d\\s]+)?)?';
const SHOWS: RegExp[] = [
  new RegExp(`^(?:δειξε|δεσ|παμε να δουμε|ασ δουμε)(?: μασ| μου| τουσ)? (?:τι (?:γινεται|συμβαινει|αλλαζει|παθαινει)|πωσ (?:αλλαζει|επηρεαζεται|μεταβαλλεται))(?: (?:το|η|ο|τα|οι) [^\\d]{2,30}?)? (?:οταν|καθωσ|οσο|αν) (?:(${UP})|(${DOWN})) (.+?)${RANGE}$`),
  new RegExp(`^show(?: us| me| them)? (?:what happens|how [^\\d]{2,40}? changes) (?:when|as|if) (.+?) (?:(${UP_EN})|(${DOWN_EN}))${RANGE}$`),
  new RegExp(`^(?:κινησε|μεταβαλε|μεταβαλλε|animate|sweep|vary) (.+?)${RANGE}$`),
];

const TIMES = /^(?:(?:δειξε|δεσ|ασ δουμε)(?: μασ| μου| τουσ)? τι (?:γινεται|συμβαινει|αλλαζει) (?:αν|οταν) |show(?: us| me)? what happens (?:if|when) (?:we |i |you )?)?((?:υποδι|δι|τρι|τετρα)πλασι(?:ασε|ασουμε|αζουμε|ασω|αστει)|double|halve|triple|quadruple) (.+)$/;

function numberRule(spec: DiagramSpec, t: string): VoiceAction | null {
  const by = BY.exec(t);
  if (by) {
    const p = numberNamed(spec, by[2], by[4]);
    return p && { kind: 'set_parameter', param: p.name, value: round(p.value + (/^(?:μει|μικ|κατ|χαμ|dec|red|low)/.test(by[1]) ? -1 : 1) * Number(by[3])) };
  }
  for (const [re, change] of CHANGES) {
    const m = re.exec(t), p = m && numberNamed(spec, m[1] ?? m[2]);
    if (!p) continue;
    // Exactly half, not the nearest stop of the slider.
    const jump = Math.max(p.step, Math.round((p.max - p.min) / 5 / p.step) * p.step);
    return { kind: 'set_parameter', param: p.name, value: round({ more: p.value + jump, less: p.value - jump, max: p.max, min: p.min, double: p.value * 2, half: p.value / 2 }[change]) };
  }
  // «τριπλασίασε την ταχύτητα», «δείξε τι γίνεται αν διπλασιάσουμε την ακτίνα».
  const times = TIMES.exec(t);
  if (times) {
    const p = numberNamed(spec, times[2]);
    if (p) return { kind: 'set_parameter', param: p.name, value: round(p.value * (/^υποδ|^hal/.test(times[1]) ? 0.5 : /^(?:δι|do)/.test(times[1]) ? 2 : /^(?:τρι|tr)/.test(times[1]) ? 3 : 4)) };
  }
  const set = SET_NUMBER.exec(t);
  if (set && set[1]) {
    const p = numberNamed(spec, set[2], set[6]);
    if (p) { const n = Number(set[5].replace('−', '-').replace(',', '.')); return { kind: 'set_parameter', param: p.name, value: set[4] ? -Math.abs(n) : n }; }
  }
  for (const [i, re] of SHOWS.entries()) {
    const m = re.exec(t);
    if (!m) continue;
    const [words, down, from, to] = i === 0 ? [m[3], m[2], m[4], m[5]] : i === 1 ? [m[1], m[3], m[4], m[5]] : [m[1], undefined, m[2], m[3]];
    const p = numberNamed(spec, words);
    if (!p) continue;
    const ends = from !== undefined && to !== undefined ? [from, to].map((n) => Number(n.replace('−', '-'))) : down ? [p.max, p.min] : [p.min, p.max];
    return { kind: 'animate_parameter', param: p.name, from: ends[0], to: ends[1] };
  }
  return null;
}

/** `drawings`: those of the slide, the one meant most likely last. */
export function drawingRule(said: string, drawings: DiagramElement[]): VoiceAction | null {
  const t = plainSaid(said);
  if (!t || t.split(' ').length > 14) return null;
  for (const el of [...drawings].reverse()) {
    if (!diagramParams(el.spec).length) continue;
    const step = numberRule(el.spec, t);
    if (step) return { ...step, elementId: el.id };
  }
  return null;
}
