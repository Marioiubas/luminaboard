import type { VoiceAction } from '../../shared/types';

/**
 * One explanation is one text. The AI often writes it as four or five separate remarks: each then looks for a place of its own,
 * around a drawing or on a new slide away from it, and a formula already in the words stands beside them once more.
 */
const DRAWS = new Set<VoiceAction['kind']>(['draw_diagram', 'visualise', 'organise', 'study_function']);
const MOST = 700;
/** «Βήμα 1: …», «Step 1: …»: a point of a numbered list, said with a word. */
const STEP = /^\s*(?:step|βήμα)\s+(\d{1,2})\s*[.:)–-]\s*(?=\S)/iu;
const bare = (latex: string) => latex.replace(/\\(?:displaystyle|,|;|!| )|[\s{}$]/g, '');

/** A formula that can stand inside a text. */
const joins = (s: VoiceAction) => s.kind === 'write_formula' && Boolean(s.latex) && !s.teacherNote && !s.elementId && !/\\begin|\\\\|\n/.test(s.latex!);

export function oneText(steps: VoiceAction[], drawingThere: boolean): VoiceAction[] {
  // «Νέα διαφάνεια με τίτλο … και γράψε τα βήματα»: the slide first, then its words.
  if (steps.length > 2 && steps[0].kind === 'new_slide') return [steps[0], ...oneText(steps.slice(1), false)];
  if (steps.some((s) => !DRAWS.has(s.kind) && s.kind !== 'write_on_board' && s.kind !== 'write_formula' && s.kind !== 'answer')) return steps;
  const drawing = drawingThere || steps.some((s) => DRAWS.has(s.kind));
  let words = steps.filter((s) => s.kind === 'write_on_board' && s.text?.trim() && !s.elementId && !s.failed && !s.code);
  // Without a drawing only a numbered list is certainly one thing; its heading may stand larger above it.
  if (!drawing) {
    if (words.filter((s) => STEP.test(s.text!) || /^\s*(?:\d{1,2}|[α-ωa-z])\s*[.)]/iu.test(s.text!)).length < 2) return steps;
    if (words[0].size !== words[1].size) words = words.slice(1);
  }
  // One text and then its formulas, with a drawing: the boxes stood over and under the text, and the first was read before it.
  const boxes = steps.filter((s) => s.kind === 'write_formula'), after = words.length === 1 && boxes.length > 1 && steps.some((s) => DRAWS.has(s.kind)) && boxes.every((s) => joins(s) && steps.indexOf(s) > steps.indexOf(words[0]));
  if ((words.length < 2 && !after) || words.some((s) => s.position !== words[0].position || s.color !== words[0].color || (!drawing && s.size !== words[0].size))) return steps;
  const from = steps.indexOf(words[0]), said = bare(words.map((s) => s.text).join(' '));
  const taken = new Set<VoiceAction>(words), lines: string[] = [];
  for (const s of steps.slice(from)) {
    if (words.includes(s)) lines.push(drawing ? s.text!.trim() : s.text!.trim().replace(STEP, '$1. '));
    else if (joins(s)) {
      taken.add(s);
      if (!said.includes(bare(s.latex!))) lines.push(`${after && s.label ? `${s.label.trim().replace(/[:.]$/, '')}: ` : ''}$${s.latex!.trim()}$`);
    }
  }
  const text = lines.join('\n');
  if (text.length > MOST) return steps;
  // Beside a drawing of the same plan the words come right after it; otherwise where they began.
  const drawn = steps.findIndex((s) => DRAWS.has(s.kind)), last = steps.indexOf(words[words.length - 1]), { size: _own, ...first } = words[0];
  const one: VoiceAction = { ...(drawing ? first : words[0]), text }, at = drawn >= 0 && drawn < last ? drawn : -1;
  return steps.flatMap((s, i) => [...(at < 0 && s === words[0] ? [one] : []), ...(taken.has(s) ? [] : [s]), ...(i === at ? [one] : [])]);
}
