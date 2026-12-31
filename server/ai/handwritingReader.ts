import { fields, list, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { HANDWRITING_PROMPT } from '../prompts/liveLesson';
import type { BoardElement } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';

/**
 * Phase 17: what the teacher's handwriting says. The teacher's screen sends a picture of the
 * slide a moment after the writing stops; it is read once and kept with the ink fingerprint it
 * was made from, so commands get it instantly and know when it is out of date.
 */
export interface HandwritingReading {
  key: string;
  items: Array<{ where: string; text: string }>;
  at: number;
  /** Order in which the picture was taken (accepted by the server), per slide. A later picture always wins. */
  seq: number;
}

const readings = new Map<string, HandwritingReading>();
const inFlight = new Map<string, { key: string; promise: Promise<HandwritingReading | null> }>();
const slot = (roomCode: string, pageId: string) => `${roomCode}:${pageId}`;
/** Capture counter: pictures are numbered when they arrive, not when their reading finishes. */
let captureSeq = 0;
const PLACES = new Set(['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right']);
/** Largest picture accepted (a data URL of a downscaled slide is far smaller). */
export const MAX_INK_IMAGE_CHARS = 2_500_000;

export function parseHandwriting(raw: Record<string, unknown>): Array<{ where: string; text: string }> {
  const list = Array.isArray(raw.items) ? raw.items : [];
  return list
    .map((it) => {
      const o = it && typeof it === 'object' ? (it as Record<string, unknown>) : {};
      const text = typeof o.text === 'string' ? o.text.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      const where = typeof o.where === 'string' && PLACES.has(o.where.trim().toLowerCase()) ? o.where.trim().toLowerCase() : 'center';
      return { where, text };
    })
    .filter((x) => x.text)
    .slice(0, 20);
}

/** Starts reading a slide picture (once per fingerprint). Returns the reading, or null if it failed. */
export function readHandwriting(roomCode: string, pageId: string, key: string, image: string): Promise<HandwritingReading | null> {
  const id = slot(roomCode, pageId);
  if (readings.get(id)?.key === key) return Promise.resolve(readings.get(id)!);
  const running = inFlight.get(id);
  if (running?.key === key) return running.promise;
  const seq = ++captureSeq;
  const promise = runConfiguredJsonAI({
    systemPrompt: HANDWRITING_PROMPT,
    userPrompt: 'Read the handwriting on this slide.',
    imageBase64: image,
    schema: fields({ items: list(fields({ where: text([...PLACES]), text: text() })) }),
    fast: true,
    maxTokens: 900,
    timeoutMs: 12000,
    memory: false,
  })
    .then((out) => {
      if (!out) return null;
      const reading: HandwritingReading = { key, items: parseHandwriting(out.raw), at: Date.now(), seq };
      // A reading of an older picture can finish after a newer one: order by when the picture
      // was taken, never by when its reading came back, so older writing never overwrites newer.
      const now = readings.get(id);
      if (!now || now.seq < reading.seq) {
        readings.delete(id);
        readings.set(id, reading);
        // Kept for recent slides only (oldest first out), so a long-running server stays small.
        while (readings.size > 2000) readings.delete(readings.keys().next().value as string);
      }
      return reading;
    })
    .catch(() => null)
    .finally(() => {
      if (inFlight.get(id)?.promise === promise) inFlight.delete(id);
    });
  inFlight.set(id, { key, promise });
  return promise;
}

/**
 * The reading for a slide as the planner should see it. Waits a little for a reading of the
 * current ink that is still being made, so a command said just after writing sees it.
 */
export async function handwritingFor(roomCode: string, pageId: string, key: string, waitMs = 2000): Promise<{ items: HandwritingReading['items']; stale: boolean } | undefined> {
  if (!key) return undefined;
  const id = slot(roomCode, pageId);
  const running = inFlight.get(id);
  if (running?.key === key && readings.get(id)?.key !== key) {
    await Promise.race([running.promise, new Promise((r) => setTimeout(r, waitMs))]);
  }
  const reading = readings.get(id);
  if (!reading) return undefined;
  return { items: reading.items, stale: reading.key !== key };
}

/** «Πόσο κάνει αυτό που έγραψα;», "solve what I wrote": the words are about the pen work itself. */
const ABOUT_WRITING = /(?:^|[^\p{L}])(?:(?:εγραψ|γραμμεν|χειρογραφ|γραπτ|γραμματα μου|σημειωσα|σχεδιασα|ζωγραφισα)\p{L}*|αυτ(?:ο|α|η|ην|ες|ου|ης|ων|εσ|ησ)|τουτο|εδω|this|that|these|those|it|here|(?:i|i've|have|i just) (?:just )?(?:wrote|written|drew|drawn)|handwrit\p{L}*|my writing|pen)(?=$|[^\p{L}])/iu;

/**
 * How long a command waits for the reading of what was just written: long enough to have it when
 * the words are about the writing, or when there is nothing else on the slide they could mean.
 */
export function writingWait(said: string, elements: BoardElement[], overheard = false): number {
  if (ABOUT_WRITING.test(foldGreek(said))) return 5000;
  if (overheard) return 0;
  return elements.every((el) => el.kind === 'stroke') ? 4000 : 2000;
}

export function forgetHandwriting(roomCode: string): void {
  for (const id of [...readings.keys()]) if (id.startsWith(`${roomCode}:`)) readings.delete(id);
}

/** Tests only. */
export function setHandwritingForTests(roomCode: string, pageId: string, reading: (Omit<HandwritingReading, 'seq'> & { seq?: number }) | null): void {
  if (reading) readings.set(slot(roomCode, pageId), { ...reading, seq: reading.seq ?? ++captureSeq });
  else readings.delete(slot(roomCode, pageId));
}
