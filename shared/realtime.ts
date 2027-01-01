import type { LabVoice } from './lab/voice';
import type { VoiceAction } from './types';

/**
 * Phase 18: the live voice session (Gemini Live) between the teacher's browser and the server.
 * The browser sends microphone audio and the real result of each tool call; the server relays
 * Lumina's voice, what was heard, and the tool calls to run on the board.
 */

export type RealtimeToolStatus = 'done' | 'partial' | 'failed' | 'not_started' | 'needs_confirmation' | 'cancelled' | 'running';

export interface RealtimeToolResult {
  status: RealtimeToolStatus;
  /** What happened, in a few words (the card's title). */
  summary: string;
  error?: string;
  /** Ids of items the step put on the board. */
  created?: string[];
}

export type RealtimeState = 'connecting' | 'live' | 'reconnecting' | 'closed' | 'unavailable' | 'error';

export type RealtimeClientMessage =
  /** `byName`: act only on what is said with Lumina's name. */
  | { type: 'rt:start'; byName?: boolean }
  | { type: 'rt:stop' }
  /** Base64 PCM16 little-endian, 16 kHz mono. */
  | { type: 'rt:audio'; data: string }
  | { type: 'rt:audio_end' }
  | { type: 'rt:tool_result'; callId: string; result: RealtimeToolResult }
  | { type: 'rt:context'; selectedIds?: string[]; touchedId?: string; lab?: LabVoice; byName?: boolean };

export type RealtimeServerMessage =
  | { type: 'rt:status'; state: RealtimeState; reason?: string }
  /** Base64 PCM16 little-endian, 24 kHz mono. */
  | { type: 'rt:audio'; data: string }
  | { type: 'rt:transcript'; who: 'teacher' | 'lumina'; text: string }
  | { type: 'rt:interrupted' }
  | { type: 'rt:turn_done' }
  | { type: 'rt:tool_call'; callId: string; name: string; steps: VoiceAction[] }
  /** This takes a while to prepare: the page shows that it is being done. `over`: nothing will come of it. */
  | { type: 'rt:working'; callId: string; command: string; over?: boolean }
  | { type: 'rt:tool_cancel'; callIds: string[] };

/** Microphone audio sent to the server. */
export const RT_INPUT_RATE = 16000;
/** Lumina's voice from the server. */
export const RT_OUTPUT_RATE = 24000;
/** Largest audio message accepted (about half a second of input). */
export const RT_MAX_AUDIO_B64 = 64_000;
