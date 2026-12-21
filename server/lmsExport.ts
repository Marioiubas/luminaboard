/**
 * Phase 25: export a classroom's quizzes and homework to Moodle (Moodle XML question format), so a
 * school's LMS can reuse them in its own question bank. Works with any LMS that imports Moodle XML.
 *
 * Mapping:
 *  - quiz multiple-choice           → multichoice (single answer, 100% on the right option)
 *  - quiz true/false                → truefalse
 *  - homework multiple-choice       → multichoice
 *  - homework short with an answer  → shortanswer (the exact answer; numbers keep their unit)
 *  - homework open / explain-why    → essay (the model answer and rubric go into the grader info)
 *
 * Formulas written $…$ become Moodle's \( … \) so its MathJax filter renders them.
 */
import type { HomeworkAssignment, QuizArtifact } from '../shared/types';

export function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

/** $…$ → \(…\) and $$…$$ → \[…\] (Moodle's MathJax delimiters). */
export function moodleMath(text: string): string {
  return String(text || '')
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner) => `\\[${inner}\\]`)
    .replace(/\$([^$\n]+?)\$/g, (_m, inner) => `\\(${inner}\\)`);
}

function htmlText(text: string): string {
  // CDATA keeps the formula text exact; "]]>" cannot appear inside a CDATA section.
  return `<text><![CDATA[${moodleMath(text).replace(/]]>/g, ']]&gt;')}]]></text>`;
}

function plainText(text: string): string {
  return `<text>${xmlEscape(text)}</text>`;
}

function questionName(prefix: string, index: number, prompt: string): string {
  const short = prompt.replace(/\$[^$]*\$/g, '…').replace(/\s+/g, ' ').trim().slice(0, 60);
  return `${prefix} ${index + 1}${short ? ` — ${short}` : ''}`;
}

function category(path: string): string {
  return `  <question type="category">\n    <category>${plainText(`$course$/${path}`)}</category>\n  </question>\n`;
}

function multichoice(name: string, prompt: string, options: string[], correct: number, feedback: string): string {
  const answers = options
    .map(
      (opt, i) =>
        `    <answer fraction="${i === correct ? 100 : 0}" format="html">\n      ${htmlText(opt)}\n    </answer>\n`
    )
    .join('');
  return (
    `  <question type="multichoice">\n` +
    `    <name>${plainText(name)}</name>\n` +
    `    <questiontext format="html">${htmlText(prompt)}</questiontext>\n` +
    `    <generalfeedback format="html">${htmlText(feedback)}</generalfeedback>\n` +
    `    <defaultgrade>1</defaultgrade>\n` +
    `    <single>true</single>\n    <shuffleanswers>true</shuffleanswers>\n    <answernumbering>abc</answernumbering>\n` +
    answers +
    `  </question>\n`
  );
}

function truefalse(name: string, prompt: string, options: string[], correct: number, feedback: string): string {
  // A true/false quiz stores ["True","False"] (or Greek) with correctIndex 0 for true.
  const isTrue = correct === 0;
  return (
    `  <question type="truefalse">\n` +
    `    <name>${plainText(name)}</name>\n` +
    `    <questiontext format="html">${htmlText(prompt)}</questiontext>\n` +
    `    <generalfeedback format="html">${htmlText(feedback)}</generalfeedback>\n` +
    `    <defaultgrade>1</defaultgrade>\n` +
    `    <answer fraction="${isTrue ? 100 : 0}" format="moodle_auto_format">${plainText('true')}</answer>\n` +
    `    <answer fraction="${isTrue ? 0 : 100}" format="moodle_auto_format">${plainText('false')}</answer>\n` +
    `  </question>\n`
  );
}

function shortanswer(name: string, prompt: string, answer: string, feedback: string): string {
  return (
    `  <question type="shortanswer">\n` +
    `    <name>${plainText(name)}</name>\n` +
    `    <questiontext format="html">${htmlText(prompt)}</questiontext>\n` +
    `    <generalfeedback format="html">${htmlText(feedback)}</generalfeedback>\n` +
    `    <defaultgrade>1</defaultgrade>\n    <usecase>0</usecase>\n` +
    `    <answer fraction="100" format="moodle_auto_format">${plainText(answer)}</answer>\n` +
    `  </question>\n`
  );
}

function essay(name: string, prompt: string, graderInfo: string): string {
  return (
    `  <question type="essay">\n` +
    `    <name>${plainText(name)}</name>\n` +
    `    <questiontext format="html">${htmlText(prompt)}</questiontext>\n` +
    `    <defaultgrade>1</defaultgrade>\n` +
    `    <responseformat>editor</responseformat>\n    <responsefieldlines>10</responsefieldlines>\n` +
    `    <graderinfo format="html">${htmlText(graderInfo)}</graderinfo>\n` +
    `  </question>\n`
  );
}

export interface MoodleExportResult {
  xml: string;
  questionCount: number;
}

export function buildMoodleXml(input: {
  roomTitle: string;
  quizzes: QuizArtifact[];
  homework: HomeworkAssignment[];
}): MoodleExportResult {
  const root = (input.roomTitle || 'LuminaBoard').replace(/\//g, '-').trim() || 'LuminaBoard';
  let body = '';
  let count = 0;

  for (const quiz of input.quizzes) {
    if (!quiz.questions?.length) continue;
    body += category(`${root}/${(quiz.title || 'Quiz').replace(/\//g, '-')}`);
    quiz.questions.forEach((q, i) => {
      const name = questionName(quiz.title || 'Quiz', i, q.prompt);
      const options = Array.isArray(q.options) ? q.options : [];
      if (q.type === 'tf' && options.length === 2) body += truefalse(name, q.prompt, options, q.correctIndex, q.explanation || '');
      else if (options.length >= 2) body += multichoice(name, q.prompt, options, q.correctIndex, q.explanation || '');
      else return;
      count += 1;
    });
  }

  for (const hw of input.homework) {
    if (!hw.questions?.length) continue;
    body += category(`${root}/${(hw.title || 'Homework').replace(/\//g, '-')}`);
    hw.questions.forEach((q, i) => {
      const name = questionName(hw.title || 'Homework', i, q.prompt);
      const options = Array.isArray(q.options) ? q.options : [];
      if (q.type === 'mcq' && options.length >= 2 && typeof q.correctIndex === 'number') {
        body += multichoice(name, q.prompt, options, q.correctIndex, q.sampleAnswer || '');
      } else if (q.type === 'short' && !q.open && !q.rubric?.length && q.answer?.trim()) {
        body += shortanswer(name, q.prompt, q.answer.trim(), q.sampleAnswer || '');
      } else {
        const rubric = (q.rubric || [])
          .filter((c) => c.describe?.trim())
          .map((c) => `• ${xmlEscape(c.describe.trim())} (${c.points})`)
          .join('<br>');
        body += essay(name, q.prompt, [xmlEscape(q.sampleAnswer || ""), rubric].filter(Boolean).join('<br><br>'));
      }
      count += 1;
    });
  }

  return { xml: `<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n${body}</quiz>\n`, questionCount: count };
}
