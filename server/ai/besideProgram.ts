import { isInformatics } from '../../shared/informatics';
import type { BoardElement, RoomState, VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';

const WRITE_NEXT = /^(?:γραψε|εξηγησε|σημειωσε|προσθεσε|συμπληρωσε|βαλε) .*?(διπλα|δεξια|απο κατω|κατω απο)(?= |$)(?! (?:σ[εετ]|στ|απο|του|τησ))/;
/** «Γράψε δίπλα …», «γράψε από κάτω …», with nothing named as the thing it goes next to. */
export const asksBeside = (words: string): 'beside' | 'under' | null => {
  const side = WRITE_NEXT.exec(foldGreek(words.trim()))?.[1];
  return side ? (/κατω/.test(side) ? 'under' : 'beside') : null;
};

/** The programs on the open slide, the newest last. */
export const programsOn = (room: RoomState): BoardElement[] =>
  room.pages.find((p) => p.id === room.currentPageId)?.elements.filter((el) => el.kind === 'text' && Boolean(el.code)) ?? [];

/** The same place in the plan's words: the side of the slide, which may be under the program or behind a message. */
const SAME_PLACE = { beside: 'right', under: 'bottom' };
/** «Γράψε δίπλα …» with a program on the slide, and no other place in the plan: it goes beside that program, not to a slide of its own. */
export function nextToProgram(steps: VoiceAction[], words: string, room: RoomState): VoiceAction[] {
  if (steps.length !== 1 || !isInformatics(room) || room.language === 'en') return steps;
  const [step] = steps, side = asksBeside(words), there = programsOn(room).pop();
  if (!side || !there || step.kind !== 'write_on_board' || step.near || (step.position && step.position !== SAME_PLACE[side]) || step.elementId) return steps;
  const { position: _, ...rest } = step;
  return [{ ...rest, near: there.id, side }];
}
