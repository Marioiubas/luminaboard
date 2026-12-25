import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AISettings,
  BoardElement,
  BoardPage,
  ClusterGroup,
  ClusterResponse,
  TextElement,
} from '@shared/types';
import { AlertTriangle, Check, CopyPlus, LayoutGrid, RotateCcw, Shapes, StickyNote, Undo2, X } from 'lucide-react';
import { GenerateButton } from './fx/GenerateButton';
import { ThinkingOrb } from './fx/ThinkingOrb';
import { STICKY_PAPER } from '../utils/canvasRenderer';
import {
  GROUP_ACCENT,
  buildClusterSlide,
  collectStickyNotes,
  findArrangeTop,
  layoutClusters,
  paperForGroup,
} from '../utils/stickyClusterLayout';
import { t, tn, tx } from '../i18n';
import { said } from '../utils/said';

export interface ClusterApplyHere {
  pageId: string;
  notes: TextElement[];
  decorations: BoardElement[];
}

interface StickyClusterPanelProps {
  page: BoardPage;
  subject: string;
  roomTitle: string;
  aiSettings: AISettings;
  providerLabel: string;
  onApplyHere: (change: ClusterApplyHere) => void;
  onUndoHere: (pageId: string, originals: TextElement[], decorationIds: string[]) => void;
  onAddSlide: (page: BoardPage) => void;
  onClose: () => void;
}

type Stage = 'setup' | 'loading' | 'preview' | 'applied';

const GROUP_COUNT_OPTIONS: Array<{ value: number | undefined; label: string }> = [
  { value: undefined, label: t('Auto') },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
  { value: 6, label: '6' },
];

export const StickyClusterPanel: React.FC<StickyClusterPanelProps> = ({
  page,
  subject,
  roomTitle,
  aiSettings,
  providerLabel,
  onApplyHere,
  onUndoHere,
  onAddSlide,
  onClose,
}) => {
  const stickies = useMemo(() => collectStickyNotes(page.elements), [page.elements]);
  const [stage, setStage] = useState<Stage>('setup');
  const [groupCount, setGroupCount] = useState<number | undefined>(undefined);
  const [focus, setFocus] = useState('');
  const [colorByGroup, setColorByGroup] = useState(true);
  const [result, setResult] = useState<ClusterResponse | null>(null);
  const [groups, setGroups] = useState<ClusterGroup[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<{
    mode: 'here' | 'new-slide';
    pageId: string;
    originals: TextElement[];
    decorationIds: string[];
    noteCount: number;
    groupCount: number;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const headingId = 'sticky-cluster-title';

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const notesById = useMemo(() => new Map(stickies.map((n) => [n.id, n])), [stickies]);

  // Notes posted after grouping (e.g. students still adding) join "Other ideas" so nothing is left behind.
  const effectiveGroups = useMemo(() => {
    const placed = new Set(groups.flatMap((g) => g.noteIds));
    const fresh = stickies.filter((n) => !placed.has(n.id)).map((n) => n.id);
    const live: Array<ClusterGroup & { sourceIndex?: number }> = groups
      .map((g, i) => ({ ...g, sourceIndex: i, noteIds: g.noteIds.filter((id) => notesById.has(id)) }))
      .filter((g) => g.noteIds.length > 0);
    if (fresh.length === 0) return live;
    const other = live.find((g) => ['other ideas', 'άλλες ιδέες'].includes(g.label.toLowerCase()));
    if (other) {
      other.noteIds = [...other.noteIds, ...fresh];
      return live;
    }
    return [...live, { label: t('New notes'), summary: t('Added after grouping.'), noteIds: fresh }];
  }, [groups, stickies, notesById]);

  const stickyIds = useMemo(() => new Set(stickies.map((n) => n.id)), [stickies]);
  const arrangeArea = useMemo(() => findArrangeTop(page.elements, stickyIds), [page.elements, stickyIds]);

  const runGrouping = async () => {
    if (stickies.length < 3) return;
    setStage('loading');
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch('/api/ai/cluster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          notes: stickies.map((n) => ({ id: n.id, text: n.text })),
          groupCount,
          prompt: focus.trim() || undefined,
          subject,
          roomTitle,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = (await res.json()) as { response?: ClusterResponse; error?: string };
      if (!res.ok || !data.response) throw new Error(data.error || t('Could not group the notes.'));
      setResult(data.response);
      setGroups(data.response.groups);
      setStage('preview');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(said(err, t('Could not group the notes.')));
      setStage('setup');
    } finally {
      abortRef.current = null;
    }
  };

  const arrangeHere = () => {
    const layout = layoutClusters(effectiveGroups, notesById, { colorByGroup, top: arrangeArea.top });
    if (layout.notes.length === 0) return;
    const originals = layout.notes.map((n) => notesById.get(n.id)!).filter(Boolean);
    onApplyHere({ pageId: page.id, notes: layout.notes, decorations: layout.decorations });
    setApplied({
      mode: 'here',
      pageId: page.id,
      originals,
      decorationIds: layout.decorations.map((d) => d.id),
      noteCount: layout.notes.length,
      groupCount: effectiveGroups.length,
    });
    setStage('applied');
  };

  const copyToSlide = () => {
    const { page: slide } = buildClusterSlide(page.title, effectiveGroups, notesById, {
      colorByGroup,
      background: page.background === 'chalkboard' ? 'white' : page.background,
    });
    onAddSlide(slide);
    setApplied({
      mode: 'new-slide',
      pageId: slide.id,
      originals: [],
      decorationIds: [],
      noteCount: effectiveGroups.reduce((sum, g) => sum + g.noteIds.length, 0),
      groupCount: effectiveGroups.length,
    });
    setStage('applied');
  };

  const undo = () => {
    if (!applied || applied.mode !== 'here') return;
    onUndoHere(applied.pageId, applied.originals, applied.decorationIds);
    setApplied(null);
    setStage('preview');
  };

  const renameGroup = (index: number, label: string) =>
    setGroups((prev) => prev.map((g, i) => (i === index ? { ...g, label } : g)));

  const segmentClass = (active: boolean) =>
    `h-8 flex-1 rounded-md px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
      active ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <section
      role="dialog"
      aria-labelledby={headingId}
      className="fixed bottom-4 right-4 z-40 flex max-h-[min(80vh,640px)] w-[min(420px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
    >
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <Shapes className="h-4 w-4" />
          </span>
          <div>
            <h2 id={headingId} className="text-sm font-bold text-slate-900">
              {t('Group sticky notes by theme')}
            </h2>
            <p className="text-[11px] font-medium text-slate-600">
              {tn(stickies.length, '{n} note on “{title}”', '{n} notes on “{title}”', { title: page.title })} · {providerLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close')}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 custom-scrollbar" aria-live="polite">
        {stage === 'setup' && (
          <>
            {stickies.length < 3 ? (
              <div className="space-y-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <StickyNote className="h-3.5 w-3.5 text-amber-700" />{' '}{t('Add at least 3 sticky notes first')}
                </div>
                <p>
                  {tx('Use the {sticky} tool (key N), or turn on {coDraw} so students can post their own ideas from their devices.', { sticky: <strong className="font-semibold text-slate-900">{t('Sticky')}</strong>, coDraw: <strong className="font-semibold text-slate-900">{t('Co-Draw')}</strong> })}
                </p>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-slate-600">
                {t('The AI reads every note, names the themes, and arranges the notes into labelled columns. You can rename themes before anything moves, and undo afterwards.')}
              </p>
            )}

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('Number of themes')}</div>
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label={t('Number of themes')}>
                {GROUP_COUNT_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    role="radio"
                    aria-checked={groupCount === opt.value}
                    onClick={() => setGroupCount(opt.value)}
                    className={segmentClass(groupCount === opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cluster-focus" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t('Group by (optional)')}
              </label>
              <input
                id="cluster-focus"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                maxLength={200}
                placeholder={t('e.g. causes vs. solutions')}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>

            <ColourToggle checked={colorByGroup} onChange={setColorByGroup} />

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </>
        )}

        {stage === 'loading' && (
          <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-3 text-xs font-medium text-violet-800">
            <ThinkingOrb size={24} tone="violet" />
            {t('Reading')}{' '}{stickies.length}{' '}{t('notes and finding themes…')}
          </div>
        )}

        {(stage === 'preview' || stage === 'applied') && result && (
          <>
            {result.insight && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs leading-relaxed text-indigo-950">
                <span className="font-semibold">{t('Takeaway:')}{' '}</span>
                {result.insight}
              </div>
            )}

            {stage === 'applied' && applied && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                <span>
                  {applied.mode === 'here'
                    ? t('Arranged {noteCount} notes into {groupCount} themes on this slide.', { noteCount: applied.noteCount, groupCount: applied.groupCount })
                    : t('Added a new slide with {noteCount} notes in {groupCount} themes. The original slide is unchanged.', { noteCount: applied.noteCount, groupCount: applied.groupCount })}
                </span>
              </div>
            )}

            {/* Once applied, collapse to a compact summary so the arranged board stays visible. */}
            <ul className={stage === 'applied' ? 'hidden' : 'space-y-2'}>
              {effectiveGroups.map((group, gi) => {
                const paper = colorByGroup ? paperForGroup(gi) : null;
                const accent = GROUP_ACCENT[paperForGroup(gi)];
                const sourceIndex = group.sourceIndex ?? -1;
                return (
                  <li key={`${gi}-${group.noteIds[0]}`} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-surface">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 flex-shrink-0 rounded border"
                        style={{
                          background: paper ? STICKY_PAPER[paper].fill : '#f8fafc',
                          borderColor: paper ? STICKY_PAPER[paper].border : '#cbd5e1',
                        }}
                      />
                      {stage === 'preview' && sourceIndex >= 0 ? (
                        <input
                          value={group.label}
                          onChange={(e) => renameGroup(sourceIndex, e.target.value.slice(0, 48))}
                          aria-label={t('Theme {v} name', { v: gi + 1 })}
                          className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-sm font-bold hover:border-slate-200 focus:border-indigo-600 focus:bg-white focus:outline-none"
                          style={{ color: accent }}
                        />
                      ) : (
                        <span className="min-w-0 flex-1 truncate px-1.5 text-sm font-bold" style={{ color: accent }}>
                          {group.label}
                        </span>
                      )}
                      <span className="flex-shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {group.noteIds.length}
                      </span>
                    </div>
                    {group.summary && <p className="mt-1 px-1 text-[11px] leading-relaxed text-slate-600">{group.summary}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {group.noteIds.slice(0, 4).map((id) => (
                        <span
                          key={id}
                          className="max-w-full truncate rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-700"
                          title={notesById.get(id)?.text}
                        >
                          {notesById.get(id)?.text.replace(/\s+/g, ' ').slice(0, 42)}
                        </span>
                      ))}
                      {group.noteIds.length > 4 && (
                        <span className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                          +{group.noteIds.length - 4}{' '}{t('more')}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {stage === 'preview' && (
              <>
                <ColourToggle checked={colorByGroup} onChange={setColorByGroup} />
                {arrangeArea.overlapsOther && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium leading-relaxed text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                    <span>
                      {tx('This slide has other drawings the columns may cover. {copyToNew} keeps this slide exactly as it is.', { copyToNew: <strong>{t('Copy to new slide')}</strong> })}
                    </span>
                  </div>
                )}
              </>
            )}
            <p className="text-[11px] text-slate-500">{t('Grouped by')}{' '}{result.providerUsed.replace(/\s*\(.+\)$/, '')}</p>
          </>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-4 py-3">
        {stage === 'setup' && (
          <GenerateButton
            fullWidth
            tone="violet"
            disabled={stickies.length < 3}
            onClick={() => void runGrouping()}
            icon={<Shapes className="h-4 w-4" />}
          >
            {t('Find themes')}
          </GenerateButton>
        )}
        {stage === 'loading' && (
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setStage('setup');
            }}
            className="h-9 w-full rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('Cancel')}
          </button>
        )}
        {stage === 'preview' && (
          <>
            <GenerateButton
              tone="violet"
              onClick={arrangeHere}
              icon={<LayoutGrid className="h-4 w-4" />}
              className="flex-1"
            >
              {t('Arrange on this slide')}
            </GenerateButton>
            <button
              type="button"
              onClick={copyToSlide}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <CopyPlus className="h-3.5 w-3.5 text-indigo-600" />
              {t('Copy to new slide')}
            </button>
            <button
              type="button"
              onClick={() => setStage('setup')}
              title={t('Change options and group again')}
              aria-label={t('Group again')}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        {stage === 'applied' && (
          <>
            {applied?.mode === 'here' && (
              <button
                type="button"
                onClick={undo}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Undo2 className="h-3.5 w-3.5" />
                {t('Undo')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Check className="h-3.5 w-3.5" />
              {t('Done')}
            </button>
          </>
        )}
      </footer>
    </section>
  );
};

const ColourToggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
  >
    <span>{t('Colour notes by theme')}</span>
    <span className={`h-4 w-7 rounded-full p-0.5 transition-colors ${checked ? 'bg-indigo-600' : 'bg-slate-300'}`}>
      <span className={`block h-3 w-3 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-3' : ''}`} />
    </span>
  </button>
);
