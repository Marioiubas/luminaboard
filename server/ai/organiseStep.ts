import type { DiagramElement, RoomState, VoiceAction } from '../../shared/types';
import { isOrganised, organise, reorganise, tintTable, type LayoutName } from '../../shared/diagram/organise';
import { layoutSpec } from './diagramEngine';
import { foldGreek } from './voiceRulesEl';

/**
 * Tables, charts, number lines, timelines, concept maps and Venn diagrams: Lumina gives the words
 * and the numbers, the app lays them out exactly (shared/diagram/organise.ts).
 */

const NAMED =
  /ραβδογραμμα|πιτα|κυκλικο διαγραμμα|ιστογραμμα|χρονογραμμη|χρονολογιο|εννοιολογικ|νοητικο χαρτ|χαρτη εννοιων|διαγραμμα (?:βεν|venn)|(?:βεν|venn)(?= |$)|αξονα (?:των )?(?:πραγματικων )?αριθμων|αριθμογραμμη|ευθεια των (?:πραγματικων )?αριθμων|\b(?:bar|pie|column) (?:chart|graph)|\bhistogram|\btimeline|\b(?:concept|mind) map|\bvenn|\bnumber line/;
const TABLE = /(?:πινακα|πινακακι) (?:με|για|που|συγκρι|διπλησ|δυο|τρι)|συγκριτικο πινακα|\b(?:comparison |two[- ]column )?table (?:of|with|for|comparing|that)/;

/** The sentence names one of these layouts: neither a graph on axes nor a drawing from the list. */
export function wantsOrganised(text: string): boolean {
  const t = foldGreek(text).replace(/[.,;!?«»"]+/g, ' ').replace(/\s+/g, ' ');
  if (/πινακα τιμων|πινακα προσημων|table of (?:values|signs)|sign table|περιοδικο πινακα/.test(t)) return false;
  return NAMED.test(t) || TABLE.test(t);
}

/** The organised drawing meant when no ref was given: the one last touched, else the only one there. */
function meant(room: RoomState, id: string | undefined, touchedId: string | undefined): DiagramElement | undefined {
  const all = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((el): el is DiagramElement => el.kind === 'diagram' && isOrganised(el.spec));
  return all.find((el) => el.id === id) ?? all.find((el) => el.id === touchedId) ?? (all.length === 1 ? all[0] : undefined);
}

export function organiseStep(step: VoiceAction, room: RoomState, touchedId?: string): VoiceAction {
  const lang = room.language === 'en' ? 'en' : 'el';
  const change = { title: step.title, columns: step.columns, rows: step.rows, unit: step.unit, layout: step.layout as LayoutName | undefined, add: step.add, remove: step.remove };
  const old = step.elementId || step.add || step.remove?.length || (step.cells && !step.rows?.length) ? meant(room, step.elementId, touchedId) : undefined;
  if (!old && (step.remove?.length || step.elementId || (step.cells && !step.rows?.length))) return { kind: 'none', reply: 'I couldn’t tell which table or chart to change.' };
  // A number line may be asked for with nothing on it yet.
  if (!step.rows?.length && !old && !(step.layout === 'number_line' && step.columns?.length === 2)) return { kind: 'none', reply: 'What should go in it?' };
  let spec = old && isOrganised(old.spec) ? reorganise(old.spec, change) : organise({ ...change, layout: change.layout ?? 'table' });
  if (step.cells) {
    spec = spec?.type === 'table' ? tintTable(spec, step.cells, step.color ?? 'yellow') : null;
    if (!spec) return { kind: 'none', reply: 'Which row or column should I colour?' };
  }
  const out = spec && layoutSpec(spec, lang);
  if (!out) return { kind: 'none', reply: 'I couldn’t lay that out. A chart needs a number for every label.' };
  // Written again as it was: no "changed" for what did not change.
  const same = (s: unknown) => JSON.stringify({ ...(s as object), tint: undefined });
  if (old && !step.cells && same(out.spec) === same(old.spec)) return { kind: 'none', reply: 'That left it as it was, so nothing was changed. Say it another way.' };
  return { ...step, elementId: old?.id, label: out.spec.title, diagram: { spec: out.spec, layout: out.layout } };
}
