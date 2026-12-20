import React from 'react';
import { latexToHtml, splitRichText } from './latex';

/**
 * Renders text with inline `$…$` / `\(…\)`, block `$$…$$` / `\[…\]` and `**bold**`.
 * A string that is only a formula (e.g. a quiz option "\frac{1}{2}mv^2") is typeset too.
 */
export function renderRichMathText(text: string | undefined | null, opts: { blockClassName?: string } = {}): React.ReactNode {
  if (!text) return null;
  return splitRichText(text).map((seg, idx) => {
    if (seg.kind === 'math' && seg.display) {
      return (
        <span
          key={idx}
          dangerouslySetInnerHTML={{ __html: latexToHtml(seg.latex, { display: true }) }}
          className={opts.blockClassName ?? 'my-1.5 block overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5'}
        />
      );
    }
    if (seg.kind === 'math') {
      return <span key={idx} dangerouslySetInnerHTML={{ __html: latexToHtml(seg.latex) }} className="mx-0.5" />;
    }
    if (seg.kind === 'bold') {
      return (
        <strong key={idx} className="font-semibold">
          {seg.text}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
  });
}

/** React wrapper: `<RichText text={q.prompt} />`. */
export const RichText: React.FC<{ text: string | undefined | null; blockClassName?: string }> = ({ text, blockClassName }) => (
  <>{renderRichMathText(text, { blockClassName })}</>
);
