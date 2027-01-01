import type { ClassGroups, GroupRequest } from './learning/groups';
import type { Scoreboard, Team } from './scoreboard';
import type { LessonPlan } from './lesson/plan';
import type { LibraryRef } from './library';
import type { LessonChapter } from './books/types';
import type { PagesLiteMessage } from './pageSync';
import type { LabAct, LabChange, LabVoice } from './lab/voice';
import type { NamesAct, NamesState } from './diagram/names';
import type { DiagramLayout, DiagramSpec, DiagramStyle } from './diagram/types';
import type { RealtimeClientMessage, RealtimeServerMessage } from './realtime';
export type { DiagramLayout, DiagramPrim, DiagramSpec, DiagramStyle } from './diagram/types';
/** WebSocket close code: this network already has all the connections it may have. */
export const NETWORK_FULL = 4429;
export const BOARD_WIDTH = 1600;
export const BOARD_HEIGHT = 900;

export type UserRole = 'teacher' | 'student';

export type ShapeType =
  | 'line'
  | 'arrow'
  | 'double_arrow'
  | 'rect'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'axes';

export type BoardTool =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | ShapeType
  | 'cover'
  | 'text'
  | 'sticky'
  | 'laser'
  | 'ai-lasso'
  | 'pan';

export type SessionMode = 'classroom' | 'tutoring' | 'online';

/** What anyone with a course's permanent link may know of it: enough to join its class. */
export type CourseLink = Pick<CourseProfile, 'id' | 'name' | 'subject' | 'mode' | 'permanentCode' | 'activeRoomCode'> & { mine: boolean };

export type GradeLevel = 'middle' | 'high_ap' | 'university' | 'all';

export type SupportedLanguage = 'en' | 'el' | 'es' | 'fr' | 'de' | 'ar' | 'zh' | 'hi';

export type BoardBackground =
  | 'white'
  | 'dots'
  | 'grid'
  | 'lined'
  | 'chalkboard'
  | 'cornell'
  | 'split';

export interface Point {
  x: number;
  y: number;
}

export interface StrokeElement {
  id: string;
  kind: 'stroke';
  tool: 'pen' | 'highlighter';
  points: Point[];
  pressures?: number[];
  color: string;
  width: number;
  opacity: number;
  markOf?: MarkOf;
  createdAt: number;
}

/** A frame, ring, underline or marker put on another item (or on one word of it): when that item moves or changes, the mark goes with it. */
export interface MarkOf {
  id: string;
  style: 'marker' | 'box' | 'circle' | 'underline' | 'strike';
  word?: string;
}

export interface ShapeElement {
  id: string;
  kind: 'shape';
  shapeType: ShapeType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  fillColor?: string;
  /** Hides what is under it until the teacher shows it. */
  cover?: boolean;
  markOf?: MarkOf;
  createdAt: number;
}

export interface TextElement {
  id: string;
  kind: 'text';
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
  fontWeight?: 'normal' | 'bold';
  /** When set, the text renders as a shared sticky note with this paper colour. */
  boxColor?: StickyColor;
  /** A program: letters of one width, every line and space as it is, its words coloured. */
  code?: 'glossa' | 'python';
  createdAt: number;
}

export interface ImageElement {
  id: string;
  kind: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  label?: string;
  /** Set when the image was made in the sketch canvas: double-click reopens it for editing. */
  sketch?: { elements: unknown[] };
  createdAt: number;
}

export interface MathElement {
  id: string;
  kind: 'math';
  x: number;
  y: number;
  latex: string;
  label?: string;
  color: string;
  fontSize: number;
  createdAt: number;
  /** A graph on the slide drawn from this formula: editing the formula redraws it. */
  drives?: string;
}

/** A diagram Lumina drew: the AI's short description plus the laid-out drawing (in its own units). */
export interface DiagramElement {
  id: string;
  kind: 'diagram';
  x: number;
  y: number;
  /** Drawn size on the board; prims are scaled from layout.width/height to this. */
  width: number;
  height: number;
  style: DiagramStyle;
  color: string;
  spec: DiagramSpec;
  layout: DiagramLayout;
  /** What the teacher asked for, shown when editing. */
  request?: string;
  /** Names hidden to ask the class, and the part being pointed at. */
  names?: NamesState;
  createdAt: number;
}

export type BoardElement =
  | StrokeElement
  | ShapeElement
  | TextElement
  | ImageElement
  | MathElement
  | DiagramElement;

export interface BoardPage {
  id: string;
  title: string;
  background: BoardBackground;
  elements: BoardElement[];
  createdAt: number;
}

export interface TimelineSnapshot {
  id: string;
  pageId: string;
  pageTitle: string;
  label: string;
  timestamp: number;
  thumbnailDataUrl: string;
  background: BoardBackground;
  elements: BoardElement[];
  screenFrameDataUrl?: string;
  transcriptSnippet?: string;
  auto?: boolean;
}

export type StickyColor = 'amber' | 'sky' | 'emerald' | 'rose' | 'violet';

export interface PrivateStickyNote {
  id: string;
  pageId: string;
  x: number;
  y: number;
  text: string;
  color: StickyColor;
  createdAt: number;
}

export interface PrivateLayerState {
  strokes: StrokeElement[];
  stickies: PrivateStickyNote[];
}

export type AIProviderMode = 'auto' | 'gemini' | 'anthropic' | 'demo';

/** A school's AI allowance for today (server-paid AI only). */
export interface AIUsageStatus {
  /** "oakfield.edu", "your account", "this classroom" or "this device". */
  schoolLabel: string;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: number;
}
// ---------------------------------------------------------------------------------------------
// School memory: what Lumina remembers for a school (or one teacher's account) between lessons.
// ---------------------------------------------------------------------------------------------

/** curriculum: curriculum and terms to use; lesson: a past lesson's summary; misconception: what students mixed up; preference: how the teacher likes things. */
export type SchoolMemoryKind = 'curriculum' | 'lesson' | 'misconception' | 'preference';

export interface SchoolMemoryItem {
  id: string;
  kind: SchoolMemoryKind;
  text: string;
  subject?: string;
  /** teacher: typed in by a teacher. lesson: learned from a lesson. quiz: from quiz answers. */
  source: 'teacher' | 'lesson' | 'quiz';
  roomCode?: string;
  roomTitle?: string;
  createdAt: number;
  createdByName?: string;
}

export type NoteStyle = 'concise' | 'detailed';

export interface TeacherPreferences {
  /** Questions in a spoken quick test when the teacher doesn't say a number. */
  quizLength: number;
  /** Where quick tests appear unless the teacher says otherwise. */
  quizDelivery: 'screen' | 'devices';
  /** How much the live notes write. */
  noteStyle: NoteStyle;
  /** Whether Lumina adds school memory to AI requests in this teacher's classrooms. */
  useMemory: boolean;
}

export const DEFAULT_TEACHER_PREFERENCES: TeacherPreferences = {
  quizLength: 5,
  quizDelivery: 'screen',
  noteStyle: 'concise',
  useMemory: true,
};

export interface SchoolMemoryResponse {
  /** "oakfield.edu" (shared with colleagues on that email domain) or "your account". */
  schoolLabel: string;
  shared: boolean;
  /** A school domain this teacher joins once their email is confirmed (memory is personal until then). */
  pendingSchool?: string;
  /** With pendingSchool: the address the confirmation link goes to, and whether the server can send it. */
  accountEmail?: string;
  emailConfigured?: boolean;
  items: SchoolMemoryItem[];
  prefs: TeacherPreferences;
  limits: { maxItems: number; maxTextLength: number };
}

export interface RememberLessonResult {
  added: SchoolMemoryItem[];
  /** Why nothing was learned, e.g. the lesson was too short. */
  note?: string;
}

export type AIAction = 'quiz' | 'dashboard' | 'animation' | 'notes';

export interface QuizQuestion {
  id: string;
  prompt: string;
  type: 'mcq' | 'tf';
  options: string[];
  correctIndex: number;
  explanation: string;
  /** The syllabus topic it checks (Phase 24: per-student mastery). */
  topic?: string;
}

export interface QuizArtifact {
  id: string;
  kind: 'quiz';
  title: string;
  createdAt: number;
  providerUsed: string;
  liveOnStudents: boolean;
  sourceThumbnail?: string;
  sourceSummary: string;
  questions: QuizQuestion[];
  revealed: boolean;
  /** Asked before the teaching: a student's score is not shown until the answers are. */
  guess?: boolean;
}

export interface DashboardKpi {
  label: string;
  value: string;
  delta?: string;
  tone?: 'indigo' | 'emerald' | 'amber' | 'rose';
}

export interface DashboardSeries {
  key: string;
  label: string;
  color: string;
}

export interface DashboardChart {
  id: string;
  title: string;
  chartType: 'line' | 'bar' | 'area' | 'scatter' | 'pie';
  xKey: string;
  series: DashboardSeries[];
  data: Array<Record<string, string | number>>;
}

export interface FormulaSlider {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface FormulaEquation {
  label: string;
  expr: string;
  color: string;
}

export interface FormulaPlotConfig {
  title: string;
  xMin: number;
  xMax: number;
  xLabel: string;
  yLabel: string;
  equations: FormulaEquation[];
  sliders: FormulaSlider[];
}

export interface DashboardArtifact {
  id: string;
  kind: 'dashboard';
  title: string;
  createdAt: number;
  providerUsed: string;
  liveOnStudents: boolean;
  sourceThumbnail?: string;
  subtitle: string;
  kpis: DashboardKpi[];
  charts: DashboardChart[];
  formulaPlot?: FormulaPlotConfig;
  insights: string[];
}

export interface AnimationArtifact {
  id: string;
  kind: 'animation';
  title: string;
  createdAt: number;
  providerUsed: string;
  liveOnStudents: boolean;
  sourceThumbnail?: string;
  description: string;
  learningGoals: string[];
  interactionHints: string[];
  htmlCode: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  tag: string;
}

export interface NotesArtifact {
  id: string;
  kind: 'notes';
  title: string;
  createdAt: number;
  providerUsed: string;
  liveOnStudents: boolean;
  sourceThumbnail?: string;
  summary: string;
  keyPoints: string[];
  formulas: string[];
  flashcards: FlashcardItem[];
}

export type AIArtifact = QuizArtifact | DashboardArtifact | AnimationArtifact | NotesArtifact;

export type PulseStatus = 'following' | 'slow_down' | 'lost';

export interface StudentPresence {
  clientId: string;
  /** Who this is across lessons and devices (server/students.ts). Never sent to other students. */
  studentId?: string;
  name: string;
  pulse: PulseStatus;
  online: boolean;
  joinedAt: number;
  lastActiveAt: number;
  /** When the hand went up; the queue is in this order. Other students never get it. */
  handAt?: number;
  /** Only in a student's own copy: their place in the queue. */
  handPlace?: number;
}

export interface QuickPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface QuickPoll {
  id: string;
  question: string;
  options: QuickPollOption[];
  closed: boolean;
  createdAt: number;
  votedClientIds: string[];
}

export interface StudentQuestion {
  id: string;
  authorName: string;
  clientId: string;
  anonymous: boolean;
  text: string;
  upvotes: number;
  upvotedBy: string[];
  answered: boolean;
  pinned: boolean;
  createdAt: number;
}

export interface QuizSubmission {
  clientId: string;
  studentId?: string;
  studentName: string;
  answers: number[];
  score: number;
  total: number;
  submittedAt: number;
}

export interface QuizAggregatedResults {
  artifactId: string;
  totalResponses: number;
  averageScore: number;
  questionStats: Array<{
    questionId: string;
    counts: number[];
  }>;
}

/** What the experiments and AI-made visuals share with the class: their settings. */
export type SyncedState = Record<string, number | boolean | string>;

export type SubjectWidgetKind =
  | `lab:${string}`
  | `book:${string}`
  | 'code_sandbox'
  | 'periodic_table'
  | 'protractor'
  | 'graphing_calculator'
  | 'scientific_calculator'
  | 'unit_converter'
  | 'probability_lab'
  | 'molar_mass'
  | 'punnett_square'
  | 'timeline'
  | 'argument_builder';

export interface PinnedWidget {
  id: string;
  pageId: string;
  artifactId: string;
  widgetKind?: 'artifact' | SubjectWidgetKind;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ConfusionPin {
  id: string;
  pageId: string;
  x: number;
  y: number;
  clientId: string;
  note?: string;
  topic?: string;
  createdAt: number;
  resolved: boolean;
  resolvedAt?: number;
}

export type TranscriptTag =
  | 'emphasis'
  | 'exam_hint'
  | 'student_question'
  | 'confusion'
  | 'definition';

export interface TranscriptSegment {
  id: string;
  timestamp: number;
  speaker: 'teacher' | 'student';
  text: string;
  pageId: string;
  tags: TranscriptTag[];
}

export interface BackgroundNoteItem {
  id: string;
  topic: string;
  summary: string;
  bullets: string[];
  timestamp: number;
  pageId?: string;
}

export interface ExamSignalItem {
  id: string;
  quote: string;
  concept: string;
  importance: 'critical' | 'high';
  timestamp: number;
}

export interface SpottedQuestionItem {
  id: string;
  question: string;
  topic: string;
  source: 'audio' | 'qa';
  status: 'open' | 'clarified';
  suggestedAnswer?: string;
}

export interface BlindSpotItem {
  id: string;
  title: string;
  detail: string;
  severity: 'high' | 'medium';
  relatedTopic: string;
  suggestedAction: 'quiz' | 'animation' | 'dashboard' | 'recap';
  dismissed?: boolean;
}

export interface TopicConfusionStat {
  topic: string;
  confusionCount: number;
  resolvedCount: number;
  topMisconception: string;
  clarificationNote: string;
}

export interface StudentClarificationItem {
  id: string;
  topic: string;
  beforeConfusion: string;
  nowClear: string;
  examRelevance: boolean;
  timestamp: number;
}

export interface ClassroomIntelligence {
  updatedAt: number;
  providerUsed: string;
  backgroundNotes: BackgroundNoteItem[];
  examSignals: ExamSignalItem[];
  spottedQuestions: SpottedQuestionItem[];
  blindSpots: BlindSpotItem[];
  topicConfusion: TopicConfusionStat[];
  studentClarifications: StudentClarificationItem[];
}

export interface TutorMessage {
  id: string;
  role: 'student' | 'tutor';
  text: string;
  createdAt: number;
  thumbnail?: string;
  /** The teacher's files the answer leans on. */
  sources?: LibraryRef[];
}

export interface RoomSummary {
  code: string;
  title: string;
  subject: string;
  sessionMode?: SessionMode;
  courseId?: string | null;
  locked?: boolean;
  ownerUserId?: string | null;
  teacherToken?: string;
  createdAt: number;
  updatedAt: number;
  pageCount: number;
  artifactCount: number;
  snapshotCount: number;
  transcriptCount: number;
  studentCount: number;
}

export interface TemplateMetadata {
  id: TemplateId;
  title: string;
  subject: string;
  category: 'Physics' | 'Math' | 'Biology' | 'Chemistry' | 'Computer Science' | 'Data & Climate' | 'Humanities';
  gradeLevel: GradeLevel;
  description: string;
  defaultBackground: BoardBackground;
  tags: string[];
}

export interface CourseProfile {
  id: string;
  name: string;
  subject: string;
  mode: SessionMode;
  permanentCode: string;
  description: string;
  studentRoster: string[];
  activeRoomCode?: string | null;
  ownerUserId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ImportedSource {
  id: string;
  kind: 'pdf' | 'url' | 'excerpt';
  title: string;
  url?: string;
  authors?: string;
  summary: string;
  keyConcepts: string[];
  formulas: string[];
  rawTextSnippet: string;
  pageCount?: number;
  addedAt: number;
}

export interface WaitingStudent {
  clientId: string;
  name: string;
  requestedAt: number;
}

export interface CursorPresence {
  clientId: string;
  name: string;
  color: string;
  pageId: string;
  x: number;
  y: number;
  updatedAt: number;
}

export interface StudentMiniBoard {
  clientId: string;
  studentName: string;
  thumbnailDataUrl: string;
  strokes: StrokeElement[];
  noteText?: string;
  submitted: boolean;
  updatedAt: number;
}

export interface HomeworkQuestion {
  id: string;
  prompt: string;
  topic: string;
  type: 'mcq' | 'short';
  options?: string[];
  correctIndex?: number;
  sampleAnswer: string;
  hint: string;
  /** An open question with no model answer: the teacher marks it, so it is left out of the automatic score. */
  open?: boolean;
  /** The exact final answer, when there is one: a number with its unit («20 m/s») or a formula («v = v0 + at»). */
  answer?: string;
  /** What a full answer must contain, criterion by criterion (for explain-why questions). */
  rubric?: RubricCriterion[];
}

export interface RubricCriterion {
  id: string;
  /** What the teacher looks for, shown in feedback ("names Newton's second law"). */
  describe: string;
  points: number;
  /** Ways of saying it; any one counts. Each is matched by its key words (most must appear). */
  anyOf: string[];
}

/** How one answer was marked, so the student sees why. */
export interface AnswerFeedback {
  points: number;
  max: number;
  kind: 'numeric' | 'symbolic' | 'rubric' | 'text' | 'choice';
  /** A short reason, in English (the client translates it). */
  reason?: string;
  /** Rubric criteria the answer missed, by their description. */
  missed?: string[];
  /** Left for the teacher to decide: not counted in the score. */
  review?: true;
  /** The teacher gave this mark. */
  byTeacher?: true;
}

export interface HomeworkAssignment {
  id: string;
  roomCode: string;
  courseId?: string | null;
  title: string;
  subject: string;
  createdAt: number;
  focusTopics: string[];
  questions: HomeworkQuestion[];
  /**
   * Present only while the teacher shares the homework: students open it with this token in the
   * link. Removed when sharing stops, which makes old links stop working.
   */
  shareToken?: string;
}

export interface HomeworkSubmission {
  id: string;
  homeworkId: string;
  studentId?: string;
  studentName: string;
  answers: Record<string, string | number>;
  score: number;
  total: number;
  submittedAt: number;
  /** How each automatically marked answer was graded. */
  marks?: Record<string, AnswerFeedback>;
}

export interface SessionRecap {
  id: string;
  roomCode: string;
  courseId?: string | null;
  title: string;
  subject: string;
  createdAt: number;
  durationMinutes?: number;
  summary: string;
  topicsCovered: string[];
  examFocus: string[];
  clarifiedMoments: Array<{ before: string; after: string }>;
  quizAccuracyPct: number | null;
  tutorRecommendation: string;
  snapshotThumbnails: string[];
  homeworkId?: string;
  /** Present only while the teacher shares the recap (and its homework) by link. */
  shareToken?: string;
}

export interface TopicAnalyticsRecord {
  topic: string;
  confusionTotal: number;
  resolvedTotal: number;
  sessionsSeen: number;
  lastMisconception: string;
  updatedAt: number;
}

export interface ClassDigestReport {
  roomCode: string;
  title: string;
  subject: string;
  generatedAt: number;
  metrics: {
    studentsJoined: number;
    pagesCreated: number;
    snapshotsCaptured: number;
    transcriptSegments: number;
    quizParticipation: number;
    averageQuizAccuracyPct: number | null;
    totalConfusionPins: number;
    resolvedConfusionPins: number;
    openQuestions: number;
    answeredQuestions: number;
  };
  quizBreakdown: Array<{
    artifactId: string;
    title: string;
    responses: number;
    averageScore: number;
    totalQuestions: number;
    hardestQuestion?: {
      prompt: string;
      accuracyPct: number;
    };
  }>;
  confusionHotspots: Array<{
    pageTitle: string;
    count: number;
    resolvedCount: number;
    sampleNotes: string[];
  }>;
  intelligence: ClassroomIntelligence;
  nextClassWarmups: string[];
}

export type TemplateId =
  | 'physics-projectile'
  | 'math-waves'
  | 'biology-mitosis'
  | 'energy-dashboard'
  | 'chem-orbitals'
  | 'cs-sorting'
  | 'calc-integrals'
  | 'humanities-argument';

export interface ClassTimerState {
  label: string;
  durationSeconds: number;
  remainingSeconds: number;
  running: boolean;
  endsAt: number | null;
}

/** Languages Lumina teaches in. Greek is the pilot language. */
export type LessonLanguage = 'en' | 'el';
export const LESSON_LANGUAGES: LessonLanguage[] = ['el', 'en'];
export function normalizeLessonLanguage(value: unknown): LessonLanguage | undefined {
  const v = String(value ?? '').trim().toLowerCase();
  if (v.startsWith('el') || v === 'gr' || v === 'greek') return 'el';
  if (v.startsWith('en') || v === 'english') return 'en';
  return undefined;
}

/** The teacher's sketch canvas. Elements are Excalidraw elements, kept as plain JSON. */
export interface SketchState {
  open: boolean;
  /** Students see the sketch while it is open and live. */
  live: boolean;
  elements: unknown[];
  updatedAt: number;
}

export interface RoomState {
  /** The chapter of the school book this lesson is about (Λύκειο). */
  lesson?: LessonChapter | null;
  code: string;
  title: string;
  subject: string;
  createdAt: number;
  teacherConnected: boolean;
  pages: BoardPage[];
  currentPageId: string;
  snapshots: TimelineSnapshot[];
  artifacts: AIArtifact[];
  activeArtifactId: string | null;
  screenShareActive: boolean;
  latestScreenFrame: string | null;
  students: StudentPresence[];
  activePoll: QuickPoll | null;
  questions: StudentQuestion[];
  // v2.0 state
  pinnedWidgets: PinnedWidget[];
  confusionPins: ConfusionPin[];
  chalkHolderClientId: string | null;
  artifactSyncMode: 'follow_teacher' | 'student_sandbox';
  artifactSyncStates: Record<string, SyncedState>;
  listenerActive: boolean;
  transcript: TranscriptSegment[];
  intelligence: ClassroomIntelligence;
  /** Live lesson notes written by the AI while the teacher talks. */
  liveNotes?: LiveNotesState;
  /** A "Try a demo" classroom: sample content is allowed when the AI can't answer. */
  demo?: boolean;
  /** The lesson's language ('el' Greek, 'en' English): the AI writes notes, quizzes and replies in it. */
  language?: LessonLanguage;
  /** The teacher's free-form sketch canvas (Excalidraw), shown live to students while open. */
  sketch?: SketchState | null;
  // v3.0 state
  sessionMode: SessionMode;
  courseId: string | null;
  locked: boolean;
  waitingStudents: WaitingStudent[];
  coDrawEnabled: boolean;
  examLockActive: boolean;
  sessionStartedAt: number;
  sources: ImportedSource[];
  miniBoardPrompt: {
    id: string;
    prompt: string;
    pageSnapshotUrl?: string;
    assignedAt: number;
  } | null;
  miniBoards: Record<string, StudentMiniBoard>;
  audioParticipants: Array<{ clientId: string; name: string; muted: boolean }>;
  classTimer?: ClassTimerState | null;
  /** The points of the teams; none while there is no scoreboard. */
  scoreboard?: Scoreboard | null;
  /** Phase 34: the groups working now. A student's copy holds only their own. */
  groups?: ClassGroups | null;
  /** Phase 34: the plan of this lesson. Never sent to students. */
  lessonPlan?: LessonPlan | null;
  /** Phase 25: when the school's retention rule cleared this lesson's student records. */
  retentionAppliedAt?: number;
}

export interface AIProviderStatus {
  geminiConfiguredInEnv: boolean;
  anthropicConfiguredInEnv: boolean;
  /** The key is there, but the provider refused it. */
  anthropicKeyRejected?: boolean;
  defaultGeminiModel: string;
  defaultAnthropicModel: string;
}

export interface AISettings {
  provider: AIProviderMode;
  geminiKey: string;
  geminiModel: string;
  anthropicKey: string;
  anthropicModel: string;
}

export interface AIGenerateRequest {
  action: AIAction;
  imageBase64?: string;
  extractedText?: string;
  prompt?: string;
  subject?: string;
  roomTitle?: string;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}

/** How the class did on the exercise of one experiment (server/exerciseResults.ts). */
export interface ExerciseTally { artifactId: string; key: string; tried: number; right: number; slips: Array<{ say: string; n: number }> }

export type ClientWSMessage =
  | RealtimeClientMessage
  | {
      /** This screen misses something an update referred to: send the whole classroom again. */
      type: 'room:resync';
    }
  | {
      /** Teacher only. elements left out = only open/live changed. */
      type: 'sketch:update';
      open: boolean;
      live: boolean;
      elements?: unknown[];
    }
  | {
      /** Keeps the connection (and a free-plan server) awake; answered with 'pong'. */
      type: 'ping';
    }
  | {
      type: 'room:join';
      roomCode: string;
      role: UserRole;
      clientId: string;
      name: string;
      teacherToken?: string;
      /** Student only: this browser's secret, so nobody else can join in their place. */
      clientKey?: string;
      /** Student only: their own code (shared/studentCode.ts), which tells students with the same name apart. */
      studentKey?: string;
      /** This screen understands 'board:pages_lite' (a tab opened before an update may not). */
      litePages?: boolean;
      /** The language of this person's screen; server messages to them use it. */
      lang?: string;
      /** Device journals about to be replayed: the server says how much of each it already has. */
      journals?: string[];
    }
  | {
      type: 'board:stroke_start';
      pageId: string;
      stroke: StrokeElement;
    }
  | {
      type: 'board:stroke_point';
      pageId: string;
      strokeId: string;
      points: Point[];
    }
  | {
      type: 'board:stroke_end';
      pageId: string;
      stroke: StrokeElement;
    }
  | {
      type: 'board:element_add';
      pageId: string;
      element: BoardElement;
      /** An item that comes back: the one it lay on, '' = under everything. */
      above?: string;
    }
  | {
      type: 'board:element_delete';
      pageId: string;
      elementId: string;
    }
  | {
      type: 'board:elements_replace_rect';
      pageId: string;
      rect: { x: number; y: number; w: number; h: number };
      replacement: BoardElement;
    }
  | {
      type: 'board:import_pages';
      pages: Array<{
        title: string;
        background: BoardBackground;
        imageDataUrl: string;
        width: number;
        height: number;
      }>;
    }
  | {
      type: 'board:undo';
      pageId: string;
    }
  | {
      type: 'board:clear';
      pageId: string;
    }
  | {
      type: 'board:background';
      pageId: string;
      background: BoardBackground;
    }
  | {
      type: 'board:page_rename';
      pageId: string;
      title: string;
    }
  /** To this place among the slides, counted from 0. */
  | { type: 'board:page_move'; pageId: string; toIndex: number }
  | {
      type: 'board:page_add';
      title?: string;
      background?: BoardBackground;
    }
  | {
      type: 'board:page_switch';
      pageId: string;
    }
  | {
      type: 'board:load_template';
      templateId: TemplateId;
    }
  | {
      type: 'board:laser';
      pageId: string;
      point: Point | null;
    }
  | {
      type: 'screen:status';
      active: boolean;
    }
  | {
      type: 'screen:frame';
      frameDataUrl: string;
    }
  | {
      type: 'snapshot:create';
      snapshot: TimelineSnapshot;
    }
  | {
      type: 'ai:publish_artifact';
      artifact: AIArtifact;
    }
  | {
      type: 'ai:focus_artifact';
      artifactId: string | null;
    }
  | {
      type: 'ai:delete_artifact';
      artifactId: string;
    }
  | {
      type: 'ai:sync_mode';
      mode: 'follow_teacher' | 'student_sandbox';
    }
  | {
      type: 'ai:sync_state';
      artifactId: string;
      state: SyncedState;
    }
  /** A student's answer to the exercise of an experiment: what they typed, or how they set it. */
  | { type: 'exercise:answer'; artifactId: string; key: string; text?: string; state?: SyncedState }
  | {
      type: 'quiz:reveal';
      artifactId: string;
      revealed: boolean;
    }
  | {
      type: 'quiz:submit';
      artifactId: string;
      answers: number[];
    }
  | {
      type: 'pulse:update';
      pulse: PulseStatus;
    }
  | { type: 'hand:raise'; up: boolean }
  /** Teacher only: a hand (null: every hand) comes down. `call`: this student speaks now and is told so. */
  | { type: 'hand:lower'; clientId: string | null; call?: boolean }
  /** Teacher only: hands that came down go up again, each at its old place. */
  | { type: 'hand:restore'; hands: Array<{ clientId: string; at: number }> }
  | {
      type: 'poll:create';
      question: string;
      options: string[];
    }
  | {
      type: 'poll:vote';
      pollId: string;
      optionId: string;
    }
  | {
      type: 'poll:close';
      pollId: string;
    }
  | {
      type: 'qa:ask';
      text: string;
      anonymous: boolean;
    }
  | {
      type: 'qa:upvote';
      questionId: string;
    }
  | {
      type: 'qa:answer';
      questionId: string;
      answered: boolean;
    }
  | {
      type: 'qa:pin';
      questionId: string;
      pinned: boolean;
    }
  | {
      type: 'chalk:grant';
      studentClientId: string | null;
    }
  | {
      type: 'heatmap:pin';
      pageId: string;
      x: number;
      y: number;
      note?: string;
      topic?: string;
    }
  | {
      type: 'heatmap:resolve';
      pageId: string;
      pinIds?: string[];
      x?: number;
      y?: number;
      radius?: number;
    }
  | {
      type: 'widget:pin';
      widget: PinnedWidget;
    }
  | {
      type: 'widget:update';
      widgetId: string;
      patch: Partial<Pick<PinnedWidget, 'x' | 'y' | 'width' | 'height'>>;
    }
  | {
      type: 'widget:unpin';
      widgetId: string;
    }
  | {
      type: 'listener:status';
      active: boolean;
    }
  | {
      type: 'listener:transcript_add';
      segment: TranscriptSegment;
    }
  | {
      type: 'listener:intelligence_update';
      intelligence: ClassroomIntelligence;
    }
  | {
      type: 'live:notes_toggle';
      enabled: boolean;
    }
  | {
      type: 'live:notes_set_doc';
      doc: LiveNotesDoc;
    }
  | {
      type: 'live:notes_clear';
    }
  | {
      /** Words the teacher said after the wake phrase ("Lumina, next slide"). */
      type: 'live:command';
      id: string;
      text: string;
      context?: VoiceCommandContext;
      /** Heard during the lesson without «Λούμινα»: Lumina first decides if it was meant for it. */
      overheard?: boolean;
      /** With overheard: offer formulas and graphs the teacher describes. */
      followAlong?: boolean;
    }
  | {
      /**
       * The words of a «Λούμινα, …» command while the teacher is still finishing it. The server
       * starts planning at once; the final `live:command` with the same words reuses that plan.
       */
      type: 'live:command_preview';
      text: string;
      context?: VoiceCommandContext;
    }
  | {
      /** Stop planning a command (and its AI calls): the teacher cancelled, or their screen gave up. "*" stops all. */
      type: 'live:command_cancel';
      id: string;
    }
  | {
      /** Phase 17: a picture of the open slide after the teacher wrote on it, to read the handwriting. */
      type: 'live:ink_snapshot';
      pageId: string;
      /** inkKey() of the slide's strokes when the picture was taken. */
      key: string;
      image: string;
    }
  | {
      type: 'board:page_delete';
      pageId: string;
    }
  | {
      /** Build a quick test from this lesson and deliver it. */
      type: 'live:quick_test';
      id: string;
      topic?: string;
      questionCount?: number;
      delivery: QuizDelivery;
    }
  | {
      type: 'listener:dismiss_blindspot';
      blindSpotId: string;
    }
  | {
      type: 'room:lock';
      locked: boolean;
    }
  | { type: 'room:set_lesson'; lesson: LessonChapter | null }
  | {
      type: 'room:set_language';
      language: LessonLanguage;
    }
  | {
      type: 'room:admit_student';
      clientId: string;
      admit: boolean;
    }
  | {
      type: 'room:codraw_toggle';
      enabled: boolean;
    }
  | {
      type: 'room:exam_lock';
      active: boolean;
    }
  | {
      type: 'board:cursor';
      pageId: string;
      x: number;
      y: number;
    }
  | {
      type: 'source:add';
      source: ImportedSource;
    }
  | {
      type: 'board:smart_slides_add';
      pages: BoardPage[];
      source?: ImportedSource;
      quizArtifact?: AIArtifact;
    }
  | {
      type: 'miniboard:assign';
      prompt: string;
      pageSnapshotUrl?: string;
    }
  | {
      type: 'miniboard:clear';
    }
  | {
      type: 'miniboard:update';
      thumbnailDataUrl: string;
      strokes: StrokeElement[];
      noteText?: string;
      submitted?: boolean;
    }
  | {
      type: 'miniboard:spotlight';
      studentClientId: string;
      anonymous: boolean;
    }
  | {
      type: 'rtc:join';
    }
  | {
      type: 'rtc:leave';
    }
  | {
      type: 'rtc:mute';
      muted: boolean;
    }
  | {
      type: 'rtc:signal';
      targetClientId: string;
      data: unknown;
    }
  | {
      type: 'timer:set';
      label: string;
      durationSeconds: number;
      autoStart?: boolean;
      /** To put an earlier timer back as it was: its own deadline, or what was left on it when paused. */
      endsAt?: number | null;
      remainingSeconds?: number;
    }
  /** More time, or less (negative). It stays paused or running, under its own name. `exact`: takes such a change back. */
  | { type: 'timer:adjust'; seconds: number; exact?: boolean }
  | {
      type: 'timer:toggle';
      running: boolean;
    }
  | {
      type: 'timer:clear';
    }
  /** The whole scoreboard (null: none), or points for one team, so that two presses at once both count. */
  | { type: 'score:set'; teams: Team[] | null }
  | { type: 'score:add'; team: number; points: number }
  | { type: 'groups:give'; groups: GroupRequest[] }
  | { type: 'groups:move'; clientId: string; no: number | null }
  | { type: 'groups:end' }
  /** Lesson plan, teacher only: a first one from what is known, the edited one, what happens in the lesson. */
  | { type: 'plan:make'; topic?: string; minutes?: number }
  | { type: 'plan:set'; plan: LessonPlan }
  /** Put a lesson that is ready to teach on the board, with its plan. */
  | { type: 'lesson:open'; id: string }
  /** Give the class the questions of a part of it. */
  | { type: 'lesson:quiz'; part: string }
  | { type: 'plan:act'; act: 'start' | 'next' | 'back' | 'part' | 'end' | 'stop' | 'clear'; endsAt?: number; part?: string }
  | {
      /** Teacher only: a short message shown as a banner on every student's screen. */
      type: 'class:announce';
      text: string;
    }
  | {
      type: 'class:message_student';
      clientId: string;
      text: string;
    }
  | {
      type: 'pulse:reset';
    };

/** Why a change kept on a device was not made: no permission to draw any more, its slide is gone, or it could not be read. */
export type OpRefusal = 'not_allowed' | 'page_gone' | 'failed';

export type ServerWSMessage =
  | { type: 'pong' }
  | RealtimeServerMessage
  | { type: 'action:ack'; ackId: string; ok: boolean; applied: boolean; error?: string; affected?: string[]; operationId?: string; revision?: number }
  | {
      /** A message from the teacher, shown as a banner on students' screens. */
      type: 'class:announcement';
      text: string;
      at: number;
      /** Only this student was sent it. */
      private?: boolean;
    }
  | {
      type: 'sketch:updated';
      sketch: SketchState | null;
    }
  | {
      type: 'room:state';
      room: RoomState;
      quizResults: Record<string, QuizAggregatedResults>;
      myQuizSubmissions: Record<string, QuizSubmission>;
      /** The server confirms journaled changes (`op:saved`); for each journal asked about, its last change taken in. */
      opMarks?: Record<string, number>;
    }
  | {
      /** Every change of this journal up to `upTo` is stored for good; `refused` ones were not made. */
      type: 'op:saved';
      journalId: string;
      upTo: number;
      refused?: Array<{ seq: number; error: OpRefusal }>;
    }
  /** There is no class to show: it takes the place of the whole screen. */
  | {
      type: 'room:error';
      message: string;
    }
  /** One thing was not done; the lesson goes on. */
  | { type: 'room:notice'; message: string }
  | {
      type: 'presence:update';
      teacherConnected: boolean;
      students: StudentPresence[];
      chalkHolderClientId: string | null;
    }
  | {
      type: 'board:stroke_start';
      pageId: string;
      stroke: StrokeElement;
    }
  | {
      type: 'board:stroke_point';
      pageId: string;
      strokeId: string;
      points: Point[];
    }
  | {
      type: 'board:stroke_end';
      pageId: string;
      stroke: StrokeElement;
    }
  | {
      type: 'board:element_add';
      pageId: string;
      element: BoardElement;
      /** An item that comes back: the one it lay on, '' = under everything. */
      above?: string;
    }
  | {
      type: 'board:page_sync';
      page: BoardPage;
      currentPageId: string;
      pages: BoardPage[];
    }
  | PagesLiteMessage
  | {
      /** Replace one page in place (or append it when it is new) without resending every page. */
      type: 'board:page_upsert';
      page: BoardPage;
    }
  | {
      type: 'live:notes_updated';
      liveNotes: LiveNotesState;
    }
  /** The plan holds something that takes longer (a picture, full notes): keep waiting for its result. */
  | { type: 'live:command_progress'; id: string }
  | {
      /** Sent only to the teacher who spoke the command. */
      type: 'live:command_result';
      result: VoiceCommandResult;
    }
  | {
      /** Sent only to the teacher who asked for the quick test. */
      type: 'live:quick_test_result';
      result: QuickTestResult;
    }
  | {
      type: 'board:laser';
      pageId: string;
      point: Point | null;
    }
  | {
      type: 'screen:status';
      active: boolean;
    }
  | {
      type: 'screen:frame';
      frameDataUrl: string;
    }
  | {
      type: 'snapshot:added';
      snapshot: TimelineSnapshot;
    }
  | {
      type: 'ai:artifact_published';
      artifact: AIArtifact;
      activeArtifactId: string | null;
    }
  | {
      type: 'ai:artifact_focused';
      activeArtifactId: string | null;
    }
  | {
      type: 'ai:artifact_deleted';
      artifactId: string;
      activeArtifactId: string | null;
      pinnedWidgets: PinnedWidget[];
    }
  | {
      type: 'ai:sync_mode_updated';
      mode: 'follow_teacher' | 'student_sandbox';
    }
  | {
      type: 'ai:sync_state_updated';
      artifactId: string;
      state: SyncedState;
    }
  | {
      type: 'quiz:revealed';
      artifactId: string;
      revealed: boolean;
      /** Students only: the quiz's questions, with the answers when revealed and without them when hidden. */
      questions?: QuizQuestion[];
    }
  | {
      type: 'quiz:results';
      results: QuizAggregatedResults;
      mySubmission?: QuizSubmission;
    }
  | {
      type: 'poll:updated';
      poll: QuickPoll | null;
    }
  | {
      type: 'qa:updated';
      questions: StudentQuestion[];
    }
  | {
      type: 'chalk:updated';
      chalkHolderClientId: string | null;
    }
  | {
      type: 'heatmap:updated';
      confusionPins: ConfusionPin[];
    }
  | {
      type: 'widget:updated';
      pinnedWidgets: PinnedWidget[];
    }
  | {
      type: 'listener:status_updated';
      active: boolean;
    }
  | {
      type: 'listener:transcript_added';
      segment: TranscriptSegment;
    }
  | {
      type: 'listener:intelligence_updated';
      intelligence: ClassroomIntelligence;
    }
  | {
      type: 'room:lock_updated';
      locked: boolean;
    }
  | { type: 'room:lesson_updated'; lesson: LessonChapter | null }
  | {
      type: 'room:language_updated';
      language: LessonLanguage;
    }
  | {
      type: 'room:waiting_status';
      status: 'waiting' | 'admitted' | 'denied';
    }
  | {
      type: 'room:waiting_updated';
      waitingStudents: WaitingStudent[];
    }
  | {
      type: 'room:codraw_updated';
      enabled: boolean;
    }
  | {
      type: 'room:exam_lock_updated';
      active: boolean;
    }
  | {
      type: 'board:cursor';
      cursor: CursorPresence;
    }
  | {
      type: 'source:updated';
      sources: ImportedSource[];
    }
  | {
      type: 'miniboard:prompt_updated';
      miniBoardPrompt: RoomState['miniBoardPrompt'];
      miniBoards: Record<string, StudentMiniBoard>;
    }
  /** To teachers only. */
  | { type: 'exercise:tally'; tally: ExerciseTally }
  | {
      type: 'miniboard:student_updated';
      miniBoard: StudentMiniBoard;
    }
  | {
      type: 'rtc:participants';
      audioParticipants: Array<{ clientId: string; name: string; muted: boolean }>;
    }
  | {
      type: 'rtc:signal';
      fromClientId: string;
      fromName: string;
      data: unknown;
    }
  | {
      type: 'timer:updated';
      classTimer: ClassTimerState | null;
    }
  | { type: 'score:updated'; scoreboard: Scoreboard | null }
  | { type: 'plan:updated'; plan: LessonPlan | null }
  | { type: 'groups:updated'; groups: ClassGroups | null; };

// Student Self-Study Lab Types (StudySpace)
export type AssessmentMode = 'quick_quiz' | 'gap_drill' | 'practice_test' | 'mock_exam';

export type DifficultyLevel = 'foundations' | 'standard' | 'exam_challenge';

export type ExplainStyle = 'step_by_step' | 'analogy' | 'socratic' | 'exam_traps';

export interface StudyGap {
  id: string;
  topic: string;
  description: string;
  source: 'lesson_confusion' | 'missed_question' | 'student_added';
  status: 'open' | 'mastered';
  attempts: number;
  createdAt: number;
  masteredAt?: number;
}

export interface StudyImportedNote {
  id: string;
  roomCode?: string;
  title: string;
  sourceKind: 'lesson_board' | 'study_pack' | 'pdf_or_book' | 'pasted_notes';
  summary: string;
  keyPoints: string[];
  formulas: string[];
  examSignals: string[];
  rawText: string;
  importedAt: number;
}

export type FlashcardConfidence = 'new' | 'again' | 'hard' | 'good' | 'easy';

export interface StudyFlashcard {
  id: string;
  topic: string;
  front: string;
  back: string;
  hint?: string;
  confidence: FlashcardConfidence;
  reviewCount: number;
  lastReviewedAt?: number;
  nextReviewAt?: number;
  intervalMinutes?: number;
}

export interface StudyExerciseQuestion {
  id: string;
  topic: string;
  type: 'mcq' | 'tf' | 'short';
  prompt: string;
  options?: string[];
  correctIndex?: number;
  sampleAnswer: string;
  explanation: string;
  hint?: string;
  points: number;
  difficulty: DifficultyLevel;
  /** The exact final answer, when there is one (a number with its unit, or a formula). */
  answer?: string;
  rubric?: RubricCriterion[];
}

export interface StudyAssessmentAttempt {
  id: string;
  answers: Record<string, string | number>;
  score: number;
  maxScore: number;
  percentage: number;
  missedTopics: string[];
  /** `review`: could not be decided, so it is neither right nor wrong. */
  questionFeedback: Record<string, { correct: boolean; feedback: string; review?: true }>;
  durationSeconds: number;
  submittedAt: number;
}

export interface StudyAssessment {
  id: string;
  mode: AssessmentMode;
  title: string;
  difficulty: DifficultyLevel;
  timeLimitMinutes: number | null;
  targetGapIds: string[];
  sourceOrigin: 'ai_generated' | 'pulled_lesson_quiz' | 'pulled_homework';
  sourceLabel: string;
  questions: StudyExerciseQuestion[];
  createdAt: number;
  providerUsed: string;
  attempts: StudyAssessmentAttempt[];
}

export interface StudySpace {
  /** The chapter of the school book being studied (Λύκειο). */
  lesson?: LessonChapter | null;
  id: string;
  title: string;
  subject: string;
  studentName: string;
  linkedCourseId: string | null;
  linkedRoomCodes: string[];
  pages: BoardPage[];
  currentPageId: string;
  importedNotes: StudyImportedNote[];
  gaps: StudyGap[];
  assessments: StudyAssessment[];
  visualizations: AIArtifact[];
  flashcards?: StudyFlashcard[];
  pinnedWidgets: PinnedWidget[];
  tutorMessages: TutorMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface StudySpaceSummary {
  id: string;
  title: string;
  subject: string;
  studentName: string;
  linkedCourseId: string | null;
  ownerUserId?: string | null;
  linkedRoomCount: number;
  pageCount: number;
  openGapCount: number;
  masteredGapCount: number;
  assessmentCount: number;
  visualizationCount: number;
  flashcardCount?: number;
  dueFlashcardCount?: number;
  readinessScorePct?: number;
  paperBackground?: BoardBackground;
  bestScorePct: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface StudyMasteryStats {
  streakDays: number;
  activeDates: string[];
  totalReviewedCards: number;
  dueFlashcardCount: number;
  totalMasteredGaps: number;
  avgReadinessPct: number;
  weakTopics: Array<{ topic: string; count: number; studySpaceId: string }>;
}

/**
 * What is known about a step of a student's solution. `proven` and `wrong`: exact algebra shows it. `likely`: the AI
 * finds nothing wrong, which proves nothing. `unknown`: nobody can say. `given`: the exercise itself. `follows`: right
 * from the line before, which already has the mistake.
 */
export type StepVerdict = 'given' | 'proven' | 'likely' | 'unknown' | 'wrong' | 'follows';
export interface StepGradeItem {
  stepNumber: number;
  studentWork: string;
  verdict: StepVerdict;
  /** Something looks wrong here, without a proof: worth another look. Only with `unknown`. */
  doubt?: true;
  feedback: string;
  hint?: string;
}

export interface StepGradeResult {
  summary: string;
  /** Never more than the least sure of its steps. */
  verdict: 'proven' | 'likely' | 'unknown' | 'wrong';
  /** The answer has been reached. */
  finished: boolean;
  firstWrongStep: number | null;
  firstDoubtStep: number | null;
  steps: StepGradeItem[];
  nextHint: string;
  detectedGapTopic?: string;
  providerUsed: string;
}

export interface QuestionBankItem {
  id: string;
  courseId: string | null;
  ownerUserId?: string | null;
  subject: string;
  topic: string;
  prompt: string;
  type: 'mcq' | 'tf' | 'short';
  options?: string[];
  correctIndex?: number;
  sampleAnswer: string;
  explanation: string;
  sourceKind: 'poll' | 'hotspot' | 'quiz' | 'study_gap' | 'manual';
  createdAt: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: number;
  /** The account opened a link sent to its email address. School memory is shared only then. */
  emailVerified?: boolean;
}

export interface AuthStatusResponse {
  user: AuthUser | null;
  requireAuth: boolean;
  /** The server can send confirmation emails (always true on a development server, which logs the link). */
  emailConfigured?: boolean;
}

export interface RtcConfigResponse {
  iceServers: Array<{
    urls: string | string[];
    username?: string;
    credential?: string;
  }>;
  turnConfigured: boolean;
}

export interface SystemReadinessStatus {
  ok: boolean;
  service: string;
  /** The running commit, where the host says it. */
  commit?: string;
  timestamp: number;
  nodeEnv: string;
  /** Durable cloud copy of the database (Supabase / Postgres), when DATABASE_URL is set. */
  cloudStorage?: {
    enabled: boolean;
    connected: boolean;
    /** The server started without its data (cloud unreachable) and is still trying to get it. */
    restorePending: boolean;
    pendingChanges: number;
    restoredRowsAtBoot: number;
    lastSyncAt: number | null;
    hasError: boolean;
  };
  /** When several servers run at once: which one answered, and what it has (see server/together.ts). */
  together?: { server: string; ready: boolean; classrooms: string[]; home: boolean };
  /** Versions of Lumina's prompts this server runs (see server/prompts/CHANGELOG.md). */
  promptVersions?: Record<string, string>;
  version: string;
  db: {
    ok: boolean;
    dataDir: string;
    roomsCount: number;
    studySpacesCount: number;
    usersCount: number;
  };
  ai: AIProviderStatus & {
    dailyQuotaLimit: number;
    dailyQuotaUsed: number;
    dailyQuotaRemaining: number;
    dailyQuotaResetsAt: number;
    /** Today's AI allowance for the signed-in teacher's school. */
    schoolUsage?: AIUsageStatus;
    /** Sample content may be shown when the AI can't answer (development or demo). */
    demoContent?: boolean;
    /** Prompt-cache use since the server started (Anthropic only). */
    promptCache?: { calls: number; cachedCalls: number; cacheReadTokens: number; cacheWriteTokens: number; uncachedTokens: number };
  };
  auth: {
    requireAuth: boolean;
    sessionSecretConfigured: boolean;
    signedIn: boolean;
  };
  /** Phase 21: live voice numbers (counts and latencies only). */
  realtime?: { sessions: number; toolCalls: number; cancelled: number; reconnects: number; audioUpDropped: number; audioDownDropped: number; latencyP50OfSessions: Record<string, { p50: number; p95: number; n: number }> };
  webrtc: {
    turnConfigured: boolean;
  };
  security: {
    corsMode: 'allowlist' | 'same-origin' | 'dev-open';
    rateLimitPerMin: number;
    aiRateLimitPerMin: number;
    trustProxy: boolean;
  };
}

// Teaching Copilot (AI assistant for teachers & self-study boards)
export type CopilotMode =
  | 'chat'
  | 'explain'
  | 'solve'
  | 'hint'
  | 'examples'
  | 'misconceptions'
  | 'warmup'
  | 'outline';

export type CopilotBlockType = 'heading' | 'text' | 'bullet' | 'step' | 'math' | 'question';

export interface CopilotBlock {
  type: CopilotBlockType;
  /** Plain text; `math` blocks hold KaTeX-compatible LaTeX without $ delimiters. */
  content: string;
  /** The content is lines of a program: they keep their own breaks. */
  code?: 'glossa' | 'python';
}

export interface CopilotSlidePlan {
  title: string;
  bullets: string[];
  formula?: string;
}

export interface CopilotResponse {
  id: string;
  mode: CopilotMode;
  title: string;
  blocks: CopilotBlock[];
  /** Only for `outline`: a ready-to-build slide deck plan. */
  slides?: CopilotSlidePlan[];
  followUps: string[];
  providerUsed: string;
  createdAt: number;
}

export interface CopilotRequest {
  mode: CopilotMode;
  question?: string;
  imageBase64?: string;
  extractedText?: string;
  subject?: string;
  roomTitle?: string;
  audience?: 'teacher' | 'student';
  gradeLevel?: GradeLevel;
  transcriptSnippet?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}

// Sticky-note theme grouping ("cluster" a brainstorm or exit tickets)
export interface ClusterNote {
  id: string;
  text: string;
}

export interface ClusterGroup {
  label: string;
  /** One short sentence describing what the notes in this group have in common. */
  summary: string;
  noteIds: string[];
}

export interface ClusterRequest {
  notes: ClusterNote[];
  /** Preferred number of groups; omitted means "choose a sensible number". */
  groupCount?: number;
  prompt?: string;
  subject?: string;
  roomTitle?: string;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}

export interface ClusterResponse {
  id: string;
  groups: ClusterGroup[];
  /** One-line takeaway for the teacher (what the class focused on, what is missing). */
  insight: string;
  providerUsed: string;
  createdAt: number;
}

// Board → lesson handout
export interface HandoutPageInput {
  title: string;
  /** Typed text and sticky notes on the slide, roughly in reading order. */
  texts: string[];
  /** LaTeX of typeset formulas on the slide. */
  formulas: string[];
}

export interface HandoutRequest {
  pages: HandoutPageInput[];
  /** Optional contact sheet of the slides so handwriting and diagrams can be read. */
  imageBase64?: string;
  includePractice?: boolean;
  focus?: string;
  subject?: string;
  roomTitle?: string;
  gradeLevel?: GradeLevel;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}

export interface HandoutSection {
  heading: string;
  points: string[];
  /** KaTeX-compatible LaTeX without $ delimiters. */
  formulas: string[];
}

export interface HandoutKeyTerm {
  term: string;
  definition: string;
}

export interface HandoutPracticeItem {
  question: string;
  answer: string;
}

export interface LessonHandout {
  id: string;
  title: string;
  overview: string;
  sections: HandoutSection[];
  keyTerms: HandoutKeyTerm[];
  practice: HandoutPracticeItem[];
  takeaways: string[];
  providerUsed: string;
  createdAt: number;
}

// ---------- Live lesson notes ----------

export interface LiveNoteSection {
  id: string;
  heading: string;
  points: string[];
  formulas: string[];
}

export interface LiveNotesDoc {
  title: string;
  sections: LiveNoteSection[];
}

export interface LiveNotesState {
  enabled: boolean;
  doc: LiveNotesDoc;
  /** Board pages that show the notes, in order ("Live notes", "Live notes (2)", ...). */
  pageIds: string[];
  /** True while the AI is turning new speech into notes. */
  writing: boolean;
  updatedAt: number | null;
  providerUsed: string | null;
  lastError: string | null;
  /** Time from the teacher's sentence arriving to the notes being updated, for the last update. */
  lastLatencyMs: number | null;
  /** Timestamp of the newest transcript segment already turned into notes. */
  processedUntil: number;
}

// ---------- Live lesson: voice commands ----------

export type VoiceActionKind =
  | 'rename_slide'
  | 'delete_slide'
  | 'set_background'
  | 'load_template'
  | 'add_shape'
  | 'add_sticky'
  | 'edit_element'
  | 'move_element'
  | 'delete_element'
  | 'resolve_confusion'
  | 'create_poll'
  | 'close_poll'
  | 'qa_pin'
  | 'qa_answered'
  | 'give_chalk'
  | 'take_chalk'
  | 'set_codraw'
  | 'assign_miniboard'
  | 'clear_miniboards'
  | 'set_room_lock'
  | 'set_exam_lock'
  | 'admit_student'
  | 'adjust_timer'
  | 'pause_timer'
  | 'resume_timer'
  | 'make_interactive'
  | 'open_sketch'
  | 'answer'
  | 'set_language'
  | 'next_slide'
  | 'previous_slide'
  | 'go_to_slide'
  | 'new_slide'
  | 'write_on_board'
  | 'write_program'
  | 'write_formula'
  | 'draw_diagram'
  | 'plot'
  | 'visualise'
  | 'write_notes'
  | 'make_quiz'
  | 'group_stickies'
  | 'lesson_handout'
  | 'start_timer'
  | 'stop_timer'
  | 'spotlight_student'
  | 'share_with_class'
  | 'show_notes'
  | 'reveal_answers'
  | 'close'
  | 'undo'
  | 'clear_board'
  | 'pause_listening'
  | 'end_live_lesson'
  | 'confirm'
  | 'cancel'
  // Phase 13
  | 'pick_student'
  | 'raised_hands'
  | 'show_commands'
  | 'make_groups'
  | 'lesson_plan'
  | 'make_table'
  | 'solve_steps'
  | 'highlight_element'
  | 'connect_elements'
  | 'tidy_board'
  | 'duplicate_slide'
  | 'set_pen'
  | 'remember'
  | 'add_note'
  | 'announce'
  // Phase 14
  | 'calculate'
  | 'similar_exercise'
  | 'give_hint'
  | 'message_student'
  | 'clear_signals'
  | 'zoom_view'
  | 'mark_element'
  | 'name_parts'
  // Phase 23: living diagrams
  | 'set_parameter'
  | 'animate_parameter'
  // Phase 15
  | 'convert_units'
  | 'lesson_summary'
  // The laboratory
  | 'open_lab'
  | 'open_book'
  | 'study_function'
  | 'build_simulation'
  | 'run_experiment'
  // The organised whiteboard
  | 'organise'
  | 'cover'
  | 'uncover'
  | 'copy_element'
  | 'move_to_slide'
  | 'chance'
  | 'open_tool'
  | 'redo'
  | 'arrange'
  | 'text_lines'
  | 'sticky_notes'
  | 'split_board'
  | 'move_slide'
  | 'scoreboard'
  | 'instrument'
  | 'none';

export interface VoiceAction {
  kind: VoiceActionKind;
  /** A step of a plan that could not be done (unknown tool, missing detail, over the step limit). */
  failed?: boolean;
  /** go_to_slide: 1-based slide number. */
  slideNumber?: number;
  /** move_to_slide: where to, and whether it also stays here. */
  slide?: 'new' | 'next' | 'previous';
  copy?: boolean;
  /** new_slide: optional title. */
  title?: string;
  /** write_on_board: the exact words to write. write_formula: the formula asked for, in words. */
  text?: string;
  /** write_on_board: the words are a program. write_program: how it is written. */
  code?: 'glossa' | 'python';
  program?: 'algorithm' | 'program' | 'python';
  /** write_formula: the formula as bare KaTeX LaTeX, and a short name for it. */
  latex?: string;
  label?: string;
  /** open_lab: the experiment (`for_unit` = one that belongs to the lesson's unit), and what was said about its settings. */
  lab?: string;
  details?: string;
  /** open_book: class and subject as said, what to bring, and what the server found (text = the unit in the teacher's words). */
  grade?: 'a' | 'b' | 'c';
  subject?: string;
  part?: 'page' | 'notes' | 'both' | 'exercises' | 'close';
  book?: { key: string; title: string; label: string; lesson: LessonChapter; labs: string[]; exercisesAtEnd?: boolean; about?: string };
  /** open_book: the teacher's own words for it, when the place is known by its key. */
  about?: string;
  /** open_book: the place of the book that was tapped or picked. */
  bookKey?: string;
  choices?: Array<{ key: string; label: string; grade: LessonChapter['grade']; subject: string }>;
  /** study_function: what to find, the second formula (area), the ends, where x is or goes, a given slope or point ("0, -1"). The formula is in `expr`. */
  task?: 'study' | 'signs' | 'tangent' | 'area' | 'limit';
  expr2?: string;
  start?: string;
  end?: string;
  at?: string;
  slope?: string;
  through?: string;
  /** write_on_board, write_formula: the item of the slide it stands next to, and on which side. */
  near?: string;
  side?: 'beside' | 'under' | 'over';
  /** move_element: changes places with the item `near`. */
  swap?: boolean;
  /** move_element: a little that way, from where it is. */
  nudge?: 'up' | 'down' | 'left' | 'right';
  /** build_simulation: the checked simulation, as JSON (text holds what the teacher asked for). */
  simulation?: string;
  /** draw_diagram: the laid-out diagram (text holds what the teacher asked for). */
  diagram?: { spec: DiagramSpec; layout: DiagramLayout };
  /** plot: what to put on the graph, take off it, or change (see shared/diagram/plot.ts). */
  functions?: string[];
  points?: string[];
  derivative?: boolean;
  area?: boolean;
  find?: string[];
  remove?: string[];
  /** organise: the layout, its column names, its rows ("cell | cell"), the unit; add = more rows to one that is there (remove takes rows out). */
  layout?: string;
  columns?: string[];
  /** organise: one row or column of the table to colour ("column 2", "row last", "column Βάσεις"). */
  cells?: string;
  rows?: string[];
  unit?: string;
  add?: boolean;
  /** clear_board: refs of what stays, or of the only things to go, and the ids they stand for; arrange: the items to line up. */
  keep?: string[];
  only?: string[];
  elementIds?: string[];
  /** move_slide: where the slide goes; before, after and at need the other slide's number. */
  place?: 'first' | 'last' | 'before' | 'after' | 'at' | 'earlier' | 'later' | 'swap';
  toSlide?: number;
  /** scoreboard: what to do with it, the teams' names, and which team gets (or loses) how many points. */
  /** raised_hands: who speaks next, or hands down. */
  handAct?: 'next' | 'lower';
  scoreAct?: 'start' | 'add' | 'join' | 'leave' | 'rename' | 'reset' | 'stop';
  /** With `teams`: several teams at once, each with its own points. */
  scores?: number[];
  teams?: string[];
  team?: string;
  score?: number;
  /** highlight_element: how (text = only this word of it); none takes marks off again. */
  style?: MarkOf['style'] | 'none';
  /** uncover: the next cover in reading order, or all of them. open_book: the part of the book after this one, or before it. */
  which?: 'next' | 'all' | 'previous';
  /** chance: what is thrown. */
  chance?: 'dice' | 'coin' | 'number' | 'choice';
  times?: number;
  /** open_tool: the tool card; instrument: ruler, protractor or compass, how it is turned and set, and whether it draws. */
  tool?: string;
  /** cover: only the lines after the first. */
  solution?: boolean;
  degrees?: number;
  units?: number;
  draw?: boolean;
  /** text_lines: which line, counted from 1 with −1 the last one (how = what is done, text = the line to add). */
  line?: number;
  /** arrange: how the items are lined up. split_board: columns, rows or grid (count = how many parts, columns = their headings). */
  how?: string;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  fresh?: boolean;
  /** write_notes: how much, and the notes themselves once written. */
  /**
   * 'conclusion' (never from the AI): two or three sentences about the open experiment, written as one text.
   * 'aside' (nor this): what a formula beside a drawing says, in a few lines under it.
   * 'exercise', 'solved' (nor these): exercises about it that its own list does not have; `topic` holds what was asked.
   */
  length?: 'short' | 'full' | 'conclusion' | 'aside' | 'exercise' | 'solved';
  /** `from`: an experiment's own exercise or its solution, worked out by the app and not by the AI. */
  notes?: { title: string; blocks: CopilotBlock[]; from?: 'exercise' | 'solution' | 'ai' };
  /** start_timer: length in seconds; animate_parameter: how long the sweep takes. */
  seconds?: number;
  /** spotlight_student: the name as spoken. */
  studentName?: string;
  /** make_quiz: what the quiz should cover, and how many questions. */
  topic?: string;
  questionCount?: number;
  /** make_quiz: where the quiz goes, when the teacher said so. */
  delivery?: QuizDelivery;
  /** reveal_answers: true = show the answers, false = hide them again. */
  show?: boolean;
  /** none: a short reason shown to the teacher. answer: Lumina's answer. */
  reply?: string;
  /** Board tools: the item the teacher meant, as the AI named it ("#3") and as the server resolved it. */
  target?: string;
  elementId?: string;
  /** Q&A tools: the resolved question. Student tools: the resolved student. */
  questionId?: string;
  studentClientId?: string;
  color?: string;
  size?: 'small' | 'normal' | 'large' | 'bigger' | 'smaller';
  position?: 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
  shape?: ShapeType;
  /** add_shape: a rectangle with equal sides ("a square"). */
  equal?: boolean;
  /** add_shape: which way an arrow points; a line that lies (left, right) or stands (up, down). */
  towards?: 'right' | 'left' | 'up' | 'down';
  stickyColor?: StickyColor;
  background?: BoardBackground;
  templateId?: TemplateId;
  /** create_poll */
  question?: string;
  options?: string[];
  /** set_codraw, set_room_lock, set_exam_lock, admit_student */
  enabled?: boolean;
  language?: LessonLanguage;
  interactive?: 'animation' | 'dashboard';
  /** pick_student: who to choose from. */
  who?: 'anyone' | 'not_answered' | 'lost' | 'quiet' | 'wrong_answer';
  /** pick_student: how many; make_groups: students per group. */
  count?: number;
  /** make_groups: how many groups (instead of count). */
  groupCount?: number;
  /** pick_student, make_groups: filled in by the server from the class list. */
  names?: string[];
  groups?: string[][];
  /** make_groups: difficulty = students with the same difficulty together; mixed = strong and weak together. Without it, at random. */
  by?: 'difficulty' | 'mixed';
  /** lesson_plan: what to do with it. */
  planAct?: 'make' | 'start' | 'next' | 'back' | 'stop';
  /** lesson_plan: how long the lesson is (make), or how many minutes are left until the bell (start). */
  lessonMinutes?: number;
  /** make_table: the function of x, and the x values. */
  expr?: string;
  from?: number;
  to?: number;
  step?: number;
  /** connect_elements: the second item, as the AI named it and as the server resolved it. */
  toTarget?: string;
  toElementId?: string;
  /** set_pen: the teacher's drawing tool. */
  pen?: 'pen' | 'highlighter' | 'eraser' | 'select' | 'text';
  /** calculate: also write it on the board. */
  onBoard?: boolean;
  /** mark_element: the mark put next to the item. */
  mark?: 'tick' | 'cross' | 'question' | 'star';
  /** zoom_view: what to do with the teacher's view (focus needs a target). */
  zoom?: 'in' | 'out' | 'fit' | 'focus';
  /** similar_exercise, give_hint: shown to the teacher only (the answer), never on the board. */
  teacherNote?: string;
  /** set_parameter, animate_parameter: which number on the diagram (a, k, angle, v0, height, g), or which setting of the open experiment. */
  param?: string;
  /** set_parameter on an experiment: the choice to pick (or the text to write), or how to change the number. run_experiment: the button, set-up or question. */
  option?: string;
  change?: LabChange;
  /** run_experiment: what to do with the experiment on the slide. */
  act?: LabAct;
  /** name_parts: what to do with the names on a drawing (text = the part or its number, option = the answer to check). */
  naming?: NamesAct;
  /** convert_units: the number and the two units, as said ("72", "km/h", "m/s"). */
  value?: number;
  fromUnit?: string;
  toUnit?: string;
}

/** What the teacher's screen knows that the server does not. */
export interface VoiceCommandContext {
  /** The recogniser's other guesses at the command, likeliest first. */
  alsoHeard?: string[];
  openArtifactTitle?: string;
  pendingConfirmation?: string;
  /** The last few things Lumina did, newest last, so "make it bigger" has a target. */
  recent?: string[];
  /** Overheard sentences: the last few lesson sentences before this one, oldest first. */
  speech?: string[];
  /** Phase 16: what the teacher has selected on the open slide, so "this" has a target. */
  selectedIds?: string[];
  /** The item Lumina last added or changed, when nothing newer was put on the slide: "it" in "make it red". */
  touchedId?: string;
  /** The experiment open on the slide: its settings, buttons and results. */
  lab?: LabVoice;
  /** A tap instead of words: this place of the school book (else the lesson's), and what to bring of it. */
  book?: { key?: string; part: 'page' | 'notes' | 'both' | 'exercises'; length?: 'short' | 'full'; about?: string };
}

export interface VoiceCommandResult {
  id: string;
  heard: string;
  /** The first (often only) step. */
  action: VoiceAction;
  /** Every step, in order, when the sentence asked for more than one thing. */
  steps?: VoiceAction[];
  /** A short line from Lumina about the whole plan. */
  say?: string;
  /** rules = matched instantly without AI; ai = model picked it; offline = no AI key and no rule matched. */
  source: 'rules' | 'ai' | 'offline';
  latencyMs: number;
  providerUsed: string | null;
  error?: string;
  /** Planned from the preview while the teacher was still speaking (latencyMs counts from the final words). */
  early?: boolean;
  /** Heard without Lumina's name: who the AI thinks it was for, and how sure (0–1). */
  addressee?: { for: 'lumina' | 'student' | 'class' | 'self'; sure: number };
  /** Follow-along: a formula or graph Lumina offers to place (never placed by itself). */
  offer?: VoiceAction;
  /** What Lumina looked up before deciding (read-only tools), e.g. ["quiz_results"]. */
  looked?: string[];
  /** The slide the plan was made for, so a plan that arrives after the teacher moved on is not run on another slide. */
  pageId?: string;
  /** The command was cancelled (by the teacher, or because it took too long); nothing was planned. */
  cancelled?: boolean;
}

/** Where a spoken quick test goes: the teacher's (projected) screen, or every student's device. */
export type QuizDelivery = 'screen' | 'devices';

export interface QuickTestResult {
  id: string;
  delivery: QuizDelivery;
  artifactId?: string;
  title?: string;
  questionCount?: number;
  providerUsed?: string;
  latencyMs: number;
  error?: string;
}
