import { raisedHands } from '../../shared/hands';
import { describeExact, plainTitle, isExact } from '../../shared/diagram/exact';
import { cardsHere, describeCard } from './cardRule';
import { GRADE_NAMES } from '../../shared/books';
import { labsForLesson } from '../../shared/books/labs';
import { bookKeyOf } from '../../shared/books/widget';
import { describeOrganised, isOrganised } from '../../shared/diagram/organise';
import { describeGraph } from '../../shared/diagram/plot';
import { partsOf } from '../../shared/diagram/names';
import { diagramParams } from '../../shared/diagram/params';
import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type RoomState, type VoiceAction } from '../../shared/types';
import { readingOrder } from '../../shared/readingOrder';
import { rowsOf } from '../../shared/textLines';
import { describeLab, type LabVoice } from '../../shared/lab/voice';
import { VOICE_COLOR_HEX } from '../../shared/voiceTools';

/**
 * What Lumina knows about the classroom when the teacher speaks: a short, private summary of the
 * teacher's screen. Items on the open slide get refs (#1, #2, …) that stay the same while they are on the board, so the AI can
 * say which one it means; the server turns the ref back into the real item before the step runs.
 */

export interface VoiceBoardContext {
  text: string;
  elementRefs: Map<string, string>;
  questionRefs: Map<string, string>;
}

export const short = (s: string, n: number) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

/** Rough box of an item on the 1600×900 board. */
export function elementBox(el: BoardElement): { x: number; y: number; w: number; h: number } | null {
  switch (el.kind) {
    case 'text': {
      const lines = el.text.split('\n');
      const w = Math.max(...lines.map((l) => l.length)) * el.fontSize * 0.56 + (el.boxColor ? 24 : 0);
      return { x: el.x, y: el.y, w, h: lines.length * el.fontSize * 1.3 + (el.boxColor ? 24 : 0) };
    }
    case 'math':
      return { x: el.x, y: el.y, w: Math.min(900, el.latex.length * el.fontSize * 0.45 + 20), h: el.fontSize * 1.8 };
    case 'image':
    case 'diagram':
      return { x: el.x, y: el.y, w: el.width, h: el.height };
    case 'shape':
      return { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) };
    case 'stroke': {
      if (!el.points.length) return null;
      const xs = el.points.map((p) => p.x);
      const ys = el.points.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
  }
}

/** "top-left", "center", … for where a box sits on the slide. */
/** Items listed in full, and listed at all (short), for the open slide. */
const MAX_DETAILED = 40;
const MAX_LISTED = 120;

export function placeName(box: { x: number; y: number; w: number; h: number }): string {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const col = cx < BOARD_WIDTH / 3 ? 'left' : cx < (BOARD_WIDTH * 2) / 3 ? '' : 'right';
  const row = cy < BOARD_HEIGHT / 3 ? 'top' : cy < (BOARD_HEIGHT * 2) / 3 ? '' : 'bottom';
  return [row, col].filter(Boolean).join('-') || 'center';
}

/** The palette name closest to a colour. */
export function colorName(hex: string): string {
  const parse = (h: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgb = parse(hex);
  if (!rgb) return hex;
  let best = 'black';
  let bestD = Infinity;
  for (const [name, h] of Object.entries(VOICE_COLOR_HEX)) {
    const c = parse(h)!;
    const d = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

/** How much of a text the AI is shown: what it can't see it would lose, or make up, when it writes the text again. */
export const TEXT_SHOWN = 900;
/** The text with its own lines told apart (⏎); a break made only because the line was full is none. */
export function wholeText(text: string): string {
  const lines = text.split('\n');
  return short(rowsOf(text).map((r) => lines.slice(r.from, r.to + 1).join(' ').trim()).join(' ⏎ '), TEXT_SHOWN);
}

export function describeElement(el: BoardElement): string {
  switch (el.kind) {
    case 'text':
      // A program keeps its spaces: in Python they are its structure.
      if (el.code) return `program (${el.code === 'python' ? 'Python' : 'ΓΛΩΣΣΑ'}) "${el.text.slice(0, 1200).replace(/\n/g, ' ⏎')}"`;
      return el.boxColor
        ? `sticky note (${el.boxColor}) "${short(el.text, 200)}"`
        : `text "${wholeText(el.text)}" ${colorName(el.color)} ${Math.round(el.fontSize)}px${el.fontWeight === 'bold' ? ' bold' : ''}`;
    case 'math':
      return `formula ${el.label ? `"${short(el.label, 40)}" ` : ''}$${short(el.latex, 240)}$ ${colorName(el.color)}`;
    case 'diagram': {
      const params = diagramParams(el.spec);
      if (el.spec.type === 'graph') {
        const set = params.length ? `; settable: ${params.map((p) => `${p.name}=${Number(p.value.toFixed(2))}`).join(', ')}` : '';
        return `graph "${short(el.spec.title || el.request || 'graph', 40)}" (${short(describeGraph(el.spec), 180)}${set})`;
      }
      const live = params.length ? `, settable: ${params.map((p) => `${p.name}=${Number(p.value.toFixed(2))}${p.unit && p.unit !== '°' ? ` ${p.unit}` : p.unit || ''}`).join(', ')}` : '';
      if (isOrganised(el.spec)) return `${short(el.spec.title || '', 60)} [${short(describeOrganised(el.spec), 500)}]`.trim();
      const hidden = el.names?.hidden.length ? `; ${el.names.hidden.length} of its ${partsOf(el.spec, el.layout).length} names are HIDDEN behind numbers to ask the class: never say them` : '';
      if (isExact(el.spec)) return `drawing "${short(plainTitle(el.spec, 'en'), 60)}" (${short(describeExact(el.spec), 330)}${live}${hidden})`;
      return `diagram "${short(el.spec.title || el.request || el.spec.type, 50)}" (${el.spec.type}${live}${hidden})`;
    }
    case 'shape':
      return el.cover ? 'cover (hides what is under it)' : `shape ${el.shapeType} ${colorName(el.color)}`;
    case 'image':
      return el.sketch ? `sketch "${short(el.label || 'sketch', 40)}"` : `image "${short(el.label || 'picture', 40)}"`;
    case 'stroke':
      return `handwriting ${colorName(el.color)}`;
  }
}

/**
 * Phase 20: stable refs. An item keeps its ref (#3) for as long as it is on the board, so a ref
 * Lumina read a few seconds ago still means the same item after something new is drawn above it.
 * New items get the next free number in reading order; numbers of removed items are not reused
 * while anything numbered is still on the board.
 */
const refRegistry = new Map<string, { next: number; byId: Map<string, number> }>();

function stableRefs(room: RoomState): { next: number; byId: Map<string, number> } {
  let reg = refRegistry.get(room.code);
  if (!reg) {
    reg = { next: 1, byId: new Map() };
    refRegistry.set(room.code, reg);
    if (refRegistry.size > 500) refRegistry.delete(refRegistry.keys().next().value as string);
  }
  const present = new Set<string>();
  for (const p of room.pages) for (const el of p.elements) present.add(el.id);
  for (const id of reg.byId.keys()) if (!present.has(id)) reg.byId.delete(id);
  if (!reg.byId.size) reg.next = 1;
  return reg;
}

export function buildVoiceContext(
  room: RoomState,
  extra: { recent?: string[]; selectedIds?: string[]; touchedId?: string; handwriting?: { items: Array<{ where: string; text: string }>; stale: boolean }; quizSubmitters?: string[]; slideTimes?: Map<string, number>; lab?: LabVoice } = {}
): VoiceBoardContext {
  const lines: string[] = [];
  const elementRefs = new Map<string, string>();
  const questionRefs = new Map<string, string>();
  const pageIdx = room.pages.findIndex((p) => p.id === room.currentPageId);
  const page = room.pages[pageIdx];

  lines.push(`Subject: ${room.subject || 'not set'}. Lesson language: ${room.language || 'not set'}.`);
  if (room.lesson) {
    const labs = labsForLesson(room.lesson).slice(0, 4);
    const beside = room.pinnedWidgets.some((w) => w.pageId === room.currentPageId && bookKeyOf(w.widgetKind));
    lines.push(`School book unit of this lesson: ${GRADE_NAMES[room.lesson.grade].el}, ${room.lesson.subject}, ${short([room.lesson.chapter, room.lesson.section].filter(Boolean).join(' / ') || room.lesson.book, 160)}${beside ? ' (its page is open on the slide)' : ''}.${labs.length ? ` Experiments that belong to it: ${labs.map((l) => `${l.id} (${l.title.el})`).join(', ')}.` : ''}`);
  }
  // Render's clock is UTC; a Greek class is in Athens.
  const greek = room.language === 'el';
  lines.push(`Today: ${new Date().toLocaleDateString(greek ? 'el-GR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...(greek ? { timeZone: 'Europe/Athens' } : {}) })}.`);
  lines.push(`Slides (${room.pages.length}, open = ${pageIdx + 1}): ${room.pages.slice(0, 40).map((p, i) => `${i + 1}. ${short(p.title, 40)}`).join(' | ')}`);
  if (page) {
    lines.push(`Open slide background: ${page.background}.`);
    // In reading order. Handwriting is summarised, not listed
    // stroke by stroke.
    const boxed = page.elements
      .map((el) => ({ el, box: elementBox(el) }))
      .filter((x): x is { el: BoardElement; box: NonNullable<ReturnType<typeof elementBox>> } => Boolean(x.box));
    const items = readingOrder(boxed.filter((x) => x.el.kind !== 'stroke'));
    const strokes = boxed.length - items.length;
    // Handwriting is placed, not just counted: "the pen work at top-left" then has a meaning.
    const inkAt = new Map<string, number>();
    boxed.filter((x) => x.el.kind === 'stroke').forEach((x) => inkAt.set(placeName(x.box), (inkAt.get(placeName(x.box)) || 0) + 1));
    const inkLine = strokes
      ? `Handwriting (${strokes} pen strokes): ${[...inkAt].sort((a, b) => b[1] - a[1]).map(([where, n]) => `${n} at ${where}`).join(', ')}.${
          extra.handwriting?.items.length
            ? ` It reads (from a picture of the slide${extra.handwriting.stale ? ', taken before the latest strokes' : ''}; may be imperfect): ${extra.handwriting.items.map((h) => `[${h.where}] ${h.text}`).join(' | ')}`
            : extra.handwriting
              ? ' A picture of it showed no readable writing.'
              : ' Its words are not known yet.'
        }`
      : '';
    const selected = new Set(extra.selectedIds || []);
    const cards = cardsHere(room), beside = cards.length ? ' Beside the cards below.' : '';
    if (!items.length) lines.push(strokes ? `Open slide: only handwriting.${beside} ${inkLine}` : cards.length ? 'Open slide: nothing written or drawn, only the cards below.' : 'Open slide: empty.');
    else {
      lines.push(`Items on the open slide (in reading order; newest is marked${items.some((x) => describeElement(x.el).includes(' ⏎ ')) ? '; ⏎ = a new line' : ''}):`);
      const newest = items.reduce((a, b) => (b.el.createdAt > a.el.createdAt ? b : a), items[0]);
      const picked: string[] = [];
      const reg = stableRefs(room);
      items.slice(0, MAX_LISTED).forEach((x, i) => {
        let n = reg.byId.get(x.el.id);
        if (!n) {
          n = reg.next++;
          reg.byId.set(x.el.id, n);
        }
        const ref = `#${n}`;
        elementRefs.set(ref, x.el.id);
        if (selected.has(x.el.id)) picked.push(ref);
        // The first ones in full; the rest short, so a busy slide still fits.
        const what = i < MAX_DETAILED ? describeElement(x.el) : short(describeElement(x.el), 40);
        lines.push(`${ref} ${what} at ${placeName(x.box)}${x === newest ? ' (newest)' : ''}${selected.has(x.el.id) ? ' (SELECTED)' : ''}`);
      });
      if (items.length > MAX_LISTED) lines.push(`…and ${items.length - MAX_LISTED} more items.`);
      if (inkLine) lines.push(inkLine);
      if (picked.length) lines.push(`The teacher has selected ${picked.join(', ')}: "this", "that", "it" mean ${picked.length === 1 ? 'it' : 'them'}.`);
      else {
        const last = [...elementRefs].find(([, id]) => id === extra.touchedId)?.[0];
        if (last) lines.push(`Lumina last wrote or changed ${last}: "it" means ${last}, not the newest item.`);
      }
    }
    if (cards.length) {
      lines.push('Cards lying on the open slide (clearing the board removes them too; each can be removed, moved, made bigger or smaller, or kept, by its ref):');
      const reg = stableRefs(room);
      for (const w of cards) {
        const n = reg.byId.get(w.id) ?? reg.next++;
        reg.byId.set(w.id, n);
        elementRefs.set(`#${n}`, w.id);
        lines.push(`#${n} ${describeCard(w, room)} at ${placeName({ x: w.x, y: w.y, w: w.width, h: w.height })}${w.id === extra.touchedId ? ' (just opened or changed: "it")' : ''}`);
      }
    }
    if (extra.lab) lines.push(describeLab(extra.lab));
    const pins = room.confusionPins.filter((p) => p.pageId === page.id && !p.resolved).length;
    if (pins) lines.push(`Students marked ${pins} confusing spot${pins === 1 ? '' : 's'} on this slide.`);
  }

  const online = room.students.filter((s) => s.online);
  lines.push(online.length ? `Students connected (${online.length}): ${online.slice(0, 60).map((s) => s.name).join(', ')}` : 'Students connected: none.');
  const lost = online.filter((s) => s.pulse !== 'following');
  const hands = raisedHands(room.students);
  if (hands.length) lines.push(`Raised hands, first come first: ${hands.slice(0, 30).map((s) => s.name).join(', ')}`);
  if (lost.length) lines.push(`Students signalling trouble: ${lost.map((s) => `${s.name} (${s.pulse === 'lost' ? 'lost' : 'slow down'})`).join(', ')}`);
  if (room.waitingStudents.length) lines.push(`Waiting to be let in: ${room.waitingStudents.map((s) => s.name).join(', ')}`);
  lines.push(
    `Room: ${room.locked ? 'locked' : 'open'}; exam mode ${room.examLockActive ? 'on' : 'off'}; students drawing together ${room.coDrawEnabled ? 'on' : 'off'}; chalk ${
      room.chalkHolderClientId ? `with ${room.students.find((s) => s.clientId === room.chalkHolderClientId)?.name || 'a student'}` : 'with the teacher'
    }.`
  );
  // Clock facts are cheap, so they ride along in the summary: "how long on this slide?" needs no look-up round.
  if (room.sessionStartedAt) {
    const onSlide = page && extra.slideTimes?.get(page.id);
    lines.push(`Lesson time: ${Math.max(0, Math.round((Date.now() - room.sessionStartedAt) / 60000))} min${onSlide ? `; on the open slide ${Math.max(1, Math.round(onSlide / 60000))} min` : ''}.`);
  }
  if (room.classTimer) {
    const left = room.classTimer.endsAt ? Math.max(0, Math.round((room.classTimer.endsAt - Date.now()) / 1000)) : room.classTimer.remainingSeconds;
    lines.push(`Timer: ${room.classTimer.running ? 'running' : 'paused'}, ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left.`);
  }
  if (room.scoreboard) lines.push(`Scoreboard: ${room.scoreboard.teams.map((t) => `${t.name} ${t.points}`).join(', ')}.`);
  if (room.activePoll) {
    const p = room.activePoll;
    const notVoted = online.filter((s) => !p.votedClientIds.includes(s.clientId)).map((s) => s.name);
    lines.push(
      `Poll (${p.closed ? 'closed' : 'open'}): "${short(p.question, 80)}" — ${p.options.map((o) => `${short(o.label, 30)}: ${o.votes}`).join(', ')}${
        notVoted.length ? `. Not voted: ${notVoted.slice(0, 30).join(', ')}` : ''
      }`
    );
  }
  const open = room.artifacts.find((a) => a.id === room.activeArtifactId);
  if (open) lines.push(`Shown to students: ${open.kind} "${short(open.title, 60)}".`);
  if (extra.quizSubmitters) {
    const done = new Set(extra.quizSubmitters);
    const missing = online.filter((s) => !done.has(s.name)).map((s) => s.name);
    lines.push(`Quiz answered by ${done.size}${missing.length ? `; not yet: ${missing.slice(0, 30).join(', ')}` : ''}.`);
  }
  const qs = room.questions.filter((q) => !q.answered || q.pinned).slice(-12);
  if (qs.length) {
    lines.push('Student questions (Q&A):');
    qs.forEach((q, i) => {
      const ref = `q${i + 1}`;
      questionRefs.set(ref, q.id);
      lines.push(`${ref} "${short(q.text, 90)}" by ${q.anonymous ? 'anonymous' : q.authorName}${q.pinned ? ', pinned' : ''}${q.answered ? ', answered' : ''}, ${q.upvotes} upvotes`);
    });
  }
  if (room.miniBoardPrompt) {
    const boards = Object.values(room.miniBoards);
    lines.push(`Mini-board task: "${short(room.miniBoardPrompt.prompt, 80)}"; ${boards.filter((b) => b.submitted).length} of ${boards.length} submitted.`);
  }
  const notes = room.liveNotes?.doc.sections || [];
  if (notes.length) {
    let budget = 1400;
    const parts: string[] = [];
    for (const s of notes) {
      const line = `${s.heading}: ${s.points.join('; ')}${s.formulas.length ? ` [${s.formulas.join('; ')}]` : ''}`;
      if (budget - line.length < 0) break;
      budget -= line.length;
      parts.push(line);
    }
    lines.push(`Lesson notes so far: ${parts.join(' || ')}`);
  }
  if (extra.recent?.length) lines.push(`Lumina just did (newest last): ${extra.recent.slice(-3).map((r) => `"${short(r, 60)}"`).join(', ')}`);
  return { text: lines.join('\n'), elementRefs, questionRefs };
}

const fold = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ς/g, 'σ')
    .trim();

/** The closest name in a list (first names, misheard spellings), or null when nothing is close. */
export function closestName<T extends { name: string }>(spoken: string, people: T[]): T | null {
  const target = fold(spoken);
  if (!target) return null;
  const distance = (a: string, b: string) => {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[a.length][b.length];
  };
  let best: { p: T; score: number } | null = null;
  for (const p of people) {
    const name = fold(p.name);
    if (!name) continue;
    const words = name.split(/\s+/);
    const score = Math.min(distance(target, name), ...words.map((w) => distance(target, w) + (w.startsWith(target.slice(0, 3)) ? 0 : 1)));
    if (!best || score < best.score) best = { p, score };
  }
  return best && best.score <= Math.max(1, Math.floor(target.length / 3)) ? best.p : null;
}

/**
 * Turns the AI's refs into real ids. A step whose item, question or student can't be found
 * becomes `none` with a clear reason, so nothing runs on the wrong thing.
 */
export function resolveVoiceStep(step: VoiceAction, room: RoomState, ctx: VoiceBoardContext): VoiceAction {
  /** Still there: writing, a drawing, or a card. */
  const exists = (id: string) => room.pages.some((p) => p.elements.some((el) => el.id === id)) || (room.pinnedWidgets ?? []).some((w) => w.id === id);
  const needsElement =
    ['edit_element', 'move_element', 'delete_element', 'highlight_element', 'connect_elements', 'mark_element', 'copy_element', 'move_to_slide'].includes(step.kind) ||
    ((step.kind === 'cover' || step.kind === 'uncover' || step.kind === 'organise' || step.kind === 'text_lines' || step.kind === 'instrument' || step.kind === 'write_program') && Boolean(step.target)) ||
    (step.kind === 'zoom_view' && step.zoom === 'focus') ||
    // A diagram parameter: with no item named, the teacher's screen picks the open experiment or the one live diagram.
    ((step.kind === 'set_parameter' || step.kind === 'animate_parameter') && /^#?\d+$/.test(step.target?.trim() ?? ''));
  // A graph to add to, or a drawing to change: with no item named, the step finds it by itself.
  if ((step.kind === 'plot' || step.kind === 'draw_diagram') && step.target) {
    const id = ctx.elementRefs.get(step.target.trim().replace(/^(?!#)/, '#'));
    const drawing = room.pages.flatMap((p) => p.elements).find((el) => el.id === id && el.kind === 'diagram');
    return { ...step, target: undefined, elementId: drawing?.id };
  }
  if ((step.kind === 'clear_board' && (step.keep || step.only)) || (step.kind === 'arrange' && step.only?.length)) {
    const refs = (step.keep || step.only)!;
    const ids = refs.map((r) => ctx.elementRefs.get(r.trim().replace(/^(?!#)/, '#')));
    // One that is not understood could be lost with the rest: nothing is wiped.
    if (ids.some((id) => !id)) return { kind: 'none', reply: 'I couldn’t tell which item on the slide you meant.' };
    return { ...step, elementIds: ids as string[] };
  }
  // «γράψε το … και υπογράμμισέ το»: what the step before makes has no ref yet; the screen knows it.
  if (needsElement && /^#?(?:new|last|it)$/i.test(step.target?.trim() ?? '')) {
    if (step.kind !== 'connect_elements') return { ...step, elementId: 'new' };
  }
  // One word is found by itself; the item it is in may not be named.
  if (step.kind === 'highlight_element' && step.text && !ctx.elementRefs.has((step.target || '').trim().replace(/^(?!#)/, '#'))) return { ...step, target: undefined, elementId: undefined };
  if (needsElement) {
    const ref = (step.target || '').trim().replace(/^(?!#)/, '#');
    const id = ctx.elementRefs.get(ref);
    if (!id) return { kind: 'none', reply: 'I couldn’t tell which item on the slide you meant.' };
    // The summary may be a few seconds old: never act on an item that has since been removed.
    if (!exists(id)) return { kind: 'none', reply: 'That item is no longer on the board.' };
    if (step.kind === 'connect_elements') {
      const toRef = (step.toTarget || '').trim().replace(/^(?!#)/, '#');
      const toId = ctx.elementRefs.get(toRef);
      if (!toId || toId === id) return { kind: 'none', reply: 'I couldn’t tell which two items to connect.' };
      if (!exists(toId)) return { kind: 'none', reply: 'That item is no longer on the board.' };
      return { ...step, target: ref, elementId: id, toTarget: toRef, toElementId: toId };
    }
    if (step.kind === 'move_element') {
      const near = step.toTarget ? ctx.elementRefs.get(step.toTarget.trim().replace(/^(?!#)/, '#')) : undefined;
      if (step.toTarget ? !near || near === id : !step.position && !step.nudge) return { kind: 'none', reply: 'Which item, and where to?' };
      if (near && !exists(near)) return { kind: 'none', reply: 'That item is no longer on the board.' };
      if (near) return { ...step, target: ref, elementId: id, near, side: step.side ?? 'beside', position: undefined };
    }
    return { ...step, target: ref, elementId: id };
  }
  if (step.kind === 'qa_pin' || step.kind === 'qa_answered') {
    const ref = (step.target || '').trim().toLowerCase().replace(/^(?!q)/, 'q');
    const id = ctx.questionRefs.get(ref);
    if (!id) return { kind: 'none', reply: 'I couldn’t find that student question.' };
    return { ...step, target: ref, questionId: id };
  }
  if (step.kind === 'zoom_view' && step.zoom !== 'focus') return { ...step, target: undefined, elementId: undefined };
  if (step.kind === 'give_chalk' || step.kind === 'message_student') {
    const who = closestName(step.studentName || '', room.students.filter((s) => s.online));
    if (!who) return { kind: 'none', reply: `No student called “${step.studentName}” is connected.` };
    return { ...step, studentName: who.name, studentClientId: who.clientId };
  }
  if (step.kind === 'raised_hands' && step.studentName) {
    const who = closestName(step.studentName, room.students.filter((s) => s.online));
    if (!who) return { kind: 'none', reply: `No student called “${step.studentName}” is connected.` };
    return { ...step, studentName: who.name, studentClientId: who.clientId };
  }
  if (step.kind === 'admit_student') {
    if (/^(all|everyone|everybody|ολοι|ολουσ|ολεσ)$/.test(fold(step.studentName || ''))) return { ...step, studentName: 'all' };
    const who = closestName(step.studentName || '', room.waitingStudents);
    if (!who) return { kind: 'none', reply: `Nobody called “${step.studentName}” is waiting to come in.` };
    return { ...step, studentName: who.name, studentClientId: who.clientId };
  }
  return step;
}
