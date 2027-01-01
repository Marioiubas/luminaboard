import React, { useMemo, useState } from 'react';
import {
  BoardBackground,
  GradeLevel,
  SessionMode,
  TemplateId,
  TemplateMetadata,
} from '@shared/types';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Lock,
  PenTool,
  Search,
  SkipForward,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { t as tr, tn } from '../i18n';

interface LiveBoardCreationWizardProps {
  templates: TemplateMetadata[];
  initialTemplateId?: TemplateId | '';
  initialStep?: 1 | 2 | 3 | 4;
  initialMode?: SessionMode;
  onBack: () => void;
  onOpenImporter: () => void;
  onCreatedRoom: (roomCode: string, teacherToken: string) => void;
}

const GRADE_LABELS: Record<GradeLevel | 'all', string> = {
  all: tr('All Levels'),
  middle: tr('Middle School'),
  high_ap: tr('High School / AP'),
  university: tr('University'),
};

const DELIVERY_MODES: Array<{
  id: SessionMode;
  title: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'classroom',
    title: tr('Classroom Lecture'),
    desc: tr('Teacher-led whiteboard, live quizzes, AI listener & Study Packs.'),
    icon: <Users className="h-4 w-4 text-indigo-600" />,
  },
  {
    id: 'tutoring',
    title: tr('1-on-1 Tutoring'),
    desc: tr('Auto-enables Student Co-Draw & live named dual cursors.'),
    icon: <PenTool className="h-4 w-4 text-emerald-700" />,
  },
  {
    id: 'online',
    title: tr('Online Cohort'),
    desc: tr('Auto-enables Waiting Room Guard, Mini-Boards & Voice Audio.'),
    icon: <Video className="h-4 w-4 text-amber-700" />,
  },
];

/** The subject of the last whiteboard: a teacher mostly teaches the same one, and Lumina listens for its words. */
const LAST_SUBJECT = 'luminaboard:last-subject';
const lastSubject = (): string => { try { return localStorage.getItem(LAST_SUBJECT) ?? ''; } catch { return ''; } };

const SUBJECT_SUGGESTIONS = [
  tr('Physics'),
  tr('Calculus'),
  'Pre-Calculus',
  tr('Biology'),
  tr('Chemistry'),
  tr('Computer Science'),
  tr('Environmental Science'),
  tr('Humanities'),
  tr('General STEM'),
];

const PAPER_SWATCHES: Array<{
  id: BoardBackground | 'auto';
  label: string;
  desc: string;
  style?: React.CSSProperties;
}> = [
  { id: 'auto', label: tr('Deck Default'), desc: tr('Use recommended surface for deck') },
  {
    id: 'dots',
    label: tr('Dotted Grid'),
    desc: tr('Clean alignment guides'),
    style: {
      backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
      backgroundSize: '12px 12px',
    },
  },
  {
    id: 'grid',
    label: tr('Math Graph'),
    desc: tr('XY plotting & geometry'),
    style: {
      backgroundImage:
        'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
      backgroundSize: '14px 14px',
    },
  },
  { id: 'cornell', label: tr('Cornell Notes'), desc: tr('Cues + notes + summary') },
  {
    id: 'lined',
    label: tr('Notebook Lined'),
    desc: tr('Ruled written notes'),
    style: {
      backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 11px, #e2e8f0 11px 12px)',
    },
  },
  { id: 'chalkboard', label: tr('Dark Chalkboard'), desc: tr('High-contrast chalk board') },
];

const WIZARD_STEPS = [tr('Mode'), tr('Starter Deck'), tr('Title & Subject'), tr('Paper & Launch')] as const;

export const LiveBoardCreationWizard: React.FC<LiveBoardCreationWizardProps> = ({
  templates,
  initialTemplateId = '',
  initialStep = 1,
  initialMode = 'classroom',
  onBack,
  onOpenImporter,
  onCreatedRoom,
}) => {
  const initialTpl = templates.find((t) => t.id === initialTemplateId) || null;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(initialStep);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => {
    const s = new Set<number>();
    for (let i = 1; i < initialStep; i++) s.add(i);
    return s;
  });

  const [sessionMode, setSessionMode] = useState<SessionMode>(initialMode);
  const [templateId, setTemplateId] = useState<TemplateId | ''>(initialTemplateId);
  const [title, setTitle] = useState(
    initialTpl ? initialTpl.title : tr('Live Classroom Session')
  );
  const [subject, setSubject] = useState(
    initialTpl ? initialTpl.subject : lastSubject() || tr('Physics & Kinematics')
  );
  const [paperOverride, setPaperOverride] = useState<BoardBackground | 'auto'>('auto');
  const [lockedOnCreate, setLockedOnCreate] = useState(initialMode === 'online');
  const [coDrawOnCreate, setCoDrawOnCreate] = useState(initialMode === 'tutoring');

  const [deckSearch, setDeckSearch] = useState('');
  const [deckCategory, setDeckCategory] = useState('All');

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markDoneAndGo = (doneStep: number, nextStep: 1 | 2 | 3 | 4) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(doneStep);
      return next;
    });
    setStep(nextStep);
  };

  const progressPct = useMemo(() => {
    const baseDone = Math.max(completedSteps.size, step - 1);
    const liveTitleBonus = step === 3 && title.trim().length > 0 ? 12 : 0;
    return Math.min(100, Math.max(15, Math.round((baseDone / 4) * 100) + liveTitleBonus));
  }, [completedSteps.size, step, title]);

  const remainingSteps = Math.max(0, 4 - (step - 1));

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates]
  );

  const filteredDecks = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    return templates.filter((t) => {
      if (deckCategory !== 'All' && t.category !== deckCategory) return false;
      if (!q) return true;
      return `${t.title} ${t.subject} ${t.description} ${t.tags.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [templates, deckCategory, deckSearch]);

  const selectedDeck = useMemo(
    () => templates.find((t) => t.id === templateId) || null,
    [templates, templateId]
  );

  const pickMode = (mode: SessionMode) => {
    setSessionMode(mode);
    setCoDrawOnCreate(mode === 'tutoring');
    setLockedOnCreate(mode === 'online');
    markDoneAndGo(1, 2);
  };

  const pickDeck = (tpl: TemplateMetadata | null) => {
    if (!tpl) {
      setTemplateId('');
      setTitle(tr('Open Whiteboard Session'));
      setSubject(lastSubject() || tr('General STEM'));
    } else {
      setTemplateId(tpl.id);
      setTitle(tpl.title);
      setSubject(tpl.subject);
    }
    markDoneAndGo(2, 3);
  };

  const handleLaunch = async (skipOptionalOptions = false) => {
    setCreating(true);
    setError(null);
    try {
      try { localStorage.setItem(LAST_SUBJECT, subject.trim()); } catch { /* not remembered */ }
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || 'Live Whiteboard',
          subject: subject.trim() || 'General',
          templateId: templateId || undefined,
          sessionMode,
          locked: skipOptionalOptions ? sessionMode === 'online' : lockedOnCreate,
          coDrawEnabled: skipOptionalOptions ? sessionMode === 'tutoring' : coDrawOnCreate,
          background:
            skipOptionalOptions || paperOverride === 'auto' ? undefined : paperOverride,
        }),
      });
      if (!res.ok) {
        setError(tr('Could not launch live whiteboard room.'));
        setCreating(false);
        return;
      }
      const data = (await res.json()) as { room: { code: string }; teacherToken: string };
      onCreatedRoom(data.room.code, data.teacherToken);
    } catch {
      setError(tr('Could not reach classroom server.'));
      setCreating(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-surface overflow-hidden">
      {/* Top Progress Header */}
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3 | 4) : onBack())}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{step > 1 ? tr('Previous') : tr('All Whiteboards')}</span>
            </button>
            <div>
              <h2 className="text-sm font-bold text-slate-900">{tr('Launch New Live Whiteboard')}</h2>
              <p className="text-[11px] text-slate-600">
                {tr('Step {n} of 4', { n: step })} · {tn(remainingSteps, '{n} step left', '{n} steps left')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenImporter}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
              <span>{tr('Import PDF instead')}</span>
            </button>
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-indigo-700">
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Animated Progress Bar */}
        <div className="space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {WIZARD_STEPS.map((label, idx) => {
              const sNum = (idx + 1) as 1 | 2 | 3 | 4;
              const isCur = step === sNum;
              const isDone = completedSteps.has(sNum) || step > sNum;
              const clickable = sNum <= step || isDone;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setStep(sNum)}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    isCur
                      ? 'bg-indigo-600 text-white shadow-surface'
                      : isDone
                      ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                      : 'bg-white/70 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {isDone && !isCur ? (
                    <Check className="h-3 w-3 shrink-0" />
                  ) : (
                    <span className="font-mono">{sNum}.</span>
                  )}
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step Content */}
      <div className="p-5 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <div className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                {tr('Required · Delivery Style')}
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900">
                {tr('How are you teaching or tutoring today?')}
              </h3>
              <p className="text-xs text-slate-600">
                {tr('Each mode tunes co-drawing permissions and waiting-room controls automatically.')}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {DELIVERY_MODES.map((m) => {
                const active = sessionMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => pickMode(m.id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white">
                        {m.icon}
                      </span>
                      {active && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-3">
                      <div className="text-xs font-bold text-slate-900">{m.title}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{m.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onBack}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Cancel')}
              </button>
              <button
                type="button"
                onClick={() => markDoneAndGo(1, 2)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <span>{tr('Continue with')}{' '}{DELIVERY_MODES.find((d) => d.id === sessionMode)?.title}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {tr('Optional · Can Skip')}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                  {tr('Load a ready-to-teach curriculum deck?')}
                </h3>
                <p className="text-xs text-slate-600">
                  {tr('Start with diagrams & starter formulas already placed, or skip for a blank canvas.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => pickDeck(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SkipForward className="h-3.5 w-3.5 text-slate-500" />
                <span>{tr('Skip (Blank Canvas)')}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDeckCategory(cat)}
                    className={`h-7 rounded-full px-2.5 text-[11px] font-semibold transition ${
                      deckCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tr(cat)}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-48">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={deckSearch}
                  onChange={(e) => setDeckSearch(e.target.value)}
                  placeholder={tr('Search decks...')}
                  className="h-8 w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-2.5 text-xs focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
              {filteredDecks.map((tpl) => {
                const selected = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => pickDeck(tpl)}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 bg-white hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{tpl.title}</span>
                      {selected && (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{tpl.description}</p>
                    <div className="mt-2 text-[10px] font-semibold text-slate-500">
                      {tr(tpl.category)} · {GRADE_LABELS[tpl.gradeLevel] || tpl.gradeLevel}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Back')}
              </button>
              <button
                type="button"
                onClick={() => markDoneAndGo(2, 3)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <span>{selectedDeck ? tr('Use Deck & Continue') : tr('Continue Blank')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              markDoneAndGo(3, 4);
            }}
            className="space-y-4"
          >
            <div>
              <div className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                {tr('Required · Session Details')}
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900">
                {tr('Title this whiteboard & confirm its subject')}
              </h3>
              <p className="text-xs text-slate-600">
                {tr('Students see this title when joining via your 6-character code or recap link.')}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">{tr('Lesson Title')}</label>
              <input aria-label={tr('Lesson Title')}
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tr('e.g. AP Physics — Conservation of Momentum')}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">{tr('Subject')}</label>
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSubject(chip)}
                    className={`h-7 rounded-full px-3 text-[11px] font-semibold transition ${
                      subject.trim().toLowerCase() === chip.toLowerCase()
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={tr('Or enter a custom subject...')}
                className="h-9 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Back')}
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <span>{tr('Final Step: Paper & Guardrails')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {tr('Final Step · Optional Settings')}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                  {tr('Pick surface paper & classroom guardrails')}
                </h3>
                <p className="text-xs text-slate-600">
                  {tr('Everything can still be toggled inside the live board header later.')}
                </p>
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleLaunch(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <SkipForward className="h-3.5 w-3.5 text-slate-500" />
                <span>{tr('Skip & Launch')}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {PAPER_SWATCHES.map((swatch) => {
                const selected = paperOverride === swatch.id;
                const dark = swatch.id === 'chalkboard';
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() => setPaperOverride(swatch.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      style={swatch.style}
                      className={`h-10 w-full rounded-lg border ${
                        dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'
                      }`}
                    />
                    <div className="mt-1.5 text-xs font-semibold text-slate-900">{swatch.label}</div>
                    <div className="text-[10px] text-slate-500">{swatch.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-white">
                <input
                  type="checkbox"
                  checked={lockedOnCreate}
                  onChange={(e) => setLockedOnCreate(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                <span>{tr('Waiting Room Guard (approve students first)')}</span>
              </label>

              <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-white">
                <input
                  type="checkbox"
                  checked={coDrawOnCreate}
                  onChange={(e) => setCoDrawOnCreate(e.target.checked)}
                  className="h-4 w-4 accent-emerald-700"
                />
                <PenTool className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span>{tr('Allow Student Co-Draw immediately')}</span>
              </label>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Back')}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleLaunch(false)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-xs font-bold text-white shadow-surface hover:bg-indigo-700 disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{creating ? tr('Launching Studio...') : tr('Launch Live Whiteboard')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
