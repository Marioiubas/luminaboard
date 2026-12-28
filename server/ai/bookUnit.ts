import { GRADE_NAMES } from '../../shared/books';
import { besideUnit, bookKey, chapterOfKey, exercisesOf, findUnit, linesOf, type BookUnit } from '../../shared/books/find';
import { labsForLesson } from '../../shared/books/labs';
import { bookKeyOf } from '../../shared/books/widget';
import { lessonTitle, type LessonChapter, type LykeioGrade } from '../../shared/books/types';
import type { RoomState, VoiceAction, VoiceCommandContext } from '../../shared/types';
import { currentAIContext } from '../aiContext';
import { writeNotes } from './boardWriter';

/** What a teacher's screen sent about a place of the book, checked. */
export function readBookTap(raw: unknown): VoiceCommandContext['book'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const { key, part, length, about } = raw as Record<string, unknown>;
  if (part !== 'page' && part !== 'notes' && part !== 'both' && part !== 'exercises') return undefined;
  return { part, ...(typeof key === 'string' ? { key: key.slice(0, 60) } : {}), ...(length === 'short' || length === 'full' ? { length } : {}), ...(typeof about === 'string' && about.trim() ? { about: about.trim().slice(0, 120) } : {}) };
}

const langOf = (room: RoomState): 'el' | 'en' => ((currentAIContext()?.language ?? room.language) === 'en' ? 'en' : 'el');
export const unitLabel = (c: LessonChapter, lang: 'el' | 'en', focus?: string): string => `${GRADE_NAMES[c.grade][lang]} · ${c.subject}: ${focus ?? lessonTitle(c)}`;

/** For «κεφάλαιο 5» of two books with the same class and subject the book is what tells them apart. */
const choiceLabels = (units: BookUnit[], lang: 'el' | 'en'): string[] => units.map((u) => unitLabel(u.chapter, lang, u.focus));

type Place = { chapter: LessonChapter; focus?: string } | { choices: BookUnit[] } | { reply: string; unknown?: boolean };

/** The part of the book a step means, from its words, its key, or where the lesson and the open page are. */
export function placeOf(step: VoiceAction, room: RoomState): Place {
  const lesson = room.lesson ?? null;
  // The page that is open on the slide is where «επόμενη» starts from.
  const shown = pageShown(room);
  const said = step.text?.trim();
  if (step.bookKey) {
    const chapter = chapterOfKey(step.bookKey);
    return chapter ? { chapter } : { reply: WHICH };
  }
  if (step.which) {
    const from = shown ?? lesson;
    if (!from) return { reply: WHICH };
    const chapter = besideUnit(from, step.which === 'previous' ? -1 : 1);
    return chapter ? { chapter } : { reply: 'There is no more of this book on that side.' };
  }
  if (said || step.subject || step.grade) {
    const find = (words: string) => findUnit(words, { grade: step.grade?.toUpperCase() as LykeioGrade | undefined, subject: step.subject, at: lesson, room: room.subject });
    let found = find(said || '');
    // «Θεώρημα Rolle: ορισμός, υποθέσεις και συμπέρασμα»: the topic, with what the notes should have.
    const topic = said?.split(/\s*(?:[:;(]|\s[–—-]\s)/)[0];
    if (!found.unit && !found.choices && topic && topic !== said) found = find(topic);
    if (found.choices) return { choices: found.choices };
    if (found.unit) return { chapter: found.unit.chapter, focus: found.unit.focus };
    return { reply: said ? 'I couldn’t find that in the school books’ contents. Say it as the book’s title has it, or its number.' : WHICH, unknown: true };
  }
  const chapter = shown ?? lesson;
  return chapter ? { chapter } : { reply: WHICH };
}
const WHICH = 'Which part of the book? Say the class and the topic.';
const pageShown = (room: RoomState): LessonChapter | undefined =>
  room.pinnedWidgets.filter((w) => w.pageId === room.currentPageId && bookKeyOf(w.widgetKind)).map((w) => chapterOfKey(bookKeyOf(w.widgetKind)!) ?? undefined).filter(Boolean).pop();

/**
 * Finds the part of the school book that was meant, and prepares what was asked: its official page (only
 * its address) or notes on it in Lumina's own words. The board shows them.
 */
export async function openBook(step: VoiceAction, room: RoomState): Promise<VoiceAction> {
  if (step.part === 'close') return step;
  const lang = langOf(room);
  const part = step.part ?? (step.which && pageShown(room) ? 'page' : 'both');
  const said = step.text?.trim();
  const place = placeOf(step, room);
  if ('choices' in place) {
    const labels = choiceLabels(place.choices, lang);
    return { ...step, part, choices: place.choices.map((u, i) => ({ key: bookKey(u.chapter), label: labels[i], grade: u.chapter.grade, subject: u.chapter.subject })) };
  }
  if ('reply' in place) {
    // Notes are still useful on a topic the book's contents do not name.
    if (place.unknown && part !== 'page' && part !== 'exercises' && said) return writeNotes({ kind: 'write_notes', text: said, length: step.length, color: step.color }, room);
    return { kind: 'none', reply: place.reply };
  }
  const { chapter, focus } = place;
  // «θεώρημα Rolle» is one thing in the unit it is found in: the notes are about that.
  const about = step.about ?? (said || undefined);

  const exercises = part === 'exercises' ? exercisesOf(chapter) : null;
  const book: NonNullable<VoiceAction['book']> = {
    key: bookKey(exercises?.chapter ?? chapter),
    title: focus ?? lessonTitle(chapter),
    label: unitLabel(chapter, lang, focus),
    lesson: chapter,
    labs: labsForLesson(chapter).slice(0, 3).map((l) => l.id),
    ...(about ? { about: about.slice(0, 120) } : {}),
    ...(exercises && !exercises.own ? { exercisesAtEnd: true } : {}),
  };
  const out: VoiceAction = { ...step, part, book };
  // The page comes at once; the board asks for the notes beside it when it is up.
  if (part !== 'notes') return out;
  const beside = room.pinnedWidgets.some((w) => bookKeyOf(w.widgetKind) === book.key);
  const notes = await writeNotes({ kind: 'write_notes', text: focus ?? book.title, length: step.length ?? (beside ? 'short' : 'full') }, room, { chapter, focus, about, lines: focus ? [] : linesOf(chapter), beside });
  return notes.notes ? { ...out, notes: notes.notes } : notes;
}
