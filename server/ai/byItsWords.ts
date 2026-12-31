import type { RoomState, TextElement, VoiceAction } from '../../shared/types';
import { cardsHere, describeCard } from './cardRule';
import { itemCalled, namedItem, type NamedItem } from './itemRule';
import { wordRule } from './slideRule';
import { foldGreek } from './voiceRulesEl';

/**
 * «Κύκλωσε το Υπέρ», "make Pros green", «βάλε ένα βέλος από το Υπέρ στο Κατά»: a short text of the slide called by its
 * own words, without «τη λέξη» or «το κείμενο» before them. All of its words, and one text only that has them.
 */
export const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Two texts that say the same cannot be told apart by their words. */
export function shortTexts(room: Pick<RoomState, 'pages' | 'currentPageId'>): Array<{ item: TextElement; words: string }> {
  const elements = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
  const all = elements.flatMap((e) => (e.kind === 'text' ? [{ item: e, words: foldGreek(e.text).replace(/^[\s•\-–—*«"“]+|[\s.,;:!?»"”]+$/g, '').replace(/\s+/g, ' ') }] : []));
  return all.filter((x) => /\p{L}{2}/u.test(x.words) && x.words.split(' ').length < 6 && all.filter((y) => y.words === x.words).length === 1).sort((a, b) => b.words.length - a.words.length);
}

const ARTICLE = '(?:(?:το|τον|την?|τα|τουσ|τισ|τη|the)\\s+)?';
/** The one mention, with its article: where it begins, where it ends. */
function mention(folded: string, room: RoomState): { item: TextElement; from: number; to: number; words: [number, number] } | null {
  for (const { item, words } of shortTexts(room)) {
    const at = [...folded.matchAll(new RegExp(`(?<![\\p{L}\\d])(${ARTICLE}[«"“]?)(${esc(words)})(?![\\p{L}\\d])[»"”]?`, 'gu'))];
    if (at.length > 1) return null;
    if (at.length) return { item, from: at[0].index, to: at[0].index + at[0][0].length, words: [at[0].index + at[0][1].length, at[0].index + at[0][1].length + words.length] };
  }
  return null;
}

const CONNECT = [
  /^(?:(?:βαλε|σχεδιασε|τραβηξε|κανε|φτιαξε|draw|put|add|make)(?: (?:μου|μασ|me|us))? )(?:ενα |an? )?(?:βελοσ|βελακι|arrow) (?:απο|from) (.+?) (?:μεχρι|προσ|ωσ|σε|(?=στ)|to(?:wards)?) ?(.+)$/u,
  /^(?:(?:βαλε|σχεδιασε|τραβηξε|κανε|φτιαξε|draw|put|add|make)(?: (?:μου|μασ|me|us))? )(?:ενα |an? )?(?:βελοσ|βελακι|arrow) (?:αναμεσα σε|(?:αναμεσα )(?=στ)|μεταξυ|between) ?(.+?) (?:και|and) (.+)$/u,
  /^(?:ενωσε|συνδεσε|connect|link|join) (.+?) (?:με|και|with|to|and) (.+?)(?: (?:με ενα (?:βελοσ|βελακι)|(?:με|with) an? arrow))?$/u,
];
/** An arrow from one item to another, each of them there once. */
export function connectRule(text: string, room: RoomState): VoiceAction | null {
  const said = foldGreek(text).replace(/[.!;?]+$/, '').trim(), elements = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
  const one = (name: string) => {
    const plain = name.replace(/[«»"“”]/g, '').replace(/^στ(?=ο |ον |η |ην |α )/, 'τ').replace(/^(?:το|τον|την?|τα|του|τησ|the)\s+(?:(?:λεξη|κειμενο|word|text)\s+)?/, '').trim();
    return shortTexts(room).find((x) => x.words === plain)?.item.id ?? itemCalled(plain, elements)?.id;
  };
  for (const re of CONNECT) {
    const m = re.exec(said);
    if (!m) continue;
    const [a, b] = [one(m[1]), one(m[2])];
    return a && b && a !== b ? { kind: 'connect_elements', elementId: a, toElementId: b } : null;
  }
  return null;
}

/** The mark or the new words for that text, or the item with the sentence said with «το κείμενο» in place of its name. */
export function byItsWords(text: string, room: RoomState): { action: VoiceAction } | { item: NamedItem } | null {
  const said = text.trim().replace(/^rename(?= )/i, 'change').replace(/^μετονόμασε(?= )/iu, 'άλλαξε'), folded = foldGreek(said);
  if (folded.length !== said.length || said.split(/\s+/).length > 12) return null;
  const at = mention(folded, room);
  if (!at) return null;
  // «Σβήσε τη λέξη Υπέρ», when that is all it says.
  if (at.item && /^(?:σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|erase|remove) (?:τη|την|the) (?:λεξη|word) $/.test(folded.slice(0, at.from)) && !folded.slice(at.to).trim()) return { action: { kind: 'delete_element', elementId: at.item.id } };
  if (/(?:λεξη|λεξεισ|φραση|ορο|κειμενο|τιτλο|αυτοκολλητο|words?|phrase|text|title|note|slide|διαφανεια)\s+$/.test(folded.slice(0, at.from))) return null;
  const page = room.pages.find((p) => p.id === room.currentPageId)!, name = folded.slice(...at.words);
  // A drawing or an experiment of the same name is on the slide too, or the name is that of a shape there.
  if (page.elements.some((e) => e.kind === 'diagram' && foldGreek(e.spec.title ?? '').includes(name)) || itemCalled(name, page.elements) || cardsHere(room).some((c) => foldGreek(describeCard(c, room)).includes(name))) return null;
  const el = /[α-ω]/.test(folded);
  const as = (what: string) => `${said.slice(0, at.from)}${what}${said.slice(at.to)}`;
  // «Βάλε το Υπέρ σε πλαίσιο», "put Pros in a circle".
  const around = /^(?:βαλε|put) $/.test(folded.slice(0, at.from)) ? /^ (?:σε|μεσα σε|in|inside) (?:εναν?|an?)? ?(?:(πλαισιο|κουτι|box|frame)|κυκλο|circle)[.!]?$/.exec(folded.slice(at.to)) : null;
  if (around) return { action: { kind: 'highlight_element', elementId: at.item.id, style: around[1] ? 'box' : 'circle' } };
  const item = namedItem(as(el ? 'το κείμενο' : 'the text'), { ...room, pages: room.pages.map((p) => (p === page ? { ...p, elements: [{ ...at.item, boxColor: undefined }] } : p)) });
  if (item?.id) return { item };
  const marked = wordRule(as(`${el ? 'τη λέξη' : 'the word'} ${said.slice(...at.words)}`), room, [at.item.id]);
  return marked && (marked.elementId === at.item.id || marked.kind === 'cover') ? { action: marked } : null;
}

const MARK_IT: Array<[NonNullable<VoiceAction['style']>, RegExp]> = [
  ['underline', /^(?:υπογραμμισε ?το|υπογραμμισ(?:εισ|τε) το|underline (?:it|this|that))$/],
  ['circle', /^(?:κυκλωσε ?το|βαλε ?το σε (?:εναν? )?κυκλο|(?:βαλε|κανε) (?:εναν? )?κυκλο γυρω του|circle (?:it|this|that)|(?:put|draw) a (?:circle|ring) around (?:it|this|that)|put (?:it|this|that) in a circle)$/],
  ['box', /^(?:πλαισιωσε ?το|βαλε ?το σε (?:ενα )?πλαισιο|(?:βαλε|κανε) (?:ενα )?πλαισιο γυρω του|(?:box|frame) (?:it|this|that)|(?:put|draw) a (?:box|frame) around (?:it|this|that)|put (?:it|this|that) in a (?:box|frame))$/],
  ['marker', /^(?:μαρκαρ(?:ε|ισε) ?το|τονισε ?το|επισημανε ?το|highlight (?:it|this|that))$/],
  ['strike', /^(?:διαγραψε ?το με (?:μια )?γραμμη|cross (?:it|this|that) out|strike (?:it|this|that) (?:out|through))$/],
];
const RETEXT_IT = /^(?:(?:αλλαξε|διορθωσε) ?το σε|(?:change|correct) (?:it|this|that) to) (?=\S)/;
/** «Κύκλωσέ το», "underline it", «άλλαξέ το σε Πλεονεκτήματα»: the item just touched. */
export function markIt(text: string, item: { id: string; kind: string; text?: string } | undefined): VoiceAction | null {
  if (!item) return null;
  const said = text.trim().replace(/[.!]+$/, ''), folded = foldGreek(said), style = MARK_IT.find(([, re]) => re.test(folded))?.[0];
  if (style) return { kind: 'highlight_element', elementId: item.id, style };
  const m = folded.length === said.length && item.kind === 'text' && (item.text ?? '').trim().split(/\s+/).length < 6 ? RETEXT_IT.exec(folded) : null, words = m ? said.slice(m[0].length).replace(/^[«"“]|[»"”]$/g, '').trim() : '';
  // A colour, a size, a language, or something still to be worked out: not the new words.
  if (!words || words.split(/\s+/).length > 6 || /^(?:κοκκιν|μπλε|πρασιν|μαυρ|πορτοκαλ|μωβ|γαλαζ|κιτριν|καφε|κατι|αλλο|ενα|εναν|μια|τιτλο|κεφαλαια|μικρα|πεζα|εντονα|πλαγια|λιστα|κουκκιδεσ|αγγλικ|ελληνικ|γαλλικ|γερμανικ|αυτοκολλητο|πιο|μεγαλ|μικρ)|^(?:red|blue|green|black|orange|purple|yellow|brown|gr[ae]y|white|something|an?|the|title|heading|capitals?|upper|lower|bold|italics?|bullets?|english|greek|french|german|bigger|smaller|larger|big|small|large|sticky)(?: |$)/.test(foldGreek(words))) return null;
  return { kind: 'edit_element', elementId: item.id, text: words[0].toUpperCase() + words.slice(1) };
}

/** «Βάλε τίτλο Κύματα», "add a title Waves": written as a title, without «που λέει». */
export function titleSaid(text: string, room: RoomState): VoiceAction | null {
  const said = text.trim().replace(/[.!]+$/, ''), folded = foldGreek(said);
  const m = /^(?:βαλε|προσθεσε|add|put)(?: (?:μου|μασ|me|us))? (?:(?:εναν?|τον|an?|the) )?(?:τιτλο|επικεφαλιδα|title|heading)(?::| (?:που λεει|με τη λεξη|that says|saying))? *[:«"“]? *(?=\S)/.exec(folded);
  const words = m && folded.length === said.length ? said.slice(m[0].length).replace(/[»"”]+$/, '').trim() : '', w = foldGreek(words);
  if (!words || words.split(/\s+/).length > 7 || !/\p{L}{2}/u.test(w) || /^(?:σε|στ(?:ο|ον|η|ην|α|ουσ|ισ)|για|απο|με|του|τησ|των|που|πανω|κατω|αριστερα|δεξια|εδω|και|αυτ\S*|κατι|slides?|page|to|for|at|on|in|of|with|from|about|here|above|below|that|and|it|this|something|bar)(?: |$)/.test(w)) return null;
  // "The" title, on a slide that has one: perhaps new words for that one.
  if (/^\S+ (?:(?:μου|μασ|me|us) )?(?:τον|the) /.test(folded) && itemCalled(/[α-ω]/.test(m![0]) ? 'τιτλο' : 'title', room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [])) return null;
  // With a place, a colour or another request after it: read as those are.
  if (/(?:^| )(?:πανω|κατω|αριστερα|δεξια|διπλα|στη μεση|στο κεντρο|με (?:κοκκιν|μπλε|πρασιν|μαυρ|κεφαλαια|μεγαλα)\S*|at the|on the|in (?:red|blue|green|black|orange|purple|capitals|the)|next to|και (?:γραψε|σχεδιασε|βαλε|κανε|υπογραμμισε)|and (?:write|draw|put|make|underline|add))(?: |$)/.test(w)) return null;
  return { kind: 'write_on_board', text: words[0].toUpperCase() + words.slice(1), size: 'large', position: 'top' };
}
