import type { RoomState, VoiceAction } from '../../shared/types';
import { compileExpression } from '../../shared/diagram/expr';
import { plainToLatex, toGreekNotation } from '../../shared/mathText';
import { runConfiguredJsonAI } from './providerRunner';
import { SOLVE_PROMPT } from '../prompts/liveLesson';
import { currentAIContext } from '../aiContext';
import type { VoiceQuizData } from './voiceLookups';

/**
 * Phase 13 write tools that the server finishes before the teacher's screen runs them: choosing
 * students and groups from the real class list, computing a table of values, solving a problem.
 */

const greek = (room?: RoomState) => (currentAIContext()?.language ?? room?.language) === 'el';

function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** pick_student: the names come from who is actually here, never from the AI. */
export function pickStudents(step: VoiceAction, room: RoomState, quiz?: VoiceQuizData, random: () => number = Math.random): VoiceAction {
  const online = room.students.filter((s) => s.online);
  if (!online.length) return { kind: 'none', reply: 'No students are connected.' };
  const who = step.who || 'anyone';
  let pool = online;
  if (who === 'lost') pool = online.filter((s) => s.pulse !== 'following');
  else if (who === 'not_answered') {
    if (room.activePoll && !room.activePoll.closed) pool = online.filter((s) => !room.activePoll!.votedClientIds.includes(s.clientId));
    else if (quiz) pool = online.filter((s) => !quiz.submissions.some((x) => x.clientId === s.clientId));
  } else if (who === 'wrong_answer') {
    if (!quiz) return { kind: 'none', reply: 'There has been no quiz yet.' };
    const wrong = new Set(quiz.submissions.filter((x) => x.score < x.total).map((x) => x.clientId));
    pool = online.filter((s) => wrong.has(s.clientId));
  } else if (who === 'quiet') {
    const spoke = new Set(room.questions.filter((q) => !q.anonymous).map((q) => q.authorName));
    pool = online.filter((s) => !spoke.has(s.name) && room.chalkHolderClientId !== s.clientId);
  }
  if (!pool.length) {
    const why: Record<string, string> = {
      lost: 'Nobody has said they are lost.',
      not_answered: 'Everyone has answered.',
      wrong_answer: 'Nobody got it wrong.',
      quiet: 'Everyone has taken part.',
      anyone: 'No students are connected.',
    };
    return { kind: 'none', reply: why[who] };
  }
  const names = shuffle(pool, random).slice(0, Math.max(1, Math.min(10, step.count || 1))).map((s) => s.name);
  return { ...step, who, names };
}

/** make_groups: random groups from the students who are here; the last group absorbs leftovers. */
export function makeGroups(step: VoiceAction, room: RoomState, random: () => number = Math.random): VoiceAction {
  const online = room.students.filter((s) => s.online).map((s) => s.name);
  if (online.length < 2) return { kind: 'none', reply: 'Groups need at least two students.' };
  const count = step.groupCount
    ? Math.min(step.groupCount, online.length)
    : Math.max(1, Math.floor(online.length / Math.max(2, step.count || 3)));
  const mixed = shuffle(online, random);
  const groups: string[][] = Array.from({ length: count }, () => []);
  mixed.forEach((name, i) => groups[i % count].push(name));
  return { ...step, groups };
}

const fmt = (n: number, el: boolean) => {
  if (!Number.isFinite(n)) return '-';
  const r = Math.round(n * 1000) / 1000;
  const s = Object.is(r, -0) ? '0' : String(r);
  return el ? s.replace('.', '{,}') : s;
};

/** make_table: exact values of f(x), written as a two-row table formula. */
export function makeTable(step: VoiceAction, room?: RoomState): VoiceAction {
  const expr = (step.expr || '').trim();
  let fn: (x: number) => number;
  try {
    fn = compileExpression(expr);
  } catch {
    return { kind: 'none', reply: `I couldn’t read the function “${expr}”.` };
  }
  let from = step.from ?? -3;
  let to = step.to ?? 3;
  if (from > to) [from, to] = [to, from];
  let stepSize = step.step ?? (to - from <= 10 ? 1 : (to - from) / 8);
  // At most 11 columns so it stays readable on the board.
  if ((to - from) / stepSize > 10) stepSize = (to - from) / 10;
  const xs: number[] = [];
  for (let x = from; x <= to + 1e-9 && xs.length < 11; x += stepSize) xs.push(Math.round(x * 1000) / 1000);
  const el = greek(room);
  const head = `x & ${xs.map((x) => fmt(x, el)).join(' & ')}`;
  const body = `${el ? 'f(x)' : 'f(x)'} & ${xs.map((x) => fmt(fn(x), el)).join(' & ')}`;
  const latex = `\\begin{array}{c|${'c'.repeat(xs.length)}} ${head} \\\\ \\hline ${body} \\end{array}`;
  const shown = plainToLatex(expr.replace(/\*/g, '·'));
  return {
    kind: 'write_formula',
    text: expr,
    latex,
    label: `${el ? 'Πίνακας τιμών' : 'Table of values'}: f(x) = ${shown}`,
    color: step.color,
    position: step.position,
  };
}

/** solve_steps: the worked solution, from the fast model, written as an aligned formula. */
export async function solveSteps(step: VoiceAction, subject?: string): Promise<VoiceAction> {
  const problem = (step.text || '').trim().slice(0, 400);
  if (!problem) return { kind: 'none', reply: 'Which problem should I solve?' };
  const ai = await runConfiguredJsonAI({
    memory: false,
    systemPrompt: SOLVE_PROMPT,
    userPrompt: `${subject ? `Lesson subject: ${subject}\n` : ''}Problem: ${problem}`,
    maxTokens: 900,
    fast: true,
    timeoutMs: 12000,
  });
  if (!ai) return { kind: 'none', reply: 'Solving step by step needs an AI key.' };
  const raw = typeof ai.raw.latex === 'string' ? ai.raw.latex.trim().replace(/^\$+|\$+$/g, '').trim().slice(0, 1500) : '';
  if (!raw) return { kind: 'none', reply: (typeof ai.raw.reply === 'string' && ai.raw.reply.trim().slice(0, 160)) || 'I couldn’t tell which problem you meant.' };
  const latex = currentAIContext()?.language === 'el' ? toGreekNotation(raw) : raw;
  const label = typeof ai.raw.label === 'string' && ai.raw.label.trim() ? ai.raw.label.trim().slice(0, 60) : undefined;
  return { kind: 'write_formula', text: problem, latex, label, color: step.color, position: step.position };
}
