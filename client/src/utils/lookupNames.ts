import type { VoiceLookupKind } from '@shared/voiceLookups';
import { t as tr } from '../i18n';

const NAMES: Record<VoiceLookupKind, () => string> = {
  read_board: () => tr('the slide'),
  find_slides: () => tr('the slides'),
  quiz_results: () => tr('quiz results'),
  student_work: () => tr('mini-boards'),
  class_status: () => tr('the class'),
  student: () => tr('the student'),
  transcript: () => tr('what you said'),
  lesson_notes: () => tr('the notes'),
  class_memory: () => tr('class memory'),
  lesson_insights: () => tr('lesson insights'),
  poll_results: () => tr('the poll results'),
  questions: () => tr('the students’ questions'),
  lesson_clock: () => tr('the lesson clock'),
  constants: () => tr('the constants'),
  lesson_plan: () => tr('the lesson plan'),
  class_mastery: () => tr('what each student has mastered'),
  syllabus: () => tr('what is examined'),
  my_files: () => tr('your files'),
};
/** What Lumina looked at, in the teacher's words. */
export const lookupName = (kind: string): string => NAMES[kind as VoiceLookupKind]?.() ?? kind;
