/**
 * What a live message must look like before the server acts on it. One element without an id, kept in
 * a slide, would break that class for everyone, now and after a restart. Only what the code relies on
 * is checked: a field a newer or older screen adds or leaves out is no reason to refuse.
 */
import { MOST_KEY } from '../shared/lab/exercises';
import type { ClientWSMessage } from '../shared/types';

type Is = (v: unknown) => boolean;
const text: Is = (v) => typeof v === 'string';
const id: Is = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200;
/** It holds the teacher's own numbers, so it can be long. */
const exerciseKey: Is = (v) => typeof v === 'string' && v.length > 0 && v.length <= MOST_KEY;
const num: Is = (v) => typeof v === 'number' && Number.isFinite(v);
const bool: Is = (v) => typeof v === 'boolean';
const opt = (is: Is): Is => (v) => v === undefined || v === null || is(v);
const list = (is: Is): Is => (v) => Array.isArray(v) && v.every(is);
const oneOf = (...all: string[]): Is => (v) => all.includes(v as string);
const obj = (fields: Record<string, Is>): Is => (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(fields).every(([k, is]) => is((v as Record<string, unknown>)[k]));
/** Different fields for each `kind`. */
const kinds = (of: Record<string, Is>): Is => (v) => {
  const kind = (v as { kind?: unknown } | null)?.kind;
  return typeof kind === 'string' && Object.hasOwn(of, kind) && of[kind](v);
};

const point = obj({ x: num, y: num });
const box = { x: num, y: num, width: num, height: num };
const stroke = obj({ id, points: list(point), width: num, color: text });
const element = kinds({
  stroke,
  shape: obj({ id, shapeType: text, x1: num, y1: num, x2: num, y2: num }),
  text: obj({ id, x: num, y: num, text }),
  image: obj({ id, ...box, dataUrl: text }),
  math: obj({ id, x: num, y: num, latex: text }),
  diagram: obj({ id, ...box, spec: obj({}), layout: obj({}) }),
});
const page = obj({ id, title: text, background: text, elements: list(element) });
const lists = (...names: string[]) => Object.fromEntries(names.map((n) => [n, list(obj({}))]));
const artifact = kinds({
  quiz: obj({ id, title: text, questions: list(obj({ id, prompt: text, options: list(text), correctIndex: num })) }),
  dashboard: obj({ id, title: text, charts: opt(list(obj({}))), kpis: opt(list(obj({}))), insights: opt(list(text)) }),
  animation: obj({ id, title: text, htmlCode: text }),
  notes: obj({ id, title: text, keyPoints: opt(list(text)), formulas: opt(list(text)), flashcards: opt(list(obj({}))) }),
});
const source = obj({ id, title: text, keyConcepts: opt(list(text)), formulas: opt(list(text)) });

const SHAPES: { [T in ClientWSMessage['type']]?: Record<string, Is> } = {
  'room:join': { roomCode: text, role: oneOf('teacher', 'student'), clientId: id, name: text },
  'board:stroke_start': { pageId: id, stroke },
  'board:stroke_point': { pageId: id, strokeId: id, points: list(point) },
  'board:stroke_end': { pageId: id, stroke },
  'board:element_add': { pageId: id, element, above: opt(text) },
  'board:element_delete': { pageId: id, elementId: id },
  'board:elements_replace_rect': { pageId: id, rect: obj({ x: num, y: num, w: num, h: num }), replacement: element },
  'board:import_pages': { pages: list(obj({ title: text, background: text, imageDataUrl: text, width: num, height: num })) },
  'board:smart_slides_add': { pages: list(page), source: opt(source), quizArtifact: opt(artifact) },
  'board:undo': { pageId: id },
  'board:clear': { pageId: id },
  'board:background': { pageId: id, background: text },
  'board:page_rename': { pageId: id, title: text },
  'board:page_move': { pageId: id, toIndex: num },
  'board:page_add': { title: opt(text), background: opt(text) },
  'board:page_switch': { pageId: id },
  'board:page_delete': { pageId: id },
  'board:load_template': { templateId: text },
  'board:laser': { pageId: id, point: opt(point) },
  'board:cursor': { pageId: id, x: num, y: num },
  'sketch:update': { open: bool, live: bool, elements: opt(list(obj({}))) },
  'screen:status': { active: bool },
  'screen:frame': { frameDataUrl: text },
  'snapshot:create': { snapshot: obj({ id, pageId: id, elements: list(element), transcriptSnippet: opt(text) }) },
  'ai:publish_artifact': { artifact },
  'ai:focus_artifact': { artifactId: opt(id) },
  'ai:delete_artifact': { artifactId: id },
  'ai:sync_mode': { mode: oneOf('follow_teacher', 'student_sandbox') },
  'ai:sync_state': { artifactId: id, state: obj({}) },
  'exercise:answer': { artifactId: id, key: exerciseKey, text: opt(text), state: opt(obj({})) },
  'quiz:reveal': { artifactId: id, revealed: bool },
  // A question left without an answer has none.
  'quiz:submit': { artifactId: id, answers: list(opt(num)) },
  'pulse:update': { pulse: oneOf('following', 'slow_down', 'lost') },
  'poll:create': { question: text, options: list(text) },
  'poll:vote': { pollId: id, optionId: id },
  'poll:close': { pollId: id },
  'qa:ask': { text },
  'qa:upvote': { questionId: id },
  'qa:answer': { questionId: id, answered: bool },
  'qa:pin': { questionId: id, pinned: bool },
  'chalk:grant': { studentClientId: opt(id) },
  'heatmap:pin': { pageId: id, x: num, y: num, note: opt(text), topic: opt(text) },
  'heatmap:resolve': { pageId: id, pinIds: opt(list(text)), x: opt(num), y: opt(num), radius: opt(num) },
  'widget:pin': { widget: obj({ id, pageId: id, artifactId: text, ...box }) },
  'widget:update': { widgetId: id, patch: obj({ x: opt(num), y: opt(num), width: opt(num), height: opt(num) }) },
  'widget:unpin': { widgetId: id },
  'listener:status': { active: bool },
  'listener:transcript_add': { segment: obj({ id, text, timestamp: num, tags: opt(list(text)) }) },
  'listener:intelligence_update': { intelligence: obj(lists('backgroundNotes', 'examSignals', 'spottedQuestions', 'blindSpots', 'topicConfusion', 'studentClarifications')) },
  'listener:dismiss_blindspot': { blindSpotId: id },
  'live:notes_toggle': { enabled: bool },
  'live:notes_set_doc': { doc: obj({ title: text, sections: list(obj({ heading: text, points: list(text), formulas: opt(list(text)) })) }) },
  'live:command': { id, text },
  'live:command_preview': { text },
  'live:command_cancel': { id },
  'live:ink_snapshot': { pageId: id, key: text, image: text },
  'live:quick_test': { id, topic: opt(text), questionCount: opt(num) },
  'room:lock': { locked: bool },
  'room:set_language': { language: text },
  'room:admit_student': { clientId: id, admit: bool },
  'room:codraw_toggle': { enabled: bool },
  'room:exam_lock': { active: bool },
  'source:add': { source },
  'miniboard:assign': { prompt: text, pageSnapshotUrl: opt(text) },
  'miniboard:update': { thumbnailDataUrl: text, strokes: list(stroke), noteText: opt(text) },
  'miniboard:spotlight': { studentClientId: id },
  'lesson:open': { id },
  'lesson:quiz': { part: id },
  'timer:set': { label: text, durationSeconds: num, endsAt: opt(num), remainingSeconds: opt(num) },
  'timer:adjust': { seconds: num },
  'hand:raise': { up: bool },
  'hand:lower': { clientId: opt(id) },
  'hand:restore': { hands: list(obj({ clientId: id, at: num })) },
  'timer:toggle': { running: bool },
  'score:set': { teams: opt(list(obj({ name: text, points: num }))) },
  'score:add': { team: num, points: num },
  'class:announce': { text },
  'class:message_student': { clientId: id, text },
};

/** The first field that is not what the server needs; null when the message can be acted on. */
export function badField(msg: ClientWSMessage): string | null {
  if (typeof msg.type !== 'string') return 'type';
  const shape = Object.hasOwn(SHAPES, msg.type) ? SHAPES[msg.type] : undefined;
  if (!shape) return null;
  return Object.keys(shape).find((k) => !shape[k]((msg as unknown as Record<string, unknown>)[k])) ?? null;
}

export class UnreadableMessage extends Error {
  constructor(type: string, field: string) {
    super(`${type.slice(0, 40)}: "${field}" can't be read`);
  }
}
