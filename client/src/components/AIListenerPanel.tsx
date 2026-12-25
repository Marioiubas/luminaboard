import React, { useEffect, useRef, useState } from 'react';
import {
  AIAction,
  AISettings,
  ClassroomIntelligence,
  TranscriptSegment,
  TranscriptTag,
  UserRole,
} from '@shared/types';
import {
  AlertTriangle,
  AudioLines,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { t, tx } from '../i18n';
import { teacherHeaders } from '../utils/aiSettingsStorage';
import { notOk, said } from '../utils/said';

interface AIListenerPanelProps {
  role: UserRole;
  roomCode: string;
  subject: string;
  currentPageId: string;
  listenerActive: boolean;
  transcript: TranscriptSegment[];
  intelligence: ClassroomIntelligence;
  aiSettings?: AISettings;
  onToggleListener?: (active: boolean) => void;
  onAddTranscriptSegment?: (seg: TranscriptSegment) => void;
  onUpdateIntelligence?: (intel: ClassroomIntelligence) => void;
  onDismissBlindSpot?: (blindSpotId: string) => void;
  onTriggerSuggestedAI?: (action: AIAction, prompt: string) => void;
  /** Offer the sample lecture clip (demo classrooms and development only). */
  demoAllowed?: boolean;
}

/** Lower case without Greek accents, so "Προσοχή" and "προσοχη" match the same stem. */
function foldForTags(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');
}

const GREEK_EXAM = /(εξετασ|διαγωνισμα|τεστ|πανελλαδικ|σημαντικ|θυμηθειτε|θυμησου|προσοχη|προσεξτε|λαθοσ|παγιδα)/;
const GREEK_CONFUSION = /(μπερδε|χαθηκα|δεν καταλαβ|δεν το πιανω|περιμενε|πωσ γινεται|γιατι )/;
const GREEK_DEFINITION = /(σημαινει|οριζεται|ορισμοσ|τυποσ|εξισωση)/;

export function autoTagText(speaker: 'teacher' | 'student', text: string): TranscriptTag[] {
  const tags: TranscriptTag[] = [];
  const folded = foldForTags(text);
  if (/\b(exam|test|midterm|final|quiz|guaranteed|important|remember|careful|mistake|watch out)\b/i.test(text) || GREEK_EXAM.test(folded)) {
    tags.push('exam_hint', 'emphasis');
  }
  if (speaker === 'student' || /\?/.test(text)) {
    tags.push('student_question');
  }
  if (/\b(confused|lost|wait|don't get|why does|how come)\b/i.test(text) || GREEK_CONFUSION.test(folded)) {
    tags.push('confusion');
  }
  if (/\b(means|defined as|formula|equation)\b/i.test(text) || GREEK_DEFINITION.test(folded)) {
    tags.push('definition');
  }
  return Array.from(new Set(tags));
}

function getDemoLectureClip(subject: string): Array<{ speaker: 'teacher' | 'student'; text: string }> {
  const lower = foldForTags(subject);
  if (/bio|mitosis|cell|βιολογ|μιτωσ/.test(lower)) {
    return [
      {
        speaker: 'teacher',
        text: t('Remember this for Friday’s exam: DNA replication happens in S-phase BEFORE mitosis even starts.'),
      },
      {
        speaker: 'student',
        text: 'Wait, why do sister chromatids stay attached during Metaphase instead of separating right away?',
      },
      {
        speaker: 'teacher',
        text: t('Great catch! Careful on that common test trap — cohesin proteins only cleave at the start of Anaphase.'),
      },
    ];
  }
  if (/trig|wave|math|calc|μαθηματ|τριγωνομετρ|αναλυσ/.test(lower)) {
    return [
      {
        speaker: 'teacher',
        text: t('This is crucial for the quiz: doubling angular frequency omega cuts the period T in HALF, not double.'),
      },
      {
        speaker: 'student',
        text: 'I am confused why destructive interference makes the sum wave flat when phase is pi.',
      },
      {
        speaker: 'teacher',
        text: t('Watch what happens when peaks meet troughs at 180 degrees phase difference — they cancel pointwise.'),
      },
    ];
  }
  return [
    {
      speaker: 'teacher',
      text: t('Important exam alert: horizontal velocity vx stays constant the entire flight because gravity only pulls vertically.'),
    },
    {
      speaker: 'student',
      text: 'Wait, if vy equals zero at the apex, does the ball completely stop moving for an instant?',
    },
    {
      speaker: 'teacher',
      text: t('Watch out for that classic trap — vertical velocity is zero at the peak, while vx keeps carrying it forward!'),
    },
  ];
}

export const AIListenerPanel: React.FC<AIListenerPanelProps> = ({
  role,
  roomCode,
  subject,
  currentPageId,
  listenerActive,
  transcript,
  intelligence,
  aiSettings,
  onToggleListener,
  onAddTranscriptSegment,
  onUpdateIntelligence,
  onDismissBlindSpot,
  onTriggerSuggestedAI,
  demoAllowed = false,
}) => {
  const [simSpeaker, setSimSpeaker] = useState<'teacher' | 'student'>('teacher');
  const [simText, setSimText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [micStatus, setMicStatus] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [showSimulator, setShowSimulator] = useState(false);
  const lastAnalyzedLenRef = useRef(0);

  /** By itself every few sentences, when a failure is no news: the next one will do. When asked for, the teacher is told. */
  const runAnalysis = async (asked = false) => {
    if (role !== 'teacher' || analyzing) return;
    setAnalyzing(true);
    try {
      const res = await fetch('/api/ai/listen-analyze', {
        method: 'POST',
        headers: teacherHeaders(roomCode, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          roomCode,
          provider: aiSettings?.provider,
          geminiKey: aiSettings?.geminiKey,
          geminiModel: aiSettings?.geminiModel,
          anthropicKey: aiSettings?.anthropicKey,
          anthropicModel: aiSettings?.anthropicModel,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { intelligence?: ClassroomIntelligence; error?: string };
      if (!res.ok || !data.intelligence) throw new Error(data.error || notOk(res.status, t('Lumina couldn’t look at how the class is doing. Try again.')));
      onUpdateIntelligence?.(data.intelligence);
      setFailure(null);
    } catch (err) {
      if (asked) setFailure(said(err, t('Lumina couldn’t look at how the class is doing. Try again.')));
    } finally {
      setAnalyzing(false);
    }
  };

  // Auto-analyze every 3 new transcript segments while listener is active
  useEffect(() => {
    if (role !== 'teacher') return;
    if (transcript.length > 0 && transcript.length - lastAnalyzedLenRef.current >= 3) {
      lastAnalyzedLenRef.current = transcript.length;
      runAnalysis();
    }
  }, [transcript.length, role]);

  // The microphone itself runs in the teacher view (Live lesson), so it keeps listening when this
  // panel is closed. This panel only shows its status.
  useEffect(() => {
    if (role !== 'teacher') return;
    setMicStatus(listenerActive ? t('Listening through Live lesson. Notes appear on the “Live notes” slide.') : null);
  }, [listenerActive, role]);

  const pushManualSpeech = (speaker: 'teacher' | 'student', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    onAddTranscriptSegment?.({
      id: `seg-${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
      speaker,
      text: clean,
      pageId: currentPageId,
      tags: autoTagText(speaker, clean),
    });
  };

  const runDemoClip = async () => {
    const lines = getDemoLectureClip(subject);
    onToggleListener?.(true);
    lines.forEach((line) => pushManualSpeech(line.speaker, line.text));
    // Give WebSocket a moment to deliver segments, then run AI analysis
    window.setTimeout(() => {
      runAnalysis();
    }, 350);
  };

  if (role === 'student') {
    return (
      <div className="space-y-3.5">
        {/* Exam Signals */}
        <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-2.5 shadow-surface">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
            <Star className="w-4 h-4 text-amber-600 fill-amber-400 flex-shrink-0" />
            {t('Important & Likely on the Test')}
          </div>
          {intelligence.examSignals.length === 0 ? (
            <p className="text-xs leading-relaxed text-slate-600">
              {t('When your teacher emphasizes key formulas, exam warnings, or common mistakes, they appear here automatically.')}
            </p>
          ) : (
            <div className="space-y-2">
              {intelligence.examSignals.map((sig) => (
                <div
                  key={sig.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs space-y-1"
                >
                  <span className="inline-flex rounded-full border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                    {sig.importance === 'critical' ? t('Exam Alert') : t('Emphasized')}
                  </span>
                  <div className="font-semibold text-slate-900">{sig.concept}</div>
                  <div className="text-slate-600 italic">&ldquo;{sig.quote}&rdquo;</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Confused -> Now Clarified */}
        <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-2.5 shadow-surface">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            {t('Confused Earlier → Now Clarified')}
          </div>
          {intelligence.studentClarifications.length === 0 ? (
            <p className="text-xs leading-relaxed text-slate-600">
              {t('Any question answered or board spot clarified during class is saved here for easy review.')}
            </p>
          ) : (
            <div className="space-y-2">
              {intelligence.studentClarifications.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs space-y-1"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    {c.topic}
                  </div>
                  <div className="text-slate-600 line-through decoration-rose-400">
                    {c.beforeConfusion}
                  </div>
                  <div className="font-semibold text-slate-900">{c.nowClear}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* AI Background Notes */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-surface">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <BookOpen className="w-4 h-4 text-indigo-600 flex-shrink-0" />
            {t('AI Background Lesson Notes')}
          </div>
          {intelligence.backgroundNotes.length === 0 ? (
            <p className="text-xs leading-relaxed text-slate-600">
              {t('AI background notes synthesize spoken explanations and board writing automatically.')}
            </p>
          ) : (
            intelligence.backgroundNotes.map((bn) => (
              <div
                key={bn.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs"
              >
                <div className="font-semibold text-slate-900">{bn.topic}</div>
                <p className="text-slate-600 leading-relaxed">{bn.summary}</p>
                {bn.bullets.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                    {bn.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // TEACHER VIEW
  const activeBlindSpots = intelligence.blindSpots.filter((b) => !b.dismissed);

  return (
    <div className="space-y-3.5">
      {/* Primary Live Mic Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-surface">
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ${
              listenerActive
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-indigo-50 text-indigo-600 border border-indigo-200'
            }`}
          >
            <AudioLines className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900">{t('Classroom AI Listener')}</div>
            <div className="text-xs text-slate-500">
              {t('Detects exam emphasis, questions & blind spots')}
            </div>
          </div>
        </div>

        {/* Primary Action Row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleListener?.(!listenerActive)}
            className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              listenerActive
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {listenerActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {listenerActive ? t('Stop Listening') : t('Listen Live')}
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => void runAnalysis(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {t('Analyze')}
          </button>
        </div>

        {failure && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800 leading-relaxed">
            {failure}
          </p>
        )}
        {micStatus && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-600 leading-relaxed">
            {micStatus}
          </p>
        )}

        {/* Demoted Collapsible Simulator & Demo Disclosure */}
        <div className="border-t border-slate-200 pt-2">
          <button
            type="button"
            onClick={() => setShowSimulator((s) => !s)}
            className="flex h-8 w-full items-center justify-between rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-slate-500" />
              {demoAllowed ? <>{t('Demo Clip & Manual Speech Input')}</> : t('Type speech by hand')}
            </span>
            {showSimulator ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showSimulator && (
            <div className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {demoAllowed && (
                <button
                  type="button"
                  onClick={runDemoClip}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-700" />
                  {t('Run Demo Lecture Clip')}
                </button>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!simText.trim()) return;
                  pushManualSpeech(simSpeaker, simText);
                  setSimText('');
                }}
                className="space-y-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={t('Speaker')}
                    value={simSpeaker}
                    onChange={(e) => setSimSpeaker(e.target.value as 'teacher' | 'student')}
                    className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-600"
                  >
                    <option value="teacher">{t('Teacher')}</option>
                    <option value="student">{t('Student')}</option>
                  </select>
                  <input
                    type="text"
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                    placeholder={t('Log spoken quote...')}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-500 outline-none focus:border-indigo-600"
                  />
                  <button
                    type="submit"
                    disabled={!simText.trim()}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
                    title={t('Add to live transcript')}
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Teacher Blind-Spot Coaching Alerts (Top Live Priority) */}
      {activeBlindSpots.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-700">
            <AlertTriangle className="w-3.5 h-3.5" />
            {t('AI Blind-Spot Alerts (')}{activeBlindSpots.length})
          </div>
          {activeBlindSpots.map((bs) => (
            <div
              key={bs.id}
              className={`rounded-xl border p-4 space-y-2.5 shadow-surface ${
                bs.severity === 'high'
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">{bs.title}</div>
                <button
                  type="button"
                  onClick={() => onDismissBlindSpot?.(bs.id)}
                  className="flex h-7 w-7 -mr-1 -mt-1 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white/80 hover:text-slate-900"
                  title={t('Dismiss alert')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{bs.detail}</p>
              {onTriggerSuggestedAI && bs.suggestedAction !== 'recap' && (
                <button
                  type="button"
                  onClick={() =>
                    onTriggerSuggestedAI(
                      bs.suggestedAction as AIAction,
                      `Create a clarifying ${bs.suggestedAction} focusing on: ${bs.relatedTopic}. Context: ${bs.detail}`
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  {t('Generate Clarifying')}{' '}{bs.suggestedAction}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Emphasized / Exam Signals */}
      {intelligence.examSignals.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-surface">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Star className="w-4 h-4 text-amber-600 fill-amber-400 flex-shrink-0" />
            {t('Exam Signals Shared with Students')}
          </div>
          <ul className="space-y-2 text-xs">
            {intelligence.examSignals.slice(0, 4).map((sig) => (
              <li key={sig.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-2.5">
                <div className="font-semibold text-slate-900">{sig.concept}</div>
                <div className="mt-0.5 text-slate-600 italic">&ldquo;{sig.quote}&rdquo;</div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Spotted Questions & Topic Confusion */}
      {(intelligence.spottedQuestions.length > 0 || intelligence.topicConfusion.length > 0) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-surface">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <HelpCircle className="w-4 h-4 text-indigo-600 flex-shrink-0" />
            {t('Questions & Confusion Hotspots')}
          </div>
          {intelligence.topicConfusion.map((tc, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span className="truncate">{tc.topic}</span>
                <span className="flex-shrink-0 font-mono text-[11px] tabular-nums text-rose-600">
                  {tc.confusionCount}{' '}{t('open /')}{' '}{tc.resolvedCount}{' '}{t('cleared')}
                </span>
              </div>
              <div className="text-slate-600 leading-relaxed">{tc.topMisconception}</div>
            </div>
          ))}
          {intelligence.spottedQuestions.slice(0, 4).map((sq) => (
            <div key={sq.id} className="rounded-xl border border-slate-200 p-2.5 text-xs">
              <span className="mr-1.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                {sq.source}
              </span>
              <span className="font-medium text-slate-800">{sq.question}</span>
            </div>
          ))}
        </div>
      )}

      {/* Transcript Stream */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-surface">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('Live Transcript')}
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-500">{transcript.length}</span>
        </div>
        {transcript.length === 0 ? (
          <p className="text-xs leading-relaxed text-slate-500">
            {tx('Start {listenLive} or type speech by hand above to capture the lesson.', { listenLive: <strong className="font-semibold text-slate-700">{t('Listen Live')}</strong> })}
          </p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
            {[...transcript].reverse().map((seg) => (
              <div
                key={seg.id}
                className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                  seg.speaker === 'student'
                    ? 'border-indigo-200 bg-indigo-50/50 text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  {seg.speaker}:
                </span>
                {seg.text}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
