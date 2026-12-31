import type { VoiceAction } from '../../shared/types';
import { placeSaidLast } from './placedWriting';
import { foldGreek } from './voiceRulesEl';

/**
 * «Σχεδίασε ένα βέλος», «βάλε έναν κόκκινο κύκλο κάτω δεξιά», "draw a small blue square that says A": one plain shape with
 * its colour, size, place and words, at once. One more word in it (sides, a name, what it points at) and the sentence is
 * for the exact drawings or the AI.
 */
const START = /^(?:(?:σχεδιασε|σχεδιαστε|ζωγραφισε|βαλε|βαλτε|φτιαξε|φτιαξτε|κανε|προσθεσε|draw|put|add|make|sketch|insert)(?: (?:μου|μασ|τουσ|me|us))?|(?:θελω|i want|i need)) /u;
const ONE = /^(?:ενα|εναν|μια|μιαν|a|an|one) /u;
const SHAPES: Array<[RegExp, NonNullable<VoiceAction['shape']>, boolean?]> = [
  [/^(?:διπλο βελοσ|double(?:[ -]headed)? arrow|two[ -]way arrow)$/u, 'double_arrow'],
  [/^(?:βελοσ|βελακι|arrow)$/u, 'arrow'],
  [/^(?:γραμμη|ευθεια γραμμη|(?:straight )?line)$/u, 'line'],
  [/^(?:κυκλο|κυκλακι|circle)$/u, 'ellipse'],
  [/^(?:τετραγωνο|τετραγωνακι|square)$/u, 'rect', true],
  [/^(?:ορθογωνιο|ορθογωνιο παραλληλογραμμο|πλαισιο|κουτι|κουτακι|rectangle|frame|box)$/u, 'rect'],
  [/^(?:τριγωνο|τριγωνακι|triangle)$/u, 'triangle'],
  [/^(?:diamond)$/u, 'diamond'],
];
const COLOURS: Array<[RegExp, string]> = [
  [/^(?:κοκκιν\S*|red)$/, 'red'], [/^(?:μπλε|γαλαζι\S*|blue)$/, 'blue'], [/^(?:πρασιν\S*|green)$/, 'green'], [/^(?:πορτοκαλ\S*|orange)$/, 'orange'],
  [/^(?:μωβ|μοβ|purple)$/, 'purple'], [/^(?:καφε|brown)$/, 'brown'], [/^(?:γκρι\S*|gr[ae]y)$/, 'gray'], [/^(?:μαυρ\S*|black)$/, 'black'],
];
const SIZES: Array<[RegExp, 'small' | 'large']> = [[/^(?:μικρ\S*|small|little|tiny)$/, 'small'], [/^(?:μεγαλ\S*|big|large)$/, 'large']];
/** «… πάνω δεξιά», "… top right", with no «στα» or "at the" before it. */
const CORNER = / (?:(top|bottom)(?: (left|right))?|(πανω|κατω)|(αριστερα|δεξια))$/u;
/** Which way it points, or lies: «προς τα πάνω», "pointing left", «κατακόρυφη». */
const WAYS: Array<[RegExp, NonNullable<VoiceAction['towards']>]> = [
  [/ (?:(?:που δειχνει |που κοιταει )?προσ τα πανω|(?:pointing |that points |going )?(?:up|upwards?))$/u, 'up'],
  [/ (?:(?:που δειχνει |που κοιταει )?προσ τα κατω|(?:pointing |that points |going )?(?:down|downwards?))$/u, 'down'],
  [/ (?:(?:που δειχνει |που κοιταει )?προσ τα αριστερα|(?:pointing|that points|going) (?:to the )?left)$/u, 'left'],
  [/ (?:(?:που δειχνει |που κοιταει )?προσ τα δεξια|(?:pointing|that points|going) (?:to the )?right)$/u, 'right'],
];
const UPRIGHT = /^(?:κατακορυφ\S*|καθετ\S*|vertical)$/, FLAT = /^(?:οριζοντι\S*|horizontal)$/;
/** «… που λέει Α», "with the word mass inside". */
const SAYS = / (?:που (?:να )?(?:λεει|γραφει)|(?:that|which) (?:says|reads)|(?:με (?:τη λεξη|το κειμενο)|with the (?:word|text)))[ :]+(\S.*)$/u;
/** Said about the words rather than in them: more than a label. */
const NOT_A_LABEL = /(?:^|[ ,])(?:και|κι|and|then|υστερα|μετα|δεξια|αριστερα|πανω|κατω|κεντρο|μεση|left|right|top|bottom|middle)(?= |$)|[,;:]/u;

export function shapeRule(text: string): VoiceAction | null {
  const said = text.trim().replace(/[.!]+$/, '').replace(/^(?:λούμινα|lumina)[, ]+/i, '').replace(/^(?:παρακαλώ|please)[, ]+|[, ]+(?:παρακαλώ|please)$/gi, '');
  let folded = foldGreek(said);
  if (folded.length !== said.length || !START.test(folded)) return null;
  let way: VoiceAction['towards'];
  const turned = () => { const w = WAYS.find(([re]) => re.test(folded)); if (w && !way) { way = w[1]; folded = folded.replace(w[0], ''); } };
  turned();
  let position: VoiceAction['position'];
  const place = placeSaidLast(folded), corner = place || way ? null : CORNER.exec(folded);
  if (place && !way) { position = place.position; folded = folded.slice(0, place.at); }
  else if (corner) {
    position = (corner[1] ? corner.slice(1, 3).filter(Boolean).join('-') : { πανω: 'top', κατω: 'bottom', αριστερα: 'left', δεξια: 'right' }[corner[3] ?? corner[4]]) as VoiceAction['position'];
    folded = folded.slice(0, corner.index);
  }
  turned();
  const words = SAYS.exec(folded), label = words ? said.slice(folded.length - words[1].length, folded.length).replace(/^[«"“']|[»"”']$/g, '').trim() : undefined;
  if (words) {
    if (!label || label.length > 40 || NOT_A_LABEL.test(words[1])) return null;
    folded = folded.slice(0, words.index);
  }
  let rest = folded.replace(START, '').trim();
  if (/^(?:θελω|i want|i need) /.test(folded) && !ONE.test(`${rest} `)) return null;
  rest = rest.replace(ONE, '');
  let [color, size]: [string?, ('small' | 'large')?] = [];
  const name = rest.split(/ +/).filter((w) => {
    const c = COLOURS.find(([re]) => re.test(w))?.[1], s = SIZES.find(([re]) => re.test(w))?.[1];
    if (c && !color) { color = c; return false; }
    if (s && !size) { size = s; return false; }
    if (!way && UPRIGHT.test(w)) { way = 'up'; return false; }
    if (!way && FLAT.test(w)) { way = 'right'; return false; }
    return !/^(?:απλο|απλη|plain|simple|χρωμα)$/.test(w);
  });
  const shape = SHAPES.find(([re]) => re.test(name.join(' ')));
  if (!shape || (way && !/line|arrow/.test(shape[1]))) return null;
  return { kind: 'add_shape', shape: shape[1], ...(shape[2] ? { equal: true } : {}), ...(color ? { color } : {}), ...(size ? { size } : {}), ...(way ? { towards: way } : {}), ...(position ? { position } : {}), ...(label ? { label } : {}) };
}

/** The AI has one word for a square and a rectangle: which of the two was asked for. */
export const asksForSquare = (text: string): boolean => {
  const f = foldGreek(text);
  return /(?<!\p{L})(?:τετραγων(?:ο|α|ακι|ακια)|squares?)(?!\p{L})/u.test(f) && !/(?<!\p{L})(?:ορθογωνι|πλαισι|κουτ|rectang|box|frame)/u.test(f);
};
