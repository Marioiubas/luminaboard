import { GRADE_NAMES } from '../../shared/books';
import type { LessonChapter } from '../../shared/books/types';
import { findUnit } from '../../shared/books/find';
import { drawingWords } from '../../shared/diagram/organise';
import type { BoardElement, CopilotBlock, RoomState, VoiceAction } from '../../shared/types';
import { latexToUnicode, plainSubscripts, pointDecimals, richTextToUnicode } from '../../shared/latexUnicode';
import { greekFigures, toGreekNotation } from '../../shared/mathText';
import { finalSigmas } from '../../shared/greekText';
import { foldForMatch } from '../../shared/commonFormulas';
import { currentAbortSignal } from './abortScope';
import { SCENE_KINDS } from '../../shared/diagram/scene';
import { rightForces } from '../../shared/diagram/sceneForces';
import { plainTitle } from '../../shared/diagram/exact';
import { findScene } from '../../shared/diagram/scenes';
import { exactDrawing } from './exactDrawing';
import { NOTES_PROMPT, SCENE_PROMPT } from '../prompts/liveLesson';
import { currentAIContext } from '../aiContext';
import { layoutSpec } from './diagramEngine';
import { either, fields, list, text, whole, yesNo } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { inGlossa, programsIn } from '../../shared/lab/program';
import { classicProgram, commandLines, englishTerms, glossaSlips, schoolTerms, wellAccented, withDiv, withoutAsides, withoutEnglishTwin, withoutValue } from './schoolTerms';
import { parseMath, variablesIn } from '../../shared/math/equivalence';
import { checkSteps } from '../../shared/math/steps';
import { numberOf } from '../../shared/math/study';

/**
 * The two things Lumina makes from an idea instead of a formula: a picture of it (`visualise`) and
 * notes on it (`write_notes`). Both see what is already on the slide.
 */

const greekClass = (room: RoomState, said: string) => (currentAIContext()?.language ?? room.language ?? (/[\u0370-\u03ff]/.test(said) ? 'el' : 'en')) === 'el';

/** The words and formulas on the open slide, for "visualise them" and so nothing is written twice. */
export function slideWords(room: RoomState, most = 1800): string {
  const page = room.pages.find((p) => p.id === room.currentPageId);
  const words = (el: BoardElement): string => (el.kind === 'text' ? el.text.replace(/\s+/g, ' ') : el.kind === 'math' ? `$${el.latex}$` : el.kind === 'diagram' ? `(a drawing: ${drawingWords(el.spec, el.request)})` : '');
  return (page?.elements || []).map(words).filter(Boolean).join('\n').slice(0, most);
}

/** The drawing a formula was just written beside, and that formula: what the lines under it are about. */
export function itemShown(id: string | undefined, steps: VoiceAction[], room: RoomState): string {
  const el = room.pages.flatMap((p) => p.elements).find((e) => e.id === id), formula = steps.find((s) => s.kind === 'write_formula')?.latex;
  return `${el?.kind === 'diagram' ? drawingWords(el.spec, el.request) : 'what is on the slide'}${formula ? `. This formula was just written beside it: $${formula}$` : ''}`;
}

/**
 * A part in one of five forms, every field filled in. One form with fifteen optional fields was refused as
 * too complex, every time: the reply was then held to nothing, and now and then nothing could be drawn from it.
 */
const PLACE = { x: whole, y: whole };
const LOOK = { text: text(), color: text(['usual', 'black', 'grey', 'red', 'blue', 'green', 'orange', 'yellow', 'purple', 'cyan', 'pink', 'brown']) };
const LINES = ['arrow', 'line', 'wave'], LEVELS = ['gas', 'beaker', 'piston', 'thermometer', 'lamp'], CURVES = ['graph', 'bars'];
const PART = either(
  fields({ kind: text(LINES), ...PLACE, x2: whole, y2: whole, bend: list(whole), ...LOOK, dashed: yesNo }),
  fields({ kind: text(['cycle']), steps: list(fields({ text: text(), then: text(), color: LOOK.color })) }),
  fields({ kind: text(LEVELS), ...PLACE, w: whole, h: whole, level: whole, ...LOOK }),
  fields({ kind: text(CURVES), ...PLACE, w: whole, h: whole, expr: text(), expr2: text(), tangentAt: text(), from: text(), to: text(), ...LOOK }),
  fields({ kind: text(SCENE_KINDS.filter((k) => ![...LINES, ...LEVELS, ...CURVES].includes(k))), ...PLACE, w: whole, h: whole, ...LOOK }),
);
const SCENE_FORM = fields({ title: text(), panels: list(fields({ title: text(), caption: text(), parts: list(PART) })), reply: text() });

export async function visualise(step: VoiceAction, room: RoomState): Promise<VoiceAction> {
  const what = (step.text || '').trim();
  if (!what) return { kind: 'none', reply: 'What should I show?' };
  const greek = greekClass(room, what);
  const lang = greek ? 'el' : 'en';
  const exact = exactDrawing(what);
  const ready = exact ? { ...exact, title: plainTitle(exact, lang) } : findScene(what, lang, slideWords(room));
  const made = (raw: unknown): VoiceAction | null => {
    const scene = layoutSpec(raw, lang);
    const out = !ready && scene?.spec.type === 'scene' ? layoutSpec(rightForces(scene.spec, what), lang) : scene;
    return out && { ...step, label: out.spec.title, diagram: { spec: out.spec, layout: out.layout } };
  };
  if (ready) return made(ready)!;
  const ask = (more: string) => runConfiguredJsonAI({
    memory: false,
    systemPrompt: SCENE_PROMPT,
    schema: SCENE_FORM,
    userPrompt: [room.subject ? `Lesson subject: ${room.subject}` : '', `Class language: ${greek ? 'Greek' : 'English'}`, `On the slide now:\n${slideWords(room) || '(empty)'}`, `Show: ${what}`, more].filter(Boolean).join('\n'),
    maxTokens: 3200,
    fast: true,
    timeoutMs: 24000,
  });
  const read = (raw: Record<string, unknown>) => {
    const panels = panelsOf(raw);
    return { drawn: panels.length ? made({ ...raw, panels, type: 'scene' }) : null, reply: typeof raw.reply === 'string' ? raw.reply.trim().slice(0, 300) : '' };
  };
  const ai = await ask('');
  if (!ai) return { kind: 'none', reply: 'This needs an AI key.' };
  let { drawn, reply } = read(ai.raw);
  // Now and then the form comes back empty, with no question either: the same request is drawn the second time.
  if (!drawn && !reply) {
    // Its shape only, never what was said.
    console.warn(`[visualise] nothing to draw in the reply: ${Object.keys(ai.raw).join(', ') || 'empty'}, ${panelsOf(ai.raw).length} panels`);
    const again = await ask('Your last answer had no parts in it. Draw it now, with the nearest parts there are.');
    if (again) ({ drawn, reply } = read(again.raw));
  }
  return drawn ?? { kind: 'none', reply: reply || 'I couldn’t tell what to draw.' };
}

/** The panels of a reply; a single picture whose parts come without a panel around them is one too. */
export function panelsOf(raw: Record<string, unknown>): unknown[] {
  if (Array.isArray(raw.panels) && raw.panels.length) return raw.panels.map(readPanel);
  return Array.isArray(raw.parts) && raw.parts.length ? [readPanel({ caption: raw.caption, parts: raw.parts })] : [];
}

/** The form has whole numbers only (a level is a percentage) and no field left out: 0 is the usual size. */
function readPanel(raw: unknown): unknown {
  const p = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const parts = (Array.isArray(p.parts) ? p.parts : []).map((part) => {
    if (!part || typeof part !== 'object') return part;
    const { w, h, level, bend, ...q } = part as Record<string, unknown>;
    if (Number(w) > 0) q.w = w;
    if (Number(h) > 0) q.h = h;
    if (typeof level === 'number') q.level = level / 100;
    if (Array.isArray(bend) && bend.length === 2) [q.bendX, q.bendY] = bend;
    return q;
  });
  return { ...p, parts };
}

/**
 * A sentence of the notes, cut where a formula cannot be read as plain symbols (limits of an integral,
 * a limit, a long fraction): that formula gets a line of its own.
 */
export function noteSentence(content: string): Array<{ math: boolean; s: string }> {
  const hard = (l: string) => { const u = plainSubscripts(latexToUnicode(l)); return /[_^]/.test(u) || (/\\[dt]?frac/.test(l) && u.length > 16); };
  const out: Array<{ math: boolean; s: string }> = [];
  let words = '';
  const flush = () => { if (/[\p{L}\p{N}]/u.test(words)) out.push({ math: false, s: words.trim() }); words = ''; };
  for (let p of content.replace(/\$\$/g, '$').split(/(\$[^$]+\$)/)) {
    const last = out[out.length - 1];
    // «… = 98$ J, so»: the unit stays with its number, it does not start the next line.
    const unit = !words && last?.math ? UNIT_AFTER.exec(p) : null;
    if (unit) {
      last.s += `\\ \\text{${unit[1]}}`;
      p = p.slice(unit[0].length);
    }
    if (!/^\$[^$]+\$$/.test(p) || !hard(p.slice(1, -1))) { words += words || !out.length ? p : p.replace(/^[\s.,;:·]+/, ''); continue; }
    flush();
    out.push({ math: true, s: p.slice(1, -1).trim() });
  }
  flush();
  return out;
}

const onceKey = (latex: string): string => latexToUnicode(latex.replace(/\\[,;!]/g, '')).replace(/\s/g, '');

/**
 * A formula that is already in the notes is not given a second line. When the sentence goes on after it, it is
 * said inside the sentence, which would otherwise lose a word.
 */
function keepSentences(parts: ReturnType<typeof noteSentence>, written: Set<string>): ReturnType<typeof noteSentence> {
  const out: ReturnType<typeof noteSentence> = [];
  let joined = false;
  parts.forEach((p, i) => {
    const before = out[out.length - 1];
    if (p.math && before && !before.math && parts[i + 1] && !parts[i + 1].math && (written.has(onceKey(p.s)) || written.has(onceKey(toGreekNotation(p.s))))) {
      before.s += ` $${p.s}$`;
      joined = true;
    } else if (joined) {
      before.s += ` ${p.s}`;
      joined = false;
    } else out.push({ ...p });
  });
  return out;
}

const UNIT_AFTER = /^\s*((?:[kmMcμn]?(?:m|g|s|N|J|W|V|A|Pa|Hz|C|T|F|L|mol)|Ω|K|rad|atm|bar|°C|€|h|min)(?:[²³]|[/·](?:s|m|kg|mol|L|h|C|K)[²³]?)*)(?=\s*(?:[.,;:)]|$))/u;

const NOTE_BLOCKS = ['heading', 'text', 'bullet', 'math', 'example'];
const NOTES_FORM = fields({ title: text(), blocks: list(fields({ type: text(NOTE_BLOCKS), content: text() })), reply: text() });

/** «The first three laws of thermodynamics»: the count leaves the zeroth out. */
function firstThree(topic: string): boolean {
  const t = foldForMatch(topic).replace(/ς/g, 'σ');
  return /θερμοδυναμικ|thermodynamic/.test(t) && /πρωτ(?:οι|ουσ|ων) τρ|τρεισ πρωτ|τριων πρωτ|first (?:three|3)/.test(t) && !/μηδενικ|zeroth/.test(t);
}

/** Notes that follow a unit of the school book: its place, and the names of its sections. Never its text. */
export interface NotesUnit {
  chapter: LessonChapter;
  focus?: string;
  /** The teacher's own words for it, which may name one thing inside the unit («θεώρημα Rolle»). */
  about?: string;
  lines: string[];
  /** They stand next to the page itself. */
  beside?: boolean;
}

const unitNote = (u: NotesUnit): string =>
  [
    `These notes go with one unit of the class's school book: ${u.chapter.subject}, ${GRADE_NAMES[u.chapter.grade].el}, «${u.chapter.chapter ?? u.chapter.book}»${u.chapter.section ? `, «${u.chapter.section}»` : ''}${u.focus ? `, section «${u.focus}»` : ''}.`,
    u.lines.length ? `Its sections, in the book's order (follow them, a heading for each that matters): ${u.lines.map((l) => `«${l}»`).join('; ')}.` : '',
    u.about ? `The teacher called it «${u.about}». If those words name one thing inside the unit (a theorem, a law, a method, a phenomenon), the notes and their title are about that one thing, and the rest of the unit comes in only where it is needed for it.` : '',
    'Teach that unit at the level of that class: only what such a class has met by then, with the names and symbols a Greek school book uses. You do not see the book: write your own words, never quote it or name its pages, examples or exercise numbers.',
    u.beside ? 'They stand in one narrow column beside the page: 7 to 9 blocks in all, short sentences, no table.' : '',
  ].filter(Boolean).join('\n');

/** The class's level for a topic without a unit. A topic of another lesson is not measured against this one. */
function levelNote(topic: string, room: RoomState): string {
  const at = room.lesson;
  if (!at) return '';
  const found = findUnit(topic, { at, room: room.subject });
  const subjects = (found.unit ? [found.unit] : found.choices ?? []).map((u) => u.chapter.subject);
  if (subjects.length && !subjects.includes(at.subject)) return '';
  return `The class is ${GRADE_NAMES[at.grade].el}, now at ${at.subject}, «${at.section ?? at.chapter ?? at.book}»: that is for the level only. Never write in the notes about the lesson, the unit, or whether the topic belongs to it.`;
}

/** Plain English words in Greek notes. Names (Newton), symbols, units and what stands in a formula are none. */
export function englishWords(blocks: unknown): string[] {
  const texts = (Array.isArray(blocks) ? blocks : []).map((b) => (b && typeof b === 'object' && (b as { type?: unknown }).type !== 'math' ? String((b as { content?: unknown }).content ?? '') : ''));
  return [...new Set(texts.flatMap((t) => (/[α-ω]/i.test(t) ? t.replace(/https?:\S+|\b(?:laser|radar|sonar|internet|online)\b|\$[^$]*\$|\\[a-z]+|\([^)]*\)|«[^»]*»/gi, ' ').match(/(?<![\p{L}\d_./-])[a-z]{5,}(?![\p{L}\d_./(-])/gu) ?? [] : [])))];
}

/** A text that is too long ends with its last whole sentence, never in the middle of a word. */
export function wholeSentences(text: string, most: number): string {
  if (text.length <= most) return text;
  const cut = text.slice(0, most), end = Math.max(...['. ', '.\n', '; ', '! ', '· '].map((e) => cut.lastIndexOf(e)));
  return end > most / 3 ? cut.slice(0, end + 1).replace(/·$/, '.') : `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

/** An exercise is not notes: its words, then how it is solved, and no theory. */
function exerciseNote(step: VoiceAction, greek: boolean): string {
  const n = step.questionCount ?? 1, solved = step.length === 'solved';
  return [
    `Length: ${n > 1 ? `${n} exercises, numbered "1. ", "2. "` : 'one exercise'} and nothing else: no heading "Exercise", no theory, no definition, no method, no advice. This replaces the order of the notes.`,
    step.topic ? `The teacher asked for: "${step.topic.slice(0, 300)}". Keep to every wish in it. A harder one needs two or three different ideas one after the other, not bigger numbers.` : '',
    `${n > 1 ? 'Each: one' : 'First one'} text block with the whole exercise: everything that is given, with its number and unit, and what is asked. At most 60 words${solved ? ', with one or two questions' : ''}. It can be solved from these words alone, without the slide. Choose its numbers after you have solved it, so that what it says really happens with them: a body that is said to slide, to rise or to stop does so. Nothing in it contradicts the solution. Take g = 10 m/s² when it is needed, and say so.`,
    solved
      ? `Then ${n > 1 ? '' : `a heading "${greek ? 'Λύση' : 'Solution'}", then `}the solution in at most 4 steps, since it stands in a narrow column: each step is one text of at most 12 words for what is done and one math block: the formula, the numbers put in, the result with its unit in \text{}. Last a text "${greek ? 'Απάντηση' : 'Answer'}: …". Work out every number twice in your head: no line that says so.`
      : 'Neither the answer nor a hint.',
  ].filter(Boolean).join('\n');
}

/** «α = 20/4 = 6»: two plain numbers said to be equal that are not, beyond any rounding. */
function badSum(latex: string): boolean {
  const flat = latex.replace(/,\s*\\q?quad(?![a-z])/g, ' \\to ').replace(/\\(?:left|right|,|;|!|quad|qquad)(?![a-z])/g, ' ').replace(/\\ /g, ' ').replace(/\\(?:approx|simeq|cong)(?![a-z])|≈/g, '=');
  return flat.split(/\\(?:Rightarrow|Leftrightarrow|implies|iff|to)(?![a-z])|⇒|⇔|→/).some((part) => {
    const said = part.split('=').map((s) => {
      const unit = /(?:\\(?:text|mathrm)\{([^{}]*)\}(?:\/\\(?:text|mathrm)\{[^{}]*\})?(?:\^\{?-?\d\}?)?|\\Omega|\\%|%)\s*$/.exec(s), body = (unit ? s.slice(0, unit.index) : s).replace(/(\d)\{,\}(?=\d)/g, '$1.').trim();
      try {
        const n = body && !/\\(?:text|mathrm)|%/.test(body) ? parseMath(body) : null;
        const v = n && !variablesIn(n).size ? numberOf(n, 0) : NaN;
        const shown = /^-?\d+(?:(?:[.,]|\{,\})(\d+))?$/.exec(body);
        return { v, unit: unit?.[0].replace(/\s/g, '') ?? '', step: shown ? 10 ** -(shown[1]?.length ?? 0) : 0 };
      } catch { return { v: NaN, unit: '', step: 0 }; }
    });
    return said.some((b, i) => {
      const a = said[i - 1];
      if (!a || !Number.isFinite(a.v) || !Number.isFinite(b.v) || (a.unit && b.unit && a.unit !== b.unit)) return false;
      const off = (x: number, y: number) => Math.abs(x - y) > Math.max(0.02 * Math.max(Math.abs(x), Math.abs(y)), a.step < 1 ? a.step : 0, b.step < 1 ? b.step : 0);
      // «0,75 = 75%», and «3/4 · 100 = 75%» as many write it.
      return off(a.v, b.v) && (!/%/.test(b.unit) || off(a.v * 100, b.v));
    });
  });
}

/** The calculations of a solution that are wrong for certain, each looked at by itself. */
export function wrongLines(blocks: unknown, greek: boolean): string[] {
  const maths = (Array.isArray(blocks) ? blocks : []).flatMap((b) => (b && typeof b === 'object' && (b as { type?: unknown }).type === 'math' && typeof (b as { content?: unknown }).content === 'string' ? [(b as { content: string }).content] : []));
  // The exact checker takes a rounded number for a wrong one: it judges the lines that have none.
  return maths.filter((m) => { if (badSum(m)) return true; if (/\d(?:[.,]|\{,\})\d|%/.test(m)) return false; try { return checkSteps(m.replace(/\s+/g, ' '), greek ? 'el' : 'en').lines.some((l) => l.status === 'wrong'); } catch { return false; } }).map((m) => m.slice(0, 200)).slice(0, 4);
}

export async function writeNotes(step: VoiceAction, room: RoomState, unit?: NotesUnit, drawing?: string): Promise<VoiceAction> {
  const topic = (step.text || '').trim();
  if (!topic) return { kind: 'none', reply: 'Notes about what?' };
  const greek = greekClass(room, topic);
  const short = step.length === 'short', conclusion = step.length === 'conclusion', aside = step.length === 'aside', task = step.length === 'exercise' || step.length === 'solved';
  // An exercise is thought out before it is written, for as long as the teacher is told to wait; notes are written at once.
  const until = Date.now() + 26_000;
  const terms = greek ? schoolTerms(topic, room.subject) : '';
  const ask = (more = '', think = task) => runConfiguredJsonAI({
    memory: false,
    systemPrompt: NOTES_PROMPT,
    schema: NOTES_FORM,
    userPrompt: [
      room.subject ? `Lesson subject: ${room.subject}` : '',
      `Class language: ${greek ? 'Greek' : 'English'}`,
      aside && !step.near ? 'Length: one text block of two or three short sentences, at most 45 words in all, no heading, no list, no title. It explains that one point of what is on the slide, and nothing else.' : aside ? 'Length: one text block of two or three short sentences, at most 45 words in all, no heading, no list, no title. It stands right under the formula: say what the formula says and what its letters are, and, if there is room, what it gives with the numbers of the drawing.' : conclusion ? 'Length: one text block of two short sentences, at most 35 words in all, no heading, no list, no formula. Only the conclusion of the experiment: what it shows and why. Do not speak of the slide, the drawing or the simulation.' : task ? exerciseNote(step, greek) : `Length: ${short ? 'short (4 to 6 blocks in all)' : 'full'}`,
      `On the slide now (do not write any of it again):\n${slideWords(room) || '(empty)'}`,
      task ? `Exercise on the experiment: ${topic}` : `Notes on: ${topic}`,
      unit ? unitNote(unit) : levelNote(topic, room),
      terms,
      drawing && task ? `The experiment on the slide: ${drawing}. Its letters are the ones to use; the numbers may be others.` : drawing ? `A drawing stands beside the notes. It shows: ${drawing}. Any example in the notes is this very one: the same numbers and letters, no others.` : '',
      firstThree(topic) ? 'These are the 1st, the 2nd and the 3rd law, three in all. Leave the zeroth law out.' : '',
      more,
    ].filter(Boolean).join('\n'),
    maxTokens: 2200,
    fast: !think,
    brief: think,
    timeoutMs: !task ? 24000 : think ? Math.min(17_000, until - Date.now()) : Math.max(1500, until - Date.now()),
  });
  let ai = await ask().catch((err) => { if (!task || currentAbortSignal()?.aborted) throw err; console.warn(`[notes] the exercise was not ready in time, asked for without thinking. ${(err as Error).message}`); return ask('', false); });
  if (!ai) return { kind: 'none', reply: 'This needs an AI key.' };
  const english = (blocks: unknown): string[] => (terms ? englishTerms((Array.isArray(blocks) ? blocks : []).map((b) => { const part = b as { type?: unknown; content?: unknown } | null; if (!part || part.type === 'math' || typeof part.content !== 'string') return ''; part.content = withoutEnglishTwin(part.content); return part.content; }).join('\n')) : englishWords(blocks));
  const slips = terms ? english(ai.raw.blocks).filter((w) => !new RegExp(`\\b${w}\\b`, 'i').test(topic)) : greek && !/πληροφορικ|αγγλικ|informatics|english/i.test(room.subject ?? '') ? englishWords(ai.raw.blocks).filter((w) => !new RegExp(`\\b${w}\\b`, 'i').test(topic)) : [];
  // Now and then one word of a Greek sentence comes in English («του βάρους parallel στο επίπεδο»).
  const wrongFacts = (blocks: unknown): string[] => (terms ? glossaSlips((Array.isArray(blocks) ? blocks : []).map((b) => String((b as { content?: unknown } | null)?.content ?? '')).join('\n')) : []), facts = wrongFacts(ai.raw.blocks);
  if (terms && (slips.length || facts.length)) {
    const again = await ask([slips.length ? `Every word in Greek. In your last answer these were English: ${slips.join(', ')}.` : '', facts.length ? `In your last answer this was wrong: ${facts.join('; ')}.` : ''].filter(Boolean).join('\n')).catch(() => null);
    if (again && Array.isArray(again.raw.blocks) && again.raw.blocks.length && english(again.raw.blocks).length + 3 * wrongFacts(again.raw.blocks).length < slips.length + 3 * facts.length) ai = again;
  } else if (slips.length && slips.length < 6) {
    const again = await ask(`Every word in Greek. In your last answer these were English: ${slips.join(', ')}.`, task && until - Date.now() > 15_000).catch(() => null);
    if (again && Array.isArray(again.raw.blocks) && again.raw.blocks.length && english(again.raw.blocks).length < slips.length) ai = again;
  }
  // A sum that is wrong is not put in front of a class: once more, and then nothing.
  if (task) {
    const wrong = wrongLines(ai.raw.blocks, greek);
    if (wrong.length) {
      const again = await ask(`In your last answer this does not add up, work it out again: ${wrong.join(' ; ')}`, until - Date.now() > 15_000).catch(() => null);
      if (!again || !Array.isArray(again.raw.blocks) || !again.raw.blocks.length || wrongLines(again.raw.blocks, greek).length) return { kind: 'none', reply: 'My solution did not add up, so I wrote nothing. Ask me again, or for one of the experiment’s own exercises.' };
      ai = again;
    }
  }
  const blocks: CopilotBlock[] = [];
  const written = new Set<string>(), bare = new Set<CopilotBlock>();
  // A formula is written once, however many sentences lead to it.
  const formula = (given: string) => {
    const latex = terms ? withDiv(given) : given;
    const key = onceKey(latex);
    if (written.has(key)) return;
    written.add(key);
    blocks.push({ type: 'math', content: latex });
  };
  const all: unknown[] = Array.isArray(ai.raw.blocks) ? ai.raw.blocks.slice(0, 26) : [];
  // «Λυμένη άσκηση», and under it «Άσκηση»: said once.
  const given = task && /^\P{L}*(?:(?:λυμένη )?άσκηση|εκφώνηση|(?:solved )?(?:exercise|problem))\P{L}*$/iu.test(String((all[0] as { content?: unknown } | null)?.content ?? '')) ? all.slice(1) : all;
  if (conclusion || aside) {
    const said = given.map((b) => (b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { content?: unknown }).content === 'string' ? (b as { content: string }).content.trim() : '')).filter(Boolean).join(' ');
    // No more than three sentences, whole ones.
    const sentences = (said.replace(/^(?:συμπέρασμα|conclusion|εξήγηση|explanation)\s*[:.–-]\s*/iu, '').match(/.+?(?:[.!;?](?=\s|$)|$)/gsu) ?? []).slice(0, aside ? 4 : 3);
    while (sentences.length > 1 && sentences.join('').split(/\s+/).length > (aside ? 60 : 45)) sentences.pop();
    const text = sentences.join('').trim();
    if (text && aside) return { kind: 'write_on_board', text: finalSigmas(greek ? text : pointDecimals(text)), color: step.color, near: step.near, side: step.side };
    if (text) return { kind: 'write_on_board', text: `${greek ? 'Συμπέρασμα' : 'Conclusion'}: ${finalSigmas(greek ? text : pointDecimals(text))}` };
  }
  for (const raw of given) {
    const b = (raw && typeof raw === 'object' ? raw : {}) as { type?: unknown; content?: unknown };
    const plain = typeof b.content === 'string' ? b.content.trim() : '', accented = terms ? wellAccented(plain) : plain;
    // In a lesson about something else the symbols of ΓΛΩΣΣΑ are not explained.
    const said = terms && !task && b.type !== 'heading' && b.type !== 'math' && !programsIn(accented).some((p) => p.code) ? withoutAsides(accented, topic) : accented;
    if (plain && !said && blocks[blocks.length - 1]?.type === 'heading') bare.add(blocks[blocks.length - 1]);
    const content = greek ? said : pointDecimals(said);
    if (!content) continue;
    // The form of a command sent as a formula is a program too.
    const lines = terms && b.type === 'math' ? commandLines(content) : content, parts = terms && b.type !== 'heading' && lines ? programsIn(lines) : [];
    if (b.type === 'math' && !(parts.length && parts.every((p) => p.code))) {
      const latex = content.replace(/^\$+|\$+$/g, '').slice(0, 400);
      formula(greek ? toGreekNotation(latex) : latex);
      continue;
    }
    if (parts.some((p) => p.code)) {
      for (const p of parts) {
        // A program that would stop at a value nobody gave is not shown: the app's own one for a classic algorithm, or none.
        const good = p.code ? inGlossa(p.s) : null, lacks = good ? withoutValue(good) : null, code = lacks ? classicProgram(topic) : good;
        if (p.code && !code) {
          console.warn(`[notes] left out, ${lacks ? `«${lacks}» has no value` : 'not ΓΛΩΣΣΑ'}: ${p.s.replace(/\n/g, ' ⏎ ').slice(0, 300)}`);
          // Not shown to a class as ΓΛΩΣΣΑ; nor the words that announce it.
          if (/:\s*$/.test(blocks[blocks.length - 1]?.content ?? '') && blocks[blocks.length - 1].type !== 'heading') blocks.pop();
          if (blocks[blocks.length - 1]?.type === 'heading') bare.add(blocks[blocks.length - 1]);
        } else blocks.push(code ? { type: 'text', content: code, code: 'glossa' } : { type: 'text', content: wholeSentences(finalSigmas(plainSubscripts(richTextToUnicode(p.s))), 700) });
      }
      continue;
    }
    keepSentences(noteSentence(content), written).forEach((part, i) => {
      if (part.math) return formula(greek ? toGreekNotation(part.s) : part.s);
      // Text on the board is plain: formulas inside a sentence are written with real symbols.
      // Without the arrow over a vector: many fonts draw it as a box, and the formula beside it shows it.
      const words = finalSigmas(plainSubscripts(richTextToUnicode(greek ? part.s.replace(/\$([^$]+)\$/g, (_m, l: string) => `$${toGreekNotation(l)}$`) : part.s))).replace(/\u20D7/g, '').replace(/(log|ln) (?=[₀-₉])/g, '$1');
      const type = i || b.type === 'example' ? 'text' : b.type === 'heading' ? 'heading' : b.type === 'bullet' ? 'bullet' : 'text';
      blocks.push({ type, content: b.type === 'example' ? wholeSentences(words, 900) : wholeSentences(words, task ? 900 : 420).replace(/^[•\-–]\s+/, '') });
    });
  }
  for (let i = blocks.length - 1; i >= 0; i--) if (bare.has(blocks[i]) && (blocks[i + 1]?.type ?? 'heading') === 'heading') blocks.splice(i, 1);
  // The notes end with something said, not with a heading whose words did not fit.
  while (!task && blocks.length > 1 && blocks[blocks.length - 1].type === 'heading') blocks.pop();
  if (!blocks.length) return { kind: 'none', reply: (typeof ai.raw.reply === 'string' && ai.raw.reply.trim().slice(0, 300)) || 'Notes about what?' };
  const named = (typeof ai.raw.title === 'string' && ai.raw.title.trim()) || topic;
  const title = finalSigmas(richTextToUnicode(terms ? withoutEnglishTwin(named) : named)).slice(0, 90);
  if (task) {
    const many = (step.questionCount ?? 1) > 1, solved = step.length === 'solved';
    const name = greek ? (many ? (solved ? 'Λυμένες ασκήσεις' : 'Ασκήσεις') : solved ? 'Λυμένη άσκηση' : 'Άσκηση') : many ? (solved ? 'Solved exercises' : 'Exercises') : solved ? 'Solved exercise' : 'Exercise';
    return { kind: 'write_notes', text: name, label: name, notes: { title: name, blocks: greek ? greekFigures(blocks) : blocks, from: 'ai' } };
  }
  return { ...step, label: title, notes: { title, blocks: greek ? greekFigures(blocks) : blocks } };
}
