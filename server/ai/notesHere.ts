import { besideOrAboutIt } from '../../shared/boardWords';
import { labById } from '../../shared/lab/catalog';
import type { LabVoice } from '../../shared/lab/voice';
import { labIdOf } from '../../shared/lab/widget';
import type { DiagramElement, RoomState, VoiceAction } from '../../shared/types';
import { cardsHere, notOnSlide } from './cardRule';
import { plainSaid } from './labRules';
import { foldGreek } from './voiceRulesEl';

/**
 * Notes about what is on the slide, with no topic said: «γράψε σημειώσεις δίπλα στο πείραμα», "write notes about it",
 * or just «γράψε σημειώσεις». They are about the experiment that is open, else the drawing, else the unit of the lesson.
 */
const EXPERIMENT = '(?:(?:το |του |αυτο το |αυτου του |στο |the |this )?(?:πειραμα(?:τοσ)?|experiment)|(?:την? |τησ |αυτην? την? |στην? |the |this )?(?:προσομοιωση(?:σ)?|simulation))';
const IT = '(?:αυτο|αυτη|αυτην|it|this|that)';
const BESIDE = '(?: (?:ακριβωσ |right |just )?(?:διπλα|στο πλαι|πλαι|beside|next to|alongside)(?: (?:του|τησ|απο|σε|στην?|στο|to|the|it|this)| αυτο| πειραμα| προσομοιωση| experiment| simulation)*)';
const HOW = '(?:(?:λιγεσ|μερικεσ|καποιεσ|τισ|πολυ|αναλυτικεσ|πληρεισ|καλεσ|some|a few|the|very|full|detailed|good|proper|(συντομεσ|μικρεσ|περιληπτικεσ|short|brief|quick)) )*';
const ASKED = new RegExp(`^(?:γραψε|γραψεισ|κανε|φτιαξε|βαλε|ετοιμασε|δωσε|write|make|put|prepare|give)(?: (?:μασ|μου|τουσ|us|me|them|up|down))? ${HOW}(?:σημειωσεισ|τη θεωρια|notes|theory)(?: (?:για|πανω σε|σχετικα με|about|on|for|of|behind))?(?: (${EXPERIMENT})| ${IT})?${BESIDE}?$`);

const NAMES_IT = new RegExp(`^(?:${EXPERIMENT}|${IT})$`);

/** The experiment meant when none is named: the one used last, or the last one put on the slide. */
function openLab(room: RoomState, labTitle?: string): { el: string; en: string } | undefined {
  const labs = cardsHere(room).map((w) => labById(labIdOf(w.widgetKind) ?? '')?.title).filter((t) => t !== undefined);
  return labs.find((t) => t.el === labTitle || t.en === labTitle) ?? labs.pop();
}
const say = (title: { el: string; en: string }, room: RoomState): string => (room.language === 'en' ? title.en : title.el);

/** «Γράψε το συμπέρασμα (του πειράματος)», "write a conclusion from the experiment": a few sentences, no notes. */
const CONCLUSION = new RegExp(`^(?:γραψε|γραψεισ|βαλε|δωσε|write|put|give|add)(?: (?:μασ|μου|τουσ|us|me|them|up|down))?(?: (?:το|ενα|τα|the|a|an|your))?(?: (?:συντομο|μικρο|βασικο|τελικο|short|brief|main|final))? (?:συμπερασμα(?:τα)?|conclusions?)(?: (?:για|απο|of|from|for|about)?(?: ?${EXPERIMENT}))?(?: (?:στον πινακα|εδω|on the board|here|διπλα|διπλα του|(?:next to|beside) it))?$`);

export function notesHere(said: string, room: RoomState, labTitle?: string): VoiceAction | null {
  if (said.includes(':')) return null;
  const about = CONCLUSION.test(plainSaid(said)) ? openLab(room, labTitle) : undefined;
  if (about) return { kind: 'write_notes', text: say(about, room), length: 'conclusion' };
  const m = ASKED.exec(plainSaid(said));
  if (!m) return null;
  const length = m[1] ? { length: 'short' as const } : {};
  const lab = openLab(room, labTitle);
  if (lab) return { kind: 'write_notes', text: say(lab, room), ...length };
  if (m[2] || /(?:πειραμα|experiment)$/.test(plainSaid(said))) return notOnSlide(room.language === 'en' ? 'close the experiment' : 'κλεισε το πειραμα', room) ?? { kind: 'none', reply: 'Notes about what?' };
  const drawn = room.pages.find((p) => p.id === room.currentPageId)?.elements.filter((e): e is DiagramElement => e.kind === 'diagram' && Boolean(e.spec.title)).pop();
  if (drawn?.spec.title) return { kind: 'write_notes', text: drawn.spec.title, ...length };
  return room.lesson || cardsHere(room).length ? { kind: 'open_book', part: 'notes', ...length } : { kind: 'none', reply: 'Notes about what?' };
}

/** «το πείραμα» as the AI passed it on is no topic: the experiment's own name is. */
export const namedTopic = (step: VoiceAction, room: RoomState, labTitle?: string): VoiceAction => {
  const lab = step.text && NAMES_IT.test(foldGreek(step.text).trim()) ? openLab(room, labTitle) : undefined;
  return lab ? { ...step, text: say(lab, room) } : step;
};

/** What the experiment beside the notes is set to, so that their example has the same numbers. */
export function experimentShown(lab: LabVoice | undefined, room: RoomState, said: string): string | undefined {
  if (!lab || !besideOrAboutIt(said) || !cardsHere(room).some((w) => { const t = labById(labIdOf(w.widgetKind) ?? '')?.title; return t && (t.el === lab.title || t.en === lab.title); })) return undefined;
  const set = lab.settings.filter((s) => s.name && s.kind !== 'text').slice(0, 10).map((s) => `${s.name} = ${typeof s.value === 'boolean' ? (s.value ? 'on' : 'off') : s.value}${s.unit ? ` ${s.unit}` : ''}`);
  return `the experiment “${lab.title}”${set.length ? `, set to: ${set.join(', ')}` : ''}`;
}
