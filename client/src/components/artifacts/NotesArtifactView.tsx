import React, { useState } from 'react';
import { latexToHtml, looksLikeBareLatex } from '../../utils/latex';
import { NotesArtifact } from '@shared/types';
import { BookOpen, CheckCircle2, Layers, RotateCw } from 'lucide-react';
import { t } from '../../i18n';
import { renderRichMathText } from '../../utils/richMath';

/** LaTeX formulas (e.g. from a lesson handout) are typeset; plain-text formulas stay as code. */
function formulaHtml(formula: string): string | null {
  if (!/[\\^_{}]/.test(formula) && !looksLikeBareLatex(formula)) return null;
  return latexToHtml(formula.replace(/^\$+|\$+$/g, ''));
}

interface NotesArtifactViewProps {
  artifact: NotesArtifact;
}

export const NotesArtifactView: React.FC<NotesArtifactViewProps> = ({ artifact }) => {
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});

  const toggleCard = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            {t('Concept Summary')}
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            <CheckCircle2 className="w-3 h-3" />{' '}{t('Included in Study Pack')}
          </span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">{renderRichMathText(artifact.summary)}</p>
      </div>

      {artifact.keyPoints.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Key Takeaways')}</h4>
          <ul className="space-y-2">
            {artifact.keyPoints.map((pt, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-800">
                <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span>{renderRichMathText(pt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {artifact.formulas.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-4 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-800">
            {t('Formulas & Core Expressions')}
          </h4>
          <div className="flex flex-wrap gap-2">
            {artifact.formulas.map((f, i) => {
              const html = formulaHtml(f);
              return html ? (
                <span
                  key={i}
                  className="max-w-full overflow-x-auto rounded-xl bg-white border border-indigo-200 px-3 py-1.5 text-sm text-indigo-950 shadow-sm"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              ) : (
                <code
                  key={i}
                  className="rounded-xl bg-white border border-indigo-200 px-3 py-1.5 font-mono text-xs font-semibold text-indigo-950 shadow-sm"
                >
                  {f}
                </code>
              );
            })}
          </div>
        </div>
      )}

      {artifact.flashcards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Layers className="w-4 h-4 text-violet-600" />
            {t('Flashcards (Click any card to flip)')}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {artifact.flashcards.map((fc) => {
              const flipped = Boolean(flippedIds[fc.id]);
              return (
                <button
                  key={fc.id}
                  type="button"
                  onClick={() => toggleCard(fc.id)}
                  className={`text-left rounded-2xl border p-4 transition-all min-h-[115px] flex flex-col justify-between ${
                    flipped
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-900 shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider opacity-70">
                    <span>{flipped ? t('Answer') : fc.tag}</span>
                    <RotateCw className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-xs font-semibold leading-relaxed my-2">
                    {renderRichMathText(flipped ? fc.back : fc.front)}
                  </div>
                  <div className="text-[10px] opacity-60">{t('Click to flip')}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
