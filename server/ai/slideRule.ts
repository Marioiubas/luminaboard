import { textWithWord, wordPlaces } from '../../shared/boardWords';
import type { RoomState, VoiceAction } from '../../shared/types';
import { clean } from './exactWords';
import { foldGreek } from './voiceRulesEl';

/** The slides themselves (their order, their number, their name), and one word of what is written on them. */
const PLEASE = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you) )+/;
const SLIDE = '(?:διαφανει(?:α|ασ)|σελιδα(?:σ)?|slide|page)';
const ORDINALS: Array<[string, number]> = [['πρωτη(?:σ)?|1η|first|1st', 1], ['δευτερη(?:σ)?|2η|second|2nd', 2], ['τριτη(?:σ)?|3η|third|3rd', 3], ['τεταρτη(?:σ)?|4η|fourth|4th', 4], ['πεμπτη(?:σ)?|5η|fifth|5th', 5], ['εκτη(?:σ)?|6η|sixth|6th', 6], ['εβδομη|7η|seventh|7th', 7], ['ογδοη|8η|eighth|8th', 8], ['ενατη|9η|ninth|9th', 9], ['δεκατη|10η|tenth|10th', 10], ['τελευταια(?:σ)?|last', -1]];
const ORD = ORDINALS.map(([w]) => w).join('|');
const nth = (s?: string) => (!s ? undefined : /^\d+$/.test(s) ? Number(s) : ORDINALS.find(([w]) => new RegExp(`^(?:${w})$`).test(s))?.[1]);

const MOVE = '(?:μετακιν(?:ησε|ησεισ|ησετε)|πηγαινε|βαλ(?:ε|εισ|τε)|μεταφερ(?:ε|εισ|ετε)|φερε|κανε|ανεβασε|κατεβασε|move|put|place|bring|make)(?: (?:μου|μασ))?';
/** Which slide: «τη διαφάνεια 2», «τη δεύτερη διαφάνεια», «αυτή τη διαφάνεια», "slide 2", "this slide". */
const WHICH = (n: string) => `(?:(?:(?:αυτη(?:ν)? |this |the (?:current |open )?)?(?:την? )?(?:τρεχουσα |ανοιχτη )?${SLIDE}(?: (?:αυτη(?:ν)?|(?:αριθμο |νουμερο |number )?(?<${n}a>\\d+)))?)|(?:the |την? )(?<${n}b>${ORD}) ${SLIDE})`;
const OTHER = `(?:(?:την? |τησ |the |απο )?(?:${SLIDE} )?(?:(?:αριθμο |νουμερο |number )?(?<oa>\\d+)|(?<ob>${ORD}))(?: ${SLIDE})?)`;
const PLACE = `(?:(?<first>(?:στην |to the |at the )?(?:αρχη|πρωτη|beginning|start|front|first|top)(?: (?:θεση|place|position|του μαθηματοσ))?)|(?<last>(?:στο |to the |at the )?(?:τελοσ|τελευταια|end|last|back)(?: (?:place|position|του μαθηματοσ))?)|(?<after>μετα(?: απο)?|αμεσωσ μετα|after|behind|πισω απο) ${OTHER}|(?<before>πριν(?: απο)?|μπροστα απο|before|in front of) ${OTHER.replace(/<o/g, '<p')}|(?:στη )?(?:θεση |to position |position |to place |to )(?:αριθμο |number )?(?<at>\\d+)|(?<earlier>(?:μια |μια θεση |one |one place )?(?:πιο )?(?:μπροστα|πανω|πριν|αριστερα|νωριτερα|earlier|up|left|forward)(?: (?:μια θεση|by one|one))?)|(?<later>(?:μια |μια θεση |one |one place )?(?:πιο )?(?:πισω|κατω|μετα|δεξια|αργοτερα|later|down|right|back)(?: (?:μια θεση|by one|one))?))`;
const MOVES = [new RegExp(`^${MOVE} ${WHICH('w')}(?: να ειναι| να γινει| as| so it is)? ${PLACE}$`, 'u'), new RegExp(`^(?:make|κανε) (?:this|αυτη(?:ν)?|την) (?:the |την )?(?:(?<first>πρωτη|first)|(?<last>τελευταια|last)) ${SLIDE}$`, 'u'), new RegExp(`^(?:make|κανε) (?:this |αυτη(?:ν)? )?(?:την? )?${SLIDE} (?:the |την )?(?:(?<first>πρωτη|first)|(?<last>τελευταια|last))(?: one| ${SLIDE})?$`, 'u')];

function moveSlide(t: string): VoiceAction | null {
  for (const re of MOVES) {
    const g = re.exec(t)?.groups;
    if (!g) continue;
    const slide = nth(g.wa ?? g.wb), from = slide === undefined ? {} : { slideNumber: slide }, other = nth(g.oa ?? g.ob ?? g.pa ?? g.pb);
    if (g.after || g.before) return other === undefined ? null : { kind: 'move_slide', ...from, place: g.after ? 'after' : 'before', toSlide: other };
    if (g.at) return { kind: 'move_slide', ...from, place: 'at', toSlide: Number(g.at) };
    // «Πήγαινε τη διαφάνεια πίσω» with no number may only mean: one slide back.
    if ((g.earlier || g.later) && /^πηγαινε/.test(t)) return null;
    return { kind: 'move_slide', ...from, place: g.first ? 'first' : g.last ? 'last' : g.earlier ? 'earlier' : 'later' };
  }
  return null;
}

/** «Πήγαινε στη διαφάνεια με τα κλάσματα»: by its name, when it fits one slide only. */
const OPEN_NAMED = /^(?:πηγαινε(?: (?:με|μασ))?|παμε|ανοιξε|δειξε(?: μου| μασ)?|επιστρεψε|γυρνα|go(?: back)?|open|show(?: me)?|jump|switch)(?: (?:στη|στην|τη|την|to))?(?: the)? (?:διαφανεια|σελιδα|slide|page)(?: (?:με τιτλο|με ονομα|που λεει|για|με|called|named|titled|about|with|on))? (?:(?:το|τα|τη|την|τον|τουσ|τισ|the) )?(.+)$/u;
function openNamed(t: string, room: RoomState): VoiceAction | null {
  const said = OPEN_NAMED.exec(t)?.[1].replace(/[«»"“”]/g, '').trim();
  if (!said || said.length < 3 || /\d|^(?:πρωτη|τελευταια|επομενη|προηγουμενη|first|last|next|previous)$/.test(said)) return null;
  const at = (test: (title: string) => boolean) => room.pages.flatMap((p, i) => (test(clean(p.title ?? '')) ? [i + 1] : []));
  const same = at((x) => x === said), has = same.length ? same : at((x) => wordPlaces(x, said).length > 0);
  return has.length === 1 ? { kind: 'go_to_slide', slideNumber: has[0] } : null;
}

const HOW_MANY = /^(?:ποσεσ (?:διαφανειεσ|σελιδεσ) (?:εχω|εχουμε|εχει(?: το μαθημα)?|υπαρχουν|ειναι)|how many (?:slides|pages)(?: (?:do (?:i|we) have|are there|have (?:i|we) got))?(?: in this lesson)?)$/;
const WHERE = /^(?:σε ποια (?:διαφανεια|σελιδα) (?:ειμαστε|ειμαι|βρισκομαστε)|ποια (?:διαφανεια|σελιδα) (?:ειναι (?:αυτη|ανοιχτη)|βλεπουμε)|(?:what|which) (?:slide|page) (?:are we on|am i on|is this|is open))$/;
const RENAME = /^(?:(?:μετονομασε|ονομασε)(?: (?:μου|μασ))?|(?:αλλαξε|βαλε) (?:τον τιτλο|το ονομα) (?:σε|στη|στην|τησ)|(?:δωσε|βαλε) (?:τιτλο|ονομα) (?:σε|στη|στην)|rename|name|call|change the (?:title|name) of)(?: αυτη(?:ν)?| this| the)?(?: την?)? (?:διαφανεια(?:σ)?|σελιδα(?:σ)?|slide|page)(?: αυτη(?:ν)?)?(?: (\d+))?(?: (?:σε|as|to|με ονομα|με τιτλο))? (?=\S)/;

// ---------------------------------------------------------------- one word

const COLORS: Array<[RegExp, string]> = [[/^(?:κοκκιν\S*|red)$/, 'red'], [/^(?:μπλε|γαλαζι\S*|blue)$/, 'blue'], [/^(?:πρασιν\S*|green)$/, 'green'], [/^(?:πορτοκαλ\S*|orange)$/, 'orange'], [/^(?:μωβ|μοβ|purple)$/, 'purple'], [/^(?:καφε|brown)$/, 'brown'], [/^(?:μαυρ\S*|black)$/, 'black']];
const COLOR = '(?:\\s+(?:με|σε|in|with)\\s+(?:χρωμα\\s+|a\\s+)?(\\p{L}+)(?:\\s+(?:χρωμα|μαρκαδορο|colou?r|pen|marker))?)?';
const WORD = '(?:(?:την?\\s+|τισ\\s+|the\\s+)?(?:λεξη|λεξεισ|φραση|ορο|word|words|phrase|term)\\s+[«"“\']?(.+?)[»"”\']?|(?:το\\s+|την?\\s+|the\\s+)?[«"“](.+?)[»"”])';
const MARKS: Array<[NonNullable<VoiceAction['style']>, string]> = [
  ['underline', `(?:υπογραμμισ(?:ε|εισ|τε)|βαλε\\s+(?:μια\\s+)?γραμμη\\s+κατω\\s+απο|underline)`], ['circle', `(?:κυκλωσ(?:ε|εισ|τε)|βαλε\\s+(?:σε\\s+(?:εναν?\\s+)?κυκλο|(?:εναν?\\s+)?κυκλο\\s+(?:γυρω\\s+απο|σε|στη|στην))|circle|(?:put|draw)\\s+a\\s+(?:circle|ring)\\s+around)`],
  ['box', `(?:πλαισιωσ(?:ε|εισ|τε)|βαλε\\s+(?:σε\\s+(?:ενα\\s+)?πλαισιο|(?:ενα\\s+)?πλαισιο\\s+(?:γυρω\\s+απο|σε|στη|στην))|box|frame|(?:put|draw)\\s+a\\s+(?:box|frame)\\s+around)`], ['strike', `(?:διαγραψ(?:ε|εισ|τε)\\s+με\\s+(?:μια\\s+)?γραμμη|cross\\s+out|strike\\s+(?:out|through))`],
  ['marker', `(?:μαρκαρ(?:ε|εισ|ετε|ισε|ισεισ|ιστε)|επισημαν(?:ε|εισ|ετε)|τονισ(?:ε|εισ|τε)|χρωματισ(?:ε|εισ|τε)|highlight|mark)`],
];
export function wordRule(raw: string, room: Pick<RoomState, 'pages' | 'currentPageId'>, selected: string[] = []): VoiceAction | null {
  const said = raw.trim().replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, '').replace(/[.!;?\s]+$/, ''), folded = foldGreek(said);
  if (folded.length !== said.length) return null;
  for (const [style, verb] of MARKS) {
    const m = new RegExp(`^${verb}\\s+${WORD}${COLOR}$`, 'du').exec(folded) as (RegExpExecArray & { indices: Array<[number, number] | undefined> }) | null;
    if (!m) continue;
    const color = m[3] && COLORS.find(([re]) => re.test(m[3]))?.[1];
    // «Τη λέξη όριο με δύο γραμμές»: more than a colour is said.
    if (m[3] && !color) return null;
    const [from, to] = (m.indices[1] ?? m.indices[2])!, word = said.slice(from, to).trim(), page = room.pages.find((p) => p.id === room.currentPageId);
    if (!word || word.split(/\s+/).length > 6) return null;
    const el = page && textWithWord(page.elements, word, selected);
    // In a formula or a drawing, or not there at all: the AI sees the whole slide.
    return el ? { kind: 'highlight_element', elementId: el.id, text: word, style, ...(color ? { color } : {}) } : null;
  }
  return null;
}

export function slideRule(raw: string, room: RoomState): VoiceAction | null {
  const t = clean(raw).replace(PLEASE, ''), el = room.language !== 'en';
  const moved = moveSlide(t);
  if (moved) return moved;
  const named = openNamed(t, room);
  if (named) return named;
  const n = room.pages.length, at = room.pages.findIndex((p) => p.id === room.currentPageId);
  if (HOW_MANY.test(t)) return { kind: 'answer', reply: el ? `Το μάθημα έχει ${n} ${n === 1 ? 'διαφάνεια' : 'διαφάνειες'}. Είναι ανοιχτή η ${at + 1}η.` : `The lesson has ${n} ${n === 1 ? 'slide' : 'slides'}. Slide ${at + 1} is open.` };
  if (WHERE.test(t) && at >= 0) return { kind: 'answer', reply: el ? `Στη διαφάνεια ${at + 1} από ${n}: «${room.pages[at].title}».` : `On slide ${at + 1} of ${n}: “${room.pages[at].title}”.` };
  const said = raw.trim().replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, '').replace(/[.!;?\s]+$/, ''), folded = foldGreek(said), name = folded.length === said.length ? RENAME.exec(folded) : null;
  const title = name && said.slice(name[0].length).replace(/^[«"“']|[»"”']$/g, '').trim();
  return title && title.length <= 80 && !/^(?:κατι|something|αλλο)/.test(foldGreek(title)) ? { kind: 'rename_slide', title: title.charAt(0).toUpperCase() + title.slice(1), ...(name[1] ? { slideNumber: Number(name[1]) } : {}) } : null;
}
