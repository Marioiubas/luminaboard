import React, { useEffect, useState } from 'react';
import { markTourSeen } from '../utils/keyboardShortcuts';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  HelpCircle,
  Keyboard,
  Sparkles,
  X,
} from 'lucide-react';

export type TourContext = 'studio' | 'teacher' | 'student' | 'study';

interface WalkthroughStep {
  title: string;
  description: string;
  tip: string;
  actionId?: string;
  actionLabel?: string;
}

interface ShortcutItem {
  keys: string[];
  description: string;
}

const CONTEXT_META: Record<
  TourContext,
  {
    heading: string;
    subtitle: string;
    accentBadge: string;
    steps: WalkthroughStep[];
    shortcuts: ShortcutItem[];
  }
> = {
  studio: {
    heading: 'Welcome to LuminaBoard Studio',
    subtitle: 'Your unified workspace for live lessons, AI study boards, and courses.',
    accentBadge: 'Quick Guide',
    steps: [
      {
        title: '1. Launch or Pick a Starter Deck',
        description:
          'Choose Classroom, 1-on-1 Tutoring, or Online Cohort, then pick a curriculum deck or Blank Canvas and launch in one click.',
        tip: 'Tip: Clicking "1-on-1 Tutoring" automatically enables student Co-Draw & shared cursors.',
      },
      {
        title: '2. Turn PDFs & Papers into Cornell Slides',
        description:
          'Use "Import PDF / Paper" to turn textbook chapters or arXiv articles into structured slides and an instant Reading Check Quiz.',
        tip: 'Works with local PDFs, images, pasted notes, or public study URLs.',
        actionId: 'open_importer',
        actionLabel: 'Open Book / PDF Importer',
      },
      {
        title: '3. Launch Self-Study Lab for Mastery',
        description:
          'Students can create a Personal Study Whiteboard, import lesson notes, flip spaced-repetition flashcards, and close knowledge gaps.',
        tip: 'Every mock exam updates the Gap Tracker and Exam Readiness meter.',
        actionId: 'open_study_tab',
        actionLabel: 'Explore Study Lab',
      },
      {
        title: '4. Jump Anywhere Faster with Command Palette',
        description:
          'Press Cmd+K (Mac) or Ctrl+K anytime to switch views, resume recent rooms, open Course Links, or import books immediately.',
        tip: 'No need to hunt through menus while teaching.',
      },
    ],
    shortcuts: [
      { keys: ['⌘/Ctrl', 'K'], description: 'Open Quick Jump Command Palette' },
      { keys: ['Esc'], description: 'Close open modals & popovers' },
    ],
  },
  teacher: {
    heading: 'Live Whiteboard Teaching Guide',
    subtitle: 'Capture student understanding in real time without cluttering your board.',
    accentBadge: 'Teacher Mode',
    steps: [
      {
        title: '1. Invite Students with a 6-Character Code',
        description:
          'Click the top-right room code badge anytime to project the QR join code or copy a direct student invite link.',
        tip: 'Turn on Waiting Room Guard inside Controls for online cohorts.',
        actionId: 'open_invite',
        actionLabel: 'Show Join Code & QR',
      },
      {
        title: '2. Lasso Any Region -> AI Quiz, Graph, Animation, or Math Cleanup',
        description:
          'Select AI Lasso (press L), drag around handwritten notes or equations, and generate live interactive activities pushed straight to student screens.',
        tip: 'Use "Pin to Board" to dock any widget alongside your writing.',
        actionId: 'select_lasso',
        actionLabel: 'Select AI Lasso Tool',
      },
      {
        title: '3. Start AI Listener & Synced Class Timer',
        description:
          'Turn on AI Listener in the Listen tab to capture missed student questions and test-emphasis signals, or start a synced countdown timer in Controls.',
        tip: 'When a timer starts, every connected student sees the exact live countdown.',
        actionId: 'open_listener',
        actionLabel: 'Open AI Listener Tab',
      },
      {
        title: '4. Export Recap, Homework & Class Digest',
        description:
          'When class ends, open the Class menu to generate an editable Parent Recap + Auto-Graded Homework link or review Confusion Heatmaps.',
        tip: 'Resolved confusion moments are preserved automatically in Archived Recaps.',
      },
    ],
    shortcuts: [
      { keys: ['P'], description: 'Switch to Pen tool' },
      { keys: ['H'], description: 'Switch to Highlighter' },
      { keys: ['L'], description: 'Switch to AI Lasso (Quiz / Graph / Beautify)' },
      { keys: ['T'], description: 'Add Text block on board' },
      { keys: ['E'], description: 'Switch to Eraser' },
      { keys: ['S'], description: 'Select / Pan tool' },
      { keys: ['['], description: 'Previous slide' },
      { keys: [']'], description: 'Next slide' },
      { keys: ['⌘/Ctrl', 'Z'], description: 'Undo last board change' },
      { keys: ['⌘/Ctrl', 'K'], description: 'Open Command Palette' },
      { keys: ['?'], description: 'Open this Teaching Guide' },
    ],
  },
  student: {
    heading: 'Student Live Companion Guide',
    subtitle: 'Follow the board, annotate privately, signal confusion, and keep learning after class.',
    accentBadge: 'Student Mode',
    steps: [
      {
        title: '1. Watch Live or Layer Your Private Notes',
        description:
          'Switch between Watch (read-only zoom) and My Notes in the top pill to draw private ink and pin sticky notes only you can see.',
        tip: 'Your private layer is saved on your device and included when you export.',
        actionId: 'mode_notes',
        actionLabel: 'Switch to My Notes',
      },
      {
        title: '2. Tap Lost Anonymously When Something Confuses You',
        description:
          'Click "Tap Lost" in the bottom dock and tap right on the formula or step that lost you — your teacher sees an anonymous heatmap hotspot.',
        tip: 'Or lasso any problem with "Ask Tutor" for Socratic step-by-step hints.',
        actionId: 'mode_lost',
        actionLabel: 'Try Tap Lost Mode',
      },
      {
        title: '3. Scrub Timeline Checkpoints & Translated Intelligence',
        description:
          'Missed what was erased? Scrub the bottom timeline to inspect earlier board snapshots, or translate live class signals in the Intel tab.',
        tip: 'All exam emphasis callouts update in real time.',
      },
      {
        title: '4. Continue Studying This Lesson in Study Lab',
        description:
          'Open the Notes tab or Study Pack and click "Continue in Study Lab" to turn today’s slides, stickies, and notebook into flashcards & practice exams.',
        tip: 'Keep all your personal annotations right alongside AI drills.',
        actionId: 'continue_study',
        actionLabel: 'Continue in Study Lab',
      },
    ],
    shortcuts: [
      { keys: ['⌘/Ctrl', 'K'], description: 'Open Quick Actions Command Palette' },
      { keys: ['?'], description: 'Open Student Companion Guide' },
      { keys: ['Esc'], description: 'Close modals or return to Watch view' },
    ],
  },
  study: {
    heading: 'Personal Study Lab Walkthrough',
    subtitle: 'Turn raw lesson notes into closed gaps, fluent recall flashcards, and exam readiness.',
    accentBadge: 'Study Lab',
    steps: [
      {
        title: '1. Import Class Notes, PDFs, or Handwritten Slides',
        description:
          'Click "Import Notes" in the header to bring in slides, teacher exam signals, and confusion gaps from any classroom session or textbook PDF.',
        tip: 'Everything your AI Coach & Exam Generator produces stays grounded in your notes.',
        actionId: 'open_import',
        actionLabel: 'Import Notes / Lesson',
      },
      {
        title: '2. Explain Concepts 4 Ways & Lasso Formulas',
        description:
          'Ask the AI Coach in Steps, Everyday Analogy, Socratic mode, or Exam Traps — or use AI Lasso (L) on your scratchpad to generate instant drills.',
        tip: 'Follow the Exam Readiness Next-Step card right above the tabs.',
      },
      {
        title: '3. Flip Spaced-Repetition Flashcards & Drill Weak Gaps',
        description:
          'Launch Flashcards Studio from Practice or Visuals to test active recall (`Space` to flip, `1-4` to rate). Anything marked Again can be flagged into Gaps.',
        tip: 'Practice Quizzes and Gap Drills mark open gaps Mastered automatically.',
        actionId: 'open_flashcards',
        actionLabel: 'Open Flashcards Trainer',
      },
      {
        title: '4. Pass Timed Mock Exams & Export Cheat Sheets',
        description:
          'Take an 8Q Practice Test or 12Q Timed Mock Exam under exam pacing, then export a printable PDF or Markdown Cheat Sheet from the header.',
        tip: 'Aim for 80%+ Exam Readiness before test day!',
      },
    ],
    shortcuts: [
      { keys: ['P'], description: 'Scratchpad Pen tool' },
      { keys: ['H'], description: 'Highlighter tool' },
      { keys: ['L'], description: 'AI Lasso (Explain / Quiz / Graph selection)' },
      { keys: ['T'], description: 'Add Text note on board' },
      { keys: ['E'], description: 'Eraser tool' },
      { keys: ['S'], description: 'Select / Pan tool' },
      { keys: ['['], description: 'Previous study slide' },
      { keys: [']'], description: 'Next study slide' },
      { keys: ['⌘/Ctrl', 'Z'], description: 'Undo whiteboard action' },
      { keys: ['⌘/Ctrl', 'K'], description: 'Open Study Command Palette' },
      { keys: ['?'], description: 'Open Study Guide & Shortcuts' },
    ],
  },
};

interface GuidedTourModalProps {
  isOpen: boolean;
  context: TourContext;
  onClose: () => void;
  onRunAction?: (actionId: string) => void;
}

export const GuidedTourModal: React.FC<GuidedTourModalProps> = ({
  isOpen,
  context,
  onClose,
  onRunAction,
}) => {
  const [tab, setTab] = useState<'walkthrough' | 'shortcuts'>('walkthrough');
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setTab('walkthrough');
    setActiveStepIdx(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markTourSeen(context);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, context, onClose]);

  if (!isOpen) return null;

  const meta = CONTEXT_META[context];
  const step = meta.steps[activeStepIdx] || meta.steps[0];

  const handleCloseDone = () => {
    markTourSeen(context);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onClick={handleCloseDone}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-tour-heading"
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="guided-tour-heading" className="text-base font-bold text-slate-900">
                  {meta.heading}
                </h2>
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  {meta.accentBadge}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{meta.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseDone}
            aria-label="Close guide"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('walkthrough')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              tab === 'walkthrough'
                ? 'bg-slate-900 text-white shadow-surface'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Quick Walkthrough</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('shortcuts')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              tab === 'shortcuts'
                ? 'bg-slate-900 text-white shadow-surface'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Keyboard Shortcuts</span>
          </button>
        </div>

        {/* Content */}
        {tab === 'walkthrough' ? (
          <div className="p-5 space-y-4">
            {/* Step Pills */}
            <div className="grid grid-cols-4 gap-1.5">
              {meta.steps.map((s, idx) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`rounded-xl border px-2.5 py-2 text-left transition ${
                    idx === activeStepIdx
                      ? 'border-indigo-600 bg-indigo-50/70 text-indigo-900'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>Step {idx + 1}</span>
                    {idx < activeStepIdx && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-medium">
                    {s.title.replace(/^\d+\.\s*/, '')}
                  </div>
                </button>
              ))}
            </div>

            {/* Highlighted Step Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
              <div className="text-sm font-bold text-slate-900">{step.title}</div>
              <p className="text-xs leading-relaxed text-slate-700">{step.description}</p>
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>{step.tip}</span>
              </div>

              {step.actionId && onRunAction && (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      markTourSeen(context);
                      onClose();
                      onRunAction(step.actionId!);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <span>{step.actionLabel || 'Try it now'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto p-5">
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {meta.shortcuts.map((sc) => (
                <div
                  key={sc.description}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-slate-700">{sc.description}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {sc.keys.map((k) => (
                      <kbd
                        key={k}
                        className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 shadow-sm"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="text-[11px] font-medium text-slate-500">
            Reopen anytime via <kbd className="font-mono font-bold text-slate-700">?</kbd> in the top bar
          </div>
          <div className="flex items-center gap-2">
            {tab === 'walkthrough' && activeStepIdx > 0 && (
              <button
                type="button"
                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Previous
              </button>
            )}
            {tab === 'walkthrough' && activeStepIdx < meta.steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setActiveStepIdx((i) => Math.min(meta.steps.length - 1, i + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <span>Next Step</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCloseDone}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Got It</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
