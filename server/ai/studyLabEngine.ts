import crypto from 'node:crypto';
import { answerKeywords, normalizeForMatch } from '../../shared/textGrading';
import { markAnswer, sanitizeRubric } from '../../shared/answerCheck';
import {
  AIArtifact,
  AIProviderMode,
  AssessmentMode,
  BoardElement,
  BoardPage,
  DifficultyLevel,
  ExplainStyle,
  HomeworkAssignment,
  MathElement,
  DiagramElement,
  NotesArtifact,
  QuizArtifact,
  RoomState,
  StepGradeItem,
  StepGradeResult,
  StudyAssessment,
  StudyAssessmentAttempt,
  StudyExerciseQuestion,
  StudyFlashcard,
  StudyGap,
  StudyImportedNote,
  StudySpace,
  TextElement,
  TutorMessage,
} from '../../shared/types';
import { generateAIArtifact } from './aiService';
import { runConfiguredJsonAI } from './providerRunner';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function uniqueStrings(list: string[], max = 20): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

export function buildStudyContextText(space: StudySpace, focusText?: string): string {
  const sections: string[] = [];
  sections.push(`Study Whiteboard: ${space.title} (Subject: ${space.subject})`);

  if (focusText?.trim()) {
    sections.push(`Highlighted Focus:\n${focusText.trim().slice(0, 1400)}`);
  }

  for (const note of (space.importedNotes || []).slice(0, 5)) {
    const keyPoints = note.keyPoints || [];
    const formulas = note.formulas || [];
    const examSignals = note.examSignals || [];
    const lines: string[] = [`[Source Note: ${note.title}]`];
    if (note.summary) lines.push(`Summary: ${note.summary}`);
    if (keyPoints.length > 0) lines.push(`Key Points:\n- ${keyPoints.slice(0, 8).join('\n- ')}`);
    if (formulas.length > 0) lines.push(`Formulas:\n- ${formulas.slice(0, 6).join('\n- ')}`);
    if (examSignals.length > 0) {
      lines.push(`Teacher Exam Priorities:\n- ${examSignals.slice(0, 5).join('\n- ')}`);
    }
    if (note.rawText && keyPoints.length === 0) {
      lines.push(`Excerpt: ${note.rawText.slice(0, 800)}`);
    }
    sections.push(lines.join('\n'));
  }

  const boardSnippets: string[] = [];
  for (const pg of space.pages.slice(0, 6)) {
    const texts = pg.elements
      .filter((e): e is TextElement | MathElement | DiagramElement => e.kind === 'text' || e.kind === 'math' || e.kind === 'diagram')
      .map((e) => (e.kind === 'math' ? `$${e.latex}$` : e.kind === 'diagram' ? `[diagram] ${e.spec.title || e.spec.type}` : e.text))
      .filter(Boolean);
    if (texts.length > 0) {
      boardSnippets.push(`Slide "${pg.title}": ${texts.join(' | ')}`);
    }
  }
  if (boardSnippets.length > 0) {
    sections.push(`Whiteboard Content:\n${boardSnippets.join('\n').slice(0, 1600)}`);
  }

  const openGaps = space.gaps.filter((g) => g.status === 'open');
  if (openGaps.length > 0) {
    sections.push(
      `Open Student Knowledge Gaps:\n- ${openGaps
        .slice(0, 8)
        .map((g) => `${g.topic}: ${g.description}`)
        .join('\n- ')}`
    );
  }

  return sections.join('\n\n').slice(0, 6200);
}

function cloneBoardElement(el: BoardElement): BoardElement {
  return {
    ...JSON.parse(JSON.stringify(el)),
    id: makeId(el.kind),
  } as BoardElement;
}

function quizArtifactToAssessment(
  quiz: QuizArtifact,
  sourceLabel: string,
  origin: 'pulled_lesson_quiz' | 'pulled_homework'
): StudyAssessment {
  return {
    id: makeId('sass'),
    mode: 'quick_quiz',
    title: quiz.title,
    difficulty: 'standard',
    timeLimitMinutes: null,
    targetGapIds: [],
    sourceOrigin: origin,
    sourceLabel,
    providerUsed: quiz.providerUsed || 'Classroom Lesson',
    createdAt: Date.now(),
    attempts: [],
    questions: quiz.questions.map((q, idx) => ({
      id: makeId(`sq${idx + 1}`),
      topic: quiz.title.replace(/^Quick Check:\s*/i, '').slice(0, 48) || 'Lesson Review',
      type: q.type === 'tf' ? 'tf' : 'mcq',
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      sampleAnswer: q.options[q.correctIndex] || '',
      explanation: q.explanation,
      points: 2,
      difficulty: 'standard',
    })),
  };
}

function homeworkToAssessment(hw: HomeworkAssignment, sourceLabel: string): StudyAssessment {
  return {
    id: makeId('sass'),
    mode: 'practice_test',
    title: hw.title,
    difficulty: 'standard',
    timeLimitMinutes: null,
    targetGapIds: [],
    sourceOrigin: 'pulled_homework',
    sourceLabel,
    providerUsed: 'Course Homework Bank',
    createdAt: Date.now(),
    attempts: [],
    questions: hw.questions.map((q, idx) => ({
      id: makeId(`hwq${idx + 1}`),
      topic: q.topic || hw.focusTopics[0] || hw.subject,
      type: q.type === 'mcq' ? 'mcq' : 'short',
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      sampleAnswer: q.sampleAnswer || (q.options && q.correctIndex !== undefined ? q.options[q.correctIndex] : ''),
      explanation: q.hint || q.sampleAnswer || 'Compare your reasoning against the lesson formula and notes.',
      hint: q.hint,
      points: q.type === 'short' ? 3 : 2,
      difficulty: 'standard',
    })),
  };
}

export function extractLessonBundleForStudy(
  room: RoomState,
  existingHomeworks: HomeworkAssignment[]
): {
  clonedPages: BoardPage[];
  note: StudyImportedNote;
  gaps: StudyGap[];
  assessments: StudyAssessment[];
} {
  const now = Date.now();
  const clonedPages: BoardPage[] = room.pages.map((p) => ({
    id: makeId('spage'),
    title: `${room.code}: ${p.title}`.slice(0, 32),
    background: p.background,
    elements: p.elements.map(cloneBoardElement),
    createdAt: now,
  }));

  const boardTexts: string[] = [];
  const boardMath: string[] = [];
  for (const p of room.pages) {
    for (const el of p.elements) {
      if (el.kind === 'text' && el.text.trim()) {
        boardTexts.push(el.text.trim());
      } else if (el.kind === 'math' && el.latex.trim()) {
        boardMath.push(el.latex.trim());
      }
    }
  }

  const noteArtifacts = room.artifacts.filter((a): a is NotesArtifact => a.kind === 'notes');
  const keyPoints = uniqueStrings([
    ...noteArtifacts.flatMap((n) => n.keyPoints),
    ...room.intelligence.backgroundNotes.flatMap((bn) => bn.bullets),
    ...room.sources.flatMap((s) => s.keyConcepts),
    ...boardTexts.flatMap((t) => t.split('\n').map((s) => s.trim())).filter((s) => s.length >= 14),
  ], 14);

  const formulas = uniqueStrings([
    ...noteArtifacts.flatMap((n) => n.formulas),
    ...boardMath,
    ...room.sources.flatMap((s) => s.formulas),
  ], 10);

  const examSignals = uniqueStrings([
    ...room.intelligence.examSignals.map((sig) => `${sig.concept}: ${sig.quote}`),
    ...room.intelligence.backgroundNotes.flatMap((bn) => bn.bullets.slice(0, 2)),
  ], 8);

  const summary =
    noteArtifacts[0]?.summary ||
    room.intelligence.backgroundNotes[0]?.summary ||
    room.sources[0]?.summary ||
    boardTexts.slice(0, 3).join(' • ') ||
    `Imported notes and diagrams from "${room.title}" (${room.subject}).`;

  const note: StudyImportedNote = {
    id: makeId('snote'),
    roomCode: room.code,
    title: room.title,
    sourceKind: 'lesson_board',
    summary: summary.slice(0, 500),
    keyPoints,
    formulas,
    examSignals,
    rawText: uniqueStrings([summary, ...keyPoints, ...formulas, ...boardTexts], 30).join('\n').slice(0, 3000),
    importedAt: now,
  };

  // Initial knowledge gaps from lesson confusion hotspots & blindspots
  const rawGaps: StudyGap[] = [];
  const seenGapTopics = new Set<string>();
  const pushGap = (topic: string, description: string) => {
    const cleanTopic = topic.trim() || room.subject;
    const k = cleanTopic.toLowerCase();
    if (seenGapTopics.has(k)) return;
    seenGapTopics.add(k);
    rawGaps.push({
      id: makeId('gap'),
      topic: cleanTopic.slice(0, 64),
      description: description.trim() || `Review this spot flagged during ${room.title}.`,
      source: 'lesson_confusion',
      status: 'open',
      attempts: 0,
      createdAt: now,
    });
  };

  for (const pin of room.confusionPins) {
    if (!pin.resolved || pin.note) {
      pushGap(pin.topic || room.subject, pin.note || 'Flagged as a confusing concept during the live lesson.');
    }
  }
  for (const bs of room.intelligence.blindSpots) {
    if (!bs.dismissed) {
      pushGap(bs.relatedTopic || bs.title, bs.detail);
    }
  }

  const assessments: StudyAssessment[] = [];
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  for (const qz of quizzes) {
    assessments.push(
      quizArtifactToAssessment(qz, `Quiz:${room.code}:${qz.id}`, 'pulled_lesson_quiz')
    );
  }
  for (const hw of existingHomeworks) {
    if (hw.questions.length > 0) {
      assessments.push(homeworkToAssessment(hw, `HW:${hw.id}`));
    }
  }

  return { clonedPages, note, gaps: rawGaps, assessments };
}

export function pullCourseAndLessonExercises(
  rooms: RoomState[],
  homeworks: HomeworkAssignment[],
  existingSourceLabels: Set<string>
): StudyAssessment[] {
  const out: StudyAssessment[] = [];

  for (const room of rooms) {
    const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
    for (const qz of quizzes) {
      const label = `Quiz:${room.code}:${qz.id}`;
      if (!existingSourceLabels.has(label) && qz.questions.length > 0) {
        existingSourceLabels.add(label);
        out.push(quizArtifactToAssessment(qz, label, 'pulled_lesson_quiz'));
      }
    }
  }

  for (const hw of homeworks) {
    const label = `HW:${hw.id}`;
    if (!existingSourceLabels.has(label) && hw.questions.length > 0) {
      existingSourceLabels.add(label);
      out.push(homeworkToAssessment(hw, label));
    }
  }

  return out;
}

const MODE_CONFIG: Record<
  AssessmentMode,
  { label: string; count: number; timeLimitMinutes: number | null; pointsPerQ: number }
> = {
  quick_quiz: { label: 'Quick Knowledge Check', count: 4, timeLimitMinutes: null, pointsPerQ: 2 },
  gap_drill: { label: 'Targeted Gap-Closing Drill', count: 5, timeLimitMinutes: null, pointsPerQ: 2 },
  practice_test: { label: 'Practice Test', count: 8, timeLimitMinutes: 15, pointsPerQ: 2 },
  mock_exam: { label: 'Timed Mock Exam', count: 12, timeLimitMinutes: 30, pointsPerQ: 3 },
};

function buildGroundedDemoQuestions(params: {
  space: StudySpace;
  mode: AssessmentMode;
  difficulty: DifficultyLevel;
  targetGaps: StudyGap[];
  capturedText?: string;
}): StudyExerciseQuestion[] {
  const { space, mode, difficulty, targetGaps, capturedText } = params;
  const cfg = MODE_CONFIG[mode];
  const allNotes = space.importedNotes;
  const keyPoints = uniqueStrings([
    ...allNotes.flatMap((n) => n.keyPoints),
    ...(capturedText ? capturedText.split(/\n+|\. /).map((s) => s.trim()).filter((s) => s.length >= 12) : []),
  ], 18);
  const formulas = uniqueStrings(allNotes.flatMap((n) => n.formulas), 12);
  const examSignals = uniqueStrings(allNotes.flatMap((n) => n.examSignals), 10);
  const gapPool = targetGaps.length > 0 ? targetGaps : space.gaps.filter((g) => g.status === 'open');

  const questions: StudyExerciseQuestion[] = [];
  const subj = space.subject || 'this lesson';

  // 1. Seed questions directly addressing open knowledge gaps
  for (let i = 0; i < gapPool.length && questions.length < cfg.count; i += 1) {
    const gap = gapPool[i];
    const cleanFact =
      keyPoints[i % Math.max(1, keyPoints.length)] ||
      examSignals[i % Math.max(1, examSignals.length)] ||
      `${gap.topic} governs how key variables behave under ${subj} constraints`;
    questions.push({
      id: makeId('gq'),
      topic: gap.topic,
      type: i % 3 === 2 ? 'short' : 'mcq',
      prompt:
        i % 3 === 2
          ? `[Gap Focus: ${gap.topic}] Explain clearly how to handle "${gap.topic}" (${gap.description}) without making the classic mistake.`
          : `[Gap Drill: ${gap.topic}] Which statement accurately resolves "${gap.topic}"?`,
      options:
        i % 3 === 2
          ? undefined
          : [
              cleanFact,
              `Ignore "${gap.topic}" completely because boundary terms always cancel to zero`,
              `Assume the inverse relationship holds regardless of initial conditions in ${subj}`,
              `Reverse the sign convention from the imported ${subj} notes`,
            ],
      correctIndex: i % 3 === 2 ? undefined : 0,
      sampleAnswer: cleanFact,
      explanation: `From your imported notes on ${gap.topic}: ${cleanFact}`,
      hint: `Re-read the ${gap.topic} cue in your imported notes: ${gap.description.slice(0, 90)}`,
      points: cfg.pointsPerQ,
      difficulty,
    });
  }

  // 2. Questions built from imported formulas
  for (let i = 0; i < formulas.length && questions.length < cfg.count; i += 1) {
    const formula = formulas[i];
    const relatedPoint = keyPoints[i % Math.max(1, keyPoints.length)] || `Core ${subj} relationship`;
    questions.push({
      id: makeId('fq'),
      topic: `${subj} Formula Application`,
      type: i % 2 === 0 ? 'mcq' : 'tf',
      prompt:
        i % 2 === 0
          ? `Given the imported lesson formula "${formula}", what is its primary role in ${subj}?`
          : `True or False: When applying "${formula}" in ${subj}, keeping consistent units and sign conventions is essential: ${relatedPoint.slice(0, 85)}.`,
      options:
        i % 2 === 0
          ? [
              `Models ${relatedPoint.slice(0, 88)}`,
              `Only applies when all physical variables remain identically zero`,
              `Used strictly to estimate unrelated historical constants`,
              `Replaces conservation/governing laws with random sampling`,
            ]
          : ['True', 'False'],
      correctIndex: 0,
      sampleAnswer: `${formula} — ${relatedPoint}`,
      explanation: `Your imported lesson notes highlight ${formula}: ${relatedPoint}.`,
      hint: `Check the highlighted equation block "${formula.slice(0, 40)}" in your notes.`,
      points: cfg.pointsPerQ,
      difficulty,
    });
  }

  // 3. Questions from keyPoints & examSignals until target count is reached
  const pool = [...examSignals, ...keyPoints];
  let cursor = 0;
  while (questions.length < cfg.count) {
    const idx = questions.length;
    const item =
      pool[cursor % Math.max(1, pool.length)] ||
      `Core principles covered in ${space.title} (${subj})`;
    const cleanTopic =
      allNotes[cursor % Math.max(1, allNotes.length)]?.title.slice(0, 42) || subj;
    const qType: 'mcq' | 'tf' | 'short' =
      mode === 'mock_exam' || mode === 'practice_test'
        ? idx % 4 === 3
          ? 'short'
          : idx % 3 === 1
          ? 'tf'
          : 'mcq'
        : idx % 3 === 2
        ? 'tf'
        : 'mcq';

    if (qType === 'short') {
      questions.push({
        id: makeId('sq'),
        topic: cleanTopic,
        type: 'short',
        prompt: `Written Practice (${idx + 1}/${cfg.count}): Using your ${subj} notes, explain the principle & step-by-step reasoning behind: "${item.slice(0, 120)}".`,
        sampleAnswer: item,
        explanation: `Strong answers clearly cover: ${item}`,
        hint: formulas[0] ? `Relate your explanation to: ${formulas[0]}` : `Focus on causal steps in ${subj}.`,
        points: cfg.pointsPerQ + 1,
        difficulty,
      });
    } else if (qType === 'tf') {
      const makeFalse = idx % 2 === 1;
      questions.push({
        id: makeId('tq'),
        topic: cleanTopic,
        type: 'tf',
        prompt: makeFalse
          ? `True or False: The opposite of "${item.slice(0, 100)}" is always true according to ${space.title}.`
          : `True or False: According to the imported lesson notes, "${item.slice(0, 110)}".`,
        options: ['True', 'False'],
        correctIndex: makeFalse ? 1 : 0,
        sampleAnswer: makeFalse ? 'False' : 'True',
        explanation: `Lesson note states: "${item}"`,
        points: cfg.pointsPerQ,
        difficulty,
      });
    } else {
      questions.push({
        id: makeId('mq'),
        topic: cleanTopic,
        type: 'mcq',
        prompt: `Practice Q${idx + 1} (${difficulty.replace('_', ' ')}): Which takeaway aligns with "${allNotes[0]?.title || space.title}"?`,
        options: [
          item.slice(0, 120),
          `Both dependent variables become undefined under standard ${subj} assumptions`,
          `This concept contradicts conservation principles from earlier chapters`,
          `None of the rules recorded on the study whiteboard`,
        ],
        correctIndex: 0,
        sampleAnswer: item,
        explanation: `Confirmed in imported lesson notes: ${item}`,
        hint: 'Eliminate options that contradict core lesson assumptions.',
        points: cfg.pointsPerQ,
        difficulty,
      });
    }
    cursor += 1;
  }

  return questions.slice(0, cfg.count);
}

export async function generateStudyAssessment(params: {
  space: StudySpace;
  mode: AssessmentMode;
  difficulty: DifficultyLevel;
  focusGapIds?: string[];
  customPrompt?: string;
  capturedText?: string;
  imageBase64?: string;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<StudyAssessment> {
  const { space, mode, difficulty } = params;
  const cfg = MODE_CONFIG[mode];
  const targetGaps =
    params.focusGapIds && params.focusGapIds.length > 0
      ? space.gaps.filter((g) => params.focusGapIds!.includes(g.id))
      : space.gaps.filter((g) => g.status === 'open');

  const contextText = buildStudyContextText(space, params.capturedText);
  const gapSummary =
    targetGaps.length > 0
      ? targetGaps.map((g) => `- ${g.topic}: ${g.description}`).join('\n')
      : 'No open gaps explicitly flagged — test breadth & exam readiness across the imported notes.';

  const systemPrompt = `You are LuminaBoard's Personal AI Study Examiner.
Create a ${cfg.label} (${cfg.count} questions) at difficulty "${difficulty}" strictly grounded in the student's imported lesson notes, whiteboard equations, and target knowledge gaps.
Return ONLY valid JSON:
{
  "title": "concise exam or quiz title",
  "questions": [
    {
      "id": "q1",
      "topic": "short topic tag (2-5 words)",
      "type": "mcq" | "tf" | "short",
      "prompt": "clear exam-grade question text (use $...$ for inline LaTeX where helpful)",
      "options": ["required array of 4 strings for mcq or 2 for tf; omit for short"],
      "correctIndex": 0,
      "sampleAnswer": "exact correct option or strong model short-answer",
      "answer": "short questions with one exact result only: that result, a number with its unit (\"20 m/s\") or a formula; omit otherwise",
      "rubric": [{ "describe": "what a full short answer must say", "points": 1, "anyOf": ["ways of saying it"] }],
      "explanation": "clear 1-2 sentence explanation referencing the concept",
      "hint": "helpful non-spoiler hint",
      "points": ${cfg.pointsPerQ}
    }
  ]
}`;

  const userPrompt = `Assessment Mode: ${mode} (${cfg.count} questions)
Difficulty: ${difficulty}
${params.customPrompt ? `Student Custom Request: ${params.customPrompt}\n` : ''}
Target Knowledge Gaps to Emphasize:
${gapSummary}

Lesson Notes & Whiteboard Context:
${contextText}`;

  let questions = buildGroundedDemoQuestions({
    space,
    mode,
    difficulty,
    targetGaps,
    capturedText: params.capturedText,
  });
  let title = `${cfg.label}: ${space.title.slice(0, 36)}`;
  let providerUsed = 'Smart Study Engine';

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      imageBase64: params.imageBase64,
      maxTokens: 3800,
    });

    if (aiOut) {
      const r = aiOut.raw;
      providerUsed = aiOut.providerUsed;
      if (typeof r.title === 'string' && r.title.trim()) {
        title = r.title.trim();
      }
      if (Array.isArray(r.questions) && r.questions.length > 0) {
        questions = r.questions
          .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
          .slice(0, cfg.count)
          .map((q, idx) => {
            const rawType = q.type === 'tf' ? 'tf' : q.type === 'short' ? 'short' : 'mcq';
            const options =
              rawType === 'short'
                ? undefined
                : Array.isArray(q.options) && q.options.length > 0
                ? q.options.map(String)
                : rawType === 'tf'
                ? ['True', 'False']
                : ['Option A', 'Option B', 'Option C', 'Option D'];
            const correctIndex =
              rawType === 'short'
                ? undefined
                : typeof q.correctIndex === 'number'
                ? q.correctIndex
                : 0;
            return {
              id: makeId(`q${idx + 1}`),
              topic: String(q.topic || space.subject).slice(0, 56),
              type: rawType,
              prompt: String(q.prompt || `Question ${idx + 1}`),
              options,
              correctIndex,
              sampleAnswer: String(
                q.sampleAnswer || (options && correctIndex !== undefined ? options[correctIndex] : '')
              ),
              explanation: String(q.explanation || 'Review the imported lesson notes on this concept.'),
              hint: q.hint ? String(q.hint) : undefined,
              points: typeof q.points === 'number' && q.points > 0 ? q.points : cfg.pointsPerQ,
              difficulty,
              ...(rawType === 'short' && typeof q.answer === 'string' && q.answer.trim() ? { answer: q.answer.trim().slice(0, 120) } : {}),
              ...(rawType === 'short' && sanitizeRubric(q.rubric) ? { rubric: sanitizeRubric(q.rubric) } : {}),
            };
          });
      }
    }
  } catch {
    // Fall back cleanly to note-grounded demo engine
  }

  return {
    id: makeId('sass'),
    mode,
    title,
    difficulty,
    timeLimitMinutes: cfg.timeLimitMinutes,
    targetGapIds: targetGaps.map((g) => g.id),
    sourceOrigin: 'ai_generated',
    sourceLabel: mode === 'gap_drill' ? 'AI Gap Drill' : `AI ${cfg.label}`,
    questions,
    createdAt: Date.now(),
    providerUsed,
    attempts: [],
  };
}

export function gradeStudyAssessment(params: {
  space: StudySpace;
  assessment: StudyAssessment;
  answers: Record<string, string | number>;
  durationSeconds: number;
}): {
  attempt: StudyAssessmentAttempt;
  addedGaps: StudyGap[];
  masteredGapIds: string[];
} {
  const { space, assessment, answers, durationSeconds } = params;
  const now = Date.now();
  let score = 0;
  let maxScore = 0;
  const questionFeedback: Record<string, { correct: boolean; feedback: string; review?: true }> = {};
  const topicStats = new Map<string, { total: number; correctCount: number }>();

  for (const q of assessment.questions) {
    const pts = q.points || 2;
    maxScore += pts;
    const topicKey = (q.topic || space.subject).trim();
    const stat = topicStats.get(topicKey) || { total: 0, correctCount: 0 };
    stat.total += 1;

    const ans = answers[q.id];
    let correct = false;

    if (q.type === 'mcq' || q.type === 'tf') {
      const picked = ans === undefined || ans === '' ? -1 : Number(ans);
      correct = picked === q.correctIndex;
      if (correct) score += pts;
      questionFeedback[q.id] = {
        correct,
        feedback: correct
          ? `Correct! ${q.explanation}`
          : `Missed. Expected: "${q.options?.[q.correctIndex ?? 0] || q.sampleAnswer}". ${q.explanation}`,
      };
    } else {
      const mark = markAnswer(ans, q, pts);
      if (mark.verdict === 'blank') {
        questionFeedback[q.id] = {
          correct: false,
          feedback: `No explanation written yet. Strong answer: ${q.sampleAnswer}`,
        };
      } else if (mark.verdict === 'full') {
        correct = true;
        score += pts;
        questionFeedback[q.id] = {
          correct: true,
          feedback: `Great worked reasoning! ${q.explanation}`,
        };
      } else if (mark.verdict === 'partial') {
        score += mark.points;
        questionFeedback[q.id] = {
          correct: false,
          feedback: mark.reason
            ? `Partial credit (+${mark.points}/${pts}). ${mark.reason} Expected: ${q.answer || q.sampleAnswer}`
            : `Partial credit (+${mark.points}/${pts}). Try explicitly mentioning key concepts from: ${q.sampleAnswer}`,
        };
      } else if (mark.verdict === 'unchecked') {
        // Not decided: neither right nor wrong, so it counts for nothing.
        maxScore -= pts;
        stat.total -= 1;
        questionFeedback[q.id] = {
          correct: false,
          review: true,
          feedback: `Compare your answer with this one: ${q.answer || q.sampleAnswer}`,
        };
      } else {
        questionFeedback[q.id] = {
          correct: false,
          feedback: mark.reason ? `${mark.reason} Strong answer: ${q.answer || q.sampleAnswer}` : `This misses the key ideas. Strong answer: ${q.sampleAnswer}`,
        };
      }
    }

    if (correct) stat.correctCount += 1;
    topicStats.set(topicKey, stat);
  }

  const missedTopics: string[] = [];
  const passedTopics: string[] = [];
  for (const [topic, st] of topicStats.entries()) {
    if (st.correctCount < st.total) {
      missedTopics.push(topic);
    } else if (st.total > 0) {
      passedTopics.push(topic);
    }
  }

  // Update open/mastered knowledge gaps dynamically based on real diagnostic evidence
  const addedGaps: StudyGap[] = [];
  const masteredGapIds: string[] = [];

  for (const missedTopic of missedTopics) {
    const existing = space.gaps.find(
      (g) =>
        g.topic.toLowerCase() === missedTopic.toLowerCase() ||
        missedTopic.toLowerCase().includes(g.topic.toLowerCase()) ||
        g.topic.toLowerCase().includes(missedTopic.toLowerCase())
    );
    if (existing) {
      existing.status = 'open';
      existing.attempts += 1;
      existing.masteredAt = undefined;
    } else {
      const gap: StudyGap = {
        id: makeId('gap'),
        topic: missedTopic,
        description: `Missed question(s) in "${assessment.title}" — drill this concept to master it.`,
        source: 'missed_question',
        status: 'open',
        attempts: 1,
        createdAt: now,
      };
      space.gaps.unshift(gap);
      addedGaps.push(gap);
    }
  }

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  // Mark targeted or passed gaps mastered when answered completely right
  for (const gap of space.gaps) {
    if (gap.status !== 'open') continue;
    const wasMissed = missedTopics.some(
      (mt) =>
        mt.toLowerCase().includes(gap.topic.toLowerCase()) ||
        gap.topic.toLowerCase().includes(mt.toLowerCase())
    );
    if (wasMissed) continue;

    const targeted = assessment.targetGapIds.includes(gap.id);
    const topicMatched = passedTopics.some(
      (pt) =>
        pt.toLowerCase().includes(gap.topic.toLowerCase()) ||
        gap.topic.toLowerCase().includes(pt.toLowerCase())
    );

    if ((targeted && percentage >= 75) || topicMatched) {
      gap.status = 'mastered';
      gap.masteredAt = now;
      gap.attempts += 1;
      masteredGapIds.push(gap.id);
    }
  }

  const attempt: StudyAssessmentAttempt = {
    id: makeId('att'),
    answers,
    score,
    maxScore,
    percentage,
    missedTopics,
    questionFeedback,
    durationSeconds: Math.max(1, Math.round(durationSeconds || 1)),
    submittedAt: now,
  };

  return { attempt, addedGaps, masteredGapIds };
}

export async function explainStudyConcept(params: {
  space: StudySpace;
  question: string;
  style: ExplainStyle;
  imageBase64?: string;
  extractedText?: string;
  history?: TutorMessage[];
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<{
  reply: string;
  citedNotes: string[];
  suggestedAction: 'quiz' | 'visual' | 'gap';
  providerUsed: string;
}> {
  const { space, question, style } = params;
  const contextText = buildStudyContextText(space, params.extractedText);

  const styleRules: Record<ExplainStyle, string> = {
    step_by_step: 'Break the explanation into crisp numbered steps referencing the formulas and notes.',
    analogy: 'Start with a vivid everyday analogy, then bridge cleanly back to the exact lesson formula/principle.',
    socratic: 'Give a helpful intuitive nudge grounded in the lesson notes and end with 1 quick guiding question so the student solves the final step.',
    exam_traps: 'Highlight exact exam traps, unit/sign pitfalls, and teacher-emphasized priorities from the imported notes.',
  };

  const systemPrompt = `You are LuminaBoard's Personal Study Lab AI Coach helping a student understand their imported lesson notes and whiteboard exercises.
Explanation Style Required (${style}): ${styleRules[style]}
Use concise paragraphs with inline $...$ LaTeX equations when helpful.
Return ONLY valid JSON:
{
  "reply": "clear, pedagogical explanation text grounded in the lesson notes",
  "citedNotes": ["1 to 3 exact short quotes, formulas, or note titles referenced"],
  "suggestedAction": "quiz" | "visual" | "gap"
}`;

  const historyLines = (params.history || [])
    .slice(-4)
    .map((m) => `${m.role === 'student' ? 'Student' : 'Coach'}: ${m.text}`)
    .join('\n');

  const userPrompt = `${historyLines ? `Recent Conversation:\n${historyLines}\n\n` : ''}Student Question: ${question}

Lesson Context & Imported Notes:
${contextText}`;

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      imageBase64: params.imageBase64,
      maxTokens: 1600,
    });

    if (aiOut) {
      const r = aiOut.raw;
      const suggested =
        r.suggestedAction === 'visual' || r.suggestedAction === 'gap' ? r.suggestedAction : 'quiz';
      return {
        reply: String(r.reply || 'Let’s break this down step by step using your lesson notes.'),
        citedNotes: Array.isArray(r.citedNotes) ? r.citedNotes.map(String).slice(0, 4) : [],
        suggestedAction: suggested,
        providerUsed: aiOut.providerUsed,
      };
    }
  } catch {
    // Fallback cleanly to offline note-grounded explainer
  }

  // Deterministic note-grounded Smart Demo Coach
  const qWords = answerKeywords(question, 24);

  const candidates = uniqueStrings([
    ...space.importedNotes.flatMap((n) => [...n.examSignals, ...n.keyPoints, ...n.formulas]),
    ...space.gaps.map((g) => `${g.topic}: ${g.description}`),
  ], 24);

  const scored = candidates
    .map((line) => ({
      line,
      hits: qWords.reduce((acc, w) => (normalizeForMatch(line).includes(w) ? acc + 1 : acc), 0),
    }))
    .sort((a, b) => b.hits - a.hits);

  const topCited = scored.slice(0, 3).map((s) => s.line);
  const formulaHint = space.importedNotes.flatMap((n) => n.formulas)[0];
  const noteTitle = space.importedNotes[0]?.title || space.title;

  let reply = '';
  if (style === 'analogy') {
    reply = `Think of **${question.slice(0, 60)}** like a system balancing two separate inputs at once — each rule only shifts its own component without scrambling the other.\n\nConnecting back to your imported **${noteTitle}** notes:\n• ${topCited[0] || `Review the core relationship in ${space.subject}.`}${formulaHint ? `\n• Key formula on your board: $${formulaHint.replace(/^\$+|\$+$/g, '')}$` : ''}\n\nTry quizzing yourself on this exact step next to lock it in!`;
  } else if (style === 'socratic') {
    reply = `Good question! Looking directly at **${noteTitle}**:\n• Clue from your notes: ${topCited[0] || `Check how the main variables in ${space.subject} interact.`}${formulaHint ? `\n• Formula anchor: $${formulaHint.replace(/^\$+|\$+$/g, '')}$` : ''}\n\nGuiding check-in: Keeping that rule fixed, what happens to the final quantity if you double the primary input?`;
  } else if (style === 'exam_traps') {
    reply = `**Common Exam Traps** to watch for in **${noteTitle}**:\n1. Mixing up independent components or dropping sign conventions.\n2. Forgetting conditions emphasized in class: ${topCited[0] || space.subject}.\n3. Skipping a quick unit check before selecting an answer.${formulaHint ? `\n\nVerify against: $${formulaHint.replace(/^\$+|\$+$/g, '')}$` : ''}`;
  } else {
    reply = `Here is a **step-by-step walkthrough** grounded in **${noteTitle}**:\n1. **Identify what is given** from the problem & your lesson notes: ${topCited[0] || space.subject}.\n2. **Apply the core rule${formulaHint ? ` ($${formulaHint.replace(/^\$+|\$+$/g, '')}$)` : ''}**: ${topCited[1] || 'Isolate the target variable cleanly before plugging in numbers.'}\n3. **Verify edge cases**: Double-check signs, units, and boundary values.`;
  }

  return {
    reply,
    citedNotes: topCited.slice(0, 2).map((c) => c.slice(0, 110)),
    suggestedAction: style === 'analogy' ? 'visual' : 'quiz',
    providerUsed: 'Smart Study Coach',
  };
}

export async function generateStudyVisualization(params: {
  space: StudySpace;
  kind: 'dashboard' | 'animation' | 'notes';
  prompt?: string;
  imageBase64?: string;
  extractedText?: string;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<AIArtifact> {
  const { space, kind } = params;
  const combinedText = [params.extractedText || '', buildStudyContextText(space)]
    .filter(Boolean)
    .join('\n\n');

  return generateAIArtifact({
    action: kind,
    extractedText: combinedText,
    prompt:
      params.prompt?.trim() ||
      `Create an interactive student self-study ${kind} directly illustrating the concepts and formulas from "${space.title}" (${space.subject}).`,
    subject: space.subject,
    roomTitle: space.title,
    imageBase64: params.imageBase64,
    provider: params.provider,
    geminiKey: params.geminiKey,
    geminiModel: params.geminiModel,
    anthropicKey: params.anthropicKey,
    anthropicModel: params.anthropicModel,
  });
}

export function computeStudyReadinessScore(space: StudySpace): number {
  const gaps = space.gaps || [];
  const openGaps = gaps.filter((g) => g.status === 'open').length;
  const masteredGaps = gaps.filter((g) => g.status === 'mastered').length;
  const totalGaps = openGaps + masteredGaps;
  const cards = space.flashcards || [];
  const hasNotesOrSlides =
    (space.importedNotes?.length || 0) > 0 ||
    (space.pages || []).some((p) => (p.elements?.length || 0) > 0);

  const notesPts = hasNotesOrSlides ? 20 : 0;
  const gapPts =
    totalGaps > 0
      ? (masteredGaps / totalGaps) * 35
      : (space.assessments?.length || 0) > 0 || hasNotesOrSlides
      ? 25
      : 0;

  const allPcts = (space.assessments || []).flatMap((a) =>
    (a.attempts || []).map((att) => att.percentage)
  );
  const bestPct = allPcts.length > 0 ? Math.max(...allPcts) : null;
  const examPts = bestPct !== null ? bestPct * 0.3 : 0;

  const masteredCards = cards.filter(
    (c) => c.confidence === 'good' || c.confidence === 'easy'
  ).length;
  const cardPts = cards.length > 0 ? (masteredCards / cards.length) * 15 : 0;

  return Math.min(100, Math.round(notesPts + gapPts + examPts + cardPts));
}

export async function generateStudyFlashcards(params: {
  space: StudySpace;
  focusTopic?: string;
  count?: number;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<{ flashcards: StudyFlashcard[]; providerUsed: string }> {
  const { space } = params;
  const targetCount = Math.max(4, Math.min(12, params.count || 7));
  const contextText = buildStudyContextText(space, params.focusTopic);

  const systemPrompt = `You are LuminaBoard's Study Lab Spaced-Repetition Flashcard Designer.
Generate ${targetCount} crisp, high-yield active-recall flashcards grounded in the student's imported lesson notes, knowledge gaps, and whiteboard slides.
Use inline $...$ LaTeX equations when helpful.
Return ONLY valid JSON:
{
  "flashcards": [
    {
      "topic": "short concept tag",
      "front": "clear question, prompt, or incomplete relation to recall",
      "back": "concise accurate answer with key equation or intuition",
      "hint": "1 optional short nudge"
    }
  ]
}`;

  const existingFronts = (space.flashcards || [])
    .slice(0, 12)
    .map((c) => `- ${c.front}`)
    .join('\n');

  const userPrompt = `Subject: ${space.subject}
Study Whiteboard: ${space.title}
${params.focusTopic ? `Priority Focus Topic: ${params.focusTopic}\n` : ''}${existingFronts ? `Avoid repeating these existing cards:\n${existingFronts}\n\n` : ''}Lesson Notes & Gaps Context:\n${contextText}`;

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      maxTokens: 2000,
    });

    if (aiOut && Array.isArray(aiOut.raw.flashcards)) {
      const parsed: StudyFlashcard[] = (aiOut.raw.flashcards as Array<Record<string, unknown>>)
        .map((raw) => ({
          id: makeId('fc'),
          topic: String(raw.topic || space.subject || 'Core Concept').slice(0, 60),
          front: String(raw.front || '').trim(),
          back: String(raw.back || '').trim(),
          hint: raw.hint ? String(raw.hint).trim() : undefined,
          confidence: 'new' as const,
          reviewCount: 0,
        }))
        .filter((c) => c.front.length >= 4 && c.back.length >= 3);

      if (parsed.length > 0) {
        return { flashcards: parsed.slice(0, targetCount), providerUsed: aiOut.providerUsed };
      }
    }
  } catch {
    // Fallback cleanly to deterministic lesson-grounded deck builder
  }

  // Deterministic note- and gap-grounded Smart Flashcards
  const cards: StudyFlashcard[] = [];
  const existingKeys = new Set((space.flashcards || []).map((c) => c.front.trim().toLowerCase()));
  const pushCard = (topic: string, front: string, back: string, hint?: string) => {
    const fClean = front.trim();
    const bClean = back.trim();
    if (!fClean || !bClean || existingKeys.has(fClean.toLowerCase())) return;
    existingKeys.add(fClean.toLowerCase());
    cards.push({
      id: makeId('fc'),
      topic: topic.slice(0, 60),
      front: fClean,
      back: bClean,
      hint,
      confidence: 'new',
      reviewCount: 0,
    });
  };

  if (params.focusTopic?.trim()) {
    const ft = params.focusTopic.trim();
    pushCard(
      ft,
      `What is the core mechanism and primary formula behind **${ft}** in ${space.subject}?`,
      `Focus on identifying the governing variables, conservation/boundary rules, and units for **${ft}** from your notes.`,
      'State both the rule and one condition where it fails.'
    );
  }

  for (const gap of (space.gaps || []).filter((g) => g.status === 'open').slice(0, 3)) {
    pushCard(
      gap.topic,
      `Diagnostic Gap: How do you resolve common mistakes on **${gap.topic}**?`,
      `${gap.description} Verify assumptions step by step and check units/signs before finalizing.`,
      'Recall the specific pitfall highlighted in class.'
    );
  }

  for (const note of (space.importedNotes || []).slice(0, 3)) {
    for (const formula of (note.formulas || []).slice(0, 2)) {
      const cleanFormula = formula.replace(/^\$+|\$+$/g, '').trim();
      pushCard(
        note.title,
        `Write and explain the physical/mathematical meaning of the formula from **${note.title}**: $${cleanFormula}$`,
        `Key relation: $${cleanFormula}$ — track how each term changes when primary inputs double or change sign.`,
        'Check units of every term on both sides.'
      );
    }
    for (const sig of (note.examSignals || []).slice(0, 2)) {
      pushCard(
        'Exam Priority',
        `Teacher Exam Alert: Why is "${sig.slice(0, 110)}" tested frequently?`,
        `${sig}. Be ready to justify edge cases and intermediate steps on test day.`,
        'Look for boundary conditions and sign rules.'
      );
    }
    for (const kp of (note.keyPoints || []).slice(0, 2)) {
      pushCard(
        note.title,
        `From **${note.title}**: What key principle summarizes "${kp.slice(0, 90)}"?`,
        kp,
        'Connect this rule to a worked problem on your whiteboard.'
      );
    }
  }

  // Board slide text/math extraction fallback
  for (const pg of (space.pages || []).slice(0, 3)) {
    for (const el of pg.elements || []) {
      if (cards.length >= targetCount) break;
      if (el.kind === 'math' && el.latex.trim()) {
        pushCard(
          pg.title,
          `Recall the meaning & application of the whiteboard equation $${el.latex.trim()}$`,
          `Equation on slide "${pg.title}": $${el.latex.trim()}$. Verify domain constraints and units.`,
          'Write down what each symbol stands for.'
        );
      } else if (el.kind === 'text' && el.text.trim().length > 12) {
        pushCard(
          pg.title,
          `Slide Recall (${pg.title}): Explain "${el.text.trim().slice(0, 95)}"`,
          el.text.trim(),
          'Summarize this rule in your own words.'
        );
      }
    }
  }

  // Generic subject defaults if the study board is brand new and blank
  const genericDefaults: Array<[string, string, string, string]> = [
    [
      space.subject,
      `What are the 3 core assumptions or governing principles in ${space.subject}?`,
      `Break any ${space.subject} problem into: (1) System boundaries & definitions, (2) Governing laws/equations, and (3) Edge-case & unit checks.`,
      'Think conceptually before plugging in numbers.',
    ],
    [
      space.subject,
      `When solving timed exam questions in ${space.subject}, what is the fastest sanity check before submitting?`,
      `Verify sign conventions, limiting cases ($t \\to 0$ or extreme angles/values), and dimensional consistency across every term.`,
      'Check extreme boundary values mentally.',
    ],
    [
      space.subject,
      `Explain how visual graphs or free-body/phase diagrams prevent errors in ${space.subject}.`,
      `Visualizing slopes, areas, and vector directions reveals zero crossings, extrema, and conservation invariants immediately.`,
      'Connect slope/area to derivatives/integrals or rates.',
    ],
    [
      space.subject,
      `Describe one classic misconception students make in ${space.subject} and how to avoid it.`,
      `Confusing instantaneous state values (like $v_y = 0$ at apex) with constant parameters or total magnitudes. State hypotheses explicitly.`,
      'Separate independent components clearly.',
    ],
  ];

  for (const [topic, front, back, hint] of genericDefaults) {
    if (cards.length >= targetCount) break;
    pushCard(topic, front, back, hint);
  }

  return {
    flashcards: cards.slice(0, targetCount),
    providerUsed: 'Smart Flashcard Studio',
  };
}

export async function gradeHandwrittenSteps(params: {
  space: StudySpace;
  imageBase64?: string;
  extractedText?: string;
  problemContext?: string;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<StepGradeResult> {
  const { space } = params;
  const contextText = buildStudyContextText(space, params.problemContext);
  const currentSlide =
    space.pages.find((p) => p.id === space.currentPageId) || space.pages[0];
  const slideTextLines = (currentSlide?.elements || [])
    .filter((e): e is TextElement | MathElement | DiagramElement => e.kind === 'text' || e.kind === 'math' || e.kind === 'diagram')
    .map((e) => (e.kind === 'math' ? `$${e.latex}$` : e.kind === 'diagram' ? `[diagram] ${e.spec.title || e.spec.type}` : e.text))
    .map((s) => s.trim())
    .filter(Boolean);

  const studentWorkText = [params.extractedText?.trim(), ...slideTextLines]
    .filter(Boolean)
    .join('\n')
    .trim();

  const systemPrompt = `You are LuminaBoard's Step-by-Step Handwritten Solution Auditor for a student studying ${space.subject}.
Examine the student's whiteboard work (handwritten snapshot and/or extracted text) against their imported lesson notes.
Break the student's derivation into numbered steps, mark each step "correct", "warning" (missing unit/justification), or "error" (sign, algebraic, or physics/math divergence), identify "firstDivergenceStep" (1-based number or null if all steps look right), and give a Socratic non-spoiler "nextHint".
Return ONLY valid JSON:
{
  "summary": "1-2 sentence diagnostic summary of the derivation so far",
  "firstDivergenceStep": number | null,
  "overallStatus": "correct" | "needs_fix" | "incomplete",
  "steps": [
    {
      "stepNumber": 1,
      "studentWork": "concise transcript of step",
      "status": "correct" | "warning" | "error",
      "feedback": "specific feedback referencing lesson formulas/notes",
      "hint": "optional gentle fix hint"
    }
  ],
  "nextHint": "actionable hint to fix or finish the solution without giving away the final answer",
  "detectedGapTopic": "short concept tag if an error/weakness was found (optional)"
}`;

  const userPrompt = `${params.problemContext ? `Problem / Prompt Focus: ${params.problemContext}\n\n` : ''}Captured / Typed Student Work on Whiteboard:
${studentWorkText || '(Handwritten snapshot attached; inspect handwriting carefully.)'}

Lesson Reference Notes & Key Formulas:
${contextText}`;

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      imageBase64: params.imageBase64,
      maxTokens: 1800,
    });

    if (aiOut && Array.isArray(aiOut.raw.steps)) {
      const steps: StepGradeItem[] = (aiOut.raw.steps as Array<Record<string, unknown>>)
        .map((st, idx): StepGradeItem => ({
          stepNumber: Number(st.stepNumber || idx + 1),
          studentWork: String(st.studentWork || `Step ${idx + 1}`).trim(),
          status:
            st.status === 'error'
              ? 'error'
              : st.status === 'warning'
              ? 'warning'
              : 'correct',
          feedback: String(st.feedback || 'Step reviewed.'),
          hint: st.hint ? String(st.hint) : undefined,
        }))
        .slice(0, 10);

      if (steps.length > 0) {
        const div =
          typeof aiOut.raw.firstDivergenceStep === 'number'
            ? aiOut.raw.firstDivergenceStep
            : steps.find((s) => s.status === 'error')?.stepNumber ?? null;
        return {
          summary: String(
            aiOut.raw.summary || 'Reviewed your derivation steps against your lesson notes.'
          ),
          firstDivergenceStep: div,
          overallStatus:
            aiOut.raw.overallStatus === 'correct' || aiOut.raw.overallStatus === 'incomplete'
              ? aiOut.raw.overallStatus
              : div !== null
              ? 'needs_fix'
              : 'correct',
          steps,
          nextHint: String(
            aiOut.raw.nextHint || 'Verify signs, units, and boundary conditions on each term.'
          ),
          detectedGapTopic: aiOut.raw.detectedGapTopic
            ? String(aiOut.raw.detectedGapTopic)
            : undefined,
          providerUsed: aiOut.providerUsed,
        };
      }
    }
  } catch {
    // Fallback cleanly to deterministic step auditor
  }

  // Deterministic lesson-grounded step-by-step analyzer
  const rawLines = studentWorkText
    .split(/\n|;|\|/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1)
    .slice(0, 6);

  const refFormula =
    (space.importedNotes || []).flatMap((n) => n.formulas || [])[0] || '';
  const openGapTopic = (space.gaps || []).find((g) => g.status === 'open')?.topic;

  if (rawLines.length === 0) {
    return {
      summary:
        'Captured your whiteboard canvas! Add written derivation steps or type intermediate equations on the slide for line-by-line checking.',
      firstDivergenceStep: null,
      overallStatus: 'incomplete',
      steps: [
        {
          stepNumber: 1,
          studentWork: 'Handwritten sketch / initial setup captured',
          status: 'warning',
          feedback: `State the governing law first${
            refFormula ? ` (e.g., $${refFormula.replace(/^\$+|\$+$/g, '')}$)` : ''
          } and substitute known variables step by step.`,
          hint: 'Write one equation per line so each algebraic step can be verified.',
        },
      ],
      nextHint:
        openGapTopic
          ? `Start by decomposing variables for "${openGapTopic}" before substituting numbers.`
          : 'Write down your known quantities with units, then apply the core formula line by line.',
      detectedGapTopic: openGapTopic || space.subject,
      providerUsed: 'Smart Step Grader',
    };
  }

  const steps: StepGradeItem[] = rawLines.map((line, idx) => {
    const lower = line.toLowerCase();
    let status: StepGradeItem['status'] = 'correct';
    let feedback = 'Clean setup aligned with your imported lesson notes.';
    let hint: string | undefined;

    if (
      (/y\s*=/.test(lower) && /\+\s*1\/2\s*g/.test(lower)) ||
      (/\bg\s*=/.test(lower) && !/-9\.8|-10/.test(lower))
    ) {
      status = 'error';
      feedback =
        'Sign convention check: vertical acceleration due to gravity opposes upward displacement ($a_y = -g \\approx -9.8\\,\\text{m/s}^2$).';
      hint = 'Check the negative sign on the $\\frac{1}{2}gt^2$ term.';
    } else if (/apex|max height/.test(lower) && /v\s*=\s*0/.test(lower) && !/v_y/.test(lower)) {
      status = 'error';
      feedback =
        'At the trajectory apex, only the vertical component vanishes ($v_y = 0$); horizontal velocity $v_x$ stays constant!';
      hint = 'Separate $v_x$ and $v_y$ instead of setting total speed $v = 0$.';
    } else if (/=\s*[0-9.]+$/.test(line) && !/(m\/s|m|s|j|n|kg|deg|rad|%)/i.test(line)) {
      status = 'warning';
      feedback = 'Numeric result lacks explicit physical units.';
      hint = 'Carry units through the final substitution.';
    } else if (idx > 0 && /=/.test(line) && line.length < 7) {
      status = 'warning';
      feedback = 'Compact transition — double-check intermediate sign cancellations.';
    }

    return {
      stepNumber: idx + 1,
      studentWork: line.slice(0, 120),
      status,
      feedback,
      hint,
    };
  });

  const firstErr = steps.find((s) => s.status === 'error');
  const firstWarn = steps.find((s) => s.status === 'warning');
  const firstDivergenceStep = firstErr?.stepNumber ?? firstWarn?.stepNumber ?? null;

  return {
    summary: firstErr
      ? `Spotted a likely conceptual/sign divergence at Step ${firstErr.stepNumber} out of ${steps.length} lines.`
      : firstWarn
      ? `Your algebra looks solid through ${steps.length} steps — add explicit units/justification at Step ${firstWarn.stepNumber}.`
      : `All ${steps.length} checked derivation steps align cleanly with ${space.subject} principles!`,
    firstDivergenceStep,
    overallStatus: firstErr ? 'needs_fix' : firstWarn ? 'incomplete' : 'correct',
    steps,
    nextHint:
      firstErr?.hint ||
      firstWarn?.hint ||
      (refFormula
        ? `Sanity-check boundary values directly against $${refFormula.replace(/^\$+|\$+$/g, '')}$.`
        : 'Double-check limiting cases and units before boxing your final answer.'),
    detectedGapTopic: firstErr ? openGapTopic || `${space.subject} Sign & Formula Setup` : undefined,
    providerUsed: 'Smart Step Grader',
  };
}
