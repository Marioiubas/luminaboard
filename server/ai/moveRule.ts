import type { RoomState, TextElement, VoiceAction } from '../../shared/types';
import { shortTexts } from './byItsWords';
import { cardsHere, EXCEPT, KEEP_ONLY } from './cardRule';
import { itemCalled } from './itemRule';
import { plainSaid } from './labRules';
import { COLOURS } from './shapeRule';
import { foldGreek } from './voiceRulesEl';

/**
 * Two items of the slide, or one and where it goes from here: «βάλε το Υπέρ κάτω από το Κατά», "move Pros a bit down",
 * «αντιμετάθεσε το Υπέρ και το Κατά», "draw a red line from Pros to Cons", «βάλε ένα τικ δίπλα στο Υπέρ». Each item
 * by its own words or by what it is («το τρίγωνο»), and only when exactly one of the slide can be meant.
 */
const elementsOf = (room: RoomState) => room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
/** `it`: what «το» alone means. */
export function itemSaid(name: string, room: RoomState, it?: string): string | undefined {
  const said = name.replace(/[«»"“”]/g, '').trim().replace(/^στ(?=(?:ο|ον|η|ην|α|ουσ|ισ) )/, 'τ');
  if (/^(?:το|τη|την|τον|αυτο|it|this|that)$/.test(said)) return it;
  const m = /^((?:το|τον|την?|τα|τουσ|τισ|του|τησ|των|the)\s+)?((?:λεξη|κειμενο|τιτλο|word|text|title)\s+(?=\S))?(.+)$/.exec(said);
  if (!m) return undefined;
  // "Circle" without an article is a circle to draw; "Pros" is the text.
  return shortTexts(room).find((x) => x.words === m[3])?.item.id ?? (m[1] ? itemCalled(`${m[2] ?? ''}${m[3]}`, elementsOf(room))?.id : undefined);
}

const ME = '(?: (?:μου|μασ|me|us))?', ONE = '(?:ενα |εναν |μια |an? )?';
const DRAWS = `(?:βαλε|σχεδιασε|τραβηξε|κανε|φτιαξε|draw|put|add|make)${ME} `;
const LINK = `${ONE}((?:\\S+ )??)(διπλο |double(?:-| )?(?:headed )?|two-way )?(βελοσ|βελακι|γραμμη|arrow|line)(?: με (\\S+) χρωμα)?`;
const SAYS = '(?: (?:που (?:λεει|γραφει)|με τη λεξη|με λεζαντα|that says|which says|saying|labell?ed|with the word) [:«"“]?(.+?)[»"”]?)?';
const FROM_TO = new RegExp(`^${DRAWS}${LINK} (?:απο|from) (.+?) (?:μεχρι |προσ |ωσ |σε |(?=στ(?:ο|ον|η|ην|α|ουσ|ισ) )|to(?:wards)? )(.+?)${SAYS}$`, 'u');
const BETWEEN = new RegExp(`^${DRAWS}${LINK} (?:αναμεσα σε |αναμεσα (?=στ)|μεταξυ |between )(.+?) (?:και|and) (.+?)${SAYS}$`, 'u');
const JOIN = /^(?:ενωσε|συνδεσε|connect|link|join) (.+?) (?:με|και|with|to|and) (.+?)(?: (?:με|with) (?:μια |ενα |an? )?((?:\S+ )??)(διπλο |double(?:-| )?(?:headed )?)?(βελοσ|βελακι|γραμμη|arrow|line))?$/u;

/** An arrow or a line from one item to another, each of them there once. */
export function connectRule(text: string, room: RoomState): VoiceAction | null {
  const said = text.trim().replace(/[.!;?]+$/, ''), t = foldGreek(said);
  if (t.length !== said.length) return null;
  const join = JOIN.exec(t), m = FROM_TO.exec(t) ?? BETWEEN.exec(t);
  const [hue, twice, what, tint, a, b, label] = join ? [join[3], join[4], join[5], undefined, join[1], join[2]] : m ? m.slice(1) : [];
  if (!a || !b) return null;
  // A line between two headings may be the one that divides the slide.
  if (!join && !FROM_TO.test(t) && /γραμμη|line/.test(what!)) return null;
  const colour = (hue || tint || '').trim(), color = COLOURS.find(([re]) => re.test(colour))?.[1], [from, to] = [itemSaid(a, room), itemSaid(b, room)];
  if (!from || !to || from === to || (colour && !color)) return null;
  const words = label ? said.slice(t.lastIndexOf(label), t.lastIndexOf(label) + label.length).trim() : '';
  return { kind: 'connect_elements', elementId: from, toElementId: to, ...(twice ? { shape: 'double_arrow' } : /γραμμη|line/.test(what ?? '') ? { shape: 'line' } : {}), ...(color ? { color } : {}), ...(words ? { label: words } : {}) };
}

const PUTS = '(?:βαλε|μετακινησε|μεταφερε|πηγαινε|παρε|τοποθετησε|φερε|στειλε|move|put|place|bring|drag|shift)';
const NEAR = new RegExp(`^${PUTS}${ME} (.+?) (?:ακριβωσ |right |just )?(?:(διπλα|στο πλαι|πλαι|next to|beside|alongside)|(κατω|αποκατω|below|beneath|underneath|under)|(πανω|επανω|above)) (?:απο |σε |με )?(.+)$`);
const SWAP = /^(?:αλλαξε (?:τισ |τη )?(?:θεση|θεσεισ)|(?:αντιμεταθεσε|ανταλλαξε)(?: (?:τισ )?θεσεισ)?|(?:swap|switch|exchange)(?: (?:the )?(?:places|positions) of)?) (.+?) (?:και|με|and|with) (.+?)(?: (?:θεση|θεσεισ|μεταξυ τουσ|around|places))?$/;
const WAY = '(?:(?:προσ |στα |to the )?(?:(?:πιο|λιγο πιο) )?(?:(πανω|ψηλα|up|higher|upwards)|(κατω|χαμηλα|down|lower|downwards)|(αριστερα|left)|(δεξια|right)))', BIT = '(?:λιγο|λιγακι|ελαφρωσ|a (?:little )?(?:bit|little)|slightly)';
const NUDGE = [
  new RegExp(`^(?:${PUTS}|σπρωξε|τραβηξε|κουνησε|nudge|push|pull) (.+?) (${BIT} )?((?:προσ (?:τα )?)?(?:λιγο )?(?:πιο )?${WAY})( ${BIT})?$`),
  new RegExp(`^(?:${PUTS}|σπρωξε|τραβηξε|κουνησε|nudge|push|pull) (${BIT}) (.+?) ${WAY}$`),
];
const LIFT = new RegExp(`^(?:(ανεβασε|σηκωσε|ψηλωσε|raise|lift)|(κατεβασε|χαμηλωσε|lower))(?: ${BIT})? (.+?)(?: (?:προσ τα |πιο )?(?:πανω|κατω|ψηλα|χαμηλα|up|down))?(?: ${BIT})?$`);

/** «Βάλε το Υπέρ κάτω από το Κατά», "swap Pros and Cons", «κατέβασε λίγο το Υπέρ». `it`: the item just touched. */
export function moveRule(text: string, room: RoomState, it?: string): VoiceAction | null {
  const t = foldGreek(text).trim().replace(/[.!]+$/, '');
  if (t.split(/\s+/).length > 14) return null;
  const near = NEAR.exec(t), swap = near ? null : SWAP.exec(t);
  if (near) {
    const [a, b] = [itemSaid(near[1], room, it), itemSaid(near[5], room)];
    return a && b && a !== b ? { kind: 'move_element', elementId: a, near: b, side: near[2] ? 'beside' : near[3] ? 'under' : 'over' } : null;
  }
  if (swap) {
    const [a, b] = [itemSaid(swap[1], room), itemSaid(swap[2], room)];
    if (a && b && a !== b) return { kind: 'move_element', elementId: a, near: b, swap: true };
  }
  const lift = LIFT.exec(t);
  if (lift) {
    const a = itemSaid(lift[3], room, it);
    return a ? { kind: 'move_element', elementId: a, nudge: lift[1] ? 'up' : 'down' } : null;
  }
  const [one, two] = NUDGE.map((re) => re.exec(t));
  // Only «λίγο» or «πιο»: without them it is the place itself.
  const little = two ? true : Boolean(one && (one[2] || one[8] || /πιο|λιγο|higher|lower/.test(one[3])));
  const m = two ? [two[2], ...two.slice(3)] : one && little ? [one[1], ...one.slice(4, 8)] : null;
  const a = m && itemSaid(m[0]!, room, it);
  return m && a ? { kind: 'move_element', elementId: a, nudge: m[1] ? 'up' : m[2] ? 'down' : m[3] ? 'left' : 'right' } : null;
}

/** «Σβήσε όλα εκτός από το Υπέρ», "keep only Pros": the rest of the slide goes. */
export function keepOnly(text: string, room: RoomState, it?: string): VoiceAction | null {
  const t = foldGreek(text).trim().replace(/[.!]+$/, ''), kept = cardsHere(room).length ? undefined : (EXCEPT.exec(t) ?? KEEP_ONLY.exec(t))?.[1];
  const ids = kept?.split(/ (?:και|and) /).map((name) => itemSaid(name, room, it));
  return ids?.every(Boolean) ? { kind: 'clear_board', elementIds: ids as string[] } : null;
}

const SIGNS: Array<[RegExp, string, string?]> = [
  [/^(?:τικ|σωστο|σημαδι σωστου|check ?mark|tick(?: mark)?|check)$/, '✓', 'green'], [/^(?:χ|x|σταυρο|λαθοσ|cross)$/, '✗', 'red'],
  [/^(?:αστερακι|αστερι|αστερισκο|star|asterisk)$/, '★', 'orange'], [/^(?:ερωτηματικο|question mark)$/, '?'], [/^(?:θαυμαστικο|exclamation(?: mark| point))$/, '!'],
];
const SIGN = new RegExp(`^(?:βαλε|προσθεσε|σχεδιασε|κανε|put|add|draw|make)${ME} (?:ενα |εναν |μια |an? )(?:(\\S+) )??(τικ|σωστο|χ|x|σταυρο|λαθοσ|αστερακι|αστερι|αστερισκο|ερωτηματικο|θαυμαστικο|check ?mark|tick(?: mark)?|check|cross|star|asterisk|question mark|exclamation (?:mark|point)) (διπλα |μπροστα απο |μετα απο |next to |beside |in front of |after |by |on |to |σε |απο |(?=στ))(?:απο )?(.+)$`);

/** «Βάλε ένα τικ δίπλα στο Υπέρ», "put a question mark next to Cons". */
export function signBeside(text: string, room: RoomState, it?: string): VoiceAction | null {
  const m = SIGN.exec(foldGreek(text).trim().replace(/[.!]+$/, '')), near = m && itemSaid(m[4], room, it);
  if (!m || !near) return null;
  const sign = SIGNS.find(([re]) => re.test(m[2]))!, hue = m[1] ? COLOURS.find(([re]) => re.test(m[1]))?.[1] : sign[2];
  if (m[1] && !hue) return null;
  // The question mark of a Greek sentence is «;».
  const mark = ({ '✓': 'tick', '✗': 'cross', '?': 'question', '★': 'star' } as const)[sign[1]];
  if (mark && !m[1]) return { kind: 'mark_element', elementId: near, mark };
  return { kind: 'write_on_board', text: sign[1] === '?' && /[α-ω]/.test(m[2]) ? ';' : sign[1], near, side: 'beside', ...(hue ? { color: hue } : {}) };
}

const INTO = '(?:μεσα σε |σε |inside |in(?:to)? )(?:εναν? |an? )?';
const FRAME = '(?:πλαισιο|κουτι|κουτακι|κορνιζα|box|frame|rectangle)', RING = '(?:κυκλο|κυκλακι|circle|ring)';
/** Verb first, «βάλε τον τύπο σε κόκκινο πλαίσιο», «βάλε σε πλαίσιο τον τύπο», «βάλε πλαίσιο γύρω από τον τύπο». */
const put = (what: string) => [`^(?:βαλε|κλεισε|put|enclose|place) (?<on>.+?) ${INTO}(?:(?<hue>\\S+) )?${what}$`, `^(?:βαλε|κλεισε|put) ${INTO}(?:(?<hue>\\S+) )?${what} (?<on>.+)$`,
  `^(?:βαλε|κανε|σχεδιασε|put|draw|add|make)${ME} ${ONE}(?:(?<hue>\\S+) )?${what} (?:γυρω απο |σε |(?=στ(?:ο|ον|η|ην) )|(?:a?round|on|to) )(?<on>.+)$`];
const HOW: Array<[NonNullable<VoiceAction['style']>, string[]]> = [
  ['box', [...put(FRAME), `^(?:πλαισιωσε|box|frame) (?<on>.+?)(?: με (?<hue>\\S+)(?: χρωμα)?| in (?<hue2>\\S+))?$`]],
  ['circle', [...put(RING), `^(?:κυκλωσε|circle|ring) (?<on>.+?)(?: με (?<hue>\\S+)(?: χρωμα)?| in (?<hue2>\\S+))?$`]],
  ['strike', ['^(?:διαγραψε|σβησε) (?<on>.+?) με (?:μια )?γραμμη$', '^(?:cross|strike) (?<on>.+?) (?:out|through)$', '^(?:cross out|strike (?:out|through)) (?<on>.+)$']],
  ['underline', ['^(?:υπογραμμισε|underline) (?<on>.+?)(?: με (?<hue>\\S+)(?: χρωμα)?| in (?<hue2>\\S+))?$', '^(?:βαλε|τραβηξε|put|draw) (?:μια |a )?(?:(?<hue>\\S+) )?(?:γραμμη|line) (?:κατω απο|under(?:neath)?) (?<on>.+)$']],
  ['marker', ['^(?:μαρκαρε|μαρκαρισε|τονισε|επισημανε|highlight) (?<on>.+?)(?: με (?<hue>\\S+)(?: χρωμα)?| in (?<hue2>\\S+))?$']],
];
const MARKING = HOW.flatMap(([style, all]) => all.map((re) => [style, new RegExp(re, 'u')] as const)), HIDING = /^(?:κρυψε|καλυψε|σκεπασε|hide|cover(?: up)?)(?: (?:μου|μασ))? (.+)$/;
/** «Βάλε τον τύπο σε πλαίσιο», "circle the formula", «κρύψε τον ορισμό»: a mark on the one item of that name, or a cover. */
export function markNamed(text: string, room: RoomState, it?: string): VoiceAction | null {
  const t = plainSaid(text), hide = HIDING.exec(t)?.[1], all = elementsOf(room);
  const item = (name: string): string | undefined => {
    if (/(?:^| )(?:γραμμη|line)$/.test(name) || (cardsHere(room).length && /(?:γραφημα|παρασταση|διαγραμμα|σχημα|σχεδιο|εικονα|graph|chart|plot|diagram|drawing|figure|picture|image)$/.test(name))) return undefined;
    const one = itemSaid(name, room), touched = all.find((e) => e.id === it);
    // Two formulas, one of them just written or selected: that one.
    return one ?? (!touched ? undefined : itemSaid(name, { ...room, pages: room.pages.map((p) => (p.id === room.currentPageId ? { ...p, elements: [touched] } : p)) }));
  };
  if (hide) { const id = /^(?:το|τον|την?|the) /.test(hide) ? item(hide) : undefined; return id ? { kind: 'cover', elementId: id } : null; }
  for (const [style, re] of MARKING) {
    const g = re.exec(t)?.groups;
    if (!g) continue;
    const said = g.hue ?? g.hue2, hue = said && COLOURS.find(([c]) => c.test(said))?.[1], id = !said || hue ? item(g.on) : undefined;
    if (id) return { kind: 'highlight_element', elementId: id, style, ...(hue ? { color: hue } : {}) };
  }
  return null;
}

const UNMARK = /^(?:σβησε|βγαλε|αφαιρεσε|διαγραψε|remove|delete|erase|take off) (?:(?:τον|το|την?|τα|the) )(?:κυκλο|πλαισιο|κουτι|υπογραμμιση|γραμμη|μαρκαρισμα|σημαδι|σημαδια|circle|ring|box|frame|underline|line|highlight(?:ing)?|marks?) (?:γυρω απο|κατω απο|απο|around|under|from|off) (.+)$/;
/** «Βγάλε τον κύκλο από το Υπέρ», "remove the underline from Cons": only when it is marked. */
export function unmark(text: string, room: RoomState, it?: string): VoiceAction | null {
  const m = UNMARK.exec(foldGreek(text).trim().replace(/[.!]+$/, '')), id = m && itemSaid(m[1], room, it);
  return id && elementsOf(room).some((e) => (e.kind === 'shape' || e.kind === 'stroke') && e.markOf?.id === id) ? { kind: 'highlight_element', elementId: id, style: 'none' } : null;
}

const SHOW = /^(?:δειξε|εμφανισε|ξεσκεπασε|αποκαλυψε|φανερωσε|show|reveal|uncover)(?: (?:μου|μασ|me|us))? (.+)$/;
/** «Δείξε το Κατά», when something on the slide is covered. */
export function showIt(text: string, room: RoomState): VoiceAction | null {
  const m = elementsOf(room).some((e) => e.kind === 'shape' && e.cover) ? SHOW.exec(foldGreek(text).trim().replace(/[.!]+$/, '')) : null, id = m && itemSaid(m[1], room);
  return id ? { kind: 'uncover', elementId: id } : null;
}

const UPPER = [/^(?:γραψε|κανε|βαλε) (.+?) (?:με |σε )?(?:κεφαλαια|κεφαλαιο)(?: γραμματα)?$/, /^(?:make|put|write|turn) (.+?) (?:in(?:to)? )?(?:all )?(?:(?:capitals?|caps|upper ?case)(?: letters)?|capitali[sz]ed)$/, /^capitali[sz]e (.+)$/];
/** «Γράψε το Υπέρ με κεφαλαία», when «Υπέρ» is on the slide: that text, in capitals. */
export function upperCase(text: string, room: RoomState, it?: string): VoiceAction | null {
  const t = foldGreek(text).trim().replace(/[.!]+$/, ''), m = UPPER.map((re) => re.exec(t)).find(Boolean), id = m && itemSaid(m[1], room, it);
  const el = id && elementsOf(room).find((e): e is TextElement => e.id === id && e.kind === 'text');
  return el ? { kind: 'text_lines', elementId: el.id, how: 'capitals' } : null;
}

const NUMBER = /^(?:(?:αριθμησε|number) (?:(?:ολεσ |all )?(?:τισ γραμμεσ|τισ προτασεισ|τα κειμενα|the lines|the texts|the sentences|of the lines)|τα|ολα|τα ολα|them(?: all)?)|(?:βαλε|put|add) (?:αριθμουσ|νουμερα|numbers) (?:σε (?=ολ)|(?=στ)|μπροστα απο |on |to |in front of )(?:ολεσ |ολα |all )?(?:στισ |στα |τισ |τα |the |of the )?(?:γραμμεσ|κειμενα|προτασεισ|lines|texts|sentences))$/;
const BULLET = /^(?:βαλε|put|add) (?:κουκκιδεσ|κουκιδεσ|τελειεσ|bullets|bullet points) (?:σε (?=ολ)|(?=στ)|μπροστα απο |on |to |in front of )(?:ολεσ |ολα |all )?(?:στισ |στα |τισ |τα |the |of the )?(?:γραμμεσ|κειμενα|προτασεισ|lines|texts|sentences)$/;
/** «Αρίθμησε τις γραμμές», each of them a text of its own, one under the other. A larger one above them is their title. */
export function numberLines(text: string, room: RoomState): VoiceAction[] | null {
  const t = foldGreek(text).trim().replace(/[.!]+$/, ''), dots = BULLET.test(t);
  if (!dots && !NUMBER.test(t)) return null;
  const all = elementsOf(room).filter((e): e is TextElement => e.kind === 'text' && !e.boxColor && /[\p{L}\d]/u.test(e.text)).sort((a, b) => a.y - b.y), most = Math.max(...all.map((e) => e.fontSize));
  const lines = all.length > 2 && all.filter((e) => e.fontSize === most).length === 1 && all[0].fontSize === most ? all.slice(1) : all;
  if (lines.length < 2 || lines.length > 10 || lines.some((e) => /\n/.test(e.text) || Math.abs(e.x - lines[0].x) > 30 || /^\s*(?:\d+[.)]|•)/.test(e.text))) return null;
  return lines.map((e, i) => ({ kind: 'edit_element', elementId: e.id, text: `${dots ? '•' : `${i + 1}.`} ${e.text}` }));
}
