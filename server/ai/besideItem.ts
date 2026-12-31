import type { BoardElement, RoomState, VoiceAction } from '../../shared/types';
import { esc, shortTexts } from './byItsWords';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε Άσκηση 1 δίπλα στον κύκλο», "write Vertex next to the graph", «γράψε Σχήμα 1 κάτω από την εικόνα»: what to write,
 * the item of the slide it belongs to, and on which side. The place is no part of the text.
 */
export interface ItemPlace { plain: string; near?: string; /** It may be a sentence that was dictated with its place. */ doubt?: boolean; /** The slide is empty. */ alone?: boolean; /** An explanation or an example is wanted with it: for the AI. */ more?: boolean; side: NonNullable<VoiceAction['side']> }

const WRITES = /^(?:(?:λουμινα|lumina)[, ]+)?(?:(?:σε )?παρακαλω |please |can you |could you |μπορεισ να )?(?:γραψε|γραψεισ|σημειωσε|write|note)(?: (?:μασ|μου|us|me|down))?(?= )/;
/** Not the dot in the middle of a circle. */
const seen = (e: BoardElement): boolean => e.kind !== 'shape' || Math.hypot(e.x2 - e.x1, e.y2 - e.y1) > 40;
type Pick_ = (els: BoardElement[]) => BoardElement | undefined;
const last = (...kinds: BoardElement['kind'][]): Pick_ => (els) => kinds.map((k) => els.filter((e) => e.kind === k && seen(e)).pop()).find(Boolean);
const shape = (types: RegExp, title: RegExp): Pick_ => (els) =>
  els.filter((e) => (e.kind === 'shape' && !e.cover && !e.markOf && types.test(e.shapeType) && seen(e)) || (e.kind === 'diagram' && title.test(foldGreek(e.spec.title ?? '')))).pop();
const NOUNS: Array<[string, Pick_]> = [
  ['γραφημα|γραφικη(?: παρασταση)?|διαγραμμα|graph|chart|plot|diagram', last('diagram')],
  ['σχημα|σχεδιο|ζωγραφια|drawing|figure|sketch|shape', last('diagram', 'shape', 'image')],
  ['εικονα|φωτογραφια|picture|image|photo', last('image', 'diagram')],
  ['κυκλο|circle', shape(/circle|ellipse/, /κυκλο|circle/)],
  ['τριγωνο|triangle', shape(/triangle/, /τριγων|triangle/)],
  ['τετραγωνο|ορθογωνιο|πλαισιο|κουτι|square|rectangle|box', shape(/rect/, /τετραγων|ορθογων|square|rectangle/)],
  ['βελοσ|arrow', shape(/arrow/, /^$/)],
  ['γραμμη|line', shape(/^line$/, /^$/)],
  ['τυπο|εξισωση|formula|equation', last('math')],
  // The largest writing, the highest of it.
  ['τιτλο|επικεφαλιδα|title|heading', (els) => els.filter((e) => e.kind === 'text' && !e.boxColor && /[\p{L}\d]/u.test(e.text)).sort((a, b) => (a.kind === 'text' && b.kind === 'text' ? b.fontSize - a.fontSize || a.y - b.y : 0))[0]],
];
/** «Δίπλα στην παραβολή», «δίπλα στη λέξη ορμή»: a drawing by its title, or a short text by its words. Only when it is there. */
const called = (word: string): Pick_ => (els) => {
  const stem = word.slice(0, Math.max(4, word.length - 2)), has = new RegExp(`(?<!\\p{L})${stem}`, 'u');
  return els.filter((e) => (e.kind === 'diagram' && has.test(foldGreek(e.spec.title ?? ''))) || (e.kind === 'text' && has.test(foldGreek(e.text)) && e.text.trim().split(/\s+/).length <= 3)).pop();
};
const NAMES = NOUNS.map(([n]) => `(${n})`).join('|');
const SIDE = '(?:(?:ακριβωσ |right |just )?(?:(διπλα|στο πλαι|πλαι|next to|beside|alongside)|(κατω|αποκατω|below|beneath|underneath|under)|(πανω|επανω|above)))';
const TO = `${SIDE} (?:απο |σε |με )?(?:το |τον |τη |την |στο |στον |στη |στην |the |this |that )`, PLACE = `${TO}(?:${NAMES})(?!\\p{L})`;
const CALLED = new RegExp(`,? ${TO}(?:λεξη |word )?(\\p{L}{4,})[.!]?$`, 'u');
const LAST = new RegExp(`,? ${PLACE}[.!]?$`, 'u'), FIRST = new RegExp(`^${PLACE}[:,]? +(?!(?:του|τησ|των|με|που(?! (?:εχει|τεμνει|τεμνονται|κοβει|κοβονται|συναντ\\p{L}+|βρισκ\\p{L}+|ειναι|αλλαζει|γινεται|μηδενιζεται)(?!\\p{L}))|of|with|that)(?!\\p{L}))(?=\\S)`, 'u');
/** «Ο λύκος κάθεται δίπλα στο σχήμα», "the point is above the graph": may be dictated, all of it. The AI decides. */
const SAYS = /(?:ειναι|ηταν|βρισκ(?:εται|ονται)|(?:μεν|μπαιν|πηγαιν)(?:ει|ουν)|πα(?:ει|νε)|\p{L}{2,}(?:ται|ει|ουν|ουνε)|και| is| are| was| were| lies?| stands?| sits?| goes?| stays?| and)$/u;

/** «… δίπλα στο σχήμα και εξήγησέ τον», "… next to the drawing with an example": asked for as well, after the place. */
const TOO = /,? (?:(?:και|and) (?:μετα |then |also )?(?:εξηγησ|explain|πεσ |γραψε |write |give |δωσε )|(?:και |and |με |with )(?:(?:μια |ενα |εναν |an? |one |its |the |την |το )?(?:μικρη |συντομη |short |brief )?(?:εξηγηση|παραδειγμα|αποδειξη|explanation|example|proof)))[^.:]*[.!]?$/u;

/** «Γράψε φθηνό κάτω από το Υπέρ», "write cheap under Pros": the item is a text of the slide, called by its own words. */
function besideWords(text: string, room: Pick<RoomState, 'pages' | 'currentPageId'>): ItemPlace | null {
  const said = text.trim(), folded = foldGreek(said), verb = WRITES.exec(folded);
  if (!verb || folded.length !== said.length || said.includes(':')) return null;
  const from = verb[0].length + 1;
  for (const { item, words } of shortTexts(room)) {
    const place = `${SIDE} (?:απο |σε |με )?(?:(?:το|τον|την?|τα|τουσ|τισ|στο|στον|στη|στην|στα|the) )?(?:(?:λεξη|τιτλο|word|title) )?[«"“]?${esc(words)}[»"”]?(?![\\p{L}\\d])`;
    const front = new RegExp(`^${place}[:,]? +(?!(?:του|τησ|των|of)(?!\\p{L}))(?=\\S)`, 'u').exec(folded.slice(from)), back = front ? null : new RegExp(`,? ${place}[.!]?$`, 'u').exec(folded), m = front ?? back;
    if (!m || (back && back.index <= from)) continue;
    const plain = front ? `${said.slice(0, from)}${said.slice(from + front[0].length)}` : said.slice(0, back!.index), rest = foldGreek(plain).slice(from);
    // «Γράψ' το κάτω από …»: what "it" is, the AI sees. Two texts with a place each: more than one step.
    const doubt = (back && SAYS.test(folded.slice(0, back.index))) || /^(?:το|τα|την?|τον|αυτ\S+|it|this|that|them|these|those)[.!]?$/.test(rest) || (/(?:^| )(?:και|and) /.test(rest) && new RegExp(`(?:^| )${SIDE} `, 'u').test(rest));
    return { plain, near: item.id, side: m[1] ? 'beside' : m[2] ? 'under' : 'over', ...(doubt ? { doubt } : {}) };
  }
  return null;
}

export function besideItem(asked: string, room: Pick<RoomState, 'pages' | 'currentPageId'>): ItemPlace | null {
  // On an arrow is over it: the words are not to be crossed out.
  const text = asked
    .replace(/ on (?=the (?:arrow|line)[.!]?$)/i, ' above ')
    .replace(/^((?:lumina[, ]+)?(?:please )?(?:write|note)) on (?=the (?:arrow|line)[:,]? \S)/i, '$1 above ')
    .replace(/ (?:ε?π[άα]νω )?(?:στο|στη|στην) (?=(?:βέλος|βελος|γραμμή|γραμμη)[.!]?$)/iu, ' πάνω από το ')
    .replace(/^((?:λο[ύυ]μ[ιί]να[, ]+)?(?:παρακαλ[ώω] )?(?:γρ[άα]ψε|σημε[ίι]ωσε)) (?:ε?π[άα]νω )?(?:στο|στη|στην) (?=(?:βέλος|βελος|γραμμή|γραμμη)[:,]? \S)/iu, '$1 πάνω από το ');
  const words = besideWords(text, room);
  if (words) return words;
  const all = text.trim(), more = TOO.exec(foldGreek(all));
  // The place comes before what else is asked for: the same sentence without it.
  if (more && foldGreek(all).length === all.length) {
    const first = besideItem(all.slice(0, more.index), room);
    if (first?.near && !new RegExp(PLACE, 'u').test(more[0])) return { ...first, more: true, plain: `${first.plain}${all.slice(more.index)}` };
  }
  const said = text.trim(), folded = foldGreek(said), verb = WRITES.exec(folded);
  if (!verb || folded.length !== said.length) return null;
  const elements = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
  const from = verb[0].length + 1, front = FIRST.exec(folded.slice(from)), back = front ? null : LAST.exec(folded) ?? CALLED.exec(folded), m = front ?? back;
  // «Κάτω στο σχήμα», «πάνω στο γράφημα» are in it, not under or over it.
  if (!m || (!m[1] && /(?:κατω|πανω) (?:σ|με )/.test(m[0]))) return null;
  if (back && (said.includes(':') || back.index <= from)) return null;
  const own = back && !LAST.test(folded) ? back[4] : undefined;
  const item = own ? called(own)(elements) : NOUNS[NOUNS.findIndex((_n, i) => m[4 + i] !== undefined)][1](elements);
  if (own && !item) return null;
  const plain = front ? `${said.slice(0, from)}${said.slice(from + front[0].length)}` : said.slice(0, back!.index);
  // Two things for two places: more than one step.
  if (new RegExp(PLACE, 'u').test(foldGreek(plain))) return null;
  // Nothing there yet: the words, without a place that does not exist. A sentence stays whole; the place said first is for the AI.
  if (!elements.length && back) return SAYS.test(folded.slice(0, back.index)) ? null : { plain, side: 'beside', alone: true };
  return { plain, side: m[1] ? 'beside' : m[2] ? 'under' : 'over', ...(item ? { near: item.id } : {}), ...(back && SAYS.test(folded.slice(0, back.index)) ? { doubt: true } : {}) };
}

/** The same for the one thing the AI wrote. */
export function writtenBesideItem(steps: VoiceAction[], said: string, room: RoomState): VoiceAction[] {
  // «… δίπλα στο σχήμα και εξήγησέ τον» planned as a formula and a page of notes: a few lines under it, not another slide.
  const notes = steps.filter((s) => s.kind === 'write_notes' && !s.notes), aside = notes.length === 1 && steps.some((s) => s.kind === 'write_formula') && !/^(?:exercise|solved|conclusion)$/.test(notes[0].length ?? '') && !/σημειωσεισ|\bnotes\b/.test(foldGreek(said)) ? besideItem(said, room) : null;
  if (aside?.near && aside.side === 'beside' && !aside.doubt) steps = steps.map((s) => (s === notes[0] ? { ...s, length: 'aside', near: aside.near, side: 'beside' } : s));
  const writes = steps.filter((s) => s.kind === 'write_on_board' || s.kind === 'write_formula');
  if (!writes.length || writes.some((s) => s.near)) return steps;
  // «Πρόσθεσε … κάτω από το Υπέρ» was planned as writing.
  const place = besideItem(said.replace(/^(?:πρόσθεσε|προσθεσε|βάλε|βαλε|add|put)(?= )/iu, (v) => (/[α-ω]/i.test(v) ? 'γράψε' : 'write')), room);
  if (!place?.near) return steps;
  // A formula and what it says, two examples under a heading: all there, one under the other.
  if (writes.length > 1) return writes.length > 4 || place.doubt || place.side === 'over' || steps.some((s) => /^(?:draw_|visualise|open_|make_|add_|new_)/.test(s.kind)) ? steps : steps.map((s) => (writes.includes(s) ? { ...s, position: undefined, near: place.near, side: place.side } : s));
  const own = writes[0].text ? besideItem(`write ${writes[0].text}`, room) : null;
  if (own && place.doubt) return steps;
  const placed: VoiceAction = { ...writes[0], ...(own ? { text: own.plain.slice('write '.length) } : {}), position: undefined, near: place.near, side: place.side };
  return steps.map((s) => (s === writes[0] ? placed : s));
}
