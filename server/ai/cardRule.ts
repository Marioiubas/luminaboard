import { bookKeyOf } from '../../shared/books/widget';
import { findLab, labById } from '../../shared/lab/catalog';
import { cardLab } from './cardTitle';
import { labIdOf } from '../../shared/lab/widget';
import type { PinnedWidget, RoomState, VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';
import { plainSaid } from './labRules';
import { toolSaid } from './quickAnswers';

/**
 * The cards that lie on a slide: an experiment, a page of the book, a quiz, a calculator. They are not
 * writing, so «σβήσε το πείραμα», «κάνε το πείραμα πιο μεγάλο», «σβήσ' τα όλα εκτός από το πείραμα» and
 * "move the book to the left" are understood here, without the AI, whenever the card named is there.
 */

export const cardsHere = (room: Pick<RoomState, 'pinnedWidgets' | 'currentPageId'>): PinnedWidget[] => (room.pinnedWidgets ?? []).filter((w) => w.pageId === room.currentPageId);

const LAB = /^(?:πειραμα(?:τοσ)?|προσομοιωση|εργαστηριο|experiment|simulation|lab)$/;
const LABS = /^(?:πειραματα|προσομοιωσεισ|experiments|simulations|labs)$/;
const BOOK = /^(?:(?:σελιδα|pages?) (?:του|απο το|of the|from the) )?(?:(?:σχολικου?|school) )?(?:βιβλιου?|(?:text)?book)(?: (?:σελιδα|page))?$/;
const QUIZ = /^(?:κουιζ|τεστ|quiz|test)$/;
const ACTIVITY = /^(?:δραστηριοτητα|activity)$/;
const ALL = /^(?:καρτεσ|παραθυρα|cards|windows)$/;
const ONE = /^(?:καρτα|παραθυρο|card|window)$/;

const ART = '(?:τον |την |τη |το |του |τησ |τα |τισ |αυτο το |αυτη την? |the |this |that |my )?';
const EVERY = /^(?:ολα (?:τα |αυτα τα )?|ολεσ (?:τισ )?|και τα (?:δυο|2) |all (?:of )?(?:the |these )?|both (?:of )?(?:the )?|every )/;

/** The cards some words mean, or null when they name something else. */
export function cardsNamed(words: string, room: RoomState, labTitle?: string): PinnedWidget[] | null {
  const here = cardsHere(room);
  if (!here.length) return null;
  const every = EVERY.test(words);
  const name = words.replace(EVERY, '').replace(new RegExp(`^${ART}`), '').replace(/ (?:εδω|here)$/, '').trim();
  if (!name) return null;
  const labs = here.filter((w) => labIdOf(w.widgetKind));
  const some = (list: PinnedWidget[]) => (list.length ? list : null);
  /** One of several: the one the teacher last touched, else the newest. */
  const one = (list: PinnedWidget[]) => {
    const touched = labTitle && list.find((w) => { if (w.id === labTitle) return true; const info = labById(labIdOf(w.widgetKind) ?? ''); return info && (info.title.el === labTitle || info.title.en === labTitle); });
    return list.length ? [touched || list[list.length - 1]] : null;
  };
  if (LABS.test(name) || (every && LAB.test(name))) return some(labs);
  if (LAB.test(name)) return one(labs);
  if (BOOK.test(name)) return some(here.filter((w) => bookKeyOf(w.widgetKind)));
  if (ALL.test(name)) return here;
  if (ONE.test(name)) return here.length === 1 ? here : null;
  const activities = here.filter((w) => !w.widgetKind || w.widgetKind === 'artifact');
  if (QUIZ.test(name)) return one(activities.filter((w) => room.artifacts.find((a) => a.id === w.artifactId)?.kind === 'quiz'));
  if (ACTIVITY.test(name)) return one(activities);
  const tool = toolSaid(name);
  if (tool) return some(here.filter((w) => w.widgetKind === tool));
  // «το πείραμα του εκκρεμούς», «το εκκρεμές»: by its own name, when a drawing cannot be meant instead.
  const [, said, called] = /^(πειραμα |προσομοιωση |experiment |simulation )?(?:(?:του|τησ|των|με|για|of|with|about|on) )?(?:τον |την |τη |το |τισ |τα |the )?(.+?)(?: (?:experiment|simulation|lab))?$/.exec(name) ?? [];
  const lab = called && called.split(' ').length <= 4 ? findLab(called) : null;
  const sure = Boolean(said) || / (?:experiment|simulation|lab)$/.test(name);
  if (!lab || (!sure && room.pages.find((p) => p.id === room.currentPageId)?.elements.some((e) => e.kind === 'diagram' || (e.kind === 'text' && lab.words.test(foldGreek(e.text)))))) return null;
  return one(labs.filter((w) => labIdOf(w.widgetKind) === lab.id));
}

const OFF = '(?:κλεισε|βγαλε|αφαιρεσε|σβησε|διαγραψε|διεγραψε|εξαφανισε|κρυψε|μαζεψε|πεταξε|παρε|καθαρισε|close|remove|delete|erase|hide|clear|dismiss|put away|take away|take off|throw away|throw out|get rid of|πετα)';
const FROM = '(?: (?:απο (?:τον πινακα|τη διαφανεια|την διαφανεια|εδω|εκει|τη μεση)|(?:from|off) (?:the (?:board|slide|whiteboard|screen)|here)))?';
const REMOVE = new RegExp(`^${OFF}(?: (?:μου|μασ))? (.+?)${FROM}$`);
const EVERYTHING = '(?:(?:τα )?ολα|τα παντα|(?:ολο )?τον πινακα|(?:ολη )?τη(?:ν)? διαφανεια|everything|it all|(?:the |this )?(?:whole )?(?:board|slide|whiteboard))';
export const EXCEPT = new RegExp(`^(?:σβησε|καθαρισε|αδειασε|βγαλε|διαγραψε|αφαιρεσε|clear|clean|wipe|erase|delete|remove) ${EVERYTHING}(?: (?:απο|from|on|off) (?:τον πινακα|τη διαφανεια|the (?:board|slide)))? (?:εκτοσ (?:απο )?|πλην |χωρισ |αλλα (?:οχι |(?:να )?(?:ασε|αφησε|κρατα|κρατησε|μεινει|μην? \\S+) )|και (?:ασε|αφησε|κρατα|κρατησε) |except(?: for)? |apart from |but (?:not |keep |leave )?|and (?:keep|leave) )(?:μονο |only |just )?(.+?)(?: (?:alone|there|εκει|οπωσ ειναι))?$`);
export const KEEP_ONLY = /^(?:κρατα|κρατησε|ασε|αφησε|keep|leave) (?:μονο|only|just) (.+?)(?: (?:στον πινακα|εδω|on the board|here))?$/;
/** Everything written or drawn, and only that. */
const WRITING = /^(?:σβησε|καθαρισε|διαγραψε|αφαιρεσε|clear|clean|wipe|erase|delete|remove) (?:(?:μονο|only|just) )?(?:(?:ολα )?(?:τα γραμμενα|τα γραμματα|τα κειμενα και τα σχεδια|οσα (?:γραψαμε|εγραψα|εχω γραψει|ειναι γραμμενα)|οτι (?:γραψαμε|εγραψα|εχω γραψει|ειναι γραμμενο)|ο τι (?:γραψαμε|εγραψα|εχω γραψει))|(?:all )?(?:of )?(?:the )?(?:writing|what (?:i|we) wrote|everything (?:i|we) wrote))(?: (?:απο|from|off) (?:τον πινακα|the board))?$/;

const SIZE: Array<[RegExp, NonNullable<VoiceAction['size']>]> = [
  [/^(?:μεγαλωσε|μεγεθυνε|enlarge|expand|grow)(?: λιγο)? (.+?)(?: λιγο| (?:ακομα|κι αλλο|και αλλο|a (?:bit|little)))?$/, 'bigger'],
  [/^(?:μικρυνε|μικραινε|shrink)(?: λιγο)? (.+?)(?: λιγο| (?:ακομα|κι αλλο|και αλλο|a (?:bit|little)))?$/, 'smaller'],
  [/^(?:κανε|make|scale)(?: λιγο)? (.+?) (?:(?:λιγο |πολυ |a (?:bit|little) |much |even )?(?:πιο )?(?:μεγαλυτερ[οηα]|μεγαλ[οηα]|bigger|larger)|up)$/, 'bigger'],
  [/^(?:κανε|make|scale)(?: λιγο)? (.+?) (?:(?:λιγο |πολυ |a (?:bit|little) |much |even )?(?:πιο )?(?:μικροτερ[οηα]|μικρ[οηα]|smaller)|down)$/, 'smaller'],
];
const TO_PLACE = '(?:πιο )?(?:στα |στο |στη |στην |προσ τα |to the |on the |at the |in the |into the |in |to |over )?((?:κατω|πανω|top|upper|bottom|lower)?(?: (?:στα |στο |προσ τα |και )?)?(?:δεξια|αριστερα|κεντρο|μεση|left|right|cent(?:er|re)|middle|πανω|κατω|top|bottom|up|down)(?: (?:πανω|κατω|γωνια|μερια|μεροσ|side|corner|half))*)';
const MOVE = new RegExp(`^(?:μετακινησε|μεταφερε|πηγαινε|παρε|τραβα|σπρωξε|στειλε|βαλε|κανε|φερε|move|put|send|drag|place|shift|push|bring) (.+?) ${TO_PLACE}$`);
function placeOf(words: string): VoiceAction['position'] | null {
  const has = (re: RegExp) => re.test(words);
  const v = has(/πανω|top|upper|\bup\b/) ? 'top' : has(/κατω|bottom|lower|down/) ? 'bottom' : '', h = has(/δεξια|right/) ? 'right' : has(/αριστερα|left/) ? 'left' : '';
  return ((v && h ? `${v}-${h}` : v || h || (has(/κεντρο|μεση|cent|middle/) ? 'center' : '')) || null) as VoiceAction['position'] | null;
}

/** «Πήγαινέ το δεξιά», "move it to the bottom left": where, when only a pronoun says what. */
export function placeOfIt(said: string): VoiceAction['position'] | null {
  const m = MOVE.exec(plainSaid(said));
  return m && /^(?:το|τη|την|τον|αυτο|αυτη|αυτην|αυτον|it|this|that)(?: λιγο| a (?:bit|little))?$/.test(m[1]) ? placeOf(m[2]) : null;
}

/** After it was closed: the same experiment with the settings it had. */
const BRING_BACK = /^(?:(?:φερε|βαλε|ανοιξε|δειξε|εμφανισε)(?: (?:μου|μασ))? (?:(?:πισω|ξανα|παλι) (?:το |την )?(?:πειραμα|προσομοιωση)|(?:το |την )?(?:πειραμα|προσομοιωση) (?:πισω|ξανα|παλι))|ξαναφερε(?: μασ| μου)? (?:το |την )?(?:πειραμα|προσομοιωση)|(?:bring|put|get) (?:back )?the (?:experiment|simulation)(?: back(?: up)?| again)|bring back the (?:experiment|simulation)|(?:show|open) the (?:experiment|simulation) again)$/;

/** «Κράτα τις σημειώσεις και πέτα το πείραμα»: what stays is said for safety, what goes is the command. */
const KEEP_AND = new RegExp(`^(?:κρατα|κρατησε|ασε|αφησε|keep|leave) (?!(?:μονο|only|just) ).+? (?:και|αλλα|and|but) (?=(?:${OFF}|take|throw) )`);
const TAKE_OFF = /^(?:take|throw) (.+?) (?:off|away|out)(?: (?:the |this )?(?:board|slide|whiteboard|screen))?$/;
const GOES = new RegExp(`(?:^|\\s)(?:(?!παρε )${OFF}|take|throw)(?: (?:μου|μασ))? ${ART}(?:(πειραμα(?:τα)?|προσομοιωση|experiments?|simulations?)|(βιβλιο|σελιδα του βιβλιου|(?:text)?book))(?![\\p{L}])`, 'u');

/** «Δεν υπάρχει πείραμα σε αυτή τη διαφάνεια», and where there is one. */
export function noneHere(is: (w: PinnedWidget) => boolean, lab: boolean, room: RoomState): VoiceAction {
  const el = room.language !== 'en';
  const there = room.pages.findIndex((p) => (room.pinnedWidgets ?? []).some((w) => w.pageId === p.id && is(w))) + 1;
  const none = lab ? (el ? 'Δεν υπάρχει πείραμα σε αυτή τη διαφάνεια.' : 'There is no experiment on this slide.') : el ? 'Δεν υπάρχει σελίδα του βιβλίου σε αυτή τη διαφάνεια.' : 'There is no page of the book on this slide.';
  return { kind: 'none', reply: there ? `${none} ${el ? `Υπάρχει στη διαφάνεια ${there}.` : `There is one on slide ${there}.`}` : none };
}

/**
 * An experiment (or a page of the book) that is to go but does not lie on this slide: said so. The AI once took
 * the title of the notes away instead, and called it done. Null: it is here, or the writing may be meant.
 */
export function notOnSlide(said: string, room: RoomState): VoiceAction | null {
  const m = GOES.exec(plainSaid(said));
  if (!m) return null;
  const is = (w: PinnedWidget) => Boolean(m[1] ? labIdOf(w.widgetKind) : bookKeyOf(w.widgetKind)), word = m[1] ? /πειραμα|προσομοιωσ|experiment|simulation/ : /βιβλι|book/;
  const page = room.pages.find((p) => p.id === room.currentPageId);
  if (cardsHere(room).some(is) || page?.elements.some((e) => 'text' in e && typeof e.text === 'string' && word.test(foldGreek(e.text)))) return null;
  return noneHere(is, Boolean(m[1]), room);
}

/** `labTitle`: the experiment the teacher touched last (its title), or the id of the card Lumina put last. */
export function cardRule(said: string, room: RoomState, labTitle?: string): VoiceAction | null {
  const here = cardsHere(room);
  const t = plainSaid(said).replace(/^(?:θελω να|i want (?:you )?to) /, '').replace(KEEP_AND, '');
  if (BRING_BACK.test(t)) return { kind: 'run_experiment', act: 'bring_back' };
  const off = REMOVE.exec(t) ?? TAKE_OFF.exec(t), what = off?.[1].replace(EVERY, '').replace(new RegExp(`^${ART}`), '');
  if (what && !labTitle && (LAB.test(what) || LABS.test(what))) {
    const gone = notOnSlide(t, room);
    if (gone) return gone;
  }
  if (!here.length) return null;
  if (!t || t.split(' ').length > 14) return null;
  const named = (words: string) => cardsNamed(words, room, labTitle);
  const ids = (list: PinnedWidget[]) => list.map((w) => w.id);
  const only = KEEP_ONLY.exec(t), rest = EXCEPT.exec(t) ?? only;
  if (rest) {
    const stay = named(rest[1]);
    return stay ? { kind: 'clear_board', elementIds: ids(stay) } : null;
  }
  if (WRITING.test(t)) return { kind: 'clear_board', elementIds: ids(here) };
  for (const [re, size] of SIZE) {
    const list = named(re.exec(t)?.[1] ?? '');
    if (list?.length === 1) return { kind: 'edit_element', elementId: list[0].id, size };
  }
  const going = off && named(off[1]);
  if (going) return going.length === 1 ? { kind: 'delete_element', elementId: going[0].id } : { kind: 'clear_board', elementIds: ids(going), only: ids(going) };
  if (/^(?:κλεισε|close) (?:τα (?:ολα|παντα)|ολα|everything|them all|all of them)$/.test(t)) return here.length === 1 ? { kind: 'delete_element', elementId: here[0].id } : { kind: 'clear_board', elementIds: ids(here), only: ids(here) };
  const move = MOVE.exec(t), list = move && named(move[1]), position = move && placeOf(move[2]);
  if (list?.length === 1 && position) return { kind: 'move_element', elementId: list[0].id, position };
  return null;
}

/** What a card is, for the AI's list of what lies on the slide. */
export function describeCard(w: PinnedWidget, room: RoomState): string {
  const lab = cardLab(w, room);
  if (lab) return `card: experiment “${room.language === 'el' ? lab.shown.el : lab.shown.en}”`;
  if (bookKeyOf(w.widgetKind)) return 'card: page of the school book';
  const made = room.artifacts.find((a) => a.id === w.artifactId);
  if (made) return `card: ${made.kind} “${made.title.replace(/\s+/g, ' ').slice(0, 60)}”`;
  return `card: tool ${w.widgetKind ?? ''}`.trim();
}
