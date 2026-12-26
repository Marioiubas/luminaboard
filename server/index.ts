import { sanitizeLessonChapter } from '../shared/books';
import { isLab, sanitizeSyncState } from '../shared/lab/widget';
import { realtimeHealth } from './ai/liveSession';
import 'dotenv/config';
import { anthropicCacheStats } from './ai/anthropicClient';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AIGenerateRequest,
  AIProviderMode,
  AssessmentMode,
  BoardBackground,
  BoardPage,
  ClusterRequest,
  CopilotRequest,
  CourseLink,
  CourseProfile,
  HomeworkAssignment,
  DifficultyLevel,
  ExplainStyle,
  HandoutPageInput,
  HandoutRequest,
  HomeworkSubmission,
  PinnedWidget,
  QuestionBankItem,
  RoomState,
  SessionMode,
  StudyFlashcard,
  StudyGap,
  StudyImportedNote,
  StudySpace,
  SupportedLanguage,
  SystemReadinessStatus,
  TemplateId,
  TutorMessage,
} from '../shared/types';
import {
  attachAuthUser,
  canMutateOwnedResource,
  getViewerScope,
  isRequireAuthEnabled,
  isSessionSecretConfigured,
  registerAuthRoutes,
  requireAuthIfEnabled,
} from './auth';
import { startDevEnvWatcher } from './envWatcher';
import { answerRequestErrors, forwardAsyncErrors, refuseUnreadableFields } from './requestErrors';
import {
  aiRateLimiter,
  authRateLimiter,
  createCorsMiddleware,
  generalApiRateLimiter,
  shareCounts,
  getClientAiQuotaStatus,
  getClientIp,
  setAIContextResolver,
  getCorsMode,
  getRateLimitConfig,
  getRtcConfig,
  type RequestWithAuth,
  securityHeadersMiddleware,
} from './security';
import { generateAIArtifact, getEnvAIStatus } from './ai/aiService';
import { failAI } from './ai/failure';
import { AIKeyRejectedError, checkSiteKey, testAnthropicConnection } from './ai/anthropicClient';
import { writeFormula } from './ai/formulaEngine';
import { drawDiagram, layoutSpec } from './ai/diagramEngine';
import { writeSimulation } from './ai/simulationEngine';
import { judgeGlossa } from './lab/glossaJudge';
import { classExams, photos, questionGate, reviewStore, movePapers } from './exam/store';
import { PHOTO_LIMITS } from '../shared/photos';
import { Receipts, receiptRoutes, SAFE_WITHIN } from './receipts';
import { proposeGroups } from './groups';
import { tutorRoutes } from './exam/tutorRoutes';
import { checkRoutes } from './exam/checks';
import { examRoutes } from './exam/routes';
import { approvedIn, readByTeachers, reviewRoutes } from './exam/reviewRoutes';
import { lessonRoutes } from './lessons/routes';
import { pilotRoutes } from './pilot/routes';
import { PilotStore } from './pilot/store';
import { beautifyBoardSelection } from './ai/beautifierEngine';
import { clusterStickyNotes } from './ai/clusterEngine';
import { COPILOT_MODES, runTeachingCopilot } from './ai/copilotEngine';
import { testGeminiConnection } from './ai/geminiClient';
import { generateLessonHandout } from './ai/handoutEngine';
import { analyzeClassroomAudioAndState, buildEndOfClassDigest } from './ai/listenerEngine';
import {
  buildAnkiTsv,
  buildGradebookCsv,
  generateSessionRecapAndHomework,
  gradeHomeworkSubmission,
  teacherMarkAnswer,
} from './ai/recapEngine';
import { buildSmartLessonFromSource, fetchSourceFromUrl } from './ai/sourceImporter';
import {
  explainStudyConcept,
  extractLessonBundleForStudy,
  generateStudyAssessment,
  generateStudyFlashcards,
  generateStudyVisualization,
  gradeHandwrittenSteps,
  gradeStudyAssessment,
  pullCourseAndLessonExercises,
} from './ai/studyLabEngine';
import { LANGUAGE_LABELS, translateClassroomIntelligence } from './ai/translatorEngine';
import { askSocraticTutor } from './ai/tutorEngine';
import { cloudSync, luminaDb, studentStore, togetherId } from './db';
import { SEEN_WITHIN_MS } from './cloudSync';
import { Gateway, type Marked } from './gateway';
import { SharedCounts } from './sharedCounts';
import { HOME, roomKey, Together } from './together';
import { libraryKey, libraryRoutes } from './library';
import { library } from './libraryStore';
import { isStudentId, memberScope, Roster, studentIdFor } from './students';
import { mailConfigured } from './mailer';
import { roomManager } from './roomManager';
import { TEMPLATE_CATALOG } from './templates';
import { localizeCatalog } from './templatesEl';
import { PROMPT_VERSIONS } from './prompts';
import {
  AIRunContext,
  setAIUserLookup,
  setAIUsageStore,
  contextForRequest,
  demoContentAllowed,
  flushAIUsage,
  getAIUsage,
  runWithAIContext,
  schoolForUser,
  setAIOrgLookup,
} from './aiContext';
import { OrgError, OrgStore } from './orgs';
import { can as orgCan, type OrgOverview } from '../shared/orgPermissions';
import { retentionDue } from './retention';
import { buildExitTicket } from './exitTicket';
import { buildMoodleXml } from './lmsExport';
import {
  addMemory,
  clearMemory,
  deleteMemory,
  getTeacherPrefs,
  listMemory,
  memoryAvailableFor,
  MEMORY_LIMITS,
  misconceptionsFromQuizzes,
  rememberLesson,
  saveTeacherPrefs,
  setMemoryStore,
} from './schoolMemory';
import { learnFromLesson } from './ai/lessonMemoryEngine';
import type { RememberLessonResult, SchoolMemoryKind, SchoolMemoryResponse } from '../shared/types';
import { normalizeLessonLanguage } from '../shared/types';
import { requestLanguage, translateResponses } from './i18n';
import { attachWebSocketServer, disconnectClientsForRestart, STILL_LOADING } from './wsHandler';
import { classLearningReport, courseRoster, studySpacePlan } from './learningReport';
import { closedTo, homeworkToCopy, lessonToCopy } from './lessonCopy';
import { intelligenceForStudents } from './studentView';
import { homeworkForStudent, isRoomTeacher, mayManageRoom, newShareToken, ownsRoom, sameSecret, shareTokenFrom } from './access';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

startDevEnvWatcher();

const app = express();
app.disable('x-powered-by');
const trustProxyEnabled =
  process.env.TRUST_PROXY?.trim().toLowerCase() === 'true' || process.env.NODE_ENV === 'production';
if (trustProxyEnabled) {
  app.set('trust proxy', 1);
}
forwardAsyncErrors(app);
app.use(securityHeadersMiddleware);
app.use(createCorsMiddleware());
// A refused website gets a plain answer and one log line, not a stack trace for every request.
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!(err instanceof Error) || !/not allowed by CORS/.test(err.message)) return next(err);
  console.warn(`[cors] refused ${req.method} ${req.path}: ${err.message.slice(0, 200)}`);
  res.status(403).json({ error: 'This website may not use this server.' });
});
// Before the body is read, so that a body that can't be read is answered in the reader's language too.
app.use(translateResponses);
// Several servers: the one that has what this is about does not answer, or we are only starting.
app.use('/api', (req, res, next) => {
  if (!(req as Marked).nobodyHere) return next();
  res.status(503).setHeader('Retry-After', '2').json({ error: 'The server is changing over. Try again in a moment.' });
});
app.use(express.json({ limit: '15mb' }));
app.use('/api', refuseUnreadableFields);
app.use('/api', attachAuthUser);
app.use('/api', generalApiRateLimiter);

/** Whose school an AI request counts against: the signed-in teacher, else the classroom's owner. */
/** The class a student's request says it is from: the lesson's code, or homework that is shared with them. */
function classOf(req: express.Request): string | null {
  const { room, homework } = (req.body || {}) as { room?: unknown; homework?: unknown };
  if (typeof room === 'string' && room) return room.trim().toUpperCase();
  const h = typeof homework === 'string' && homework ? luminaDb.getHomework(homework) : undefined;
  return h?.shareToken && sameSecret(shareTokenFrom(req), h.shareToken) ? h.roomCode : null;
}

function resolveAIContext(req: express.Request): AIRunContext {
  const body = (req.body || {}) as { roomCode?: unknown };
  const code =
    (typeof req.params?.code === 'string' && req.params.code) ||
    (typeof body.roomCode === 'string' && body.roomCode) ||
    '';
  const room = code ? roomManager.getRoom(code.trim().toUpperCase()) : undefined;
  if (!room) {
    // A student's tutor in a lesson, or a photo for homework: their class pays. The language stays the student's.
    const of = classOf(req);
    const ownerUserId = of && roomManager.getOwnerUserId(of);
    if (of && ownerUserId) return contextForRequest(req, getClientIp(req), { code: of, ownerUserId, demo: roomManager.getRoom(of)?.demo });
  }
  return contextForRequest(
    req,
    getClientIp(req),
    room
      ? {
          code: room.code,
          ownerUserId: roomManager.getOwnerUserId(room.code),
          demo: room.demo,
          memoryHint: [room.title, room.subject].filter(Boolean).join(' — '),
          language: room.language,
          lesson: room.lesson,
        }
      : undefined
  );
}
/** The first page of a new study board, in English and in Greek. */
const STUDY_PAGE_TITLES = ['Study Scratchpad', 'Πρόχειρο'];
/** Practice in a study space keeps to the chapter it was made for. */
function withStudyLesson(req: express.Request, ctx: AIRunContext): AIRunContext {
  const id = /^\/api\/study-spaces\/([^/]+)\//.exec(req.path)?.[1];
  return id && !ctx.lesson ? { ...ctx, lesson: luminaDb.getStudySpace(id)?.lesson } : ctx;
}
setAIContextResolver((req) => withStudyLesson(req, resolveAIContext(req)));
setAIUserLookup((id) => luminaDb.findUserById(id));
// Phase 25: school organizations (owner / admin / teacher), joined with an invite code.
const orgStore = new OrgStore(luminaDb.rawHandle(), (id) => luminaDb.findUserById(id));
setAIOrgLookup((userId) => {
  const m = orgStore.membershipFor(userId);
  return m ? { id: m.org.id, name: m.org.name, sharedMemory: m.org.settings.sharedMemory } : null;
});
// School memory and the daily AI allowance live in the database, which is copied to the cloud.
setAIUsageStore({
  load: (day) => luminaDb.loadAIUsage(day, togetherId),
  save: (day, used) => luminaDb.saveAIUsage(day, used, togetherId),
  others: (day, school) => (togetherId ? luminaDb.aiUsageElsewhere(day, school, togetherId) : 0),
});
setMemoryStore({
  list: (key) => luminaDb.listSchoolMemory(key),
  insert: (row) => luminaDb.insertSchoolMemory(row),
  remove: (key, ids) => luminaDb.deleteSchoolMemory(key, ids),
  getPrefs: (id) => luminaDb.getTeacherPrefs(id),
  savePrefs: (id, prefs) => luminaDb.saveTeacherPrefs(id, prefs),
});
registerAuthRoutes(app, authRateLimiter);

function paramStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] || '' : val || '';
}

function getLanIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

/** Several servers at once: each classroom has one of them (server/together.ts). Null: this is the only one. */
const roomOf = (key: string): string | null => (key.startsWith(roomKey('')) ? key.slice(roomKey('').length) : null);
const askCloud = cloudSync.direct;
const together =
  togetherId && askCloud
    ? new Together(askCloud, {
        id: togetherId,
        address: process.env.SERVER_ADDRESS?.trim() || `${getLanIPv4Addresses()[0] ?? '127.0.0.1'}:${PORT}`,
        arrive: async (key) => {
          const code = roomOf(key);
          await (code ? cloudSync.takeRoom(code) : cloudSync.caughtUp());
        },
        close: (key) => { if (roomOf(key)) sendAway(roomOf(key)!); },
        lost: (key) => { if (roomOf(key)) roomManager.letGo(roomOf(key)!); },
        idle: (key) => !inUse(roomOf(key)!),
        settle: async (key) => {
          const code = roomOf(key);
          if (code && (await roomManager.whenSaved(code, true)) === 'failed') throw new Error(`${code} could not be saved`);
          if (!(await cloudSync.whenUploaded(8000))) throw new Error(`${key} could not be uploaded`);
        },
      })
    : null;
if (together && askCloud) {
  shareCounts(new SharedCounts(askCloud, () => together.secret));
  cloudSync.keeps = (code) => together.holds(roomKey(code));
  cloudSync.onTaken = (code) => together.taken(roomKey(code));
}

/**
 * While the saved data is still on its way (the cloud was unreachable at startup), "wrong password"
 * and "classroom not found" would be false: say the server is still loading instead.
 */
app.use('/api', (_req, res, next) => {
  if (cloudSync.restorePending) {
    const json = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (cloudSync.restorePending && (res.statusCode === 401 || res.statusCode === 404)) {
        res.status(503).setHeader('Retry-After', '20');
        return json({ error: STILL_LOADING });
      }
      return json(body);
    }) as typeof res.json;
  }
  next();
});
cloudSync.onRowsRestored((rows) => {
  const codes = rows.filter((r) => r.table === 'rooms' && !r.gone).map((r) => String(r.pk[0]));
  if (codes.length) roomManager.reloadRooms(codes);
  for (const r of rows) if (r.table === 'rooms' && r.gone) roomManager.letGo(String(r.pk[0]), true);
});

app.get('/api/health', (req, res) => {
  const dbStats = luminaDb.getHealthStats();
  const aiStatus = getEnvAIStatus();
  const quota = getClientAiQuotaStatus(req as RequestWithAuth);
  const rtc = getRtcConfig();
  const limits = getRateLimitConfig();
  const authReq = req as RequestWithAuth;

  const sync = cloudSync.getStatus();
  const payload: SystemReadinessStatus = {
    ok: dbStats.ok,
    service: 'luminaboard',
    // Which version is running, to confirm a deploy.
    commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7),
    timestamp: Date.now(),
    nodeEnv: process.env.NODE_ENV || 'development',
    cloudStorage: {
      enabled: sync.enabled,
      connected: sync.connected,
      restorePending: sync.restorePending,
      pendingChanges: sync.pendingChanges,
      restoredRowsAtBoot: sync.hydratedRows,
      lastSyncAt: sync.lastPushAt,
      hasError: Boolean(sync.lastError),
    },
    ...(together ? { together: { server: together.id, ready: Boolean(gateway?.ready), classrooms: together.keys().filter((k) => k !== HOME).map((k) => k.slice(roomKey('').length)), home: together.holds(HOME) } } : {}),
    version: '1.0.0',
    promptVersions: PROMPT_VERSIONS,
    db: dbStats,
    ai: {
      ...aiStatus,
      dailyQuotaLimit: quota.limit,
      dailyQuotaUsed: quota.used,
      dailyQuotaRemaining: quota.remaining,
      dailyQuotaResetsAt: quota.resetsAt,
      schoolUsage: getAIUsage(resolveAIContext(req).schoolKey, resolveAIContext(req).schoolLabel),
      demoContent: demoContentAllowed(),
      promptCache: { ...anthropicCacheStats },
    },
    auth: {
      requireAuth: isRequireAuthEnabled(),
      sessionSecretConfigured: isSessionSecretConfigured(),
      signedIn: Boolean(authReq.authUser),
    },
    webrtc: {
      turnConfigured: rtc.turnConfigured,
    },
    // Phase 21: live voice numbers (counts and latencies only).
    realtime: realtimeHealth(),
    security: {
      corsMode: getCorsMode(),
      rateLimitPerMin: limits.apiRateLimitPerMin,
      aiRateLimitPerMin: limits.aiRateLimitPerMin,
      trustProxy: trustProxyEnabled,
    },
  };
  res.status(dbStats.ok ? 200 : 503).json(payload);
});

app.get('/api/rtc/config', (_req, res) => {
  res.json(getRtcConfig());
});

app.get('/api/ai/usage', (req, res) => {
  const ctx = resolveAIContext(req);
  res.json({ ...getClientAiQuotaStatus(req as RequestWithAuth), school: getAIUsage(ctx.schoolKey, ctx.schoolLabel) });
});

/** The browser reports errors it caught so they show up in the server logs. */
app.post('/api/client-errors', (req, res) => {
  const body = (req.body || {}) as { message?: unknown; source?: unknown; stack?: unknown; url?: unknown };
  const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').slice(0, n) : '');
  const message = clip(body.message, 300);
  if (message) {
    console.warn(`[client-error] ${clip(body.source, 40) || 'window'}: ${message} @ ${clip(body.url, 120)} ${clip(body.stack, 600)}`);
  }
  res.status(204).end();
});

app.get('/api/server-info', (_req, res) => {
  const ips = getLanIPv4Addresses();
  res.json({
    port: PORT,
    lanIps: ips,
    primaryLanIp: ips[0] || null,
  });
});

app.get('/api/ai/status', (_req, res) => {
  res.json(getEnvAIStatus());
});

// Without a key of their own the server's key is used, so this needs an account and the AI limit.
app.post('/api/ai/test', requireAuthIfEnabled, aiRateLimiter, async (req, res) => {
  const body = (req.body || {}) as { provider?: unknown; apiKey?: unknown; model?: unknown };
  const { provider } = body;
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey : undefined;
  const model = typeof body.model === 'string' ? body.model : undefined;
  const envStatus = getEnvAIStatus();

  if (provider === 'gemini') {
    const key = apiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
    if (!key) {
      res.status(400).json({ ok: false, message: 'There is no Gemini key to try.' });
      return;
    }
    const result = await testGeminiConnection(key, model?.trim() || envStatus.defaultGeminiModel);
    res.status(result.ok ? 200 : 400).json(result);
    return;
  }

  if (provider === 'anthropic') {
    const key = apiKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim() || '';
    if (!key) {
      res.status(400).json({ ok: false, message: 'There is no Anthropic key to try.' });
      return;
    }
    const result = await testAnthropicConnection(key, model?.trim() || envStatus.defaultAnthropicModel);
    res.status(result.ok ? 200 : 400).json(result);
    return;
  }

  res.status(400).json({ ok: false, message: 'Invalid provider. Use "gemini" or "anthropic".' });
});

app.post('/api/ai/generate', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as AIGenerateRequest;
    if (!body.action || !['quiz', 'dashboard', 'animation', 'notes'].includes(body.action)) {
      res.status(400).json({ error: 'Invalid or missing AI action.' });
      return;
    }
    const artifact = await generateAIArtifact(body);
    res.json({ artifact });
  } catch (err) {
    failAI(res, 'artifact', err, 'Lumina couldn’t make it. Try again.');
  }
});

/** Diagram window and voice: a description (or a change to the current diagram) → a laid-out diagram. */
app.post('/api/ai/diagram', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as { request?: unknown; subject?: unknown; previous?: unknown };
    const request = typeof body.request === 'string' ? body.request : '';
    if (!request.trim()) return res.status(400).json({ error: 'Describe the diagram you want.' });
    const result = await drawDiagram({
      request,
      subject: typeof body.subject === 'string' ? body.subject.slice(0, 80) : undefined,
      previous: body.previous,
    });
    res.json(result);
  } catch (err) {
    failAI(res, 'diagram', err, 'Couldn’t draw the diagram.');
  }
});

/** The laboratory's studio: a phenomenon in words → a checked simulation, or why there is none. */
app.post('/api/ai/simulation', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as { request?: unknown; previous?: unknown };
    const request = typeof body.request === 'string' ? body.request : '';
    if (!request.trim()) return res.status(400).json({ error: 'Describe what you want to simulate.' });
    const { spec, reply } = await writeSimulation({ request, previous: body.previous });
    res.json({ spec, reply });
  } catch (err) {
    failAI(res, 'simulation', err, 'Couldn’t build the simulation.');
  }
});

/** Marks a program in ΓΛΩΣΣΑ on values the student does not see. Runs nothing but our interpreter. */
app.post('/api/lab/glossa/check', (req, res) => {
  const body = (req.body || {}) as { task?: unknown; code?: unknown };
  if (typeof body.task !== 'string' || typeof body.code !== 'string' || body.code.length > 5000) return res.status(400).json({ error: 'There is no program to check.' });
  const mark = judgeGlossa(body.task, body.code);
  if (!mark) return res.status(404).json({ error: 'This exercise doesn’t exist.' });
  res.json(mark);
});

libraryRoutes(app, {
  library,
  ownerOf: (req) => {
    const code = typeof req.query.room === 'string' ? req.query.room : '';
    if (code) return isRoomTeacher(req, code) ? libraryKey(code, roomManager.getOwnerUserId(code)) : null;
    const user = (req as RequestWithAuth).authUser;
    return user && user.role !== 'student' ? `user:${user.id}` : null;
  },
  aiLimit: aiRateLimiter,
});
const receipts = new Receipts({ whenUploaded: (ms) => cloudSync.whenUploaded(ms), latest: (table, ...pk) => cloudSync.latest(table, ...pk), takingOver: () => cloudSync.takingOver() }, luminaDb.rawHandle(), togetherId ?? undefined);
receiptRoutes(app, receipts);
movePapers();
reviewRoutes(app, { store: reviewStore, sameSecret, shareTokenFrom, receipts });
pilotRoutes(app, { store: new PilotStore(luminaDb.rawHandle()), receipts, isRoomTeacher });
lessonRoutes(app, { isRoomTeacher, approved: (subjectId) => approvedIn(reviewStore, subjectId), begun: () => reviewStore.subjectsRead() });
examRoutes(app, {
  store: classExams,
  photos,
  read: (subjectId) => readByTeachers(reviewStore, subjectId),
  begun: () => reviewStore.subjectsRead(),
  isRoomTeacher,
  sameSecret,
  shareTokenFrom,
  studentIdFor,
  gate: questionGate,
  aiLimit: aiRateLimiter,
  seen: (code, studentId, name) => {
    const room = roomManager.getRoom(code);
    if (room) studentStore.seen(memberScope(room), studentId, name);
  },
});
checkRoutes(app, {
  store: classExams,
  gate: questionGate,
  isRoomTeacher,
  course: (code) => {
    const room = roomManager.getRoom(code);
    return room ? { rooms: roomManager.listCourseRooms(room.code), roster: courseRoster(room) } : null;
  },
});
tutorRoutes(app, {
  gate: questionGate,
  aiLimit: aiRateLimiter,
  passages: (code, about) => {
    const room = roomManager.getRoom(code);
    return room ? library.search(libraryKey(room.code, roomManager.getOwnerUserId(room.code)), about, { students: true, limit: 2 }) : [];
  },
});

/** Lays out a diagram description without AI (ready-made diagrams, edits, tests). */
app.post('/api/diagram/layout', (req, res) => {
  const body = (req.body || {}) as { spec?: unknown; lang?: unknown };
  const out = layoutSpec(body.spec, body.lang === 'en' ? 'en' : 'el');
  if (!out) return res.status(400).json({ error: 'That diagram description isn’t valid.' });
  res.json(out);
});

/** Formula editor: a description or spoken math → LaTeX for the board. */
app.post('/api/ai/formula', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as { request?: unknown; subject?: unknown; roomCode?: unknown };
    const request = typeof body.request === 'string' ? body.request : '';
    if (!request.trim()) return res.status(400).json({ error: 'Describe the formula you want.' });
    const result = await writeFormula({ request, subject: typeof body.subject === 'string' ? body.subject.slice(0, 80) : undefined });
    res.json(result);
  } catch (err) {
    failAI(res, 'formula', err, 'Couldn’t write the formula.');
  }
});

app.post('/api/ai/beautify', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      imageBase64?: string;
      extractedText?: string;
      prompt?: string;
      subject?: string;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };
    const result = await beautifyBoardSelection(body);
    res.json(result);
  } catch (err) {
    failAI(res, 'handwriting', err, 'The handwriting couldn’t be tidied. Try again.');
  }
});

app.post('/api/ai/listen-analyze', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      roomCode?: string;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };
    const code = body.roomCode?.trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'roomCode is required.' });
      return;
    }
    const room = roomManager.getRoom(code);
    if (!room) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    if (!isRoomTeacher(req, code)) {
      res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
      return;
    }
    const intelligence = await analyzeClassroomAudioAndState({
      room,
      quizResults: roomManager.getAllQuizResults(code),
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    roomManager.updateIntelligence(code, intelligence);
    res.json({ intelligence });
  } catch (err) {
    failAI(res, 'class picture', err, 'Lumina couldn’t look at how the class is doing. Try again.');
  }
});

app.post('/api/ai/tutor', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      roomCode?: string;
      question?: string;
      imageBase64?: string;
      extractedText?: string;
      language?: SupportedLanguage;
      history?: TutorMessage[];
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };
    if (!body.question?.trim()) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }
    const room = body.roomCode ? roomManager.getRoom(body.roomCode) : undefined;
    const result = await askSocraticTutor({
      question: body.question.trim(),
      imageBase64: body.imageBase64,
      extractedText: body.extractedText,
      language: body.language,
      room,
      passages: room ? library.search(libraryKey(room.code, roomManager.getOwnerUserId(room.code)), `${body.question} ${body.extractedText ?? ''}`, { students: true, limit: 3 }) : [],
      history: body.history,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json(result);
  } catch (err) {
    failAI(res, 'class tutor', err, 'Lumina didn’t answer. Try again in a while.');
  }
});

app.post('/api/ai/copilot', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as Partial<CopilotRequest>;
    const mode = body.mode;
    if (!mode || !COPILOT_MODES.includes(mode)) {
      res.status(400).json({ error: 'Invalid or missing copilot mode.' });
      return;
    }
    const question = typeof body.question === 'string' ? body.question.slice(0, 2000) : undefined;
    if (mode === 'chat' && !question?.trim()) {
      res.status(400).json({ error: 'Type a question for the Copilot.' });
      return;
    }
    const history = Array.isArray(body.history)
      ? body.history
          .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
          .slice(-8)
          .map((h) => ({ role: h.role, text: h.text.slice(0, 1500) }))
      : undefined;
    const response = await runTeachingCopilot({
      mode,
      question,
      imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
      extractedText: typeof body.extractedText === 'string' ? body.extractedText.slice(0, 4000) : undefined,
      subject: typeof body.subject === 'string' ? body.subject.slice(0, 120) : undefined,
      roomTitle: typeof body.roomTitle === 'string' ? body.roomTitle.slice(0, 160) : undefined,
      audience: body.audience === 'student' ? 'student' : 'teacher',
      gradeLevel:
        body.gradeLevel && ['middle', 'high_ap', 'university', 'all'].includes(body.gradeLevel)
          ? body.gradeLevel
          : undefined,
      transcriptSnippet:
        typeof body.transcriptSnippet === 'string' ? body.transcriptSnippet.slice(0, 2000) : undefined,
      history,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json({ response });
  } catch (err) {
    failAI(res, 'copilot', err, 'Lumina didn’t answer. Try again in a while.');
  }
});

const asTrimmedString = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

app.post('/api/ai/cluster', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as Partial<ClusterRequest>;
    const seen = new Set<string>();
    const notes = (Array.isArray(body.notes) ? body.notes : [])
      .filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string')
      .map((n) => ({ id: n.id.slice(0, 80), text: n.text.replace(/\s+/g, ' ').trim().slice(0, 400) }))
      .filter((n) => n.text && !seen.has(n.id) && seen.add(n.id))
      .slice(0, 80);
    if (notes.length < 3) {
      res.status(400).json({ error: 'Add at least 3 sticky notes with text to group them.' });
      return;
    }
    const groupCount =
      typeof body.groupCount === 'number' && Number.isInteger(body.groupCount) && body.groupCount >= 2 && body.groupCount <= 8
        ? body.groupCount
        : undefined;
    const response = await clusterStickyNotes({
      notes,
      groupCount,
      prompt: asTrimmedString(body.prompt, 300),
      subject: asTrimmedString(body.subject, 120),
      roomTitle: asTrimmedString(body.roomTitle, 160),
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json({ response });
  } catch (err) {
    failAI(res, 'sticky notes', err, 'The notes couldn’t be grouped. Try again.');
  }
});

app.post('/api/ai/handout', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as Partial<HandoutRequest>;
    const pages: HandoutPageInput[] = (Array.isArray(body.pages) ? body.pages : [])
      .filter((p) => p && typeof p === 'object')
      .slice(0, 30)
      .map((p, i) => ({
        title: asTrimmedString(p.title, 120) || `Slide ${i + 1}`,
        texts: (Array.isArray(p.texts) ? p.texts : [])
          .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
          .slice(0, 60)
          .map((t) => t.trim().slice(0, 600)),
        formulas: (Array.isArray(p.formulas) ? p.formulas : [])
          .filter((f): f is string => typeof f === 'string' && Boolean(f.trim()))
          .slice(0, 30)
          .map((f) => f.trim().slice(0, 400)),
      }));
    const imageBase64 =
      typeof body.imageBase64 === 'string' && body.imageBase64.startsWith('data:image/') ? body.imageBase64 : undefined;
    if (!pages.some((p) => p.texts.length || p.formulas.length) && !(pages.length && imageBase64)) {
      res.status(400).json({ error: 'There are no slides to build a handout from.' });
      return;
    }
    const handout = await generateLessonHandout({
      pages,
      imageBase64,
      includePractice: body.includePractice !== false,
      focus: asTrimmedString(body.focus, 300),
      subject: asTrimmedString(body.subject, 120),
      roomTitle: asTrimmedString(body.roomTitle, 160),
      gradeLevel:
        body.gradeLevel && ['middle', 'high_ap', 'university', 'all'].includes(body.gradeLevel)
          ? body.gradeLevel
          : undefined,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json({ handout });
  } catch (err) {
    failAI(res, 'handout', err, 'The handout couldn’t be made. Try again.');
  }
});

// Rooms & Persistent Archive endpoints
app.get('/api/templates', (req, res) => {
  res.json({ templates: localizeCatalog(TEMPLATE_CATALOG, requestLanguage(req)) });
});

app.get('/api/rooms', requireAuthIfEnabled, (req, res) => {
  const rooms = roomManager.listRoomSummaries(getViewerScope(req));
  res.json({ rooms, topConfusingTopics: roomManager.getTopConfusingTopics(rooms.map((r) => r.code), 8) });
});

app.post('/api/rooms', requireAuthIfEnabled, (req, res) => {
  const {
    title,
    subject,
    templateId,
    sessionMode,
    courseId,
    locked,
    coDrawEnabled,
    background,
    demo,
    language,
    lesson,
    lab,
    labState,
  } = (req.body || {}) as {
    lesson?: unknown;
    lab?: unknown;
    labState?: unknown;
    demo?: boolean;
    language?: string;
    title?: string;
    subject?: string;
    templateId?: TemplateId;
    sessionMode?: SessionMode;
    courseId?: string | null;
    locked?: boolean;
    coDrawEnabled?: boolean;
    background?: BoardBackground;
  };
  const authReq = req as RequestWithAuth;
  // A lesson of a course knows its students' names and takes over its permanent link: only for whoever has the course.
  const course = typeof courseId === 'string' && courseId ? luminaDb.getCourseById(courseId) : undefined;
  if (course && !canMutateOwnedResource(course.ownerUserId ?? null, authReq.authUser || null)) {
    res.status(403).json({ error: 'This course belongs to another teacher.' });
    return;
  }
  const { room, teacherToken } = roomManager.createRoom({
    title: typeof title === 'string' ? title.slice(0, 200) : undefined,
    subject: typeof subject === 'string' ? subject.slice(0, 120) : undefined,
    templateId,
    sessionMode: SESSION_MODES.includes(sessionMode as SessionMode) ? sessionMode : undefined,
    courseId: course?.id ?? null,
    locked,
    coDrawEnabled,
    background,
    ownerUserId: authReq.authUser?.id || null,
    demo: demo === true,
    language: normalizeLessonLanguage(language) ?? normalizeLessonLanguage(req.get('x-lumina-lang')),
    lesson: sanitizeLessonChapter(lesson),
    lab: isLab(lab) ? { id: lab, state: sanitizeSyncState(labState) } : undefined,
  });
  res.status(201).json({ room, teacherToken });
});

app.post('/api/rooms/:code/duplicate', requireAuthIfEnabled, (req, res) => {
  const code = paramStr(req.params.code);
  const existing = roomManager.getRoom(code);
  if (!existing) {
    res.status(404).json({ error: 'Source classroom not found.' });
    return;
  }
  const authReq = req as RequestWithAuth;
  if (!mayManageRoom(req, code)) {
    res.status(403).json({ error: 'Not authorized to duplicate this private classroom.' });
    return;
  }
  const dup = roomManager.duplicateRoom(code, authReq.authUser?.id || null);
  if (!dup) {
    res.status(404).json({ error: 'Source classroom not found.' });
    return;
  }
  res.status(201).json(dup);
});

app.delete('/api/rooms/:code', requireAuthIfEnabled, async (req, res) => {
  const code = paramStr(req.params.code);
  const existing = roomManager.getRoom(code);
  if (!existing) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  if (!mayManageRoom(req, code)) {
    res.status(403).json({ error: 'Not authorized to delete this classroom.' });
    return;
  }
  await photos().dropOwners(await classExams.paperIds([code.trim().toUpperCase()]));
  await classExams.removeRooms([code.trim().toUpperCase()]);
  roomManager.deleteRoom(code);
  library.removeOwners([libraryKey(code, null)]);
  res.json({ ok: true });
});

app.get('/api/rooms/:code', (req, res) => {
  const room = roomManager.getRoom(req.params.code);
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  res.json({
    code: room.code,
    title: room.title,
    subject: room.subject,
    language: room.language,
    teacherConnected: room.teacherConnected,
    studentCount: room.students.filter((s) => s.online).length,
  });
});

app.get('/api/rooms/:code/digest', (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  if (!isRoomTeacher(req, room.code)) {
    res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
    return;
  }
  const digest = buildEndOfClassDigest(room, roomManager.getAllQuizResults(room.code));
  res.json({ digest });
});

// Phase 24: what each student has mastered across this course's lessons, and what to teach next.
app.get('/api/rooms/:code/learning', async (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  if (!isRoomTeacher(req, room.code)) {
    res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
    return;
  }
  res.json({ report: await classLearningReport(room.code) });
});

// Phase 34: groups of the students who are here, from what each finds hard.
app.get('/api/rooms/:code/groups/draft', async (req, res) => {
  const code = paramStr(req.params.code).trim().toUpperCase();
  if (!isRoomTeacher(req, code)) {
    res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
    return;
  }
  const count = Number(req.query.count);
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined);
  const draft = await proposeGroups(code, { conceptId: text(req.query.concept), topic: text(req.query.topic), mixed: req.query.mixed === '1', ...(Number.isInteger(count) && count > 0 && count <= 20 ? { count } : {}) });
  if (!draft) res.status(404).json({ error: 'Classroom not found.' });
  else res.json(draft);
});

/** The teacher says two entries are the same student (into = the other one), or takes it back (null). */
app.post('/api/rooms/:code/students/same', async (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room || !isRoomTeacher(req, room.code)) {
    res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
    return;
  }
  const body = (req.body || {}) as { studentId?: unknown; into?: unknown };
  const into = body.into === null ? null : isStudentId(body.into) ? body.into : undefined;
  if (!isStudentId(body.studentId) || into === undefined || !studentStore.setSame(memberScope(room), body.studentId, into)) {
    res.status(400).json({ error: 'Student not found.' });
    return;
  }
  res.json({ report: await classLearningReport(room.code) });
});

// Courses & Permanent Tutoring Links
const SESSION_MODES: SessionMode[] = ['classroom', 'tutoring', 'online'];
/** A course as its teacher typed it, no longer than a screen can show. */
const MAX_ROSTER = 300;

function generateCourseCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

app.get('/api/courses', requireAuthIfEnabled, (req, res) => {
  const courses = luminaDb.listCourses(getViewerScope(req)).map((c) => ({
    ...c,
    analytics: roomManager.getCourseAnalytics(c.id),
  }));
  res.json({ courses });
});

app.post('/api/courses', requireAuthIfEnabled, (req, res) => {
  const body = (req.body || {}) as {
    id?: string;
    permanentCode?: string;
    name?: string;
    subject?: string;
    mode?: SessionMode;
    description?: string;
    studentRoster?: string[];
  };

  const name = body.name?.trim().slice(0, 160);
  if (!name) {
    res.status(400).json({ error: 'Course name is required.' });
    return;
  }

  const now = Date.now();
  const authReq = req as RequestWithAuth;
  const existing = body.id ? luminaDb.getCourseById(body.id) : undefined;
  if (existing && !canMutateOwnedResource(existing.ownerUserId ?? null, authReq.authUser || null)) {
    res.status(403).json({ error: 'Not authorized to modify this course.' });
    return;
  }
  let permanentCode = (
    body.permanentCode?.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') ||
    existing?.permanentCode ||
    generateCourseCode()
  ).slice(0, 12);
  if (existing) {
    const holder = luminaDb.getCourseByCode(permanentCode);
    if (holder && holder.id !== existing.id) {
      res.status(409).json({ error: 'Another course already has this code. Choose a different one.' });
      return;
    }
  } else {
    while (luminaDb.getCourseByCode(permanentCode)) {
      permanentCode = generateCourseCode();
    }
  }

  const ownerId = existing?.ownerUserId ?? authReq.authUser?.id ?? null;
  const course: CourseProfile = {
    id: existing?.id || `crs-${crypto.randomUUID().slice(0, 8)}`,
    permanentCode,
    name,
    subject: body.subject?.trim().slice(0, 120) || existing?.subject || 'General',
    mode: SESSION_MODES.includes(body.mode as SessionMode) ? body.mode! : existing?.mode || 'classroom',
    description: body.description?.trim().slice(0, 2000) ?? existing?.description ?? '',
    studentRoster: Array.isArray(body.studentRoster)
      ? body.studentRoster.filter((s) => typeof s === 'string').map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, MAX_ROSTER)
      : existing?.studentRoster || [],
    activeRoomCode: existing?.activeRoomCode ?? null,
    ownerUserId: ownerId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  luminaDb.saveCourse(course, ownerId);
  res.status(201).json({ course });
});

app.get('/api/courses/:codeOrId', (req, res) => {
  const key = req.params.codeOrId.trim();
  const course = luminaDb.getCourseById(key) || luminaDb.getCourseByCode(key);
  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  // Students open this from the course's link: no names of classmates, no teacher's notes, no figures.
  const { id, name, subject, mode, permanentCode, activeRoomCode } = course;
  const mine = canMutateOwnedResource(course.ownerUserId ?? null, (req as RequestWithAuth).authUser || null);
  res.json({ course: { id, name, subject, mode, permanentCode, activeRoomCode, mine } satisfies CourseLink });
});

app.delete('/api/courses/:id', requireAuthIfEnabled, (req, res) => {
  const courseId = paramStr(req.params.id);
  const existing = luminaDb.getCourseById(courseId);
  if (!existing) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  const authReq = req as RequestWithAuth;
  if (!canMutateOwnedResource(existing.ownerUserId ?? null, authReq.authUser || null)) {
    res.status(403).json({ error: 'Not authorized to delete this course.' });
    return;
  }
  luminaDb.deleteCourse(courseId);
  res.json({ ok: true });
});

// Smart Source Importer (Books, PDFs, Web & arXiv Papers)
app.post('/api/sources/fetch-url', aiRateLimiter, async (req, res) => {
  try {
    const { url } = (req.body || {}) as { url?: string };
    if (!url?.trim()) {
      res.status(400).json({ error: 'URL is required.' });
      return;
    }
    const sourceText = await fetchSourceFromUrl(url);
    res.json({ sourceText });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'The page could not be opened.',
    });
  }
});

app.post('/api/ai/source-to-board', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      kind?: 'pdf' | 'url' | 'excerpt';
      title?: string;
      rawText?: string;
      url?: string;
      authors?: string;
      pageCount?: number;
      subject?: string;
      background?: BoardBackground;
      includeQuiz?: boolean;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };

    if (!body.title?.trim() || !body.rawText?.trim()) {
      res.status(400).json({ error: 'Source title and extracted text are required.' });
      return;
    }

    const result = await buildSmartLessonFromSource({
      kind: body.kind === 'pdf' || body.kind === 'url' ? body.kind : 'excerpt',
      title: body.title.trim(),
      rawText: body.rawText,
      url: body.url,
      authors: body.authors,
      pageCount: body.pageCount,
      subject: body.subject,
      background: body.background,
      includeQuiz: body.includeQuiz,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json(result);
  } catch (err) {
    failAI(res, 'import', err, 'The slides couldn’t be made from this. Try again.');
  }
});

// School memory ----------------------------------------------------------------------------------

const MEMORY_KINDS: SchoolMemoryKind[] = ['curriculum', 'lesson', 'misconception', 'preference'];

/** The signed-in teacher and the memory they share: their school's (email domain) or their own. */
function memoryOwner(req: express.Request, res: express.Response) {
  const user = (req as RequestWithAuth).authUser;
  if (!user) {
    res.status(401).json({ error: 'Sign in to see what Lumina remembers. Memory is kept per school account.' });
    return null;
  }
  if (user.role === 'student') {
    res.status(403).json({ error: 'Only teachers can see school memory.' });
    return null;
  }
  const school = schoolForUser(user.id);
  if (!school || !memoryAvailableFor(school.schoolKey)) {
    res.status(403).json({ error: 'This account can’t keep school memory.' });
    return null;
  }
  return { user, ...school };
}

function memoryResponse(owner: NonNullable<ReturnType<typeof memoryOwner>>): SchoolMemoryResponse {
  return {
    schoolLabel: owner.schoolLabel,
    shared: owner.schoolKey.startsWith('school:'),
    pendingSchool: owner.pendingSchool,
    ...(owner.pendingSchool
      ? { accountEmail: owner.user.email, emailConfigured: mailConfigured() || process.env.NODE_ENV !== 'production' }
      : {}),
    items: listMemory(owner.schoolKey),
    prefs: getTeacherPrefs(owner.user.id),
    limits: { maxItems: MEMORY_LIMITS.maxItems, maxTextLength: MEMORY_LIMITS.maxTextLength },
  };
}

app.get('/api/memory', (req, res) => {
  const owner = memoryOwner(req, res);
  if (owner) res.json(memoryResponse(owner));
});

app.post('/api/memory', (req, res) => {
  const owner = memoryOwner(req, res);
  if (!owner) return;
  const body = (req.body || {}) as { kind?: unknown; text?: unknown; subject?: unknown };
  const kind = MEMORY_KINDS.includes(body.kind as SchoolMemoryKind) ? (body.kind as SchoolMemoryKind) : null;
  if (!kind || kind === 'lesson') {
    res.status(400).json({ error: 'Choose curriculum, preference or misconception.' });
    return;
  }
  if (typeof body.text !== 'string' || body.text.trim().length < 3) {
    res.status(400).json({ error: 'Write at least a few words.' });
    return;
  }
  if (body.text.trim().length > MEMORY_LIMITS.maxTextLength) {
    res.status(400).json({ error: `Keep it under ${MEMORY_LIMITS.maxTextLength} characters.` });
    return;
  }
  const item = addMemory(owner.schoolKey, {
    kind,
    text: body.text,
    subject: typeof body.subject === 'string' ? body.subject : undefined,
    source: 'teacher',
    createdBy: owner.user.id,
    createdByName: owner.user.name,
  });
  if (!item) {
    res.status(400).json({ error: 'That note could not be saved.' });
    return;
  }
  console.log(`[memory] ${owner.schoolKey} added ${kind}`);
  res.status(201).json({ item, memory: memoryResponse(owner) });
});

app.delete('/api/memory/:id', (req, res) => {
  const owner = memoryOwner(req, res);
  if (!owner) return;
  const removed = deleteMemory(owner.schoolKey, [paramStr(req.params.id)]);
  if (!removed) {
    res.status(404).json({ error: 'That note is already gone.' });
    return;
  }
  res.json(memoryResponse(owner));
});

/** Forget everything, or one kind of note (?kind=lesson). */
app.delete('/api/memory', (req, res) => {
  const owner = memoryOwner(req, res);
  if (!owner) return;
  const kind = typeof req.query.kind === 'string' && MEMORY_KINDS.includes(req.query.kind as SchoolMemoryKind)
    ? (req.query.kind as SchoolMemoryKind)
    : undefined;
  const removed = clearMemory(owner.schoolKey, kind);
  console.log(`[memory] ${owner.schoolKey} cleared ${removed} ${kind || 'notes'}`);
  res.json(memoryResponse(owner));
});

app.put('/api/memory/prefs', (req, res) => {
  const owner = memoryOwner(req, res);
  if (!owner) return;
  saveTeacherPrefs(owner.user.id, req.body || {});
  res.json(memoryResponse(owner));
});

/** Runs "remember this lesson" for a classroom, counted against its school's AI allowance. */
async function rememberRoom(code: string, by?: { id: string; name: string } | null): Promise<RememberLessonResult> {
  const room = roomManager.getRoom(code);
  if (!room) return { added: [], note: 'Classroom not found.' };
  const ctx = roomManager.getAIContext(room.code);
  const quizResults = roomManager.getAllQuizResults(room.code);
  return runWithAIContext(ctx, () =>
    rememberLesson({
      schoolKey: ctx.schoolKey,
      room,
      quizResults,
      createdBy: by?.id ?? null,
      createdByName: by?.name ?? null,
      learn: (digest) =>
        learnFromLesson(digest, {
          title: room.title,
          subject: room.subject,
          quizMistakes: misconceptionsFromQuizzes(room, quizResults),
        }),
    })
  );
}

app.post('/api/rooms/:code/remember', aiRateLimiter, async (req, res) => {
  const code = paramStr(req.params.code).trim().toUpperCase();
  const room = roomManager.getRoom(code);
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  const user = (req as RequestWithAuth).authUser || null;
  const ownerId = roomManager.getOwnerUserId(code);
  if (!user || !ownerId || !canMutateOwnedResource(ownerId, user)) {
    res.status(403).json({ error: 'Only the teacher who owns this classroom can save it to school memory.' });
    return;
  }
  if (room.demo) {
    res.json({ added: [], note: 'Demo lessons aren’t saved to school memory.' } satisfies RememberLessonResult);
    return;
  }
  try {
    const started = Date.now();
    const result = await rememberRoom(code, { id: user.id, name: user.name });
    console.log(`[memory] ${code} remembered ${result.added.length} notes in ${Date.now() - started}ms${result.note ? ` (${result.note})` : ''}`);
    res.json(result);
  } catch (err) {
    console.warn('[memory] remember failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Lumina couldn’t save this lesson. Try again in a moment.' });
  }
});

// Session Recap, Auto-Graded Homework & Exports
app.post('/api/rooms/:code/recap', aiRateLimiter, async (req, res) => {
  try {
    const room = roomManager.getRoom(paramStr(req.params.code));
    if (!room) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    if (!isRoomTeacher(req, room.code)) {
      res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
      return;
    }
    const body = (req.body || {}) as {
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };
    const result = await generateSessionRecapAndHomework({
      room,
      quizResults: roomManager.getAllQuizResults(room.code),
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json(result);
    // A recap marks the end of a lesson: keep what it taught for the school's next lessons.
    if (memoryAvailableFor(roomManager.getAIContext(room.code).schoolKey) && !room.demo) {
      void rememberRoom(room.code)
        .then((r) => console.log(`[memory] ${room.code} remembered ${r.added.length} notes after the recap`))
        .catch((err) => console.warn('[memory] remember after recap failed:', err instanceof Error ? err.message : err));
    }
  } catch (err) {
    failAI(res, 'recap', err, 'The recap and the homework couldn’t be made. Try again.');
  }
});

// Phase 19: recaps, homework, submissions and exports are the teacher's. Students and parents
// see a recap or homework only through a share link the teacher made (and can stop).
const NOT_YOURS = 'Only the teacher of this classroom can see this.';

app.get('/api/recaps', (req, res) => {
  const roomCode = typeof req.query.roomCode === 'string' ? req.query.roomCode.trim().toUpperCase() : undefined;
  if (roomCode) {
    if (!isRoomTeacher(req, roomCode)) {
      res.status(403).json({ error: NOT_YOURS });
      return;
    }
    res.json({ recaps: luminaDb.listRecaps(roomCode) });
    return;
  }
  // Across rooms: only the classrooms the signed-in teacher owns.
  const recaps = luminaDb
    .listRecaps(undefined, 500)
    .filter((r) => ownsRoom(req, r.roomCode))
    .slice(0, 30);
  res.json({ recaps });
});

app.get('/api/recaps/:id', (req, res) => {
  const recap = luminaDb.getRecap(paramStr(req.params.id));
  const teacher = Boolean(recap && isRoomTeacher(req, recap.roomCode));
  const shared = Boolean(recap?.shareToken && sameSecret(shareTokenFrom(req), recap.shareToken));
  if (!recap || (!teacher && !shared)) {
    // The same answer whether it does not exist or is not shared: links cannot be probed.
    res.status(404).json({ error: 'Session recap not found.' });
    return;
  }
  const homework = recap.homeworkId ? luminaDb.getHomework(recap.homeworkId) || null : null;
  if (teacher) {
    res.json({ recap, homework });
    return;
  }
  const { shareToken: _token, ...publicRecap } = recap;
  res.json({ recap: publicRecap, homework: homework ? homeworkForStudent(homework) : null });
});

/** Teacher turns the share link for a recap (and its homework) on or off. */
app.post('/api/recaps/:id/share', (req, res) => {
  const recap = luminaDb.getRecap(paramStr(req.params.id));
  if (!recap || !isRoomTeacher(req, recap.roomCode)) {
    res.status(404).json({ error: 'Session recap not found.' });
    return;
  }
  const enabled = Boolean((req.body || {}).enabled);
  // A new token every time sharing is turned on: links given out before stay dead.
  const token = enabled ? newShareToken() : undefined;
  const nextRecap = { ...recap, shareToken: token };
  if (!token) delete nextRecap.shareToken;
  luminaDb.saveRecap(nextRecap);
  const hw = recap.homeworkId ? luminaDb.getHomework(recap.homeworkId) : undefined;
  if (hw) {
    const nextHw = { ...hw, shareToken: token };
    if (!token) delete nextHw.shareToken;
    luminaDb.saveHomework(nextHw);
  }
  res.json({ recap: nextRecap, shareToken: token || null });
});

app.get('/api/homework/:id', (req, res) => {
  const homework = luminaDb.getHomework(paramStr(req.params.id));
  const teacher = Boolean(homework && isRoomTeacher(req, homework.roomCode));
  const shared = Boolean(homework?.shareToken && sameSecret(shareTokenFrom(req), homework.shareToken));
  if (!homework || (!teacher && !shared)) {
    res.status(404).json({ error: 'Homework assignment not found.' });
    return;
  }
  if (teacher) {
    res.json({ homework, submissions: luminaDb.listHomeworkSubmissions(homework.id) });
    return;
  }
  // Students: the questions without the answer key, and nobody's submissions.
  const recap = luminaDb.listRecaps(homework.roomCode).find((r) => r.homeworkId === homework.id && r.shareToken);
  res.json({ homework: homeworkForStudent(homework), recapId: recap?.id || null });
});

app.post('/api/homework/:id/submit', async (req, res) => {
  const homework = luminaDb.getHomework(paramStr(req.params.id));
  if (!homework || !homework.shareToken || !sameSecret(shareTokenFrom(req), homework.shareToken)) {
    res.status(404).json({ error: 'Homework assignment not found.' });
    return;
  }
  const body = (req.body || {}) as {
    studentName?: string;
    studentKey?: unknown;
    answers?: Record<string, string | number>;
    again?: unknown;
  };
  const studentName = body.studentName?.trim().slice(0, 80);
  if (!studentName) {
    res.status(400).json({ error: 'Student name is required.' });
    return;
  }
  const answers: Record<string, string | number> = {};
  const ids = new Set(homework.questions.map((q) => q.id));
  for (const [k, v] of Object.entries(body.answers || {})) {
    if (!ids.has(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) answers[k] = v;
    else if (typeof v === 'string') answers[k] = v.slice(0, 4000);
  }
  const studentId = studentIdFor(body.studentKey);
  const homeworkRoom = roomManager.getRoom(homework.roomCode);
  if (studentId && homeworkRoom) studentStore.seen(memberScope(homeworkRoom), studentId, studentName);
  // The page sends what it handed in a second time when it can't tell whether the first was kept.
  const again = typeof body.again === 'string' && body.again ? luminaDb.listHomeworkSubmissions(homework.id).find((s) => s.id === body.again && s.studentName === studentName) : undefined;
  const submission = again ?? gradeHomeworkSubmission(homework, studentName, answers, studentId);
  // «Handed in» must hold also if this server dies the next moment.
  const saved = await receipts.saved(SAFE_WITHIN);
  // After handing in, the student may see the answer key for their own review.
  res.status(201).json({ submission, answerKey: homework.questions, ...saved });
});

app.post('/api/homework/:id/submissions/:submissionId/mark', async (req, res) => {
  await receipts.latest('homework_submissions', paramStr(req.params.submissionId));
  const homework = luminaDb.getHomework(paramStr(req.params.id));
  if (!homework || !isRoomTeacher(req, homework.roomCode)) {
    res.status(403).json({ error: NOT_YOURS });
    return;
  }
  const submission = luminaDb.listHomeworkSubmissions(homework.id).find((x) => x.id === paramStr(req.params.submissionId));
  const body = (req.body || {}) as { questionId?: unknown; share?: unknown };
  const next = submission && teacherMarkAnswer(homework, submission, String(body.questionId ?? ''), typeof body.share === 'number' ? body.share : NaN);
  if (!next) {
    res.status(404).json({ error: 'Homework assignment not found.' });
    return;
  }
  res.json({ submission: next, ...(await receipts.saved()) });
});

app.get('/api/homework/:id/submissions', (req, res) => {
  const homework = luminaDb.getHomework(paramStr(req.params.id));
  if (!homework || !isRoomTeacher(req, homework.roomCode)) {
    res.status(403).json({ error: NOT_YOURS });
    return;
  }
  const room = roomManager.getRoom(homework.roomCode);
  const roster = room ? new Roster(studentStore.members(memberScope(room)), roomManager.listCourseRooms(room.code), room.language === 'en' ? 'en' : 'el') : null;
  res.json({
    submissions: luminaDb.listHomeworkSubmissions(homework.id).map((s) => {
      // Two students with one name are told apart here too.
      const label = room && s.studentId ? roster?.who(s.studentId, s.studentName, room)?.label : undefined;
      return label ? { ...s, studentName: label } : s;
    }),
  });
});

app.get('/api/rooms/:code/export-anki', (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  if (!isRoomTeacher(req, room.code)) {
    res.status(403).json({ error: NOT_YOURS });
    return;
  }
  const tsv = buildAnkiTsv(room);
  res.setHeader('Content-Type', 'text/tab-separated-values; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${room.code}-flashcards.tsv"`);
  res.send(tsv);
});

app.get('/api/rooms/:code/export-csv', (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  if (!isRoomTeacher(req, room.code)) {
    res.status(403).json({ error: NOT_YOURS });
    return;
  }
  const recaps = luminaDb.listRecaps(room.code);
  const hwSubmissions: HomeworkSubmission[] = [];
  for (const r of recaps) {
    if (r.homeworkId) {
      hwSubmissions.push(...luminaDb.listHomeworkSubmissions(r.homeworkId));
    }
  }
  const csv = buildGradebookCsv(room, roomManager.getAllQuizResults(room.code), hwSubmissions);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${room.code}-gradebook.csv"`);
  // The byte-order mark makes Excel read the Greek names as UTF-8.
  res.send(`\uFEFF${csv}`);
});

// ---------------------------------------------------------------------------------------------
// Phase 25: school organizations
// ---------------------------------------------------------------------------------------------

function signedInTeacher(req: express.Request, res: express.Response) {
  const user = (req as RequestWithAuth).authUser;
  if (!user) {
    res.status(401).json({ error: 'Sign in first.' });
    return null;
  }
  if (user.role === 'student') {
    res.status(403).json({ error: 'Schools are for teacher accounts.' });
    return null;
  }
  return user;
}

function orgFail(res: express.Response, err: unknown): void {
  if (err instanceof OrgError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error('[orgs]', err);
  res.status(500).json({ error: 'Something went wrong. Try again.' });
}

app.get('/api/orgs/mine', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  res.json({ org: orgStore.view(user.id) });
});

app.post('/api/orgs', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  try {
    orgStore.create(user.id, (req.body || {}).name);
    res.status(201).json({ org: orgStore.view(user.id) });
  } catch (err) {
    orgFail(res, err);
  }
});

app.post('/api/orgs/join', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  try {
    orgStore.join(user.id, (req.body || {}).inviteCode);
    res.json({ org: orgStore.view(user.id) });
  } catch (err) {
    orgFail(res, err);
  }
});

app.patch('/api/orgs/:id/members/:userId', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  try {
    orgStore.setRole(paramStr(req.params.id), user.id, paramStr(req.params.userId), (req.body || {}).role);
    res.json({ org: orgStore.view(user.id) });
  } catch (err) {
    orgFail(res, err);
  }
});

app.delete('/api/orgs/:id/members/:userId', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  try {
    orgStore.remove(paramStr(req.params.id), user.id, paramStr(req.params.userId));
    res.json({ org: orgStore.view(user.id) });
  } catch (err) {
    orgFail(res, err);
  }
});

app.post('/api/orgs/:id/invite/rotate', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  try {
    orgStore.rotateInvite(paramStr(req.params.id), user.id);
    res.json({ org: orgStore.view(user.id) });
  } catch (err) {
    orgFail(res, err);
  }
});

app.patch('/api/orgs/:id', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  const body = (req.body || {}) as { name?: unknown; settings?: unknown };
  try {
    const id = paramStr(req.params.id);
    if (body.name !== undefined) orgStore.rename(id, user.id, body.name);
    if (body.settings !== undefined) orgStore.updateSettings(id, user.id, body.settings);
    res.json({ org: orgStore.view(user.id) });
  } catch (err) {
    orgFail(res, err);
  }
});

/** Counts only: no student names, answers or lesson content. */
app.get('/api/orgs/:id/overview', (req, res) => {
  const user = signedInTeacher(req, res);
  if (!user) return;
  const m = orgStore.membershipFor(user.id);
  if (!m || m.org.id !== paramStr(req.params.id) || !orgCan(m.role, 'view_overview')) {
    res.status(403).json({ error: 'Only school admins can see the overview.' });
    return;
  }
  const members = orgStore.members(m.org.id);
  const ids = new Set(members.map((x) => x.userId));
  const now = Date.now();
  const monthAgo = now - 30 * 86_400_000;
  const rooms = luminaDb.roomActivity().filter((r) => r.ownerUserId && ids.has(r.ownerUserId));
  const recentCodes = new Set(rooms.filter((r) => r.updatedAt >= monthAgo).map((r) => r.code));
  let lessons = 0;
  for (const code of recentCodes) lessons += luminaDb.listRecaps(code, 200).filter((rc) => rc.createdAt >= monthAgo).length;
  const overview: OrgOverview = {
    teachers: members.length,
    admins: members.filter((x) => x.role !== 'teacher').length,
    classrooms: rooms.length,
    activeClassroomsLast30Days: recentCodes.size,
    lessonsLast30Days: lessons,
  };
  res.json({ overview });
});

// ---------------------------------------------------------------------------------------------
// Phase 25: privacy — download my data, delete my account, retention
// ---------------------------------------------------------------------------------------------

app.get('/api/privacy/export', async (req, res) => {
  const user = (req as RequestWithAuth).authUser;
  if (!user) {
    res.status(401).json({ error: 'Sign in first.' });
    return;
  }
  roomManager.flushAllSaves();
  const owned = luminaDb.exportUserData(user.id);
  const data = { ...owned, classExams: await classExams.export((owned.rooms as Array<{ code: string }>).map((r) => r.code)), files: library.export([`user:${user.id}`, ...(owned.rooms as Array<{ code: string }>).map((r) => libraryKey(r.code, null))]), school: orgStore.view(user.id) };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="luminaboard-my-data.json"');
  res.send(JSON.stringify(data, null, 2));
});

app.delete('/api/privacy/account', async (req, res) => {
  const user = (req as RequestWithAuth).authUser;
  if (!user) {
    res.status(401).json({ error: 'Sign in first.' });
    return;
  }
  const confirm = String((req.body || {}).confirmEmail || '').trim().toLowerCase();
  if (!confirm || confirm !== user.email.trim().toLowerCase()) {
    res.status(400).json({ error: 'Type your email address to confirm.' });
    return;
  }
  if (orgStore.blocksAccountDeletion(user.id)) {
    res.status(409).json({ error: 'You are the only owner of your school. Make another teacher owner first.' });
    return;
  }
  // First what is not in this server: if it cannot be deleted now, nothing is, and it can be asked again.
  const own = roomManager.roomRecords().filter((r) => r.ownerUserId === user.id).map((r) => r.code);
  for (const code of own) await bringHere(code);
  await photos().dropOwners(await classExams.paperIds(own));
  await classExams.removeRooms(own);
  orgStore.forget(user.id);
  const rooms = roomManager.deleteOwner(user.id);
  library.removeOwners([`user:${user.id}`, ...rooms.map((r) => libraryKey(r, null))]);
  console.log(`[privacy] account deleted with ${rooms.length} classroom(s)`);
  res.json({ deleted: true, classrooms: rooms.length });
});

/** Several servers: before a classroom is changed from outside it, by this server. */
async function bringHere(code: string): Promise<void> {
  if (gateway && !(await gateway.bring(roomKey(code)))) throw new Error(`${code} is still at another server.`);
}

/** How many days a classroom of this owner keeps student records: the school's rule, else the server default. */
function retentionDaysFor(ownerUserId: string | null): number {
  const fallback = Math.max(0, Number(process.env.RETENTION_DAYS) || 0);
  if (!ownerUserId) return fallback;
  const m = orgStore.membershipFor(ownerUserId);
  return m && m.org.settings.retentionDays > 0 ? m.org.settings.retentionDays : fallback;
}

/** Photographs are kept for a while and not longer, also where nobody has set a rule. */
async function sweepPhotos(gone: string[], now: number): Promise<void> {
  await photos().drop(gone);
  const old = await photos().sweep(now - PHOTO_LIMITS.days * 86_400_000);
  if (old + gone.length) console.log(`[privacy] deleted ${old + gone.length} photo(s) of written work`);
}

async function runRetentionSweep(now = Date.now()): Promise<number> {
  // Several servers: one of them does this.
  if (together && (!gateway?.ready || (await together.whereIs(HOME)) !== null)) return 0;
  await cloudSync.freshRooms();
  const gone: string[] = [];
  const saved = new Map(luminaDb.roomActivity().map((r) => [r.code, r.updatedAt]));
  let cleaned = 0;
  for (const rec of roomManager.roomRecords()) {
    const days = retentionDaysFor(rec.ownerUserId);
    if (!days) continue;
    const before = now - days * 86_400_000;
    try {
      // First what is in the cloud database: when it does not answer, nothing of this classroom changes yet.
      gone.push(...(await classExams.forgetPhotos(rec.code, before)));
      let names = new Map<string, string>();
      let ids = new Map<string, string>();
      if (retentionDue(rec.state, now, days, saved.get(rec.code))) {
        await bringHere(rec.code);
        ({ names, ids } = roomManager.applyRetention(rec.code, now));
        cleaned += 1;
      }
      // Homework can be handed in long after the lesson, so each answer sheet has its own clock.
      luminaDb.pseudonymizeHomework(rec.code, before, rec.state.language, names, ids);
      await classExams.pseudonymize(rec.code, before, rec.state.language, names, ids);
      if (rec.state.courseId) studentStore.forget(`course:${rec.state.courseId}`, before);
    } catch (err) {
      console.error('[privacy] a classroom was not cleared, trying again later:', err instanceof Error ? err.message : err);
    }
  }
  void sweepPhotos(gone, now).catch((err) => console.error('[privacy] photos were not deleted, trying again later:', err instanceof Error ? err.message : err));
  if (cleaned) console.log(`[privacy] retention cleared student records in ${cleaned} classroom(s)`);
  return cleaned;
}
const retentionTimer = setInterval(() => {
  runRetentionSweep().catch((err) => console.error('[privacy] retention sweep failed', err));
}, 6 * 60 * 60 * 1000);
retentionTimer.unref();
setTimeout(() => {
  runRetentionSweep().catch((err) => console.error('[privacy] retention sweep failed', err));
}, 60_000).unref();

// ---------------------------------------------------------------------------------------------
// Phase 25: LMS export (Moodle XML question bank)
// ---------------------------------------------------------------------------------------------

app.get('/api/rooms/:code/export-moodle', (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Classroom not found.' });
    return;
  }
  if (!isRoomTeacher(req, room.code)) {
    res.status(403).json({ error: NOT_YOURS });
    return;
  }
  const quizzes = room.artifacts.filter((a): a is Extract<typeof a, { kind: 'quiz' }> => a.kind === 'quiz');
  const homework = luminaDb.listHomeworkByRoomsOrCourse([room.code], null);
  const { xml, questionCount } = buildMoodleXml({ roomTitle: room.title, quizzes, homework });
  if (!questionCount) {
    res.status(404).json({ error: 'This classroom has no quizzes or homework to export yet.' });
    return;
  }
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${room.code}-moodle.xml"`);
  res.setHeader('X-Question-Count', String(questionCount));
  res.send(xml);
});

// Live Multilingual Translation
app.post('/api/ai/translate', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      roomCode?: string;
      language?: SupportedLanguage;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };
    const code = body.roomCode?.trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'roomCode is required.' });
      return;
    }
    const room = roomManager.getRoom(code);
    if (!room) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    const original = room.language ?? 'en';
    const language: SupportedLanguage = body.language && Object.hasOwn(LANGUAGE_LABELS, body.language) ? body.language : original;
    const intelligence = await translateClassroomIntelligence({
      intelligence: isRoomTeacher(req, code) ? room.intelligence : intelligenceForStudents(room.intelligence),
      language,
      original,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    res.json({
      intelligence,
      language,
      label: LANGUAGE_LABELS[language] || language,
    });
  } catch (err) {
    failAI(res, 'translation', err, 'The translation couldn’t be made. Try again.');
  }
});

// Student Self-Study Lab (StudySpace) Endpoints
const CLOSED_CLASS = 'This class is closed. Join it first, and once your teacher lets you in you can take the lesson with you.';

function mergeLessonIntoStudySpace(
  space: StudySpace,
  room: RoomState,
  homeworks: HomeworkAssignment[],
  opts: { includeSlides?: boolean; includeExercises?: boolean } = {}
): {
  addedSlides: number;
  addedGaps: number;
  addedExercises: number;
} {
  const bundle = extractLessonBundleForStudy(room, homeworks);

  if (!space.linkedRoomCodes.includes(room.code)) {
    space.linkedRoomCodes.push(room.code);
  }
  if (!space.linkedCourseId && room.courseId) {
    space.linkedCourseId = room.courseId;
  }

  let addedSlides = 0;
  // Taken a second time, a lesson brings only the slides that are new or have changed since.
  const drawn = (p: BoardPage) => JSON.stringify([p.title, p.elements.map((e) => ({ ...e, id: '' }))]);
  const have = new Set(space.pages.map(drawn));
  bundle.clonedPages = bundle.clonedPages.filter((p) => !have.has(drawn(p)));
  if (opts.includeSlides !== false && bundle.clonedPages.length > 0) {
    // Drop untouched starter blank page if this is the first lesson slide import
    const isSingleUntouchedBlank =
      space.pages.length === 1 &&
      space.pages[0].elements.length === 0 &&
      STUDY_PAGE_TITLES.includes(space.pages[0].title);
    if (isSingleUntouchedBlank) {
      space.pages = bundle.clonedPages;
      space.currentPageId = bundle.clonedPages[0].id;
    } else {
      space.pages.push(...bundle.clonedPages);
      space.currentPageId = bundle.clonedPages[0].id;
    }
    addedSlides = bundle.clonedPages.length;
  }

  // Upsert / avoid duplicate note for the same roomCode
  const existingNoteIdx = space.importedNotes.findIndex((n) => n.roomCode === room.code);
  if (existingNoteIdx >= 0) {
    space.importedNotes[existingNoteIdx] = bundle.note;
  } else {
    space.importedNotes.unshift(bundle.note);
  }

  const existingGapTopics = new Set(space.gaps.map((g) => g.topic.toLowerCase()));
  let addedGaps = 0;
  for (const gap of bundle.gaps) {
    if (!existingGapTopics.has(gap.topic.toLowerCase())) {
      existingGapTopics.add(gap.topic.toLowerCase());
      space.gaps.push(gap);
      addedGaps += 1;
    }
  }

  let addedExercises = 0;
  if (opts.includeExercises !== false) {
    const existingLabels = new Set(space.assessments.map((a) => a.sourceLabel));
    for (const ass of bundle.assessments) {
      if (!existingLabels.has(ass.sourceLabel)) {
        existingLabels.add(ass.sourceLabel);
        space.assessments.push(ass);
        addedExercises += 1;
      }
    }
  }

  return { addedSlides, addedGaps, addedExercises };
}

function getAuthorizedStudySpace(
  req: express.Request,
  res: express.Response
): { space: StudySpace; ownerUserId: string | null } | null {
  const space = luminaDb.getStudySpace(paramStr(req.params.id));
  if (!space) {
    res.status(404).json({ error: 'Study space not found.' });
    return null;
  }
  const ownerUserId = luminaDb.getStudySpaceOwner(space.id);
  const authReq = req as RequestWithAuth;
  if (!canMutateOwnedResource(ownerUserId, authReq.authUser || null)) {
    res.status(403).json({ error: 'Not authorized to access this private Study Lab.' });
    return null;
  }
  return { space, ownerUserId };
}

app.get('/api/study-spaces', requireAuthIfEnabled, (req, res) => {
  const scope = getViewerScope(req);
  res.json({
    studySpaces: luminaDb.listStudySpaces(scope),
    masteryStats: luminaDb.getStudyMasteryStats(scope),
  });
});

app.post('/api/study-spaces', requireAuthIfEnabled, (req, res) => {
  const body = (req.body || {}) as {
    title?: string;
    subject?: string;
    studentName?: string;
    background?: BoardBackground;
    importRoomCode?: string;
    /** The student's own code: what they handed in, they may take with them. */
    studentKey?: unknown;
    courseId?: string | null;
    lesson?: unknown;
    extraNote?: {
      title?: string;
      content?: string;
      stickies?: string[];
    };
  };

  const now = Date.now();
  const initialPage: BoardPage = {
    id: `spage-${crypto.randomUUID().slice(0, 8)}`,
    title: STUDY_PAGE_TITLES[normalizeLessonLanguage(req.get('x-lumina-lang')) === 'el' ? 1 : 0],
    background: body.background || 'dots',
    elements: [],
    createdAt: now,
  };

  const importCode = body.importRoomCode?.trim().toUpperCase();
  const source = importCode ? roomManager.getRoom(importCode) : undefined;
  if (source && closedTo(req, source, body.studentKey)) {
    res.status(403).json({ error: CLOSED_CLASS });
    return;
  }
  const sourceRoom = source && lessonToCopy(req, source, body.studentKey).room;

  const space: StudySpace = {
    lesson: sanitizeLessonChapter(body.lesson) ?? sourceRoom?.lesson ?? null,
    id: `study-${crypto.randomUUID().slice(0, 8)}`,
    title:
      body.title?.trim() ||
      (sourceRoom ? `Study Lab: ${sourceRoom.title}` : 'Personal Study Whiteboard'),
    subject: body.subject?.trim() || sourceRoom?.subject || 'General Study',
    studentName: body.studentName?.trim() || 'Student',
    linkedCourseId: body.courseId || sourceRoom?.courseId || null,
    linkedRoomCodes: [],
    pages: [initialPage],
    currentPageId: initialPage.id,
    importedNotes: [],
    gaps: [],
    assessments: [],
    visualizations: [],
    flashcards: [],
    pinnedWidgets: [],
    tutorMessages: [],
    createdAt: now,
    updatedAt: now,
  };

  if (sourceRoom) {
    const homeworks = homeworkToCopy(req, luminaDb.listHomeworkByRoomsOrCourse([sourceRoom.code], sourceRoom.courseId), body.studentKey);
    mergeLessonIntoStudySpace(space, sourceRoom, homeworks, { includeSlides: true, includeExercises: true });
  }

  if (body.extraNote) {
    const rawContent = body.extraNote.content?.trim() || '';
    const stickies = Array.isArray(body.extraNote.stickies)
      ? body.extraNote.stickies.map((s) => s.trim()).filter(Boolean)
      : [];
    if (rawContent || stickies.length > 0) {
      const combined = [
        rawContent,
        ...stickies.map((s) => `Sticky Note: ${s}`),
      ]
        .filter(Boolean)
        .join('\n\n');
      space.importedNotes.unshift({
        id: `snote-${crypto.randomUUID().slice(0, 8)}`,
        roomCode: importCode || undefined,
        title: body.extraNote.title?.trim() || 'My Live Class Notebook & Stickies',
        sourceKind: 'pasted_notes',
        summary: `Student personal annotations carried over (${stickies.length} sticky note${stickies.length === 1 ? '' : 's'}).`,
        keyPoints: stickies.slice(0, 8),
        formulas: [],
        examSignals: [],
        rawText: combined.slice(0, 4000),
        importedAt: now,
      });
    }
  }

  const authReq = req as RequestWithAuth;
  luminaDb.saveStudySpace(space, authReq.authUser?.id || null);
  res.status(201).json({ studySpace: space });
});

app.get('/api/study-spaces/:id', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  res.json({ studySpace: auth.space });
});

// Phase 24: the student's mastery per concept and a day-by-day study plan.
app.get('/api/study-spaces/:id/plan', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  const days = Number(req.query.days) || 7;
  const minutes = Number(req.query.minutes) || 30;
  const lang = String(req.query.lang || '') === 'en' ? 'en' : 'el';
  res.json(studySpacePlan(auth.space, { days, minutesPerDay: minutes, lang }));
});

app.put('/api/study-spaces/:id', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  const existing = auth.space;

  const patch = (req.body || {}) as {
    title?: string;
    subject?: string;
    pages?: BoardPage[];
    currentPageId?: string;
    pinnedWidgets?: PinnedWidget[];
    gaps?: StudyGap[];
    importedNotes?: StudyImportedNote[];
    flashcards?: StudyFlashcard[];
    tutorMessages?: TutorMessage[];
  };

  const updated: StudySpace = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
    subject: patch.subject !== undefined ? patch.subject.trim() || existing.subject : existing.subject,
    pages: Array.isArray(patch.pages) && patch.pages.length > 0 ? patch.pages : existing.pages,
    currentPageId: patch.currentPageId || existing.currentPageId,
    pinnedWidgets: Array.isArray(patch.pinnedWidgets) ? patch.pinnedWidgets : existing.pinnedWidgets,
    gaps: Array.isArray(patch.gaps) ? patch.gaps : existing.gaps,
    importedNotes: Array.isArray(patch.importedNotes) ? patch.importedNotes : existing.importedNotes,
    flashcards: Array.isArray(patch.flashcards) ? patch.flashcards : existing.flashcards || [],
    tutorMessages: Array.isArray(patch.tutorMessages) ? patch.tutorMessages : existing.tutorMessages,
    updatedAt: Date.now(),
  };

  luminaDb.saveStudySpace(updated, auth.ownerUserId);
  const oldReviews = (existing.flashcards || []).reduce((s, c) => s + (c.reviewCount || 0), 0);
  const newReviews = (updated.flashcards || []).reduce((s, c) => s + (c.reviewCount || 0), 0);
  if (newReviews > oldReviews) {
    luminaDb.recordStudyActivity();
  }
  res.json({ studySpace: updated });
});

app.delete('/api/study-spaces/:id', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  luminaDb.deleteStudySpace(auth.space.id);
  res.json({ ok: true });
});

app.post('/api/study-spaces/:id/import-lesson', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  const space = auth.space;
  const body = (req.body || {}) as {
    roomCode?: string;
    includeSlides?: boolean;
    includeExercises?: boolean;
    studentKey?: unknown;
  };
  const code = body.roomCode?.trim().toUpperCase();
  if (!code) {
    res.status(400).json({ error: 'roomCode is required.' });
    return;
  }
  const room = roomManager.getRoom(code);
  if (!room) {
    res.status(404).json({ error: `Lesson room "${code}" not found.` });
    return;
  }

  if (closedTo(req, room, body.studentKey)) {
    res.status(403).json({ error: CLOSED_CLASS });
    return;
  }
  const copy = lessonToCopy(req, room, body.studentKey);
  const homeworks = homeworkToCopy(req, luminaDb.listHomeworkByRoomsOrCourse([room.code], room.courseId), body.studentKey);
  const importedSummary = mergeLessonIntoStudySpace(space, copy.room, homeworks, {
    includeSlides: body.includeSlides,
    includeExercises: body.includeExercises,
  });
  luminaDb.saveStudySpace(space, auth.ownerUserId);
  res.json({ studySpace: space, importedSummary: { ...importedSummary, waiting: body.includeExercises === false ? 0 : copy.waiting } });
});

app.post('/api/study-spaces/:id/pull-exercises', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  const space = auth.space;
  const scope = getViewerScope(req);
  const body = (req.body || {}) as { roomCode?: string; courseId?: string; studentKey?: unknown };
  const targetCourseId = body.courseId?.trim() || space.linkedCourseId;
  const targetCodes = new Set(space.linkedRoomCodes);
  if (body.roomCode?.trim()) {
    targetCodes.add(body.roomCode.trim().toUpperCase());
  }

  if (targetCourseId) {
    const courseSummaries = luminaDb
      .listRoomSummaries(scope)
      .filter((r) => r.courseId === targetCourseId);
    for (const summary of courseSummaries) {
      targetCodes.add(summary.code);
    }
  }

  const matchingRooms: RoomState[] = [];
  let waiting = 0;
  for (const code of targetCodes) {
    const rm = roomManager.getRoom(code);
    if (!rm || closedTo(req, rm, body.studentKey)) continue;
    const copy = lessonToCopy(req, rm, body.studentKey);
    matchingRooms.push(copy.room);
    waiting += copy.waiting;
  }
  const homeworks = homeworkToCopy(req, luminaDb.listHomeworkByRoomsOrCourse(Array.from(targetCodes), targetCourseId), body.studentKey);

  const existingLabels = new Set(space.assessments.map((a) => a.sourceLabel));
  const pulled = pullCourseAndLessonExercises(matchingRooms, homeworks, existingLabels);

  // Also pull reusable teacher Course Question Bank items not yet pulled
  const bankItems = luminaDb.listQuestionBankItems(targetCourseId, scope);
  const bankLabel = `CourseQuestionBank:${targetCourseId || 'global'}`;
  if (bankItems.length > 0 && !existingLabels.has(bankLabel)) {
    pulled.push({
      id: `sass-${crypto.randomUUID().slice(0, 8)}`,
      mode: 'quick_quiz',
      title: `Course Question Bank (${bankItems.slice(0, 6).length} Qs)`,
      difficulty: 'standard',
      timeLimitMinutes: null,
      targetGapIds: [],
      sourceOrigin: 'pulled_homework',
      sourceLabel: bankLabel,
      createdAt: Date.now(),
      providerUsed: 'Course Question Bank',
      attempts: [],
      questions: bankItems.slice(0, 6).map((b, i) => ({
        id: `qb-${b.id}-${i}`,
        topic: b.topic,
        type: b.type,
        prompt: b.prompt,
        options: b.options,
        correctIndex: b.correctIndex,
        sampleAnswer: b.sampleAnswer,
        explanation: b.explanation,
        points: 2,
        difficulty: 'standard',
      })),
    });
  }

  if (pulled.length > 0) {
    space.assessments.unshift(...pulled);
    luminaDb.saveStudySpace(space, auth.ownerUserId);
  }
  res.json({ studySpace: space, addedCount: pulled.length, waiting });
});

app.post('/api/study-spaces/:id/generate-assessment', requireAuthIfEnabled, aiRateLimiter, async (req, res) => {
  try {
    const auth = getAuthorizedStudySpace(req, res);
    if (!auth) return;
    const space = auth.space;
    const body = (req.body || {}) as {
      mode?: AssessmentMode;
      difficulty?: DifficultyLevel;
      focusGapIds?: string[];
      customPrompt?: string;
      capturedText?: string;
      imageBase64?: string;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };

    const assessment = await generateStudyAssessment({
      space,
      mode: ['quick_quiz', 'gap_drill', 'practice_test', 'mock_exam'].includes(body.mode ?? '') ? body.mode! : 'quick_quiz',
      difficulty: ['foundations', 'standard', 'exam_challenge'].includes(body.difficulty ?? '') ? body.difficulty! : 'standard',
      focusGapIds: body.focusGapIds,
      customPrompt: body.customPrompt,
      capturedText: body.capturedText,
      imageBase64: body.imageBase64,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });

    space.assessments.unshift(assessment);
    luminaDb.saveStudySpace(space, auth.ownerUserId);
    res.json({ studySpace: space, assessment });
  } catch (err) {
    failAI(res, 'study assessment', err, 'The questions couldn’t be made. Try again.');
  }
});

app.post('/api/study-spaces/:id/assessments/:assessmentId/grade', requireAuthIfEnabled, (req, res) => {
  const auth = getAuthorizedStudySpace(req, res);
  if (!auth) return;
  const space = auth.space;
  const assessment = space.assessments.find((a) => a.id === req.params.assessmentId);
  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' });
    return;
  }

  const body = (req.body || {}) as {
    answers?: Record<string, string | number>;
    durationSeconds?: number;
  };

  const { attempt, addedGaps, masteredGapIds } = gradeStudyAssessment({
    space,
    assessment,
    answers: body.answers || {},
    durationSeconds: Number(body.durationSeconds || 1),
  });

  assessment.attempts.unshift(attempt);
  luminaDb.saveStudySpace(space, auth.ownerUserId);
  luminaDb.recordStudyActivity();
  res.json({ studySpace: space, attempt, addedGaps, masteredGapIds });
});

app.post('/api/study-spaces/:id/explain', requireAuthIfEnabled, aiRateLimiter, async (req, res) => {
  try {
    const auth = getAuthorizedStudySpace(req, res);
    if (!auth) return;
    const space = auth.space;
    const body = (req.body || {}) as {
      question?: string;
      style?: ExplainStyle;
      imageBase64?: string;
      extractedText?: string;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };

    const question = body.question?.trim();
    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    const result = await explainStudyConcept({
      space,
      question,
      style: body.style || 'step_by_step',
      imageBase64: body.imageBase64,
      extractedText: body.extractedText,
      history: space.tutorMessages,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });

    const now = Date.now();
    space.tutorMessages.push(
      {
        id: `stm-${crypto.randomUUID().slice(0, 8)}`,
        role: 'student',
        text: question,
        createdAt: now,
        thumbnail: body.imageBase64,
      },
      {
        id: `stm-${crypto.randomUUID().slice(0, 8)}`,
        role: 'tutor',
        text: result.reply,
        createdAt: now + 1,
      }
    );
    space.tutorMessages = space.tutorMessages.slice(-40);
    luminaDb.saveStudySpace(space, auth.ownerUserId);

    res.json({
      studySpace: space,
      ...result,
    });
  } catch (err) {
    failAI(res, 'study coach', err, 'Lumina didn’t answer. Try again in a while.');
  }
});

app.post('/api/study-spaces/:id/generate-visual', requireAuthIfEnabled, aiRateLimiter, async (req, res) => {
  try {
    const auth = getAuthorizedStudySpace(req, res);
    if (!auth) return;
    const space = auth.space;
    const body = (req.body || {}) as {
      kind?: 'dashboard' | 'animation' | 'notes';
      prompt?: string;
      imageBase64?: string;
      extractedText?: string;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };

    const artifact = await generateStudyVisualization({
      space,
      kind: body.kind || 'dashboard',
      prompt: body.prompt,
      imageBase64: body.imageBase64,
      extractedText: body.extractedText,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });

    space.visualizations.unshift(artifact);
    luminaDb.saveStudySpace(space, auth.ownerUserId);
    res.json({ studySpace: space, artifact });
  } catch (err) {
    failAI(res, 'study visual', err, 'The picture couldn’t be made. Try again.');
  }
});

app.post('/api/study-spaces/:id/generate-flashcards', requireAuthIfEnabled, aiRateLimiter, async (req, res) => {
  try {
    const auth = getAuthorizedStudySpace(req, res);
    if (!auth) return;
    const space = auth.space;
    const body = (req.body || {}) as {
      focusTopic?: string;
      count?: number;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };

    const { flashcards, providerUsed } = await generateStudyFlashcards({
      space,
      focusTopic: body.focusTopic,
      count: body.count,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });

    const existing = space.flashcards || [];
    const seen = new Set(existing.map((c) => c.front.trim().toLowerCase()));
    const newCards = flashcards.filter((c) => {
      const k = c.front.trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    space.flashcards = [...newCards, ...existing];
    luminaDb.saveStudySpace(space, auth.ownerUserId);
    luminaDb.recordStudyActivity();
    res.json({ studySpace: space, newCards, providerUsed });
  } catch (err) {
    failAI(res, 'flashcards', err, 'The cards couldn’t be made. Try again.');
  }
});

app.post('/api/study-spaces/:id/grade-steps', requireAuthIfEnabled, aiRateLimiter, async (req, res) => {
  try {
    const auth = getAuthorizedStudySpace(req, res);
    if (!auth) return;
    const space = auth.space;
    const body = (req.body || {}) as {
      imageBase64?: string;
      extractedText?: string;
      problemContext?: string;
      provider?: AIProviderMode;
      geminiKey?: string;
      geminiModel?: string;
      anthropicKey?: string;
      anthropicModel?: string;
    };

    const result = await gradeHandwrittenSteps({
      space,
      language: requestLanguage(req) === 'en' ? 'en' : 'el',
      imageBase64: body.imageBase64,
      extractedText: body.extractedText,
      problemContext: body.problemContext,
      provider: body.provider,
      geminiKey: body.geminiKey,
      geminiModel: body.geminiModel,
      anthropicKey: body.anthropicKey,
      anthropicModel: body.anthropicModel,
    });
    luminaDb.recordStudyActivity();
    res.json({ result });
  } catch (err) {
    failAI(res, 'derivation', err, 'The steps couldn’t be checked. Try again.');
  }
});

app.get('/api/question-bank', requireAuthIfEnabled, (req, res) => {
  const courseId =
    typeof req.query.courseId === 'string' && req.query.courseId.trim()
      ? req.query.courseId.trim()
      : null;
  res.json({ items: luminaDb.listQuestionBankItems(courseId, getViewerScope(req)) });
});

app.post('/api/question-bank', requireAuthIfEnabled, (req, res) => {
  const body = (req.body || {}) as {
    courseId?: string | null;
    subject?: string;
    topic?: string;
    prompt?: string;
    type?: 'mcq' | 'tf' | 'short';
    options?: string[];
    correctIndex?: number;
    sampleAnswer?: string;
    explanation?: string;
    sourceKind?: QuestionBankItem['sourceKind'];
  };
  const cleanPrompt = body.prompt?.trim();
  if (!cleanPrompt) {
    res.status(400).json({ error: 'Question prompt is required.' });
    return;
  }

  const opts = Array.isArray(body.options)
    ? body.options.map((o) => String(o).trim()).filter(Boolean)
    : undefined;
  const authReq = req as RequestWithAuth;
  const ownerId = authReq.authUser?.id || null;
  const item: QuestionBankItem = {
    id: `qbank-${crypto.randomUUID().slice(0, 8)}`,
    courseId: body.courseId || null,
    ownerUserId: ownerId,
    subject: body.subject?.trim() || 'General STEM',
    topic: body.topic?.trim() || body.subject?.trim() || 'Core Concept',
    prompt: cleanPrompt,
    type: body.type || (opts && opts.length >= 2 ? 'mcq' : 'short'),
    options: opts,
    correctIndex: typeof body.correctIndex === 'number' ? body.correctIndex : 0,
    sampleAnswer: body.sampleAnswer?.trim() || opts?.[body.correctIndex ?? 0] || '',
    explanation: body.explanation?.trim() || 'Grounded in classroom discussion.',
    sourceKind: body.sourceKind || 'manual',
    createdAt: Date.now(),
  };

  luminaDb.saveQuestionBankItem(item, ownerId);
  res.status(201).json({ item });
});

app.delete('/api/question-bank/:id', requireAuthIfEnabled, (req, res) => {
  const itemId = paramStr(req.params.id);
  const authReq = req as RequestWithAuth;
  const owner = luminaDb.getQuestionBankItemOwner(itemId);
  if (!canMutateOwnedResource(owner, authReq.authUser || null)) {
    res.status(403).json({ error: 'Not authorized to delete this question bank item.' });
    return;
  }
  const deleted = luminaDb.deleteQuestionBankItem(itemId);
  if (!deleted) {
    res.status(404).json({ error: 'Question bank item not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/rooms/:code/launch-exit-ticket', requireAuthIfEnabled, (req, res) => {
  const room = roomManager.getRoom(paramStr(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Classroom room not found.' });
    return;
  }
  const authReq = req as RequestWithAuth;
  const owner = luminaDb.getRoomOwner(room.code);
  if (!canMutateOwnedResource(owner, authReq.authUser || null)) {
    res.status(403).json({ error: 'Not authorized to launch exit tickets on this classroom.' });
    return;
  }
  const body = (req.body || {}) as { itemIds?: string[]; title?: string };
  const allBank = luminaDb.listQuestionBankItems(room.courseId, getViewerScope(req));
  const picked =
    Array.isArray(body.itemIds) && body.itemIds.length > 0
      ? allBank.filter((it) => body.itemIds!.includes(it.id))
      : allBank.slice(0, 3);

  if (!picked.length) {
    res.status(400).json({ error: 'The question bank is empty. Add questions first.' });
    return;
  }
  const artifact = buildExitTicket(picked, { title: body.title, subject: room.subject, language: room.language });
  if (!artifact) {
    res.status(400).json({ error: 'These questions have no answer choices. Pick multiple-choice or true/false questions.' });
    return;
  }
  res.json({ artifact });
});

const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  // Built files have their content's hash in the name, so they never change: cache them for good.
  app.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = together ? http.createServer() : http.createServer(app);
const gateway = together
  ? new Gateway({
      together,
      app,
      knows: (code) => Boolean(roomManager.getRoom(code)),
      homeworkRoom: (id) => luminaDb.getHomework(id)?.roomCode,
      fresh: () => cloudSync.fresh(),
      freshRooms: () => cloudSync.freshRooms(),
      // While the cloud is away nobody else can see anything: no use in waiting.
      seen: async () => (cloudSync.getStatus().connected ? cloudSync.whenUploaded(SEEN_WITHIN_MS) : false),
    })
  : null;
gateway?.attach(server);
const { wss, inUse, sendAway } = attachWebSocketServer(gateway ? (gateway.doorway as http.Server) : server, together ? (code) => together.holds(roomKey(code)) : undefined);
/** Joins the other servers as soon as the saved data is here. */
async function joinOthers(): Promise<void> {
  if (!together || !gateway) return;
  while (!shuttingDown) {
    try {
      if (!cloudSync.restorePending) {
        await together.prepare();
        await together.start();
        gateway.ready = true;
        console.log(`[together] server ${together.id} joined`);
        return;
      }
    } catch (err) {
      console.error('[together] not joined yet, trying again:', err instanceof Error ? err.message : err);
    }
    await new Promise((go) => { setTimeout(go, 1000); });
  }
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});
app.use(answerRequestErrors);

server.listen(PORT, '0.0.0.0', () => {
  if (process.env.NODE_ENV === 'production') checkSiteKey().catch((err) => { if (!(err instanceof AIKeyRejectedError)) console.warn('[ai] key not checked:', err instanceof Error ? err.message : err); });
  console.log(`LuminaBoard API & WebSocket server listening on http://localhost:${PORT}`);
  void joinOthers();
  // What was approved is checked against the questions once after a start, and not while somebody waits for the page.
  setTimeout(() => {
    void (async () => { for (const id of reviewStore.subjectsRead()) await readByTeachers(reviewStore, id); })().catch((err) => console.error('[review] check failed:', err instanceof Error ? err.message : err));
  }, 20_000).unref();
});

let shuttingDown = false;
function handleShutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] Received ${signal}, flushing saves and shutting down...`);
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    luminaDb.close();
    process.exit(0);
  };
  setTimeout(finish, 12000).unref();
  const upload = async (ms: number) => {
    roomManager.flushAllSaves();
    flushAIUsage();
    await cloudSync.flush(ms).catch((err) => console.error('[server] Cloud flush failed:', err));
  };
  void (async () => {
    server.close();
    // Upload while classes are still connected, so the server taking over already has almost
    // everything; then send them there and upload what they did in between. Nobody may stay on:
    // what is drawn after the last upload would be lost.
    await upload(5000);
    disconnectClientsForRestart(wss);
    await upload(4000);
    // Whoever still holds a receipt of ours learns from the next server that all is well.
    if (await receipts.end()) await cloudSync.flush(2000).catch(() => {});
    await together?.stop().catch((err) => console.error('[together] not said goodbye:', err instanceof Error ? err.message : err));
    await cloudSync.stop();
    finish();
  })();
}

process.on('unhandledRejection', (reason) => {
  console.error('[server] Unhandled promise rejection:', reason instanceof Error ? reason.stack || reason.message : reason);
});
process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught exception:', err.stack || err.message);
});

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));
