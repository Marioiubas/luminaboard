import { labById } from '../../shared/lab/catalog';
import { labIdOf } from '../../shared/lab/widget';
import { SIM_EXAMPLES } from '../../shared/sim/examples';
import { say, type Text } from '../../shared/sim/spec';
import type { PinnedWidget, RoomState } from '../../shared/types';

export interface CardLab { id: string; /** What it is about. */ shown: { el: string; en: string }; /** The key of the ready simulation it runs. */ example?: string; called: (title?: string) => boolean }

/**
 * The experiment of a card. The studio is as many experiments as it has simulations: «το πείραμα» there is the one that runs
 * in it, and never "Simulation studio".
 */
export function cardLab(w: PinnedWidget, room: RoomState): CardLab | undefined {
  const lab = labById(labIdOf(w.widgetKind) ?? '');
  if (!lab) return undefined;
  const called = (title?: string): boolean => title === lab.title.el || title === lab.title.en;
  if (lab.id !== 'studio') return { id: lab.id, shown: lab.title, called };
  // Only what was changed is kept: with nothing kept it runs the first one.
  const spec = room.artifactSyncStates?.[w.artifactId]?.spec;
  let title: Text | undefined = SIM_EXAMPLES.damped.title;
  if (typeof spec === 'string') {
    try { title = (JSON.parse(spec) as { title?: Text }).title; } catch { title = undefined; }
  }
  const shown = title && say(title, 'el') ? { el: say(title, 'el'), en: say(title, 'en') || say(title, 'el') } : lab.title;
  const example = Object.keys(SIM_EXAMPLES).find((k) => say(SIM_EXAMPLES[k].title, 'el') === shown.el);
  return { id: lab.id, shown, called, ...(example ? { example } : {}) };
}
