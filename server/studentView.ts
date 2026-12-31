import { shownPrims } from '../shared/diagram/names';
import type {
  AIArtifact,
  BoardElement,
  BoardPage,
  QuizAggregatedResults,
  QuizArtifact,
  RoomState,
  ClassroomIntelligence,
  ServerWSMessage,
} from '../shared/types';
import { raisedHands } from '../shared/hands';
import { groupsForStudent } from '../shared/learning/groups';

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

/** A drawing whose names are hidden goes out as it is shown, with numbers where the names were. */
export function elementForStudents(el: BoardElement): BoardElement {
  if (el.kind !== 'diagram' || !el.names?.hidden.length) return el;
  const { names: _names, request: _request, ...rest } = el;
  // The description has the names of a drawing the AI made; what is on the screen comes from the layout.
  const spec = el.spec.type === 'model' ? el.spec : { type: 'geometry' as const, points: [], ...(el.spec.title ? { title: el.spec.title } : {}) };
  return { ...rest, spec: spec as typeof el.spec, layout: { ...el.layout, prims: shownPrims(el) } };
}
const pageForStudents = (page: BoardPage): BoardPage => (page.elements.some((el) => el.kind === 'diagram' && el.names?.hidden.length) ? { ...page, elements: page.elements.map(elementForStudents) } : page);

const idOf = (room: RoomState | undefined, me: string) => room?.students?.find((s) => s.clientId === me)?.studentId;

export function roomForStudents(room: RoomState, me = ''): RoomState {
  return {
    ...room,
    pages: (room.pages || []).map(pageForStudents),
    snapshots: (room.snapshots || []).map((s) => ({ ...s, elements: s.elements.map(elementForStudents) })),
    artifacts: room.artifacts.map(artifactForStudents),
    miniBoards: ownMiniBoard(room.miniBoards, me),
    questions: questionsForStudent(room.questions, me),
    activePoll: pollForStudent(room.activePoll, me),
    confusionPins: (room.confusionPins || []).filter((p) => p.clientId === me),
    students: studentsForStudent(room.students, me),
    waitingStudents: [],
    groups: groupsForStudent(room.groups, me, idOf(room, me)),
    lessonPlan: null,
    ...(room.intelligence ? { intelligence: intelligenceForStudents(room.intelligence) } : {}),
  };
}

/** The class picture without the teacher's part: who finds what hard, in the students' own words, and what to ask next. */
export function intelligenceForStudents(intelligence: ClassroomIntelligence): ClassroomIntelligence {
  return { ...intelligence, blindSpots: [], topicConfusion: [], spottedQuestions: [] };
}

/**
 * What a student may see about classmates: that they are there, and nothing they handed in,
 * signalled or asked anonymously. `me` is the client id of the student the copy is for.
 */
export function ownMiniBoard(boards: RoomState['miniBoards'] | undefined, me: string): RoomState['miniBoards'] {
  const mine = boards?.[me];
  return mine ? { [me]: mine } : {};
}

export function questionsForStudent(questions: RoomState['questions'] | undefined, me: string): RoomState['questions'] {
  return (questions || []).map((q) => ({
    ...q,
    clientId: q.clientId === me ? me : '',
    upvotedBy: q.upvotedBy.includes(me) ? [me] : [],
  }));
}

export function pollForStudent(poll: RoomState['activePoll'] | undefined, me: string): RoomState['activePoll'] {
  return poll ? { ...poll, votedClientIds: poll.votedClientIds.includes(me) ? [me] : [] } : null;
}

export function studentsForStudent(students: RoomState['students'] | undefined, me: string): RoomState['students'] {
  const place = raisedHands(students).findIndex((s) => s.clientId === me) + 1;
  return (students || []).map(({ studentId: _id, handAt, ...s }) => (s.clientId === me ? { ...s, ...(handAt ? { handAt } : {}), ...(place ? { handPlace: place } : {}) } : { ...s, pulse: 'following' }));
}

/** Messages whose student copy depends on who gets it (the others are worked out once per class). */
const PERSONAL = new Set<ServerWSMessage['type']>([
  'room:state', 'presence:update', 'poll:updated', 'qa:updated', 'heatmap:updated', 'miniboard:prompt_updated', 'miniboard:student_updated', 'groups:updated', 'plan:updated',
]);
export const isPersonalMessage = (type: ServerWSMessage['type']): boolean => PERSONAL.has(type);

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
export function studentSafeMessage(msg: ServerWSMessage, room: RoomState | undefined, me = ''): ServerWSMessage | null {
  switch (msg.type) {
    case 'room:state':
      return {
        ...msg,
        room: roomForStudents(msg.room, me),
        quizResults: quizResultsForStudents(msg.room, msg.quizResults),
      };
    case 'board:element_add':
      return { ...msg, element: elementForStudents(msg.element) };
    case 'board:page_sync':
      return { ...msg, page: pageForStudents(msg.page), pages: msg.pages.map(pageForStudents) };
    case 'board:page_upsert':
      return { ...msg, page: pageForStudents(msg.page) };
    case 'board:pages_lite':
      return { ...msg, pages: msg.pages.map((p) => ('ref' in p ? p : { ...p, elements: p.elements.map((el) => ('ref' in el ? el : elementForStudents(el))) })) };
    case 'snapshot:added':
      return { ...msg, snapshot: { ...msg.snapshot, elements: msg.snapshot.elements.map(elementForStudents) } };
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
    case 'listener:intelligence_updated':
      return { ...msg, intelligence: intelligenceForStudents(msg.intelligence) };
    case 'presence:update':
      return { ...msg, students: studentsForStudent(msg.students, me) };
    case 'poll:updated':
      return { ...msg, poll: pollForStudent(msg.poll, me) };
    case 'qa:updated':
      return { ...msg, questions: questionsForStudent(msg.questions, me) };
    case 'heatmap:updated':
      return { ...msg, confusionPins: msg.confusionPins.filter((p) => p.clientId === me) };
    case 'miniboard:prompt_updated':
      return { ...msg, miniBoards: ownMiniBoard(msg.miniBoards, me) };
    case 'miniboard:student_updated':
      return msg.miniBoard.clientId === me ? msg : null;
    case 'groups:updated':
      return { type: msg.type, groups: groupsForStudent(msg.groups, me, idOf(room, me)) };
    case 'plan:updated':
    case 'exercise:tally':
    case 'room:waiting_updated':
      return null;
    default:
      return msg;
  }
}
