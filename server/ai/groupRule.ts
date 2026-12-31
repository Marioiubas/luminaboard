import type { BoardElement, RoomState, VoiceAction } from '../../shared/types';
import { itemsCalled } from './itemRule';
import { plainSaid } from './labRules';

/**
 * «Κάνε τους τύπους μπλε», "put both formulas in a box", «σβήσε όλα τα βέλη», "swap the two formulas": every item of
 * that name on the slide, each with the step the sentence gives for one of them alone.
 */
const MANY: Array<[RegExp, string, string]> = [
  [/^(?:(?:μαθηματικουσ )?τυπουσ|εξισωσεισ|formula(?:s|e)|equations)$/, 'τον τυπο', 'the formula'],
  [/^(?:γραφηματα|γραφικεσ παραστασεισ|graphs|charts)$/, 'το γραφημα', 'the graph'],
  [/^(?:σχεδια|σχηματα|διαγραμματα|drawings|figures|diagrams|shapes)$/, 'το σχεδιο', 'the drawing'],
  [/^(?:κυκλουσ|circles)$/, 'τον κυκλο', 'the circle'], [/^(?:τριγωνα|triangles)$/, 'το τριγωνο', 'the triangle'],
  [/^(?:τετραγωνα|ορθογωνια|squares|rectangles)$/, 'το τετραγωνο', 'the square'], [/^(?:βελη|βελακια|arrows)$/, 'το βελοσ', 'the arrow'],
];
const NAMES = MANY.map(([re]) => re.source.slice(1, -1)).join('|');
const ALL = new RegExp(`(?<=^| )(?:(?:και|ολουσ|ολεσ|ολα|all(?: of)?|both(?: of)?) )?(?:(?:τουσ|τισ|τα|the) )?(?:([2-9]|δυο|τρεισ|τρια|two|three) )?(${NAMES})(?= |$)`, 'u');
const COUNT: Record<string, number> = { δυο: 2, two: 2, τρεισ: 3, τρια: 3, three: 3 };
const SWAP = /^(?:αλλαξε (?:τισ |τη )?(?:θεση|θεσεισ)|(?:αντιμεταθεσε|ανταλλαξε)(?: (?:τισ )?θεσεισ)?|(?:swap|switch|exchange)(?: (?:the )?(?:places|positions) of)?) @(?: (?:θεση|θεσεισ|μεταξυ τουσ|around|places))?$/;

export function groupSaid(text: string, room: RoomState, one: (said: string, room: RoomState) => VoiceAction | null): VoiceAction[] | null {
  const t = plainSaid(text), m = ALL.exec(t);
  // "Formulas" with nothing before it: some to be written.
  if (!m || t.split(' ').length > 12 || !/^(?:.*? )?(?:τουσ|τισ|τα|ολ\S+|the|all|both) /u.test(m[0])) return null;
  const [, el, en] = MANY.find(([re]) => re.test(m[2]))!, name = /[α-ω]/.test(t) ? el : en, page = room.pages.find((p) => p.id === room.currentPageId);
  const found: BoardElement[] = page ? itemsCalled(name.split(' ').slice(1).join(' '), page.elements) : [], said = m[1] && (COUNT[m[1]] ?? Number(m[1]));
  if (!found.length || found.length > 10 || (said && said !== found.length) || (/^(?:και|both)/.test(m[0]) && found.length !== 2)) return null;
  const with_ = (what: string) => `${t.slice(0, m.index)}${what}${t.slice(m.index + m[0].length).replace(/((?:μεγαλ|μικρ)(?:υτερ)?)(?:ουσ|εσ|α)(?= |$)/g, '$1ο')}`;
  if (SWAP.test(with_('@'))) return found.length === 2 ? [{ kind: 'move_element', elementId: found[0].id, near: found[1].id, swap: true }] : null;
  const steps = found.map((e) => one(with_(name), { ...room, pages: room.pages.map((p) => (p === page ? { ...p, elements: [e] } : p)) }));
  if (!steps.every((s, i): s is VoiceAction => s?.elementId === found[i].id && /^(?:(?:edit|delete|highlight|mark)_element|cover)$/.test(s.kind))) return null;
  // Many at once are taken off only after a question.
  return steps[0].kind === 'delete_element' && steps.length > 3 ? [{ kind: 'clear_board', elementIds: found.map((e) => e.id), only: found.map((e) => e.id) }] : steps;
}
