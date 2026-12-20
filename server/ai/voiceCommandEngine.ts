import { QuizDelivery, VoiceAction, VoiceActionKind } from '../../shared/types';
import { runConfiguredJsonAI } from './providerRunner';
import { VOICE_COMMANDS_PROMPT } from '../prompts/liveLesson';
import { hasGreek, matchGreekVoiceRule } from './voiceRulesEl';
import { writeFormula } from './formulaEngine';
import { drawDiagram } from './diagramEngine';
import { isEquationLike, plainToLatex, toGreekNotation } from '../../shared/mathText';
import { currentAIContext } from '../aiContext';

/**
 * Turns what the teacher said after "Lumina, ..." into one board action.
 * Common commands are matched instantly by rules; anything else goes to the fast model,
 * which may only pick from the fixed action list below.
 */

const KINDS: VoiceActionKind[] = [
  'next_slide',
  'previous_slide',
  'go_to_slide',
  'new_slide',
  'write_on_board',
  'write_formula',
  'draw_diagram',
  'make_quiz',
  'group_stickies',
  'lesson_handout',
  'start_timer',
  'stop_timer',
  'spotlight_student',
  'share_with_class',
  'show_notes',
  'reveal_answers',
  'close',
  'undo',
  'clear_board',
  'pause_listening',
  'end_live_lesson',
  'confirm',
  'cancel',
  'none',
];

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, half: 0.5,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: -1,
};

function toNumber(word: string | undefined): number | null {
  if (!word) return null;
  const w = word.toLowerCase();
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w);
  return w in NUMBER_WORDS ? NUMBER_WORDS[w] : null;
}

const NUM = '(\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|half)';

export function normalizeCommand(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"]/g, '')
    .replace(/[.!?,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(please|can you|could you|would you|now|okay|ok|and|then|um|uh)\s+/g, '')
    .replace(/^(please|can you|could you|would you)\s+/g, '')
    .replace(/\s+please$/, '')
    .trim();
}

const DEVICES_RE =
  /\s*(?:and )?(?:send(?: it)?|put(?: it)?|push(?: it)?)? ?(?:on|onto|to) (?:their|the students'?|students'?|everyone'?s|everybody'?s|the class'?s?) (?:phones?|devices?|tablets?|ipads?|laptops?|chromebooks?|computers?|screens?)$/;
const SCREEN_RE = /\s*(?:and )?(?:show(?: it)?|put(?: it)?)? ?(?:on|onto) (?:the|my) (?:screen|board|projector|whiteboard|smartboard)$/;

/** "... on their phones" / "... on the screen" at the end of a quiz command. */
export function splitDelivery(t: string): { rest: string; delivery?: QuizDelivery } {
  if (DEVICES_RE.test(t)) return { rest: t.replace(DEVICES_RE, '').trim(), delivery: 'devices' };
  if (SCREEN_RE.test(t)) return { rest: t.replace(SCREEN_RE, '').trim(), delivery: 'screen' };
  return { rest: t };
}

/** Instant match for the commands teachers use most. Returns null when the model should decide. */
export function matchVoiceRule(raw: string): VoiceAction | null {
  if (hasGreek(raw)) return matchGreekVoiceRule(raw);
  const t = normalizeCommand(raw);
  if (!t) return { kind: 'none', reply: 'Say a command after “Lumina”.' };

  if (/^(yes|yeah|yep|confirm|confirmed|do it|go ahead|send it|ok send it|okay send it|share it|correct)$/.test(t)) {
    return { kind: 'confirm' };
  }
  if (/^(no|nope|cancel|cancel that|never ?mind|stop that|don'?t|do not)$/.test(t)) return { kind: 'cancel' };

  if (/^(undo|undo that|take that back|go back one step|scratch that|remove that)$/.test(t)) return { kind: 'undo' };
  if (/^(clear|wipe|erase|clean)( (the|this))? (board|slide|page|whiteboard)( clean)?$|^(clear|wipe) (it|everything)$/.test(t)) return { kind: 'clear_board' };

  if (/^((go|move|skip) (on )?to )?(the )?next (slide|page)$|^next$|^(go )?forward( one slide)?$/.test(t)) {
    return { kind: 'next_slide' };
  }
  const goToOrdinal = t.match(/^(go to|show|open|jump to) (the )?(first|second|third|fourth|fifth|last) (slide|page)$/);
  if (goToOrdinal) {
    const n = toNumber(goToOrdinal[3]);
    if (n) return { kind: 'go_to_slide', slideNumber: n };
  }
  if (/^((go|move) (back )?to )?(the )?(previous|last|prior) (slide|page)$|^(go )?back( one slide)?$|^previous$/.test(t)) {
    return { kind: 'previous_slide' };
  }
  const goTo = t.match(new RegExp(`^(go to|show|open|jump to|switch to) (slide|page) (number )?${NUM}$`));
  if (goTo) {
    const n = toNumber(goTo[4]);
    if (n && n >= 1) return { kind: 'go_to_slide', slideNumber: Math.round(n) };
  }

  const newSlide = t.match(/^(make |add |create |give me |start )?(a )?(new|blank|fresh|empty) (slide|page)( called (.+)| titled (.+)| for (.+)| about (.+))?$/);
  if (newSlide) {
    const title = (newSlide[6] || newSlide[7] || newSlide[8] || newSlide[9] || '').trim();
    return title ? { kind: 'new_slide', title: capitalize(title).slice(0, 80) } : { kind: 'new_slide' };
  }

  if (/^(stop|cancel|clear|end|reset) (the )?timer$/.test(t)) return { kind: 'stop_timer' };
  const timer =
    t.match(new RegExp(`^(start |set |put on |give them |give us )?(a |an )?${NUM}[ -](minute|min|second|sec)s?( timer| countdown)?$`)) ||
    t.match(new RegExp(`^(start |set )?(a )?(timer|countdown) (for )?${NUM} (minute|min|second|sec)s?$`));
  if (timer) {
    const numWord = timer[3] && !/timer|countdown/.test(timer[3]) ? timer[3] : timer[5];
    const unit = timer[3] && !/timer|countdown/.test(timer[3]) ? timer[4] : timer[6];
    const n = toNumber(numWord);
    if (n && n > 0) {
      const seconds = Math.round(/^sec/.test(unit) ? n : n * 60);
      return { kind: 'start_timer', seconds: Math.min(seconds, 3 * 3600) };
    }
  }

  if (/^(pause|stop|mute) (listening|the mic|the microphone|recording)$|^stop listening for now$/.test(t)) {
    return { kind: 'pause_listening' };
  }
  if (/^(end|stop|finish) (the )?(live )?(lesson|class|session)$/.test(t)) return { kind: 'end_live_lesson' };

  if (/^(show|open|go to) (me )?(the )?(live )?notes( slide)?$/.test(t)) return { kind: 'show_notes' };
  if (/^(close|hide|dismiss|exit)( (this|that|it|the (quiz|handout|window|panel|popup|results)))?$/.test(t)) return { kind: 'close' };

  if (/^(group|sort|cluster|organi[sz]e) (the |these |all the |our )?(sticky notes|stickies|sticky|post[- ]?its|notes on this slide|ideas)$/.test(t)) {
    return { kind: 'group_stickies' };
  }
  if (/^(make|create|build|write|turn this into|generate) (a |the )?(lesson )?handout$|^handout$/.test(t)) {
    return { kind: 'lesson_handout' };
  }

  if (/^(send|push|put|give) (it|this|that|the quiz|the test|the quick test) (to|on|onto) (their|the students'?|students'?|everyone'?s|everybody'?s|the class'?s?) ?(phones?|devices?|tablets?|ipads?|laptops?|chromebooks?|computers?|screens?)?$|^(send|push) (it|this|that) to (the class|everyone|everybody|the students|students)$/.test(t)) {
    return { kind: 'share_with_class' };
  }
  if (/^(show|reveal|give them|tell them) (the|all the)? ?(answers|correct answers|answer key|solutions)$/.test(t)) {
    return { kind: 'reveal_answers', show: true };
  }
  if (/^(hide|cover) (the )?(answers|answer key|solutions)$/.test(t)) return { kind: 'reveal_answers', show: false };

  const { rest: quizText, delivery } = splitDelivery(t);
  const quiz = quizText.match(
    /^(?:let'?s |let us )?(?:make|give|create|start|run|do|have|set)(?: them| us| me| the class)?(?: a| an)?(?: quick| short| little| pop)?(?: (\S+)[ -]question)?(?: quick| short| little| pop)? (quiz|test|quick test|check for understanding|exit ticket)(?: (?:on|about|for) (.+))?$/
  );
  // Short spoken forms: "quick test", "pop quiz", "let's see what you've understood, quick test".
  const shortQuiz = quizText.match(/(?:^|\s)(?:a |the )?(?:quick test|quick quiz|pop quiz|quiz time|test time)(?: (?:on|about) (.+))?$/);
  if (!quiz && shortQuiz) {
    const action: VoiceAction = { kind: 'make_quiz' };
    if (delivery) action.delivery = delivery;
    const topic = shortQuiz[1]?.trim();
    if (topic) action.topic = topic.slice(0, 160);
    return action;
  }
  if (quiz) {
    const n = toNumber(quiz[1]);
    const topic = quiz[3]?.trim();
    const action: VoiceAction = { kind: 'make_quiz' };
    if (delivery) action.delivery = delivery;
    if (n && n >= 1) action.questionCount = Math.min(15, Math.round(n));
    if (topic && !/^(this|that|it|what we did|today|this lesson|the lesson)$/.test(topic)) action.topic = topic.slice(0, 160);
    return action;
  }

  // "write the formula for kinetic energy" / "show the equation of motion"
  const formula = t.match(
    /^(?:write|show|put up|give me|give us|display|add)(?: me| us)?(?: down)? (?:the |a )?(?:formula|equation|law|expression)(?: (?:for|of|that gives|giving))? (.+?)(?: on the board)?$/
  );
  if (formula) {
    const what = formula[1].trim();
    if (what) return { kind: 'write_formula', text: what.slice(0, 200) };
  }

  // "draw a free-body diagram of a box on an incline" / "plot y = x^2" / "sketch a series circuit"
  const draw = t.match(/^(?:please )?(?:draw|sketch|plot|graph|make|show)(?: me| us)?(?: on the board)? (.+)$/);
  if (draw && (/^(?:draw|sketch|plot|graph) /.test(t.replace(/^please /, '')) || /\b(?:diagram|graph|plot|circuit|flowchart|flow chart|sketch)\b/.test(draw[1]))) {
    const what = raw.trim().replace(/^(?:please\s+)?(?:draw|sketch|plot|graph|make|show)(?:\s+(?:me|us))?(?:\s+on the board)?\s+/i, '').replace(/[.!]+$/, '').trim();
    if (what) return { kind: 'draw_diagram', text: what.slice(0, 300) };
  }

  const write = raw.trim().match(/^(?:please\s+)?(?:write|put|add)\s+(?:this\s+|that\s+)?(?:on|onto|to)\s+the\s+board[\s:,-]+(.+)$/i)
    || raw.trim().match(/^(?:please\s+)?write(?:\s+down)?[\s:,-]+(.+)$/i);
  if (write) {
    const text = capitalize(write[1].trim().replace(/^["“]|["”]$/g, '').replace(/^that\s+/i, ''));
    if (text && !/^(on|onto|to) the board$/i.test(text)) return { kind: 'write_on_board', text: text.slice(0, 400) };
  }

  return null;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const VOICE_SYSTEM_PROMPT = VOICE_COMMANDS_PROMPT;

export interface VoiceCommandRequest {
  text: string;
  slideCount: number;
  currentSlide: number;
  slideTitles: string[];
  studentNames: string[];
  openArtifactTitle?: string;
  pendingConfirmation?: string;
  subject?: string;
}

export function sanitizeVoiceAction(input: unknown): VoiceAction {
  const src = (input && typeof input === 'object' ? (input as Record<string, unknown>) : {}) as Record<string, unknown>;
  const action = (src.action && typeof src.action === 'object' ? src.action : src) as Record<string, unknown>;
  const kind = KINDS.includes(action.kind as VoiceActionKind) ? (action.kind as VoiceActionKind) : 'none';
  const out: VoiceAction = { kind };
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
  const num = (v: unknown) => {
    const n = typeof v === 'string' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
  };
  if (kind === 'go_to_slide') {
    const n = num(action.slideNumber);
    if (n === undefined) return { kind: 'none', reply: 'Which slide number?' };
    out.slideNumber = Math.round(n);
  }
  if (kind === 'new_slide') out.title = str(action.title, 80);
  if (kind === 'write_formula') {
    out.text = str(action.text, 200);
    out.latex = str(action.latex, 600);
    out.label = str(action.label, 80);
    if (!out.text && !out.latex) return { kind: 'none', reply: 'Which formula?' };
  }
  if (kind === 'draw_diagram') {
    out.text = str(action.text, 300);
    if (!out.text) return { kind: 'none', reply: 'What should I draw?' };
  }
  if (kind === 'write_on_board') {
    out.text = str(action.text, 400);
    if (!out.text) return { kind: 'none', reply: 'What should I write?' };
  }
  if (kind === 'make_quiz') {
    out.topic = str(action.topic, 160);
    const n = num(action.questionCount);
    if (n !== undefined) out.questionCount = Math.max(1, Math.min(15, Math.round(n)));
    if (action.delivery === 'devices' || action.delivery === 'screen') out.delivery = action.delivery;
  }
  if (kind === 'start_timer') {
    const n = num(action.seconds);
    if (!n || n <= 0) return { kind: 'none', reply: 'How long should the timer run?' };
    out.seconds = Math.min(Math.round(n), 3 * 3600);
  }
  if (kind === 'spotlight_student') {
    out.studentName = str(action.studentName, 80);
    if (!out.studentName) return { kind: 'none', reply: 'Whose work should I show?' };
  }
  if (kind === 'reveal_answers') out.show = action.show !== false;
  if (kind === 'none') out.reply = str(action.reply, 120) || 'I can change slides, write, run timers, quizzes and more.';
  return out;
}

export async function interpretVoiceCommand(req: VoiceCommandRequest): Promise<{
  action: VoiceAction;
  source: 'rules' | 'ai' | 'offline';
  providerUsed: string | null;
}> {
  const ruled = matchVoiceRule(req.text);
  if (ruled) {
    const action = await completeFormula(ruled, req.subject);
    return { action, source: 'rules', providerUsed: null };
  }

  const userPrompt = [
    req.subject ? `Subject: ${req.subject}` : '',
    `Slides: ${req.slideCount} (on slide ${req.currentSlide})`,
    req.slideTitles.length ? `Slide titles: ${req.slideTitles.map((t, i) => `${i + 1}. ${t}`).join(' | ')}` : '',
    req.studentNames.length ? `Students: ${req.studentNames.join(', ')}` : 'Students: none joined',
    req.openArtifactTitle ? `Open on the teacher's screen: ${req.openArtifactTitle}` : '',
    req.pendingConfirmation ? `Waiting for the teacher to confirm: ${req.pendingConfirmation}` : '',
    '',
    `Teacher said: "Lumina, ${req.text}"`,
  ]
    .filter(Boolean)
    .join('\n');

  const ai = await runConfiguredJsonAI({
    memory: false, // picking a board action needs no memory, and this call must stay fast
    systemPrompt: VOICE_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 200,
    fast: true,
    timeoutMs: 8000,
  });
  if (!ai) {
    return {
      action: {
        kind: 'none',
        reply: 'Without an AI key I know: next slide, new slide, timer, undo, write …',
      },
      source: 'offline',
      providerUsed: null,
    };
  }
  const action = await completeFormula(sanitizeVoiceAction(ai.raw), req.subject);
  return { action, source: 'ai', providerUsed: ai.providerUsed };
}

/**
 * Formulas go on the board typeset. Words to write that read as a formula ("F = μ·N") become a
 * formula without AI; "the formula for kinetic energy" is written by the formula engine.
 */
const SPOKEN_EQUATION = /(?:^|\s)(?:ίσον|ίσο με|ισούται με|ισούται|equals|is equal to)(?:\s|$)/i;

export async function completeFormula(action: VoiceAction, subject?: string): Promise<VoiceAction> {
  if (action.kind === 'draw_diagram') {
    const result = await drawDiagram({ request: action.text || '', subject });
    if (!result.spec || !result.layout) return { kind: 'none', reply: result.reply || 'I couldn’t tell what to draw.' };
    return { ...action, label: result.spec.title, diagram: { spec: result.spec, layout: result.layout } };
  }
  if (action.kind === 'write_on_board' && action.text && isEquationLike(action.text)) {
    return { kind: 'write_formula', text: action.text, latex: plainToLatex(action.text) };
  }
  // Spoken math ("F ίσον μ επί N", "v equals d over t"): the formula engine writes it; without AI
  // the words go on the board as said.
  if (action.kind === 'write_on_board' && action.text && SPOKEN_EQUATION.test(action.text) && action.text.split(/\s+/).length <= 14) {
    const result = await writeFormula({ request: action.text, subject });
    return result.latex ? { kind: 'write_formula', text: action.text, latex: result.latex, label: result.label } : action;
  }
  if (action.kind === 'write_formula' && action.latex) {
    return currentAIContext()?.language === 'el' ? { ...action, latex: toGreekNotation(action.latex) } : action;
  }
  if (action.kind !== 'write_formula') return action;
  const request = action.text || '';
  if (isEquationLike(request)) return { ...action, latex: plainToLatex(request) };
  const result = await writeFormula({ request, subject });
  if (!result.latex) return { kind: 'none', reply: result.reply || 'I couldn’t tell which formula you meant.' };
  return { ...action, latex: result.latex, label: action.label || result.label };
}
