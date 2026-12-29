import type { DiagramElement, RoomState, VoiceAction } from '../../shared/types';
import { findPart, partsOf } from '../../shared/diagram/names';
import { graphsOnSlide } from './plotRule';
import { foldedWithDigits } from './spokenNumbers';

/**
 * The names on a drawing, at once and without the AI: «κρύψε τα ονόματα», «δείξε το 3», «το επόμενο»,
 * «πού είναι ο πυρήνας;», «το 4 είναι το μιτοχόνδριο». Only with a drawing on the slide that names
 * its parts, and only when every word is understood; the rest is left to the other rules and the AI.
 */

const NAMES = '(?:(?:ολα |ολεσ |all )?(?:τα |τισ |the |its |their )?(?:ονοματα|ονομασιεσ|ετικετεσ|επιγραφεσ|names|labels))';
const OF_IT = '(?: (?:του σχηματοσ|του σχεδιου|στο σχημα|στο σχεδιο|απο το σχημα|απο το σχεδιο|των (?:μερων|οργανων|οργανιδιων|δυναμεων)|of the (?:parts|organs|organelles|forces|drawing|picture|diagram)|on the (?:drawing|picture|diagram)|from the (?:drawing|picture|diagram)|on it|from it))?';
const WHY = '(?: (?:για να (?:ρωτησω|ρωτησουμε|εξετασω|δω αν θυμουνται)(?: (?:την ταξη|τα παιδια|τουσ μαθητεσ|τουσ))?|(?:so (?:that )?i can |to )(?:quiz|ask|test) (?:the class|them|the students)))?';
const HIDE_ALL = new RegExp(`^(?:κρυψε|αποκρυψε|καλυψε|σκεπασε|σβησε|βγαλε|hide|cover(?: up)?|remove|take off) ${NAMES}${OF_IT}${WHY}$`);
const SHOW_ALL = new RegExp(`^(?:δειξε|εμφανισε|αποκαλυψε|φανερωσε|φερε(?: πισω)?|ξαναδειξε|ξανα δειξε|βαλε(?: πισω)?|show|reveal|uncover|bring back|put back)(?: μου| μασ| παλι| ξανα| me| us)? (?:${NAMES}${OF_IT}|ολα|τα ολα|everything|them all|all of them)(?: παλι| ξανα| πισω| again| back)?$`);
const NEXT = /^(?:(?:δειξε|αποκαλυψε|εμφανισε|φανερωσε|show|reveal|uncover)(?: μου| μασ| me| us)? )?(?:το |τη |την |the )?(?:επομενο|επομενη|next)(?: (?:ονομα|ονομασια|ετικετα|name|label|one|part))?$/;
const REVEAL = /^(?:δειξε|αποκαλυψε|εμφανισε|φανερωσε|ξεσκεπασε|show|reveal|uncover|unhide)(?: (?:μου|μασ|me|us))?(?: (?:το ονομα (?:του|τησ|στο)|ποιο ειναι|τι ειναι|the name of|what is|what))? (.+?)(?: is| ειναι)?$/;
const POINT = /^(?:(?:δειξε|show)(?: (?:μου|μασ|me|us))? (?:που (?:ειναι|βρισκεται|βρισκονται)|where(?: is| are)?)|που (?:ειναι|βρισκεται|βρισκονται)|κυκλωσε|τονισε|σημαδεψε|where(?: is| are|'s)|circle|highlight|point (?:to|at|out)|mark) (.+?)(?: (?:is|are|στο σχημα|στο σχεδιο|on the (?:drawing|picture|diagram)))?$/;
const HIDE_ONE = /^(?:κρυψε|αποκρυψε|καλυψε|σκεπασε|hide|cover(?: up)?) (.+)$/;
const CHECK = /^(?:(?:το|the) )?(?:(?:νουμερο|number|no) )?(\d{1,2}) (?:ειναι|is|λεγεται|is called)(?: σωστο οτι ειναι)? (?:(?:ο|η|το|τα|οι|the|an?) )?(.+)$/;

const namesParts = (el: DiagramElement) => partsOf(el.spec, el.layout);

export function partsRule(text: string, room: RoomState, pointed: { selectedIds?: string[]; touchedId?: string } = {}): VoiceAction | null {
  const t = foldedWithDigits(text).replace(/[.,!,;?«»"“”]+/g, ' ').replace(/^(?:\s*(?:lumina|λουμινα|παρακαλω|please|τωρα|now|και|ωραια|μπραβο|ok|οκ))+(?!\p{L})/u, '').replace(/\s+(?:παρακαλω|please|τωρα|now)\s*$/, '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 90) return null;
  const drawings = graphsOnSlide(room, pointed).filter((el) => namesParts(el).length > 1);
  if (!drawings.length) return null;
  const last = drawings[drawings.length - 1], asking = [...drawings].reverse().find((el) => el.names?.hidden.length);
  const act = (el: DiagramElement, naming: VoiceAction['naming'], more: Partial<VoiceAction> = {}): VoiceAction => ({ kind: 'name_parts', elementId: el.id, naming, ...more });
  /** The last drawing that has this part. */
  const having = (said: string, among = drawings) => { for (const el of [...among].reverse()) { const p = findPart(namesParts(el), said); if (p) return { el, p }; } return null; };
  if (HIDE_ALL.test(t)) return act(last, 'hide');
  // With pieces of the slide also covered, «το επόμενο» could be either.
  const covers = room.pages.find((p) => p.id === room.currentPageId)?.elements.some((e) => e.kind === 'shape' && e.cover);
  if (asking) {
    if (SHOW_ALL.test(t) && (!covers || new RegExp(NAMES).test(t))) return act(asking, 'all');
    if (NEXT.test(t) && (!covers || /ονομα|ετικετ|name|label|part/.test(t))) return act(asking, 'next');
    const said = CHECK.exec(t), number = said && having(said[1], [asking]);
    if (number && asking.names!.hidden.includes(number.p.name) && having(said[2], [asking])) return act(asking, 'check', { text: said[1], option: said[2] });
    const shown = REVEAL.exec(t), part = shown && !POINT.test(t) ? having(shown[1], [asking]) : null;
    if (part && asking.names!.hidden.includes(part.p.name)) return act(asking, 'reveal', { text: part.p.name });
  }
  const at = POINT.exec(t) ?? REVEAL.exec(t), found = at && !/^\d+$|(?<!\p{L})\d+$/u.test(at[1]) ? having(at[1]) : null;
  if (found) return act(found.el, 'point', { text: found.p.name });
  const one = HIDE_ONE.exec(t), gone = one ? having(one[1]) : null;
  return gone ? act(gone.el, 'hide', { text: gone.p.name }) : null;
}
