import type {
  AIArtifact,
  QuizAggregatedResults,
  QuizArtifact,
  RoomState,
  ServerWSMessage,
} from '../shared/types';

/**
 * What a student's browser may receive. Until the teacher reveals a quiz, its correct answers,
 * explanations and the class's answer counts stay on the server: anything sent to a browser
 * can be read in its developer tools.
 */

/** A quiz with the answers taken out: correctIndex -1 and no explanation. */
export function quizWithoutAnswers(quiz: QuizArtifact): QuizArtifact {
  return {
    ...quiz,
    questions: quiz.questions.map((q) => ({ ...q, correctIndex: -1, explanation: '' })),
  };
}

export function artifactForStudents(artifact: AIArtifact): AIArtifact {
  if (artifact.kind === 'quiz' && !artifact.revealed) return quizWithoutAnswers(artifact);
  return artifact;
}

export function roomForStudents(room: RoomState): RoomState {
  return { ...room, artifacts: room.artifacts.map(artifactForStudents) };
}

function isRevealedQuiz(room: RoomState | undefined, artifactId: string): boolean {
  const art = room?.artifacts.find((a) => a.id === artifactId);
  return Boolean(art && art.kind === 'quiz' && art.revealed);
}

/** Class answer counts for the quizzes whose answers are revealed. */
export function quizResultsForStudents(
  room: RoomState | undefined,
  results: Record<string, QuizAggregatedResults>
): Record<string, QuizAggregatedResults> {
  const out: Record<string, QuizAggregatedResults> = {};
  for (const [id, res] of Object.entries(results)) {
    if (isRevealedQuiz(room, id)) out[id] = res;
  }
  return out;
}

/** Empty counts: a student still learns that their own answers were received. */
function emptyResults(results: QuizAggregatedResults): QuizAggregatedResults {
  return {
    artifactId: results.artifactId,
    totalResponses: 0,
    averageScore: 0,
    questionStats: [],
  };
}

/**
 * The version of a message a student may receive, or null when they get nothing.
 * `room` is the room's state at send time (after the change the message reports).
 */
export function studentSafeMessage(msg: ServerWSMessage, room: RoomState | undefined): ServerWSMessage | null {
  switch (msg.type) {
    case 'room:state':
      return {
        ...msg,
        room: roomForStudents(msg.room),
        quizResults: quizResultsForStudents(msg.room, msg.quizResults),
      };
    case 'ai:artifact_published':
      return { ...msg, artifact: artifactForStudents(msg.artifact) };
    case 'quiz:results':
      if (isRevealedQuiz(room, msg.results.artifactId)) return msg;
      // Their own submission still arrives (with their score); the class counts do not.
      if (msg.mySubmission) return { ...msg, results: emptyResults(msg.results) };
      return null;
    case 'quiz:revealed': {
      const art = room?.artifacts.find((a) => a.id === msg.artifactId);
      if (!art || art.kind !== 'quiz') return msg;
      // The student's copy has no answers: revealing hands them over, hiding takes them back.
      return { ...msg, questions: msg.revealed ? art.questions : quizWithoutAnswers(art).questions };
    }
    default:
      return msg;
  }
}
