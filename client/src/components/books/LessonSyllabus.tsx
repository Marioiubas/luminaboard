import React from 'react';
import type { LessonChapter } from '@shared/books/types';
import { syllabusAt } from '@shared/curriculum';
import { SyllabusWords } from './SyllabusMark';

/** In the lesson's chapter menu: whether it is examined, in the decision's own words. */
const LessonSyllabus: React.FC<{ lesson: LessonChapter }> = ({ lesson }) => {
  const answers = syllabusAt(lesson);
  if (!answers.length) return null;
  return (
    <div className="mx-1 mb-1 max-h-60 space-y-3 overflow-y-auto rounded-xl border border-slate-200 p-2.5" data-lesson-syllabus>
      {answers.map((a) => <SyllabusWords key={a.decision.id} a={a} />)}
    </div>
  );
};
export default LessonSyllabus;
