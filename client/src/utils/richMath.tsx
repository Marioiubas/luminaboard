import React from 'react';
import katex from 'katex';

/** Renders inline `$...$`, block `$$...$$`, and `**bold**` segments cleanly without raw HTML injection. */
export function renderRichMathText(text: string): React.ReactNode {
  const blocks = text.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*)/g);
  return blocks.map((part, idx) => {
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      const expr = part.slice(2, -2).trim();
      try {
        const html = katex.renderToString(expr, { throwOnError: false, displayMode: true });
        return (
          <div
            key={idx}
            dangerouslySetInnerHTML={{ __html: html }}
            className="my-1.5 overflow-x-auto rounded-lg bg-slate-50 px-2.5 py-1.5 border border-slate-200"
          />
        );
      } catch {
        return <span key={idx}>{part}</span>;
      }
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const expr = part.slice(1, -1);
      try {
        const html = katex.renderToString(expr, { throwOnError: false, displayMode: false });
        return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} className="mx-0.5" />;
      } catch {
        return <span key={idx}>{part}</span>;
      }
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}
