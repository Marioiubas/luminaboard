import React, { useMemo } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { GRADE_NAMES, LYKEIO, bookUrl, subjectTitle, type LykeioGrade } from '@shared/books';
import { labsForChapter, type LabInfo } from '@shared/lab/catalog';
import { getLang, t as tr } from '../../i18n';

const lang = getLang() === 'el' ? 'el' : 'en';

/** Where an experiment fits in the school books. */
const LabChapters: React.FC<{ lab: LabInfo }> = ({ lab }) => {
  const places = useMemo(() => {
    const out: Array<{ grade: LykeioGrade; subject: string; title: string; url: string }> = [];
    const seen = new Set<string>();
    for (const s of LYKEIO.subjects)
      for (const id of s.books) {
        const book = LYKEIO.books[id];
        if (book.kind !== 'main') continue;
        for (const c of book.chapters ?? []) {
          if (!labsForChapter(s.grade, s.area, [c[0], ...(c[2] ?? []).map((x) => x[0])]).some((l) => l.id === lab.id)) continue;
          const url = bookUrl(book, c[1]);
          if (seen.has(url)) continue;
          seen.add(url);
          out.push({ grade: s.grade, subject: subjectTitle(s), title: c[0], url });
        }
      }
    return out.slice(0, 8);
  }, [lab]);
  if (!places.length) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><BookOpen className="h-4 w-4 text-indigo-600" />{tr('In the school books')}</h2>
      <ul className="mt-2 divide-y divide-slate-100">
        {places.map((p) => (
          <li key={p.url}>
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 py-2 text-sm text-slate-800 hover:text-indigo-700">
              <span className="w-[76px] flex-shrink-0 text-xs text-slate-500">{GRADE_NAMES[p.grade][lang]}</span>
              <span className="min-w-0 flex-1">{p.subject}: {p.title}</span>
              <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 text-slate-400 group-hover:text-indigo-600" aria-label={tr('opens in a new tab')} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};
export default LabChapters;
