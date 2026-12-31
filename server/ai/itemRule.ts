import { isProgram } from '../../shared/lab/program';
import type { BoardElement, RoomState } from '../../shared/types';
import { cardsHere } from './cardRule';
import { COLOURS } from './shapeRule';
import { colorName } from './voiceContext';
import { plainSaid } from './labRules';
import { PAPER } from './stickyRule';
import { foldGreek } from './voiceRulesEl';

/**
 * «Σβήσε το γράφημα», "make the triangle bigger", «πήγαινε τον τίτλο αριστερά», «αντέγραψε τον κύκλο»: an item of the
 * slide by its name, when exactly one there can be meant. The command is then the one for "it": `said` is the
 * sentence with a pronoun in the place of the name. Two that fit, or none: the AI decides, with the whole slide.
 */
export interface NamedItem { /** Absent: more than one fits. */ id?: string; said: string; copy?: boolean }

type Els = BoardElement[];
/** Not the dot in the middle of a circle, a cover or a mark. */
const own = (e: BoardElement): boolean => e.kind !== 'stroke' && (e.kind !== 'shape' || (!e.cover && !e.markOf && Math.hypot(e.x2 - e.x1, e.y2 - e.y1) > 40)) && !('markOf' in e && e.markOf);
const title = (e: BoardElement): string => (e.kind === 'diagram' ? foldGreek(e.spec.title ?? '') : '');
/** A drawing that is that figure and nothing more: «τρίγωνο με εγγεγραμμένο κύκλο» is no circle to delete. */
const figure = (e: BoardElement, name: RegExp, not?: RegExp): boolean => e.kind === 'diagram' && name.test(title(e)) && !not?.test(title(e)) && title(e).split(/\s+/).length <= 3 && !/(?<!\p{L})(?:με|και|σε|στο\p{L}*|with|and|in|on)(?!\p{L})/u.test(title(e));
const shapes = (types: RegExp, name: RegExp, not?: RegExp) => (els: Els): Els => els.filter((e) => (e.kind === 'shape' && types.test(e.shapeType)) || figure(e, name, not));
const isGraph = (e: BoardElement): boolean => e.kind === 'diagram' && /graph|chart|plot/.test(e.spec.type);
/** Not the large ✓ or ✗ that was put beside something. */
const WORDS = /[\p{L}\d]/u;
const NOUNS: Array<{ noun: string; find: (els: Els) => Els; /** With an experiment on the slide it may be one of its parts. */ ofLab?: boolean }> = [
  { noun: 'γραφημα|γραφικη παρασταση|graph|chart|plot', find: (els) => els.filter(isGraph), ofLab: true },
  { noun: 'διαγραμμα|σχημα|σχεδιο|ζωγραφια|diagram|drawing|figure|sketch|shape', find: (els) => els.filter((e) => e.kind === 'diagram' || e.kind === 'shape' || e.kind === 'image'), ofLab: true },
  { noun: 'εικονα|φωτογραφια|picture|image|photo', find: (els) => els.filter((e) => e.kind === 'image'), ofLab: true },
  { noun: 'κυκλο|circle', find: shapes(/ellipse/, /κυκλο|circle/) },
  { noun: 'τριγωνο|triangle', find: shapes(/triangle/, /τριγων|triangle/) },
  { noun: 'τετραγωνο|ορθογωνιο|πλαισιο|κουτι|square|rectangle|box|frame', find: shapes(/rect/, /τετραγων|ορθογωνιο|square|rectangle/, /τριγων|triangle/) },
  { noun: 'βελοσ|βελακι|arrow', find: (els) => els.filter((e) => e.kind === 'shape' && /arrow/.test(e.shapeType)) },
  // Between two items or alone; not a line of writing.
  { noun: 'γραμμη|line', find: (els) => els.filter((e) => e.kind === 'shape' && e.shapeType === 'line') },
  { noun: 'τυπο|μαθηματικο τυπο|εξισωση|formula|equation', find: (els) => els.filter((e) => e.kind === 'math') },
  { noun: 'αλγοριθμο|προγραμμα|κωδικα|ψευδοκωδικα|program|algorithm|code', find: (els) => els.filter((e) => e.kind === 'text' && (e.code || isProgram(e.text))) },
  { noun: 'κειμενο|text', find: (els) => els.filter((e) => e.kind === 'text' && !e.boxColor && WORDS.test(e.text)) },
  { noun: 'αυτοκολλητο(?: (?:χαρτακι|σημειωμα))?|χαρτακι|sticky(?: note)?|post-?it', find: (els) => els.filter((e) => e.kind === 'text' && e.boxColor) },
  // «Ταχύτητα είναι …», or what is called one; two of them: the AI.
  { noun: 'ορισμο|definition', find: (els) => { const texts = els.filter((e) => e.kind === 'text' && !e.boxColor), called = texts.filter((e) => e.kind === 'text' && /^\W*(?:ορισμοσ|definition)(?!\p{L})/u.test(foldGreek(e.text))); return called.length ? called : texts.filter((e) => e.kind === 'text' && e.text.trim().split(/\s+/).length > 4 && /(?<!\p{L})(?:ειναι|ονομαζ\p{L}+|λεγ(?:εται|ονται)|οριζ(?:εται|ονται)|is|are|means|called)(?!\p{L})/u.test(foldGreek(e.text).split('\n')[0])); } },
  // «Παράδειγμα: …», alone: with a formula under it, more than the text is meant.
  ...['παραδειγμα|example', 'ασκηση|exercise', 'θεωρημα|theorem', 'συμπερασμα|conclusion', 'ερωτηση|question'].map((noun) => ({ noun, find: (els: Els): Els => els.filter((e) => e.kind === 'text' && !e.boxColor && new RegExp(`^\\P{L}*(?:${noun})(?!\\p{L})`, 'u').test(foldGreek(e.text)) && !els.some((o) => o !== e && (o.kind === 'math' || o.kind === 'text') && Math.abs(o.x - e.x) < 60 && o.y > e.y && o.y - e.y < 60 + e.fontSize * 1.4 * e.text.split('\n').length)) })),
  // The one with the largest letters.
  { noun: 'τιτλο|επικεφαλιδα|title|heading', find: (els) => { const texts = els.flatMap((e) => (e.kind === 'text' && !e.boxColor && WORDS.test(e.text) ? [e] : [])), most = Math.max(...texts.map((e) => e.fontSize)); return texts.filter((e) => e.fontSize === most); } },
];
const NAME = `(?:αυτο το|αυτη την?|αυτ[οη]ν τ[οη]ν|το|την?|τον|the|this|that|my) (?:${NOUNS.map((n) => `(${n.noun})`).join('|')})`;
const POLITE = '(?:(?:παρακαλω|σε παρακαλω|μπορεισ να|please|can you|could you) )*';
const FROM = '(?: (?:απο (?:τον πινακα|την? διαφανεια|εδω|εκει)|(?:from|off) (?:the (?:board|slide|page|screen)|here)))?';
const of = (verbs: string, rest: string) => new RegExp(`^${POLITE}(${verbs})(?: (?:μου|μασ|me|us))? ${NAME}${rest}$`);
const LAST = NOUNS.length + 2;
const DELETE = of('σβησε|διαγραψε|βγαλε|αφαιρεσε|πεταξε|πετα|delete|erase|remove|get rid of|take away', FROM);
const COPY = of('αντεγραψε|κανε αντιγραφο|διπλασιασε|copy|duplicate', '');
const COPY_IT = new RegExp(`^${POLITE}(?:αντεγραψε ?(?:το|την?|τον|αυτο)|κανε (?:ενα )?αντιγραφο(?: του| τησ)?|(?:copy|duplicate) (?:it|this|that)|make a copy(?: of (?:it|this|that))?)$`);
const GROW = of('μεγαλωσε|μεγεθυνε|enlarge|grow', '(?: λιγο| a (?:bit|little))?'), SHRINK = of('μικρυνε|μικραινε|shrink', '(?: λιγο| a (?:bit|little))?');
const CENTRE = of('κεντραρε|κεντραρισε|cent(?:re|er)', '');
const MAKE = of('κανε|βαψε|χρωματισε|make|turn|colou?r|paint', ' (?:λιγο |πολυ |κι αλλο |ακομα |a (?:bit|little|lot) |much |even )?(?:χρωμα )?((?:πιο )?\\S+(?: (?:και|and) (?:λιγο |a (?:bit|little) )?(?:πιο )?\\S+)?)');
const MOVE = of('μετακινησε|μεταφερε|πηγαινε|παρε|τραβα|σπρωξε|στειλε|βαλε|φερε|move|put|send|drag|place|shift|push|bring', ' (.+)');

/** «Το κίτρινο αυτοκόλλητο», «το αυτοκόλλητο Μάζα»: which one, and the sentence with nothing but «το αυτοκόλλητο». */
function oneSticky(t: string, elements: Els): { t: string; elements: Els } {
  const NOTE = '(?:αυτοκολλητο(?: (?:χαρτακι|σημειωμα))?|χαρτακι|sticky(?: note)?|post-?it|note)', notes = elements.flatMap((e) => (e.kind === 'text' && e.boxColor ? [e] : []));
  const others = elements.filter((e) => !(e.kind === 'text' && e.boxColor));
  if (notes.length < 2 && !new RegExp(NOTE).test(t)) return { t, elements };
  for (const e of notes) {
    const says = plainSaid(e.text), at = says && [`${NOTE} (?:(?:με|που λεει|that says|with|saying) )?`, ''].map((before, i) => (i ? `(?<=(?:το|the) )${esc(says)} ${NOTE}` : `${before}${esc(says)}`)).map((s) => new RegExp(`${s}(?![\\p{L}\\d])`, 'u').exec(t)).find(Boolean);
    if (at) return { t: t.replace(at[0], /[α-ω]/.test(t) ? 'αυτοκολλητο' : 'sticky note'), elements: [...others, ...notes.filter((n) => plainSaid(n.text) === says)] };
  }
  const hue = new RegExp(`(?<=(?:το|the) )(${PAPER.map(([w]) => w).join('|')}) (${NOTE})`, 'u').exec(t);
  if (!hue) return { t, elements };
  const paper = PAPER.find(([w]) => new RegExp(`^(?:${w})$`, 'u').test(hue[1]))![1];
  return { t: t.replace(hue[0], hue[2] === 'note' ? 'sticky note' : hue[2]), elements: [...others, ...notes.filter((n) => n.boxColor === paper)] };
}
/** «Τη μπλε γραμμή», "the red circle": only shapes and writing of that colour, and the sentence without it. */
function ofColour({ t, elements }: { t: string; elements: Els }): { t: string; elements: Els } {
  const m = /(?<=(?:^| )(?:το|την?|τον|the) )(\S+) (?=(?:γραμμη|βελοσ|κυκλο|τριγωνο|τετραγωνο|ορθογωνιο|κειμενο|τυπο|line|arrow|circle|triangle|square|rectangle|text|formula)(?: |$))/u.exec(t);
  const hue = m && COLOURS.find(([re]) => re.test(m[1]))?.[1];
  return hue ? { t: t.slice(0, m.index) + t.slice(m.index + m[0].length), elements: elements.filter((e) => 'color' in e && colorName(e.color) === hue) } : { t, elements };
}
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** As they are read: from the top, and from the left on one row. */
const asRead = (els: Els): Els => { const at = (e: BoardElement): [number, number] => (e.kind === 'stroke' ? [0, 0] : 'x1' in e ? [Math.min(e.x1, e.x2), Math.min(e.y1, e.y2)] : [e.x, e.y]); return [...els].sort((a, b) => { const [p, q] = [at(a), at(b)]; return Math.abs(p[1] - q[1]) > 30 ? p[1] - q[1] : p[0] - q[0]; }); };
const NTH: Array<[string, number]> = [['πρωτ(?:ο|η|ον|ην)|first', 0], ['δευτερ(?:ο|η|ον|ην)|second', 1], ['τριτ(?:ο|η|ον|ην)|third', 2], ['τεταρτ(?:ο|η|ον|ην)|fourth', 3], ['τελευται(?:ο|α|ον|αν)|last', -1]];
/** «Τον δεύτερο τύπο», "the last arrow": that one of its kind, and the sentence without the number. A line may be one of a text. */
function numbered(t: string, elements: Els): { t: string; elements: Els } {
  const m = new RegExp(`(?<=^|(?:^| )(?:το|την?|τον|του|τησ|στ(?:ο|ον|η|ην)|the) )(${NTH.map(([w]) => w).join('|')}) (${NOUNS.map((n) => n.noun).filter((n) => !/γραμμη/.test(n)).join('|')})(?= |$)`, 'u').exec(t);
  if (!m) return { t, elements };
  const nth = NTH.find(([w]) => new RegExp(`^(?:${w})$`, 'u').test(m[1]))![1], alike = asRead(NOUNS.find((n) => new RegExp(`^(?:${n.noun})$`, 'u').test(m[2]))!.find(elements)), one = alike.at(nth);
  return { t: t.slice(0, m.index) + t.slice(m.index + m[1].length + 1), elements: elements.filter((e) => e === one || !alike.includes(e)) };
}
/** Every item of that name, as they are read. */
export function itemsCalled(name: string, elements: BoardElement[]): BoardElement[] {
  const { t, elements: left } = numbered(name, elements.filter(own));
  return asRead(NOUNS.find((n) => new RegExp(`^(?:${n.noun})$`, 'u').test(t))?.find(left) ?? []);
}
/** «Τρίγωνο», "graph", «δεύτερο τύπο»: the only one of that name on the slide. */
export function itemCalled(name: string, elements: BoardElement[]): BoardElement | undefined {
  const found = itemsCalled(name, elements);
  return found.length === 1 ? found[0] : undefined;
}

export const copiesIt = (text: string): boolean => COPY_IT.test(plainSaid(text));

export function namedItem(text: string, room: RoomState): NamedItem | null {
  const said0 = plainSaid(text);
  if (!said0 || said0.split(' ').length > 12) return null;
  const all = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter(own);
  if (!all.length) return null;
  const coloured = ofColour(oneSticky(said0, all)), { t, elements } = numbered(coloured.t, coloured.elements);
  const el = /[α-ω]/.test(t), it = el ? 'το' : 'it';
  const as = (re: RegExp, said: (rest: string) => string, copy?: boolean): NamedItem | null | undefined => {
    const m = re.exec(t);
    if (!m) return undefined;
    const noun = NOUNS[NOUNS.findIndex((_n, i) => m[2 + i] !== undefined)];
    if (noun.ofLab && cardsHere(room).length) return null;
    const found = noun.find(elements);
    return found.length ? { ...(found.length === 1 ? { id: found[0].id } : {}), said: said(m[LAST] ?? ''), ...(copy ? { copy } : {}) } : null;
  };
  for (const [re, said, copy] of [
    [DELETE, () => (el ? 'σβησε το' : 'delete it')],
    [COPY, () => '', true],
    [GROW, () => (el ? 'κανε το μεγαλυτερο' : 'make it bigger')],
    [SHRINK, () => (el ? 'κανε το μικροτερο' : 'make it smaller')],
    [CENTRE, () => (el ? 'μετακινησε το στο κεντρο' : 'move it to the center')],
    [MAKE, (rest) => `${el ? 'κανε' : 'make'} ${it} ${rest}`],
    [MOVE, (rest) => `${el ? 'μετακινησε' : 'move'} ${it} ${rest}`],
  ] as Array<[RegExp, (rest: string) => string, boolean?]>) {
    const hit = as(re, said, copy);
    if (hit !== undefined) return hit;
  }
  return null;
}
