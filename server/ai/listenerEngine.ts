import crypto from 'node:crypto';
import {
  AIProviderMode,
  BackgroundNoteItem,
  BlindSpotItem,
  ClassDigestReport,
  ClassroomIntelligence,
  ExamSignalItem,
  QuizAggregatedResults,
  QuizArtifact,
  RoomState,
  SpottedQuestionItem,
  StudentClarificationItem,
  TextElement,
  TopicConfusionStat,
} from '../../shared/types';
import { fields, list, text, whole, yesNo } from './jsonSchema';
import { demoOr, ownWords } from '../aiContext';
import { translate } from '../i18n';
import { foldGreek } from './voiceRulesEl';
import { runConfiguredJsonAI } from './providerRunner';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

const EMPHASIS_REGEX = /\b(exam|test|midterm|final|quiz|important|crucial|remember|careful|mistake|trap|watch out|guaranteed|key takeaway|memorize|always|never forget)\b/i;
/** The same in Greek, on text without accents (see foldGreek). */
const EMPHASIS_EL = /εξετασ|πανελλ|πανελλαδ|διαγωνισμα|τεστ|σημαντικ|προσοχη|προσεξτε|θυμηθειτε|να θυμαστε|μην ξεχν|συχνο λαθοσ|παγιδα|οπωσδηποτε|\bsos\b/;
const CRITICAL_EL = /εξετασ|πανελλ|διαγωνισμα|τεστ|παγιδα|\bsos\b/;
const QUESTION_EL = /[;\u037e]\s*$|\bγιατι\b.*[;?\u037e]|δεν (το |τα |την |τον )?(καταλαβ|επιασα)|μπερδευτ|χαθηκα|μπορειτε να (το |μασ |μου )?(εξηγ|ξαναπ)/;
const QUESTION_REGEX = /(\?|\b(why|how come|wait|what happens if|could you|can you explain|don't get|lost|confused)\b)/i;

function extractBoardText(room: RoomState): string {
  return room.pages
    .map((p) => {
      const texts = p.elements
        .filter((e): e is TextElement => e.kind === 'text')
        .map((e) => e.text.trim())
        .filter(Boolean);
      return texts.length ? `[${p.title}]: ${texts.join(' | ')}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

/** What the room itself shows, without the AI: only what was said, asked, pinned or answered, never a guess. */
function whatTheRoomShows(room: RoomState, quizResults: Record<string, QuizAggregatedResults>): ClassroomIntelligence {
  const now = Date.now();
  const greek = room.language === 'el';
  const say = (words: string) => translate(room.language, words);
  const currentTitle = room.pages.find((p) => p.id === room.currentPageId)?.title || room.subject;

  const teacherSegments = room.transcript.filter((t) => t.speaker === 'teacher');
  const studentSegments = room.transcript.filter((t) => t.speaker === 'student');

  // 1. Exam signals from teacher emphasis
  const examSignals: ExamSignalItem[] = [];
  for (const seg of teacherSegments) {
    if ((greek ? EMPHASIS_EL.test(foldGreek(seg.text)) : EMPHASIS_REGEX.test(seg.text)) || seg.tags.includes('exam_hint') || seg.tags.includes('emphasis')) {
      const isCritical = greek ? CRITICAL_EL.test(foldGreek(seg.text)) : /\b(exam|test|midterm|final|guaranteed|mistake|trap)\b/i.test(seg.text);
      examSignals.push({
        id: makeId('ex'),
        quote: seg.text,
        concept: seg.text.length > 72 ? `${seg.text.slice(0, 69)}...` : seg.text,
        importance: isCritical ? 'critical' : 'high',
        timestamp: seg.timestamp,
      });
    }
  }

  // 2. Spotted questions from audio + live Q&A
  const spottedQuestions: SpottedQuestionItem[] = [];
  for (const seg of studentSegments) {
    if ((greek ? QUESTION_EL.test(foldGreek(seg.text)) : QUESTION_REGEX.test(seg.text)) || seg.tags.includes('student_question') || seg.tags.includes('confusion')) {
      spottedQuestions.push({
        id: makeId('sq'),
        question: seg.text,
        topic: currentTitle,
        source: 'audio',
        status: 'open',
      });
    }
  }
  for (const qa of room.questions) {
    spottedQuestions.push({
      id: `sq-${qa.id}`,
      question: qa.text,
      topic: currentTitle,
      source: 'qa',
      status: qa.answered ? 'clarified' : 'open',
    });
  }

  // 3. Topic confusion & blind spots combining pulse, heatmap pins, audio, quiz scores
  const openPins = room.confusionPins.filter((p) => !p.resolved);
  const resolvedPins = room.confusionPins.filter((p) => p.resolved);
  const strugglingStudents = room.students.filter((s) => s.online && s.pulse !== 'following');

  const topicMap = new Map<
    string,
    { confusionCount: number; resolvedCount: number; notes: string[] }
  >();
  for (const pin of room.confusionPins) {
    const topic = pin.topic || currentTitle;
    const entry = topicMap.get(topic) || { confusionCount: 0, resolvedCount: 0, notes: [] };
    if (pin.resolved) entry.resolvedCount += 1;
    else entry.confusionCount += 1;
    if (pin.note) entry.notes.push(pin.note);
    topicMap.set(topic, entry);
  }

  // Also infer topic confusion from open spoken questions or struggling pulses
  if (topicMap.size === 0 && (strugglingStudents.length > 0 || spottedQuestions.some((q) => q.status === 'open'))) {
    topicMap.set(currentTitle, {
      confusionCount: strugglingStudents.length + spottedQuestions.filter((q) => q.status === 'open').length,
      resolvedCount: 0,
      notes: spottedQuestions.map((q) => q.question).slice(0, 2),
    });
  }

  const topicConfusion: TopicConfusionStat[] = Array.from(topicMap.entries()).map(([topic, info]) => ({
    topic,
    confusionCount: info.confusionCount,
    resolvedCount: info.resolvedCount,
    topMisconception: info.notes[0] || say('No one wrote what exactly they did not understand.'),
    clarificationNote: info.resolvedCount > 0 ? say('You marked some of these as cleared up.') : say('A short recap or a drawing may help.'),
  }));

  const blindSpots: BlindSpotItem[] = [];
  if (openPins.length > 0) {
    const sampleNotes = openPins.map((p) => p.note).filter(Boolean).slice(0, 2);
    blindSpots.push({
      id: makeId('bs'),
      title: say(`Spots on the board still unclear: ${openPins.length}`),
      detail:
        sampleNotes.length > 0
          ? say(`Students wrote: "${sampleNotes.join('"; "')}".`)
          : say(`They were marked on "${currentTitle}".`),
      severity: openPins.length >= 2 ? 'high' : 'medium',
      relatedTopic: openPins[0].topic || currentTitle,
      suggestedAction: 'animation',
    });
  }

  if (strugglingStudents.length > 0) {
    blindSpots.push({
      id: makeId('bs'),
      title: say(`Students who say they cannot keep up: ${strugglingStudents.length}`),
      detail: say(`${strugglingStudents.map((s) => s.name).join(', ')}: an example may help before the next slide.`),
      severity: 'high',
      relatedTopic: currentTitle,
      suggestedAction: 'recap',
    });
  }

  const openAudioQuestions = spottedQuestions.filter((q) => q.source === 'audio' && q.status === 'open');
  if (openAudioQuestions.length > 0) {
    blindSpots.push({
      id: makeId('bs'),
      title: say('A question heard in class has no answer yet'),
      detail: openAudioQuestions[openAudioQuestions.length - 1].question,
      severity: 'medium',
      relatedTopic: currentTitle,
      suggestedAction: 'quiz',
    });
  }

  // Check quiz accuracy blind spots
  for (const art of room.artifacts) {
    if (art.kind !== 'quiz') continue;
    const res = quizResults[art.id];
    if (res && res.totalResponses > 0 && art.questions.length > 0) {
      const pct = Math.round((res.averageScore / art.questions.length) * 100);
      if (pct < 70) {
        blindSpots.push({
          id: makeId('bs'),
          title: say(`Low score (${pct}%) on "${art.title}"`),
          detail: say(`Average ${res.averageScore} out of ${art.questions.length}. Look at the explanations together.`),
          severity: 'high',
          relatedTopic: art.title,
          suggestedAction: 'dashboard',
        });
      }
    }
  }

  // 4. Running background notes
  const backgroundNotes: BackgroundNoteItem[] = [];
  if (room.transcript.length > 0) {
    const recentChunks = teacherSegments.slice(-4).map((s) => s.text);
    const boardLines = extractBoardText(room)
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 4);
    backgroundNotes.push({
      id: makeId('bn'),
      topic: currentTitle,
      summary:
        recentChunks.length > 0
          ? recentChunks.join(' ')
          : currentTitle,
      bullets: [
        ...recentChunks.slice(0, 3),
        ...boardLines.slice(0, 2),
      ].filter(Boolean),
      timestamp: now,
      pageId: room.currentPageId,
    });
  } else {
    const boardLines = extractBoardText(room)
      .split('\n')
      .filter(Boolean)
      .slice(0, 4);
    if (boardLines.length > 0) {
      backgroundNotes.push({
        id: makeId('bn'),
        topic: currentTitle,
        summary: say('From what is written on the board.'),
        bullets: boardLines,
        timestamp: now,
        pageId: room.currentPageId,
      });
    }
  }

  // 5. Student clarifications (resolved pins / answered Q&A / exam emphasis)
  const studentClarifications: StudentClarificationItem[] = [];
  if (resolvedPins.length > 0) {
    studentClarifications.push({
      id: makeId('sc'),
      topic: resolvedPins[0].topic || currentTitle,
      beforeConfusion: say(`Spots on the board that were unclear: ${resolvedPins.length}`),
      nowClear: say('The teacher explained them and marked them as clear.'),
      examRelevance: false,
      timestamp: now,
    });
  }
  for (const qa of room.questions.filter((q) => q.answered).slice(0, 3)) {
    studentClarifications.push({
      id: `sc-${qa.id}`,
      topic: currentTitle,
      beforeConfusion: qa.text,
      nowClear: say('Answered in class.'),
      examRelevance: false,
      timestamp: qa.createdAt,
    });
  }

  return {
    updatedAt: now,
    providerUsed: say('What the class did, without AI'),
    backgroundNotes,
    examSignals: examSignals.slice(-8).reverse(),
    spottedQuestions: spottedQuestions.slice(0, 10),
    blindSpots,
    topicConfusion,
    studentClarifications,
  };
}

const FORM = fields({
  backgroundNotes: list(fields({ id: text(), topic: text(), summary: text(), bullets: list(text()) })),
  examSignals: list(fields({ id: text(), quote: text(), concept: text(), importance: text(['critical', 'high']) })),
  spottedQuestions: list(fields({ id: text(), question: text(), topic: text(), source: text(['audio', 'qa']), status: text(['open', 'clarified']), suggestedAnswer: text() })),
  blindSpots: list(fields({ id: text(), title: text(), detail: text(), severity: text(['high', 'medium']), relatedTopic: text(), suggestedAction: text(['quiz', 'animation', 'dashboard', 'recap']) })),
  topicConfusion: list(fields({ topic: text(), confusionCount: whole, resolvedCount: whole, topMisconception: text(), clarificationNote: text() })),
  studentClarifications: list(fields({ id: text(), topic: text(), beforeConfusion: text(), nowClear: text(), examRelevance: yesNo })),
});

export async function analyzeClassroomAudioAndState(params: {
  room: RoomState;
  quizResults: Record<string, QuizAggregatedResults>;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<ClassroomIntelligence> {
  const { room, quizResults } = params;
  const transcriptText = room.transcript
    .slice(-40)
    .map((t) => `[${t.speaker.toUpperCase()}] ${t.text}`)
    .join('\n');
  const boardText = extractBoardText(room);
  const openPins = room.confusionPins.filter((p) => !p.resolved);
  const resolvedPins = room.confusionPins.filter((p) => p.resolved);
  const qaText = room.questions
    .slice(0, 15)
    .map((q) => `- (${q.answered ? 'ANSWERED' : 'OPEN'}, ${q.upvotes} upvotes) ${q.text}`)
    .join('\n');
  const struggling = room.students
    .filter((s) => s.online && s.pulse !== 'following')
    .map((s) => `${s.name}: ${s.pulse}`);

  const systemPrompt = `You are LuminaBoard's Ambient Classroom Intelligence AI listening quietly to a live class.
Your dual mission:
1) Help the TEACHER spot blind spots, unanswered student questions, and topic areas causing hidden confusion.
2) Help STUDENTS know what the teacher emphasized for tests/exams, give clean background notes, and turn earlier confusion into clear takeaways.

Return ONLY valid JSON matching this schema:
{
  "backgroundNotes": [{ "id": "bn1", "topic": "string", "summary": "string", "bullets": ["string"] }],
  "examSignals": [{ "id": "ex1", "quote": "exact or near quote emphasized", "concept": "short concept name", "importance": "critical" | "high" }],
  "spottedQuestions": [{ "id": "sq1", "question": "string", "topic": "string", "source": "audio" | "qa", "status": "open" | "clarified", "suggestedAnswer": "concise 1-sentence helpful answer" }],
  "blindSpots": [{ "id": "bs1", "title": "string", "detail": "actionable coaching insight for teacher", "severity": "high" | "medium", "relatedTopic": "string", "suggestedAction": "quiz" | "animation" | "dashboard" | "recap" }],
  "topicConfusion": [{ "topic": "string", "confusionCount": 1, "resolvedCount": 0, "topMisconception": "string", "clarificationNote": "string" }],
  "studentClarifications": [{ "id": "sc1", "topic": "string", "beforeConfusion": "what was confusing", "nowClear": "clear explanation", "examRelevance": true }]
}`;

  const userPrompt = [
    `Class: ${room.title} (${room.subject})`,
    `Whiteboard text:\n${boardText || '(none)'}`,
    `Recent spoken transcript:\n${transcriptText || '(none yet)'}`,
    `Unresolved board confusion pins (${openPins.length}): ${openPins.map((p) => p.note || p.topic || 'tapped area').join('; ') || 'none'}`,
    `Resolved confusion pins: ${resolvedPins.length}`,
    `Students signaling Slow Down / Lost: ${struggling.join(', ') || 'none'}`,
    `Student Q&A:\n${qaText || '(none)'}`,
  ].join('\n\n');

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      maxTokens: 3500,
      schema: FORM,
    });

    if (!aiOut) {
      return demoOr('look at how the class is doing', () => whatTheRoomShows(room, quizResults));
    }

    const raw = aiOut.raw;
    const now = Date.now();
    return {
      updatedAt: now,
      providerUsed: aiOut.providerUsed,
      backgroundNotes: Array.isArray(raw.backgroundNotes)
        ? raw.backgroundNotes.map((n: Record<string, unknown>, i) => ({
            id: String(n.id || `bn-${i}`),
            topic: String(n.topic || room.subject),
            summary: String(n.summary || ''),
            bullets: Array.isArray(n.bullets) ? n.bullets.map(String) : [],
            timestamp: now,
          }))
        : [],
      examSignals: Array.isArray(raw.examSignals)
        ? raw.examSignals.map((e: Record<string, unknown>, i) => ({
            id: String(e.id || `ex-${i}`),
            quote: String(e.quote || ''),
            concept: String(e.concept || ''),
            importance: e.importance === 'critical' ? 'critical' : 'high',
            timestamp: now,
          }))
        : [],
      spottedQuestions: Array.isArray(raw.spottedQuestions)
        ? raw.spottedQuestions.map((q: Record<string, unknown>, i) => ({
            id: String(q.id || `sq-${i}`),
            question: String(q.question || ''),
            topic: String(q.topic || room.subject),
            source: q.source === 'qa' ? 'qa' : 'audio',
            status: q.status === 'clarified' ? 'clarified' : 'open',
            suggestedAnswer: q.suggestedAnswer ? String(q.suggestedAnswer) : undefined,
          }))
        : [],
      blindSpots: Array.isArray(raw.blindSpots)
        ? raw.blindSpots.map((b: Record<string, unknown>, i) => ({
            id: String(b.id || `bs-${i}`),
            title: String(b.title || b.relatedTopic || ownWords('Something to look at')),
            detail: String(b.detail || ''),
            severity: b.severity === 'high' ? 'high' : 'medium',
            relatedTopic: String(b.relatedTopic || room.subject),
            suggestedAction: (['quiz', 'animation', 'dashboard', 'recap'].includes(String(b.suggestedAction))
              ? String(b.suggestedAction)
              : 'recap') as BlindSpotItem['suggestedAction'],
          }))
        : [],
      topicConfusion: Array.isArray(raw.topicConfusion)
        ? raw.topicConfusion.map((t: Record<string, unknown>) => ({
            topic: String(t.topic || room.subject),
            confusionCount: Number(t.confusionCount || 0),
            resolvedCount: Number(t.resolvedCount || 0),
            topMisconception: String(t.topMisconception || ''),
            clarificationNote: String(t.clarificationNote || ''),
          }))
        : [],
      studentClarifications: Array.isArray(raw.studentClarifications)
        ? raw.studentClarifications.map((c: Record<string, unknown>, i) => ({
            id: String(c.id || `sc-${i}`),
            topic: String(c.topic || room.subject),
            beforeConfusion: String(c.beforeConfusion || ''),
            nowClear: String(c.nowClear || ''),
            examRelevance: Boolean(c.examRelevance),
            timestamp: now,
          }))
        : [],
    };
  } catch (err) {
    // What is already known about the class stays: poorer notes must not replace it.
    return demoOr('look at how the class is doing', () => whatTheRoomShows(room, quizResults), err);
  }
}

export function buildEndOfClassDigest(
  room: RoomState,
  quizResults: Record<string, QuizAggregatedResults>
): ClassDigestReport {
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  let totalResponses = 0;
  let weightedPctSum = 0;
  let weightedCount = 0;

  const quizBreakdown = quizzes.map((qz) => {
    const res = quizResults[qz.id];
    const responses = res?.totalResponses ?? 0;
    const avg = res?.averageScore ?? 0;
    totalResponses += responses;
    if (responses > 0 && qz.questions.length > 0) {
      weightedPctSum += (avg / qz.questions.length) * 100 * responses;
      weightedCount += responses;
    }

    let hardestQuestion: { prompt: string; accuracyPct: number } | undefined;
    if (res && responses > 0) {
      let lowestAcc = 101;
      qz.questions.forEach((q, idx) => {
        const stat = res.questionStats[idx];
        const correctVotes = stat?.counts[q.correctIndex] ?? 0;
        const acc = Math.round((correctVotes / responses) * 100);
        if (acc < lowestAcc) {
          lowestAcc = acc;
          hardestQuestion = { prompt: q.prompt, accuracyPct: acc };
        }
      });
    }

    return {
      artifactId: qz.id,
      title: qz.title,
      responses,
      averageScore: avg,
      totalQuestions: qz.questions.length,
      hardestQuestion,
    };
  });

  const hotspotMap = new Map<
    string,
    { pageTitle: string; count: number; resolvedCount: number; sampleNotes: string[] }
  >();
  for (const pin of room.confusionPins) {
    const pageTitle = room.pages.find((p) => p.id === pin.pageId)?.title || translate(room.language, 'A slide that was deleted');
    const curr = hotspotMap.get(pageTitle) || {
      pageTitle,
      count: 0,
      resolvedCount: 0,
      sampleNotes: [],
    };
    curr.count += 1;
    if (pin.resolved) curr.resolvedCount += 1;
    if (pin.note && curr.sampleNotes.length < 4) curr.sampleNotes.push(pin.note);
    hotspotMap.set(pageTitle, curr);
  }

  const intelligence =
    room.intelligence.updatedAt > 0
      ? room.intelligence
      : whatTheRoomShows(room, quizResults);

  const warmups: string[] = [];
  const say = (words: string) => void warmups.push(translate(room.language, words));
  // The question most of the class got wrong, over all the quizzes of the lesson.
  const hardest = quizBreakdown.flatMap((q) => q.hardestQuestion ?? []).sort((a, b) => a.accuracyPct - b.accuracyPct)[0];
  if (hardest && hardest.accuracyPct < 75) {
    say(`5-min warm-up review on: "${hardest.prompt}" (${hardest.accuracyPct}% of the class right).`);
  }
  if (hotspotMap.size > 0) {
    const topSlide = Array.from(hotspotMap.values()).sort((a, b) => b.count - a.count)[0];
    say(`Revisit "${topSlide.pageTitle}" (students who were lost there: ${topSlide.count}).`);
  }
  if (intelligence.examSignals.length > 0) {
    say(`Quick check on what you stressed for the exam: "${intelligence.examSignals[0].concept}".`);
  }
  if (warmups.length === 0) {
    say(`Open the next lesson with two quick questions on the basics of ${room.subject}.`);
  }

  return {
    roomCode: room.code,
    title: room.title,
    subject: room.subject,
    generatedAt: Date.now(),
    metrics: {
      studentsJoined: room.students.length,
      pagesCreated: room.pages.length,
      snapshotsCaptured: room.snapshots.length,
      transcriptSegments: room.transcript.length,
      quizParticipation: totalResponses,
      averageQuizAccuracyPct: weightedCount > 0 ? Math.round(weightedPctSum / weightedCount) : null,
      totalConfusionPins: room.confusionPins.length,
      resolvedConfusionPins: room.confusionPins.filter((p) => p.resolved).length,
      openQuestions: room.questions.filter((q) => !q.answered).length,
      answeredQuestions: room.questions.filter((q) => q.answered).length,
    },
    quizBreakdown,
    confusionHotspots: Array.from(hotspotMap.values()),
    intelligence,
    nextClassWarmups: warmups,
  };
}
