import type { BoardElement, RoomState, VoiceAction } from '../../shared/types';
import { readingOrder } from '../../shared/readingOrder';
import { cardsHere, cardsNamed } from './cardRule';
import { plainSaid } from './labRules';

/**
 * Commands about where things lie on the slide, without the AI: tidy it, line things up, two open cards side
 * by side, look closer at the experiment, send something to another slide, and «σβήσε την πρώτη γραμμή» when
 * each line is a text of its own.
 */

const BOARD = '(?:(?:λιγο )?(?:ολα |ολο )?(?:τον πινακα|τη διαφανεια|την διαφανεια|τα ολα|τα|(?:the |this )?(?:board|slide|whiteboard|page)|everything|things|it)(?: λιγο| up| a (?:bit|little))?)';
const TIDY = new RegExp(`^(?:τακτοποιησε|συμμαζεψε|συγυρισε|νοικοκυρεψε|βαλε σε (?:μια )?ταξη|tidy(?: up)?|neaten(?: up)?|straighten up|organi[sz]e) ${BOARD}$|^tidy up$|^(?:βαλε|put) ${BOARD} (?:σε (?:μια )?ταξη|in order)$`);

const THEM = '(?:(?:τα |all (?:of )?|everything|them(?: all)?|it all|ολα|ολα τα στοιχεια|τα στοιχεια|τα αντικειμενα|τα κειμενα|the (?:items|texts|objects)|these|αυτα)+ ?(?:ολα|all)?)';
const LINE_UP: Array<[RegExp, string]> = [
  [/^(?:αριστερα|on the left|to the left|left|on the left side|at the left)$/, 'left'],
  [/^(?:δεξια|on the right|to the right|right)$/, 'right'],
  [/^(?:στο κεντρο|κεντρικα|στη μεση|in the (?:cent(?:er|re)|middle)|cent(?:er|re)(?:ed)?)$/, 'center'],
  [/^(?:πανω|στην κορυφη|at the top|to the top|top)$/, 'top'],
  [/^(?:κατω|at the bottom|to the bottom|bottom)$/, 'bottom'],
  [/^(?:σε (?:μια )?(?:σειρα|γραμμη|ευθεια)|οριζοντια|in a (?:row|line)|horizontally|side by side|διπλα διπλα)$/, 'row'],
  [/^(?:σε (?:μια )?στηλη|καθετα|το ενα κατω απο το αλλο|in a column|vertically|one under the other|one below the other)$/, 'column'],
];
const ALIGN = new RegExp(`^(?:στοιχισε|ευθυγραμμισε|παραταξε|align|line up|line) (?:(?:${THEM}|το κειμενο|τα γραμμενα|the (?:text|writing|lines)) ?)?(?:up )?(.+)$`), LAY = new RegExp(`^(?:βαλε|κανε|τοποθετησε|put|place|lay) ${THEM} ?(.+)$`);

const PAIR = /^(?:βαλε|τοποθετησε|φερε|δειξε|εχε|put|place|show|lay|arrange) (.+?)(?: (?:και|με|and|with|next to|beside|διπλα (?:στο|στη|στην|σε)) (.+?))? (?:διπλα διπλα|πλαι πλαι|το ενα διπλα στο αλλο|side by side|next to each other|beside each other)$/;
const BESIDE = /^(?:βαλε|τοποθετησε|φερε|put|place|bring|move) (.+?) (?:διπλα (?:στο|στη|στην|στα|στισ|σε|απο)|next to|beside) (.+)$/;
const WRITTEN = /^(?:(?:τισ |τα |το |the |my )?(?:σημειωσεισ|κειμενο|κειμενα|γραμμενα|τυποι|τυπουσ|notes?|text|writing|formulas?))$/;

const LOOK = /^(?:(?:κανε |βαλε )?(?:ζουμ|μεγεθυνση|εστιαση)|ζουμαρε|ζουμαρισε|εστιασε|zoom(?: in)?|focus)(?: (?:στο|στη|στην|στον|σε|on(?: to)?|in on|into|to))? (.+)$/;

const TO = '(?:(?:σε (?:μια )?|στη |στην |to |onto |into |on )(?:the |a |an )?(?:(νεα|καινουργια|καινουρια|αλλη|new|another)|(επομενη|next)|(προηγουμενη|previous|last))? ?(?:διαφανεια|σελιδα|slide|page)(?: (?:number |νουμερο )?(\\d{1,3}))?)';
const SEND = new RegExp(`^(?:(μετεφερε|μεταφερε|μετακινησε|πηγαινε|στειλε|βαλε|παρε|move|send|put|take|bring)|(αντεγραψε|βαλε και|copy|duplicate)) (.+?) (?:και )?${TO}$`);
const IT = /^(?:το|τη|την|τον|αυτο|αυτη|αυτην|αυτον|it|this|that)$/;

const ORDINAL: Array<[RegExp, number]> = [[/^(?:πρωτ[ηο]|first)$/, 1], [/^(?:δευτερ[ηο]|second)$/, 2], [/^(?:τριτ[ηο]|third)$/, 3], [/^(?:τεταρτ[ηο]|fourth)$/, 4], [/^(?:πεμπτ[ηο]|fifth)$/, 5], [/^(?:τελευται[αο]|last)$/, -1], [/^(?:προτελευται[αο]|(?:second (?:to )?last))$/, -2]];
const NTH = /^(?:(σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|remove|erase)|(υπογραμμισε|underline)|(κυκλωσε|circle)|(?:(?:βαλε |put a )?(πλαισιο|box|frame)(?: (?:στη|στην|στο|around|on))?)|(κρυψε|σκεπασε|καλυψε|hide|cover(?: up)?)|(?:(ζουμ|ζουμαρε|zoom(?: in)?)(?: (?:στη|στην|στο|on|to))?)) (?:την |τη |το |the )?(\S+(?: (?:to )?last)?) (?:γραμμη|σειρα|προταση|line|sentence)$/;

/** `touched`: what the teacher selected or Lumina put last. */
export function placeRule(said: string, room: RoomState, touched: { ids?: string[]; selected?: number; lab?: string } = {}): VoiceAction | null {
  const t = plainSaid(said);
  if (!t || t.split(' ').length > 16) return null;
  const elements = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [], cards = cardsHere(room);
  if (TIDY.test(t)) return elements.length ? { kind: 'tidy_board' } : null;
  const pair = PAIR.exec(t), beside = pair ? null : BESIDE.exec(t);
  if (cards.length && (pair || beside)) {
    const [a, b] = [(pair ?? beside)![1], (pair ?? beside)![2]];
    const named = (words?: string) => (words ? (WRITTEN.test(words) ? 'text' as const : cardsNamed(words, room, touched.lab)) : undefined);
    const [x, y] = [named(a) ?? (new RegExp(`^${THEM}$`).test(a) ? cards : null), named(b)];
    if (x && y !== null) {
      const ids = [...new Set([x, y].flatMap((list) => (Array.isArray(list) ? list.map((w) => w.id) : [])))];
      const text = x === 'text' || y === 'text';
      if (ids.length > 1 || (ids.length && (text ? elements.length : elements.length && !b))) return { kind: 'arrange', how: 'side_by_side', elementIds: ids };
    }
  }
  const line = ALIGN.exec(t) ?? LAY.exec(t), how = line && LINE_UP.find(([re]) => re.test(line[1].trim()))?.[1];
  // «Βάλ' τα σε στήλη» may be about the words of one text.
  if (how && (touched.selected ?? 0) !== 1 && elements.filter((e) => e.kind !== 'stroke').length > 1) return { kind: 'arrange', how };
  if (how === 'row' && cards.length > 1) return { kind: 'arrange', how: 'side_by_side', elementIds: cards.map((w) => w.id) };
  const look = LOOK.exec(t), seen = look && cardsNamed(look[1], room, touched.lab);
  if (seen?.length === 1) return { kind: 'zoom_view', zoom: 'focus', elementId: seen[0].id };
  const sent = SEND.exec(t);
  if (sent) {
    const [, , copy, what, fresh, next, previous, number] = sent;
    const slide = fresh ? ('new' as const) : next ? ('next' as const) : previous ? ('previous' as const) : undefined;
    const id = IT.test(what) ? (touched.ids?.length === 1 ? touched.ids[0] : undefined) : cardsNamed(what, room, touched.lab)?.[0]?.id;
    if (id && (slide || number)) return { kind: 'move_to_slide', elementId: id, ...(slide ? { slide } : { slideNumber: Number(number) }), ...(copy ? { copy: true } : {}) };
  }
  const nth = NTH.exec(t), at = nth && ORDINAL.find(([re]) => re.test(nth[7]))?.[1];
  if (nth && at) {
    // Only when every text here is one line: a longer text has lines of its own (lineRule).
    const texts = elements.filter((e): e is Extract<BoardElement, { kind: 'text' }> => e.kind === 'text');
    if (texts.length < 2 || elements.length !== texts.length || texts.some((e) => e.text.trim().includes('\n'))) return null;
    const rows = readingOrder(texts.map((el) => ({ el, box: { x: el.x, y: el.y, w: 200, h: 40 } }))).map((r) => r.el);
    const el = at > 0 ? rows[at - 1] : rows[rows.length + at];
    if (!el) return null;
    if (nth[1]) return { kind: 'delete_element', elementId: el.id };
    if (nth[5]) return { kind: 'cover', elementId: el.id };
    if (nth[6]) return { kind: 'zoom_view', zoom: 'focus', elementId: el.id };
    return { kind: 'highlight_element', elementId: el.id, style: nth[2] ? 'underline' : nth[3] ? 'circle' : 'box' };
  }
  return null;
}
