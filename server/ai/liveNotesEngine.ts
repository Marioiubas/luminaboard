import crypto from 'node:crypto';
import { normalizeForMatch } from '../../shared/textGrading';
import { LiveNoteSection, LiveNotesDoc, LiveNotesState, NoteStyle } from '../../shared/types';
import { either, fields, list, text, whole } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { LIVE_NOTES_PROMPT } from '../prompts/liveLesson';
import { schoolTerms } from './schoolTerms';
import { finalSigmas } from '../../shared/greekText';
import { formulaKey } from '../../shared/mathText';

export const MAX_SECTIONS = 14;
export const MAX_POINTS_PER_SECTION = 8;
export const MAX_FORMULAS_PER_SECTION = 4;
const MAX_POINT_CHARS = 260;
const MAX_HEADING_CHARS = 70;

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function emptyLiveNotesState(): LiveNotesState {
  return {
    enabled: false,
    doc: { title: '', sections: [] },
    pageIds: [],
    writing: false,
    updatedAt: null,
    providerUsed: null,
    lastError: null,
    lastLatencyMs: null,
    processedUntil: 0,
  };
}

/** Accepts a stored or client-sent doc and returns a clean, size-capped copy. */
export function sanitizeLiveNotesDoc(input: unknown): LiveNotesDoc {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const sectionsIn = Array.isArray(raw.sections) ? raw.sections : [];
  const sections: LiveNoteSection[] = [];
  for (const s of sectionsIn.slice(0, MAX_SECTIONS)) {
    if (!s || typeof s !== 'object') continue;
    const r = s as Record<string, unknown>;
    const heading = cleanText(r.heading, MAX_HEADING_CHARS);
    const points = (Array.isArray(r.points) ? r.points : [])
      .map((p) => cleanText(p, MAX_POINT_CHARS))
      .filter(Boolean)
      .slice(0, MAX_POINTS_PER_SECTION);
    const formulas = (Array.isArray(r.formulas) ? r.formulas : [])
      .map((f) => cleanText(f, 200))
      .filter(Boolean)
      .slice(0, MAX_FORMULAS_PER_SECTION);
    if (!heading && points.length === 0 && formulas.length === 0) continue;
    sections.push({
      id: typeof r.id === 'string' && r.id.length <= 40 ? r.id : makeId('lns'),
      heading: heading || 'Notes',
      points,
      formulas,
    });
  }
  return { title: cleanText(raw.title, 90), sections };
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

const cleanWords = (value: unknown, max: number): string => finalSigmas(cleanText(value, max));

/** What Lumina or the teacher already put on the slide: it is not noted a second time. */
export interface OnBoard {
  formulas: string[];
  texts: string[];
}

/** Greek-safe: letters of any script count, accents and case are ignored. */
function normalizeForCompare(text: string): string {
  return normalizeForMatch(text);
}

function isDuplicatePoint(section: LiveNoteSection, text: string): boolean {
  const n = normalizeForCompare(text);
  if (!n) return true;
  return section.points.some((p) => {
    const m = normalizeForCompare(p);
    return m === n || (n.length > 24 && (m.includes(n) || n.includes(m)));
  });
}

export type NoteOp =
  | { op: 'set_title'; title: string }
  | { op: 'add_section'; heading: string }
  | { op: 'rename_section'; section: number; heading: string }
  | { op: 'add_point'; section: number; text: string }
  | { op: 'edit_point'; section: number; point: number; text: string }
  | { op: 'add_formula'; section: number; latex: string };

/** Parses ops from model output, dropping anything malformed. Section and point numbers are 1-based. */
export function parseNoteOps(raw: unknown): NoteOp[] {
  const list = raw && typeof raw === 'object' ? (raw as { ops?: unknown }).ops : undefined;
  if (!Array.isArray(list)) return [];
  const ops: NoteOp[] = [];
  for (const item of list.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const section = Number(r.section);
    const point = Number(r.point);
    switch (r.op) {
      case 'set_title':
        if (typeof r.title === 'string') ops.push({ op: 'set_title', title: r.title });
        break;
      case 'add_section':
        if (typeof r.heading === 'string') ops.push({ op: 'add_section', heading: r.heading });
        break;
      case 'rename_section':
        if (typeof r.heading === 'string' && Number.isInteger(section)) {
          ops.push({ op: 'rename_section', section, heading: r.heading });
        }
        break;
      case 'add_point':
        if (typeof r.text === 'string' && Number.isInteger(section)) {
          ops.push({ op: 'add_point', section, text: r.text });
        }
        break;
      case 'edit_point':
        if (typeof r.text === 'string' && Number.isInteger(section) && Number.isInteger(point)) {
          ops.push({ op: 'edit_point', section, point, text: r.text });
        }
        break;
      case 'add_formula':
        if (typeof r.latex === 'string' && Number.isInteger(section)) {
          ops.push({ op: 'add_formula', section, latex: r.latex });
        }
        break;
      default:
        break;
    }
  }
  return ops;
}

/** Applies ops to a copy of the doc. Returns the new doc and whether anything changed. */
export function applyNoteOps(doc: LiveNotesDoc, ops: NoteOp[], onBoard: OnBoard = { formulas: [], texts: [] }): { doc: LiveNotesDoc; changed: boolean } {
  const next: LiveNotesDoc = {
    title: doc.title,
    sections: doc.sections.map((s) => ({ ...s, points: [...s.points], formulas: [...s.formulas] })),
  };
  let changed = false;
  const shown = new Set(onBoard.formulas.map(formulaKey));
  const written = onBoard.texts.map(normalizeForCompare).filter((w) => w.length > 24);
  // When an add_section is skipped (duplicate heading, or too many sections), later ops still refer
  // to the number the model expected the new section to get; point that number at a real section.
  const aliases = new Map<number, number>();
  let expectedCount = next.sections.length;
  const sectionAt = (n: number): LiveNoteSection | undefined => next.sections[(aliases.get(n) ?? n) - 1];

  for (const op of ops) {
    switch (op.op) {
      case 'set_title': {
        const title = cleanWords(op.title, 90);
        if (title && title !== next.title) {
          next.title = title;
          changed = true;
        }
        break;
      }
      case 'add_section': {
        const heading = cleanWords(op.heading, MAX_HEADING_CHARS);
        if (!heading) break;
        expectedCount += 1;
        const existingIdx = next.sections.findIndex(
          (s) => normalizeForCompare(s.heading) === normalizeForCompare(heading)
        );
        if (existingIdx >= 0) {
          aliases.set(expectedCount, existingIdx + 1);
          break;
        }
        if (next.sections.length >= MAX_SECTIONS) {
          aliases.set(expectedCount, next.sections.length);
          break;
        }
        next.sections.push({ id: makeId('lns'), heading, points: [], formulas: [] });
        if (next.sections.length !== expectedCount) aliases.set(expectedCount, next.sections.length);
        changed = true;
        break;
      }
      case 'rename_section': {
        const s = sectionAt(op.section);
        const heading = cleanWords(op.heading, MAX_HEADING_CHARS);
        if (s && heading && heading !== s.heading) {
          s.heading = heading;
          changed = true;
        }
        break;
      }
      case 'add_point': {
        const s = sectionAt(op.section);
        const text = cleanWords(op.text, MAX_POINT_CHARS);
        if (!s || !text || next.sections.some((x) => isDuplicatePoint(x, text))) break;
        const said = normalizeForCompare(text);
        if (said.length > 24 && written.some((w) => w.includes(said) || said.includes(w))) break;
        if (s.points.length >= MAX_POINTS_PER_SECTION) break;
        s.points.push(text);
        changed = true;
        break;
      }
      case 'edit_point': {
        const s = sectionAt(op.section);
        const text = cleanWords(op.text, MAX_POINT_CHARS);
        if (!s || !text || op.point < 1 || op.point > s.points.length) break;
        if (s.points[op.point - 1] !== text) {
          s.points[op.point - 1] = text;
          changed = true;
        }
        break;
      }
      case 'add_formula': {
        const s = sectionAt(op.section);
        const latex = cleanText(op.latex, 200);
        if (!s || !latex || s.formulas.length >= MAX_FORMULAS_PER_SECTION) break;
        const key = formulaKey(latex);
        if (shown.has(key) || next.sections.some((x) => x.formulas.some((f) => formulaKey(f) === key))) break;
        s.formulas.push(latex);
        changed = true;
        break;
      }
      default:
        break;
    }
  }

  // Drop sections the model created but never filled.
  const before = next.sections.length;
  next.sections = next.sections.filter(
    (s, i) => s.points.length > 0 || s.formulas.length > 0 || i === next.sections.length - 1
  );
  if (next.sections.length !== before) changed = true;
  return { doc: next, changed };
}

const SYSTEM_PROMPT = LIVE_NOTES_PROMPT;
const FORM = fields({
  ops: list(either(
    fields({ op: text(['add_point']), section: whole, text: text() }),
    fields({ op: text(['add_section']), heading: text() }),
    fields({ op: text(['add_formula']), section: whole, latex: text() }),
    fields({ op: text(['edit_point']), section: whole, point: whole, text: text() }),
    fields({ op: text(['rename_section']), section: whole, heading: text() }),
    fields({ op: text(['set_title']), title: text() }),
  )),
});

function describeDoc(doc: LiveNotesDoc): string {
  if (doc.sections.length === 0) return '(no notes yet)';
  const lines: string[] = [];
  if (doc.title) lines.push(`Title: ${doc.title}`);
  doc.sections.forEach((s, i) => {
    lines.push(`[${i + 1}] ${s.heading}`);
    s.points.forEach((p, j) => lines.push(`   ${j + 1}. ${p}`));
    s.formulas.forEach((f) => lines.push(`   formula: ${f}`));
  });
  return lines.join('\n');
}

export interface NoteUpdateRequest {
  doc: LiveNotesDoc;
  newSpeech: string;
  /** A little of what was said just before, for context only. */
  earlierSpeech: string;
  slideTitle: string;
  onBoard?: OnBoard;
  subject?: string;
  roomTitle?: string;
  /** The teacher's preference: concise (default) or detailed notes. */
  style?: NoteStyle;
}

export interface NoteUpdateResult {
  ops: NoteOp[];
  providerUsed: string;
}

export async function generateNoteOps(req: NoteUpdateRequest): Promise<NoteUpdateResult> {
  const nextSection = req.doc.sections.length + 1;
  const userPrompt = [
    req.subject ? `Subject: ${req.subject}` : '',
    req.roomTitle ? `Class: ${req.roomTitle}` : '',
    req.slideTitle ? `Slide on screen: ${req.slideTitle}` : '',
    '',
    'Notes so far:',
    describeDoc(req.doc),
    '',
    req.onBoard && (req.onBoard.texts.length || req.onBoard.formulas.length)
      ? `Already on the board (written there separately, do not note it again): ${[...req.onBoard.texts, ...req.onBoard.formulas].join(' | ').slice(0, 900)}`
      : '',
    req.earlierSpeech ? `Said just before (already handled, context only): "${req.earlierSpeech}"` : '',
    `New words from the teacher: "${req.newSpeech}"`,
    '',
    `A new section would be number ${nextSection}.`,
    schoolTerms(req.newSpeech, req.subject),
    req.style === 'detailed'
      ? 'Style: this teacher wants fuller notes. A bullet may add an explanation or example (up to 40 words), and noting more of what is said is welcome.'
      : '',
  ]
    .filter((line, i, arr) => line !== '' || arr[i - 1] !== '')
    .join('\n');

  const ai = await runConfiguredJsonAI({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 1000,
    schema: FORM,
    fast: true,
    timeoutMs: 15000,
  });

  if (!ai) {
    return { ops: offlineNoteOps(req), providerUsed: 'Offline notes' };
  }
  return { ops: parseNoteOps(ai.raw), providerUsed: ai.providerUsed };
}

const FILLER_RE =
  /^(ok(ay)?|so|right|alright|all right|um+|uh+|well|now|good|great|yes|no|thanks|thank you|lumina)\b[\s,.!?]*/i;
const MANAGEMENT_RE =
  /\b(open your (books|laptops)|be quiet|quiet please|sit down|settle down|take out|page \d+|homework is due|bathroom|attendance)\b/i;

/** Without an AI key: keep the teacher's sentences that look like content, under the slide's title. */
export function offlineNoteOps(req: NoteUpdateRequest): NoteOp[] {
  const sentences = req.newSpeech
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(FILLER_RE, '').trim())
    .filter((s) => s.split(/\s+/).length >= 5 && !MANAGEMENT_RE.test(s) && !/^lumina\b/i.test(s));
  if (sentences.length === 0) return [];

  const ops: NoteOp[] = [];
  const heading = req.slideTitle && !/^slide \d+$/i.test(req.slideTitle) ? req.slideTitle : 'Lesson notes';
  const last = req.doc.sections[req.doc.sections.length - 1];
  let sectionNo = req.doc.sections.length;
  if (!last || normalizeForCompare(last.heading) !== normalizeForCompare(heading)) {
    const existingIdx = req.doc.sections.findIndex(
      (s) => normalizeForCompare(s.heading) === normalizeForCompare(heading)
    );
    if (existingIdx >= 0) {
      sectionNo = existingIdx + 1;
    } else {
      ops.push({ op: 'add_section', heading });
      sectionNo = req.doc.sections.length + 1;
    }
  }
  for (const s of sentences) {
    const text = s.charAt(0).toUpperCase() + s.slice(1);
    ops.push({ op: 'add_point', section: sectionNo, text: text.length > 200 ? `${text.slice(0, 197)}...` : text });
  }
  return ops;
}
