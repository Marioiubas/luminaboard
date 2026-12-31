import type { RoomState, VoiceAction } from '../../shared/types';
import { isTask } from '../../shared/math/ask';
import { readable } from '../../shared/math/study';
import { latexToUnicode } from '../../shared/latexUnicode';
import { compileExpression } from '../../shared/diagram/expr';
import { plainToLatex, toGreekNotation } from '../../shared/mathText';
import { pointDecimals } from '../../shared/latexUnicode';
import { fields, list, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { EXERCISE_PROMPT, HINT_PROMPT, SOLVE_PROMPT, SUMMARY_PROMPT } from '../prompts/liveLesson';
import { quickAnswer, solveProblem } from './quickAnswers';
import { convertUnits } from './units';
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
  if (step.by) return { ...step, ...(step.count && !step.groupCount ? { groupCount: Math.max(1, Math.round(online.length / step.count)) } : {}) };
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
    label: `${el ? 'Πίνακας τιμών' : 'Table of values'}: f(x) = ${latexToUnicode(shown)}`,
    color: step.color,
    position: step.position,
  };
}

/** study_function: opened only on a formula the maths studio can read; the finding is done there, never by the AI. */
export function studyFunction(step: VoiceAction): VoiceAction {
  const task = isTask(step.task) ? step.task : 'study';
  const bad = !readable(step.expr || '', task) ? step.expr : step.expr2 && !readable(step.expr2, 'area') ? step.expr2 : '';
  if (bad !== '') return { kind: 'none', reply: `I couldn’t read the function “${bad || ''}”.` };
  if (task === 'limit' && !step.at) return { kind: 'none', reply: 'Where does x go?' };
  if (task === 'tangent' && !step.at && !step.slope && !step.through) return { kind: 'none', reply: 'The tangent at which point?' };
  return step;
}

/** solve_steps: the worked solution, from the fast model, written as an aligned formula. */
export async function solveSteps(step: VoiceAction, subject?: string): Promise<VoiceAction> {
  const problem = (step.text || '').trim().slice(0, 400);
  if (!problem) return { kind: 'none', reply: 'Which problem should I solve?' };
  // What the app can work out and prove by itself needs no AI: an equation, a system, a derivative, an integral.
  const known = solveProblem(problem, greek());
  if (known) return { kind: 'write_formula', text: problem, ...known, color: step.color, position: step.position };
  // Nor do 25 in binary, a truth table, the line through two points, moles, a pH.
  const lang = { language: greek() ? 'el' : 'en' } as const;
  for (const said of [`${greek() ? 'γράψε' : 'write'} ${problem}`, problem]) {
    const exact = quickAnswer(said, lang);
    if (exact?.kind === 'write_formula' || exact?.kind === 'organise') return { ...exact, color: step.color, position: step.position };
  }
  const ai = await runConfiguredJsonAI({
    memory: false,
    systemPrompt: SOLVE_PROMPT,
    userPrompt: `Class language: ${greek() ? 'Greek' : 'English'}\n${subject ? `Lesson subject: ${subject}\n` : ''}Problem: ${problem}`,
    maxTokens: 900,
    schema: fields({ latex: text(), label: text(), reply: text() }),
    fast: true,
    timeoutMs: 12000,
  });
  if (!ai) return { kind: 'none', reply: 'Solving step by step needs an AI key.' };
  const raw = typeof ai.raw.latex === 'string' ? ai.raw.latex.trim().replace(/^\$+|\$+$/g, '').trim().slice(0, 1500) : '';
  if (!raw) return { kind: 'none', reply: (typeof ai.raw.reply === 'string' && ai.raw.reply.trim().slice(0, 400)) || 'I couldn’t tell which problem you meant.' };
  const latex = currentAIContext()?.language === 'el' ? toGreekNotation(raw) : pointDecimals(raw);
  const label = typeof ai.raw.label === 'string' && ai.raw.label.trim() ? ai.raw.label.trim().slice(0, 60) : undefined;
  return { kind: 'write_formula', text: problem, latex, label, color: step.color, position: step.position };
}

/** A number for people: up to 6 significant digits, powers of ten when very large or small. */
export function formatNumber(n: number, el: boolean): { text: string; latex: string } {
  const comma = (v: string) => (el ? v.replace('.', ',') : v);
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e7 || abs < 1e-3)) {
    const exp = Math.floor(Math.log10(abs));
    const mant = Number((n / 10 ** exp).toPrecision(3));
    return { text: `${comma(String(mant))} × 10^${exp}`, latex: `${el ? String(mant).replace('.', '{,}') : mant} \\cdot 10^{${exp}}` };
  }
  const v = Number(n.toPrecision(6));
  const s = Object.is(v, -0) ? '0' : String(v);
  return { text: comma(s), latex: el ? s.replace('.', '{,}') : s };
}

const SUPERSCRIPT: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** "2,5^2" → "2,5²", "10^-3" → "10⁻³" for spoken/printed replies. */
export function prettyPowers(s: string): string {
  return s
    .replace(/\bsqrt\(([\d.,]+)\)/g, '√$1')
    .replace(/\bsqrt\(/g, '√(')
    .replace(/\^\(?(-?\d{1,2})\)?/g, (_, n: string) => n.split('').map((c) => SUPERSCRIPT[c] || c).join(''));
}

const unitLatex = (unit: string) => `\\mathrm{${unit.replace(/[·*]/g, ' \\cdot ').replace(/%/g, '\\%').replace(/\^(-?\d+)/g, '^{$1}')}}`;

/** calculate: the server works the number out (the model never does arithmetic itself). */
export function calculate(step: VoiceAction, room?: RoomState): VoiceAction {
  const expr = (step.expr || '').trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!expr) return { kind: 'none', reply: 'What should I work out?' };
  let fn: (x: number) => number;
  try {
    fn = compileExpression(expr);
  } catch {
    return { kind: 'none', reply: `I couldn’t read “${expr}”.` };
  }
  const a = fn(0.37);
  const b = fn(1.91);
  if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > 1e-12) return { kind: 'none', reply: 'Give me numbers to work out, not a function of x.' };
  if (!Number.isFinite(a)) return { kind: 'none', reply: 'That doesn’t give a number (a division by zero?).' };
  const el = greek(room);
  const value = formatNumber(a, el), abs = Math.abs(a), kept = abs !== 0 && (abs >= 1e7 || abs < 1e-3) ? 3 : 6;
  // 10/3 is not 3,33333: a result that had to be rounded says so.
  const same = Math.abs(Number(a.toPrecision(kept)) - a) <= 1e-12 * abs;
  const shown = expr.replace(/(?<![A-Za-z])pi(?![A-Za-z])/gi, '\u03c0').replace(/\*/g, ' · ').replace(/\s+/g, ' ').trim();
  const shownText = el ? shown.replace(/(\d)\.(\d)/g, '$1,$2') : shown;
  const label = (step.label || '').trim().slice(0, 40);
  const unit = (step.unit || '').replace(/[^\p{L}\d/^·*²³⁻¹°%€-]/gu, '').slice(0, 14);
  if (step.onBoard) {
    const left = plainToLatex(expr.replace(/\*/g, '·').replace(/(?<![A-Za-z])pi(?![A-Za-z])/gi, '\u03c0'));
    // «S» goes in front of its sum, not over it in small print.
    const symbol = /^Δ?\p{L}(?:_\{?[\p{L}\d]{1,4}\}?)?$/u.test(label);
    return {
      kind: 'write_formula',
      text: expr,
      latex: `${symbol ? `${plainToLatex(label)} = ` : ''}${el ? left.replace(/(\d)\.(\d)/g, '$1{,}$2') : left} ${same ? '=' : '\\approx'} ${value.latex}${unit ? `\\,${unitLatex(unit)}` : ''}`,
      label: symbol ? undefined : label || undefined,
      color: step.color,
      position: step.position,
    };
  }
  // Only a worded label ("Δύναμη", "Force") goes in front; a label that just repeats the sum is dropped.
  const named = /\p{L}{2,}/u.test(label) ? `${label}: ` : '';
  return { kind: 'answer', reply: `${named}${prettyPowers(shownText)} ${same ? '=' : '≈'} ${value.text}${unit ? ` ${prettyPowers(unit)}` : ''}` };
}

async function boardMath(prompt: string, step: VoiceAction, subject: string | undefined, missing: string, note = ''): Promise<VoiceAction> {
  const problem = (step.text || '').trim().slice(0, 400);
  if (!problem) return { kind: 'none', reply: missing };
  const ai = await runConfiguredJsonAI({
    memory: false,
    systemPrompt: prompt,
    schema: fields({ latex: text(), label: text(), ...(prompt === EXERCISE_PROMPT ? { text: text(), answer: text() } : {}), reply: text() }),
    userPrompt: `${subject ? `Lesson subject: ${subject}\n` : ''}Class language: ${greek() ? 'Greek' : 'English'}\nProblem: ${problem}${note ? `\n${note}` : ''}`,
    maxTokens: 700,
    fast: true,
    timeoutMs: 12000,
  });
  if (!ai) return { kind: 'none', reply: 'This needs an AI key.' };
  const raw = typeof ai.raw.latex === 'string' ? ai.raw.latex.trim().replace(/^\$+|\$+$/g, '').trim().slice(0, 1200) : '';
  const told = prompt !== EXERCISE_PROMPT ? '' : typeof ai.raw.text === 'string' && ai.raw.text.trim() ? ai.raw.text.trim().slice(0, 700) : toldInWords(raw);
  if (told) {
    const name = greek() ? 'Άσκηση' : 'Exercise', note = typeof ai.raw.answer === 'string' ? ai.raw.answer.trim().slice(0, 200) : '';
    return { kind: 'write_on_board', text: /^(?:άσκηση|exercise|πρόβλημα|problem)\P{L}/iu.test(told) ? told : `${name}: ${told}`, color: step.color, position: step.position, teacherNote: note || undefined };
  }
  if (!raw) return { kind: 'none', reply: (typeof ai.raw.reply === 'string' && ai.raw.reply.trim().slice(0, 400)) || 'I couldn’t tell which problem you meant.' };
  const latex = greek() ? toGreekNotation(raw) : raw;
  const label = typeof ai.raw.label === 'string' && ai.raw.label.trim() ? ai.raw.label.trim().slice(0, 40) : undefined;
  const answer = typeof ai.raw.answer === 'string' ? ai.raw.answer.trim().slice(0, 200) : '';
  return { kind: 'write_formula', text: problem, latex, label, color: step.color, position: step.position, teacherNote: answer || undefined };
}

/** similar_exercise: a new exercise like the one on the board; the answer goes to the teacher only. */
export async function similarExercise(step: VoiceAction, subject?: string): Promise<VoiceAction> {
  const first = await boardMath(EXERCISE_PROMPT, step, subject, 'An exercise like which one?');
  if (!sameNumbers(step.text ?? '', first)) return first;
  // Live, «με άλλα νούμερα» gave the same exercise again.
  const again = await boardMath(EXERCISE_PROMPT, step, subject, 'An exercise like which one?', 'Your last try had the very same numbers as the original: choose others.');
  return sameNumbers(step.text ?? '', again) ? { kind: 'none', reply: 'I could only find the same exercise again. Tell me the numbers you want.' } : again;
}

/** The numbers of an exercise in order of size; the 1 and 2 of x₁ and x₂ are names. */
const numbersOf = (t: string) => (t.replace(/_(?:\{[^{}]*\}|\d)/g, '').replace(/(\d)\{,\}(\d)/g, '$1.$2').match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.'))).sort((a, b) => a - b).join(' ');
const sameNumbers = (was: string, made: VoiceAction) => {
  const old = numbersOf(was);
  return made.kind !== 'none' && old.includes(' ') && old === numbersOf(made.kind === 'write_on_board' ? made.text ?? '' : made.latex ?? '');
};

/** Sentences set as a formula («\\text{Ένα σώμα κινείται…}») are sentences: their maths goes between $ signs. */
function toldInWords(latex: string): string {
  const words = [...latex.matchAll(/\\text\{([^{}]*)\}/g)].map((m) => m[1]).join(' ');
  if ((words.match(/\p{L}{2,}/gu) ?? []).length < 7) return '';
  const flat = latex.replace(/\\(?:begin|end)\{aligned\}|(?<!\\)&/g, '').replace(/\\\\(?:\[[^\]]*\])?/g, ' ');
  return flat.split(/(\\text\{[^{}]*\})/).map((p) => {
    const said = /^\\text\{([^{}]*)\}$/.exec(p);
    const maths = p.trim();
    return said ? said[1] : maths ? (/^[.,;:]$/.test(maths) ? maths : ` $${maths.replace(/[.,;:]$/, '')}$${/[.,;:]$/.exec(maths)?.[0] ?? ''} `) : ' ';
  }).join('').replace(/\s+([.,;:])/g, '$1').replace(/\s+/g, ' ').trim();
}

/** give_hint: one hint or the first step, never the answer. */
export async function giveHint(step: VoiceAction, subject?: string): Promise<VoiceAction> {
  const out = await boardMath(HINT_PROMPT, step, subject, 'A hint for which problem?');
  return out.kind === 'write_formula' ? { ...out, teacherNote: undefined } : out;
}

/** convert_units: the value in other units, worked out exactly on the server. */
export function convertUnitsStep(step: VoiceAction, room?: RoomState): VoiceAction {
  const value = typeof step.value === 'number' ? step.value : Number(String(step.value ?? '').replace(',', '.'));
  if (!Number.isFinite(value) || !step.fromUnit || !step.toUnit) return { kind: 'none', reply: 'Which value, and from which unit to which?' };
  const out = convertUnits(value, step.fromUnit, step.toUnit);
  if ('error' in out) return { kind: 'none', reply: out.error };
  const el = greek(room);
  const a = formatNumber(value, el);
  const b = formatNumber(out.value, el);
  if (step.onBoard) {
    const unit = (u: string) => `\\,\\mathrm{${u.replace(/°/g, '^{\\circ}').replace(/μ/g, '\\mu ').replace(/²/g, '^2').replace(/³/g, '^3')}}`;
    return {
      kind: 'write_formula',
      text: `${value} ${out.from.symbol} → ${out.to.symbol}`,
      latex: `${a.latex}${unit(out.from.symbol)} = ${b.latex}${unit(out.to.symbol)}`,
      color: step.color,
      position: step.position,
    };
  }
  return { kind: 'answer', reply: `${a.text} ${out.from.symbol} = ${b.text} ${out.to.symbol}` };
}

/**
 * lesson_summary: the lesson so far as bullets on a new slide. Two steps come back, a new slide
 * and the text written on it, so one Undo takes back both.
 */
export async function lessonSummary(step: VoiceAction, room: RoomState): Promise<VoiceAction[]> {
  const speech = (room.transcript || [])
    .filter((t) => t.speaker === 'teacher')
    .slice(-60)
    .map((t) => t.text)
    .join(' ')
    .slice(-6000);
  const notes = (room.liveNotes?.doc.sections || [])
    .map((sec) => `${sec.heading}: ${sec.points.join('; ')}${sec.formulas.length ? ` [${sec.formulas.join('; ')}]` : ''}`)
    .join('\n')
    .slice(0, 3000);
  const titles = room.pages.map((p) => p.title).filter(Boolean).join(' | ').slice(0, 600);
  if (!speech.trim() && !notes.trim()) return [{ kind: 'none', reply: 'There is nothing to sum up yet: turn on Live lesson so I can hear the lesson.' }];
  const want = typeof step.count === 'number' ? Math.max(3, Math.min(6, Math.round(step.count))) : undefined;
  const ai = await runConfiguredJsonAI({
    memory: false,
    systemPrompt: SUMMARY_PROMPT,
    schema: fields({ title: text(), points: list(text()), reply: text() }),
    userPrompt: [
      room.subject ? `Lesson subject: ${room.subject}` : '',
      `Class language: ${greek(room) ? 'Greek' : 'English'}`,
      want ? `Points wanted: ${want}` : '',
      step.text ? `Focus: ${step.text.slice(0, 200)}` : '',
      `Slide titles: ${titles}`,
      notes ? `Lesson notes:\n${notes}` : '',
      speech ? `What the teacher said (latest last):\n${speech}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    maxTokens: 700,
    fast: true,
    timeoutMs: 12000,
  });
  if (!ai) return [{ kind: 'none', reply: 'This needs an AI key.' }];
  const points = Array.isArray(ai.raw.points)
    ? ai.raw.points.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6).map((x) => x.trim().slice(0, 160))
    : [];
  if (!points.length) return [{ kind: 'none', reply: (typeof ai.raw.reply === 'string' && ai.raw.reply.trim().slice(0, 400)) || 'There is too little to sum up yet.' }];
  const title = (typeof ai.raw.title === 'string' && ai.raw.title.trim()) || (greek(room) ? 'Σύνοψη' : 'Summary');
  return [
    { kind: 'new_slide', title: title.slice(0, 80) },
    { kind: 'write_on_board', text: points.map((x) => `• ${x}`).join('\n') },
  ];
}

