import { pointsOf } from '../../shared/textLines';
import type { RoomState } from '../../shared/types';
import type { VoiceBoardContext } from './voiceContext';
import { foldGreek } from './voiceRulesEl';

/**
 * «Πρόσθεσε και μια τέταρτη», «εξήγησε τη δεύτερη», "change the first one": one point of the list on the
 * slide. The AI is told which list and which point: live, a fourth cause was an empty heading «Τέταρτη
 * αιτία:», and the second cause was explained as the third.
 */
const ORDINALS: Array<[RegExp, number]> = [
  [/^(?:πρωτ|first|1)/, 1], [/^(?:δευτερ|second|2)/, 2], [/^(?:τριτ|third|3)/, 3], [/^(?:τεταρτ|fourth|4)/, 4], [/^(?:πεμπτ|fifth|5)/, 5], [/^(?:εκτ|sixth|6)/, 6], [/^(?:τελευται|last)/, -1],
];
const NTH = '(?:(?:πρωτ|δευτερ|τριτ|τεταρτ|πεμπτ|εκτ|τελευται)[ηοα]|first|second|third|fourth|fifth|sixth|last|[1-6](?:st|nd|rd|th|η|ο))';
const POINT = '(?:one|1|cause|reason|point|item|example|effect|advantage|disadvantage|αιτια|αιτιο|λογο|σημειο|παραδειγμα|συνεπεια|πλεονεκτημα|μειονεκτημα)';
const ONE_MORE = new RegExp(`^(?:(?:lumina|λουμινα|and|και|please|παρακαλω)[ ,]+)*(?:add|προσθεσ(?:ε|τε)|βαλε|γραψε|write|give|δωσε|πεσ)(?: (?:us|me|μασ|μου|και|also|ακομα|ακομη))* (?:(?:μια|ενα|εναν|a|the|τη|την|το) (?:${NTH})|(?:αλλη|ακομα|ακομη) μια|(?:αλλο|ακομα|ακομη) ενα|μια ακομα|ενα ακομα|μια ακομη|ενα ακομη|another(?= one| 1| cause| reason| point| item| example| effect)|(?:one|1) more)(?: ${POINT})?(?: (?:to (?:it|the list)|στη λιστα|too|as well))?[.!;?]*$`);
const THE_NTH = new RegExp(`(?:^| )(?:the|την?|το|τον|στη[ν]?|στο) (${NTH})(?: ${POINT})?(?=[.!;?]*$| (?:to|into|with|σε|με|στα) )`);

/**
 * «Δώσε μια υπόδειξη για την πρώτη», «γράψε τη λύση της δεύτερης άσκησης»: one of the exercises or formulas on the slide, from the
 * top. Live, the hint and the solution for the first one were those of the second.
 */
const ITEM_NTH = /(?:^| )(?:the|τησ|του|την?|το|τον|στη[ν]?|στο) ((?:πρωτ|δευτερ|τριτ|τεταρτ|τελευται)(?:ησ|ου|[ηοα])|first|second|third|fourth|last|[1-4](?:st|nd|rd|th|ησ|η|ο))(?: (?:one|1|ασκησ(?:ησ|η)|εξισωσ(?:ησ|η)|τυπο[υσ]?|exercise|problem|equation|formula))?(?=[.!;?]*$)/;
const HELP = /υποδειξ|λυσ|απαντησ|hint|solution|answer/;
function itemNote(t: string, room: RoomState, ctx: Pick<VoiceBoardContext, 'elementRefs'>): string {
  const nth = ITEM_NTH.exec(t);
  if (!nth) return '';
  const here = new Map((room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).map((e) => [e.id, e]));
  const items = [...ctx.elementRefs].flatMap(([ref, id]) => {
    const e = here.get(id);
    if (e?.kind === 'math') return HELP.test(foldGreek(e.label ?? '')) ? [] : [{ ref, text: e.latex }];
    return e?.kind === 'text' && !HELP.test(foldGreek(e.text).slice(0, 14)) && (e.text.length >= 40 || /=/.test(e.text)) ? [{ ref, text: e.text.replace(/\s+/g, ' ') }] : [];
  });
  const n = ORDINALS.find(([re]) => re.test(nth[1]))?.[1] ?? 0, item = items.length > 1 ? items[n < 0 ? items.length + n : n - 1] : undefined;
  return item ? `"${nth[1]}" here is item ${item.ref}, counted from the top of the slide, unless another one is clearly meant: "${item.text.slice(0, 300)}"` : '';
}

export function listNote(said: string, room: RoomState, ctx: Pick<VoiceBoardContext, 'elementRefs'>, touchedId?: string): string {
  const t = foldGreek(said).trim().replace(/\s+/g, ' ');
  const more = ONE_MORE.test(t), nth = more ? null : THE_NTH.exec(t);
  if (!more && !nth) return itemNote(t, room, ctx);
  const lists = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e) => e.kind === 'text' && !e.boxColor && pointsOf(e.text).length >= 2);
  const list = lists.find((e) => e.id === touchedId) ?? lists.sort((a, b) => b.createdAt - a.createdAt)[0];
  const ref = list && [...ctx.elementRefs].find(([, id]) => id === list.id)?.[0];
  if (!list || list.kind !== 'text' || !ref) return itemNote(t, room, ctx);
  if (more) return `This asks for one more point in the list ${ref}: edit_element with target ${ref} and the whole list: every point as it is and, last, one new point of the same kind, thought of by you and written out in full. Never only a heading for it.`;
  const points = pointsOf(list.text), n = ORDINALS.find(([re]) => re.test(nth![1]))?.[1] ?? 0;
  const point = n < 0 ? points[points.length + n] : points[n - 1];
  return point ? `"${nth![1]}" here is point ${n < 0 ? points.length : n} of the list ${ref}, unless another item is clearly meant: "${point.slice(0, 300)}"` : '';
}
