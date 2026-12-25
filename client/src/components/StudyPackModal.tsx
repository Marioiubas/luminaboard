import { renderRichMathText } from '../utils/richMath';
import React, { useMemo, useState } from 'react';
import {
  FlashcardItem,
  NotesArtifact,
  PrivateStickyNote,
  QuizArtifact,
  RoomState,
  TextElement,
} from '@shared/types';
import { downloadMarkdownStudyPack, exportPrintableStudySheet } from '../utils/exportStudyPack';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  Layers,
  Printer,
  RotateCw,
  Target,
  X,
} from 'lucide-react';
import { t as tr, tn, tx } from '../i18n';
import { Dialog } from './Dialog';

interface StudyPackModalProps {
  room: RoomState;
  personalNotes: PrivateStickyNote[];
  personalFreeformText?: string;
  onContinueInStudyLab?: () => void;
  onClose: () => void;
}

type TabId = 'notes' | 'flashcards' | 'quizzes' | 'snapshots';

export const StudyPackModal: React.FC<StudyPackModalProps> = ({
  room,
  personalNotes,
  personalFreeformText,
  onContinueInStudyLab,
  onClose,
}) => {
  const [tab, setTab] = useState<TabId>('notes');
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [knownIds, setKnownIds] = useState<Record<string, boolean>>({});

  const notesArtifacts = room.artifacts.filter((a): a is NotesArtifact => a.kind === 'notes');
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');

  const allFlashcards = useMemo(() => {
    const cards: FlashcardItem[] = [];
    notesArtifacts.forEach((n) => cards.push(...n.flashcards));
    return cards;
  }, [notesArtifacts]);

  const boardTextGroups = useMemo(
    () =>
      room.pages
        .map((page) => ({
          title: page.title,
          items: page.elements
            .filter((e): e is TextElement => e.kind === 'text')
            .map((e) => e.text),
        }))
        .filter((g) => g.items.length > 0),
    [room.pages]
  );

  const exportData = { room, personalNotes, personalFreeformText };

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
              <BookOpen className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {tr('Classroom Study Pack —')}{' '}{room.title}
              </h3>
              <p className="text-xs text-slate-500">
                {room.subject}{' '}&bull;{' '}{tn(room.pages.length, '{n} slide', '{n} slides')}{' '}&bull;{' '}
                {tn(room.snapshots.length, '{n} snapshot', '{n} snapshots')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onContinueInStudyLab && (
              <button
                type="button"
                onClick={onContinueInStudyLab}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
              >
                <Target className="w-4 h-4" />
                {tr('Continue in Study Lab')}
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadMarkdownStudyPack(exportData)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <Download className="w-4 h-4" />
              {tr('Markdown (.md)')}
            </button>
            <button
              type="button"
              onClick={() => exportPrintableStudySheet(exportData)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              <Printer className="w-4 h-4" />
              {tr('Print / Save PDF')}
            </button>
            <button aria-label={tr('Close')}
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 bg-white overflow-x-auto">
          {(
            [
              { id: 'notes', label: tr('Clean Notes'), icon: <FileText className="w-4 h-4" /> },
              {
                id: 'flashcards',
                label: tr('Flashcards ({allFlashcardsCount})', { allFlashcardsCount: allFlashcards.length }),
                icon: <Layers className="w-4 h-4" />,
              },
              {
                id: 'quizzes',
                label: tr('Quiz Review ({quizzesCount})', { quizzesCount: quizzes.length }),
                icon: <HelpCircle className="w-4 h-4" />,
              },
              {
                id: 'snapshots',
                label: tr('Board Snapshots ({v})', { v: room.snapshots.length }),
                icon: <Camera className="w-4 h-4" />,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold border-b-2 transition-all whitespace-nowrap ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
          {tab === 'notes' && (
            <>
              {room.intelligence?.examSignals?.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                    {tr('⭐ Important & Likely on the Test')}
                  </h4>
                  <ul className="space-y-1.5 text-xs text-amber-950 list-disc pl-5">
                    {room.intelligence.examSignals.map((sig) => (
                      <li key={sig.id}>
                        <strong>{sig.concept}</strong> — <span className="italic">&ldquo;{sig.quote}&rdquo;</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {room.intelligence?.studentClarifications?.length > 0 && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                    {tr('Confused Earlier → Now Clarified')}
                  </h4>
                  <ul className="space-y-1.5 text-xs text-emerald-950 list-disc pl-5">
                    {room.intelligence.studentClarifications.map((c) => (
                      <li key={c.id}>
                        <strong>{c.topic}:</strong> {c.beforeConfusion} → <em>{c.nowClear}</em>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {room.intelligence?.backgroundNotes?.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    {tr('AI Classroom Listener — Background Notes')}
                  </h4>
                  {room.intelligence.backgroundNotes.map((bn) => (
                    <div key={bn.id} className="space-y-1 text-xs text-slate-700">
                      <div className="font-bold text-slate-900">{bn.topic}</div>
                      <p>{bn.summary}</p>
                      {bn.bullets.length > 0 && (
                        <ul className="list-disc pl-5 space-y-0.5">
                          {bn.bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {notesArtifacts.length > 0 ? (
                notesArtifacts.map((art) => (
                  <div key={art.id} className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
                    <h4 className="text-sm font-extrabold text-indigo-950">{art.title}</h4>
                    <p className="text-sm text-slate-700">{art.summary}</p>
                    {art.keyPoints.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                        {art.keyPoints.map((pt, i) => (
                          <li key={i}>{renderRichMathText(pt)}</li>
                        ))}
                      </ul>
                    )}
                    {art.formulas.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {art.formulas.map((f, i) => (
                          <code
                            key={i}
                            className="rounded-lg bg-white border border-indigo-200 px-2.5 py-1 font-mono text-xs text-indigo-900"
                          >
                            {f}
                          </code>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                  {tx('Tip: Use the teacher\'s {aiLassoClean} on any board section to generate AI study summaries & flashcards here automatically.', { aiLassoClean: <strong>{tr('AI Lasso → Clean Notes')}</strong> })}
                </div>
              )}

              {boardTextGroups.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {tr('Captured Whiteboard Text')}
                  </h4>
                  {boardTextGroups.map((g, i) => (
                    <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="text-xs font-bold text-slate-900">{g.title}</div>
                      <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
                        {g.items.map((txt, idx) => (
                          <li key={idx} className="whitespace-pre-wrap">
                            {txt}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {(personalNotes.length > 0 || personalFreeformText?.trim()) && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    {tr('My Personal Annotations')}
                  </h4>
                  {personalFreeformText?.trim() && (
                    <p className="text-xs text-amber-950 whitespace-pre-wrap">{personalFreeformText}</p>
                  )}
                  {personalNotes.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1 text-xs text-amber-950">
                      {personalNotes.map((n) => (
                        <li key={n.id}>{n.text}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'flashcards' && (
            <>
              {allFlashcards.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-500">
                  {tx('No flashcards yet. Generate {cleanNotes} from any whiteboard selection to populate review cards!', { cleanNotes: <strong>{tr('Clean Notes')}</strong> })}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>{tr('Click any card to flip between prompt and answer.')}</span>
                    <span className="font-bold text-emerald-700">
                      {tr('Mastered:')}{' '}{Object.values(knownIds).filter(Boolean).length} / {allFlashcards.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {allFlashcards.map((fc) => {
                      const flipped = Boolean(flippedIds[fc.id]);
                      const known = Boolean(knownIds[fc.id]);
                      return (
                        <div
                          key={fc.id}
                          className={`rounded-2xl border p-4 flex flex-col justify-between min-h-[160px] transition-all ${
                            flipped
                              ? 'bg-emerald-50 border-emerald-300'
                              : 'bg-white border-slate-200 shadow-sm'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setFlippedIds((prev) => ({ ...prev, [fc.id]: !prev[fc.id] }))
                            }
                            className="text-left flex-1 flex flex-col justify-between"
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              <span>{flipped ? tr('Answer') : fc.tag}</span>
                              <RotateCw className="w-3.5 h-3.5" />
                            </div>
                            <div className="text-sm font-bold text-slate-900 my-3">
                              {flipped ? fc.back : fc.front}
                            </div>
                          </button>
                          <div className="flex items-center justify-between pt-2 border-t border-black/5">
                            <span className="text-[11px] text-slate-400">{tr('Click card to flip')}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setKnownIds((prev) => ({ ...prev, [fc.id]: !prev[fc.id] }))
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                known
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {known ? tr('Mastered') : tr('Mark Known')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'quizzes' && (
            <>
              {quizzes.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-500">
                  {tr('No quizzes have been generated in this session yet.')}
                </div>
              ) : (
                <div className="space-y-4">
                  {quizzes.map((qz) => (
                    <div key={qz.id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">{qz.title}</h4>
                      <ol className="space-y-3 list-decimal pl-5">
                        {qz.questions.map((q) => (
                          <li key={q.id} className="text-xs space-y-1">
                            <div className="font-bold text-slate-900">{renderRichMathText(q.prompt)}</div>
                            <div className="text-emerald-700 font-semibold">
                              {tr('Answer:')}{' '}{q.options[q.correctIndex]}
                            </div>
                            <div className="text-slate-600">{renderRichMathText(q.explanation)}</div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'snapshots' && (
            <>
              {room.snapshots.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-500">
                  {tr('No board snapshots captured yet.')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {room.snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm"
                    >
                      <img
                        src={snap.thumbnailDataUrl}
                        alt={snap.label}
                        className="w-full aspect-video object-cover bg-slate-100"
                      />
                      <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900">{snap.label}</span>
                        <span className="text-slate-500">
                          {new Date(snap.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
};
