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

export function listNote(said: string, room: RoomState, ctx: Pick<VoiceBoardContext, 'elementRefs'>, touchedId?: string): string {
  const t = foldGreek(said).trim().replace(/\s+/g, ' ');
  const more = ONE_MORE.test(t), nth = more ? null : THE_NTH.exec(t);
  if (!more && !nth) return '';
  const lists = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e) => e.kind === 'text' && !e.boxColor && pointsOf(e.text).length >= 2);
  const list = lists.find((e) => e.id === touchedId) ?? lists.sort((a, b) => b.createdAt - a.createdAt)[0];
  const ref = list && [...ctx.elementRefs].find(([, id]) => id === list.id)?.[0];
  if (!list || list.kind !== 'text' || !ref) return '';
  if (more) return `This asks for one more point in the list ${ref}: edit_element with target ${ref} and the whole list: every point as it is and, last, one new point of the same kind, thought of by you and written out in full. Never only a heading for it.`;
  const points = pointsOf(list.text), n = ORDINALS.find(([re]) => re.test(nth![1]))?.[1] ?? 0;
  const point = n < 0 ? points[points.length + n] : points[n - 1];
  return point ? `"${nth![1]}" here is point ${n < 0 ? points.length : n} of the list ${ref}, unless another item is clearly meant: "${point.slice(0, 300)}"` : '';
}
