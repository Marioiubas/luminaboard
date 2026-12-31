import type { RoomState, VoiceAction } from '../../shared/types';

/** What the app itself knows of the lesson at this moment: the time, who is in the class. No thinking needed. */
const TIME = /^(?:τι ωρα (?:ειναι|εχουμε|πηγε)(?: τωρα)?|ποια ειναι η ωρα|πεσ(?: μου| μασ)? την ωρα|what time is it(?: now)?|what(?: i|'|’)?s the time|tell (?:me|us) the time)$/;
const HOW_MANY = /^(?:ποσοι (?:μαθητεσ |ειναι )?(?:ειναι |εχουν |εχουμε )?(?:μεσα|συνδεδεμενοι|συνδεθει|στην ταξη|εδω|online|μπει)(?: μαθητεσ)?|ποσα παιδια (?:ειναι|εχουν) (?:μεσα|εδω|συνδεδεμενα|συνδεθει|μπει|στην ταξη)|how many (?:students|pupils|people) (?:are|have) (?:here|in|online|connected|joined|in (?:the )?class))$/;
const WHO = /^(?:ποιοι (?:μαθητεσ )?(?:ειναι|εχουν) (?:μεσα|συνδεδεμενοι|συνδεθει|στην ταξη|εδω|online|μπει)|who(?: i|'|’)?s (?:here|in|online|connected|in (?:the )?class))$/;
const LOST = /^(?:ποιο[ισ] (?:μαθητ\S+ )?(?:δεν (?:καταλαβαινει|καταλαβαινουν|καταλαβε|καταλαβαν|ακολουθει|ακολουθουν)|(?:εχει|εχουν) (?:χαθει|μπερδευτει))|who(?: i|'|’)?s (?:lost|confused|stuck)|who (?:(?:does|did) ?n.?t|(?:does|did) not) understand)$/;
const BACK = /^(?:(?:πηγαινε|γυρνα|γυρισε|παμε|go|move|jump)(?: μασ)?|επιστρεψε) (?:(πισω|μπροστα|back|forward) (\d) (?:διαφανειεσ|σελιδεσ|slides|pages)|(\d) (?:διαφανειεσ|σελιδεσ|slides|pages) (πισω|μπροστα|πιο πισω|πιο μπροστα|back|forward))$/;

const DARK = /^(?:make|κανε) (?:the background|the board|το φοντο|τον πινακα) (?:dark|σκουρο|σκοτεινο)$/;
/** «Βγάλε το πλέγμα»: only when that is the background; otherwise it may be an item of the slide. */
const NO_PAPER = /^(?:βγαλε|σβησε|αφαιρεσε|κρυψε|remove|hide|clear|take off) (?:το |τα |τισ |the )?(?:(πλεγμα|τετραγωνακια|grid|squares)|(γραμμεσ(?: τετραδιου)?|ριγεσ|lines)|(κουκκιδεσ|κουκιδεσ|dots)|φοντο|background)$/;

const names = (list: string[], el: boolean): string => (list.length > 12 ? `${list.slice(0, 12).join(', ')}, ${el ? `και άλλοι ${list.length - 12}` : `and ${list.length - 12} more`}` : list.join(', '));

/** `t`: folded, numbers as digits. */
export function roomAnswer(t: string, room: RoomState, now = new Date()): VoiceAction | null {
  const el = room.language !== 'en', say = (reply: string): VoiceAction => ({ kind: 'answer', reply });
  if (TIME.test(t)) {
    const time = new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Athens' }).format(now);
    return say(el ? `Η ώρα είναι ${time}.` : `It is ${time}.`);
  }
  const here = (room.students ?? []).filter((s) => s.online), many = here.length;
  const count = !many ? (el ? 'Δεν έχει μπει ακόμη κανείς.' : 'Nobody has joined yet.') : el ? (many === 1 ? 'Είναι μέσα 1 μαθητής.' : `Είναι μέσα ${many} μαθητές.`) : many === 1 ? '1 student is here.' : `${many} students are here.`;
  if (HOW_MANY.test(t)) return say(count);
  if (WHO.test(t)) return say(many ? `${count.slice(0, -1)}: ${names(here.map((s) => s.name), el)}.` : count);
  if (LOST.test(t)) {
    const lost = here.filter((s) => s.pulse === 'lost').map((s) => s.name);
    return say(!many ? count : lost.length ? (el ? `Πάτησαν ότι χάθηκαν: ${names(lost, el)}.` : `Pressed “lost”: ${names(lost, el)}.`) : el ? 'Κανείς δεν έχει πατήσει ότι χάθηκε.' : 'Nobody has pressed “lost”.');
  }
  if (DARK.test(t)) return { kind: 'set_background', background: 'chalkboard' };
  const off = NO_PAPER.exec(t), paper = room.pages.find((p) => p.id === room.currentPageId)?.background;
  if (off && paper && paper !== 'white' && (off[1] ? paper === 'grid' : off[2] ? paper === 'lined' : off[3] ? paper === 'dots' : true)) return { kind: 'set_background', background: 'white' };
  const m = BACK.exec(t);
  if (m) {
    const way = /πισω|back/.test(m[1] ?? m[4]) ? -1 : 1, to = room.pages.findIndex((p) => p.id === room.currentPageId) + 1 + way * Number(m[2] ?? m[3]);
    return { kind: 'go_to_slide', slideNumber: Math.min(room.pages.length, Math.max(1, to)) };
  }
  return null;
}
