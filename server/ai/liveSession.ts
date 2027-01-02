import { speechLanguages, speechVocabulary } from '../../shared/speechHints';
import { AudioGate, DOWNSTREAM_MAX_BUFFERED_BYTES, LatencyTrace, UPSTREAM_MAX_BUFFERED_BYTES } from '../../shared/audioFlow';
import WebSocket from 'ws';
import type { VoiceAction } from '../../shared/types';
import { VOICE_TOOLS, sanitizeVoiceStep, type VoiceTool } from '../../shared/voiceTools';
import { VOICE_LOOKUPS } from '../../shared/voiceLookups';
import type { RealtimeToolResult, RealtimeServerMessage } from '../../shared/realtime';
import { REALTIME_INFORMATICS, REALTIME_PROMPT } from '../prompts/liveLesson';
import { SpeechGate, spokenToLumina } from './speechGate';
import { DoneSaid, sameCommand, type DoneCommand } from './doneSaid';
import { wordsDecide } from './spokenWords';
import { withoutName } from '../../shared/wakePhrase';

/**
 * Phase 18: Lumina as one continuous voice session (Gemini Live). The teacher's microphone audio
 * streams in, Lumina's voice streams out, and she acts through the same board tools as the
 * planner. Every tool call is run on the teacher's screen and answered with what really happened
 * (done, failed, not started, waiting for a yes), never with a guess.
 *
 * The API key stays on the server: the browser talks to this relay over the classroom socket.
 */

export const DEFAULT_LIVE_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
export const DEFAULT_LIVE_MODEL = 'gemini-live-1';

/** Tools that take a while (an AI call of their own): Lumina keeps talking while they run. */
export const SLOW_TOOL_KINDS = new Set<string>([
  'make_quiz',
  'draw_diagram',
  'visualise',
  'write_notes',
  'open_book',
  'build_simulation',
  'make_interactive',
  'lesson_handout',
  'similar_exercise',
  'solve_steps',
  'write_program',
  'lesson_summary',
  'group_stickies',
  'give_hint',
]);

/**
 * Phase 20: execution lanes. Instant calls (stop, undo, yes, look-ups, view changes) never wait
 * behind anything. Board steps run one at a time, in order. Slow tools are background jobs: they
 * prepare and land on their own, so «next slide» is not stuck behind a quiz being written.
 */
export type ExecutionLane = 'instant' | 'interactive' | 'background';
export const INSTANT_TOOL_KINDS = new Set<string>([
  'look_up',
  'cancel',
  'confirm',
  'undo',
  'redo',
  'zoom_view',
  'pause_listening',
  'pause_timer',
  'resume_timer',
  'stop_timer',
  // Only looked at: these change nothing on the board.
  'raised_hands',
  'show_commands',
]);

export function laneFor(name: string): ExecutionLane {
  if (INSTANT_TOOL_KINDS.has(name)) return 'instant';
  if (SLOW_TOOL_KINDS.has(name)) return 'background';
  return 'interactive';
}

/** Not offered to the live model: it speaks answers itself, and "none" is not an action. */
const NOT_OFFERED = new Set<string>(['none', 'answer']);

/** How long a tool's result is waited for before Lumina is told it is still running. */
export const TOOL_WAIT_MS = 25_000;
export const SLOW_TOOL_WAIT_MS = 100_000;
/** No audio for this long: the session is closed (Gemini closes idle sessions itself at 120 s). */
export const IDLE_CLOSE_MS = 100_000;
/** How long a call waits for the teacher's words with her name, which can be written down after it. */
const LATE_NAME_MS = 1500;
/** The teacher's words may be written down after the call: how long they are waited for, and the pause that means they are complete. */
const LATE_WORDS_MS = 1200;
/** A program in place of the teacher's words: how long their own are waited for. */
const OWN_WORDS_MS = 3000;
/** And while a call is being prepared, this long: it is then replaced by what they say exactly. */
const LATE_EXACT_MS = 6000;
/** Ids of the calls the app makes by itself. */
const BY_APP = 'app-';
const ALREADY_DONE: RealtimeToolResult = { status: 'done', summary: 'The step before already did everything this sentence asked for. Do not call it again, and say nothing more about it.' };
/** She answered a command with words alone: this long after her turn the app carries it out itself. */
const UNDONE_MS = 900;
/** And when she did not answer at all. */
const NO_ANSWER_MS = 5000;
/** Said again within this long because she asked for it, such a command is not done twice. */
const ASKED_AGAIN_MS = 9000;
/** A command that takes longer than this to prepare shows as being worked on. */
const SHOW_WORKING_MS = 700;
/** «Κάνε το διάγραμμα ροής» waits this long for the program that is still being written. */
const EARLIER_MS = 12_000;
/** A pause this long between the teacher's words starts a new sentence. */
const NEW_SENTENCE_MS = 2500;
const WORDS_COMPLETE_MS = 350;
/** Fallback: board updates are checked this often (changes in the room also push one, see roomChanged). */
export const CONTEXT_EVERY_MS = 8_000;
/** Phase 21: a change in the room is sent to Lumina after this short pause (bursts become one update). */
export const BOARD_CHANGE_DEBOUNCE_MS = 400;
/** Budget: units charged when the session starts, then every minute it stays open. */
export const START_UNITS = 2;
export const UNITS_PER_MINUTE = 1;

type GeminiSchema = {
  type: 'OBJECT' | 'STRING' | 'NUMBER' | 'INTEGER' | 'BOOLEAN' | 'ARRAY';
  description?: string;
  enum?: string[];
  items?: GeminiSchema;
  properties?: Record<string, GeminiSchema>;
  required?: string[];
};

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters?: GeminiSchema;
  behavior?: 'BLOCKING' | 'NON_BLOCKING';
}

function paramSchema(p: NonNullable<VoiceTool['params']>[number]): GeminiSchema {
  const s = p.spec;
  const description = p.hint;
  switch (s.type) {
    case 'string':
      return { type: 'STRING', ...(description ? { description } : {}) };
    case 'number':
      return { type: s.integer ? 'INTEGER' : 'NUMBER', description: [description, `${s.min}..${s.max}`].filter(Boolean).join('; ') };
    case 'boolean':
      return { type: 'BOOLEAN', ...(description ? { description } : {}) };
    case 'enum':
      return { type: 'STRING', enum: [...s.values], ...(description ? { description } : {}) };
    case 'strings':
      return { type: 'ARRAY', items: { type: 'STRING' }, ...(description ? { description } : {}) };
  }
}

/**
 * The board tools, in the shape Gemini Live expects, plus as_said (the teacher's words, for the app's
 * own reader of commands) and look_up (read-only, answered here).
 */
export function buildRealtimeTools(informatics = false): GeminiFunctionDeclaration[] {
  const out: GeminiFunctionDeclaration[] = [];
  for (const tool of VOICE_TOOLS) {
    // In a lesson of informatics programs go through as_said, which knows the language that is taught.
    if (NOT_OFFERED.has(tool.kind) || (informatics && tool.kind === 'write_program')) continue;
    const params = tool.params || [];
    const decl: GeminiFunctionDeclaration = {
      name: tool.kind,
      description: `${tool.does}${tool.example ? ` (e.g. «${tool.example}»)` : ''}${tool.risk === 'destructive' ? ' Asks the teacher first.' : ''}`,
      behavior: SLOW_TOOL_KINDS.has(tool.kind) ? 'NON_BLOCKING' : 'BLOCKING',
    };
    if (params.length) {
      decl.parameters = {
        type: 'OBJECT',
        properties: Object.fromEntries(params.map((p) => [String(p.name), paramSchema(p)])),
      };
      const required = params.filter((p) => p.required).map((p) => String(p.name));
      if (required.length) decl.parameters.required = required;
    }
    out.push(decl);
  }
  out.push({
    name: 'as_said',
    description:
      'Hands the teacher\'s command to the app\'s own reader, which knows every command of the board, sees what is on the slide and does the whole of it. words = the command in the teacher\'s own words and language, complete, every word spelled correctly and numbers as digits, without your name. Use it when no other tool fits what was said exactly, when you are not sure which one does, and always before saying you cannot do something.',
    behavior: 'NON_BLOCKING',
    parameters: { type: 'OBJECT', properties: { words: { type: 'STRING', description: 'the command as the teacher said it' } }, required: ['words'] },
  });
  out.push({
    name: 'look_up',
    description: `Read details the board update does not have. kind is one of: ${VOICE_LOOKUPS.map((l) => `${l.kind} (${l.does})`).join('; ')}.`,
    behavior: 'BLOCKING',
    parameters: {
      type: 'OBJECT',
      properties: {
        kind: { type: 'STRING', enum: VOICE_LOOKUPS.map((l) => l.kind) },
        query: { type: 'STRING', description: 'what to look for, or a student name' },
        slide: { type: 'INTEGER', description: '1-based slide for read_board' },
        minutes: { type: 'NUMBER', description: 'how far back for transcript' },
      },
      required: ['kind'],
    },
  });
  return out;
}

/** What the session needs from the room it lives in. Kept as callbacks so tests can drive it. */
export interface RealtimeHost {
  /** To the teacher's screen. */
  send(msg: RealtimeServerMessage): void;
  /** Board summary as Lumina should see it now; the same refs resolve the next tool call. */
  boardSummary(): { text: string; signature: string } | null | Promise<{ text: string; signature: string } | null>;
  /** Checks and finishes one step against the board summary last sent (refs, names, solutions). */
  finishStep(step: VoiceAction, signal?: AbortSignal, heard?: string): Promise<VoiceAction[]>;
  /** Runs the teacher's own words (`words` as the model understood them, `heard` as they were written down), like a typed command. */
  asSaid?(words: string, heard: string, signal?: AbortSignal): Promise<VoiceAction[]>;
  /** Are these words something the app does at once, without an AI call? */
  quick?(words: string): boolean;
  /** The command in what was heard, when the app knows exactly what it does: it goes before the tool the model picked. */
  exactly?(words: string, heard?: string): string | null;
  /** The command in what was heard, when the app can carry it out although the voice model did nothing. */
  undone?(heard: string): string | null;
  /** Is this a lesson of informatics? Its words are listened for, its rules told, and its commands done by their words. */
  informatics?(): boolean;
  /** Runs read-only look-ups. */
  lookUp(raw: unknown): string | Promise<string>;
  /** Counts AI use against the school; throws when the allowance is used up. */
  charge(units: number): void;
  /** The teacher's language, for the first instruction. */
  language(): 'el' | 'en' | undefined;
  log?(line: string): void;
  /** Names of the students in class, so «Μαρία, γράψε…» is not taken as said to Lumina. */
  students?(): string[];
  /** Phase 21: bytes already waiting on the link to the teacher's screen (backpressure). */
  buffered?(): number;
}

export interface RealtimeOptions {
  apiKey: string;
  url?: string;
  model?: string;
  /** Tests shorten the waits. */
  toolWaitMs?: number;
  slowToolWaitMs?: number;
  idleCloseMs?: number;
  contextEveryMs?: number;
}

interface FunctionCall {
  id: string;
  name: string;
  args?: Record<string, unknown>;
}

interface PendingTool {
  callId: string;
  name: string;
  resolve: (r: RealtimeToolResult) => void;
}

/** One tool call from Gemini, tied to our own id for it and a way to stop its preparation. */
interface CallRecord {
  providerId: string;
  callId: string;
  name: string;
  lane: ExecutionLane;
  abort: AbortController;
  /** The model's turn it was made in. */
  turn: number;
  /** The teacher's sentence it is about. */
  sentence: number;
  /** Nothing came of it: what was said is still to be done. */
  failed?: boolean;
}

/** Control marks and headings of the model's own reasoning. */
/** A call she read out instead of making it («ασαΐδ{words: …»). */
const LEAKED_SPEECH = /as_said|ασα[ιϊΐ]δ|[{(]\s*["']?words\b|\bwords\s*[:=]|default_api|tool_code|<ctrl/i;
const LEAKED_NOTES = /<ctrl\d+>|<\/?(?:thought|think|tool_call)>|developer instructions|system instruction/i;

/**
 * How Gemini should listen: the languages of the lesson, the words to expect, and a little more patience than
 * usual, so «σχεδίασε έναν κύκλο … με ακτίνα 3» stays one command and the first syllable of «Λούμινα» is not lost.
 */
const hearing = (lang: 'el' | 'en', informatics: boolean) => ({
  inputAudioTranscription: { languageCodes: speechLanguages(lang), customVocabulary: speechVocabulary(lang, informatics) },
  realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: 'END_SENSITIVITY_LOW', prefixPaddingMs: 300, silenceDurationMs: 700 } },
});

type State = 'connecting' | 'live' | 'reconnecting' | 'closed';

export function realtimeAvailable(): boolean {
  return Boolean(process.env.GEMINI_LIVE_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
}

export class RealtimeSession {
  private upstream: WebSocket | null = null;
  private state: State = 'connecting';
  private resumeHandle: string | undefined;
  private lastAudioAt = Date.now();
  private idleTimer: NodeJS.Timeout | null = null;
  private minuteTimer: NodeJS.Timeout | null = null;
  private contextTimer: NodeJS.Timeout | null = null;
  private lastSignature = '';
  /** Board steps are run one at a time, in the order Lumina made them (background jobs are not). */
  private queue: Promise<void> = Promise.resolve();
  /** Gemini's call id → our call id, lane and abort handle, so a cancellation reaches the right step. */
  private calls = new Map<string, CallRecord>();
  /** Background jobs running now (for tests and status). */
  private background = new Set<string>();
  private pending = new Map<string, PendingTool>();
  private cancelled = new Set<string>();
  /** Set when a call in the current turn did not finish: later calls in that turn are not started. */
  private blockedBy: string | null = null;
  private seq = 0;
  private closedReason: string | undefined;
  /** Phase 21: audio is dropped, not queued, when a link falls behind. */
  private upGate = new AudioGate(UPSTREAM_MAX_BUFFERED_BYTES);
  private downGate = new AudioGate(DOWNSTREAM_MAX_BUFFERED_BYTES);
  /** Phase 21: where the time goes (speech → first reply audio, tool call → board result, …). */
  readonly trace = new LatencyTrace();
  private heardAt = 0;
  private replyStarted = false;
  private contextSoon: NodeJS.Timeout | null = null;
  private counts = { toolCalls: 0, cancelled: 0, reconnects: 0 };
  /** Her voice reaches the class only when she was spoken to, or reports what she did. */
  private gate = new SpeechGate(
    (r) => {
      if (r.kind === 'words') this.host.send({ type: 'rt:transcript', who: 'lumina', text: r.text });
      // Lumina's voice is dropped, not queued, when the teacher's link is far behind.
      else if (this.downGate.allow(this.host.buffered?.() ?? 0)) this.host.send({ type: 'rt:audio', data: r.data });
    },
    () => this.host.students?.() ?? []
  );
  /** Slow jobs asked for in this turn: the model sometimes sends the same call twice. */
  private askedThisTurn = new Set<string>();
  /** The teacher's words that were already carried out, each once. */
  private said = new DoneSaid();
  private saidBy = new Map<string, DoneCommand>();
  /** How many sentences were heard, and the commands in words still being prepared, with the sentence of each. */
  private sentence = 0;
  private making = new Map<string, { sentence: number; done: Promise<unknown> }>();
  /** The sentence as it was written down, the last sentence a call was made for, and what the app did without one. */
  private lastWords = '';
  /** The model's turns so far, and the words of the last few: a turn often ends right after its call, before the call is looked at. */
  private turn = 0;
  private turnWords: Array<{ turn: number; words: string; at: number }> = [];
  private spoken = '';
  private undoneTimer: NodeJS.Timeout | null = null;
  private byApp: { command: string; at: number; sentence: number } | null = null;

  constructor(
    private host: RealtimeHost,
    private opts: RealtimeOptions
  ) {}

  get isOpen(): boolean {
    return this.state !== 'closed';
  }

  start(): void {
    try {
      this.host.charge(START_UNITS);
    } catch (err) {
      this.host.send({ type: 'rt:status', state: 'unavailable', reason: err instanceof Error ? err.message : 'budget' });
      this.state = 'closed';
      return;
    }
    this.connect();
    this.minuteTimer = setInterval(() => {
      try {
        this.host.charge(UNITS_PER_MINUTE);
      } catch (err) {
        this.stop(err instanceof Error ? err.message : 'budget');
      }
    }, 60_000);
    this.idleTimer = setInterval(() => {
      if (Date.now() - this.lastAudioAt > (this.opts.idleCloseMs ?? IDLE_CLOSE_MS)) this.stop('idle');
    }, 5_000);
    this.contextTimer = setInterval(() => this.pushContext(false), this.opts.contextEveryMs ?? CONTEXT_EVERY_MS);
  }

  /** Set once Google refused the speech settings of `hearing`: this server then goes on without them. */
  private static plainHearing = false;

  private connect(): void {
    const url = `${this.opts.url || process.env.GEMINI_LIVE_URL || DEFAULT_LIVE_URL}?key=${encodeURIComponent(this.opts.apiKey)}`;
    const ws = new WebSocket(url);
    this.upstream = ws;
    this.host.send({ type: 'rt:status', state: this.state === 'reconnecting' ? 'reconnecting' : 'connecting' });
    let ready = false;
    const tuned = !RealtimeSession.plainHearing;
    ws.on('open', () => {
      const lang = this.host.language();
      const informatics = lang !== 'en' && Boolean(this.host.informatics?.());
      const setup: Record<string, unknown> = {
        model: `models/${this.opts.model || process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL}`,
        generationConfig: { responseModalities: ['AUDIO'] },
        systemInstruction: {
          parts: [{ text: `${REALTIME_PROMPT}\n\nThe teacher's language: ${lang === 'en' ? 'English' : 'Greek'}.${informatics ? `\n\n${REALTIME_INFORMATICS}` : ''}` }],
        },
        tools: [{ functionDeclarations: buildRealtimeTools(informatics) }],
        ...(tuned ? hearing(lang === 'en' ? 'en' : 'el', informatics) : { inputAudioTranscription: {} }),
        outputAudioTranscription: {},
        contextWindowCompression: { slidingWindow: {} },
        sessionResumption: this.resumeHandle ? { handle: this.resumeHandle } : {},
      };
      ws.send(JSON.stringify({ setup }));
    });
    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (msg.setupComplete) ready = true;
      this.onUpstream(msg);
    });
    ws.on('close', (code, reason) => {
      if (this.upstream !== ws) return;
      this.upstream = null;
      if (this.state === 'closed') return;
      // 1007: the model does not take one of the speech settings. Better plain hearing than none.
      if (!ready && tuned && code === 1007) {
        RealtimeSession.plainHearing = true;
        this.host.log?.(`[realtime] speech settings refused, going on without them: ${String(reason).slice(0, 200)}`);
        this.connect();
        return;
      }
      // A planned hand-over (GoAway) or a dropped line: pick the conversation up where it was.
      if (this.resumeHandle && this.state !== 'connecting') {
        this.state = 'reconnecting';
        this.counts.reconnects++;
        setTimeout(() => this.state !== 'closed' && this.connect(), 300);
        return;
      }
      this.finish(String(reason || '') || `closed (${code})`, 'error');
    });
    ws.on('error', (err) => this.host.log?.(`[realtime] upstream error: ${err.message}`));
  }

  private onUpstream(msg: Record<string, unknown>): void {
    if (msg.setupComplete) {
      this.state = 'live';
      this.host.send({ type: 'rt:status', state: 'live' });
      this.lastSignature = '';
      this.pushContext(true);
      return;
    }
    const content = msg.serverContent as Record<string, unknown> | undefined;
    if (content) {
      const turn = content.modelTurn as { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> } | undefined;
      for (const part of turn?.parts || []) {
        if (!part.inlineData?.data) continue;
        if (this.heardAt && !this.replyStarted) {
          this.replyStarted = true;
          this.trace.add('speech_to_reply_audio', Date.now() - this.heardAt);
        }
        this.gate.reply({ kind: 'audio', data: part.inlineData.data });
      }
      const heard = (content.inputTranscription as { text?: string } | undefined)?.text;
      if (heard) {
        this.heardAt = Date.now();
        this.replyStarted = false;
        this.host.send({ type: 'rt:transcript', who: 'teacher', text: heard });
        const before = this.gate.saidNow();
        if (heard.trim() && (!before || before.quietFor > NEW_SENTENCE_MS)) {
          this.said.newWords();
          this.sentence++;
          this.lastWords = '';
        }
        this.lastWords += heard;
        this.gate.heard(heard);
        this.watchUndone(NO_ANSWER_MS);
      }
      const said = (content.outputTranscription as { text?: string } | undefined)?.text;
      if (said) {
        this.spoken = (this.spoken + said).slice(-400);
        if (LEAKED_SPEECH.test(this.spoken)) {
          this.spoken = '';
          this.gate.mute();
          this.host.send({ type: 'rt:interrupted' });
        } else this.gate.reply({ kind: 'words', text: said });
      }
      if (content.interrupted) {
        this.gate.interrupted();
        this.host.send({ type: 'rt:interrupted' });
      }
      if (content.turnComplete) {
        this.spoken = '';
        const over = this.gate.saidNow();
        this.said.turnDone(over?.words ?? '');
        if (over) this.turnWords = [...this.turnWords.slice(-4), { turn: this.turn, words: over.words, at: Date.now() - over.quietFor }];
        this.turn++;
        this.gate.turnDone();
        this.askedThisTurn.clear();
        this.host.send({ type: 'rt:turn_done' });
        // A new turn starts fresh: an unfinished step only blocks the calls made with it.
        this.blockedBy = null;
        this.watchUndone(UNDONE_MS);
      }
    }
    const call = msg.toolCall as { functionCalls?: FunctionCall[] } | undefined;
    if (call?.functionCalls?.length) {
      for (const fc of call.functionCalls) this.dispatch(fc);
    }
    const cancel = msg.toolCallCancellation as { ids?: string[] } | undefined;
    if (cancel?.ids?.length) this.cancelCalls(cancel.ids);
    const resume = msg.sessionResumptionUpdate as { resumable?: boolean; newHandle?: string } | undefined;
    if (resume?.resumable && resume.newHandle) this.resumeHandle = resume.newHandle;
    if (msg.goAway && this.resumeHandle && this.upstream) {
      // The server will end this connection soon: move to a fresh one now, with the same conversation.
      const old = this.upstream;
      this.state = 'reconnecting';
      this.upstream = null;
      old.close();
      this.connect();
    }
  }

  /** She heard a command well and did nothing with it («δεν ακούστηκε καθαρά, πες το ξανά»): then the app does it. */
  private watchUndone(afterMs: number): void {
    if (this.undoneTimer) clearTimeout(this.undoneTimer);
    this.undoneTimer = null;
    if (!this.host.undone || !this.host.asSaid || !this.host.informatics?.() || !this.lastWords) return;
    const { sentence } = this;
    this.undoneTimer = setTimeout(() => {
      this.undoneTimer = null;
      if (this.state !== 'live' || this.sentence !== sentence || this.byApp?.sentence === sentence) return;
      if ([...this.calls.values()].some((c) => c.sentence >= sentence && !c.failed)) return;
      const command = this.host.undone!(this.lastWords);
      if (!command || this.said.has(command) || this.saidAgain(command)) return;
      this.byApp = { command, at: Date.now(), sentence };
      this.host.log?.('[realtime] a command left undone was carried out by its words');
      this.dispatch({ id: `${BY_APP}${++this.seq}`, name: 'as_said', args: { words: command } });
    }, afterMs);
  }

  /** This call came to nothing, and she may never make it again («ξαναδοκιμάζω»): its sentence is watched as if no call had been made. */
  private cameToNothing(record: CallRecord, why: string): void {
    record.failed = true;
    this.host.log?.(`[realtime] ${record.name} came to nothing: ${why}`);
    this.watchUndone(UNDONE_MS);
  }

  /** The teacher repeats, as she asked, what the app has done in the meantime. */
  private saidAgain(command: string): boolean {
    const did = this.byApp;
    return Boolean(did && did.sentence !== this.sentence && Date.now() - did.at < ASKED_AGAIN_MS && sameCommand(did.command, command));
  }

  /** Sends a call to its lane: instant and background calls do not wait in the queue. */
  private dispatch(fc: FunctionCall): void {
    const words = fc.args?.words;
    // What the app does at once keeps its place in the queue; what needs an AI call lands on its own.
    const lane = fc.name === 'as_said' ? (typeof words === 'string' && this.host.quick?.(words) ? 'interactive' : 'background') : laneFor(fc.name);
    const record: CallRecord = { providerId: fc.id, callId: `rt${++this.seq}`, name: fc.name, lane, abort: new AbortController(), turn: this.turn,
      // A call can come before the words it belongs to.
      sentence: fc.id.startsWith(BY_APP) || this.gate.saidNow() ? this.sentence : this.sentence + 1 };
    this.counts.toolCalls++;
    if (this.heardAt) this.trace.add('speech_to_tool_call', Date.now() - this.heardAt);
    this.calls.set(fc.id, record);
    if (this.calls.size > 200) this.calls.delete(this.calls.keys().next().value as string);
    const run = () => this.runCall(fc, record).catch((err) => this.host.log?.(`[realtime] ${fc.name} failed: ${err instanceof Error ? err.message : err}`));
    if (lane === 'interactive') {
      this.queue = this.queue.then(run, run);
      return;
    }
    if (lane === 'background') {
      this.background.add(record.callId);
      const done = run();
      // The words of this call can still be on their way: then it belongs to the sentence that is coming.
      if (fc.name === 'as_said') this.making.set(fc.id, { sentence: this.sentence + (this.gate.saidNow() ? 0 : 1), done });
      void done.finally(() => {
        this.background.delete(record.callId);
        this.making.delete(fc.id);
      });
      return;
    }
    void run();
  }

  /** Gemini dropped calls (the teacher changed their mind): stop preparing them, and stop them on the screen. */
  private cancelCalls(providerIds: string[]): void {
    const ours: string[] = [];
    for (const id of providerIds) {
      this.cancelled.add(id);
      const rec = this.calls.get(id);
      if (!rec) continue;
      rec.abort.abort();
      this.counts.cancelled++;
      ours.push(rec.callId);
      this.pending.get(rec.callId)?.resolve({ status: 'cancelled', summary: 'Cancelled.' });
    }
    if (ours.length) this.host.send({ type: 'rt:tool_cancel', callIds: ours });
  }

  get backgroundJobs(): number {
    return this.background.size;
  }

  /** `quiet`: nothing was asked of her, so there is nothing to tell the class. */
  private respond(fc: FunctionCall, result: RealtimeToolResult, quiet = false): void {
    const entry = this.saidBy.get(fc.id);
    if (entry) {
      this.saidBy.delete(fc.id);
      this.said.end(entry, !this.cancelled.has(fc.id) && /^(?:done|running|needs_confirmation)$/.test(result.status));
    }
    if (this.cancelled.has(fc.id)) return;
    // The model made no such call: it only sees what changed on the board.
    if (fc.id.startsWith(BY_APP)) return;
    const response: Record<string, unknown> = { id: fc.id, name: fc.name, response: { ...result } };
    // A slow tool's answer arrives after Lumina moved on: she says it when she is free.
    if (SLOW_TOOL_KINDS.has(fc.name) || fc.name === 'as_said') response.scheduling = quiet && fc.name === 'as_said' ? 'SILENT' : 'WHEN_IDLE';
    // After a failure the same request is a new try, not a repeat.
    if (result.status === 'failed' || result.status === 'cancelled') this.askedThisTurn.delete(`${fc.name} ${JSON.stringify(fc.args || {})}`);
    // A look-up only reads: whether its answer is said aloud depends on who was asked.
    if (fc.name !== 'look_up' && !quiet) this.gate.reported(result.status === 'needs_confirmation');
    this.upstreamSend({ toolResponse: { functionResponses: [response] } });
  }

  private async runCall(fc: FunctionCall, record: CallRecord): Promise<void> {
    if (this.state === 'closed' || this.cancelled.has(fc.id)) return;
    // "Only by name": a student calling out «σβήσε τον πίνακα» changes nothing. The words can come a moment after the call.
    if (this.gate.byName) {
      for (let waited = 0; !this.gate.called() && waited < LATE_NAME_MS; waited += 100) await new Promise((r) => setTimeout(r, 100));
      if (!this.gate.called()) {
        this.respond(fc, { status: 'not_started', summary: 'Nobody said your name, so this was not for you and nothing was done. Say nothing about it.' }, true);
        return;
      }
      if (!this.isOpen || this.cancelled.has(fc.id)) return;
    }
    const background = record.lane === 'background';
    if (fc.name === 'look_up') {
      this.respond(fc, { status: 'done', summary: (await this.host.lookUp({ look: [fc.args || {}] })) || 'Nothing found.' });
      return;
    }
    // An earlier step of this turn did not finish: this one may build on it, so it waits.
    // (Instant calls and background jobs do not build on board steps.)
    if (this.blockedBy && record.lane === 'interactive') {
      this.respond(fc, { status: 'not_started', summary: `Not started: “${this.blockedBy}” did not finish.` });
      return;
    }
    // The model's own notes sometimes leak into the words («Παρακαλώ<ctrl94>thought …»): a message
    // like that must never reach the board or the students.
    const args = JSON.stringify(fc.args || {});
    const garbled = LEAKED_NOTES.test(args), teachersWords = fc.name === 'as_said' && Boolean(this.host.asSaid);
    if (garbled && !teachersWords) {
      this.cameToNothing(record, 'garbled');
      this.respond(fc, { status: 'failed', summary: 'The words of this call were garbled, so nothing was done. Call it again with only the words meant for the class.', error: 'garbled' });
      return;
    }
    if (background) {
      const key = `${fc.name} ${args}`;
      if (this.askedThisTurn.has(key)) {
        this.respond(fc, { status: 'running', summary: 'Already being made: this is the same request twice.' });
        return;
      }
      this.askedThisTurn.add(key);
    }
    this.gate.acted();
    let words = teachersWords && !garbled && typeof fc.args?.words === 'string' ? fc.args.words.trim().slice(0, 600) : '';
    // What the teacher says can be written down seconds after the call it led to.
    const since = { sentence: this.saidIn(record.turn) ? this.sentence : this.sentence + 1, until: Date.now() + LATE_EXACT_MS };
    if (wordsDecide(fc.name)) await this.earlierMade();
    const exact = wordsDecide(fc.name) ? await this.exactWords(words, record.turn) : undefined;
    if (!this.isOpen || this.cancelled.has(fc.id)) return;
    if (wordsDecide(fc.name) && (await this.repeats(exact, words, record.turn))) {
      this.respond(fc, ALREADY_DONE, true);
      return;
    }
    if (!this.isOpen || this.cancelled.has(fc.id)) return;
    const heard = this.saidIn(record.turn)?.words ?? '';
    // It was to pass on what the teacher said, and came empty or garbled: what was heard, then.
    if (teachersWords && !words && spokenToLumina(heard)) words = withoutName(heard).trim().slice(0, 600);
    const command = this.host.asSaid ? exact?.command ?? words : '';
    if (command) this.saidBy.set(fc.id, this.said.begin(command, exact?.own === false));
    const step = command ? null : sanitizeVoiceStep({ kind: fc.name, ...(fc.args || {}) });
    if (step?.kind === 'none') {
      this.cameToNothing(record, 'invalid');
      this.respond(fc, { status: 'failed', summary: step.reply || 'Not a board action.', error: 'invalid' });
      return;
    }
    let steps: VoiceAction[];
    let shown = false;
    const show = setTimeout(() => {
      if (!command || !this.isOpen || this.cancelled.has(fc.id)) return;
      shown = true;
      this.host.send({ type: 'rt:working', callId: record.callId, command });
    }, SHOW_WORKING_MS);
    const nothing = () => shown && this.host.send({ type: 'rt:working', callId: record.callId, command, over: true });
    try {
      const own = new AbortController();
      const stop = () => own.abort();
      record.abort.signal.addEventListener('abort', stop, { once: true });
      let ready = false;
      const made = (step ? this.host.finishStep(step, own.signal, heard) : this.host.asSaid!(command, heard, own.signal)).finally(() => (ready = true));
      const late = wordsDecide(fc.name) && !exact && this.host.asSaid ? await Promise.race([made.then(() => undefined, () => undefined), this.lateExact(since, () => ready, record.turn)]) : undefined;
      if (late) {
        // The app knows exactly what this sentence does: that, and not what was being made up for it.
        made.catch(() => undefined);
        own.abort();
        const entry = this.saidBy.get(fc.id);
        if (entry) this.said.end(entry, false);
        this.saidBy.delete(fc.id);
        if (this.said.has(late)) {
          nothing();
          this.respond(fc, ALREADY_DONE, true);
          return;
        }
        this.saidBy.set(fc.id, this.said.begin(late, true));
        steps = await this.host.asSaid!(late, this.saidIn(record.turn)?.words ?? '', record.abort.signal);
      } else steps = await made;
      record.abort.signal.removeEventListener('abort', stop);
    } catch (err) {
      if (record.abort.signal.aborted) return;
      nothing();
      this.respond(fc, { status: 'failed', summary: 'Could not prepare that.', error: err instanceof Error ? err.message : 'error' });
      if (!background) this.blockedBy = fc.name;
      return;
    } finally {
      clearTimeout(show);
    }
    // Cancelled while it was being prepared: nothing reaches the board.
    if (record.abort.signal.aborted || this.cancelled.has(fc.id) || !this.isOpen) return;
    const failedStep = steps.find((s) => s.kind === 'none');
    if (!steps.length || steps.every((s) => s.kind === 'none' || s.kind === 'answer')) nothing();
    if (!steps.length || (failedStep && steps.every((s) => s.kind === 'none'))) {
      this.respond(fc, { status: 'failed', summary: failedStep?.reply || 'Could not do that.' });
      if (!background) this.blockedBy = fc.name;
      return;
    }
    // An answer in words («Υπερχείλιση: η στοίβα είναι γεμάτη.»): she says it, nothing changes on the board.
    if (steps.every((s) => s.kind === 'answer')) {
      this.respond(fc, { status: 'done', summary: `Nothing changed on the board. Tell the teacher exactly this: ${steps.map((s) => s.reply ?? '').join(' ')}` });
      return;
    }
    const callId = record.callId;
    const sentAt = Date.now();
    const wait = background || SLOW_TOOL_KINDS.has(fc.name) ? (this.opts.slowToolWaitMs ?? SLOW_TOOL_WAIT_MS) : (this.opts.toolWaitMs ?? TOOL_WAIT_MS);
    const result = await new Promise<RealtimeToolResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(callId);
        resolve({ status: 'running', summary: 'Still working on the teacher’s screen; no result yet.' });
      }, wait);
      this.pending.set(callId, {
        callId,
        name: fc.name,
        resolve: (r) => {
          clearTimeout(timer);
          this.pending.delete(callId);
          resolve(r);
        },
      });
      this.host.send({ type: 'rt:tool_call', callId, name: fc.name, steps });
    });
    if (result.status !== 'running') this.trace.add(`board_roundtrip_${record.lane}`, Date.now() - sentAt);
    if (!background && record.lane === 'interactive' && result.status !== 'done' && result.status !== 'needs_confirmation') this.blockedBy = fc.name;
    this.respond(fc, result);
    // The board changed: Lumina gets the new summary (and new refs) before her next call.
    await this.sendContext(false).catch(() => undefined);
  }

  /** What an earlier sentence asked for is still being made: this one may be about it («κάνε το διάγραμμα ροής του»). */
  private async earlierMade(): Promise<void> {
    if (!this.making.size) return;
    for (let waited = 0; !this.gate.saidNow() && waited < LATE_WORDS_MS; waited += 50) await new Promise((r) => setTimeout(r, 50));
    const before = [...this.making.values()].filter((m) => m.sentence < this.sentence).map((m) => m.done);
    if (!before.length) return;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.all(before), new Promise((r) => (timer = setTimeout(r, EARLIER_MS)))]);
    clearTimeout(timer);
  }

  /** What was said in the turn a call was made in, also once that turn is over; else what is being said now. */
  private saidIn(turn: number): { words: string; quietFor: number } | null {
    const over = this.turnWords.find((t) => t.turn === turn);
    return over ? { words: over.words, quietFor: Date.now() - over.at } : this.gate.saidNow();
  }

  /** Is this call what the teacher's last words have already led to? */
  private async repeats(exact: { command: string; own: boolean } | undefined, words: string, turn: number): Promise<boolean> {
    // Nothing new was heard yet: new words may be a moment behind the call.
    for (let waited = 0; this.said.any && !this.saidIn(turn) && waited < LATE_WORDS_MS; waited += 50) await new Promise((r) => setTimeout(r, 50));
    if (exact && this.saidAgain(exact.command)) return true;
    if (exact?.own) return this.said.has(exact.command);
    // What was heard is one command as a whole, and her own reading of it has been carried out: that was it.
    if (exact) return this.said.any;
    return (words !== '' && this.said.has(words)) || this.said.whole(this.saidIn(turn)?.words ?? '');
  }

  /** What the teacher's words do exactly, once they are all written down; else the words the model passed on. */
  private async exactWords(words: string, turn: number): Promise<{ command: string; own: boolean } | undefined> {
    const exactly = this.host.informatics?.() && this.host.exactly;
    if (!exactly) return undefined;
    const known = words ? exactly(words, this.saidIn(turn)?.words) : null;
    if (known) return { command: known, own: true };
    // The teacher may already be saying the next thing: that is not what this call is about.
    const mine = this.saidIn(turn) ? this.sentence : null;
    // A whole program is never what the teacher said: then their own words are worth a longer wait.
    const most = words.includes('\n') ? OWN_WORDS_MS : LATE_WORDS_MS;
    for (let waited = 0; waited < most; waited += 50) {
      const said = this.saidIn(turn);
      if (said && said.quietFor >= WORDS_COMPLETE_MS) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    if (mine !== null && mine !== this.sentence) return undefined;
    const said = this.saidIn(turn);
    const command = said ? exactly(said.words) : null;
    return command ? { command, own: false } : undefined;
  }

  /** The words of this call's own sentence, written down only while it was being prepared, when they say exactly what to do. */
  private async lateExact(since: { sentence: number; until: number }, over: () => boolean, turn: number): Promise<string | undefined> {
    const exactly = this.host.informatics?.() && this.host.exactly;
    if (!exactly) return undefined;
    for (let seen = ''; !over() && this.isOpen && Date.now() < since.until; await new Promise((r) => setTimeout(r, 50))) {
      if (this.sentence > since.sentence) return undefined;
      const said = this.sentence === since.sentence ? this.saidIn(turn) : null;
      if (!said || said.quietFor < WORDS_COMPLETE_MS || said.words === seen) continue;
      seen = said.words;
      const command = exactly(seen);
      if (command) return command;
    }
    return undefined;
  }

  /** The teacher's screen reports what a tool call really did. */
  toolResult(callId: string, result: RealtimeToolResult): void {
    this.pending.get(callId)?.resolve(result);
  }

  /** Act only on what is said with her name («Λούμινα, …»), or on anything meant for her. */
  setByName(on: boolean): void {
    this.gate.byName = on;
  }

  audio(base64: string): void {
    this.lastAudioAt = Date.now();
    if (this.state !== 'live') return;
    // Stale microphone audio is worse than none: drop it while the line to Gemini is backed up.
    if (!this.upGate.allow(this.upstream?.bufferedAmount ?? 0)) return;
    this.upstreamSend({ realtimeInput: { audio: { data: base64, mimeType: 'audio/pcm;rate=16000' } } });
  }

  /** The microphone paused: whatever was said so far is a finished turn. */
  audioEnd(): void {
    if (this.state === 'live') this.upstreamSend({ realtimeInput: { audioStreamEnd: true } });
  }

  /** Something changed that the board summary shows (a selection): send it without waiting. */
  contextChanged(): void {
    this.pushContext(false);
  }

  /**
   * Phase 21: event-driven perception. The room changed (a board edit, a student joined, a poll
   * vote): Lumina gets the new summary shortly after, batched so a burst of changes sends one.
   */
  roomChanged(delayMs = BOARD_CHANGE_DEBOUNCE_MS): void {
    if (this.state !== 'live' || this.contextSoon) return;
    this.contextSoon = setTimeout(() => {
      this.contextSoon = null;
      this.pushContext(false);
    }, delayMs);
    this.contextSoon.unref?.();
  }

  /** Phase 21: re-announce the current state (a teacher screen that reconnected and took the session back). */
  announce(): void {
    if (this.state === 'closed') return;
    this.host.send({ type: 'rt:status', state: this.state === 'live' ? 'live' : this.state === 'reconnecting' ? 'reconnecting' : 'connecting' });
    this.lastSignature = '';
    this.pushContext(true);
  }

  /** Phase 21: numbers for this session (latency, dropped audio, calls). */
  stats() {
    return { latency: this.trace.summary(), audioUp: this.upGate.snapshot, audioDown: this.downGate.snapshot, silenced: this.gate.silenced, ...this.counts };
  }

  private pushContext(force: boolean): void {
    void this.sendContext(force).catch(() => undefined);
  }

  private async sendContext(force: boolean): Promise<void> {
    if (this.state !== 'live') return;
    const board = await this.host.boardSummary();
    if (!board || this.state !== 'live') return;
    if (!force && board.signature === this.lastSignature) return;
    this.lastSignature = board.signature;
    // Background knowledge, not a question: Lumina reads it and does not answer it.
    this.upstreamSend({
      clientContent: {
        turns: [{ role: 'user', parts: [{ text: `[Board update — do not reply to this]\n${board.text}` }] }],
        turnComplete: false,
      },
    });
  }

  private upstreamSend(payload: unknown): void {
    if (this.upstream?.readyState === WebSocket.OPEN) this.upstream.send(JSON.stringify(payload));
  }

  stop(reason = 'stopped'): void {
    this.finish(reason, 'closed');
  }

  private finish(reason: string, state: 'closed' | 'error'): void {
    if (this.state === 'closed') return;
    this.state = 'closed';
    this.closedReason = reason;
    for (const t of [this.idleTimer, this.minuteTimer]) if (t) clearInterval(t);
    if (this.contextTimer) clearInterval(this.contextTimer);
    if (this.contextSoon) clearTimeout(this.contextSoon);
    if (this.undoneTimer) clearTimeout(this.undoneTimer);
    this.contextSoon = null;
    recordRealtimeSession(this.stats());
    for (const p of [...this.pending.values()]) p.resolve({ status: 'cancelled', summary: 'The voice session ended.' });
    const up = this.upstream;
    this.upstream = null;
    up?.close();
    this.host.send({ type: 'rt:status', state, reason });
  }

  get reason(): string | undefined {
    return this.closedReason;
  }
}

/** Accepts only what a tool result may say; the browser is not trusted to shape the reply. */
export function readToolResult(raw: unknown): RealtimeToolResult {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const statuses = ['done', 'partial', 'failed', 'not_started', 'needs_confirmation', 'cancelled', 'running'] as const;
  const status = statuses.includes(src.status as (typeof statuses)[number]) ? (src.status as RealtimeToolResult['status']) : 'failed';
  const out: RealtimeToolResult = { status, summary: typeof src.summary === 'string' ? src.summary.slice(0, 300) : '' };
  if (typeof src.error === 'string') out.error = src.error.slice(0, 200);
  if (Array.isArray(src.created)) out.created = src.created.filter((x): x is string => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 80));
  return out;
}


/**
 * Phase 21: totals over every realtime session since the server started, for /api/health.
 * Only numbers: no words, no names.
 */
const totals = { sessions: 0, toolCalls: 0, cancelled: 0, reconnects: 0, silenced: 0, audioUpDropped: 0, audioDownDropped: 0 };
const recentLatency = new LatencyTrace(500);

export function recordRealtimeSession(s: ReturnType<RealtimeSession['stats']>): void {
  totals.sessions++;
  totals.toolCalls += s.toolCalls;
  totals.cancelled += s.cancelled;
  totals.reconnects += s.reconnects;
  totals.silenced += s.silenced;
  totals.audioUpDropped += s.audioUp.dropped;
  totals.audioDownDropped += s.audioDown.dropped;
  for (const [name, v] of Object.entries(s.latency)) recentLatency.add(name, v.p50);
}

export function realtimeHealth() {
  return { ...totals, latencyP50OfSessions: recentLatency.summary() };
}
