import crypto from 'node:crypto';
import { LiveNoteSection, LiveNotesDoc, LiveNotesState } from '../../shared/types';
import { runConfiguredJsonAI } from './providerRunner';

export const MAX_SECTIONS = 14;
export const MAX_POINTS_PER_SECTION = 8;
export const MAX_FORMULAS_PER_SECTION = 4;
const MAX_POINT_CHARS = 220;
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

function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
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
export function applyNoteOps(doc: LiveNotesDoc, ops: NoteOp[]): { doc: LiveNotesDoc; changed: boolean } {
  const next: LiveNotesDoc = {
    title: doc.title,
    sections: doc.sections.map((s) => ({ ...s, points: [...s.points], formulas: [...s.formulas] })),
  };
  let changed = false;
  // When an add_section is skipped (duplicate heading, or too many sections), later ops still refer
  // to the number the model expected the new section to get; point that number at a real section.
  const aliases = new Map<number, number>();
  let expectedCount = next.sections.length;
  const sectionAt = (n: number): LiveNoteSection | undefined => next.sections[(aliases.get(n) ?? n) - 1];

  for (const op of ops) {
    switch (op.op) {
      case 'set_title': {
        const title = cleanText(op.title, 90);
        if (title && title !== next.title) {
          next.title = title;
          changed = true;
        }
        break;
      }
      case 'add_section': {
        const heading = cleanText(op.heading, MAX_HEADING_CHARS);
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
        const heading = cleanText(op.heading, MAX_HEADING_CHARS);
        if (s && heading && heading !== s.heading) {
          s.heading = heading;
          changed = true;
        }
        break;
      }
      case 'add_point': {
        const s = sectionAt(op.section);
        const text = cleanText(op.text, MAX_POINT_CHARS);
        if (!s || !text || isDuplicatePoint(s, text)) break;
        if (s.points.length >= MAX_POINTS_PER_SECTION) break;
        s.points.push(text);
        changed = true;
        break;
      }
      case 'edit_point': {
        const s = sectionAt(op.section);
        const text = cleanText(op.text, MAX_POINT_CHARS);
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
        if (s.formulas.some((f) => f.replace(/\s+/g, '') === latex.replace(/\s+/g, ''))) break;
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

const SYSTEM_PROMPT = `You are LuminaBoard's live note-taker. A teacher is teaching a class right now. You receive the notes written so far and the newest words the teacher said (from speech recognition). Reply with small edits that keep the notes up to date for students.

Reply with JSON only: {"ops":[...]}. Allowed ops:
- {"op":"add_point","section":N,"text":"..."} add a bullet to section N
- {"op":"add_section","heading":"..."} start a new section; it becomes the next number
- {"op":"add_formula","section":N,"latex":"..."} add a formula in KaTeX-compatible LaTeX
- {"op":"edit_point","section":N,"point":M,"text":"..."} correct or complete an existing bullet
- {"op":"rename_section","section":N,"heading":"..."}
- {"op":"set_title","title":"..."} short title for the whole lesson, once the topic is clear

Rules:
- Note what a student should remember: definitions, key facts, rules, steps, worked examples, formulas, warnings ("common mistake", "this will be on the test").
- One idea per bullet, written as a clean statement in 6 to 18 words. No filler, no "the teacher said".
- Only write what the teacher actually said or clearly implied. Never add facts of your own.
- Fix obvious speech recognition errors from context (for example "for us equals mass times acceleration" means force).
- Ignore classroom management, greetings, jokes, off-topic chat, and anything addressed to "Lumina".
- Don't repeat a point already in the notes; extend or correct it with edit_point instead.
- Add to the section that matches the topic. Start a new section only when the topic clearly changes.
- If the new words add nothing worth noting, reply {"ops":[]}. That is often the right answer.
- Write in the language the teacher is speaking.`;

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
  subject?: string;
  roomTitle?: string;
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
    req.earlierSpeech ? `Said just before (already handled, context only): "${req.earlierSpeech}"` : '',
    `New words from the teacher: "${req.newSpeech}"`,
    '',
    `A new section would be number ${nextSection}.`,
  ]
    .filter((line, i, arr) => line !== '' || arr[i - 1] !== '')
    .join('\n');

  const ai = await runConfiguredJsonAI({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 700,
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
